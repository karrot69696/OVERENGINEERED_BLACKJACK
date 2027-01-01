import { modeIn, seatsIn, type Skill } from '../skill.ts';

/** Khô Máu: a duel with another player who has finished their turn, right now. The host raises the stakes of a battle instead.
 * Áp Chế, the points for either hand before the two are compared, is up to the engine. */
export const khoMau: Skill = {
  id: 'khoMau',
  active: {
    choices: (g) => {
      const { host, seats } = g.table;
      const ready = (s: number): boolean => (g.me === host ? !seats[s]!.battled : seats[s]!.status === 'stood');
      const foes = g.seats().filter((s) => s !== g.me && s !== host && ready(s));
      return foes.length > 0 ? { kind: 'seats', seats: foes, count: 1 } : null;
    },
    *run(g, choice) {
      const [foe] = seatsIn(choice) as [number];
      if (g.me === g.table.host) return yield* g.battle(foe, g.rules.stakes);
      const [answer] = yield* g.askEach([
        { seat: foe, step: 'duel', ms: g.rules.answerMs, choices: { kind: 'mode', modes: ['accept', 'fold'] }, fallback: { kind: 'mode', mode: 'fold' } },
      ]);
      const accepted = modeIn(answer) === 'accept';
      g.answerDuel(foe, accepted);
      if (accepted) yield* g.duel(foe);
      else g.owe(foe, g.me, g.rules.foldPoints, 'fold');
    },
  },
  triggers: [],
};
