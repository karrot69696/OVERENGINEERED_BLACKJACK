import { describe, expect, it } from 'vitest';
import {
  isLegal, randomChoice, viewOf, type Choice, type ChoiceSpec, type Match, type Seat, type SkillId, type Table, type TableAnswer, type TableAsk,
} from '../src/engine/index.ts';
import { Controls, type Panel } from '../src/client/game/controls.ts';
import { describe as logLine } from '../src/client/game/log.ts';
import { vi } from '../src/client/i18n/vi.ts';
import { askFor, cardId, hit, pass, rig, say, skill, stand, trade } from './helpers.ts';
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
    choice.give.forEach((card, i) => {
      controls.tapCard(card);
      controls.tapPeeked(choice.take[i]!);
    });
  }
  if (choice.kind === 'tags') for (const which of ['plus', 'minus'] as const) if (choice[which] !== null) press(`${which}-${choice[which]}`);
  if (choice.kind === 'card' && !controls.cards.includes(choice.card)) controls.tapCard(choice.card);
  if (choice.kind === 'seats') {
    for (const seat of [...controls.seats]) if (!choice.seats.includes(seat)) controls.tapSeat(seat);
    for (const seat of choice.seats) if (!controls.seats.includes(seat)) controls.tapSeat(seat);
  }
  press('confirm');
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
        const [sent] = mine.sent as [Extract<TableAnswer, { choice: Choice }>];
        if (sent.choice.kind === 'seats') sent.choice.seats.sort();
        if (choice!.kind === 'seats') choice!.seats.sort();
        expect(sent).toEqual(answer);
      }
    }
  }
  expect([...met].sort()).toEqual([
    'boost', 'borrow', 'claim', 'crush', 'drop', 'duel', 'exchange', 'expose', 'give', 'guess', 'lend', 'pool', 'puppet', 'rage',
    'react batBai', 'react beLai', 'react latKeo', 'react quayXe', 'react quyNhap', 'react tienTri', 'reveal', 'stake', 'tags', 'take', 'toss', 'trade',
    'turn anhEm', 'turn bienHinh', 'turn chemDau', 'turn chiemHuu', 'turn choVay', 'turn daoLua', 'turn gatGio', 'turn hackNao', 'turn khoMau',
    'turn latKeo', 'turn liDon', 'turn quayXe', 'turn quyNhap', 'turn suyLuan', 'turn tienTri', 'turn traHang', 'turn xoaSo',
  ]);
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
    const pairs = () => mine.controls.swaps!.pairs.map(({ card, index }) => `${card === cardId(m, 0, 'TS') ? 'a' : 'b'}${index}`).join(' ');
    return { ...mine, m, a: cardId(m, 0, 'TS'), b: cardId(m, 0, '8S'), pairs };
  };

  it('takes one tap on each side, in any order, and swaps at once', () => {
    const { controls, a, b, pairs } = start();
    controls.tapCard(a);
    expect([pairs(), controls.cards, controls.swaps!.picked]).toEqual(['', [a], null]);
    controls.tapPeeked(2);
    expect([pairs(), controls.cards, controls.swaps!.picked]).toEqual(['a2', [], null]);
    controls.tapPeeked(0);
    expect(controls.swaps!.picked).toBe(0);
    controls.tapCard(b);
    expect(pairs()).toBe('a2 b0');
  });

  it('lets go of a card that is tapped twice, and takes another one of the same side instead', () => {
    const { controls, a, b, pairs } = start();
    controls.tapCard(a);
    controls.tapCard(a);
    expect(controls.cards).toEqual([]);
    controls.tapCard(a);
    controls.tapCard(b);
    controls.tapPeeked(1);
    expect(pairs()).toBe('b1');
  });

  it('counts a swapped card as lying where it is now', () => {
    const { controls, a, b, pairs } = start();
    controls.tapCard(a);
    controls.tapPeeked(2);
    // The 4 is in the hand, and the ten in the row.
    controls.tapPeeked(2);
    expect(controls.swaps!.picked).toBe(2);
    controls.tapPeeked(0);
    expect(pairs()).toBe('a0'); // the 2 for the 4, which goes home
    controls.tapCard(a);
    controls.tapCard(b);
    expect(pairs()).toBe('b0'); // the ten comes back for the 8
    controls.tapCard(b);
    controls.tapPeeked(0);
    expect(pairs()).toBe(''); // and the same two again is how it was
  });

  it('leaves everything as it is with one button, and says it is done with the same one once something has been swapped', () => {
    const { controls, panel, open, press, sent, a, b, pairs } = start();
    expect(panel().buttons.map((x) => x.label)).toEqual(['GIỮ NGUYÊN BÀI', 'VỀ BAN ĐẦU']);
    expect(open()).toEqual(['pass']);
    controls.tapCard(a);
    controls.tapPeeked(1);
    expect(panel().buttons.map((x) => x.label)).toEqual(['XONG', 'VỀ BAN ĐẦU']);
    controls.tapCard(b);
    controls.tapPeeked(2);
    press('undo');
    expect([pairs(), open(), sent]).toEqual(['', ['pass'], []]);
    controls.tapCard(b);
    press('undo'); // lets go of a card as well
    expect(controls.cards).toEqual([]);
    controls.tapCard(b);
    controls.tapPeeked(0);
    press('confirm');
    expect(sent).toEqual([trade([b], [0])]);
  });

  it('sends what has been swapped when the time is up, and nothing if nothing has', () => {
    for (const swapped of [true, false]) {
      const { controls, m, sent, a } = start();
      const { id } = askFor(m, 0);
      if (swapped) controls.tapCard(a), controls.tapPeeked(1);
      controls.timeUp(id + 1); // that was about something else
      expect(sent).toEqual([]);
      controls.timeUp(id);
      expect(sent).toEqual(swapped ? [trade([a], [1])] : []);
    }
  });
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
