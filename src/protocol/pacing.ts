/**
 * How long each event takes to play out on screen, in milliseconds.
 *
 * The server and the client share this. The server adds these up to know when a
 * player will actually see the question, so nobody loses thinking time to an
 * animation, and it can play bot turns ahead without waiting on real time.
 */
import type { BonusHand, RevealReason, TableEvent } from '../engine/index.ts';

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
   * Giả Kim Thuật's chemist: she takes the orb from her hand, floats up while it charges over her head, waits, swings, and shoots. That takes a
   * hair less than four beats. It explodes, and the card flies off at once, hangs in the air after one beat, and is in the deck after two.
   */
  blast: { gather: 120, absorb: 90, rise: 700, pause: 160, swing: 50, orb: 110, fly: beats(2), land: 140 },
  /**
   * Tố Giác's girl, as the owner timed her: she appears, takes out her handcuffs, and throws them at a portrait. They fly there, snap shut, and she
   * pulls it over and has it. Then her player is asked.
   */
  cuff: { arrive: beats(1.5) - 360, windup: 210, cast: 150, clamp: 110, yank: 200, got: 100 },
  /**
   * Or, if they cancel the skill: her flame grows, she raises her arm, swings, and a tiger of fire takes the portrait up into the air. She leaps after it,
   * slams it into the ground, and stands in a pillar of fire. What is left of it flies back to its seat and lands there.
   */
  arrest: { charge: 360, raise: 180, swing: 70, tiger: 350, leap: 70, slam: 140, pillar: 350, back: 360, settle: 420 },
  /** If they do not, it flies back in one piece. */
  acquit: { back: 260, leave: 49 },
  /**
   * Tiên Tri's girl, as the owner timed her: her eye opens over the whole screen and shuts again. She crouches, swings her orb up and over, whirls it above
   * her head, and it bursts into a circle of stars. Beams break out of that, everything turns white, and the stars fill the screen until their light does.
   * When it fades the cards lie there. The question comes while there is still a little of it left.
   */
  vision: {
    eye: 784, lid: 110, crouch: 90, swing: 60, over: 60, whirl: 320, grow: 250, hold: 500, beams: 140, impact: 140, zodiac: 833, light: 200, white: 150, clear: 150,
  },
  /**
   * Vùng Ký Ức's girl, as the owner timed her: she gasps, her eye lights up until its light fills the screen, and her film begins. When the white after it
   * clears there is a clock behind the whole table. It ticks back three times, and then its hands race back while the cards go into the deck.
   */
  turnBack: { gasp: 100, glow: 320, flash: 100, film: 3073, ticks: 200 },
  /** The last card is in the deck, the clock stops, and the first one comes out. */
  standStill: { gone: beats(1), rest: beats(0.5) },
  /** The last card lands. The table comes back in a circle that grows, and that is almost done when the match goes on. */
  goOn: { landed: beats(1.5), open: beats(0.5) },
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

/** Tiên Tri: everything turns white. And from when on the cards can be seen. */
export const VISION_HITS = lengthOf(EFFECTS.vision) - EFFECTS.vision.impact - EFFECTS.vision.zodiac - EFFECTS.vision.light - EFFECTS.vision.white - EFFECTS.vision.clear;
export const VISION_SHOWN = lengthOf(EFFECTS.vision) - EFFECTS.vision.clear;

/** The chemist's orb reaches the card. */
export const BLAST_HITS = lengthOf(EFFECTS.blast) - EFFECTS.blast.fly - EFFECTS.blast.land;

/**
 * The girls move the way they were drawn and timed, and that is not in beats. So each of them waits this long before she begins,
 * and then the moment that counts falls on the beat: a blow, a shot, the string that bursts. The wait is a part of `playTime`.
 */
export function leadOf(e: TableEvent): number {
  const before = (moment: number): number => Math.max(0, roundUp(moment) - moment);
  const { grapple, combo, volley, shot } = EFFECTS;
  const pull = grapple.hold + grapple.yank;
  const { charge, raise, swing } = EFFECTS.arrest;
  const blasted = (hit: boolean | undefined): number => (hit ? before(BLAST_HITS) : 0);
  switch (e.t) {
    case 'cardMoved':
      return before(e.stolen ? LATE + grapple.wrap + pull : combo.swing + combo.stops);
    case 'cardsSwapped':
      return before(pull);
    case 'cardParried':
    case 'cardTied':
      return e.late ? before(LATE) : 0;
    case 'cardReturned':
      return blasted(e.reason === 'blast');
    case 'fakeBroken':
      return blasted(e.blast);
    case 'skillCancelled':
      return before(charge + raise + swing);
    case 'deckPeeked':
      return e.laid === undefined ? 0 : before(VISION_HITS);
    case 'timeTurned':
      return before(lengthOf(EFFECTS.turnBack));
    case 'cardShot':
      return before(shot.arrive + shot.swing);
    case 'handShot':
      return before(volley.arrive + volley.swing + volley.stops);
    default:
      return 0;
  }
}

