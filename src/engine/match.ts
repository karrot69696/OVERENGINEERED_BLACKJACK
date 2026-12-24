/**
 * The rules of LastDeal, written as one readable flow.
 *
 * The flow is a generator. When it needs a decision it yields a question and
 * stops, for a moment or for a minute, until `submit` brings the answer. There
 * are no "pending" flags and no polling, and the same code serves people, bots
 * and timeouts.
 *
 * A paused generator cannot be written to disk, so `save` stores the state at
 * the start of the round plus every answer since. `restore` plays them back. All
 * randomness comes from the saved state, so the result is exactly the same.
 */
import { faceKey, freshDeck, handValue, sameRanks, countRanks, BUST_OVER, type Face } from './cards.ts';
import { isLegal, type ActionAsk, type Answer, type Ask, type Choice } from './asks.ts';
import { randomInt, seedRng, shuffle, type RngState } from './rng.ts';
import type { Ctx, Flow, KnownCard, Trigger, Watched } from './skill.ts';
import { SKILLS } from './skills/index.ts';
import {
  applyEvent,
  emptyTable,
  findCard,
  SKILL_IDS,
  type DrawReason,
  type Mode,
  type PointReason,
  type RevealReason,
  type Seat,
  type SkillId,
  type Table,
  type TableEvent,
} from './table.ts';
import { redact } from './view.ts';

/** Bump when a change would make old answers replay differently. */
export const ENGINE_VERSION = 2;

export interface Rules {
  winPoints: number;
  battle: number;
  tie: number;
  blackjack: number;
  hostBlackjack: number;
  fiveCards: number;
  shuffleSkills: boolean;
  /** How long people get to answer. The room leader can stretch or shorten all of them together. */
  actionMs: number;
  pickMs: number;
  reactMs: number;
  lookMs: number;
}

export const DEFAULT_RULES: Rules = {
  winPoints: 15,
  battle: 2,
  tie: 1,
  blackjack: 3,
  hostBlackjack: 9,
  fiveCards: 5,
  shuffleSkills: true,
  actionMs: 60_000,
  pickMs: 40_000,
  reactMs: 16_000,
  lookMs: 10_000,
};

/** Per-player counts for the end screen and saved statistics. */
export interface Tally {
  blackjacks: number;
  fiveCards: number;
  won: number;
  lost: number;
  tied: number;
  busts: number;
  skills: number;
}

export interface MatchState {
  rules: Rules;
  table: Table;
  /** Secret. The last card is the top of the deck. */
  deck: Face[];
  rng: RngState;
  nextCardId: number;
  nextAskId: number;
  /** Who has seen each card in play. Index `seats.length` stands for spectators. */
  knownBy: Record<number, number[]>;
  /** Who has looked at a card while it was still in the deck. They recognise it once it is drawn. */
  foreseenBy: Record<string, Seat[]>;
  /** Last settled value of every `onChange` trigger. */
  watched: Record<string, Watched>;
  /** Bonus hands already paid this round, by the actual cards in them. */
  paidHands: string[][];
  tally: Tally[];
}

export interface MatchSave {
  version: number;
  base: MatchState;
  answers: { ask: number; answer: Answer }[];
}

/** An event, and what each viewer is allowed to know of it. */
export interface Emission {
  event: TableEvent;
  views: (TableEvent | null)[];
}

interface Hit {
  seat: Seat;
  trigger: Trigger;
  cause: unknown;
}

/** Far above anything the skills can chain. Reaching it means two triggers feed each other. */
const MAX_CHAIN = 500;

export function newMatchState(options: { seats?: number; key: readonly number[]; rules?: Partial<Rules> }): MatchState {
  const seats = options.seats ?? 4;
  const state: MatchState = {
    rules: { ...DEFAULT_RULES, ...options.rules },
    table: emptyTable(seats),
    deck: [],
    rng: seedRng(options.key),
    nextCardId: 1,
    nextAskId: 1,
    knownBy: {},
    foreseenBy: {},
    watched: {},
    paidHands: [],
    tally: Array.from({ length: seats }, () => ({
      blackjacks: 0,
      fiveCards: 0,
      won: 0,
      lost: 0,
      tied: 0,
      busts: 0,
      skills: 0,
    })),
  };
  setUpRound(state);
  return state;
}

