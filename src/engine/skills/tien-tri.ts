import type { Skill } from '../skill.ts';

/** Tiên Tri: look at what comes next, and send away what you do not like. But for every card you send away you have to hit. */
export const tienTri: Skill = {
  id: 'tienTri',
  active: {
    choices: (g) => (g.table.deckCount > 0 ? { kind: 'mode', modes: ['light'] } : null),
    run: (g) => g.foretell(g.rules.visions),
  },
  triggers: [],
};
