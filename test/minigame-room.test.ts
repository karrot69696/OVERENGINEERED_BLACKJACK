import { beforeEach, describe, expect, it } from 'vitest';
import { MINIGAME_IDS, rewardsOf, type ArenaGame, type MinigameId, type RaceGame, type TableEvent } from '../src/engine/index.ts';
import { finalScores } from '../src/engine/minigames/arena.ts';
import { LATE_MS, type Turn } from '../src/engine/minigames/grid.ts';
import { botMetres } from '../src/engine/minigames/pilot.ts';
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
function begin(deal: MinigameId): void {
  w = new World(8);
  an = w.join('an');
  binh = w.join('binh');
  w.tell('an', { t: 'rig', rig: { deal } });
  w.tell('an', { t: 'start' });
  const mine = (): boolean => {
    const ask = an.waiting.asks[0];
    return ask?.kind === 'action' && 'choices' in ask.skill;
  };
  w.play(['an', 'binh'], mine);
  an.log = [];
  w.answer('an', skill(deal));
  for (const reaction of ['an', 'binh']) if (w.clients.get(reaction)!.waiting.asks[0]?.kind === 'react') w.answer(reaction, pass);
}
beforeEach(() => begin('chayNo'));

/** Lets the clock run until so many seconds after the countdown. */
const at = (seconds: number): void => w.wait(w.race.from + seconds * 1000 - w.now);
/** By place, and a point on top for An, whose party it is. */
const paid = (scores: number[]): number[] => rewardsOf(scores, [3, 2, 1]).map((n, seat) => n + (seat === 0 ? 1 : 0));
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
    const bots = [2, 3].map((seat) => botMetres(minigame as RaceGame, seat));
    const scores = [255, Math.floor(reach('chayNo', 1800) * 0.9), ...bots];
    expect(points().map((p, i) => p - before[i]!)).toEqual(paid(scores));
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

describe('on a board', () => {
  beforeEach(() => begin('sotDat'));
  const turns = (...list: [beat: number, dir: Turn['dir']][]): Turn[] => list.map(([beat, dir]) => ({ beat, dir }));

  it('everybody is waited for until the last turn that could count, bots too', () => {
    expect(an.waiting.clocks.map((c) => [c.seat, c.ms])).toEqual([[0, 33_000], [1, 33_000], [2, 33_000], [3, 33_000]]);
    at(30);
    w.wait(LATE_MS - 1);
    expect(an.log).not.toContain('minigameEnded');
    w.wait(1);
    expect(an.log).toContain('minigameEnded');
  });

  it('a turn is told to everyone at once, also to whoever made it, and need not be written down right away', () => {
    const chi = w.join('chi'); // watching
    at(2);
    expect(w.turn('an', 'right')).toBe('soon');
    const heard = [{ seat: 0, turn: { beat: 12, dir: 'right' } }];
    expect([an.turns, binh.turns, chi.turns]).toEqual([heard, heard, heard]);
  });

  it('the points follow from the turns and from nothing else', () => {
    const { minigame } = an.table!;
    const before = points();
    at(1);
    w.turn('an', 'right');
    w.turn('binh', 'up');
    at(2.5);
    w.turn('an', 'up');
    at(28); // nobody keeps anything for long with two bots around
    w.turn('an', 'left');
    w.turn('binh', 'down');
    at(31);
    const scores = finalScores(minigame as ArenaGame, [false, false, true, true], [turns([6, 'right'], [15, 'up'], [168, 'left']), turns([6, 'up'], [168, 'down']), [], []]);
    expect(scores.every((tiles) => tiles > 3)).toBe(true);
    expect(points().map((p, i) => p - before[i]!)).toEqual(paid(scores));
    expect(an.waiting.asks[0]).toMatchObject({ kind: 'action', skill: { blocked: 'noUses' } }); // still An's turn
  });

  it('a late turn counts from the first beat that is still open, and one from long ago not at all', () => {
    at(10);
    w.turn('an', 'right', 57); // half a second on its way
    w.turn('binh', 'up', 52);
    w.turn('binh', 'left', 53);
    expect(an.turns.map(({ turn }) => turn)).toEqual(turns([57, 'right'], [56, 'up'], [57, 'left']));
    expect(w.turn('an', 'up', 30)).toBe(false);
    at(30.1);
    expect(w.turn('an', 'up')).toBe(false);
    expect(an.turns).toHaveLength(3);
  });

  it('whoever drops out gets nothing, but what they had can still be taken', () => {
    const before = points();
    at(1);
    w.turn('binh', 'up');
    w.turn('an', 'right');
    w.drop('binh');
    expect(an.room.seats[1]).toMatchObject({ kind: 'human', online: false });
    at(28);
    w.turn('an', 'left');
    at(31);
    expect(an.log).toContain('minigameEnded');
    expect(points()[1]).toBe(before[1]);
    expect(points()[0]! - before[0]!).toBeGreaterThan(0);
  });

  it('whoever comes back in time hears of every turn so far', () => {
    const before = points();
    at(1);
    w.turn('binh', 'up');
    w.drop('binh');
    at(3);
    w.turn('an', 'right');
    at(12);
    w.join('binh');
    expect(binh.waiting.clocks.map((c) => c.turns)).toEqual([turns([18, 'right']), turns([6, 'up']), undefined, undefined]);
    expect(binh.waiting.clocks[1]!.endsIn).toBe(18_000 + NETWORK_GRACE);
    at(28);
    w.turn('binh', 'down');
    at(31);
    expect(points()[1]! - before[1]!).toBeGreaterThan(0);
  });

  it('starts over, on the same board without a single turn, if there was nobody left', () => {
    const { minigame } = an.table!;
    at(10);
    w.turn('an', 'right');
    w.drop('an');
    w.drop('binh');
    w.wait(60_000);
    w.join('an');
    expect(an.table!.minigame).toEqual(minigame);
    expect(an.waiting.clocks[0]).toEqual({ seat: 0, kind: 'game', skill: 'anhEm', endsIn: 33_000 + NETWORK_GRACE, ms: 33_000 });
    at(1);
    expect(w.turn('an', 'up')).toBe('soon');
    expect(an.turns.at(-1)!.turn).toEqual({ beat: 6, dir: 'up' });
  });

  it('nobody can turn for somebody else, turn in a race, or run on a board', () => {
    at(5);
    w.join('chi');
    const ask = binh.waiting.asks[0]!.id;
    const turn = { beat: 30, dir: 'up' } as const;
    expect(w.tell('chi', { t: 'turn', ask, turn })).toBe(false);
    expect(w.tell('an', { t: 'turn', ask, turn })).toBe(false);
    expect(w.report('binh')).toBe(false);
    expect(binh.turns).toEqual([]);
    begin('chayNo');
    at(5);
    expect(w.turn('an', 'up')).toBe(false);
  });

  it('a message that makes no sense is not even read', () => {
    const message = (turn: object): string => JSON.stringify({ t: 'turn', ask: 1, turn });
    expect(parseClientMessage(message({ beat: 3, dir: 'up' }))).toEqual({ t: 'turn', ask: 1, turn: { beat: 3, dir: 'up' } });
    for (const bad of [{ beat: -1, dir: 'up' }, { beat: 1.5, dir: 'up' }, { beat: 3, dir: 'north' }, { beat: 3 }, { beat: 3, dir: 'up', x: 1 }]) expect(parseClientMessage(message(bad))).toBeNull();
  });
});

