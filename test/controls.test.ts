import { describe, expect, it } from 'vitest';
import {
  isLegal, randomChoice, viewOf, type Choice, type ChoiceSpec, type Match, type Seat, type SkillId, type Table, type TableAnswer, type TableAsk,
} from '../src/engine/index.ts';
import { Controls, type Panel } from '../src/client/game/controls.ts';
import { describe as logLine } from '../src/client/game/log.ts';
import type { Piece } from '../src/client/game/trade.ts';
import { vi } from '../src/client/i18n/vi.ts';
import { askFor, battle, cardId, erase, hand, hit, pass, pickCard, pickContract, pickMode, pickSeat, rig, say, skill, stand, swap, trade } from './helpers.ts';
import { dice, playMatch } from './simulate.ts';

const nameOf = (seat: Seat): string => ['An', 'Bình', 'Chi', 'Dung'][seat]!;
const BROKEN = /undefined|null|NaN|\[object|^\s*$/;

/** One player's buttons, and what they sent. */
function buttons(ask: TableAsk, table: Table) {
  const sent: TableAnswer[] = [];
  const controls = new Controls(() => {}, (_, answer) => sent.push(answer));
  controls.ask(ask, table, nameOf);
  const panel = (): Panel => controls.panel!;
  const press = (id: string): void => panel().buttons.find((b) => b.id === id)!.press();
  const open = (): string[] => panel().buttons.filter((b) => b.blocked === undefined).map((b) => b.id);
  return { controls, sent, panel, press, open };
}
const at = (m: Match, seat: Seat) => buttons(askFor(m, seat) as TableAsk, viewOf(m.state, seat));

/** Taps a choice together on the table and confirms it, the way fingers do. */
function make({ controls, press, panel }: ReturnType<typeof buttons>, choice: Choice): void {
  if (choice.kind === 'mode') {
    if (!panel().buttons.some((b) => b.id === `play-${choice.mode}`)) return press(choice.mode);
    press(`play-${choice.mode}`);
  }
  if (choice.kind === 'exchange') {
    const { give, take, top, bottom } = choice;
    const touch = (piece: Piece): void => ('card' in piece ? controls.tapCard(piece.card) : controls.tapPeeked(piece.index));
    const lyingAt = (place: number): Piece => (take.includes(place) ? { card: give[take.indexOf(place)]! } : { index: place });
    give.forEach((card, i) => (controls.tapCard(card), controls.tapPeeked(take[i]!)));
    const below = controls.swaps!.slots.findIndex((s) => s.zone === 'bottom');
    bottom.forEach((place, i) => (touch(lyingAt(place)), controls.tapSlot(below + i)));
    top.forEach((place, i) => {
      const there = controls.swaps!.slots.filter((s) => s.zone === 'top' && s.holds)[i]!.holds!;
      if (JSON.stringify(there) !== JSON.stringify(lyingAt(place))) touch(lyingAt(place)), touch(there);
    });
  }
  if (choice.kind === 'swap') choice.give.forEach((card, i) => (controls.tapCard(card), controls.tapCard(choice.take[i]!)));
  if (choice.kind === 'tags') for (const which of ['plus', 'minus'] as const) if (choice[which] !== null) press(`${which}-${choice[which]}`);
  if ((choice.kind === 'card' || choice.kind === 'contract') && !controls.cards.includes(choice.card)) controls.tapCard(choice.card);
  if (choice.kind === 'contract') return press(choice.plus ? 'plus' : 'minus');
  if (choice.kind === 'seats') {
    for (const seat of [...controls.seats]) if (!choice.seats.includes(seat)) controls.tapSeat(seat);
    for (const seat of choice.seats) if (!controls.seats.includes(seat)) controls.tapSeat(seat);
    if (choice.times) return press(`confirm-${choice.times}`);
  }
  press(panel().buttons.some((b) => b.id === 'confirm') ? 'confirm' : 'pass');
}

/** Two choices that come to the same thing look the same here: it does not matter whom somebody names first, or which pair of cards. */
function meaning(choice: Choice) {
  if (choice.kind === 'seats') return { ...choice, seats: choice.seats.toSorted() };
  if (choice.kind === 'swap') return choice.give.map((card, i) => `${card} for ${choice.take[i]}`).sort();
  if (choice.kind !== 'exchange') return choice;
  const { give, take, top, bottom } = choice;
  const lying = (places: number[]) => places.map((place) => (take.includes(place) ? { card: give[take.indexOf(place)] } : { place }));
  return { take, top: lying(top), bottom: lying(bottom) };
}

it('in whole matches, every question has words and every choice can be made by tapping', () => {
  const random = dice(77);
  const met = new Set<string>();
  for (let seed = 100; seed < 150; seed++) {
    for (const { match, output } of playMatch(seed, { wild: 0.7 })) {
      for (const { event } of output) {
        const line = logLine(event, nameOf);
        if (line) expect(line.text).not.toMatch(BROKEN);
      }
      for (const ask of match.asks) {
        if (ask.kind === 'game') continue; // played with other controls, see race.test.ts
        const table = viewOf(match.state, ask.seat);
        const words = ({ panel }: ReturnType<typeof buttons>): void => {
          expect(panel().hint).not.toMatch(BROKEN);
          for (const b of panel().buttons) expect(b.label).not.toMatch(BROKEN);
        };
        const mine = buttons(ask, table);
        words(mine);
        let spec: ChoiceSpec | null = null;
        if (ask.kind === 'action') {
          if (!('choices' in ask.skill)) continue;
          spec = ask.skill.choices;
          mine.press('skill');
          words(mine);
          met.add(`turn ${table.seats[ask.seat]!.skill}`);
        } else if (ask.kind === 'draft') {
          for (const id of [`pick-${ask.options[1]}`, 'confirm']) mine.press(id);
          expect(mine.sent).toEqual([{ do: 'draft', skill: ask.options[1] }]);
        } else if (ask.kind !== 'look') {
          spec = ask.choices;
          met.add(ask.kind === 'pick' ? ask.step : `react ${ask.skill}`);
        }
        const choice = spec && randomChoice(spec, random);
        const answer: TableAnswer | null = choice && { do: ask.kind === 'action' ? 'skill' : 'pick', choice };
        if (!answer || !isLegal(ask, answer)) continue; // somebody in disguise has nothing to choose
        make(mine, choice!);
        expect(mine.sent).toHaveLength(1);
        const [sent] = mine.sent as [TableAnswer];
        if (choice!.kind === 'exchange' && choice!.give.length + choice!.bottom.length === 0 && choice!.top.every((place, i) => place === i)) {
          expect(sent).toEqual(pass); // everything stays as it is
          continue;
        }
        expect(isLegal(ask, sent)).toBe(true);
        expect({ ...sent, choice: meaning((sent as { choice: Choice }).choice) }).toEqual({ ...answer, choice: meaning(choice!) });
      }
    }
  }
  expect([...met].sort()).toEqual([
    'borrow', 'claim', 'crush', 'drop', 'duel', 'erase', 'exchange', 'give', 'guess', 'lend', 'place', 'pool', 'puppet', 'rage',
    'react batBai', 'react beLai', 'react chiemHuu', 'react latKeo', 'react quayXe', 'react quyNhap', 'react tienTri', 'reveal', 'stake', 'stick', 'swap', 'tags', 'take', 'toss',
    'turn anhEm', 'turn bienHinh', 'turn chemDau', 'turn chiemHuu', 'turn choVay', 'turn daoLua', 'turn gatGio', 'turn hackNao', 'turn khoMau',
    'turn latKeo', 'turn liDon', 'turn quayXe', 'turn quyNhap', 'turn suyLuan', 'turn tienTri', 'turn traHang', 'turn xoaSo',
  ]);
});

describe('a contract of Giao Kèo', () => {
  const signed = (shown: [string, string][]) => {
    const m = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC KC'], skills: ['hackNao', 'traHang', 'traHang', 'traHang'] });
    for (const pair of shown) {
      say(m, 0, skill([1, 3]));
      say(m, 1, pickCard(cardId(m, 1, pair[0]))), say(m, 3, pickCard(cardId(m, 3, pair[1])));
    }
    return { m, mine: at(m, 0), card: cardId(m, 2, '4D') };
  };

  it('has its own button, and the turn says that there is one left', () => {
    const { mine } = signed([['3H', 'TC'], ['KH', 'TC']]);
    expect(mine.panel().hint).toBe(vi.hints.contracts([7, 3]));
    expect(mine.panel().buttons.map((b) => b.id)).toEqual(['contract-0', 'contract-1', 'skill', 'hit', 'stand']);
    expect(mine.panel().buttons.map((b) => b.label).slice(0, 2)).toEqual(['DÁN 7 NÚT', 'DÁN 3 NÚT']);
  });

  it('wants a card first, and then a sign. Tapping the card again does not decide that', () => {
    for (const plus of [true, false]) {
      const { mine, card } = signed([['3H', 'TC'], ['KH', 'TC']]);
      mine.press('contract-1');
      expect(mine.panel().hint).toBe(vi.hints.stick(3));
      expect(mine.open()).toEqual(['cancel']);
      mine.controls.tapCard(card);
      expect(mine.open()).toEqual(['plus', 'minus', 'cancel']);
      mine.controls.tapCard(card), mine.controls.tapCard(card);
      expect(mine.sent).toEqual([]);
      if (mine.controls.cards.length === 0) mine.controls.tapCard(card);
      mine.press(plus ? 'plus' : 'minus');
      expect(mine.sent).toEqual([{ do: 'stick', contract: 1, card, plus }]);
    }
  });

  it('can be put off, and has one button only if it is worth nothing', () => {
    const { mine, card } = signed([['KH', 'KC']]);
    mine.press('contract-0');
    mine.controls.tapCard(card);
    expect(mine.open()).toEqual(['plus', 'cancel']);
    mine.press('cancel');
    expect(mine.panel().buttons[0]!.id).toBe('contract-0');
    expect(mine.controls.cards).toEqual([]);
  });
});

it('asks whoever used Quỷ Nhập where the contract of somebody else goes, with a button for either sign and one to do without', () => {
  for (const sign of ['plus', 'minus', 'pass']) {
    const m = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC KC'], skills: ['quyNhap', 'hackNao', 'traHang', 'traHang'] });
    say(m, 0, skill([1])), say(m, 0, stand), say(m, 0, pickMode('skill')), say(m, 0, pickSeat(2, 3));
    say(m, 2, pickCard(cardId(m, 2, '4D'))), say(m, 3, pickCard(cardId(m, 3, 'KC')));
    const mine = at(m, 0);
    expect(mine.panel().hint).toBe(vi.hints.stickFor('Bình', 9));
    expect(mine.open()).toEqual(['pass']);
    mine.controls.tapCard(cardId(m, 2, 'TD'));
    expect(mine.open()).toEqual(['plus', 'minus', 'pass']);
    mine.controls.tapCard(cardId(m, 2, 'TD')); // once more does not decide for a sign
    expect(mine.sent).toEqual([]);
    mine.press(sign);
    expect(mine.sent).toEqual([sign === 'pass' ? pass : pickContract(cardId(m, 2, 'TD'), sign === 'plus')]);
  }
});

it('lays every card open for whoever is erasing one, but not for somebody who chooses for them', () => {
  const m = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC KC'], skills: ['xoaSo', 'traHang', 'traHang', 'traHang'] });
  expect(at(m, 0).controls.sees).toBe(false);
  say(m, 0, skill('erase'));
  const mine = at(m, 0);
  expect([mine.controls.sees, mine.open()]).toEqual([true, ['pass']]);
  const driven = rig({ hands: ['TS 8S', 'KH 3H', 'TD 4D', 'TC KC'], skills: ['quyNhap', 'xoaSo', 'traHang', 'traHang'] });
  say(driven, 0, skill([1])), say(driven, 0, stand), say(driven, 0, pickMode('skill'));
  if (driven.asks[0]!.kind === 'pick' && driven.asks[0]!.step === 'puppet') say(driven, 0, pickMode('erase'));
  expect(askFor(driven, 0)).toMatchObject({ step: 'erase', puppet: 1 });
  expect(at(driven, 0).controls.sees).toBe(false);
});

const rest: [SkillId, SkillId, SkillId] = ['hackNao', 'traHang', 'gatGio'];
const hands: [string, string, string, string] = ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'];

describe('Lừa Đảo', () => {
  it('says why nobody can hit with eleven cards', () => {
    const m = rig({ hands: ['TS 9S', '2H 3H', '2D 3D', '2C 3C'] });
    for (let i = 0; i < 9; i++) say(m, 0, hit);
    expect(at(m, 0).panel().buttons.find((b) => b.id === 'hit')!.blocked).toBe(vi.hints.handFull);
  });

  it('takes one player or more, up to the uses that are left', () => {
    const mine = at(rig({ hands, skills: ['daoLua', ...rest] }), 0);
    mine.press('skill');
    expect(mine.panel().hint).toBe('Rủ ai góp vốn? Tối đa 3 người.');
    expect(mine.open()).toEqual(['cancel']);
    mine.controls.tapSeat(2);
    expect(mine.open()).toEqual(['confirm', 'cancel']);
    mine.controls.tapSeat(1);
    mine.controls.tapSeat(2); // changed their mind
    mine.controls.tapSeat(0); // not themselves
    mine.press('confirm');
    expect(mine.sent).toEqual([skill([1])]);
  });
});

describe('swapping with the deck', () => {
  /** Tiên Tri is choosing. `a` and `b` are the cards in the hand, and the deck has 0, 1 and 2. */
  const start = () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next: '2S 3S 4S', skills: ['tienTri', ...rest] });
    say(m, 0, skill('light'));
    const mine = at(m, 0);
    const [a, b] = [cardId(m, 0, 'TS'), cardId(m, 0, '8S')];
    const nameOfPiece = (piece: Piece | null): string => (!piece ? '_' : 'index' in piece ? `${piece.index}` : piece.card === a ? 'a' : 'b');
    /** The hand, the top of the deck and the bottom of it. */
    const rows = () => (['hand', 'top', 'bottom'] as const).map((zone) => mine.controls.swaps!.slots.filter((s) => s.zone === zone).map((s) => nameOfPiece(s.holds)).join('')).join(' ');
    return { ...mine, m, a, b, rows };
  };

  it('takes one tap on each side, in any order, and swaps at once', () => {
    const { controls, a, b, rows } = start();
    controls.tapCard(a);
    expect([rows(), controls.cards, controls.swaps!.picked]).toEqual(['ab 012 ___', [a], 0]);
    controls.tapPeeked(2);
    expect([rows(), controls.cards, controls.swaps!.picked]).toEqual(['2b 01a ___', [], null]);
    controls.tapPeeked(0);
    expect([controls.cards, controls.swaps!.picked]).toEqual([[], 2]);
    controls.tapCard(b);
    expect(rows()).toBe('20 b1a ___');
  });

  it('lets go of a card that is tapped twice, and takes another one of the same side instead', () => {
    const { controls, a, b, rows } = start();
    controls.tapCard(a);
    controls.tapCard(a);
    expect([controls.cards, controls.swaps!.picked]).toEqual([[], null]);
    controls.tapCard(a);
    controls.tapCard(b);
    controls.tapPeeked(1);
    expect(rows()).toBe('a1 0b2 ___');
  });

  it('counts a swapped card as lying where it is now', () => {
    const { controls, a, b, rows, press, sent } = start();
    controls.tapCard(a);
    controls.tapPeeked(2);
    // The 4 is in the hand, and the ten in the row.
    controls.tapPeeked(2);
    expect(controls.swaps!.picked).toBe(0);
    controls.tapPeeked(0);
    expect(rows()).toBe('0b 21a ___'); // the 2 for the 4, which takes its place
    controls.tapCard(a);
    controls.tapCard(b);
    expect(rows()).toBe('0a 21b ___'); // the ten comes back for the 8
    press('confirm');
    expect(sent).toEqual([{ do: 'pick', choice: { kind: 'exchange', give: [b], take: [0], top: [2, 1, 0], bottom: [] } }]);
  });

  it('sends a card down to the bottom and lets it come back up, and swaps nothing with an empty place', () => {
    const { controls, a, rows, press, sent } = start();
    const [top, bottom] = [2, 5];
    controls.tapPeeked(1);
    controls.tapSlot(bottom);
    expect(rows()).toBe('ab 0_2 1__');
    controls.tapCard(a);
    controls.tapSlot(bottom + 1);
    expect([rows(), controls.cards]).toEqual(['ab 0_2 1__', [a]]); // the ten is still waiting for a card to come for it
    controls.tapPeeked(1);
    expect(rows()).toBe('1b 0_2 a__');
    controls.tapSlot(top + 1);
    controls.tapPeeked(0);
    expect(rows()).toBe('1b _02 a__');
    press('confirm');
    expect(sent).toEqual([trade([a], [1], [1])]);
  });

  it('leaves everything as it is with one button, and says it is done with the same one once something has been swapped', () => {
    const { controls, panel, open, press, sent, a, b, rows } = start();
    expect(panel().buttons.map((x) => x.label)).toEqual(['GIỮ NGUYÊN BÀI', 'VỀ BAN ĐẦU']);
    expect(open()).toEqual(['pass']);
    controls.tapCard(a);
    controls.tapPeeked(1);
    expect(panel().buttons.map((x) => x.label)).toEqual(['XONG', 'VỀ BAN ĐẦU']);
    controls.tapCard(b);
    controls.tapPeeked(2);
    press('undo');
    expect([rows(), open(), sent]).toEqual(['ab 012 ___', ['pass'], []]);
    controls.tapCard(b);
    press('undo'); // lets go of a card as well
    expect([controls.cards, controls.swaps!.picked, open()]).toEqual([[], null, ['pass']]);
    controls.tapPeeked(2);
    controls.tapSlot(5);
    expect(panel().buttons.map((x) => x.label)).toEqual(['XONG', 'VỀ BAN ĐẦU']); // it is enough to put one somewhere else
    press('undo');
    controls.tapCard(b);
    controls.tapPeeked(0);
    press('confirm');
    expect(sent).toEqual([trade([b], [0])]);
  });

  it('passes with the first button as long as nothing has changed', () => {
    const { press, sent, controls } = start();
    press('pass');
    expect([sent, controls.swaps, controls.panel]).toEqual([[pass], null, null]);
  });

  it('sends what has been swapped when the time is up, and nothing if nothing has', () => {
    for (const moved of ['a card of the hand', 'a card of the deck', 'nothing'] as const) {
      const { controls, m, sent, a } = start();
      const { id } = askFor(m, 0);
      if (moved === 'a card of the hand') controls.tapCard(a), controls.tapPeeked(1);
      if (moved === 'a card of the deck') controls.tapPeeked(1), controls.tapSlot(5);
      controls.tapPeeked(0); // has been touched, and not been put anywhere
      controls.timeUp(id + 1); // that was about something else
      expect(sent).toEqual([]);
      controls.timeUp(id);
      expect(sent).toEqual({ 'a card of the hand': [trade([a], [1])], 'a card of the deck': [trade([], [], [1])], nothing: [] }[moved]);
      controls.timeUp(id);
      expect(sent.length).toBe(moved === 'nothing' ? 0 : 1);
    }
  });
});

