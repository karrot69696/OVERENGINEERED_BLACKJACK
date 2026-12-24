/**
 * A bot on the board. It plans a few tiles ahead, but it sees the board as it was a moment ago, thinks only now and then,
 * and does not always take the best way.
 *
 * What it does follows from the game, its seat, and a board so old that no late turn can change it any more. So the server
 * and every page see it do the same without a word about it, and it never has to take a step back.
 */
import type { Seat } from '../table.ts';
import { beyond, COLUMNS, DIRS, LATE, ROWS, tileAt, type Dir, type Land } from './grid.ts';
import type { ArenaGame } from './index.ts';
import { chance } from './pilot.ts';

/** It learns what the others do so many beats later. */
const LAG = LATE + 1;
/**
 * In how many beats it thinks again, on its way and when it has run into the edge. Never in a steady rhythm: a bot that thinks
 * in every second beat can only turn on every second tile, and leaves the ones in between to the others.
 */
const THINKS = { going: 0.4, stuck: 0.6 } as const;
/** Tiles that it plans ahead, and what a tile is worth less with every step it is further away. */
const PLAN = 4;
const FADE = 0.93;
/** Taking a tile from somebody is a little better than taking one that is free. */
const THEFT = 1.1;

const BACK: Record<Dir, Dir> = { up: 'down', right: 'left', down: 'up', left: 'right' };

/** Where it wants to go now, or null to go on as it does. `past` is the board after every beat so far. */
export function rivalTurn({ seed }: ArenaGame, seat: Seat, past: readonly Land[]): Dir | null {
  const beat = past.length - 1;
  const roll = (...what: number[]): number => chance(seed, seat, ...what);
  const me = past[beat]!.sliders[seat]!;
  if (me.dir ? roll(0, beat) > (beyond(me, me.dir) ? THINKS.going : THINKS.stuck) : beat < 2 + 3 * roll(1)) return null;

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

  // Some have a better day than others.
  const [unsure, careless] = [0.5 + 0.8 * roll(2), 0.03 + 0.14 * roll(3)];
  const ways = DIRS.filter((dir) => beyond(me, dir))
    .map((dir, i) => ({ dir, value: (plan(me, dir, PLAN) || hunch(dir)) + unsure * roll(4, beat, i) }))
    .sort((a, b) => b.value - a.value);
  return (roll(5, beat) < careless ? ways[1] : ways[0])!.dir;
}
