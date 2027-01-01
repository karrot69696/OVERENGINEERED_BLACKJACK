import { describe, expect, it } from 'vitest';
import { faceKey, isLegal, viewOf, type Match, type PickAsk, type TableAnswer } from '../src/engine/index.ts';
import { Controls } from '../src/client/game/controls.ts';
import { Trade, type Piece, type Slot, type Swaps, type TradeSpec, type Zone } from '../src/client/game/trade.ts';
import { askFor, pickSeat, rig, say, skill } from './helpers.ts';
import { dice } from './simulate.ts';

type Tap = Piece | { slot: number };
type Exchange = Extract<TradeSpec, { kind: 'exchange' }>;
type Choice = NonNullable<Trade['choice']>;

const deckOf = (cards: number[], count = 3): Exchange => ({ kind: 'exchange', cards, count });
const handsOf = (mine: number[], theirs: number[]): TradeSpec => ({ kind: 'swap', mine, theirs });

const nameOf = (holds: Piece | null): string => (!holds ? '_' : 'card' in holds ? `${holds.card}` : 'ABCDEFGH'[holds.index]!);
/** What lies in every place, row by row. Cards of a hand are numbers, those of the deck letters, and an empty place is a line. */
function rowsOf(slots: readonly Slot[]): string {
  const zones = [...new Set(slots.map((s) => s.zone))];
  return zones.map((zone) => slots.filter((s) => s.zone === zone).map((s) => nameOf(s.holds)).join(' ')).join(' | ');
}

/** Somebody's taps, said the way `rowsOf` shows what lies there. A number with a # is a place, for those where nothing lies. */
function start(spec: TradeSpec) {
  const trade = new Trade(spec);
  const tap = (what: string): string => {
    for (const one of what.split(' ')) {
      trade.tap(one.startsWith('#') ? { slot: Number(one.slice(1)) } : /\d/.test(one) ? { card: Number(one) } : { index: 'ABCDEFGH'.indexOf(one) });
    }
    return rowsOf(trade.view(0, null, true).slots);
  };
  return { trade, tap, picked: () => trade.picked && nameOf(trade.picked) };
}

