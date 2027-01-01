import { describe, expect, it } from 'vitest';
import { battleValue, isLegal, newMatchState, timeoutAnswer, viewOf, type Match, type SkillId, type TableEvent } from '../src/engine/index.ts';
import { NETWORK_GRACE } from '../src/protocol/pacing.ts';
import {
  askFor, battle, cardId, cards, events, gains, hand, hit, kinds, pass, pickCard, pickMode, pickSeat, points, rig, say, show, skill, stand, stick,
} from './helpers.ts';
import { dice } from './simulate.ts';
import { World, type Client } from './world.ts';

type Options = Partial<Parameters<typeof rig>[0]>;
const skills: [SkillId, SkillId, SkillId, SkillId] = ['liDon', 'traHang', 'hackNao', 'hackNao'];
/** Seat 0 has 18 and the host 19. The two cards after that are the new hand. */
const setup = (next: string, more: Options = {}): Match => rig({ hands: ['TS 8S', 'TH 6H', 'TD 4D', 'TC 9C'], next, skills, ...more });
/** The host battles seat 0, who shows itself and keeps all of its cards. */
const fight = (m: Match): void => {
  say(m, 3, battle(0));
  if (m.asks[0]?.kind === 'pick' && m.asks[0].step === 'rage') say(m, 0, pass);
};
/** Everyone stands, and the host starts with seat 0. */
const lose = (m: Match): void => {
  for (const seat of [0, 1, 2]) say(m, seat, stand);
  m.takeOutput();
  fight(m);
};
const resolved = (m: Match): TableEvent | undefined => events(m).find((e) => e.t === 'battleResolved');
const asked = (m: Match): unknown[] => m.asks.map((a) => [a.seat, a.kind]);

