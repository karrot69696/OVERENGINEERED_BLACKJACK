/** Where everything goes, in art pixels. Works for any size from 640 by 360 up. */
import type { Seat } from '../../engine/index.ts';
import { CARD } from './art/cards.ts';
import type { Spot } from './cardView.ts';
import type { Point } from './fx.ts';
import { FRAME } from './seatView.ts';
import { clamp } from './spring.ts';

export const MIN = { w: 640, h: 360 } as const;

/** Seen from your chair: the next player sits on your right, as in Sanguosha. Two players face each other. */
export type Place = 'me' | 'right' | 'top' | 'left';
const PLACES: Record<number, readonly Place[]> = { 2: ['me', 'top'], 4: ['me', 'right', 'top', 'left'] };
export const placeOf = (seat: Seat, you: Seat | null, count: number): Place => PLACES[count]![(seat - (you ?? 0) + count) % count]!;

export interface Bounds {
  w: number;
  h: number;
  /** Room taken by a notch on either side. */
  left: number;
  right: number;
}

/**
 * Screen pixels per art pixel. Whole numbers are sharpest, but on a small or
 * low-density screen that would waste space, so halves and quarters are allowed.
 */
export function pickScale(deviceW: number, deviceH: number): number {
  const fit = Math.min(deviceW / MIN.w, deviceH / MIN.h);
  const step = fit >= 4 ? 1 : fit >= 1.5 ? 0.5 : 0.25;
  return Math.max(0.5, Math.floor(fit / step) * step);
}

export function seatSpot(place: Place, b: Bounds): Point {
  const edge = FRAME.w / 2 + 8;
  const middle = clamp(b.h * 0.42, 130, b.h - 210); // leaves room for the turn tag above it and above your own seat
  switch (place) {
    case 'me':
      return { x: b.w - b.right - edge, y: b.h - FRAME.h / 2 - 20 };
    case 'right':
      return { x: b.w - b.right - edge, y: middle };
    case 'left':
      return { x: b.left + edge, y: middle };
    case 'top':
      return { x: b.w / 2 - 66, y: FRAME.h / 2 + 15 }; // a host's crown reaches the edge of the screen
  }
}

/**
 * The tip of the arrow on the "whose turn" tag. It hangs above a player, or below the one at the top.
 * `x` is their middle and `shift` moves the words aside where they would leave the screen.
 */
export function turnSpot(place: Place, width: number, b: Bounds): { x: number; y: number; below: boolean; shift: number } {
  const { x, y } = seatSpot(place, b);
  const below = place === 'top';
  const middle = clamp(x, b.left + 4 + width / 2, b.w - b.right - 4 - width / 2);
  return { x, y: below ? y + FRAME.h / 2 + 20 : y - FRAME.h / 2 - 13, below, shift: middle - x };
}

/** Where a new host is shown to the table: `zoom` keeps the picture's pixels whole, `reach` is how far down it goes. */
export function throneSpot(b: Bounds, pixel: number): Point & { zoom: number; reach: number } {
  const zoom = Math.max(1, Math.round(clamp((b.h * 0.5) / FRAME.h, 1.7, 2.6) * pixel) / pixel);
  return { x: b.w / 2, y: b.h * 0.37, zoom, reach: (FRAME.h / 2 + 8) * zoom };
}

/** Where Án Tử waits next to her player, with her feet at `y`: behind their cards, or behind the panel with your skill. Her blade is on the side of the table. */
export function waitSpot(place: Place, b: Bounds): Point & { way: 1 | -1 } {
  const { x, y } = seatSpot(place, b);
  const way = place === 'left' ? -1 : 1;
  return { x: x - way * 80, y: { me: y - FRAME.h / 2 + 16, right: y, left: y, top: y + 40 }[place], way };
}

/** Where she stops to look at somebody: on a small ring in the middle, on their side of it. */
export function lookSpot(place: Place, b: Bounds): Point & { way: 1 | -1 } {
  const { x, y } = arena(b);
  const [dx, dy, way] = ({ me: [0, 96, 1], right: [100, 68, 1], top: [0, 40, -1], left: [-100, 68, -1] } as const)[place];
  return { x: x + dx, y: y + dy, way };
}

/** Where Chí Mạng's maid stands, with her feet at `y`: in the middle, beside the cards at the top, and above the question. */
export const maidSpot = (b: Bounds): Point => ({ x: b.w / 2 + 30, y: Math.min(b.h - 164, arena(b).y + 62) });

/** Where Quyết Đấu's gunslinger stands when she shoots at a lost hand, which hangs before her to the right. */
export const volleySpot = (b: Bounds): Point => ({ x: b.w / 2 - 150, y: arena(b).y + 78 });

