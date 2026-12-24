import { expect, it } from 'vitest';
import { DEFAULT_RULES, Match, type Rules } from '../src/engine/index.ts';
import { playMatch } from './simulate.ts';

it('deals again, keeping points and host, when the save is from another engine version', () => {
  const play = playMatch(3);
  for (let i = 0; i < 40; i++) play.next();
  const { match } = play.next().value as { match: Match };
  const save = structuredClone(match.save());
  const back = Match.restore({ ...save, version: save.version - 1 });
  expect(back.table.round).toBe(match.table.round);
  expect(back.table.host).toBe(match.table.host);
  expect(back.save().answers).toEqual([]);
  expect(back.save().base.deck).not.toEqual(save.base.deck);
});

it('gives a saved match its default for a rule that did not exist yet, and keeps the others', () => {
  const { match } = playMatch(3, { rules: { fiveCards: 7 } }).next().value as { match: Match };
  const save = structuredClone(match.save());
  const { hostBlackjack: _, ...older } = save.base.rules;
  const back = Match.restore({ ...save, base: { ...save.base, rules: older as Rules } });
  expect(back.state.rules).toEqual({ ...DEFAULT_RULES, fiveCards: 7 });
});
