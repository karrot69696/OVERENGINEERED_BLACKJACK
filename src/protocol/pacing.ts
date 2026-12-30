/**
 * How long each event takes to play out on screen, in milliseconds.
 *
 * The server and the client share this. The server adds these up to know when a
 * player will actually see the question, so nobody loses thinking time to an
 * animation, and it can play bot turns ahead without waiting on real time.
 */
import type { TableEvent } from '../engine/index.ts';

/**
 * The tempo of the soundtrack. Everything on the table lasts a whole number of beats, or of half ones, so once it has begun on the
 * beat it stays there. Music with another tempo needs another number here.
 */
export const BPM = 194;
/** In milliseconds. */
export const BEAT = 60_000 / BPM;
export const beats = (n: number): number => n * BEAT;
/** Up to the next half beat. Less than a tenth of a beat over does not count. */
const roundUp = (ms: number): number => beats(Math.ceil((ms / BEAT - 0.1) * 2) / 2);
/** The greatest moments come with a new bar. Until then can be this long, and the server allows for it. */
export const BAR = 4;
export const BAR_WAIT = beats(BAR - 0.5);

/** Chí Mạng's maid is this much faster than she was drawn. */
export const MAID_SPEED = 2;
/** And this is Quyết Đấu's gunslinger. */
export const GUN_SPEED = 2;

/**
 * The big effects, beat by beat. The server only needs how long each takes, and plays no part in them: it has settled
 * everything before the first beat, and no browser can make it wait longer than this.
 */
export const EFFECTS = {
  /** Án Tử: she sets out, has the same time for every player she passes, is gone, and strikes. `swing` is how long her pictures take until the blade is down. */
  scythe: { setOut: beats(2), perPlayer: beats(2.5), vanish: beats(2.5) - 480, swing: 480, freeze: 120, fall: 700, leave: beats(4) - 820 },
  /** Chí Mạng's maid: the card stands still on her blade, and then it hangs in the air before her. She has set out while it was still flying, see `hit`. */
  parry: { freeze: 170, recoil: 230 },
  /** She lets it go on, and is off. So is Đoạt Mệnh's girl. */
  release: { leave: beats(0.5) },
  /**
   * Or she takes it apart: `swing` is how long her pictures take until the last of four blows lands, and `stops` the moments in
   * which the first three of them stand still. Then the card flies to whoever it is for.
   */
  combo: { swing: 950, stops: 60, freeze: 120, toss: 280, leave: 90 },
  /**
   * Quyết Đấu's gunslinger: she lands while the lost hand comes to the middle, `swing` is how long her pictures take until the
   * last of three shots hits, and `stops` the moments in which the first two stand still. She jumps back to her player while the
   * new cards are dealt already.
   */
  volley: { arrive: 250, swing: 930, stops: 60, freeze: 120, leave: 190 },
  /** For the card that her player gets rid of she needs one shot only, and then she stays in the middle for the battle. */
  shot: { arrive: 250, swing: 435, freeze: 120, leave: 200 },
  /**
   * Đoạt Mệnh's girl, as the owner timed her: she gets into place, throws her string, it reaches the card, ties it up and holds it.
   * Then she pulls, it breaks, and the card flies on by itself and lands.
   */
  grapple: { arrive: 110, windup: 92, cast: 54, extend: 131, wrap: 115, hold: 100, yank: 208, follow: 115, fly: 369, land: 200 },
  /**
   * She stops a card for her player like the maid. The string has reached it when it comes to the middle, see `hit`. It is tied up,
   * everything stands still, and it struggles. If the card has been somewhere else since it was drawn, she or the maid has to get
   * there first, see `LATE`. When her player wants it she goes on with `grapple`, from `hold`.
   */
  tie: { wrap: 115, freeze: 110, settle: 175 },
  /**
   * Giả Kim Thuật's chemist, as the owner timed her: she takes the orb from her hand, floats up while it charges over her head, waits, swings, and
   * shoots. It explodes, and the card flies back to the deck and lands. She stands there again before it does.
   */
  blast: { gather: 120, absorb: 90, rise: 900, pause: 260, swing: 50, orb: 130, boom: 420, fly: 520, land: 140 },
  /** Biến Hình: the wand, the trail to whoever gets the ace, the spin in the air, and the landing. */
  star: { wand: beats(1.5), trail: beats(1), spin: beats(1.5), land: beats(1) },
} as const;
/** Until her string has reached a card: she gets into place and throws. A maid who comes late has the same time to get to it. */
export const LATE = EFFECTS.grapple.arrive + EFFECTS.grapple.windup + EFFECTS.grapple.cast + EFFECTS.grapple.extend;
/** How long a card takes that somebody hits, until it is in their hand or in the middle. */
export const HIT = beats(2);
const lengthOf = (parts: Readonly<Record<string, number>>): number => Object.values(parts).reduce((a, b) => a + b);
/** What Đoạt Mệnh's girl still has to do when the card is on her string already. */
const REEL = lengthOf(EFFECTS.grapple) - LATE - EFFECTS.grapple.wrap;

