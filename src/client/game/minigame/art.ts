/** What the minigames are made of. Everything is drawn the first time it is needed, and then kept. */
import type { Texture } from 'pixi.js';
import type { RaceId } from '../../../engine/index.ts';
import { COLUMNS, ROWS } from '../../../engine/minigames/grid.ts';
import { pixels } from '../art/light.ts';
import { C } from '../art/palette.ts';
import { hash, Pix } from '../art/pix.ts';
import { drawSuit } from '../art/suits.ts';
import type { Person } from './cube.ts';

/** Art pixels in a metre. A cube is one metre wide. */
export const METRE = 34;

const kept = new Map<string, Texture>();
function keep(name: string, draw: () => Pix): Texture {
  let texture = kept.get(name);
  if (!texture) kept.set(name, (texture = pixels(draw())));
  return texture;
}

/** Chance that falls the same way every time, so that the city never changes. */
const roll = (what: string, sides: number): number => hash(what) % sides;
/** Every second pixel, like a chessboard. */
const loose = (x: number, y: number): boolean => (Math.floor(x) + Math.floor(y)) % 2 === 0;

// ----------------------------------------------------------- in the way

/** A spade makes a fine spike. The pale rim is what you see of it at night. */
export const spike = (): Texture => keep('spike', () => {
  const [w, h] = [23, 30];
  const spade = (x: number, y: number): boolean => {
    const side = Math.abs(x - 11.5);
    const leaf = y < 15 ? side < (y - 2) * 0.66 : Math.hypot(side - 4.1, y - 15.5) < 4.9;
    return leaf || (y > 15 && y < 28 && side < 0.8 + (y - 17) * 0.36);
  };
  const p = new Pix(w, h);
  const pale = new Pix(w, h).shape(0, 0, w, h, C.cream, spade);
  for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) if (Math.hypot(x, y) < 2.5) p.draw(pale, x, y);
  return p.shape(0, 0, w, h, C.ink, spade).rect(6, 14, 2, 3, C.ash).rect(8, 12, 1, 2, C.ash);
});

const CHIPS = [C.red, C.sky, C.jade, C.violet];
/** Piles of three chips, side by side. They are as wide as the engine says, and one metre high. */
export const stack = (metres: number): Texture => keep(`stack ${metres}`, () => {
  const [w, piles] = [Math.round(metres * METRE), Math.round(metres)];
  const p = new Pix(w, METRE);
  const edge = (i: number): number => Math.round((i * w) / piles);
  for (let i = 0; i < piles; i++) {
    const [x, wide] = [edge(i), edge(i + 1) - edge(i)];
    for (let n = 0; n < 3; n++) {
      const y = METRE - 12 - n * 11;
      p.panel(x, y, wide, 12, C.ink, [2, 1]).panel(x + 1, y + 1, wide - 2, 10, CHIPS[(i * 3 + n) % CHIPS.length]!, [2, 1]).rect(x + 3, y + 1, wide - 6, 2, '#ffffff66');
      for (const at of [0.2, 0.5, 0.8]) p.rect(x + Math.round(wide * at) - 2, y + 4, 5, 5, C.cream);
    }
  }
  return p;
});

/** Whoever jumps under it bumps their head. It hangs from ropes, so that nobody looks for a way over it. */
export const sign = (): Texture => keep('sign', () =>
  new Pix(55, 41).panel(0, 0, 55, 41, C.ink, [2, 1]).panel(1, 1, 53, 39, C.red, [2, 1]).rect(3, 2, 49, 2, '#ffffff55').rect(3, 35, 49, 3, C.wine).text(8, 26, 'NỢ!!', C.ink).text(8, 25, 'NỢ!!', C.cream));
export const rope = (): Texture => keep('rope', () => new Pix(4, 1).rect(0, 0, 4, 1, C.ink).rect(1, 0, 2, 1, C.sand));

/** One row of a marble column, to be stretched. */
export const shaft = (): Texture => keep('shaft', () => {
  const p = new Pix(54, 1).rect(0, 0, 54, 1, C.ink).rect(1, 0, 52, 1, C.sand);
  for (let i = 0; i < 5; i++) p.rect(3 + i * 10, 0, 7, 1, i < 2 ? C.cream : C.paper).rect(10 + i * 10, 0, 1, 1, C.brown);
  return p;
});
/** The end of a column, with the law on it. */
export const capital = (): Texture => keep('capital', () =>
  new Pix(62, 18).panel(0, 0, 62, 18, C.ink, [2, 1]).panel(1, 1, 60, 16, C.paper, [2, 1]).rect(3, 2, 56, 2, C.white).rect(3, 13, 56, 3, C.sand).text(23, 14, '§§', C.wine));

