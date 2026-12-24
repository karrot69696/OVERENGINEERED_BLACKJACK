/** What each viewer is allowed to know. Nothing else may send table data to a client. */
import type { MatchState } from './match.ts';
import type { Disguise, SkillId, Table, TableEvent } from './table.ts';

interface Held {
  skill: SkillId;
  uses: number;
  disguise: Disguise | null;
}

/** What somebody else takes a player's skill for. */
const fromOutside = ({ skill, uses, disguise }: Held): Held => ({ ...(disguise ?? { skill, uses }), disguise: null });

/**
 * One event as one viewer may see it, or null if it is not for them at all.
 *
 * Every event type is listed, with no default case. Adding an event without
 * deciding who may see it is a compile error.
 */
export function redact(e: TableEvent, viewer: number, { knownBy, table }: MatchState): TableEvent | null {
  const mask = <T extends { cardId: number }>(ref: T): T =>
    knownBy[ref.cardId]?.includes(viewer) ? ref : { ...ref, face: null };

  switch (e.t) {
    case 'skillsDealt': {
      const held = e.skills.map((skill, seat) => {
        const real = { skill, uses: e.uses[seat]!, disguise: e.disguises[seat]! };
        return seat === viewer ? real : fromOutside(real);
      });
      return { ...e, skills: held.map((h) => h.skill), uses: held.map((h) => h.uses), disguises: held.map((h) => h.disguise) };
    }
    case 'skillUsed': // somebody in disguise saves a hand, and seems to have as many uses left as before
      return e.seat === viewer ? e : { ...e, uses: table.seats[e.seat]!.disguise?.uses ?? e.uses };
    case 'cardDrawn':
    case 'cardMoved':
      return mask(e);
    case 'cardsSwapped':
      return { ...e, a: mask(e.a), b: mask(e.b) };
    case 'cardsPooled':
    case 'poolDealt':
      return { ...e, cards: e.cards.map(mask) } as typeof e;
    case 'cardPeeked':
      return e.viewer === viewer ? e : null;
    case 'deckPeeked':
      return e.viewer === viewer ? e : { ...e, faces: null };
    case 'snapshotTaken':
      return e.seat === viewer ? e : { ...e, ranks: null };
    case 'bonusRefused': // or everyone would know what they are holding
      return e.seat === viewer ? e : null;

    case 'cardsRevealed': // face-up for the whole table
    case 'poolTaken':
    case 'roundStarted':
    case 'dealtBlackjack':
    case 'handsDealt':
    case 'playStarted':
    case 'turnStarted':
    case 'turnResumed':
    case 'stood':
    case 'battleStarted':
    case 'battleResolved':
    case 'pointsGained':
    case 'roundEnded':
    case 'matchEnded':
    case 'cardReturned':
    case 'cardsHidden':
    case 'cardBoosted':
    case 'pointsLent':
    case 'skillCancelled':
    case 'unmasked':
    case 'rematch':
    case 'usesGained':
    case 'minigameStarted':
    case 'minigameEnded':
    case 'thinking':
      return e;
  }
}

/** The whole table for one viewer. Sent on joining or reconnecting; events keep it current after that. */
export function viewOf(state: MatchState, viewer: number): Table {
  const table = structuredClone(state.table);
  for (const card of [...table.seats.flatMap((s) => s.hand), ...(table.pool?.cards ?? [])]) {
    if (!state.knownBy[card.id]?.includes(viewer)) card.face = null;
  }
  table.seats.forEach((seat, i) => {
    if (i === viewer) return;
    Object.assign(seat, fromOutside(seat));
    if (seat.snapshot) seat.snapshot.ranks = null;
  });
  return table;
}
