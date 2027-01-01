import { onEvent, ownHand, type Ctx, type Skill } from '../skill.ts';

const able = (g: Ctx): boolean => g.table.deckCount > 0 && g.loose().length > 0;
const light = { kind: 'mode' as const, modes: ['light' as const] };

/**
 * Tiên Tri: look at what comes next, and take what you like for cards of your own. The last one you take has Duyên:
 * whoever lets go of it gets another card of its kind. The engine sees to that, whatever makes it leave a hand.
 */
export const tienTri: Skill = {
  id: 'tienTri',
  active: {
    touches: ownHand,
    choices: (g) => (able(g) ? light : null),
    run: (g) => g.foretell(g.rules.visions),
  },
  triggers: [
    // Before one's own battle or duel. The host has the button, right up to choosing whom to battle.
    onEvent('battleNext', {
      id: 'tienTri.foresee',
      touches: ownHand,
      when: (g, e) => g.me !== g.table.host && [e.a, e.b].includes(g.me) && able(g),
      ask: () => light,
      run: (g) => g.foretell(g.rules.visions),
    }),
  ],
};
