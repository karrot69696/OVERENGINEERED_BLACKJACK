import { describe, expect, it } from 'vitest';
import { foreseen, MINIGAME_IDS, Match, timeoutAnswer, viewOf, type SkillId } from '../src/engine/index.ts';
import {
  askFor, battle, cardId, events, gains, hand, hit, kinds, pass, pickCard, pickMode, pickSeat, points, rig, say, show, skill, stand,
} from './helpers.ts';

const uses = (m: ReturnType<typeof rig>, seat: number): number => m.table.seats[seat]!.uses;

describe('Giả Kim Thuật', () => {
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

  it('has the chemist on the table from the first use until the turn is over', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], next: '2S 3S', skills: ['traHang', 'traHang', 'hackNao', 'traHang'] });
    expect(m.table.chemist).toBeNull();
    m.takeOutput();
    for (const card of ['TS', '8S']) {
      say(m, 0, skill(cardId(m, 0, card)));
      expect(events(m)).toMatchObject([{ t: 'skillUsed', skill: 'traHang' }, { t: 'cardReturned', to: 'bottom', reason: 'blast' }]);
      expect(m.table.chemist).toBe(0);
      expect(Match.restore(structuredClone(m.save())).table.chemist).toBe(0);
      for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).chemist).toBe(0);
    }
    say(m, 0, hit);
    expect(m.table.chemist).toBe(0);
    say(m, 0, stand);
    expect(m.table.chemist).toBeNull(); // the next one has the same skill, but has not used it
    say(m, 1, skill(cardId(m, 1, 'TH')));
    expect(m.table.chemist).toBe(1);
  });

  it('has her there for the battles of the host as well, and for nobody in the next round', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], next: '2C', skills: ['hackNao', 'hackNao', 'hackNao', 'traHang'] });
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    say(m, 3, hit);
    say(m, 3, skill(cardId(m, 3, '2C')));
    for (const foe of [0, 1]) {
      say(m, 3, battle(foe));
      expect(m.table.chemist).toBe(3);
    }
    say(m, 3, battle(2));
    expect(m.table.chemist).toBeNull();
  });

  it('has called her in vain when Tố Giác cancels it, and she stays', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], next: '2H', skills: ['traHang', 'batBai', 'hackNao', 'traHang'] });
    say(m, 1, pickCard(cardId(m, 1, '2H'))); // the third card it was dealt
    m.takeOutput();
    say(m, 0, skill(cardId(m, 0, 'TS')));
    say(m, 1, pickCard(cardId(m, 1, '6H')));
    expect(kinds(m)).toContain('skillCancelled');
    expect([hand(m, 0), m.table.chemist]).toEqual(['TS 8S', 0]);
  });

  it('gains 2 as host, which makes five in all, and runs out', () => {
    const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD KD', 'TC 9C'], skills: ['beLai', 'hackNao', 'latKeo', 'traHang'] });
    for (const s of [0, 1, 2]) say(m, s, stand);
    expect(uses(m, 3)).toBe(5);
    say(m, 3, skill(cardId(m, 3, 'TC')));
    say(m, 3, skill(cardId(m, 3, '9C')));
    expect(askFor(m, 3)).toMatchObject({ skill: { blocked: 'noTarget' } });
    say(m, 3, battle(0));
    expect(points(m)).toEqual([2, 0, 0, 0]);
  });
});

describe('Giao Kèo', () => {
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

describe('Đoạt Mệnh', () => {
  const setup = () => rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '7S 2S', skills: ['traHang', 'hackNao', 'latKeo', 'quayXe'] });

  it("shows its owner other people's draws and can swap for them", () => {
    const m = setup();
    say(m, 3, pass); // Vùng Ký Ức is offered a snapshot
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

  describe('in its own turn', () => {
    const turn = (): Match => {
      const m = rig({ hands: ['5S 6S', 'TH 6H', 'TD 4D', 'TC 9C'], skills: ['latKeo', 'traHang', 'hackNao', 'hackNao'] });
      m.takeOutput();
      return m;
    };

    it('steals a card for two uses and gives nothing for it', () => {
      const m = turn();
      const theirs = cardId(m, 1, 'TH');
      expect(viewOf(m.state, 0).seats[1]!.hand[0]!.face).toBeNull(); // chosen by its back
      say(m, 0, skill(theirs));
      expect([hand(m, 0), hand(m, 1), uses(m, 0)]).toEqual(['5S 6S TH', '6H', 1]);
      const moved = m.takeOutput().find((o) => o.event.t === 'cardMoved')!;
      expect(moved.event).toMatchObject({ from: 1, to: 0, stolen: true });
      expect(moved.views.map((v) => (v as { face: unknown }).face !== null)).toEqual([true, true, false, false, false]);
      expect(askFor(m, 0)).toMatchObject({ kind: 'action', skill: { blocked: 'fewUses' } });
    });

    it('takes nothing from itself, but the best card of a dealt xì dách if it likes', () => {
      const m = rig({ hands: ['5S 6S', 'AH KH', 'TD 4D', 'TC 9C'], skills: ['latKeo', 'traHang', 'hackNao', 'hackNao'] });
      const theirs = [1, 2, 3].flatMap((seat) => m.table.seats[seat]!.hand.map((c) => c.id));
      expect(askFor(m, 0)).toMatchObject({ skill: { choices: { kind: 'card', cards: theirs } } });
      say(m, 0, skill(cardId(m, 1, 'AH')));
      expect([hand(m, 0), hand(m, 1)]).toEqual(['5S 6S AH', 'KH']);
      expect(m.table.seats[0]!.hand[2]!.faceUp).toBe(false); // it lay open before, and now it does not
    });

    it('takes nothing from anybody who has been battled', () => {
      const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD 4D', '5C 6C'], skills: ['traHang', 'hackNao', 'hackNao', 'latKeo'] });
      for (const seat of [0, 1, 2]) say(m, seat, stand);
      say(m, 3, battle(1));
      const left = [0, 2].flatMap((seat) => m.table.seats[seat]!.hand.map((c) => c.id));
      expect(askFor(m, 3)).toMatchObject({ skill: { choices: { cards: left } } });
      expect(m.submit(askFor(m, 3).id, skill(m.table.seats[1]!.hand[0]!.id))).toBe(false);
    });
  });
});

describe('Chí Mạng', () => {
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

  it('sends away its own draw, never to itself, before Đoạt Mệnh is asked', () => {
    const m = setup();
    say(m, 0, hit);
    expect(askFor(m, 0)).toMatchObject({ skill: 'beLai', choices: { kind: 'seats', seats: [1, 2, 3], count: 1 } });
    say(m, 0, pickSeat(3));
    expect(hand(m, 0)).toBe('TS 6S');
    expect(hand(m, 3)).toBe('TC 9C 7S');
    // Đoạt Mệnh now swaps with whoever ended up holding the card.
    expect(askFor(m, 2)).toMatchObject({ skill: 'latKeo', about: { seat: 3 } });
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(hand(m, 3)).toBe('TC 9C 4D');
    expect(hand(m, 2)).toBe('TD 7S');
  });

  it('does not offer Đoạt Mệnh a card that was deflected into its own hand', () => {
    const m = setup();
    say(m, 0, hit);
    say(m, 0, pickSeat(2));
    expect(m.asks.map((a) => [a.seat, a.kind])).toEqual([[0, 'action']]);
    expect(hand(m, 2)).toBe('TD 4D 7S');
  });

  describe('stops the card in the middle of the table', () => {
    const hands: [string, string, string, string] = ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'];
    /** Seat 0 has just hit a 7. */
    const drawn = (skills: [SkillId, SkillId, SkillId, SkillId], prepare = (_: Match): void => {}) => {
      const m = rig({ hands, next: '7S 2S 3S', skills });
      prepare(m);
      m.takeOutput();
      say(m, 0, hit);
      return { m, id: cardId(m, 0, '7S') };
    };

    it('before anyone is asked, for everyone to see, and lets it go on if nobody wants it', () => {
      const { m, id } = drawn(['traHang', 'beLai', 'hackNao', 'traHang']);
      const out = m.takeOutput();
      expect(out.map((o) => o.event.t)).toEqual(['cardDrawn', 'cardParried']);
      expect(out[1]!.views).toEqual(Array(5).fill({ t: 'cardParried', seat: 1, cardId: id }));
      for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).parry).toEqual({ by: 1, cardId: id });
      say(m, 1, pass);
      expect(events(m)).toEqual([{ t: 'cardReleased', seat: 1, cardId: id }]);
      expect([m.table.parry, hand(m, 0)]).toEqual([null, 'TS 6S 7S']);
    });

    it('until it is with somebody else', () => {
      const { m } = drawn(['traHang', 'beLai', 'hackNao', 'traHang']);
      m.takeOutput();
      say(m, 1, pickSeat(3));
      expect(kinds(m)).toEqual(['skillUsed', 'cardMoved']);
      expect(m.table.parry).toBeNull();
    });

    it('and only while there is a use left for it', () => {
      const { m } = drawn(['traHang', 'beLai', 'hackNao', 'traHang'], (t) => (t.table.seats[1]!.uses = 0));
      expect(kinds(m)).toEqual(['cardDrawn']);
      expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
    });

    it('when Đoạt Mệnh, who was asked first, has let it go or taken it', () => {
      for (const takes of [false, true]) {
        const { m, id } = drawn(['traHang', 'latKeo', 'beLai', 'traHang']);
        const by = { by: 1, cardId: id };
        expect(kinds(m)).toEqual(['cardDrawn', 'cardPeeked', 'cardTied']);
        expect([m.table.tied, m.table.parry]).toEqual([by, null]); // only one of them at a time
        for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).tied).toEqual(by);
        say(m, 1, takes ? pickCard(cardId(m, 1, '6H')) : pass);
        expect(events(m)).toMatchObject([
          ...(takes ? [{ t: 'skillUsed' }, { t: 'cardsSwapped' }] : [{ t: 'cardReleased', seat: 1, cardId: id }]),
          { t: 'cardParried', seat: 2, cardId: id, late: true },
        ]);
        expect([hand(m, 0), hand(m, 1)]).toEqual(takes ? ['TS 6S 6H', 'TH 7S'] : ['TS 6S 7S', 'TH 6H']);
        expect([m.table.tied, m.table.parry]).toEqual([null, { by: 2, cardId: id }]);
        expect(m.asks).toMatchObject([{ seat: 2, skill: 'beLai', about: { seat: takes ? 1 : 0, cardId: id }, choices: { seats: takes ? [0, 3] : [1, 3] } }]);
        say(m, 2, pass);
        expect(m.table.parry).toBeNull();
      }
    });

    it('and Đoạt Mệnh ties it up when she has let it go or sent it to somebody else', () => {
      for (const to of [null, 3, 2] as const) {
        const { m, id } = drawn(['traHang', 'beLai', 'latKeo', 'traHang']);
        expect(kinds(m)).toEqual(['cardDrawn', 'cardPeeked', 'cardParried']);
        say(m, 1, to === null ? pass : pickSeat(to));
        const next = events(m).slice(to === null ? 1 : 2);
        if (to === 2) {
          expect(next.map((e) => e.t)).not.toContain('cardTied'); // it is with them already
          continue;
        }
        expect(next).toEqual([{ t: 'cardTied', seat: 2, cardId: id, late: true }]);
        expect(m.asks).toMatchObject([{ seat: 2, skill: 'latKeo', about: { seat: to ?? 0, cardId: id } }]);
        say(m, 2, pass);
        expect([m.table.tied, m.table.parry]).toEqual([null, null]);
      }
    });

    it('and it is not tied up by somebody who has no use left, or nothing to give for it', () => {
      for (const prepare of [(m: Match) => (m.table.seats[1]!.uses = 0), (m: Match) => (m.table.seats[1]!.hand = [])]) {
        const { m } = drawn(['traHang', 'latKeo', 'hackNao', 'traHang'], prepare);
        expect(kinds(m)).toEqual(['cardDrawn', 'cardPeeked']);
        expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
      }
    });

    it.each([['another card', 1, 'TD'], ['that very card', 0, '7S']] as const)('and lets go when Tố Giác gives up %s to cancel it', (_, by, given) => {
      const skills: [SkillId, SkillId, SkillId, SkillId] = by === 0 ? ['batBai', 'traHang', 'hackNao', 'beLai'] : ['traHang', 'batBai', 'hackNao', 'beLai'];
      const m = rig({ hands: ['TS 6S', 'TD 6H', '9H 4D', 'TC 9C'], next: '5H 7S 2S', skills });
      say(m, by, pickCard(cardId(m, by, '5H'))); // the third card it was dealt
      say(m, 3, pass); // has seen the top of the deck
      say(m, 0, hit);
      m.takeOutput();
      say(m, 3, pickSeat(2));
      say(m, by, pickCard(cardId(m, by, given)));
      expect(kinds(m)).toEqual(['skillUsed', 'seatCuffed', 'skillUsed', 'cardReturned', 'skillCancelled', 'cardReleased']);
      expect(m.table.parry).toBeNull();
      expect(hand(m, 0)).toBe(by === 0 ? 'TS 6S' : 'TS 6S 7S');
    });

    it('also when Quỷ Nhập has the last word about it', () => {
      const { m, id } = drawn(['quyNhap', 'beLai', 'traHang', 'traHang'], (t) => say(t, 0, skill([1])));
      expect(m.asks).toMatchObject([{ seat: 0, puppet: 1, skill: 'beLai' }]);
      m.takeOutput();
      say(m, 0, pass);
      expect(events(m)).toEqual([{ t: 'possessed', seat: 1, by: 0, deed: null }, { t: 'cardReleased', seat: 1, cardId: id }]);
    });
  });
});

