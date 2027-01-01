import { strengthOf } from '../cards.ts';
import { cardIds, cardIn, seatsIn, type Skill } from '../skill.ts';

/**
 * Giao Kèo: two players each show a card, and you hold the difference between them as a contract. Until your turn is over you can put it on any card, for
 * more points or for fewer. Whoever made you use it with Quỷ Nhập does that instead, on the spot. When that card goes back into the deck, whoever held it last pays you. The engine does both, see `#stick` and `#owes` in match.ts.
 */
export const hackNao: Skill = {
  id: 'hackNao',
  active: {
    choices: (g) => {
      const seats = g.seats().filter((s) => g.hand(s).length > 0);
      return seats.length >= 2 ? { kind: 'seats', seats, count: 2 } : null;
    },
    *run(g, choice) {
      // Nothing happens to the cards, so one that is erased can be shown as well. It counts as 0.
      const picks = yield* g.askEach(
        seatsIn(choice).map((seat) => ({ seat, step: 'reveal' as const, inPlace: true as const, choices: { kind: 'card' as const, cards: cardIds(g.hand(seat)) } })),
      );
      const pair = picks.map(cardIn);
      const wereHidden = pair.filter((id) => !g.card(id).faceUp);
      g.reveal(pair, 'skill');
      const [a, b] = pair.map((id) => strengthOf(g.card(id))) as [number, number];
      g.sign(Math.abs(a - b));
      g.hide(wereHidden);
      yield* g.stickFor();
    },
  },
  triggers: [],
};
