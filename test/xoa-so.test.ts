/** Xoá Sổ: sees the whole table, and erases one card for good. The rules are in wiki/game/skills.md. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, isLegal, timeoutAnswer, viewOf, type ChoiceSpec, type Match, type Seat, type SkillId, type TableEvent } from '../src/engine/index.ts';
import { askFor, battle, cardId, erase, events, hand, hit, kinds, pass, pickCard, pickMode, pickSeat, points, rig, say, show, skill, stand, stick, swap, trade } from './helpers.ts';

type Four = [SkillId, SkillId, SkillId, SkillId];
type Setup = Partial<Parameters<typeof rig>[0]>;
const only = <T extends TableEvent['t']>(list: TableEvent[], t: T) => list.filter((e): e is Extract<TableEvent, { t: T }> => e.t === t);
const skills: Four = ['xoaSo', 'traHang', 'hackNao', 'traHang'];
const sit = (more: Setup = {}): Match => rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills, ...more });
const idsOf = (m: Match, seat: Seat): number[] => m.table.seats[seat]!.hand.map((c) => c.id);
const value = (m: Match, seat: Seat): number => {
  while (m.asks[0]!.kind === 'action' && m.asks[0]!.stand) say(m, m.asks[0]!.seat, stand);
  m.takeOutput();
  say(m, 3, battle(seat));
  return only(events(m), 'battleResolved')[0]!.foeValue;
};
/** What can be chosen for a skill right now. */
const offered = (m: Match, seat: Seat): ChoiceSpec | string => {
  const ask = askFor(m, seat);
  if (ask.kind === 'action') return 'choices' in ask.skill ? ask.skill.choices : ask.skill.blocked;
  return 'choices' in ask ? ask.choices : ask.kind;
};

