/** One line of history per event worth remembering. */
import type { Seat, TableEvent } from '../../engine/index.ts';
import { vi } from '../i18n/vi.ts';
import { RANK_TEXT } from './art/cards.ts';

export function describe(e: TableEvent, name: (seat: Seat) => string): { text: string; strong: boolean } | null {
  const line = (text: string, strong = false) => ({ text, strong });
  switch (e.t) {
    case 'roundStarted':
      return line(vi.log.round(e.round, name(e.host)), true);
    case 'cardDrawn':
      if (e.reason !== 'hit') return null;
      return line((e.from === 'bottom' ? vi.log.hitBottom : vi.log.hit)(name(e.seat)));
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
      if (e.reason !== 'skill') return null;
      return line((e.to === 'top' ? vi.log.placed : vi.log.returned)(name(e.seat)));
    case 'cardMoved':
      return line(vi.log.moved(name(e.from), name(e.to)));
    case 'cardsSwapped':
      return line(vi.log.swapped(name(e.a.seat), name(e.b.seat)));
    case 'cardBoosted':
      return line(vi.log.boosted(name(e.seat), e.amount));
    case 'pointsLent':
      return line(vi.log.lent(name(e.from.seat), name(e.to.seat), e.amount));
    case 'cardsPooled':
      return line(vi.log.pooled(e.cards.map((c) => name(c.seat)).join(', ')));
    case 'poolTaken':
      return line(vi.log.took(name(e.seat), RANK_TEXT[e.face.rank]));
    case 'skillCancelled':
      return line(vi.log.cancelled(name(e.seat), vi.skills[e.skill].name, name(e.by)), true);
    case 'unmasked':
      return line(vi.log.unmasked(name(e.seat), vi.skills[e.skill].name, vi.skills[e.was].name), true);
    case 'rematch':
      return line(vi.log.rematch(name(e.seat)));
    case 'cardsRevealed':
      if (e.reason === 'blackjack') return line(vi.log.blackjack(name(e.cards[0]!.seat)), true);
      return e.reason === 'fiveCards' ? line(vi.log.fiveCards(name(e.cards[0]!.seat)), true) : null;
    case 'battleResolved':
      return line(vi.log.battle(name(e.host), e.hostValue, name(e.foe), e.foeValue) + (e.halfOf === null ? '' : vi.log.half(e.halfOf)), true);
    case 'pointsGained':
      return line(vi.log.points(name(e.seat), e.amount));
    case 'bonusRefused':
      return line(vi.log.refused[e.hand]);
    case 'deckPeeked':
      return line(vi.log.deck(name(e.viewer)));
    case 'minigameEnded':
      return line(vi.log.minigame(vi.minigames[e.game].name, e.scores.map((n, seat) => `${name(seat)} ${vi.minigames[e.game].score(n)}`).join(', ')), true);
    default:
      return null;
  }
}
