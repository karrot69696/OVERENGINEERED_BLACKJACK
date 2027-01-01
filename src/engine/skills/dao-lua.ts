import { BUST_OVER, cardValue, handValue } from '../cards.ts';
import { cardIds, cardIn, ownHand, seatsIn, type KnownCard, type Skill } from '../skill.ts';

/** The first of the best, going by the score. */
const best = (cards: readonly KnownCard[], score: (c: KnownCard) => number): KnownCard =>
  cards.reduce((a, b) => (score(b) > score(a) ? b : a));

/**
 * Lừa Đảo: everyone you invite puts a card in, and so do you.
 * You see them all and keep one. The rest is shuffled and handed back.
 */
export const daoLua: Skill = {
  id: 'daoLua',
  active: {
    touches: ownHand,
    choices: (g) => {
      const seats = g.seats().filter((s) => s !== g.me && g.hand(s).length > 0);
      if (seats.length === 0 || g.hand().length === 0) return null;
      return { kind: 'seats', seats, count: Math.min(g.uses, seats.length), atLeast: 1 };
    },
    *run(g, choice) {
      const invited = seatsIn(choice);
      // Nobody who is invited can pass on what they got last time, unless they have nothing else.
      const ownable = (seat: number): readonly KnownCard[] => {
        const fresh = g.hand(seat).filter((c) => seat === g.me || !c.pooled);
        return fresh.length > 0 ? fresh : g.hand(seat);
      };
      const picks = yield* g.askEach(
        [g.me, ...invited].map((seat) => ({
          seat,
          step: 'pool' as const,
          ms: g.rules.poolMs,
          choices: { kind: 'card' as const, cards: cardIds(ownable(seat)) },
          fallback: { kind: 'card' as const, card: best(ownable(seat), (c) => cardValue(c, 11)).id },
        })),
      );
      g.pool(picks.map(cardIn));

      const cards = g.table.pool!.cards as KnownCard[]; // the owner has seen them now
      // Too slow: whatever makes the best hand, or the least bust one.
      const worth = (c: KnownCard): number => {
        const value = handValue([...g.hand(), c]);
        return value > BUST_OVER ? -value : value;
      };
      const [taken] = yield* g.askEach([
        { seat: g.me, step: 'take', choices: { kind: 'card', cards: cardIds(cards) }, fallback: { kind: 'card', card: best(cards, worth).id } },
      ]);
      g.takeFromPool(cardIn(taken));
      g.dealPool(invited);
    },
  },
  triggers: [],
};
