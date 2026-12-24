import { describe, expect, it } from 'vitest';
import type { ArenaGame } from '../src/engine/index.ts';
import { Arena } from '../src/engine/minigames/arena.ts';
import { DAZE, dazed, MIDDLE, PACE, rests, SAFE, safe, touch } from '../src/engine/minigames/court.ts';
import type { Dir, Slider, Turn } from '../src/engine/minigames/grid.ts';
import { chance } from '../src/engine/minigames/pilot.ts';

const PEOPLE = [false, false, false, false];
const game = (seed = 1): ArenaGame<'cuopNgoi'> => ({ game: 'cuopNgoi', seed: Math.floor(chance(seed) * 2 ** 32), playMs: 30_000 });
const turns = (...list: [beat: number, dir: Dir][]): Turn[] => list.map(([beat, dir]) => ({ beat, dir }));
const at = (x: number, y: number): Slider => ({ x, y, dir: 'up' });
/** The quickest way from the corner at the bottom left to the crown. */
const RUSH = turns([0, 'right'], [7, 'up']);
/** Seat 0 is standing at the top with it by now. Seat 1 comes along the first row, long after its protection is gone, and gets there in beat 26. */
const THIEF = turns([12, 'up'], [20, 'left']);

/** Seat 0 fetches the crown, and the others do as they are told. */
function chase(...others: Turn[][]): Arena<'cuopNgoi'> {
  const arena = new Arena(game(), PEOPLE);
  [RUSH, ...others].forEach((list, seat) => arena.steer(seat, list));
  return arena;
}

describe('the crown', () => {
  it('lies in the middle, equally far from everyone, until somebody gets there', () => {
    const arena = new Arena(game(), PEOPLE);
    const { sliders, wearer } = arena.at(180);
    expect(wearer).toBeNull();
    expect(sliders.map(({ x, y }) => Math.abs(x - MIDDLE.x) + Math.abs(y - MIDDLE.y))).toEqual([11, 11, 11, 11]);
    arena.steer(0, RUSH);
    expect(arena.at(10)).toMatchObject({ wearer: null });
    expect(arena.at(11)).toMatchObject({ wearer: 0, since: 11 });
  });

  it('goes to any of them when several get there in the same moment', () => {
    const got = new Set<number | null>();
    for (let seed = 1; seed <= 40; seed++) {
      const arena = new Arena(game(seed), PEOPLE);
      arena.steer(0, RUSH);
      arena.steer(1, turns([0, 'left'], [7, 'up']));
      arena.steer(3, turns([0, 'right'], [7, 'down']));
      got.add(arena.at(11).wearer);
    }
    expect([...got].sort()).toEqual([0, 1, 3]);
  });

  it('pays in every beat, and only whoever wears it', () => {
    const arena = chase();
    expect([11, 12, 40, 180].map((beat) => arena.scores(beat))).toEqual([[1, 0, 0, 0], [2, 0, 0, 0], [30, 0, 0, 0], [170, 0, 0, 0]]);
  });

  it('is so heavy that its wearer rests in every sixth beat', () => {
    const arena = new Arena(game(), PEOPLE);
    arena.steer(0, [...RUSH, ...turns([11, 'left'])]);
    const xs = Array.from({ length: 9 }, (_, i) => arena.at(11 + i).sliders[0]!.x);
    expect(xs).toEqual([7, 6, 5, 4, 3, 2, 2, 1, 0]);
    expect(Array.from({ length: 14 }, (_, i) => rests(arena.at(11 + i), 0, 11 + i)).flatMap((yes, i) => (yes ? [i] : []))).toEqual([PACE - 1, 2 * PACE - 1]);
    expect(rests(arena.at(16), 1, 16)).toBe(false);
  });

  it('can be steered while it rests', () => {
    const arena = new Arena(game(), PEOPLE);
    arena.steer(0, [...RUSH, ...turns([11, 'left'], [16, 'down'])]);
    expect([16, 17, 18].map((beat) => arena.at(beat).sliders[0])).toEqual([{ x: 2, y: 4, dir: 'left' }, { x: 2, y: 4, dir: 'down' }, { x: 2, y: 5, dir: 'down' }]);
  });
});

describe('two cubes', () => {
  it.each<[string, Slider[], Slider[], boolean]>([
    ['touch when they get next to each other', [at(3, 4), at(4, 4)], [at(5, 4), at(5, 4)], true],
    ['do not with a tile between them', [at(2, 4), at(3, 4)], [at(5, 4), at(5, 4)], false],
    ['do not when one follows the other at that distance', [at(3, 4), at(4, 4)], [at(5, 4), at(6, 4)], false],
    ['do not from corner to corner', [at(3, 4), at(4, 4)], [at(5, 6), at(5, 5)], false],
    ['touch when they brush past each other', [at(4, 4), at(4, 5)], [at(5, 5), at(5, 4)], true],
    ['touch when they run into each other', [at(3, 4), at(4, 4)], [at(5, 4), at(4, 4)], true],
    ['touch when they go right through each other', [at(3, 4), at(4, 4)], [at(4, 4), at(3, 4)], true],
  ])('%s', (_, a, b, yes) => {
    const [one, other] = [a, b] as unknown as [Parameters<typeof touch>[0], Parameters<typeof touch>[1]];
    expect(touch(one, other)).toBe(yes);
    expect(touch(other, one)).toBe(yes);
  });
});

