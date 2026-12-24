/**
 * A minigame as this page sees it. Your own cube obeys your presses at once, whatever the connection is like. What the
 * others do is heard twice a second and guessed in between, and bots are simply steered here as well, because they do
 * the same thing on every computer.
 *
 * Nothing in here draws. The track looks at it for every frame.
 */
import type { Minigame, Seat } from '../../../engine/index.ts';
import { courseOf, type Course } from '../../../engine/minigames/course.ts';
import { botPilot, pilotFor, type Pilot } from '../../../engine/minigames/pilot.ts';
import { metresOf, miss, newRunner, reportOf, step, stepsIn, STEPS_PER_SECOND, type Runner } from '../../../engine/minigames/runner.ts';

/** So many steps lie between two reports to the server. A crash is told at once. */
const REPORT = 30;
/** After sleeping for more steps than this, a page does not catch up: its cube would run into everything on the way. */
const ASLEEP = 30;
/** Whoever has been silent for this many steps has dropped out. */
const SILENT = 150;

/** `away` is somebody who was already gone when it started. They stay at the start until they are heard of. */
export type Driver = 'you' | 'bot' | 'other' | 'away';

export interface Racer {
  readonly driver: Exclude<Driver, 'away'>;
  run: Runner;
  /** Where it was a step ago. Fast screens draw it on its way from there. */
  was: { x: number; y: number };
  /** What is left of the last wrong guess. It fades, so that nobody jumps about. */
  slip: { x: number; y: number };
  /** Nothing has been heard of them for a while. */
  lost: boolean;
}

export class Race {
  readonly game: Minigame;
  readonly course: Course;
  readonly racers: readonly Racer[];
  /** When time is up, on this page's own clock. null until the server has said it. */
  ends: number | null = null;
  readonly #pilots: (Pilot | null)[];
  /** The step in which each of the others was last heard of. */
  readonly #heard: number[];
  readonly #steps: number;
  readonly #report: (run: Runner) => void;
  #pressed = false;
  #held = false;

  constructor(game: Minigame, drivers: readonly Driver[], report: (run: Runner) => void) {
    this.game = game;
    this.course = courseOf(game);
    this.#steps = stepsIn(game.playMs);
    this.#report = report;
    this.#heard = drivers.map((driver) => (driver === 'away' ? -Infinity : 0));
    this.#pilots = drivers.map((driver, seat) => (driver === 'bot' ? botPilot(game, this.course, seat) : null));
    this.racers = drivers.map((driver) => {
      const run = newRunner(this.course);
      return { driver: driver === 'away' ? 'other' : driver, run, was: { x: run.x, y: run.y }, slip: { x: 0, y: 0 }, lost: driver === 'away' };
    });
  }

  /** The server says when it ends. `runs` is how far everyone was last seen, for a page that was only just loaded. */
  start(ends: number, runs: readonly (Runner | undefined)[]): void {
    const fresh = this.ends === null;
    this.ends ??= ends;
    this.racers.forEach((racer, seat) => {
      const run = runs[seat];
      if (!run || !this.course.flags[run.flag]) return;
      if (racer.driver === 'other') this.heard(seat, run);
      else if (racer.driver === 'you' && fresh) racer.run = { ...run };
    });
  }

  /** Is this still the one the server is talking about? After everybody was gone it starts over, at another time. */
  is(game: Minigame, ends: number): boolean {
    return this.game.game === game.game && this.game.seed === game.seed && (this.ends === null || Math.abs(this.ends - ends) < 1000);
  }

  press(): void {
    this.#pressed = this.#held = true;
  }

  release(): void {
    this.#held = false;
  }

  /** Milliseconds since the start, and less than 0 before it. */
  elapsed(now: number): number {
    return this.ends === null ? -Infinity : now - this.ends + this.game.playMs;
  }

  /** Steps that should be behind everyone by now, with the part of the next one that has already passed. */
  #due(now: number): number {
    return Math.min(this.#steps, (this.elapsed(now) * STEPS_PER_SECOND) / 1000);
  }

  /** Somebody else's browser says where their cube is. */
  heard(seat: Seat, run: Runner): void {
    const racer = this.racers[seat];
    // Numbers from another browser: whatever does not fit this course is not worth drawing.
    if (racer?.driver !== 'other' || !this.course.flags[run.flag] || run.tick > this.#steps || run.tick < this.#heard[seat]!) return;
    const before = racer.run;
    this.#heard[seat] = run.tick;
    racer.run = { ...run };
    racer.lost = false;
    // Most likely they do what the course asks for. Whoever has not touched anything yet will not.
    this.#pilots[seat] = run.steered ? pilotFor(this.course) : () => false;
    this.#guess(racer, seat, before.tick);
    const gap = { x: before.x - racer.run.x, y: before.y - racer.run.y };
    if (Math.abs(gap.x) > 4) racer.slip = { x: 0, y: 0 }; // back to a flag, or gone for a while
    else racer.slip = { x: racer.slip.x + gap.x, y: racer.slip.y + gap.y };
  }

  /** Brings everyone up to now. */
  update(now: number): void {
    const due = Math.floor(this.#due(now));
    if (due < 1) {
      this.#pressed = false; // too early
      return;
    }
    this.racers.forEach((racer, seat) => {
      if (racer.driver === 'you') return this.#steer(racer, due);
      const before = racer.run.tick;
      this.#guess(racer, seat, due);
      const left = 0.88 ** (racer.run.tick - before);
      racer.slip = { x: racer.slip.x * left, y: racer.slip.y * left };
    });
  }

  #steer(racer: Racer, due: number): void {
    const { run } = racer;
    if (due - run.tick > ASLEEP) {
      miss(run, this.course, due - run.tick);
      racer.was = { x: run.x, y: run.y };
      this.#report(reportOf(run));
    }
    while (run.tick < due) {
      const { crashes, steered } = run;
      racer.was = { x: run.x, y: run.y };
      step(run, this.course, this.#pressed, this.#pressed || this.#held);
      this.#pressed = false;
      if (run.crashes > crashes || run.steered !== steered || run.tick % REPORT === 0 || run.tick === this.#steps) this.#report(reportOf(run));
    }
  }

  #guess(racer: Racer, seat: Seat, due: number): void {
    const { run } = racer;
    const pilot = this.#pilots[seat];
    while (run.tick < due) {
      racer.lost = racer.driver === 'other' && run.tick - this.#heard[seat]! > SILENT;
      if (racer.lost) return;
      racer.was = { x: run.x, y: run.y };
      step(run, this.course, pilot?.(run) ?? false);
    }
  }

  /** Where to draw a cube at this very moment. */
  spot({ run, was, slip }: Racer, now: number): { x: number; y: number } {
    const part = run.tick >= this.#steps ? 1 : Math.min(1, Math.max(0, this.#due(now) - run.tick));
    const far = Math.abs(run.x - was.x) > 1; // put back to a flag
    return {
      x: (far ? run.x : was.x + (run.x - was.x) * part) + slip.x,
      y: (far ? run.y : was.y + (run.y - was.y) * part) + slip.y,
    };
  }

  /** Metres so far, seat by seat. */
  get metres(): number[] {
    return this.racers.map(({ run }) => metresOf(run));
  }
}
