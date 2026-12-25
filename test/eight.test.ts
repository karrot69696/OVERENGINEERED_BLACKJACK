/** The eight skills that came last. Their rules are in wiki/game/skills.md. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, faceKey, isLegal, timeoutAnswer, viewOf, type Emission, type Match, type SkillId, type TableEvent } from '../src/engine/index.ts';
import {
  askFor, battle, cardId, cards, events, hand, hit, kinds, pass, pickCard, pickMode, pickSeat, points, rig, say, show, skill, stand,
} from './helpers.ts';

type Four = [SkillId, SkillId, SkillId, SkillId];
type Setup = Partial<Parameters<typeof rig>[0]>;

const uses = (m: Match, seat: number): number => m.table.seats[seat]!.uses;
const sort = (top: number[], bottom: number[]) => ({ do: 'pick', choice: { kind: 'sort', top, bottom } }) as const;
const kindsOf = (out: Emission[]): string[] => out.map((o) => o.event.t);
const only = <T extends TableEvent['t']>(list: TableEvent[], t: T) => list.filter((e): e is Extract<TableEvent, { t: T }> => e.t === t);
const late = (m: Match, seat: number, chance = 0): void => say(m, seat, timeoutAnswer(askFor(m, seat), () => chance));
const bottomOf = (m: Match, n = 1): string => show(m.state.deck.slice(0, n));
const topOf = (m: Match, n = 1): string => show(m.state.deck.slice(-n).reverse());
/** Every card of the pack is somewhere, once. */
const wholePack = (m: Match): number => {
  const out = [...m.table.seats.flatMap((s) => s.hand), ...(m.table.severed?.cards ?? [])].filter((c) => !c.fake);
  return new Set([...m.state.deck, ...out.map((c) => c.face!)].map(faceKey)).size;
};

