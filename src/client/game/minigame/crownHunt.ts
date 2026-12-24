/** CƯỚP NGÔI as this page sees it. */
import type { ArenaGame, Seat } from '../../../engine/index.ts';
import { Arena } from '../../../engine/minigames/arena.ts';
import { dazed, rests, safe } from '../../../engine/minigames/court.ts';
import type { Slider, Turn } from '../../../engine/minigames/grid.ts';
import { Scramble, SETTLED } from './scramble.ts';

/** Who seems to have the crown on, since which beat, and how everybody is. */
export interface Reign {
  wearer: Seat | null;
  since: number;
  /** Nobody can take it yet. */
  safe: boolean;
  /** For how many beats it has been on this head. */
  beats: number;
  dazed: readonly boolean[];
}

export class CrownHunt extends Scramble<'cuopNgoi'> {
  constructor(game: ArenaGame<'cuopNgoi'>, bots: readonly boolean[], you: Seat | null, report: (turn: Turn) => boolean) {
    super(game, new Arena(game, bots), you, report);
  }

  /** You cannot move while you see stars, and with the crown on you have to catch your breath now and then. */
  protected override free(beat: number): number {
    let free = beat;
    for (let board; free < this.arena.beats; free++) {
      board = this.arena.at(free);
      if (!dazed(board, this.you!, free) && !rests(board, this.you!, free)) break;
    }
    return free;
  }

  /**
   * Whoever wears the crown gets slower and slower on the last tile before a rest, and comes to a stop when the rest is
   * over. For everyone else it would look like a bad line if they stopped dead.
   */
  protected override step(seat: Seat): { from: Slider; to: Slider; part: number } {
    const n = Math.floor(this.beat);
    const resting = rests(this.arena.at(n), seat, n);
    if (!resting && !rests(this.arena.at(n + 1), seat, n + 1)) return super.step(seat);
    const first = resting ? n - 1 : n;
    const beats = this.beat - first; // from 0 to 2
    return { from: this.arena.at(first).sliders[seat]!, to: this.arena.at(first + 1).sliders[seat]!, part: beats - beats ** 2 / 4 };
  }

  get reign(): Reign {
    const { before, after, part } = this.moment;
    const [board, beat] = part >= SETTLED ? [after, Math.floor(this.beat) + 1] : [before, Math.floor(this.beat)];
    const { wearer, since, sliders } = board;
    return { wearer, since, safe: safe(board, beat), beats: beat - since, dazed: sliders.map((_, seat) => dazed(board, seat, beat)) };
  }
}