describe('Vùng Ký Ức', () => {
  it('is not asked about an open Xì dách once the host has battled it', () => {
    const m = rig({ hands: ['AS KS', '5H 6H', 'TD 8D', 'TC 9C'], next: '2S 3S', skills: ['quayXe', 'liDon', 'hackNao', 'hackNao'] });
    say(m, 0, pickMode('snapshot'));
    for (const seat of [1, 2]) {
      say(m, seat, stand);
      say(m, 0, pass);
    }
    say(m, 3, battle(0));
    say(m, 3, battle(1));
    say(m, 1, pass); // no Cuồng Nộ, and then Quyết Đấu comes back for a whole turn
    expect(m.table.seats[0]!.battled).toBe(true);
    expect(m.asks.map((a) => a.seat)).toEqual([1]);
  });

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
    say(m, 3, pickSeat(1)); // Chí Mạng drops the 7 on Vùng Ký Ức
    expect(hand(m, 1)).toBe('TH 8H 7S');
    expect(askFor(m, 1)).toMatchObject({ kind: 'react', choices: { modes: ['snapshot', 'rewind'] } });
    say(m, 1, pickMode('rewind'));
    expect(m.table.seats[1]!.hand.map((c) => c.face!.rank).sort()).toEqual([10, 8]);
    expect(uses(m, 1)).toBe(3); // one paid, and one back
    expect(askFor(m, 0)).toMatchObject({ kind: 'action' }); // its own rewind does not ask again
  });

  it('gets a use for going back outside its own turn, once a round', () => {
    const m = rig({ hands: ['TS 6S', 'TH 8H', '5D 4D', 'TC 9C'], next: '7S 9H 2D 3D', skills });
    say(m, 1, pickMode('snapshot'));
    for (const left of [3, 2]) {
      say(m, 0, hit);
      say(m, 3, pickSeat(1));
      say(m, 1, pickMode('rewind'));
      expect(uses(m, 1)).toBe(left);
    }
  });

  it('gets none in its own turn', () => {
    const m = setup();
    say(m, 1, pickMode('snapshot'));
    say(m, 0, stand);
    say(m, 1, hit);
    say(m, 3, pass);
    say(m, 1, skill('rewind'));
    expect(uses(m, 1)).toBe(2);
  });

  it('gets none when it was cancelled, and still can the next time', () => {
    const m = rig({ hands: ['TS 6S', 'TH 8H', '5D 4D', 'TC 9C'], next: '2C 7S 9H', skills: ['traHang', 'quayXe', 'batBai', 'beLai'] });
    say(m, 2, pickCard(cardId(m, 2, '2C')));
    say(m, 3, pass);
    say(m, 1, pickMode('snapshot'));
    const again = (): void => {
      say(m, 0, hit);
      say(m, 3, pickSeat(1));
      say(m, 2, pass); // Chí Mạng may go ahead
      say(m, 1, pickMode('rewind'));
    };
    again();
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(uses(m, 1)).toBe(2);
    again();
    say(m, 2, pass);
    expect(uses(m, 1)).toBe(2);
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

  it('has its girl turn back time: the cards leave, her clock stops, the saved ones come, and it is over', () => {
    const m = rig({ hands: ['TS 6S', 'TH 8H', '5D 4D', 'TC 9C'], next: '7S', skills: ['quayXe', 'tienTri', 'hackNao', 'traHang'] });
    say(m, 0, skill('snapshot'));
    expect(m.table.keeper).toBeNull(); // she only comes for going back
    say(m, 0, hit);
    m.takeOutput();
    say(m, 0, skill('rewind'));
    const all = m.takeOutput();
    expect(all.map((o) => o.event.t)).toEqual([
      'skillUsed', 'timeTurned', 'cardReturned', 'cardReturned', 'cardReturned', 'timeStopped', 'cardDrawn', 'cardDrawn', 'timeResumed',
    ]);
    for (const { event, views } of all) if (event.t.startsWith('time')) expect(views).toEqual([0, 1, 2, 3, 4].map(() => ({ t: event.t, seat: 0 })));
    for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).keeper).toBe(0);
    expect(Match.restore(structuredClone(m.save())).table.keeper).toBe(0);
    say(m, 0, hit);
    expect(m.table.keeper).toBe(0);
    say(m, 0, stand);
    expect(m.table.keeper).toBeNull();
  });

  it('has its girl stay until the end of a turn that is not its own, unless Tiên Tri\'s needs her place', () => {
    const m = rig({ hands: ['TS 2S', 'TH 8H', '5D 4D', 'TC 9C'], next: '7S 3H', skills: ['tienTri', 'quayXe', 'hackNao', 'beLai'] });
    say(m, 1, pickMode('snapshot'));
    say(m, 0, hit);
    say(m, 3, pickSeat(1));
    say(m, 1, pickMode('rewind'));
    expect([m.table.turn, m.table.keeper, m.table.seer]).toEqual([0, 1, null]);
    say(m, 0, skill('light'));
    expect([m.table.keeper, m.table.seer]).toEqual([null, { seat: 0, held: 3 }]);
    say(m, 0, pass);
    say(m, 0, stand);
    expect([m.table.keeper, m.table.seer]).toEqual([null, null]);
  });

  it('has its girl leave when the battles begin', () => {
    const m = rig({ hands: ['TS 8S', 'TH 8H', 'TD 8D', 'TC 6C'], next: '2S', skills: ['traHang', 'hackNao', 'hackNao', 'quayXe'] });
    for (const s of [0, 1, 2]) {
      if (m.asks[0]?.seat === 3) say(m, 3, pass);
      say(m, s, stand);
    }
    say(m, 3, skill('snapshot'));
    say(m, 3, hit);
    say(m, 3, skill('rewind'));
    expect(m.table.keeper).toBe(3);
    say(m, 3, battle(0));
    expect(kinds(m)).toContain('battleStarted');
    expect(m.table.keeper).toBeNull();
  });

  describe('turns an open hand that has been paid face-down again', () => {
    const faces = (m: Match, viewer: number, seat = 1): string => show(viewOf(m.state, viewer).seats[seat]!.hand.map((c) => c.face));
    const open = (m: Match, seat = 1): boolean[] => m.table.seats[seat]!.hand.map((c) => c.faceUp);
    const sorted = (text: string): string => text.split(' ').sort().join(' ');
    /** Dealt a xì dách, and saved it when somebody else's turn began. */
    const dealt = (more: [SkillId, SkillId, SkillId, SkillId] = ['traHang', 'quayXe', 'hackNao', 'hackNao']): Match => {
      const m = rig({ hands: ['TS 8S', 'AH KH', '5D 4D', 'TC 9C'], next: '7S', skills: more });
      expect(askFor(m, 1)).toMatchObject({ kind: 'react', choices: { modes: ['snapshot'] } });
      say(m, 1, pickMode('snapshot'));
      return m;
    };

    it('when the turn of somebody else starts, and nobody can tell one card from the other any more', () => {
      const m = dealt();
      const before = m.table.seats[1]!.hand.map((c) => c.id);
      expect([faces(m, 0), open(m)]).toEqual(['AH KH', [true, true]]);
      say(m, 0, stand);
      expect(m.asks).toMatchObject([{ seat: 1, kind: 'react', skill: 'quayXe', choices: { kind: 'mode', modes: ['rewind'] } }]);
      m.takeOutput();
      say(m, 1, pickMode('rewind'));
      const out = m.takeOutput();
      expect(open(m)).toEqual([false, false]);
      expect(sorted(hand(m, 1))).toBe('AH KH');
      expect(m.table.seats[1]!.hand.some((c) => before.includes(c.id))).toBe(false);
      for (const viewer of [0, 2, 3, 4]) expect(faces(m, viewer)).toBe('-- --');
      for (const { event, views } of out) {
        if (event.t === 'cardDrawn') expect(views.map((v) => (v as { face: unknown }).face !== null)).toEqual([false, true, false, false, false]);
      }
      expect(points(m)[1]).toBe(3); // the same cards, which have been paid
      expect(uses(m, 1)).toBe(3);
    });

    it('and is not asked again while they lie face-down, until the host battles them', () => {
      const m = dealt();
      say(m, 0, stand);
      say(m, 1, pickMode('rewind'));
      say(m, 2, stand);
      expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [0, 1, 2] }]);
      m.takeOutput();
      say(m, 3, battle(1));
      const seen = events(m);
      expect(seen.find((e) => e.t === 'cardsRevealed')).toMatchObject({ reason: 'battle', cards: [{ seat: 3 }, { seat: 3 }, { seat: 1 }, { seat: 1 }] });
      expect(seen.find((e) => e.t === 'battleResolved')).toMatchObject({ foeValue: 21, winner: 1 });
    });

    it('and is asked at every turn for as long as it says no, the one of the host too', () => {
      const m = dealt();
      for (const seat of [0, 2]) {
        say(m, seat, stand);
        expect(m.asks).toMatchObject([{ seat: 1, kind: 'react', choices: { modes: ['rewind'] } }]);
        say(m, 1, pass);
        expect(open(m)).toEqual([true, true]);
      }
      expect(m.asks).toMatchObject([{ seat: 3, kind: 'action' }]);
    });

    it('which Tố Giác can cancel, and then they stay open', () => {
      const m = rig({ hands: ['TS 8S', 'AH KH', '5D 4D', 'TC 9C'], next: '2C', skills: ['traHang', 'quayXe', 'batBai', 'hackNao'] });
      say(m, 2, pickCard(cardId(m, 2, '2C')));
      say(m, 1, pickMode('snapshot'));
      say(m, 0, stand);
      say(m, 1, pickMode('rewind'));
      say(m, 2, pickCard(cardId(m, 2, '4D')));
      expect([open(m), uses(m, 1)]).toEqual([[true, true], 2]);
    });

    it('not without a use, nor without having saved it', () => {
      const m = dealt();
      m.table.seats[1]!.uses = 0;
      say(m, 0, stand);
      expect(m.asks).toMatchObject([{ seat: 2, kind: 'action' }]);

      const unsaved = rig({ hands: ['TS 8S', 'AH KH', '5D 4D', 'TC 9C'], skills: ['traHang', 'quayXe', 'hackNao', 'hackNao'] });
      say(unsaved, 1, pass);
      say(unsaved, 0, stand);
      expect(askFor(unsaved, 1)).toMatchObject({ choices: { modes: ['snapshot'] } });
    });

    it('also five cards, in its own turn or in the next one', () => {
      for (const own of [true, false]) {
        const m = rig({ hands: ['2S 3S', 'TH 8H', '5D 4D', 'TC 9C'], next: '2H 3H 4H', skills: ['quayXe', 'traHang', 'hackNao', 'hackNao'] });
        for (let i = 0; i < 3; i++) say(m, 0, hit);
        expect([points(m)[0], open(m, 0)]).toEqual([5, Array(5).fill(true)]);
        say(m, 0, skill('snapshot'));
        expect(askFor(m, 0)).toMatchObject({ skill: { choices: { modes: ['rewind'] } } }); // the same ranks, but they would come back face-down
        if (own) say(m, 0, skill('rewind'));
        say(m, 0, stand);
        if (!own) say(m, 0, pickMode('rewind'));
        expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
        expect([sorted(hand(m, 0)), open(m, 0)]).toEqual(['2H 2S 3H 3S 4H', Array(5).fill(false)]);
        expect(faces(m, 1, 0)).toBe('-- -- -- -- --');
        expect([points(m)[0], uses(m, 0)]).toEqual([5, own ? 2 : 3]);
      }
    });

    it('but is not asked about any other hand that lies open, or about one that is no longer whole', () => {
      const m = rig({ hands: ['TS 8S', 'TH 8H', '5D 4D', 'TC 9C'], skills: ['traHang', 'quayXe', 'hackNao', 'hackNao'] });
      say(m, 1, pickMode('snapshot'));
      say(m, 0, stand);
      m.table.seats[1]!.hand.forEach((c) => (c.faceUp = true));
      say(m, 1, stand);
      expect(m.asks).toMatchObject([{ seat: 2, kind: 'action' }]);

      const half = dealt();
      half.table.seats[1]!.hand[0]!.faceUp = false;
      say(half, 0, stand);
      expect(half.asks).toMatchObject([{ seat: 2, kind: 'action' }]);
    });
  });
});

