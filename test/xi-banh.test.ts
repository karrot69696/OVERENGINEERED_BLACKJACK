/** Xì bành: two aces, what they pay, and that no skill gets near them. The rules are in wiki/game/rules.md. */
import { describe, expect, it } from 'vitest';
import { botAnswer, Match, SKILL_IDS, SKILLS, unpaidOf, viewOf, type Seat, type SkillId, type TableEvent } from '../src/engine/index.ts';
import { checkInvincible } from './invariants.ts';
import { askFor, battle, cardId, events, gains, hand, hit, pass, pickCard, pickMode, pickSeat, points, rig, say, skill, stand } from './helpers.ts';
import { dice, randomAnswer } from './simulate.ts';

type Four = [SkillId, SkillId, SkillId, SkillId];
const only = <T extends TableEvent['t']>(list: TableEvent[], t: T) => list.filter((e): e is Extract<TableEvent, { t: T }> => e.t === t);
const seatOf = (m: Match, seat: Seat) => m.table.seats[seat]!;
const askedFor = (m: Match): [Seat, string][] => m.asks.map((a) => [a.seat, 'step' in a ? a.step : a.kind === 'react' ? a.skill : a.kind]);

/** Seat 2 has an ace and a 9, seat 1 hits another ace, and Đoạt Mệnh gives the 9 for it. So seat 2 gets theirs before their turn, with the help of a skill. */
function grab(): Match {
  const m = rig({ hands: ['TS 8S', '5H 6H', 'AS 9C', 'TD 8D'], next: 'AH', skills: ['hackNao', 'traHang', 'latKeo', 'traHang'] });
  say(m, 0, stand);
  say(m, 1, hit);
  say(m, 2, pickCard(cardId(m, 2, '9C')));
  return m;
}

describe('a Xì bành that somebody was dealt', () => {
  it('pays a player 5 and no 3, and leaves them without a turn', () => {
    const m = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'] });
    const all = events(m);
    expect(points(m)).toEqual([0, 5, 0, 0]);
    expect(only(all, 'pointsGained')).toMatchObject([{ seat: 1, amount: 5, reason: 'twoAces' }]);
    expect(only(all, 'cardsRevealed')).toMatchObject([{ reason: 'twoAces' }]);
    expect(seatOf(m, 1)).toMatchObject({ status: 'stood', invincible: true });
    say(m, 0, stand);
    expect(askedFor(m)).toEqual([[2, 'action']]);
  });

  it('pays a host 7 and ends the round, for everybody else as with a Xì dách', () => {
    const m = rig({ hands: ['AS TS', '5H 6H', 'TD 7D', 'AC AD'] });
    const all = events(m);
    expect(only(all, 'pointsGained').slice(0, 2)).toMatchObject([{ seat: 0, amount: 3 }, { seat: 3, amount: 7, reason: 'hostTwoAces' }]);
    expect(only(all, 'roundEnded')).toHaveLength(1);
    expect(only(all, 'battleStarted')).toEqual([]);
    expect(m.table.round).toBe(2);
    expect(m.table.seats.some((s) => s.invincible && s.hand.every((c) => c.face!.rank !== 1))).toBe(false); // it is over with the round
  });

  it('beats the host for the usual points, whatever they have', () => {
    const m = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 5C'], next: '6C' });
    say(m, 0, stand), say(m, 2, stand), say(m, 3, hit);
    expect(seatOf(m, 3).hand).toHaveLength(3); // 21
    m.takeOutput();
    say(m, 3, battle(1));
    expect(only(events(m), 'battleResolved')[0]).toMatchObject({ foeValue: 21, hostValue: 21, invincible: [1], winner: 1 });
    expect(points(m)).toEqual([0, 7, 0, 0]);
  });
});

