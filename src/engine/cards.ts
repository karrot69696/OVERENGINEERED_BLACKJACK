export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
export type Suit = 'S' | 'H' | 'D' | 'C';

/** What is printed on a card. Never leaves the server for a card the viewer has not seen. */
export interface Face {
  rank: Rank;
  suit: Suit;
}

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
/** The way people write a rank. */
export const RANK_TEXT: Record<Rank, string> = {
  1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K',
};

export const BUST_OVER = 21;

export function freshDeck(): Face[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
}

/** Stable key for a printed card. The deck holds exactly one of each. */
export const faceKey = (f: Face): string => `${f.rank}${f.suit}`;

/** As it lies on the table: with what skills have done to it. */
export interface Played {
  face: Face;
  bonus: number;
  /** Erased by Xoá Sổ: worth nothing until the round is over, whatever is added to it. */
  zero?: true;
  /** Made by Biến Hình: an ace that is not from the deck and never goes there. */
  fake?: true;
}

/**
 * Best total for a hand. Each ace counts as 11, 10 or 1, whichever gives the
 * highest total that does not go over `limit`. Changes to a card come on top.
 *
 * The original resolved aces one at a time, so A + A + K came out as 22. Trying
 * every split of the aces gives the 21 the rules promise.
 */
export function handValue(cards: readonly Played[], limit = BUST_OVER): number {
  let fixed = 0;
  let aces = 0;
  let weak: number[] | null = null;
  for (const { face, bonus, zero } of cards) {
    if (zero) continue;
    if (face.rank !== 1) fixed += Math.max(0, Math.min(face.rank, 10) + bonus);
    else if (bonus < -1) (weak ??= []).push(bonus);
    else [aces, fixed] = [aces + 1, fixed + bonus];
  }
  if (weak) return withWeakAces(fixed, aces, weak, limit);
  let best = fixed + aces;
  for (let elevens = 0; elevens <= aces; elevens++) {
    for (let tens = 0; tens <= aces - elevens; tens++) {
      const total = fixed + elevens * 11 + tens * 10 + (aces - elevens - tens);
      if (total <= limit && total > best) best = total;
    }
  }
  return best;
}

/** So much has been taken off some of the aces that they cannot count as 1 and all of it. No card is worth less than nothing. */
function withWeakAces(fixed: number, aces: number, weak: readonly number[], limit: number): number {
  let totals = [fixed];
  for (const bonus of [...Array<number>(aces).fill(0), ...weak]) totals = [...new Set(totals.flatMap((n) => [11, 10, 1].map((ace) => n + Math.max(0, ace + bonus))))];
  const fit = totals.filter((n) => n <= limit);
  return fit.length > 0 ? Math.max(...fit) : Math.min(...totals);
}

/** The highest total whose half, rounded down, is not bust. */
export const HALF_LIMIT = BUST_OVER * 2 + 1;

/**
 * What a hand counts for in a battle, and what its cards add up to. Halved, its
 * aces go for the best half, which can be a different total than usual.
 */
export function battleValue(cards: readonly Played[], halved: boolean): { value: number; total: number } {
  const total = handValue(cards, halved ? HALF_LIMIT : BUST_OVER);
  return { value: halved ? Math.floor(total / 2) : total, total };
}

/** One card on its own, with J, Q and K as 10. However much is taken off it, it never goes below 0. */
export const cardValue = ({ face, bonus, zero }: Played, ace: 1 | 11): number => (zero ? 0 : Math.max(0, (face.rank === 1 ? ace : Math.min(face.rank, 10)) + bonus));

/** What it is worth in a Giao Kèo: J, Q and K go on to 11, 12, 13, and earlier changes count. */
export const strengthOf = ({ face, bonus, zero }: Played): number => (zero ? 0 : Math.max(0, face.rank + bonus));

/** The hand that pays on the spot, if this is one. It goes by the real cards alone, as if the fake aces were not there. Those only count for the total. */
export function bonusHand(cards: readonly Played[]): 'twoAces' | 'blackjack' | 'fiveCards' | null {
  const real = cards.filter((c) => !c.fake);
  const total = handValue(real);
  if (real.length === 2 && !real.some((c) => c.zero)) {
    if (real.every((c) => c.face.rank === 1)) return 'twoAces'; // whatever skills have put on them
    if (total === BUST_OVER) return 'blackjack';
  }
  return real.length === 5 && total <= BUST_OVER ? 'fiveCards' : null;
}

/** To find the best of several hands that somebody could have: a Xì bành, then the higher total, and over 21 the lower one. */
export function rankOf(cards: readonly Played[]): number {
  if (bonusHand(cards) === 'twoAces') return Infinity;
  const total = handValue(cards);
  return total > BUST_OVER ? -total : total;
}

/** Why a hand counts for nothing in a battle: over 21 (quắc), or too few points (non). */
export type Flaw = 'bust' | 'young';

/** `value` is what the hand counts for in the end, and `least` what it needs. Five cards are a good hand, however little they add up to. */
export function flawOf(cards: readonly Played[], value: number, least: number): Flaw | null {
  if (value > BUST_OVER) return 'bust';
  return value < least && bonusHand(cards) !== 'fiveCards' ? 'young' : null;
}

/** Counts per rank, for comparing and searching hands regardless of order or suit. */
export function countRanks(ranks: readonly Rank[]): Map<Rank, number> {
  const counts = new Map<Rank, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  return counts;
}

export function sameRanks(a: readonly Rank[], b: readonly Rank[]): boolean {
  if (a.length !== b.length) return false;
  const left = countRanks(a);
  for (const [rank, n] of countRanks(b)) if (left.get(rank) !== n) return false;
  return true;
}
