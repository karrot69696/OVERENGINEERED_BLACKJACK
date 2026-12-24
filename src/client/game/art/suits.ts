import type { Suit } from '../../../engine/index.ts';
import { C } from './palette.ts';
import type { Bitmap, Pix } from './pix.ts';

export const SUIT_COLOUR: Record<Suit, string> = { S: '#2c2a5c', H: C.red, D: '#ec6a1e', C: '#14756b' };

const SMALL: Record<Suit, Bitmap> = {
  S: ['...#...', '..###..', '.#####.', '#######', '##.#.##', '...#...', '..###..'],
  H: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  D: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
  C: ['..###..', '..###..', '##.#.##', '#######', '##.#.##', '...#...', '..###..'],
};

const MEDIUM: Record<Suit, Bitmap> = {
  S: ['....#....', '...###...', '..#####..', '.#######.', '#########', '#########', '.##.#.##.', '....#....', '..#####..'],
  H: ['.##...##.', '####.####', '#########', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  D: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  C: ['...###...', '..#####..', '...###...', '.##.#.##.', '#########', '####.####', '.##.#.##.', '....#....', '..#####..'],
};

/** Smooth shapes for large sizes, in coordinates from -1 to 1. */
const BIG: Record<Suit, (x: number, y: number) => boolean> = {
  H: (x, y) => heart(x, y),
  S: (x, y) => heart(x, -y * 1.12 - 0.12) || (y > 0.2 && Math.abs(x) < 0.08 + Math.max(0, y - 0.55) * 0.75),
  D: (x, y) => Math.abs(x) * 1.28 + Math.abs(y) < 1,
  C: (x, y) =>
    [[0, -0.5], [-0.52, 0.18], [0.52, 0.18]].some(([cx, cy]) => (x - cx!) ** 2 + (y - cy!) ** 2 < 0.2) ||
    Math.abs(x) + Math.abs(y + 0.05) < 0.3 ||
    (y > 0 && Math.abs(x) < 0.08 + Math.max(0, y - 0.5) * 0.75),
};

function heart(x: number, y: number): boolean {
  const px = x * 1.15;
  const py = -y * 1.12 + 0.12;
  return (px * px + py * py - 1) ** 3 - px * px * py ** 3 < 0;
}

export function drawSuit(p: Pix, suit: Suit, x: number, y: number, size: 7 | 9 | number, colour = SUIT_COLOUR[suit]): void {
  if (size === 7) p.bitmap(x, y, SMALL[suit], colour);
  else if (size === 9) p.bitmap(x, y, MEDIUM[suit], colour);
  else p.shape(x, y, size, size, colour, (px, py) => BIG[suit]((px / size) * 2 - 1, (py / size) * 2 - 1));
}

export const flipped = (rows: Bitmap): Bitmap => rows.toReversed();
export const mediumSuit = (suit: Suit): Bitmap => MEDIUM[suit];