describe('Giấu Bài', () => {
  const skills: [SkillId, SkillId, SkillId, SkillId] = ['gatGio', 'traHang', 'hackNao', 'hackNao'];

  it('leaves a card on top for whoever draws next, and tells nobody which', () => {
    const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2H', skills });
    m.takeOutput();
    say(m, 0, skill(cardId(m, 0, 'TS')));
    expect(uses(m, 0)).toBe(2);
    const placed = m.takeOutput().find((o) => o.event.t === 'cardReturned')!;
    for (const view of placed.views) expect(view).toEqual({ t: 'cardReturned', seat: 0, cardId: expect.any(Number), to: 'top', reason: 'skill' });
    say(m, 0, stand);
    m.takeOutput();
    say(m, 1, hit);
    expect(hand(m, 1)).toBe('TH 6H TS');
    // Whoever put it there knows what it is. The others only see a card being drawn.
    const drawn = m.takeOutput().find((o) => o.event.t === 'cardDrawn')!;
    expect(drawn.views.map((v) => show([(v as { face: null }).face]))).toEqual(['TS', 'TS', '--', '--', '--']);
    say(m, 1, hit);
    expect(hand(m, 1)).toBe('TH 6H TS 2H');
  });

  it('always draws from the bottom, even a card that Giả Kim Thuật just returned', () => {
    const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2H 3H', bottom: '7D 8D', skills: ['traHang', 'gatGio', 'hackNao', 'hackNao'] });
    say(m, 0, skill(cardId(m, 0, 'TS')));
    say(m, 0, hit); // from the top, like everybody else
    expect(hand(m, 0)).toBe('6S 2H');
    say(m, 0, stand);
    m.takeOutput();
    say(m, 1, hit);
    expect(hand(m, 1)).toBe('TH 6H TS');
    expect(events(m).find((e) => e.t === 'cardDrawn')).toMatchObject({ from: 'bottom' });
    say(m, 1, hit);
    expect(hand(m, 1)).toBe('TH 6H TS 7D');
    expect(show(m.state.deck.slice(-1))).toBe('3H'); // the top is untouched
  });

  it('never gets back what it placed', () => {
    const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], bottom: '7D', skills });
    say(m, 0, skill(cardId(m, 0, 'TS')));
    say(m, 0, hit);
    expect(hand(m, 0)).toBe('6S 7D');
  });

  const ahead = (m: Match, seat: number): string => show(foreseen(m.state, seat));
  /** What everybody makes of the next card that is drawn. */
  const drawn = (m: Match): string[] => {
    const { views } = m.takeOutput().find((o) => o.event.t === 'cardDrawn')!;
    return views.map((v) => show([(v as { face: null }).face]));
  };

  it('keeps an eye on what it has put there, until somebody draws it', () => {
    const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2H', skills });
    say(m, 0, skill(cardId(m, 0, 'TS')));
    say(m, 0, skill(cardId(m, 0, '6S')));
    expect([0, 1, 2, 3].map((seat) => ahead(m, seat))).toEqual(['6S TS', '', '', '']);
    say(m, 0, stand);
    say(m, 1, hit);
    expect(ahead(m, 0)).toBe('TS');
    say(m, 1, hit);
    expect(ahead(m, 0)).toBe('');
    expect(show(viewOf(m.state, 0).seats[1]!.hand.map((c) => c.face))).toBe('-- -- 6S TS');
    expect(show(viewOf(m.state, 2).seats[1]!.hand.map((c) => c.face))).toBe('-- -- -- --');
  });

  it('cannot tell any more where it lies after somebody has used Tiên Tri, but can with the next one', () => {
    const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2H 3H 4H 5H', skills: ['gatGio', 'tienTri', 'gatGio', 'traHang'] });
    say(m, 0, skill(cardId(m, 0, 'TS')));
    say(m, 0, stand);
    say(m, 1, skill('light'));
    expect(ahead(m, 1)).toBe('TS 2H 3H');
    say(m, 1, pass); // nobody else hears that they lie where they did
    expect([0, 1].map((seat) => ahead(m, seat))).toEqual(['', 'TS 2H 3H']);
    say(m, 1, stand);
    say(m, 2, skill(cardId(m, 2, '4D')));
    expect([0, 1, 2].map((seat) => ahead(m, seat))).toEqual(['', '-- TS 2H 3H', '4D']);
  });

  describe('with a card of somebody else', () => {
    const setup = (): Match => rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2H', bottom: '7D', skills });
    const ids = (m: Match, ...seats: number[]): number[] => seats.flatMap((seat) => m.table.seats[seat]!.hand.map((c) => c.id));

    it('costs two uses, so it takes one of its own with the last one', () => {
      const m = setup();
      expect(askFor(m, 0)).toMatchObject({ skill: { choices: { kind: 'card', cards: ids(m, 0, 1, 2, 3) } } });
      say(m, 0, skill(cardId(m, 1, 'TH')));
      expect(uses(m, 0)).toBe(1);
      say(m, 0, pickMode('top'));
      expect(askFor(m, 0)).toMatchObject({ skill: { choices: { kind: 'card', cards: ids(m, 0) } } });
      expect(m.submit(askFor(m, 0).id, skill(cardId(m, 1, '6H')))).toBe(false);
      say(m, 0, skill(cardId(m, 0, 'TS')));
      expect(uses(m, 0)).toBe(0);
    });

    it('chooses the card by its back, and the end of the deck before it is turned over', () => {
      const m = setup();
      const id = cardId(m, 1, 'TH');
      m.takeOutput();
      say(m, 0, skill(id));
      expect(kinds(m)).toEqual(['skillUsed']);
      expect(m.asks).toMatchObject([{ seat: 0, kind: 'pick', skill: 'gatGio', step: 'place', choices: { kind: 'mode', modes: ['top', 'bottom'] } }]);
      expect(viewOf(m.state, 0).seats[1]!.hand[0]!.face).toBeNull();
      say(m, 0, pickMode('top'));
      const [peeked, returned] = m.takeOutput();
      expect(peeked!.event).toMatchObject({ t: 'cardPeeked', viewer: 0, seat: 1, cardId: id, face: { rank: 10, suit: 'H' } });
      expect(peeked!.views.map((v) => v !== null)).toEqual([true, false, false, false, false]);
      for (const view of returned!.views) expect(view).toEqual({ t: 'cardReturned', seat: 1, cardId: id, to: 'top', reason: 'stash' });
      expect(hand(m, 1)).toBe('6H');
    });

    it('on top waits for the next one, and only the two who have had it know which it is', () => {
      const m = setup();
      say(m, 0, skill(cardId(m, 1, 'TH')));
      say(m, 0, pickMode('top'));
      expect(show(m.state.deck.slice(-2))).toBe('2H TH');
      expect([0, 1, 2, 3].map((seat) => ahead(m, seat))).toEqual(['TH', 'TH', '', '']);
      say(m, 0, stand);
      say(m, 1, stand);
      m.takeOutput();
      say(m, 2, hit);
      expect(hand(m, 2)).toBe('TD 4D TH');
      expect(drawn(m)).toEqual(['TH', 'TH', 'TH', '--', '--']);
    });

    it('at the bottom is the next one it draws itself', () => {
      const m = setup();
      say(m, 0, skill(cardId(m, 1, 'TH')));
      say(m, 0, pickMode('bottom'));
      expect([show(m.state.deck.slice(0, 2)), show(m.state.deck.slice(-1))]).toEqual(['TH 7D', '2H']);
      m.takeOutput();
      say(m, 0, hit);
      expect(hand(m, 0)).toBe('TS 6S TH');
      expect(drawn(m)).toEqual(['TH', 'TH', '--', '--', '--']);
    });

    it('goes on top when nobody says where', () => {
      const m = setup();
      say(m, 0, skill(cardId(m, 1, 'TH')));
      say(m, 0, timeoutAnswer(askFor(m, 0), () => 0.99));
      expect(show(m.state.deck.slice(-1))).toBe('TH');
    });

    it('that everyone has seen, everyone recognises', () => {
      const m = rig({ hands: ['TS 6S', 'AH KH', 'TD 4D', 'TC 9C'], skills });
      say(m, 0, skill(cardId(m, 1, 'AH')));
      say(m, 0, pickMode('top'));
      say(m, 0, stand);
      m.takeOutput();
      say(m, 2, hit);
      expect(drawn(m)).toEqual(Array(5).fill('AH'));
      expect(hand(m, 1)).toBe('KH');
    });

    it('leaves alone whoever has been battled', () => {
      const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD 4D', '5C 6C'], skills: ['traHang', 'hackNao', 'hackNao', 'gatGio'] });
      for (const seat of [0, 1, 2]) say(m, seat, stand);
      say(m, 3, battle(1));
      expect(askFor(m, 3)).toMatchObject({ skill: { choices: { cards: ids(m, 3, 0, 2) } } });
      expect(m.submit(askFor(m, 3).id, skill(cardId(m, 1, 'TH')))).toBe(false);
    });

    it('loses both uses when Tố Giác cancels it, and the card stays where it was', () => {
      const m = rig({ hands: ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2C', skills: ['gatGio', 'batBai', 'hackNao', 'hackNao'] });
      say(m, 1, pickCard(cardId(m, 1, '2C')));
      say(m, 0, skill(cardId(m, 2, 'TD')));
      say(m, 1, pickCard(cardId(m, 1, '6H')));
      expect([uses(m, 0), hand(m, 2)]).toEqual([1, 'TD 4D']);
      expect(viewOf(m.state, 0).seats[2]!.hand[0]!.face).toBeNull();
      expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
    });
  });
});

