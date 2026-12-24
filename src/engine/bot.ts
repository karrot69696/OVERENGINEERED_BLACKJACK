/**
 * The computer player. It fills empty seats and stands in for anyone who drops.
 *
 * It is given the same table a person in that seat would see, so it cannot
 * peek: cards it has not seen arrive with `face: null`.
 */
import { randomChoice, type ActionAsk, type Answer, type Ask, type Choice, type ChoiceSpec, type PickAsk, type ReactAsk } from './asks.ts';
import { BUST_OVER, handValue, type Face, type Rank } from './cards.ts';
import type { Seat, Table, TableCard } from './table.ts';

type Known = { face: Face; bonus: number };
type SeatSpec = Extract<ChoiceSpec, { kind: 'seats' }>;

const UNSEEN_CARD = 7; // about what a card you cannot see is worth
const card = (id: number): Choice => ({ kind: 'card', card: id });
const pick = (choice: Choice): Answer => ({ do: 'pick', choice });
const use = (choice: Choice): Answer => ({ do: 'skill', choice });

export function botAnswer(ask: Ask, table: Table, random: () => number): Answer {
  const mind = new Mind(ask.seat, table, random);
  switch (ask.kind) {
    case 'action':
      return mind.act(ask);
    case 'react':
      return mind.react(ask);
    case 'pick':
      return mind.pick(ask);
    case 'look':
      return { do: 'pass' };
  }
}

class Mind {
  readonly #me: Seat;
  readonly #table: Table;
  readonly #random: () => number;
  readonly #hand: TableCard[];
  readonly #value: number;

  constructor(me: Seat, table: Table, random: () => number) {
    this.#me = me;
    this.#table = table;
    this.#random = random;
    this.#hand = table.seats[me]!.hand;
    this.#value = handValue(this.#hand.map(known));
  }