describe('Chiếm Hữu', () => {
  const skills: Four = ['chiemHuu', 'traHang', 'hackNao', 'traHang'];
  /** Seat 0 has a crush on `crush`, and everyone stands. Only the host is left to play. */
  const inLove = (crush: number, hands: Setup['hands'], more: Setup = {}): Match => {
    const m = rig({ hands: hands!, skills, ...more });
    say(m, m.table.seats.findIndex((s) => s.skill === 'chiemHuu'), pickSeat(crush));
    for (let i = 0; m.asks[0]!.kind === 'action' && m.asks[0]!.stand && i < 4; i++) say(m, m.asks[0]!.seat, stand);
    return m;
  };

  it('is asked for a crush once the cards are dealt, never one who is out, and falls for anybody when the clock runs out', () => {
    const m = rig({ hands: ['TS 7S', 'AH KH', 'TD 8D', 'TC 8C'], skills });
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'pick', step: 'crush', choices: { kind: 'seats', seats: [2, 3], count: 1 } }]);
    late(m, 0, 0.9);
    expect(m.table.seats[0]!.crush).toEqual({ seat: 3, shown: false });
    expect(askFor(m, 0).kind).toBe('action');
  });

  it('gets a point when the crush beats the host, once', () => {
    const m = inLove(1, ['TS 7S', 'TH 9H', 'TD 8D', 'TC 8C']);
    m.takeOutput();
    say(m, 3, battle(1));
    const seen = events(m);
    expect(only(seen, 'crushShown')).toEqual([{ t: 'crushShown', seat: 0, target: 1 }]);
    expect(only(seen, 'pointsGained').map((e) => [e.seat, e.amount, e.reason])).toEqual([[1, 2, 'battle'], [0, 1, 'crush']]);
    expect(points(m)).toEqual([1, 2, 0, 0]);
  });

  it('swaps a card with a crush who lost, both choosing, and everyone sees the one it gets', () => {
    const m = inLove(1, ['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
    say(m, 3, battle(1));
    expect(m.asks).toMatchObject([
      { seat: 0, step: 'trade', choices: { cards: [cardId(m, 0, 'TS'), cardId(m, 0, '7S')] } },
      { seat: 1, step: 'trade', choices: { cards: [cardId(m, 1, '9H'), cardId(m, 1, '6H')] } },
    ]);
    say(m, 0, pickCard(cardId(m, 0, '7S')));
    say(m, 1, pickCard(cardId(m, 1, '9H')));
    expect([hand(m, 0), hand(m, 1)].map((h) => h.split(' ').sort().join(' '))).toEqual(['9H TS', '6H 7S']);
    expect(m.table.seats[0]!.hand.map((c) => [show([c.face]), c.faceUp]).sort()).toEqual([['9H', true], ['TS', false]]);
    expect(uses(m, 0)).toBe(2); // free
    // What went the other way is only known to the two of them.
    expect([0, 1, 2, 3, 4].map((v) => show(viewOf(m.state, v).seats[1]!.hand.map((c) => c.face)).includes('7S'))).toEqual([true, true, false, false, false]);
    expect(points(m)).toEqual([0, 0, 0, 2]);
    expect(askFor(m, 3)).toMatchObject({ kind: 'action', battle: [0, 2] });
  });

  it('chooses at random for whoever is too slow', () => {
    const m = inLove(1, ['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
    say(m, 3, battle(1));
    late(m, 0, 0.9);
    late(m, 1, 0);
    expect(hand(m, 0).split(' ').sort()).toEqual(['9H', 'TS']);
  });

  it('does not swap once its own battle is over, and then the crush stays a secret', () => {
    const m = inLove(1, ['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
    say(m, 3, battle(0));
    m.takeOutput();
    say(m, 3, battle(1));
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [2] }]);
    expect(kinds(m)).not.toContain('crushShown');
  });

  it('gets nothing from a tie, and nobody learns of the crush', () => {
    const m = inLove(1, ['TS 7S', '9H 9C', 'TD 7D', 'TC 8C']);
    m.takeOutput();
    say(m, 3, battle(1));
    expect(kinds(m)).not.toContain('crushShown');
    expect(points(m)).toEqual([0, 1, 0, 1]);
    expect([0, 1, 2, 3, 4].map((v) => viewOf(m.state, v).seats[0]!.crush)).toEqual([{ seat: 1, shown: false }, null, null, null, null]);
  });

  describe('as the host', () => {
    const host: Setup = { skills: ['traHang', 'traHang', 'hackNao', 'chiemHuu'] };

    it('gets a point when the crush beats it', () => {
      const m = inLove(1, ['TS 7S', 'TH 9H', 'TD 7D', 'TC 8C'], host);
      say(m, 3, battle(1));
      expect(points(m)).toEqual([0, 2, 0, 1]);
    });

    it('swaps when the crush loses to it, as long as another battle is left', () => {
      const early = inLove(1, ['TS 7S', '9H 6H', 'TD 7D', 'TC 8C'], host);
      say(early, 3, battle(1));
      expect(early.asks.map((a) => [a.seat, a.kind])).toEqual([[3, 'pick'], [1, 'pick']]);
      late(early, 3), late(early, 1);
      expect(early.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [0, 2] }]);

      const last = inLove(1, ['TS 7S', '9H 6H', 'TD 7D', 'TC 8C'], host);
      say(last, 3, battle(0));
      say(last, 3, battle(2));
      last.takeOutput();
      say(last, 3, battle(1));
      expect(kinds(last)).toEqual(expect.arrayContaining(['battleResolved', 'roundEnded']));
    });

    it('gets nothing from a tie', () => {
      const m = inLove(1, ['TS 7S', '9H 9C', 'TD 7D', 'TC 8C'], host);
      say(m, 3, battle(1));
      expect(points(m)).toEqual([0, 1, 0, 1]);
      expect(askFor(m, 3).kind).toBe('action');
    });
  });

  it('with a crush on the host, swaps when the host loses and gets no point when it wins', () => {
    const won = inLove(3, ['TS 7S', '9H 6H', 'TD 9D', 'TC 8C']);
    say(won, 3, battle(1));
    expect(points(won)).toEqual([0, 0, 0, 2]);
    expect(won.asks).toMatchObject([{ seat: 3, kind: 'action' }]);
    say(won, 3, battle(2)); // the host loses this one
    expect(won.asks.map((a) => [a.seat, a.kind])).toEqual([[0, 'pick'], [3, 'pick']]);
  });

  it('swaps once a round at most', () => {
    const m = inLove(3, ['TS 7S', '9H 9C', 'TD 9D', 'TC 6C']);
    say(m, 3, battle(1));
    late(m, 0), late(m, 3); // a ten for a ten
    m.takeOutput();
    say(m, 3, battle(2));
    expect(only(events(m), 'battleResolved')).toMatchObject([{ winner: 2 }]); // the crush loses again
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action' }]);
  });

  it('on its turn swaps for a use. That gives the crush away, and the card it gets is open', () => {
    const m = rig({ hands: ['TS 7S', '9H 6H', 'TD 8D', 'TC 8C'], skills });
    say(m, 0, pickSeat(3));
    say(m, 0, skill(cardId(m, 0, '7S')));
    expect(uses(m, 0)).toBe(1);
    expect(m.asks).toMatchObject([{ seat: 3, step: 'trade' }]);
    say(m, 3, pickCard(cardId(m, 3, 'TC')));
    expect(hand(m, 0).split(' ').sort()).toEqual(['TC', 'TS']);
    expect(m.table.seats[0]!.crush).toEqual({ seat: 3, shown: true });
    expect(askFor(m, 0).kind).toBe('action');
  });

  it('waits for the rematch of a crush with Quyết Đấu', () => {
    const m = rig({ hands: ['TS 7S', '9H 6H', 'TD 8D', 'TC 8C'], next: 'KS QS', skills: ['chiemHuu', 'liDon', 'hackNao', 'traHang'], disguise: 'latKeo' });
    say(m, 0, pickSeat(1));
    for (const s of [0, 1, 2]) say(m, s, stand);
    m.takeOutput();
    say(m, 3, battle(1)); // lost, and back with 20
    const first = events(m);
    expect(only(first, 'rematch')).toHaveLength(1);
    expect(only(first, 'crushShown')).toEqual([]);
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
    say(m, 1, stand);
    say(m, 3, battle(1)); // half of 20 loses for good
    expect(m.asks.map((a) => [a.seat, a.kind])).toEqual([[0, 'pick'], [1, 'pick']]);
  });

  it('never leaves a trace of the crush in what anybody else is sent, until it comes out', () => {
    const m = rig({ hands: ['TS 7S', 'TH 9H', 'TD 8D', 'TC 8C'], skills });
    m.takeOutput();
    say(m, 0, pickSeat(1));
    const { views } = m.takeOutput().find((o) => o.event.t === 'crushPicked')!;
    expect(views).toEqual([1, null, null, null, null].map((target) => ({ t: 'crushPicked', seat: 0, target })));
    for (const s of [0, 1, 2]) say(m, s, stand);
    for (const viewer of [1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[0]!.crush).toBeNull();
    say(m, 3, battle(1));
    for (const viewer of [1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[0]!.crush).toEqual({ seat: 1, shown: true });
  });
});

describe('Quỷ Nhập', () => {
  const skills: Four = ['quyNhap', 'hackNao', 'traHang', 'traHang'];
  const hands: Setup['hands'] = ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'];
  /** Seat 0 has put a talisman on somebody, whose turn is just starting. */
  const haunted = (target = 1, more: Setup = {}): Match => {
    const m = rig({ hands: hands!, skills, ...more });
    say(m, 0, skill([target]));
    for (const s of [0, 1, 2].slice(0, target === 3 ? 3 : target)) say(m, s, stand);
    return m;
  };

  it('puts a talisman on somebody whose turn is still to come. Everyone sees it, and nobody wears two', () => {
    const m = rig({ hands: hands!, skills: ['quyNhap', 'quyNhap', 'traHang', 'traHang'], rules: { uses: { ...DEFAULT_RULES.uses, quyNhap: 2 } } });
    say(m, 1, pass); // about seat 0
    say(m, 0, skill([2]));
    expect([0, 1, 2, 3, 4].map((v) => viewOf(m.state, v).seats[2]!.talisman)).toEqual([0, 0, 0, 0, 0]);
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { seats: [1, 3] } } });
    say(m, 0, stand);
    say(m, 0, pass); // about seat 1
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { seats: [3] } } }); // seat 0 has had its turn
  });

  it('can also do it right before a turn starts', () => {
    const m = rig({ hands: hands!, skills });
    say(m, 0, stand);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'quyNhap', choices: { kind: 'seats', seats: [1] } }]);
    say(m, 0, pickSeat(1));
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', puppet: 1 }]);
    expect(uses(m, 0)).toBe(0);
  });

  it('never picks one who is out', () => {
    const m = rig({ hands: ['TS 8S', 'AH KH', 'TD 8D', 'TC 9C'], skills });
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { seats: [2, 3] } } });
  });

  it('has five seconds, and is never offered to let them stand', () => {
    const m = haunted();
    expect(m.asks).toMatchObject([{ seat: 0, ms: 5_000, puppet: 1, choices: { kind: 'mode', modes: ['hit', 'skill'] } }]);
    for (const mode of ['stand', 'battle'] as const) expect(isLegal(m.asks[0]!, pickMode(mode as never))).toBe(false);
  });

  it('makes them draw one card, and then the talisman is off and they are free', () => {
    const m = haunted(1, { next: '9S' });
    say(m, 0, pickMode('hit'));
    expect(hand(m, 1)).toBe('5H 6H 9S');
    expect(m.table.seats[1]!.talisman).toBeNull();
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action', hit: true, stand: true }]);
  });

  it('makes them use their skill and pay for it, choosing everything, from the backs of their cards', () => {
    const m = haunted();
    say(m, 0, pickMode('skill'));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'puppet', puppet: 1, choices: { kind: 'seats', count: 2 } }]);
    say(m, 0, pickSeat(1, 3));
    expect([uses(m, 0), uses(m, 1)]).toEqual([0, 1]);
    // Seat 1's card is chosen for them. The host still chooses its own.
    expect(m.asks).toMatchObject([{ seat: 0, step: 'reveal', puppet: 1, choices: { cards: m.table.seats[1]!.hand.map((c) => c.id) } }, { seat: 3, step: 'reveal' }]);
    expect(viewOf(m.state, 0).seats[1]!.hand.map((c) => c.face)).toEqual([null, null]);
    say(m, 0, pickCard(cardId(m, 1, '6H')));
    say(m, 3, pickCard(cardId(m, 3, 'TC')));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'boost', puppet: 1 }]);
    say(m, 0, pickCard(cardId(m, 1, '6H')));
    expect(m.table.seats[1]!.hand[1]).toMatchObject({ bonus: 4 });
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
  });

  it.each([
    ['reacts to others', 'latKeo'],
    ['works by itself', 'liDon'],
  ] as const)('does not offer a skill that %s', (_, id) => {
    const m = haunted(1, { skills: ['quyNhap', id, 'traHang', 'traHang'] });
    expect(m.asks).toMatchObject([{ seat: 0, choices: { modes: ['hit'] } }]);
  });

  it('does not offer a skill without uses', () => {
    const m = rig({ hands: hands!, skills });
    m.table.seats[1]!.uses = 0;
    say(m, 0, skill([1]));
    say(m, 0, stand);
    expect(m.asks).toMatchObject([{ seat: 0, choices: { modes: ['hit'] } }]);
  });

  it('makes the host battle somebody first', () => {
    const m = haunted(3);
    expect(m.asks).toMatchObject([{ seat: 0, puppet: 3, choices: { modes: ['hit', 'skill', 'battle'] } }]);
    say(m, 0, pickMode('battle'));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'puppet', puppet: 3, choices: { kind: 'seats', seats: [0, 1, 2], count: 1 } }]);
    m.takeOutput();
    say(m, 0, pickSeat(1));
    expect(kinds(m)).toContain('battleResolved');
    expect(m.table.seats.map((s) => s.battled)).toEqual([false, true, false, false]);
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [0, 2] }]);
  });

  it('falls off without doing anything when nobody decides in time, or there is nothing to decide', () => {
    const slow = haunted();
    slow.takeOutput();
    late(slow, 0);
    expect(only(events(slow), 'possessed')).toEqual([{ t: 'possessed', seat: 1, by: 0, deed: null }]);
    expect([hand(slow, 1), uses(slow, 1)]).toEqual(['5H 6H', 2]);
    expect(slow.asks).toMatchObject([{ seat: 1, kind: 'action' }]);

    const none = rig({ hands: hands!, skills: ['quyNhap', 'latKeo', 'traHang', 'traHang'] });
    say(none, 0, skill([1]));
    none.state.deck.length = 0;
    none.table.deckCount = 0;
    none.takeOutput();
    say(none, 0, stand);
    expect(only(events(none), 'possessed')).toMatchObject([{ deed: null }]);
    expect(none.asks).toMatchObject([{ seat: 1, kind: 'action', hit: false }]);
  });

  it('gets a use for its first time over 21 in a round, and only itself knows', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next: '9S', skills: ['quyNhap', 'xoaSo', 'choVay', 'traHang'] });
    const quiet = (): void => { while (m.asks[0]!.kind === 'react') say(m, m.asks[0]!.seat, pass); };
    m.takeOutput();
    say(m, 0, hit); // 27
    const gained = m.takeOutput().filter((o) => o.event.t === 'usesHidden');
    expect(gained.map((o) => o.views.map((v) => v !== null))).toEqual([[true, false, false, false, false]]);
    expect([0, 1, 4].map((v) => viewOf(m.state, v).seats[0]!.uses)).toEqual([2, 1, 1]);
    say(m, 0, stand);
    quiet();
    say(m, 1, skill(cardId(m, 0, 'TS'))); // 17
    say(m, 1, stand);
    quiet();
    say(m, 2, skill([0])); // 20
    say(m, 2, pickCard(cardId(m, 2, 'TD')));
    say(m, 0, pickCard(cardId(m, 0, '9S')));
    say(m, 2, skill([1]));
    say(m, 2, pickCard(cardId(m, 2, '8D')));
    say(m, 1, pickCard(cardId(m, 1, '5H')));
    say(m, 2, skill([0])); // 23
    say(m, 2, pickCard(cardId(m, 2, 'TD')));
    say(m, 0, pickCard(cardId(m, 0, '9S')));
    expect(kinds(m)).not.toContain('usesHidden');
    expect(uses(m, 0)).toBe(2);
  });
});

