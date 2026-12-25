import { BUST_OVER } from '../cards.ts';
import { onChange, onEvent, seatsIn, type Ctx, type Skill } from '../skill.ts';
import type { Seat } from '../table.ts';

/** Whose turn has yet to come, and who has no talisman yet. */
const ready = (g: Ctx, seat: Seat): boolean => {
  const { status, talisman } = g.table.seats[seat]!;
  return seat !== g.me && status === 'waiting' && talisman === null;
};

/** Quỷ Nhập: a talisman on somebody. When their turn comes, you decide what they do first. The engine sees to that. */
export const quyNhap: Skill = {
  id: 'quyNhap',
  active: {
    choices: (g) => {
      const seats = g.seats().filter((s) => ready(g, s));
      return seats.length > 0 ? { kind: 'seats', seats, count: 1 } : null;
    },
    run: (g, choice) => g.haunt(seatsIn(choice)[0]!),
  },
  triggers: [
    onEvent('turnNext', {
      id: 'quyNhap.ambush',
      // Being asked says that there is a use left. So one that nobody knows of is either kept for your own turn, or
      // comes up when everyone saw your cards change after it, and then the question comes with or without one.
      when: (g, e) => ready(g, e.seat) && (g.openUses > 0 || g.nudged),
      bluff: true,
      ask: (_g, e) => ({ kind: 'seats', seats: [e.seat], count: 1 }),
      run: (g, _e, choice) => g.haunt(seatsIn(choice)[0]!),
    }),
    onChange((g) => g.value() > BUST_OVER, {
      id: 'quyNhap.rise',
      once: true,
      when: (_g, change) => change.now,
      run: (g) => g.gainHidden(g.rules.bustUses),
    }),
  ],
};