  act(ask: ActionAsk): Answer {
    const skill = 'choices' in ask.skill ? this.#skill(ask.skill.choices) : null;
    if (skill) return use(skill);
    if (ask.hit && this.#wantsCard()) return { do: 'hit' };
    if (ask.stand) return { do: 'stand' };
    // Weakest looking first: a long hand has probably bust.
    const cards = (s: Seat): number => this.#table.seats[s]!.hand.length;
    const seat = ask.battle.toSorted((a, b) => cards(b) - cards(a))[0]!;
    return { do: 'battle', seat };
  }

  react({ choices, about }: ReactAsk): Answer {
    const drawn = this.#find(about?.cardId);
    let choice: Choice | null;
    if (choices.kind === 'card' && drawn?.face) choice = this.#swap(choices.cards, { face: drawn.face, bonus: drawn.bonus });
    else if (choices.kind === 'seats' && about) choice = this.#deflect(choices, about.seat);
    else choice = this.#skill(choices); // no card to judge by, so think as on our own turn
    return choice ? pick(choice) : { do: 'pass' };
  }

  pick(ask: PickAsk): Answer {
    const { choices } = ask;
    if (choices.kind !== 'card' || (ask.step !== 'reveal' && ask.step !== 'boost')) {
      return pick(randomChoice(choices, this.#random)); // a question nobody has taught it yet
    }
    if (ask.step === 'reveal') {
      // The boost is the gap between two cards: go extreme for our own trick, stay in the middle for others'.
      const gap = (id: number): number => Math.abs(strength(this.#find(id)!) - UNSEEN_CARD);
      const sorted = choices.cards.toSorted((a, b) => gap(a) - gap(b));
      return pick(card(ask.by === this.#me ? sorted.at(-1)! : sorted[0]!));
    }
    const [a, b] = choices.cards.map((id) => this.#find(id)!) as [TableCard, TableCard];
    const amount = Math.abs(strength(a) - strength(b));
    const worth = (id: number): number => {
      const owner = this.#table.seats.findIndex((s) => s.hand.some((c) => c.id === id));
      if (owner === this.#me) return score(this.#value + amount) - score(this.#value);
      const before = this.#guess(owner);
      return this.#isEnemy(owner) ? score(before) - score(before + amount) : 0;
    };
    return pick(card(choices.cards.reduce((x, y) => (worth(y) > worth(x) ? y : x))));
  }

  // ------------------------------------------------------------ judgement

  #wantsCard(): boolean {
    if (this.#value >= BUST_OVER) return false;
    if (this.#hand.length >= 5) return false;
    if (this.#hand.length === 4) return this.#value <= 18; // Ngũ linh pays 5
    if (this.#value < 17) return true;
    const risk = 1 - (BUST_OVER - this.#value) / 13;
    return this.#random() > risk + 0.12;
  }

  #skill(choices: ChoiceSpec): Choice | null {
    if (choices.kind === 'mode') {
      const mode = this.#timeTravel(choices.modes);
      return mode && { kind: 'mode', mode };
    }
    if (choices.kind === 'card') {
      const bust = this.#value > BUST_OVER;
      const stiff = this.#value >= 12 && this.#value <= 16 && this.#hand.length < 4;
      if (!bust && !(stiff && this.#random() < 0.5)) return null;
      const kept = choices.cards.map((id) => ({ id, left: this.#without(id) }));
      // Bust: keep the best legal total. Stiff hand: throw the card that leaves a 10 or an ace.
      const best = kept.reduce((a, b) =>
        (bust ? score(b.left) > score(a.left) : openness(b.left) > openness(a.left)) ? b : a,
      );
      return card(best.id);
    }
    // Hack Não: worth it against an enemy still to be battled.
    const targets = choices.seats.filter((s) => this.#isEnemy(s));
    if (targets.length === 0 || this.#random() < 0.35) return null;
    return this.#aim(this.#strongest(targets), choices);
  }

  /** As many players as asked for: the target, then ourselves if allowed, then anyone. */
  #aim(target: Seat, { seats, count }: SeatSpec): Choice {
    const chosen = [target, ...seats.filter((s) => s === this.#me && s !== target)].slice(0, count);
    const rest = seats.filter((s) => !chosen.includes(s));
    while (chosen.length < count) chosen.push(rest.splice(Math.floor(this.#random() * rest.length), 1)[0]!);
    return { kind: 'seats', seats: chosen };
  }

  /** Give one of our cards for the one just drawn, if that leaves a better hand. */
  #swap(cards: readonly number[], drawn: Known): Choice | null {
    const swaps = cards.map((id) => ({ id, score: score(this.#without(id, drawn)) }));
    const best = swaps.reduce((a, b) => (b.score > a.score ? b : a));
    return best.score > score(this.#value) ? card(best.id) : null;
  }

  #timeTravel(modes: readonly ('snapshot' | 'rewind')[]): 'snapshot' | 'rewind' | null {
    const saved = this.#table.seats[this.#me]!.snapshot?.ranks;
    const savedScore = saved ? score(rankValue(saved)) : 0;
    if (modes.includes('rewind') && savedScore > score(this.#value)) return 'rewind';
    if (modes.includes('snapshot') && score(this.#value) > savedScore) return 'snapshot';
    return null;
  }

  #deflect(choices: SeatSpec, holder: Seat): Choice | null {
    const enemies = choices.seats.filter((s) => this.#isEnemy(s));
    const likelyToBust = this.#strongest(enemies.length > 0 ? enemies : choices.seats);
    const send = this.#aim(likelyToBust, choices);
    if (holder === this.#me) return this.#value > BUST_OVER ? send : null;
    const settled = this.#table.seats[likelyToBust]!.status === 'stood';
    return enemies.length > 0 && settled && this.#guess(likelyToBust) >= 14 ? send : null;
  }

  /** Players only ever fight the host. The host fights everyone not battled yet. */
  #isEnemy(seat: Seat): boolean {
    const { host, seats } = this.#table;
    if (seat === this.#me) return false;
    if (this.#me !== host) return seat === host && !seats[this.#me]!.battled;
    return !seats[seat]!.battled && seats[seat]!.status !== 'out';
  }

  #strongest(seats: readonly Seat[]): Seat {
    return seats.toSorted((a, b) => this.#guess(b) - this.#guess(a))[0]!;
  }

  /** What another hand is probably worth. Someone who stood most likely has 17 or more. */
  #guess(seat: Seat): number {
    const { hand, status } = this.#table.seats[seat]!;
    const seen = hand.filter((c) => c.face);
    const unseen = hand.length - seen.length;
    const total = handValue(seen.map(known)) + unseen * UNSEEN_CARD + hand.reduce((n, c) => n + (c.face ? 0 : c.bonus), 0);
    return status === 'stood' && unseen > 0 ? Math.max(total, 17) : total;
  }

  #find(id: number | undefined): TableCard | undefined {
    for (const seat of this.#table.seats) {
      const found = seat.hand.find((c) => c.id === id);
      if (found) return found;
    }
    return undefined;
  }

  #without(id: number, instead?: Known): number {
    const rest = this.#hand.filter((c) => c.id !== id).map(known);
    return handValue(instead ? [...rest, instead] : rest);
  }
}

const known = (c: TableCard): Known => {
  if (!c.face) throw new Error('the bot tried to read a card it has not seen');
  return { face: c.face, bonus: c.bonus };
};
const strength = (c: TableCard): number => (c.face?.rank ?? UNSEEN_CARD) + c.bonus;
/** A bust hand is worth nothing. */
const score = (value: number): number => (value > BUST_OVER ? 0 : value);
/** How good a total is to draw to: 10 and 11 are one card from 21, a small total is safe. */
const openness = (value: number): number => (value === 11 || value === 10 ? 20 : 12 - value);
const rankValue = (ranks: readonly Rank[]): number =>
  handValue(ranks.map((rank) => ({ face: { rank, suit: 'S' as const }, bonus: 0 })));