describe('swapping with the crush', () => {
  /** An is in love with Bình, and looks at his cards. */
  const start = (crush: Seat = 1) => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], next: '2S 3S', skills: ['chiemHuu', ...rest] });
    say(m, 0, pickSeat(crush));
    return m;
  };
  const courting = () => {
    const m = start();
    say(m, 0, skill('court'));
    return { ...at(m, 0), m, a: cardId(m, 0, 'TS'), b: cardId(m, 0, '8S'), c: cardId(m, 1, '5H'), d: cardId(m, 1, '6H') };
  };

  it('asks for a crush who does not host, and then has one button to look at their cards', () => {
    const m = rig({ hands, skills: ['chiemHuu', ...rest] });
    const first = at(m, 0);
    expect(first.panel()).toMatchObject({ hint: vi.hints.crush });
    first.controls.tapSeat(3); // the host
    expect(first.controls.seats).toEqual([]);
    first.controls.tapSeat(1);
    first.press('confirm');
    expect(first.sent).toEqual([pickSeat(1)]);
    say(m, 0, pickSeat(1));
    const mine = at(m, 0);
    mine.press('skill');
    expect([mine.panel().hint, mine.open()]).toEqual([vi.skills.chiemHuu.ask(), ['court', 'cancel']]);
    mine.press('court');
    expect(mine.sent).toEqual([skill('court')]);
  });

  it('takes a card of each hand, in any order, and says how many have changed places', () => {
    const { controls, panel, press, sent, a, b, c, d } = courting();
    expect(panel().hint).toBe(vi.hints.swap('Bình'));
    expect(controls.swaps).toMatchObject({ seat: 0, other: 1, open: true });
    const label = () => panel().buttons[0]!.label;
    expect([label(), panel().buttons.map((x) => x.id)]).toEqual([vi.buttons.swapped(0), ['pass', 'undo']]);
    controls.tapCard(a);
    controls.tapCard(b); // the other one, then
    controls.tapCard(c);
    expect(label()).toBe(vi.buttons.swapped(1));
    controls.tapCard(d);
    controls.tapCard(a);
    expect(label()).toBe(vi.buttons.swapped(2));
    press('confirm');
    expect(sent).toEqual([swap([a, b], [d, c])]);
    expect(controls.traded).toMatchObject({ seat: 0, other: 1, picked: null, open: false });
  });

  it('is no swap any more once the cards are back, and can be undone', () => {
    const { controls, open, press, sent, a, b, c, d } = courting();
    for (const card of [a, c, b, d, a, b]) controls.tapCard(card);
    for (const card of [a, d, b, c]) controls.tapCard(card);
    expect(open()).toEqual(['pass', 'undo']); // everybody has their own two again, the other way round
    press('undo');
    expect(open()).toEqual(['pass']);
    controls.tapCard(a);
    controls.tapCard(c);
    press('undo');
    expect(controls.swaps!.slots.map((s) => s.holds)).toEqual([a, b, c, d].map((card) => ({ card })));
    press('pass');
    expect(sent).toEqual([pass]);
  });

  it('sends what has been swapped when the time is up, and nothing if nothing has', () => {
    for (const swapped of [true, false]) {
      const { controls, m, sent, a, b, c } = courting();
      if (swapped) for (const card of [a, c]) controls.tapCard(card);
      controls.tapCard(b);
      controls.timeUp(askFor(m, 0).id);
      expect(sent).toEqual(swapped ? [swap([a], [c])] : []);
    }
  });

  it('asks once more right before the first battle of the crush', () => {
    const m = start();
    for (const seat of [0, 1, 2]) say(m, seat, stand);
    say(m, 3, battle(1));
    const mine = at(m, 0);
    expect([mine.panel().hint, mine.open()]).toEqual([vi.hints.court('Bình'), ['court', 'pass']]);
    mine.press('court');
    expect(mine.sent).toEqual([pickMode('court')]);
  });

  it('can be done by whoever possesses them, without seeing any card', () => {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 8D', 'TC 9C'], skills: ['quyNhap', 'chiemHuu', 'traHang', 'hackNao'] });
    say(m, 1, pickSeat(2));
    say(m, 0, skill([1]));
    say(m, 0, stand);
    say(m, 0, pickMode('skill'));
    const mine = at(m, 0);
    expect(mine.panel().hint).toBe(vi.hints.swapBlind('Bình', 'Chi'));
    expect(mine.controls.swaps).toMatchObject({ seat: 1, other: 2 });
    expect(viewOf(m.state, 0).seats.slice(1, 3).flatMap((s) => s.hand.map((c) => c.face))).toEqual([null, null, null, null]);
    for (const card of [cardId(m, 1, '5H'), cardId(m, 2, 'TD')]) mine.controls.tapCard(card);
    mine.press('confirm');
    say(m, 0, mine.sent[0]!);
    expect([hand(m, 1), hand(m, 2)]).toEqual(['TD 6H', '5H 8D']);
  });
});

