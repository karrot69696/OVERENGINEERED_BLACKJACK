/** Giao Kèo's contracts: signed, held, put on a card, and paid for. The rules are in wiki/game/skills.md. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, faceKey, isLegal, timeoutAnswer, viewOf, type Match, type Seat, type SkillId, type TableEvent } from '../src/engine/index.ts';
import { askFor, battle, cardId, deal, erase, events, hit, kinds, pass, pickCard, pickContract, pickMode, pickSeat, points, rig, say, skill, stand, stick, trade } from './helpers.ts';

type Four = [SkillId, SkillId, SkillId, SkillId];
type Setup = Partial<Parameters<typeof rig>[0]>;
const only = <T extends TableEvent['t']>(list: TableEvent[], t: T) => list.filter((e): e is Extract<TableEvent, { t: T }> => e.t === t);
const held = (m: Match, seat: Seat): number[] => m.table.seats[seat]!.contracts;
const at = (m: Match, seat: Seat, text: string) => m.table.seats[seat]!.hand.find((c) => c.id === cardId(m, seat, text))!;
const paid = (list: TableEvent[]) => only(list, 'pointsMoved').filter((e) => e.reason === 'contract').map(({ from, to, amount }) => [from, to, amount]);

/** Seat 0 has Giao Kèo and the first turn. */
const sit = (others: [SkillId, SkillId, SkillId] = ['traHang', 'traHang', 'traHang'], more: Setup = {}): Match =>
  rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'], skills: ['hackNao', ...others], points: [0, 4, 4, 4], ...more });

