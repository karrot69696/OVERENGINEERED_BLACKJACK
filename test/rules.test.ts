import { describe, expect, it } from 'vitest';
import { handValue, type Face } from '../src/engine/index.ts';
import { askFor, battle, cardId, cards, events, gains, hand, hit, pickCard, points, rig, say, skill, stand } from './helpers.ts';

const value = (text: string, bonus = 0): number =>
  handValue(cards(text).map((face: Face, i) => ({ face, bonus: i === 0 ? bonus : 0 })));

describe('hand value', () => {
  it.each([
    ['AS KH', 21],
    ['AS AH', 21],
    ['AS AH KD', 21], // 10 + 1 + 10. The original counted this as 22.
    ['AS AH AD', 21], // 10 + 10 + 1
    ['AS 9H AD', 21],
    ['AS 5H 9D', 15],
    ['AS TH KD', 21],
    ['KS QH JD', 30],
    ['2S 3H', 5],
    ['', 0],
  ])('%s is %i', (text, expected) => expect(value(text)).toBe(expected));

  it('adds boosts on top', () => {
    expect(value('5S 6H', 10)).toBe(21);
    expect(value('AS 9H', 4)).toBe(14); // ace drops to 1 to stay under 21
  });
});

describe('dealing', () => {
  it('starts left of the host and leaves the host for last', () => {
    const m = rig({ host: 1, hands: ['2S 3S', '4S 5S', '6S 7S', '8S 9S'] });
    const deals = events(m).flatMap((e) => (e.t === 'cardDrawn' ? [e.seat] : []));
    expect(deals).toEqual([2, 3, 0, 1, 2, 3, 0, 1]);
    expect(m.asks[0]!.seat).toBe(2);
  });

  it('pays a dealt blackjack 3, skips that turn and that battle', () => {
    const m = rig({ hands: ['AS KS', '5S 6S', '7S 8S', '9S TS'] });
    expect(points(m)).toEqual([3, 0, 0, 0]);
    expect(m.table.seats[0]!.status).toBe('out');
    expect(m.table.seats[0]!.hand.every((c) => c.faceUp)).toBe(true);
    say(m, 1, stand);
    say(m, 2, stand);
    expect(askFor(m, 3)).toMatchObject({ battle: [1, 2], stand: false });
  });

  it('pays the host 6 for a dealt blackjack and ends the round, and still pays the others', () => {
    const m = rig({ hands: ['AS KS', '5S 6S', '7S 8S', 'AD KD'] });
    expect(m.table.round).toBe(2);
    expect(m.table.host).toBe(0);
    expect(gains(m)).toEqual([3, 0, 0, 6]);
  });

  it('skips the host turn when every player was dealt a blackjack', () => {
    const m = rig({ hands: ['AS KS', 'AH KH', 'AD KD', '9S TS'] });
    expect(m.table.round).toBe(2);
    expect(gains(m)).toEqual([3, 3, 3, 0]);
  });
});