describe('Xoá Sổ', () => {
  const skills: Four = ['xoaSo', 'traHang', 'hackNao', 'traHang'];
  const value = (m: Match, seat: number): number => {
    say(m, m.asks[0]!.seat, stand);
    while (m.asks[0]!.kind === 'action' && m.asks[0]!.stand) say(m, m.asks[0]!.seat, stand);
    m.takeOutput();
    say(m, 3, battle(seat));
    return only(events(m), 'battleResolved')[0]!.foeValue;
  };

  it('makes one of its own cards worth nothing', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next: '7S', skills });
    say(m, 0, hit); // 25
    say(m, 0, skill(cardId(m, 0, '7S')));
    expect(m.table.seats[0]!.hand.map((c) => c.zero === true)).toEqual([false, false, true]);
    expect(uses(m, 0)).toBe(0);
    expect(value(m, 0)).toBe(18);
  });

  it("strikes out somebody's hidden card, which stays hidden. Everyone sees which one", () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills });
    say(m, 0, skill(cardId(m, 2, 'TD')));
    for (const viewer of [0, 1, 3, 4]) {
      expect(viewOf(m.state, viewer).seats[2]!.hand).toMatchObject([{ face: null, faceUp: false, zero: true }, { face: null }]);
    }
    expect(value(m, 2)).toBe(8);
  });

  it('leaves it a card: four real ones and a struck one are ngũ linh', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next: '2S 3S 4H', skills });
    say(m, 0, skill(cardId(m, 0, 'TS')));
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    expect(points(m)).toEqual([5, 0, 0, 0]); // 8 2 3 4 and nothing
  });

  it('makes no xì dách: 21 out of two cards and a struck one pays nothing', () => {
    const m = rig({ hands: ['AS 9S', '5H 6H', 'TD 8D', 'TC 9C'], next: 'KS', skills });
    say(m, 0, hit);
    m.takeOutput();
    say(m, 0, skill(cardId(m, 0, '9S')));
    expect(kinds(m)).not.toContain('pointsGained');
    expect(value(m, 0)).toBe(21);
  });

  it('goes back to normal in the deck, and does not strike the same card twice', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills, rules: { uses: { ...DEFAULT_RULES.uses, xoaSo: 2 } } });
    const five = cardId(m, 1, '5H');
    say(m, 0, skill(five));
    const ask = askFor(m, 0);
    expect(ask.kind === 'action' && 'choices' in ask.skill && ask.skill.choices.kind === 'card' && ask.skill.choices.cards.includes(five)).toBe(false);
    say(m, 0, stand);
    say(m, 1, skill(five));
    expect(m.state.deck[0]).toEqual({ rank: 5, suit: 'H' });
  });

  it('cannot reach a dealt xì dách', () => {
    const m = rig({ hands: ['TS 8S', 'AH KH', 'TD 8D', 'TC 9C'], skills });
    const out = m.table.seats[1]!.hand.map((c) => c.id);
    for (const id of out) expect(isLegal(askFor(m, 0), skill(id))).toBe(false);
  });
});

