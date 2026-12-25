import { cardIn, type Skill } from '../skill.ts';

/** Xoá Sổ: a card in any hand is worth nothing until the round is over. */
export const xoaSo: Skill = {
  id: 'xoaSo',
  active: {
    choices: (g) => {
      const cards = g.table.seats.flatMap((s) => (s.status === 'out' ? [] : s.hand.filter((c) => !c.zero).map((c) => c.id)));
      return cards.length > 0 ? { kind: 'card', cards } : null;
    },
    run: (g, choice) => g.strikeOut(cardIn(choice)),
  },
  triggers: [],
};
