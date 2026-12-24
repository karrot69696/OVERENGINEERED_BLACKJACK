/**
 * The table: everything a player could see, plus the events that change it.
 *
 * The server and every client run the same `applyEvent`. The server's table has
 * every face filled in. A client's table has `face: null` for cards that player
 * has not seen. State only ever changes through an event, so a client that has
 * played the events is in the right state without being sent a second copy.
 */
import type { Face, Rank } from './cards.ts';

export type Seat = number;

/** Every skill that can be dealt. */
export const SKILL_IDS = ['traHang', 'hackNao', 'latKeo', 'quayXe', 'beLai'] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export interface TableCard {
  /** Minted when the card leaves the deck, so an id never hints at the face. */
  id: number;
  /** null when this viewer has never seen the card. */
  face: Face | null;
  bonus: number;
  faceUp: boolean;
}

export type SeatStatus =
  | 'waiting' // turn has not come yet
  | 'acting'
  | 'stood'
  | 'out'; // dealt a blackjack: already paid, not battled this round

export interface TableSeat {
  skill: SkillId;
  uses: number;
  hand: TableCard[];
  points: number;
  status: SeatStatus;
  battled: boolean;
  /** Everyone can see that a snapshot exists. Only its owner gets the ranks. */
  snapshot: { ranks: Rank[] | null } | null;
}

export type Phase = 'deal' | 'players' | 'host' | 'ended';

export interface Table {
  round: number;
  host: Seat;
  phase: Phase;
  turn: Seat | null;
  deckCount: number;
  seats: TableSeat[];
  winner: Seat | null;
}

export type DrawReason = 'deal' | 'hit' | 'rewind';
export type RevealReason = 'blackjack' | 'fiveCards' | 'battle' | 'skill';
export type PointReason = 'battle' | 'tie' | 'blackjack' | 'fiveCards' | 'hostBlackjack';

interface CardRef {
  seat: Seat;
  cardId: number;
  face: Face | null;
}

export type TableEvent =
  // Round flow
  | { t: 'roundStarted'; round: number; host: Seat; skills: SkillId[]; uses: number[] }
  | { t: 'dealtBlackjack'; seat: Seat }
  | { t: 'playStarted' }
  | { t: 'turnStarted'; seat: Seat; role: 'player' | 'host' }
  | { t: 'stood'; seat: Seat }
  | { t: 'battleStarted'; host: Seat; foe: Seat }
  | {
      t: 'battleResolved';
      host: Seat;
      foe: Seat;
      hostValue: number;
      foeValue: number;
      winner: Seat | null;
    }
  | { t: 'pointsGained'; seat: Seat; amount: number; points: number; reason: PointReason }
  | { t: 'roundEnded'; reason: 'battles' | 'hostBlackjack'; overtime: boolean }
  | { t: 'matchEnded'; winner: Seat }
  // Cards
  | { t: 'cardDrawn'; seat: Seat; cardId: number; face: Face | null; reason: DrawReason }
  | { t: 'cardReturned'; seat: Seat; cardId: number; reason: 'skill' | 'rewind' }
  | { t: 'cardMoved'; from: Seat; to: Seat; cardId: number; face: Face | null }
  | { t: 'cardsSwapped'; a: CardRef; b: CardRef }
  | { t: 'cardsRevealed'; cards: CardRef[]; reason: RevealReason }
  | { t: 'cardsHidden'; cardIds: number[] }
  | { t: 'cardBoosted'; seat: Seat; cardId: number; amount: number; bonus: number }
  // Skills
  | { t: 'skillUsed'; seat: Seat; skill: SkillId; uses: number; seats: Seat[]; mode: Mode | null }
  | { t: 'usesGained'; seat: Seat; amount: number; uses: number }
  | { t: 'snapshotTaken'; seat: Seat; ranks: Rank[] | null }
  | { t: 'cardPeeked'; viewer: Seat; seat: Seat; cardId: number; face: Face | null }
  | { t: 'deckPeeked'; viewer: Seat; faces: Face[] | null }
  // Pacing only: a bot is about to act
  | { t: 'thinking'; seat: Seat; ms: number };

export type Mode = 'snapshot' | 'rewind';
export type EventOf<T extends TableEvent['t']> = Extract<TableEvent, { t: T }>;

