/** The eight skills that came last. Their rules are in wiki/game/skills.md. */
import { describe, expect, it } from 'vitest';
import {
  applyEvent, bonusHand, DEFAULT_RULES, faceKey, isLegal, timeoutAnswer, viewOf, Match,
  type ActionAsk, type Emission, type Played, type SkillId, type TableAnswer, type TableEvent,
} from '../src/engine/index.ts';
import { describe as lineOf } from '../src/client/game/log.ts';
import {
  askFor, battle, cardId, cards, events, hand, hit, kinds, pass, pickCard, pickMode, pickSeat, points, rig, say, show, skill, stand, swap, tag, trade,
} from './helpers.ts';

type Four = [SkillId, SkillId, SkillId, SkillId];
type Setup = Partial<Parameters<typeof rig>[0]>;

const uses = (m: Match, seat: number): number => m.table.seats[seat]!.uses;
const kindsOf = (out: Emission[]): string[] => out.map((o) => o.event.t);
const only = <T extends TableEvent['t']>(list: TableEvent[], t: T) => list.filter((e): e is Extract<TableEvent, { t: T }> => e.t === t);
/** What the log says, with P0 and so on for the players. */
const linesOf = (list: readonly (TableEvent | null | undefined)[]): string[] => list.flatMap((e) => (e && lineOf(e, (seat) => `P${seat}`)?.text) ?? []);
const late = (m: Match, seat: number, chance = 0): void => say(m, seat, timeoutAnswer(askFor(m, seat), () => chance));
const bottomOf = (m: Match, n = 1): string => show(m.state.deck.slice(0, n));
const topOf = (m: Match, n = 1): string => show(m.state.deck.slice(-n).reverse());
/** Every card of the pack is somewhere, once. */
const wholePack = (m: Match): number => {
  const out = [...m.table.seats.flatMap((s) => s.hand), ...(m.table.severed?.cards ?? [])].filter((c) => !c.fake);
  return new Set([...m.state.deck, ...out.map((c) => c.face!)].map(faceKey)).size;
};

describe('Chiếm Hữu', () => {
  it('may swap a card that Tiên Tri has drawn for the same battle, with Đoạt Mệnh about to look at it', () => {
    for (const duel of [false, true]) {
      const m = rig({ hands: ['9S 8H', '7S 9H', 'TS 9D', 'TC 8D'], next: '2S 3S 4S', skills: ['tienTri', 'chiemHuu', duel ? 'khoMau' : 'latKeo', duel ? 'latKeo' : 'traHang'] });
      say(m, 1, pickSeat(0));
      for (const seat of duel ? [0, 1] : [0, 1, 2]) say(m, seat, stand);
      say(m, duel ? 2 : 3, duel ? skill([0]) : battle(0));
      if (duel) {
        say(m, 0, pickMode('accept'));
        say(m, 2, pass); // no Áp Chế
      }
      say(m, 0, pickMode('light'));
      say(m, 0, trade([cardId(m, 0, '9S')], [0]));
      say(m, 1, pickMode('court'));
      say(m, 1, swap([cardId(m, 1, '7S')], [cardId(m, 0, '2S')]));
      expect([hand(m, 0), hand(m, 1)].map((h) => h.split(' ').sort())).toEqual([['2C', '7S', '8H'], ['2S', '9H']]); // and Duyên calls another two
      expect(Match.restore(m.save()).table).toEqual(m.table);
    }
  });

  it('leaves the cards of a crush alone who has been battled', () => {
    const m = rig({ hands: ['AS KH', '7S 9H', 'TS 9D', '5C 8D'], skills: ['traHang', 'hackNao', 'traHang', 'chiemHuu'] });
    say(m, 3, pickSeat(0));
    say(m, 1, stand);
    say(m, 2, stand);
    expect(askFor(m, 3)).toMatchObject({ kind: 'action', skill: { choices: { kind: 'mode', modes: ['court'] } } });
    say(m, 3, battle(0));
    say(m, 3, pass); // the last chance
    expect(askFor(m, 3)).toMatchObject({ kind: 'action', battle: [1, 2], skill: { blocked: 'noTarget' } });
  });

  const skills: Four = ['chiemHuu', 'traHang', 'hackNao', 'traHang'];
  const admirer = (m: Match): number => m.table.seats.findIndex((s) => s.skill === 'chiemHuu');
  /** Seat 0 has a crush on `crush`, and everyone stands. Only the host is left to play. */
  const inLove = (crush: number, hands: Setup['hands'], more: Setup = {}): Match => {
    const m = rig({ hands: hands!, skills, ...more });
    say(m, admirer(m), pickSeat(crush));
    for (let i = 0; m.asks[0]!.kind === 'action' && m.asks[0]!.stand && i < 4; i++) say(m, m.asks[0]!.seat, stand);
    return m;
  };
  /** The host battles the crush, and whoever loves them does not touch any cards. */
  const meet = (m: Match, crush = 1): void => {
    say(m, 3, battle(crush));
    say(m, admirer(m), pass);
  };
  /** Seat 0 looks at the cards of seat 1 in its own turn. */
  const visiting = (hands: Setup['hands'], more: Setup = {}): Match => {
    const m = rig({ hands: hands!, skills, ...more });
    say(m, 0, pickSeat(1));
    say(m, 0, skill('court'));
    return m;
  };

  it('is asked for a crush once the cards are dealt, never the host, and falls for anybody when the clock runs out', () => {
    const m = rig({ hands: ['TS 7S', 'AH KH', 'TD 8D', 'TC 8C'], skills });
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'pick', step: 'crush', choices: { kind: 'seats', seats: [1, 2], count: 1 } }]);
    expect(isLegal(m.asks[0]!, pickSeat(3))).toBe(false);
    late(m, 0, 0.9);
    expect(m.table.seats[0]!.crush).toEqual({ seat: 2, shown: false });
    expect(askFor(m, 0).kind).toBe('action');
  });

  describe('gets what the crush gets from the host', () => {
    it.each([
      ['a win', 'TH 9H', [[1, 2, 'battle'], [0, 2, 'crush']], [2, 2, 0, 0]],
      ['a tie', 'TH 8H', [[3, 1, 'tie'], [1, 1, 'tie'], [0, 1, 'crush']], [1, 1, 0, 1]],
    ] as const)('%s', (_, theirs, gained, after) => {
      const m = inLove(1, ['TS 7S', theirs, 'TD 8D', 'TC 8C']);
      m.takeOutput();
      meet(m);
      const seen = events(m);
      expect(only(seen, 'crushShown')).toEqual([{ t: 'crushShown', seat: 0, target: 1 }]);
      expect(only(seen, 'pointsGained').map((e) => [e.seat, e.amount, e.reason])).toEqual(gained);
      expect(points(m)).toEqual(after);
    });

    it.each([
      ['won', 'TH 9H', [9, 4, 0, 0]],
      ['tied', 'TH 8H', [7, 2, 0, 2]],
      ['lost, which costs no more than usual', 'TH 7H', [4, 0, 0, 4]],
    ] as const)('double stakes: %s', (_, theirs, after) => {
      const m = inLove(1, ['TS 7S', theirs, 'TD 8D', 'TC 8C'], { skills: ['chiemHuu', 'traHang', 'hackNao', 'khoMau'], points: [5, 0, 0, 0] });
      say(m, 3, skill([1]));
      say(m, 1, pickMode('accept'));
      say(m, 3, pass); // no tags
      say(m, 0, pass);
      expect(points(m)).toEqual(after);
    });

    it('nothing from a crush who backs out, which stays a secret', () => {
      const m = inLove(1, ['TS 7S', 'TH 9H', 'TD 8D', 'TC 8C'], { skills: ['chiemHuu', 'traHang', 'hackNao', 'khoMau'], points: [5, 5, 0, 0] });
      say(m, 3, skill([1]));
      say(m, 1, pickMode('fold'));
      expect(points(m)).toEqual([5, 4, 0, 1]);
      expect(m.table.seats[0]!.crush).toEqual({ seat: 1, shown: false });
    });

    it.each([
      ['won', 'TH 9H', [0, 2, 0, 2]],
      ['tied', 'TH 8H', [0, 1, 0, 2]],
      ['lost', 'TH 7H', [0, 0, 0, 1]],
    ] as const)('as the host itself: %s', (_, theirs, after) => {
      const m = inLove(1, ['TS 7S', theirs, 'TD 7D', 'TC 8C'], { skills: ['traHang', 'traHang', 'hackNao', 'chiemHuu'] });
      meet(m);
      expect(points(m)).toEqual(after);
    });

    it('nothing from the battles of the others', () => {
      const m = inLove(1, ['TS 9S', 'TH 7H', 'TD 9D', 'TC 8C'], { points: [5, 0, 0, 0] });
      say(m, 3, battle(2));
      expect(points(m)).toEqual([5, 0, 2, 0]);
      say(m, 3, battle(0));
      expect(points(m)).toEqual([7, 0, 2, 0]);
      expect(m.table.seats[0]!.crush!.shown).toBe(false);
    });
  });

  it.each([[3, 2], [1, 0], [0, 0]])('loses a point when the crush loses, never more than it has: %i, then %i', (purse, left) => {
    const m = inLove(1, ['TS 7S', 'TH 7H', 'TD 8D', 'TC 8C'], { points: [purse, 0, 0, 0] });
    m.takeOutput();
    meet(m);
    expect(points(m)).toEqual([left, 0, 0, 2]);
    const seen = events(m);
    expect(only(seen, 'crushShown')).toHaveLength(1);
    expect(only(seen, 'pointsLost')).toEqual(purse === 0 ? [] : [{ t: 'pointsLost', seat: 0, amount: 1, points: left, reason: 'crush' }]);
  });

  it('feels both battles of a crush with Quyết Đấu, and can only swap before the first', () => {
    const m = rig({
      hands: ['TS 7S', '9H 6H', 'TD 8D', 'TC 5C'], next: 'KS QS JS 2S', skills: ['chiemHuu', 'liDon', 'hackNao', 'traHang'], disguise: 'latKeo', points: [5, 0, 0, 0],
    });
    say(m, 0, pickSeat(1));
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, battle(1));
    say(m, 1, pass); // no card to drop
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'chiemHuu' }]);
    say(m, 0, pass);
    expect(points(m)).toEqual([4, 0, 0, 2]); // 15 is too little
    say(m, 1, hit), say(m, 1, hit), say(m, 1, stand); // half of 32
    say(m, 3, battle(1));
    say(m, 1, pass);
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [0, 2] }]);
    expect(points(m)).toEqual([6, 2, 0, 2]);
  });

  it('may look through the cards of the crush right before their battle, and swap some, for a use', () => {
    const m = inLove(1, ['TS 9S', '9H 6H', 'TD 8D', 'TC 8C']);
    say(m, 3, battle(1));
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'chiemHuu', choices: { kind: 'mode', modes: ['court'] } }]);
    expect(viewOf(m.state, 0).seats[1]!.hand.map((c) => c.face)).toEqual([null, null]);
    say(m, 0, pickMode('court'));
    const [mine, theirs] = [0, 1].map((s) => m.table.seats[s]!.hand.map((c) => c.id));
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'pick', step: 'swap', optional: true, target: 1, choices: { kind: 'swap', mine, theirs } }]);
    expect(show(viewOf(m.state, 0).seats[1]!.hand.map((c) => c.face))).toBe('9H 6H');
    expect(uses(m, 0)).toBe(1);
    say(m, 0, swap([cardId(m, 0, '9S')], [cardId(m, 1, '6H')]));
    expect([hand(m, 0), hand(m, 1)]).toEqual(['TS 6H', '9H 9S']);
    expect(points(m)).toEqual([1, 1, 0, 1]); // 18 against 18
  });

  it('swaps as many pairs as it likes, each card into the place of the other', () => {
    const m = visiting(['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
    say(m, 0, swap([cardId(m, 0, 'TS'), cardId(m, 0, '7S')], [cardId(m, 1, '6H'), cardId(m, 1, '9H')]));
    expect([hand(m, 0), hand(m, 1)]).toEqual(['6H 9H', '7S TS']);
    expect(wholePack(m)).toBe(52);
    expect(askFor(m, 0).kind).toBe('action');
  });

  it('can take the xì dách of a crush, which pays once more', () => {
    const m = visiting(['TS 7S', 'AH KH', 'TD 8D', 'TC 8C']);
    expect(points(m)).toEqual([0, 3, 0, 0]);
    say(m, 0, swap([cardId(m, 0, 'TS'), cardId(m, 0, '7S')], [cardId(m, 1, 'AH'), cardId(m, 1, 'KH')]));
    expect([hand(m, 0), hand(m, 1)]).toEqual(['AH KH', 'TS 7S']);
    expect(points(m)).toEqual([3, 3, 0, 0]);
    for (const s of [0, 2]) say(m, s, stand);
    meet(m);
    expect(points(m)).toEqual([2, 3, 0, 2]); // 17 against 18, and a broken heart
  });

  it('accepts only as many of the one as of the other, nothing twice, and nothing from elsewhere', () => {
    const m = visiting(['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
    const [[a, b], [c, d], [e]] = [0, 1, 2].map((s) => m.table.seats[s]!.hand.map((card) => card.id)) as [[number, number], [number, number], [number]];
    const wrong = [swap([], []), swap([a], []), swap([a], [c, d]), swap([a, a], [c, d]), swap([a, b], [c, c]), swap([c], [a]), swap([a], [e])];
    for (const answer of wrong) expect(m.submit(m.asks[0]!.id, answer)).toBe(false);
  });

  it.each(['pass', 'late'])('may leave everything as it is, for the same price: %s', (how) => {
    const m = visiting(['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
    const ids = [0, 1].map((s) => m.table.seats[s]!.hand.map((c) => c.id));
    m.takeOutput();
    if (how === 'late') late(m, 0);
    else say(m, 0, pass);
    expect([0, 1].map((s) => m.table.seats[s]!.hand.map((c) => c.id))).toEqual(ids);
    expect(kinds(m)).not.toContain('handsTraded');
    expect(uses(m, 0)).toBe(1);
    expect(askFor(m, 0).kind).toBe('action');
  });

  it('pays for every visit, and is not asked any more without uses', () => {
    const m = visiting(['TS 7S', 'TH 9H', 'TD 8D', 'TC 8C']);
    say(m, 0, pass);
    say(m, 0, skill('court')), say(m, 0, pass);
    expect(askFor(m, 0)).toMatchObject({ skill: { blocked: 'noUses' } });
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, battle(1));
    expect(points(m)).toEqual([2, 2, 0, 0]); // but still loves them
  });

  it('is asked before a duel of the crush, and then not before the battle any more', () => {
    const m = rig({ hands: ['TS 7S', 'TH 9H', 'TD 8D', 'TC 9C'], skills: ['traHang', 'chiemHuu', 'khoMau', 'traHang'], points: [5, 5, 5, 5] });
    say(m, 1, pickSeat(0));
    say(m, 0, stand), say(m, 1, stand);
    say(m, 2, skill([0]));
    say(m, 0, pickMode('accept'));
    say(m, 2, pass); // no tags
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'react', skill: 'chiemHuu' }]);
    say(m, 1, pickMode('court'));
    m.takeOutput();
    say(m, 1, swap([cardId(m, 1, '9H')], [cardId(m, 0, '7S')]));
    expect(only(events(m), 'duelResolved')).toMatchObject([{ byValue: 18, foeValue: 19, winner: 0 }]);
    expect(points(m)).toEqual([7, 5, 3, 5]); // a duel brings them nothing
    say(m, 2, stand);
    say(m, 3, battle(0));
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [1, 2] }]);
    expect(points(m)).toEqual([8, 6, 3, 6]);
  });

  it('is not asked before the battles of anybody else, its own included', () => {
    const m = inLove(1, ['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
    say(m, 3, battle(2));
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [0, 1] }]);
    say(m, 3, battle(0));
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [1] }]);
  });

  it('can still help a crush after its own battle, with cards that go face-down again', () => {
    const m = inLove(1, ['TS 9S', '9H 6H', 'TD 8D', 'TC 8C']);
    say(m, 3, battle(0));
    say(m, 3, battle(1));
    say(m, 0, pickMode('court'));
    m.takeOutput();
    say(m, 0, swap([cardId(m, 0, 'TS')], [cardId(m, 1, '6H')]));
    const [traded] = only(events(m), 'handsTraded');
    expect(traded!.cards.map((c) => [c.seat, show([c.face]), c.faceUp])).toEqual([[0, '6H', false], [0, '9S', true], [1, '9H', false], [1, 'TS', false]]);
    expect(points(m)).toEqual([4, 2, 0, 0]);
  });

  describe('when cards change places', () => {
    /** What everyone is sent about the swap, with the table each of them had before it. */
    const traded = (m: Match, give: number[], take: number[]) => {
      const before = [0, 1, 2, 3, 4].map((v) => viewOf(m.state, v));
      m.takeOutput();
      say(m, 0, swap(give, take));
      const out = m.takeOutput();
      before.forEach((table, v) => {
        for (const o of out) if (o.views[v]) applyEvent(table, o.views[v]!);
        expect(table).toEqual(viewOf(m.state, v)); // nobody needs more than what they are sent
      });
      return out.find((o) => o.event.t === 'handsTraded')!.views as Extract<TableEvent, { t: 'handsTraded' }>[];
    };
    const seen = (views: Extract<TableEvent, { t: 'handsTraded' }>[]): string[] => views.map((v) => show(v.cards.map((c) => c.face)));

    it('only the two of them know which ones', () => {
      const m = visiting(['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
      const [ts, seven, nine, six] = [0, 1].flatMap((s) => m.table.seats[s]!.hand.map((c) => c.id)) as [number, number, number, number];
      const views = traded(m, [seven], [nine]);
      expect(seen(views)).toEqual(['TS 9H 7S 6H', '-- 9H 7S 6H', ...Array(3).fill('-- -- -- --')]);
      expect(views.map((v) => v.cards.map((c) => c.was))).toEqual([...Array(2).fill([ts, nine, seven, six]), ...Array(3).fill([null, null, null, null])]);
      for (const { cards: now } of views) expect(now.filter((c) => [ts, seven, nine, six].includes(c.cardId))).toEqual([]);
    });

    it('not even somebody who had seen one of them before can follow it', () => {
      const m = rig({ hands: ['TS 7S', '5H 6H', 'TD 8D', 'TC 8C'], next: '2H', skills: ['traHang', 'traHang', 'latKeo', 'chiemHuu'], host: 2 });
      say(m, 3, pickSeat(0));
      say(m, 3, stand);
      say(m, 0, hit); // Đoạt Mệnh sees this one
      say(m, 2, pass);
      expect(show(viewOf(m.state, 2).seats[0]!.hand.map((c) => c.face))).toBe('-- -- 2H');
      say(m, 0, stand), say(m, 1, stand);
      say(m, 2, battle(0));
      say(m, 3, pickMode('court'));
      m.takeOutput();
      say(m, 3, swap([cardId(m, 3, 'TC')], [cardId(m, 0, 'TS')]));
      const { views } = m.takeOutput().find((o) => o.event.t === 'handsTraded')!;
      expect(views[2]).toMatchObject({ cards: Array(5).fill({ face: null, was: null }) });
    });

    it('a card that lies open and stays there is still the same one, and one that leaves goes face-down', () => {
      const m = visiting(['TS 7S', 'AH KH', 'TD 8D', 'TC 8C']);
      const ace = cardId(m, 1, 'AH');
      const views = traded(m, [cardId(m, 0, '7S')], [cardId(m, 1, 'KH')]);
      expect(seen(views)).toEqual(['TS KH AH 7S', '-- KH AH 7S', ...Array(3).fill('-- -- AH --')]);
      for (const view of views) expect(view.cards.map((c) => [c.cardId === ace, c.was === ace, c.faceUp])).toEqual([[false, false, false], [false, false, false], [true, true, true], [false, false, false]]);
    });

    it('takes along whatever is on a card, and a fake ace is one for everybody', () => {
      const m = visiting(['TS 7S', '9H 6H', 'TD 8D', 'TC 8C']);
      Object.assign(m.table.seats[1]!.hand[0]!, { bonus: 3, zero: true });
      const fake = m.table.seats[0]!.hand[1]!;
      Object.assign(fake, { face: { rank: 1, suit: 'H' }, fake: true });
      m.state.knownBy[fake.id] = [0, 1, 2, 3, 4];
      const views = traded(m, [fake.id], [m.table.seats[1]!.hand[0]!.id]);
      expect(m.table.seats[0]!.hand[1]).toMatchObject({ face: { rank: 9 }, bonus: 3, zero: true });
      expect(m.table.seats[1]!.hand[0]).toEqual({ id: fake.id, face: { rank: 1, suit: 'H' }, bonus: 0, faceUp: false, fake: true });
      expect(seen(views).slice(2)).toEqual(Array(3).fill('-- -- AH --'));
    });
  });

  it('never leaves a trace of the crush in what anybody else is sent, until it comes out', () => {
    const m = rig({ hands: ['TS 7S', 'TH 9H', 'TD 8D', 'TC 8C'], skills });
    m.takeOutput();
    say(m, 0, pickSeat(1));
    const { views } = m.takeOutput().find((o) => o.event.t === 'crushPicked')!;
    expect(views).toEqual([1, null, null, null, null].map((target) => ({ t: 'crushPicked', seat: 0, target })));
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, battle(1));
    for (const viewer of [1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[0]!.crush).toBeNull();
    say(m, 0, pass);
    for (const viewer of [1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[0]!.crush).toEqual({ seat: 1, shown: true });
  });

  it('gives the crush away with a visit, but nobody else hears what they have', () => {
    const m = rig({ hands: ['TS 7S', '9H 6H', 'TD 8D', 'TC 8C'], skills });
    say(m, 0, pickSeat(1));
    m.takeOutput();
    say(m, 0, skill('court'));
    const out = m.takeOutput();
    expect(kindsOf(out)).toEqual(['skillUsed', 'crushShown', 'handPeeked']);
    expect(out[2]!.views.map((v) => v !== null)).toEqual([true, false, false, false, false]);
    for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[0]!.crush).toEqual({ seat: 1, shown: true });
  });
});