describe('the two rows of Tiên Tri', () => {
  it('begin with the cards of the deck on top, and nothing at the bottom', () => {
    const { trade } = start(deckOf([11, 12]));
    expect(rowsOf(trade.view(2, null, true).slots)).toBe('11 12 | A B C | _ _ _');
    expect(trade.view(2, null, true)).toMatchObject({ seat: 2, other: null, picked: null, given: [], came: [], open: true });
    expect([trade.choice, trade.changed, trade.touched]).toEqual([null, false, false]);
  });

  it('swap whatever lies in two places, whichever of them is tapped first', () => {
    for (const taps of ['11 C', 'C 11']) {
      const { trade, tap } = start(deckOf([11, 12]));
      expect(tap(taps)).toBe('C 12 | A B 11 | _ _ _');
      expect(trade.choice).toEqual({ kind: 'exchange', give: [11], take: [2], top: [0, 1, 2], bottom: [] });
    }
  });

  it('let a card move to an empty place and back, whichever is tapped first', () => {
    for (const taps of ['A #7', '#7 A']) {
      const { trade, tap } = start(deckOf([11, 12]));
      expect(tap(taps)).toBe('11 12 | _ B C | _ _ A');
      expect(trade.choice).toEqual({ kind: 'exchange', give: [], take: [], top: [1, 2], bottom: [0] });
      expect(tap('A #2')).toBe('11 12 | A B C | _ _ _');
      expect([trade.choice, trade.changed]).toEqual([null, false]);
    }
  });

  it('say in which order the cards come out, from left to right', () => {
    const { trade, tap } = start(deckOf([11, 12]));
    expect(tap('A C')).toBe('11 12 | C B A | _ _ _');
    expect(trade.choice).toMatchObject({ give: [], take: [], top: [2, 1, 0], bottom: [] });
    expect(tap('B #7 C #5')).toBe('11 12 | _ _ A | C _ B');
    expect(trade.choice).toMatchObject({ top: [0], bottom: [2, 1] }); // B is the very last card of the deck
    expect(tap('A #6')).toBe('11 12 | _ _ _ | C A B');
    expect(trade.choice).toMatchObject({ top: [], bottom: [2, 0, 1] });
  });

  it('send a card of the hand wherever it has been put, and tell the deck by the card that came for it', () => {
    const { trade, tap } = start(deckOf([11, 12]));
    expect(tap('11 A 11 #6')).toBe('A 12 | _ B C | _ 11 _');
    expect(trade.choice).toEqual({ kind: 'exchange', give: [11], take: [0], top: [1, 2], bottom: [0] });
    expect(tap('12 C 12 11')).toBe('A C | _ B 11 | _ 12 _');
    expect(trade.choice).toEqual({ kind: 'exchange', give: [11, 12], take: [0, 2], top: [1, 0], bottom: [2] });
  });

  it('never leave a hole in the hand', () => {
    for (const taps of ['11 #5', '#5 11', '11 A A #5', '11 A #5 A']) {
      const { tap } = start(deckOf([11, 12]));
      expect(tap(taps).split(' | ')[0]).not.toContain('_');
    }
  });

  it('remember which card has come last, because that one brings Duyên', () => {
    const { trade, tap } = start(deckOf([11, 12]));
    tap('11 A 12 B');
    expect(trade.choice!.take).toEqual([0, 1]);
    tap('A C'); // goes back, and something else comes
    expect(trade.choice!.take).toEqual([1, 2]);
    tap('B A'); // and the first one is the last one now
    expect(trade.choice!.take).toEqual([2, 0]);
    expect(trade.view(0, null, true).came).toEqual([2, 0]);
  });

  it('let go of a card that is tapped twice, and take another one of the same hand instead', () => {
    const { trade, tap, picked } = start(deckOf([11, 12]));
    tap('11');
    expect([picked(), trade.touched, trade.changed]).toEqual(['11', true, false]);
    tap('11');
    expect([picked(), trade.touched]).toEqual([null, false]);
    tap('11 12');
    expect(picked()).toBe('12');
    expect(tap('B')).toBe('11 B | A 12 C | _ _ _');
    expect(picked()).toBeNull();
    tap('B 11'); // one of the deck's that lies in the hand counts as one of the hand
    expect(picked()).toBe('11');
  });

  it('go from one empty place to the next, and care about nothing that is not there', () => {
    const { trade, tap } = start(deckOf([11, 12]));
    tap('#5 #7');
    expect(trade.view(0, null, true).picked).toBe(7);
    tap('99 H #40');
    expect(trade.view(0, null, true).picked).toBe(7);
    expect(tap('B')).toBe('11 12 | A _ C | _ _ B');
  });
});

describe('the two hands of Chiếm Hữu', () => {
  it('swap a card of one for a card of the other', () => {
    for (const taps of ['11 22', '22 11']) {
      const { trade, tap } = start(handsOf([11, 12], [21, 22, 23]));
      expect(tap(taps)).toBe('22 12 | 21 11 23');
      expect(trade.choice).toEqual({ kind: 'swap', give: [11], take: [22] });
    }
  });

  it('do not count a card that has come home, wherever it lies now', () => {
    const { trade, tap } = start(handsOf([11, 12], [21, 22]));
    expect(tap('11 21 21 22')).toBe('22 12 | 11 21');
    expect(trade.choice).toEqual({ kind: 'swap', give: [11], take: [22] });
    expect(tap('12 11')).toBe('22 11 | 12 21');
    expect(trade.choice).toEqual({ kind: 'swap', give: [12], take: [22] });
    expect(tap('22 12')).toBe('12 11 | 22 21'); // the same two hands as before, in another order
    expect(trade.choice).toBeNull();
  });

  it('can change completely, but never in size', () => {
    const { trade, tap } = start(handsOf([11, 12], [21, 22, 23]));
    expect(tap('11 23 12 21')).toBe('23 21 | 12 22 11');
    expect(trade.choice).toEqual({ kind: 'swap', give: [11, 12], take: [23, 21] });
  });
});