describe('Quyết Đấu', () => {
  it('comes back from a loss with two new cards and a whole turn, and is battled once more', () => {
    const m = setup('5S 7S 2S 3S');
    lose(m);
    expect(events(m).map((e) => ('seat' in e ? `${e.t} ${e.seat}` : e.t))).toEqual([
      'gunDrawn 0', 'battleStarted', 'cardsRevealed', 'battleResolved', 'pointsGained 3',
      'skillUsed 0', 'handShot 0', 'cardReturned 0', 'cardReturned 0', 'cardDrawn 0', 'cardDrawn 0', 'rematch 0', 'turnStarted 0',
    ]);
    expect(points(m)).toEqual([0, 0, 0, 2]); // the host keeps these
    expect(show(m.state.deck.slice(0, 2)).split(' ').sort()).toEqual(['8S', 'TS']);
    expect(hand(m, 0)).toBe('5S 7S');
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action', hit: true, stand: true, battle: [] }]);
    say(m, 0, hit);
    say(m, 0, hit);
    m.takeOutput();
    say(m, 0, stand);
    expect(kinds(m)).toEqual(['stood', 'turnResumed']);
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', stand: false, battle: [0, 1, 2] }]);
    expect(m.table).toMatchObject({ phase: 'host', turn: 3 });

    // Once only. After that the host finishes the round as usual.
    m.takeOutput();
    fight(m);
    expect(resolved(m)).toMatchObject({ hostValue: 19, foeValue: 8, halfOf: 17, winner: 3 });
    expect(m.asks).toMatchObject([{ seat: 3, battle: [1, 2] }]);
    say(m, 3, hit);
    say(m, 3, battle(2));
    m.takeOutput();
    say(m, 3, battle(1));
    expect(kinds(m)).toContain('roundEnded');
    expect(m.table.round).toBe(2);
  });

  it('does nothing after a win', () => {
    const m = setup('5S 7S', { hands: ['TS KS', 'TH 6H', 'TD 4D', 'TC 9C'] });
    lose(m);
    expect(kinds(m)).not.toContain('rematch');
    expect(m.asks).toMatchObject([{ seat: 3, battle: [1, 2] }]);
    expect(m.table.seats[0]).toMatchObject({ uses: 1, battled: true, halved: false });
  });

  it('comes back from a tie as well, and both keep their point', () => {
    const m = setup('5S 7S', { hands: ['TS 9S', 'TH 6H', 'TD 4D', 'TC 9C'] });
    lose(m);
    expect(points(m)).toEqual([1, 0, 0, 1]);
    expect(hand(m, 0)).toBe('5S 7S');
    expect(m.table.seats[0]).toMatchObject({ uses: 0, halved: true });
    expect(asked(m)).toEqual([[0, 'action']]);
  });

  it('comes back with a whole turn after a dealt xì dách as well, which left it none the first time', () => {
    const m = setup('2C 5S 7S', { hands: ['AS KS', 'TH 6H', 'TD 4D', 'TC 9C'] });
    for (const seat of [1, 2]) say(m, seat, stand);
    say(m, 3, hit); // 21 against 21
    fight(m);
    expect(points(m)).toEqual([4, 0, 0, 1]);
    expect([hand(m, 0), m.table.seats[0]!.status]).toEqual(['5S 7S', 'acting']);
    expect(asked(m)).toEqual([[0, 'action']]);
    say(m, 0, stand);
    expect(m.asks).toMatchObject([{ seat: 3, battle: [0, 1, 2] }]);
  });

  it('does nothing when somebody else loses', () => {
    const m = setup('5S 7S');
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    say(m, 3, battle(1));
    expect(m.asks).toMatchObject([{ seat: 3, battle: [0, 2] }]);
  });

  it('comes back after going bust as well', () => {
    const m = setup('KH 5S 7S');
    say(m, 0, hit);
    lose(m);
    expect(hand(m, 0)).toBe('5S 7S');
    expect(asked(m)).toEqual([[0, 'action']]);
  });

  it('can be the last one to be battled', () => {
    const m = setup('5S 7S');
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    for (const seat of [1, 2]) say(m, 3, battle(seat));
    fight(m);
    expect(asked(m)).toEqual([[0, 'action']]);
    expect(m.table.round).toBe(1);
    say(m, 0, stand);
    expect(m.asks).toMatchObject([{ seat: 3, battle: [0] }]);
    fight(m);
    expect(m.table.round).toBe(2);
  });

  it('never costs the host a turn, nor gives them a second one', () => {
    const m = setup('5S 7S', { skills: ['liDon', 'hackNao', 'latKeo', 'traHang'] });
    lose(m);
    expect(m.table.seats[3]).toMatchObject({ uses: 5, status: 'waiting' });
    say(m, 0, stand);
    expect(m.table.seats[3]).toMatchObject({ uses: 5, status: 'acting' }); // Giả Kim Thuật's two are for a new turn
    say(m, 3, hit);
    expect(asked(m)).toEqual([[2, 'react']]);
  });

  it.each([
    ['KS QS', 'AS', 31, [0]],
    ['AS KH', 'AH', 32, []],
  ] as const)('needs 32 in the second battle, or it is non: %s %s', (two, third, halfOf, young) => {
    const m = setup(`${two} ${third}`);
    lose(m);
    say(m, 0, hit);
    say(m, 0, stand);
    m.takeOutput();
    fight(m);
    expect(resolved(m)).toMatchObject({ foeValue: Math.floor(halfOf / 2), halfOf, young, winner: 3 });
  });

  describe('counts half of the hand', () => {
    const half = (text: string): [number, number] => {
      const { value, total } = battleValue(cards(text).map((face) => ({ face, bonus: 0 })), true);
      return [total, value];
    };

    it('rounded down, with every ace worth what is best for the half', () => {
      expect(half('KS 8S')).toEqual([18, 9]);
      expect(half('KS 9S')).toEqual([19, 9]);
      expect(half('AS KS')).toEqual([21, 10]);
      expect(half('AS KS QS')).toEqual([31, 15]); // 21 for anyone else, with an ace of 1
      expect(half('AS KS QS JS')).toEqual([41, 20]);
      expect(half('AS KS QS JS 2S')).toEqual([43, 21]);
      expect(half('AS KS QS JS 3S')).toEqual([43, 21]); // 11 would be 44, so 10
      expect(half('AS KS QS JS 4S')).toEqual([35, 17]); // only 1 is left
      expect(half('AS AH')).toEqual([22, 11]);
      expect(half('AS AH KS')).toEqual([32, 16]);
      expect(half('AS AH KS QS')).toEqual([42, 21]);
      expect(half('AS AH KS QS JS')).toEqual([42, 21]); // 11 and 1
    });

    it('and is bust only above 21: 42 and 43 are 21, 44 is not', () => {
      expect(half('KS QS JS TS 2S')).toEqual([42, 21]);
      expect(half('KS QS JS TS 3S')).toEqual([43, 21]);
      expect(half('KS QS JS TS 4S')).toEqual([44, 22]);

      for (const [last, foeValue, winner] of [['2S', 21, 0], ['3S', 21, 0], ['4S', 22, 3]] as const) {
        const m = setup(`KS QS JS TH ${last}`, { hands: ['TS 8S', '9H 6H', 'TD 4D', 'TC 9C'] });
        lose(m);
        for (let i = 0; i < 3; i++) say(m, 0, hit);
        say(m, 0, stand);
        m.takeOutput();
        fight(m);
        expect(resolved(m)).toMatchObject({ foeValue, halfOf: 40 + Number(last[0]), winner });
      }
    });

    it('but pays for 21 and for five cards by the whole of it', () => {
      const m = setup('AS KS 2S');
      lose(m);
      expect(gains(m)).toEqual([3, 0, 0, 2]);
      expect(m.table.seats[0]!.status).toBe('acting'); // paid, but not out: there is still a battle to come
      say(m, 0, stand);
      m.takeOutput();
      fight(m);
      expect(resolved(m)).toMatchObject({ foeValue: 10, halfOf: 21, winner: 3 });

      for (const [last, gain] of [['8H', 5], ['9H', 0]] as const) {
        const five = setup(`2S 3S 4S 4H ${last}`);
        lose(five);
        for (let i = 0; i < 3; i++) say(five, 0, hit);
        expect(gains(five)).toEqual([gain, 0, 0, 2]);
      }
    });

    it('in that battle and no other: the first one counts in full', () => {
      const m = setup('5S 7S');
      lose(m);
      expect(resolved(m)).toMatchObject({ foeValue: 18, halfOf: null });
      say(m, 0, stand);
      fight(m);
      for (const seat of [1, 2]) say(m, 3, battle(seat));
      expect(m.table.round).toBe(2);
      expect(m.table.seats.some((s) => s.halved)).toBe(false);
    });
  });

  it('can be cancelled by Tố Giác, and has lost its use all the same', () => {
    const m = setup('2D 5S 7S', { skills: ['liDon', 'batBai', 'hackNao', 'traHang'], disguise: 'latKeo' });
    say(m, 1, pickCard(cardId(m, 1, '2D')));
    lose(m);
    expect(kinds(m)).toContain('unmasked');
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'react', skill: 'batBai', against: { seat: 0, skill: 'liDon' } }]);
    say(m, 1, pickCard(cardId(m, 1, '6H')));
    expect(kinds(m)).toEqual(['skillUsed', 'cardReturned', 'skillCancelled']);
    expect(hand(m, 0)).toBe('TS 8S');
    expect(m.table.seats[0]).toMatchObject({ uses: 0, battled: true, halved: false });
    expect(m.asks).toMatchObject([{ seat: 3, battle: [1, 2] }]);
  });
});