export const FLAG = { w: 27, h: 20 } as const;
export const flag = (passed: boolean): Texture => keep(`flag ${passed}`, () =>
  new Pix(FLAG.w, FLAG.h).panel(0, 0, FLAG.w, FLAG.h, C.ink, [1]).panel(1, 1, FLAG.w - 2, FLAG.h - 2, passed ? C.jade : C.red, [1]).rect(2, 1, FLAG.w - 4, 2, '#ffffff55').text(10, 16, 'A', C.cream));
export const pole = (): Texture => keep('pole', () => new Pix(4, 1).rect(0, 0, 4, 1, C.ink).rect(1, 0, 1, 1, C.cream).rect(2, 0, 1, 1, C.sand));

const FEATHERS = [
  'kkk..........', 'kwwkkk.......', 'kwwwwwkkk....', '.kwwwwwwwkk..', '.kcwwwwwwwwk.', '..kkcwwwwwwwk', '...kcwwwwwwwk', '....kkcwwwwwk', '......kkccwk.', '........kkk..',
];
/** Held at its root, on the right. */
export const wing = (): Texture => keep('wing', () => new Pix(13, 10).bitmap(0, 0, FEATHERS, C.ink, { k: C.ink, w: C.white, c: C.ash }));

// ------------------------------------------------------------- around it

const BAND = 50;
const SKIES: Record<RaceId, readonly [string, ...string[]]> = {
  chayNo: [C.night, '#34264f', C.plum, '#573a72', '#7a4478'],
  lachLuat: ['#1c3a5e', '#22527a', '#2f7396', '#58a0ab', '#a4c9b4'],
};
/** The colour high up, where the bands have ended. */
export const heaven = (game: RaceId): string => SKIES[game][0];
/** Bands of colour down to the horizon, each one crumbling into the next. */
export const sky = (game: RaceId): Texture => keep(`sky ${game}`, () => {
  const [, ...bands] = SKIES[game];
  const p = new Pix(8, bands.length * BAND + 8);
  bands.forEach((colour, i) => p.shape(0, i * BAND, 8, 8, colour, loose).rect(0, i * BAND + 8, 8, p.h, colour));
  return p;
});

/** Something far away. It passes at a part of the runners' speed. */
export interface Layer {
  texture: Texture;
  speed: number;
  alpha: number;
  /** How far its lower edge is above the floor. */
  up: number;
}
const WIDE = 512;

const towers = (name: string, colour: string, lit: readonly string[], low: number, high: number): Texture => keep(name, () => {
  const p = new Pix(WIDE, high);
  for (let x = 0, i = 0; x < WIDE; i++) {
    const w = Math.min(WIDE - x, 28 + roll(`${name} width ${i}`, 24));
    const h = low + roll(`${name} height ${i}`, high - low);
    p.rect(x, high - h, w, h, colour);
    if (i % 3 === 0) p.rect(x + (w >> 1), high - h - 9, 2, 9, colour);
    for (let a = 5; a < w - 5; a += 7) {
      for (let b = high - h + 6; b < high - METRE * 1.4; b += 11) { // no lights where the spikes are
        const light = roll(`${name} light ${i} ${a} ${b}`, 9);
        if (light < 4) p.rect(x + a, b, 3, 5, lit[light % lit.length]!);
      }
    }
    x += w + (i % 2) * 5;
  }
  return p;
});

const stars = (): Texture => keep('stars', () => {
  const p = new Pix(WIDE, 150);
  for (let i = 0; i < 44; i++) p.dot(roll(`star x ${i}`, WIDE), roll(`star y ${i}`, 150), i % 4 ? '#b9a9dc' : C.cream);
  return p;
});

const clouds = (name: string, count: number, size: number): Texture => keep(name, () => {
  const p = new Pix(WIDE, 220);
  for (let i = 0; i < count; i++) {
    const s = size * (0.8 + roll(`${name} size ${i}`, 50) / 100);
    const x = Math.round(((i + 0.2 + roll(`${name} x ${i}`, 40) / 100) * WIDE) / count);
    const y = roll(`${name} y ${i}`, 160);
    for (const [dx, dy, w, h] of [[0, 12, 62, 15], [9, 3, 26, 22], [28, 6, 23, 18]] as const) p.oval(Math.min(WIDE - 62 * s, x) + dx * s, y + dy * s, Math.round(w * s), Math.round(h * s), C.white);
  }
  return p;
});

