/**
 * How long each event takes to play out on screen, in milliseconds.
 *
 * The server and the client share this. The server adds these up to know when a
 * player will actually see the question, so nobody loses thinking time to an
 * animation, and it can play bot turns ahead without waiting on real time.
 */
import type { TableEvent } from '../engine/index.ts';

export function durationOf(e: TableEvent): number {
  switch (e.t) {
    case 'roundStarted':
      return 4200; // the new host
    case 'skillsDealt':
      return 2000; // everyone turns into their skill
    case 'cardDrawn':
      return { deal: 150, extra: 420, rewind: 220, hit: 620 }[e.reason];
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
      return e.reason === 'skill' ? 650 : 180;
    case 'cardMoved':
      return 800;
    case 'cardsSwapped':
      return 950;
    case 'cardsRevealed':
      return { battle: 700, skill: 1100, blackjack: 1500, fiveCards: 1700 }[e.reason];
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
      return e.mode === 'snapshot' ? 500 : 1000;
    case 'skillCancelled':
      return 1300;
    case 'unmasked':
      return 2800;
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