export function volleyCards(count: number, b: Bounds): Spot[] {
  const { x, y } = volleySpot(b);
  const gap = count > 1 ? Math.min(26, 104 / (count - 1)) : 0;
  return Array.from({ length: count }, (_, i) => {
    const off = i - (count - 1) / 2;
    return { x: x + 236 + gap * off, y: y - 54 + Math.abs(off) * 3, angle: off * 0.12, size: 'small', lift: 14, scale: 1.5 };
  });
}

/** Where she waits next to her player, in the same place as Án Tử would. She looks at the table. */
export function guardSpot(place: Place, b: Bounds): Point & { way: 1 | -1 } {
  const { x, y } = waitSpot(place, b);
  return { x, y, way: place === 'left' || place === 'top' ? 1 : -1 };
}

/** Đoạt Mệnh's girl waits there too, but your right neighbour's cards would hide her face, and those may be what you are choosing from. */
export function thiefSpot(place: Place, b: Bounds): Point & { way: 1 | -1 } {
  const { x, y, way } = guardSpot(place, b);
  return { x: place === 'me' ? x - 36 : x, y, way };
}

/**
 * Where Đoạt Mệnh's girl stands to throw her string at a card: across the table from it, with room for the string, and above your
 * own cards. It goes from one place to another, and she keeps out of its way.
 */
export function throwSpot(from: Place, to: Place, card: Point, b: Bounds): Point & { way: 1 | -1 } {
  const y = arena(b).y + 88;
  if (from === 'right') return { x: b.w * 0.386, y, way: 1 };
  if (from === 'left') return { x: b.w * 0.621, y, way: -1 };
  const way = to === 'left' || (from === 'me' && to === 'top') ? -1 : 1;
  const x = card.x - way * (from === 'me' ? 171 : 130);
  return { x: clamp(x, b.left + 60, b.w - b.right - 60), y, way };
}

/** Where she stands with a card that somebody has just hit, as high up as the maid would, and where it hangs: below the cards at the top, and away from those at the sides. */
export function tieSpot(way: 1 | -1, b: Bounds): { stand: Point & { way: 1 | -1 }; card: Point } {
  const { y } = maidSpot(b);
  const x = b.w / 2 + (way > 0 ? 62 : -14);
  return { stand: { x: x - way * 150, y, way }, card: { x, y: y - 50 } };
}

/**
 * Where Giả Kim Thuật's chemist stands for a whole turn: across the table from her player's cards, with room above her for the orb. In your
 * own turn she stands above the question, and to the left, because whoever stops a card stands in the middle.
 * `lesson`: nobody sits on either side, and the coach talks where she would stand.
 */
export function blastSpot(place: Place, b: Bounds, lesson: boolean): Point & { way: 1 | -1 } {
  const y = arena(b).y + 88;
  switch (place) {
    case 'me':
      return { ...(lesson ? { x: b.w * 0.72, way: -1 } : { x: Math.max(b.left + 180, b.w * 0.245), way: 1 }), y: Math.min(b.h - 164, y) };
    case 'right':
      return { x: Math.max(b.w / 2 + 84, b.w * 0.597), y, way: 1 };
    case 'left':
      return { x: b.w * 0.66, y, way: -1 };
    case 'top':
      return { x: b.w * 0.69, y, way: -1 }; // the sign of the turn and the waiting line are in the middle
  }
}

/**
 * Where Tố Giác's girl stands with somebody's portrait: across the table from it, and above the question, where the owner put her. `held` is a card that
 * Chí Mạng's or Đoạt Mệnh's girl holds up in the middle meanwhile, and on which side of them there is room for her.
 */
export function cuffSpot(place: Place, held: 'left' | 'right' | null, b: Bounds): Point & { way: 1 | -1 } {
  const y = Math.min(b.h - 164, arena(b).y + 88);
  const way = place === 'left' || (place === 'top' && held !== 'left') ? -1 : 1;
  if (held === 'left') return { x: b.w / 2 - (way > 0 ? 126 : 72), y, way };
  if (held === 'right') return { x: b.w / 2 + (way > 0 ? 122 : 170), y, way };
  return { x: b.w * { me: 0.553, right: 0.563, top: 0.656, left: 0.435 }[place], y, way };
}

/**
 * Where Tiên Tri's girl stands, whoever her player is: where the owner put her, but high enough that your panel does not hide her boots. The circle over her
 * head needs the room up to the top.
 */
export const seerSpot = (b: Bounds): Point => ({ x: b.w * 0.697, y: Math.min(b.h * 0.745, b.h - 100) });

/** The cards that she has laid on the table lie next to her, between the player at the top and the question. */
export function visionSpots(count: number, b: Bounds): Spot[] {
  const y = Math.min(arena(b).y, b.h - 207);
  return Array.from({ length: count }, (_, i) => ({ x: b.w * 0.406 + (i - (count - 1) / 2) * 84, y, size: 'big', lift: 16, scale: 1.08 }));
}