/** From the back to the front. */
export const layers = (game: RaceId): Layer[] =>
  game === 'chayNo'
    ? [
        { texture: stars(), speed: 0.02, alpha: 1, up: 120 },
        { texture: towers('old town', '#4d3a70', ['#6b558f', '#8a6fae'], 70, 158), speed: 0.1, alpha: 1, up: 0 },
        { texture: towers('new town', '#35284f', [C.gold, '#5f4d80', C.amber], 42, 112), speed: 0.26, alpha: 1, up: 0 },
      ]
    : [
        { texture: clouds('high clouds', 5, 0.8), speed: 0.07, alpha: 0.22, up: 90 },
        { texture: clouds('low clouds', 4, 1.25), speed: 0.18, alpha: 0.38, up: 20 },
      ];

export const moon = (): Texture => keep('moon', () => new Pix(62, 62).shape(0, 0, 62, 62, C.cream, (x, y) => Math.hypot(x - 31, y - 31) < 30 && Math.hypot(x - 17, y - 23) > 28));

/** What lies under them: the green cloth of a card table, or a marble hall in which nobody wants to land. */
export const ground = (game: RaceId): Texture => keep(`ground ${game}`, () => {
  if (game === 'chayNo') {
    const p = new Pix(40, 98).rect(0, 0, 40, 98, C.pine).rect(0, 0, 40, 4, C.gold).rect(0, 4, 40, 2, C.brown).rect(0, 6, 40, 3, '#0c5c46');
    for (const [x, y] of [[4, 16], [24, 32], [4, 48], [24, 64], [4, 80]] as const) p.shape(x, y, 12, 12, '#1a9a6e', (a, b) => Math.abs(a - 6) + Math.abs(b - 6) < 6);
    return p;
  }
  const p = new Pix(34, 60).rect(0, 14, 34, 46, C.paper).rect(0, 14, 34, 1, C.ink).rect(0, 15, 34, 3, C.white).rect(0, 26, 34, 1, C.sand).rect(0, 38, 34, 2, C.sand).rect(16, 27, 1, 11, C.sand);
  const thorn = (x: number, colour: string, size: number): void => void p.shape(x, 0, 17, 14, colour, (a, b) => Math.abs(a - 8.5) < (b - (14 - size)) * 0.62);
  for (const x of [0, 17]) thorn(x, C.cream, 14), thorn(x, C.ink, 11);
  return p;
});
/** The colour of what is even further down. */
export const depths = (game: RaceId): string => (game === 'chayNo' ? C.pine : C.sand);

// ------------------------------------------------------- a plan of plots

/** One plot. You look down on it at an angle, so it is less deep than wide. */
export const PLOT = { w: 34, h: 30 } as const;
/** The paper around the plan. */
export const MARGIN = 8;

const DIGITS = ['####.##.##.####', '.#.##..#..#.###', '###..#####..###', '###..####..####', '#.##.####..#..#', '####..###..####', '####..####.####', '###..#..#.#..#.', '####.#####.####', '####.####..####'];
const number = (p: Pix, n: number, x: number, y: number, colour: string): void =>
  [...String(n)].forEach((digit, i) => p.bitmap(x + i * 4, y, DIGITS[Number(digit)]!.match(/.../g)!, colour));

/** Land that nobody has bought yet, on a blueprint. Every plot has its number. */
export const plan = (): Texture => keep('plan', () => {
  const [wide, high] = [COLUMNS * PLOT.w, ROWS * PLOT.h];
  const [w, h] = [wide + MARGIN * 2, high + MARGIN * 2];
  const p = new Pix(w + 3, h + 5).panel(3, 5, w, h, '#0000004d', [3, 2, 1]).panel(0, 0, w, h, C.ink, [3, 2, 1]).panel(1, 1, w - 2, h - 2, C.paper, [3, 2, 1]);
  p.rect(4, 1, w - 8, 1, C.white).rect(4, h - 3, w - 8, 2, C.sand).rect(MARGIN - 1, MARGIN - 1, wide + 2, high + 2, C.ink);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const [x, y, n] = [MARGIN + column * PLOT.w, MARGIN + row * PLOT.h, row * COLUMNS + column + 1];
      p.rect(x, y, PLOT.w, PLOT.h, (column + row) % 2 ? '#2a3874' : '#26336b');
      for (let i = 0; i < PLOT.w; i += 4) p.rect(x + i, y, 2, 1, '#4c64b0');
      for (let i = 0; i < PLOT.h; i += 4) p.rect(x, y + i, 1, 2, '#4c64b0');
      number(p, n, x + 4, y + 4, '#5d76c4');
    }
  }
  return p;
});