/** What a choice does to the table, in the words of the rules: every card that is given lies where the one was that is taken for it. */
function after(spec: TradeSpec, choice: Choice | null): Record<Zone, string[]> {
  const letters = Array.from({ length: spec.kind === 'exchange' ? spec.count : 0 }, (_, i) => 'ABCDEFGH'[i]!);
  const sorted = (cards: (number | string)[]): string[] => cards.map(String).sort();
  if (spec.kind === 'swap') {
    const { give, take }: Pick<Choice, 'give' | 'take'> = choice ?? { give: [], take: [] };
    const trade = (own: number[], gone: number[], come: number[]): string[] => sorted([...own.filter((c) => !gone.includes(c)), ...come]);
    return { hand: trade(spec.mine, give, take), theirs: trade(spec.theirs, take, give), top: [], bottom: [] };
  }
  const untouched: Omit<Extract<Choice, { kind: 'exchange' }>, 'kind'> = { give: [], take: [], top: [...letters.keys()], bottom: [] };
  const { give, take, top, bottom } = choice?.kind === 'exchange' ? choice : untouched;
  const row = letters.map((letter, i) => (take.includes(i) ? String(give[take.indexOf(i)]) : letter));
  return { hand: sorted([...spec.cards.filter((c) => !give.includes(c)), ...take.map((i) => letters[i]!)]), theirs: [], top: top.map((i) => row[i]!), bottom: bottom.map((i) => row[i]!) };
}

const lying = (slots: readonly Slot[], zone: Zone): string[] => slots.flatMap((s) => (s.zone === zone && s.holds ? [nameOf(s.holds)] : []));
const seen = (slots: readonly Slot[]): Record<Zone, string[]> => ({ hand: lying(slots, 'hand').sort(), theirs: lying(slots, 'theirs').sort(), top: lying(slots, 'top'), bottom: lying(slots, 'bottom') });
const someTap = ({ slots }: Pick<Swaps, 'slots'>, random: () => number): Tap => {
  const slot = Math.floor(random() * slots.length);
  return slots[slot]!.holds ?? { slot };
};

it('stays what the screen shows, and legal, whatever somebody taps', () => {
  const random = dice(2027);
  const upTo = (most: number): number => 1 + Math.floor(random() * most);
  const met = { nothing: 0, changed: 0, sunk: 0, all: 0 };
  const names = (slots: readonly Slot[]): string => slots.flatMap((s) => (s.holds ? [nameOf(s.holds)] : [])).sort().join();
  for (let game = 0; game < 300; game++) {
    const [mine, theirs] = [10, 30].map((first) => Array.from({ length: upTo(game % 4 === 0 ? 11 : 4) }, (_, i) => first + i)) as [number[], number[]];
    const spec = game % 2 === 0 ? deckOf(mine, upTo(3)) : handsOf(mine, theirs);
    const ask = { id: 1, kind: 'pick', seat: 0, by: 0, ms: 1, skill: 'tienTri', step: spec.kind, optional: true, choices: spec } as PickAsk;
    const trade = new Trade(spec);
    const first = trade.view(0, null, true).slots;
    const zones = first.map((s) => s.zone).join();
    let came: string[] = [];
    for (let i = 0; i < 25; i++) {
      trade.tap(someTap(trade.view(0, null, true), random));
      const { slots, given } = trade.view(0, null, true);
      const { choice } = trade;

      expect([slots.map((s) => s.zone).join(), names(slots)]).toEqual([zones, names(first)]);
      expect(slots.some((s) => !s.holds && (s.zone === 'hand' || s.zone === 'theirs'))).toBe(false);
      expect(!choice || isLegal(ask, { do: 'pick', choice })).toBe(true);
      expect(after(spec, choice)).toEqual(seen(slots));
      expect(choice?.give.toSorted() ?? []).toEqual(given.toSorted());
      const now = lying(slots, 'hand').filter((name) => /[A-H]/.test(name));
      came = [...came.filter((name) => now.includes(name)), ...now.filter((name) => !came.includes(name))];
      if (choice?.kind === 'exchange') expect(choice.take.map((index) => nameOf({ index }))).toEqual(came);

      if (!choice) met.nothing++;
      else met.changed++;
      if (choice?.kind === 'exchange' && choice.bottom.length > 0) met.sunk++;
      if (choice?.give.length === mine.length) met.all++;
    }
  }
  for (const times of Object.values(met)) expect(times).toBeGreaterThan(100);
});

