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
export const SKILL_IDS = [
  'traHang', 'hackNao', 'latKeo', 'quayXe', 'beLai', 'gatGio', 'choVay', 'daoLua', 'batBai', 'liDon', 'anhEm',
  'chiemHuu', 'quyNhap', 'xoaSo', 'bienHinh', 'khoMau', 'chemDau', 'suyLuan', 'tienTri',
] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export interface TableCard {
  /** Minted when the card leaves the deck, so an id never hints at the face. */
  id: number;
  /** null when this viewer has never seen the card. */
  face: Face | null;
  /** What skills added to the card, or took off it. Everyone sees this, even on a card lying face-down. */
  bonus: number;
  faceUp: boolean;
  /** Xoá Sổ and Biến Hình, see `Played`. Everyone sees these too. What is erased stays where it is, see `#reachable`. */
  zero?: true;
  fake?: true;
  /** Duyên, from Tiên Tri: whoever lets go of it gets another card of its kind. It stays on until the card is back in the deck. */
  fate?: true;
  /** Giao Kèo: who has put a contract on it, once for each. When the card goes back into the deck, its last holder pays every one of them. */
  deals?: Seat[];
  /** Lừa Đảo: it came back for the card its owner put in last time, so they have to put in another one next time. */
  pooled?: true;
}

export type SeatStatus =
  | 'waiting' // turn has not come yet
  | 'acting'
  | 'stood'; // or dealt a hand that is paid at once and leaves nothing to do in a turn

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
  /**
   * Xì bành, two real aces, from the moment it turns up until the round is over. It beats everything but another one, no skill can aim at it, and nothing
   * changes it any more. The engine sees to that, see `#reachable`.
   */
  invincible: boolean;
  /** Only half of this hand counts in battle: Quyết Đấu is back for another try. */
  halved: boolean;
  /** Everyone can see that a snapshot exists. Only its owner gets the ranks. */
  snapshot: { ranks: Rank[] | null } | null;
  /** Who took this player's last loan. The next one has to go to somebody else. */
  lentTo: Seat | null;
  /** Giao Kèo: the points of every contract they have yet to put on a card. Whatever is left when their turn is over is gone. */
  contracts: number[];
  /** Suy Luận found this player's skill out: nothing it does by itself happens any more. */
  spoiled: boolean;
  /** Quỷ Nhập: who gets to decide for this player, and how many times: at the start of their turn or when their skill can answer something. */
  talisman: { by: Seat; count: number } | null;
  /** Chiếm Hữu: whose crush this is about. A secret until it `shows`. */
  crush: { seat: Seat; shown: boolean } | null;
  /** They have been in a battle or a duel this round. */
  met: boolean;
  /** Suy Luận: everyone this player has accused already. */
  accused: Seat[];
  /** Tố Giác cancelled a skill of theirs, and their portrait shows it: until they use one again, or until the turn is over. */
  wrecked: boolean;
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
  /** Khô Máu: what will be added to these hands, or taken off, when the next battle or duel is counted. */
  tags: Tag[];
  /** Chí Mạng: a card that somebody has just hit and does not get yet, because `by` may still send it elsewhere. It counts as theirs. */
  parry: { by: Seat; cardId: number } | null;
  /** Đoạt Mệnh: the same, on a string, because `by` may still swap for it. There is never one of each. */
  tied: { by: Seat; cardId: number } | null;
  /** Án Tử: whose scythe is waiting for the host's first battle. */
  scythe: Seat | null;
  /** Quyết Đấu's gunslinger stands next to this player, until the battle or duel that she has come for is decided. */
  gun: Seat | null;
  /** Giả Kim Thuật's chemist stands on the table for this player, from the first time they use her in a turn until it is over. */
  chemist: Seat | null;
  /**
   * Tiên Tri's girl stands there for this player, from the moment they use her until their turn is over or somebody battles. `held`: so many cards of the
   * deck lie on the table next to her, while they make up their mind.
   */
  seer: { seat: Seat; held: number } | null;
  /** Vùng Ký Ức's girl, from the first time this player goes back in a turn, theirs or not, until it is over. She stands where Tiên Tri's does, so there is only one of them. */
  keeper: Seat | null;
  /** Tố Giác: whose portrait its girl has in her hands, because `by` may still cancel the skill they have just paid for. */
  cuffed: { seat: Seat; by: Seat } | null;
  /** What it has cut off, face-up in the middle. */
  severed: { by: Seat; cards: TableCard[] } | null;
  /** The host's first battle has begun, or somebody backed out of it. */
  fought: boolean;
  /** Vũ Hội: what everybody is playing instead of cards right now. */
  minigame: Minigame | null;
  winner: Seat | null;
}

