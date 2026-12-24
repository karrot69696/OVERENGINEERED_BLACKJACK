/**
 * Who steers when no hand does.
 *
 * The pilot knows the course's own solution. A browser uses it to guess what the others are doing between two reports,
 * and a bot is a pilot with an unsteady hand. What a bot does depends on nothing but the game and its seat, so the
 * server and every browser see the same run without a word about it.
 */
import { courseOf, type Course, type Gap } from './course.ts';
import type { Minigame } from './index.ts';
import { BODY, metresOf, newRunner, step, stepsIn, STEPS_PER_SECOND, type Runner } from './runner.ts';

/** Asked at every step: press now? */
export type Pilot = (r: Runner) => boolean;

/** How far off the mark, in metres, a press at this obstacle is. */
type Slip = (obstacle: number, r: Runner) => number;

/** How far below its line a flyer sinks before the wings beat. About half of what one beat gains. */
const SINK = 0.6;
const middle = ({ from, to }: Gap): number => (from + to) / 2;

export function pilotFor(course: Course, slip: Slip = () => 0): Pilot {
  let next = 0;
  let was = 0;
  /** The first obstacle that does not lie behind yet. */
  const ahead = (ends: (i: number) => number, count: number, x: number): number => {
    if (x < was) next = 0; // back to a flag
    was = x;
    while (next < count && ends(next) < x) next++;
    return next;
  };

  if (course.game === 'lachLuat') {
    const { gaps } = course;
    return (r) => {
      const i = ahead((n) => gaps[n]!.x + gaps[n]!.w, gaps.length, r.x);
      const [gap, after] = [gaps[i], gaps[i + 1]];
      if (!gap || r.hang > 1) return false;
      // On the way out it already leans towards the next gap, as far as this one allows.
      const room = Math.max(0, (gap.to - gap.from) / 2 - 1.3);
      const lean = after && r.x > gap.x ? Math.max(-room, Math.min(room, middle(after) - middle(gap))) : 0;
      return r.y < middle(gap) - 0.5 + lean + slip(i, r) - SINK && r.vy < 3.5;
    };
  }

  const { jumps } = course;
  const stride = BODY[course.game].speed / STEPS_PER_SECOND;
  return (r) => {
    const first = ahead((n) => jumps[n]! + 1.5, jumps.length, r.x); // somebody late jumps after the mark
    return [first, first + 1].some((n) => {
      const at = (jumps[n] ?? Infinity) + slip(n, r);
      return r.x >= at && r.x < at + stride;
    });
  };
}

/** From 0 to 1, and always the same for the same numbers. */
function chance(...numbers: number[]): number {
  let h = 0x9e3779b9;
  for (const n of numbers) {
    h = Math.imul(h ^ n, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 2 ** 32;
}

export function botPilot({ game, seed }: Minigame, course: Course, seat: number): Pilot {
  const roll = (...what: number[]): number => chance(seed, seat, ...what);
  /** Some have a better day than others. */
  const unsteady = game === 'lachLuat' ? 0.45 + 0.25 * roll(1) : 0.5 + 0.3 * roll(1);
  return pilotFor(course, (obstacle, r) => {
    if (roll(2, obstacle, r.crashes) < 0.05) return -9; // did not see that one coming
    const spread = roll(3, obstacle, r.crashes) + roll(4, obstacle, r.crashes) + roll(5, obstacle, r.crashes) - 1.5;
    return spread * 2 * unsteady;
  });
}

/** How far a bot gets. */
export function botScore(minigame: Minigame, seat: number): number {
  const course = courseOf(minigame);
  const pilot = botPilot(minigame, course, seat);
  const r = newRunner(course);
  for (const end = stepsIn(minigame.playMs); r.tick < end; ) step(r, course, pilot(r));
  return metresOf(r);
}