/** Everything random about a round happens here, before its starting state is saved. */
function setUpRound(state: MatchState): void {
  const { table, rng, rules } = state;
  const first = table.round === 0;
  const count = table.seats.length;
  const skills =
    first || rules.shuffleSkills
      ? shuffle(rng, SKILL_IDS).slice(0, count)
      : table.seats.map((s) => s.skill);
  state.deck = shuffle(rng, freshDeck());
  state.knownBy = {};
  state.foreseenBy = {};
  state.watched = {};
  state.paidHands = table.seats.map(() => []);
  applyEvent(table, {
    t: 'roundStarted',
    round: table.round + 1,
    host: first ? randomInt(rng, count) : (table.host + 1) % count,
    skills,
    uses: skills.map((id) => SKILLS[id].uses),
  });
}

/** Same round, host and points with fresh cards: players have already seen some of the old ones. */
function redeal(state: MatchState): MatchState {
  state.deck = shuffle(state.rng, freshDeck());
  return state;
}

export class Match {
  readonly state: MatchState;
  /** Questions waiting for an answer. Empty once the match is over. */
  asks: readonly Ask[] = [];

  #base: MatchState;
  #answersSoFar: MatchSave['answers'] = [];
  #flow: Flow;
  #round: Ask[] = [];
  #received = new Map<number, Answer>();
  #inbox: TableEvent[] = [];
  #causes = new Set<SkillId | 'hit'>();
  #output: Emission[] = [];

  constructor(state: MatchState) {
    this.state = state;
    this.#base = structuredClone(state);
    this.#flow = this.#play();
    this.#resume([]);
  }

  /** Picks up exactly where `save` left off. A round saved by an older engine is dealt again instead. */
  static restore(save: MatchSave): Match {
    const base = structuredClone(save.base);
    base.rules = { ...DEFAULT_RULES, ...base.rules }; // a rule added since then gets its default
    if (save.version !== ENGINE_VERSION) return new Match(redeal(base));
    const match = new Match(base);
    for (const { ask, answer } of save.answers) {
      if (!match.submit(ask, answer)) throw new Error(`saved answer to ask ${ask} no longer fits`);
    }
    match.takeOutput();
    return match;
  }

  /** Shares memory with the match, so serialise it before the next `submit`. */
  save(): MatchSave {
    return { version: ENGINE_VERSION, base: this.#base, answers: this.#answersSoFar };
  }

  get table(): Table {
    return this.state.table;
  }

  /** Returns false, and changes nothing, for a stale or illegal answer. */
  submit(askId: number, answer: Answer): boolean {
    const ask = this.asks.find((a) => a.id === askId);
    if (!ask || !isLegal(ask, answer)) return false;
    this.#answersSoFar.push({ ask: askId, answer });
    this.#received.set(askId, answer);
    this.asks = this.asks.filter((a) => a !== ask);
    if (this.asks.length === 0) this.#resume(this.#round.map((a) => this.#received.get(a.id)!));
    return true;
  }

  /** Everything that has happened since the last call. */
  takeOutput(): Emission[] {
    const out = this.#output;
    this.#output = [];
    return out;
  }

  #resume(answers: Answer[]): void {
    this.#received.clear();
    const step = this.#flow.next(answers);
    this.#round = step.done
      ? []
      : step.value.map((draft) => ({ ...draft, id: this.state.nextAskId++ }) as Ask);
    this.asks = this.#round;
  }

  // ---------------------------------------------------------------- the game

