import { modeIn, seatsIn, type Skill } from '../skill.ts';

/** Khô Máu: a duel with another player, settled when the round is over. The host raises the stakes of a battle instead.
 * Áp Chế, the points for either hand before the two are compared, is up to the engine. */
export const khoMau: Skill = {
  id: 'khoMau',
  active: {
    choices: (g) => {
      const { host, seats } = g.table;
      const free = g.seats().filter((s) => s !== g.me && s !== host && seats[s]!.status !== 'out' && !(g.me === host && seats[s]!.battled));
      return free.length > 0 ? { kind: 'seats', seats: free, count: 1 } : null;
    },
    *run(g, choice) {
      const [foe] = seatsIn(choice) as [number];
      if (g.me === g.table.host) return yield* g.battle(foe, g.rules.stakes);
      const [answer] = yield* g.askEach([
        { seat: foe, step: 'duel', ms: g.rules.answerMs, choices: { kind: 'mode', modes: ['accept', 'fold'] }, fallback: { kind: 'mode', mode: 'fold' } },
      ]);
      const accepted = modeIn(answer) === 'accept';
      g.answerDuel(foe, accepted);
      if (!accepted) g.owe(foe, g.me, g.rules.foldPoints, 'fold');
    },
  },
  triggers: [],
};