describe('Biến Hình', () => {
  const skills: Four = ['bienHinh', 'traHang', 'hackNao', 'traHang'];
  const total = (own: string, next = '', hits = 0): { m: Match; value: number } => {
    const m = rig({ hands: [own, '5H 6H', 'TD 8D', 'TC 9C'], next, skills });
    for (let i = 0; i < hits; i++) say(m, 0, hit);
    say(m, 0, skill([0]));
    const at = m.table.seats[0]!.hand.length;
    expect(m.table.seats[0]!.hand[at - 1]).toMatchObject({ fake: true, face: { rank: 1 } });
    for (const s of [0, 1, 2]) say(m, s, stand);
    m.takeOutput();
    say(m, 3, battle(0));
    return { m, value: only(events(m), 'battleResolved')[0]!.foeValue };
  };

  it('turns 10 and 11 into 21, and 20 as well', () => {
    expect(total('4S 6S').value).toBe(21);
    expect(total('5S 6S').value).toBe(21);
    expect(total('TS KS').value).toBe(21);
  });

  it('takes 21 without an ace over it', () => {
    expect(total('TS 5S', '6S', 1).value).toBe(22);
  });

  it('is no card for a bonus: not for a xì dách, and not as the fifth', () => {
    const two = rig({ hands: ['8S 9S', 'TH 6H', 'TD 8D', 'TC 9C'], skills });
    say(two, 0, skill([1]));
    say(two, 0, stand);
    two.takeOutput();
    say(two, 1, skill(cardId(two, 1, '6H'))); // a ten and the fake ace
    expect(kinds(two)).not.toContain('pointsGained');

    const four = rig({ hands: ['2S 3S', '5H 6H', 'TD 8D', 'TC 9C'], next: '2C 3C 4C', skills });
    say(four, 0, hit), say(four, 0, hit);
    say(four, 0, skill([0]));
    expect(four.table.seats[0]!.hand).toHaveLength(5);
    expect(points(four)[0]).toBe(0);
    say(four, 0, hit); // five real ones
    expect(points(four)[0]).toBe(5);
  });

  it('does not pay for the same five cards again', () => {
    const m = rig({ hands: ['2S 3S', '5H 6H', 'TD 8D', 'TC 9C'], next: '2C 3C 4C', skills });
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    expect(points(m)[0]).toBe(5);
    m.takeOutput();
    say(m, 0, skill([0]));
    expect(kinds(m).filter((t) => t === 'pointsGained' || t === 'bonusRefused')).toEqual([]);
  });

  it('can go to anybody, even one who stood, but not to one who is out. Everyone sees it', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'AD KD', 'TC 9C'], skills: ['traHang', 'bienHinh', 'hackNao', 'traHang'] });
    say(m, 0, stand);
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { seats: [0, 1, 3] } } });
    say(m, 1, skill([0]));
    for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[0]!.hand[2]).toMatchObject({ fake: true, faceUp: false, face: { rank: 1 } });
  });

  it('can be swapped and stolen like any card, and breaks instead of going into the deck', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills: ['bienHinh', 'traHang', 'daoLua', 'gatGio'] });
    say(m, 0, skill([1]));
    say(m, 0, stand);
    const fake = m.table.seats[1]!.hand[2]!.id;
    say(m, 1, stand);
    say(m, 2, skill([1]));
    say(m, 1, pickCard(fake));
    say(m, 2, pickCard(cardId(m, 2, '8D')));
    say(m, 2, pickCard(fake));
    expect(m.table.seats[2]!.hand.map((c) => c.fake === true)).toEqual([false, true]);
    expect(wholePack(m)).toBe(52);
  });

  it.each([['Giả Kim Thuật', 'traHang'], ['Giấu Bài', 'gatGio']] as const)('breaks when %s sends it away', (_, id) => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills: ['bienHinh', id, 'hackNao', 'traHang'] });
    say(m, 0, skill([1]));
    say(m, 0, stand);
    const before = m.table.deckCount;
    m.takeOutput();
    say(m, 1, skill(m.table.seats[1]!.hand[2]!.id));
    expect(kinds(m)).toContain('fakeBroken');
    expect([hand(m, 1), m.table.deckCount, m.state.deck.length, wholePack(m)]).toEqual(['5H 6H', before, before, 52]);
  });
});