/** 'extra' cards are handed out by a skill. Only a hit can be answered by one. */
/** 'fate' is a card that comes after one with Duyên. */
export type DrawReason = 'deal' | 'extra' | 'hit' | 'rewind' | 'fate';
export type DeckEnd = 'top' | 'bottom';
/** The hands that pay on the spot. */
export type BonusHand = 'twoAces' | 'blackjack' | 'fiveCards';
/** 'expose' is for good, where 'skill' cards usually turn back. The hands that pay come with this every time, also when they lie open already: it is how everyone hears why. */
export type RevealReason = BonusHand | 'battle' | 'skill' | 'expose';
export type PointReason = 'battle' | 'tie' | BonusHand | 'hostBlackjack' | 'hostTwoAces' | 'minigame' | 'party' | 'crush';
/** What becomes of a hand in a duel that somebody else is in: they only hear who won. */
export type Secret<T> = T | null;
/** Why points go from one player to another. */
export type DebtReason = 'duel' | 'fold' | 'steal' | 'contract';
/** What Suy Luận can say about somebody: over 21, not over 21, or in disguise. */
export type Guess = 'bust' | 'alive' | 'liar';
export type Deed = 'hit' | 'skill';
/** Points on a whole hand, whatever cards are in it. */
export interface Tag {
  seat: Seat;
  amount: number;
}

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

/**
 * A card of a hand after a trade that nobody else may follow. Whatever lies face-down has a new id, so nobody can tell which of them have moved. `was`: the
 * old one, which only the two who have traded are told.
 */
