/** One line of history per event worth remembering. */
import { battleValue, bonusHand, BUST_OVER, RANK_TEXT, type Seat, type TableCard, type TableEvent } from '../../engine/index.ts';
import { isJackpot } from '../../protocol/pacing.ts';
import { vi } from '../i18n/vi.ts';

/** What stands next to a hand for as long as somebody holds it and has not been battled. Nobody can tell about cards they cannot see. */
export function noteOn({ hand, halved, battled, invincible }: { hand: readonly TableCard[]; halved: boolean; battled: boolean; invincible: boolean }): string | null {
  if (battled) return null;
  if (invincible) return vi.hints.twoAces;
  const known = hand.flatMap((c) => (c.face ? [{ ...c, face: c.face }] : []));
  if (known.length < hand.length || bonusHand(known) !== 'fiveCards') return null;
  return battleValue(known, halved).value > BUST_OVER ? null : vi.hints.fiveCards; // a star can be one point too many
}

export function describe(e: TableEvent, name: (seat: Seat) => string): { text: string; strong: boolean } | null {
  const line = (text: string, strong = false) => ({ text, strong });
  /** What somebody does, or is made to do with Quỷ Nhập. */
  const deed = (text: string, by?: Seat) => (by === undefined ? line(text) : line(vi.log.forced(name(by), text), true));
  const value = (seat: Seat, n: number): string => {
    if ('invincible' in e && Array.isArray(e.invincible) && e.invincible.includes(seat)) return vi.log.twoAces;
    return 'young' in e && e.young.includes(seat) ? vi.log.young(n) : String(n);
  };
  switch (e.t) {
    case 'roundStarted':
      return line(vi.log.round(e.round, name(e.host)), true);
    case 'cardDrawn':
      if (e.reason === 'fate') return line(vi.log.echo(name(e.seat)));
      if (e.reason !== 'hit') return null;
      return deed((e.from === 'bottom' ? vi.log.hitBottom : vi.log.hit)(name(e.seat)), e.by);
    case 'stood':
      return line((e.invincible ? vi.log.unbeaten : vi.log.stood)(name(e.seat)));
    case 'skillUsed': {
      if (e.mode === 'snapshot' && e.by === undefined) return null;
      const skill = vi.skills[e.skill].name;
      const whom = e.seats.map(name).join(', ');
      return deed(whom ? vi.log.skillOn(name(e.seat), skill, whom) : vi.log.skill(name(e.seat), skill), e.by);
    }
    case 'snapshotTaken':
      return line(vi.log.saved(name(e.seat)));
    case 'cardReturned':
      if (e.reason === 'rage') return line(vi.log.raged(name(e.seat)));
      if (e.reason === 'stash') return line(vi.log.stashed(name(e.seat), e.to));
      if (e.reason !== 'skill' && e.reason !== 'blast') return null;
      return line((e.to === 'top' ? vi.log.placed : vi.log.returned)(name(e.seat)));
    case 'cardMoved':
      return line(e.stolen ? vi.log.robbed(name(e.to), name(e.from)) : vi.log.moved(name(e.from), name(e.to)));
    case 'cardsSwapped':
      return line(vi.log.swapped(name(e.a.seat), name(e.b.seat)));
    case 'handsTraded':
      return line(vi.log.courted(name(e.by), name(e.with)));
    case 'contractSigned':
      return line(vi.log.signed(name(e.seat), e.amount));
    case 'contractStuck':
      return deed(vi.log.stuck(name(e.by), name(e.seat), e.amount), e.driver);
    case 'contractLost':
      return line(vi.log.scrapped(name(e.seat), e.amount));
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
      if (e.reason === 'expose') return line(vi.log.bared(name(e.cards[0]!.seat)));
      return isJackpot(e.reason) ? line(vi.log.bonus[e.reason](name(e.cards[0]!.seat)), true) : null;
    case 'battleResolved':
      return line(vi.log.battle(name(e.host), value(e.host, e.hostValue), name(e.foe), value(e.foe, e.foeValue)) + (e.halfOf === null ? '' : vi.log.half(e.halfOf)), true);
    case 'pointsGained':
      return line(vi.log.points(name(e.seat), e.amount, e.reason));
    case 'pointsLost':
      return line(vi.log.lost(name(e.seat), e.amount));
    case 'roundEnded':
      return e.left > 0 ? line(vi.log.lastLap(e.left), true) : null;
    case 'handPeeked':
      return line(vi.log.saw(name(e.seat)));
    case 'tablePeeked':
      return line(vi.log.sawAll);
    case 'bonusRefused':
      return line(vi.log.refused[e.hand](name(e.seat)));
    case 'deckPeeked':
      return line(vi.log.deck(name(e.viewer)));
    case 'pointsMoved':
      return line((e.reason === 'contract' ? vi.log.dues : vi.log.paid)(name(e.from), name(e.to), e.amount));
    case 'crushPicked':
      return line(vi.log.crushPicked(name(e.seat)));
    case 'crushShown':
      return line(vi.log.crush(name(e.seat), name(e.target)), true);
    case 'talismanSet':
      return line(vi.log.talisman(name(e.by), name(e.seat), e.count));
    case 'possessed':
      return e.deed === null ? line(vi.log.talismanOff(name(e.seat))) : null; // what they are made to do comes next, and says so
    case 'skillFizzled':
      return deed(vi.log.skill(name(e.seat), vi.skills[e.skill].name), e.by);
    case 'cardVoided':
      return line(vi.log.struckOut(name(e.seat)));
    case 'fakeAdded':
      return line(vi.log.fake(name(e.seat)));
    case 'cardTransformed':
      return line(vi.log.transformed(name(e.seat)));
    case 'fakeBroken':
      return line(vi.log.fakeGone(name(e.seat)));
    case 'duelAnswered':
      return line(e.accepted ? vi.log.duelOn(name(e.seat), name(e.by)) : vi.log.duelOff(name(e.seat)));
    case 'battleFolded':
      return line(vi.log.duelOff(name(e.foe)));
    case 'duelResolved':
      if (e.byValue !== null && e.foeValue !== null) return line(vi.log.duel(name(e.by), value(e.by, e.byValue), name(e.foe), value(e.foe, e.foeValue)), true);
      if (e.winner === null) return line(vi.log.duelTied(name(e.by), name(e.foe)), true);
      return line(vi.log.duelWon(name(e.winner), name(e.winner === e.by ? e.foe : e.by)), true);
    case 'scytheRaised':
      return line(vi.log.scythe(name(e.seat)), true);
    case 'scytheSwung':
      return line(e.cuts.length === 0 ? vi.log.spared : e.cuts.map((c) => vi.log.cut(name(c.seat), RANK_TEXT[c.face.rank])).join(', '), true);
    case 'severedTaken':
      return line(vi.log.severed(name(e.seat)));
    case 'accused':
      return line(vi.log.accused[e.guess](name(e.seat), name(e.target)) + vi.log.verdict(e.right), true);
    case 'usesLost':
      return line(vi.log.usesLost(name(e.seat)));
    case 'deckTraded':
      return line(vi.log.exchanged(name(e.seat), e.count, e.sunk));
    case 'cardFated':
      return line(vi.log.fated(name(e.seat)));
    case 'handsTagged':
      return line(vi.log.tagged(e.tags.map((t) => ({ whom: name(t.seat), n: vi.table.tag(t.amount) }))), true);
    case 'minigameEnded':
      return line(vi.log.minigame(vi.minigames[e.game].name, e.scores.map((n, seat) => `${name(seat)} ${vi.minigames[e.game].score(n)}`).join(', ')), true);
    default:
      return null;
  }
}
