/**
 * CƯỚP NGÔI: one crown for four. Whoever wears it earns something in every beat, but it is heavy, and one touch is enough
 * to take it away.
 */
import type { Seat } from '../table.ts';
import { COLUMNS, CORNERS, ROWS, slide, type Board, type Play, type Slider } from './grid.ts';
import { chance } from './pilot.ts';
import { rebel } from './rebel.ts';

/** The wearer of the crown has to catch their breath in every beat of this number. */
export const PACE = 6;
/** Whoever has been robbed cannot move for so many beats. */
export const DAZE = 6;
/** For so many beats nobody can take the crown from somebody who has just got it. */
export const SAFE = 9;

export interface Court extends Board {
  /** Who has the crown on. At first it lies in the middle. */
  wearer: Seat | null;
  /** In which beat they got it. */
  since: number;
  /** From which beat on everyone can move. */
  awake: readonly number[];
  /** For how many beats everyone has worn it. */
  worn: readonly number[];
}

export const MIDDLE = { x: (COLUMNS - 1) / 2, y: (ROWS - 1) / 2 } as const;

/** The wearer rests in this beat. */
export const rests = ({ wearer, since }: Court, seat: Seat, beat: number): boolean => seat === wearer && (beat - since) % PACE === PACE - 1;
/** Somebody has been robbed and is still seeing stars. */
export const dazed = ({ awake }: Court, seat: Seat, beat: number): boolean => beat < awake[seat]!;
/** Nobody can take the crown yet. */
export const safe = ({ wearer, since }: Court, beat: number): boolean => wearer !== null && beat < since + SAFE;

/** The way of a cube in one beat. */
type Way = readonly [from: Slider, to: Slider];
/**
 * Whether two cubes touch in a beat. They do on neighbouring tiles, because that is what it looks like. They are never closer
 * than at its beginning, halfway or at its end.
 */
export function touch(a: Way, b: Way): boolean {
  const [[x0, y0], [x1, y1]] = [0, 1].map((i) => [a[i]!.x - b[i]!.x, a[i]!.y - b[i]!.y]) as [[number, number], [number, number]];
  return [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1, y1]].some(([x, y]) => Math.abs(x!) + Math.abs(y!) <= 1);
}

export const court: Play<Court> = {
  start: { sliders: CORNERS, wearer: null, since: 0, awake: CORNERS.map(() => 0), worn: CORNERS.map(() => 0) },

  next(before, beat, wishes, seed) {
    const { sliders, awake, worn } = before;
    let { wearer, since } = before;
    const moved = sliders.map((slider, seat) => slide(slider, wishes[seat]!, dazed(before, seat, beat) || rests(before, seat, beat)));
    const gets = (seat: Seat): boolean => {
      const way: Way = [sliders[seat]!, moved[seat]!];
      if (way[1].dir === null || dazed(before, seat, beat)) return false; // somebody who has never moved is not playing
      if (wearer === null) return way[1].x === MIDDLE.x && way[1].y === MIDDLE.y;
      return seat !== wearer && !safe(before, beat) && touch(way, [sliders[wearer]!, moved[wearer]!]);
    };
    const thieves = [...sliders.keys()].filter(gets);
    const next = awake.slice();
    if (thieves.length > 0) {
      if (wearer !== null) next[wearer] = beat + 1 + DAZE;
      [wearer, since] = [thieves[Math.floor(chance(seed, beat) * thieves.length)]!, beat + 1];
    }
    return { sliders: moved, wearer, since, awake: next, worn: worn.map((beats, seat) => beats + Number(seat === wearer)) };
  },

  score: ({ worn }, seat) => worn[seat]!,
  bot: rebel,
};
