import { expect, it } from 'vitest';
import { DEFAULT_RULES, emptyTable, Match, type Rules } from '../src/engine/index.ts';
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

it('fills in what a table did not have yet when an older version saved it', () => {
  const { match } = playMatch(3).next().value as { match: Match };
  const save = structuredClone(match.save());
  const { pool: _, ...table } = save.base.table;
  for (const seat of table.seats as Partial<(typeof table.seats)[number]>[]) {
    delete seat.disguise;
    delete seat.halved;
    delete seat.lentTo;
  }
  const back = Match.restore({ ...save, version: save.version - 1, base: { ...save.base, table: table as typeof save.base.table } });
  const fresh = emptyTable(4);
  expect(back.table).toEqual(expect.objectContaining({ pool: fresh.pool }));
  for (const [i, seat] of back.table.seats.entries()) {
    const { disguise, halved, lentTo } = fresh.seats[i]!;
    expect(seat).toMatchObject({ halved, lentTo, ...(seat.skill !== 'liDon' && { disguise }) });
  }
});