describe('a Xì bành that somebody gets later', () => {
  it('pays 5 as the one bonus with the help of a skill, and there is no turn any more', () => {
    const m = grab();
    expect(hand(m, 2)).toBe('AS AH');
    expect(seatOf(m, 2)).toMatchObject({ points: 5, status: 'stood', invincible: true });
    say(m, 1, stand);
    expect(askedFor(m)).toEqual([[3, 'action']]);
    expect(m.state.helpedTo[2]).toBe(1);
  });

  it('ends the turn at once', () => {
    const m = rig({ hands: ['AS 9S', '5H 6H', 'TD 7D', 'TC 9C'], next: 'AH', skills: ['traHang', 'hackNao', 'choVay', 'traHang'] });
    say(m, 0, skill(cardId(m, 0, '9S')));
    m.takeOutput();
    say(m, 0, hit);
    const all = events(m);
    expect(points(m)[0]).toBe(5);
    expect(only(all, 'stood')).toEqual([{ t: 'stood', seat: 0, invincible: true }]);
    expect(askedFor(m)).toEqual([[1, 'action']]);
  });

  it('pays nothing after another bonus with a skill, and cannot be touched all the same', () => {
    const m = rig({ hands: ['KS 5S', '5H 6H', 'TD 7D', 'TC 9C'], next: 'AS AH', skills: ['traHang', 'hackNao', 'choVay', 'traHang'] });
    say(m, 0, skill(cardId(m, 0, '5S')));
    say(m, 0, hit); // Xì dách
    expect(points(m)[0]).toBe(3);
    say(m, 0, skill(cardId(m, 0, 'KS')));
    m.takeOutput();
    say(m, 0, hit);
    const out = m.takeOutput();
    expect(points(m)[0]).toBe(3);
    expect(out.map((o) => o.event.t).filter((t) => ['cardsRevealed', 'bonusRefused', 'pointsGained', 'stood'].includes(t))).toEqual(['cardsRevealed', 'bonusRefused', 'stood']);
    expect(out.find((o) => o.event.t === 'bonusRefused')!.views.every((v) => v !== null)).toBe(true); // everybody can see the hand
    expect(seatOf(m, 0).invincible).toBe(true);
    for (const viewer of [0, 1]) expect(unpaidOf(m.state, 0, viewer)).toEqual({ hand: 'twoAces', why: 'enough' });
  });

  it('pays every time when it was down to luck', () => {
    const m = rig({ hands: ['TS 8S', 'AS 9C', 'TD 7D', 'TC 9C'], next: 'AH', skills: ['gatGio', 'hackNao', 'choVay', 'traHang'] });
    say(m, 0, skill(cardId(m, 1, '9C'))); // somebody else takes it away, before their turn
    say(m, 0, pickMode('bottom'));
    say(m, 0, stand);
    say(m, 1, hit);
    expect(points(m)[1]).toBe(5);
    expect(m.state.helpedTo[1]).toBe(0);
  });

  it('brings a host 5 and no 7, and the round goes on without another card for them', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 7D', 'AS 9C'], next: 'AH', skills: ['hackNao', 'traHang', 'choVay', 'latKeo'] });
    say(m, 0, stand), say(m, 1, hit);
    say(m, 3, pickCard(cardId(m, 3, '9C')));
    expect(points(m)[3]).toBe(5);
    say(m, 1, stand), say(m, 2, stand);
    expect(askFor(m, 3)).toMatchObject({ hit: false, battle: [0, 1, 2], skill: { blocked: 'invincible' } });
    for (const s of [0, 1, 2]) say(m, 3, battle(s));
    expect(gains(m)).toEqual([0, 0, 0, 5 + 6]);
  });

  it('ties with another one, and with nothing else', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'AC AD', 'AS 9C'], next: 'AH', skills: ['hackNao', 'traHang', 'choVay', 'latKeo'] });
    say(m, 0, stand), say(m, 1, hit);
    say(m, 3, pickCard(cardId(m, 3, '9C')));
    say(m, 1, stand);
    m.takeOutput();
    say(m, 3, battle(2));
    expect(only(events(m), 'battleResolved')[0]).toMatchObject({ invincible: [3, 2], winner: null });
    expect(points(m)).toEqual([0, 0, 6, 6]);
  });

  it('does not come from a star, and a struck out ace is none', () => {
    const star = rig({ hands: ['AS 9S', '5H 6H', 'TD 7D', 'TC 9C'], skills: ['bienHinh', 'hackNao', 'choVay', 'traHang'] });
    say(star, 0, skill(cardId(star, 0, '9S')));
    expect(seatOf(star, 0).invincible).toBe(false);
    expect(unpaidOf(star.state, 0, 0)).toEqual({ hand: 'twoAces', why: 'star' });
    const struck = rig({ hands: ['TS 8S', '5H 6H', 'AS 9C', 'TD 8D'], next: 'AH', skills: ['xoaSo', 'traHang', 'latKeo', 'traHang'] });
    say(struck, 0, skill(cardId(struck, 2, 'AS')));
    say(struck, 0, stand), say(struck, 1, hit);
    say(struck, 2, pickCard(cardId(struck, 2, '9C')));
    expect(hand(struck, 2)).toBe('AS AH');
    expect(seatOf(struck, 2)).toMatchObject({ invincible: false, points: 0 });
  });

  it('counts with stars next to it, and with points on it', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'AS 9C', 'TD 8D'], next: 'AH', skills: ['bienHinh', 'traHang', 'latKeo', 'traHang'] });
    say(m, 0, skill([2]));
    say(m, 0, stand), say(m, 1, hit);
    say(m, 2, pickCard(cardId(m, 2, '9C')));
    expect(seatOf(m, 2)).toMatchObject({ invincible: true, points: 5 });
    const lent = rig({ hands: ['TS 8S', '5H 6H', 'AS 9C', 'TD 8D'], next: 'AH', skills: ['choVay', 'traHang', 'latKeo', 'traHang'] });
    say(lent, 0, skill([2]));
    say(lent, 0, pickCard(cardId(lent, 0, 'TS'))), say(lent, 2, pickCard(cardId(lent, 2, 'AS')));
    say(lent, 0, stand), say(lent, 1, hit);
    say(lent, 2, pickCard(cardId(lent, 2, '9C')));
    expect(seatOf(lent, 2)).toMatchObject({ invincible: true, points: 5 });
  });
});

