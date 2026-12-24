export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
export type Suit = 'S' | 'H' | 'D' | 'C';

/** What is printed on a card. Never leaves the server for a card the viewer has not seen. */
export interface Face {
  rank: Rank;
  suit: Suit;
}

export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export const BUST_OVER = 21;

export function freshDeck(): Face[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
}

/** Stable key for a printed card. The deck holds exactly one of each. */
export const faceKey = (f: Face): string => `${f.rank}${f.suit}`;

type Card = { face: Face; bonus: number };

/**
 * Best total for a hand. Each ace counts as 11, 10 or 1, whichever gives the
 * highest total that does not go over `limit`. Changes to a card come on top.
 *
 * The original resolved aces one at a time, so A + A + K came out as 22. Trying
 * every split of the aces gives the 21 the rules promise.
 */
export function handValue(cards: readonly Card[], limit = BUST_OVER): number {
  let fixed = 0;
  let aces = 0;
  for (const { face, bonus } of cards) {
    if (face.rank === 1) aces++;
    else fixed += Math.min(face.rank, 10);
    fixed += bonus;
  }
  let best = fixed + aces;
  for (let elevens = 0; elevens <= aces; elevens++) {
    for (let tens = 0; tens <= aces - elevens; tens++) {
      const total = fixed + elevens * 11 + tens * 10 + (aces - elevens - tens);
      if (total <= limit && total > best) best = total;
    }
  }
  return best;
}

/** The highest total whose half, rounded down, is not bust. */
export const HALF_LIMIT = BUST_OVER * 2 + 1;

/**
 * What a hand counts for in a battle, and what its cards add up to. Halved, its
 * aces go for the best half, which can be a different total than usual.
 */
export function battleValue(cards: readonly Card[], halved: boolean): { value: number; total: number } {
  const total = handValue(cards, halved ? HALF_LIMIT : BUST_OVER);
  return { value: halved ? Math.floor(total / 2) : total, total };
}

/** One card on its own, with J, Q and K as 10. */
export const cardValue = ({ face, bonus }: Card, ace: 1 | 11): number => (face.rank === 1 ? ace : Math.min(face.rank, 10)) + bonus;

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