/** The chemist's orb reaches the card. */
export const BLAST_HITS = lengthOf(EFFECTS.blast) - EFFECTS.blast.boom - EFFECTS.blast.fly - EFFECTS.blast.land;

/**
 * The girls move the way they were drawn and timed, and that is not in beats. So each of them waits this long before she begins,
 * and then the moment that counts falls on the beat: a blow, a shot, the string that bursts. The wait is a part of `playTime`.
 */
export function leadOf(e: TableEvent): number {
  const before = (moment: number): number => Math.max(0, roundUp(moment) - moment);
  const { grapple, combo, volley, shot } = EFFECTS;
  const pull = grapple.hold + grapple.yank;
  const blasted = (hit: boolean | undefined): number => (hit ? before(BLAST_HITS) : 0);
  switch (e.t) {
    case 'cardMoved':
      return before(e.stolen ? LATE + grapple.wrap + pull : combo.swing + combo.stops);
    case 'cardsSwapped':
      return e.open === undefined ? before(pull) : 0;
    case 'cardParried':
    case 'cardTied':
      return e.late ? before(LATE) : 0;
    case 'cardReturned':
      return blasted(e.reason === 'blast');
    case 'fakeBroken':
      return blasted(e.blast);
    case 'cardShot':
      return before(shot.arrive + shot.swing);
    case 'handShot':
      return before(volley.arrive + volley.swing + volley.stops);
    default:
      return 0;
  }
}

/** In beats: when the new host is crowned, the mask is off, and XÌ DÁCH and NGŨ LINH are called out. */
export const CROWNED = 4;
export const UNMASKED = 4;
export const JACKPOT = { blackjack: 1, fiveCards: 2 } as const;

/** The few moments that wait for a new bar, and how long after the beginning of the event they come. null for everything else. */
export function cueOf(e: TableEvent): number | null {
  switch (e.t) {
    case 'roundStarted':
      return beats(CROWNED);
    case 'unmasked':
      return beats(UNMASKED);
    case 'cardsRevealed':
      return e.reason === 'blackjack' || e.reason === 'fiveCards' ? beats(JACKPOT[e.reason]) : null;
    case 'scytheSwung': {
      const { setOut, perPlayer, vanish, swing } = EFFECTS.scythe;
      return setOut + perPlayer * e.checked.length + vanish + swing; // also when nobody is hit, or the wait would tell
    }
    default:
      return null;
  }
}

/** How long the server gives it: its own time, and the longest that it may have to wait for a bar. */
export const durationOf = (e: TableEvent): number => playTime(e) + (cueOf(e) === null ? 0 : BAR_WAIT);

