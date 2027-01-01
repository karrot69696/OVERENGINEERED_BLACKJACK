import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, emptyTable, Match, timeoutAnswer, type Rules } from '../src/engine/index.ts';
import { battle, events, rig, say, stand } from './helpers.ts';
import { dice, playMatch } from './simulate.ts';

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
    delete seat.met;
    delete seat.invincible;
  }
  const back = Match.restore({ ...save, version: save.version - 1, base: { ...save.base, table: table as typeof save.base.table } });
  const fresh = emptyTable(4);
  expect(back.table).toEqual(expect.objectContaining({ pool: fresh.pool }));
  for (const [i, seat] of back.table.seats.entries()) {
    const { disguise, halved, lentTo, met, invincible } = fresh.seats[i]!;
    expect(seat).toMatchObject({ halved, lentTo, met, invincible, ...(seat.skill !== 'liDon' && { disguise }) });
  }
});

it('turns what an older version called a player into what it is now', () => {
  const { match } = playMatch(3).next().value as { match: Match };
  const save = structuredClone(match.save());
  for (const seat of save.base.table.seats) Object.assign(seat, { status: 'out', talisman: 2, duel: 1 });
  const back = Match.restore({ ...save, version: save.version - 1 });
  for (const seat of back.table.seats) expect(seat).toMatchObject({ status: 'waiting', talisman: null, met: false });
});

describe('a match that has gone into overtime', () => {
  /** Two players lead with 15 after the fourth round. */
  const tied = (): Match => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], points: [15, 0, 0, 11] });
    m.table.round = 4;
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    for (const seat of [0, 1, 2]) say(m, 3, battle(seat));
    m.takeOutput();
    return m;
  };
  /** One player gets far ahead, and nobody answers anything any more. */
  const finish = (m: Match): void => {
    m.table.seats[1]!.points = 60;
    while (m.asks.length > 0 && m.table.round === 5) say(m, m.asks[0]!.seat, timeoutAnswer(m.asks[0]!, dice(1)));
  };

  it('still is when the room wakes up again, with this version or the next', () => {
    for (const older of [0, 1]) {
      const save = structuredClone(tied().save());
      const back = Match.restore({ ...save, version: save.version - older });
      expect(back.state.overtime).toBe(true);
      finish(back);
      expect(back.table).toMatchObject({ round: 5, winner: 1 });
    }
  });

  it('is not one for a save that knows nothing of it, and then the cycle is played to its end', () => {
    const save = structuredClone(tied().save());
    const { overtime: _, ...older } = save.base;
    const back = Match.restore({ ...save, version: save.version - 1, base: older as typeof save.base });
    finish(back);
    expect(back.table).toMatchObject({ round: 6, winner: null });
    expect(events(back).find((e) => e.t === 'roundEnded')).toMatchObject({ overtime: false, left: 3 });
  });
});

it('plays on from a save of an older version that knows nothing of where cards were laid', () => {
  const { match } = playMatch(3).next().value as { match: Match };
  const save = structuredClone(match.save());
  const { laidFor: _, ...older } = save.base;
  const back = Match.restore({ ...save, version: save.version - 1, base: older as typeof save.base });
  const random = dice(1);
  for (let i = 0; i < 3000 && back.table.round <= match.table.round; i++) say(back, back.asks[0]!.seat, timeoutAnswer(back.asks[0]!, random));
  expect(back.table.round).toBe(match.table.round + 1);
});

it('a match keeps the limit it was started with', () => {
  const { match } = playMatch(3, { rules: { winPoints: 30 } }).next().value as { match: Match };
  const save = structuredClone(match.save());
  for (const older of [0, 1]) expect(Match.restore({ ...save, version: save.version - older }).state.rules.winPoints).toBe(30);
});
