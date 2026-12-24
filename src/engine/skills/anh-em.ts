import type { Skill } from '../skill.ts';

/**
 * Mãi Là Anh Em (Brothers Forever): cards down, everybody plays a round of something else. The better you do, the more
 * points you get, and then the game goes on as if nothing had happened.
 */
export const anhEm: Skill = {
  id: 'anhEm',
  active: {
    choices: (g) => {
      const others = g.seats().filter((s) => s !== g.me);
      return { kind: 'seats', seats: others, count: others.length }; // nobody can stay out of it
    },
    run: (g) => g.minigame(),
  },
  triggers: [],
};
