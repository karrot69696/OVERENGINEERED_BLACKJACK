import { describe, expect, it } from 'vitest';
import { describe as lineOf } from '../src/client/game/log.ts';
import { handValue, timeoutAnswer, unpaidOf, type EventOf, type Face, type Match, type Rules } from '../src/engine/index.ts';
import { askFor, battle, cardId, cards, events, gains, hand, hit, pickCard, points, rig, say, skill, stand } from './helpers.ts';
import { dice, playMatch } from './simulate.ts';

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

  it('pays a dealt blackjack 3 and skips that turn, but not that battle', () => {
    const m = rig({ hands: ['AS KS', '5S 6S', '7S 8S', '9S TS'] });
    expect(points(m)).toEqual([3, 0, 0, 0]);
    expect(m.table.seats[0]!.status).toBe('stood');
    expect(m.table.seats[0]!.hand.every((c) => c.faceUp)).toBe(true);
    say(m, 1, stand);
    say(m, 2, stand);
    expect(events(m).flatMap((e) => (e.t === 'turnStarted' ? [e.seat] : []))).toEqual([1, 2, 3]);
    expect(askFor(m, 3)).toMatchObject({ battle: [0, 1, 2], stand: false });
    say(m, 3, battle(0));
    expect(events(m).find((e) => e.t === 'battleResolved')).toMatchObject({ foe: 0, foeValue: 21, hostValue: 19, winner: 0 });
    expect(points(m)).toEqual([5, 0, 0, 0]);
  });

  it('a dealt blackjack is no better than any other 21', () => {
    const m = rig({ hands: ['AS KS', '5S 6S', '7S 8S', '9S 7D'], next: '5C' });
    say(m, 1, stand);
    say(m, 2, stand);
    say(m, 3, hit);
    say(m, 3, battle(0));
    expect(points(m)).toEqual([4, 0, 0, 1]);
  });

  it('pays the host 6 for a dealt blackjack and ends the round, and still pays the others', () => {
    const m = rig({ hands: ['AS KS', '5S 6S', '7S 8S', 'AD KD'] });
    expect(m.table.round).toBe(2);
    expect(m.table.host).toBe(0);
    expect(gains(m)).toEqual([3, 0, 0, 6]);
  });

  it('goes straight to the host when every player was dealt a blackjack', () => {
    const m = rig({ hands: ['AS KS', 'AH KH', 'AD KD', '9S TS'] });
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', hit: true, stand: false, battle: [0, 1, 2] }]);
    for (const seat of [0, 1, 2]) say(m, 3, battle(seat));
    expect(m.table.round).toBe(2);
    expect(gains(m)).toEqual([5, 5, 5, 0]);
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

  it('with the help of a skill, one hand a round pays, and only its owner hears about the next one', () => {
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
    expect(points(m)[0]).toBe(3); // and the other kind does not pay either
    expect(events(m).filter((e) => e.t === 'bonusRefused')).toMatchObject([{ hand: 'fiveCards' }]);
  });

  it('the first one a skill had a part in is the one that pays. If the next lies open, everybody hears that it does not', () => {
    const m = rig({ hands: ['2S 3S', 'TH 6H', 'TD KD', '9C 8C'], next: '9H AC TC 2H' });
    for (let i = 0; i < 4; i++) say(m, 0, hit);
    say(m, 0, skill(cardId(m, 0, '9H')));
    expect(hand(m, 0)).toBe('2S 3S AC TC 2H');
    expect(points(m)[0]).toBe(5);
    for (const card of ['2S', '3S', '2H']) say(m, 0, skill(cardId(m, 0, card)));
    expect(hand(m, 0)).toBe('AC TC');
    expect(points(m)[0]).toBe(5);
    const [refused] = m.takeOutput().filter((o) => o.event.t === 'bonusRefused');
    expect(refused!.views.every((v) => v !== null)).toBe(true);
    expect(lineOf(refused!.event, (seat) => `P${seat}`)!.text).toBe('Xì dách của P0 bị vô hiệu: +0 điểm');
    expect(unpaidOf(m.state, 0, 1)).toEqual({ hand: 'blackjack', why: 'enough' });
  });

  it('what was dealt or hit does not count towards that one', () => {
    const m = rig({ hands: ['2S 3S', 'TH 6H', 'TD KD', '9C 8C'], next: '2H AC TC 4D KS' });
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    expect(points(m)[0]).toBe(5); // by luck alone
    say(m, 0, skill(cardId(m, 0, 'TC')));
    say(m, 0, hit);
    expect(hand(m, 0)).toBe('2S 3S 2H AC 4D');
    expect(points(m)[0]).toBe(10); // with help, for the first time
  });

  it('starts anew with every round', () => {
    const m = rig({ hands: ['AS 5S', 'TH 6H', 'TD KD', 'TC 9C'], next: 'KS' });
    say(m, 0, skill(cardId(m, 0, '5S')));
    say(m, 0, hit);
    expect(m.state.helpedTo).toEqual([1, 0, 0, 0]);
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    for (const seat of [0, 1, 2]) say(m, 3, battle(seat));
    expect(m.table.round).toBe(2);
    expect([m.state.helpedTo, m.state.refusedHands]).toEqual([[0, 0, 0, 0], [[], [], [], []]]);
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

  it('says why a hand pays, also when its cards lie open already', () => {
    const m = rig({ hands: ['2S 3S', 'TH 6H', 'TD KD', '9C 8C'], next: '2H AC TC' });
    const lines = (): string[] => events(m).flatMap((e) => lineOf(e, (seat) => `P${seat}`)?.text ?? []);
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    expect(hand(m, 0)).toBe('2S 3S 2H AC TC');
    expect(lines().slice(-2)).toEqual(['P0 có ngũ linh!', 'P0 +5 điểm']);
    for (const card of ['2S', '3S', '2H']) say(m, 0, skill(cardId(m, 0, card)));
    expect(hand(m, 0)).toBe('AC TC');
    expect(lines().slice(-2)).toEqual(['P0 có xì dách!', 'P0 +3 điểm']);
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
  type Ended = EventOf<'roundEnded'>;
  const ended = (m: Match): Ended => events(m).find((e) => e.t === 'roundEnded')!;
  /** The fourth round is the first one after which everyone has been the host once. */
  const finish = (start: number[], { round = 4, overtime = false, rules = {} }: { round?: number; overtime?: boolean; rules?: Partial<Rules> } = {}) => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], points: start, rules });
    m.table.round = round;
    m.state.overtime = overtime;
    for (const s of [0, 1, 2]) say(m, s, stand);
    for (const s of [0, 1, 2]) say(m, 3, battle(s)); // +4 to the host, +2 to seat 2
    return m;
  };
  /** Nobody answers anything until this round is over, or the match. */
  const sleepThrough = (m: Match): void => {
    const { round } = m.table;
    while (m.asks.length > 0 && m.table.round === round) say(m, m.asks[0]!.seat, timeoutAnswer(m.asks[0]!, dice(1)));
  };

  it('ends at 15 or more with a single leader', () => {
    const m = finish([0, 0, 0, 11]);
    expect(m.table.winner).toBe(3);
    expect(m.asks).toEqual([]);
    expect(events(m).slice(-2)).toEqual([{ t: 'roundEnded', reason: 'battles', overtime: false, left: 0 }, { t: 'matchEnded', winner: 3 }]);
  });

  it('the highest score wins, not the first to pass 15', () => {
    expect(finish([15, 0, 0, 12]).table.winner).toBe(3);
  });

  it('keeps going below 15, without a word about how long', () => {
    for (const round of [1, 4]) {
      const m = finish([0, 0, 0, 10], { round });
      expect(m.table.winner).toBeNull();
      expect(ended(m)).toMatchObject({ overtime: false, left: 0 });
    }
  });

  it.each([[1, 3], [2, 2], [3, 1], [5, 3], [7, 1]])('goes on after round %i, because %i more are left until everyone has been the host equally often', (round, left) => {
    const m = finish([0, 0, 0, 11], { round });
    expect([m.table.winner, m.table.round]).toEqual([null, round + 1]);
    expect(ended(m)).toMatchObject({ overtime: false, left });
  });

  it('can end after any full cycle, not only the first', () => {
    for (const round of [8, 12]) expect(finish([0, 0, 0, 11], { round }).table.winner).toBe(3);
  });

  it('counts the rounds that a host ends with a blackjack as well', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'AC KC'], points: [0, 0, 0, 9] });
    expect(points(m)).toEqual([0, 0, 0, 15]);
    expect(ended(m)).toEqual({ t: 'roundEnded', reason: 'hostBlackjack', overtime: false, left: 3 });
    expect(m.table.winner).toBeNull();
  });

  it('lets whoever has enough be overtaken before the cycle is over', () => {
    const m = finish([0, 0, 0, 11], { round: 3 });
    m.table.seats[1]!.points = 60;
    sleepThrough(m);
    expect(m.table.winner).toBe(1);
  });

  it('has everyone host once in the shortest match there is', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], points: [60, 0, 0, 0] });
    const seen = events(m);
    for (let round = 1; round <= 4; round++) {
      expect(m.table).toMatchObject({ round, winner: null });
      sleepThrough(m);
      seen.push(...events(m));
    }
    expect(seen.flatMap((e) => (e.t === 'roundStarted' ? [e.host] : []))).toEqual([3, 0, 1, 2]);
    expect(seen.flatMap((e) => (e.t === 'roundEnded' ? [[e.left, e.overtime]] : []))).toEqual([[3, false], [2, false], [1, false], [0, false]]);
    expect(seen.at(-1)).toEqual({ t: 'matchEnded', winner: 0 });
  });

  describe('with a tie at the top', () => {
    it('plays another round when everyone has been the host', () => {
      const m = finish([15, 0, 0, 11]);
      expect(ended(m)).toMatchObject({ overtime: true, left: 0 });
      expect([m.table.winner, m.table.round]).toEqual([null, 5]);
    });

    it('calls it a tie only then', () => {
      const m = finish([15, 0, 0, 11], { round: 3 });
      expect(ended(m)).toMatchObject({ overtime: false, left: 1 });
      expect(m.state.overtime).toBe(false);
    });

    it('needs only that one round if somebody leads after it', () => {
      const m = finish([15, 0, 0, 11]);
      m.table.seats[1]!.points = 60;
      m.takeOutput();
      sleepThrough(m);
      expect(m.table).toMatchObject({ round: 5, winner: 1 });
      expect(ended(m)).toMatchObject({ overtime: false, left: 0 });
    });

    it('goes on round by round for as long as it lasts', () => {
      for (const round of [5, 6, 7, 8]) {
        const tied = finish([20, 0, 0, 16], { round, overtime: true });
        expect(ended(tied)).toMatchObject({ overtime: true, left: 0 });
        expect([tied.table.winner, tied.state.overtime]).toEqual([null, true]);
        expect(finish([20, 0, 0, 17], { round, overtime: true }).table.winner).toBe(3);
      }
    });
  });

  it.each([10, 15, 30])('takes %i points where the room wants that many', (winPoints) => {
    const rules = { winPoints };
    expect(finish([0, 0, 0, winPoints - 4], { rules }).table.winner).toBe(3);
    expect(finish([0, 0, 0, winPoints - 5], { rules }).table.winner).toBeNull();
    expect(ended(finish([0, 0, 0, winPoints - 4], { rules, round: 2 }))).toMatchObject({ left: 2 });
    expect(ended(finish([0, 0, 0, winPoints - 5], { rules, round: 2 }))).toMatchObject({ left: 0 });
  });

  it.each([10, 30])('whole matches to %i end after a full cycle, or after a tie at the end of one', (winPoints) => {
    for (const seed of [1, 2, 3, 16]) { // the last one has a tie
      const ends: Ended[] = [];
      const hosted = [0, 0, 0, 0];
      let last: Match | undefined;
      for (const { match, output } of playMatch(seed, { rules: { winPoints } })) {
        last = match;
        for (const { event: e } of output) {
          if (e.t === 'roundStarted') hosted[e.host]!++;
          if (e.t === 'roundEnded') ends.push(e);
        }
      }
      const { seats, winner } = last!.table;
      const all = seats.map((s) => s.points);
      const top = Math.max(...all);
      expect(top).toBeGreaterThanOrEqual(winPoints);
      expect(all.filter((p) => p === top)).toEqual([all[winner!]]);
      const tie = ends.findIndex((e) => e.overtime);
      if (tie < 0) expect(new Set(hosted).size).toBe(1);
      else expect([(tie + 1) % 4, ends.slice(tie, -1).every((e) => e.overtime)]).toEqual([0, true]);
    }
  });
});
