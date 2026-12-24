/** One line of history per event worth remembering. */
import type { Seat, TableEvent } from '../../engine/index.ts';
import { vi } from '../i18n/vi.ts';

export function describe(e: TableEvent, name: (seat: Seat) => string): { text: string; strong: boolean } | null {
  const line = (text: string, strong = false) => ({ text, strong });
  switch (e.t) {
    case 'roundStarted':
      return line(vi.log.round(e.round, name(e.host)), true);
    case 'cardDrawn':
      return e.reason === 'hit' ? line(vi.log.hit(name(e.seat))) : null;
    case 'stood':
      return line(vi.log.stood(name(e.seat)));
    case 'skillUsed': {
      if (e.mode === 'snapshot') return null;
      const skill = vi.skills[e.skill].name;
      const whom = e.seats.map(name).join(', ');
      return line(whom ? vi.log.skillOn(name(e.seat), skill, whom) : vi.log.skill(name(e.seat), skill));
    }
    case 'snapshotTaken':
      return line(vi.log.saved(name(e.seat)));
    case 'cardReturned':
      return e.reason === 'skill' ? line(vi.log.returned(name(e.seat))) : null;
    case 'cardMoved':
      return line(vi.log.moved(name(e.from), name(e.to)));
    case 'cardsSwapped':
      return line(vi.log.swapped(name(e.a.seat), name(e.b.seat)));
    case 'cardBoosted':
      return line(vi.log.boosted(name(e.seat), e.amount));
    case 'cardsRevealed':
      if (e.reason === 'blackjack') return line(vi.log.blackjack(name(e.cards[0]!.seat)), true);
      return e.reason === 'fiveCards' ? line(vi.log.fiveCards(name(e.cards[0]!.seat)), true) : null;
    case 'battleResolved':
      return line(vi.log.battle(name(e.host), e.hostValue, name(e.foe), e.foeValue), true);
    case 'pointsGained':
      return line(vi.log.points(name(e.seat), e.amount));
    case 'deckPeeked':
      return line(vi.log.deck(name(e.viewer)));
    default:
      return null;
  }
}
