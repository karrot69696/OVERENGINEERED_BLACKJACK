import { describe, expect, it } from 'vitest';
import { answersTo, botAnswer, isLegal, Match, newMatchState, viewOf, type Ask, type ReactAsk } from '../src/engine/index.ts';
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
          const swaps = ask.kind === 'pick' && ask.choices.kind === 'exchange';
          const sorted = answer.do !== 'pass' && 'choice' in answer && answer.choice.kind === 'seats' ? { ...answer, choice: { ...answer.choice, seats: answer.choice.seats.toSorted() } } : answer;
          if (!swaps) expect(all).toContainEqual(sorted);
          else expect(all).toEqual(ask.kind === 'pick' && ask.optional ? [{ do: 'pass' }] : []);
        }
        expect(match.submit(ask!.id, answer)).toBe(true);
        match.takeOutput();
      }
    }
    expect(steps.size).toBeGreaterThan(18); // or this has hardly tested anything
  });

  it('knows every group of players', () => {
    const ask: ReactAsk = { id: 1, kind: 'react', seat: 1, ms: 1, skill: 'daoLua', choices: { kind: 'seats', seats: [0, 2, 3], count: 3, atLeast: 1 }, about: null };
    const groups = answersTo(ask).flatMap((a) => (a.do === 'pick' && a.choice.kind === 'seats' ? [a.choice.seats.join('')] : []));
    expect(groups).toEqual(['0', '2', '3', '02', '03', '23', '023']);
    expect(answersTo(ask).at(-1)).toEqual({ do: 'pass' });
  });
});
