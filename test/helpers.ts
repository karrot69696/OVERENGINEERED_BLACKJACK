import { expect } from 'vitest';
import {
  faceKey,
  freshDeck,
  Match,
  newMatchState,
  type Answer,
  type Ask,
  type Face,
  type Mode,
  type Rank,
  type Rules,
  type Seat,
  type SkillId,
  type Suit,
  type TableAnswer,
  type TableEvent,
} from '../src/engine/index.ts';

const LETTERS: Record<string, Rank> = { A: 1, T: 10, J: 11, Q: 12, K: 13 };

/** 'AS TH 7D' → faces. T is ten. */
export function cards(text: string): Face[] {
  return text
    .split(' ')
    .filter(Boolean)
    .map((c) => ({ rank: LETTERS[c[0]!] ?? (Number(c[0]) as Rank), suit: c[1] as Suit }));
}

export const show = (faces: readonly (Face | null)[]): string =>
  faces.map((f) => (f ? ('?A23456789TJQK'[f.rank] ?? '') + f.suit : '--')).join(' ');

export const KEY = [1, 2, 3, 4, 5, 6, 7, 8];

/**
 * A match whose cards are known. Seat 3 hosts, so play goes 0, 1, 2, 3.
 * The default skills never interrupt, so a rules test only sees turns. Chí Mạng's look at the deck
 * is over when this returns, unless the test wants to be there for it. Quyết Đấu only hides
 * behind something if the test says what.
 */
export function rig(options: {
  hands: [string, string, string, string];
  next?: string;
  bottom?: string;
  skills?: [SkillId, SkillId, SkillId, SkillId];
  disguise?: SkillId;
  host?: Seat;
  points?: number[];
  rules?: Partial<Rules>;
  stopAtLook?: boolean;
}): Match {
  const host = options.host ?? 3;
  const hands = options.hands.map(cards);
  const next = cards(options.next ?? '');
  const bottom = cards(options.bottom ?? '');
  const placed = new Set([...hands.flat(), ...next, ...bottom].map(faceKey));
  const deals: Face[] = [];
  for (let i = 0; i < 2; i++) for (let s = 1; s <= 4; s++) deals.push(hands[(host + s) % 4]![i]!);
  const rest = freshDeck().filter((f) => !placed.has(faceKey(f)));

  const state = newMatchState({ key: KEY, ...(options.rules && { rules: options.rules }) });
  state.deck = [...bottom, ...rest, ...next.reverse(), ...deals.reverse()];
  expect(new Set(state.deck.map(faceKey)).size).toBe(52);
  state.table.host = host;
  state.table.seats.forEach((seat, i) => {
    seat.skill = (options.skills ?? ['traHang', 'hackNao', 'traHang', 'traHang'])[i]!;
    seat.points = options.points?.[i] ?? 0;
  });
  // Whoever has nothing to choose from is not asked.
  const masked = (id: SkillId): boolean => id === 'liDon' && options.disguise !== undefined;
  state.offers = state.table.seats.map(({ skill: id }) => (masked(id) ? [id, options.disguise!] : [id]));
  const match = new Match(state);
  if (options.disguise && match.asks[0]?.kind === 'draft') for (const { seat } of match.asks) say(match, seat, { do: 'draft', skill: 'liDon' });
  const [ask] = match.asks;
  if (ask?.kind === 'look' && !options.stopAtLook) say(match, ask.seat, pass);
  return match;
}

export const askFor = (m: Match, seat: Seat): Ask => {
  const ask = m.asks.find((a) => a.seat === seat);
  if (!ask) throw new Error(`seat ${seat} was not asked. Waiting on: ${JSON.stringify(m.asks)}`);
  return ask;
};

export function say(m: Match, seat: Seat, answer: Answer): void {
  const ask = askFor(m, seat);
  if (!m.submit(ask.id, answer)) throw new Error(`illegal: ${JSON.stringify(answer)} for ${JSON.stringify(ask)}`);
}

