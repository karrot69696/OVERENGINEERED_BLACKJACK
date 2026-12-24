import { describe, expect, it } from 'vitest';
import { placesOf, rewardsOf, type Minigame } from '../src/engine/index.ts';
import { byMetre, courseOf, PIECES, type Course, type Piece } from '../src/engine/minigames/course.ts';
import { botScore, pilotFor } from '../src/engine/minigames/pilot.ts';
import { BODY, DOWN, metresOf, miss, newRunner, reach, reportOf, SKY, step, stepsIn, STEPS_PER_SECOND, type Runner } from '../src/engine/minigames/runner.ts';

const game = (id: Minigame['game'], seed = 1): Minigame => ({ game: id, seed, playMs: 30_000 });
const GAMES = ['chayNo', 'lachLuat'] as const;
const END = stepsIn(30_000);

/** Runs until `until` says stop, steered by whatever `press` says. */
function drive(course: Course, press: (r: Runner) => boolean, until: (r: Runner) => boolean, r = newRunner(course)): Runner {
  while (!until(r)) step(r, course, press(r));
  return r;
}

describe('places and points', () => {
  it('go to the first three, and whoever is tied shares the better one', () => {
    expect(placesOf([97, 118, 108, 60])).toEqual([3, 1, 2, 4]);
    expect(placesOf([97, 118, 118, 60])).toEqual([3, 1, 1, 4]);
    expect(rewardsOf([97, 118, 108, 60], [3, 2, 1])).toEqual([1, 3, 2, 0]);
    expect(rewardsOf([97, 118, 118, 60], [3, 2, 1])).toEqual([1, 3, 3, 0]);
    expect(rewardsOf([97, 118, 97, 97], [3, 2, 1])).toEqual([2, 3, 2, 2]);
    expect(rewardsOf([50, 50, 50, 50], [3, 2, 1])).toEqual([3, 3, 3, 3]);
  });

  it('are worth nothing without a single metre, whatever the place', () => {
    expect(rewardsOf([0, 40, 0, 0], [3, 2, 1])).toEqual([0, 3, 0, 0]);
    expect(rewardsOf([0, 0, 0, 0], [3, 2, 1])).toEqual([0, 0, 0, 0]);
  });
});

describe('the obstacles', () => {
  const FREE = 20;
  const stride = BODY.chayNo.speed / STEPS_PER_SECOND;
  /** Runs one piece on its own with these jumps. Returns where the cube is back on the floor, or null after a crash. */
  function attempt({ things, end }: Piece, jumps: readonly number[]): number | null {
    const moved = things.map((t) => ({ ...t, x: t.x + FREE }));
    const course: Course = { game: 'chayNo', things: moved, flags: [{ x: 0, y: 0 }], jumps: [], gaps: [], near: byMetre(moved) };
    const r = { ...newRunner(course), x: FREE - 9 };
    let next = 0;
    let landed = 0;
    while (r.x < FREE + end + 4) {
      const jump = next < jumps.length && r.x >= FREE + jumps[next]! - 1e-9;
      if (jump) next++;
      step(r, course, jump);
      if (r.crashes > 0) return null;
      if (r.y > 0) landed = r.x - FREE;
    }
    return landed;
  }

  it.each(PIECES)('$name: every jump has some slack on both sides, and it needs no more room than it says', (piece) => {
    const { jumps, lead, end } = piece;
    const merciless = piece.part[1] === 1;
    expect(attempt(piece, jumps)).not.toBeNull();
    jumps.forEach((_, i) => {
      const off = (steps: number): number | null => attempt(piece, jumps.map((x, n) => (n === i ? x + steps * stride : x)));
      let [early, late] = [0, 0];
      while (off(-early - 1) !== null && early < 30) early++;
      while (off(late + 1) !== null && late < 30) late++;
      const slack = `jump ${i + 1}: ${early} steps early, ${late} late`;
      expect(early + late + 1, slack).toBeGreaterThanOrEqual(merciless ? 4 : 6); // a tenth of a second for whatever everyone gets to see
      expect(Math.abs(early - late), slack).toBeLessThanOrEqual(3);
      if (i === 0) expect(-(jumps[0]! - early * stride)).toBeLessThanOrEqual(lead + 1e-9);
      if (i === jumps.length - 1) expect(off(late)!).toBeLessThanOrEqual(end);
    });
  });
});

describe.each(GAMES)('a course of %s', (id) => {
  it('can be run without a scratch, whatever the seed', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const course = courseOf(game(id, seed));
      const r = drive(course, pilotFor(course), ({ tick }) => tick === END);
      if (r.crashes > 0) throw new Error(`seed ${seed} at ${r.best.toFixed(1)} m`);
      expect(r.best).toBeCloseTo(reach(id, END), 6);
    }
  });

  it('is the same one for everybody with the same seed', () => {
    expect(courseOf(game(id, 7))).toEqual(courseOf(game(id, 7)));
    expect(courseOf(game(id, 7)).things).not.toEqual(courseOf(game(id, 8)).things);
  });

  it('goes on beyond the furthest anyone can get, with a flag every so often', () => {
    const { flags, things } = courseOf(game(id));
    expect(Math.max(...things.map((t) => t.x))).toBeGreaterThan(reach(id, END) + 20);
    flags.slice(1).forEach((flag, i) => expect(flag.x - flags[i]!.x).toBeLessThan(45));
  });
});

