import type { Choice } from '../asks.ts';
import { modeIn, onChange, onEvent, ownHand, type Ctx, type Skill } from '../skill.ts';
import type { Mode } from '../table.ts';

const cost = (choice?: Choice): number => (modeIn(choice) === 'rewind' ? 1 : 0);
const apply = (g: Ctx, choice?: Choice): void => (modeIn(choice) === 'rewind' ? g.rewind() : g.snapshot());
/** The first time in a round that she goes back outside her own turn, that use comes back. */
const applyElsewhere = (g: Ctx, choice?: Choice): void => {
  apply(g, choice);
  if (modeIn(choice) === 'rewind' && g.first('quayXe.echo')) g.gainUses(g.rules.echo);
};
/** When somebody else's turn starts: save. Or, with a saved Xì dách or Ngũ linh lying open for everyone to pick from, turn it face-down again. */
const between = (g: Ctx, role: 'player' | 'host'): Mode[] => {
  if (g.table.seats[g.me]!.battled) return []; // nobody takes anything from them any more
  const modes = g.timeModes();
  if (modes.includes('snapshot')) return role === 'player' ? ['snapshot'] : [];
  return modes.includes('rewind') && g.shows() !== null ? ['rewind'] : [];
};

/**
 * Vùng Ký Ức: remember your hand for free, then spend a use to go
 * back to it. Snapshots store ranks only, so suits may differ and boosts are lost. What Xoá Sổ has erased stays erased and stays in the hand.
 */
export const quayXe: Skill = {
  id: 'quayXe',
  active: {
    touches: ownHand,
    choices: (g) => (g.timeModes().length > 0 ? { kind: 'mode', modes: g.timeModes() } : null),
    cost,
    run: apply,
  },
  triggers: [
    onEvent('turnStarted', {
      id: 'quayXe.seal',
      touches: ownHand,
      when: (g, e) => e.seat !== g.me && between(g, e.role).length > 0,
      ask: (g, e) => ({ kind: 'mode', modes: between(g, e.role) }),
      cost,
      run: (g, _e, choice) => applyElsewhere(g, choice),
    }),
    // Your hand's value changed, whatever the reason. While you are playing your
    // turn there is no prompt, because the skill button offers the same choice.
    onChange((g) => g.value(), {
      id: 'quayXe.rollback',
      touches: ownHand,
      when: (g, change) => g.table.seats[g.me]!.status !== 'acting' && !change.causes.has('quayXe') && g.timeModes().length > 0,
      ask: (g) => ({ kind: 'mode', modes: g.timeModes() }),
      cost,
      run: (g, _change, choice) => applyElsewhere(g, choice),
    }),
  ],
};
