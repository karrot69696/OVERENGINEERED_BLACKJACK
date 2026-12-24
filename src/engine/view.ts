/** What each viewer is allowed to know. Nothing else may send table data to a client. */
import type { MatchState } from './match.ts';
import type { Table, TableEvent } from './table.ts';

/**
 * One event as one viewer may see it, or null if it is not for them at all.
 *
 * Every event type is listed, with no default case. Adding an event without
 * deciding who may see it is a compile error.
 */
export function redact(e: TableEvent, viewer: number, knownBy: MatchState['knownBy']): TableEvent | null {
  const mask = <T extends { cardId: number }>(ref: T): T =>
    knownBy[ref.cardId]?.includes(viewer) ? ref : { ...ref, face: null };

  switch (e.t) {
    case 'cardDrawn':
    case 'cardMoved':
      return mask(e);
    case 'cardsSwapped':
      return { ...e, a: mask(e.a), b: mask(e.b) };
    case 'cardPeeked':
      return e.viewer === viewer ? e : null;
    case 'deckPeeked':
      return e.viewer === viewer ? e : { ...e, faces: null };
    case 'snapshotTaken':
      return e.seat === viewer ? e : { ...e, ranks: null };

    case 'cardsRevealed': // face-up for the whole table
    case 'roundStarted':
    case 'dealtBlackjack':
    case 'playStarted':
    case 'turnStarted':
    case 'stood':
    case 'battleStarted':
    case 'battleResolved':
    case 'pointsGained':
    case 'roundEnded':
    case 'matchEnded':
    case 'cardReturned':
    case 'cardsHidden':
    case 'cardBoosted':
    case 'skillUsed':
    case 'usesGained':
    case 'thinking':
      return e;
  }
}

/** The whole table for one viewer. Sent on joining or reconnecting; events keep it current after that. */
export function viewOf(state: MatchState, viewer: number): Table {
  const table = structuredClone(state.table);
  table.seats.forEach((seat, i) => {
    for (const card of seat.hand) {
      if (!state.knownBy[card.id]?.includes(viewer)) card.face = null;
    }
    if (seat.snapshot && i !== viewer) seat.snapshot.ranks = null;
  });
  return table;
}
