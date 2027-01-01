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
  /** Which card came back from Lừa Đảo is up to its owner to remember, or the mark would tell where it went in a swap. */
  const unmark = <T extends { seat: Seat; pooled?: true }>({ pooled, ...ref }: T) => (pooled && ref.seat === viewer ? { ...ref, pooled } : ref);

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
    case 'handsTraded': {
      const inside = e.by === viewer || e.with === viewer;
      return { ...e, cards: e.cards.map(mask).map(unmark).map((c) => (inside || c.was === c.cardId ? c : { ...c, was: null })) } as typeof e;
    }
    case 'poolDealt':
      return { ...e, cards: e.cards.map(mask).map(unmark) } as typeof e;
    case 'cardsPooled':
    case 'duelStarted':
      return { ...e, cards: e.cards.map(mask) } as typeof e;
    case 'duelResolved': // what they have stays between the two of them
      return e.by === viewer || e.foe === viewer ? e : { ...e, byValue: null, foeValue: null, young: [] };
    case 'cardPeeked':
    case 'handPeeked':
    case 'tablePeeked':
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
      return e.seat === viewer || table.seats[e.seat]!.hand.every((c) => c.faceUp) ? e : null;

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
    case 'pointsLost':
    case 'roundEnded':
    case 'matchEnded':
    case 'cardReturned':
    case 'cardParried':
    case 'cardTied':
    case 'cardReleased':
    case 'cardsHidden':
    case 'contractSigned': // the two cards that made it have just been shown to everyone
    case 'contractStuck':
    case 'contractLost':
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
    case 'cardTransformed':
    case 'fakeBroken':
    case 'pointsMoved':
    case 'crushShown':
    case 'talismanSet':
    case 'possessed':
    case 'skillFizzled': // nobody could miss that nothing came of it
    case 'duelAnswered':
    case 'battleFolded':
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
export function foreseen({ deck, foreseenBy, laidFor }: MatchState, seat: Seat): (Face | null)[] {
  const knows = (face: Face): boolean => foreseenBy[faceKey(face)]?.includes(seat) === true && laidFor[faceKey(face)]?.includes(seat) !== false;
  const top = deck.slice(-DEPTH).reverse().map((face) => (knows(face) ? face : null));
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
    for (const card of seat.hand) delete card.pooled;
    if (seat.snapshot) seat.snapshot.ranks = null;
    if (!seat.crush?.shown) seat.crush = null;
  });
  return table;
}
