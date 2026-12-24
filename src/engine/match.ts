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
import { battleValue, faceKey, freshDeck, handValue, sameRanks, countRanks, BUST_OVER, type Face } from './cards.ts';
import { isLegal, type ActionAsk, type Answer, type Ask, type Choice, type ChoiceSpec } from './asks.ts';
import { MINIGAME_IDS, rewardsOf } from './minigames/index.ts';
import { randomInt, seedRng, shuffle, type RngState } from './rng.ts';
import { DEFAULT_RULES, type Rules } from './rules.ts';
import type { Ctx, Flow, KnownCard, Trigger, Watched } from './skill.ts';
import { onHand, SKILLS } from './skills/index.ts';
import {
  applyEvent,
  emptyTable,
  findCard,
  SKILL_IDS,
  type BonusHand,
  type DeckEnd,
  type Disguise,
  type DrawReason,
  type EventOf,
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
export const ENGINE_VERSION = 7;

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
  /** What each seat picks its skill from this round, or null when everyone keeps theirs. Secret, see `dealOffers`. */
  offers: SkillId[][] | null;
  /** Secret. The last card is the top of the deck. */
  deck: Face[];
  rng: RngState;
  nextCardId: number;
  nextAskId: number;
  /** Who has seen each card in play. Index `seats.length` stands for spectators. */
  knownBy: Record<number, number[]>;
  /** Who knows where a card lies in the deck, by its face. They recognise it once it is drawn. */
  foreseenBy: Record<string, number[]>;
  /** Last settled value of every `onChange` trigger. */
  watched: Record<string, Watched>;
  /** Bonus hands each player has already had this round, by the actual cards in them. */
  paidHands: string[][];
  /** Whose cards a skill has changed since their last turn began. A good hand is not down to luck alone then. */
  helped: boolean[];
  /** Bonuses each player has been paid this round for hands that a skill had a part in. */
  helpedTo: BonusHand[][];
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
  /** Set when the trigger belongs to a skill the player only pretends to have. */
  worn: Disguise | null;
  cause: unknown;
}

/** Far above anything the skills can chain. Reaching it means two triggers feed each other. */
const MAX_CHAIN = 500;