describe('what the screen shows is what the table gets', () => {
  /** Taps around the way fingers do, and gives back what it looked like and what was sent. */
  function tapAround(m: Match, random: () => number): { slots: readonly Slot[]; came: readonly number[] } {
    const sent: TableAnswer[] = [];
    const controls = new Controls(() => {}, (_, answer) => void sent.push(answer));
    controls.ask(askFor(m, 0) as PickAsk, viewOf(m.state, 0), String);
    for (let i = Math.floor(random() * 14); i > 0; i--) {
      const at = someTap(controls.swaps!, random);
      if ('card' in at) controls.tapCard(at.card);
      else if ('index' in at) controls.tapPeeked(at.index);
      else controls.tapSlot(at.slot);
    }
    const { slots, came } = controls.swaps!;
    controls.panel!.buttons[0]!.press(); // whatever it says by now
    expect(sent).toHaveLength(1);
    say(m, 0, sent[0]!);
    return { slots, came };
  }

  it('with the deck, also when it has hardly any cards left, and with a false card that leaves a gap in it', () => {
    const random = dice(31);
    let gaps = 0;
    for (let game = 0; game < 300; game++) {
      const m = rig({ hands: ['2S 3S', '5H 6H', 'TD 4D', 'TC 9C'], next: '9S 8S 7S 6S', skills: ['tienTri', 'traHang', 'hackNao', 'traHang'] });
      if (game % 3 === 0) m.state.deck = m.state.deck.slice(-1 - Math.floor(random() * 5));
      m.table.deckCount = m.state.deck.length;
      const [card] = m.table.seats[0]!.hand;
      if (game % 2 === 0) card!.fake = true;
      // Twice, and the second time with a card in the hand that has Duyên.
      for (let use = 0; use < 2 && m.state.deck.length > 0 && m.asks[0]!.kind === 'action'; use++) {
        say(m, 0, skill('light'));
        const before = m.state.deck.toReversed().map(faceKey);
        const held = m.table.seats[0]!.hand.map((c) => ({ ...c }));
        const { count } = (askFor(m, 0) as PickAsk).choices as Exchange;
        const { slots, came } = tapAround(m, random);
        const keys = (zone: Zone): string[] => slots.flatMap((s): string[] => {
          if (s.zone !== zone || !s.holds) return [];
          const { holds } = s;
          if ('index' in holds) return [before[holds.index]!];
          const own = held.find((c) => c.id === holds.card)!;
          if (own.fake && zone !== 'hand') gaps++;
          return own.fake && zone !== 'hand' ? [] : [faceKey(own.face!)];
        });
        expect(m.state.deck.toReversed().map(faceKey)).toEqual([...keys('top'), ...before.slice(count), ...keys('bottom')]);
        const { hand } = m.table.seats[0]!;
        expect(hand.map((c) => faceKey(c.face!)).sort()).toEqual(keys('hand').sort());
        if (came.length > 0) expect(hand.filter((c) => c.fate).map((c) => faceKey(c.face!))).toContain(before[came.at(-1)!]);
      }
    }
    expect(gaps).toBeGreaterThan(20);
  });

  it('with the hand of the crush, and both hands keep their size', () => {
    const random = dice(32);
    let swapped = 0;
    for (let game = 0; game < 300; game++) {
      const m = rig({ hands: ['2S 3S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['chiemHuu', 'traHang', 'hackNao', 'traHang'] });
      say(m, 0, pickSeat(1 + (game % 2)));
      say(m, 0, { do: 'hit' });
      say(m, 0, skill('court'));
      const names = new Map(m.table.seats.flatMap((s) => s.hand).map((c) => [c.id, faceKey(c.face!)]));
      const { slots } = tapAround(m, random);
      const keys = (zone: Zone): string[] => slots.flatMap((s) => (s.zone === zone ? [names.get((s.holds as { card: number }).card)!] : []));
      const held = (seat: number): string[] => m.table.seats[seat]!.hand.map((c) => faceKey(c.face!));
      expect(held(0).sort()).toEqual(keys('hand').sort());
      expect(held(1 + (game % 2)).sort()).toEqual(keys('theirs').sort());
      if (keys('hand').some((key) => ![...names.values()].slice(0, 3).includes(key))) swapped++;
    }
    expect(swapped).toBeGreaterThan(100);
  });
});