describe('no skill gets near it', () => {
  /** What seat 0 can aim at in their turn, while seat 1 has a Xì bành. */
  const aims = (id: SkillId): { seats: Seat[]; cards: number[]; m: Match } => {
    const m = rig({ hands: ['TS 6S', 'AH AD', 'TD 6D', 'TC 9C'], skills: [id, 'anhEm', id === 'hackNao' ? 'choVay' : 'hackNao', 'traHang'] });
    const ask = askFor(m, 0);
    const spec = ask.kind === 'action' && 'choices' in ask.skill ? ask.skill.choices : null;
    return { m, seats: spec && 'seats' in spec ? spec.seats : [], cards: spec && 'cards' in spec ? spec.cards : [] };
  };

  it.each(['hackNao', 'latKeo', 'gatGio', 'choVay', 'daoLua', 'quyNhap', 'xoaSo', 'bienHinh', 'suyLuan'] as const)('%s leaves it off the list', (id) => {
    const { m, seats, cards } = aims(id);
    expect([...seats, ...cards].length).toBeGreaterThan(0);
    expect(seats).not.toContain(1);
    for (const c of seatOf(m, 1).hand) expect(cards).not.toContain(c.id);
  });

  it('says so when there is nobody else left to choose', () => {
    const m = rig({ hands: ['TS 6S', 'AH AD', 'TD 6D', 'TC 9C'], skills: ['khoMau', 'traHang', 'hackNao', 'traHang'] });
    expect(askFor(m, 0)).toMatchObject({ skill: { blocked: 'invincible' } }); // the other one has not had their turn yet
  });

  it('Lừa Đảo invites as many as are left', () => {
    const m = rig({ hands: ['TS 6S', 'AH AD', 'AS AC', 'TC 9C'], skills: ['daoLua', 'traHang', 'hackNao', 'traHang'] });
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { seats: [3], count: 1, atLeast: 1 } } });
  });

  it('Chí Mạng cannot send a card there', () => {
    const m = rig({ hands: ['TS 2S', 'AH AD', 'TD 6D', 'TC 9C'], next: '5C', skills: ['hackNao', 'traHang', 'beLai', 'traHang'] });
    say(m, 0, hit);
    expect(askFor(m, 2)).toMatchObject({ choices: { kind: 'seats', seats: [3] } });
  });

  it('Đoạt Mệnh of its owner sees what others draw, and swaps for nothing', () => {
    const m = rig({ hands: ['TS 2S', 'AH AD', 'TD 6D', 'TC 9C'], next: '5C', skills: ['hackNao', 'latKeo', 'choVay', 'traHang'] });
    m.takeOutput();
    say(m, 0, hit);
    const all = events(m);
    expect(only(all, 'cardPeeked')).toMatchObject([{ viewer: 1 }]);
    expect(only(all, 'cardTied')).toEqual([]);
    expect(askedFor(m)).toEqual([[0, 'action']]);
  });

  it('Án Tử passes them by, and cuts the best of the others', () => {
    const m = rig({ hands: ['5S 6S', 'AH AD', 'TD 9D', 'TC 9C'], skills: ['chemDau', 'traHang', 'hackNao', 'traHang'] });
    say(m, 0, skill('raise'));
    say(m, 0, stand), say(m, 2, stand);
    const ten = cardId(m, 2, 'TD');
    m.takeOutput();
    say(m, 3, battle(1));
    expect(only(events(m), 'scytheSwung')[0]).toMatchObject({ checked: [2], cuts: [{ seat: 2, cardId: ten }] });
    expect(hand(m, 1)).toBe('AH AD');
  });

  it('Án Tử gives its own player nothing when they have one, and can find nobody at all', () => {
    const m = rig({ hands: ['5S 6S', 'TH 9H', 'AS 9C', 'TD 8D'], next: 'AH', skills: ['chemDau', 'traHang', 'latKeo', 'traHang'] });
    say(m, 0, skill('raise')), say(m, 0, stand), say(m, 1, hit);
    say(m, 2, pickCard(cardId(m, 2, '9C')));
    say(m, 1, stand);
    m.takeOutput();
    say(m, 3, battle(2));
    expect(only(events(m), 'scytheSwung')[0]).toMatchObject({ checked: [1], cuts: [] }); // over 21
    const two = rig({ hands: ['5S 6S', 'AH AD', 'AS 9C', 'TD 2D'], next: 'AC', skills: ['chemDau', 'traHang', 'latKeo', 'traHang'] });
    say(two, 0, skill('raise'));
    say(two, 0, hit);
    say(two, 2, pickCard(cardId(two, 2, '9C')));
    say(two, 0, stand);
    two.takeOutput();
    say(two, 3, battle(0));
    expect(only(events(two), 'scytheSwung')[0]).toMatchObject({ checked: [], cuts: [] });
  });

  it('a talisman falls off, and does nothing any more', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'AS 9C', 'TD 8D'], next: 'AH', skills: ['quyNhap', 'traHang', 'latKeo', 'traHang'] });
    say(m, 0, { do: 'skill', choice: { kind: 'seats', seats: [2], times: 2 } });
    say(m, 0, stand);
    while (m.asks[0]!.kind === 'react' && m.asks[0]!.skill === 'quyNhap') say(m, 0, pass);
    say(m, 1, hit);
    expect(askFor(m, 0)).toMatchObject({ skill: 'latKeo', puppet: 2 }); // the first of them
    say(m, 0, pickCard(cardId(m, 2, '9C')));
    expect(seatOf(m, 2)).toMatchObject({ talisman: null, invincible: true });
    say(m, 1, stand);
    // Nobody plays a turn for them, and nobody is asked about one. The next one is the host's.
    expect(askFor(m, 0)).toMatchObject({ skill: 'quyNhap', choices: { seats: [3] } });
  });

  it('Quỷ Nhập cannot wait for a host who has one', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 7D', 'AS 9C'], next: 'AH', skills: ['quyNhap', 'hackNao', 'choVay', 'latKeo'] });
    say(m, 0, stand), say(m, 0, pass), say(m, 1, hit);
    say(m, 3, pickCard(cardId(m, 3, '9C')));
    say(m, 1, stand), say(m, 0, pass), say(m, 2, stand);
    expect(askedFor(m)).toEqual([[3, 'action']]);
  });


  it('a duel is off, and so is a battle for double. There is no Áp Chế either', () => {
    const duel = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'], skills: ['hackNao', 'traHang', 'khoMau', 'traHang'] });
    say(duel, 0, stand);
    expect(askFor(duel, 2)).toMatchObject({ skill: { choices: { kind: 'seats', seats: [0] } } });
    say(duel, 2, stand);
    say(duel, 3, battle(1)); // not their own battle
    expect(points(duel)[1]).toBe(5 + 2);

    const host = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'], skills: ['hackNao', 'traHang', 'choVay', 'khoMau'] });
    say(host, 0, stand), say(host, 2, stand);
    expect(askFor(host, 3)).toMatchObject({ battle: [0, 1, 2], skill: { choices: { kind: 'seats', seats: [0, 2] } } });
    host.takeOutput();
    say(host, 3, battle(1));
    expect(only(events(host), 'battleResolved')).toHaveLength(1);

    const own = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'], skills: ['hackNao', 'khoMau', 'choVay', 'traHang'] });
    say(own, 0, stand), say(own, 2, stand);
    say(own, 3, battle(1)); // straight away, and nobody is asked for tags
    expect(seatOf(own, 1).battled).toBe(true);
  });

  it('a host with one can still raise the stakes, without Áp Chế', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 7D', 'AS 9C'], next: 'AH', skills: ['hackNao', 'latKeo', 'choVay', 'khoMau'] });
    say(m, 0, stand);
    say(m, 1, skill(cardId(m, 3, '9C')));
    say(m, 1, stand), say(m, 2, stand);
    say(m, 3, hit);
    say(m, 1, pass); // Đoạt Mệnh lets them have it
    expect(seatOf(m, 3)).toMatchObject({ invincible: true, points: 5 });
    say(m, 3, skill([0]));
    say(m, 0, pickMode('accept'));
    expect(points(m)).toEqual([0, 0, 0, 5 + 4]);
    expect(askedFor(m)).toEqual([[3, 'action']]);
  });

  it('Suy Luận cannot accuse them, and takes no card from them for being right', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 7D', 'AS 9C'], next: 'AH', skills: ['gatGio', 'hackNao', 'choVay', 'suyLuan'] });
    say(m, 0, skill(cardId(m, 3, '9C'))), say(m, 0, pickMode('bottom'));
    say(m, 0, stand), say(m, 1, stand), say(m, 2, stand);
    say(m, 3, hit);
    expect(seatOf(m, 3).invincible).toBe(true);
    say(m, 3, skill([0]));
    say(m, 3, pickMode('alive'));
    expect(askedFor(m)).toEqual([[3, 'action']]); // no card to get rid of
    expect(hand(m, 3)).toBe('AS AH');
  });

  it('Quyết Đấu does not halve it, gets no other turn with it, and no other hand for a tie', () => {
    const skills: Four = ['liDon', 'hackNao', 'choVay', 'traHang'];
    const m = rig({ hands: ['TS 7S', '5H 6H', 'TD 7D', 'TC 9C'], next: 'AS AH', skills });
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, battle(0));
    say(m, 0, pass); // Cuồng Nộ
    expect(seatOf(m, 0)).toMatchObject({ halved: true, invincible: true, battled: false, status: 'stood', points: 5 });
    expect(askFor(m, 3)).toMatchObject({ kind: 'action', battle: [0, 1, 2] });
    m.takeOutput();
    say(m, 3, battle(0)); // nothing to shoot either
    expect(only(events(m), 'battleResolved')[0]).toMatchObject({ halfOf: null, foeValue: 21, invincible: [0], winner: 0 });
    expect(points(m)[0]).toBe(7);

    const tie = rig({ hands: ['AS AH', '5H 6H', 'TD 7D', 'AC 9C'], next: 'AD', skills: ['liDon', 'hackNao', 'choVay', 'traHang'] });
    say(tie, 1, stand), say(tie, 2, stand);
    say(tie, 3, skill(cardId(tie, 3, '9C'))), say(tie, 3, hit);
    tie.takeOutput();
    say(tie, 3, battle(0));
    const all = events(tie);
    expect(only(all, 'battleResolved')[0]).toMatchObject({ winner: null });
    expect(only(all, 'rematch')).toEqual([]);
    expect(hand(tie, 0)).toBe('AS AH');
  });

  it('Vũ Hội still has them, because everybody plays', () => {
    const m = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'], skills: ['anhEm', 'traHang', 'hackNao', 'traHang'] });
    say(m, 0, skill('chayNo'));
    expect(m.asks.map((a) => a.seat)).toEqual([0, 1, 2, 3]);
    for (const s of [0, 1, 2, 3]) say(m, s, { do: 'score', score: s === 1 ? 50 : 10 });
    expect(points(m)[1]).toBeGreaterThan(5);
  });

  it('Tố Giác has no card to give for it', () => {
    const m = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'], skills: ['hackNao', 'batBai', 'choVay', 'traHang'] });
    m.takeOutput();
    say(m, 0, skill([0, 2]));
    expect(askedFor(m)).toEqual([[0, 'reveal'], [2, 'reveal']]);
    expect(only(events(m), 'seatCuffed')).toEqual([]);
  });

  it('Tố Giác makes one out of its three cards, and that counts as help', () => {
    const m = rig({ hands: ['TS 8S', 'AH 9H', 'TD 7D', 'TC 9C'], next: 'AD', skills: ['hackNao', 'batBai', 'choVay', 'traHang'] });
    say(m, 1, pickCard(cardId(m, 1, '9H')));
    expect(seatOf(m, 1)).toMatchObject({ points: 5, invincible: true, status: 'stood' });
    expect(m.state.helpedTo[1]).toBe(1);
  });

  it('Vùng Ký Ức cannot leave it, and is not asked', () => {
    const m = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'], skills: ['hackNao', 'quayXe', 'choVay', 'traHang'] });
    expect(askedFor(m)).toEqual([[0, 'action']]);
    say(m, 0, stand), say(m, 2, stand);
    expect(askedFor(m)).toEqual([[3, 'action']]);
  });

  it('Tiên Tri does not look ahead for a hand that cannot change', () => {
    const m = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'], skills: ['hackNao', 'tienTri', 'choVay', 'traHang'] });
    say(m, 0, stand), say(m, 2, stand), say(m, 3, battle(1));
    expect(seatOf(m, 1).battled).toBe(true);
  });
});

