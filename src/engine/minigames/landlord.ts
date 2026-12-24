/** A bot that buys land. It plans a few tiles ahead. */
import type { Seat } from '../table.ts';
import { beyond, COLUMNS, DIRS, LATE, ROWS, tileAt, type Dir } from './grid.ts';
import type { Land } from './land.ts';
import { decide, type Nature } from './rival.ts';

const NATURE: Nature = { thinks: { going: 0.4, stuck: 0.6 }, unsure: [0.5, 1.3], careless: [0.03, 0.17] };
/** It learns what the others do so many beats later. No turn can be late enough to change that, so it never has to take a step back. */
const LAG = LATE + 1;
/** Tiles that it plans ahead, and what a tile is worth less with every step it is further away. */
const PLAN = 4;
const FADE = 0.93;
/** Taking a tile from somebody is a little better than taking one that is free. */
const THEFT = 1.1;

const BACK: Record<Dir, Dir> = { up: 'down', right: 'left', down: 'up', left: 'right' };

export function landlord(seed: number, seat: Seat, past: readonly Land[]): Dir | null {
  const beat = past.length - 1;
  const me = past[beat]!.sliders[seat]!;
  const seen = Math.max(0, beat - LAG);
  const { owners } = past[seen]!;
  /** Nobody needs to tell it about the tiles it has just crossed itself. */
  const mine = new Set(past.slice(seen).map(({ sliders }) => tileAt(sliders[seat]!.x, sliders[seat]!.y)));
  const worth = (tile: number): number => (owners[tile] === seat || mine.has(tile) ? 0 : owners[tile] === null ? 1 : THEFT);

  const path: number[] = [];
  /** The most it can get on a path that begins this way. */
  const plan = (from: { x: number; y: number }, dir: Dir, steps: number): number => {
    const to = beyond(from, dir);
    if (!to) return 0;
    const tile = tileAt(to.x, to.y);
    const gain = path.includes(tile) ? 0 : worth(tile);
    if (steps === 1) return gain;
    path.push(tile);
    let rest = 0;
    for (const next of DIRS) if (next !== BACK[dir]) rest = Math.max(rest, plan(to, next, steps - 1));
    path.pop();
    return gain + FADE * rest;
  };
  /** With nothing in reach it heads for the nearest tile that is not its own. */
  const hunch = (dir: Dir): number => {
    const { x, y } = beyond(me, dir)!;
    let near = COLUMNS + ROWS;
    for (let tile = 0; tile < COLUMNS * ROWS; tile++) if (worth(tile) > 0) near = Math.min(near, Math.abs((tile % COLUMNS) - x) + Math.abs(Math.floor(tile / COLUMNS) - y));
    return 0.5 / (near + 1);
  };
  return decide(seed, seat, beat, me, NATURE, (dir) => plan(me, dir, PLAN) || hunch(dir));
}