describe('Quỷ Nhập', () => {
  const skills: Four = ['quyNhap', 'hackNao', 'traHang', 'traHang'];
  const hands: Setup['hands'] = ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'];
  /** Seat 0 has put a talisman on somebody, whose turn is just starting. */
  const haunted = (target = 1, more: Setup = {}): Match => {
    const m = rig({ hands: hands!, skills, ...more });
    say(m, 0, skill([target]));
    for (const s of [0, 1, 2].slice(0, target)) {
      say(m, s, stand);
      if (m.asks[0]!.kind === 'react' && m.asks[0]!.choices.kind === 'seats') say(m, 0, pass); // no second talisman
    }
    return m;
  };

  /** In your own turn: so many talismans on somebody. */
  const haunt = (seat: number, times: number): TableAnswer => ({ do: 'skill', choice: { kind: 'seats', seats: [seat], times } });

  it('puts a talisman on somebody whose turn is still to come. Everyone sees it, and nobody else can add one', () => {
    const m = rig({ hands: hands!, skills: ['quyNhap', 'quyNhap', 'traHang', 'traHang'] });
    say(m, 1, pass); // about seat 0
    say(m, 0, skill([2]));
    expect([0, 1, 2, 3, 4].map((v) => viewOf(m.state, v).seats[2]!.talisman)).toEqual(Array(5).fill({ by: 0, count: 1 }));
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { seats: [1, 3] } } });
    say(m, 0, stand);
    say(m, 0, pass); // about seat 1
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { seats: [0, 3] } } }); // seat 0 has had its turn, but can still react
  });

  it('can also do it right before a turn starts', () => {
    const m = rig({ hands: hands!, skills });
    say(m, 0, stand);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'quyNhap', choices: { kind: 'seats', seats: [1] } }]);
    say(m, 0, pickSeat(1));
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', puppet: 1 }]);
    expect(uses(m, 0)).toBe(2);
  });

  it('can put two on somebody at once, for two uses', () => {
    const m = rig({ hands: hands!, skills });
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { kind: 'seats', seats: [1, 2, 3], count: 1, times: 2 } } });
    for (const times of [0, 3, 1.5]) expect(isLegal(askFor(m, 0), haunt(1, times))).toBe(false);
    m.takeOutput();
    say(m, 0, haunt(1, 2));
    expect(only(events(m), 'talismanSet')).toEqual([{ t: 'talismanSet', seat: 1, by: 0, count: 2 }]);
    expect(uses(m, 0)).toBe(1);
    for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[1]!.talisman).toEqual({ by: 0, count: 2 });
    const { skill: left } = askFor(m, 0) as ActionAsk;
    expect(left).toEqual({ choices: { kind: 'seats', seats: [2, 3], count: 1, times: 1 } });
    expect(isLegal(askFor(m, 0), haunt(2, 2))).toBe(false);
  });

  it('can also put both on right before a turn starts', () => {
    const m = rig({ hands: hands!, skills });
    say(m, 0, stand);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', choices: { seats: [1], times: 2 } }]);
    say(m, 0, { do: 'pick', choice: { kind: 'seats', seats: [1], times: 2 } });
    expect([uses(m, 0), m.table.seats[1]!.talisman]).toEqual([1, { by: 0, count: 2 }]);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', puppet: 1 }]);
  });

  it('goes on somebody who was dealt a xì dách only if their skill can still answer something', () => {
    const on = (id: SkillId): Match => rig({ hands: ['TS 8S', 'AH KH', 'TD 8D', 'TC 9C'], next: '7S', skills: ['quyNhap', id, 'traHang', 'traHang'] });
    expect(askFor(on('hackNao'), 0)).toMatchObject({ skill: { choices: { seats: [2, 3] } } });
    const m = on('beLai');
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { seats: [1, 2, 3] } } });
    say(m, 0, skill([1]));
    say(m, 0, hit);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'beLai', puppet: 1 }]);
    say(m, 0, pickSeat(3));
    expect([hand(m, 0), hand(m, 3)]).toEqual(['TS 8S', 'TC 9C 7S']);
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

  describe('with two talismans', () => {
    /** Seat 0 has put both on seat 1, whose turn is just starting. */
    const twice = (next: string, more: Setup = {}): Match => {
      const m = rig({ hands: hands!, next, skills, ...more });
      say(m, 0, haunt(1, 2));
      say(m, 0, stand);
      m.takeOutput();
      return m;
    };

    it('decides about the first two things in a row', () => {
      const m = twice('2S 3S');
      say(m, 0, pickMode('hit'));
      expect(hand(m, 1)).toBe('5H 6H 2S');
      expect(m.table.seats[1]!.talisman).toEqual({ by: 0, count: 1 });
      expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', puppet: 1, choices: { kind: 'mode', modes: ['hit', 'skill'] } }]);
      say(m, 0, pickMode('skill'));
      say(m, 0, pickSeat(1, 3));
      say(m, 0, pickCard(cardId(m, 1, '6H'))), say(m, 3, pickCard(cardId(m, 3, 'TC'))), say(m, 0, pickCard(cardId(m, 1, '6H')));
      expect(only(events(m), 'possessed').map((e) => e.deed)).toEqual(['hit', 'skill']);
      expect(m.table.seats[1]!.talisman).toBeNull();
      expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
    });

    it('gets a use back for the first card only', () => {
      const m = twice('2S 3S');
      say(m, 0, pickMode('hit'));
      expect(uses(m, 0)).toBe(2);
      say(m, 0, pickMode('hit'));
      expect([hand(m, 1), uses(m, 0)]).toEqual(['5H 6H 2S 3S', 2]);
      expect(only(events(m), 'usesGained')).toHaveLength(1);
    });

    it('gets it for a card that comes after the skill as well', () => {
      const m = twice('2S', { skills: ['quyNhap', 'xoaSo', 'traHang', 'traHang'] });
      say(m, 0, pickMode('skill'));
      say(m, 0, pickCard(cardId(m, 1, '5H')));
      expect(uses(m, 0)).toBe(1);
      say(m, 0, pickMode('hit'));
      expect(uses(m, 0)).toBe(2);
    });

    it('loses them one by one when nobody decides in time', () => {
      const m = twice('2S 3S');
      late(m, 0);
      expect(m.table.seats[1]!.talisman).toEqual({ by: 0, count: 1 });
      late(m, 0);
      expect(m.table.seats[1]!.talisman).toBeNull();
      expect(only(events(m), 'possessed').map((e) => e.deed)).toEqual([null, null]);
      expect([hand(m, 1), uses(m, 0)]).toEqual(['5H 6H', 1]);
      expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
    });

    it('answers twice for a skill that reacts', () => {
      const m = rig({ hands: hands!, next: '2S 3S 4S', skills: ['quyNhap', 'traHang', 'beLai', 'traHang'] });
      say(m, 0, haunt(2, 2));
      say(m, 0, stand);
      say(m, 0, pass); // about seat 1
      say(m, 1, hit);
      say(m, 0, pickSeat(3));
      expect(m.table.seats[2]!.talisman).toEqual({ by: 0, count: 1 });
      say(m, 1, hit);
      expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'beLai', puppet: 2 }]);
      say(m, 0, pass);
      expect(m.table.seats[2]!.talisman).toBeNull();
      say(m, 1, hit);
      expect(m.asks).toMatchObject([{ seat: 2, kind: 'react', skill: 'beLai' }]);
      expect(uses(m, 0)).toBe(1); // nobody was made to draw
    });
  });

  describe('gets a use back', () => {
    it('for making somebody draw a card that leaves them alive, and the whole table hears it', () => {
      const m = haunted(1, { next: 'TC', hands: ['TS 8S', '5H 6H', 'TD 8D', 'KC 9C'] });
      m.takeOutput();
      say(m, 0, pickMode('hit')); // 21
      const out = m.takeOutput();
      expect(out.find((o) => o.event.t === 'usesGained')!.views).toEqual(Array(5).fill({ t: 'usesGained', seat: 0, amount: 1, uses: 3 }));
      expect(uses(m, 0)).toBe(3);
    });

    it('not when it kills them, with whatever comes after that', () => {
      const m = rig({ hands: ['TS 8S', 'TH 6H', 'TD 8D', 'TC 9C'], next: '6S 2S', skills });
      say(m, 0, haunt(1, 2));
      say(m, 0, stand);
      say(m, 0, pickMode('hit'));
      say(m, 0, pickMode('hit'));
      expect([hand(m, 1), uses(m, 0)]).toEqual(['TH 6H 6S 2S', 1]);
    });

    it('not for the skill, and not for what they draw by themselves', () => {
      const m = haunted(1, { next: '2S', skills: ['quyNhap', 'xoaSo', 'traHang', 'traHang'] });
      say(m, 0, pickMode('skill'));
      say(m, 0, pickCard(cardId(m, 1, '5H')));
      say(m, 1, hit);
      expect(uses(m, 0)).toBe(2);
    });

    it('again in the turn of somebody else', () => {
      const m = haunted(1, { next: '2S 2H' });
      say(m, 0, pickMode('hit'));
      say(m, 1, stand);
      say(m, 0, pickSeat(2));
      expect(uses(m, 0)).toBe(2);
      say(m, 0, pickMode('hit'));
      expect(uses(m, 0)).toBe(3);
    });
  });

  it('makes them use their skill and pay for it, choosing everything, from the backs of their cards', () => {
    const m = haunted();
    say(m, 0, pickMode('skill'));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'puppet', puppet: 1, choices: { kind: 'seats', count: 2 } }]);
    say(m, 0, pickSeat(1, 3));
    expect([uses(m, 0), uses(m, 1)]).toEqual([2, 1]);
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
    ['reacts to others', 'beLai'],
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

  it('cannot make the host battle anybody, not with Khô Máu either', () => {
    expect(haunted(3).asks).toMatchObject([{ seat: 0, puppet: 3, choices: { modes: ['hit', 'skill'] } }]);
    expect(haunted(3, { skills: ['quyNhap', 'hackNao', 'traHang', 'khoMau'] }).asks).toMatchObject([{ seat: 0, puppet: 3, choices: { modes: ['hit'] } }]);
  });

  it('falls off without doing anything when nobody decides in time, or there is nothing to decide', () => {
    const slow = haunted();
    slow.takeOutput();
    late(slow, 0);
    expect(only(events(slow), 'possessed')).toEqual([{ t: 'possessed', seat: 1, by: 0, deed: null }]);
    expect([hand(slow, 1), uses(slow, 1)]).toEqual(['5H 6H', 2]);
    expect(slow.asks).toMatchObject([{ seat: 1, kind: 'action' }]);

    const none = rig({ hands: hands!, skills: ['quyNhap', 'beLai', 'traHang', 'traHang'] });
    say(none, 0, skill([1]));
    none.state.deck.length = 0;
    none.table.deckCount = 0;
    none.takeOutput();
    say(none, 0, stand);
    expect(only(events(none), 'possessed')).toMatchObject([{ deed: null }]);
    expect(none.asks).toMatchObject([{ seat: 1, kind: 'action', hit: false }]);
  });

  it('gets nothing for going over 21', () => {
    const m = rig({ hands: hands!, next: '9S', skills });
    m.takeOutput();
    say(m, 0, hit); // 27
    expect(uses(m, 0)).toBe(3);
    expect(kinds(m)).toEqual(['cardDrawn']);
  });

  describe('when their skill can react first', () => {
    /** Seat 0 has put a talisman on seat 2, and seat 1 is about to hit. */
    const reactive = (id: SkillId, more: Setup = {}): Match => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next: '7S 2S 3S', skills: ['quyNhap', 'traHang', id, 'traHang'], ...more });
      say(m, 0, skill([2]));
      say(m, 0, stand);
      say(m, 0, pass); // about seat 1
      m.takeOutput();
      return m;
    };

    it('asks its owner instead, who drives the skill as usual', () => {
      const m = reactive('beLai');
      say(m, 1, hit);
      expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'beLai', puppet: 2, about: { seat: 1 }, choices: { kind: 'seats', seats: [0, 3] } }]);
      say(m, 0, pickSeat(3));
      expect([hand(m, 1), hand(m, 3)]).toEqual(['5H 6H', 'TC 9C 7S']);
      expect([uses(m, 0), uses(m, 2)]).toEqual([2, 2]);
      expect(m.table.seats[2]!.talisman).toBeNull();
      expect(only(events(m), 'possessed')).toEqual([{ t: 'possessed', seat: 2, by: 0, deed: 'skill' }]);
      say(m, 1, hit); // from here on they answer for themselves
      expect(m.asks).toMatchObject([{ seat: 2, kind: 'react', skill: 'beLai' }]);
    });

    it('shows them no card that they have not seen, only its back', () => {
      const m = reactive('latKeo');
      say(m, 1, hit);
      expect(m.asks).toMatchObject([{ seat: 0, skill: 'latKeo', puppet: 2, choices: { cards: m.table.seats[2]!.hand.map((c) => c.id) } }]);
      const seen = viewOf(m.state, 0);
      expect(seen.seats[2]!.hand.map((c) => c.face)).toEqual([null, null]);
      expect(seen.seats[1]!.hand.map((c) => c.face)).toEqual([null, null, null]);
      const given = m.table.seats[2]!.hand[0]!.id;
      say(m, 0, pickCard(given));
      expect([hand(m, 1), hand(m, 2)]).toEqual(['5H 6H TD', '8D 7S']);
    });

    it.each(['pass', 'late'])('is used up by not using it: %s', (how) => {
      const m = reactive('beLai');
      say(m, 1, hit);
      if (how === 'late') late(m, 0);
      else say(m, 0, pass);
      expect([hand(m, 1), uses(m, 2)]).toEqual(['5H 6H 7S', 3]);
      expect(m.table.seats[2]!.talisman).toBeNull();
      expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]); // and nobody asks seat 2 about this card any more
    });

    it('leaves alone what is free, like saving a hand', () => {
      const m = rig({ hands: hands!, skills: ['quyNhap', 'traHang', 'quayXe', 'traHang'] });
      say(m, 2, pass); // before the first turn
      say(m, 0, skill([2]));
      say(m, 0, stand);
      say(m, 0, pass);
      expect(m.asks).toMatchObject([{ seat: 2, skill: 'quayXe', choices: { modes: ['snapshot'] } }]);
      expect(m.table.seats[2]!.talisman).toEqual({ by: 0, count: 1 });
    });

    it('decides about Tố Giác too, but not against its own owner', () => {
      const hands: Setup['hands'] = ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'];
      const start = (): Match => {
        const m = rig({ hands: hands!, next: '2D 7S', skills: ['quyNhap', 'traHang', 'batBai', 'traHang'] });
        say(m, 2, pickCard(cardId(m, 2, '2D')));
        say(m, 0, skill([2]));
        say(m, 2, pass); // no talisman on them yet
        return m;
      };
      const other = start();
      say(other, 0, stand);
      say(other, 0, pass);
      say(other, 1, skill(cardId(other, 1, '5H')));
      expect(other.asks).toMatchObject([{ seat: 0, skill: 'batBai', puppet: 2, against: { seat: 1, skill: 'traHang' } }]);
      say(other, 0, pickCard(cardId(other, 2, 'TD')));
      expect([hand(other, 1), hand(other, 2), uses(other, 2)]).toEqual(['5H 6H', '8D', 2]);

      const own = start();
      own.takeOutput();
      say(own, 0, skill([1]));
      expect(own.table.seats.map((s) => s.talisman)).toEqual([null, { by: 0, count: 1 }, null, null]);
      const seen = events(own);
      expect(only(seen, 'possessed')).toEqual([{ t: 'possessed', seat: 2, by: 0, deed: null }]);
      expect(only(seen, 'seatCuffed')).toEqual([]);
    });

    it('lets Tiên Tri swap blindly right before their battle', () => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next: '7S 2S 3S', skills: ['quyNhap', 'tienTri', 'traHang', 'traHang'] });
      say(m, 0, stand);
      say(m, 0, pass);
      say(m, 1, stand);
      say(m, 0, pass);
      say(m, 2, stand);
      say(m, 0, pass);
      m.table.seats[1]!.talisman = { by: 0, count: 1 };
      say(m, 3, battle(1));
      expect(m.asks).toMatchObject([{ seat: 0, skill: 'tienTri', puppet: 1 }]);
      say(m, 0, pickMode('light'));
      expect(m.asks).toMatchObject([{ seat: 0, step: 'exchange', puppet: 1, faces: [null, null, null] }]);
      say(m, 0, trade([m.table.seats[1]!.hand[0]!.id], [2]));
      expect(hand(m, 1)).toBe('6H 3S');
    });
  });

  it('swaps blindly with the crush of somebody else', () => {
    const m = rig({ hands: hands!, skills: ['quyNhap', 'chiemHuu', 'traHang', 'traHang'] });
    say(m, 1, pickSeat(2));
    say(m, 0, skill([1]));
    say(m, 0, stand);
    m.takeOutput();
    say(m, 0, pickMode('skill'));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'swap', puppet: 1, target: 2 }]);
    say(m, 0, swap([cardId(m, 1, '5H')], [cardId(m, 2, 'TD')]));
    expect([hand(m, 1), hand(m, 2)]).toEqual(['TD 6H', '5H 8D']);
    const sent = JSON.stringify([m.takeOutput().map((o) => o.views[0]), viewOf(m.state, 0).seats.slice(1)]);
    expect(sent).not.toContain('"rank"');
  });

  describe('on a Quyết Đấu in disguise', () => {
    /** What seat 0 is asked about seat 1, who has this skill or only looks like it. */
    const offered = (first: SkillId, mask: SkillId) => {
      const m = rig({ hands: hands!, skills: ['quyNhap', first, 'traHang', 'traHang'], disguise: mask });
      if (m.asks[0]!.seat === 1) say(m, 1, pass);
      say(m, 0, skill([1]));
      say(m, 0, stand);
      if (m.asks[0]!.seat === 1) say(m, 1, pass);
      return m;
    };

    it.each(['latKeo', 'beLai', 'quayXe'] as const)('asks the same as about a real %s', (mask) => {
      const [real, fake] = [offered(mask, mask), offered('liDon', mask)];
      const asked = (m: Match) => m.asks.filter((a) => a.seat === 0).map((a) => ({ ...a, id: 0 })); // the numbers run on from what each was dealt
      expect(asked(fake)).toEqual(asked(real));
      if (mask === 'beLai') return;
      for (const m of [real, fake]) say(m, 0, pickMode('skill'));
      expect(asked(fake)).toEqual(asked(real));
    });

    it('cannot make it steal, and nothing tells the others why', () => {
      const m = offered('liDon', 'latKeo');
      say(m, 0, pickMode('skill'));
      say(m, 0, pickCard(cardId(m, 2, 'TD')));
      expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
      expect([hand(m, 1), hand(m, 2)]).toEqual(['5H 6H', 'TD 8D']);
      const seen = m.takeOutput().map((o) => o.views[0]);
      expect(JSON.stringify([seen, viewOf(m.state, 0)])).not.toContain('liDon');
      expect(seen.at(-1)).toEqual({ t: 'skillFizzled', seat: 1, by: 0, skill: 'latKeo' });
      expect(linesOf(seen)).toContain('P0 ép P1 dùng Đoạt Mệnh'); // as about a real one
    });
  });

  describe('in the log', () => {
    it('names who made somebody draw, or use a skill on somebody, in one line', () => {
      const m = rig({ hands: hands!, next: '2S 3S', skills: ['quyNhap', 'bienHinh', 'traHang', 'traHang'] });
      say(m, 0, haunt(1, 2));
      say(m, 0, stand);
      m.takeOutput();
      say(m, 0, pickMode('hit'));
      expect(linesOf(events(m))).toEqual(['P0 ép P1 rút 1 lá']);
      say(m, 0, pickMode('skill'));
      say(m, 0, pickSeat(2));
      expect(linesOf(events(m)).slice(0, 1)).toEqual(['P0 ép P1 dùng Biến Hình lên P2']);
      say(m, 1, hit); // from here on it is their own idea
      expect(linesOf(events(m))).toEqual(['P1 rút 1 lá']);
      say(m, 1, skill([3]));
      expect(linesOf(events(m))[0]).toBe('P1 dùng Biến Hình lên P3');
    });

    it('says so about a card from the bottom, and about saving a hand', () => {
      const m = rig({ hands: hands!, bottom: '2S', skills: ['quyNhap', 'gatGio', 'quayXe', 'traHang'] });
      say(m, 2, pass);
      say(m, 0, skill([1]));
      say(m, 0, skill([2]));
      say(m, 0, stand);
      if (m.asks[0]!.seat === 2) say(m, 2, pass); // saving is free, so that is still up to them
      m.takeOutput();
      say(m, 0, pickMode('hit'));
      expect(linesOf(events(m))).toEqual(['P0 ép P1 rút 1 lá từ đáy']);
      say(m, 1, stand);
      if (m.asks[0]!.seat === 2) say(m, 2, pass);
      m.takeOutput();
      say(m, 0, pickMode('skill'));
      expect(linesOf(events(m))).toEqual(['P0 ép P2 dùng Vùng Ký Ức', 'P2 lưu tay bài']);
    });

    it('says so about a skill that reacts, and nothing but the talisman if it does not', () => {
      const setUp = (): Match => {
        const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next: '2D 7S', skills: ['quyNhap', 'traHang', 'batBai', 'traHang'] });
        say(m, 2, pickCard(cardId(m, 2, '2D')));
        say(m, 0, skill([2]));
        say(m, 2, pass);
        say(m, 0, stand), say(m, 0, pass);
        m.takeOutput();
        say(m, 1, skill(cardId(m, 1, '5H')));
        return m;
      };
      const used = setUp();
      say(used, 0, pickCard(cardId(used, 2, 'TD')));
      expect(linesOf(events(used))).toEqual(['P1 dùng Giả Kim Thuật', 'P0 ép P2 dùng Tố Giác', 'P2 trả 1 lá về đáy', 'P2 tố giác, Giả Kim Thuật của P1 bị huỷ']);
      const passed = setUp();
      say(passed, 0, pass);
      expect(linesOf(events(passed))).toEqual(['P1 dùng Giả Kim Thuật', 'Bùa trên người P2 rớt mất', 'P1 trả 1 lá về đáy']);
    });
  });

  it('goes on nobody whose turn is over, if their skill never answers anything', () => {
    const m = rig({ hands: hands!, skills: ['traHang', 'latKeo', 'quyNhap', 'traHang'] });
    say(m, 2, pass);
    say(m, 0, stand);
    say(m, 2, pass);
    say(m, 1, stand);
    expect(askFor(m, 2)).toMatchObject({ skill: { choices: { seats: [1, 3] } } });
  });

  it('cannot touch Án Tử, whose scythe passes it by as well', () => {
    const m = rig({ hands: ['TS 9S', '5H 6H', 'TD 7D', 'TC 8C'], next: '2S', skills: ['quyNhap', 'chemDau', 'traHang', 'traHang'] });
    expect(askFor(m, 0)).toMatchObject({ skill: { choices: { seats: [2, 3] } } });
    say(m, 0, stand);
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]); // not asked about them either
    say(m, 1, skill('raise'));
    say(m, 1, stand);
    say(m, 0, pass);
    say(m, 2, stand);
    say(m, 0, pass);
    m.takeOutput();
    say(m, 3, battle(2));
    const [swung] = only(events(m), 'scytheSwung');
    expect(swung).toMatchObject({ checked: [2], cuts: [{ seat: 2 }] }); // 19 would have been the best hand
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

  it('reaches a dealt xì dách, which keeps its points and counts like any other hand from then on', () => {
    const m = rig({ hands: ['TS 8S', 'AH KH', 'TD 8D', 'TC 9C'], skills });
    say(m, 0, skill(cardId(m, 1, 'AH')));
    for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[1]!.hand).toMatchObject([{ face: { rank: 1 }, faceUp: true, zero: true }, { face: { rank: 13 } }]);
    expect(value(m, 1)).toBe(10);
    expect(points(m)).toEqual([0, 3, 0, 2]);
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

  it.each([
    ['2S 8S', 1, null], // 21 in all
    ['TS', 1, null],
    ['AS', 1, null],
    ['AS TS', 1, 'blackjack'],
    ['AS TS', 2, 'blackjack'],
    ['2S 3S 4S 5S', 1, null],
    ['2S 3S 4S 5S 6S', 1, 'fiveCards'],
    ['2S 3S 4S 5S 7S', 1, 'fiveCards'], // 21, and 22 with the star
    ['2S 3S 4S 5S 8S', 0, null],
    ['2S 3S 4S 5S 6S AS', 1, null],
  ] as const)('is taken out before the hand is judged: %s and %i of them', (own, stars, kind) => {
    const real = cards(own).map((face) => ({ face, bonus: 0 }));
    const star = { face: { rank: 1, suit: 'H' }, bonus: 0, fake: true } as const;
    expect(bonusHand([...real, ...Array<typeof star>(stars).fill(star)])).toBe(kind);
  });

  it('leaves a dealt xì dách one, which does not pay again', () => {
    const m = rig({ hands: ['TS 8S', 'AH KH', 'TD 8D', 'TC 9C'], skills });
    expect(points(m)[1]).toBe(3);
    m.takeOutput();
    say(m, 0, skill([1]));
    expect(bonusHand(m.table.seats[1]!.hand as Played[])).toBe('blackjack');
    expect(points(m)[1]).toBe(3);
    expect(kinds(m).filter((t) => t === 'pointsGained' || t === 'bonusRefused')).toEqual([]);
  });

  it('takes no Ngũ linh away, but still counts when the hand is battled', () => {
    const m = rig({ hands: ['2S 3S', '5H 6H', 'TD 8D', 'TC 9C'], next: '4S 5S 7S', skills });
    say(m, 0, hit), say(m, 0, hit);
    say(m, 0, skill([0]));
    say(m, 0, hit);
    expect(points(m)[0]).toBe(5); // 21 by their own
    for (const s of [0, 1, 2]) say(m, s, stand);
    m.takeOutput();
    say(m, 3, battle(0));
    expect(only(events(m), 'battleResolved')[0]).toMatchObject({ foeValue: 22, winner: 3 });
  });

  it('does not pay for the same five cards again', () => {
    const m = rig({ hands: ['2S 3S', '5H 6H', 'TD 8D', 'TC 9C'], next: '2C 3C 4C', skills });
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    expect(points(m)[0]).toBe(5);
    m.takeOutput();
    say(m, 0, skill([0]));
    expect(kinds(m).filter((t) => t === 'pointsGained' || t === 'bonusRefused')).toEqual([]);
  });

  it('can go to anybody, even one who stood or was dealt a xì dách. Everyone sees it', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'AD KD', 'TC 9C'], skills: ['traHang', 'bienHinh', 'hackNao', 'traHang'] });
    say(m, 0, stand);
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { kind: 'target', seats: [0, 1, 2, 3] } } });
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
    const broken = events(m).find((e) => e.t === 'fakeBroken')!;
    expect('blast' in broken).toBe(id === 'traHang'); // only one of them shoots at it
    expect([hand(m, 1), m.table.deckCount, m.state.deck.length, wholePack(m)]).toEqual(['5H 6H', before, before, 52]);
  });

  describe('for two uses', () => {
    const fakeAce = { face: { rank: 1, suit: 'H' }, bonus: 0, faceUp: false, fake: true };
    const change = (card: [number, string], more: Setup = {}): Match => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills, ...more });
      m.takeOutput();
      say(m, 0, skill(cardId(m, ...card)));
      return m;
    };
    const offered = (m: Match): number[] => {
      const { skill: option } = askFor(m, 0) as ActionAsk;
      return 'choices' in option && option.choices.kind === 'target' ? option.choices.cards : [];
    };

    it('turns any card on the table into one, in front of everybody', () => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'AD KD', 'TC 9C'], skills });
      expect(askFor(m, 0)).toMatchObject({ skill: { choices: { kind: 'target', seats: [0, 1, 2, 3], cards: m.table.seats.flatMap((s) => s.hand.map((c) => c.id)) } } });
      const five = cardId(m, 1, '5H');
      m.takeOutput();
      say(m, 0, skill(five));
      const out = m.takeOutput();
      expect(kindsOf(out)).toEqual(['skillUsed', 'cardTransformed']);
      expect(out[1]!.views).toEqual(Array(5).fill({ t: 'cardTransformed', seat: 1, cardId: five, face: fakeAce.face }));
      for (const viewer of [0, 2, 3, 4]) expect(viewOf(m.state, viewer).seats[1]!.hand).toMatchObject([{ id: five, ...fakeAce }, { face: null }]);
      expect(uses(m, 0)).toBe(0);
      expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
    });

    it('is too much with one use left, which is still enough for a new one', () => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills });
      say(m, 0, skill([1]));
      expect(askFor(m, 0)).toMatchObject({ skill: { choices: { kind: 'target', seats: [0, 1, 2, 3], cards: [] } } });
      expect(isLegal(askFor(m, 0), skill(cardId(m, 1, '5H')))).toBe(false);
    });

    it('overrides everything that was on the card: points, a strike and Duyên', () => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills: ['bienHinh', 'latKeo', 'hackNao', 'traHang'] });
      const five = m.table.seats[1]!.hand[0]!;
      Object.assign(five, { bonus: 3, zero: true, fate: true });
      say(m, 0, skill(five.id));
      expect(m.table.seats[1]!.hand[0]).toEqual({ id: five.id, ...fakeAce });
      say(m, 0, hit);
      m.takeOutput();
      say(m, 1, pickCard(five.id));
      expect(m.table.seats[0]!.hand[2]).toEqual({ id: five.id, ...fakeAce });
      expect(kinds(m)).not.toContain('cardDrawn'); // no Duyên is left to bring another one
    });

    it('counts as 11, 10 or 1, whatever it was before', () => {
      const m = change([2, 'TD'], { hands: ['TS 8S', '5H 6H', 'TD TH', 'TC 9C'] });
      for (const s of [0, 1, 2]) say(m, s, stand);
      say(m, 3, battle(2));
      expect(only(events(m), 'battleResolved')).toMatchObject([{ foeValue: 21, winner: 2 }]);
    });

    it('makes a card of a xì dách count no more, and pays nothing for the same 21', () => {
      const m = change([1, 'KH'], { hands: ['TS 8S', 'AH KH', 'TD 8D', 'TC 9C'] });
      expect(m.table.seats[1]!.hand).toMatchObject([{ face: { rank: 1, suit: 'H' } }, { ...fakeAce, faceUp: true }]);
      expect(points(m)).toEqual([0, 3, 0, 0]);
    });

    it('is no card for a ngũ linh either', () => {
      const m = change([0, '2S'], { hands: ['2S 3S', '5H 6H', 'TD 8D', 'TC 9C'], next: '2C 3C 4C AC' });
      for (let i = 0; i < 3; i++) say(m, 0, hit);
      expect([m.table.seats[0]!.hand.length, points(m)[0]]).toEqual([5, 0]);
      say(m, 0, hit); // five real ones
      expect(points(m)[0]).toBe(5);
    });

    it('breaks on its way into the deck, and what it was never comes back', () => {
      const m = change([1, '5H']);
      say(m, 0, stand);
      const before = m.table.deckCount;
      m.takeOutput();
      say(m, 1, skill(m.table.seats[1]!.hand[0]!.id));
      expect(kinds(m)).toContain('fakeBroken');
      expect([hand(m, 1), m.table.deckCount, m.state.deck.length, wholePack(m)]).toEqual(['6H', before, before, 51]);
      expect(show(m.state.deck)).not.toContain('5H');
    });

    it('takes one that is a fake ace already only if there is something on it', () => {
      const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills, rules: { uses: { ...DEFAULT_RULES.uses, bienHinh: 5 } } });
      say(m, 0, skill([1]));
      const fake = m.table.seats[1]!.hand[2]!;
      expect(offered(m)).not.toContain(fake.id);
      fake.zero = true;
      say(m, 0, skill([2])); // anything to be asked again
      expect(offered(m)).toContain(fake.id);
    });
  });
});

