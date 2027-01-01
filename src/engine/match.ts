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
import { battleValue, bonusHand, cardValue, faceKey, flawOf, freshDeck, handValue, sameRanks, countRanks, BUST_OVER, type Face, type Flaw, type Played, type Rank } from './cards.ts';
import { isLegal, type ActionAsk, type Answer, type Ask, type Choice, type ChoiceSpec, type ReactAsk } from './asks.ts';
import { rewardsOf } from './minigames/index.ts';
import { randomInt, seedRng, shuffle, type RngState } from './rng.ts';
import { DEFAULT_RULES, leastOf, type Rules } from './rules.ts';
import { cardIn, modeIn, seatsIn, type Ctx, type Flow, type KnownCard, type Question, type Signal, type Trigger, type Watched } from './skill.ts';
import { onHand, SKILLS } from './skills/index.ts';
import {
  applyEvent,
  emptyTable,
  findCard,
  SKILL_IDS,
  type BonusHand,
  type DebtReason,
  type DeckEnd,
  type Deed,
  type Disguise,
  type DrawReason,
  type EventOf,
  type Mode,
  type PointReason,
  type RevealReason,
  type Seat,
  type SkillId,
  type Tag,
  type Table,
  type TableEvent,
} from './table.ts';
import { redact } from './view.ts';

/** Bump when a change would make old answers replay differently. */
export const ENGINE_VERSION = 20;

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
  /** Who can tell where a card lies that Tiên Tri has put there, by its face. Anybody else may know the card, but not its place. */
  laidFor: Record<string, number[]>;
  /** Last settled value of every `onChange` trigger. */
  watched: Record<string, Watched>;
  /** Bonus hands each player has already had this round, by the actual cards in them. */
  paidHands: string[][];
  /** Whose cards a skill has changed since their last turn began. A good hand is not down to luck alone then. */
  helped: boolean[];
  /** How many hands that a skill had a part in have paid each player this round. */
  helpedTo: number[];
  /** Those that did not, because there had been enough of them. Written like `paidHands`. */
  refusedHands: string[][];
  /** What happens only once a round and already has. */
  fired: string[];
  /** Several players led with enough points when everyone had been the host equally often. From then on every round can be the last one. */
  overtime: boolean;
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
    laidFor: {},
    watched: {},
    paidHands: [],
    helped: [],
    helpedTo: [],
    refusedHands: [],
    fired: [],
    overtime: false,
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
  state.laidFor = {};
  state.watched = {};
  state.fired = [];
  forgetBonuses(state);
  applyEvent(table, { t: 'roundStarted', round: table.round + 1, host, draft: state.offers !== null });
}

/**
 * What everyone picks from. No skill is offered to two people. One that needs a disguise always comes together with
 * one of its disguises: whoever is offered a skill and turns it down knows that nobody can have it.
 */
function dealOffers(state: MatchState, host: Seat): SkillId[][] {
  const { gifts } = state.rules;
  const offers = shuffleOffers(state, host);
  if (!gifts) return offers;
  // Whoever is trying out a skill has it for certain, and nobody else is offered it.
  const given = gifts.map((id, seat) => (id && !(seat === host && SKILLS[id].neverHost) ? id : null));
  return offers.map((own, seat) => {
    const id = given[seat];
    if (id) return SKILLS[id].disguises ? [id, SKILLS[id].disguises.find((d) => !given.includes(d))!] : [id];
    const left = own.filter((o) => !given.includes(o));
    return left.length > 0 ? left : [SKILL_IDS.find((o) => !given.includes(o) && !offers.flat().includes(o) && !SKILLS[o].neverHost)!];
  });
}

function shuffleOffers({ rng, rules, table }: MatchState, host: Seat): SkillId[][] {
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
  state.helpedTo = seats.map(() => 0);
  state.refusedHands = seats.map(() => []);
}