export interface TradedCard extends CardRef, Omit<TableCard, 'id' | 'face'> {
  was: Secret<number>;
}
export type TableEvent =
  // Round flow
  /** `draft` says whether everyone picks a skill now. Otherwise they keep the one they have. */
  | { t: 'roundStarted'; round: number; host: Seat; draft: boolean }
  /** What everyone has for this round, all at once. */
  | { t: 'skillsDealt'; skills: SkillId[]; uses: number[]; disguises: (Disguise | null)[] }
  /** Or a Xì bành. What it is comes with the cards, which turn up right after this. */
  | { t: 'dealtBlackjack'; seat: Seat }
  /** Everyone has two cards, and a good hand among them has been paid. */
  | { t: 'handsDealt' }
  | { t: 'playStarted' }
  | { t: 'turnStarted'; seat: Seat; role: 'player' | 'host' }
  /** The host goes on after somebody else's turn in between. Not a new turn. */
  | { t: 'turnResumed'; seat: Seat }
  /** `invincible`: not because they wanted to. A Xì bành ends the turn. */
  | { t: 'stood'; seat: Seat; invincible?: true }
  | { t: 'battleStarted'; host: Seat; foe: Seat }
  | {
      t: 'battleResolved';
      host: Seat;
      foe: Seat;
      hostValue: number;
      foeValue: number;
      /** What the foe's cards add up to, when only half of it counts. */
      halfOf: number | null;
      /** Whoever has too few points to count, see `flawOf`. */
      young: Seat[];
      /** What Áp Chế has put on the two. It is in the values already. */
      tags?: Tag[];
      /** Whoever has a Xì bành, which no value can beat. */
      invincible?: Seat[];
      winner: Seat | null;
    }
  | { t: 'pointsGained'; seat: Seat; amount: number; points: number; reason: PointReason }
  /** Gone, and nobody gets them. Never more than they have. */
  | { t: 'pointsLost'; seat: Seat; amount: number; points: number; reason: 'crush' }
  /** From one player to another, never more than they have. `left` and `points` are what the two have now. */
  | { t: 'pointsMoved'; from: Seat; to: Seat; amount: number; left: number; points: number; reason: DebtReason }
  /** A good hand made with a skill, by somebody who has had their share of those this round. Only they are told, unless it lies open anyway. */
  | { t: 'bonusRefused'; seat: Seat; hand: BonusHand }
  /**
   * `overtime`: several players lead with enough points, so another round decides. `left`: somebody has enough points, but so many rounds are still to come
   * until everyone has been the host equally often.
   */
  /** 'hostBlackjack': or a Xì bành that the host was dealt. */
  | { t: 'roundEnded'; reason: 'battles' | 'hostBlackjack'; overtime: boolean; left: number }
  | { t: 'matchEnded'; winner: Seat }
  // Cards
  /** `from` is null for a card that was dug out of the deck. */
  /** `by`: who made them, with Quỷ Nhập. */
  | { t: 'cardDrawn'; seat: Seat; cardId: number; face: Face | null; reason: DrawReason; from: DeckEnd | null; by?: Seat }
  | { t: 'cardReturned'; seat: Seat; cardId: number; to: DeckEnd; reason: 'skill' | 'stash' | 'blast' | 'trade' | 'rewind' | 'rematch' | 'rage' }
  /** `stolen` by whoever has it now. Otherwise somebody else sent it there. */
  | { t: 'cardMoved'; from: Seat; to: Seat; cardId: number; face: Face | null; stolen?: true }
  | { t: 'cardsSwapped'; a: CardRef; b: CardRef }
  /** Chiếm Hữu: cards of two hands have changed places, and this is all that the two have now. */
  | { t: 'handsTraded'; by: Seat; with: Seat; cards: TradedCard[] }
  | { t: 'cardsRevealed'; cards: CardRef[]; reason: RevealReason }
  | { t: 'cardsHidden'; cardIds: number[] }
  /** Giao Kèo: so many points lay between the two cards, and `seat` can put them on any card until their turn is over. */
  | { t: 'contractSigned'; seat: Seat; amount: number }
  /**
   * It is on a card of `seat` now, for more points or for fewer, and `by` is paid when that goes back into the deck. `contract` is its number among those they
   * held. `driver` has put it there for them, with Quỷ Nhập.
   */
  | { t: 'contractStuck'; by: Seat; contract: number; seat: Seat; cardId: number; amount: number; bonus: number; driver?: Seat }
  /** Somebody else was to put it on a card for `seat`, and has not. */
  | { t: 'contractLost'; seat: Seat; contract: number; amount: number }
  | { t: 'pointsLent'; from: Changed; to: Changed; amount: number }
  /** Face-down into the middle. Whoever asked for them, `by`, sees them all. */
  | { t: 'cardsPooled'; by: Seat; cards: CardRef[] }
  | { t: 'poolTaken'; seat: Seat; cardId: number; face: Face }
  /** The rest is shuffled and goes back out. The cards get new ids, so nobody can follow one. */
  | { t: 'poolDealt'; cards: (CardRef & Pick<TableCard, 'bonus' | 'fake' | 'fate' | 'deals' | 'pooled'>)[] }
  /** Biến Hình: this card is an ace out of nowhere from now on, and whatever it was or carried is gone. */
  | { t: 'cardTransformed'; seat: Seat; cardId: number; face: Face }
  | { t: 'cardFated'; seat: Seat; cardId: number }
  /** Xoá Sổ: it counts as 0 and stays in this hand until the round is over. `by` chose it. */
  | { t: 'cardVoided'; by: Seat; seat: Seat; cardId: number }
  | { t: 'fakeAdded'; seat: Seat; cardId: number; face: Face }
  /** Instead of going into the deck. `blast`: Giả Kim Thuật's chemist has hit it. */
  | { t: 'fakeBroken'; seat: Seat; cardId: number; blast?: true }
  // Chí Mạng and Đoạt Mệnh
  /**
   * `seat` may send this card elsewhere, so it stops in the middle of the table. In a disguise too, or its absence would tell.
   * `late`: it does not come straight from the deck, because somebody else has been asked about it first.
   */
  | { t: 'cardParried'; seat: Seat; cardId: number; late?: true }
  /** `seat` may swap for it. */
  | { t: 'cardTied'; seat: Seat; cardId: number; late?: true }
  /** They will not, or cannot any more. It goes on to whoever has it by now. */
  | { t: 'cardReleased'; seat: Seat; cardId: number }
  // Skills
  | { t: 'skillUsed'; seat: Seat; skill: SkillId; uses: number; seats: Seat[]; mode: Mode | null; by?: Seat }
  /** `by` may cancel what `seat` has just paid for, so Tố Giác's girl fetches their portrait. Before they are asked, whoever answers for them. */
  | { t: 'seatCuffed'; seat: Seat; by: Seat }
  /** They did not cancel it, and she gives it back. */
  | { t: 'seatFreed'; seat: Seat; by: Seat }
  /** Tố Giác: the skill just paid for does nothing. */
  | { t: 'skillCancelled'; seat: Seat; skill: SkillId; by: Seat }
  /** A disguise is over. `was` is what everyone else had believed. */
  | { t: 'unmasked'; seat: Seat; skill: SkillId; uses: number; was: SkillId }
  /** Quyết Đấu's gunslinger comes to her player's side, because they are about to compare their cards with somebody. */
  | { t: 'gunDrawn'; seat: Seat }
  /** She shoots the card they are getting rid of. It goes back into the deck right after this. */
  | { t: 'cardShot'; seat: Seat; cardId: number }
  /** She shoots a lost hand to pieces, and that goes back into the deck as well. Not what is erased. */
  | { t: 'handShot'; seat: Seat }
  /** Beaten by the host, and back for another battle in which only half of the hand counts. */
  | { t: 'rematch'; seat: Seat }
  | { t: 'usesGained'; seat: Seat; amount: number; uses: number }
  // Vùng Ký Ức
  | { t: 'snapshotTaken'; seat: Seat; ranks: Rank[] | null }
  /** Its girl turns back time for `seat`. All cards of the hand go into the deck after this, except for what is erased. */
  | { t: 'timeTurned'; seat: Seat }
  /** Her clock stops, and the cards of the saved hand come out of the deck. */
  | { t: 'timeStopped'; seat: Seat }
  /** They are all there. */
  | { t: 'timeResumed'; seat: Seat }
  // Chiếm Hữu
  /** Only the player learns whom. */
  | { t: 'crushPicked'; seat: Seat; target: Seat | null }
  | { t: 'crushShown'; seat: Seat; target: Seat }
  // Quỷ Nhập
  | { t: 'talismanSet'; seat: Seat; by: Seat; count: number }
  /** One talisman is gone, and this is what it makes them do. Nothing, if nobody decided in time. */
  | { t: 'possessed'; seat: Seat; by: Seat; deed: Deed | null }
  /** They were made to use a skill, and that did nothing and cost nothing. Nobody is told why. */
  | { t: 'skillFizzled'; seat: Seat; by: Seat; skill: SkillId }
  // Khô Máu
  | { t: 'duelAnswered'; seat: Seat; by: Seat; accepted: boolean }
  /** Whoever the host wanted to battle for twice the points backed out. */
  | { t: 'battleFolded'; host: Seat; foe: Seat }
  /** Who put what on whose hand, right before the two are compared. */
  | { t: 'handsTagged'; by: Seat; tags: Tag[] }
  /** The two show each other their cards, and nobody else. */
  | { t: 'duelStarted'; by: Seat; foe: Seat; cards: CardRef[] }
  | { t: 'duelResolved'; by: Seat; foe: Seat; byValue: Secret<number>; foeValue: Secret<number>; young: Seat[]; tags?: Tag[]; invincible?: Seat[]; winner: Seat | null }
  // Án Tử
  | { t: 'scytheRaised'; seat: Seat }
  /** She passes everyone in `checked`, and then swings at whoever has a card in `cuts`. */
  | { t: 'scytheSwung'; by: Seat; checked: Seat[]; cuts: { seat: Seat; cardId: number; face: Face }[] }
  | { t: 'severedTaken'; seat: Seat; cardId: number }
  /** Nobody wants the rest: under the deck. What is fake just goes away. */
  | { t: 'severedBuried'; cards: { cardId: number; fake: boolean }[] }
  // Suy Luận
  | { t: 'accused'; seat: Seat; target: Seat; guess: Guess; right: boolean }
  /** A skill was found out before it could be used. */
  | { t: 'usesLost'; seat: Seat }
  /**
   * Tiên Tri: how many cards of the hand changed places with the top of the deck. `top` is what lies there now, and only they are told which cards. `sunk`: so
   * many of the cards that lay there are at the bottom now.
   */
  | { t: 'deckTraded'; seat: Seat; count: number; top: (Face | null)[]; sunk: number }
  /** The round stops here, and everyone plays. */
  | ({ t: 'minigameStarted' } & Minigame)
  /** Seat by seat: how far they got, and the points they are about to be given for it. */
  | { t: 'minigameEnded'; game: MinigameId; scores: number[]; rewards: number[] }
  | { t: 'cardPeeked'; viewer: Seat; seat: Seat; cardId: number; face: Face | null }
  /** A whole hand, for one player. */
  | { t: 'handPeeked'; viewer: Seat; seat: Seat; cards: CardRef[] }
  /** Xoá Sổ: the cards of everybody else, for one player. */
  | { t: 'tablePeeked'; viewer: Seat; cards: CardRef[] }
  /**
   * A null among the faces is a card that somebody in disguise only pretends to see. `laid`: Tiên Tri's girl has put so many cards on the table, and they
   * lie there until `viewer` has traded.
   */
  | { t: 'deckPeeked'; viewer: Seat; faces: (Face | null)[] | null; laid?: number }
  // Pacing only: a bot is about to act
  | { t: 'thinking'; seat: Seat; ms: number };