describe('turns', () => {
  it('goes player by player, then the host battles each player once', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'] });
    for (const seat of [0, 1, 2]) {
      expect(askFor(m, seat)).toMatchObject({ kind: 'action', stand: true, battle: [] });
      say(m, seat, stand);
    }
    say(m, 3, battle(2));
    expect(points(m)).toEqual([0, 0, 2, 0]); // 20 beats 19
    expect(askFor(m, 3)).toMatchObject({ battle: [0, 1] });
    say(m, 3, battle(0));
    say(m, 3, battle(1));
    expect(gains(m)).toEqual([0, 0, 2, 4]);
    expect(m.table.round).toBe(2);
    expect(m.table.host).toBe(0);
  });

  it('ties pay both sides 1, and two busts tie', () => {
    const m = rig({
      hands: ['TS 9S', 'TH 6H', '2D 3D', 'TC 9C'],
      next: '7S KS',
    });
    say(m, 0, stand);
    say(m, 1, hit); // 23
    say(m, 1, stand);
    say(m, 2, stand);
    say(m, 3, battle(0));
    expect(points(m)).toEqual([1, 0, 0, 1]);
    say(m, 3, hit); // 29
    say(m, 3, battle(1));
    expect(points(m)).toEqual([1, 1, 0, 2]);
    say(m, 3, battle(2)); // 5 is not worth more than a bust
    expect(gains(m)).toEqual([1, 1, 1, 3]);
  });

  /** One battle, of which the values are known. */
  const fight = (mine: string, hosts: string, next = '', hits = 0) => {
    const m = rig({ hands: [mine, 'TH 8H', 'TD 8D', hosts], next });
    for (let i = 0; i < hits; i++) say(m, 0, hit);
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    m.takeOutput();
    say(m, 3, battle(0));
    return events(m).find((e) => e.t === 'battleResolved')!;
  };

  it.each([
    ['a player needs 16', 'TS 5S', '9C 5C', [3, 0], null], // 15 against 14
    ['and the host 15', 'TS 5S', 'TC 5C', [0], 3],
    ['16 is enough', 'TS 6S', '9C 5C', [3], 0],
    ['too few points still lose to a good hand', '2S 3S', 'TC 9C', [0], 3],
  ] as const)('a hand with too few points counts like a bust: %s', (_, mine, hosts, young, winner) => {
    expect(fight(mine, hosts)).toMatchObject({ young, winner });
  });

  it('has too few points and too many tie, too', () => {
    expect(fight('TS 9S', '9C 5C', '4H', 1)).toMatchObject({ foeValue: 23, young: [3], winner: null });
  });

  it('five cards are never too few points', () => {
    expect(fight('2S 3S', '9C 5C', '2H 3H 2D', 3)).toMatchObject({ foeValue: 12, hostValue: 14, young: [3], winner: 0 });
    expect(fight('2S 3S', 'TC 5C', '2H 3H 2D', 3)).toMatchObject({ foeValue: 12, hostValue: 15, young: [], winner: 3 });
    expect(fight('2S 3S', '9C 5C', '2H 3H', 2)).toMatchObject({ foeValue: 10, young: [3, 0], winner: null });
  });

  it('lets a player keep hitting after going bust', () => {
    const m = rig({ hands: ['TS 9S', '2H 3H', '2D 3D', '2C 3C'], next: 'KS KH' });
    say(m, 0, hit);
    say(m, 0, hit);
    expect(hand(m, 0)).toBe('TS 9S KS KH');
    expect(askFor(m, 0)).toMatchObject({ hit: true, stand: true });
  });

  it('stops hitting at eleven cards, and leaves the deck for the others', () => {
    const m = rig({ hands: ['TS 9S', '2H 3H', '2D 3D', '2C 3C'] });
    for (let i = 0; i < 9; i++) say(m, 0, hit);
    expect(m.table.seats[0]!.hand).toHaveLength(11);
    expect(askFor(m, 0)).toMatchObject({ hit: false, stand: true });
    expect(() => say(m, 0, hit)).toThrow('illegal');
    say(m, 0, skill(m.table.seats[0]!.hand[0]!.id)); // Giả Kim Thuật makes room
    expect(askFor(m, 0)).toMatchObject({ hit: true });
    say(m, 0, stand);
    expect(askFor(m, 1)).toMatchObject({ hit: true });
  });

  it('refuses answers that are illegal, stale or from someone else', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'] });
    const { id } = askFor(m, 0);
    expect(m.submit(id, battle(3))).toBe(false);
    expect(m.submit(id, { do: 'pass' })).toBe(false);
    expect(m.submit(id + 1, stand)).toBe(false);
    expect(m.submit(id, stand)).toBe(true);
    expect(m.submit(id, stand)).toBe(false);
  });
});

