/** Glows and beams in pixels: they fade in visible steps instead of smoothly. */
import { CanvasSource, Texture } from 'pixi.js';
import { Pix } from './pix.ts';

/** A drawing that keeps hard pixels at any size. */
export const pixels = (p: Pix): Texture => new Texture({ source: new CanvasSource({ resource: p.canvas, scaleMode: 'nearest' }) });

/** White light of this strength, 0 to 1. Meant to be tinted and added to what is under it. */
export const steps = (strength: number): string => `rgba(255,255,255,${(Math.ceil(Math.max(0, strength) * 6) / 6) ** 1.6})`;

const SIZE = 96;
const BEAMS = 10;
let beams: Texture | undefined;

/** Beams all around a middle, drawn once. */
export function sunburst(): Texture {
  if (beams) return beams;
  const p = new Pix(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [dx, dy] = [x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2];
      const slice = Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * BEAMS);
      if (slice % 2 === 0) p.dot(x, y, steps(1 - Math.hypot(dx, dy) / (SIZE / 2)));
    }
  }
  return (beams = pixels(p));
}