export function newMatchState(options: { seats?: number; key: readonly number[]; rules?: Partial<Rules> }): MatchState {
  const seats = options.seats ?? 4;
  const state: MatchState = {
    rules: { ...DEFAULT_RULES, ...options.rules },
    table: emptyTable(seats),
    offers: null,
    deck: [],
    rng: seedRng(options.key),
    nextCardId: 1,
    nextAskId: 1,
    knownBy: {},
    foreseenBy: {},
    watched: {},
    paidHands: [],
    helped: [],
    helpedTo: [],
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
  // Whoever is trying out a minigame has the first turn, so that they need not wait for it.
  const eager = rules.rigged && rules.rigged !== 'never' ? rules.rigged.seat : null;
  const host = !first ? (table.host + 1) % count : eager === null ? randomInt(rng, count) : (eager + count - 1) % count;
  state.offers = first || rules.shuffleSkills ? dealOffers(state, host) : null;
  state.deck = shuffle(rng, freshDeck());
  state.knownBy = {};
  state.foreseenBy = {};
  state.watched = {};
  forgetBonuses(state);
  applyEvent(table, { t: 'roundStarted', round: table.round + 1, host, draft: state.offers !== null });
}

/**
 * What everyone picks from. No skill is offered to two people. One that needs a disguise always comes together with
 * one of its disguises: whoever is offered a skill and turns it down knows that nobody can have it.
 */
function dealOffers({ rng, rules, table }: MatchState, host: Seat): SkillId[][] {
  const { rigged, skillChoices: each } = rules;
  // Nobody can cancel a minigame that is being tried out.
  const missing: SkillId | null = rigged && (rigged === 'never' ? 'anhEm' : 'batBai');
  const inPlay = SKILL_IDS.filter((id) => (rules.shuffleSkills || !SKILLS[id].neverHost) && id !== missing);
  for (;;) {
    const ids = shuffle(rng, inPlay);
    ids.slice(0, table.seats.length * each).forEach((id, i) => {
      const { disguises } = SKILLS[id];
      const start = i - (i % each);
      if (!disguises || ids.slice(start, start + each).some((other) => disguises.includes(other))) return;
      const beside = i === start ? i + 1 : start;
      const mask = ids.indexOf(disguises[randomInt(rng, disguises.length)]!);
      [ids[beside], ids[mask]] = [ids[mask]!, ids[beside]!];
    });
    const offers = table.seats.map((_, seat) => ids.slice(seat * each, (seat + 1) * each));
    if (offers[host]!.some((id) => SKILLS[id].neverHost)) continue; // shuffled again until it fits
    if (!rigged || rigged === 'never') return offers;
    if (offers[rigged.seat]!.includes('anhEm')) return offers.with(rigged.seat, ['anhEm']);
  }
}

function forgetBonuses(state: MatchState): void {
  const { seats } = state.table;
  state.paidHands = seats.map(() => []);
  state.helped = seats.map(() => false);
  state.helpedTo = seats.map(() => []);
}

/** Same round, host and points with fresh cards: players have already seen some of the old ones. */
function redeal(state: MatchState): MatchState {
  const { table, rules } = state;
  state.offers = table.round === 1 || rules.shuffleSkills ? dealOffers(state, table.host) : null;
  state.deck = shuffle(state.rng, freshDeck());
  forgetBonuses(state);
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
    base.rules = { ...DEFAULT_RULES, ...base.rules, uses: { ...DEFAULT_RULES.uses, ...base.rules.uses } }; // a rule added since then gets its default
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
      draft: this.state.offers !== null,
    });
    yield* this.#dealSkills();

    const order = this.#seatsFrom(host + 1); // the host is last
    for (let i = 0; i < 2; i++) for (const seat of order) this.#draw(seat, 'deal');
    this.#readWatches(); // the deal is the baseline, not a change

    if (this.#payDealtBlackjacks(order)) {
      this.#endRound('hostBlackjack');
      return;
    }

    this.#emit({ t: 'handsDealt' });
    yield* this.#settle();
    this.#emit({ t: 'playStarted' });
    yield* this.#settle();
    for (const seat of order) {
      if (seat !== host && table.seats[seat]!.status !== 'out') yield* this.#playerTurn(seat);
    }
    yield* this.#hostTurn(order.filter((s) => s !== host));
    this.#endRound('battles');
  }

  /** Everyone picks at the same time, and the table sees nothing until the last one is done. */
  *#dealSkills(): Flow {
    const { table } = this;
    const { offers, rules } = this.state;
    let skills = table.seats.map((s) => s.skill);
    if (offers) {
      skills = offers.map((options) => options[0]!);
      const asked = offers.flatMap((options, seat) => (options.length > 1 ? [seat] : []));
      const answers = asked.length === 0 ? [] : yield asked.map((seat) => ({ kind: 'draft', seat, ms: rules.draftMs, options: offers[seat]! }));
      asked.forEach((seat, i) => {
        const answer = answers[i]!;
        if (answer.do === 'draft') skills[seat] = answer.skill;
      });
    }
    this.#emit({
      t: 'skillsDealt',
      skills,
      uses: skills.map((id) => rules.uses[id]),
      // It hides behind the skill its owner turned down. Nobody else was offered that one, so nobody can tell.
      disguises: skills.map((id, seat) => {
        const skill = SKILLS[id].disguises?.find((d) => offers?.[seat]!.includes(d));
        return skill ? { skill, uses: rules.uses[skill] } : null;
      }),
    });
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
      if (answer.do !== 'battle') {
        yield* this.#hitOrSkill(host, answer);
        continue;
      }
      yield* this.#battle(answer.seat);
      if (seats[answer.seat]!.battled) continue;
      // Beaten, and yet to be battled again. They play a whole turn first, and then the host goes on.
      yield* this.#playerTurn(answer.seat);
      this.#emit({ t: 'turnResumed', seat: host });
      yield* this.#settle();
    }
  }

  *#hitOrSkill(seat: Seat, answer: Answer): Flow {
    if (answer.do === 'hit') {
      this.#causes.add('hit');
      this.#draw(seat, 'hit');
    } else if (answer.do === 'skill') {
      const { skill, worn } = onHand(this.table.seats[seat]!);
      const active = SKILLS[skill].active!;
      if (yield* this.#use(seat, skill, active.cost?.(answer.choice) ?? 1, answer.choice)) {
        yield* active.run(this.#ctx(seat, worn), answer.choice) ?? [];
      }
    }
    yield* this.#settle();
  }

  *#battle(foe: Seat): Flow {
    const { host, seats } = this.table;
    const { rules } = this.state;
    const { halved } = seats[foe]!;
    this.#emit({ t: 'battleStarted', host, foe });
    this.#reveal([...this.#hand(host), ...this.#hand(foe)].map((c) => c.id), 'battle');
    const hostValue = this.#value(host);
    const { value: foeValue, total } = battleValue(this.#hand(foe), halved);
    // A bust hand is worth less than any other, and two busts tie.
    const score = (value: number): number => (value > BUST_OVER ? 0 : value);
    const diff = score(hostValue) - score(foeValue);
    const winner = diff === 0 ? null : diff > 0 ? host : foe;
    this.#emit({ t: 'battleResolved', host, foe, hostValue, foeValue, halfOf: halved ? total : null, winner });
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
    for (const seat of this.#seatsFrom(0)) this.#unmask(seat); // whoever got away with it still gets found out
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
    const all = this.#seatsFrom(this.table.turn ?? this.table.host + 1).flatMap((seat) => {
      const { skill, disguise } = this.table.seats[seat]!;
      const of = (id: SkillId, worn: Disguise | null) => SKILLS[id].triggers.filter(match).map((trigger) => ({ seat, trigger, worn }));
      return [...of(skill, null), ...(disguise ? of(disguise.skill, disguise) : [])];
    });
    return [...all.filter((h) => !h.trigger.ask), ...all.filter((h) => h.trigger.ask)];
  }

  *#fire(hits: Hit[]): Flow {
    for (const { seat, trigger, worn, cause } of hits) {
      const g = this.#ctx(seat, worn);
      const ready = (): boolean => trigger.when(g, cause);
      // An earlier reaction in this same list may have changed the answer.
      if (!ready()) continue;
      const skill = worn?.skill ?? this.table.seats[seat]!.skill;
      const cost = trigger.cost ?? ((): number => (trigger.ask ? 1 : 0));
      let choice: Choice | undefined;
      if (trigger.ask) {
        if (!trigger.cost && g.uses < 1) continue;
        const cardId = trigger.about?.(cause);
        const choices = trigger.ask(g, cause);
        const [answer] = yield [
          {
            kind: 'react',
            seat,
            ms: this.state.rules.reactMs,
            skill,
            choices: worn ? forFree(choices, cost) : choices,
            about: cardId === undefined ? null : { seat: g.holderOf(cardId)!, cardId },
            ...(worn && { decoy: true }),
          },
        ];
        if (answer?.do !== 'pick' || !ready()) continue;
        choice = answer.choice;
      }
      if ((trigger.ask || trigger.cost) && !(yield* this.#use(seat, skill, cost(choice), choice))) continue;
      yield* trigger.run(g, cause, choice) ?? [];
    }
  }

  #readWatches(): Hit[] {
    const changed: Hit[] = [];
    for (const { seat, trigger, worn } of this.#listeners((t) => 'watch' in t)) {
      if (!('watch' in trigger)) continue;
      const key = `${seat}:${trigger.id}`;
      const was = this.state.watched[key];
      const now = trigger.watch(this.#ctx(seat, worn));
      if (now === was) continue;
      this.state.watched[key] = now;
      if (was !== undefined) changed.push({ seat, trigger, worn, cause: { was, now, causes: this.#causes } });
    }
    this.#causes = new Set();
    return changed;
  }

  /**
   * Blackjack or five cards made during play. The same cards never pay twice. Whatever a player was dealt or
   * hit pays every time, but once a skill had a part in it, each of the two only pays so often in a round.
   */
  #payBonusHands(): boolean {
    const { rules, table, helped, helpedTo } = this.state;
    let news = false;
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
      news = true;
      if (helped[seat]) {
        const had = helpedTo[seat]!;
        if (had.filter((k) => k === kind).length >= rules.helpedBonuses) {
          this.#emit({ t: 'bonusRefused', seat, hand: kind });
          continue;
        }
        had.push(kind);
      }
      this.#reveal(hand.map((c) => c.id), kind);
      this.#gain(seat, rules[kind], kind);
    }
    return news;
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
    const { skill, worn } = onHand(this.table.seats[seat]!);
    const { active, counter, triggers } = SKILLS[skill];
    const g = this.#ctx(seat, worn);
    if (!active) return { blocked: counter || triggers.some((t) => t.ask) ? 'reactiveOnly' : 'automatic' };
    if (!active.cost && g.uses < 1) return { blocked: 'noUses' };
    const all = active.choices(g);
    const choices = all && worn ? forFree(all, active.cost) : all;
    return choices && !isEmpty(choices) ? { choices } : { blocked: 'noTarget' };
  }

  /**
   * Pays for a skill. Returns false when somebody cancels it: then it has no
   * effect, and the use is gone all the same.
   */
  *#use(seat: Seat, skill: SkillId, cost: number, choice?: Choice): Flow<boolean> {
    if (cost > 0) this.#unmask(seat);
    this.#pay(seat, skill, cost, choice);
    if (cost === 0) return true; // what is free cannot be cancelled
    for (const other of this.#seatsFrom(seat + 1)) {
      const { counter, id } = SKILLS[this.table.seats[other]!.skill];
      const g = this.#ctx(other);
      if (other === seat || !counter || g.uses < 1 || !counter.when(g)) continue;
      const [answer] = yield [
        { kind: 'react', seat: other, ms: this.state.rules.reactMs, skill: id, choices: counter.ask(g), about: null, against: { seat, skill } },
      ];
      if (answer?.do !== 'pick') continue;
      this.#pay(other, id, 1, answer.choice);
      counter.run(g, answer.choice);
      this.#emit({ t: 'skillCancelled', seat, skill, by: other });
      return false;
    }
    return true;
  }

  #pay(seat: Seat, skill: SkillId, cost: number, choice?: Choice): void {
    const uses = this.table.seats[seat]!.uses - cost;
    if (uses < 0) throw new Error(`seat ${seat} cannot afford ${skill}`);
    this.#causes.add(skill);
    this.#emit({
      t: 'skillUsed',
      seat,
      skill,
      uses,
      seats: choice?.kind === 'seats' ? choice.seats : [],
      mode: choice?.kind === 'mode' ? choice.mode : null,
    });
  }

  /** Tells the table what somebody in disguise really is. */
  #unmask(seat: Seat): void {
    const { skill, uses, disguise } = this.table.seats[seat]!;
    if (disguise) this.#emit({ t: 'unmasked', seat, skill, uses, was: disguise.skill });
  }

  // --------------------------------------------------------------- effects

  /** The only way anything changes: apply, note who may know, queue for triggers. */
  #emit(event: TableEvent): void {
    const before = this.#hands();
    applyEvent(this.table, event);
    count(this.state.tally, event);
    if (event.t === 'turnStarted') this.state.helped[event.seat] = false;
    // Cards come and go by themselves only by being dealt or hit. Anything else that changes a hand is a skill.
    const luck = event.t === 'cardDrawn' && (event.reason === 'deal' || event.reason === 'hit');
    if (!luck) this.#hands().forEach((hand, seat) => hand !== before[seat] && (this.state.helped[seat] = true));
    const viewers = this.table.seats.length + 1;
    this.#output.push({
      event,
      views: Array.from({ length: viewers }, (_, viewer) => redact(event, viewer, this.state)),
    });
    this.#inbox.push(event);
  }

  #draw(seat: Seat, reason: DrawReason): void {
    const { deck } = this.state;
    const from = (reason === 'hit' && SKILLS[this.table.seats[seat]!.skill].drawsFrom) || 'top';
    this.#take(seat, from === 'top' ? deck.pop()! : deck.shift()!, reason, from);
  }

  /** A card that has just left the deck goes to somebody's hand. Whoever knew where it lay knows it now. */
  #take(seat: Seat, face: Face, reason: DrawReason, from: DeckEnd | null): void {
    const { knownBy, foreseenBy } = this.state;
    const cardId = this.state.nextCardId++;
    const key = faceKey(face);
    knownBy[cardId] = [...new Set([seat, ...(foreseenBy[key] ?? [])])];
    delete foreseenBy[key];
    this.#emit({ t: 'cardDrawn', seat, cardId, face, reason, from });
  }

  #reveal(ids: readonly number[], reason: RevealReason): void {
    const cards = ids
      .map((id) => findCard(this.table, id)!)
      // A skill shows its cards to the table even if one of them is already face-up.
      .filter(({ card }) => reason === 'skill' || !card.faceUp)
      .map(({ seat, card }) => ({ seat, cardId: card.id, face: card.face }));
    if (cards.length === 0) return;
    for (const { cardId } of cards) this.state.knownBy[cardId] = this.#everyone();
    this.#emit({ t: 'cardsRevealed', cards, reason });
  }

  /** All seats, and the spectators. */
  #everyone(): number[] {
    return [...this.table.seats.keys(), this.table.seats.length];
  }

  #gain(seat: Seat, amount: number, reason: PointReason): void {
    this.#emit({ t: 'pointsGained', seat, amount, points: this.table.seats[seat]!.points + amount, reason });
  }

  #learn(cardId: number, seat: Seat): void {
    const known = this.state.knownBy[cardId]!;
    if (!known.includes(seat)) known.push(seat);
  }

  /** Every hand as one text, to see which ones an event has changed. */
  #hands(): string[] {
    return this.table.seats.map(({ hand }) => hand.map((c) => `${c.id}+${c.bonus}`).join());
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

  /**
   * `worn` is the false skill this context is for. Its code runs as if it were
   * real, down to the events the table sees, but its owner learns nothing from it.
   */
  #ctx(me: Seat, worn: Disguise | null = null): Ctx {
    const { state, table } = this;
    const { rules, knownBy, foreseenBy } = state;
    const seatState = table.seats[me]!;
    const emit = (event: TableEvent): void => this.#emit(event);
    const gain = (seat: Seat, amount: number, reason: PointReason): void => this.#gain(seat, amount, reason);
    const usesLeft = (): number => (worn ?? seatState).uses;
    const holderOf = (cardId: number): Seat | null => findCard(table, cardId)?.seat ?? null;
    const returnToDeck = (cardId: number, to: DeckEnd, reason: EventOf<'cardReturned'>['reason']): void => {
      const { seat, card } = findCard(table, cardId)!;
      const face = card.face!;
      if (to === 'top') state.deck.push(face);
      else state.deck.unshift(face);
      foreseenBy[faceKey(face)] = knownBy[cardId]!;
      delete knownBy[cardId];
      this.#emit({ t: 'cardReturned', seat, cardId, to, reason });
    };
    const timeModes = (): Mode[] => {
      const hand = this.#hand(me);
      const ranks = hand.map((c) => c.face.rank);
      const saved = seatState.snapshot?.ranks ?? null;
      const modes: Mode[] = [];
      if (hand.length > 0 && !(saved && sameRanks(saved, ranks))) modes.push('snapshot');
      if (saved && usesLeft() > 0 && (!sameRanks(saved, ranks) || hand.some((c) => c.bonus !== 0))) {
        // Your current hand goes back first, so its cards are available too.
        const pool = countRanks([...ranks, ...state.deck.map((f) => f.rank)]);
        if ([...countRanks(saved)].every(([rank, n]) => (pool.get(rank) ?? 0) >= n)) modes.push('rewind');
      }
      return modes;
    };

    return {
      me,
      table,
      rules,
      get uses() {
        return usesLeft();
      },
      hand: (seat = me) => this.#hand(seat),
      value: (seat = me) => this.#value(seat),
      card: (cardId) => findCard(table, cardId)!.card as KnownCard,
      holderOf,
      seats: () => [...table.seats.keys()],
      timeModes,

      returnToDeck: (cardId, to = 'bottom') => returnToDeck(cardId, to, 'skill'),
      draw: (count) => {
        for (let i = 0; i < count && state.deck.length > 0; i++) this.#draw(me, 'extra');
      },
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
      lend: (mine, theirs, amount) => {
        const changed = (id: number, by: number) => {
          const { seat, card } = findCard(table, id)!;
          return { seat, cardId: id, bonus: card.bonus + by };
        };
        this.#emit({ t: 'pointsLent', from: changed(mine, -amount), to: changed(theirs, amount), amount });
      },
      pool: (ids) => {
        for (const id of ids) this.#learn(id, me);
        const cards = ids.map((id) => ({ seat: holderOf(id)!, cardId: id, face: findCard(table, id)!.card.face }));
        this.#emit({ t: 'cardsPooled', by: me, cards });
      },
      takeFromPool: (cardId) => {
        const { face } = table.pool!.cards.find((c) => c.id === cardId)!;
        knownBy[cardId] = this.#everyone();
        this.#emit({ t: 'poolTaken', seat: me, cardId, face: face! });
      },
      dealPool: (seats) => {
        const left = table.pool!.cards.slice();
        const cards = shuffle(state.rng, left).map(({ id, face, bonus }, i) => {
          const seat = seats[i]!;
          const cardId = state.nextCardId++;
          // A single card cannot get mixed up with another, so whoever knew it still does.
          knownBy[cardId] = [...new Set([seat, ...(left.length === 1 ? knownBy[id]! : [])])];
          delete knownBy[id];
          return { seat, cardId, face, bonus };
        });
        this.#emit({ t: 'poolDealt', cards });
      },
      peekCard: (cardId) => {
        const { seat, card } = findCard(table, cardId)!;
        if (!worn) this.#learn(cardId, me);
        this.#emit({ t: 'cardPeeked', viewer: me, seat, cardId, face: worn ? null : card.face });
      },
      peekDeck: function* (n) {
        const top = state.deck.slice(-n).reverse();
        if (!worn) for (const face of top) (foreseenBy[faceKey(face)] ??= []).push(me);
        const faces = worn ? top.map(() => null) : top;
        emit({ t: 'deckPeeked', viewer: me, faces });
        yield [{ kind: 'look', seat: me, ms: rules.lookMs, skill: (worn ?? seatState).skill, faces, ...(worn && { decoy: true }) }];
      },
      gainUses: (amount) => this.#emit({ t: 'usesGained', seat: me, amount, uses: seatState.uses + amount }),
      snapshot: () =>
        this.#emit({ t: 'snapshotTaken', seat: me, ranks: this.#hand(me).map((c) => c.face.rank) }),
      rewind: () => {
        const wanted = [...seatState.snapshot!.ranks!];
        for (const id of this.#hand(me).map((c) => c.id)) returnToDeck(id, 'bottom', 'rewind');
        // This digs through the deck, and from then on nobody can tell what is where.
        for (const key of Object.keys(foreseenBy)) delete foreseenBy[key];
        for (const rank of wanted) {
          // From the bottom up, so the cards just returned come back first.
          const i = state.deck.findIndex((f) => f.rank === rank);
          this.#take(me, state.deck.splice(i, 1)[0]!, 'rewind', null);
        }
      },
      rematch: () => {
        for (const id of this.#hand(me).map((c) => c.id)) returnToDeck(id, 'bottom', 'rematch');
        for (let i = 0; i < 2 && state.deck.length > 0; i++) this.#draw(me, 'extra');
        this.#emit({ t: 'rematch', seat: me });
      },

      minigame: function* () {
        const rigged = rules.rigged === 'never' ? null : rules.rigged;
        const game = rigged?.game ?? MINIGAME_IDS[randomInt(state.rng, MINIGAME_IDS.length)]!;
        emit({ t: 'minigameStarted', game, seed: randomInt(state.rng, 2 ** 32), playMs: rules.minigameMs });
        const ms = rules.countdownMs + rules.minigameMs;
        const answers = yield table.seats.map((_, seat) => ({ kind: 'game' as const, seat, ms, skill: seatState.skill }));
        const scores = answers.map((a) => (a as { score: number }).score);
        const rewards = rewardsOf(scores, rules.minigamePoints);
        emit({ t: 'minigameEnded', game, scores, rewards });
        const best = [...rewards.keys()].filter((seat) => rewards[seat]! > 0).sort((a, b) => rewards[b]! - rewards[a]!);
        for (const seat of best) gain(seat, rewards[seat]!, 'minigame');
      },

      askEach: function* (questions) {
        const answers = yield questions.map(({ ms = rules.pickMs, ...q }) => ({ kind: 'pick' as const, skill: seatState.skill, by: me, ms, ...q }));
        return answers.map((a) => (a as { choice: Choice }).choice);
      },
    };
  }
}

const isEmpty = (spec: ChoiceSpec): boolean => (spec.kind === 'card' ? spec.cards : spec.kind === 'seats' ? spec.seats : spec.modes).length === 0;

/** What a disguise can really do. It never pays, so that is only what costs nothing. */
function forFree(spec: ChoiceSpec, cost: (choice: Choice) => number = () => 1): ChoiceSpec {
  switch (spec.kind) {
    case 'mode':
      return { ...spec, modes: spec.modes.filter((mode) => cost({ kind: 'mode', mode }) === 0) };
    case 'card':
      return { ...spec, cards: spec.cards.filter((card) => cost({ kind: 'card', card }) === 0) };
    case 'seats':
      return { ...spec, seats: spec.seats.filter((seat) => cost({ kind: 'seats', seats: [seat] }) === 0) };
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
