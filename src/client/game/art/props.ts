/** Things that skills bring to the table: a scythe on its chains, a wand, a talisman, and stars. */
import type { Texture } from 'pixi.js';
import { pixels, steps } from './light.ts';
import { C } from './palette.ts';
import { Pix, type Bitmap } from './pix.ts';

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

/** The end of the handle, as a share of the picture. It swings around this. */
export const GRIP = { x: 0.8, y: 0.96 } as const;
export const scythe = once(() => {
  const p = new Pix(64, 64);
  const blade = (grow: number) => (x: number, y: number): boolean =>
    Math.hypot(x - 28, y - 36) < 27 + grow && Math.hypot(x - 32, y - 45) > 28.5 - grow && x < 47 + grow && y < 42;
  const pole = (wide: number) => (x: number, y: number): boolean => y > 5 && y < 62 && Math.abs(x - (41 + (y - 5) * 0.18)) < wide;
  p.shape(0, 0, 64, 64, C.ink, (x, y) => blade(1.2)(x, y) || pole(3)(x, y));
  p.shape(0, 0, 64, 64, '#4a4460', pole(1.8)).shape(0, 0, 64, 64, '#7d7598', (x, y) => pole(1.8)(x, y) && x < 41 + (y - 5) * 0.18 - 0.6);
  p.shape(0, 0, 64, 64, '#8fb7cc', blade(0));
  p.shape(0, 0, 64, 64, '#e9fbff', (x, y) => blade(0)(x, y) && Math.hypot(x - 32, y - 45) < 31.5);
  p.shape(0, 0, 64, 64, '#5d7f9a', (x, y) => blade(0)(x, y) && Math.hypot(x - 28, y - 36) > 24.8);
  return p.rect(38, 10, 9, 8, C.ink).rect(39, 11, 7, 6, C.gold).rect(41, 13, 3, 2, C.wine);
});

