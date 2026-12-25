import { describe, expect, it } from 'vitest';
import { ARENA_IDS, type ArenaGame, type ArenaId } from '../src/engine/index.ts';
import { Arena, finalScores, settleTurn } from '../src/engine/minigames/arena.ts';
import { beatsIn, COLUMNS, DIRS, LATE, ROWS, tileAt, type Dir, type Turn } from '../src/engine/minigames/grid.ts';
import { chance } from '../src/engine/minigames/pilot.ts';

const [RIGHT, BOTTOM] = [COLUMNS - 1, ROWS - 1];
const PEOPLE = [false, false, false, false];
const BOTS = [true, true, true, true];
const start = <Id extends ArenaId>(id: Id, seed: number): ArenaGame<Id> => ({ game: id, seed: Math.floor(chance(seed) * 2 ** 32), playMs: 30_000 }) as ArenaGame<Id>;
const game = (seed = 1): ArenaGame<'sotDat'> => start('sotDat', seed);
const turns = (...list: [beat: number, dir: Dir][]): Turn[] => list.map(([beat, dir]) => ({ beat, dir }));
/** Somebody who turns whenever they feel like it. */
const wild = (seed: number, seat: number, beats: number): Turn[] =>
  Array.from({ length: beats }, (_, beat) => beat)
    .filter((beat) => chance(seed, seat, beat) < 0.4)
    .map((beat) => ({ beat, dir: DIRS[Math.floor(chance(seed, seat, beat, 1) * 4)]! }));

describe('CƯỚP ĐẤT', () => {
  it('has everyone in a corner of their own, on their own tile, and whoever never moves has nothing', () => {
    const arena = new Arena(game(), PEOPLE);
    expect(arena.beats).toBe(180);
    const { owners, sliders } = arena.at(arena.beats);
    expect(sliders.map(({ x, y }) => [x, y])).toEqual([[0, BOTTOM], [RIGHT, BOTTOM], [RIGHT, 0], [0, 0]]);
    expect(sliders.map(({ x, y }) => owners[tileAt(x, y)])).toEqual([0, 1, 2, 3]);
    expect(owners.filter((o) => o !== null)).toHaveLength(4);
    expect(arena.scores(arena.beats)).toEqual([0, 0, 0, 0]);
  });

  it('moves a cube by one tile in every beat, and it owns whatever it crosses', () => {
    const arena = new Arena(game(), PEOPLE);
    arena.steer(0, turns([0, 'right'], [3, 'up']));
    expect([0, 1, 3, 4, 5].map((beat) => arena.at(beat).sliders[0])).toEqual([
      { x: 0, y: BOTTOM, dir: null }, { x: 1, y: BOTTOM, dir: 'right' }, { x: 3, y: BOTTOM, dir: 'right' }, { x: 3, y: BOTTOM - 1, dir: 'up' }, { x: 3, y: BOTTOM - 2, dir: 'up' },
    ]);
    expect(arena.scores(5)).toEqual([6, 0, 0, 0]);
  });

  it('stops a cube at the edge, and nobody turns into it', () => {
    const arena = new Arena(game(), PEOPLE);
    arena.steer(0, turns([0, 'up'], [3, 'left'], [20, 'right'])); // it is in the first column, so there is nothing on the left
    expect(arena.at(5).sliders[0]).toEqual({ x: 0, y: BOTTOM - 5, dir: 'up' });
    expect(arena.at(20).sliders[0]).toEqual({ x: 0, y: 0, dir: 'up' });
    expect(arena.at(22).sliders[0]).toEqual({ x: 2, y: 0, dir: 'right' });
    expect(arena.at(22).owners[0]).toBe(0); // somebody else's corner
  });

  it('gives a tile to whoever crossed it last, and cubes go right through each other', () => {
    const arena = new Arena(game(), PEOPLE);
    arena.steer(0, turns([0, 'right']));
    arena.steer(1, turns([0, 'left']));
    const row = arena.at(COLUMNS).owners.slice(-COLUMNS);
    expect(row).toEqual([1, 1, 1, 1, 1, 1, 1, null, 0, 0, 0, 0, 0, 0, 0]); // they met in the middle, so nobody has that
    expect(arena.scores(COLUMNS)).toEqual([7, 7, 0, 0]);
  });

  it('leaves a tile to its owner when several arrive in the same moment', () => {
    const arena = new Arena(game(), PEOPLE);
    arena.steer(3, turns([0, 'right'], [7, 'down'])); // there first, and still standing there
    arena.steer(0, turns([20, 'right']));
    arena.steer(1, turns([20, 'left']));
    expect(arena.at(27).sliders.map(({ x, y }) => [x, y])).toEqual([[7, BOTTOM], [7, BOTTOM], [RIGHT, 0], [7, BOTTOM]]);
    expect(arena.at(27).owners[tileAt(7, BOTTOM)]).toBe(3);
  });
});

