/**
 * A board of tiles on which everybody moves at the same time, one tile in every beat. Whoever slides onto a tile owns it,
 * until somebody else does.
 *
 * Nobody ever says where a cube is. The board follows from the turns that everybody makes and from nothing else, so the
 * server and every page work it out for themselves and come to the same result. A turn that arrives late is no trouble:
 * whatever happened since is worked out again.
 */
import type { Seat } from '../table.ts';
import { beatsIn, beyond, COLUMNS, LATE, ROWS, tileAt, type Land, type Slider, type Turn } from './grid.ts';
import type { ArenaGame } from './index.ts';
import { rivalTurn } from './rival.ts';

/** Whatever comes this many beats after the last moment at which it could still count is not worth doing any more. */
const TOO_LATE = 8;

/** Everyone starts in a corner of their own, on a tile that is theirs already. */
const START: Land = (() => {
  const [right, bottom] = [COLUMNS - 1, ROWS - 1];
  const sliders = [[0, bottom], [right, bottom], [right, 0], [0, 0]].map(([x, y]) => ({ x: x!, y: y!, dir: null }));
  const owners = Array<Seat | null>(COLUMNS * ROWS).fill(null);
  sliders.forEach(({ x, y }, seat) => (owners[tileAt(x, y)] = seat));
  return { owners, sliders };
})();

const allBeats = ({ playMs }: ArenaGame): number => Math.round(beatsIn(playMs));

export class Arena {
  /** How many beats the whole game has. */
  readonly beats: number;
  readonly #game: ArenaGame;
  readonly #bots: readonly boolean[];
  readonly #turns: (readonly Turn[])[];
  /** The board after 0, 1, 2… beats, as far as anybody has asked for it. */
  readonly #past: Land[] = [START];

  constructor(game: ArenaGame, bots: readonly boolean[]) {
    this.beats = allBeats(game);
    this.#game = game;
    this.#bots = bots;
    this.#turns = bots.map(() => []);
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
  at(beat: number): Land {
    const n = Math.max(0, Math.min(beat, this.beats));
    while (this.#past.length <= n) this.#past.push(this.#next());
    return this.#past[n]!;
  }

  /** How many tiles everyone has after so many beats. Somebody who never moved is not playing. */
  tiles(beat: number): number[] {
    const { owners, sliders } = this.at(beat);
    return sliders.map(({ dir }, seat) => (dir === null ? 0 : owners.filter((owner) => owner === seat).length));
  }

  #next(): Land {
    const beat = this.#past.length - 1;
    const { owners, sliders } = this.#past[beat]!;
    const arrived = new Map<number, Seat | null>();
    const moved = sliders.map((slider, seat): Slider => {
      const wish = this.#bots[seat] ? rivalTurn(this.#game, seat, this.#past) : this.#turns[seat]!.find((t) => t.beat === beat)?.dir;
      const dir = wish && beyond(slider, wish) ? wish : slider.dir; // nobody turns into a wall
      const to = dir && beyond(slider, dir);
      if (!to) return { ...slider, dir };
      const tile = tileAt(to.x, to.y);
      arrived.set(tile, arrived.has(tile) ? null : seat);
      return { ...to, dir };
    });
    const now = owners.slice();
    // When several arrive at the same moment nobody gets it, and the tile stays as it was.
    for (const [tile, seat] of arrived) if (seat !== null) now[tile] = seat;
    return { owners: now, sliders: moved };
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
export function finalTiles(game: ArenaGame, bots: readonly boolean[], turns: readonly (readonly Turn[])[]): number[] {
  const arena = new Arena(game, bots);
  turns.forEach((list, seat) => arena.steer(seat, list));
  return arena.tiles(arena.beats);
}