describe('Khô Máu', () => {
  const skills: Four = ['traHang', 'khoMau', 'hackNao', 'traHang'];
  /** Seat 0 has stood with `purse` points, and seat 1 challenges them. */
  const challenge = (hands: Setup['hands'], purse = 5, more: Setup = {}): Match => {
    const m = rig({ hands: hands!, skills, points: [purse, 3, 0, 0], ...more });
    say(m, 0, stand);
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { kind: 'seats', seats: [0], count: 1 } } });
    say(m, 1, skill([0]));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'duel', choices: { modes: ['accept', 'fold'] } }]);
    return m;
  };
  /** They take it, and seat 1 puts no tags on anybody. */
  const fight = (m: Match): Emission[] => {
    say(m, 0, pickMode('accept'));
    m.takeOutput();
    say(m, 1, pass);
    return m.takeOutput();
  };
  const eventsOf = (out: Emission[]): TableEvent[] => out.map((o) => o.event);

  it('settles an accepted duel on the spot, for two points, and then the turn goes on', () => {
    const m = challenge(['TH 7H', 'TS 9S', 'TD 8D', 'TC 8C']);
    const out = fight(m);
    expect(kindsOf(out)).toEqual(['duelStarted', 'duelResolved', 'pointsMoved']);
    expect(only(eventsOf(out), 'duelResolved')).toEqual([{ t: 'duelResolved', by: 1, foe: 0, byValue: 19, foeValue: 17, young: [], winner: 1 }]);
    expect(only(eventsOf(out), 'pointsMoved')).toMatchObject([{ from: 0, to: 1, amount: 2, reason: 'duel' }]);
    expect(points(m)).toEqual([3, 5, 0, 0]);
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action', stand: true, skill: { blocked: 'noUses' } }]);
  });

  it('leaves the battles of both for later, and has no second duel after them', () => {
    const m = challenge(['TH 7H', 'TS 9S', 'TD 8D', 'TC 8C']);
    fight(m);
    say(m, 1, stand), say(m, 2, stand);
    expect(askFor(m, 3)).toMatchObject({ battle: [0, 1, 2] });
    for (const s of [0, 2, 1]) say(m, 3, battle(s));
    say(m, 1, pass); // no tags
    const seen = events(m);
    expect(only(seen, 'battleResolved')).toHaveLength(3);
    expect(only(seen, 'duelStarted')).toEqual([]);
    expect(only(seen, 'roundEnded')).toHaveLength(1);
  });

  it('challenges only somebody who is done with their turn, also with a dealt xì dách, and never the host', () => {
    const m = rig({ hands: ['TS 8S', 'TH 7H', 'AD KD', 'TC 8C'], skills });
    say(m, 0, stand);
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { seats: [0, 2] } } });
    const first = rig({ hands: ['TS 8S', 'TH 7H', 'TD 8D', 'TC 8C'], skills: ['khoMau', 'traHang', 'hackNao', 'traHang'] });
    expect(askFor(first, 0)).toMatchObject({ skill: { blocked: 'noTarget' } });
  });

  it('can be lost by the one who asked for it', () => {
    const m = challenge(['TH 9H', 'TS 7S', 'TD 8D', 'TC 8C']);
    expect(only(eventsOf(fight(m)), 'pointsMoved')).toMatchObject([{ from: 1, to: 0, amount: 2 }]);
    expect(points(m)).toEqual([7, 1, 0, 0]);
  });

  it('shows the two of them what the other has. Everybody else only hears who has won', () => {
    const m = challenge(['TH 3H', 'TS 9S', 'TD 8D', 'TC 8C']);
    const out = fight(m);
    const find = (t: TableEvent['t']) => out.find((o) => o.event.t === t)!.views;
    expect(find('duelStarted').map((v) => show((v as { cards: { face: null }[] }).cards.map((c) => c.face)))).toEqual([...Array(2).fill('TS 9S TH 3H'), ...Array(3).fill('-- -- -- --')]);
    const told = { t: 'duelResolved', by: 1, foe: 0, byValue: 19, foeValue: 13, young: [0], winner: 1 };
    expect(find('duelResolved')).toEqual([...Array(2).fill(told), ...Array(3).fill({ ...told, byValue: null, foeValue: null, young: [] })]);
    expect([0, 1, 2, 3, 4].map((v) => viewOf(m.state, v).seats.slice(0, 2).map((s) => show(s.hand.map((c) => c.face))))).toEqual([...Array(2).fill(['TH 3H', 'TS 9S']), ...Array(3).fill(['-- --', '-- --'])]);
    expect(m.table.seats.flatMap((s) => s.hand).some((c) => c.faceUp)).toBe(false);
  });

  it('costs a point to back out of, and backing out is what a slow player does', () => {
    for (const answer of ['fold', 'late']) {
      const m = challenge(['TH 7H', 'TS 9S', 'TD 8D', 'TC 8C']);
      m.takeOutput();
      if (answer === 'late') late(m, 0);
      else say(m, 0, pickMode('fold'));
      expect(kinds(m)).toEqual(['duelAnswered', 'pointsMoved']);
      expect(points(m)).toEqual([4, 4, 0, 0]);
      expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
    }
  });

  it.each([['the same', 'TH 9H', 'TS 9S'], ['two that count for nothing', '9H 2H', 'TS 3S']])('moves nothing on a tie: %s', (_, theirs, own) => {
    const m = challenge([theirs, own, 'TD 8D', 'TC 8C']);
    const seen = eventsOf(fight(m));
    expect(only(seen, 'duelResolved')).toMatchObject([{ winner: null }]);
    expect(only(seen, 'pointsMoved')).toEqual([]);
  });

  it.each([[0, 0], [1, 1]])('takes from somebody with %i points no more than %i', (purse, taken) => {
    const duel = challenge(['TH 7H', 'TS 9S', 'TD 8D', 'TC 8C'], purse);
    fight(duel);
    expect(points(duel)).toEqual([0, 3 + taken, 0, 0]);

    const fold = challenge(['TH 7H', 'TS 9S', 'TD 8D', 'TC 8C'], purse);
    say(fold, 0, pickMode('fold'));
    expect(points(fold)).toEqual([0, 3 + taken, 0, 0]);
  });

  it('leaves a Quyết Đấu in its disguise, which has its battles with the host still to come', () => {
    const m = challenge(['9H 8H', 'TS 9S', 'TD 8D', 'TC 8C'], 5, { skills: ['liDon', 'khoMau', 'hackNao', 'traHang'], disguise: 'latKeo', next: 'KS QS' });
    const out = fight(m);
    expect(kindsOf(out)).toEqual(['duelStarted', 'duelResolved', 'pointsMoved']); // not even after losing it
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
    for (const viewer of [1, 2, 3, 4]) {
      const view = viewOf(m.state, viewer);
      expect(view.seats[0]).toMatchObject({ skill: 'latKeo', disguise: null });
      expect(JSON.stringify([out.map((o) => o.views[viewer]), view])).not.toContain('liDon');
    }
    say(m, 1, stand), say(m, 2, stand);
    say(m, 3, battle(0));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'rage' }]);
    say(m, 0, pass);
    expect(kinds(m)).toEqual(expect.arrayContaining(['unmasked', 'gunDrawn', 'battleResolved', 'rematch']));
  });

  describe('as the host', () => {
    const start = (hands: Setup['hands'], points = [3, 0, 0, 0]): Match => {
      const m = rig({ hands: hands!, skills: ['traHang', 'traHang', 'hackNao', 'khoMau'], points });
      for (const s of [0, 1, 2]) say(m, s, stand);
      say(m, 3, skill([0]));
      expect(m.asks).toMatchObject([{ seat: 0, step: 'stake', choices: { modes: ['accept', 'fold'] } }]);
      return m;
    };

    const accept = (m: Match, tags = pass): void => {
      say(m, 0, pickMode('accept'));
      say(m, 3, tags);
    };

    it('battles for double, won or tied', () => {
      const won = start(['TS 7S', 'TH 7H', 'TD 8D', 'TC 9C']);
      accept(won);
      expect(points(won)).toEqual([3, 0, 0, 4]);
      expect(won.table.seats[0]!.battled).toBe(true);
      const tied = start(['TS 9S', 'TH 7H', 'TD 8D', 'TC 9C']);
      accept(tied);
      expect(points(tied)).toEqual([5, 0, 0, 2]);
      const lost = start(['TS 9S', 'TH 7H', 'TD 8D', 'TC 8C']);
      accept(lost);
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
      late(m, 3); // and so is the host, with the tags
      expect(points(m)).toEqual([3, 0, 0, 4]);
    });

    it('does not double what a hand pays by itself', () => {
      const m = rig({ hands: ['2S 3S', 'TH 7H', 'TD 8D', 'TC 7C'], next: '2C 3C 4C', skills: ['hackNao', 'traHang', 'hackNao', 'khoMau'] });
      for (let i = 0; i < 3; i++) say(m, 0, hit);
      for (const s of [0, 1, 2]) say(m, s, stand);
      say(m, 3, skill([0]));
      accept(m);
      expect(points(m)).toEqual([5, 0, 0, 4]);
    });
  });
});