describe.each(ARENA_IDS)('every page and the server, in %s', (id) => {
  it('see the same in the end, however late the turns were heard of', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const bots = [false, false, false, seed % 2 === 0];
      const said = bots.map((bot, seat) => (bot ? [] : wild(seed, seat, 180)));
      const [punctual, late] = [new Arena(start(id, seed), bots), new Arena(start(id, seed), bots)];
      said.forEach((list, seat) => punctual.steer(seat, list));
      for (let beat = 0; beat <= 190; beat++) {
        said.forEach((list, seat) => late.steer(seat, list.filter((t) => t.beat + Math.floor(chance(seed, seat, t.beat, 2) * 9) <= beat)));
        late.at(beat); // somebody is looking all the time
      }
      for (let beat = 0; beat <= 180; beat++) expect(late.at(beat)).toEqual(punctual.at(beat));
      expect(late.scores(180)).toEqual(finalScores(start(id, seed), bots, said));
    }
  });

  it('see bots do the same thing, and nobody has to be told', () => {
    const [once, again] = [new Arena(start(id, 5), BOTS), new Arena(start(id, 5), BOTS)];
    once.at(180);
    for (let beat = 0; beat <= 180; beat++) expect(again.at(beat)).toEqual(once.at(beat));
    expect(finalScores(start(id, 5), BOTS, [[], [], [], []])).toEqual(once.scores(180));
    expect(finalScores(start(id, 6), BOTS, [[], [], [], []])).not.toEqual(once.scores(180));
  });

  it('are done with a whole game in no time', () => {
    const from = performance.now();
    for (let seed = 1; seed <= 10; seed++) finalScores(start(id, seed), BOTS, [[], [], [], []]);
    expect((performance.now() - from) / 10).toBeLessThan(60);
  });
});

describe('from when on a turn counts', () => {
  const settle = (turn: [number, Dir], now: number, before: [number, Dir][] = []): Turn | null => settleTurn(game(), turns(...before), { beat: turn[0], dir: turn[1] }, (now * 1000) / 6);

  it('is the beat it was made for, when the news is not too old', () => {
    expect(settle([13, 'up'], 12.4)).toEqual({ beat: 13, dir: 'up' }); // before anything happens
    expect(settle([13, 'up'], 13 + LATE - 0.1)).toEqual({ beat: 13, dir: 'up' });
    expect(settle([13, 'up'], 13 + LATE + 0.1)).toEqual({ beat: 14, dir: 'up' });
    expect(settle([13, 'up'], 13 + LATE + 5.5)).toEqual({ beat: 19, dir: 'up' });
  });

  it('is one beat after the last one at the earliest', () => {
    expect(settle([13, 'left'], 13, [[2, 'right'], [13, 'up']])).toEqual({ beat: 14, dir: 'left' });
    expect(settle([13, 'left'], 13, [[2, 'right'], [16, 'up']])).toEqual({ beat: 17, dir: 'left' });
  });

  it('is never, when it is far too old or everything is over', () => {
    expect(settle([13, 'up'], 40)).toBeNull();
    expect(settle([180, 'up'], 179)).toBeNull();
    expect(settle([177, 'up'], 180 + LATE + 0.1)).toBeNull();
    expect(settle([179, 'up'], 180, [[179, 'left']])).toBeNull();
  });
});

describe('bots who buy land', () => {
  it('never take back what they did because a turn was late', () => {
    const bots = [false, true, true, true];
    const arena = new Arena(game(9), bots);
    const said: Turn[] = [];
    for (let now = LATE; now < 175; now++) {
      const seen = arena.at(now).sliders.slice(1);
      const beat = now - LATE + 1; // the oldest that still counts when it is heard between this beat and the next one
      if (chance(now) < 0.6) said.push({ beat, dir: DIRS[Math.floor(chance(now, 1) * 4)]! });
      arena.steer(0, said);
      expect(arena.at(now).sliders.slice(1)).toEqual(seen);
    }
  });

  it('are as good in one corner as in another, and leave hardly anything free', () => {
    const sums = [0, 0, 0, 0];
    let free = 0;
    const GAMES = 100;
    for (let seed = 1; seed <= GAMES; seed++) {
      const arena = new Arena(game(seed), BOTS);
      arena.scores(180).forEach((tiles, seat) => (sums[seat]! += tiles));
      free += arena.at(180).owners.filter((owner) => owner === null).length;
    }
    for (const sum of sums) {
      expect(sum / GAMES).toBeGreaterThan(30);
      expect(sum / GAMES).toBeLessThan(36);
    }
    expect(free / GAMES).toBeLessThan(4); // bots that think in a steady rhythm can only turn on every second tile, and leave 28
  });
});

it('knows how many beats have passed', () => {
  expect([0, 500, 30_000].map(beatsIn)).toEqual([0, 3, 180]);
});