export const hit: TableAnswer = { do: 'hit' };
export const stand: TableAnswer = { do: 'stand' };
export const pass: TableAnswer = { do: 'pass' };
export const battle = (seat: Seat): TableAnswer => ({ do: 'battle', seat });
export const pickCard = (card: number): TableAnswer => ({ do: 'pick', choice: { kind: 'card', card } });
export const pickSeat = (...seats: Seat[]): TableAnswer => ({ do: 'pick', choice: { kind: 'seats', seats } });
/** Giao Kèo for somebody else, with Quỷ Nhập. */
export const pickContract = (card: number, plus = true): TableAnswer => ({ do: 'pick', choice: { kind: 'contract', card, plus } });
export const pickMode = (mode: Mode): TableAnswer => ({ do: 'pick', choice: { kind: 'mode', mode } });

/** Tiên Tri: these cards of the hand for those of the deck, by their number. `bottom`: which of the places sink, the very last card of the deck last. */
export const trade = (give: number[], take: number[], bottom: number[] = [], count = 3): TableAnswer => {
  const top = Array.from({ length: count }, (_, i) => i).filter((i) => !bottom.includes(i));
  return { do: 'pick', choice: { kind: 'exchange', give, take, top, bottom } };
};
/** Chiếm Hữu: these cards of one hand for those of the other. */
export const swap = (give: number[], take: number[]): TableAnswer => ({ do: 'pick', choice: { kind: 'swap', give, take } });
/** Khô Máu: whose hand gets the points, and whose hand loses them. */
export const tag = (plus: Seat | null, minus: Seat | null): TableAnswer => ({ do: 'pick', choice: { kind: 'tags', plus, minus } });

/** Your own skill, on your own turn: a card id, a list of seats, or a mode. */
export function skill(target: number | Seat[] | Mode): TableAnswer {
  if (Array.isArray(target)) return { do: 'skill', choice: { kind: 'seats', seats: target } };
  if (typeof target === 'string') return { do: 'skill', choice: { kind: 'mode', mode: target } };
  return { do: 'skill', choice: { kind: 'card', card: target } };
}

/** Xoá Sổ: look at the table, and erase this card. */
export function erase(m: Match, seat: Seat, card: number): void {
  say(m, seat, skill('erase'));
  say(m, seat, pickCard(card));
}
/** Giao Kèo: these two show these cards, and then the contract goes on a card. */
export const stick = (card: number, plus = true, contract = 0): TableAnswer => ({ do: 'stick', contract, card, plus });
export function deal(m: Match, seat: Seat, shown: readonly (readonly [Seat, string])[], on?: number, plus = true): void {
  const cards = shown.map(([who, text]) => [who, cardId(m, who, text)] as const);
  say(m, seat, skill(shown.map(([who]) => who)));
  for (const [who, card] of cards) say(m, who, pickCard(card));
  if (on !== undefined) say(m, seat, stick(on, plus));
}

export const hand = (m: Match, seat: Seat): string => show(m.table.seats[seat]!.hand.map((c) => c.face));
export const points = (m: Match): number[] => m.table.seats.map((s) => s.points);
/** Points gained so far, up to the end of the round. The next round's deal may pay out again. */
export function gains(m: Match): number[] {
  const total = [0, 0, 0, 0];
  for (const e of events(m)) {
    if (e.t === 'roundEnded') break;
    if (e.t === 'pointsGained') total[e.seat]! += e.amount;
  }
  return total;
}
export const cardId = (m: Match, seat: Seat, text: string): number => {
  const [want] = cards(text);
  const found = m.table.seats[seat]!.hand.find((c) => c.face && faceKey(c.face) === faceKey(want!));
  if (!found) throw new Error(`seat ${seat} does not hold ${text}: ${hand(m, seat)}`);
  return found.id;
};
export const events = (m: Match): TableEvent[] => m.takeOutput().map((o) => o.event);
export const kinds = (m: Match): string[] => events(m).map((e) => e.t);