describe('Khô Máu', () => {
  const skills: Four = ['khoMau', 'traHang', 'hackNao', 'traHang'];
  /** Seat 0 challenges seat 1, who has `purse` points. */
  const challenge = (hands: Setup['hands'], purse = 5): Match => {
    const m = rig({ hands: hands!, skills, points: [3, purse, 0, 0] });
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { seats: [1, 2] } } }); // never the host
    say(m, 0, skill([1]));
    expect(m.asks).toMatchObject([{ seat: 1, step: 'duel', choices: { modes: ['accept', 'fold'] } }]);
    return m;
  };
  const finish = (m: Match): TableEvent[] => {
    for (const s of [0, 1, 2]) say(m, s, stand);
    m.takeOutput();
    for (const s of [0, 1, 2]) say(m, 3, battle(s));
    const all = events(m);
    return all.slice(0, all.findIndex((e) => e.t === 'roundEnded') + 1);
  };

  it('settles an accepted duel after every battle, for two points', () => {
    const m = challenge(['TS 9S', 'TH 7H', 'TD 8D', 'TC 8C']);
    say(m, 1, pickMode('accept'));
    const seen = finish(m);
    expect(seen.map((e) => e.t).filter((t) => /battleResolved|duel/.test(t))).toEqual(['battleResolved', 'battleResolved', 'battleResolved', 'duelStarted', 'duelResolved']);
    expect(only(seen, 'duelResolved')).toMatchObject([{ by: 0, foe: 1, byValue: 19, foeValue: 17, winner: 0 }]);
    expect(only(seen, 'pointsMoved')).toMatchObject([{ from: 1, to: 0, amount: 2, reason: 'duel' }]);
    expect(only(seen, 'roundEnded')).toHaveLength(1);
    expect(points(m)).toEqual([3 + 2 + 2, 5 - 2, 1, 2 + 1]);
  });

  it('can be lost by the one who asked for it', () => {
    const m = challenge(['TS 7S', 'TH 9H', 'TD 8D', 'TC 8C']);
    say(m, 1, pickMode('accept'));
    expect(only(finish(m), 'pointsMoved')).toMatchObject([{ from: 0, to: 1, amount: 2 }]);
  });

  it('costs a point to back out of, and backing out is what a slow player does', () => {
    for (const answer of ['fold', 'late']) {
      const m = challenge(['TS 9S', 'TH 7H', 'TD 8D', 'TC 8C']);
      if (answer === 'late') late(m, 1, 0);
      else say(m, 1, pickMode('fold'));
      expect(points(m)).toEqual([4, 4, 0, 0]);
      expect(only(finish(m), 'duelResolved')).toEqual([]);
    }
  });

  it('moves nothing on a tie, and two hands over 21 tie', () => {
    const m = challenge(['TS 9S', 'TH 9H', 'TD 8D', 'TC 8C']);
    say(m, 1, pickMode('accept'));
    const seen = finish(m);
    expect(only(seen, 'duelResolved')).toMatchObject([{ winner: null }]);
    expect(only(seen, 'pointsMoved')).toEqual([]);
  });

  it.each([[0, 0], [1, 1]])('takes from somebody with %i points no more than %i', (purse, taken) => {
    const duel = challenge(['TS 9S', 'TH 7H', 'TD 8D', 'TC 8C'], purse);
    say(duel, 1, pickMode('accept'));
    finish(duel);
    expect(points(duel)).toEqual([5 + taken, 0, 1, 3]);

    const fold = challenge(['TS 9S', 'TH 7H', 'TD 8D', 'TC 8C'], purse);
    say(fold, 1, pickMode('fold'));
    expect(points(fold)).toEqual([3 + taken, 0, 0, 0]);
  });

  describe('as the host', () => {
    const start = (hands: Setup['hands'], points = [3, 0, 0, 0]): Match => {
      const m = rig({ hands: hands!, skills: ['traHang', 'traHang', 'hackNao', 'khoMau'], points });
      for (const s of [0, 1, 2]) say(m, s, stand);
      say(m, 3, skill([0]));
      expect(m.asks).toMatchObject([{ seat: 0, step: 'stake', choices: { modes: ['accept', 'fold'] } }]);
      return m;
    };

    it('battles for double, won or tied', () => {
      const won = start(['TS 7S', 'TH 7H', 'TD 8D', 'TC 9C']);
      say(won, 0, pickMode('accept'));
      expect(points(won)).toEqual([3, 0, 0, 4]);
      expect(won.table.seats[0]!.battled).toBe(true);
      const tied = start(['TS 9S', 'TH 7H', 'TD 8D', 'TC 9C']);
      say(tied, 0, pickMode('accept'));
      expect(points(tied)).toEqual([5, 0, 0, 2]);
      const lost = start(['TS 9S', 'TH 7H', 'TD 8D', 'TC 8C']);
      say(lost, 0, pickMode('accept'));
      expect(points(lost)).toEqual([7, 0, 0, 0]);
    });

    it('takes a point from whoever backs out, and that was their battle', () => {
      const m = start(['TS 7S', 'TH 7H', 'TD 8D', 'TC 9C']);
      m.takeOutput();
      say(m, 0, pickMode('fold'));
      expect(kinds(m)).toEqual(['battleFolded', 'pointsMoved']);
      expect(points(m)).toEqual([2, 0, 0, 1]);
      expect(m.asks).toMatchObject([{ seat: 3, battle: [1, 2] }]);
    });

    it('battles anyway when they are too slow', () => {
      const m = start(['TS 7S', 'TH 7H', 'TD 8D', 'TC 9C']);
      late(m, 0, 0.9);
      expect(points(m)).toEqual([3, 0, 0, 4]);
    });

    it('does not double what a hand pays by itself', () => {
      const m = rig({ hands: ['2S 3S', 'TH 7H', 'TD 8D', 'TC 7C'], next: '2C 3C 4C', skills: ['hackNao', 'traHang', 'hackNao', 'khoMau'] });
      for (let i = 0; i < 3; i++) say(m, 0, hit);
      for (const s of [0, 1, 2]) say(m, s, stand);
      say(m, 3, skill([0]));
      say(m, 0, pickMode('accept'));
      expect(points(m)).toEqual([5, 0, 0, 4]);
    });
  });
});