describe('Áp Chế', () => {
  /** Seat 1 has challenged seat 0, who has accepted. */
  const duel = (hands: Setup['hands'], more: Setup = {}): Match => {
    const m = rig({ hands: hands!, skills: ['traHang', 'khoMau', 'hackNao', 'hackNao'], points: [5, 5, 5, 5], ...more });
    say(m, 0, stand);
    say(m, 1, skill([0]));
    say(m, 0, pickMode('accept'));
    m.takeOutput();
    return m;
  };
  const result = (m: Match) => only(events(m), 'duelResolved')[0];

  it('asks for two tags before the hands are compared, and everyone sees where they go', () => {
    const m = duel(['TH 8H', 'TS 6S', 'TD 8D', 'TC 9C']);
    expect(m.asks).toMatchObject([{ seat: 1, step: 'tags', optional: true, target: 0, choices: { kind: 'tags', seats: [1, 0], amount: 3 } }]);
    say(m, 1, tag(1, 0));
    const out = m.takeOutput();
    const tagged = out.find((o) => o.event.t === 'handsTagged')!;
    for (const view of tagged.views) expect(view).toEqual({ t: 'handsTagged', by: 1, tags: [{ seat: 1, amount: 3 }, { seat: 0, amount: -3 }] });
    expect(kindsOf(out).slice(0, 3)).toEqual(['handsTagged', 'duelStarted', 'duelResolved']);
    expect(out.find((o) => o.event.t === 'duelResolved')!.event).toMatchObject({ byValue: 19, foeValue: 15, winner: 1 });
    expect(m.table.tags).toEqual([]);
  });

  it.each([
    ['only the good one', tag(1, null), 19, 18, 1],
    ['only the bad one', tag(null, 0), 16, 15, 1],
    ['none', pass, 16, 18, 0],
    ['both on one hand', tag(0, 0), 16, 18, 0],
  ] as const)('%s', (_, tags, byValue, foeValue, winner) => {
    const m = duel(['TH 8H', 'TS 6S', 'TD 8D', 'TC 9C']);
    say(m, 1, tags);
    expect(result(m)).toMatchObject({ byValue, foeValue, winner });
  });

  it('counts on the total and not on a card: it can push a hand over 21, even one with an ace', () => {
    const m = duel(['9H AH', 'TS 6S', 'TD 8D', 'TC 9C']);
    say(m, 1, tag(0, null));
    expect(result(m)).toMatchObject({ foeValue: 23, winner: 1 });
  });

  it('can take so much off that too little is left', () => {
    const m = duel(['TH 8H', 'TS 7S', 'TD 8D', 'TC 9C']);
    say(m, 1, tag(1, 0));
    expect(result(m)).toMatchObject({ byValue: 20, foeValue: 15, young: [0], winner: 1 });
    const bad = duel(['TH 8H', 'TS 6S', 'TD 8D', 'TC 9C']);
    say(bad, 1, tag(null, 1));
    expect(result(bad)).toMatchObject({ byValue: 13, young: [1], winner: 0 });
  });

  it('does not come off when they change their cards', () => {
    const m = duel(['TH 8H', 'TS 6S', 'TD 8D', 'TC 9C'], { next: '3S 2S 4S', skills: ['tienTri', 'khoMau', 'hackNao', 'hackNao'] });
    expect(m.asks).toMatchObject([{ seat: 1, step: 'tags' }]);
    say(m, 1, tag(null, 0));
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'tienTri' }]);
    expect(m.table.tags).toEqual([{ seat: 0, amount: -3 }]);
    say(m, 0, pickMode('light'));
    say(m, 0, trade([cardId(m, 0, '8H')], [2]));
    expect(result(m)).toMatchObject({ foeValue: 14 - 3 });
  });

  it('is there for the host as well, and only for the battle that was raised', () => {
    const m = rig({ hands: ['TS 9S', 'TH 9H', 'TD 8D', 'TC 7C'], skills: ['traHang', 'traHang', 'hackNao', 'khoMau'] });
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, skill([0]));
    say(m, 0, pickMode('accept'));
    say(m, 3, tag(3, 0));
    say(m, 3, battle(1));
    expect(only(events(m), 'battleResolved')).toMatchObject([{ hostValue: 20, foeValue: 16, winner: 3 }, { hostValue: 17, foeValue: 19, winner: 1 }]);
    expect(points(m)).toEqual([0, 2, 0, 4]);
  });

  it('is there when the host battles its owner, and for nobody else', () => {
    const m = rig({ hands: ['TS 9S', 'TH 6H', 'TD 9D', 'TC 8C'], skills: ['traHang', 'khoMau', 'hackNao', 'hackNao'] });
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, battle(0));
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [1, 2] }]);
    m.takeOutput();
    say(m, 3, battle(1));
    expect(m.asks).toMatchObject([{ seat: 1, step: 'tags', optional: true, target: 3, choices: { kind: 'tags', seats: [1, 3], amount: 3 } }]);
    expect(kinds(m)).not.toContain('battleStarted');
    say(m, 1, tag(1, 3));
    expect(only(events(m), 'battleResolved')).toMatchObject([{ hostValue: 15, foeValue: 19, winner: 1 }]);
    expect(m.table.tags).toEqual([]);
    say(m, 3, battle(2));
    expect(only(events(m), 'battleResolved')).toMatchObject([{ hostValue: 18, foeValue: 19 }]);
  });

  it('comes back for the battle after a duel, and the tags of the duel are gone', () => {
    const m = duel(['TH 8H', 'TS 6S', 'TD 8D', 'TC 9C']);
    say(m, 1, tag(1, 0));
    say(m, 1, stand), say(m, 2, stand);
    say(m, 3, battle(0));
    m.takeOutput();
    say(m, 3, battle(1));
    expect(m.asks).toMatchObject([{ seat: 1, step: 'tags', target: 3 }]);
    say(m, 1, pass);
    expect(only(events(m), 'battleResolved')).toMatchObject([{ hostValue: 19, foeValue: 16, winner: 3 }]);
  });

  it('is there for somebody who was dealt a xì dách and has had no turn', () => {
    const m = rig({ hands: ['TS 9S', 'AH KH', 'TD 9D', 'TC 8C'], skills: ['traHang', 'khoMau', 'hackNao', 'hackNao'] });
    say(m, 0, stand), say(m, 2, stand);
    say(m, 3, battle(1));
    expect(m.asks).toMatchObject([{ seat: 1, step: 'tags', target: 3 }]);
  });

  it('is not asked of somebody whose duel was refused', () => {
    const m = rig({ hands: ['TH 8H', 'TS 6S', 'TD 8D', 'TC 9C'], skills: ['traHang', 'khoMau', 'hackNao', 'hackNao'], points: [5, 5, 5, 5] });
    say(m, 0, stand);
    say(m, 1, skill([0]));
    say(m, 0, pickMode('fold'));
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
    expect(kinds(m)).not.toContain('handsTagged');
  });
});