describe('Nợ Máu', () => {
  const skills: [SkillId, SkillId, SkillId, SkillId] = ['choVay', 'hackNao', 'traHang', 'hackNao'];
  const setup = (mine = 'KS 6S', theirs = '8H TH') => rig({ hands: [mine, theirs, 'TD 4D', 'TC 9C'], skills });
  const lend = (m: ReturnType<typeof rig>, to: number, mine: string, theirs: string): void => {
    say(m, 0, skill([to]));
    say(m, to, pickCard(cardId(m, to, theirs)));
    say(m, 0, pickCard(cardId(m, 0, mine)));
  };
  const targets = (m: ReturnType<typeof rig>) => (askFor(m, 0) as { skill: { choices?: { seats: number[] } } }).skill.choices?.seats;

  it('shows a card of each to the table, then moves 3 points over', () => {
    const m = setup('KS 6S', '7H TH');
    say(m, 0, skill([1]));
    expect(m.asks.map((a) => [a.seat, a.kind === 'pick' && a.step])).toEqual([[0, 'lend'], [1, 'borrow']]);
    m.takeOutput();
    say(m, 0, pickCard(cardId(m, 0, 'KS')));
    expect(kinds(m)).toEqual([]); // nothing is shown until both have chosen
    say(m, 1, pickCard(cardId(m, 1, 'TH')));
    expect(kinds(m)).toEqual(['cardsRevealed', 'pointsLent', 'cardsHidden']);
    expect(m.table.seats[0]!.hand[0]).toMatchObject({ bonus: -3, faceUp: false });
    expect(m.table.seats[1]!.hand[1]).toMatchObject({ bonus: 3, faceUp: false });
    expect(uses(m, 0)).toBe(2);
  });

  it('never lends to the same player twice in a row, until the next round', () => {
    const m = setup();
    expect(targets(m)).toEqual([1, 2, 3]);
    lend(m, 1, 'KS', '8H');
    expect(targets(m)).toEqual([2, 3]);
    expect(m.submit(askFor(m, 0).id, skill([1]))).toBe(false);
    lend(m, 2, 'KS', '4D');
    expect(targets(m)).toEqual([1, 3]);
    lend(m, 1, '6S', '8H');
    expect(m.table.seats[0]!.hand.map((c) => c.bonus)).toEqual([-6, -3]);
    expect(askFor(m, 0)).toMatchObject({ skill: { blocked: 'noUses' } });
    for (const s of [0, 1, 2]) say(m, s, stand);
    for (const s of [0, 1, 2]) say(m, 3, battle(s));
    expect(m.table.seats.map((s) => s.lentTo)).toEqual([null, null, null, null]);
  });

  it('only takes cards worth 4 or more: J Q K are 10, and an ace is 1', () => {
    const lendable = (m: ReturnType<typeof rig>) => {
      const ask = askFor(m, 0);
      if (ask.kind === 'pick' && ask.choices.kind === 'card') return ask.choices.cards.map((id) => m.table.seats[0]!.hand.find((c) => c.id === id)!);
      return null;
    };
    expect(askFor(setup('AS 3S'), 0)).toMatchObject({ skill: { blocked: 'noTarget' } });
    const m = setup('AS 4S');
    say(m, 0, skill([1]));
    expect(show(lendable(m)!.map((c) => c.face))).toBe('4S');

    const king = setup('KS 2S');
    king.table.seats[0]!.uses = 9;
    for (const to of [1, 2, 1]) lend(king, to, 'KS', to === 1 ? '8H' : '4D');
    expect(king.table.seats[0]!.hand[0]!.bonus).toBe(-9); // 10, 7, 4, and now 1
    expect(askFor(king, 0)).toMatchObject({ skill: { blocked: 'noTarget' } });

    const ace = setup('AS 2S');
    ace.table.seats[0]!.hand[0]!.bonus = 3; // Giao Kèo made it a 4
    say(ace, 0, hit);
    say(ace, 0, skill([1]));
    expect(lendable(ace)!.some((c) => c.face!.rank === 1)).toBe(true);
  });

  it('pays a hand it lifts to 21 once, never again for the same cards', () => {
    const m = setup('KS 9S', '8H TH');
    m.table.seats[0]!.uses = 9;
    m.takeOutput();
    lend(m, 1, 'KS', '8H'); // 18 becomes 21
    expect(gains(m)).toEqual([0, 3, 0, 0]);
    lend(m, 2, 'KS', '4D');
    m.table.seats[1]!.hand[0]!.bonus = 0; // back to 18
    lend(m, 1, 'KS', '8H'); // and to 21 again
    expect(m.table.seats[1]!.hand[0]!.bonus).toBe(3);
    expect(gains(m)).toEqual([0, 0, 0, 0]);
  });

  it('picks an allowed card for whoever is too slow', () => {
    const m = setup('AS 9S');
    say(m, 0, skill([1]));
    for (const seat of [0, 1]) say(m, seat, timeoutAnswer(askFor(m, seat), () => 0.99));
    expect(m.table.seats[0]!.hand.map((c) => c.bonus)).toEqual([0, -3]);
    expect(askFor(m, 0).kind).toBe('action');
  });
});