describe('Chém Đầu', () => {
  const skills: Four = ['chemDau', 'traHang', 'hackNao', 'traHang'];
  /** Raised by `by`, and the host is about to battle seat 2. */
  const strike = (hands: Setup['hands'], next: string, more: Setup = {}): Match => {
    const m = rig({ hands: hands!, next, skills, ...more });
    const by = m.table.seats.findIndex((s) => s.skill === 'chemDau');
    for (const s of [0, 1, 2]) {
      if (s === by) say(m, s, skill('raise'));
      say(m, s, stand);
    }
    if (by === 3) say(m, 3, skill('raise'));
    expect(m.table.scythe).toBe(by);
    m.takeOutput();
    say(m, 3, battle(2));
    return m;
  };
  const swing = (m: Match) => {
    const out = m.takeOutput();
    const swung = out.find((o) => o.event.t === 'scytheSwung')!.event as Extract<TableEvent, { t: 'scytheSwung' }>;
    return { out, checked: swung.checked, cuts: swung.cuts.map((c) => [c.seat, show([c.face])]) };
  };

  it('is announced, and strikes the best hand right before the first battle', () => {
    const m = strike(['TS 5S', 'TH 9H', 'TD 8D', 'TC 7C'], '2S');
    const { out, checked, cuts } = swing(m);
    expect(kindsOf(out)).not.toContain('battleStarted');
    expect(checked).toEqual([0, 1, 2]);
    expect(cuts).toEqual([[1, 'TH']]);
    expect(hand(m, 1)).toBe('9H 2S');
    expect(m.table.severed).toMatchObject({ by: 0, cards: [{ face: { rank: 10, suit: 'H' }, faceUp: true }] });
    expect(m.table.scythe).toBeNull();
  });

  it('shows the new card to nobody but its owner', () => {
    const m = strike(['TS 5S', 'TH 9H', 'TD 8D', 'TC 7C'], '2S');
    const out = m.takeOutput();
    const drawn = out.find((o) => o.event.t === 'cardDrawn')!;
    expect(drawn.views.map((v) => (v as { face: unknown }).face !== null)).toEqual([false, true, false, false, false]);
    for (const viewer of [0, 2, 3, 4]) {
      const sent = JSON.stringify([out.map((o) => o.views[viewer]), viewOf(m.state, viewer)]);
      expect(sent).not.toContain(JSON.stringify(cards('2S')[0]));
    }
  });

  it('can be the end of them', () => {
    const m = rig({ hands: ['TS 5S', '7C 7H', 'TD 8D', 'TC 6C'], next: '5D KS', skills });
    say(m, 0, skill('raise')), say(m, 0, stand);
    say(m, 1, hit), say(m, 1, stand), say(m, 2, stand); // 19
    say(m, 3, battle(2));
    late(m, 0);
    m.takeOutput();
    say(m, 3, battle(1));
    expect(only(events(m), 'battleResolved')).toMatchObject([{ foeValue: 22, winner: 3 }]);
  });

  it('hits everyone who is tied', () => {
    const m = strike(['TS 5S', 'TH 9H', 'KD 9D', 'TC 7C'], '2S 3S');
    expect(swing(m).cuts).toEqual([[1, 'TH'], [2, 'KD']]);
    expect([hand(m, 1), hand(m, 2)]).toEqual(['9H 2S', '9D 3S']);
  });

  it('hits its owner too, who then gets nothing', () => {
    const m = strike(['TS 9S', 'TH 8H', 'KD 9D', 'TC 7C'], '2S 3S');
    const { out, cuts } = swing(m);
    expect(cuts).toEqual([[0, 'TS'], [2, 'KD']]);
    expect(kindsOf(out)).toEqual(expect.arrayContaining(['severedBuried', 'battleResolved']));
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action' }]);
  });

  it('counts an ace as the highest card', () => {
    const m = strike(['TS 5S', 'AH 9H', 'TD 8D', 'TC 7C'], '2S');
    expect(swing(m).cuts).toEqual([[1, 'AH']]);
  });

  it('does nothing when every hand is over 21', () => {
    const m = rig({ hands: ['TS 6S', 'TH 7H', 'TD 8D', 'TC 7C'], next: '9S 9H 9D', skills: ['chemDau', 'hackNao', 'hackNao', 'traHang'] });
    say(m, 0, skill('raise'));
    for (const s of [0, 1, 2]) say(m, s, hit), say(m, s, stand);
    m.takeOutput();
    say(m, 3, battle(2));
    const { out, checked, cuts } = swing(m);
    expect([checked, cuts]).toEqual([[0, 1, 2], []]);
    expect(kindsOf(out)).not.toContain('severedBuried');
    expect(kindsOf(out)).toContain('battleResolved');
  });

  it('looks at the host as well when the host has raised it', () => {
    const m = strike(['TS 5S', 'TH 7H', 'TD 8D', 'TC 9C'], '2S', { skills: ['traHang', 'traHang', 'hackNao', 'chemDau'] });
    const { checked, cuts } = swing(m);
    expect(checked).toEqual([0, 1, 2, 3]);
    expect(cuts).toEqual([[3, 'TC']]);
    const other = strike(['TS 5S', 'TH 7H', 'TD 8D', 'TC 7C'], '2S', { skills: ['traHang', 'traHang', 'hackNao', 'chemDau'] });
    expect(swing(other).cuts).toEqual([[2, 'TD']]);
    expect(other.asks).toMatchObject([{ seat: 3, step: 'claim' }]);
  });

  it('may trade one of its cards for one that was cut off, even from over 21', () => {
    const m = rig({ hands: ['TS 6S', 'TH 9H', '9C 9D', 'TC 7C'], next: '8S 2S', skills });
    say(m, 0, skill('raise'));
    say(m, 0, hit); // 24
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, battle(2));
    const [severed] = m.table.severed!.cards;
    expect(m.asks).toMatchObject([{ seat: 0, step: 'claim', optional: true, choices: { cards: [severed!.id] } }]);
    say(m, 0, pickCard(severed!.id));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'give', optional: true }]);
    m.takeOutput();
    say(m, 0, pickCard(cardId(m, 0, '8S')));
    expect(hand(m, 0)).toBe('TS 6S TH');
    expect(bottomOf(m)).toBe('8S');
    expect(kinds(m)).toEqual(expect.arrayContaining(['cardReturned', 'severedTaken', 'battleResolved']));
    expect(wholePack(m)).toBe(52);
  });

  it('leaves it at that when nobody answers, and the cards go under the deck', () => {
    const [none, half] = [0, 1].map(() => strike(['TS 5S', 'TH 9H', 'TD 8D', 'TC 7C'], '2S')) as [Match, Match];
    late(none, 0);
    say(half, 0, pickCard(half.table.severed!.cards[0]!.id));
    late(half, 0);
    for (const m of [none, half]) {
      expect(hand(m, 0)).toBe('TS 5S');
      expect([bottomOf(m), m.table.severed, wholePack(m)]).toEqual(['TH', null, 52]);
      expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [0, 1] }]);
    }
  });

  it('cuts off a fake ace like any other card. It can be taken, or it is gone', () => {
    const start = (): Match => {
      const m = rig({ hands: ['TS 5S', '3H 7H', 'TD 8D', 'TC 7C'], next: '2S', skills: ['chemDau', 'bienHinh', 'hackNao', 'traHang'] });
      say(m, 0, skill('raise'));
      say(m, 0, stand);
      say(m, 1, skill([1])); // 21
      say(m, 1, stand), say(m, 2, stand);
      say(m, 3, battle(2));
      return m;
    };
    const taken = start();
    const [fake] = taken.table.severed!.cards;
    expect(fake).toMatchObject({ fake: true });
    say(taken, 0, pickCard(fake!.id));
    say(taken, 0, pickCard(cardId(taken, 0, '5S')));
    expect(taken.table.seats[0]!.hand.map((c) => c.fake === true)).toEqual([false, true]);
    const left = start();
    const before = left.table.deckCount;
    late(left, 0);
    expect([left.table.deckCount, left.state.deck.length, wholePack(left)]).toEqual([before, before, 52]);
  });

  it('cannot be raised twice, or once the battles have begun', () => {
    const m = rig({ hands: ['TS 9S', 'TH 8H', 'KD 9D', 'TC 7C'], skills: ['traHang', 'traHang', 'hackNao', 'chemDau'], rules: { uses: { ...DEFAULT_RULES.uses, chemDau: 2 } } });
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, skill('raise'));
    expect(askFor(m, 3)).toMatchObject({ skill: { blocked: 'noTarget' } });
    say(m, 3, battle(0));
    late(m, 3);
    expect(askFor(m, 3)).toMatchObject({ kind: 'action', battle: [1, 2], skill: { blocked: 'noTarget' } });
  });
});

