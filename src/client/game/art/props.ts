/** Things that skills bring to the table: chains, butterflies, a wand, a talisman, and stars. */
import type { Texture } from 'pixi.js';
import { CARD } from './cards.ts';
import { pixels, steps } from './light.ts';
import { C } from './palette.ts';
import { digits, Pix, type Bitmap } from './pix.ts';

/** A star with five points, as a test for `Pix.shape`. */
export function inStar(cx: number, cy: number, r: number, inner = 0.46): (x: number, y: number) => boolean {
  const slice = Math.PI / 5;
  const [qx, qy] = [inner * r * Math.cos(slice), inner * r * Math.sin(slice)];
  return (x, y) => {
    const [dx, dy] = [x - cx, y - cy];
    const turn = (Math.atan2(dx, -dy) + Math.PI * 2) % (slice * 2);
    const off = Math.min(turn, slice * 2 - turn); // from the nearest point of the star
    return Math.hypot(dx, dy) <= (r * qy) / (Math.sin(off) * (r - qx) + Math.cos(off) * qy);
  };
}

const once = (draw: () => Pix): (() => Texture) => {
  let made: Texture | undefined;
  return () => (made ??= pixels(draw()));
};

const LINK: Bitmap = ['..kkk..', '.kxxxk.', 'kxkkkxk', 'kxk.kxk', 'kxk.kxk', 'kxk.kxk', 'kmkkkmk', '.kmmmk.', '..kmk..', '..kxk..', '..kxk..', '..kmk..'];
export const chain = once(() => {
  const p = new Pix(7, 12 * 24);
  for (let i = 0; i < 24; i++) p.bitmap(0, i * 12, LINK, C.ink, { k: C.ink, x: '#c3cfe0', m: '#76809c' });
  return p;
});
export const link = once(() => new Pix(7, 12).bitmap(0, 0, LINK, C.ink, { k: C.ink, x: '#c3cfe0', m: '#76809c' }));

const WINGS: readonly Bitmap[] = [
  ['.ww.....ww.', 'wbbw...wbbw', 'wbbbw.wbbbw', '.wbbbkbbbw.', '..wwbkbww..', '.wbbwkwbbw.', '.wbw...wbw.', '..w.....w..'],
  ['...w...w...', '...ww.ww...', '..wbw.wbw..', '..wbbkbbw..', '...wbkbw...', '..wbwkwbw..', '...ww.ww...', '...........'],
];
export const butterfly = WINGS.map((rows) => once(() => new Pix(11, 8).bitmap(0, 0, rows, C.ink, { w: C.white, b: '#a8dcea', k: C.ink })));

export const star = once(() => new Pix(11, 11).shape(0, 0, 11, 11, C.white, inStar(5.5, 6, 5.6)));

export const wand = once(() => {
  const p = new Pix(26, 60);
  p.rect(10, 22, 6, 37, C.ink);
  for (let y = 0; y < 35; y++) p.rect(11, 23 + y, 4, 1, (y >> 2) % 2 ? '#ff8fd0' : C.white);
  p.rect(9, 21, 8, 4, C.ink).rect(10, 22, 6, 2, C.gold);
  return p.shape(0, 0, 26, 26, C.ink, inStar(13, 13, 13)).shape(0, 0, 26, 26, C.gold, inStar(13, 13, 11)).shape(0, 0, 26, 26, C.cream, inStar(13, 13, 6));
});

/** A soft light in the shape of a card, to lie behind it. */
export const glow = once(() => {
  const [w, h] = [88, 112];
  const p = new Pix(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const out = Math.hypot(Math.max(0, Math.abs(x + 0.5 - w / 2) - 28), Math.max(0, Math.abs(y + 0.5 - h / 2) - 40));
      if (out < 16) p.dot(x, y, steps(1 - out / 16));
    }
  }
  return p;
});

/** Quỷ Nhập's strip of paper, over somebody's forehead. */
export function drawTalisman(p: Pix, x: number, y: number): void {
  p.rect(x, y, 17, 34, C.ink).rect(x + 1, y + 1, 15, 32, '#ffe27a').rect(x + 1, y + 30, 15, 3, '#e0b040');
  p.rect(x + 3, y + 3, 11, 1, C.red).rect(x + 8, y + 3, 1, 25, C.red);
  p.rect(x + 4, y + 7, 9, 1, C.red).rect(x + 4, y + 7, 1, 5, C.red).rect(x + 12, y + 7, 1, 5, C.red).rect(x + 4, y + 14, 9, 1, C.red);
  p.rect(x + 5, y + 18, 7, 1, C.red).rect(x + 5, y + 21, 7, 1, C.red).rect(x + 4, y + 25, 3, 3, C.red).rect(x + 10, y + 25, 3, 3, C.red);
}
export const talisman = once(() => {
  const p = new Pix(17, 34);
  drawTalisman(p, 0, 0);
  return p;
});