describe('a contract', () => {
  it('is what lies between two cards, shown at the same time and for everybody', () => {
    const m = sit();
    say(m, 0, skill([1, 3]));
    expect(m.asks.map((a) => [a.seat, a.kind, 'step' in a && a.step])).toEqual([[1, 'pick', 'reveal'], [3, 'pick', 'reveal']]);
    m.takeOutput();
    say(m, 3, pickCard(cardId(m, 3, '9C')));
    expect(kinds(m)).toEqual([]); // nothing is shown until both have chosen
    say(m, 1, pickCard(cardId(m, 1, '3H')));
    const out = m.takeOutput();
    expect(out.map((o) => o.event.t)).toEqual(['cardsRevealed', 'contractSigned', 'cardsHidden']);
    for (const view of out[1]!.views) expect(view).toEqual({ t: 'contractSigned', seat: 0, amount: 6 });
    expect([held(m, 0), m.table.seats[0]!.uses]).toEqual([[6], 1]);
    expect(m.table.seats.flatMap((s) => s.hand).every((c) => c.bonus === 0 && !c.faceUp && !c.deals)).toBe(true); // neither card has changed
  });

  it('counts an ace as 1, a picture as 11 to 13, and what has been added to a card', () => {
    const m = sit(undefined, { hands: ['AS 8S', 'KH 3H', 'TD 4D', 'TC 9C'] });
    deal(m, 0, [[0, 'AS'], [1, 'KH']]);
    expect(held(m, 0)).toEqual([12]);
    say(m, 0, stick(cardId(m, 0, '8S'), false)); // worth 0 now, which is as low as it goes
    deal(m, 0, [[0, '8S'], [1, 'KH']]);
    expect(held(m, 0)).toEqual([13]);
  });

  it('goes on any card for more points or for fewer, for free, and everybody sees it', () => {
    for (const [plus, bonus, total] of [[true, 6, 20], [false, -6, 10]] as const) {
      const m = sit();
      deal(m, 0, [[1, '3H'], [3, '9C']]);
      const four = cardId(m, 2, '4D');
      m.takeOutput();
      say(m, 0, stick(four, plus));
      for (const view of m.takeOutput()[0]!.views) expect(view).toEqual({ t: 'contractStuck', by: 0, contract: 0, seat: 2, cardId: four, amount: bonus, bonus });
      for (const viewer of [0, 1, 3, 4]) expect(viewOf(m.state, viewer).seats[2]!.hand[1]).toMatchObject({ face: null, bonus, deals: [0] });
      expect([held(m, 0), m.table.seats[0]!.uses, askFor(m, 0).kind]).toEqual([[], 1, 'action']);
      for (const seat of [0, 1, 2]) say(m, seat, stand);
      say(m, 3, battle(2));
      expect(only(events(m), 'battleResolved')).toMatchObject([{ foeValue: total }]);
    }
  });

  it('never takes a card below 0, and adds up with what is there already', () => {
    const m = sit(undefined, { hands: ['AS 8S', 'KH 3H', 'TD 4D', 'TC 9C'] });
    deal(m, 0, [[0, 'AS'], [1, 'KH']], cardId(m, 2, '4D'), false);
    deal(m, 0, [[1, '3H'], [3, 'TC']], cardId(m, 2, '4D'));
    expect(at(m, 2, '4D')).toMatchObject({ bonus: -5, deals: [0, 0] });
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    say(m, 3, battle(2));
    expect(only(events(m), 'battleResolved')).toMatchObject([{ foeValue: 10 }]);
  });

  it('can be held twice, compared, and used in any order', () => {
    const m = sit();
    deal(m, 0, [[1, '3H'], [3, '9C']]);
    expect(m.table.seats[0]!.uses).toBe(1);
    deal(m, 0, [[1, 'KH'], [3, '9C']]);
    expect(askFor(m, 0)).toMatchObject({ contracts: { amounts: [6, 4] }, skill: { blocked: 'noUses' }, hit: true, stand: true });
    say(m, 0, stick(cardId(m, 0, '8S'), true, 1));
    expect([held(m, 0), at(m, 0, '8S').bonus]).toEqual([[6], 4]);
    say(m, 0, hit);
    expect(held(m, 0)).toEqual([6]); // drawing does not end a turn
    say(m, 0, stick(cardId(m, 1, 'KH'), false));
    expect([held(m, 0), at(m, 1, 'KH').bonus, askFor(m, 0).kind === 'action' && 'contracts' in askFor(m, 0)]).toEqual([[], -6, false]);
  });

  it('that is worth nothing still goes on a card, in one way only', () => {
    const m = sit(undefined, { hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC KC'] });
    deal(m, 0, [[1, 'KH'], [3, 'KC']]);
    expect(held(m, 0)).toEqual([0]);
    m.takeOutput();
    say(m, 0, stick(cardId(m, 2, '4D'), false));
    expect(events(m)).toMatchObject([{ t: 'contractStuck', amount: 0, bonus: 0 }]);
    expect(at(m, 2, '4D').deals).toEqual([0]);
  });

  it('is gone when the turn ends, also by running out of time', () => {
    for (const late of [false, true]) {
      const m = sit();
      deal(m, 0, [[1, '3H'], [3, '9C']]);
      say(m, 0, late ? timeoutAnswer(askFor(m, 0), () => 0) : stand);
      expect(held(m, 0)).toEqual([]);
      for (let viewer = 0; viewer < 5; viewer++) expect(viewOf(m.state, viewer).seats[0]!.contracts).toEqual([]);
    }
  });

  it('can be used by the host between two battles', () => {
    const m = rig({ hands: ['TS 8S', 'KH 6H', 'TD 7D', 'TC 6C'], skills: ['traHang', 'traHang', 'traHang', 'hackNao'] });
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    deal(m, 3, [[0, 'TS'], [1, '6H']]);
    say(m, 3, battle(0));
    expect(askFor(m, 3)).toMatchObject({ contracts: { amounts: [4] } });
    say(m, 3, stick(cardId(m, 3, '6C')));
    m.takeOutput();
    say(m, 3, battle(1));
    expect(only(events(m), 'battleResolved')).toMatchObject([{ hostValue: 20, winner: 3 }]);
  });

  it('answers only what was asked', () => {
    const m = sit();
    const four = cardId(m, 2, '4D');
    expect(isLegal(askFor(m, 0), stick(four))).toBe(false);
    deal(m, 0, [[1, '3H'], [3, '9C']]);
    expect([stick(four), stick(four, false), stick(four, true, 1), stick(999)].map((answer) => isLegal(askFor(m, 0), answer))).toEqual([true, true, false, false]);
  });

  it('goes on no card of a Xì bành and on none that is erased, which can still be shown for it', () => {
    const m = rig({ hands: ['TS 8S', 'AH AD', 'TD 4D', 'TC 9C'], skills: ['xoaSo', 'traHang', 'hackNao', 'traHang'] });
    erase(m, 0, cardId(m, 0, 'TS'));
    say(m, 0, stand);
    say(m, 2, skill([0, 3]));
    const shown = askFor(m, 0);
    expect(shown.kind === 'pick' && shown.choices).toEqual({ kind: 'card', cards: m.table.seats[0]!.hand.map((c) => c.id) });
    say(m, 0, pickCard(cardId(m, 0, 'TS')));
    say(m, 3, pickCard(cardId(m, 3, '9C')));
    expect(held(m, 2)).toEqual([9]); // it counts as 0
    const ask = askFor(m, 2);
    expect(ask.kind === 'action' && ask.contracts!.cards).toEqual([cardId(m, 0, '8S'), ...[2, 3].flatMap((s) => m.table.seats[s]!.hand.map((c) => c.id))]);
    expect(at(m, 0, 'TS')).toMatchObject({ bonus: 0, zero: true });
  });

  it('can leave a card with nothing, which is still one of two that make 21', () => {
    const m = sit(undefined, { hands: ['TS 4S', '9H QH', 'AD 4D', 'TC 9C'] });
    deal(m, 0, [[1, '9H'], [2, '4D']], cardId(m, 0, '4S'), false);
    expect(only(events(m), 'pointsGained')).toEqual([]);
    deal(m, 0, [[1, 'QH'], [2, 'AD']], cardId(m, 0, 'TS'));
    expect(m.table.seats[0]!.hand.map((c) => c.bonus)).toEqual([11, -5]);
    expect(only(events(m), 'pointsGained')).toMatchObject([{ seat: 0, amount: 3, reason: 'blackjack' }]);
  });
});

describe('a contract that Quỷ Nhập made somebody sign', () => {
  /** Seat 0 decides for seat 1, and the two cards have just been shown: 4 and 9. */
  const force = (times = 1, more: Setup = {}): Match => {
    const m = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'], skills: ['quyNhap', 'hackNao', 'traHang', 'traHang'], points: [4, 0, 4, 4], ...more });
    say(m, 0, { do: 'skill', choice: { kind: 'seats', seats: [1], ...(times > 1 && { times }) } });
    say(m, 0, stand);
    sign(m);
    return m;
  };
  const sign = (m: Match): void => {
    say(m, 0, pickMode('skill'));
    say(m, 0, pickSeat(2, 3));
    say(m, 2, pickCard(cardId(m, 2, '4D'))), say(m, 3, pickCard(cardId(m, 3, '9C')));
  };
  const free = (m: Match): void => {
    expect(held(m, 1)).toEqual([]);
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
    expect(m.asks[0]).not.toHaveProperty('contracts');
  };

  it('is put on a card by whoever did that, before anything else happens', () => {
    const m = force();
    expect(m.asks).toMatchObject([{
      seat: 0, kind: 'pick', skill: 'hackNao', step: 'stick', by: 1, puppet: 1, optional: true, ms: DEFAULT_RULES.pickMs,
      choices: { kind: 'contract', amount: 5, cards: m.table.seats.flatMap((s) => s.hand.map((c) => c.id)) },
    }]);
    m.takeOutput();
    const ten = cardId(m, 0, 'TS');
    say(m, 0, pickContract(ten, false));
    const [out] = m.takeOutput();
    for (const view of out!.views) expect(view).toEqual({ t: 'contractStuck', by: 1, driver: 0, contract: 0, seat: 0, cardId: ten, amount: -5, bonus: -5 });
    expect(at(m, 0, 'TS')).toMatchObject({ bonus: -5, deals: [1] });
    free(m);
  });

  it('is gone if they leave it, or take too long', () => {
    for (const answer of [() => pass, (m: Match) => timeoutAnswer(m.asks[0]!, () => 0)]) {
      const m = force();
      m.takeOutput();
      say(m, 0, answer(m));
      expect(events(m)).toEqual([{ t: 'contractLost', seat: 1, contract: 0, amount: 5 }]);
      free(m);
    }
  });

  it('is paid to whoever signed it', () => {
    const m = force();
    const id = cardId(m, 2, 'TD');
    say(m, 0, pickContract(id));
    say(m, 1, stand), say(m, 0, pass); // another talisman?
    m.takeOutput();
    say(m, 2, skill(id));
    expect(paid(events(m))).toEqual([[2, 1, 1]]);
  });

  it('comes once for every talisman', () => {
    const m = force(2);
    say(m, 0, pickContract(cardId(m, 2, 'TD')));
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'quyNhap', puppet: 1 }]);
    sign(m);
    expect(m.asks).toMatchObject([{ seat: 0, step: 'stick', choices: { amount: 5 } }]);
    say(m, 0, pickContract(cardId(m, 2, 'TD')));
    expect(at(m, 2, 'TD')).toMatchObject({ bonus: 10, deals: [1, 1] });
    free(m);
  });

  it('can only go where any other can', () => {
    const m = force();
    const ask = m.asks[0]!;
    const four = cardId(m, 2, '4D');
    expect(isLegal(ask, pickContract(four))).toBe(true);
    for (const wrong of [pickContract(999), pickCard(four), stick(four), { do: 'pick', choice: { kind: 'mode', mode: 'hit' } } as const]) expect(isLegal(ask, wrong)).toBe(false);
  });

  it('does not exist if Tố Giác cancels the skill', () => {
    const m = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'], next: '2D', skills: ['quyNhap', 'hackNao', 'batBai', 'traHang'] });
    say(m, 2, pickCard(cardId(m, 2, '2D')));
    say(m, 0, skill([1])), say(m, 2, pass), say(m, 0, stand);
    say(m, 0, pickMode('skill'));
    say(m, 0, pickSeat(0, 3));
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    free(m);
  });

  it('leaves the next one to whoever signs it alone', () => {
    const m = force();
    say(m, 0, pickContract(cardId(m, 2, 'TD')));
    say(m, 1, skill([2, 3]));
    say(m, 2, pickCard(cardId(m, 2, '4D'))), say(m, 3, pickCard(cardId(m, 3, '9C')));
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action', contracts: { amounts: [5] } }]);
  });
});

