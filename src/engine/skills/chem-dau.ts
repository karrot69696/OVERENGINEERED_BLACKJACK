import type { Skill } from '../skill.ts';

/** Chém Đầu: before the host's first battle, the best hand at the table loses its best card. The engine swings when it is time. */
export const chemDau: Skill = {
  id: 'chemDau',
  active: {
    choices: ({ table }) => (table.fought || table.scythe !== null ? null : { kind: 'mode', modes: ['raise'] }),
    run: (g) => g.raiseScythe(),
  },
  triggers: [],
};