describe('talismans', () => {
  const haunt = (seat: Seat, times?: number): TableAnswer => ({ do: 'skill', choice: { kind: 'seats', seats: [seat], ...(times && { times }) } });
  const labels = ({ panel }: ReturnType<typeof buttons>) => panel().buttons.map((b) => [b.id, b.label, b.key]);

  it('have a button for one and another one for two', () => {
    for (const times of [1, 2]) {
      const mine = at(rig({ hands, skills: ['quyNhap', ...rest] }), 0);
      mine.press('skill');
      expect(labels(mine).slice(0, 2)).toEqual([['confirm', vi.buttons.haunt(1), 'Enter'], ['confirm-2', vi.buttons.haunt(2), '2']]);
      expect(mine.open()).toEqual(['cancel']);
      mine.press('confirm-2'); // on nobody
      mine.controls.tapSeat(2);
      expect(mine.open()).toEqual(['confirm', 'confirm-2', 'cancel']);
      mine.press(times === 1 ? 'confirm' : 'confirm-2');
      expect(mine.sent).toEqual([times === 1 ? haunt(2) : haunt(2, 2)]);
    }
  });

  it('come one at a time when there is only one use left', () => {
    const m = rig({ hands, skills: ['quyNhap', ...rest] });
    m.table.seats[0]!.uses = 1;
    say(m, 0, hit);
    const mine = at(m, 0);
    mine.press('skill');
    mine.controls.tapSeat(1);
    expect(mine.open()).toEqual(['confirm', 'cancel']);
    mine.press('confirm');
    expect(mine.sent).toEqual([haunt(1)]);
    expect(m.submit(askFor(m, 0).id, haunt(1, 2))).toBe(false);
  });

  it('can go on somebody right before their turn, with their name in the question and nobody else to choose', () => {
    const m = rig({ hands, skills: ['hackNao', 'quyNhap', 'traHang', 'gatGio'] });
    const mine = at(m, 1);
    expect(mine.panel().hint).toBe(vi.hints.talisman('An'));
    expect(mine.open()).toEqual(['confirm', 'confirm-2', 'pass']);
    mine.controls.tapSeat(2);
    mine.press('confirm-2');
    expect(mine.sent).toEqual([{ do: 'pick', choice: { kind: 'seats', seats: [0], times: 2 } }]);
    say(m, 1, mine.sent[0]!);
    expect(m.table.seats[0]!.talisman).toEqual({ by: 1, count: 2 });
    expect(at(m, 1).panel().hint).toBe(vi.hints.possess('An')); // and the first one is at work already
  });
});

