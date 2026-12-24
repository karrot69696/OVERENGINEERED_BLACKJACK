/**
 * What all bots on a board have in common: they think only now and then, and do not always take the best way.
 *
 * What a bot does follows from the game, its seat, and the board some beats ago. So the server and every page see it do the
 * same without a word about it.
 */
import type { Seat } from '../table.ts';
import { beyond, DIRS, type Dir, type Slider } from './grid.ts';
import { chance } from './pilot.ts';

export interface Nature {
  /**
   * In how many beats it thinks again, on its way and when it has run into the edge. Never in a steady rhythm: a bot that
   * thinks in every second beat can only turn on every second tile.
   */
  thinks: { going: number; stuck: number };
  /** How far it may be off when it says what a way is worth, and how often it takes the second best. Some have a better day than others. */
  unsure: readonly [from: number, to: number];
  careless: readonly [from: number, to: number];
}

/** Where it wants to go now, or null to go on as it does. `worth` says how good a way seems to be. */
export function decide(seed: number, seat: Seat, beat: number, me: Slider, nature: Nature, worth: (dir: Dir) => number): Dir | null {
  const roll = (...what: number[]): number => chance(seed, seat, ...what);
  const some = ([from, to]: readonly [number, number], which: number): number => from + (to - from) * roll(which);
  const { going, stuck } = nature.thinks;
  if (me.dir ? roll(0, beat) > (beyond(me, me.dir) ? going : stuck) : beat < 2 + 3 * roll(1)) return null;
  const [unsure, careless] = [some(nature.unsure, 2), some(nature.careless, 3)];
  const ways = DIRS.filter((dir) => beyond(me, dir))
    .map((dir, i) => ({ dir, value: worth(dir) + unsure * roll(4, beat, i) }))
    .sort((a, b) => b.value - a.value);
  return (roll(5, beat) < careless ? ways[1] : ways[0])!.dir;
}