describe('Án Tử', () => {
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
    expect(checked).toEqual([1, 2]);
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

  it('never hits its owner, however good their hand is, but the best of the others', () => {
    for (const [own, hit] of [['TS 9S', [2, 'KD']], ['TS KS', [2, 'KD']], ['5S 6S', [2, 'KD']]] as const) {
      const m = strike([own, 'TH 8H', 'KD 9D', 'TC 7C'], '2S 3S');
      expect(swing(m)).toMatchObject({ checked: [1, 2], cuts: [hit] });
      expect(hand(m, 0)).toBe(own);
      expect(m.asks).toMatchObject([{ seat: 0, step: 'claim' }]); // and always gets to choose
    }
  });

  it('cannot be raised when there is nobody it could hit', () => {
    const m = rig({ hands: ['5S 6S', 'TH 8H', 'TD 8D', 'TC 7C'], skills: ['chemDau', 'quyNhap', 'quyNhap', 'traHang'] }); // both are dead already
    expect(askFor(m, 0)).toMatchObject({ kind: 'action', skill: { blocked: 'noTarget' } });
  });

  it('cuts the ace off a dealt xì dách, which then loses like any other hand', () => {
    const m = rig({ hands: ['TS 5S', 'TH 9H', 'AD KD', 'TC 7C'], next: '2S', skills });
    say(m, 0, skill('raise'));
    say(m, 0, stand), say(m, 1, stand);
    m.takeOutput();
    say(m, 3, battle(2));
    expect(swing(m)).toMatchObject({ checked: [1, 2], cuts: [[2, 'AD']] });
    expect(hand(m, 2)).toBe('KD 2S');
    late(m, 0);
    expect(only(events(m), 'battleResolved')).toMatchObject([{ foeValue: 12, winner: 3 }]);
    expect(points(m)).toEqual([0, 0, 3, 2]);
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
    expect([checked, cuts]).toEqual([[1, 2], []]);
    expect(kindsOf(out)).not.toContain('severedBuried');
    expect(kindsOf(out)).toContain('battleResolved');
  });

  it('looks at all three players when the host has raised it, and never at the host', () => {
    const m = strike(['TS 5S', 'TH 7H', 'TD 8D', 'TC 9C'], '2S', { skills: ['traHang', 'traHang', 'hackNao', 'chemDau'] });
    expect(swing(m)).toMatchObject({ checked: [0, 1, 2], cuts: [[2, 'TD']] });
    expect(m.asks).toMatchObject([{ seat: 3, step: 'claim' }]);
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
  const faces = (m: Match, viewer: number, seat: number): string => show(viewOf(m.state, viewer).seats[seat]!.hand.map((c) => c.face));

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

  it.each([['bust', '9S', {}], ['alive', '2S', {}], ['liar', '2S', lying]] as const)('is the only one to see the whole hand after a right "%s"', (guess, next, more) => {
    const m = accuse(guess, next, more);
    const out = m.takeOutput();
    expect(out.find((o) => o.event.t === 'accused')!.event).toMatchObject({ guess, right: true });
    const { views } = out.find((o) => o.event.t === 'handPeeked')!;
    expect(views[1]).toMatchObject({ viewer: 1, seat: 0, cards: cards(`TS 8S ${next}`).map((face) => ({ seat: 0, face })) });
    expect([0, 2, 3, 4].map((v) => views[v])).toEqual(Array(4).fill(null));
    expect([1, 2, 3, 4].map((v) => faces(m, v, 0))).toEqual([`TS 8S ${next}`, ...Array(3).fill('-- -- --')]);
    expect(m.table.seats[1]!.hand.some((c) => c.faceUp)).toBe(false);
  });

  it.each([['bust', '2S', {}], ['alive', '9S', {}], ['liar', '2S', {}]] as const)('shows all of its own cards after a wrong "%s", and sees nothing', (guess, next, more) => {
    const m = accuse(guess, next, more);
    const out = m.takeOutput();
    expect(out.find((o) => o.event.t === 'accused')!.event).toMatchObject({ guess, right: false });
    expect(out.map((o) => o.event).slice(-1)).toMatchObject([{ t: 'cardsRevealed', reason: 'expose', cards: cards('5H 6H').map((face) => ({ seat: 1, face })) }]);
    expect(kindsOf(out)).not.toContain('handPeeked');
    expect(m.table.seats[1]!.hand.map((c) => c.faceUp)).toEqual([true, true]);
    expect([0, 2, 3, 4].map((v) => faces(m, v, 1))).toEqual(Array(4).fill('5H 6H'));
    expect(faces(m, 1, 0)).toBe('-- -- --');
    expect(points(m)).toEqual([1, 0, 0, 0]);
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
  });

  it('keeps the card it draws after that to itself', () => {
    const m = accuse('bust', '2S 3S');
    say(m, 1, hit);
    expect([1, 2].map((v) => faces(m, v, 1))).toEqual(['5H 6H 3S', '5H 6H --']);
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

  it('can also go for an open xì dách or ngũ linh: an easy guess, but a right one', () => {
    const m = rig({ hands: ['2S 3S', '5H 6H', 'AD KD', 'TC 9C'], next: '2C 3C 4C', skills });
    for (let i = 0; i < 3; i++) say(m, 0, hit);
    say(m, 0, stand);
    expect(m.table.seats.map((s) => s.hand.every((c) => c.faceUp))).toEqual([true, false, true, false]);
    expect(askFor(m, 1)).toMatchObject({ skill: { choices: { seats: [0, 2, 3] } } });
    for (const [seat, own] of [[0, '5H'], [2, '6H']] as const) {
      m.takeOutput();
      say(m, 1, skill([seat]));
      say(m, 1, pickMode('alive'));
      expect(verdict(m)).toEqual([['alive', true]]);
      say(m, 1, pickCard(cardId(m, 1, own)));
    }
    expect([hand(m, 1), uses(m, 1)]).toEqual(['', 1]);
  });

  it('has nothing more to say about somebody who has been battled', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'AD KD', 'TC 9C'], skills: ['traHang', 'hackNao', 'traHang', 'suyLuan'] });
    say(m, 0, stand), say(m, 1, stand);
    expect(askFor(m, 3)).toMatchObject({ skill: { choices: { seats: [0, 1, 2] } } });
    say(m, 3, battle(2));
    expect(askFor(m, 3)).toMatchObject({ skill: { choices: { seats: [0, 1] } } });
  });
});