describe('a question that takes a player or a card', () => {
  const start = (uses = 2) => {
    const m = rig({ hands, skills: ['bienHinh', ...rest] });
    m.table.seats[0]!.uses = uses;
    say(m, 0, hit);
    const mine = at(m, 0);
    mine.press('skill');
    return { ...mine, m };
  };
  const label = ({ panel }: Pick<ReturnType<typeof buttons>, 'panel'>) => panel().buttons[0]!.label;

  it('lets go of the one when the other is tapped, and says what would happen', () => {
    const mine = start();
    const card = cardId(mine.m, 2, 'TD');
    expect([mine.panel().hint, mine.open()]).toEqual([vi.hints.transform, ['cancel']]);
    expect(mine.controls.tapSeat(1)).toBe(true);
    expect([mine.controls.seats, mine.controls.cards, label(mine)]).toEqual([[1], [], vi.buttons.gift]);
    mine.controls.tapCard(card);
    expect([mine.controls.seats, mine.controls.cards, label(mine)]).toEqual([[], [card], vi.buttons.transform]);
    mine.controls.tapSeat(0);
    expect([mine.controls.seats, mine.controls.cards]).toEqual([[0], []]);
    mine.press('confirm');
    expect(mine.sent).toEqual([skill([0])]);
  });

  it('is answered by a second tap on the same one', () => {
    const [giver, changer] = [start(), start()];
    giver.controls.tapSeat(2);
    giver.controls.tapSeat(2);
    expect(giver.sent).toEqual([skill([2])]);
    const card = cardId(changer.m, 0, 'TS');
    changer.controls.tapCard(card);
    changer.controls.tapCard(card);
    expect(changer.sent).toEqual([skill(card)]);
  });

  it('is only about players when a card would cost too much', () => {
    const mine = start(1);
    expect(mine.panel().hint).toBe(vi.skills.bienHinh.ask());
    mine.controls.tapCard(cardId(mine.m, 2, 'TD'));
    expect([mine.controls.cards, mine.open()]).toEqual([[], ['cancel']]);
    mine.controls.tapSeat(2);
    expect(mine.open()).toEqual(['confirm', 'cancel']);
  });
});

