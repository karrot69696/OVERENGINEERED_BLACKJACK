import { beforeEach, describe, expect, it } from 'vitest';
import { botScore } from '../src/engine/minigames/pilot.ts';
import { reach, stepsIn } from '../src/engine/minigames/runner.ts';
import { parseClientMessage } from '../src/protocol/messages.ts';
import { NETWORK_GRACE } from '../src/protocol/pacing.ts';
import { AWAY_GRACE } from '../src/server/room-core.ts';
import { pass, skill } from './helpers.ts';
import { World, type Client } from './world.ts';

let w: World;
let an: Client;
let binh: Client;

/** An and Bình play two bots, and An has just talked everyone into a minigame. */
beforeEach(() => {
  w = new World(7);
  an = w.join('an');
  binh = w.join('binh');
  w.tell('an', { t: 'rig', rig: { deal: 'chayNo' } });
  w.tell('an', { t: 'start' });
  const mine = (): boolean => {
    const ask = an.waiting.asks[0];
    return ask?.kind === 'action' && 'choices' in ask.skill;
  };
  w.play(['an', 'binh'], mine);
  an.log = [];
  w.answer('an', skill([1, 2, 3]));
  for (const reaction of ['an', 'binh']) if (w.clients.get(reaction)!.waiting.asks[0]?.kind === 'react') w.answer(reaction, pass);
});

/** Lets the clock run until so many seconds after the countdown. */
const at = (seconds: number): void => w.wait(w.race.from + seconds * 1000 - w.now);
const points = (): number[] => w.truthful().table.seats.map((s) => s.points);

describe('while everyone plays', () => {
  it('only people are waited for, on a clock that the waiting time does not stretch', () => {
    expect(an.table!.minigame).toMatchObject({ game: 'chayNo', playMs: 30_000 });
    expect(an.waiting.asks.map((a) => a.kind)).toEqual(['game']);
    expect(an.waiting.clocks).toMatchObject([{ seat: 0, kind: 'game', ms: 33_000 }, { seat: 1, kind: 'game', ms: 33_000 }]);
    const { to } = w.race;
    w.tell('an', { t: 'options', askTime: 3 });
    expect(w.race.to).toBe(to);
    expect(an.waiting.clocks[0]!.ms).toBe(33_000);
  });

  it('a report goes to everybody else, and only a finished run is a score', () => {
    const chi = w.join('chi'); // watching
    at(10);
    w.report('an', 0.8);
    expect(an.runs).toEqual([]);
    expect(binh.runs).toEqual(chi.runs);
    expect(binh.runs).toMatchObject([{ seat: 0, run: { tick: 600, best: Math.floor(reach('chayNo', 600) * 0.8) } }]);
    expect(an.waiting.asks).toHaveLength(1);
    at(30);
    w.report('an', 0.8);
    expect(an.waiting.asks).toEqual([]);
    expect(an.log).not.toContain('minigameEnded');
    w.report('binh', 0.5);
    expect(an.log).toContain('minigameEnded');
  });

  it('bots score what every browser saw them do', () => {
    const { minigame } = an.table!;
    const before = points();
    at(30);
    w.report('an', 1);
    w.report('binh', 0.9);
    const bots = [2, 3].map((seat) => botScore(minigame!, seat));
    const scores = [255, Math.floor(reach('chayNo', 1800) * 0.9), ...bots];
    const gained = points().map((p, i) => p - before[i]!);
    const order = [...scores.keys()].sort((a, b) => scores[b]! - scores[a]!);
    expect(new Set(scores).size).toBe(4);
    expect(order.map((seat) => gained[seat])).toEqual([3, 2, 1, 0]);
    expect(an.waiting.asks[0]).toMatchObject({ kind: 'action', skill: { blocked: 'noUses' } }); // still An's turn
  });
});

describe('a report nobody can believe', () => {
  it.each([
    ['from the future', () => w.report('an', 0.5, { tick: 700 })],
    ['further than anyone can run', () => w.report('an', 0.5, { best: reach('chayNo', 600) + 1 })],
    ['beyond its own best', () => w.report('an', 0.5, { x: 90, best: 80 })],
    ['from before the last one', () => (w.report('an', 0.5), w.report('an', 0.5, { tick: 500 }))],
    ['losing metres', () => (w.report('an', 0.5), at(11), w.report('an', 0.3))],
  ])('is ignored: %s', (_, lie) => {
    at(10);
    const seen = binh.runs.length;
    lie();
    expect(binh.runs.slice(seen).filter(({ run }) => run.best > 0.5 * reach('chayNo', run.tick) || run.tick === 500 || run.tick === 700)).toEqual([]);
    at(30);
    w.report('binh', 0.1);
    w.wait(NETWORK_GRACE);
    expect(an.log).toContain('minigameEnded');
  });

  it('is not even read when it is not a report, or claims a score', () => {
    const run = { tick: 1, x: 0, y: 0, vy: 0, grounded: true, down: 0, hang: 0, early: 0, flag: 0, best: 0, crashes: 0, steered: true };
    const message = (change: object): string => JSON.stringify({ t: 'run', ask: 1, run: { ...run, ...change } });
    expect(parseClientMessage(message({}))).toEqual({ t: 'run', ask: 1, run });
    for (const bad of [{ tick: -1 }, { tick: 1.5 }, { best: null }, { y: '1' }, { steered: 1 }, { more: 1 }]) expect(parseClientMessage(message(bad))).toBeNull();
    expect(parseClientMessage('{"t":"answer","ask":1,"answer":{"do":"score","score":255}}')).toBeNull();
  });

  it('comes from somebody who is not playing', () => {
    at(10);
    w.join('chi');
    const run = { tick: 600, x: 80, y: 0, vy: 0, grounded: true, down: 0, hang: 0, early: 0, flag: 0, best: 80, crashes: 0, steered: true };
    expect(w.tell('chi', { t: 'run', ask: binh.waiting.asks[0]!.id, run })).toBe(false);
    expect(w.tell('an', { t: 'run', ask: binh.waiting.asks[0]!.id, run })).toBe(false);
    expect(binh.runs).toEqual([]);
  });
});

