/**
 * What lies ahead of a runner. A course is put together from the seed, gets harder the further it goes, and knows its
 * own solution: where to jump, or how high to fly. That is what the bots follow, and what proves that it can be done.
 *
 * Everything is in metres. The cube is one metre wide, and 0 is the floor.
 */
import { randomInt, seedRng, type RngState } from '../rng.ts';
import type { Minigame, MinigameId } from './index.ts';
import { reach, SKY, stepsIn } from './runner.ts';

/** A stack can be landed on. Everything else hurts from every side. */
export type ThingKind = 'spike' | 'stack' | 'sign' | 'column';

/** `x` and `y` are its lower left corner. */
export interface Thing {
  kind: ThingKind;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The way through a column, from its lower edge to its upper one. */
export interface Gap {
  x: number;
  w: number;
  from: number;
  to: number;
}

export interface Course {
  game: MinigameId;
  things: Thing[];
  /** Whoever crashes goes back to the last one they passed. The first one is the start. */
  flags: { x: number; y: number }[];
  /** Jumping: where to take off, in the middle of the chance to do so. */
  jumps: number[];
  /** Flying: where to go through. */
  gaps: Gap[];
  /** What a cube can touch from each metre on, so that nobody has to go through all of it. */
  near: Thing[][];
}

/** There is always more of it than anyone can run, so that nobody sees the end of the world. */
const BEYOND = 30;

export function courseOf({ game, seed, playMs }: Minigame): Course {
  const rng = seedRng([seed, 0, 0, 0, 0, 0, 0, 0]);
  const goal = reach(game, stepsIn(playMs));
  const course: Course = { game, things: [], flags: [], jumps: [], gaps: [], near: [] };
  if (game === 'lachLuat') raiseColumns(course, rng, goal);
  else layTrack(course, rng, goal);
  course.near = byMetre(course.things);
  return course;
}

/** Sorts things by the metres in which a cube can touch them. */
export function byMetre(things: readonly Thing[]): Thing[][] {
  const near: Thing[][] = [];
  for (const t of things) {
    for (let m = Math.max(0, Math.floor(t.x - 2)); m <= Math.ceil(t.x + t.w + 1); m++) (near[m] ??= []).push(t);
  }
  return near;
}

const between = (rng: RngState, from: number, to: number): number => from + ((to - from) * randomInt(rng, 1001)) / 1000;
/** From one to the other as `t` goes from 0 to 1. */
const mix = (from: number, to: number, t: number): number => from + (to - from) * Math.min(1, t);

// ----------------------------------------------------------------- jumping

const spike = (middle: number, on = 0): Thing => ({ kind: 'spike', x: middle - 0.3, y: on, w: 0.6, h: 0.8 });
const spikes = (count: number, first = 0, on = 0): Thing[] => Array.from({ length: count }, (_, i) => spike(first + i * 0.62, on));
/** Spikes from one stack to the next. */
const bed = (from: number, to: number): Thing[] => {
  const count = Math.floor((to - from - 0.5) / 0.62) + 1;
  return spikes(count, (from + to) / 2 - (count - 1) * 0.31);
};
const stack = (x: number, w: number): Thing => ({ kind: 'stack', x, y: 0, w, h: 1 });
/** Whoever jumps under it bumps their head. */
const sign = (x: number, on = 0): Thing => ({ kind: 'sign', x, y: on + 1.5, w: 1.6, h: 1.2 });

/** A few obstacles that belong together, measured from the first one. */
export interface Piece {
  name: string;
  /** The part of the course it can turn up in, from 0 to 1. */
  part: readonly [number, number];
  things: Thing[];
  jumps: number[];
  /** Free floor it needs in front, for whoever jumps early. */
  lead: number;
  /** Where even a late jump is back on the floor. */
  end: number;
}

// The numbers come from trying every jump there is. test/minigames.test.ts does that again.
export const PIECES: readonly Piece[] = [
  { name: 'one', part: [0, 0.3], things: [spike(0)], jumps: [-2.75], lead: 3.9, end: 2.8 },
  { name: 'two', part: [0, 0.4], things: spikes(2), jumps: [-2.4], lead: 3.3, end: 2.8 },
  { name: 'step', part: [0, 0.3], things: [stack(0, 3.4)], jumps: [-3.2], lead: 4.9, end: 5.2 },
  { name: 'step and one', part: [0.05, 0.45], things: [stack(0, 7), spike(4.6, 1)], jumps: [-3.2, 1.9], lead: 4.9, end: 8.9 },
  { name: 'islands', part: [0.1, 0.45], things: [stack(0, 2.4), ...bed(2.4, 5.2), stack(5.2, 2.4), ...bed(7.6, 10.4), stack(10.4, 2.4)], jumps: [-3.2, 1.2, 6.3], lead: 4.9, end: 14.7 },
  { name: 'row', part: [0.1, 0.5], things: [spike(0), spike(4.4), spike(8.8)], jumps: [-2.75, 1.65, 6.05], lead: 3.9, end: 11.6 },
  { name: 'roof', part: [0.1, 0.4], things: [stack(0, 6), sign(2.6, 1)], jumps: [-3.2], lead: 4.9, end: 7.9 },
  { name: 'sign, then two', part: [0.15, 0.5], things: [sign(-5), ...spikes(2)], jumps: [-2.4], lead: 6, end: 2.8 },
  { name: 'three', part: [0.2, 0.75], things: spikes(3), jumps: [-2.1], lead: 2.7, end: 2.8 },
  { name: 'step and two', part: [0.25, 0.65], things: [stack(0, 7.4), ...spikes(2, 4.6, 1)], jumps: [-3.2, 2.2], lead: 4.9, end: 9.2 },
  { name: 'two and two', part: [0.25, 0.65], things: [...spikes(2), ...spikes(2, 5)], jumps: [-2.4, 2.3], lead: 3.3, end: 7.8 },
  { name: 'gap', part: [0.25, 0.65], things: [stack(0, 3), ...bed(3, 7), stack(7, 3)], jumps: [-3.2, 2.3], lead: 4.9, end: 12.3 },
  { name: 'roof and one', part: [0.25, 0.65], things: [stack(0, 9), sign(2, 1), spike(6.6, 1)], jumps: [-3.3, 4.1], lead: 4.9, end: 10.9 },
  { name: 'one, then a sign', part: [0.35, 0.7], things: [spike(0), sign(1.8)], jumps: [-3.45], lead: 3.9, end: 4 },
  { name: 'row of two', part: [0.35, 0.7], things: [...spikes(2), ...spikes(2, 4.4), ...spikes(2, 8.8)], jumps: [-2.4, 2, 6.4], lead: 3.3, end: 11.6 },
  { name: 'two, then a sign', part: [0.45, 0.75], things: [...spikes(2), sign(2.4)], jumps: [-2.82], lead: 3.3, end: 4.6 },
  { name: 'three and two', part: [0.45, 0.75], things: [...spikes(3), ...spikes(2, 5.2)], jumps: [-2.1, 2.7], lead: 2.7, end: 8 },
  { name: 'step and three', part: [0.45, 0.75], things: [stack(0, 7.8), ...spikes(3, 4.6, 1)], jumps: [-3.2, 2.45], lead: 4.9, end: 9.6 },
  { name: 'three and three', part: [0.5, 0.85], things: [...spikes(3), ...spikes(3, 5.6)], jumps: [-2.1, 3.5], lead: 2.7, end: 8.5 },
  { name: 'wide gap', part: [0.5, 0.8], things: [stack(0, 3), ...bed(3, 8), stack(8, 3)], jumps: [-3.2, 2.8], lead: 4.9, end: 12.9 },
  // Only whoever hardly ever fell gets to see these, and they decide between two such people.
  { name: 'four', part: [0.6, 1], things: spikes(4), jumps: [-1.83], lead: 2.1, end: 2.8 },
  { name: 'one, then a low sign', part: [0.6, 1], things: [spike(0), sign(1.5)], jumps: [-3.6], lead: 3.9, end: 3.6 },
  { name: 'two, then a low sign', part: [0.65, 1], things: [...spikes(2), sign(2.2)], jumps: [-2.9], lead: 3.4, end: 4.3 },
  { name: 'three, then a sign', part: [0.65, 1], things: [...spikes(3), sign(2.8)], jumps: [-2.33], lead: 2.7, end: 4.9 },
  { name: 'widest gap', part: [0.65, 1], things: [stack(0, 3), ...bed(3, 8.2), stack(8.2, 3)], jumps: [-3.2, 2.94], lead: 4.9, end: 13 },
  { name: 'four and three', part: [0.7, 1], things: [...spikes(4), ...spikes(3, 6)], jumps: [-1.83, 3.9], lead: 2.1, end: 8.8 },
];

const START = 9;
const SECTION = 20;

function layTrack(course: Course, rng: RngState, goal: number): void {
  let last: Piece | null = null;
  let x = 0;
  for (let flag = 0; flag < goal + BEYOND; flag = x + 0.8) {
    course.flags.push({ x: flag, y: 0 });
    x = flag;
    let room = flag === 0 ? START : 3.5;
    while (x < flag + SECTION) {
      const part = Math.min(1, x / goal);
      const free = PIECES.filter((p) => p !== last && part >= p.part[0] && part <= p.part[1]);
      const piece = free[randomInt(rng, free.length)]!;
      const at = x + room + piece.lead;
      for (const t of piece.things) course.things.push({ ...t, x: at + t.x });
      for (const j of piece.jumps) course.jumps.push(at + j);
      x = at + piece.end;
      last = piece;
      room = mix(3.5, 0, part) + between(rng, 0, 1.2);
    }
  }
}

// ------------------------------------------------------------------ flying

const COLUMN = 1.6;
/** Columns from one flag to the next. */
const IN_A_ROW = 4;

function raiseColumns(course: Course, rng: RngState, goal: number): void {
  let [x, middle] = [0, SKY / 2];
  course.flags.push({ x: 0, y: middle - 0.5 });
  x = 10;
  for (let n = 1; x < goal + BEYOND; n++) {
    const part = x / goal;
    const half = mix(3.9, 2.45, part) / 2;
    middle = Math.min(SKY - 0.7 - half, Math.max(0.9 + half, middle + between(rng, -1.6, mix(1.6, 2.4, part)))); // falling takes longer than climbing
    const [from, to] = [middle - half, middle + half];
    course.things.push({ kind: 'column', x, y: 0, w: COLUMN, h: from }, { kind: 'column', x, y: to, w: COLUMN, h: SKY + 4 - to });
    course.gaps.push({ x, w: COLUMN, from, to });
    x += COLUMN;
    if (n % IN_A_ROW === 0) {
      x += 1.6;
      course.flags.push({ x, y: middle - 0.5 });
      x += 3.6; // enough to hang there for a moment, and still get to the next one
    }
    x += mix(5.4, 4.6, part);
  }
}