describe.each(GAMES)('a cube in %s', (id) => {
  const course = courseOf(game(id));

  it('lies there for a moment after a crash and goes on from the last flag, but keeps its best', () => {
    // Good for a while, and then no more presses.
    const pilot = pilotFor(course);
    const past = course.flags[2]!.x + 1;
    const r = drive(course, (now) => now.x < past && pilot(now), ({ crashes }) => crashes === 1);
    expect(r).toMatchObject({ flag: 2, down: DOWN });
    const { best } = r;
    expect(best).toBeGreaterThan(past);
    for (let i = 0; i < DOWN; i++) step(r, course, true); // pressing is no help
    expect(r).toMatchObject({ x: course.flags[2]!.x, down: 0, flag: 2, crashes: 1 });
    expect(r.best).toBe(best);
  });

  it('counts for nothing if nobody ever touched it', () => {
    const r = drive(course, () => false, ({ tick }) => tick === END);
    expect(r.best).toBeGreaterThan(5);
    expect(metresOf(r)).toBe(0);
    step(r, course, true);
    expect(metresOf(r)).toBe(Math.floor(r.best));
  });

  it('loses the time its page was away, and stands at the last flag', () => {
    const r = drive(course, pilotFor(course), ({ x }) => x > course.flags[1]!.x + 4);
    const { tick, best } = r;
    miss(r, course, 200);
    expect(r).toMatchObject({ tick: tick + 200, x: course.flags[1]!.x, best, crashes: 0 });
  });

  it('goes on from a report almost exactly as it would have', () => {
    const pilot = pilotFor(course);
    const r = drive(course, pilot, ({ tick }) => tick === 400);
    const told = JSON.parse(JSON.stringify(reportOf(r))) as Runner;
    drive(course, pilotFor(course), ({ tick }) => tick === 520, told);
    drive(course, pilot, ({ tick }) => tick === 520, r);
    expect(Math.hypot(told.x - r.x, told.y - r.y)).toBeLessThan(0.01);
  });
});

describe('jumping', () => {
  const empty: Course = { game: 'chayNo', things: [], flags: [{ x: 0, y: 0 }], jumps: [], gaps: [], near: [] };
  const airborne = (r: Runner): boolean => !r.grounded;

  it('goes on for as long as the finger stays down, and an early press still counts', () => {
    const r = newRunner(empty);
    let jumps = 0;
    for (let i = 0; i < 120; i++) {
      const before = r.grounded;
      step(r, empty, i === 0, true);
      if (before && airborne(r)) jumps++;
    }
    expect(jumps).toBe(4); // half a second each
    drive(empty, () => false, ({ grounded }) => grounded, r);
    step(r, empty, true);
    drive(empty, () => false, ({ vy, y }) => vy < 0 && y < 1, r); // on the way down, just before landing
    step(r, empty, true);
    drive(empty, () => false, ({ grounded }) => grounded, r);
    step(r, empty, false);
    expect(airborne(r)).toBe(true);
  });
});

describe('flying', () => {
  const course = courseOf(game('lachLuat'));

  it('hangs in the air for a moment, never leaves the sky, and ends on the floor without a wing beat', () => {
    const start = course.flags[0]!.y;
    const idle = drive(course, () => false, ({ tick }) => tick === 40);
    expect(idle.y).toBe(start);
    drive(course, () => false, ({ crashes }) => crashes === 1, idle);
    expect(idle.y).toBeLessThan(0);
    const eager = newRunner(course);
    for (let i = 0; i < 60; i++) step(eager, course, true);
    expect(eager.y).toBeLessThanOrEqual(SKY - 1);
  });
});

it('bots get the same distance every time, a believable one, and seldom the same as each other', () => {
  for (const id of GAMES) {
    const metres = Array.from({ length: 120 }, (_, i) => [0, 1, 2, 3].map((seat) => botScore(game(id, i + 1), seat)));
    expect(metres[5]).toEqual([0, 1, 2, 3].map((seat) => botScore(game(id, 6), seat)));
    const all = metres.flat().sort((a, b) => a - b);
    expect(all[0]).toBeGreaterThan(10);
    expect(all.at(-1)).toBeLessThanOrEqual(reach(id, END));
    const typical = all[all.length / 2]! / reach(id, END);
    expect(typical).toBeGreaterThan(0.45);
    expect(typical).toBeLessThan(0.75);
    expect(metres.filter((m) => new Set(m).size < 4).length).toBeLessThan(60);
  }
});
