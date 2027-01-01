import { describe, expect, it } from 'vitest';
import { answersTo, botAnswer, isLegal, Match, newMatchState, viewOf, type ActionAsk, type Ask, type ChoiceSpec, type PickAsk, type ReactAsk } from '../src/engine/index.ts';
import { dice } from './simulate.ts';

const listed = (ask: Ask): ask is Exclude<Ask, { kind: 'game' | 'look' }> => ask.kind !== 'game' && ask.kind !== 'look';

describe('the list of answers to a question', () => {
  it('holds only legal ones, each of them once, and the one a bot would give', () => {
    const steps = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const random = dice(seed);
      const match = new Match(newMatchState({ seats: 4, key: Array.from({ length: 8 }, () => Math.floor(random() * 2 ** 32)) }));
      for (let i = 0; i < 3000 && match.table.winner === null; i++) {
        const [ask] = match.asks;
        const answer = botAnswer(ask!, viewOf(match.state, ask!.seat), random);
        if (listed(ask!)) {
          steps.add(ask.kind === 'pick' ? ask.step : ask.kind);
          const all = answersTo(ask);
          expect(all.every((one) => isLegal(ask, one))).toBe(true);
          expect(new Set(all.map((one) => JSON.stringify(one))).size).toBe(all.length);
          const swaps = ask.kind === 'pick' && ['exchange', 'swap'].includes(ask.choices.kind);
          const sorted = answer.do !== 'pass' && 'choice' in answer && answer.choice.kind === 'seats' ? { ...answer, choice: { ...answer.choice, seats: answer.choice.seats.toSorted() } } : answer;
          if (!swaps) expect(all).toContainEqual(sorted);
          else expect(all).toEqual(ask.kind === 'pick' && ask.optional ? [{ do: 'pass' }] : []);
        }
        expect(match.submit(ask!.id, answer)).toBe(true);
        match.takeOutput();
      }
    }
    for (const step of ['swap', 'exchange', 'place', 'pool', 'duel']) expect(steps).toContain(step);
    expect(steps.size).toBeGreaterThan(20); // or this has hardly tested anything
  });

  it('knows every group of players', () => {
    const ask: ReactAsk = { id: 1, kind: 'react', seat: 1, ms: 1, skill: 'daoLua', choices: { kind: 'seats', seats: [0, 2, 3], count: 3, atLeast: 1 }, about: null };
    const groups = answersTo(ask).flatMap((a) => (a.do === 'pick' && a.choice.kind === 'seats' ? [a.choice.seats.join('')] : []));
    expect(groups).toEqual(['0', '2', '3', '02', '03', '23', '023']);
    expect(answersTo(ask).at(-1)).toEqual({ do: 'pass' });
  });

  const action = (choices: ChoiceSpec): ActionAsk => ({ id: 1, kind: 'action', seat: 1, ms: 1, hit: false, stand: false, battle: [], skill: { choices } });
  const choices = (ask: ActionAsk): unknown[] => answersTo(ask).map((a) => (a as { choice: unknown }).choice);

  it('says for how many uses, where more of them do more', () => {
    const ask = action({ kind: 'seats', seats: [0, 2], count: 1, times: 2 });
    expect(choices(ask)).toEqual([
      { kind: 'seats', seats: [0] }, { kind: 'seats', seats: [0], times: 2 },
      { kind: 'seats', seats: [2] }, { kind: 'seats', seats: [2], times: 2 },
    ]);
    for (const times of [0, 3, -1, 1.5, NaN]) expect(isLegal(ask, { do: 'skill', choice: { kind: 'seats', seats: [0], times } })).toBe(false);
    expect(isLegal(action({ kind: 'seats', seats: [0, 2], count: 1 }), { do: 'skill', choice: { kind: 'seats', seats: [0], times: 2 } })).toBe(false);
  });

  it('has players and cards in one list, where either will do', () => {
    const ask = action({ kind: 'target', seats: [0, 1], cards: [7, 9] });
    expect(choices(ask)).toEqual([{ kind: 'seats', seats: [0] }, { kind: 'seats', seats: [1] }, { kind: 'card', card: 7 }, { kind: 'card', card: 9 }]);
    const wrong = [{ kind: 'seats', seats: [2] }, { kind: 'seats', seats: [0, 1] }, { kind: 'seats', seats: [] }, { kind: 'seats', seats: [0], times: 2 }, { kind: 'card', card: 8 }] as const;
    for (const choice of wrong) expect(isLegal(ask, { do: 'skill', choice: structuredClone(choice) as { kind: 'card'; card: number } })).toBe(false);
  });

  it('does not list the ways to swap two hands, only how to leave it', () => {
    const ask: PickAsk = { id: 1, kind: 'pick', seat: 1, ms: 1, skill: 'chiemHuu', step: 'swap', by: 1, choices: { kind: 'swap', mine: [1, 2], theirs: [3, 4, 5] }, optional: true };
    expect(answersTo(ask)).toEqual([{ do: 'pass' }]);
    const fits = (give: number[], take: number[]): boolean => isLegal(ask, { do: 'pick', choice: { kind: 'swap', give, take } });
    for (const [give, take] of [[[1], [4]], [[2, 1], [3, 5]]] as const) expect(fits([...give], [...take])).toBe(true);
    for (const [give, take] of [[[], []], [[1], []], [[1], [3, 4]], [[1, 1], [3, 4]], [[1, 2], [3, 3]], [[3], [1]], [[9], [3]]] as const) expect(fits([...give], [...take])).toBe(false);
  });
});
