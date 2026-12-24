/** The tiles of an arena, the beat in which everybody moves over them, and the turns they can make. */
import type { Seat } from '../table.ts';

export const COLUMNS = 15;
export const ROWS = 9;
export const BEATS_PER_SECOND = 6;
/** Beats in this many milliseconds, with the part of the next one that has already passed. */
export const beatsIn = (ms: number): number => (ms * BEATS_PER_SECOND) / 1000;

/** A turn that the server hears about this many beats late still counts for the moment in which it was made. */
export const LATE = 4;
export const LATE_MS = Math.ceil((LATE * 1000) / BEATS_PER_SECOND);

export const DIRS = ['up', 'right', 'down', 'left'] as const;
export type Dir = (typeof DIRS)[number];
export const STEP: Record<Dir, readonly [x: number, y: number]> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };

/** From this beat on somebody wants to go that way. */
export interface Turn {
  beat: number;
  dir: Dir;
}

export interface Slider {
  x: number;
  y: number;
  /** null for somebody who has not moved yet. */
  dir: Dir | null;
}

/** The board after some beat. */
export interface Land {
  /** Whose each tile is, row by row. */
  owners: readonly (Seat | null)[];
  sliders: readonly Slider[];
}

export const tileAt = (x: number, y: number): number => y * COLUMNS + x;
/** The next tile that way, or null at the edge of the board. */
export function beyond({ x, y }: { x: number; y: number }, dir: Dir): { x: number; y: number } | null {
  const [nx, ny] = [x + STEP[dir][0], y + STEP[dir][1]];
  return nx >= 0 && nx < COLUMNS && ny >= 0 && ny < ROWS ? { x: nx, y: ny } : null;
}