/** Seat 1 has Khô Máu, and seat 0 accepts. Nobody gets any tags. */
const duel = (m: Match): void => {
  say(m, 1, skill([0]));
  say(m, 0, pickMode('accept'));
  say(m, 1, pass);
};

describe('Cuồng Nộ', () => {
  const start = (more: Options = {}, by: SkillId = 'traHang'): Match => {
    const m = setup('2D 5S 7S', { hands: ['TS 8S', 'TH 6H', 'TD 4D', 'TC 9C'], skills: ['liDon', 'traHang', 'hackNao', by], disguise: 'latKeo', ...more });
    say(m, 0, hit);
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    m.takeOutput();
    return m;
  };

  it('shows itself when its battle starts, and may drop a card before anything is turned up', () => {
    const m = start({ next: '9S 5S 7S' }); // 27
    say(m, 3, battle(0));
    expect(kinds(m)).toEqual(['unmasked', 'gunDrawn']);
    expect(m.table.gun).toBe(0); // so whoever comes to the table now sees her as well
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'pick', step: 'rage', optional: true, choices: { kind: 'card', cards: m.table.seats[0]!.hand.map((c) => c.id) } }]);
    const dropped = cardId(m, 0, '8S');
    say(m, 0, pickCard(dropped));
    const seen = events(m);
    expect(seen.map((e) => e.t).slice(0, 3)).toEqual(['cardShot', 'cardReturned', 'battleStarted']);
    expect(seen[0]).toEqual({ t: 'cardShot', seat: 0, cardId: dropped }); // which card, but not what is on it
    expect(seen[1]).toMatchObject({ to: 'bottom', reason: 'rage' });
    expect(seen.find((e) => e.t === 'battleResolved')).toMatchObject({ foeValue: 19, hostValue: 19, winner: null });
  });

  it('is there in every battle, the second one too, and costs nothing', () => {
    const m = start({ hands: ['TS 4S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '2S 5S 7S 9D' }); // 16
    fight(m);
    expect(m.table.seats[0]!.uses).toBe(0);
    say(m, 0, stand);
    m.takeOutput();
    expect(m.table.gun).toBe(0); // she has stayed for the whole extra turn
    say(m, 3, battle(0));
    expect(kinds(m)).toEqual([]); // and need not come again
    expect(m.asks).toMatchObject([{ seat: 0, step: 'rage' }]);
    say(m, 0, pickCard(cardId(m, 0, '5S')));
    const seen = events(m);
    expect(seen.map((e) => e.t)).toContain('cardShot');
    expect(seen.find((e) => e.t === 'battleResolved')).toMatchObject({ foeValue: 3, halfOf: 7 });
    expect(m.table.gun).toBeNull();
  });

  it('cannot be cancelled', () => {
    const m = setup('2D 5S 7S', { skills: ['liDon', 'batBai', 'hackNao', 'traHang'], disguise: 'latKeo' });
    say(m, 1, pickCard(cardId(m, 1, '2D')));
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    say(m, 3, battle(0));
    say(m, 0, pickCard(cardId(m, 0, '8S')));
    expect(m.asks).toMatchObject([{ seat: 1, skill: 'batBai', against: { skill: 'liDon' } }]); // that is about coming back
    expect(hand(m, 0)).toBe('TS');
  });

  it('keeps every card when nobody answers', () => {
    const m = start({ next: '2S 5S 7S' });
    say(m, 3, battle(0));
    say(m, 0, timeoutAnswer(askFor(m, 0), () => 0));
    expect(resolved(m)).toMatchObject({ foeValue: 20 });
  });

  it('is not there in a duel, which it fights in disguise and with every card', () => {
    const m = rig({ hands: ['TS 8S', 'TH 9H', 'TD 4D', 'TC 6C'], skills: ['liDon', 'khoMau', 'hackNao', 'hackNao'], disguise: 'latKeo', points: [5, 0, 0, 0] });
    say(m, 0, stand);
    m.takeOutput();
    duel(m);
    const seen = events(m);
    expect(seen.map((e) => e.t)).toEqual(['skillUsed', 'duelAnswered', 'duelStarted', 'duelResolved', 'pointsMoved']);
    expect(seen.find((e) => e.t === 'duelResolved')).toMatchObject({ byValue: 19, foeValue: 18, winner: 1 });
    expect(hand(m, 0)).toBe('TS 8S');
    expect(points(m)).toEqual([3, 2, 0, 0]);
    expect(m.table.gun).toBeNull();
    expect(m.table.seats[0]).toMatchObject({ uses: 1, halved: false, disguise: { skill: 'latKeo', uses: 3 } }); // losing that is no reason to come back

    for (const seat of [1, 2]) say(m, seat, stand);
    m.takeOutput();
    say(m, 3, battle(0));
    expect(kinds(m)).toEqual(['unmasked', 'gunDrawn']);
    expect(m.asks).toMatchObject([{ seat: 0, step: 'rage' }]);
  });

  it('is gone once Suy Luận has found it out', () => {
    const m = rig({ hands: ['TS 8S', 'TH 9H', 'TD 4D', 'TC 9C'], skills: ['liDon', 'suyLuan', 'hackNao', 'hackNao'], disguise: 'latKeo' });
    say(m, 0, stand);
    say(m, 1, skill([0]));
    say(m, 1, pickMode('liar'));
    for (const seat of [1, 2]) say(m, seat, stand);
    m.takeOutput();
    say(m, 3, battle(0));
    const seen = kinds(m);
    expect(seen).toContain('battleResolved');
    expect(seen).not.toContain('gunDrawn');
    expect(m.asks).toMatchObject([{ seat: 3, battle: [1, 2] }]);
  });
});

/** The skills it can hide behind, with a round that gives each of them something to do. */
const MASKS = {
  /** Someone else draws, and the owner is asked whether to swap. */
  latKeo: (m: Match) => {
    say(m, 0, stand);
    say(m, 1, hit);
    say(m, 0, pass);
  },
  /** Looks at the deck first, then is asked about every draw. */
  beLai: (m: Match) => {
    say(m, 0, pass);
    say(m, 0, hit);
    say(m, 0, pass);
    say(m, 0, stand);
    say(m, 1, hit);
    say(m, 0, pass);
  },
  /** Saves for free in its own turn and in others', and is asked again once somebody changes its hand. */
  quayXe: (m: Match) => {
    say(m, 0, skill('snapshot'));
    say(m, 0, hit);
    say(m, 0, stand);
    say(m, 0, pickMode('snapshot'));
    say(m, 1, stand);
    say(m, 2, skill([0, 2]));
    say(m, 0, pickCard(cardId(m, 0, 'TS')));
    say(m, 2, pickCard(cardId(m, 2, '4D')));
    say(m, 2, stick(cardId(m, 0, 'TS')));
    say(m, 0, pass);
  },
} satisfies Partial<Record<SkillId, (m: Match) => void>>;
type Mask = keyof typeof MASKS;
const masks = Object.keys(MASKS) as Mask[];

describe('its disguise', () => {
  const others: [SkillId, SkillId, SkillId] = ['traHang', 'hackNao', 'gatGio'];
  const start = (first: SkillId, disguise: Mask): Match =>
    rig({ hands: ['TS 2D', '5H 6H', 'TD 4D', 'TC 9C'], next: '3S 4S 2S 7H', skills: [first, ...others], disguise, stopAtLook: true });

  /** Everything that the other seats and the spectators see of this, from the deal on. */
  const witness = (m: Match, play: (m: Match) => void): unknown[] => {
    const seen: unknown[] = [];
    const look = (): void => {
      for (const { views } of m.takeOutput()) seen.push(views.slice(1));
      for (const viewer of [1, 2, 3, 4]) seen.push(viewOf(m.state, viewer));
      seen.push(m.asks.map((a) => [a.seat, a.kind, 'skill' in a && a.kind !== 'action' ? a.skill : null, a.ms])); // what the clocks show
    };
    look();
    const submit = m.submit.bind(m);
    m.submit = (...answer) => {
      const fine = submit(...answer);
      if (fine) look();
      return fine;
    };
    play(m);
    return seen;
  };

  it.each(masks)('as %s looks exactly like the real thing from every other seat', (mask) => {
    const [real, fake] = [mask, 'liDon' as const].map((first) => witness(start(first, mask), MASKS[mask]));
    expect(real!.length).toBeGreaterThan(20);
    expect(fake).toEqual(real);
    expect(JSON.stringify(fake)).not.toContain('liDon');
  });

  it.each(masks)('as %s holds in a duel, for the one on the other side too', (mask) => {
    const [real, fake] = [mask, 'liDon' as const].map((first) => {
      const m = rig({ hands: ['TS 2D', '5H 6H', 'TD 4D', 'TC 9C'], skills: [first, 'khoMau', 'hackNao', 'gatGio'], disguise: mask, points: [5, 5, 0, 0] });
      return witness(m, () => {
        say(m, 0, stand);
        if (mask === 'quayXe') say(m, 0, pass); // could save its hand now
        duel(m);
      });
    });
    expect(JSON.stringify(real)).toContain('duelResolved');
    expect(fake).toEqual(real);
    expect(JSON.stringify(fake)).not.toContain('liDon');
  });

  it('as Vùng Ký Ức is asked about an open xì dách like the real one, and cannot turn it face-down', () => {
    const [real, fake] = ['quayXe' as const, 'liDon' as const].map((first) => {
      const m = rig({ hands: ['AS KS', '5H 6H', 'TD 4D', 'TC 9C'], skills: [first, ...others], disguise: 'quayXe' });
      const seen = witness(m, () => {
        say(m, 0, pickMode('snapshot'));
        say(m, 1, stand);
        expect(askFor(m, 0)).toMatchObject({ kind: 'react', skill: 'quayXe' });
        if (first === 'liDon') expect(m.submit(askFor(m, 0).id, pickMode('rewind'))).toBe(false);
        say(m, 0, pass);
      });
      expect(m.table.seats[0]!.hand.map((c) => c.faceUp)).toEqual([true, true]);
      return seen;
    });
    expect(fake).toEqual(real);
    expect(JSON.stringify(fake)).not.toContain('liDon');
  });

  it('is on show to its owner, next to the real skill', () => {
    const m = start('liDon', 'latKeo');
    expect(viewOf(m.state, 0).seats[0]).toMatchObject({ skill: 'liDon', uses: 1, disguise: { skill: 'latKeo', uses: 3 } });
    for (const viewer of [1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[0]).toMatchObject({ skill: 'latKeo', uses: 3, disguise: null });
  });

  it('as Đoạt Mệnh shows its owner no drawn card, and swaps nothing', () => {
    const m = start('liDon', 'latKeo');
    say(m, 0, stand);
    m.takeOutput();
    say(m, 1, hit);
    const peek = m.takeOutput().find((o) => o.event.t === 'cardPeeked')!;
    expect(peek.views[0]).toMatchObject({ face: null });
    expect(viewOf(m.state, 0).seats[1]!.hand.map((c) => c.face)).toEqual([null, null, null]);
    const ask = askFor(m, 0);
    expect(ask).toMatchObject({ kind: 'react', skill: 'latKeo', decoy: true, choices: { cards: [] }, about: { seat: 1 } });
    for (const { id } of m.table.seats[0]!.hand) expect(m.submit(ask.id, pickCard(id))).toBe(false);
    say(m, 0, pass);
    expect(asked(m)).toEqual([[1, 'action']]);
  });

  it('as Đoạt Mệnh ties a card up like the real one, and lets it go', () => {
    const m = start('liDon', 'latKeo');
    say(m, 0, stand);
    m.takeOutput();
    say(m, 1, hit);
    const out = m.takeOutput();
    const { cardId: id } = out[0]!.event as Extract<(typeof out)[0]['event'], { t: 'cardDrawn' }>;
    expect(out.map((o) => o.event.t)).toEqual(['cardDrawn', 'cardPeeked', 'cardTied']);
    expect(out[2]!.views).toEqual(Array(5).fill({ t: 'cardTied', seat: 0, cardId: id })); // nothing about who she is
    say(m, 0, pass);
    expect(m.table.tied).toBeNull();
  });

  it('as Chí Mạng knows nothing about the deck, and sends no card away', () => {
    const m = start('liDon', 'beLai');
    expect(askFor(m, 0)).toMatchObject({ kind: 'look', faces: [null, null, null], decoy: true });
    const peek = m.takeOutput().find((o) => o.event.t === 'deckPeeked')!;
    expect(peek.views).toMatchObject([{ faces: [null, null, null] }, { faces: null }, { faces: null }, { faces: null }, { faces: null }]);
    say(m, 0, pass);
    say(m, 0, stand);
    say(m, 1, hit);
    const ask = askFor(m, 0);
    expect(ask).toMatchObject({ kind: 'react', skill: 'beLai', decoy: true, choices: { seats: [] } });
    expect(m.table.parry).toMatchObject({ by: 0 }); // the card stops all the same, or everyone would know
    for (const seat of [0, 1, 2, 3]) expect(m.submit(ask.id, pickSeat(seat))).toBe(false);
    say(m, 0, pass);
    expect(m.table.parry).toBeNull();
    expect(viewOf(m.state, 0).seats[1]!.hand[2]!.face).toBeNull(); // the real one would have recognised it
  });

  it('as Vùng Ký Ức can save, which is free and for all to see, but never go back', () => {
    const m = start('liDon', 'quayXe');
    m.takeOutput();
    say(m, 0, skill('snapshot'));
    const [used, taken] = m.takeOutput();
    expect(used!.views.map((v) => (v as { uses: number }).uses)).toEqual([1, 3, 3, 3, 3]);
    expect(taken!.views.map((v) => (v as { ranks: unknown }).ranks)).toEqual([[10, 2], null, null, null, null]);
    say(m, 0, hit);
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { modes: ['snapshot'] } } });
    say(m, 0, skill('snapshot'));
    expect(askFor(m, 0)).toMatchObject({ skill: { blocked: 'noTarget' } });
    expect(m.submit(askFor(m, 0).id, skill('rewind'))).toBe(false);
  });

  it('comes off with everything it had when the real skill is used', () => {
    const m = setup('5S 7S', { disguise: 'quayXe' });
    say(m, 0, skill('snapshot'));
    lose(m);
    const seen = m.takeOutput();
    const at = seen.findIndex((o) => o.event.t === 'unmasked');
    for (const { views } of seen.slice(0, at)) expect(JSON.stringify(views.slice(1))).not.toContain('liDon');
    for (const view of seen[at]!.views) expect(view).toEqual({ t: 'unmasked', seat: 0, skill: 'liDon', uses: 1, was: 'quayXe' });
    expect(seen.slice(at).find((o) => o.event.t === 'skillUsed')!.event).toMatchObject({ skill: 'liDon', uses: 0 });
    for (const viewer of [0, 1, 4]) {
      expect(viewOf(m.state, viewer).seats[0]).toMatchObject({ skill: 'liDon', uses: 0, disguise: null, snapshot: null });
    }
    expect(askFor(m, 0)).toMatchObject({ skill: { blocked: 'automatic' } });
    say(m, 0, stand);
    expect(asked(m)).toEqual([[3, 'action']]); // nobody is asked for Vùng Ký Ức any more
  });

  it('comes off when the round is over, if there never was a battle', () => {
    const m = setup('5S 7S', { hands: ['TS 8S', 'TH 6H', 'TD 4D', 'TC 9C'], skills: ['liDon', 'traHang', 'hackNao', 'khoMau'], disguise: 'latKeo' });
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    say(m, 3, skill([0]));
    say(m, 0, pickMode('fold'));
    for (const seat of [1, 2]) say(m, 3, battle(seat));
    const seen = kinds(m);
    const end = seen.indexOf('roundEnded');
    expect(seen.slice(end, end + 3)).toEqual(['roundEnded', 'unmasked', 'roundStarted']);
  });
});

