/**
 * A cube on its way through a course, one fixed step at a time.
 *
 * Every browser runs its own cube with this and shows the others with it, and the server runs it for the bots. It uses
 * nothing but plain arithmetic, so the same presses make the same run on every machine.
 *
 * There are two ways to get ahead. In one you jump, and land on the floor or on a stack. In the other every press is a
 * beat of the wings. Speed never changes: whoever does not crash cannot be overtaken.
 */
import type { Course, Thing } from './course.ts';
import type { MinigameId } from './index.ts';

export const STEPS_PER_SECOND = 60;
const STEP = 1 / STEPS_PER_SECOND;
export const stepsIn = (ms: number): number => Math.round((ms * STEPS_PER_SECOND) / 1000);

interface Body {
  /** Metres per second, forward. */
  speed: number;
  /** Upwards, from one press. */
  push: number;
  gravity: number;
  /** It never falls faster than this. */
  fall: number;
}
export const BODY: Record<MinigameId, Body> = {
  chayNo: { speed: 8.5, push: 15.5, gravity: 62, fall: 24 },
  lachLuat: { speed: 6.5, push: 8.4, gravity: 29, fall: 11 },
};
/** As high as a flyer gets. */
export const SKY = 8.6;

/** Steps on the ground after a crash. */
export const DOWN = 36;
/** A flyer hangs in the air for this many steps before it starts to fall, or until the first press. */
const HANG = 45;
/** A press this many steps before landing still counts. */
const EARLY = 7;
/** What hurts has to come this close to the middle of the cube. Forgiving, and nobody notices. */
const SOFT = 0.15;
/** So much below the edge of a stack still counts as on top of it, and so much beyond its end as not yet off it. */
const LEDGE = 0.3;

export interface Runner {
  /** Steps since the start. */
  tick: number;
  /** The lower left corner of the cube. */
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  /** Steps until it gets up again. */
  down: number;
  hang: number;
  /** How long an early press is still good for. */
  early: number;
  /** The last flag passed. */
  flag: number;
  /** The furthest it has ever been. This is what counts. */
  best: number;
  crashes: number;
  /** Somebody is there: it has been steered at least once. */
  steered: boolean;
}

export function newRunner(course: Course): Runner {
  const r: Runner = { tick: 0, x: 0, y: 0, vy: 0, grounded: true, down: 0, hang: 0, early: 0, flag: 0, best: 0, crashes: 0, steered: false };
  standAtFlag(r, course);
  return r;
}

function standAtFlag(r: Runner, course: Course): void {
  const { x, y } = course.flags[r.flag]!;
  const flies = course.game === 'lachLuat';
  Object.assign(r, { x, y, vy: 0, down: 0, early: 0, grounded: !flies, hang: flies ? HANG : 0 });
}

/** One step. `pressed` is a new press, `held` is a finger that is still down. */
export function step(r: Runner, course: Course, pressed: boolean, held = pressed): void {
  r.tick++;
  if (pressed || held) r.steered = true;
  if (r.down > 0) {
    if (r.down === 1) standAtFlag(r, course);
    else r.down--;
    return;
  }
  const body = BODY[course.game];
  if (course.game === 'lachLuat') fly(r, body, pressed);
  else run(r, body, course, pressed, held);
  while (course.flags[r.flag + 1] && r.x >= course.flags[r.flag + 1]!.x) r.flag++;
  r.best = Math.max(r.best, r.x);
  if (r.y < 0 || nearby(course, r.x).some((t) => hits(r, t))) {
    r.down = DOWN;
    r.crashes++;
  }
}

function run(r: Runner, body: Body, course: Course, pressed: boolean, held: boolean): void {
  r.early = pressed ? EARLY : Math.max(0, r.early - 1);
  if (r.grounded && (held || r.early > 0)) {
    r.vy = body.push;
    r.grounded = false;
    r.early = 0;
  }
  r.x += body.speed * STEP;
  const before = r.y;
  if (!r.grounded) rise(r, body);
  const floor = floorUnder(r, course, before);
  r.grounded = r.vy <= 0 && r.y <= floor;
  if (r.grounded) [r.y, r.vy] = [floor, 0];
}

function fly(r: Runner, body: Body, pressed: boolean): void {
  if (pressed) {
    r.vy = body.push;
    r.hang = 0;
  }
  r.x += body.speed * STEP;
  if (r.hang > 0) {
    r.hang--;
    return;
  }
  rise(r, body);
  if (r.y > SKY - 1) [r.y, r.vy] = [SKY - 1, Math.min(0, r.vy)];
}

function rise(r: Runner, { gravity, fall }: Body): void {
  r.y += (r.vy - (gravity * STEP) / 2) * STEP;
  r.vy = Math.max(-fall, r.vy - gravity * STEP);
}

/** The highest thing the cube can stand on, coming from where it was. */
function floorUnder({ x }: Runner, course: Course, before: number): number {
  let floor = 0;
  for (const t of nearby(course, x)) {
    const top = t.y + t.h;
    if (t.kind === 'stack' && top > floor && top <= before + LEDGE && x + 1 > t.x - 0.01 && x < t.x + t.w + LEDGE) floor = top;
  }
  return floor;
}

function hits({ x, y }: Runner, t: Thing): boolean {
  if (x + 1 - SOFT <= t.x || x + SOFT >= t.x + t.w) return false;
  return t.kind === 'stack' ? y < t.y + t.h - LEDGE : y + SOFT < t.y + t.h && y + 1 - SOFT > t.y;
}

const nearby = (course: Course, x: number): readonly Thing[] => course.near[Math.floor(x)] ?? [];

/** A page that was away for so many steps lost them. Its cube goes on from the last flag. */
export function miss(r: Runner, course: Course, steps: number): void {
  r.tick += steps;
  standAtFlag(r, course);
}

/** Millimetres. What comes after them would not move a cube by a pixel. */
const short = (n: number): number => Math.round(n * 1000) / 1000;

/** What a browser says about its cube. */
export const reportOf = (r: Runner): Runner => ({ ...r, x: short(r.x), y: short(r.y), vy: short(r.vy), best: short(r.best) });

/** The furthest anyone can be by now. */
export const reach = (game: MinigameId, tick: number): number => BODY[game].speed * tick * STEP;

/** Whole metres, the same before and after a report. Somebody who never touched anything was not playing. */
export const metresOf = (r: Pick<Runner, 'best' | 'steered'>): number => (r.steered ? Math.floor(short(r.best)) : 0);