describe('a robbery', () => {
  it('takes a touch', () => {
    const arena = chase(THIEF);
    expect(arena.at(25)).toMatchObject({ wearer: 0, since: 11 });
    expect(arena.at(26)).toMatchObject({ wearer: 1, since: 26, awake: [26 + DAZE, 0, 0, 0] });
    expect(arena.at(26).sliders.slice(0, 2)).toEqual([{ x: 7, y: 0, dir: 'up' }, { x: 8, y: 0, dir: 'left' }]);
    expect(arena.scores(26)).toEqual([15, 1, 0, 0]);
  });

  it('knocks the loser out for a second, who can choose a way in the meantime', () => {
    const arena = chase(THIEF);
    arena.steer(0, [...RUSH, ...turns([27, 'down'], [28, 'right'])]);
    for (let beat = 26; beat <= 26 + DAZE; beat++) {
      expect(arena.at(beat).sliders[0]).toMatchObject({ x: 7, y: 0 });
      expect(dazed(arena.at(beat), 0, beat)).toBe(beat < 26 + DAZE);
    }
    expect(arena.at(26 + DAZE + 1).sliders[0]).toEqual({ x: 8, y: 0, dir: 'right' });
  });

  it('is impossible for a moment after the last one', () => {
    const arena = chase(turns([0, 'left'], [6, 'up'])); // next to the crown when seat 0 gets it, and close by from then on
    expect(arena.at(11)).toMatchObject({ wearer: 0, since: 11 });
    for (let beat = 11; beat < 11 + SAFE; beat++) {
      expect(safe(arena.at(beat), beat)).toBe(true);
      expect(arena.at(beat + 1).wearer).toBe(0);
    }
    expect(safe(arena.at(11 + SAFE), 11 + SAFE)).toBe(false);
    expect(arena.at(11 + SAFE + 1)).toMatchObject({ wearer: 1, since: 11 + SAFE + 1 });
  });

  it('is not for somebody who sees stars, or has never moved', () => {
    const arena = new Arena(game(), PEOPLE);
    arena.steer(0, [...RUSH, ...turns([11, 'left'], [24, 'up'], [40, 'right'])]); // through the corner in which seat 3 stands
    const { sliders, wearer } = arena.at(39);
    expect(sliders[0]).toMatchObject({ x: 0, y: 0 });
    expect(wearer).toBe(0);
    arena.steer(3, turns([39, 'right']));
    expect(arena.at(40).wearer).toBe(3);
    for (let beat = 40; beat < 40 + DAZE; beat++) expect(arena.at(beat).wearer).toBe(3);
  });

  it('never leaves the crown lying about', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const arena = new Arena(game(seed), [true, true, true, seed % 2 === 0]);
      let last = arena.at(0);
      for (let beat = 1; beat <= 180; beat++) {
        const now = arena.at(beat);
        if (last.wearer !== null) expect(now.wearer).not.toBeNull();
        if (now.wearer !== last.wearer) {
          expect(now.since).toBe(beat);
          if (last.wearer !== null) expect(beat).toBeGreaterThan(last.since + SAFE);
        }
        expect(now.worn.reduce((a, b) => a + b)).toBe(last.worn.reduce((a, b) => a + b) + Number(now.wearer !== null));
        last = now;
      }
    }
  });
});

describe('bots at court', () => {
  it('rob each other every few seconds, are as good in one corner as in another, and nearly all of them have a turn', () => {
    const GAMES = 100;
    const sums = [0, 0, 0, 0];
    let [robberies, nothing] = [0, 0];
    for (let seed = 1; seed <= GAMES; seed++) {
      const arena = new Arena(game(seed), [true, true, true, true]);
      const scores = arena.scores(180);
      scores.forEach((beats, seat) => (sums[seat]! += beats));
      nothing += scores.filter((beats) => beats === 0).length;
      for (let beat = 1; beat <= 180; beat++) robberies += Number(arena.at(beat).since === beat && arena.at(beat - 1).wearer !== null);
    }
    for (const sum of sums) {
      expect(sum / GAMES).toBeGreaterThan(34);
      expect(sum / GAMES).toBeLessThan(50);
    }
    expect(robberies / GAMES).toBeGreaterThan(7);
    expect(robberies / GAMES).toBeLessThan(11);
    expect(nothing / GAMES).toBeLessThan(0.3); // of four
  });
});