describe('in a room', () => {
  const ids = ['an', 'binh', 'chi', 'dung', 'khan'];
  const secret = /liDon|Lì Đòn/;

  /** Four people and a spectator. Seat 0 holds Quyết Đấu. */
  const room = (disguise: Mask, askTime: 1 | 3 = 1) => {
    const w = new World(5 + askTime);
    const clients = ids.map((id) => w.join(id));
    w.tell('an', { t: 'options', askTime });
    w.tell('an', { t: 'start' });
    for (const c of clients) c.raw = [];
    w.deal(rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '7S 2S', skills, disguise, stopAtLook: true }));
    return { w, an: clients[0]!, others: clients.slice(1) };
  };

  it('nothing sent to anybody else mentions it before its battle', () => {
    const { w, an, others } = room('latKeo');
    const silent = (): void => {
      for (const c of others) expect(c.raw.join('\n')).not.toMatch(secret);
    };
    w.answer('an', stand);
    w.answer('binh', hit);
    w.answer('an', pass);
    for (const id of ['binh', 'chi']) w.answer(id, stand);
    for (const id of ids.slice(1)) {
      w.drop(id);
      w.join(id); // gets the whole table again
      w.tell(id, { t: 'sync' });
    }
    silent();
    for (const c of others) expect(c.table!.seats[0]).toMatchObject({ skill: 'latKeo', uses: 3, disguise: null });
    expect(an.raw.join()).toMatch(secret);

    w.answer('dung', battle(0));
    for (const c of [an, ...others]) {
      expect(c.log).toContain('unmasked');
      expect(c.table!.seats[0]).toMatchObject({ skill: 'liDon', uses: 1 });
    }
    w.answer('an', pass); // no card to drop
    for (const c of [an, ...others]) expect(c.table!.seats[0]).toMatchObject({ uses: 0 });
  });

  it('closes a false prompt after 3 to 5 seconds, while the table sees the usual time', () => {
    const lengths = new Set<number>();
    for (const askTime of [1, 3] as const) {
      const { w, an, others } = room('latKeo', askTime);
      w.answer('an', stand);
      w.answer('binh', hit);
      const [mine] = an.waiting.clocks;
      expect(an.waiting.asks).toMatchObject([{ kind: 'react', skill: 'latKeo', decoy: true }]);
      expect(mine!.ms).toBeGreaterThanOrEqual(3000);
      expect(mine!.ms).toBeLessThanOrEqual(5000); // however long real questions take here
      const animation = mine!.endsIn - mine!.ms - NETWORK_GRACE;
      expect(animation).toBeGreaterThan(0);
      for (const c of others) {
        const ms = 16_000 * askTime;
        expect(c.waiting.clocks).toEqual([{ seat: 0, kind: 'react', skill: 'latKeo', ms, endsIn: animation + ms + NETWORK_GRACE }]);
      }
      w.wait(animation + mine!.ms - 1);
      expect(an.waiting.asks).toHaveLength(1);
      w.wait(1);
      expect(an.waiting.asks).toEqual([]);
      expect(others[0]!.waiting.asks).toMatchObject([{ kind: 'action' }]);
      lengths.add(mine!.ms);
    }
    expect(lengths.size).toBe(2); // not always the same
  });

  it('and its owner can decline earlier', () => {
    const { w, an, others } = room('beLai');
    expect(an.waiting.asks).toMatchObject([{ kind: 'look', faces: [null, null, null] }]);
    expect(others[0]!.waiting.clocks).toMatchObject([{ seat: 0, kind: 'look', skill: 'beLai', ms: 10_000 }]);
    w.answer('an', pass);
    expect(an.waiting.asks).toMatchObject([{ kind: 'action' }]);
  });

  it('whole matches: a browser only ever hears of it from the one who holds it, or once it is out', () => {
    let hidden = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = new World(seed, { sleepy: false });
      const clients = ids.map((id) => w.join(id));
      w.tell('an', { t: 'start' });
      const read = (): void => {
        const state = w.core.save().match && w.truthful().state;
        const liar = state?.table.seats.findIndex((s) => s.disguise !== null) ?? -1;
        clients.forEach((c, viewer) => {
          if (liar < 0 || viewer === liar) return;
          hidden++;
          // Of a message with a new round in it, only what comes after the start of that round.
          const last = c.raw.at(-1)!;
          expect(last.slice(Math.max(0, last.lastIndexOf('"t":"roundStarted"')))).not.toMatch(secret);
          expect(JSON.stringify(c.table)).not.toMatch(secret);
        });
      };
      w.play(ids.slice(0, 4), () => (read(), false));
    }
    expect(hidden).toBeGreaterThan(200);
  });
});

