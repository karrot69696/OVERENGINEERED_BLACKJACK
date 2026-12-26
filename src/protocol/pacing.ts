/**
 * How long each event takes to play out on screen, in milliseconds.
 *
 * The server and the client share this. The server adds these up to know when a
 * player will actually see the question, so nobody loses thinking time to an
 * animation, and it can play bot turns ahead without waiting on real time.
 */
import type { TableEvent } from '../engine/index.ts';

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
  scythe: { setOut: 650, perPlayer: 800, vanish: 200, swing: 480, freeze: 120, fall: 700, leave: 400 },
  /** Chí Mạng's maid: the card stands still on her blade, and then it hangs in the air before her. She has set out while it was still flying, see `hit`. */
  parry: { freeze: 170, recoil: 230 },
  /** She lets it go on, and is off. */
  release: { leave: 200 },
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
  volley: { arrive: 250, swing: 930, stops: 60, freeze: 120, leave: 220 },
  /** For the card that her player gets rid of she needs one shot only, and then she stays in the middle for the battle. */
  shot: { arrive: 250, swing: 435, freeze: 120, leave: 200 },
  /** Biến Hình: the wand, the trail to whoever gets the ace, the spin in the air, and the landing. */
  star: { wand: 450, trail: 350, spin: 450, land: 250 },
} as const;
const lengthOf = (beats: Readonly<Record<string, number>>): number => Object.values(beats).reduce((a, b) => a + b);

export function durationOf(e: TableEvent): number {
  switch (e.t) {
    case 'roundStarted':
      return 4200; // the new host
    case 'skillsDealt':
      return 2000; // everyone turns into their skill
    case 'cardDrawn':
      return { deal: 150, extra: 420, rewind: 220, hit: 620, fate: 1100 }[e.reason];
    case 'dealtBlackjack':
      return 300;
    case 'handsDealt':
      return 0;
    case 'playStarted':
      return 200;
    case 'turnStarted':
    case 'turnResumed':
      return 850;
    case 'stood':
      return 550;
    case 'battleStarted':
      return 900;
    case 'battleResolved':
      return 2900;
    case 'pointsGained':
      return e.reason === 'minigame' ? 550 : 750; // several in a row, and the results have told everyone already
    case 'bonusRefused':
      return 0; // a pause would tell the others that something is up
    case 'roundEnded':
      return 1500;
    case 'matchEnded':
      return 1800;
    case 'cardReturned':
      return { skill: 650, trade: 180, rewind: 180, rage: 0, rematch: 0 }[e.reason]; // the last two have been seen to go
    case 'cardMoved':
      return e.stolen ? 800 : lengthOf(EFFECTS.combo);
    case 'cardParried':
      return lengthOf(EFFECTS.parry);
    case 'cardReleased':
      return lengthOf(EFFECTS.release);
    case 'cardsSwapped':
      return 950;
    case 'cardsRevealed':
      return { battle: 700, skill: 1100, blackjack: 1500, fiveCards: 1700, expose: 1000 }[e.reason];
    case 'cardsHidden':
      return 400;
    case 'cardBoosted':
      return 1100;
    case 'pointsLent':
      return 1300;
    case 'cardsPooled':
      return 950;
    case 'poolTaken':
      return 1500;
    case 'poolDealt':
      return 1200;
    case 'skillUsed':
      return e.mode === 'snapshot' ? 500 : 1300; // long enough to read the shout
    case 'skillCancelled':
      return 1300;
    case 'pointsMoved':
      return 1100;
    case 'cardVoided':
      return 1000;
    case 'fakeAdded':
      return lengthOf(EFFECTS.star);
    case 'fakeBroken':
      return 600;
    case 'crushPicked':
      return 500;
    case 'crushShown':
      return 1100;
    case 'talismanSet':
      return 900;
    case 'possessed':
      return 1200;
    case 'duelAnswered':
      return 1100;
    case 'battleFolded':
      return 1100;
    case 'duelStarted':
      return 900;
    case 'duelResolved':
      return 2900;
    case 'scytheRaised':
      return 700;
    case 'scytheSwung':
      return lengthOf(EFFECTS.scythe) + EFFECTS.scythe.perPlayer * (e.checked.length - 1);
    case 'severedTaken':
      return 900;
    case 'severedBuried':
      return 450;
    case 'accused':
      return 1900;
    case 'usesLost':
      return 900;
    case 'deckTraded':
      return e.count === 0 ? 700 : 300; // the cards themselves have been seen to move
    case 'cardFated':
      return 700;
    case 'handsTagged':
      return 1300;
    case 'unmasked':
      return 2800;
    case 'gunDrawn':
      return 350;
    case 'cardShot':
      return lengthOf(EFFECTS.shot);
    case 'handShot':
      return lengthOf(EFFECTS.volley);
    case 'rematch':
      return 900;
    case 'usesGained':
      return 450;
    case 'snapshotTaken':
      return 500;
    case 'minigameStarted':
      return 2600; // which game it is, and what to do. The countdown comes after this, on everyone's own clock
    case 'minigameEnded':
      return 5600;
    case 'cardPeeked':
      return 500; // unseen by the others, who only notice the pause. So a false one takes as long
    case 'deckPeeked':
      return 900; // only until the cards lie open: looking at them is a question with its own clock
    case 'thinking':
      return e.ms;
  }
}

/** Allowance for the network and for a slow phone catching up. */
export const NETWORK_GRACE = 1500;
