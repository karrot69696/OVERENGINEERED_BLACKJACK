/** CƯỚP ĐẤT: whoever slides onto a tile owns it, until somebody else does. */
import type { Seat } from '../table.ts';
import { COLUMNS, CORNERS, ROWS, slide, tileAt, type Board, type Play } from './grid.ts';
import { landlord } from './landlord.ts';

export interface Land extends Board {
  /** Whose each tile is, row by row. */
  owners: readonly (Seat | null)[];
}

export const land: Play<Land> = {
  /** The corner somebody starts in is theirs already. */
  start: {
    sliders: CORNERS,
    owners: Array.from({ length: COLUMNS * ROWS }, (_, tile) => {
      const seat = CORNERS.findIndex(({ x, y }) => tileAt(x, y) === tile);
      return seat < 0 ? null : seat;
    }),
  },

  next({ owners, sliders }, _beat, wishes) {
    const arrived = new Map<number, Seat | null>();
    const moved = sliders.map((slider, seat) => {
      const to = slide(slider, wishes[seat]!);
      const tile = tileAt(to.x, to.y);
      if (tile !== tileAt(slider.x, slider.y)) arrived.set(tile, arrived.has(tile) ? null : seat);
      return to;
    });
    const now = owners.slice();
    // When several arrive at the same moment nobody gets it, and the tile stays as it was.
    for (const [tile, seat] of arrived) if (seat !== null) now[tile] = seat;
    return { owners: now, sliders: moved };
  },

  score: ({ owners }, seat) => owners.filter((owner) => owner === seat).length,
  bot: landlord,
};