it('is never the host, and stays out of matches where everyone keeps their skill', () => {
  const random = dice(11);
  const key = (): number[] => Array.from({ length: 8 }, () => Math.floor(random() * 2 ** 32));
  const behind = new Map<string, number>();
  for (let i = 0; i < 3000; i++) {
    const { table, offers } = newMatchState({ key: key() });
    expect(offers![table.host]).not.toContain('liDon');
    expect(offers!.map((o) => o.length)).toEqual([2, 2, 2, 2]);
    expect(new Set(offers!.flat()).size).toBe(8); // whoever turned a skill down would know that a second one is false
    const mask = offers!.find((o) => o.includes('liDon'))?.find((id) => id !== 'liDon');
    if (mask) behind.set(mask, (behind.get(mask) ?? 0) + 1);
    const kept = newMatchState({ key: key(), rules: { shuffleSkills: false } });
    expect(kept.offers!.flat()).not.toContain('liDon');
  }
  expect([...behind.keys()].sort()).toEqual(['beLai', 'latKeo', 'quayXe']);
  expect(Math.min(...behind.values())).toBeGreaterThan(200);
});

it('a timed-out false prompt is a pass', () => {
  const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '7S', skills, disguise: 'latKeo' });
  say(m, 0, stand);
  say(m, 1, hit);
  const ask = askFor(m, 0);
  expect(timeoutAnswer(ask, () => 0)).toEqual(pass);
  expect(isLegal(ask, pass)).toBe(true);
});
