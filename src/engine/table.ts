/**
 * The table: everything a player could see, plus the events that change it.
 *
 * The server and every client run the same `applyEvent`. The server's table has
 * every face filled in. A client's table has `face: null` for cards that player
 * has not seen. State only ever changes through an event, so a client that has
 * played the events is in the right state without being sent a second copy.
 */
import type { Face, Rank } from './cards.ts';
import type { Minigame, MinigameId } from './minigames/index.ts';

export type Seat = number;

/** Every skill that can be dealt. */
export const SKILL_IDS = ['traHang', 'hackNao', 'latKeo', 'quayXe', 'beLai', 'gatGio', 'choVay', 'daoLua', 'batBai', 'liDon', 'anhEm'] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export interface TableCard {
  /** Minted when the card leaves the deck, so an id never hints at the face. */
  id: number;
  /** null when this viewer has never seen the card. */
  face: Face | null;
  /** What skills added to the card, or took off it. Everyone sees this, even on a card lying face-down. */
  bonus: number;
  faceUp: boolean;
}

export type SeatStatus =
  | 'waiting' // turn has not come yet
  | 'acting'
  | 'stood'
  | 'out'; // dealt a blackjack: already paid, not battled this round

/** The skill somebody pretends to have. */
export interface Disguise {
  skill: SkillId;
  uses: number;
}

export interface TableSeat {
  skill: SkillId;
  uses: number;
  /**
   * Set while the player hides behind another skill. Only the server and the
   * player know: on everyone else's table `skill` and `uses` are the false ones.
   */
  disguise: Disguise | null;
  hand: TableCard[];
  points: number;
  status: SeatStatus;
  battled: boolean;
  /** Only half of this hand counts in battle: Quyết Đấu is back for another try. */
  halved: boolean;
  /** Everyone can see that a snapshot exists. Only its owner gets the ranks. */
  snapshot: { ranks: Rank[] | null } | null;
  /** Who took this player's last loan. The next one has to go to somebody else. */
  lentTo: Seat | null;
}

/** 'draft' is while everyone picks a skill. Until that is over, the skills on the table are those of the last round. */
export type Phase = 'draft' | 'deal' | 'players' | 'host' | 'ended';

export interface Table {
  round: number;
  host: Seat;
  phase: Phase;
  turn: Seat | null;
  deckCount: number;
  seats: TableSeat[];
  /** Lừa Đảo's cards in the middle of the table, and who gets to pick one. */
  pool: { by: Seat; cards: TableCard[] } | null;
  /** Vũ Hội: what everybody is playing instead of cards right now. */
  minigame: Minigame | null;
  winner: Seat | null;
}

/** 'extra' cards are handed out by a skill. Only a hit can be answered by one. */
export type DrawReason = 'deal' | 'extra' | 'hit' | 'rewind';
export type DeckEnd = 'top' | 'bottom';
export type RevealReason = 'blackjack' | 'fiveCards' | 'battle' | 'skill';
/** The hands that pay on the spot. */
export type BonusHand = 'blackjack' | 'fiveCards';
export type PointReason = 'battle' | 'tie' | BonusHand | 'hostBlackjack' | 'minigame';

interface CardRef {
  seat: Seat;
  cardId: number;
  face: Face | null;
}

/** A card whose worth changed, with what it carries now. */
interface Changed {
  seat: Seat;
  cardId: number;
  bonus: number;
}