/** The same plot once it is somebody's. Their suit is on it, for whoever cannot tell the colours apart. */
export const owned = ({ colour, shade, suit }: Person): Texture => keep(`owned ${colour}`, () => {
  const p = new Pix(PLOT.w, PLOT.h).panel(1, 1, PLOT.w - 1, PLOT.h - 1, shade, [1]).panel(1, 1, PLOT.w - 1, PLOT.h - 4, colour, [1]).rect(2, 1, PLOT.w - 3, 1, '#ffffff99');
  drawSuit(p, suit, 13, 9, 9, shade);
  return p;
});

/** The cloth that the plan lies on. */
export const felt = (): Texture => keep('felt', () => {
  const p = new Pix(40, 32).rect(0, 0, 40, 32, C.pine);
  for (const [x, y] of [[4, 2], [24, 18]] as const) p.shape(x, y, 12, 12, '#17916a', (a, b) => Math.abs(a - 6) + Math.abs(b - 6) < 6);
  return p;
});

// ------------------------------------------------- the floor of a palace

const [FLOOR, INLAY, BRASS] = ['#352552', '#4a3570', '#8d6a3f'] as const;

/**
 * Dark marble with a bronze drum's star in the middle, where the crown lies: rays, rings, and birds' feathers between them.
 * You look down on it at an angle, so circles are a little flat.
 */
export const palace = (): Texture => keep('palace', () => {
  const [wide, high] = [COLUMNS * PLOT.w, ROWS * PLOT.h];
  const [w, h] = [wide + MARGIN * 2, high + MARGIN * 2];
  const p = new Pix(w + 3, h + 5).panel(3, 5, w, h, '#0000004d', [3, 2, 1]).panel(0, 0, w, h, C.ink, [3, 2, 1]).panel(1, 1, w - 2, h - 2, C.amber, [3, 2, 1]);
  p.rect(4, 1, w - 8, 1, C.cream).rect(4, h - 3, w - 8, 2, C.brown);
  for (let x = 8; x < w - 10; x += 8) for (const y of [3, h - 6]) p.rect(x, y, 5, 1, C.brown).rect(x + 4, y, 1, 3, C.brown).rect(x + 2, y + 2, 2, 1, C.brown);
  for (let y = 10; y < h - 12; y += 8) for (const x of [3, w - 6]) p.rect(x, y, 1, 5, C.brown).rect(x, y + 4, 3, 1, C.brown).rect(x + 2, y + 2, 1, 2, C.brown);
  p.rect(MARGIN - 1, MARGIN - 1, wide + 2, high + 2, C.ink);
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const [x, y] = [MARGIN + column * PLOT.w, MARGIN + row * PLOT.h];
      p.rect(x, y, PLOT.w, PLOT.h, (column + row) % 2 ? FLOOR : '#3a2959').rect(x, y, PLOT.w, 1, '#41306280').rect(x, y, 1, PLOT.h, '#41306280');
    }
  }
  const [cx, cy, flat] = [wide / 2, high / 2, PLOT.h / PLOT.w];
  const RAYS = 14;
  p.shape(MARGIN, MARGIN, wide, high, INLAY, (x, y) => {
    const [dx, dy] = [x - cx, (y - cy) / flat];
    const r = Math.hypot(dx, dy);
    if (r < 57 || r > 151) return false;
    if ([58, 88, 92, 122, 150].some((ring) => Math.abs(r - ring) < 1)) return true;
    const turn = Math.atan2(dy, dx) / (Math.PI * 2) + 1;
    const part = (count: number): number => (turn * count) % 1;
    if (r > 63 && r < 83) return part(28) < 0.5 && r < 63 + part(28) * 40; // saw teeth
    if (r > 97 && r < 117) return Math.abs(part(36) - 0.5) < 0.12; // a comb
    return r > 127 && r < 145 && Math.hypot((part(24) - 0.5) * 36, r - 136) < 5 && Math.hypot((part(24) - 0.5) * 36, r - 136) > 2.5; // little rings
  });
  p.shape(MARGIN, MARGIN, wide, high, BRASS, (x, y) => {
    const [dx, dy] = [x - cx, (y - cy) / flat];
    const r = Math.hypot(dx, dy);
    if (r > 56) return false;
    const off = Math.abs(((Math.atan2(dy, dx) / (Math.PI * 2) + 1) * RAYS) % 1 - 0.5) * 2; // 1 on a ray, 0 between two
    return r < 14 + off ** 3 * 38 || Math.abs(r - 55) < 1;
  });
  return p;
});