describe('at court', () => {
  beforeEach(() => begin('cuopNgoi'));

  it('the points follow from the turns here too', () => {
    const { minigame } = an.table!;
    const before = points();
    expect([w.turn('an', 'right', 0), w.turn('binh', 'up', 0)]).toEqual(['soon', 'soon']); // during the countdown
    at(1.2);
    w.turn('an', 'up', 7);
    at(31);
    const scores = finalScores(minigame as ArenaGame, [false, false, true, true], [[{ beat: 0, dir: 'right' }, { beat: 7, dir: 'up' }], [{ beat: 0, dir: 'up' }], [], []]);
    expect(scores[0]).toBeGreaterThan(0);
    expect(scores.reduce((a, b) => a + b)).toBeGreaterThan(165); // the crown is never without a head once somebody has it
    expect(points().map((p, i) => p - before[i]!)).toEqual(paid(scores));
    expect(an.table!.minigame).toBeNull();
  });

  it('whoever drops out with the crown on loses it to the others, and gets nothing', () => {
    w.turn('an', 'right', 0);
    at(1.2);
    w.turn('an', 'up', 7);
    at(2.5);
    w.drop('an');
    at(31);
    expect(binh.log).toContain('minigameEnded');
    // Only the points of the minigame count: afterwards a bot plays An's cards, and can win some with those.
    const { rewards } = binh.raw.flatMap((line) => (JSON.parse(line) as { events?: TableEvent[] }).events ?? []).find((e) => e.t === 'minigameEnded')!;
    expect(rewards[0]).toBe(0);
    expect(rewards.filter((n) => n > 0).length).toBeGreaterThan(0);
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

  it.each([...MINIGAME_IDS, 'any', 'never'] as const)('deals it to the leader every round, or to nobody: %s', (deal) => {
    const games = new Set<string>();
    for (let seed = 0; seed < (deal === 'any' ? 10 : 2); seed++) {
      const test = new World(seed);
      const mai = test.join('mai');
      test.tell('mai', { t: 'rig', rig: { deal, playMs: 4000 } });
      test.tell('mai', { t: 'start' });
      // Mai comes right after the first host. That round is over already if the host was dealt a blackjack.
      if (deal !== 'never') expect(mai.table!.host).toBe((mai.table!.round + 2) % 4);
      test.play(['mai'], () => {
        const dealt = test.truthful().table.seats.map((s) => s.skill);
        expect(dealt.map((id) => id === 'anhEm')).toEqual([deal !== 'never', false, false, false]);
        if (deal !== 'never') expect(dealt).not.toContain('batBai'); // it could cancel the game
        const ask = mai.waiting.asks[0];
        if (deal !== 'never' && ask?.kind === 'action' && 'choices' in ask.skill) test.answer('mai', skill(ask.skill.choices.kind === 'mode' ? ask.skill.choices.modes[seed % ask.skill.choices.modes.length]! : 'raise'));
        const { minigame, round } = mai.table!;
        if (minigame) games.add(minigame.game);
        if (minigame) expect(minigame.playMs).toBe(4000);
        return round > 6;
      });
    }
    expect([...games].sort()).toEqual(deal === 'any' ? [...MINIGAME_IDS].sort() : deal === 'never' ? [] : [deal]);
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
    if (ask?.kind === 'action' && 'choices' in ask.skill) w.answer('an', skill(MINIGAME_IDS[w.clients.get('an')!.table!.round % 4]!));
    return false;
  });
  expect(w.reports).toHaveLength(1);
  expect(stepsIn(30_000)).toBe(1800);
});