export type TableEvent =
  // Round flow
  /** `draft` says whether everyone picks a skill now. Otherwise they keep the one they have. */
  | { t: 'roundStarted'; round: number; host: Seat; draft: boolean }
  /** What everyone has for this round, all at once. */
  | { t: 'skillsDealt'; skills: SkillId[]; uses: number[]; disguises: (Disguise | null)[] }
  | { t: 'dealtBlackjack'; seat: Seat }
  /** Everyone has two cards, and a blackjack among them has been paid. */
  | { t: 'handsDealt' }
  | { t: 'playStarted' }
  | { t: 'turnStarted'; seat: Seat; role: 'player' | 'host' }
  /** The host goes on after somebody else's turn in between. Not a new turn. */
  | { t: 'turnResumed'; seat: Seat }
  | { t: 'stood'; seat: Seat }
  | { t: 'battleStarted'; host: Seat; foe: Seat }
  | {
      t: 'battleResolved';
      host: Seat;
      foe: Seat;
      hostValue: number;
      foeValue: number;
      /** What the foe's cards add up to, when only half of it counts. */
      halfOf: number | null;
      winner: Seat | null;
    }
  | { t: 'pointsGained'; seat: Seat; amount: number; points: number; reason: PointReason }
  /** A good hand made with a skill, by somebody who has had their share of those this round. Only they are told. */
  | { t: 'bonusRefused'; seat: Seat; hand: BonusHand }
  | { t: 'roundEnded'; reason: 'battles' | 'hostBlackjack'; overtime: boolean }
  | { t: 'matchEnded'; winner: Seat }
  // Cards
  /** `from` is null for a card that was dug out of the deck. */
  | { t: 'cardDrawn'; seat: Seat; cardId: number; face: Face | null; reason: DrawReason; from: DeckEnd | null }
  | { t: 'cardReturned'; seat: Seat; cardId: number; to: DeckEnd; reason: 'skill' | 'rewind' | 'rematch' }
  | { t: 'cardMoved'; from: Seat; to: Seat; cardId: number; face: Face | null }
  | { t: 'cardsSwapped'; a: CardRef; b: CardRef }
  | { t: 'cardsRevealed'; cards: CardRef[]; reason: RevealReason }
  | { t: 'cardsHidden'; cardIds: number[] }
  | { t: 'cardBoosted'; seat: Seat; cardId: number; amount: number; bonus: number }
  | { t: 'pointsLent'; from: Changed; to: Changed; amount: number }
  /** Face-down into the middle. Whoever asked for them, `by`, sees them all. */
  | { t: 'cardsPooled'; by: Seat; cards: CardRef[] }
  | { t: 'poolTaken'; seat: Seat; cardId: number; face: Face }
  /** The rest is shuffled and goes back out. The cards get new ids, so nobody can follow one. */
  | { t: 'poolDealt'; cards: (CardRef & { bonus: number })[] }
  // Skills
  | { t: 'skillUsed'; seat: Seat; skill: SkillId; uses: number; seats: Seat[]; mode: Mode | null }
  /** Tố Giác: the skill just paid for does nothing. */
  | { t: 'skillCancelled'; seat: Seat; skill: SkillId; by: Seat }
  /** A disguise is over. `was` is what everyone else had believed. */
  | { t: 'unmasked'; seat: Seat; skill: SkillId; uses: number; was: SkillId }
  /** Beaten by the host, and back for another battle in which only half of the hand counts. */
  | { t: 'rematch'; seat: Seat }
  | { t: 'usesGained'; seat: Seat; amount: number; uses: number }
  /** The round stops here, and everyone plays. */
  | ({ t: 'minigameStarted' } & Minigame)
  /** Seat by seat: how far they got, and the points they are about to be given for it. */
  | { t: 'minigameEnded'; game: MinigameId; scores: number[]; rewards: number[] }
  | { t: 'snapshotTaken'; seat: Seat; ranks: Rank[] | null }
  | { t: 'cardPeeked'; viewer: Seat; seat: Seat; cardId: number; face: Face | null }
  /** A null among the faces is a card that somebody in disguise only pretends to see. */
  | { t: 'deckPeeked'; viewer: Seat; faces: (Face | null)[] | null }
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
    pool: null,
    minigame: null,
    winner: null,
    seats: Array.from({ length: seatCount }, () => ({
      skill: 'traHang' as SkillId,
      uses: 0,
      disguise: null,
      hand: [],
      points: 0,
      status: 'waiting' as SeatStatus,
      battled: false,
      halved: false,
      snapshot: null,
      lentTo: null,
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

function take(cards: TableCard[], cardId: number): TableCard {
  const i = cards.findIndex((c) => c.id === cardId);
  if (i < 0) throw new Error(`card ${cardId} is not where it should be`);
  return cards.splice(i, 1)[0]!;
}

/** A card that changes hands goes face-down: only its new owner looks at it. */
function lay(cards: TableCard[], card: TableCard, face: Face | null, faceUp = false): void {
  card.faceUp = faceUp;
  card.face = face ?? card.face;
  cards.push(card);
}

export function applyEvent(table: Table, e: TableEvent): void {
  const hand = (seat: Seat): TableCard[] => table.seats[seat]!.hand;
  const worth = ({ cardId, bonus }: Changed): void => {
    const found = findCard(table, cardId);
    if (found) found.card.bonus = bonus;
  };
  switch (e.t) {
    case 'roundStarted':
      table.round = e.round;
      table.host = e.host;
      table.phase = e.draft ? 'draft' : 'deal';
      table.turn = null;
      table.deckCount = 52;
      table.pool = null;
      table.minigame = null;
      for (const s of table.seats) {
        s.uses = 0;
        s.disguise = null;
        s.hand = [];
        s.status = 'waiting';
        s.battled = false;
        s.halved = false;
        s.snapshot = null;
        s.lentTo = null;
      }
      break;
    case 'skillsDealt':
      table.phase = 'deal';
      table.seats.forEach((s, i) => Object.assign(s, { skill: e.skills[i]!, uses: e.uses[i]!, disguise: e.disguises[i]! }));
      break;
    case 'dealtBlackjack':
      table.seats[e.seat]!.status = 'out';
      break;
    case 'playStarted':
      table.phase = 'players';
      break;
    case 'turnStarted':
    case 'turnResumed':
      // A turn can come in the middle of the host's, who then waits like everyone else.
      for (const s of table.seats) if (s.status === 'acting') s.status = 'waiting';
      table.phase = e.seat === table.host ? 'host' : 'players';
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
      take(hand(e.seat), e.cardId);
      table.deckCount++;
      break;
    case 'cardMoved':
      lay(hand(e.to), take(hand(e.from), e.cardId), e.face);
      break;
    case 'cardsSwapped': {
      const a = take(hand(e.a.seat), e.a.cardId);
      const b = take(hand(e.b.seat), e.b.cardId);
      lay(hand(e.b.seat), a, e.a.face);
      lay(hand(e.a.seat), b, e.b.face);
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
    case 'cardBoosted':
      worth(e);
      break;
    case 'pointsLent':
      worth(e.from);
      worth(e.to);
      table.seats[e.from.seat]!.lentTo = e.to.seat;
      break;
    case 'cardsPooled': {
      const cards: TableCard[] = [];
      for (const { seat, cardId, face } of e.cards) lay(cards, take(hand(seat), cardId), face);
      table.pool = { by: e.by, cards };
      break;
    }
    case 'poolTaken':
      lay(hand(e.seat), take(table.pool!.cards, e.cardId), e.face, true);
      break;
    case 'poolDealt':
      table.pool = null;
      for (const { seat, cardId, face, bonus } of e.cards) hand(seat).push({ id: cardId, face, bonus, faceUp: false });
      break;
    case 'skillUsed':
    case 'usesGained':
      table.seats[e.seat]!.uses = e.uses;
      break;
    case 'snapshotTaken':
      table.seats[e.seat]!.snapshot = { ranks: e.ranks };
      break;
    case 'unmasked':
      Object.assign(table.seats[e.seat]!, { skill: e.skill, uses: e.uses, disguise: null, snapshot: null });
      break;
    case 'rematch':
      Object.assign(table.seats[e.seat]!, { status: 'waiting', battled: false, halved: true });
      break;
    case 'cardPeeked': {
      const found = findCard(table, e.cardId);
      if (found && e.face) found.card.face = e.face;
      break;
    }
    case 'minigameStarted':
      table.minigame = { game: e.game, seed: e.seed, playMs: e.playMs };
      break;
    case 'minigameEnded':
      table.minigame = null;
      break;
    case 'handsDealt':
    case 'battleStarted':
    case 'bonusRefused':
    case 'deckPeeked':
    case 'skillCancelled':
    case 'thinking':
      break;
    default:
      e satisfies never; // a new event must say here what it does, even if that is nothing
  }
}
