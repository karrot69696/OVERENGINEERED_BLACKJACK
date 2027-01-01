import { bonusHand, BUST_OVER, handValue } from '../cards.ts';
import { cardIds, cardIn, onEvent, type Skill } from '../skill.ts';

/** Tố Giác: give up a card to cancel a skill that somebody just paid for. */
export const batBai: Skill = {
  id: 'batBai',
  counter: {
    when: (g) => g.hand().length > 0,
    ask: (g) => ({ kind: 'card', cards: cardIds(g.hand()) }),
    run: (g, choice) => g.returnToDeck(cardIn(choice)),
  },
  triggers: [
    // Passive: dealt three cards, keep two. The third only comes once dealt blackjacks have
    // been paid, so a 21 made by choosing is a normal one, for the host too.
    onEvent('handsDealt', {
      id: 'batBai.choose',
      when: (g) => g.table.seats[g.me]!.status !== 'stood', // dealt a hand that is paid already
      *run(g) {
        g.draw(1);
        const hand = g.hand();
        const without = (id: number): number => {
          const two = hand.filter((c) => c.id !== id);
          return bonusHand(two) === 'twoAces' ? BUST_OVER + 1 : handValue(two); // better than any 21
        };
        const fallback = cardIds(hand).reduce((a, b) => (without(b) > without(a) ? b : a));
        const [dropped] = yield* g.askEach([
          {
            seat: g.me, step: 'drop', ms: g.rules.dropMs,
            choices: { kind: 'card', cards: cardIds(hand) },
            fallback: { kind: 'card', card: fallback },
          },
        ]);
        g.returnToDeck(cardIn(dropped));
      },
    }),
  ],
};