const HAIR = { h: '#231c33', s: '#4a4166', w: '#eef0fb', g: '#b9bdd6' } as const;
/** Chém Đầu's girl, after her picture: long curls, one white lock, a sailor dress. Her feet are at the bottom edge. */
function drawGirl(step: 'stand' | 'left' | 'right'): Pix {
  const p = new Pix(52, 66);
  const cx = 26;
  // Curls down both sides, with some white in them.
  for (const side of [-1, 1]) {
    for (let y = 18; y < 47; y++) {
      const wave = Math.sin(y * 0.8) * 1.4;
      const wide = y < 40 ? 6 : 6 - (y - 40) * 0.7;
      const x = cx + side * (12 + (y - 18) * 0.17) + wave;
      p.rect(Math.round(x - wide / 2), y, Math.max(1, Math.round(wide)), 1, HAIR.h);
      if (y > 24 && y < 44) p.dot(Math.round(x - side * 1.5), y, y % 5 < 3 ? HAIR.g : HAIR.s);
    }
  }
  p.oval(cx - 14, 4, 28, 27, HAIR.h);
  // Legs: the one that is lifted is shorter.
  for (const [x, lift] of [[cx - 6, step === 'left' ? 3 : 0], [cx + 2, step === 'right' ? 3 : 0]] as const) {
    p.rect(x, 46, 4, 10 - lift, '#ffe3d6').rect(x + 3, 46, 1, 10 - lift, '#e9b9ab');
    p.rect(x, 55 - lift, 4, 5, C.white).rect(x + 3, 55 - lift, 1, 5, HAIR.g);
    p.rect(x - 1, 60 - lift, 6, 3, C.ink).rect(x, 60 - lift, 2, 1, HAIR.s);
  }
  // The dress: a narrow top, and a skirt with folds and black lace.
  p.shape(0, 0, 52, 66, C.ink, (x, y) => y > 46 && y < 50 && Math.abs(x - cx) < 15.5 && (y < 48 || Math.floor(x) % 3 > 0));
  p.shape(0, 0, 52, 66, HAIR.w, (x, y) => y > 29 && y < 48 && Math.abs(x - cx) < (y < 37 ? 7 : 7 + (y - 37) * 0.8));
  p.shape(0, 0, 52, 66, HAIR.g, (x, y) => y > 38 && y < 48 && Math.abs(x - cx) < 7 + (y - 37) * 0.8 && Math.abs((((x - cx) / (7 + (y - 37) * 0.8)) * 3.5) % 1) > 0.76);
  p.rect(cx - 7, 37, 14, 1, HAIR.s).shape(0, 0, 52, 66, HAIR.s, (x, y) => y > 44 && y < 45 && Math.abs(x - cx) < 13);
  for (const side of [-1, 1]) {
    const x = cx + side * 9 - 4;
    p.oval(x, 30, 8, 9, HAIR.w).rect(x + 1, 37, 6, 1, HAIR.g).rect(x + 2, 38, 4, 3, '#ffe3d6');
  }
  p.shape(0, 0, 52, 66, C.white, (x, y) => y > 28 && y < 34 && Math.abs(x - cx) < 9 - (y - 29) * 0.5).shape(0, 0, 52, 66, HAIR.s, (x, y) => y > 28 && y < 33 && Math.abs(Math.abs(x - cx) - (7.5 - (y - 29) * 1.1)) < 0.6);
  p.rect(cx - 2, 31, 4, 3, C.ink).rect(cx - 1, 34, 3, 6, C.ink).dot(cx, 40, C.ink);
  // Her face, and the hair that falls into it.
  p.oval(cx - 10, 10, 20, 20, '#ffe9df').rect(cx - 8, 24, 3, 1, '#f6b7b0').rect(cx + 5, 24, 3, 1, '#f6b7b0');
  for (const x of [cx - 7, cx + 3]) p.rect(x, 18, 4, 1, C.ink).rect(x, 19, 4, 4, '#6a5a86').rect(x + 1, 19, 2, 3, C.ink).dot(x, 19, C.white).rect(x, 23, 4, 1, '#d0526a');
  p.rect(cx - 1, 27, 2, 1, '#b0616a');
  p.shape(0, 0, 52, 66, HAIR.h, (x, y) => y > 6 && y < 19 && Math.hypot((x - cx) / 12.5, (y - 18) / 13) < 1 && y < 13 + Math.abs(x - cx) * 0.5 + ((Math.floor(x) * 7) % 3));
  for (const side of [-1, 1]) p.shape(0, 0, 52, 66, HAIR.h, (x, y) => y > 12 && y < 29 && Math.abs(x - (cx + side * 10.5)) < 2.2 - Math.max(0, y - 23) * 0.3);
  p.shape(0, 0, 52, 66, HAIR.w, (x, y) => y > 6 && y < 21 && Math.abs(x - cx - (y - 6) * 0.06) < 0.9 + (y - 6) * 0.22 - Math.max(0, y - 15) * 0.55);
  p.shape(0, 0, 52, 66, HAIR.g, (x, y) => y > 9 && y < 18 && Math.abs(x - cx - 1.5) < 0.6);
  p.shape(0, 0, 52, 66, HAIR.s, (x, y) => Math.abs(Math.hypot(x - cx, y - 19) - 12.5) < 0.6 && y < 12 && Math.abs(x - cx) > 4);
  p.bitmap(cx + 7, 9, ['ww.ww', 'gwwwg', '.www.', 'gw.wg'], C.ink, { w: C.white, g: '#a8dcea' }); // the butterfly in it
  return p.edge(C.ink).edge('#a8dcea');
}
export const girl = { stand: once(() => drawGirl('stand')), left: once(() => drawGirl('left')), right: once(() => drawGirl('right')) };

/** What a blade leaves in the air. White, to be tinted. */
export const swoosh = once(() => {
  const p = new Pix(96, 96);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 96; x++) {
      const [far, near] = [Math.hypot(x - 48, y - 48), Math.hypot(x - 40, y - 56)];
      if (far < 46 && near > 43) p.dot(x, y, steps(Math.min(1, (near - 43) / 9) * (x / 96)));
    }
  }
  return p;
});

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

const HEART: Bitmap = ['.kkk.kkk.', 'kiiikiiik', 'kiwiiiiik', 'kiiiiiiik', '.kiiiiik.', '..kiiik..', '...kik...', '....k....'];
const SWORDS: Bitmap = ['kk.......kk', 'kwk.....kwk', '.kwk...kwk.', '..kwk.kwk..', '...kwkwk...', '....kwk....', 'kk.kwkwk.kk', 'kykwk.kwkyk', '.kyk...kyk.', 'kbkyk.kykbk', 'kkk.k.k.kkk'];
/** Small signs next to a portrait: somebody's crush, and a duel to come. */
const plate = (p: Pix, x: number, y: number, colour: string): Pix => p.panel(x, y, 19, 17, C.ink, [2, 1]).panel(x + 1, y + 1, 17, 15, colour, [1]);
export const drawHeart = (p: Pix, x: number, y: number): Pix => plate(p, x, y, '#ffd3e4').bitmap(x + 5, y + 5, HEART, C.ink, { k: C.wine, i: '#ff4f8b', w: C.white });
export const drawSwords = (p: Pix, x: number, y: number): Pix => plate(p, x, y, C.violet).bitmap(x + 4, y + 3, SWORDS, C.ink, { k: C.ink, w: C.white, y: C.gold, b: C.brown });