describe('Chiếm Hữu and a Xì bành', () => {
  const skills: Four = ['chiemHuu', 'traHang', 'latKeo', 'traHang'];

  it('cannot pick somebody who was dealt one, and goes without if there is nobody else', () => {
    const one = rig({ hands: ['TS 8S', 'AH AD', 'TD 7D', 'TC 9C'], skills });
    expect(askFor(one, 0)).toMatchObject({ step: 'crush', choices: { seats: [2] } });
    const two = rig({ hands: ['TS 8S', 'AH AD', 'AS AC', 'TC 9C'], skills });
    expect(askFor(two, 0)).toMatchObject({ kind: 'action', skill: { blocked: 'noTarget' } });
  });

  it('has nothing to swap with a crush who gets one, and still shares their points', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'AS 9C', 'TC 9D'], next: 'AH', skills });
    say(m, 0, pickSeat(2));
    say(m, 0, stand), say(m, 1, hit);
    say(m, 2, pickCard(cardId(m, 2, '9C')));
    say(m, 1, stand);
    say(m, 3, battle(2)); // nobody is asked to swap before it
    expect(points(m)).toEqual([2, 0, 5 + 2, 0]);
    expect(seatOf(m, 0).crush).toEqual({ seat: 2, shown: true });
  });
});