describe('Tiên Tri', () => {
  const skills: Four = ['tienTri', 'latKeo', 'traHang', 'traHang'];
  const start = (more: Setup = {}): Match => {
    const m = rig({ hands: ['2H 3H', '5H 6H', 'TD 8D', 'TC 9C'], next: '7S 8S 9S JS', skills, ...more });
    m.takeOutput();
    return m;
  };
  const look = (more: Setup = {}): Match => {
    const m = start(more);
    say(m, 0, skill('light'));
    expect(m.asks).toMatchObject([{ seat: 0, step: 'exchange', optional: true, choices: { kind: 'exchange', count: 3 } }]);
    return m;
  };

  it('is the only one to see the next three cards', () => {
    const m = look();
    expect(m.asks).toMatchObject([{ faces: cards('7S 8S 9S'), choices: { cards: m.table.seats[0]!.hand.map((c) => c.id) } }]);
    const { views } = m.takeOutput().find((o) => o.event.t === 'deckPeeked')!;
    expect(views.map((v) => (v as { faces: unknown }).faces !== null)).toEqual([true, false, false, false, false]);
  });

  it('swaps some of its own cards for some of those, each into the place of the other', () => {
    const m = look();
    m.takeOutput();
    say(m, 0, trade([cardId(m, 0, '2H'), cardId(m, 0, '3H')], [2, 0]));
    expect(hand(m, 0)).toBe('9S 7S');
    expect(topOf(m, 4)).toBe('3H 8S 2H JS');
    expect(uses(m, 0)).toBe(1);
    const out = m.takeOutput();
    expect(out.find((o) => o.event.t === 'deckTraded')!.views).toEqual([cards('3H 8S 2H'), ...Array(4).fill([null, null, null])].map((top) => ({ t: 'deckTraded', seat: 0, count: 2, top, sunk: 0 })));
    // What was taken is as good as a hit, so others get to react.
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'react', skill: 'latKeo', about: { seat: 0 } }]);
  });

  it('accepts only as many of the one as of the other, and nothing twice', () => {
    const m = look();
    const [a, b] = m.table.seats[0]!.hand.map((c) => c.id) as [number, number];
    const { id } = m.asks[0]!;
    for (const wrong of [trade([a], [0, 1]), trade([a, b], [0]), trade([a, a], [0, 1]), trade([a, b], [1, 1]), trade([a], [3]), trade([a], [-1])]) expect(m.submit(id, wrong)).toBe(false);
    expect(m.submit(id, trade([m.table.seats[1]!.hand[0]!.id], [0]))).toBe(false);
  });

  describe('puts what is left on either end of the deck', () => {
    /** In which order the three places go on top, and under the deck. */
    const arrange = (top: number[], bottom: number[], give: number[] = [], take: number[] = []): TableAnswer => ({ do: 'pick', choice: { kind: 'exchange', give, take, top, bottom } });

    it.each([
      ['all on top, the other way round', [2, 1, 0], [], '9S 8S 7S JS', []],
      ['some of each', [1], [2, 0], '8S JS', ['7S', '9S']],
      ['all of them at the bottom', [], [1, 0, 2], 'JS', ['9S', '7S', '8S']],
    ] as const)('in the order that it likes: %s', (_, top, bottom, above, below) => {
      const m = look();
      const before = m.table.deckCount;
      m.takeOutput();
      say(m, 0, arrange([...top], [...bottom]));
      expect(topOf(m, top.length + 1)).toBe(above);
      expect(bottomOf(m, bottom.length)).toBe(below.join(' ')); // the very last card of the deck comes first here
      expect([hand(m, 0), m.table.deckCount, wholePack(m)]).toEqual(['2H 3H', before, 52]);
      const left = top.map((i) => cards('7S 8S 9S')[i]!);
      expect(m.takeOutput().map((o) => o.views)).toEqual([[left, ...Array(4).fill(left.map(() => null))].map((shown) => ({ t: 'deckTraded', seat: 0, count: 0, top: shown, sunk: bottom.length }))]);
      expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]); // nothing came into the hand, so there is nothing to react to
    });

    it('also the cards that it gave away, which go where the one lay that was taken for them', () => {
      const m = look();
      m.takeOutput();
      say(m, 0, arrange([1], [0, 2], [cardId(m, 0, '2H'), cardId(m, 0, '3H')], [0, 2]));
      expect(hand(m, 0)).toBe('7S 9S');
      expect([topOf(m, 2), bottomOf(m, 2)]).toEqual(['8S JS', '3H 2H']);
      const seen = events(m);
      expect(only(seen, 'cardReturned').map((e) => [e.to, e.reason])).toEqual([['bottom', 'trade'], ['bottom', 'trade']]);
      expect(only(seen, 'deckTraded')).toMatchObject([{ count: 2, top: cards('8S'), sunk: 0 }]);
      expect(wholePack(m)).toBe(52);
    });

    it('and the next one to hit gets what it has left there', () => {
      const m = look({ skills: ['tienTri', 'traHang', 'gatGio', 'traHang'] });
      say(m, 0, arrange([2, 0], [1]));
      say(m, 0, stand);
      say(m, 1, hit), say(m, 1, stand);
      say(m, 2, hit); // Giấu Bài draws from the bottom
      expect([hand(m, 1), hand(m, 2)]).toEqual(['5H 6H 9S', 'TD 8D 8S']);
      expect([0, 3].map((v) => show(viewOf(m.state, v).seats.slice(1, 3).map((s) => s.hand[2]!.face)))).toEqual(['9S 8S', '-- --']);
    });

    it('with every one of them in exactly one place', () => {
      const m = look();
      for (const [top, bottom] of [[[0, 1], []], [[0, 1, 2], [2]], [[0, 1, 1], []], [[], [0, 1, 3]], [[0, 1, 2, 3], []], [[], []]] as const) {
        expect(m.submit(m.asks[0]!.id, arrange([...top], [...bottom]))).toBe(false);
      }
    });

    it('with a gap for a fake ace', () => {
      const m = start({ skills: ['tienTri', 'traHang', 'bienHinh', 'traHang'], host: 1 });
      say(m, 2, skill([0]));
      for (const s of [2, 3]) say(m, s, stand);
      const fake = m.table.seats[0]!.hand.find((c) => c.fake)!.id;
      say(m, 0, skill('light'));
      say(m, 0, arrange([0], [1, 2], [fake], [1]));
      expect(hand(m, 0)).toBe('2H 3H 8S');
      expect([topOf(m, 2), bottomOf(m)]).toEqual(['7S JS', '9S']);
      expect([m.table.deckCount, wholePack(m)]).toEqual([m.state.deck.length, 52]);
    });
  });

  it.each(['pass', 'late'])('may leave everything as it is, for the same price: %s', (how) => {
    const m = look();
    if (how === 'late') late(m, 0);
    else say(m, 0, pass);
    expect([topOf(m, 3), hand(m, 0), uses(m, 0)]).toEqual(['7S 8S 9S', '2H 3H', 1]);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
    expect(m.table.seats[0]!.hand.some((c) => c.fate)).toBe(false);
  });

  it('is asked right before its battle, with every card still face-down', () => {
    const m = start({ skills: ['tienTri', 'traHang', 'hackNao', 'hackNao'] });
    for (const s of [0, 1, 2]) say(m, s, stand);
    m.takeOutput();
    say(m, 3, battle(1));
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action' }]); // that was not about them
    say(m, 3, battle(0));
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'react', skill: 'tienTri' }]);
    say(m, 0, pickMode('light'));
    say(m, 0, trade([cardId(m, 0, '2H'), cardId(m, 0, '3H')], [1, 2]));
    expect(only(events(m), 'battleResolved')).toMatchObject([{ foe: 1 }, { foe: 0, foeValue: 17, hostValue: 19 }]);
  });

  /** Whom her girl stands there for, and how many cards lie next to her. */
  const seer = (m: Match) => m.table.seer;

  it('has its girl on the table until the turn is over, with the cards beside her for as long as somebody is choosing', () => {
    const m = start({ skills: ['tienTri', 'tienTri', 'hackNao', 'traHang'] });
    expect(seer(m)).toBeNull();
    say(m, 0, skill('light'));
    expect(kinds(m)).toEqual(['skillUsed', 'deckPeeked']);
    expect(seer(m)).toEqual({ seat: 0, held: 3 });
    for (const viewer of [0, 1, 2, 3, 4]) expect(viewOf(m.state, viewer).seer).toEqual({ seat: 0, held: 3 });
    expect(seer(Match.restore(structuredClone(m.save())))).toEqual({ seat: 0, held: 3 });
    say(m, 0, trade([cardId(m, 0, '2H')], [1]));
    expect(seer(m)).toEqual({ seat: 0, held: 0 });
    say(m, 0, skill('light'));
    say(m, 0, pass);
    expect(seer(m)).toEqual({ seat: 0, held: 0 });
    say(m, 0, stand);
    expect(seer(m)).toBeNull(); // the next one has the same skill, but has not used it
  });

  it('tells everybody how many cards lie there, and nobody else which ones', () => {
    const m = look();
    const { views } = m.takeOutput().find((o) => o.event.t === 'deckPeeked')!;
    expect(views).toEqual([cards('7S 8S 9S'), null, null, null, null].map((faces) => ({ t: 'deckPeeked', viewer: 0, faces, laid: 3 })));
    const short = start();
    short.state.deck.splice(0, short.state.deck.length - 2);
    say(short, 0, skill('light'));
    expect(seer(short)).toEqual({ seat: 0, held: 2 });
  });

  it('has the cards gone from the table with the first one that is traded, also with a fake one', () => {
    for (const fake of [false, true]) {
      const m = start({ skills: ['tienTri', 'traHang', fake ? 'bienHinh' : 'hackNao', 'traHang'], host: 1 });
      if (fake) say(m, 2, skill([0]));
      for (const s of [2, 3]) say(m, s, stand);
      const given = m.table.seats[0]!.hand.find((c) => !!c.fake === fake)!.id;
      say(m, 0, skill('light'));
      m.takeOutput();
      const table = viewOf(m.state, 2);
      say(m, 0, trade([given], [1]));
      const [first] = m.takeOutput();
      expect(first!.event.t).toBe(fake ? 'fakeBroken' : 'cardReturned');
      expect(table.seer).toEqual({ seat: 0, held: 3 });
      applyEvent(table, first!.views[2]!);
      expect(table.seer).toEqual({ seat: 0, held: 0 });
    }
  });

  it('sends its girl away when a battle begins', () => {
    const m = start({ skills: ['tienTri', 'traHang', 'hackNao', 'tienTri'] });
    for (const s of [0, 1, 2]) say(m, s, stand);
    say(m, 3, skill('light'));
    say(m, 3, pass);
    expect(seer(m)).toEqual({ seat: 3, held: 0 });
    say(m, 3, battle(0));
    say(m, 0, pickMode('light'));
    expect(seer(m)).toEqual({ seat: 0, held: 3 });
    say(m, 0, pass);
    expect(kinds(m)).toContain('battleStarted');
    expect(seer(m)).toBeNull();
  });

  it('is not asked as the host, who has the button until the last moment', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills: ['traHang', 'traHang', 'hackNao', 'tienTri'] });
    for (const s of [0, 1, 2]) say(m, s, stand);
    expect(askFor(m, 3)).toMatchObject({ skill: { choices: { modes: ['light'] } } });
    say(m, 3, battle(0));
    expect(m.asks).toMatchObject([{ seat: 3, kind: 'action', battle: [1, 2] }]);
  });

  it('breaks a fake ace that it gives away, and the deck is a card shorter', () => {
    const m = start({ skills: ['tienTri', 'traHang', 'bienHinh', 'traHang'], host: 1 });
    say(m, 2, skill([0]));
    for (const s of [2, 3]) say(m, s, stand);
    const fake = m.table.seats[0]!.hand.find((c) => c.fake)!.id;
    say(m, 0, skill('light'));
    say(m, 0, trade([fake], [1]));
    expect(hand(m, 0)).toBe('2H 3H 8S');
    expect(topOf(m, 3)).toBe('7S 9S JS');
    expect(wholePack(m)).toBe(52);
  });
});