/** Same round, host and points with fresh cards: players have already seen some of the old ones. */
function redeal(state: MatchState): MatchState {
  const { table, rules } = state;
  state.offers = table.round === 1 || rules.shuffleSkills ? dealOffers(state, table.host) : null;
  state.deck = shuffle(state.rng, freshDeck());
  state.foreseenBy = {};
  state.laidFor = {}; // saves from before version 13 have none
  state.fired = [];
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
  #inbox: (TableEvent | Signal)[] = [];
  #causes = new Set<SkillId | 'hit'>();
  /** A card that was hit, until the first question after that. It is still on its way. */
  #inAir: number | null = null;
  /** Giao Kèo: what is owed for cards that have just gone into the deck. Paid once whatever took them there is done. */
  #dues: { from: Seat; to: Seat }[] = [];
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
    this.#inAir = null;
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
      if (seat !== host && table.seats[seat]!.status === 'waiting') yield* this.#playerTurn(seat); // not after a hand that was paid at once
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

  /** A Xì dách or a Xì bành. True when the host was dealt one, which ends the round on the spot. */
  #payDealtBlackjacks(order: Seat[]): boolean {
    const { table, rules } = this.state;
    const asHost = { blackjack: 'hostBlackjack', twoAces: 'hostTwoAces' } as const;
    let over = false;
    for (const seat of order) {
      const kind = bonusHand(this.#hand(seat));
      if (kind === null || kind === 'fiveCards') continue;
      this.#markPaid(seat);
      this.#emit({ t: 'dealtBlackjack', seat });
      this.#reveal(this.#hand(seat).map((c) => c.id), kind);
      const reason = seat === table.host ? asHost[kind] : kind;
      this.#gain(seat, rules[reason], reason);
      over ||= seat === table.host;
    }
    return over;
  }

  *#playerTurn(seat: Seat): Flow {
    yield* this.#signal({ t: 'turnNext', seat });
    this.#emit({ t: 'turnStarted', seat, role: 'player' });
    yield* this.#settle();
    yield* this.#possess(seat);
    while (!this.#invincible(seat)) {
      const answer = yield* this.#askAction(seat, []);
      if (answer.do === 'stand') break;
      yield* this.#hitOrSkill(seat, answer);
    }
    this.#emit({ t: 'stood', seat, ...(this.#invincible(seat) && { invincible: true }) });
    yield* this.#settle();
  }

  *#hostTurn(others: Seat[]): Flow {
    const { host, seats } = this.table;
    const left = (): Seat[] => others.filter((s) => !seats[s]!.battled);
    yield* this.#signal({ t: 'turnNext', seat: host });
    this.#emit({ t: 'turnStarted', seat: host, role: 'host' });
    yield* this.#settle();
    yield* this.#possess(host);
    while (left().length > 0) {
      const answer = yield* this.#askAction(host, left());
      if (answer.do === 'battle') yield* this.#meet(answer.seat);
      else yield* this.#hitOrSkill(host, answer);
    }
  }

  /** The host takes on a player, with everything that can come before and after a battle. */
  *#meet(foe: Seat, stakes = 1): Flow {
    const { host, seats } = this.table;
    const { rules } = this.state;
    yield* this.#swingScythe();
    if (this.#invincible(foe)) stakes = 1; // she can have brought them a Xì bành. Once they have said yes it stays at that
    if (stakes > 1) {
      const [answer] = yield* this.#askEach(host, host, [
        { seat: foe, step: 'stake', ms: rules.answerMs, choices: { kind: 'mode', modes: ['accept', 'fold'] }, fallback: { kind: 'mode', mode: 'accept' } },
      ]);
      if (modeIn(answer) === 'fold') {
        this.#emit({ t: 'battleFolded', host, foe });
        this.#owe(foe, host, rules.foldPoints, 'fold');
        return yield* this.#settle();
      }
      yield* this.#pressure(host, foe);
    }
    if (seats[foe]!.skill === 'khoMau') yield* this.#pressure(foe, host);
    yield* this.#signal({ t: 'battleNext', a: host, b: foe });
    yield* this.#battle(foe, stakes);
    // Beaten, and yet to be battled again. They play a whole turn first, and then the host goes on. Not with a Xì bành among the new cards.
    if (seats[foe]!.battled || this.#invincible(foe)) return;
    yield* this.#playerTurn(foe);
    this.#emit({ t: 'turnResumed', seat: host });
    yield* this.#settle();
  }

  /**
   * Áp Chế: whoever has Khô Máu can add points to one hand and take some off one, before anybody gets to change their
   * cards. That does not help, because the points are on the hand as a whole. Nothing goes on a Xì bành, and against one nothing helps.
   */
  *#pressure(by: Seat, foe: Seat): Flow {
    if (this.#invincible(by) || this.#invincible(foe)) return;
    const { answerMs, pressure } = this.state.rules;
    const choice = yield* this.#offer(by, 'khoMau', { seat: by, step: 'tags', ms: answerMs, choices: { kind: 'tags', seats: [by, foe], amount: pressure }, target: foe });
    if (choice?.kind !== 'tags') return;
    const tags: Tag[] = [...(choice.plus === null ? [] : [{ seat: choice.plus, amount: pressure }]), ...(choice.minus === null ? [] : [{ seat: choice.minus, amount: -pressure }])];
    if (tags.length > 0) this.#emit({ t: 'handsTagged', by, tags });
  }

  #tagged(): { tags?: Tag[] } {
    const { tags } = this.table;
    return tags.length > 0 ? { tags } : {};
  }

  /** What a hand counts for once everything is on it. */
  #final(seat: Seat): Final {
    if (this.#invincible(seat)) return { seat, value: BUST_OVER, total: BUST_OVER, flaw: null, invincible: true };
    const { value: plain, total } = battleValue(this.#hand(seat), this.table.seats[seat]!.halved);
    const extra = this.table.tags.reduce((sum, tag) => sum + (tag.seat === seat ? tag.amount : 0), 0);
    const value = Math.max(0, plain + extra);
    return { seat, value, total, flaw: flawOf(this.#hand(seat), value, leastOf(this.table, seat, this.state.rules)), invincible: false };
  }

  /** Whoever wears talismans does one thing for each that somebody else decides, and is free after that. */
  *#possess(seat: Seat): Flow {
    const { rules } = this.state;
    let forced = false;
    for (;;) {
      const by = this.table.seats[seat]!.talisman?.by;
      if (by === undefined) return;
      const hit = (yield* this.#drive(seat, by)) === 'hit';
      // The whole table hears from this that they are not over 21. That is the price of it.
      if (hit && !forced && battleValue(this.#hand(seat), this.table.seats[seat]!.halved).value <= BUST_OVER) {
        this.#emit({ t: 'usesGained', seat: by, amount: rules.goad, uses: this.table.seats[by]!.uses + rules.goad });
        yield* this.#settle();
      }
      forced ||= hit;
    }
  }

  /** One talisman: what `by` makes them do. */
  *#drive(seat: Seat, by: Seat): Flow<Deed | null> {
    const { rules } = this.state;
    // A false skill is offered like the real one, or this question would give it away.
    const { disguise, ...real } = this.table.seats[seat]!;
    const { skill } = disguise ?? real;
    const option = this.#skillOption(seat, { skill, worn: disguise });
    // With Khô Máu a host would have to battle somebody, and nobody can make them do that.
    const usable = 'choices' in option && !(seat === this.table.host && skill === 'khoMau');
    const deeds: Deed[] = [...(this.#mayHit(seat) ? ['hit' as const] : []), ...(usable ? ['skill' as const] : [])];
    const [answer] = deeds.length === 0 ? [] : yield [
      { kind: 'react', seat: by, ms: rules.possessMs, skill: 'quyNhap', choices: { kind: 'mode', modes: deeds }, about: null, puppet: seat },
    ];
    const deed = answer?.do === 'pick' ? (modeIn(answer.choice) as Deed) : null;
    this.#emit({ t: 'possessed', seat, by, deed });
    yield* this.#settle();
    if (deed === 'hit') yield* this.#hitOrSkill(seat, { do: 'hit' }, by);
    if (deed === 'skill') {
      const { choices } = option as { choices: ChoiceSpec };
      const choice = yield* this.#decide(by, seat, skill, choices);
      // In a disguise it only looks like that skill.
      if (!disguise || SKILLS[skill].active!.cost?.(choice) === 0) yield* this.#hitOrSkill(seat, { do: 'skill', choice }, by);
      else this.#emit({ t: 'skillFizzled', seat, by, skill });
    }
    return deed;
  }

  /** One player chooses for another, if there is anything to choose. */
  *#decide(by: Seat, puppet: Seat, skill: SkillId, choices: ChoiceSpec): Flow<Choice> {
    if (choices.kind === 'mode' && choices.modes.length === 1) return { kind: 'mode', mode: choices.modes[0]! };
    const [answer] = yield [{ kind: 'pick', seat: by, ms: this.state.rules.answerMs, skill, step: 'puppet', by, choices, puppet }];
    return (answer as { choice: Choice }).choice;
  }

  /** Án Tử, right before the host's first battle: the best hands lose their best card, and get another one for it. Never her own player's. */
  *#swingScythe(): Flow {
    const { table, state } = this;
    const { rng, rules } = state;
    const by = table.scythe;
    if (by === null) return;
    const checked = this.#seatsFrom(table.host + 1).filter((s) => s !== by && s !== table.host && !this.#invincible(s) && !this.#immune(s, 'chemDau'));
    const alive = checked.filter((s) => this.#loose(s).length > 0 && this.#value(s) <= BUST_OVER);
    const top = Math.max(...alive.map((s) => this.#value(s)));
    const cuts = alive.filter((s) => this.#value(s) === top).map((seat) => {
      const hand = this.#loose(seat);
      const worth = Math.max(...hand.map((c) => cardValue(c, 11)));
      const best = hand.filter((c) => cardValue(c, 11) === worth);
      const { id, face } = best[randomInt(rng, best.length)]!;
      return { seat, cardId: id, face };
    });
    for (const { cardId } of cuts) state.knownBy[cardId] = this.#everyone();
    this.#emit({ t: 'scytheSwung', by, checked, cuts });
    for (const { seat } of cuts) if (state.deck.length > 0) this.#draw(seat, 'extra');
    if (cuts.length > 0 && this.#loose(by).length > 0 && !this.#invincible(by)) {
      const ask = (step: 'claim' | 'give', cards: number[]): Question => ({ seat: by, step, ms: rules.answerMs, choices: { kind: 'card', cards } });
      const taken = yield* this.#offer(by, 'chemDau', ask('claim', cuts.map((c) => c.cardId)));
      const given = taken && (yield* this.#offer(by, 'chemDau', ask('give', this.#loose(by).map((c) => c.id))));
      if (taken && given) {
        this.#returnToDeck(cardIn(given), 'bottom', 'skill');
        this.#emit({ t: 'severedTaken', seat: by, cardId: cardIn(taken) });
      }
    }
    if (table.severed) {
      const cards = table.severed.cards.map(({ id, face, fake, deals }) => ({ cardId: id, face: face!, fake: fake === true, deals }));
      for (const { cardId, face, fake, deals } of cards) {
        this.#owes(cuts.find((c) => c.cardId === cardId)!.seat, deals);
        if (!fake) state.deck.unshift(face);
        if (!fake) state.foreseenBy[faceKey(face)] = this.#everyone();
        delete state.knownBy[cardId];
      }
      this.#emit({ t: 'severedBuried', cards: cards.map(({ cardId, fake }) => ({ cardId, fake })) });
    }
    yield* this.#settle();
  }

  /** Khô Máu: two players compare their hands on the spot. They see each other's cards, and the others only hear who has won. */
  *#duel(by: Seat, foe: Seat): Flow {
    yield* this.#pressure(by, foe);
    yield* this.#signal({ t: 'battleNext', a: by, b: foe, duel: true });
    const both = [by, foe].flatMap((seat) => this.#refs(seat));
    for (const { cardId } of both) for (const seat of [by, foe]) this.#learn(cardId, seat);
    this.#emit({ t: 'duelStarted', by, foe, cards: both });
    const [mine, theirs] = [this.#final(by), this.#final(foe)];
    const winner = better(mine, theirs);
    this.#emit({ t: 'duelResolved', by, foe, byValue: mine.value, foeValue: theirs.value, young: youngOf(mine, theirs), ...this.#tagged(), ...unbeaten(mine, theirs), winner });
    if (winner !== null) this.#owe(winner === by ? foe : by, winner, this.state.rules.duelPoints, 'duel');
    yield* this.#settle();
  }

  /** `driver` makes the choices. That is the player themselves, unless they are possessed. */
  *#hitOrSkill(seat: Seat, answer: Answer, driver = seat): Flow {
    if (answer.do === 'hit') {
      this.#causes.add('hit');
      this.#draw(seat, 'hit', driver);
    } else if (answer.do === 'skill') {
      const { skill, worn } = onHand(this.table.seats[seat]!);
      const active = SKILLS[skill].active!;
      const g = this.#ctx(seat, worn, driver);
      if (yield* this.#use(seat, skill, active.cost?.(answer.choice) ?? active.price?.(g, answer.choice) ?? 1, answer.choice, driver)) {
        yield* active.run(g, answer.choice) ?? [];
      }
    } else if (answer.do === 'stick') this.#stick(seat, answer);
    yield* this.#settle();
  }

  *#battle(foe: Seat, stakes: number): Flow {
    const { host, seats } = this.table;
    const { rules } = this.state;
    const { halved, invincible } = seats[foe]!;
    this.#emit({ t: 'battleStarted', host, foe });
    this.#reveal([...this.#hand(host), ...this.#hand(foe)].map((c) => c.id), 'battle');
    const [mine, theirs] = [this.#final(host), this.#final(foe)];
    const winner = better(mine, theirs);
    this.#emit({ t: 'battleResolved', host, foe, hostValue: mine.value, foeValue: theirs.value, halfOf: halved && !invincible ? theirs.total : null, young: youngOf(mine, theirs), ...this.#tagged(), ...unbeaten(mine, theirs), winner });
    if (winner === null) {
      this.#gain(host, rules.tie * stakes, 'tie');
      this.#gain(foe, rules.tie * stakes, 'tie');
    } else {
      this.#gain(winner, rules.battle * stakes, 'battle');
    }
    yield* this.#settle();
  }

  /** Being the host is worth more than being a player, so the match can only end when everyone has been it equally often. A tie at the top goes on round by round. */
  #endRound(reason: 'battles' | 'hostBlackjack'): void {
    const { round, seats } = this.table;
    const points = seats.map((s) => s.points);
    const top = Math.max(...points);
    const leaders = this.#seatsFrom(0).filter((s) => points[s] === top);
    const reached = top >= this.state.rules.winPoints;
    const left = this.state.overtime ? 0 : (seats.length - (round % seats.length)) % seats.length;
    const overtime = reached && left === 0 && leaders.length > 1;
    this.state.overtime ||= overtime;
    this.#emit({ t: 'roundEnded', reason, overtime, left: reached ? left : 0 });
    for (const seat of this.#seatsFrom(0)) this.#unmask(seat); // whoever got away with it still gets found out
    if (reached && left === 0 && leaders.length === 1) this.#emit({ t: 'matchEnded', winner: leaders[0]! });
  }

  // ------------------------------------------------------------- triggers

  /**
   * Run until nothing is left to react to. Events come first, then bonus hands,
   * then watched values. So a card that is drawn, swapped and deflected in one
   * go counts as a single change to each hand.
   */
  *#settle(): Flow {
    for (let i = 0; i < MAX_CHAIN; i++) {
      this.#payDues();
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

  /** Lets skills react to a moment that changes nothing on the table. */
  *#signal(moment: Signal): Flow {
    this.#inbox.push(moment);
    yield* this.#settle();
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
    for (const hit of hits) {
      const { seat, trigger, worn, cause } = hit;
      if (!(yield* this.#react(hit))) trigger.otherwise?.(this.#ctx(seat, worn), cause);
      this.#payDues();
      // A Xì bành cannot wait for the others, because the next one of them could break it. Only a card that was just hit can still be taken away first.
      const landing = (e: TableEvent | Signal, s: Seat): boolean => e.t === 'cardDrawn' && e.reason === 'hit' && e.seat === s && this.#hand(s).some((c) => c.id === e.cardId);
      const made = (s: Seat): boolean => bonusHand(this.#hand(s)) === 'twoAces' && !this.#invincible(s) && !landing(cause as TableEvent, s);
      const waiting = (s: Seat): boolean => this.#inbox.some((e) => landing(e, s));
      this.#payBonusHands((s) => made(s) && !waiting(s));
      // That card comes up next if this is about a card as well. If not, its turn is now, before anybody else can react.
      if ((cause as TableEvent).t !== 'cardDrawn' && this.#seatsFrom(0).some((s) => made(s) && waiting(s))) yield* this.#settle();
    }
  }

  /** Says whether the trigger got to do what it does. */
  *#react({ seat, trigger, worn, cause }: Hit): Flow<boolean> {
    const g = this.#ctx(seat, worn);
    const ready = (): boolean => {
      if (!trigger.when(g, cause)) return false;
      const holder = trigger.about && g.holderOf(trigger.about(cause));
      return ![...(trigger.touches?.(g) ?? []), ...(typeof holder === 'number' ? [holder] : [])].some((s) => this.#invincible(s));
    };
    // An earlier reaction in this same list may have changed the answer.
    if (!ready()) return false;
    const skill = worn?.skill ?? this.table.seats[seat]!.skill;
    const cost = trigger.cost ?? ((): number => (trigger.ask ? 1 : 0));
    let choice: Choice | undefined;
    if (trigger.ask) {
      if (!trigger.cost && g.uses < 1) return false;
      const cardId = trigger.about?.(cause);
      const about = cardId === undefined ? null : { seat: g.holderOf(cardId)!, cardId };
      const choices = this.#reachable(trigger.ask(g, cause));
      if (isEmpty(choices)) return false;
      trigger.before?.(g, cause);
      const by = this.table.seats[seat]!.talisman?.by;
      const paid = by === undefined ? null : forPay(choices, cost);
      if (by !== undefined && paid && !isEmpty(paid)) {
        // Quỷ Nhập answers this one, and pays with the use of whoever wears the talisman. A false skill does nothing, for them either.
        const driven = yield* this.#haunted(seat, by, { kind: 'react', seat: by, ms: this.state.rules.reactMs, skill, choices: paid, about, puppet: seat }, () => !worn && ready());
        if (!driven || !(yield* this.#use(seat, skill, cost(driven), driven, by))) return false;
        yield* trigger.run(this.#ctx(seat, worn, by), cause, driven) ?? [];
        return true;
      }
      const [answer] = yield [
        {
          kind: 'react',
          seat,
          ms: this.state.rules.reactMs,
          skill,
          choices: worn ? forFree(choices, cost) : choices,
          about,
          ...(worn && { decoy: true }),
        },
      ];
      if (answer?.do !== 'pick' || !ready()) return false;
      choice = answer.choice;
    }
    if ((trigger.ask || trigger.cost) && !(yield* this.#use(seat, skill, cost(choice), choice))) return false;
    yield* trigger.run(g, cause, choice) ?? [];
    return true;
  }

  /** Somebody else gets to say whether a skill reacts, and how. Whatever they say, a talisman is used up. */
  *#haunted(seat: Seat, by: Seat, question: Omit<ReactAsk, 'id'>, works: () => boolean): Flow<Choice | null> {
    const [answer] = yield [question];
    const choice = answer?.do === 'pick' && works() ? answer.choice : null;
    this.#emit({ t: 'possessed', seat, by, deed: choice && 'skill' });
    return choice;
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
   * hit pays every time. Once a skill had a part in it, only the first ones of a round do, whatever kind they are.
   * A Xì bành turns up even if it does not pay, because nobody can touch it from then on, and everyone has to know.
   */
  #payBonusHands(due = (_seat: Seat): boolean => true): boolean {
    const { rules, table, helped, helpedTo, refusedHands } = this.state;
    let news = false;
    for (const seat of this.#seatsFrom(table.turn ?? 0)) {
      const hand = this.#hand(seat);
      const kind = bonusHand(hand);
      if (!kind || !due(seat) || !this.#markPaid(seat)) continue;
      news = true;
      const enough = helped[seat]! && helpedTo[seat]! >= rules.helpedBonuses;
      if (!enough || kind === 'twoAces') this.#reveal(hand.map((c) => c.id), kind);
      if (enough) {
        refusedHands[seat]!.push(keyOf(hand));
        this.#emit({ t: 'bonusRefused', seat, hand: kind });
        continue;
      }
      if (helped[seat]) helpedTo[seat]!++;
      this.#gain(seat, rules[kind], kind);
    }
    return news;
  }

  #markPaid(seat: Seat): boolean {
    const key = keyOf(this.#hand(seat));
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
        hit: this.#mayHit(seat),
        stand: !isHost,
        battle,
        skill: this.#skillOption(seat),
        ...this.#contractsOf(seat),
      },
    ];
    return answer!;
  }

  /** Giao Kèo: a contract goes on any card that can still be changed. */
  #contractsOf(seat: Seat): Pick<ActionAsk, 'contracts'> {
    const { contracts } = this.table.seats[seat]!;
    const cards = contracts.length > 0 ? this.#signable() : [];
    return cards.length > 0 ? { contracts: { amounts: [...contracts], cards } } : {};
  }

  #signable(): number[] {
    return this.#seatsFrom(0).flatMap((s) => (this.#invincible(s) ? [] : this.#loose(s).map((c) => c.id)));
  }

  /** Whoever made somebody use Giao Kèo with Quỷ Nhập puts that contract on a card as well, right away. Otherwise it is gone. */
  *#stickFor(seat: Seat, driver: Seat): Flow {
    if (driver === seat) return;
    const { contracts } = this.table.seats[seat]!;
    const contract = contracts.length - 1; // the one that was just signed
    const amount = contracts[contract]!;
    const choice = yield* this.#offer(seat, 'hackNao', { seat, step: 'stick', choices: { kind: 'contract', cards: this.#signable(), amount } }, driver);
    if (choice?.kind === 'contract') this.#stick(seat, { ...choice, contract }, driver);
    else this.#emit({ t: 'contractLost', seat, contract, amount });
  }

  #stick(by: Seat, { contract, card: cardId, plus }: { contract: number; card: number; plus: boolean }, driver = by): void {
    const { seat, card } = findCard(this.table, cardId)!;
    const worth = this.table.seats[by]!.contracts[contract]!;
    const amount = plus || worth === 0 ? worth : -worth;
    this.#causes.add('hackNao');
    this.#emit({ t: 'contractStuck', by, contract, seat, cardId, amount, bonus: card.bonus + amount, ...(driver !== by && { driver }) });
  }

  /** A fake ace does not count: it never came out of the deck. */
  #mayHit(seat: Seat): boolean {
    const { deck, rules } = this.state;
    return deck.length > 0 && !this.#invincible(seat) && this.#hand(seat).filter((c) => !c.fake).length < rules.maxCards;
  }

  /** Xì bành: see `TableSeat`. */
  #invincible(seat: Seat): boolean {
    return this.table.seats[seat]!.invincible;
  }

  /**
   * What is left to choose from without the players who have a Xì bành, and without their cards. Every question that a skill asks goes through here, so no
   * skill has to think of them, and not even their own can change their hand. What a skill does without asking is in its `touches`. A card that Xoá Sổ has
   * erased is off every list as well, unless the question is about one that stays `inPlace`. Whatever takes a whole hand takes what is `#loose`.
   */
  #reachable(spec: ChoiceSpec, inPlace = false): ChoiceSpec {
    const safe = this.#seatsFrom(0).filter((s) => this.#invincible(s));
    const kept = new Set(this.#seatsFrom(0).flatMap((s) => this.#hand(s).filter((c) => safe.includes(s) || (c.zero && !inPlace)).map((c) => c.id)));
    if (kept.size === 0) return spec;
    const open = (seats: Seat[]): Seat[] => seats.filter((s) => !safe.includes(s));
    const loose = (cards: number[]): number[] => cards.filter((id) => !kept.has(id));
    switch (spec.kind) {
      case 'mode':
        return spec;
      case 'card':
      case 'contract':
      case 'exchange':
        return { ...spec, cards: loose(spec.cards) };
      case 'target':
        return { ...spec, seats: open(spec.seats), cards: loose(spec.cards) };
      case 'swap':
        return { ...spec, mine: loose(spec.mine), theirs: loose(spec.theirs) };
      case 'tags':
        return { ...spec, seats: open(spec.seats) };
      case 'seats': {
        const seats = open(spec.seats);
        return { ...spec, seats, ...(spec.atLeast !== undefined && { count: Math.min(spec.count, seats.length) }) };
      }
    }
  }

  #skillOption(seat: Seat, driven?: { skill: SkillId; worn: Disguise | null }): ActionAsk['skill'] {
    const { skill, worn } = driven ?? onHand(this.table.seats[seat]!);
    const { active, counter, triggers } = SKILLS[skill];
    const g = this.#ctx(seat, worn);
    if (!active) return { blocked: counter || triggers.some((t) => t.ask) ? 'reactiveOnly' : 'automatic' };
    if (!active.cost && g.uses < (active.price?.(g) ?? 1)) return { blocked: g.uses < 1 ? 'noUses' : 'fewUses' };
    const prey = active.prey?.(g) ?? [];
    if (prey.length > 0 && prey.every((s) => this.#invincible(s))) return { blocked: 'invincible' };
    const all = active.choices(g);
    const wanted = all && worn && !driven ? forFree(all, active.cost) : all;
    const secret = (driven && active.unsaid?.(g)) ?? null;
    const blocked = (why: 'noTarget' | 'invincible' | 'erased'): ActionAsk['skill'] => (secret ? { choices: secret } : { blocked: why });
    if (!wanted || isEmpty(wanted)) return blocked('noTarget');
    const choices = this.#reachable(wanted);
    if (active.touches?.(g).some((s) => this.#invincible(s)) || isEmpty(this.#reachable(wanted, true))) return blocked('invincible');
    return isEmpty(choices) ? blocked('erased') : { choices };
  }

  /**
   * Pays for a skill. Returns false when somebody cancels it: then it has no
   * effect, and the use is gone all the same.
   */
  *#use(seat: Seat, skill: SkillId, cost: number, choice?: Choice, driver = seat): Flow<boolean> {
    if (cost > 0) this.#unmask(seat);
    this.#pay(seat, skill, cost, choice, driver);
    if (cost === 0 || SKILLS[skill].unstoppable) return true; // what is free cannot be cancelled either
    for (const other of this.#seatsFrom(seat + 1)) {
      const { counter, id } = SKILLS[this.table.seats[other]!.skill];
      const g = this.#ctx(other);
      if (other === seat || !counter || g.uses < 1 || !counter.when(g)) continue;
      const choices = this.#reachable(counter.ask(g));
      if (isEmpty(choices)) continue;
      const by = this.table.seats[other]!.talisman?.by;
      const question = { kind: 'react' as const, seat: by ?? other, ms: this.state.rules.reactMs, skill: id, choices, about: null, against: { seat, skill } };
      let choice: Choice | null;
      if (by !== seat) this.#emit({ t: 'seatCuffed', seat, by: other });
      if (by === seat) {
        // Nobody would cancel their own skill, so there is nothing to ask.
        this.#emit({ t: 'possessed', seat: other, by, deed: null });
        choice = null;
      } else if (by !== undefined) {
        choice = yield* this.#haunted(other, by, { ...question, puppet: other }, () => true);
      } else {
        const [answer] = yield [question];
        choice = answer?.do === 'pick' ? answer.choice : null;
      }
      if (!choice) {
        if (by !== seat) this.#emit({ t: 'seatFreed', seat, by: other });
        continue;
      }
      this.#pay(other, id, 1, choice, by);
      counter.run(g, choice);
      this.#emit({ t: 'skillCancelled', seat, skill, by: other });
      return false;
    }
    return true;
  }

  /** `driver` made the choice, and the log names them if that is somebody else. */
  #pay(seat: Seat, skill: SkillId, cost: number, choice?: Choice, driver = seat): void {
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
      ...(driver !== seat && { by: driver }),
    });
  }

  /** Asks several players at once. Whatever `me` has to choose goes to `driver`, who may not see what `me` does. */
  *#askEach(me: Seat, driver: Seat, questions: readonly Question[], skill = this.table.seats[me]!.skill): Flow<(Choice | undefined)[]> {
    const all = questions.map((q) => ({ ...q, choices: this.#reachable(q.choices, q.inPlace) }));
    const open = all.filter((q) => !isEmpty(q.choices));
    const asks = open.map(({ ms = this.state.rules.pickMs, blind, fallback, inPlace, ...q }) => {
      const puppet = q.seat === me && driver !== me;
      const spec = puppet && blind ? this.#reachable({ kind: 'card', cards: blind }, inPlace) : q.choices;
      return { kind: 'pick' as const, skill, by: me, ms, ...q, choices: spec, ...(puppet ? { seat: driver, puppet: me } : fallback && { fallback }) };
    });
    const answers = asks.length === 0 ? [] : yield asks;
    const chosen = answers.map((a, i): Choice => {
      const { choice } = a as { choice: Choice };
      const { choices } = open[i]!;
      if (choice.kind !== 'card' || choices.kind !== 'card' || choices.cards.includes(choice.card)) return choice;
      return { kind: 'card', card: choices.cards[randomInt(this.state.rng, choices.cards.length)]! };
    });
    return all.map((q) => chosen[open.indexOf(q)]);
  }

  /** A choice that somebody can also do without. `driver` makes it for them. */
  *#offer(by: Seat, skill: SkillId, { ms = this.state.rules.pickMs, ...question }: Question, driver = by): Flow<Choice | null> {
    const choices = this.#reachable(question.choices);
    if (isEmpty(choices)) return null;
    const [answer] = yield [{ kind: 'pick', skill, by, ms, ...question, choices, optional: true, ...(driver !== by && { seat: driver, puppet: by }) }];
    return answer?.do === 'pick' ? answer.choice : null;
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
    const fates = this.#fatesIn(event);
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
    for (const { seat, rank } of fates) this.#follow(seat, rank);
  }

  /** Cards with Duyên that this event takes out of somebody's hand. On the way into the deck they lose it, so that does not count. */
  #fatesIn(e: TableEvent): { seat: Seat; rank: Rank }[] {
    const gone: { seat: Seat; cardId: number }[] =
      e.t === 'cardMoved' ? [{ seat: e.from, cardId: e.cardId }] : e.t === 'cardsSwapped' ? [e.a, e.b] : e.t === 'handsTraded' ? this.#moved(e) : e.t === 'cardsPooled' ? e.cards : e.t === 'scytheSwung' ? e.cuts : [];
    return gone.flatMap(({ seat, cardId }) => {
      const { card } = findCard(this.table, cardId)!;
      return card.fate ? [{ seat, rank: card.face!.rank }] : [];
    });
  }

  /** The cards of a trade that are not where they were. */
  #moved({ cards }: EventOf<'handsTraded'>): { seat: Seat; cardId: number }[] {
    return cards.flatMap(({ seat, was }) => {
      const from = findCard(this.table, was!)!.seat;
      return from === seat ? [] : [{ seat: from, cardId: was! }];
    });
  }

  /** Chiếm Hữu: cards of two hands change places. The two of them know which, and the others only hear that it has happened. */
  *#courtship(me: Seat, driver: Seat, crush: Seat): Flow {
    this.#peekHand(me, crush);
    const ids = (seat: Seat): number[] => this.#hand(seat).map((c) => c.id);
    const question: Question = { seat: me, step: 'swap', ms: this.state.rules.answerMs, choices: { kind: 'swap', mine: ids(me), theirs: ids(crush) }, target: crush };
    const choice = yield* this.#offer(me, 'chiemHuu', question, driver);
    if (choice?.kind !== 'swap') return;
    const { knownBy } = this.state;
    /** What lies in the place of each card that moves. */
    const swapped = new Map(choice.give.flatMap((mine, i) => [[mine, choice.take[i]!], [choice.take[i]!, mine]]));
    const cards = [me, crush].flatMap((seat) => this.#hand(seat).map(({ id }) => {
      const was = swapped.get(id) ?? id;
      const { seat: from, card: { id: _, face, faceUp, pooled, ...marks } } = findCard(this.table, was)!;
      const stays = from === seat;
      // Anybody would know one of these again.
      const cardId = (stays && faceUp) || marks.fake || marks.zero ? was : this.state.nextCardId++;
      if (cardId !== was) knownBy[cardId] = [...new Set([me, from, seat])];
      return { seat, cardId, face, ...marks, faceUp: stays && faceUp, ...(stays && pooled && { pooled }), was };
    }));
    this.#emit({ t: 'handsTraded', by: me, with: crush, cards });
    for (const { cardId, was } of cards) if (cardId !== was) delete knownBy[was];
  }

  /** Duyên: another card of the same rank comes out of the deck, the one that lies closest to the top. If there is any. */
  #follow(seat: Seat, rank: Rank): void {
    const { deck } = this.state;
    const i = deck.findLastIndex((f) => f.rank === rank);
    if (i >= 0) this.#take(seat, deck.splice(i, 1)[0]!, 'fate', null);
  }

  /** Tiên Tri: cards of a hand change places with some of the next ones of the deck. */
  *#foretell(me: Seat, driver: Seat, count: number): Flow {
    const { deck, foreseenBy, helped, knownBy, rules } = this.state;
    const faces = deck.slice(-count).reverse();
    if (faces.length === 0) return;
    for (const face of faces) (foreseenBy[faceKey(face)] ??= []).push(me);
    this.#emit({ t: 'deckPeeked', viewer: me, faces, laid: faces.length });
    // Whoever decides for somebody else sees the backs only.
    const puppet = driver !== me;
    const [answer] = yield [
      {
        kind: 'pick', seat: driver, ms: rules.answerMs, skill: 'tienTri', step: 'exchange', by: me, optional: true,
        choices: { kind: 'exchange', cards: this.#loose(me).map((c) => c.id), count: faces.length }, faces: puppet ? faces.map(() => null) : faces, ...(puppet && { puppet: me }),
      },
    ];
    const untouched: Omit<Extract<Choice, { kind: 'exchange' }>, 'kind'> = { give: [], take: [], top: [...faces.keys()], bottom: [] };
    const { give, take, top: up, bottom: down } = answer?.do === 'pick' && answer.choice.kind === 'exchange' ? answer.choice : untouched;
    // Every card lies in the place of the one that comes for it, and then those places go where they are wanted. A fake card leaves a gap.
    const row: (Face | null)[] = [...faces];
    give.forEach((cardId, i) => (row[take[i]!] = findCard(this.table, cardId)!.card.fake ? null : findCard(this.table, cardId)!.card.face));
    const [top, bottom] = [up, down].map((places) => places.map((i) => row[i]!).filter((f) => f !== null)) as [Face[], Face[]];
    deck.splice(-faces.length, faces.length, ...top.toReversed());
    deck.unshift(...bottom.toReversed());
    for (const face of [...top, ...bottom]) this.state.laidFor[faceKey(face)] = [me];
    for (const [i, cardId] of give.entries()) {
      const { card } = findCard(this.table, cardId)!;
      this.#owes(me, card.deals);
      if (card.fake) this.#emit({ t: 'fakeBroken', seat: me, cardId });
      else {
        foreseenBy[faceKey(card.face!)] = [...new Set([...knownBy[cardId]!, me])];
        this.#emit({ t: 'cardReturned', seat: me, cardId, to: down.includes(take[i]!) ? 'bottom' : 'top', reason: 'trade' });
      }
      delete knownBy[cardId];
    }
    if (take.length > 0) helped[me] = true; // they have seen what comes, so it is not down to luck
    for (const i of take) this.#take(me, faces[i]!, 'hit', 'top');
    if (take.length > 0) this.#emit({ t: 'cardFated', seat: me, cardId: this.state.nextCardId - 1 });
    this.#emit({ t: 'deckTraded', seat: me, count: take.length, top, sunk: down.filter((i) => !take.includes(i)).length });
  }

  #draw(seat: Seat, reason: DrawReason, driver = seat): void {
    const { deck } = this.state;
    const from = (reason === 'hit' && SKILLS[this.table.seats[seat]!.skill].drawsFrom) || 'top';
    this.#take(seat, from === 'top' ? deck.pop()! : deck.shift()!, reason, from, driver);
  }

  /** A card that has just left the deck goes to somebody's hand. Whoever knew where it lay knows it now. */
  #take(seat: Seat, face: Face, reason: DrawReason, from: DeckEnd | null, driver = seat): void {
    const { knownBy, foreseenBy } = this.state;
    const cardId = this.state.nextCardId++;
    const key = faceKey(face);
    knownBy[cardId] = [...new Set([seat, ...(foreseenBy[key] ?? [])])];
    delete foreseenBy[key];
    delete this.state.laidFor[key];
    if (reason === 'hit') this.#inAir = cardId;
    this.#emit({ t: 'cardDrawn', seat, cardId, face, reason, from, ...(driver !== seat && { by: driver }) });
  }

  #reveal(ids: readonly number[], reason: RevealReason): void {
    // A skill shows its cards to the table even if one of them is already face-up, and a hand that pays says so even if all of them are.
    const again = reason !== 'battle' && reason !== 'expose';
    const cards = ids
      .map((id) => findCard(this.table, id)!)
      .filter(({ card }) => again || !card.faceUp)
      .map(({ seat, card }) => ({ seat, cardId: card.id, face: card.face }));
    if (cards.length === 0) return;
    for (const { cardId } of cards) this.state.knownBy[cardId] = this.#everyone();
    this.#emit({ t: 'cardsRevealed', cards, reason });
  }

  #returnToDeck(cardId: number, to: DeckEnd, reason: EventOf<'cardReturned'>['reason']): void {
    const { deck, foreseenBy, knownBy } = this.state;
    const { seat, card } = findCard(this.table, cardId)!;
    const face = card.face!;
    const known = knownBy[cardId]!;
    delete knownBy[cardId];
    this.#owes(seat, card.deals);
    if (card.fake) return this.#emit({ t: 'fakeBroken', seat, cardId, ...(reason === 'blast' && { blast: true }) });
    if (to === 'top') deck.push(face);
    else deck.unshift(face);
    foreseenBy[faceKey(face)] = known;
    delete this.state.laidFor[faceKey(face)];
    this.#emit({ t: 'cardReturned', seat, cardId, to, reason });
  }

  /** Can nothing that this skill does happen to them? */
  #immune(seat: Seat, skill: SkillId): boolean {
    return SKILLS[this.table.seats[seat]!.skill].immune?.includes(skill) ?? false;
  }

  /** All seats, and the spectators. */
  #everyone(): number[] {
    return [...this.table.seats.keys(), this.table.seats.length];
  }

  #gain(seat: Seat, amount: number, reason: PointReason): void {
    this.#emit({ t: 'pointsGained', seat, amount, points: this.table.seats[seat]!.points + amount, reason });
  }

  /** Points that change hands. Nobody can lose what they do not have. */
  #owe(from: Seat, to: Seat, wanted: number, reason: DebtReason): void {
    const { seats } = this.table;
    const amount = Math.min(wanted, seats[from]!.points);
    if (amount > 0) this.#emit({ t: 'pointsMoved', from, to, amount, left: seats[from]!.points - amount, points: seats[to]!.points + amount, reason });
  }

  /** Giao Kèo: a card with these contracts on it has left the table, and `from` was the last to hold it. A fake ace breaks instead of going into the deck, which is the same. */
  #owes(from: Seat, deals: readonly Seat[] = []): void {
    for (const to of deals) if (to !== from) this.#dues.push({ from, to });
  }

  #payDues(): void {
    for (const { from, to } of this.#dues.splice(0)) this.#owe(from, to, this.state.rules.dues, 'contract');
  }

  /** The cards of a hand, for an event. */
  #refs(seat: Seat): { seat: Seat; cardId: number; face: Face }[] {
    return this.#hand(seat).map(({ id, face }) => ({ seat, cardId: id, face }));
  }

  #learn(cardId: number, seat: Seat): void {
    const known = this.state.knownBy[cardId]!;
    if (!known.includes(seat)) known.push(seat);
  }

  /** Two cards that are about to change hands. Both players get to know both of them. */
  #pair(a: number, b: number): { mine: EventOf<'cardsSwapped'>['a']; theirs: EventOf<'cardsSwapped'>['b'] } {
    const [mine, theirs] = [findCard(this.table, a)!, findCard(this.table, b)!];
    this.#learn(a, theirs.seat);
    this.#learn(b, mine.seat);
    return { mine: { seat: mine.seat, cardId: a, face: mine.card.face }, theirs: { seat: theirs.seat, cardId: b, face: theirs.card.face } };
  }

  #peekHand(viewer: Seat, seat: Seat): void {
    const cards = this.#refs(seat);
    for (const { cardId } of cards) this.#learn(cardId, viewer);
    if (cards.length > 0) this.#emit({ t: 'handPeeked', viewer, seat, cards });
  }

  /** Every hand as one text, to see which ones an event has changed. */
  #hands(): string[] {
    return this.table.seats.map(({ hand }) => hand.map((c) => `${c.id}+${c.zero ? 'x' : c.bonus}${c.fake ? '*' : ''}`).join());
  }

  #hand(seat: Seat): KnownCard[] {
    return this.table.seats[seat]!.hand as KnownCard[]; // the server's table has every face
  }

  /** The cards of a hand that can still be moved or changed: what Xoá Sổ has erased stays as it is until the round is over. */
  #loose(seat: Seat): KnownCard[] {
    return this.#hand(seat).filter((c) => !c.zero);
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
   * `driver` answers the owner's questions, see `#possess`.
   */
  #ctx(me: Seat, worn: Disguise | null = null, driver: Seat = me): Ctx {
    const { state, table } = this;
    const { rules, knownBy, foreseenBy } = state;
    const seatState = table.seats[me]!;
    const emit = (event: TableEvent): void => this.#emit(event);
    const gain = (seat: Seat, amount: number, reason: PointReason): void => this.#gain(seat, amount, reason);
    const usesLeft = (): number => (worn ?? seatState).uses;
    const holderOf = (cardId: number): Seat | null => findCard(table, cardId)?.seat ?? null;
    const returnToDeck = this.#returnToDeck.bind(this);
    /** Without the fake ones, which no deck could give back. */
    const ranksOf = (cards: readonly KnownCard[]): Rank[] => cards.filter((c) => !c.fake).map((c) => c.face.rank);
    /** What going back takes out of the deck. Not even that undoes Xoá Sổ: an erased card stays, and if it was saved it takes the place of a card like it. */
    const missing = (): Rank[] => {
      const wanted = [...seatState.snapshot!.ranks!];
      for (const rank of ranksOf(this.#hand(me).filter((c) => c.zero))) if (wanted.includes(rank)) wanted.splice(wanted.indexOf(rank), 1);
      return wanted;
    };
    const timeModes = (): Mode[] => {
      const ranks = ranksOf(this.#hand(me));
      const loose = this.#loose(me);
      const saved = seatState.snapshot?.ranks ?? null;
      const modes: Mode[] = [];
      if (ranks.length > 0 && !(saved && sameRanks(saved, ranks))) modes.push('snapshot');
      if (!saved || usesLeft() === 0) return modes;
      const wanted = missing();
      // Cards that lie open come back face-down, which is a change as well.
      if (!sameRanks(wanted, ranksOf(loose)) || loose.some((c) => c.bonus !== 0 || c.fake || c.faceUp)) {
        // Your current hand goes back first, so its cards are available too.
        const pool = countRanks([...ranksOf(loose), ...state.deck.map((f) => f.rank)]);
        if ([...countRanks(wanted)].every(([rank, n]) => (pool.get(rank) ?? 0) >= n)) modes.push('rewind');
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
      loose: (seat = me) => this.#loose(seat),
      value: (seat = me) => this.#value(seat),
      card: (cardId) => findCard(table, cardId)!.card as KnownCard,
      holderOf,
      seats: () => [...table.seats.keys()],
      timeModes,
      shows: (seat = me) => (this.#hand(seat).every((c) => c.faceUp) ? bonusHand(this.#hand(seat)) : null),

      returnToDeck: (cardId, to = 'bottom') => returnToDeck(cardId, to, 'skill'),
      stash: (cardId, to) => returnToDeck(cardId, to, 'stash'),
      blast: (cardId) => returnToDeck(cardId, 'bottom', 'blast'),
      draw: (count) => {
        for (let i = 0; i < count && state.deck.length > 0; i++) this.#draw(me, 'extra');
      },
      swap: (mine, theirs) => {
        const { mine: a, theirs: b } = this.#pair(mine, theirs);
        this.#emit({ t: 'cardsSwapped', a, b });
      },
      move: (cardId, to) => {
        const { seat: from, card } = findCard(table, cardId)!;
        this.#learn(cardId, to);
        this.#emit({ t: 'cardMoved', from, to, cardId, face: card.face });
      },
      parry: (cardId) => this.#emit({ t: 'cardParried', seat: me, cardId, ...(this.#inAir !== cardId && { late: true }) }),
      tie: (cardId) => this.#emit({ t: 'cardTied', seat: me, cardId, ...(this.#inAir !== cardId && { late: true }) }),
      letGo: () => {
        const stopped = table.parry ?? table.tied;
        if (stopped?.by === me) this.#emit({ t: 'cardReleased', seat: me, cardId: stopped.cardId });
      },
      steal: (cardId) => {
        const { seat: from, card } = findCard(table, cardId)!;
        this.#learn(cardId, me);
        this.#emit({ t: 'cardMoved', from, to: me, cardId, face: card.face, stolen: true });
      },
      reveal: (ids, reason) => this.#reveal(ids, reason),
      hide: (ids) => {
        if (ids.length > 0) this.#emit({ t: 'cardsHidden', cardIds: [...ids] });
      },
      sign: (amount) => this.#emit({ t: 'contractSigned', seat: me, amount }),
      stickFor: () => this.#stickFor(me, driver),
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
        const cards = shuffle(state.rng, left).map(({ id, face, bonus, fake, fate, deals }, i) => {
          const seat = seats[i]!;
          const cardId = state.nextCardId++;
          // A single card cannot get mixed up with another, so whoever knew it still does.
          knownBy[cardId] = fake ? this.#everyone() : [...new Set([seat, ...(left.length === 1 ? knownBy[id]! : [])])];
          delete knownBy[id];
          return { seat, cardId, face, bonus, ...(fake && { fake }), ...(fate && { fate }), ...(deals && { deals }), pooled: true as const };
        });
        this.#emit({ t: 'poolDealt', cards });
      },
      peekCard: (cardId) => {
        const found = findCard(table, cardId);
        if (!found) return; // it has changed hands since, and nobody can tell which one it is
        const { seat, card } = found;
        if (!worn) this.#learn(cardId, me);
        this.#emit({ t: 'cardPeeked', viewer: me, seat, cardId, face: worn ? null : card.face });
      },
      peekHand: (seat) => this.#peekHand(me, seat),
      peekTable: () => {
        const cards = this.#seatsFrom(me + 1).flatMap((seat) => (seat === me ? [] : this.#refs(seat)));
        for (const { cardId } of cards) this.#learn(cardId, me);
        if (cards.length > 0) this.#emit({ t: 'tablePeeked', viewer: me, cards });
      },
      peekDeck: function* (n) {
        const top = state.deck.slice(-n).reverse();
        for (const key of worn ? [] : top.map(faceKey)) {
          (foreseenBy[key] ??= []).push(me);
          state.laidFor[key]?.push(me);
        }
        const faces = worn ? top.map(() => null) : top;
        emit({ t: 'deckPeeked', viewer: me, faces });
        yield [{ kind: 'look', seat: me, ms: rules.lookMs, skill: (worn ?? seatState).skill, faces, ...(worn && { decoy: true }) }];
      },
      gainUses: (amount) => this.#emit({ t: 'usesGained', seat: me, amount, uses: seatState.uses + amount }),
      snapshot: () =>
        this.#emit({ t: 'snapshotTaken', seat: me, ranks: this.#hand(me).filter((c) => !c.fake).map((c) => c.face.rank) }),
      rewind: () => {
        const wanted = missing();
        this.#emit({ t: 'timeTurned', seat: me });
        for (const id of this.#loose(me).map((c) => c.id)) returnToDeck(id, 'bottom', 'rewind');
        // This digs through the deck, and from then on nobody can tell what is where.
        for (const key of Object.keys(foreseenBy)) delete foreseenBy[key];
        this.#emit({ t: 'timeStopped', seat: me });
        // Mixed, because everybody may have seen in which order they lay there.
        for (const rank of shuffle(state.rng, wanted)) {
          // From the bottom up, so the cards just returned come back first.
          const i = state.deck.findIndex((f) => f.rank === rank);
          this.#take(me, state.deck.splice(i, 1)[0]!, 'rewind', null);
        }
        this.#emit({ t: 'timeResumed', seat: me });
      },
      rematch: () => {
        this.#emit({ t: 'handShot', seat: me });
        for (const id of this.#loose(me).map((c) => c.id)) returnToDeck(id, 'bottom', 'rematch');
        for (let i = 0; i < 2 && state.deck.length > 0; i++) this.#draw(me, 'extra');
        this.#emit({ t: 'rematch', seat: me });
      },
      drawGun: () => {
        if (this.table.gun !== me) emit({ t: 'gunDrawn', seat: me });
      },
      shootAway: (cardId) => {
        emit({ t: 'cardShot', seat: me, cardId });
        returnToDeck(cardId, 'bottom', 'rage');
      },

      minigame: function* (game) {
        emit({ t: 'minigameStarted', game, seed: randomInt(state.rng, 2 ** 32), playMs: rules.minigameMs });
        const ms = rules.countdownMs + rules.minigameMs;
        const answers = yield table.seats.map((_, seat) => ({ kind: 'game' as const, seat, ms, skill: seatState.skill }));
        const scores = answers.map((a) => (a as { score: number }).score);
        const rewards = rewardsOf(scores, rules.minigamePoints);
        emit({ t: 'minigameEnded', game, scores, rewards });
        const best = [...rewards.keys()].filter((seat) => rewards[seat]! > 0).sort((a, b) => rewards[b]! - rewards[a]!);
        for (const seat of best) gain(seat, rewards[seat]!, 'minigame');
      },

      askEach: (questions) => this.#askEach(me, driver, questions),
      offer: (question) => this.#offer(me, seatState.skill, question, driver),

      reacts: (seat) => {
        const { disguise, ...real } = table.seats[seat]!;
        const { skill, uses } = disguise ?? real;
        return uses > 0 && (SKILLS[skill].counter !== undefined || SKILLS[skill].triggers.some((t) => t.ask));
      },
      immune: (seat) => this.#immune(seat, seatState.skill),
      first: (what) => {
        const key = `${me}:${what}`;
        return !state.fired.includes(key) && state.fired.push(key) > 0;
      },
      gain: (amount, reason) => gain(me, amount, reason),
      owe: (from, to, amount, reason) => this.#owe(from, to, amount, reason),
      expose: (seat, spoil) => {
        this.#unmask(seat);
        if (spoil) emit({ t: 'usesLost', seat });
      },
      accuse: (target, guess, right) => emit({ t: 'accused', seat: me, target, guess, right }),
      setCrush: (target) => emit({ t: 'crushPicked', seat: me, target }),
      showCrush: () => {
        const { crush } = seatState;
        if (crush && !crush.shown) emit({ t: 'crushShown', seat: me, target: crush.seat });
      },
      courtship: (crush) => this.#courtship(me, driver, crush),
      lose: (wanted, reason) => {
        const amount = Math.min(wanted, seatState.points);
        if (amount > 0) emit({ t: 'pointsLost', seat: me, amount, points: seatState.points - amount, reason });
      },
      haunt: (target, times) => emit({ t: 'talismanSet', seat: target, by: me, count: times }),
      erase: (cardId) => emit({ t: 'cardVoided', by: driver, seat: holderOf(cardId)!, cardId }),
      addFake: (target) => {
        const cardId = state.nextCardId++;
        knownBy[cardId] = this.#everyone();
        emit({ t: 'fakeAdded', seat: target, cardId, face: { rank: 1, suit: 'H' } });
      },
      transform: (cardId) => {
        knownBy[cardId] = this.#everyone();
        emit({ t: 'cardTransformed', seat: holderOf(cardId)!, cardId, face: { rank: 1, suit: 'H' } });
      },
      answerDuel: (from, accepted) => emit({ t: 'duelAnswered', seat: from, by: me, accepted }),
      duel: (foe) => this.#duel(me, foe),
      battle: (foe, stakes) => this.#meet(foe, stakes),
      raiseScythe: () => emit({ t: 'scytheRaised', seat: me }),
      foretell: (count) => this.#foretell(me, driver, count),
    };
  }
}

/** The cards of a hand, in any order. */
const keyOf = (hand: readonly Played[]): string =>
  hand
    .filter((c) => !c.fake) // or adding one would make a new hand out of the same cards
    .map((c) => faceKey(c.face))
    .sort()
    .join();

/** Why a hand pays nothing that looks as if it should: enough of them have paid this round, these very cards have, or a fake ace is one of them. */
export type Unpaid = { hand: BonusHand; why: 'enough' | 'again' | 'star' };

/** For its owner. Everybody else only gets to know about a hand that lies open. */
export function unpaidOf({ paidHands, refusedHands, table }: MatchState, seat: Seat, viewer: Seat | null): Unpaid | null {
  const hand = table.seats[seat]!.hand as KnownCard[];
  if (seat !== viewer && !hand.every((c) => c.faceUp)) return null;
  const real = bonusHand(hand);
  if (real) {
    const paid = seat === viewer && real !== 'twoAces' && paidHands[seat]!.includes(keyOf(hand)); // two aces never change again
    const why = refusedHands[seat]!.includes(keyOf(hand)) ? 'enough' : paid ? 'again' : null;
    return why && { hand: real, why };
  }
  const seeming = bonusHand(hand.map(({ fake: _, ...card }) => card));
  if (seeming) return { hand: seeming, why: 'star' };
  const helped = hand.some((c) => c.fake) && hand.filter((c) => !c.fake).length === 2 && handValue(hand) === BUST_OVER; // two cards that make 21, with a star
  return helped ? { hand: 'blackjack', why: 'star' } : null;
}

function isEmpty(spec: ChoiceSpec): boolean {
  switch (spec.kind) {
    case 'card':
    case 'contract':
      return spec.cards.length === 0;
    case 'seats':
      return spec.seats.length < Math.max(1, spec.atLeast ?? spec.count);
    case 'mode':
      return spec.modes.length === 0;
    case 'target':
      return spec.seats.length === 0 && spec.cards.length === 0;
    case 'exchange':
      return spec.count === 0 || spec.cards.length === 0;
    case 'swap':
      return spec.mine.length === 0 || spec.theirs.length === 0;
    case 'tags':
      return spec.seats.length === 0;
  }
}

/** A hand as it is compared with another. */
interface Final {
  seat: Seat;
  value: number;
  /** Before it was halved. */
  total: number;
  flaw: Flaw | null;
  /** Nothing of the above matters then. */
  invincible: boolean;
}

/** Who has the better of two hands. One with a flaw is worth less than any other, and two of those tie. So do two with a Xì bành, which is worth more. */
function better(a: Final, b: Final): Seat | null {
  const score = ({ value, flaw, invincible }: Final): number => (invincible ? Infinity : flaw ? 0 : value);
  return score(a) === score(b) ? null : score(a) > score(b) ? a.seat : b.seat;
}

const youngOf = (...hands: Final[]): Seat[] => hands.flatMap(({ seat, flaw }) => (flaw === 'young' ? [seat] : []));
/** For the event, if there is anybody. */
function unbeaten(...hands: Final[]): { invincible?: Seat[] } {
  const seats = hands.filter((h) => h.invincible).map((h) => h.seat);
  return seats.length > 0 ? { invincible: seats } : {};
}

/** What a disguise can really do. It never pays, so that is only what costs nothing. */
function forFree(spec: ChoiceSpec, cost: (choice: Choice) => number = () => 1): ChoiceSpec {
  switch (spec.kind) {
    case 'mode':
      return { ...spec, modes: spec.modes.filter((mode) => cost({ kind: 'mode', mode }) === 0) };
    case 'card':
      return { ...spec, cards: spec.cards.filter((card) => cost({ kind: 'card', card }) === 0) };
    case 'seats':
      return { ...spec, seats: spec.seats.filter((seat) => cost({ kind: 'seats', seats: [seat] }) === 0) };
    case 'target':
    case 'exchange':
    case 'swap':
    case 'tags':
    case 'contract':
      return spec; // no disguise asks for any of these
  }
}

/** The other half of it: what Quỷ Nhập can make somebody pay for. */
function forPay(spec: ChoiceSpec, cost: (choice: Choice) => number): ChoiceSpec {
  return spec.kind === 'mode' ? { ...spec, modes: spec.modes.filter((mode) => cost({ kind: 'mode', mode }) > 0) } : spec;
}

function count(tally: Tally[], e: TableEvent): void {
  if (e.t === 'skillUsed') tally[e.seat]!.skills++;
  if (e.t === 'pointsGained') {
    if (['blackjack', 'hostBlackjack', 'twoAces', 'hostTwoAces'].includes(e.reason)) tally[e.seat]!.blackjacks++; // a Xì bành as well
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