describe('somebody who drops out of it', () => {
  it('gets nothing, does not hold up the others, and no bot plays for them', () => {
    const before = points();
    at(10);
    w.report('binh', 1);
    w.drop('binh');
    at(10 + AWAY_GRACE / 1000 + 1);
    expect(an.waiting.clocks.map((c) => c.seat)).toEqual([0, 1]); // still open, in case they come back
    at(30);
    w.report('an', 0.1);
    expect(an.log).not.toContain('minigameEnded');
    w.wait(NETWORK_GRACE);
    expect(an.log).toContain('minigameEnded');
    expect(points()[1]).toBe(before[1]);
  });

  it('can come back in time, and is told how far they were', () => {
    at(10);
    w.report('binh', 0.9);
    w.drop('binh');
    at(20);
    w.join('binh');
    const [mine] = binh.waiting.clocks.filter((c) => c.seat === 1);
    expect(mine!.run).toMatchObject({ tick: 600, best: Math.floor(reach('chayNo', 600) * 0.9) });
    expect(mine!.endsIn).toBe(10_000 + NETWORK_GRACE);
    at(30);
    expect(w.report('binh', 0.9)).toBe(true);
  });

  it('keeps what they had when only the last report got lost', () => {
    const before = points();
    at(29);
    w.report('binh', 1);
    w.report('an', 0.01);
    at(30);
    w.report('an', 0.01);
    w.wait(NETWORK_GRACE);
    expect(points()[1]! - before[1]!).toBe(3);
  });

  it('starts it over for everybody if there was nobody left', () => {
    const { minigame } = an.table!;
    at(10);
    w.report('an', 0.9);
    w.drop('an');
    w.drop('binh');
    w.wait(60_000);
    w.join('an');
    expect(an.table!.minigame).toEqual(minigame);
    expect(an.waiting.clocks[0]).toEqual({ seat: 0, kind: 'game', skill: 'anhEm', endsIn: 33_000 + NETWORK_GRACE, ms: 33_000 });
    at(1);
    w.report('an', 1);
    expect(an.waiting.asks).toHaveLength(1);
  });
});

describe('trying them out', () => {
  it('is only possible on the computer the game is made on, for whoever leads the room', () => {
    const real = new World(3, { testing: false });
    const mai = real.join('mai');
    expect(real.tell('mai', { t: 'rig', rig: { deal: 'chayNo' } })).toBe(false);
    expect(mai.room.rig).toBeNull();
    const test = new World(3);
    test.join('mai');
    const em = test.join('em');
    expect(test.tell('em', { t: 'rig', rig: { deal: 'chayNo' } })).toBe(false);
    expect(test.tell('mai', { t: 'rig', rig: { deal: 'lachLuat', playMs: 5000 } })).toBe(true);
    expect(em.room.rig).toEqual({ deal: 'lachLuat', playMs: 5000 });
  });

  it.each(['chayNo', 'lachLuat', 'any', 'never'] as const)('deals it to the leader every round, or to nobody: %s', (deal) => {
    const test = new World(12);
    const mai = test.join('mai');
    test.tell('mai', { t: 'rig', rig: { deal, playMs: 4000 } });
    test.tell('mai', { t: 'start' });
    const games = new Set<string>();
    test.play(['mai'], () => {
      expect(mai.table!.seats.map((s) => s.skill === 'anhEm')).toEqual([deal !== 'never', false, false, false]);
      const ask = mai.waiting.asks[0];
      if (deal !== 'never' && ask?.kind === 'action' && 'choices' in ask.skill) test.answer('mai', skill([1, 2, 3]));
      const { minigame, round } = mai.table!; // nothing here if somebody cancelled it
      if (minigame) games.add(minigame.game);
      if (minigame) expect(minigame.playMs).toBe(4000);
      return round > 6;
    });
    expect([...games].sort()).toEqual({ chayNo: ['chayNo'], lachLuat: ['lachLuat'], any: ['chayNo', 'lachLuat'], never: [] }[deal]);
  });
});

it('a whole match with it in every round, asleep between every message, all seeing the same game', () => {
  w = new World(21);
  const ids = ['an', 'binh', 'chi', 'dung'];
  for (const id of ids) w.join(id);
  w.tell('an', { t: 'rig', rig: { deal: 'any' } });
  w.tell('an', { t: 'start' });
  w.play(ids, () => {
    ids.forEach((id, seat) => expect(w.clients.get(id)!.table).toEqual(w.truth(seat)));
    const ask = w.clients.get('an')!.waiting.asks[0];
    if (ask?.kind === 'action' && 'choices' in ask.skill) w.answer('an', skill([1, 2, 3]));
    return false;
  });
  expect(w.reports).toHaveLength(1);
  expect(stepsIn(30_000)).toBe(1800);
});
