import { cardIds, cardIn, modeIn, type Skill } from '../skill.ts';
import type { DeckEnd } from '../table.ts';

/** Giấu Bài: leave one of your cards on top of the deck for whoever draws next. Or, for more, somebody else's on either end of it. */
export const gatGio: Skill = {
  id: 'gatGio',
  // Passive: your own hits come from the bottom, so you never slip on your own card.
  drawsFrom: 'bottom',
  active: {
    price: (g, choice) => (choice && g.holderOf(cardIn(choice)) !== g.me ? g.rules.stash : 1),
    choices: (g) => {
      const { me, rules, table, uses } = g;
      // Nobody misses a card once they have been battled.
      const theirs = uses < rules.stash ? [] : table.seats.flatMap(({ hand, battled }, seat) => (seat === me || battled ? [] : cardIds(hand)));
      const cards = [...cardIds(g.hand()), ...theirs];
      return cards.length > 0 ? { kind: 'card', cards } : null;
    },
    *run(g, choice) {
      const card = cardIn(choice);
      if (g.holderOf(card) === g.me) return g.returnToDeck(card, 'top');
      const [where] = yield* g.askEach([{ seat: g.me, step: 'place', ms: g.rules.answerMs, choices: { kind: 'mode', modes: ['top', 'bottom'] }, fallback: { kind: 'mode', mode: 'top' } }]);
      g.peekCard(card); // only now, so the choice was a blind one
      g.stash(card, modeIn(where) as DeckEnd);
    },
  },
  triggers: [],
};
