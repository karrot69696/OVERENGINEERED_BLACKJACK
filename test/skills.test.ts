import { describe, expect, it } from 'vitest';
import { viewOf, type SkillId } from '../src/engine/index.ts';
import {
  askFor, battle, cardId, events, hand, hit, kinds, pass, pickCard, pickMode, pickSeat, points, rig, say, show, skill, stand,
} from './helpers.ts';

const uses = (m: ReturnType<typeof rig>, seat: number): number => m.table.seats[seat]!.uses;

describe('Trả Hàng', () => {
  it('sends a card to the bottom of the deck and gains 1 use at turn start', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], next: '2S' });
    expect(uses(m, 0)).toBe(4);
    say(m, 0, skill(cardId(m, 0, 'TS')));
    expect(uses(m, 0)).toBe(3);
    expect(hand(m, 0)).toBe('8S');
    expect(show([m.state.deck[0]!])).toBe('TS');
    say(m, 0, hit);
    expect(hand(m, 0)).toBe('8S 2S');
  });

  it('gains 3 as host, and runs out', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], skills: ['beLai', 'hackNao', 'latKeo', 'traHang'] });
    for (const s of [0, 1, 2]) say(m, s, stand);
    expect(uses(m, 3)).toBe(6);
    say(m, 3, skill(cardId(m, 3, 'TC')));
    say(m, 3, skill(cardId(m, 3, '9C')));
    expect(askFor(m, 3)).toMatchObject({ skill: { blocked: 'noTarget' } });
    say(m, 3, battle(0));
    expect(points(m)).toEqual([2, 0, 0, 0]);
  });
});

describe('Hack Não', () => {
  const setup = () => rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'], skills: ['traHang', 'hackNao', 'latKeo', 'beLai'] });

  it('asks both players at once, shows the table, then boosts one card by the gap', () => {
    const m = setup();
    say(m, 0, stand);
    say(m, 1, skill([1, 3]));
    expect(m.asks.map((a) => [a.seat, a.kind])).toEqual([[1, 'pick'], [3, 'pick']]);
    m.takeOutput();
    say(m, 3, pickCard(cardId(m, 3, '9C')));
    expect(kinds(m)).toEqual([]); // nothing is shown until both have chosen
    say(m, 1, pickCard(cardId(m, 1, '3H')));
    expect(askFor(m, 1)).toMatchObject({ step: 'boost' });
    expect(m.table.seats[3]!.hand.map((c) => c.faceUp)).toEqual([false, true]);
    say(m, 1, pickCard(cardId(m, 3, '9C')));
    expect(m.table.seats[3]!.hand[1]).toMatchObject({ bonus: 6, faceUp: false });
    expect(uses(m, 1)).toBe(1);
  });

  it('uses raw ranks plus earlier boosts, so boosts snowball', () => {
    const m = setup();
    say(m, 0, stand);
    for (const [mine, theirs, gap] of [['KH', '9C', 4], ['KH', '9C', 8]] as const) {
      say(m, 1, skill([1, 3]));
      say(m, 1, pickCard(cardId(m, 1, mine)));
      say(m, 3, pickCard(cardId(m, 3, theirs)));
      const before = m.table.seats[1]!.hand[0]!.bonus;
      say(m, 1, pickCard(cardId(m, 1, 'KH')));
      expect(m.table.seats[1]!.hand[0]!.bonus - before).toBe(gap);
    }
    expect(askFor(m, 1)).toMatchObject({ skill: { blocked: 'noUses' } });
  });

  it('needs two different players', () => {
    const m = setup();
    say(m, 0, stand);
    expect(m.submit(askFor(m, 1).id, skill([1, 1]))).toBe(false);
    expect(m.submit(askFor(m, 1).id, skill([1]))).toBe(false);
  });
});

