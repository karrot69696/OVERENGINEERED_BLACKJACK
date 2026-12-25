/** Draws all 52 faces and the back, large and small, into one texture. */
import type { Face, Rank, Suit } from '../../../engine/index.ts';
import { RANKS, SUITS } from '../../../engine/cards.ts';
import { C } from './palette.ts';
import { Pix, type Bitmap } from './pix.ts';
import { inStar } from './props.ts';
import { drawSuit, flipped, mediumSuit, SUIT_COLOUR } from './suits.ts';

export const RANK_TEXT: Record<Rank, string> = {
  1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K',
};

export type CardSize = 'big' | 'small';
/** The mesh is a little larger than the card, so outlines and soft edges have room. */
export const MARGIN = 4;
export const CARD = { big: { w: 60, h: 84 }, small: { w: 32, h: 44 } } as const;

export interface CardSheet {
  canvas: HTMLCanvasElement;
  /** x, y, width, height in pixels, margin included. `null` is the back. A `fake` card has a front and a back of its own. */
  frame(face: Face | null, size: CardSize, fake?: boolean): [number, number, number, number];
}

const CUT = [3, 2, 1];

export function drawCardSheet(): CardSheet {
  const cell = (size: CardSize) => ({ w: CARD[size].w + MARGIN * 2, h: CARD[size].h + MARGIN * 2 });
  const [big, small] = [cell('big'), cell('small')];
  const sheet = new Pix(big.w * 13, big.h * 5 + small.h * 5);

  const frame: CardSheet['frame'] = (face, size, fake = false) => {
    const { w, h } = cell(size);
    const col = fake ? (face ? 1 : 2) : face ? face.rank - 1 : 0;
    const row = face && !fake ? SUITS.indexOf(face.suit) : 4;
    return [col * w, (size === 'big' ? 0 : big.h * 5) + row * h, w, h];
  };

  for (const size of ['big', 'small'] as const) {
    const put = (face: Face | null, art: Pix, fake = false): void => {
      const [x, y] = frame(face, size, fake);
      sheet.draw(art, x + MARGIN, y + MARGIN);
    };
    for (const suit of SUITS) for (const rank of RANKS) put({ rank, suit }, size === 'big' ? bigFace(rank, suit) : smallFace(rank, suit));
    const { w, h } = CARD[size];
    put(null, back(w, h));
    put({ rank: 1, suit: 'H' }, starFace(w, h), true);
    put(null, starBack(w, h), true);
  }
  return { canvas: sheet.canvas, frame };
}

function blank(w: number, h: number): Pix {
  const p = new Pix(w, h);
  p.panel(0, 0, w, h, C.ink, CUT);
  p.panel(1, 1, w - 2, h - 2, C.cream, [2, 1]);
  p.rect(2, h - 4, w - 4, 2, C.paper); // a worn lower edge
  p.rect(3, h - 2, w - 6, 1, C.sand);
  return p;
}

// ------------------------------------------------------------------ faces

