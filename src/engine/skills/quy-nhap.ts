import type { ChoiceSpec } from '../asks.ts';
import { onEvent, seatsIn, timesIn, type Ctx, type Skill } from '../skill.ts';
import type { Seat } from '../table.ts';

const free = (g: Ctx, seat: Seat): boolean => seat !== g.me && g.table.seats[seat]!.talisman === null && !g.immune(seat);
/** A host who has begun to battle is only waiting for somebody else's extra turn. */
const turnToCome = ({ table }: Ctx, seat: Seat): boolean => table.seats[seat]!.status === 'waiting' && !(seat === table.host && table.fought);

const prey = (g: Ctx, seats: Seat[]): ChoiceSpec => ({ kind: 'seats', seats, count: 1, times: Math.min(g.uses, g.rules.talismans) });

/**
 * Quỷ Nhập: talismans on somebody. For each of them you decide once for them: what they do next at the start of their
 * turn, or what their skill answers if it gets a chance before that. The engine sees to both.
 */
export const quyNhap: Skill = {
  id: 'quyNhap',
  immune: ['chemDau'],
  active: {
    choices: (g) => {
      // On somebody who has had their turn it only does something if their skill can still react.
      const seats = g.seats().filter((s) => free(g, s) && (turnToCome(g, s) || g.reacts(s)));
      return seats.length > 0 ? prey(g, seats) : null;
    },
    price: (_g, choice) => timesIn(choice),
    run: (g, choice) => g.haunt(seatsIn(choice)[0]!, timesIn(choice)),
  },
  triggers: [
    onEvent('turnNext', {
      id: 'quyNhap.ambush',
      when: (g, e) => g.uses > 0 && free(g, e.seat),
      ask: (g, e) => prey(g, [e.seat]),
      cost: timesIn,
      run: (g, _e, choice) => g.haunt(seatsIn(choice)[0]!, timesIn(choice)),
    }),
  ],
};