/** How long it takes from its first beat on. */
export function playTime(e: TableEvent): number {
  const effect = (parts: Readonly<Record<string, number>>): number => roundUp(leadOf(e) + lengthOf(parts));
  switch (e.t) {
    case 'roundStarted':
      return beats(14); // the new host
    case 'skillsDealt':
      return beats(6); // everyone turns into their skill
    case 'cardDrawn':
      return e.reason === 'hit' ? HIT : beats({ deal: 0.5, extra: 1.5, rewind: 0.5, fate: 4 }[e.reason]);
    case 'dealtBlackjack':
      return beats(1);
    case 'handsDealt':
      return 0;
    case 'playStarted':
      return beats(1);
    case 'turnStarted':
    case 'turnResumed':
      return beats(3);
    case 'stood':
      return beats(2);
    case 'battleStarted':
      return beats(3);
    case 'battleResolved':
      return beats(10);
    case 'pointsGained':
      return beats(2); // several in a row, and the results have told everyone already
    case 'bonusRefused':
      return 0; // a pause would tell the others that something is up
    case 'roundEnded':
      return beats(5);
    case 'matchEnded':
      return beats(6);
    case 'cardReturned':
      if (e.reason === 'blast') return effect(EFFECTS.blast);
      return beats({ skill: 2, trade: 0.5, rewind: 0.5, rage: 0, rematch: 0 }[e.reason]); // the last two have been seen to go
    case 'cardMoved':
      return effect(e.stolen ? EFFECTS.grapple : EFFECTS.combo);
    case 'cardParried':
      return roundUp(lengthOf(EFFECTS.parry)) + (e.late ? roundUp(LATE) : 0);
    case 'cardTied':
      return roundUp(lengthOf(EFFECTS.tie)) + (e.late ? roundUp(LATE) : 0);
    case 'cardReleased':
      return lengthOf(EFFECTS.release);
    case 'cardsSwapped':
      return e.open === undefined ? roundUp(leadOf(e) + REEL) : beats(3); // she has it on her string. Chiếm Hữu shows one of them, and has nobody to fetch it
    case 'cardsRevealed':
      return beats({ battle: 2, skill: 4, blackjack: 5, fiveCards: 6, expose: 3 }[e.reason]);
    case 'cardsHidden':
      return beats(1);
    case 'cardBoosted':
      return beats(4);
    case 'pointsLent':
      return beats(4);
    case 'cardsPooled':
      return beats(3);
    case 'poolTaken':
      return beats(5);
    case 'poolDealt':
      return beats(4);
    case 'skillUsed':
      return beats(e.mode === 'snapshot' ? 1.5 : 4); // long enough to read the shout
    case 'skillCancelled':
      return beats(4);
    case 'pointsMoved':
      return beats(4);
    case 'cardVoided':
      return beats(3);
    case 'fakeAdded':
      return lengthOf(EFFECTS.star);
    case 'fakeBroken':
      return e.blast ? roundUp(leadOf(e) + BLAST_HITS + EFFECTS.blast.boom) + beats(1) : beats(2); // it has no deck to fly to
    case 'crushPicked':
      return beats(2);
    case 'crushShown':
      return beats(4);
    case 'talismanSet':
      return beats(3);
    case 'possessed':
      return beats(4);
    case 'duelAnswered':
    case 'battleFolded':
      return beats(4);
    case 'duelStarted':
      return beats(3);
    case 'duelResolved':
      return beats(10);
    case 'scytheRaised':
      return beats(2);
    case 'scytheSwung':
      return lengthOf(EFFECTS.scythe) + EFFECTS.scythe.perPlayer * (e.checked.length - 1);
    case 'severedTaken':
      return beats(3);
    case 'severedBuried':
      return beats(1.5);
    case 'accused':
      return beats(6);
    case 'usesLost':
      return beats(3);
    case 'deckTraded':
      return beats(e.count === 0 ? 2 : 1); // the cards themselves have been seen to move
    case 'cardFated':
      return beats(2);
    case 'handsTagged':
      return beats(4);
    case 'unmasked':
      return beats(10);
    case 'gunDrawn':
      return beats(1);
    case 'cardShot':
      return effect(EFFECTS.shot);
    case 'handShot':
      return effect(EFFECTS.volley);
    case 'rematch':
      return beats(3);
    case 'usesGained':
      return beats(1.5);
    case 'snapshotTaken':
      return beats(1.5);
    case 'minigameStarted':
      return beats(8.5); // which game it is, and what to do. The countdown comes after this, on everyone's own clock
    case 'minigameEnded':
      return beats(18.5);
    case 'cardPeeked':
      return beats(1.5); // unseen by the others, who only notice the pause. So a false one takes as long
    case 'deckPeeked':
      return beats(3); // only until the cards lie open: looking at them is a question with its own clock
    case 'thinking':
      return beats(Math.max(1, Math.round(e.ms / BEAT)));
  }
}

/** Allowance for the network and for a slow phone catching up. */
export const NETWORK_GRACE = 1500;