describe('Lật Kèo', () => {
  const setup = () => rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '7S 2S', skills: ['traHang', 'hackNao', 'latKeo', 'quayXe'] });

  it("shows its owner other people's draws and can swap for them", () => {
    const m = setup();
    say(m, 3, pass); // Quay Xe is offered a snapshot
    m.takeOutput();
    say(m, 0, hit);
    const seen = m.takeOutput().find((o) => o.event.t === 'cardPeeked')!;
    expect(seen.views.map((v) => v !== null)).toEqual([false, false, true, false, false]);
    expect(askFor(m, 2)).toMatchObject({ kind: 'react', skill: 'latKeo', about: { seat: 0 } });
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(hand(m, 0)).toBe('TS 6S 4D');
    expect(hand(m, 2)).toBe('TD 7S');
    expect(uses(m, 2)).toBe(2);
  });

  it('still peeks with no uses left, but is not asked', () => {
    const m = setup();
    m.table.seats[2]!.uses = 0;
    say(m, 3, pass);
    m.takeOutput();
    say(m, 0, hit);
    expect(kinds(m)).toContain('cardPeeked');
    expect(m.asks.map((a) => a.kind)).toEqual(['action']);
  });
});

describe('Bẻ Lái', () => {
  const skills: [SkillId, SkillId, SkillId, SkillId] = ['beLai', 'hackNao', 'latKeo', 'traHang'];
  const setup = () => rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '7S 2S 3S', skills });

  it('foresees three cards, for its owner only', () => {
    const m = setup();
    const peek = m.takeOutput().find((o) => o.event.t === 'deckPeeked')!;
    expect(peek.views.map((v) => (v as { faces: unknown }).faces !== null)).toEqual([true, false, false, false, false]);
    expect(peek.event).toMatchObject({ faces: [{ rank: 7 }, { rank: 2 }, { rank: 3 }] });
  });

  it('holds the table until its owner has seen enough', () => {
    const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '7S 2S 3S', skills, stopAtLook: true });
    expect(m.asks).toEqual([{ id: 1, seat: 0, kind: 'look', skill: 'beLai', ms: 10_000, faces: [{ rank: 7, suit: 'S' }, { rank: 2, suit: 'S' }, { rank: 3, suit: 'S' }] }]);
    expect(kinds(m)).not.toContain('turnStarted');
    for (const answer of [hit, stand, pickSeat(1), battle(1)]) expect(m.submit(1, answer)).toBe(false);
    say(m, 0, pass);
    expect(kinds(m)).toEqual(['turnStarted']);
    expect(askFor(m, 0)).toMatchObject({ kind: 'action' });
    expect(uses(m, 0)).toBe(3); // looking is free
  });

  it('recognises a foreseen card when someone draws it, and nobody else does', () => {
    const m = rig({ hands: ['5S 5H', 'TS 6H', '9S 8H', 'TD 7C'], next: '4C 3C', skills: ['hackNao', 'beLai', 'traHang', 'traHang'] });
    m.takeOutput();
    say(m, 0, hit);
    const drawn = m.takeOutput().find((o) => o.event.t === 'cardDrawn')!;
    const faces = drawn.views.map((e) => (e?.t === 'cardDrawn' ? show([e.face]) : null));
    expect(faces).toEqual(['4C', '4C', '--', '--', '--']);
    expect(show(viewOf(m.state, 1).seats[0]!.hand.map((c) => c.face))).toBe('-- -- 4C');
  });

  it('sends away its own draw, never to itself, before Lật Kèo is asked', () => {
    const m = setup();
    say(m, 0, hit);
    expect(askFor(m, 0)).toMatchObject({ skill: 'beLai', choices: { kind: 'seats', seats: [1, 2, 3], count: 1 } });
    say(m, 0, pickSeat(3));
    expect(hand(m, 0)).toBe('TS 6S');
    expect(hand(m, 3)).toBe('TC 9C 7S');
    // Lật Kèo now swaps with whoever ended up holding the card.
    expect(askFor(m, 2)).toMatchObject({ skill: 'latKeo', about: { seat: 3 } });
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(hand(m, 3)).toBe('TC 9C 4D');
    expect(hand(m, 2)).toBe('TD 7S');
  });

  it('does not offer Lật Kèo a card that was deflected into its own hand', () => {
    const m = setup();
    say(m, 0, hit);
    say(m, 0, pickSeat(2));
    expect(m.asks.map((a) => [a.seat, a.kind])).toEqual([[0, 'action']]);
    expect(hand(m, 2)).toBe('TD 4D 7S');
  });
});