/** Where the pips go, as in a printed deck: [column, row] from 0 to 1, upside down in the lower half. */
const PIPS: Partial<Record<Rank, [number, number][]>> = {
  2: [[0.5, 0], [0.5, 1]],
  3: [[0.5, 0], [0.5, 0.5], [0.5, 1]],
  4: [[0, 0], [1, 0], [0, 1], [1, 1]],
  5: [[0, 0], [1, 0], [0.5, 0.5], [0, 1], [1, 1]],
  6: [[0, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [1, 1]],
  7: [[0, 0], [1, 0], [0.5, 0.25], [0, 0.5], [1, 0.5], [0, 1], [1, 1]],
  8: [[0, 0], [1, 0], [0.5, 0.25], [0, 0.5], [1, 0.5], [0.5, 0.75], [0, 1], [1, 1]],
  9: [[0, 0], [1, 0], [0, 1 / 3], [1, 1 / 3], [0.5, 0.5], [0, 2 / 3], [1, 2 / 3], [0, 1], [1, 1]],
  10: [[0, 0], [1, 0], [0.5, 1 / 6], [0, 1 / 3], [1, 1 / 3], [0, 2 / 3], [1, 2 / 3], [0.5, 5 / 6], [0, 1], [1, 1]],
};

function bigFace(rank: Rank, suit: Suit): Pix {
  const p = blank(60, 84);
  const colour = SUIT_COLOUR[suit];
  if (rank > 10) court(p, rank, suit);
  else if (rank === 1) ace(p, suit);
  else {
    for (const [cx, cy] of PIPS[rank]!) {
      const x = Math.round(17 + cx * 17);
      const y = Math.round(9 + cy * 56);
      p.bitmap(x, y, cy > 0.5 ? flipped(mediumSuit(suit)) : mediumSuit(suit), colour);
    }
  }
  corners(p, rank, suit);
  return p;
}

/** The rank and suit in the top left, then again upside down in the bottom right. */
function corners(p: Pix, rank: Rank, suit: Suit): void {
  const corner = new Pix(14, 24);
  const text = RANK_TEXT[rank];
  if (text === '10') {
    // Two digits squeezed side by side.
    corner.bitmap(0, 1, ['##', '##', '##', '##', '##', '##', '##', '##', '##', '##'], SUIT_COLOUR[suit]);
    corner.bitmap(3, 1, ['.####.', '######', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.####.'], SUIT_COLOUR[suit]);
  } else {
    corner.text(text === 'J' ? 1 : 0, 11, text, SUIT_COLOUR[suit]);
  }
  drawSuit(corner, suit, 0, 13, 7);
  p.draw(corner, 4, 4);
  p.ctx.save();
  p.ctx.translate(p.w, p.h);
  p.ctx.rotate(Math.PI);
  p.ctx.drawImage(corner.canvas, 4, 4);
  p.ctx.restore();
}

function ace(p: Pix, suit: Suit): void {
  const colour = SUIT_COLOUR[suit];
  // Rays around one large suit.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const r of [21, 23]) p.rect(Math.round(29 + Math.cos(a) * r * 0.82), Math.round(41 + Math.sin(a) * r), 2, 2, C.sand);
  }
  drawSuit(p, suit, 15, 27, 30, C.ink);
  drawSuit(p, suit, 16, 27, 28, colour);
  p.rect(23, 33, 3, 2, C.white).rect(22, 35, 2, 3, C.white);
}

/** J is a soldier in a nón lá, Q wears áo dài and khăn đóng, K is an emperor. */
function court(p: Pix, rank: Rank, suit: Suit): void {
  const main = SUIT_COLOUR[suit];
  const [x, y, w, h] = [14, 9, 32, 66];
  p.rect(x - 1, y - 1, w + 2, h + 2, main).rect(x, y, w, h, C.paper);
  const half = new Pix(p.w, p.h);
  half.rect(x, y, w, h / 2, C.paper);
  for (let i = 0; i < w; i += 4) half.rect(x + i, y, 2, h / 2, '#efdaa8');
  ({ 11: soldier, 12: queen, 13: emperor })[rank as 11 | 12 | 13](half, x, y, main);
  half.doubleHead(x, y, w, h);
  p.ctx.drawImage(half.canvas, x, y, w, h, x, y, w, h);
}

function face(p: Pix, x: number, y: number, brows: string): void {
  p.panel(x, y, 14, 13, C.ink, [1]).panel(x + 1, y, 12, 12, C.skin, [1]);
  p.rect(x + 1, y + 9, 12, 2, C.tan).rect(x + 2, y + 9, 10, 1, C.skin);
  p.rect(x + 3, y + 4, 2, 3, C.ink).rect(x + 9, y + 4, 2, 3, C.ink);
  p.dot(x + 3, y + 4, C.white).dot(x + 9, y + 4, C.white);
  p.rect(x + 2, y + 2, 4, 1, brows).rect(x + 8, y + 2, 4, 1, brows);
  p.rect(x + 7, y + 6, 1, 2, C.tan);
}

function robe(p: Pix, x: number, y: number, main: string, trim: string): void {
  // Shoulders widen down to the middle of the card, where the other half begins.
  for (let i = 0; i < 9; i++) p.rect(x + 7 - Math.min(i, 5), y + 24 + i, 18 + Math.min(i, 5) * 2, 1, i === 0 ? C.ink : main);
  p.rect(x + 13, y + 24, 6, 9, trim).rect(x + 15, y + 24, 2, 9, C.cream);
  p.rect(x + 4, y + 29, 3, 4, trim).rect(x + 25, y + 29, 3, 4, trim);
}

function soldier(p: Pix, x: number, y: number, main: string): void {
  robe(p, x, y, main, C.gold);
  p.rect(x + 27, y + 2, 2, 31, C.brown).bitmap(x + 25, y, ['..##..', '.####.', '.####.', '..##..'], C.ash);
  face(p, x + 9, y + 12, C.ink);
  p.rect(x + 13, y + 22, 6, 1, C.wine);
  // The hat: a wide cone of palm leaf with a red strap.
  for (let i = 0; i < 11; i++) {
    const wide = Math.round(1 + i * 1.35);
    p.rect(x + 16 - wide, y + 3 + i, wide * 2, 1, i === 10 ? C.brown : i % 3 === 2 ? C.sand : '#ecd08e');
  }
  p.rect(x + 9, y + 14, 1, 9, C.red).rect(x + 22, y + 14, 1, 9, C.red);
}

function queen(p: Pix, x: number, y: number, main: string): void {
  p.panel(x + 6, y + 6, 20, 22, C.ink, [3, 2, 1]); // long hair
  robe(p, x, y, main, C.pink);
  face(p, x + 9, y + 11, C.ink);
  p.rect(x + 14, y + 20, 4, 1, C.red).rect(x + 15, y + 21, 2, 1, C.red);
  p.rect(x + 10, y + 18, 2, 1, C.pink).rect(x + 20, y + 18, 2, 1, C.pink);
  // Khăn đóng: a rolled turban in rings.
  p.oval(x + 4, y + 1, 24, 13, C.ink).oval(x + 5, y + 2, 22, 11, main).oval(x + 7, y + 5, 18, 8, C.gold).oval(x + 8, y + 7, 16, 7, C.ink);
  p.rect(x + 10, y + 11, 12, 2, C.skin);
  p.rect(x + 15, y + 3, 2, 2, C.white);
  p.bitmap(x + 1, y + 20, ['..#..', '.###.', '#####', '.###.'], C.pink).rect(x + 3, y + 24, 1, 8, C.pine);
}

function emperor(p: Pix, x: number, y: number, main: string): void {
  robe(p, x, y, main, C.gold);
  face(p, x + 9, y + 11, C.ash);
  // Beard and moustache.
  p.rect(x + 11, y + 19, 10, 2, C.ash).rect(x + 12, y + 21, 8, 4, C.ash).rect(x + 14, y + 25, 4, 3, C.ash).rect(x + 14, y + 20, 4, 1, C.wine);
  // Mũ miện: a flat board with hanging beads.
  p.rect(x + 3, y + 3, 26, 3, C.ink).rect(x + 4, y + 3, 24, 2, C.gold);
  p.rect(x + 9, y + 6, 14, 5, C.ink).rect(x + 10, y + 6, 12, 5, main).rect(x + 10, y + 9, 12, 2, C.gold).rect(x + 15, y + 6, 2, 3, C.red);
  for (const i of [3, 6, 25, 28]) for (let j = 0; j < 4; j++) p.dot(x + i, y + 7 + j * 2, j % 2 ? C.red : C.gold);
}

function smallFace(rank: Rank, suit: Suit): Pix {
  const p = blank(32, 44);
  const colour = SUIT_COLOUR[suit];
  // At this size only the rank and suit matter, so they fill the card.
  const text = RANK_TEXT[rank];
  const glyph = new Pix(18, 14);
  if (text === '10') {
    glyph.rect(0, 1, 2, 10, colour).bitmap(4, 1, ['.####.', '######', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.####.'], colour);
    p.draw(glyph, 4, 4);
  } else {
    glyph.text(0, 11, text, colour);
    p.draw(glyph, 4, 4);
  }
  if (rank > 10) p.rect(4, 16, 24, 1, colour);
  drawSuit(p, suit, 9, 19, 17, C.ink);
  drawSuit(p, suit, 10, 19, 15, colour);
  return p;
}

// ------------------------------------------------------------------- back

function back(w: number, h: number): Pix {
  const p = new Pix(w, h);
  p.panel(0, 0, w, h, C.ink, CUT);
  p.panel(1, 1, w - 2, h - 2, C.cream, [2, 1]);
  p.panel(3, 3, w - 6, h - 6, C.wine, [1]);
  p.panel(4, 4, w - 8, h - 8, '#c92a43', [1]);
  // Lacquer lattice, mirrored around the middle.
  const [mx, my] = [w / 2, h / 2];
  p.shape(5, 5, w - 10, h - 10, C.wine, (px, py) => {
    const dx = Math.floor(Math.abs(px + 5 - mx));
    const dy = Math.floor(Math.abs(py + 5 - my));
    return (dx + dy) % 8 === 7 || Math.abs(dx - dy) % 8 === 7;
  });
  // A lotus medallion.
  const r = w > 40 ? 15 : 9;
  const petals = (scale: number) => (px: number, py: number): boolean => {
    const [dx, dy] = [px - r, py - r];
    const angle = Math.atan2(dy, dx);
    return Math.hypot(dx, dy) < r * scale * (0.72 + 0.28 * Math.abs(Math.cos(angle * 4)));
  };
  const at = (scale: number, colour: string): void => void p.shape(mx - r, my - r, r * 2, r * 2, colour, petals(scale));
  at(1, C.ink);
  at(0.9, C.gold);
  at(0.68, C.wine);
  at(0.5, C.gold);
  at(0.3, C.cream);
  return p;
}

// ---------------------------------------------------- what Biến Hình adds

const PINK = '#ff8fd0';
/** From the top of the card to the bottom, in steps that blend into each other. */
const SUNSET = ['#ffb0dc', PINK, '#f06be0', '#c45cf5', '#9a4dff', '#7440ee'];
const BOW: Bitmap = ['kkk...kkk', 'kppkkkppk', 'kpwkykwpk', 'kppkkkppk', 'kkkpkpkkk', '.kpk.kpk.', '.kk...kk.'];

function sunset(p: Pix, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++) {
    const at = (j / h) * (SUNSET.length - 1);
    const [from, to] = [SUNSET[Math.floor(at)]!, SUNSET[Math.ceil(at)]!];
    p.rect(x, y + j, w, 1, from);
    for (let i = 0; i < w; i++) if (((i + j) % 2) * 0.5 + (i % 2) * 0.25 + 0.125 < at % 1) p.dot(x + i, y + j, to);
  }
}

/** Nobody should take it for one of the 52: a sunset in gold, a star that glows, and bows on the corners. */
function starFace(w: number, h: number): Pix {
  const big = w > 40;
  const p = new Pix(w, h);
  p.panel(0, 0, w, h, C.ink, CUT).panel(1, 1, w - 2, h - 2, C.gold, [2, 1]).rect(3, 1, w - 6, 1, C.cream);
  p.rect(3, 3, w - 6, h - 6, C.amber);
  sunset(p, 4, 4, w - 8, h - 8);
  const [cx, cy, r] = big ? [30, 43, 22] : [16, 26, 11];
  // Its light, in the same steps as every other glow.
  p.shape(4, 4, w - 8, h - 8, '#ffffff55', (x, y) => {
    const [dx, dy] = [x + 4 - cx, y + 4 - cy];
    return Math.hypot(dx, dy) < r * 1.45 && Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * 8) % 2 === 0;
  });
  p.shape(0, 0, w, h, '#ffffff66', (x, y) => Math.hypot(x - cx, y - cy) < r * 0.95);
  p.shape(0, 0, w, h, C.wine, inStar(cx, cy + 1, r)).shape(0, 0, w, h, C.gold, inStar(cx, cy, r - (big ? 1 : 0.5)));
  p.shape(0, 0, w, h, '#ffe98a', inStar(cx, cy, r * 0.72)).shape(0, 0, w, h, C.white, inStar(cx, cy, r * 0.4));
  const corner = new Pix(16, 16);
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2], [0, 0], [2, 0], [0, 2], [2, 2]] as const) corner.text(dx, 12 + dy, 'A', C.ink);
  corner.text(1, 13, 'A', C.white);
  const bow = new Pix(9, 7).bitmap(0, 0, BOW, C.ink, { k: C.ink, p: PINK, w: C.white, y: C.gold });
  const half = (): void => void p.draw(corner, big ? 4 : 3, big ? 4 : 3).draw(bow, w - (big ? 13 : 11), big ? 5 : 3);
  half();
  p.ctx.save();
  p.ctx.translate(w, h);
  p.ctx.rotate(Math.PI);
  if (big) half();
  else p.draw(bow, w - 11, 3); // two letters would cover the star
  p.ctx.restore();
  return p;
}

function starBack(w: number, h: number): Pix {
  const p = new Pix(w, h);
  p.panel(0, 0, w, h, C.ink, CUT).panel(1, 1, w - 2, h - 2, '#ffd3ee', [2, 1]);
  p.panel(3, 3, w - 6, h - 6, '#5b2fc4', [1]).panel(4, 4, w - 8, h - 8, '#7c4ae0', [1]);
  p.shape(5, 5, w - 10, h - 10, '#9a6bf5', (x, y) => (Math.floor(x) + Math.floor(y)) % 8 === 0 || (Math.floor(x) - Math.floor(y) + 80) % 8 === 0);
  const r = w > 40 ? 16 : 10;
  return p.shape(0, 0, w, h, '#4a24a8', inStar(w / 2, h / 2 + 1, r + 2)).shape(0, 0, w, h, '#ffd98a', inStar(w / 2, h / 2, r)).shape(0, 0, w, h, '#fff3cf', inStar(w / 2, h / 2, r * 0.5));
}
