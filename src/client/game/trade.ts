/**
 * Cards that change places before anybody else hears of it: Tiên Tri's with the deck, and Chiếm Hữu's between two hands. Two taps, in any order, and
 * whatever lies in the two places is swapped.
 */
import type { Choice, ChoiceSpec, Seat } from '../../engine/index.ts';

/** A card of the table, or one that the deck has given up, by its number. */
export type Piece = { card: number } | { index: number };
/** `theirs`: the hand of somebody else. `top` and `bottom`: what goes back into the deck, in the order in which it will come out. */
export type Zone = 'hand' | 'theirs' | 'top' | 'bottom';
export interface Slot {
  zone: Zone;
  holds: Piece | null;
}
export type TradeSpec = Extract<ChoiceSpec, { kind: 'exchange' | 'swap' }>;

/** What somebody has moved so far. */
export interface Swaps {
  /** Whose hand it is, and whose is the other one, if it is not the deck. */
  seat: Seat;
  other: Seat | null;
  slots: readonly Slot[];
  /** The place that has been tapped, and waits for another one to go with it. */
  picked: number | null;
  /** The cards of the hand that go, and those of the deck that come for them. The last of these brings Duyên. */
  given: readonly number[];
  came: readonly number[];
  /** They can still change their mind. */
  open: boolean;
}

const same = (a: Piece | null, b: Piece): boolean => a !== null && ('card' in a ? 'card' in b && a.card === b.card : 'index' in b && a.index === b.index);
/** As many cards as before have to be in a hand afterwards. */
const isHand = ({ zone }: Slot): boolean => zone === 'hand' || zone === 'theirs';

export const isTrade = (spec: ChoiceSpec | null | undefined): spec is TradeSpec => spec?.kind === 'exchange' || spec?.kind === 'swap';

export class Trade {
  readonly #start: readonly Slot[];
  #slots: Slot[];
  #picked: number | null = null;
  #came: number[] = [];

  constructor(spec: TradeSpec) {
    const cards = (zone: Zone, ids: readonly number[]): Slot[] => ids.map((card) => ({ zone, holds: { card } }));
    const places = spec.kind === 'exchange' ? Array.from({ length: spec.count }, (_, index) => index) : [];
    this.#start =
      spec.kind === 'swap'
        ? [...cards('hand', spec.mine), ...cards('theirs', spec.theirs)]
        : [...cards('hand', spec.cards), ...places.map((index): Slot => ({ zone: 'top', holds: { index } })), ...places.map((): Slot => ({ zone: 'bottom', holds: null }))];
    this.#slots = [...this.#start];
  }

  /** The card that waits for another place. */
  get picked(): Piece | null {
    return this.#picked === null ? null : this.#slots[this.#picked]!.holds;
  }

  get touched(): boolean {
    return this.changed || this.#picked !== null;
  }

  get changed(): boolean {
    return this.#slots.some(({ holds }, i) => JSON.stringify(holds) !== JSON.stringify(this.#start[i]!.holds));
  }

  tap(what: Piece | { slot: number }): void {
    const at = 'slot' in what ? what.slot : this.#slots.findIndex((s) => same(s.holds, what));
    const place = this.#slots[at];
    if (!place) return;
    const first = this.#picked;
    if (first === null || first === at) return void (this.#picked = first === at ? null : at);
    const other = this.#slots[first]!;
    const full = place.holds !== null && other.holds !== null;
    if ((isHand(place) || isHand(other)) && !full) return; // that would leave a hole in a hand
    if (!full && !place.holds && !other.holds) return void (this.#picked = at);
    if (isHand(place) && place.zone === other.zone) return void (this.#picked = at);
    [this.#slots[first], this.#slots[at]] = [{ ...other, holds: place.holds }, { ...place, holds: other.holds }];
    this.#picked = null;
    const now = this.#in('hand').flatMap((p) => ('index' in p ? [p.index] : []));
    this.#came = [...this.#came.filter((i) => now.includes(i)), ...now.filter((i) => !this.#came.includes(i))];
  }

  #in(...zones: Zone[]): Piece[] {
    return this.#slots.flatMap(({ zone, holds }) => (holds && zones.includes(zone) ? [holds] : []));
  }

  /** Cards of the hand in the deck's rows, or in the other hand. */
  get #given(): number[] {
    const mine = this.#start.flatMap(({ zone, holds }) => (zone === 'hand' && holds && 'card' in holds ? [holds.card] : []));
    return this.#in('theirs', 'top', 'bottom').flatMap((p) => ('card' in p && mine.includes(p.card) ? [p.card] : []));
  }

  /** null while nothing has changed. */
  get choice(): Extract<Choice, { kind: 'exchange' | 'swap' }> | null {
    const given = this.#given;
    if (this.#start.some((s) => s.zone === 'theirs')) {
      const theirs = this.#start.flatMap(({ zone, holds }) => (zone === 'theirs' && holds && 'card' in holds ? [holds.card] : []));
      // Whoever came for a card takes its place, as far as that card has left the hand.
      const pairs: [number, number][] = [];
      const late: number[] = [];
      this.#slots.forEach(({ zone, holds }, i) => {
        if (zone !== 'hand' || !holds || !('card' in holds) || !theirs.includes(holds.card)) return;
        const home = this.#start[i]!.holds as { card: number };
        if (given.includes(home.card)) pairs.push([home.card, holds.card]);
        else late.push(holds.card);
      });
      const rest = given.filter((card) => !pairs.some(([mine]) => mine === card));
      late.forEach((card, i) => pairs.push([rest[i]!, card]));
      return pairs.length > 0 ? { kind: 'swap', give: pairs.map(([mine]) => mine), take: pairs.map(([, card]) => card) } : null;
    }
    if (!this.changed) return null;
    const take = this.#came;
    // A card that is given stands for the place of the one that came for it.
    const places = (zone: Zone): number[] => this.#in(zone).map((p) => ('index' in p ? p.index : take[given.indexOf(p.card)]!));
    return { kind: 'exchange', give: given, take, top: places('top'), bottom: places('bottom') };
  }

  view(seat: Seat, other: Seat | null, open: boolean): Swaps {
    return { seat, other, slots: this.#slots, picked: this.#picked, given: this.#given, came: this.#came, open };
  }
}
