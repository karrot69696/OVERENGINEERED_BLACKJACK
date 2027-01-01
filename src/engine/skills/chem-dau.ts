import type { Ctx, Skill } from '../skill.ts';
import type { Seat } from '../table.ts';

const prey = (g: Ctx): Seat[] => g.seats().filter((s) => s !== g.me && s !== g.table.host && !g.immune(s));

/** Án Tử: before the host's first battle, the best hand among the others loses its best card. The engine swings when it is time. */
export const chemDau: Skill = {
  id: 'chemDau',
  immune: ['quyNhap'],
  unstoppable: true,
  active: {
    prey,
    choices: (g) => (g.table.fought || g.table.scythe !== null || prey(g).length === 0 ? null : { kind: 'mode', modes: ['raise'] }),
    run: (g) => g.raiseScythe(),
  },
  triggers: [],
};
