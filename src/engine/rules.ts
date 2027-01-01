/**
 * Every number of the game in one place: points, uses and times.
 *
 * A match keeps the rules it started with, so a change here only reaches new
 * matches. The skill texts and the rules screen quote these numbers too.
 */
import type { MinigameId } from './minigames/index.ts';
import type { Seat, SkillId } from './table.ts';

export interface Rules {
  // ---- points
  /** Leading with this many wins the match, once everyone has been the host equally often. */
  winPoints: number;
  battle: number;
  tie: number;
  blackjack: number;
  hostBlackjack: number;
  /** Xì bành. The second is for a host who was dealt it, and nobody else ever gets that. */
  twoAces: number;
  hostTwoAces: number;
  fiveCards: number;
  /** How many good hands pay a player in one round when a skill had a part in them, all kinds together. */
  helpedBonuses: number;

  // ---- cards
  /** A hand with fewer points than this counts for nothing in a battle or duel, like one over 21. */
  least: { player: number; host: number };
  /** Nobody can hit with this many real cards in their hand. More than these never fit into 21. Skills can still add cards. */
  maxCards: number;

  // ---- skills
  /** New skills every round. Otherwise everyone keeps the one they picked in the first. */
  shuffleSkills: boolean;
  /** How many skills each player can pick from. */
  skillChoices: number;
  /** How often each skill can be used in a round. */
  uses: Record<SkillId, number>;
  /** Uses Giả Kim Thuật gets back at the start of a turn. */
  restock: { player: number; host: number };
  /** Cards Chí Mạng sees before the first turn. */
  foresight: number;
  /** Nút that Nợ Máu moves from one card to another. */
  loan: number;
  /** Giao Kèo: what the last holder of a card pays for every contract on it, when it goes back into the deck. */
  dues: number;
  /** Chiếm Hữu: what it costs you when your crush loses to the host. */
  heartbreak: number;
  /** Quỷ Nhập: so many talismans at once, and the uses it gets back for the first hit it forces in a turn, if that does not put them over 21. */
  talismans: number;
  goad: number;
  /** Khô Máu: what the loser of a duel pays, and what it costs to back out of one. */
  duelPoints: number;
  foldPoints: number;
  /** Khô Máu as the host: how many times over a battle counts. */
  stakes: number;
  /** Suy Luận: taken from somebody who is caught over 21. */
  stealPoints: number;
  /** Khô Máu: the points on its two tags, one plus and one minus. */
  pressure: number;
  /** Uses Đoạt Mệnh pays to steal a card in its own turn. */
  robbery: number;
  /** Uses Giấu Bài pays for somebody else's card, and Biến Hình for changing one that is there already. */
  stash: number;
  transformation: number;
  /** Uses Vùng Ký Ức gets back for going back outside its own turn, once a round. */
  echo: number;
  /** Vũ Hội: for whoever gives the party, whatever place they come in. */
  partyPoints: number;
  /** Cards Tiên Tri looks at, and how many of them can be taken. */
  visions: number;
  /** For the first, the second and the third in a minigame. Whoever is tied gets what the better place is worth. */
  minigamePoints: readonly number[];

  // ---- how long people get to answer
  // The room leader can stretch or shorten all of these together, except the last three.
  /** Picking a skill before the cards are dealt. */
  draftMs: number;
  actionMs: number;
  pickMs: number;
  reactMs: number;
  lookMs: number;
  /** Tố Giác: which of the three cards to drop. */
  dropMs: number;
  /** Lừa Đảo: which card to put in. */
  poolMs: number;
  /** Quỷ Nhập: what somebody has to do first. */
  possessMs: number;
  /** Every other question of the eight skills that came last. */
  answerMs: number;
  /** A disguise's prompts close by themselves after a random time between these two. */
  decoyMs: readonly [number, number];
  /** Before a minigame, and the minigame itself. */
  countdownMs: number;
  minigameMs: number;

  /** For trying things out: who is dealt Vũ Hội every round, and which game it starts. The published game never sets this. */
  rigged: { seat: Seat; game: MinigameId | null } | 'never' | null;
  /** The same for skills: what each seat gets every round without being asked. Whoever is not on the list picks as usual. */
  gifts: readonly (SkillId | null)[] | null;
}

export const DEFAULT_RULES: Rules = {
  winPoints: 15,
  battle: 2,
  tie: 1,
  blackjack: 3,
  hostBlackjack: 6,
  twoAces: 5,
  hostTwoAces: 7,
  fiveCards: 5,
  helpedBonuses: 1,

  least: { player: 16, host: 15 },
  maxCards: 11,

  shuffleSkills: true,
  skillChoices: 2,
  uses: {
    traHang: 3, hackNao: 2, latKeo: 3, quayXe: 3, beLai: 3, gatGio: 3, choVay: 3, daoLua: 3, batBai: 3, liDon: 1, anhEm: 1,
    chiemHuu: 2, quyNhap: 3, xoaSo: 1, bienHinh: 2, khoMau: 1, chemDau: 1, suyLuan: 3, tienTri: 2,
  },
  restock: { player: 1, host: 2 }, // so a host has five uses in all
  foresight: 3,
  loan: 3,
  dues: 1,
  heartbreak: 1,
  talismans: 2,
  goad: 1,
  duelPoints: 2,
  foldPoints: 1,
  stakes: 2,
  stealPoints: 1,
  pressure: 3,
  robbery: 2,
  stash: 2,
  transformation: 2,
  echo: 1,
  partyPoints: 1,
  visions: 3,
  minigamePoints: [3, 2, 1],

  draftMs: 40_000,
  actionMs: 60_000,
  pickMs: 40_000,
  reactMs: 16_000,
  lookMs: 10_000,
  dropMs: 16_000,
  poolMs: 6_000,
  possessMs: 5_000,
  answerMs: 16_000,
  decoyMs: [3_000, 5_000],
  countdownMs: 3_000,
  minigameMs: 30_000,

  rigged: null,
  gifts: null,
};

/** What a hand in this seat needs in a battle. */
export const leastOf = (table: { host: Seat }, seat: Seat, { least }: Rules = DEFAULT_RULES): number => least[seat === table.host ? 'host' : 'player'];
