/**
 * What Tố Giác's girl does to a portrait: cracks, chips and burns, painted onto whatever picture of it there is. The same portrait always breaks in the
 * same way. After the owner's `police.js`.
 */
import { clamp, lerp } from '../spring.ts';
import type { Pair } from './figure.ts';

type Brush = CanvasRenderingContext2D;
/** Where the frame is in the picture. What hangs over its edges is not part of it. */
export type Box = readonly [x: number, y: number, w: number, h: number];

export interface Wreck {
  cracked: HTMLCanvasElement;
  burnt: HTMLCanvasElement;
  /** Only its cracks, still hot. */
  glow: HTMLCanvasElement;
}

/** Always the same for the same number, and different for the next one. */
export function chance(seed: number): number {
  const v = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
}

export function brush(w: number, h: number): Brush {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  return canvas.getContext('2d')!;
}

function copy(of: HTMLCanvasElement): Brush {
  const g = brush(of.width, of.height);
  g.drawImage(of, 0, 0);
  g.globalCompositeOperation = 'source-atop'; // from now on only where there is something already
  return g;
}

/** A jagged line with a branch or two, in whole pixels. `unit` is how thick it is, more or less. */
function crack(g: Brush, x: number, y: number, angle: number, length: number, seed: number, unit: number, hot: boolean): void {
  const line: Pair[] = [[x, y]];
  const steps = Math.ceil(length / (7 * unit));
  for (let i = 0; i < steps; i++) {
    angle += (chance(seed + i * 3.1) - 0.5) * 1.3;
    x += Math.cos(angle) * 7 * unit;
    y += Math.sin(angle) * 7 * unit;
    line.push([x, y]);
    if (i % 4 === 2 && length > 40 * unit) crack(g, x, y, angle + (chance(seed + i) > 0.5 ? 0.9 : -0.9), length * 0.4, seed + i * 7 + 1, unit, hot);
  }
  const thin = Math.max(1, Math.round(unit));
  const run = (colour: string, thick: number, off: number): void => {
    g.fillStyle = colour;
    for (const [i, [bx, by]] of line.entries()) {
      if (i === 0) continue;
      const [ax, ay] = line[i - 1]!;
      const count = Math.ceil(Math.hypot(bx - ax, by - ay));
      for (let j = 0; j <= count; j++) g.fillRect(Math.round(lerp(ax, bx, j / count) + off), Math.round(lerp(ay, by, j / count) + off), thick, thick);
    }
  };
  if (hot) return run('#4fc3ff', thin, 0);
  run('rgba(255,255,255,.55)', thin, thin);
  run('#0b0810', Math.max(1, Math.round(1.6 * unit)), 0);
}

/** Cracks from the middle in every direction. */
function web(g: Brush, [x, y, w, h]: Box, length: number, hot = false): void {
  for (let i = 0; i < 5; i++) crack(g, x + w * 0.5, y + h * 0.52, (i / 5) * Math.PI * 2 + chance(3 + i) * 0.5, length * (0.75 + 0.5 * chance(3 + i * 5)), 3 + i * 31, w / 120, hot);
}

/** Bites taken out of its edge: where, how large, and which shape. */
type Chip = readonly [x: number, y: number, size: number, seed: number];
const TORN: readonly Chip[] = [[1, 0.28, 0.1, 5], [0, 0.86, 0.12, 9]];
const BROKEN: readonly Chip[] = [...TORN, [0.86, 1, 0.13, 14], [0.3, 0, 0.08, 21]];

function bite(g: Brush, [x, y, w, h]: Box, chips: readonly Chip[]): void {
  g.globalCompositeOperation = 'destination-out';
  for (const [cx, cy, size, seed] of chips) {
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = size * w * (0.7 + 0.5 * chance(seed + i));
      g[i ? 'lineTo' : 'moveTo'](Math.round(x + cx * w + Math.cos(a) * r), Math.round(y + cy * h + Math.sin(a) * r));
    }
    g.fill();
  }
  g.globalCompositeOperation = 'source-atop';
}

/** The last one says where the cuff has hold of it, from its middle, in parts of its size. `signs` are above the cracks. */
export function dent(whole: HTMLCanvasElement, signs: HTMLCanvasElement, [x, y, w, h]: Box, [across, down]: Pair): HTMLCanvasElement {
  const g = copy(whole);
  const [cx, cy] = [x + w * (0.5 + clamp(across, -0.5, 0.5)), y + h * (0.5 + clamp(down, -0.5, 0.5))];
  const inwards = Math.atan2(y + h * 0.5 - cy, x + w * 0.5 - cx);
  for (let i = 0; i < 4; i++) crack(g, cx, cy, inwards - 0.9 + i * 0.6, w * 0.3, 40 + i * 9, w / 120, false);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(signs, 0, 0);
  return g.canvas;
}

/** `whole` as it looks with everything that is on it, and `bare` without the numbers and signs. Those are on top of the wreck in its seat, and stay readable. */
export function wreck(whole: HTMLCanvasElement, bare: HTMLCanvasElement, box: Box): Wreck {
  const [left, top, w, h] = box;
  const cracked = copy(whole);
  web(cracked, box, w * 0.5);
  bite(cracked, box, TORN);

  const g = brush(bare.width, bare.height);
  g.drawImage(bare, 0, 0);
  const all = (how: GlobalCompositeOperation, colour: string, alpha = 1): void => {
    [g.globalCompositeOperation, g.globalAlpha, g.fillStyle] = [how, alpha, colour];
    g.fillRect(0, 0, bare.width, bare.height);
    g.globalAlpha = 1;
  };
  all('saturation', '#777', 0.88);
  all('multiply', '#b9b6c6');
  g.globalCompositeOperation = 'destination-in'; // both of them have coloured what was empty as well
  g.drawImage(bare, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const size = Math.max(2, Math.round(w / 40));
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) {
      const edge = Math.min(x, w - x, y, h - y) / w;
      const luck = chance(x * 1.7 + y * 3.3) * 0.1;
      if (edge >= 0.06 + luck * 0.9) continue;
      g.fillStyle = edge < 0.015 + luck * 0.8 ? 'rgba(14,10,18,.82)' : 'rgba(14,10,18,.4)';
      g.fillRect(left + x, top + y, size, size);
    }
  }
  web(g, box, w * 0.55);
  bite(g, box, BROKEN);

  const glow = brush(bare.width, bare.height);
  web(glow, box, w * 0.55, true);
  glow.globalCompositeOperation = 'destination-in';
  glow.drawImage(g.canvas, 0, 0);
  return { cracked: cracked.canvas, burnt: g.canvas, glow: glow.canvas };
}

/** Bits of a picture: triangles, each on a little canvas of its own, in a row. */
export function bits(of: HTMLCanvasElement, count: number, seed: number): { canvas: HTMLCanvasElement; size: number } {
  const size = 44;
  const g = brush(size * count, size);
  for (let i = 0; i < count; i++) {
    const r = 9 + 13 * chance(seed + i * 7);
    g.save();
    g.translate(size * (i + 0.5), size / 2);
    g.beginPath();
    g.moveTo(-r, -r * 0.6);
    g.lineTo(r, -r * 0.2);
    g.lineTo(-r * 0.1, r);
    g.closePath();
    g.clip();
    g.drawImage(of, chance(seed + i * 11) * of.width * 0.8, chance(seed + i * 13) * of.height * 0.8, of.width * 0.2, of.height * 0.2, -r, -r, 2 * r, 2 * r);
    g.restore();
  }
  return { canvas: g.canvas, size };
}