/** In beats: when the new host is crowned, the mask is off, and XÌ DÁCH, XÌ BÀNH and NGŨ LINH are called out. */
export const CROWNED = 4;
export const UNMASKED = 4;
export const JACKPOT: Readonly<Record<BonusHand, number>> = { twoAces: 1, blackjack: 1, fiveCards: 2 };
export const isJackpot = (reason: RevealReason): reason is BonusHand => reason in JACKPOT;

/** The few moments that wait for a new bar, and how long after the beginning of the event they come. null for everything else. */
export function cueOf(e: TableEvent): number | null {
  switch (e.t) {
    case 'roundStarted':
      return beats(CROWNED);
    case 'unmasked':
      return beats(UNMASKED);
    case 'cardsRevealed':
      return isJackpot(e.reason) ? beats(JACKPOT[e.reason]) : null;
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
    case 'skillFizzled':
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
      return e.hand === 'twoAces' ? beats(5) : 0; // unless it lies open anyway, a pause would tell the others that something is up
    case 'roundEnded':
      return beats(5);
    case 'matchEnded':
      return beats(6);
    case 'cardReturned':
      if (e.reason === 'blast') return effect(EFFECTS.blast);
      return beats({ skill: 2, stash: 2, trade: 0.5, rewind: 0.5, rage: 0, rematch: 0 }[e.reason]); // the last two have been seen to go
    case 'cardMoved':
      return effect(e.stolen ? EFFECTS.grapple : EFFECTS.combo);
    case 'cardParried':
      return roundUp(lengthOf(EFFECTS.parry)) + (e.late ? roundUp(LATE) : 0);
    case 'cardTied':
      return roundUp(lengthOf(EFFECTS.tie)) + (e.late ? roundUp(LATE) : 0);
    case 'cardReleased':
      return lengthOf(EFFECTS.release);
    case 'cardsSwapped':
      return roundUp(leadOf(e) + REEL); // she has it on her string
    case 'handsTraded':
      return beats(4);
    case 'cardsRevealed':
      return beats({ battle: 2, skill: 4, twoAces: 5, blackjack: 5, fiveCards: 6, expose: 3 }[e.reason]);
    case 'cardsHidden':
      return beats(1);
    case 'contractSigned':
    case 'contractStuck':
      return beats(4);
    case 'contractLost':
      return beats(2);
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
    case 'seatCuffed':
      return effect(EFFECTS.cuff);
    case 'seatFreed':
      return effect(EFFECTS.acquit);
    case 'skillCancelled':
      return effect(EFFECTS.arrest);
    case 'pointsMoved':
      return beats(4);
    case 'pointsLost':
      return beats(3);
    case 'cardVoided':
      return beats(3);
    case 'fakeAdded':
    case 'cardTransformed':
      return lengthOf(EFFECTS.star);
    case 'fakeBroken':
      return e.blast ? roundUp(leadOf(e) + BLAST_HITS) + beats(3) : beats(2); // it has no deck to fly to, but the explosion has to end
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
    case 'handPeeked':
      return beats(2);
    case 'tablePeeked':
      return beats(2 + Math.ceil(e.cards.length / 4)); // one card after another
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
    case 'timeTurned':
      return effect(EFFECTS.turnBack);
    case 'timeStopped':
      return effect(EFFECTS.standStill);
    case 'timeResumed':
      return effect(EFFECTS.goOn);
    case 'minigameStarted':
      return beats(8.5); // which game it is, and what to do. The countdown comes after this, on everyone's own clock
    case 'minigameEnded':
      return beats(18.5);
    case 'cardPeeked':
      return beats(1.5); // unseen by the others, who only notice the pause. So a false one takes as long
    case 'deckPeeked':
      return e.laid !== undefined ? effect(EFFECTS.vision) : beats(3); // only until the cards lie open: looking at them is a question with its own clock
    case 'thinking':
      return beats(Math.max(1, Math.round(e.ms / BEAT)));
  }
}

/** Allowance for the network and for a slow phone catching up. */
export const NETWORK_GRACE = 1500;
/**
 * All the time somebody can think in one turn, whatever they do in it. After that they get a few seconds for each question. Stretched by the waiting time
 * like everything else.
 */
export const TURN_LIMIT = 180_000;
export const TURN_REST = 5_000;