describe('Lừa Đảo', () => {
  const skills: [SkillId, SkillId, SkillId, SkillId] = ['daoLua', 'hackNao', 'hackNao', 'hackNao'];
  const setup = () => rig({ hands: ['5S 6S', 'TH 7H', 'KD 4D', 'AC 9C'], skills });
  const sizes = (m: ReturnType<typeof rig>) => m.table.seats.map((s) => s.hand.length);
  const putIn = (m: ReturnType<typeof rig>, picks: Record<number, string>): void => {
    for (const [seat, card] of Object.entries(picks)) say(m, Number(seat), pickCard(cardId(m, Number(seat), card)));
  };
  const inPool = (m: ReturnType<typeof rig>, text: string): number => m.table.pool!.cards.find((c) => show([c.face]) === text)!.id;

  it('invites as many as it has uses before paying: 3, then 2, then 1', () => {
    const m = setup();
    for (const count of [3, 2, 1]) {
      expect(askFor(m, 0)).toMatchObject({ skill: { choices: { kind: 'seats', seats: [1, 2, 3], count, atLeast: 1 } } });
      expect(m.submit(askFor(m, 0).id, skill([]))).toBe(false);
      if (count < 3) expect(m.submit(askFor(m, 0).id, skill([1, 2, 3].slice(0, count + 1)))).toBe(false);
      say(m, 0, skill([1]));
      for (const seat of [0, 1, 0]) say(m, seat, timeoutAnswer(askFor(m, seat), Math.random));
      expect(uses(m, 0)).toBe(count - 1);
    }
    expect(askFor(m, 0)).toMatchObject({ skill: { blocked: 'noUses' } });
  });

  it('collects one card each, all at once, and only its owner sees them', () => {
    const m = setup();
    say(m, 0, skill([1, 3]));
    expect(m.asks.map((a) => [a.seat, a.ms])).toEqual([[0, 6000], [1, 6000], [3, 6000]]);
    m.takeOutput();
    putIn(m, { 3: 'AC', 0: '5S' });
    expect(kinds(m)).toEqual([]); // nobody can tell what the others chose, or whether they have
    putIn(m, { 1: '7H' });
    const [pooled] = m.takeOutput();
    const faces = pooled!.views.map((v) => (v?.t === 'cardsPooled' ? show(v.cards.map((c) => c.face)) : null));
    expect(faces).toEqual(['5S 7H AC', '-- 7H --', '-- -- --', '-- -- AC', '-- -- --']);
    expect(show(viewOf(m.state, 2).pool!.cards.map((c) => c.face))).toBe('-- -- --');
    expect(sizes(m)).toEqual([1, 1, 2, 1]);
    expect(m.asks).toMatchObject([{ seat: 0, step: 'take', ms: 40_000 }]);
  });

  it('shows the table what it took, deals the rest back unseen, and leaves every hand as big as before', () => {
    const m = setup();
    say(m, 0, skill([1, 2, 3]));
    putIn(m, { 0: '5S', 1: '7H', 2: '4D', 3: 'AC' });
    const before = m.table.pool!.cards.map((c) => c.id);
    m.takeOutput();
    say(m, 0, pickCard(inPool(m, 'AC')));
    expect(sizes(m)).toEqual([2, 2, 2, 2]);
    expect(hand(m, 0)).toBe('6S AC');
    expect(m.table.pool).toBeNull();
    const [taken, dealt] = m.takeOutput();
    for (const v of taken!.views) expect(v).toMatchObject({ t: 'poolTaken', face: { rank: 1, suit: 'C' } });
    const now = [1, 2, 3].map((seat) => m.table.seats[seat]!.hand[1]!);
    expect(show(now.map((c) => c.face)).split(' ').sort()).toEqual(['4D', '5S', '7H']);
    // New ids, or a browser could follow a card through the shuffle. Even the owner no longer knows who has what.
    expect(now.some((c) => before.includes(c.id))).toBe(false);
    const known = dealt!.views.map((v) => (v?.t === 'poolDealt' ? v.cards.map((c) => c.face !== null) : null));
    expect(known).toEqual([[false, false, false], [true, false, false], [false, true, false], [false, false, true], [false, false, false]]);
  });

  it('knows what the only other player got back', () => {
    const m = setup();
    say(m, 0, skill([1]));
    putIn(m, { 0: '5S', 1: 'TH' });
    say(m, 0, pickCard(inPool(m, 'TH')));
    expect(show(viewOf(m.state, 0).seats[1]!.hand.map((c) => c.face))).toBe('-- 5S');
    expect(show(viewOf(m.state, 2).seats[1]!.hand.map((c) => c.face))).toBe('-- --');
  });

  it('puts in the highest card for whoever is too slow, and then takes the best one', () => {
    const m = setup();
    say(m, 0, skill([1, 2, 3]));
    m.takeOutput();
    for (const seat of [0, 1, 2, 3]) say(m, seat, timeoutAnswer(askFor(m, seat), () => 0));
    expect(show(m.table.pool!.cards.map((c) => c.face))).toBe('6S TH KD AC');
    say(m, 0, timeoutAnswer(askFor(m, 0), () => 0)); // it holds a 5
    expect(hand(m, 0)).toBe('5S AC');
    expect(askFor(m, 0).kind).toBe('action');
  });

  it('counts altered points when it looks for the highest card', () => {
    const m = setup();
    m.table.seats[1]!.hand[1]!.bonus = 5; // a 7 worth 12 beats a ten
    say(m, 0, skill([1]));
    expect(timeoutAnswer(askFor(m, 1), () => 0)).toEqual(pickCard(cardId(m, 1, '7H')));
  });

  it('keeps the marker on an altered card while it lies face-down', () => {
    const m = setup();
    m.table.seats[1]!.hand[0]!.bonus = 2;
    m.table.seats[2]!.hand[0]!.bonus = -3;
    say(m, 0, skill([1, 2]));
    putIn(m, { 0: '5S', 1: 'TH', 2: 'KD' });
    const stranger = viewOf(m.state, 3).pool!.cards;
    expect(stranger.map((c) => [c.face, c.bonus, c.faceUp])).toEqual([[null, 0, false], [null, 2, false], [null, -3, false]]);
    say(m, 0, pickCard(inPool(m, '5S')));
    const back = viewOf(m.state, 3).seats.flatMap((s) => s.hand).filter((c) => c.bonus !== 0);
    expect(back.map((c) => c.bonus).sort()).toEqual([-3, 2]);
    expect(back.every((c) => c.face === null)).toBe(true);
    expect(m.table.seats.flatMap((s) => s.hand).filter((c) => c.bonus !== 0).map((c) => [show([c.face]), c.bonus]).sort()).toEqual([['KD', -3], ['TH', 2]]);
  });

  describe('marks the card that comes back', () => {
    const marked = (m: Match): string[] => m.table.seats.map((s) => show(s.hand.filter((c) => c.pooled).map((c) => c.face)));
    const offered = (m: Match, seat: number): string => {
      const ask = askFor(m, seat);
      if (ask.kind !== 'pick' || ask.choices.kind !== 'card') throw new Error('not asked for a card');
      const { cards } = ask.choices;
      return show(m.table.seats[seat]!.hand.filter((c) => cards.includes(c.id)).map((c) => c.face));
    };
    /** Only one guest, so it is clear what they get back. */
    const round = (m: Match, guest: number, mine: string, theirs: string, taken: string): void => {
      say(m, 0, skill([guest]));
      putIn(m, { 0: mine, [guest]: theirs });
      say(m, 0, pickCard(inPool(m, taken)));
    };

    it('and its new owner has to put in another one the next time', () => {
      const m = setup();
      round(m, 1, '5S', 'TH', 'TH');
      expect([hand(m, 1), marked(m)]).toEqual(['7H 5S', ['', '5S', '', '']]);
      say(m, 0, skill([1]));
      expect(offered(m, 1)).toBe('7H');
      expect(m.submit(askFor(m, 1).id, pickCard(cardId(m, 1, '5S')))).toBe(false);
      putIn(m, { 0: '6S', 1: '7H' });
      say(m, 0, pickCard(inPool(m, '6S')));
      // Their own one came back this time, so they have to take turns.
      expect([hand(m, 1), marked(m)]).toEqual(['5S 7H', ['', '7H', '', '']]);
      say(m, 0, skill([1]));
      expect(offered(m, 1)).toBe('5S');
    });

    it('but not for its own player, who can put in the one just taken', () => {
      const m = setup();
      round(m, 1, '5S', 'TH', 'TH');
      say(m, 0, skill([1]));
      expect(offered(m, 0)).toBe('6S TH');
      putIn(m, { 0: 'TH', 1: '7H' });
      say(m, 0, pickCard(inPool(m, 'TH')));
      expect(marked(m)[0]).toBe('');
    });

    it('for each guest, and for as long as they are not invited again', () => {
      const m = setup();
      say(m, 0, skill([1, 2]));
      putIn(m, { 0: '5S', 1: 'TH', 2: 'KD' });
      say(m, 0, pickCard(inPool(m, '5S')));
      const before = marked(m);
      expect(before.map((text) => text.length)).toEqual([0, 2, 2, 0]);
      expect(before.slice(1, 3).sort()).toEqual(['KD', 'TH']);
      round(m, 3, '5S', 'AC', '5S');
      expect(marked(m)).toEqual([...before.slice(0, 3), 'AC']);
      say(m, 0, skill([2]));
      expect(offered(m, 2)).toBe('4D');
    });

    it('for its owner only, or the mark would tell where it goes in a swap', () => {
      const m = setup();
      round(m, 1, '5S', 'TH', 'TH');
      for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[1]!.hand.map((c) => c.pooled === true)).toEqual([false, viewer === 1]);
      expect(viewOf(m.state, 2).seats[1]!.hand[1]!.face).toBeNull();
    });

    it('and chooses the best of the others for whoever is too slow', () => {
      const m = setup();
      round(m, 1, '5S', 'TH', '5S');
      say(m, 0, skill([1]));
      expect(timeoutAnswer(askFor(m, 1), () => 0)).toEqual(pickCard(cardId(m, 1, '7H'))); // the ten is marked
    });

    it('unless it is the only one they have', () => {
      const m = setup();
      m.table.seats[1]!.hand.pop();
      round(m, 1, '5S', 'TH', '5S');
      expect(marked(m)[1]).toBe('TH');
      say(m, 0, skill([1]));
      expect(offered(m, 1)).toBe('TH');
      expect(timeoutAnswer(askFor(m, 1), () => 0)).toEqual(pickCard(cardId(m, 1, 'TH')));
    });

    it('and the mark does not go to somebody else with it', () => {
      const m = rig({ hands: ['5S 6S', 'TH 7H', 'KD 4D', 'AC 9C'], skills: ['daoLua', 'latKeo', 'hackNao', 'hackNao'] });
      round(m, 2, '5S', 'KD', 'KD');
      expect(marked(m)).toEqual(['', '', '5S', '']);
      say(m, 0, stand);
      say(m, 1, skill(cardId(m, 2, '5S')));
      expect([hand(m, 1), marked(m)]).toEqual(['TH 7H 5S', ['', '', '', '']]);
    });
  });
});