describe('Giấu Bài', () => {
  it('takes a card of anybody else as well, as long as there are two uses, and then asks where it goes', () => {
    const m = rig({ hands, skills: ['gatGio', 'hackNao', 'traHang', 'traHang'] });
    const mine = at(m, 0);
    mine.press('skill');
    expect(mine.panel().hint).toBe(vi.hints.stash);
    mine.controls.tapCard(cardId(m, 1, '5H'));
    mine.press('confirm');
    expect(mine.sent).toEqual([skill(cardId(m, 1, '5H'))]);
    say(m, 0, mine.sent[0]!);
    const then = at(m, 0);
    expect(then.panel().hint).toBe(vi.hints.place);
    expect(then.panel().buttons.map((b) => [b.id, b.label])).toEqual([['top', vi.modes.top], ['bottom', vi.modes.bottom]]);
    then.press('bottom');
    expect(then.sent).toEqual([pickMode('bottom')]);
    say(m, 0, pickMode('bottom'));
    const last = at(m, 0);
    last.press('skill');
    expect(last.panel().hint).toBe(vi.skills.gatGio.ask()); // one use left, so only their own cards
    last.controls.tapCard(cardId(m, 2, 'TD'));
    expect(last.open()).toEqual(['cancel']);
  });
});

it('does not blame Lừa Đảo for a card that Xoá Sổ keeps out of its pool', () => {
  const m = rig({ hands, skills: ['xoaSo', 'daoLua', 'traHang', 'traHang'] });
  erase(m, 0, cardId(m, 2, 'TD'));
  say(m, 0, stand);
  say(m, 1, skill([2]));
  expect(askFor(m, 2)).toMatchObject({ step: 'pool', choices: { cards: m.table.seats[2]!.hand.filter((c) => !c.zero).map((c) => c.id) } });
  expect(at(m, 2).panel().hint).toBe(vi.hints.pool('Bình'));
});