/** Things to choose between that are neither cards nor players. Every one has a button. */
export type Mode = 'snapshot' | 'rewind' | 'raise' | 'light' | 'court' | 'erase' | 'accept' | 'fold' | DeckEnd | Deed | Guess | MinigameId;
export type EventOf<T extends TableEvent['t']> = Extract<TableEvent, { t: T }>;

export function emptyTable(seatCount: number): Table {
  return {
    round: 0,
    host: 0,
    phase: 'deal',
    turn: null,
    deckCount: 52,
    pool: null,
    tags: [],
    parry: null,
    tied: null,
    scythe: null,
    gun: null,
    chemist: null,
    seer: null,
    keeper: null,
    cuffed: null,
    severed: null,
    fought: false,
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
      invincible: false,
      halved: false,
      snapshot: null,
      lentTo: null,
      contracts: [],
      spoiled: false,
      talisman: null,
      crush: null,
      met: false,
      accused: [],
      wrecked: false,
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
  delete card.pooled; // that was about whoever had it
  cards.push(card);
}

export function applyEvent(table: Table, e: TableEvent): void {
  const hand = (seat: Seat): TableCard[] => table.seats[seat]!.hand;
  const worth = ({ cardId, bonus }: Changed): void => {
    const found = findCard(table, cardId);
    if (found) found.card.bonus = bonus;
  };
  const mend = (): void => table.seats.forEach((s) => (s.wrecked = false));
  const meet = (...seats: Seat[]): void => seats.forEach((seat) => (table.seats[seat]!.met = true));
  /** Somebody has seen these cards. Nobody else hears of it. */
  const learn = (cards: readonly CardRef[]): void => {
    for (const { cardId, face } of cards) {
      const found = findCard(table, cardId);
      if (found && face) found.card.face = face;
    }
  };
  /** Whoever stands to the right of the middle leaves. */
  const dismiss = (): void => void (table.seer = table.keeper = null);
  /** Whoever was choosing from the cards that Tiên Tri's girl has laid out is done. */
  const sweep = (): void => {
    if (table.seer) table.seer.held = 0;
  };
  switch (e.t) {
    case 'roundStarted':
      table.round = e.round;
      table.host = e.host;
      table.phase = e.draft ? 'draft' : 'deal';
      table.turn = null;
      table.deckCount = 52;
      table.pool = null;
      table.tags = [];
      table.parry = null;
      table.tied = null;
      table.scythe = null;
      table.gun = null;
      table.chemist = null;
      dismiss();
      table.cuffed = null;
      table.severed = null;
      table.fought = false;
      table.minigame = null;
      mend();
      for (const s of table.seats) {
        s.uses = 0;
        s.disguise = null;
        s.hand = [];
        s.status = 'waiting';
        s.battled = false;
        s.invincible = false;
        s.halved = false;
        s.snapshot = null;
        s.lentTo = null;
        s.contracts = [];
        s.spoiled = false;
        s.talisman = null;
        s.crush = null;
        s.met = false;
        s.accused = [];
      }
      break;
    case 'skillsDealt':
      table.phase = 'deal';
      table.seats.forEach((s, i) => Object.assign(s, { skill: e.skills[i]!, uses: e.uses[i]!, disguise: e.disguises[i]! }));
      break;
    case 'dealtBlackjack':
      table.seats[e.seat]!.status = 'stood';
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
      table.chemist = null;
      dismiss();
      mend();
      table.seats[e.seat]!.status = 'acting';
      break;
    case 'stood':
      Object.assign(table.seats[e.seat]!, { status: 'stood', contracts: [] });
      if (table.chemist === e.seat) table.chemist = null;
      dismiss();
      mend();
      break;
    case 'battleResolved':
      table.seats[e.foe]!.battled = true;
      table.tags = [];
      if (table.gun === e.foe) table.gun = null;
      break;
    case 'duelResolved':
      table.tags = [];
      break;
    case 'handsTagged':
      table.tags = e.tags;
      break;
    case 'pointsGained':
    case 'pointsLost':
      table.seats[e.seat]!.points = e.points;
      break;
    case 'roundEnded':
      table.phase = 'ended';
      table.turn = null;
      table.chemist = null;
      for (const s of table.seats) s.contracts = [];
      dismiss();
      mend();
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
      if (e.reason === 'trade') sweep();
      break;
    case 'cardMoved':
      lay(hand(e.to), take(hand(e.from), e.cardId), e.face);
      if (table.parry?.cardId === e.cardId) table.parry = null;
      break;
    case 'cardParried':
      table.parry = { by: e.seat, cardId: e.cardId };
      break;
    case 'cardTied':
      table.tied = { by: e.seat, cardId: e.cardId };
      break;
    case 'cardReleased':
      table.parry = null;
      table.tied = null;
      break;
    case 'cardsSwapped': {
      const a = take(hand(e.a.seat), e.a.cardId);
      const b = take(hand(e.b.seat), e.b.cardId);
      lay(hand(e.b.seat), a, e.a.face);
      lay(hand(e.a.seat), b, e.b.face);
      if (table.tied?.cardId === e.b.cardId) table.tied = null;
      break;
    }
    case 'handsTraded':
      for (const seat of [e.by, e.with]) {
        table.seats[seat]!.hand = e.cards.filter((c) => c.seat === seat).map(({ seat: _, was: __, cardId, ...card }) => ({ id: cardId, ...card }));
      }
      break;
    case 'cardsRevealed':
      for (const { cardId, face } of e.cards) {
        const found = findCard(table, cardId);
        if (!found) continue;
        found.card.face = face;
        found.card.faceUp = true;
      }
      if (e.reason === 'twoAces') {
        const { seat } = e.cards[0]!;
        const s = table.seats[seat]!;
        Object.assign(s, { invincible: true, talisman: null });
        if (s.status === 'waiting' && seat !== table.host) s.status = 'stood'; // there is nothing left for them to do in a turn
      }
      break;
    case 'cardsHidden':
      for (const id of e.cardIds) {
        const found = findCard(table, id);
        if (found) found.card.faceUp = false;
      }
      break;
    case 'contractSigned':
      table.seats[e.seat]!.contracts.push(e.amount);
      break;
    case 'contractLost':
      table.seats[e.seat]!.contracts.splice(e.contract, 1);
      break;
    case 'contractStuck': {
      table.seats[e.by]!.contracts.splice(e.contract, 1);
      worth(e);
      const found = findCard(table, e.cardId);
      if (found) found.card.deals = [...(found.card.deals ?? []), e.by];
      break;
    }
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
      for (const { seat, cardId, face, bonus, fake, fate, deals, pooled } of e.cards) {
        for (const card of hand(seat)) delete card.pooled;
        hand(seat).push({ id: cardId, face, bonus, faceUp: false, ...(fake && { fake }), ...(fate && { fate }), ...(deals && { deals }), ...(pooled && { pooled }) });
      }
      break;
    case 'cardVoided': {
      const found = findCard(table, e.cardId);
      if (found) found.card.zero = true;
      break;
    }
    case 'cardFated': {
      const found = findCard(table, e.cardId);
      if (found) found.card.fate = true;
      break;
    }
    case 'fakeAdded':
      hand(e.seat).push({ id: e.cardId, face: e.face, bonus: 0, faceUp: false, fake: true });
      break;
    case 'cardTransformed': {
      const found = findCard(table, e.cardId);
      if (!found) break;
      Object.assign(found.card, { face: e.face, bonus: 0, fake: true });
      delete found.card.fate;
      delete found.card.deals;
      break;
    }
    case 'fakeBroken':
      take(hand(e.seat), e.cardId);
      sweep();
      break;
    case 'skillUsed':
      Object.assign(table.seats[e.seat]!, { uses: e.uses, wrecked: false });
      if (e.skill === 'traHang') table.chemist = e.seat;
      if (e.skill === 'tienTri') [table.seer, table.keeper] = [{ seat: e.seat, held: 0 }, null];
      if (e.skill === 'quayXe' && e.mode === 'rewind') [table.seer, table.keeper] = [null, e.seat];
      break;
    case 'seatCuffed':
      table.cuffed = { seat: e.seat, by: e.by };
      break;
    case 'seatFreed':
      table.cuffed = null;
      break;
    case 'skillCancelled':
      table.cuffed = null;
      table.seats[e.seat]!.wrecked = true;
      break;
    case 'usesGained':
      table.seats[e.seat]!.uses = e.uses;
      break;
    case 'usesLost':
      Object.assign(table.seats[e.seat]!, { uses: 0, spoiled: true });
      break;
    case 'pointsMoved':
      table.seats[e.from]!.points = e.left;
      table.seats[e.to]!.points = e.points;
      break;
    case 'crushPicked':
      table.seats[e.seat]!.crush = e.target === null ? null : { seat: e.target, shown: false };
      break;
    case 'crushShown':
      table.seats[e.seat]!.crush = { seat: e.target, shown: true };
      break;
    case 'talismanSet':
      table.seats[e.seat]!.talisman = { by: e.by, count: e.count };
      break;
    case 'possessed': {
      const seat = table.seats[e.seat]!;
      seat.talisman = seat.talisman && seat.talisman.count > 1 ? { by: e.by, count: seat.talisman.count - 1 } : null;
      break;
    }
    case 'battleStarted':
      table.fought = true;
      meet(e.host, e.foe);
      dismiss();
      mend(); // for a host, their turn as everyone else knows it is over
      break;
    case 'battleFolded':
      table.fought = true;
      dismiss();
      mend();
      table.seats[e.foe]!.battled = true;
      break;
    case 'duelStarted':
      meet(e.by, e.foe);
      learn(e.cards);
      dismiss();
      break;
    case 'scytheRaised':
      table.scythe = e.seat;
      break;
    case 'scytheSwung': {
      const cards: TableCard[] = [];
      for (const { seat, cardId, face } of e.cuts) lay(cards, take(hand(seat), cardId), face, true);
      table.scythe = null;
      table.severed = cards.length > 0 ? { by: e.by, cards } : null;
      break;
    }
    case 'severedTaken':
      lay(hand(e.seat), take(table.severed!.cards, e.cardId), null);
      break;
    case 'severedBuried':
      table.severed = null;
      table.deckCount += e.cards.filter((c) => !c.fake).length;
      break;
    case 'accused':
      table.seats[e.seat]!.accused.push(e.target);
      break;
    case 'snapshotTaken':
      table.seats[e.seat]!.snapshot = { ranks: e.ranks };
      break;
    case 'unmasked':
      Object.assign(table.seats[e.seat]!, { skill: e.skill, uses: e.uses, disguise: null, snapshot: null });
      break;
    case 'gunDrawn':
      table.gun = e.seat;
      break;
    case 'rematch':
      Object.assign(table.seats[e.seat]!, { status: 'waiting', battled: false, halved: true });
      table.gun = e.seat;
      break;
    case 'cardPeeked':
      learn([e]);
      break;
    case 'handPeeked':
    case 'tablePeeked':
      learn(e.cards);
      break;
    case 'minigameStarted':
      table.minigame = { game: e.game, seed: e.seed, playMs: e.playMs };
      break;
    case 'minigameEnded':
      table.minigame = null;
      break;
    case 'deckPeeked':
      if (e.laid !== undefined) table.seer = { seat: e.viewer, held: e.laid };
      break;
    case 'deckTraded':
      sweep();
      break;
    case 'handsDealt':
    case 'skillFizzled':
    case 'duelAnswered':
    case 'bonusRefused':
    case 'cardShot':
    case 'handShot':
    case 'timeTurned':
    case 'timeStopped':
    case 'timeResumed':
    case 'thinking':
      break;
    default:
      e satisfies never; // a new event must say here what it does, even if that is nothing
  }
}