describe('when a card with a contract goes back into the deck', () => {
  /** Seat 0 puts one for 6 on this card, and ends the turn. */
  const marked = (m: Match, seat: Seat, text: string): number => {
    const id = cardId(m, seat, text);
    deal(m, 0, [[1, '3H'], [3, '9C']], id);
    say(m, 0, stand);
    m.takeOutput();
    return id;
  };

  it('its last holder pays 1 point, once it is gone', () => {
    const m = sit();
    const id = marked(m, 1, '3H');
    say(m, 1, skill(id));
    const out = events(m);
    expect(paid(out)).toEqual([[1, 0, DEFAULT_RULES.dues]]);
    expect(out.map((e) => e.t).indexOf('pointsMoved')).toBeGreaterThan(out.map((e) => e.t).indexOf('cardReturned'));
    expect(points(m)).toEqual([1, 3, 4, 4]);
    expect(m.state.deck.map(faceKey)).toContain(faceKey({ rank: 3, suit: 'H' }));
  });

  it('pays for every contract that is on it, and everybody who signed one', () => {
    const m = sit(['hackNao', 'traHang', 'traHang']);
    const four = cardId(m, 2, '4D');
    deal(m, 0, [[1, '3H'], [3, '9C']], four);
    deal(m, 0, [[1, '3H'], [3, '9C']], four, false);
    say(m, 0, stand);
    deal(m, 1, [[0, '8S'], [3, '9C']], four);
    say(m, 1, stand);
    m.takeOutput();
    say(m, 2, skill(four));
    expect(paid(events(m))).toEqual([[2, 0, 1], [2, 0, 1], [2, 1, 1]]);
    expect(points(m)).toEqual([2, 5, 1, 4]);
  });

  it('costs nobody anything if its owner held it, or if the last holder has no points', () => {
    const own = sit();
    const id = cardId(own, 0, '8S');
    deal(own, 0, [[1, '3H'], [3, '9C']], id);
    say(own, 0, stand);
    expect(points(own)).toEqual([0, 4, 4, 4]);
    const poor = sit(undefined, { points: [0, 0, 4, 4] });
    say(poor, 0, skill([1, 3]));
    say(poor, 1, pickCard(cardId(poor, 1, '3H'))), say(poor, 3, pickCard(cardId(poor, 3, '9C')));
    say(poor, 0, stick(cardId(poor, 1, '3H')));
    say(poor, 0, stand);
    poor.takeOutput();
    say(poor, 1, skill(cardId(poor, 1, '3H')));
    expect([paid(events(poor)), points(poor)]).toEqual([[], [0, 0, 4, 4]]);
  });

  it('means whoever held it last, and not whoever had it when it was signed', () => {
    const m = sit(['latKeo', 'traHang', 'traHang']);
    const id = marked(m, 2, '4D');
    say(m, 1, skill(id)); // stolen, with the contract still on it
    expect(at(m, 1, '4D')).toMatchObject({ bonus: 6, deals: [0] });
    expect(paid(events(m))).toEqual([]);
    say(m, 1, stand);
    expect(points(m)).toEqual([0, 4, 4, 4]);
  });

  it('pays for a card that Giấu Bài puts on the deck for somebody else', () => {
    const m = sit(['gatGio', 'traHang', 'traHang']);
    const id = marked(m, 2, '4D');
    say(m, 1, skill(id)), say(m, 1, pickMode('bottom'));
    expect(paid(events(m))).toEqual([[2, 0, 1]]);
  });

  it('pays for a hand that goes back in time', () => {
    const m = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'], skills: ['hackNao', 'quayXe', 'traHang', 'traHang'], points: [0, 4, 4, 4] });
    say(m, 1, pickMode('snapshot'));
    deal(m, 0, [[1, '3H'], [3, '9C']], cardId(m, 1, '3H'));
    m.takeOutput();
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'react', skill: 'quayXe', choices: { modes: ['rewind'] } }]); // a changed card is enough
    say(m, 1, pickMode('rewind'));
    expect(paid(events(m))).toEqual([[1, 0, 1]]);
    expect(m.table.seats[1]!.hand.every((c) => c.bonus === 0 && !c.deals)).toBe(true);
  });

  it('pays for what Tiên Tri leaves on the deck', () => {
    const m = sit(['tienTri', 'traHang', 'traHang'], { next: '2S 5S 6S' });
    const id = marked(m, 1, '3H');
    say(m, 1, skill('light'));
    say(m, 1, trade([id], [0]));
    expect(paid(events(m))).toEqual([[1, 0, 1]]);
  });

  it('pays for a fake ace that breaks, but not for a card that has turned into one', () => {
    const star = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'], skills: ['bienHinh', 'hackNao', 'traHang', 'traHang'], points: [4, 0, 4, 4] });
    say(star, 0, skill([2]));
    say(star, 0, stand);
    const fake = star.table.seats[2]!.hand[2]!.id;
    deal(star, 1, [[0, '8S'], [3, 'TC']], fake);
    say(star, 1, stand);
    star.takeOutput();
    say(star, 2, skill(fake));
    expect(paid(events(star))).toEqual([[2, 1, 1]]);

    const turned = sit(['bienHinh', 'traHang', 'traHang']);
    const id = marked(turned, 2, '4D');
    say(turned, 1, skill(id));
    expect(turned.table.seats[2]!.hand[1]).toMatchObject({ bonus: 0, fake: true });
    expect(turned.table.seats[2]!.hand[1]!.deals).toBeUndefined();
    say(turned, 1, stand);
    say(turned, 2, skill(id));
    expect(paid(events(turned))).toEqual([]);
  });

  it('stays on a card that goes through the middle, and nobody pays for that', () => {
    const m = sit(['daoLua', 'traHang', 'traHang']);
    const id = marked(m, 2, '4D');
    say(m, 1, skill([2]));
    say(m, 1, pickCard(cardId(m, 1, '3H')));
    say(m, 2, pickCard(id));
    say(m, 1, pickCard(m.table.pool!.cards.find((c) => c.face!.rank === 3)!.id));
    expect(at(m, 2, '4D')).toMatchObject({ bonus: 6, deals: [0] });
    expect(paid(events(m))).toEqual([]);
  });

  it('pays nothing at the end of a round, when all the cards come off the table', () => {
    const m = sit();
    marked(m, 1, '3H');
    for (const seat of [1, 2]) say(m, seat, stand);
    for (const seat of [0, 1, 2]) say(m, 3, battle(seat));
    expect(paid(events(m))).toEqual([]);
    expect(m.table.seats.flatMap((s) => s.hand).some((c) => c.deals)).toBe(false);
  });
});