describe('Suy Luận', () => {
  const skills: Four = ['hackNao', 'suyLuan', 'traHang', 'traHang'];
  /** Seat 1 accuses seat 0, who has drawn `next`. */
  const accuse = (guess: 'bust' | 'alive' | 'liar', next: string, more: Setup = {}): Match => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next, skills, points: [1, 0, 0, 0], ...more });
    const quiet = (): void => { while (m.asks[0]!.kind === 'react') say(m, m.asks[0]!.seat, pass); };
    quiet();
    say(m, 0, hit);
    quiet();
    say(m, 0, stand);
    quiet();
    m.takeOutput();
    say(m, 1, skill([0]));
    expect(m.asks).toMatchObject([{ seat: 1, step: 'guess', target: 0, choices: { modes: ['bust', 'alive', 'liar'] } }]);
    say(m, 1, pickMode(guess));
    return m;
  };
  const verdict = (m: Match) => only(events(m), 'accused').map(({ guess, right }) => [guess, right]);

  it('takes a point from somebody who is over 21, and tells everyone', () => {
    const m = accuse('bust', '9S');
    const said = m.takeOutput().find((o) => o.event.t === 'accused')!;
    expect(said.views).toEqual(Array(5).fill({ t: 'accused', seat: 1, target: 0, guess: 'bust', right: true }));
    expect(points(m)).toEqual([0, 1, 0, 0]);
    expect(askFor(m, 1).kind).toBe('action');
  });

  it('takes nothing from somebody who has nothing', () => {
    expect(points(accuse('bust', '9S', { points: [0, 0, 0, 0] }))).toEqual([0, 0, 0, 0]);
  });

  it('puts one of its own cards under the deck when somebody is not over 21 as it said', () => {
    const m = accuse('alive', '2S');
    expect(verdict(m)).toEqual([['alive', true]]);
    expect(m.asks).toMatchObject([{ seat: 1, step: 'toss' }]);
    say(m, 1, pickCard(cardId(m, 1, '6H')));
    expect([hand(m, 1), bottomOf(m)]).toEqual(['5H', '6H']);
  });

  const lying: Setup = { skills: ['liDon', 'suyLuan', 'traHang', 'traHang'], disguise: 'latKeo' };

  it('finds out Quyết Đấu, which is then no good any more', () => {
    const m = accuse('liar', '2S', lying);
    const seen = events(m);
    expect(only(seen, 'unmasked')).toMatchObject([{ seat: 0, skill: 'liDon' }]);
    expect(only(seen, 'usesLost')).toHaveLength(1);
    expect(viewOf(m.state, 2).seats[0]).toMatchObject({ skill: 'liDon', uses: 0 });
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]); // no card goes away
    say(m, 1, stand), say(m, 2, stand);
    say(m, 3, battle(2));
    m.takeOutput();
    m.table.seats[3]!.hand[0]!.bonus = 1; // 20 against 20, plus one
    say(m, 3, battle(0));
    expect(kinds(m)).not.toContain('rematch');
  });

  it('only finds it out, and gets rid of a card, in a round with Quỷ Nhập', () => {
    const m = accuse('liar', '2S', { ...lying, skills: ['liDon', 'suyLuan', 'quyNhap', 'traHang'] });
    const seen = events(m);
    expect(only(seen, 'unmasked')).toHaveLength(1);
    expect(only(seen, 'usesLost')).toEqual([]);
    expect(uses(m, 0)).toBe(1);
    expect(m.asks).toMatchObject([{ seat: 1, step: 'toss' }]);
  });

  it.each([['bust', '2S', {}], ['alive', '9S', {}], ['liar', '2S', {}]] as const)('has to show a card after a wrong "%s"', (guess, next, more) => {
    const m = accuse(guess, next, more);
    expect(verdict(m)).toEqual([[guess, false]]);
    expect(m.asks).toMatchObject([{ seat: 1, step: 'expose' }]);
    expect(points(m)).toEqual([1, 0, 0, 0]);
    if (guess === 'bust') late(m, 1, 0.9);
    else say(m, 1, pickCard(cardId(m, 1, '6H')));
    expect(m.table.seats[1]!.hand.map((c) => c.faceUp)).toEqual([false, true]);
    expect(show(viewOf(m.state, 4).seats[1]!.hand.map((c) => c.face))).toBe('-- 6H');
  });

  it('asks the very same questions about somebody in disguise', () => {
    const [honest, liar] = [{}, lying].map((more) => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills, ...more });
      say(m, 0, stand);
      const menu = askFor(m, 1);
      say(m, 1, skill([0]));
      return [menu, askFor(m, 1)].map((a) => ({ ...a, id: 0 }));
    });
    expect(honest).toEqual(liar);
  });

  it('can say it only once about each player', () => {
    const m = accuse('alive', '2S');
    say(m, 1, pickCard(cardId(m, 1, '6H')));
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { seats: [2, 3] } } });
    expect(m.submit(askFor(m, 1).id, skill([0]))).toBe(false);
  });

  it('has nothing to say about somebody whose cards everyone has seen, or who is out', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'AD KD', 'TC 9C'], skills });
    m.table.seats[0]!.hand.forEach((c) => (c.faceUp = true));
    say(m, 0, stand);
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { seats: [3] } } });
    const almost = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills });
    almost.table.seats[0]!.hand[0]!.faceUp = true;
    say(almost, 0, stand);
    expect(askFor(almost, 1)).toMatchObject({ skill: { choices: { seats: [0, 2, 3] } } });
  });
});

