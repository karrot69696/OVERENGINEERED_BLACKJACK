import { onEvent, seatsIn, type Ctx, type Skill } from '../skill.ts';
import type { Seat } from '../table.ts';

const free = (g: Ctx, seat: Seat): boolean => {
  const { status, talisman } = g.table.seats[seat]!;
  return seat !== g.me && status !== 'out' && talisman === null && !g.immune(seat);
};
/** A host who has begun to battle is only waiting for somebody else's extra turn. */
const turnToCome = ({ table }: Ctx, seat: Seat): boolean => table.seats[seat]!.status === 'waiting' && !(seat === table.host && table.fought);

/**
 * Quỷ Nhập: a talisman on somebody. You decide once for them: what they do first in their turn, or what their skill
 * answers if it gets a chance before that. The engine sees to both.
 */
export const quyNhap: Skill = {
  id: 'quyNhap',
  immune: ['chemDau'],
  active: {
    choices: (g) => {
      // On somebody who has had their turn it only does something if their skill can still react.
      const seats = g.seats().filter((s) => free(g, s) && (turnToCome(g, s) || g.reacts(s)));
      return seats.length > 0 ? { kind: 'seats', seats, count: 1 } : null;
    },
    run: (g, choice) => g.haunt(seatsIn(choice)[0]!),
  },
  triggers: [
    onEvent('turnNext', {
      id: 'quyNhap.ambush',
      when: (g, e) => free(g, e.seat),
      ask: (_g, e) => ({ kind: 'seats', seats: [e.seat], count: 1 }),
      run: (g, _e, choice) => g.haunt(seatsIn(choice)[0]!),
    }),
  ],
};