/** The carpet around it. */
export const rug = (): Texture => keep('rug', () => {
  const p = new Pix(48, 40).rect(0, 0, 48, 40, '#6d1631');
  for (const [x, y] of [[0, 0], [24, 20]] as const) {
    p.shape(x, y, 24, 20, '#7d1f3b', (a, b) => { const d = Math.abs(a - 12) / 12 + Math.abs(b - 10) / 10; return d < 0.72 && d > 0.5; });
    p.shape(x, y, 24, 20, '#8b2a42', (a, b) => Math.abs(a - 12) / 12 + Math.abs(b - 10) / 10 < 0.2);
  }
  return p;
});

const CROWN = [
  '..........kkk..........',
  '.kkk.....kcyyk.....kkk.',
  'kcyyk....kyyak....kcyyk',
  'kyyak.....kkk.....kyyak',
  '.kkkk....kyyyk....kkkk.',
  '..kyyk...kyyyk...kyyk..',
  '..kcyyk.kcyyyak.kyyak..',
  '..kcyyykyyyyyyykyyyak..',
  '..kcyyjyyyrrryyyjyyak..',
  '..kcyjjjyyrwryyjjjyak..',
  '..kcyyjyyyrrryyyjyyak..',
  '..kyyyyyyyyyyyyyyyyak..',
  '..kkkkkkkkkkkkkkkkkkk..',
  '..kwwswwwswwwswwwswwk..',
  '...kkkkkkkkkkkkkkkkk...',
];
export const crown = (): Texture => keep('crown', () =>
  new Pix(23, CROWN.length).bitmap(0, 0, CROWN, C.ink, { k: C.ink, y: C.gold, a: C.amber, c: C.cream, r: C.red, j: C.jade, w: C.cream, s: C.ash }));

const STAR = ['....k....', '...kyk...', '...kyk...', 'kkkkykkkk', 'kyyyyyyyk', '.kyycyyk.', '..kyyyk..', '.kyykyyk.', '.kkk.kkk.'];
/** What you see after a knock on the head. */
export const star = (): Texture => keep('star', () => new Pix(9, 9).bitmap(0, 0, STAR, C.ink, { k: C.ink, y: C.gold, c: C.cream }));

/** Points up. */
export const arrow = (): Texture => keep('arrow', () => {
  const p = new Pix(17, 11).shape(0, 0, 17, 11, C.ink, (x, y) => Math.abs(x - 8.5) < y && y < 11);
  return p.shape(0, 0, 17, 9, C.cream, (x, y) => Math.abs(x - 8.5) < y - 2.2);
});

// ------------------------------------------------------------ and above

export const CLOCK = { w: 74, h: 30, bar: { x: 5, y: 22, w: 64, h: 4 } } as const;
export const clockPlate = (): Texture => keep('clock', () => {
  const { w, h, bar } = CLOCK;
  return new Pix(w, h).panel(0, 0, w, h, C.ink, [3, 2, 1]).panel(1, 1, w - 2, h - 2, C.plum, [3, 2, 1]).rect(4, 1, w - 8, 1, '#ffffff33').rect(bar.x - 1, bar.y - 1, bar.w + 2, bar.h + 2, C.ink);
});

export const ROW = { w: 98, h: 23 } as const;
/** A line in the ranking. Yours is lit. */
export const rowPlate = (yours: boolean): Texture => keep(`row ${yours}`, () => {
  const { w, h } = ROW;
  return new Pix(w, h).panel(0, 0, w, h, yours ? C.gold : C.ink, [2, 1]).panel(1, 1, w - 2, h - 2, yours ? C.wine : C.night, [2, 1]).rect(3, 1, w - 6, 1, '#ffffff22');
});

/** A chip seen from the side, for the winners to stand on. */
export const chip = (colour: string): Texture => keep(`chip ${colour}`, () => {
  const p = new Pix(80, 18).panel(0, 0, 80, 18, C.ink, [3, 1, 1]).panel(1, 1, 78, 15, colour, [3, 1, 1]).rect(4, 1, 72, 3, '#ffffff66').rect(3, 13, 74, 3, '#00000033');
  for (const x of [9, 28, 47, 66]) p.rect(x, 5, 6, 8, C.cream);
  return p;
});