describe('Tiên Tri', () => {
  const skills: Four = ['tienTri', 'latKeo', 'traHang', 'traHang'];
  const look = (): Match => {
    const m = rig({ hands: ['2H 3H', '5H 6H', 'TD 8D', 'TC 9C'], next: '7S 8S 9S JS', skills });
    m.takeOutput();
    say(m, 0, skill('light'));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'sort', choices: { kind: 'sort', count: 2 }, faces: cards('7S 8S') }]);
    return m;
  };

  it('is the only one to see the next two cards', () => {
    const { views } = look().takeOutput().find((o) => o.event.t === 'deckPeeked')!;
    expect(views.map((v) => (v as { faces: unknown }).faces !== null)).toEqual([true, false, false, false, false]);
  });

  it('can leave both on top, the other way round, and draws nothing', () => {
    const m = look();
    say(m, 0, sort([1, 0], []));
    expect([topOf(m, 3), hand(m, 0)]).toEqual(['8S 7S 9S', '2H 3H']);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
  });

  it('draws one for one that goes to the bottom, and that is a draw like any other', () => {
    const m = look();
    m.takeOutput();
    say(m, 0, sort([1], [0]));
    expect(hand(m, 0)).toBe('2H 3H 8S');
    expect([topOf(m), bottomOf(m)]).toEqual(['9S', '7S']);
    const out = m.takeOutput();
    expect(out.find((o) => o.event.t === 'deckSorted')!.views).toMatchObject([{ bottom: 1, top: cards('8S') }, ...Array(4).fill({ bottom: 1, top: null })]);
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'react', skill: 'latKeo', about: { seat: 0 } }]);
  });

  it('draws two for two, one after the other', () => {
    const m = look();
    say(m, 0, sort([], [1, 0]));
    expect(bottomOf(m, 2)).toBe('7S 8S'); // the last one named lies at the very bottom
    expect(hand(m, 0)).toBe('2H 3H 9S');
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'react' }]); // the second card waits for this
    say(m, 1, pass);
    expect(hand(m, 0)).toBe('2H 3H 9S JS');
    say(m, 1, pass);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
  });

  it('leaves them as they were when the clock runs out', () => {
    const m = look();
    late(m, 0);
    expect([topOf(m, 3), hand(m, 0), uses(m, 0)]).toEqual(['7S 8S 9S', '2H 3H', 2]);
  });
});

describe('Tố Giác', () => {
  const hands: Setup['hands'] = ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'];
  /** Seat 2 can cancel, and has already dropped its third card. */
  const watched = (id: SkillId, more: Setup = {}): Match => {
    const m = rig({ hands: hands!, next: '2D 7S', skills: [id, 'traHang', 'batBai', 'traHang'], points: [5, 5, 5, 5], ...more });
    if (id === 'chiemHuu') say(m, 0, pickSeat(1));
    say(m, 2, pickCard(cardId(m, 2, '2D')));
    m.takeOutput();
    return m;
  };
  const cancel = (m: Match): string[] => {
    expect(m.asks).toMatchObject([{ seat: 2, kind: 'react', skill: 'batBai' }]);
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    const seen = kinds(m);
    expect(seen).toContain('skillCancelled');
    return seen;
  };

  it.each([
    ['chiemHuu', (m: Match) => skill(cardId(m, 0, 'TS')), ['crushShown', 'cardsSwapped']],
    ['quyNhap', () => skill([1]), ['talismanSet']],
    ['xoaSo', (m: Match) => skill(cardId(m, 1, 'KH')), ['cardVoided']],
    ['bienHinh', () => skill([0]), ['fakeAdded']],
    ['khoMau', () => skill([1]), ['duelAnswered', 'pointsMoved']],
    ['chemDau', () => skill('raise'), ['scytheRaised']],
    ['suyLuan', () => skill([1]), ['accused']],
    ['tienTri', () => skill('light'), ['deckPeeked', 'deckSorted']],
  ] as const)('cancels %s, and what was paid for it is gone', (id, use, without) => {
    const m = watched(id);
    const before = uses(m, 0);
    say(m, 0, use(m));
    const seen = cancel(m);
    for (const t of without) expect(seen).not.toContain(t);
    expect(uses(m, 0)).toBe(before - 1);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
    expect(points(m)).toEqual([5, 5, 5, 5]);
  });

  it('cancels a talisman that comes right before a turn', () => {
    const m = watched('quyNhap');
    say(m, 0, stand);
    say(m, 0, pickSeat(1));
    expect(cancel(m)).not.toContain('talismanSet');
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
  });

  it('cancels the raise of a host with Khô Máu, and the battle is still to come', () => {
    const m = rig({ hands: hands!, next: '2D 7S', skills: ['traHang', 'traHang', 'batBai', 'khoMau'] });
    say(m, 2, pickCard(cardId(m, 2, '2D')));
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, skill([0]));
    cancel(m);
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [0, 1, 2], skill: { blocked: 'noUses' } }]);
  });

  it('cancels a skill that somebody is made to use', () => {
    const m = rig({ hands: hands!, next: '2D 7S', skills: ['quyNhap', 'bienHinh', 'batBai', 'traHang'] });
    say(m, 2, pickCard(cardId(m, 2, '2D')));
    say(m, 0, skill([1]));
    say(m, 2, pass);
    say(m, 0, stand);
    say(m, 0, pickMode('skill'));
    say(m, 0, pickSeat(3));
    cancel(m);
    expect(uses(m, 1)).toBe(1);
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
  });

  it('is not asked about what is free: a swap after a battle, a use for going over 21', () => {
    const love = rig({ hands: ['TS 7S', '9H 6H', 'TD 4D', 'TC 9C'], next: '2D', skills: ['chiemHuu', 'traHang', 'batBai', 'traHang'] });
    say(love, 0, pickSeat(1));
    say(love, 2, pickCard(cardId(love, 2, '2D')));
    for (const s of [0, 1, 2]) say(love, s, stand);
    say(love, 3, battle(1));
    expect(love.asks.map((a) => [a.seat, a.kind])).toEqual([[0, 'pick'], [1, 'pick']]);

    const bust = watched('quyNhap', { next: '2D 9S' });
    say(bust, 0, hit);
    expect(kinds(bust)).toContain('usesHidden');
    expect(bust.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
  });
});
