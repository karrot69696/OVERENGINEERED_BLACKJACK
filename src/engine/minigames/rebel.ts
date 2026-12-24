/** A bot that wants the crown. It cuts off whoever wears it, and runs from everybody else once it has it on. */
import type { Seat } from '../table.ts';
import { dazed, MIDDLE, rests, SAFE, type Court } from './court.ts';
import { beyond, COLUMNS, DIRS, ROWS, type Dir, type Slider } from './grid.ts';
import { chance } from './pilot.ts';
import { decide, type Nature } from './rival.ts';

const NATURE: Nature = { thinks: { going: 0.45, stuck: 0.7 }, unsure: [0.6, 1.8], careless: [0.03, 0.15] };
/** It learns what the others do so many beats later. A turn that takes even longer to arrive can make it change its mind. */
const LAG = 3;
/** Further into the future than this it does not look, in beats: when it chases, and when it runs. */
const FAR = 26;
const PLAN = 5;

interface Spot {
  x: number;
  y: number;
}
const apart = (a: Spot, b: Spot): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
/** Where somebody gets to who goes straight on. */
function ahead(slider: Slider, tiles: number): Spot {
  let at: Spot = slider;
  for (let n = 0; n < tiles && slider.dir; n++) at = beyond(at, slider.dir) ?? at;
  return at;
}

export function rebel(seed: number, seat: Seat, past: readonly Court[]): Dir | null {
  const beat = past.length - 1;
  const now = past[beat]!;
  const then = Math.max(0, beat - LAG);
  const seen = past[then]!;
  const me = now.sliders[seat]!;
  if (now.wearer !== seat && seen.wearer === seat) return null; // it does not know yet who that was
  return decide(seed, seat, beat, me, NATURE, now.wearer === seat ? run : chase);

  /** The sooner it meets whoever wears the crown, the better. */
  function chase(dir: Dir): number {
    const from = beyond(me, dir)!;
    const { wearer, since } = seen;
    // Some are where the crown is, others where it is going to be.
    const lead = Math.floor(chance(seed, seat, 6) * 3);
    let steps = 0;
    for (let n = then; n < beat + lead; n++) if (wearer !== null && !rests(seen, wearer, n)) steps++;
    for (let k = 1; k < FAR; k++) {
      if (wearer !== null && !rests(seen, wearer, beat + lead + k - 1)) steps++;
      const [target, reach] = wearer === null ? [MIDDLE, 0] : [ahead(seen.sliders[wearer]!, steps), 1];
      if (apart(from, target) <= k - 1 + reach && (wearer === null || beat + k > since + SAFE)) return -k;
    }
    return -FAR;
  }

  /** The more room it has left when the others come the shortest way, the better. */
  function run(dir: Dir): number {
    const others = seen.sliders.flatMap((slider, other) => (other === seat ? [] : [{ at: ahead(slider, dazed(seen, other, beat) ? 0 : LAG), awake: now.awake[other]! - beat }]));
    const plan = (from: Spot, way: Dir, k: number): number => {
      const to = rests(now, seat, beat + k - 1) ? from : (beyond(from, way) ?? from);
      let room = Infinity;
      if (k === PLAN || beat + k > now.since + SAFE) for (const { at, awake } of others) room = Math.min(room, apart(at, to) - Math.max(0, k - Math.max(0, awake)));
      if (k === PLAN) return room + 0.25 * Math.min(to.x, COLUMNS - 1 - to.x, 3) + 0.25 * Math.min(to.y, ROWS - 1 - to.y, 3);
      let best = -Infinity;
      for (const next of DIRS) if (beyond(to, next)) best = Math.max(best, plan(to, next, k + 1));
      return Math.min(room, best);
    };
    return plan(me, dir, 1);
  }
}
