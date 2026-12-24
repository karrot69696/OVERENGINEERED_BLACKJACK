/**
 * A board of tiles on which everybody moves at the same time, one tile in every beat. What that is good for is up to the
 * game: `land.ts` and `court.ts` have the rules.
 *
 * Nobody ever says where a cube is. The board follows from the turns that everybody makes and from nothing else, so the
 * server and every page work it out for themselves and come to the same result. A turn that arrives late is no trouble:
 * whatever happened since is worked out again.
 */
import type { Seat } from '../table.ts';
import { court, type Court } from './court.ts';
import { beatsIn, LATE, type Play, type Turn } from './grid.ts';
import type { ArenaGame, ArenaId } from './index.ts';
import { land, type Land } from './land.ts';

/** What the board of each game knows. */
export interface Boards {
  sotDat: Land;
  cuopNgoi: Court;
}
export const PLAYS: { [Id in ArenaId]: Play<Boards[Id]> } = { sotDat: land, cuopNgoi: court };

/** Whatever comes this many beats after the last moment at which it could still count is not worth doing any more. */
const TOO_LATE = 8;

const allBeats = ({ playMs }: { playMs: number }): number => Math.round(beatsIn(playMs));

export class Arena<Id extends ArenaId = ArenaId> {
  /** How many beats the whole game has. */
  readonly beats: number;
  readonly #seed: number;
  readonly #play: Play<Boards[Id]>;
  readonly #bots: readonly boolean[];
  readonly #turns: (readonly Turn[])[];
  /** The board after 0, 1, 2… beats, as far as anybody has asked for it. */
  readonly #past: Boards[Id][];

  constructor(game: ArenaGame<Id>, bots: readonly boolean[]) {
    this.beats = allBeats(game);
    this.#seed = game.seed;
    this.#play = PLAYS[game.game as Id];
    this.#bots = bots;
    this.#turns = bots.map(() => []);
    this.#past = [this.#play.start];
  }

  /** Every turn somebody has made so far, each one in a later beat than the one before. */
  steer(seat: Seat, turns: readonly Turn[]): void {
    const before = this.#turns[seat]!;
    this.#turns[seat] = turns.slice();
    let same = 0;
    while (before[same] && before[same]!.beat === turns[same]?.beat && before[same]!.dir === turns[same]!.dir) same++;
    const changed = Math.min(before[same]?.beat ?? Infinity, turns[same]?.beat ?? Infinity);
    this.#past.length = Math.min(this.#past.length, changed + 1);
  }

  /** The board after so many beats. */
  at(beat: number): Boards[Id] {
    const n = Math.max(0, Math.min(beat, this.beats));
    while (this.#past.length <= n) this.#past.push(this.#next());
    return this.#past[n]!;
  }

  /** How well everyone has done after so many beats. Somebody who never moved is not playing. */
  scores(beat: number): number[] {
    const board = this.at(beat);
    return board.sliders.map(({ dir }, seat) => (dir === null ? 0 : this.#play.score(board, seat)));
  }

  #next(): Boards[Id] {
    const beat = this.#past.length - 1;
    const wishes = this.#bots.map((bot, seat) => (bot ? this.#play.bot(this.#seed, seat, this.#past) : (this.#turns[seat]!.find((t) => t.beat === beat)?.dir ?? null)));
    return this.#play.next(this.#past[beat]!, beat, wishes, this.#seed);
  }
}

/**
 * From when on a turn counts that the server hears about so many milliseconds after the start. That is the beat it was made
 * for, unless the news took so long that everyone has seen something else since. null when it does not count at all.
 * `turns` are those the same player has made before.
 */
export function settleTurn(game: ArenaGame, turns: readonly Turn[], { beat, dir }: Turn, elapsed: number): Turn | null {
  const open = Math.ceil(beatsIn(elapsed)) - LATE;
  const from = Math.max(beat, open, (turns.at(-1)?.beat ?? -1) + 1);
  return beat < open - TOO_LATE || from >= allBeats(game) ? null : { beat: from, dir };
}

/** What everyone has when time is up, bots included. */
export function finalScores(game: ArenaGame, bots: readonly boolean[], turns: readonly (readonly Turn[])[]): number[] {
  const arena = new Arena(game, bots);
  turns.forEach((list, seat) => arena.steer(seat, list));
  return arena.scores(arena.beats);
}
