import type { Skill } from '../skill.ts';

/** Biến Hình: an ace out of nowhere, for anyone. Or, for more, out of a card that somebody has already. */
export const bienHinh: Skill = {
  id: 'bienHinh',
  active: {
    price: ({ rules }, choice) => (choice?.kind === 'card' ? rules.transformation : 1),
    choices: (g) => {
      // One that is a plain fake ace already would not change.
      const cards = g.table.seats.flatMap(({ hand }) => hand.filter((c) => !c.fake || c.bonus !== 0 || c.fate || c.deals).map((c) => c.id));
      return { kind: 'target', seats: g.seats(), cards: g.uses >= g.rules.transformation ? cards : [] };
    },
    run: (g, choice) => {
      if (choice.kind === 'card') g.transform(choice.card);
      if (choice.kind === 'seats') g.addFake(choice.seats[0]!);
    },
  },
  triggers: [],
};
