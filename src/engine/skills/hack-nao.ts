import { strengthOf } from '../cards.ts';
import { cardIds, cardIn, seatsIn, type KnownCard, type Skill } from '../skill.ts';

/**
 * Giao Kèo: two players each reveal a card. You pick one of the
 * two, and it gains the difference between them.
 */
export const hackNao: Skill = {
  id: 'hackNao',
  active: {
    choices: (g) => {
      const seats = g.seats().filter((s) => g.hand(s).length > 0);
      return seats.length >= 2 ? { kind: 'seats', seats, count: 2 } : null;
    },
    *run(g, choice) {
      const picks = yield* g.askEach(
        seatsIn(choice).map((seat) => ({
          seat,
          step: 'reveal' as const,
          choices: { kind: 'card' as const, cards: cardIds(g.hand(seat)) },
        })),
      );
      const pair = picks.map(cardIn);
      const [a, b] = pair.map(g.card) as [KnownCard, KnownCard];
      const wereHidden = pair.filter((id) => !g.card(id).faceUp);

      g.reveal(pair, 'skill');
      const [boosted] = yield* g.askEach([
        { seat: g.me, step: 'boost', choices: { kind: 'card', cards: pair } },
      ]);
      g.boost(cardIn(boosted), Math.abs(strengthOf(a) - strengthOf(b)));
      g.hide(wereHidden);
    },
  },
  triggers: [],
};