describe('bonus hands', () => {
  it('five cards at 21 or less pay 5, once per set of cards', () => {
    const m = rig({ hands: ['2S 3S', 'TH 6H', 'TD KD', 'TC 9C'], next: '2H 3H 4H', skills: ['quayXe', 'hackNao', 'traHang', 'traHang'] });
    say(m, 0, hit);
    say(m, 0, hit);
    say(m, 0, hit);
    expect(points(m)).toEqual([5, 0, 0, 0]);
    expect(m.table.seats[0]!.hand.every((c) => c.faceUp)).toBe(true);
    // Going back in time to the very same cards is not a new hand.
    say(m, 0, skill('snapshot'));
    say(m, 0, hit);
    say(m, 0, skill('rewind'));
    expect(m.table.seats[0]!.hand).toHaveLength(5);
    expect(points(m)).toEqual([5, 0, 0, 0]);
  });

  it('a blackjack made during play pays 3 but is still battled', () => {
    const m = rig({ hands: ['AS 5S', 'TH 6H', 'TD KD', 'TC 9C'], next: 'KS' });
    say(m, 0, skill(cardId(m, 0, '5S')));
    say(m, 0, hit);
    expect(hand(m, 0)).toBe('AS KS');
    expect(points(m)).toEqual([3, 0, 0, 0]);
    say(m, 0, stand);
    say(m, 1, stand);
    say(m, 2, stand);
    expect(askFor(m, 3)).toMatchObject({ battle: [0, 1, 2] });
  });

  it('with the help of a skill, each of the two pays once a round, and only its owner hears about the next one', () => {
    const m = rig({ hands: ['AS 5S', 'TH 6H', 'TD KD', 'TC 9C'], next: 'KS QS 2H 3H 4H 5H 6D' });
    const swap = (card: string): void => (say(m, 0, skill(cardId(m, 0, card))), say(m, 0, hit));
    swap('5S');
    expect(points(m)[0]).toBe(3);
    m.takeOutput();
    swap('KS');
    expect(hand(m, 0)).toBe('AS QS');
    expect(points(m)[0]).toBe(3);
    expect(m.table.seats[0]!.hand[1]!.faceUp).toBe(false);
    const [refused, ...more] = m.takeOutput().filter((o) => o.event.t === 'bonusRefused');
    expect(more).toEqual([]);
    expect(refused!.event).toMatchObject({ seat: 0, hand: 'blackjack' });
    expect(refused!.views.map((v) => v !== null)).toEqual([true, false, false, false, false]);

    swap('QS');
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    expect(hand(m, 0)).toBe('AS 2H 3H 4H 5H');
    expect(points(m)[0]).toBe(8); // the first of the other kind
    swap('5H');
    expect(hand(m, 0)).toBe('AS 2H 3H 4H 6D');
    expect(points(m)[0]).toBe(8);
  });

  it('what a player was dealt or hits pays every time, and uses up nothing', () => {
    const m = rig({ hands: ['2S 3S', 'TH 6H', 'TD KD', 'TC 9C'], next: '2H 3H 4H 5H 6D' });
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    expect(points(m)[0]).toBe(5);
    for (const [card, total] of [['4H', 10], ['5H', 10]] as const) {
      say(m, 0, skill(cardId(m, 0, card)));
      say(m, 0, hit);
      expect(m.table.seats[0]!.hand).toHaveLength(5);
      expect(points(m)[0]).toBe(total);
    }
  });

  it('a card lost before your turn does not spoil what you hit in it', () => {
    const m = rig({ hands: ['TS 6S', 'JS 5S', 'TD KD', 'TC 9C'], next: 'AS AH', skills: ['traHang', 'batBai', 'hackNao', 'traHang'] });
    say(m, 1, pickCard(cardId(m, 1, '5S'))); // two out of three: made by a skill
    expect(points(m)[1]).toBe(3);
    say(m, 0, skill(cardId(m, 0, '6S')));
    say(m, 1, pickCard(cardId(m, 1, 'AS'))); // the price of Tố Giác
    say(m, 0, stand);
    expect(hand(m, 1)).toBe('JS');
    say(m, 1, hit);
    expect(hand(m, 1)).toBe('JS AH');
    expect(points(m)[1]).toBe(6);
  });
});

describe('winning', () => {
  const finish = (start: number[]) => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], points: start });
    for (const s of [0, 1, 2]) say(m, s, stand);
    for (const s of [0, 1, 2]) say(m, 3, battle(s)); // +4 to the host, +2 to seat 2
    return m;
  };

  it('ends at 15 or more with a single leader', () => {
    const m = finish([0, 0, 0, 11]);
    expect(m.table.winner).toBe(3);
    expect(m.asks).toEqual([]);
  });

  it('the highest score wins, not the first to pass 15', () => {
    expect(finish([15, 0, 0, 12]).table.winner).toBe(3);
  });

  it('plays another round when the lead is tied', () => {
    const m = finish([15, 0, 0, 11]);
    expect(m.table.winner).toBeNull();
    expect(events(m).find((e) => e.t === 'roundEnded')).toMatchObject({ overtime: true });
    expect(m.table.round).toBe(2);
  });

  it('keeps going below 15', () => {
    expect(finish([0, 0, 0, 10]).table.winner).toBeNull();
  });
});
