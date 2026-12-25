import type { Skill } from '../skill.ts';

/** Án Tử: before the host's first battle, the best hand among the others loses its best card. The engine swings when it is time. */
export const chemDau: Skill = {
  id: 'chemDau',
  immune: ['quyNhap'],
  active: {
    choices: ({ table, me, immune }) => {
      const prey = table.seats.some(({ status }, seat) => seat !== me && seat !== table.host && status !== 'out' && !immune(seat));
      return table.fought || table.scythe !== null || !prey ? null : { kind: 'mode', modes: ['raise'] };
    },
    run: (g) => g.raiseScythe(),
  },
  triggers: [],
};
