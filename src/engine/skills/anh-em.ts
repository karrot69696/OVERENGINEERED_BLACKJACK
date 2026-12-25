import { MINIGAME_IDS, type MinigameId } from '../minigames/index.ts';
import { modeIn, type Skill } from '../skill.ts';

/**
 * Vũ Hội: cards down, everybody plays a round of something else, and you say what. The better you do, the more
 * points you get, with one on top for giving the party. Then the game goes on as if nothing had happened.
 */
export const anhEm: Skill = {
  id: 'anhEm',
  active: {
    choices: ({ rules: { rigged } }) => ({ kind: 'mode', modes: rigged && rigged !== 'never' && rigged.game ? [rigged.game] : [...MINIGAME_IDS] }),
    *run(g, choice) {
      yield* g.minigame(modeIn(choice) as MinigameId);
      g.gain(g.rules.partyPoints, 'party');
    },
  },
  triggers: [],
};
