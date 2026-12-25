import { seatsIn, type Skill } from '../skill.ts';

/** Biến Hình: an ace out of nowhere, for anyone. */
export const bienHinh: Skill = {
  id: 'bienHinh',
  active: {
    choices: (g) => ({ kind: 'seats', seats: g.seats().filter((s) => g.table.seats[s]!.status !== 'out'), count: 1 }),
    run: (g, choice) => g.addFake(seatsIn(choice)[0]!),
  },
  triggers: [],
};
