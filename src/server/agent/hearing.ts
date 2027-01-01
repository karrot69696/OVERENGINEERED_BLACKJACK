/** Which AIs a person's words are for, and what gives an AI something to talk about. Without that, all of them would talk all the time. */
import type { Seat, TableEvent } from '../../engine/index.ts';

/** At most so many answer one line. */
const ANSWERS = 2;
/** So many deeds between players are remembered. With more of them, nearly everybody has dealt with everybody. */
export const DEEDS_KEPT = 4;

/** Whoever did something, and then everybody they did it to. */
export type Deed = Seat[];

/** `doer` did the last thing before this. */
function deedOf(e: TableEvent, doer: Seat | undefined): (Seat | undefined)[] | null {
  switch (e.t) {
    case 'cardDrawn':
      return e.reason === 'hit' ? [e.by ?? e.seat, e.seat] : null; // whoever made them is the one to talk to
    case 'stood':
      return [e.seat];
    case 'skillUsed':
      return [e.by ?? e.seat, e.seat, ...e.seats];
    case 'skillCancelled':
    case 'talismanSet':
      return [e.by, e.seat];
    case 'cardMoved':
      return e.stolen ? [e.to, e.from] : null;
    case 'contractStuck':
      return [e.driver ?? e.by, e.seat];
    case 'cardVoided':
      return [e.by, e.seat];
    case 'cardsSwapped':
      return [doer, e.a.seat, e.b.seat];
    case 'handsTraded':
      return [e.by, e.with];
    case 'cardTransformed':
      return [doer, e.seat];
    case 'cardReturned':
      return e.reason === 'stash' ? [doer, e.seat] : null;
    case 'scytheSwung':
      return [e.by, ...e.cuts.map((cut) => cut.seat)];
    case 'crushShown':
      return [e.seat, e.target];
    case 'battleResolved':
    case 'battleFolded':
      return [e.host, e.foe];
    case 'duelResolved':
      return [e.by, e.foe];
    default:
      return null;
  }
}

/** Only for what everybody can see, or whoever answers would tell on somebody. */
export function remember(deeds: readonly Deed[], event: TableEvent): Deed[] {
  const deed = [...new Set(deedOf(event, deeds.at(-1)?.[0]))].filter((seat) => seat !== undefined);
  if (deed.length === 0) return [...deeds];
  // Of what somebody did on their own, only the very last matters.
  return [...deeds.filter((d) => d.length > 1), deed].slice(-DEEDS_KEPT);
}

/** Whether something has happened to this player that is worth a line: a battle of theirs, or what somebody else's skill did to them. */
export function stirs(events: readonly TableEvent[], seat: Seat): boolean {
  let doer: Seat | undefined;
  return events.some((e) => {
    if (e.t === 'minigameEnded') return true;
    const deed = deedOf(e, doer);
    doer = deed?.[0] ?? doer;
    const fought = e.t === 'battleResolved' || e.t === 'battleFolded' || e.t === 'duelResolved';
    return deed !== null && deed.includes(seat) && (fought || deed[0] !== seat);
  });
}

export interface Ear {
  named: boolean;
  /** How often the two have dealt with each other lately. */
  dealt: number;
  /** It did the last thing that happened. */
  moved: boolean;
  /** Milliseconds since it last said something. */
  quiet: number;
  /** It is thinking about something else. */
  busy: boolean;
}

const score = ({ dealt, moved, quiet, busy }: Ear): number => 2 * Math.min(3, dealt) + (moved ? 2 : 0) + Math.min(3, quiet / 60_000) - (busy ? 4 : 0);

/** Whoever is named, or else whoever has the most to do with the speaker. `alone`: there is no other person they could be talking to. */
export function whoAnswers<T extends Ear>(ears: readonly T[], alone: boolean): T[] {
  const ranked = [...ears].sort((a, b) => score(b) - score(a));
  const named = ranked.filter((ear) => ear.named);
  const close = ranked.filter((ear, i) => (i === 0 ? alone || ear.dealt > 0 : ear.dealt > 0 && !ear.busy));
  return (named.length > 0 ? named : close).slice(0, ANSWERS);
}