export function emptyTable(seatCount: number): Table {
  return {
    round: 0,
    host: 0,
    phase: 'deal',
    turn: null,
    deckCount: 52,
    winner: null,
    seats: Array.from({ length: seatCount }, () => ({
      skill: 'traHang' as SkillId,
      uses: 0,
      hand: [],
      points: 0,
      status: 'waiting' as SeatStatus,
      battled: false,
      snapshot: null,
    })),
  };
}

export function findCard(table: Table, cardId: number): { seat: Seat; card: TableCard } | null {
  for (let seat = 0; seat < table.seats.length; seat++) {
    const card = table.seats[seat]!.hand.find((c) => c.id === cardId);
    if (card) return { seat, card };
  }
  return null;
}

function take(table: Table, seat: Seat, cardId: number): TableCard {
  const hand = table.seats[seat]!.hand;
  const i = hand.findIndex((c) => c.id === cardId);
  if (i < 0) throw new Error(`card ${cardId} is not in seat ${seat}'s hand`);
  return hand.splice(i, 1)[0]!;
}

/** A card that changes hands goes face-down: only its new owner looks at it. */
function give(table: Table, seat: Seat, card: TableCard, face: Face | null): void {
  card.faceUp = false;
  card.face = face ?? card.face;
  table.seats[seat]!.hand.push(card);
}

export function applyEvent(table: Table, e: TableEvent): void {
  switch (e.t) {
    case 'roundStarted':
      table.round = e.round;
      table.host = e.host;
      table.phase = 'deal';
      table.turn = null;
      table.deckCount = 52;
      table.seats.forEach((s, i) => {
        s.skill = e.skills[i]!;
        s.uses = e.uses[i]!;
        s.hand = [];
        s.status = 'waiting';
        s.battled = false;
        s.snapshot = null;
      });
      break;
    case 'dealtBlackjack':
      table.seats[e.seat]!.status = 'out';
      break;
    case 'playStarted':
      table.phase = 'players';
      break;
    case 'turnStarted':
      table.phase = e.role === 'host' ? 'host' : 'players';
      table.turn = e.seat;
      table.seats[e.seat]!.status = 'acting';
      break;
    case 'stood':
      table.seats[e.seat]!.status = 'stood';
      break;
    case 'battleResolved':
      table.seats[e.foe]!.battled = true;
      break;
    case 'pointsGained':
      table.seats[e.seat]!.points = e.points;
      break;
    case 'roundEnded':
      table.phase = 'ended';
      table.turn = null;
      break;
    case 'matchEnded':
      table.winner = e.winner;
      break;
    case 'cardDrawn':
      table.deckCount--;
      table.seats[e.seat]!.hand.push({ id: e.cardId, face: e.face, bonus: 0, faceUp: false });
      break;
    case 'cardReturned':
      take(table, e.seat, e.cardId);
      table.deckCount++;
      break;
    case 'cardMoved':
      give(table, e.to, take(table, e.from, e.cardId), e.face);
      break;
    case 'cardsSwapped': {
      const a = take(table, e.a.seat, e.a.cardId);
      const b = take(table, e.b.seat, e.b.cardId);
      give(table, e.b.seat, a, e.a.face);
      give(table, e.a.seat, b, e.b.face);
      break;
    }
    case 'cardsRevealed':
      for (const { cardId, face } of e.cards) {
        const found = findCard(table, cardId);
        if (!found) continue;
        found.card.face = face;
        found.card.faceUp = true;
      }
      break;
    case 'cardsHidden':
      for (const id of e.cardIds) {
        const found = findCard(table, id);
        if (found) found.card.faceUp = false;
      }
      break;
    case 'cardBoosted': {
      const found = findCard(table, e.cardId);
      if (found) found.card.bonus = e.bonus;
      break;
    }
    case 'skillUsed':
    case 'usesGained':
      table.seats[e.seat]!.uses = e.uses;
      break;
    case 'snapshotTaken':
      table.seats[e.seat]!.snapshot = { ranks: e.ranks };
      break;
    case 'cardPeeked': {
      const found = findCard(table, e.cardId);
      if (found && e.face) found.card.face = e.face;
      break;
    }
    case 'battleStarted':
    case 'deckPeeked':
    case 'thinking':
      break;
    default:
      e satisfies never; // a new event must say here what it does, even if that is nothing
  }
}