describe('Tố Giác', () => {
  const skills: [SkillId, SkillId, SkillId, SkillId] = ['hackNao', 'traHang', 'batBai', 'latKeo'];
  /** `third` is what Tố Giác is dealt on top of its two. */
  const setup = (third = '2D', more: Partial<Parameters<typeof rig>[0]> = {}) =>
    rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'], next: `${third} 7S 2S`, skills, ...more });
  const kept = (m: ReturnType<typeof rig>, drop = '2D') => (say(m, 2, pickCard(cardId(m, 2, drop))), m);

  it('is dealt a third card and drops one of the three to the bottom', () => {
    const m = setup();
    expect(m.asks).toMatchObject([{ seat: 2, kind: 'pick', step: 'drop', ms: 16_000 }]);
    expect(hand(m, 2)).toBe('TD 4D 2D');
    expect(kinds(m)).not.toContain('playStarted'); // everyone waits for it
    say(m, 2, pickCard(cardId(m, 2, 'TD')));
    expect(hand(m, 2)).toBe('4D 2D');
    expect(show([m.state.deck[0]!])).toBe('TD');
    expect(uses(m, 2)).toBe(3);
    expect(askFor(m, 0).kind).toBe('action');
  });

  it('keeps the best two when the clock runs out', () => {
    const m = setup('KD');
    say(m, 2, timeoutAnswer(askFor(m, 2), () => 0));
    expect(hand(m, 2)).toBe('TD KD');
  });

  it('cancels a skill for a use and a card. What was paid for it is gone', () => {
    const m = kept(setup());
    say(m, 0, skill([1, 3]));
    expect(uses(m, 0)).toBe(1);
    expect(m.asks).toMatchObject([{ seat: 2, kind: 'react', skill: 'batBai', ms: 16_000, against: { seat: 0, skill: 'hackNao' } }]);
    m.takeOutput();
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(events(m)).toMatchObject([
      { t: 'skillUsed', seat: 2, skill: 'batBai', uses: 2 },
      { t: 'cardReturned', seat: 2, to: 'bottom' },
      { t: 'skillCancelled', seat: 0, skill: 'hackNao', by: 2 },
    ]);
    expect(hand(m, 2)).toBe('TD');
    expect(show([m.state.deck[0]!])).toBe('4D');
    // Nobody is asked to show a card, and the turn goes on.
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
    expect([uses(m, 0), uses(m, 2)]).toEqual([1, 2]);
  });

  describe('has its girl take the portrait of whoever has paid', () => {
    const wrecked = (m: ReturnType<typeof rig>) => m.table.seats.map((s) => s.wrecked);
    /** An uses Giao Kèo, and Tố Giác cancels it. */
    const cancelled = () => {
      const m = kept(setup());
      say(m, 0, skill([1, 3]));
      say(m, 2, pickCard(cardId(m, 2, '4D')));
      m.takeOutput();
      return m;
    };

    it('before anybody is asked, and give it back if nothing comes of it', () => {
      const m = kept(setup());
      m.takeOutput();
      say(m, 0, skill([1, 3]));
      expect(events(m)).toMatchObject([{ t: 'skillUsed', seat: 0 }, { t: 'seatCuffed', seat: 0, by: 2 }]);
      expect(m.table.cuffed).toEqual({ seat: 0, by: 2 });
      say(m, 2, pass);
      expect(events(m)[0]).toEqual({ t: 'seatFreed', seat: 0, by: 2 });
      expect([m.table.cuffed, wrecked(m)]).toEqual([null, [false, false, false, false]]);
    });

    it('but not when nobody could cancel it', () => {
      for (const without of [{ uses: 0 }, { hand: [] }]) {
        const m = kept(setup());
        Object.assign(m.table.seats[2]!, without);
        m.takeOutput();
        say(m, 0, skill([1, 3]));
        expect(kinds(m)).toEqual(['skillUsed']);
      }
    });

    it('and leave a wreck until they use a skill again', () => {
      const m = cancelled();
      expect([m.table.cuffed, wrecked(m)]).toEqual([null, [true, false, false, false]]);
      say(m, 0, hit);
      say(m, 3, pass);
      expect(wrecked(m)[0]).toBe(true);
      say(m, 0, skill([1, 3]));
      expect([m.table.cuffed, wrecked(m)[0]]).toEqual([{ seat: 0, by: 2 }, false]);
    });

    it('or until the turn is over, whoever has it', () => {
      const own = cancelled();
      say(own, 0, stand);
      expect(wrecked(own)).toEqual([false, false, false, false]);

      const guest = kept(setup());
      say(guest, 0, hit);
      say(guest, 3, pickCard(cardId(guest, 3, '9C'))); // Đoạt Mệnh, in the turn of somebody else
      say(guest, 2, pickCard(cardId(guest, 2, '4D')));
      expect(wrecked(guest)).toEqual([false, false, false, true]);
      say(guest, 0, stand);
      expect(wrecked(guest)).toEqual([false, false, false, false]);
    });

    it('or, for a host, until the battles begin', () => {
      const m = kept(setup('2D', { skills: ['traHang', 'latKeo', 'batBai', 'hackNao'] }));
      say(m, 0, stand);
      say(m, 1, stand);
      say(m, 2, stand);
      say(m, 3, skill([0, 3]));
      say(m, 2, pickCard(cardId(m, 2, '4D')));
      expect(wrecked(m)).toEqual([false, false, false, true]);
      say(m, 3, battle(0));
      expect(wrecked(m)).toEqual([false, false, false, false]);
    });
  });

  it('can let it happen, and cannot do anything without uses or without a card', () => {
    const m = kept(setup());
    say(m, 0, skill([1, 3]));
    say(m, 2, pass);
    expect(m.asks.map((a) => [a.seat, a.kind])).toEqual([[1, 'pick'], [3, 'pick']]);

    for (const without of [{ uses: 0 }, { hand: [] }]) {
      const n = kept(setup());
      Object.assign(n.table.seats[2]!, without);
      say(n, 0, skill([1, 3]));
      expect(n.asks.map((a) => [a.seat, a.kind])).toEqual([[1, 'pick'], [3, 'pick']]);
    }
  });

  it('cancels a reaction too, but nothing that is free', () => {
    const m = kept(setup());
    m.takeOutput();
    say(m, 0, hit);
    expect(kinds(m)).toContain('cardPeeked'); // Đoạt Mệnh's passive goes ahead
    say(m, 3, pickCard(cardId(m, 3, '9C')));
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(hand(m, 0)).toBe('TS 8S 7S');
    expect(uses(m, 3)).toBe(2);
    say(m, 0, stand);
    expect(kinds(m)).toContain('usesGained'); // Giả Kim Thuật's as well
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);

    const saver = kept(setup('2D', { skills: ['quayXe', 'traHang', 'batBai', 'latKeo'] }));
    say(saver, 0, skill('snapshot'));
    expect(saver.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
    say(saver, 0, hit);
    say(saver, 3, pass);
    say(saver, 0, skill('rewind'));
    say(saver, 2, pickCard(cardId(saver, 2, '4D')));
    expect(hand(saver, 0)).toBe('TS 8S 7S');
    expect(uses(saver, 0)).toBe(2);
  });

  it('does not count a cancelled loan as one', () => {
    const m = kept(setup('2D', { skills: ['choVay', 'traHang', 'batBai', 'latKeo'] }));
    say(m, 0, skill([1]));
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { seats: [1, 2, 3] } } });
  });

  it('as host, ends the round only with a xì dách in the first two cards', () => {
    const dealt = setup('2D', { hands: ['TS 8S', 'KH 3H', 'AD KD', 'TC 9C'], host: 2, skills });
    expect(gains(dealt)).toEqual([0, 0, 6, 0]);

    const chosen = setup('AD', { host: 2 });
    chosen.takeOutput();
    say(chosen, 2, pickCard(cardId(chosen, 2, '4D')));
    const seen = events(chosen);
    expect(seen.filter((e) => e.t === 'pointsGained')).toEqual([{ t: 'pointsGained', seat: 2, amount: 3, points: 3, reason: 'blackjack' }]);
    expect(seen.map((e) => e.t)).not.toContain('roundEnded');
    expect(chosen.table.seats[2]!.status).toBe('waiting');
    expect(askFor(chosen, 3).kind).toBe('action');
  });

  it('otherwise gets the normal +3 for one it chose, and is still battled', () => {
    const m = setup('AD');
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(points(m)).toEqual([0, 0, 3, 0]);
    for (const s of [0, 1, 2]) say(m, s, stand);
    expect(askFor(m, 3)).toMatchObject({ battle: [0, 1, 2] });
    // Dealt as the first two, it has nothing left to do and gets no third card.
    const dealt = setup('2D', { hands: ['TS 8S', 'KH 3H', 'AD KD', 'TC 9C'] });
    expect(dealt.table.seats[2]).toMatchObject({ status: 'stood', points: 3 });
    expect(hand(dealt, 2)).toBe('AD KD');
    for (const s of [0, 1]) say(dealt, s, stand);
    expect(askFor(dealt, 3)).toMatchObject({ battle: [0, 1, 2] });
  });

  it('settles before Chí Mạng looks at the deck', () => {
    const m = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC 9C'], next: 'AD 7S 2S 5S', skills: ['beLai', 'traHang', 'batBai', 'latKeo'], stopAtLook: true });
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    expect(points(m)).toEqual([0, 0, 3, 0]);
    expect(askFor(m, 0)).toMatchObject({ kind: 'look', faces: [{ rank: 7 }, { rank: 2 }, { rank: 5 }] });
  });
});

