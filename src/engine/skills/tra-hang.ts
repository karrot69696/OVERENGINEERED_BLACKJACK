import { cardIds, cardIn, onEvent, type Skill } from '../skill.ts';

/** Trả Hàng (Deliverance): send one of your cards to the bottom of the deck. */
export const traHang: Skill = {
  id: 'traHang',
  uses: 3,
  active: {
    choices: (g) => (g.hand().length > 0 ? { kind: 'card', cards: cardIds(g.hand()) } : null),
    run: (g, choice) => g.returnToDeck(cardIn(choice)),
  },
  triggers: [
    // Passive: +1 use when your turn starts, +3 when you are the host.
    onEvent('turnStarted', {
      id: 'traHang.restock',
      when: (g, e) => e.seat === g.me,
      run: (g, e) => g.gainUses(e.role === 'host' ? 3 : 1),
    }),
  ],
};