describe('Xoá Sổ', () => {
  it('shows its owner every card on the table, and then lets them choose', () => {
    const m = sit();
    expect(offered(m, 0)).toEqual({ kind: 'mode', modes: ['erase'] });
    m.takeOutput();
    say(m, 0, skill('erase'));
    const out = m.takeOutput();
    expect(out.map((o) => o.event.t)).toEqual(['skillUsed', 'tablePeeked']);
    expect(out[1]!.views.map((v) => v !== null)).toEqual([true, false, false, false, false]);
    expect(out[1]!.event).toMatchObject({ viewer: 0, cards: [1, 2, 3].flatMap((seat) => idsOf(m, seat).map((id) => ({ seat, cardId: id }))) });
    expect(askFor(m, 0)).toMatchObject({ kind: 'pick', step: 'erase', optional: true, ms: DEFAULT_RULES.answerMs, choices: { kind: 'card', cards: [0, 1, 2, 3].flatMap((seat) => idsOf(m, seat)) } });
    expect(viewOf(m.state, 0).seats.map((s) => show(s.hand.map((c) => c.face)))).toEqual(['TS 8S', '5H 6H', 'TD 8D', 'TC 9C']);
    expect(viewOf(m.state, 1).seats.map((s) => show(s.hand.map((c) => c.face)))).toEqual(['-- --', '5H 6H', '-- --', '-- --']);
  });

  it('lets them keep what they have seen, until a card moves out of sight', () => {
    const m = sit();
    erase(m, 0, cardId(m, 2, '8D'));
    say(m, 0, stand);
    expect(show(viewOf(m.state, 0).seats[3]!.hand.map((c) => c.face))).toBe('TC 9C');
    say(m, 1, hit);
    expect(show(viewOf(m.state, 0).seats[1]!.hand.map((c) => c.face))).toBe('5H 6H --');
  });

  it('may erase nothing, which costs the use all the same, and so does running out of time', () => {
    for (const late of [false, true]) {
      const m = sit();
      say(m, 0, skill('erase'));
      say(m, 0, late ? timeoutAnswer(askFor(m, 0), () => 0) : pass);
      expect([kinds(m).includes('cardVoided'), m.table.seats[0]!.uses, askFor(m, 0).kind]).toEqual([false, 0, 'action']);
    }
  });

  it('makes one of its own cards worth nothing', () => {
    const m = sit({ next: '7S' });
    say(m, 0, hit); // 25
    erase(m, 0, cardId(m, 0, '7S'));
    expect(m.table.seats[0]!.hand.map((c) => c.zero === true)).toEqual([false, false, true]);
    expect(value(m, 0)).toBe(18);
  });

  it("erases somebody's hidden card, which stays hidden. Everyone sees which one", () => {
    const m = sit();
    erase(m, 0, cardId(m, 2, 'TD'));
    for (const viewer of [1, 3, 4]) expect(viewOf(m.state, viewer).seats[2]!.hand).toMatchObject([{ face: null, faceUp: false, zero: true }, { face: null }]);
    expect(value(m, 2)).toBe(8);
  });

  it('leaves it a card: four real ones and an erased one are ngũ linh', () => {
    const m = sit({ next: '2S 3S 4H' });
    erase(m, 0, cardId(m, 0, 'TS'));
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    expect(points(m)).toEqual([5, 0, 0, 0]); // 8 2 3 4 and nothing
  });

  it('makes no xì dách: 21 out of two cards and an erased one pays nothing', () => {
    const m = sit({ hands: ['AS 9S', '5H 6H', 'TD 8D', 'TC 9C'], next: 'KS' });
    say(m, 0, hit);
    m.takeOutput();
    erase(m, 0, cardId(m, 0, '9S'));
    expect(kinds(m)).not.toContain('pointsGained');
    expect(value(m, 0)).toBe(21);
  });

  it('reaches a dealt xì dách, which keeps its points and counts like any other hand from then on', () => {
    const m = sit({ hands: ['TS 8S', 'AH KH', 'TD 8D', 'TC 9C'] });
    erase(m, 0, cardId(m, 1, 'AH'));
    for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[1]!.hand).toMatchObject([{ face: { rank: 1 }, faceUp: true, zero: true }, { face: { rank: 13 } }]);
    expect(value(m, 1)).toBe(10);
    expect(points(m)).toEqual([0, 3, 0, 2]);
  });

  it('does not erase the same card twice, and keeps what was on it', () => {
    const m = sit({ rules: { uses: { ...DEFAULT_RULES.uses, xoaSo: 2 } } });
    const five = m.table.seats[1]!.hand[0]!;
    Object.assign(five, { bonus: 7, fate: true, deals: [2] });
    erase(m, 0, five.id);
    expect(m.table.seats[1]!.hand[0]).toMatchObject({ bonus: 7, fate: true, deals: [2], zero: true });
    say(m, 0, skill('erase'));
    expect(offered(m, 0)).toMatchObject({ cards: [0, 1, 2, 3].flatMap((seat) => idsOf(m, seat)).filter((id) => id !== five.id) });
  });

  it('is gone with the round', () => {
    const m = sit();
    erase(m, 0, cardId(m, 1, '5H'));
    for (const seat of [0, 1, 2]) value(m, seat);
    expect(m.table.round).toBe(2);
    expect(m.table.seats.flatMap((s) => s.hand).some((c) => c.zero)).toBe(false);
  });
});

