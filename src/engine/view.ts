/** What each viewer is allowed to know. Nothing else may send table data to a client. */
import { faceKey, type Face } from './cards.ts';
import type { MatchState } from './match.ts';
import type { Disguise, Seat, SkillId, Table, TableEvent } from './table.ts';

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
      return e.seat === viewer ? e : { ...e, uses: fromOutside(table.seats[e.seat]!).uses };
    case 'usesGained':
      return e.seat === viewer ? e : { ...e, uses: fromOutside(table.seats[e.seat]!).uses };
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
    case 'crushPicked': // the table sees that somebody has made up their mind, and no more
      return e.seat === viewer ? e : { ...e, target: null };
    case 'deckTraded':
      return e.seat === viewer ? e : { ...e, top: e.top.map(() => null) };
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
    case 'cardParried':
    case 'cardTied':
    case 'cardReleased':
    case 'cardsHidden':
    case 'cardBoosted':
    case 'pointsLent':
    case 'seatCuffed': // that somebody is being asked shows on their clock as well
    case 'seatFreed':
    case 'skillCancelled':
    case 'unmasked':
    case 'gunDrawn':
    case 'cardShot':
    case 'handShot':
    case 'rematch':
    case 'timeTurned':
    case 'timeStopped':
    case 'timeResumed':
    case 'cardVoided': // which card, but not what is on it
    case 'cardFated':
    case 'handsTagged':
    case 'fakeAdded':
    case 'fakeBroken':
    case 'pointsMoved':
    case 'crushShown':
    case 'talismanSet':
    case 'possessed':
    case 'duelAnswered':
    case 'battleFolded':
    case 'duelStarted':
    case 'duelResolved':
    case 'scytheRaised':
    case 'scytheSwung':
    case 'severedTaken':
    case 'severedBuried':
    case 'accused':
    case 'usesLost':
    case 'minigameStarted':
    case 'minigameEnded':
    case 'thinking':
      return e;
  }
}

/** Three cards that Chí Mạng has seen, and three that Giấu Bài can put on them. */
const DEPTH = 6;

/** The top of the deck as far as this player knows it, the next card first. For somebody who may have forgotten. */
export function foreseen({ deck, foreseenBy, rules, table }: MatchState, seat: Seat): (Face | null)[] {
  // Nobody hears which places somebody else's Tiên Tri has changed, so from then on this would say too much.
  if (table.seats.some((s, other) => other !== seat && s.skill === 'tienTri' && s.uses < rules.uses.tienTri)) return [];
  const top = deck.slice(-DEPTH).reverse().map((face) => (foreseenBy[faceKey(face)]?.includes(seat) ? face : null));
  return top.slice(0, top.findLastIndex((face) => face !== null) + 1);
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
    if (!seat.crush?.shown) seat.crush = null;
  });
  return table;
}