describe('Quay Xe', () => {
  const skills: [SkillId, SkillId, SkillId, SkillId] = ['traHang', 'quayXe', 'hackNao', 'beLai'];
  const setup = (next = '7S 9H KD') => rig({ hands: ['TS 6S', 'TH 8H', '5D 4D', 'TC 9C'], next, skills });

  it("offers a snapshot at each other player's turn, then only when it would change", () => {
    const m = setup();
    expect(askFor(m, 1)).toMatchObject({ kind: 'react', choices: { modes: ['snapshot'] } });
    say(m, 1, pickMode('snapshot'));
    expect(uses(m, 1)).toBe(3); // snapshots are free
    say(m, 0, stand);
    say(m, 1, stand);
    expect(askFor(m, 2)).toMatchObject({ kind: 'action' }); // same hand, no prompt
  });

  it('is asked when its hand value changes on someone else\'s turn, and can go back', () => {
    const m = setup();
    say(m, 1, pickMode('snapshot'));
    say(m, 0, hit);
    say(m, 3, pickSeat(1)); // Bẻ Lái drops the 7 on Quay Xe
    expect(hand(m, 1)).toBe('TH 8H 7S');
    expect(askFor(m, 1)).toMatchObject({ kind: 'react', choices: { modes: ['snapshot', 'rewind'] } });
    say(m, 1, pickMode('rewind'));
    expect(m.table.seats[1]!.hand.map((c) => c.face!.rank).sort()).toEqual([10, 8]);
    expect(uses(m, 1)).toBe(2);
    expect(askFor(m, 0)).toMatchObject({ kind: 'action' }); // its own rewind does not ask again
  });

  it('keeps ranks, not suits or boosts, and can use its own cards', () => {
    const m = setup();
    say(m, 1, pickMode('snapshot'));
    m.table.seats[1]!.hand[0]!.bonus = 5;
    say(m, 0, stand);
    expect(askFor(m, 1)).toMatchObject({ kind: 'react', choices: { modes: ['rewind'] } });
    say(m, 1, pickMode('rewind'));
    expect(m.table.seats[1]!.hand.every((c) => c.bonus === 0)).toBe(true);
  });

  it('cannot go back when the ranks are gone', () => {
    const m = rig({ hands: ['TS TD', 'TH 8H', '5D 4D', 'TC 9C'], next: '7S', skills });
    say(m, 1, pickMode('snapshot'));
    say(m, 0, stand);
    // All four tens are out: seat 1 gives its own away and nobody returns theirs.
    m.state.table.seats[1]!.hand.shift();
    m.state.deck = m.state.deck.filter((f) => f.rank !== 10);
    say(m, 1, hit);
    say(m, 3, pass);
    const ask = askFor(m, 1);
    expect(ask).toMatchObject({ skill: { choices: { modes: ['snapshot'] } } });
  });
});

describe('interplay', () => {
  it('one hit that is swapped and deflected settles into a single value change', () => {
    const m = rig({
      hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'],
      next: '5S',
      skills: ['traHang', 'beLai', 'latKeo', 'quayXe'],
    });
    say(m, 3, pickMode('snapshot'));
    m.takeOutput();
    say(m, 0, hit);
    say(m, 1, pickSeat(3));
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(hand(m, 3)).toBe('TC 9C 4D');
    // Quay Xe held 19, then 24, then 23, and is asked once, about the end result.
    expect(m.asks).toHaveLength(1);
    expect(askFor(m, 3)).toMatchObject({ skill: 'quayXe' });
    say(m, 3, pass);
    expect(askFor(m, 0)).toMatchObject({ kind: 'action' });
  });

  it('dealing and rewinding never set off draw reactions', () => {
    const m = rig({
      hands: ['TS 6S', 'TH 8H', 'TD 4D', 'TC 9C'],
      next: '3S 2H',
      skills: ['quayXe', 'latKeo', 'beLai', 'traHang'],
    });
    expect(m.asks.map((a) => a.kind)).toEqual(['action']);
    say(m, 0, skill('snapshot'));
    say(m, 0, hit);
    say(m, 1, pass);
    say(m, 2, pass);
    m.takeOutput();
    say(m, 0, skill('rewind'));
    expect(events(m).filter((e) => e.t === 'cardDrawn')).toHaveLength(2);
    expect(m.asks.map((a) => [a.seat, a.kind])).toEqual([[0, 'action']]);
  });
});