/** While somebody sorts them there are two rows: what goes on top of the deck, and below it what goes to the bottom. There is just enough room above the question. */
export function rowSpots(zone: 'top' | 'bottom', count: number, b: Bounds): Spot[] {
  const low = Math.min(arena(b).y + 48, b.h - 197);
  return Array.from({ length: count }, (_, i) => ({ x: b.w * 0.406 + (i - (count - 1) / 2) * 72, y: zone === 'top' ? low - 94 : low, size: 'big', lift: 8 }));
}

/** Chiếm Hữu: the crush's hand, held up in the middle for as long as somebody swaps cards with it. */
export function courtSpots(count: number, b: Bounds): Spot[] {
  const gap = count > 1 ? Math.min(76, (b.w - 260) / (count - 1)) : 0;
  const y = Math.min(arena(b).y, b.h - 207);
  return Array.from({ length: count }, (_, i) => ({ x: b.w / 2 + (i - (count - 1) / 2) * gap, y, size: 'big', lift: 16 }));
}

/** Where the gunslinger stands in the second battle: between the two hands. */
export const duelSpot = (b: Bounds): Point => ({ x: b.w / 2, y: arena(b).y + 88 });

export const deckSpot = (b: Bounds): Point => ({ x: b.w - b.right - 26, y: 34 });

/** Your hand: big, slightly fanned, along the bottom. */
export const handZone = (b: Bounds): { x: number; w: number; y: number } => {
  const x = b.left + 52;
  return { x, w: b.w - b.right - 186 - x, y: b.h - CARD.big.h / 2 - 5 };
};

export function mySpots(count: number, b: Bounds): Spot[] {
  const zone = handZone(b);
  const gap = count > 1 ? Math.min(CARD.big.w + 3, (zone.w - CARD.big.w) / (count - 1)) : 0;
  const start = zone.x + (zone.w - gap * (count - 1)) / 2;
  return Array.from({ length: count }, (_, i) => {
    const off = i - (count - 1) / 2;
    return { x: start + gap * i, y: zone.y + off * off * 0.9, angle: off * 0.028, size: 'big' };
  });
}

/** Someone else's hand: small cards growing from their portrait towards the middle. */
export function theirSpots(place: Exclude<Place, 'me'>, count: number, open: boolean, b: Bounds): Spot[] {
  const seat = seatSpot(place, b);
  const room = place === 'top' ? b.w / 2 - 130 - b.right : clamp(b.w * 0.24, 120, 240);
  const gap = count > 1 ? Math.min(open ? 30 : 19, (room - CARD.small.w) / (count - 1)) : 0;
  const reach = FRAME.w / 2 + CARD.small.w / 2 + 8;
  const from = place === 'right' ? seat.x - reach - gap * (count - 1) : seat.x + reach;
  return Array.from({ length: count }, (_, i) => {
    const off = i - (count - 1) / 2;
    return { x: from + gap * i, y: seat.y + 6 + Math.abs(off) * 0.8, angle: off * 0.03, size: 'small' };
  });
}

/** Two hands face to face in the middle of the table. */
export function battleSpots(side: -1 | 1, count: number, b: Bounds): Spot[] {
  const room = Math.min(210, b.w / 2 - 100);
  const gap = count > 1 ? Math.min(44, (room - CARD.big.w) / (count - 1)) : 0;
  const middle = b.w / 2 + side * (34 + room / 2);
  return Array.from({ length: count }, (_, i) => {
    const off = i - (count - 1) / 2;
    return { x: middle + gap * off, y: arena(b).y + 10 + Math.abs(off) * 1.5, angle: off * 0.035, size: 'big', lift: 12 };
  });
}

export const battleTitle = (side: -1 | 1, b: Bounds): Point => ({
  x: b.w / 2 + side * (34 + Math.min(210, b.w / 2 - 100) / 2),
  y: arena(b).y - 66,
});

/** The middle of the table, where things worth watching happen. */
export const arena = (b: Bounds): Point => ({ x: b.w / 2, y: clamp(b.h * 0.46, 150, 230) });

export function showSpots(count: number, b: Bounds): Spot[] {
  const { x, y } = arena(b);
  return Array.from({ length: count }, (_, i) => ({ x: x + (i - (count - 1) / 2) * 84, y, size: 'big', lift: 16, scale: 1.08 }));
}

/** Cards everyone put in the middle: a row while somebody chooses one, then a pile beside the one they took. */
export function poolSpots(count: number, piled: boolean, b: Bounds): Spot[] {
  const { x, y } = arena(b);
  return Array.from({ length: count }, (_, i) => {
    const off = i - (count - 1) / 2;
    return piled
      ? { x: x + 96 + i * 2, y: y + 8 - i * 2, angle: off * 0.1, size: 'small', lift: 4 }
      : { x: x + off * 46, y: y + Math.abs(off) * 2, angle: off * 0.06, size: 'small', lift: 8, scale: 1.2 };
  });
}