it('does not let somebody put in the card that Lừa Đảo has just given them, and says so', () => {
  const m = rig({ hands, skills: ['daoLua', ...rest] });
  const invite = (): void => {
    say(m, 0, skill([1]));
    say(m, 0, pickCard(m.table.seats[0]!.hand[0]!.id));
  };
  invite();
  expect(at(m, 1).panel().hint).toBe(vi.hints.pool('An'));
  say(m, 1, pickCard(cardId(m, 1, '5H')));
  say(m, 0, pickCard(m.table.pool!.cards[0]!.id));
  invite();
  const [fresh, pooled] = m.table.seats[1]!.hand;
  expect([fresh!.pooled, pooled!.pooled]).toEqual([undefined, true]);
  const mine = at(m, 1);
  expect(mine.panel().hint).toBe(vi.hints.pool('An', true));
  mine.controls.tapCard(pooled!.id);
  expect(mine.controls.cards).toEqual([fresh!.id]); // the only one there is to choose
  mine.press('confirm');
  expect(mine.sent).toEqual([pickCard(fresh!.id)]);
});

describe('somebody in disguise', () => {
  const dressed = (disguise: SkillId, next = '7S KS'): Match => rig({ hands, next, skills: ['liDon', ...rest], disguise, stopAtLook: true });

  it.each(['latKeo', 'beLai'] as const)('as %s gets buttons that do nothing, and can only pass', (disguise) => {
    const m = dressed(disguise);
    if (disguise === 'beLai') say(m, 0, pass);
    say(m, 0, stand);
    say(m, 1, hit);
    const mine = at(m, 0);
    expect(mine.panel()).toMatchObject({ hint: vi.disguise.react(vi.skills[disguise].name), canMute: true });
    expect(mine.panel().buttons.map((b) => [b.id, b.blocked])).toEqual([['confirm', vi.disguise.blocked], ['pass', undefined]]);
    mine.press('confirm');
    mine.controls.tapCard(cardId(m, 0, 'TS'));
    for (const seat of [1, 2, 3]) mine.controls.tapSeat(seat);
    mine.press('confirm');
    expect(mine.sent).toEqual([]);
    mine.press('pass');
    expect(mine.sent).toEqual([pass]);
  });

  it('as Vùng Ký Ức can press save, but the rewind next to it is dead', () => {
    const m = dressed('quayXe');
    const mine = at(m, 0);
    expect(mine.panel().buttons[0]).toMatchObject({ id: 'skill', skill: 'quayXe', uses: 3 });
    mine.press('skill');
    expect(mine.panel().hint).toBe(vi.disguise.save);
    expect(mine.open()).toEqual(['snapshot', 'cancel']);
    mine.press('rewind');
    expect(mine.sent).toEqual([]);
    mine.press('snapshot');
    expect(mine.sent).toEqual([skill('snapshot')]);
  });

  it('as Chí Mạng is told that there is nothing to see', () => {
    const mine = at(dressed('beLai'), 0);
    expect(mine.panel().hint).toBe(vi.disguise.look);
    expect(mine.open()).toEqual(['pass']);
  });

  it('sees the real skill on the button otherwise, which goes off by itself', () => {
    const [button] = at(dressed('latKeo'), 0).panel().buttons;
    expect(button).toMatchObject({ skill: 'liDon', uses: 1, blocked: vi.blocked.automatic });
  });
});
