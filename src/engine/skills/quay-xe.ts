import type { Choice } from '../asks.ts';
import { modeIn, onChange, onEvent, type Ctx, type Skill } from '../skill.ts';

const cost = (choice?: Choice): number => (modeIn(choice) === 'rewind' ? 1 : 0);
const apply = (g: Ctx, choice?: Choice): void => (modeIn(choice) === 'rewind' ? g.rewind() : g.snapshot());

/**
 * Vùng Ký Ức: remember your hand for free, then spend a use to go
 * back to it. Snapshots store ranks only, so suits may differ and boosts are lost.
 */
export const quayXe: Skill = {
  id: 'quayXe',
  active: {
    choices: (g) => (g.timeModes().length > 0 ? { kind: 'mode', modes: g.timeModes() } : null),
    cost,
    run: apply,
  },
  triggers: [
    // Another normal player's turn starts: you may take a snapshot.
    onEvent('turnStarted', {
      id: 'quayXe.seal',
      when: (g, e) => e.role === 'player' && e.seat !== g.me && g.timeModes().includes('snapshot'),
      ask: () => ({ kind: 'mode', modes: ['snapshot'] }),
      cost,
      run: (g, _e, choice) => apply(g, choice),
    }),
    // Your hand's value changed, whatever the reason. While you are playing your
    // turn there is no prompt, because the skill button offers the same choice.
    onChange((g) => g.value(), {
      id: 'quayXe.rollback',
      when: (g, change) => g.table.seats[g.me]!.status !== 'acting' && !change.causes.has('quayXe') && g.timeModes().length > 0,
      ask: (g) => ({ kind: 'mode', modes: g.timeModes() }),
      cost,
      run: (g, _change, choice) => {
        apply(g, choice);
        // The first time that somebody else's doing takes a use, it comes back.
        if (modeIn(choice) === 'rewind' && g.first('quayXe.echo')) g.gainUses(g.rules.echo);
      },
    }),
  ],
};
