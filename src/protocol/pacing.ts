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
      return 5000;
    case 'cardDrawn':
      return { deal: 150, rewind: 220, hit: 620 }[e.reason];
    case 'dealtBlackjack':
      return 300;
    case 'playStarted':
      return 200;
    case 'turnStarted':
      return 850;
    case 'stood':
      return 550;
    case 'battleStarted':
      return 900;
    case 'battleResolved':
      return 2900;
    case 'pointsGained':
      return 750;
    case 'roundEnded':
      return 1500;
    case 'matchEnded':
      return 1800;
    case 'cardReturned':
      return e.reason === 'rewind' ? 180 : 650;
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
    case 'skillUsed':
      return e.mode === 'snapshot' ? 500 : 1000;
    case 'usesGained':
      return 450;
    case 'snapshotTaken':
      return 500;
    case 'cardPeeked':
      return 500;
    case 'deckPeeked':
      return 900; // only until the cards lie open: looking at them is a question with its own clock
    case 'thinking':
      return e.ms;
  }
}

/** Allowance for the network and for a slow phone catching up. */
export const NETWORK_GRACE = 1500;