describe('an erased card', () => {
  /** Seat 0 erases this card of `seat`, and ends the turn. */
  const erased = (by: SkillId, text: string, more: Setup = {}, seat: Seat = 1): { m: Match; id: number } => {
    const m = sit({ skills: ['xoaSo', by, 'hackNao', 'traHang'], ...more });
    while (m.asks[0]!.kind === 'react') say(m, 1, by === 'quayXe' ? pickMode('snapshot') : pickSeat(2));
    const id = cardId(m, seat, text);
    erase(m, 0, id);
    say(m, 0, stand);
    m.takeOutput();
    return { m, id };
  };

  it.each<[string, SkillId, Seat]>([
    ['Giả Kim Thuật returns', 'traHang', 1], ['Đoạt Mệnh steals', 'latKeo', 2], ['Giấu Bài hides', 'gatGio', 1], ['Giấu Bài hides for somebody else', 'gatGio', 2], ['Biến Hình changes', 'bienHinh', 2],
  ])('is none that %s', (_, by, seat) => {
    const { m, id } = erased(by, seat === 1 ? '5H' : 'TD', {}, seat);
    const spec = offered(m, 1);
    expect(typeof spec === 'object' && 'cards' in spec && spec.cards.length > 0 && !spec.cards.includes(id)).toBe(true);
  });

  it('says so when a hand has no other', () => {
    const { m } = erased('traHang', '5H');
    say(m, 1, skill(cardId(m, 1, '6H')));
    expect(askFor(m, 1)).toMatchObject({ skill: { blocked: 'erased' } });
  });

  it('is not swapped for a card that somebody draws', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 3D', 'TC 9C'], skills: ['xoaSo', 'traHang', 'latKeo', 'traHang'], next: '7S' });
    erase(m, 0, cardId(m, 2, '3D'));
    say(m, 0, stand);
    say(m, 1, hit);
    expect(askFor(m, 2)).toMatchObject({ kind: 'react', skill: 'latKeo', choices: { kind: 'card', cards: [cardId(m, 2, 'TD')] } });
  });

  it('does not pay for a cancelled skill', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['xoaSo', 'hackNao', 'batBai', 'traHang'], next: '2D' });
    say(m, 2, pickCard(cardId(m, 2, '2D')));
    say(m, 0, skill('erase')), say(m, 2, pass);
    say(m, 0, pickCard(cardId(m, 2, '4D')));
    say(m, 0, stand);
    say(m, 1, skill([0, 3]));
    expect(askFor(m, 2)).toMatchObject({ kind: 'react', skill: 'batBai', choices: { kind: 'card', cards: [cardId(m, 2, 'TD')] } });
  });

  it('neither lends nor borrows points', () => {
    const { m, id } = erased('choVay', '5H');
    say(m, 1, skill([0]));
    expect(askFor(m, 1)).toMatchObject({ step: 'lend', choices: { cards: [cardId(m, 1, '6H')] } });
    expect(m.table.seats[1]!.hand.find((c) => c.id === id)!.bonus).toBe(0);
    const poor = erased('choVay', 'TS', {}, 0);
    say(poor.m, 1, skill([0]));
    expect(askFor(poor.m, 0)).toMatchObject({ step: 'borrow', choices: { cards: [cardId(poor.m, 0, '8S')] } });
  });

  it('stays out of the pool, and so does whoever has no other card', () => {
    const { m } = erased('daoLua', '5H');
    say(m, 1, skill([2]));
    expect(askFor(m, 1)).toMatchObject({ step: 'pool', choices: { cards: [cardId(m, 1, '6H')] } });
    const alone = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills: ['xoaSo', 'traHang', 'daoLua', 'traHang'] });
    erase(alone, 0, cardId(alone, 1, '5H'));
    say(alone, 0, stand);
    say(alone, 1, skill(cardId(alone, 1, '6H'))), say(alone, 1, stand);
    expect(askFor(alone, 2)).toMatchObject({ skill: { choices: { kind: 'seats', seats: [0, 3] } } });
  });

  it('is left out when Chiếm Hữu swaps hands', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills: ['xoaSo', 'chiemHuu', 'hackNao', 'traHang'] });
    say(m, 1, pickSeat(2));
    const [six, eight] = [cardId(m, 1, '6H'), cardId(m, 2, '8D')];
    erase(m, 0, six);
    m.table.seats[2]!.hand[1]!.zero = true;
    say(m, 0, stand);
    say(m, 1, skill('court'));
    expect(offered(m, 1)).toEqual({ kind: 'swap', mine: [cardId(m, 1, '5H')], theirs: [cardId(m, 2, 'TD')] });
    say(m, 1, swap([cardId(m, 1, '5H')], [cardId(m, 2, 'TD')]));
    expect([hand(m, 1).split(' ').sort(), hand(m, 2).split(' ').sort()]).toEqual([['6H', 'TD'], ['5H', '8D']]);
    // It is the same card as before for everybody.
    expect([idsOf(m, 1).includes(six), idsOf(m, 2).includes(eight)]).toEqual([true, true]);
    expect(m.table.seats[1]!.hand.find((c) => c.id === six)!.zero).toBe(true);
  });

  it('is left out when Tiên Tri trades with the deck', () => {
    const { m } = erased('tienTri', '5H', { next: '2S 3S 4S' });
    const six = cardId(m, 1, '6H');
    say(m, 1, skill('light'));
    expect(offered(m, 1)).toEqual({ kind: 'exchange', cards: [six], count: 3 });
    say(m, 1, trade([six], [1]));
    expect(hand(m, 1)).toBe('5H 3S');
  });

  it('is not what Án Tử cuts, who takes the best of the others', () => {
    const m = rig({ hands: ['5S 6S', 'TH KH', 'TD 8D', 'TC 9C'], skills: ['xoaSo', 'chemDau', 'hackNao', 'traHang'], next: '9H' });
    erase(m, 0, cardId(m, 2, 'TD')); // 8 left
    say(m, 0, stand);
    say(m, 1, skill('raise'));
    say(m, 1, stand), say(m, 2, hit), say(m, 2, stand); // 17
    m.takeOutput();
    say(m, 3, battle(0));
    expect(only(events(m), 'scytheSwung')).toMatchObject([{ cuts: [{ seat: 2, face: { rank: 9 } }] }]);
  });

  describe('and going back in time', () => {
    it('takes the place of the same card in the saved hand', () => {
      const m = rig({ hands: ['TS 8S', '5H KH', 'TD 8D', 'TC 9C'], skills: ['xoaSo', 'quayXe', 'hackNao', 'traHang'], next: '7H' });
      say(m, 1, pickMode('snapshot'));
      const king = cardId(m, 1, 'KH');
      erase(m, 0, king);
      say(m, 0, stand);
      say(m, 1, hit); // 5, nothing and 7
      say(m, 1, skill('rewind'));
      const ranks = m.table.seats[1]!.hand.map((c) => [c.face!.rank, c.zero === true]).sort((a, b) => Number(a[0]) - Number(b[0]));
      expect(ranks).toEqual([[5, false], [13, true]]); // and not another king
      expect(idsOf(m, 1)).toContain(king);
      expect(m.state.deck).toHaveLength(44);
    });

    it('stays next to the saved hand if it was not part of it', () => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills: ['xoaSo', 'quayXe', 'hackNao', 'traHang'], next: '7H 2H' });
      say(m, 1, pickMode('snapshot'));
      say(m, 0, stand);
      say(m, 1, hit);
      m.table.seats[1]!.hand[2]!.zero = true;
      say(m, 1, hit);
      say(m, 1, skill('rewind'));
      expect(m.table.seats[1]!.hand.map((c) => c.face!.rank).sort((a, b) => a - b)).toEqual([5, 6, 7]);
    });

    it('cannot be undone: there is nothing to go back for if that is all that has changed', () => {
      const m = rig({ hands: ['TS 8S', '5H KH', 'TD 8D', 'TC 9C'], skills: ['xoaSo', 'quayXe', 'hackNao', 'traHang'] });
      say(m, 1, pickMode('snapshot'));
      erase(m, 0, cardId(m, 1, 'KH'));
      say(m, 0, stand);
      expect(isLegal(askFor(m, 1), skill('rewind'))).toBe(false);
    });
  });

  it('stays when Quyết Đấu loses and gets a new hand', () => {
    const m = rig({ hands: ['TS 8S', 'KH 7H', 'TD 8D', 'TC 9C'], skills: ['xoaSo', 'liDon', 'traHang', 'traHang'], disguise: 'daoLua', next: '2S 3S' });
    const seven = cardId(m, 1, '7H');
    erase(m, 0, seven);
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    m.takeOutput();
    say(m, 3, battle(1));
    say(m, 1, pass); // no Cuồng Nộ
    const out = events(m);
    expect(out.map((e) => e.t)).toContain('handShot');
    expect(only(out, 'cardReturned').map((e) => e.seat)).toEqual([1]); // the king, and not what is erased
    expect(idsOf(m, 1)).toContain(seven);
    expect(hand(m, 1)).toBe('7H 2S 3S');
  });

  it('can still be shown, and a contract goes on any other card', () => {
    const { m, id } = erased('hackNao', '5H');
    say(m, 1, skill([1, 2]));
    say(m, 1, pickCard(id)), say(m, 2, pickCard(cardId(m, 2, 'TD')));
    expect(isLegal(askFor(m, 1), stick(id))).toBe(false);
    expect(isLegal(askFor(m, 1), stick(cardId(m, 1, '6H')))).toBe(true);
  });
});
