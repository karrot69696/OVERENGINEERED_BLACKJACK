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
  /** Leading with this many after a round wins the match. */
  winPoints: number;
  battle: number;
  tie: number;
  blackjack: number;
  hostBlackjack: number;
  fiveCards: number;
  /** How often a blackjack, and how often five cards, pay a player in one round when a skill had a part in it. */
  helpedBonuses: number;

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
  /** A disguise's prompts close by themselves after a random time between these two. */
  decoyMs: readonly [number, number];
  /** Before a minigame, and the minigame itself. */
  countdownMs: number;
  minigameMs: number;

  /** For trying things out: who is dealt Vũ Hội every round, and which game it starts. The published game never sets this. */
  rigged: { seat: Seat; game: MinigameId | null } | 'never' | null;
}

export const DEFAULT_RULES: Rules = {
  winPoints: 15,
  battle: 2,
  tie: 1,
  blackjack: 3,
  hostBlackjack: 9,
  fiveCards: 5,
  helpedBonuses: 1,

  shuffleSkills: true,
  skillChoices: 2,
  uses: { traHang: 3, hackNao: 2, latKeo: 3, quayXe: 3, beLai: 3, gatGio: 3, choVay: 3, daoLua: 3, batBai: 3, liDon: 1, anhEm: 1 },
  restock: { player: 1, host: 3 },
  foresight: 3,
  loan: 3,
  minigamePoints: [3, 2, 1],

  draftMs: 40_000,
  actionMs: 60_000,
  pickMs: 40_000,
  reactMs: 16_000,
  lookMs: 10_000,
  dropMs: 16_000,
  poolMs: 6_000,
  decoyMs: [3_000, 5_000],
  countdownMs: 3_000,
  minigameMs: 30_000,

  rigged: null,
};
