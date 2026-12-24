/**
 * The games that Mãi Là Anh Em can start, and who gets what for them.
 *
 * Everyone plays at the same moment, and the round waits in one single question to all of them. How a game is played is
 * up to its own files. This one only knows names and results.
 */

/** Everybody runs a course on their own, and whoever gets furthest is the best. */
export const RACE_IDS = ['chayNo', 'lachLuat'] as const;
export type RaceId = (typeof RACE_IDS)[number];

/** Everybody is on the same board, where one can take something from another. */
export const ARENA_IDS = ['sotDat', 'cuopNgoi'] as const;
export type ArenaId = (typeof ARENA_IDS)[number];

export const MINIGAME_IDS = [...RACE_IDS, ...ARENA_IDS] as const;
export type MinigameId = (typeof MINIGAME_IDS)[number];

interface Started<Id> {
  game: Id;
  /** Everything that chance decides comes out of this number, so it is the same for everyone. */
  seed: number;
  /** How long it goes on once the countdown is over. */
  playMs: number;
}
export type RaceGame = Started<RaceId>;
export type ArenaGame<Id extends ArenaId = ArenaId> = { [Each in Id]: Started<Each> }[Id];
/** A game that is being played, as the whole table knows it. */
export type Minigame = RaceGame | ArenaGame;

export const isRace = (minigame: Pick<Minigame, 'game'>): minigame is RaceGame => RACE_IDS.some((id) => id === minigame.game);

/** 1 is the best. Whoever is tied shares the better place, and the next one comes after all of them. */
export const placesOf = (scores: readonly number[]): number[] => scores.map((mine) => 1 + scores.filter((s) => s > mine).length);

/** What everyone gets. A score of 0 is worth nothing, or somebody who is not even there could come in second. */
export const rewardsOf = (scores: readonly number[], points: readonly number[]): number[] =>
  placesOf(scores).map((place, seat) => (scores[seat]! > 0 ? (points[place - 1] ?? 0) : 0));
