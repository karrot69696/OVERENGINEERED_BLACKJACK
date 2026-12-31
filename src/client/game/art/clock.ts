/**
 * The clock behind the table while Vùng Ký Ức's girl turns back time. Its wheels and hands turn on a small canvas with the coarse pixels it was drawn in,
 * and that is shown larger. Where everything sits, and how it turns, is the owner's `memory.js`.
 */
import { CanvasSource, Texture } from 'pixi.js';
import { clamp } from '../spring.ts';
import { CLOCK, type Picture } from './figure.ts';

const { abs, floor, min, round } = Math;
const TAU = Math.PI * 2;
export const FACE = 320;
/** Which wheel, where its middle is, how many turns it takes for one of the long hand, and how it is turned at first. */
const WHEELS = [
  ['gear0', 198.55, 171.74, 0.55, 0], ['gear1', 113.48, 147.26, -0.55, 0.3], ['gear2', 131.4, 198.61, 1.045, 0], ['gear3', 163.26, 209.55, -1.32, 0], ['gear4', 113.12, 188.26, -1.87, 0],
] as const;
const HUB = [148, 149] as const;
/** Three hard ticks, and from then on five whole turns altogether. */
const [TICKS, TURNS, SECOND] = [3, 5, 1 / 60] as const;
const slow = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;

/**
 * How far the long hand has gone, in turns. Backwards, so it is never more than 0. `since`: how long the clock has been there. It ticks for `ticks`, then it
 * races, brakes, and stands on the hour again at `stops`. All in milliseconds.
 */
export function turned(since: number, ticks: number, stops: number): number {
  if (since <= 0) return 0;
  const each = ticks / TICKS;
  if (since < ticks) return -min(TICKS, floor(since / each) + slow((since % each) / 90)) * SECOND;
  const p = clamp((since - ticks) / (stops - ticks), 0, 1);
  const way = p < 0.35 ? ((p * p) / 0.35) * 0.62 : 0.217 + (1 - (1 - (p - 0.35) / 0.65) ** 1.9) * 0.783;
  return -(TICKS * SECOND + (TURNS - TICKS * SECOND) * way);
}

export class Clock {
  readonly texture: Texture;
  readonly #canvas = document.createElement('canvas');
  readonly #g: CanvasRenderingContext2D;

  constructor() {
    this.#canvas.width = this.#canvas.height = FACE;
    this.#g = this.#canvas.getContext('2d')!;
    this.#g.imageSmoothingEnabled = false;
    this.texture = new Texture({ source: new CanvasSource({ resource: this.#canvas, scaleMode: 'nearest' }) });
  }

  /** `at`: see `turned`. `speed`: how many turns the long hand makes in a second. When it is fast it leaves a trace. */
  paint(sheet: CanvasImageSource, at: number, speed: number): void {
    const g = this.#g;
    const { face, hand, hub } = CLOCK.pictures;
    const put = ({ x, y, w, h, left, top }: Picture, across: number, down: number, wide = 1, tall = 1): void =>
      g.drawImage(sheet, x, y, w, h, across + left * wide, down + top * tall, w * wide, h * tall);
    const wheel = (name: (typeof WHEELS)[number][0], x: number, y: number, angle: number): void => {
      const all = CLOCK.pictures[name];
      put(all[((round((angle / TAU) * all.length) % all.length) + all.length) % all.length]!, round(x), round(y));
    };
    const point = (angle: number, wide: number, tall: number, alpha: number): void => {
      g.save();
      g.globalAlpha = alpha;
      g.translate(FACE / 2, FACE / 2);
      g.rotate(angle);
      put(hand[0]!, 0, 0, wide, tall);
      g.restore();
    };
    g.clearRect(0, 0, FACE, FACE);
    put(face[0]!, 0, 0);
    wheel('gear2', 160, 116, -at * TAU * 1.6);
    for (const [name, x, y, turns, first] of WHEELS) wheel(name, x, y, at * TAU * turns + first);
    wheel('gear2', 160, 160, at * TAU * 0.9);
    point(((at * TAU) / 12) * 3, 0.8, 0.62, 1);
    const trace = min(6, floor(abs(speed) * 1.6));
    for (let i = trace; i > 0; i--) point((at - speed * 0.011 * i) * TAU, 1, 1, 0.42 * (1 - i / (trace + 1)));
    point(at * TAU, 1, 1, 1);
    put(hub[0]!, ...HUB);
    this.texture.source.update();
  }

  destroy(): void {
    this.texture.destroy(true);
  }
}