describe('a dealt xì dách', () => {
  /** Seat 0 has one, and seat 1 is the first to have a turn. */
  const setup = (by: SkillId, next = ''): Match => rig({ hands: ['AS KS', '2H 6H', 'TD 4D', 'TC 9C'], next, skills: ['traHang', by, 'hackNao', 'hackNao'] });
  const theirs = (m: Match, text: string): number => cardId(m, 0, text);

  it.each<[string, SkillId, string, (m: Match) => void, { left: string; foeValue: number; young: number[] }]>([
    ['robbed', 'latKeo', '', (m) => say(m, 1, skill(theirs(m, 'AS'))), { left: 'KS', foeValue: 10, young: [0] }],
    ['struck out', 'xoaSo', '', (m) => say(m, 1, skill(theirs(m, 'KS'))), { left: 'AS KS', foeValue: 11, young: [0] }],
    ['hidden in the deck', 'gatGio', '', (m) => (say(m, 1, skill(theirs(m, 'AS'))), say(m, 1, pickMode('top'))), { left: 'KS', foeValue: 10, young: [0] }],
    [
      'pooled', 'daoLua', '',
      (m) => {
        say(m, 1, skill([0]));
        say(m, 0, pickCard(theirs(m, 'AS')));
        say(m, 1, pickCard(cardId(m, 1, '2H')));
        say(m, 1, pickCard(m.table.pool!.cards.find((c) => show([c.face]) === 'AS')!.id));
      },
      { left: 'KS 2H', foeValue: 12, young: [0] },
    ],
    [
      'given points', 'choVay', '',
      (m) => (say(m, 1, skill([0])), say(m, 0, pickCard(theirs(m, 'KS'))), say(m, 1, pickCard(cardId(m, 1, '6H')))),
      { left: 'AS KS', foeValue: 14, young: [0] },
    ],
    [
      'boosted over 21', 'hackNao', '',
      (m) => {
        say(m, 1, skill([0, 1]));
        say(m, 0, pickCard(theirs(m, 'KS')));
        say(m, 1, pickCard(cardId(m, 1, '2H')));
        say(m, 1, pickCard(theirs(m, 'KS')));
      },
      { left: 'AS KS', foeValue: 22, young: [] },
    ],
    [
      'sent cards until it is over 21', 'beLai', '5D 7D',
      (m) => {
        for (let i = 0; i < 2; i++) say(m, 1, hit), say(m, 1, pickSeat(0));
      },
      { left: 'AS KS 5D 7D', foeValue: 23, young: [] },
    ],
  ])('can be %s, and is battled with what is left', (_, by, next, play, { left, foeValue, young }) => {
    const m = setup(by, next);
    play(m);
    expect(hand(m, 0)).toBe(left);
    for (const seat of [1, 2]) say(m, seat, stand);
    m.takeOutput();
    say(m, 3, battle(0));
    expect(events(m).find((e) => e.t === 'battleResolved')).toMatchObject({ foe: 0, foeValue, hostValue: 19, young, winner: 3 });
    expect(points(m)).toEqual([3, 0, 0, 2]); // what it was paid stays
  });

  it('is the best hand there is for Án Tử', () => {
    const m = setup('chemDau', '2D');
    say(m, 1, skill('raise'));
    for (const seat of [1, 2]) say(m, seat, stand);
    m.takeOutput();
    say(m, 3, battle(0));
    say(m, 1, pass); // leaves the ace where it is
    const seen = events(m);
    expect(seen.find((e) => e.t === 'scytheSwung')).toMatchObject({ by: 1, checked: [0, 2], cuts: [{ seat: 0, face: { rank: 1, suit: 'S' } }] });
    expect(seen.find((e) => e.t === 'battleResolved')).toMatchObject({ foeValue: 12, young: [0], winner: 3 });
  });

  it('can be challenged by Khô Máu, because that turn is as good as over', () => {
    const m = setup('khoMau');
    m.table.seats[1]!.points = 5;
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { kind: 'seats', seats: [0] } } });
    say(m, 1, skill([0]));
    say(m, 0, pickMode('accept'));
    say(m, 1, pass); // no tags
    expect(events(m).find((e) => e.t === 'duelResolved')).toMatchObject({ by: 1, foe: 0, byValue: 8, foeValue: 21, winner: 0 });
    expect(points(m)).toEqual([5, 3, 0, 0]);
  });

  it('does not lie open for whoever takes a card of it', () => {
    const m = setup('latKeo');
    say(m, 1, skill(theirs(m, 'AS')));
    expect(m.table.seats[1]!.hand.map((c) => c.faceUp)).toEqual([false, false, false]);
    expect(m.table.seats[0]!.hand.map((c) => c.faceUp)).toEqual([true]);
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
    // Vùng Ký Ức held 19, then 24, then 23, and is asked once, about the end result.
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

describe('Vũ Hội', () => {
  const hands: [string, string, string, string] = ['TS 6S', 'TH 6H', 'TD 4D', 'TC 9C'];
  const setup = (skills: [SkillId, SkillId, SkillId, SkillId] = ['anhEm', 'hackNao', 'traHang', 'gatGio']) => rig({ hands, next: '2S 3S', skills });
  const score = (m: Match, seat: number, metres: number): void => say(m, seat, { do: 'score', score: metres });

  it('has everyone play at once, pays the first three, and goes on with the same turn', () => {
    const m = setup();
    say(m, 0, hit);
    m.takeOutput();
    say(m, 0, skill('sotDat'));
    expect(kinds(m)).toEqual(['skillUsed', 'minigameStarted']);
    expect(m.asks.map((a) => [a.seat, a.kind, a.ms])).toEqual([0, 1, 2, 3].map((seat) => [seat, 'game', 33_000]));
    expect(m.table.minigame).toMatchObject({ game: 'sotDat', playMs: 30_000 });
    expect(uses(m, 0)).toBe(0);
    const before = structuredClone(m.table);
    score(m, 2, 97);
    score(m, 0, 40);
    score(m, 3, 118);
    expect(kinds(m)).toEqual([]); // nobody hears about anybody's result before all have finished
    score(m, 1, 97);
    expect(m.takeOutput().map((o) => o.event)).toEqual([
      { t: 'minigameEnded', game: before.minigame!.game, scores: [40, 97, 97, 118], rewards: [0, 2, 2, 3] },
      { t: 'pointsGained', seat: 3, amount: 3, points: 3, reason: 'minigame' },
      { t: 'pointsGained', seat: 1, amount: 2, points: 2, reason: 'minigame' },
      { t: 'pointsGained', seat: 2, amount: 2, points: 2, reason: 'minigame' },
      { t: 'pointsGained', seat: 0, amount: 1, points: 1, reason: 'party' }, // last, and the party was theirs
    ]);
    expect(m.table).toEqual({ ...before, minigame: null, seats: before.seats.map((s, i) => ({ ...s, points: [1, 2, 2, 3][i] })) });
    expect(askFor(m, 0)).toMatchObject({ kind: 'action', hit: true, stand: true, skill: { blocked: 'noUses' } });
    say(m, 0, hit);
    expect(hand(m, 0)).toBe('TS 6S 2S 3S');
  });

  it('gives nothing to somebody without a score, not even for third place', () => {
    const m = setup();
    say(m, 0, skill('sotDat'));
    score(m, 0, 12);
    for (const seat of [1, 2, 3]) say(m, seat, timeoutAnswer(askFor(m, seat), Math.random));
    expect(points(m)).toEqual([4, 0, 0, 0]);
  });

  it('works for the host between two battles', () => {
    const m = setup(['traHang', 'hackNao', 'latKeo', 'anhEm']);
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    say(m, 3, battle(0));
    say(m, 3, skill('cuopNgoi'));
    [30, 20, 10, 40].forEach((metres, seat) => score(m, seat, metres));
    expect(points(m)).toEqual([2, 1, 0, 6]);
    expect(askFor(m, 3)).toMatchObject({ kind: 'action', battle: [1, 2] });
  });

  it('can be cancelled like any skill that costs a use, and then nobody plays', () => {
    const m = rig({ hands, next: '2D 5S', skills: ['anhEm', 'batBai', 'traHang', 'gatGio'] });
    say(m, 1, pickCard(cardId(m, 1, '2D')));
    say(m, 0, skill('sotDat'));
    say(m, 1, pickCard(cardId(m, 1, '6H')));
    expect(m.table.minigame).toBeNull();
    expect(uses(m, 0)).toBe(0);
    expect(points(m)).toEqual([0, 0, 0, 0]);
    expect(askFor(m, 0).kind).toBe('action');
  });

  it('is whichever game its owner wants, unless somebody is trying one out', () => {
    expect(askFor(setup(), 0)).toMatchObject({ skill: { choices: { kind: 'mode', modes: MINIGAME_IDS } } });
    for (const game of MINIGAME_IDS) {
      const m = setup();
      say(m, 0, skill(game));
      expect(m.table.minigame).toMatchObject({ game });
    }
  });

  it('takes a score from nobody who claims less than nothing, or half a metre', () => {
    const m = setup();
    say(m, 0, skill('sotDat'));
    for (const metres of [-1, 0.5, NaN, Infinity]) expect(m.submit(askFor(m, 0).id, { do: 'score', score: metres })).toBe(false);
    expect(m.submit(askFor(m, 0).id, pass)).toBe(false);
  });

  it('is the same game after the room was woken from storage in the middle of it', () => {
    const m = setup();
    say(m, 0, skill('sotDat'));
    score(m, 1, 50);
    const back = Match.restore(JSON.parse(JSON.stringify(m.save())));
    expect(back.table).toEqual(m.table);
    expect(back.asks).toEqual(m.asks);
    for (const seat of [0, 2, 3]) score(back, seat, 0);
    expect(points(back)).toEqual([1, 3, 0, 0]);
  });
});
