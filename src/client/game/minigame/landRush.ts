/** CƯỚP ĐẤT as this page sees it. */
import type { ArenaGame, Seat } from '../../../engine/index.ts';
import { Arena } from '../../../engine/minigames/arena.ts';
import type { Turn } from '../../../engine/minigames/grid.ts';
import { Scramble, SETTLED } from './scramble.ts';

/** The part of a beat after which a tile is yours. Nobody else has a say in where you are. */
const YOURS = 0.35;

export class LandRush extends Scramble<'sotDat'> {
  constructor(game: ArenaGame<'sotDat'>, bots: readonly boolean[], you: Seat | null, report: (turn: Turn) => boolean) {
    super(game, new Arena(game, bots), you, report);
  }

  /** Whose each tile seems to be right now. */
  get owners(): (Seat | null)[] {
    const { before, after, part } = this.moment;
    return before.owners.map((owner, tile) => {
      const next = after.owners[tile]!;
      return part >= (next === this.you ? YOURS : SETTLED) ? next : owner;
    });
  }
}