const KNOT: Bitmap = ['.kkk...kkk.', 'krrrk.krrrk', 'krwrrkrwrrk', '.krrrrrrrk.', '..krrwrrk..', '.krrkkkrrk.', 'krrk...krrk', '.kk.....kk.'];
/** Tiên Tri: the red thread around a card with Duyên is tied like this. */
export const knot = once(() => new Pix(11, 8).bitmap(0, 0, KNOT, C.ink, { k: C.wine, r: '#ff3b52', w: '#ffb3bd' }));

/** An empty place for a card, in the two rows that Tiên Tri sorts. */
export const berth = once(() => {
  const { w, h } = CARD.big;
  const p = new Pix(w, h);
  p.panel(0, 0, w, h, '#0b061499', [3, 2, 1]);
  const dash = (x: number, y: number): boolean => (x + y) % 12 < 7;
  return p.shape(0, 0, w, h, '#8fd6ff', (x, y) => dash(x, y) && (x < 2 || y < 2 || x > w - 2 || y > h - 2) && Math.min(x, w - x) + Math.min(y, h - y) > 5);
});

const HEART: Bitmap = ['.kkk.kkk.', 'kiiikiiik', 'kiwiiiiik', 'kiiiiiiik', '.kiiiiik.', '..kiiik..', '...kik...', '....k....'];
/** A small sign next to a portrait: somebody's crush. */
const plate = (p: Pix, x: number, y: number, colour: string): Pix => p.panel(x, y, 19, 17, C.ink, [2, 1]).panel(x + 1, y + 1, 17, 15, colour, [1]);
export const drawHeart = (p: Pix, x: number, y: number): Pix => plate(p, x, y, '#ffd3e4').bitmap(x + 5, y + 5, HEART, C.ink, { k: C.wine, i: '#ff4f8b', w: C.white });

const SMALL_HEART: Bitmap = ['.##...##.', '####.####', '#########', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'];
const BIG_HEART: Bitmap = [
  '..####...####..', '.######.######.', '###############', '###############', '###############', '###############', '###############',
  '.#############.', '..###########..', '...#########...', '....#######....', '.....#####.....', '......###......', '.......#.......',
];
/** Giao Kèo's contract: a sticker, cut out with a white edge. The big one has a face, or its points instead of it. */
function sticker(rows: Bitmap, points: number | null): Pix {
  const [w, h] = [rows[0]!.length, rows.length];
  const filled = (x: number, y: number): boolean => rows[y]?.[x] === '#';
  const near = (x: number, y: number, r: number): boolean => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.abs(dx) + Math.abs(dy) <= r && filled(x + dx, y + dy)) return true;
    return false;
  };
  const p = new Pix(w + 4, h + 4);
  for (let y = -2; y < h + 2; y++) {
    for (let x = -2; x < w + 2; x++) {
      const colour = filled(x, y) ? (!filled(x, y + 1) || !filled(x + 1, y + 1) ? '#f0468e' : '#ff7fb6') : near(x, y, 1) ? C.white : near(x, y, 2) ? '#7a1f4d' : null;
      if (colour) p.dot(x + 2, y + 2, colour);
    }
  }
  const big = w > 9;
  p.rect(big ? 5 : 3, big ? 4 : 3, big ? 3 : 2, 1, '#ffd9ea').rect(big ? 4 : 3, big ? 5 : 4, 1, big ? 2 : 1, '#ffd9ea');
  if (points !== null) {
    const text = String(points);
    const x = Math.round((w + 4 - (text.length * 4 - 1)) / 2);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) digits(p, x + dx, 6 + dy, points, '#7a1f4d');
    digits(p, x, 6, points, C.white);
  } else if (big) {
    for (const x of [6, 12]) p.rect(x, 7, 1, 2, '#7a1f4d');
    p.dot(8, 9, '#7a1f4d').dot(9, 10, '#7a1f4d').dot(10, 9, '#7a1f4d');
    for (const x of [4, 13]) p.rect(x, 9, 2, 1, '#ffb3d4');
  }
  return p;
}
export const contract = { small: once(() => sticker(SMALL_HEART, null)), big: once(() => sticker(BIG_HEART, null)) } as const;
/** One that its owner has yet to put on a card, with what it is worth. */
export const drawContract = (p: Pix, x: number, y: number, points: number): Pix => p.draw(sticker(BIG_HEART, points), x, y);
/** The same as a picture for a button. */
let pictured: string | undefined;
export const contractUrl = (): string => (pictured ??= sticker(BIG_HEART, null).canvas.toDataURL());