it('stays as it is through rounds full of aces, whoever does what', () => {
  let seen = 0;
  const met = new Set<SkillId>();
  for (let seed = 1; seed <= 500; seed++) {
    const random = dice(seed);
    const shuffled = <T>(all: readonly T[]): T[] => all.map((x) => [random(), x] as const).sort(([a], [b]) => a - b).map(([, x]) => x);
    // Everybody has an ace, or one of them has two. The next ones come soon.
    const aces = shuffled(['AS', 'AH', 'AD', 'AC']);
    const rest = shuffled(['2S', '3S', '4H', '5H', '6D', '7D', '8C', '9C', 'TS', 'KH', 'QD', 'JC']);
    const hands = (seed % 2 === 0 ? aces.map((ace, i) => `${ace} ${rest[i]}`) : [`${aces[0]} ${aces[1]}`, ...[1, 2, 3].map((i) => `${rest[i]} ${rest[i + 4]}`)]) as [string, string, string, string];
    const host = Math.floor(random() * 4);
    const skills = shuffled(SKILL_IDS.filter((id) => id !== 'liDon')).slice(0, 4) as Four;
    if (random() < 0.3) skills[(host + 1) % 4] = 'liDon';
    let m = rig({ hands, host, skills, ...(skills.includes('liDon') && { disguise: (['latKeo', 'beLai', 'quayXe'] as const).find((d) => !skills.includes(d))! }) });
    const kept = new Map<Seat, string>();
    while (m.table.round === 1 && m.asks.length > 0) {
      const fresh = checkInvincible(m, kept);
      seen += fresh;
      if (fresh > 0) for (const id of skills) met.add(id);
      const ask = m.asks[Math.floor(random() * m.asks.length)]!;
      const answer = random() < 0.6 ? randomAnswer(ask, random) : botAnswer(ask, viewOf(m.state, ask.seat), random);
      if (!m.submit(ask.id, answer)) throw new Error(`illegal ${JSON.stringify(answer)} for ${JSON.stringify(ask)}`);
      if (random() < 0.02) m = Match.restore(JSON.parse(JSON.stringify(m.save())));
    }
  }
  expect(seen).toBeGreaterThan(150);
  expect(met.size).toBe(Object.keys(SKILLS).length); // or this would prove nothing about one of them
});