describe('Duyên', () => {
  /** Seat 0 has taken the first card of the deck, a seven with Duyên. */
  const fated = (skills: Four, more: Setup = {}): Match => {
    const m = rig({ hands: ['2H KH', '5H 6H', 'TD 8D', 'TC 9C'], next: '7S 8S 9S JS 7D 7C', skills, ...more });
    m.takeOutput();
    say(m, 0, skill('light'));
    if (skills[2] === 'batBai') say(m, 2, pass);
    say(m, 0, trade([cardId(m, 0, '2H')], [0]));
    return m;
  };
  const fates = (m: Match): string[] => m.table.seats.map((s) => show(s.hand.filter((c) => c.fate).map((c) => c.face)));

  it('is on the last card that was taken, for everyone to see', () => {
    const m = rig({ hands: ['2H KH', '5H 6H', 'TD 8D', 'TC 9C'], next: '7S 8S 9S', skills: ['tienTri', 'traHang', 'hackNao', 'hackNao'] });
    say(m, 0, skill('light'));
    say(m, 0, trade([cardId(m, 0, '2H'), cardId(m, 0, 'KH')], [2, 0]));
    expect(fates(m)).toEqual(['7S', '', '', '']);
    for (const viewer of [1, 4]) expect(viewOf(m.state, viewer).seats[0]!.hand).toMatchObject([{ face: null }, { face: null, fate: true }]);
    say(m, 0, skill('light')); // the older one keeps its own
    say(m, 0, trade([cardId(m, 0, '9S')], [1]));
    expect(fates(m)).toEqual(['7S 8S', '', '', '']);
  });

  it('brings another one when Chí Mạng sends the card away, and goes with it', () => {
    const m = fated(['tienTri', 'beLai', 'hackNao', 'hackNao']);
    m.takeOutput();
    say(m, 1, pickSeat(3));
    expect([hand(m, 0), hand(m, 3)]).toEqual(['KH 7D', 'TC 9C 7S']);
    expect(fates(m)).toEqual(['', '', '', '7S']); // the new one has none
    const drawn = m.takeOutput().find((o) => o.event.t === 'cardDrawn')!;
    expect(drawn.event).toMatchObject({ seat: 0, reason: 'fate' });
    expect(drawn.views.map((v) => (v as { face: unknown }).face !== null)).toEqual([true, false, false, false, false]);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]); // nobody reacts to that one
  });

  it('works for whoever has the card, however it gets away', () => {
    const m = fated(['tienTri', 'latKeo', 'hackNao', 'hackNao']);
    say(m, 1, pickCard(cardId(m, 1, '5H'))); // swapped for the seven
    expect([hand(m, 0), hand(m, 1)]).toEqual(['KH 5H 7D', '6H 7S']);
    expect(fates(m)).toEqual(['', '7S', '', '']);
  });

  it('works when it is stolen, and when a crush swaps for it', () => {
    const robbed = fated(['tienTri', 'latKeo', 'hackNao', 'hackNao']);
    say(robbed, 1, pass);
    say(robbed, 0, stand);
    say(robbed, 1, skill(cardId(robbed, 0, '7S')));
    expect([hand(robbed, 0), hand(robbed, 1)]).toEqual(['KH 7D', '5H 6H 7S']);

    const loved = (own: string, theirs: string): Match => {
      const m = rig({ hands: ['2H KH', '5H 6H', 'TD 8D', 'TC 9C'], next: '7S 8S 9S JS 7D', skills: ['tienTri', 'chiemHuu', 'hackNao', 'hackNao'] });
      say(m, 1, pickSeat(0));
      say(m, 0, skill('light'));
      say(m, 0, trade([cardId(m, 0, '2H')], [0]));
      say(m, 0, stand);
      say(m, 1, skill('court'));
      say(m, 1, swap([cardId(m, 1, own)], [cardId(m, 0, theirs)]));
      return m;
    };
    const gone = loved('5H', '7S');
    expect([hand(gone, 0), hand(gone, 1)]).toEqual(['KH 5H 7D', '7S 6H']);
    expect(fates(gone)).toEqual(['', '7S', '', '']);
    const stays = loved('5H', 'KH');
    expect([hand(stays, 0), hand(stays, 1)]).toEqual(['5H 7S', 'KH 6H']);
    expect(fates(stays)).toEqual(['7S', '', '', '']);
  });

  it('works when it is cut off', () => {
    const m = fated(['tienTri', 'chemDau', 'hackNao', 'hackNao'], { hands: ['2H 6S', '5H 6H', '2D 8D', 'TC 9C'], next: 'KS 8S 9S KD KC 4S' });
    say(m, 0, stand);
    say(m, 1, skill('raise'));
    for (const s of [1, 2]) say(m, s, stand);
    m.takeOutput();
    say(m, 3, battle(2));
    expect(only(events(m), 'scytheSwung')).toMatchObject([{ cuts: [{ seat: 0, face: { rank: 13 } }] }]);
    expect(hand(m, 0).split(' ').sort()).toEqual(['2H', '6S', 'KD']); // the one that replaces it, and the one that Duyên brings
    expect(m.table.severed!.cards).toMatchObject([{ fate: true }]);
  });

  it('leaves somebody with a card more after Lừa Đảo, because it comes before the pool is dealt back', () => {
    const m = fated(['tienTri', 'daoLua', 'hackNao', 'hackNao']);
    say(m, 0, stand);
    say(m, 1, skill([0]));
    say(m, 1, pickCard(cardId(m, 1, '5H')));
    m.takeOutput();
    say(m, 0, pickCard(cardId(m, 0, '7S')));
    expect(kinds(m).slice(0, 2)).toEqual(['cardsPooled', 'cardDrawn']);
    expect(hand(m, 0)).toBe('KH 7D');
    say(m, 1, pickCard(m.table.pool!.cards.find((c) => c.face!.rank === 5)!.id));
    expect(hand(m, 0)).toBe('KH 7D 7S');
    expect(fates(m)).toEqual(['7S', '', '', '']); // it was dealt back to them, thread and all
  });

  it('finds nothing when the deck has none left', () => {
    const m = fated(['tienTri', 'beLai', 'hackNao', 'hackNao']);
    m.state.deck = m.state.deck.filter((f) => f.rank !== 7);
    m.table.deckCount = m.state.deck.length;
    say(m, 1, pickSeat(3));
    expect(hand(m, 0)).toBe('KH');
  });

  it('takes the one closest to the top, by what is printed on it', () => {
    const m = fated(['tienTri', 'beLai', 'hackNao', 'hackNao']);
    m.table.seats[0]!.hand.find((c) => c.fate)!.bonus = 3;
    say(m, 1, pickSeat(3));
    expect(hand(m, 0)).toBe('KH 7D');
    expect(topOf(m, 5)).toBe('2H 8S 9S JS 7C');
  });

  it.each([
    ['gives it back with Tiên Tri', (m: Match) => { say(m, 0, skill('light')); say(m, 0, trade([cardId(m, 0, '7S')], [1])); }, 'KH 8S'],
    ['drops it for Tố Giác', (m: Match) => { m.table.seats[0]!.skill = 'batBai'; m.table.seats[0]!.uses = 3; say(m, 0, stand); say(m, 1, skill(cardId(m, 1, '5H'))); say(m, 0, pickCard(cardId(m, 0, '7S'))); }, 'KH'],
  ] as const)('is cleansed by going back into the deck: %s', (_, away, left) => {
    const m = fated(['tienTri', 'traHang', 'hackNao', 'hackNao']);
    m.takeOutput();
    away(m);
    expect(hand(m, 0)).toBe(left);
    expect(only(events(m), 'cardDrawn').filter((e) => e.reason === 'fate')).toEqual([]);
    expect(show(m.state.deck)).toContain('7S');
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
    ['chiemHuu', () => skill('court'), ['crushShown', 'handPeeked', 'handsTraded']],
    ['quyNhap', () => skill([1]), ['talismanSet']],
    ['xoaSo', (m: Match) => skill(cardId(m, 1, 'KH')), ['cardVoided']],
    ['bienHinh', () => skill([0]), ['fakeAdded']],
    ['suyLuan', () => skill([1]), ['accused', 'handPeeked']],
    ['tienTri', () => skill('light'), ['deckPeeked', 'deckTraded']],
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

  it.each([
    ['quyNhap', (): TableAnswer => ({ do: 'skill', choice: { kind: 'seats', seats: [1], times: 2 } }), 'talismanSet'],
    ['bienHinh', (m: Match): TableAnswer => skill(cardId(m, 1, 'KH')), 'cardTransformed'],
  ] as const)('cancels %s for two uses, and both are gone', (id, use, without) => {
    const m = watched(id);
    const before = uses(m, 0);
    say(m, 0, use(m));
    expect(cancel(m)).not.toContain(without);
    expect(uses(m, 0)).toBe(before - 2);
  });

  it('can do nothing about Án Tử, and is not even asked', () => {
    const m = watched('chemDau');
    say(m, 0, skill('raise'));
    expect(kinds(m)).toEqual(['skillUsed', 'scytheRaised']);
    expect(m.table.scythe).toBe(0);
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
    expect([uses(m, 2), hand(m, 2)]).toEqual([3, 'TD 4D']);
  });

  it('cancels a challenge before anybody has to answer it', () => {
    const m = rig({ hands: hands!, next: '2D 7S', skills: ['traHang', 'khoMau', 'batBai', 'traHang'], points: [5, 5, 5, 5] });
    say(m, 2, pickCard(cardId(m, 2, '2D')));
    say(m, 0, stand);
    say(m, 1, skill([0]));
    const seen = cancel(m);
    for (const t of ['duelAnswered', 'duelStarted', 'pointsMoved']) expect(seen).not.toContain(t);
    expect(uses(m, 1)).toBe(0);
    expect(m.asks).toMatchObject([{ seat: 1, kind: 'action' }]);
  });

  it('cancels a visit right before a battle, and the crush stays a secret until that is over', () => {
    const m = watched('chiemHuu', { hands: ['TS 7S', 'KH 6H', 'TD 4D', 'TC 9C'] });
    for (const s of [0, 1, 2]) say(m, s, stand);
    m.takeOutput();
    say(m, 3, battle(1));
    say(m, 0, pickMode('court'));
    const seen = cancel(m);
    expect(seen).not.toContain('handPeeked');
    expect(seen.indexOf('crushShown')).toBeGreaterThan(seen.indexOf('battleResolved'));
    expect(uses(m, 0)).toBe(1);
    expect(hand(m, 1)).toBe('KH 6H');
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

  it('is not asked about what is free, like saving a hand', () => {
    const m = rig({ hands: hands!, next: '2D', skills: ['quayXe', 'traHang', 'batBai', 'traHang'] });
    say(m, 2, pickCard(cardId(m, 2, '2D')));
    say(m, 0, skill('snapshot'));
    expect(kinds(m)).not.toContain('seatCuffed');
    expect(m.asks).toMatchObject([{ seat: 0, kind: 'action' }]);
  });
});