  *#play(): Flow {
    for (;;) {
      yield* this.#playRound();
      if (this.table.winner !== null) return;
      setUpRound(this.state);
      this.#base = structuredClone(this.state);
      this.#answersSoFar = [];
      this.#inbox = [];
      this.#causes.clear();
    }
  }

  *#playRound(): Flow {
    const { table } = this;
    const { host } = table;
    this.#emit({
      t: 'roundStarted',
      round: table.round,
      host,
      skills: table.seats.map((s) => s.skill),
      uses: table.seats.map((s) => s.uses),
    });

    const order = this.#seatsFrom(host + 1); // the host is last
    for (let i = 0; i < 2; i++) for (const seat of order) this.#draw(seat, 'deal');
    this.#readWatches(); // the deal is the baseline, not a change

    if (this.#payDealtBlackjacks(order)) {
      this.#endRound('hostBlackjack');
      return;
    }

    this.#emit({ t: 'playStarted' });
    yield* this.#settle();
    for (const seat of order) {
      if (seat !== host && table.seats[seat]!.status !== 'out') yield* this.#playerTurn(seat);
    }
    yield* this.#hostTurn(order.filter((s) => s !== host));
    this.#endRound('battles');
  }

  /** True when the host was dealt a blackjack, which ends the round on the spot. */
  #payDealtBlackjacks(order: Seat[]): boolean {
    const { table, rules } = this.state;
    const dealt = order.filter((seat) => this.#value(seat) === BUST_OVER);
    for (const seat of dealt) {
      this.#markPaid(seat);
      this.#emit({ t: 'dealtBlackjack', seat });
      this.#reveal(this.#hand(seat).map((c) => c.id), 'blackjack');
      const reason = seat === table.host ? 'hostBlackjack' : 'blackjack';
      this.#gain(seat, rules[reason], reason);
    }
    return dealt.includes(table.host);
  }

  *#playerTurn(seat: Seat): Flow {
    this.#emit({ t: 'turnStarted', seat, role: 'player' });
    yield* this.#settle();
    for (;;) {
      const answer = yield* this.#askAction(seat, []);
      if (answer.do === 'stand') break;
      yield* this.#hitOrSkill(seat, answer);
    }
    this.#emit({ t: 'stood', seat });
    yield* this.#settle();
  }

  *#hostTurn(others: Seat[]): Flow {
    const { host, seats } = this.table;
    const left = (): Seat[] => others.filter((s) => seats[s]!.status !== 'out' && !seats[s]!.battled);
    if (left().length === 0) return;
    this.#emit({ t: 'turnStarted', seat: host, role: 'host' });
    yield* this.#settle();
    while (left().length > 0) {
      const answer = yield* this.#askAction(host, left());
      if (answer.do === 'battle') yield* this.#battle(answer.seat);
      else yield* this.#hitOrSkill(host, answer);
    }
  }

  *#hitOrSkill(seat: Seat, answer: Answer): Flow {
    if (answer.do === 'hit') {
      this.#causes.add('hit');
      this.#draw(seat, 'hit');
    } else if (answer.do === 'skill') {
      const skill = SKILLS[this.table.seats[seat]!.skill];
      this.#pay(seat, skill.id, skill.active!.cost?.(answer.choice) ?? 1, answer.choice);
      yield* skill.active!.run(this.#ctx(seat), answer.choice) ?? [];
    }
    yield* this.#settle();
  }

  *#battle(foe: Seat): Flow {
    const { host } = this.table;
    const { rules } = this.state;
    this.#emit({ t: 'battleStarted', host, foe });
    this.#reveal([...this.#hand(host), ...this.#hand(foe)].map((c) => c.id), 'battle');
    const hostValue = this.#value(host);
    const foeValue = this.#value(foe);
    // A bust hand is worth less than any other, and two busts tie.
    const score = (value: number): number => (value > BUST_OVER ? 0 : value);
    const diff = score(hostValue) - score(foeValue);
    const winner = diff === 0 ? null : diff > 0 ? host : foe;
    this.#emit({ t: 'battleResolved', host, foe, hostValue, foeValue, winner });
    if (winner === null) {
      this.#gain(host, rules.tie, 'tie');
      this.#gain(foe, rules.tie, 'tie');
    } else {
      this.#gain(winner, rules.battle, 'battle');
    }
    yield* this.#settle();
  }

  #endRound(reason: 'battles' | 'hostBlackjack'): void {
    const points = this.table.seats.map((s) => s.points);
    const top = Math.max(...points);
    const leaders = this.#seatsFrom(0).filter((s) => points[s] === top);
    const reached = top >= this.state.rules.winPoints;
    this.#emit({ t: 'roundEnded', reason, overtime: reached && leaders.length > 1 });
    if (reached && leaders.length === 1) this.#emit({ t: 'matchEnded', winner: leaders[0]! });
  }

  // ------------------------------------------------------------- triggers

  /**
   * Run until nothing is left to react to. Events come first, then bonus hands,
   * then watched values. So a card that is drawn, swapped and deflected in one
   * go counts as a single change to each hand.
   */
  *#settle(): Flow {
    for (let i = 0; i < MAX_CHAIN; i++) {
      const event = this.#inbox.shift();
      if (event) {
        yield* this.#fire(this.#listeners((t) => 'on' in t && t.on === event.t).map((h) => ({ ...h, cause: event })));
        continue;
      }
      if (this.#payBonusHands()) continue;
      const changes = this.#readWatches();
      if (changes.length === 0) return;
      yield* this.#fire(changes);
    }
    throw new Error('skill triggers never settled');
  }

  /** Matching triggers in seat order from whoever's turn it is, passives before prompts. */
  #listeners(match: (t: Trigger) => boolean): Omit<Hit, 'cause'>[] {
    const all = this.#seatsFrom(this.table.turn ?? this.table.host + 1).flatMap((seat) =>
      SKILLS[this.table.seats[seat]!.skill].triggers.filter(match).map((trigger) => ({ seat, trigger })),
    );
    return [...all.filter((h) => !h.trigger.ask), ...all.filter((h) => h.trigger.ask)];
  }

  *#fire(hits: Hit[]): Flow {
    for (const { seat, trigger, cause } of hits) {
      const g = this.#ctx(seat);
      const ready = (): boolean => trigger.when(g, cause);
      // An earlier reaction in this same list may have changed the answer.
      if (!ready()) continue;
      const { skill } = this.table.seats[seat]!;
      let choice: Choice | undefined;
      if (trigger.ask) {
        const cost = trigger.cost ?? ((): number => 1);
        if (!trigger.cost && g.uses < 1) continue;
        const cardId = trigger.about?.(cause);
        const [answer] = yield [
          {
            kind: 'react',
            seat,
            ms: this.state.rules.reactMs,
            skill,
            choices: trigger.ask(g, cause),
            about: cardId === undefined ? null : { seat: g.holderOf(cardId)!, cardId },
          },
        ];
        if (answer?.do !== 'pick' || !ready()) continue;
        choice = answer.choice;
        this.#pay(seat, skill, cost(choice), choice);
      }
      yield* trigger.run(g, cause, choice) ?? [];
    }
  }

  #readWatches(): Hit[] {
    const changed: Hit[] = [];
    for (const { seat, trigger } of this.#listeners((t) => 'watch' in t)) {
      if (!('watch' in trigger)) continue;
      const key = `${seat}:${trigger.id}`;
      const was = this.state.watched[key];
      const now = trigger.watch(this.#ctx(seat));
      if (now === was) continue;
      this.state.watched[key] = now;
      if (was !== undefined) changed.push({ seat, trigger, cause: { was, now, causes: this.#causes } });
    }
    this.#causes = new Set();
    return changed;
  }

  /** Blackjack or five cards made during play. Every hand of new cards pays, the same cards never twice. */
  #payBonusHands(): boolean {
    const { rules, table } = this.state;
    let paid = false;
    for (const seat of this.#seatsFrom(table.turn ?? 0)) {
      const hand = this.#hand(seat);
      const value = this.#value(seat);
      const kind =
        hand.length === 2 && value === BUST_OVER
          ? 'blackjack'
          : hand.length === 5 && value <= BUST_OVER
            ? 'fiveCards'
            : null;
      if (!kind || !this.#markPaid(seat)) continue;
      this.#reveal(hand.map((c) => c.id), kind);
      this.#gain(seat, rules[kind], kind);
      paid = true;
    }
    return paid;
  }

  #markPaid(seat: Seat): boolean {
    const key = this.#hand(seat)
      .map((c) => faceKey(c.face))
      .sort()
      .join();
    const paid = this.state.paidHands[seat]!;
    if (paid.includes(key)) return false;
    paid.push(key);
    return true;
  }

  // ------------------------------------------------------------- questions

  *#askAction(seat: Seat, battle: Seat[]): Flow<Answer> {
    const isHost = seat === this.table.host;
    const [answer] = yield [
      {
        kind: 'action',
        seat,
        ms: this.state.rules.actionMs,
        hit: this.state.deck.length > 0,
        stand: !isHost,
        battle,
        skill: this.#skillOption(seat),
      },
    ];
    return answer!;
  }

  #skillOption(seat: Seat): ActionAsk['skill'] {
    const g = this.#ctx(seat);
    const { active } = SKILLS[this.table.seats[seat]!.skill];
    if (!active) return { blocked: 'reactiveOnly' };
    if (!active.cost && g.uses < 1) return { blocked: 'noUses' };
    const choices = active.choices(g);
    return choices ? { choices } : { blocked: 'noTarget' };
  }

  #pay(seat: Seat, skill: SkillId, cost: number, choice: Choice): void {
    const uses = this.table.seats[seat]!.uses - cost;
    if (uses < 0) throw new Error(`seat ${seat} cannot afford ${skill}`);
    this.#causes.add(skill);
    this.#emit({
      t: 'skillUsed',
      seat,
      skill,
      uses,
      seats: choice.kind === 'seats' ? choice.seats : [],
      mode: choice.kind === 'mode' ? choice.mode : null,
    });
  }

  // --------------------------------------------------------------- effects

  /** The only way anything changes: apply, note who may know, queue for triggers. */
  #emit(event: TableEvent): void {
    applyEvent(this.table, event);
    count(this.state.tally, event);
    const viewers = this.table.seats.length + 1;
    this.#output.push({
      event,
      views: Array.from({ length: viewers }, (_, viewer) => redact(event, viewer, this.state.knownBy)),
    });
    this.#inbox.push(event);
  }

  #draw(seat: Seat, reason: DrawReason, face: Face = this.state.deck.pop()!): void {
    const { knownBy, foreseenBy } = this.state;
    const cardId = this.state.nextCardId++;
    const key = faceKey(face);
    // A rewind digs through the deck, so nobody can tell which card came out of it.
    const foreseen = reason === 'rewind' ? [] : (foreseenBy[key] ?? []);
    knownBy[cardId] = [seat, ...foreseen.filter((s) => s !== seat)];
    delete foreseenBy[key];
    this.#emit({ t: 'cardDrawn', seat, cardId, face, reason });
  }

  #reveal(ids: readonly number[], reason: RevealReason): void {
    const cards = ids
      .map((id) => findCard(this.table, id)!)
      // A skill shows its cards to the table even if one of them is already face-up.
      .filter(({ card }) => reason === 'skill' || !card.faceUp)
      .map(({ seat, card }) => ({ seat, cardId: card.id, face: card.face }));
    if (cards.length === 0) return;
    for (const { cardId } of cards) {
      this.state.knownBy[cardId] = [...this.table.seats.keys(), this.table.seats.length];
    }
    this.#emit({ t: 'cardsRevealed', cards, reason });
  }

  #gain(seat: Seat, amount: number, reason: PointReason): void {
    this.#emit({ t: 'pointsGained', seat, amount, points: this.table.seats[seat]!.points + amount, reason });
  }

  #learn(cardId: number, seat: Seat): void {
    const known = this.state.knownBy[cardId]!;
    if (!known.includes(seat)) known.push(seat);
  }

  #hand(seat: Seat): KnownCard[] {
    return this.table.seats[seat]!.hand as KnownCard[]; // the server's table has every face
  }

  #value(seat: Seat): number {
    return handValue(this.#hand(seat));
  }

  #seatsFrom(start: Seat): Seat[] {
    const n = this.table.seats.length;
    return Array.from({ length: n }, (_, i) => (start + i) % n);
  }

  #ctx(me: Seat): Ctx {
    const { state, table } = this;
    const seatState = table.seats[me]!;
    const emit = (event: TableEvent): void => this.#emit(event);
    const holderOf = (cardId: number): Seat | null => findCard(table, cardId)?.seat ?? null;
    const returnToDeck = (cardId: number, reason: 'skill' | 'rewind'): void => {
      const { seat, card } = findCard(table, cardId)!;
      state.deck.unshift(card.face!);
      delete state.knownBy[cardId];
      this.#emit({ t: 'cardReturned', seat, cardId, reason });
    };
    const timeModes = (): Mode[] => {
      const hand = this.#hand(me);
      const ranks = hand.map((c) => c.face.rank);
      const saved = seatState.snapshot?.ranks ?? null;
      const modes: Mode[] = [];
      if (hand.length > 0 && !(saved && sameRanks(saved, ranks))) modes.push('snapshot');
      if (saved && seatState.uses > 0 && (!sameRanks(saved, ranks) || hand.some((c) => c.bonus > 0))) {
        // Your current hand goes back first, so its cards are available too.
        const pool = countRanks([...ranks, ...state.deck.map((f) => f.rank)]);
        if ([...countRanks(saved)].every(([rank, n]) => (pool.get(rank) ?? 0) >= n)) modes.push('rewind');
      }
      return modes;
    };

    return {
      me,
      table,
      get uses() {
        return seatState.uses;
      },
      hand: (seat = me) => this.#hand(seat),
      value: (seat = me) => this.#value(seat),
      card: (cardId) => findCard(table, cardId)!.card as KnownCard,
      holderOf,
      seats: () => [...table.seats.keys()],
      timeModes,

      returnToDeck: (cardId) => returnToDeck(cardId, 'skill'),
      swap: (mine, theirs) => {
        const other = holderOf(theirs)!;
        this.#learn(mine, other);
        this.#learn(theirs, me);
        const face = (id: number): Face | null => findCard(table, id)!.card.face;
        this.#emit({
          t: 'cardsSwapped',
          a: { seat: me, cardId: mine, face: face(mine) },
          b: { seat: other, cardId: theirs, face: face(theirs) },
        });
      },
      move: (cardId, to) => {
        const { seat: from, card } = findCard(table, cardId)!;
        this.#learn(cardId, to);
        this.#emit({ t: 'cardMoved', from, to, cardId, face: card.face });
      },
      reveal: (ids, reason) => this.#reveal(ids, reason),
      hide: (ids) => {
        if (ids.length > 0) this.#emit({ t: 'cardsHidden', cardIds: [...ids] });
      },
      boost: (cardId, amount) => {
        const { seat, card } = findCard(table, cardId)!;
        this.#emit({ t: 'cardBoosted', seat, cardId, amount, bonus: card.bonus + amount });
      },
      peekCard: (cardId) => {
        const { seat, card } = findCard(table, cardId)!;
        this.#learn(cardId, me);
        this.#emit({ t: 'cardPeeked', viewer: me, seat, cardId, face: card.face });
      },
      peekDeck: function* (n) {
        const faces = state.deck.slice(-n).reverse();
        for (const face of faces) (state.foreseenBy[faceKey(face)] ??= []).push(me);
        emit({ t: 'deckPeeked', viewer: me, faces });
        yield [{ kind: 'look', seat: me, ms: state.rules.lookMs, skill: seatState.skill, faces }];
      },
      gainUses: (amount) => this.#emit({ t: 'usesGained', seat: me, amount, uses: seatState.uses + amount }),
      snapshot: () =>
        this.#emit({ t: 'snapshotTaken', seat: me, ranks: this.#hand(me).map((c) => c.face.rank) }),
      rewind: () => {
        const wanted = [...seatState.snapshot!.ranks!];
        for (const id of this.#hand(me).map((c) => c.id)) returnToDeck(id, 'rewind');
        for (const rank of wanted) {
          // From the bottom up, so the cards just returned come back first.
          const i = state.deck.findIndex((f) => f.rank === rank);
          this.#draw(me, 'rewind', state.deck.splice(i, 1)[0]!);
        }
      },

      askEach: function* (questions) {
        const answers = yield questions.map((q) => ({
          kind: 'pick' as const,
          seat: q.seat,
          ms: state.rules.pickMs,
          skill: seatState.skill,
          step: q.step,
          by: me,
          choices: q.choices,
        }));
        return answers.map((a) => (a as { choice: Choice }).choice);
      },
    };
  }
}

function count(tally: Tally[], e: TableEvent): void {
  if (e.t === 'skillUsed') tally[e.seat]!.skills++;
  if (e.t === 'pointsGained') {
    if (e.reason === 'blackjack' || e.reason === 'hostBlackjack') tally[e.seat]!.blackjacks++;
    if (e.reason === 'fiveCards') tally[e.seat]!.fiveCards++;
  }
  if (e.t === 'battleResolved') {
    for (const [seat, value] of [[e.host, e.hostValue], [e.foe, e.foeValue]] as const) {
      const mine = tally[seat]!;
      if (value > BUST_OVER) mine.busts++;
      if (e.winner === null) mine.tied++;
      else if (e.winner === seat) mine.won++;
      else mine.lost++;
    }
  }
}
