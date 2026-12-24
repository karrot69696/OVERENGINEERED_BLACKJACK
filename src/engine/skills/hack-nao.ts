import { cardIds, cardIn, seatsIn, type KnownCard, type Skill } from '../skill.ts';

/** Ace is 1, J Q K are 11 12 13, and earlier boosts count, so boosts can snowball. */
const strength = (c: KnownCard): number => c.face.rank + c.bonus;

/**
 * Hack Não (Neural Gambit): two players each reveal a card. You pick one of the
 * two, and it gains the difference between them.
 */
export const hackNao: Skill = {
  id: 'hackNao',
  uses: 2,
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
      g.boost(cardIn(boosted), Math.abs(strength(a) - strength(b)));
      g.hide(wereHidden);
    },
  },
  triggers: [],
};
