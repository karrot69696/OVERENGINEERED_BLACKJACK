import { describe, expect, it } from 'vitest';
import { botAnswer, foreseen, MINIGAME_IDS, SKILL_IDS, type SkillId, type TableCard } from '../src/engine/index.ts';
import { vi } from '../src/client/i18n/vi.ts';
import { LANGUAGES, MAX_TRAITS, TRAITS, type AgentCard } from '../src/protocol/agents.ts';
import { blurts } from '../src/server/agent/blurts.ts';
import { personaOf, reminderOf, TRAIT_GUIDE } from '../src/server/agent/persona.ts';
import { briefingText, findSkill, rulesText, skillText } from '../src/server/agent/words.ts';
import { cards, rig } from './helpers.ts';
import { World, type Agent } from './world.ts';

const BROKEN = /undefined|null|NaN|\[object|=>/;
const LINK = 'https://example.com/r/ABCDE';

it.each(SKILL_IDS)('explains %s, and finds it by its name', (id) => {
  const { name } = vi.skills[id];
  expect(skillText(id)).toContain(name);
  expect(skillText(id)).not.toMatch(BROKEN);
  for (const wanted of [id, name, name.toUpperCase(), name.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd')]) expect(findSkill(wanted)).toBe(id);
});

it('has a picture for every skill', () => {
  expect(Object.keys(import.meta.glob('../public/stills/*.jpg')).map((path) => /(\w+)\.jpg/.exec(path)![1]).sort()).toEqual([...SKILL_IDS].sort());
});

it('knows the rules, and no skill that does not exist', () => {
  expect(rulesText()).not.toMatch(BROKEN);
  expect(findSkill('poker face')).toBeUndefined();
});

it('gives every trait words, a way to play and a name', () => {
  for (const trait of TRAITS) {
    expect(TRAIT_GUIDE[trait].talk.length).toBeGreaterThan(20);
    expect(TRAIT_GUIDE[trait].play.length).toBeGreaterThan(20);
    expect(vi.traits[trait].name.length).toBeLessThanOrEqual(12);
  }
  expect(new Set(TRAITS.map((t) => vi.traits[t].name)).size).toBe(TRAITS.length);
  for (const language of LANGUAGES) {
    const card: AgentCard = { model: 'Test', traits: TRAITS.slice(0, MAX_TRAITS), language };
    for (const trait of card.traits) expect(personaOf(card)).toContain(TRAIT_GUIDE[trait].play);
    expect(personaOf(card) + reminderOf(card)).not.toMatch(BROKEN);
  }
});

/** An AI in the first seat and two people, with these cards on the table. */
function sitDown(options: Parameters<typeof rig>[0]): { w: World; agent: Agent; read: () => string; choose: (move: RegExp, say?: string) => void } {
  const w = new World(1);
  const agent = w.admit('Claude') as Agent;
  w.join('an');
  w.join('binh');
  w.tell('an', { t: 'start' });
  w.deal(rig(options));
  w.call(agent);
  const read = (): string => briefingText(agent.last, LINK);
  const choose = (move: RegExp, say?: string): void => {
    const line = read().split('\n').find((l) => /^\d+\. /.test(l) && move.test(l))!;
    w.call(agent, { play: { ask: agent.last.ask!.id, answer: Number.parseInt(line, 10) - 1 }, ...(say && { say }) });
    expect(agent.snag).toBeNull();
  };
  return { w, agent, read, choose };
}

it('adds up what is left without a card, and says how many cards cannot go any more', () => {
  const { read, choose } = sitDown({ hands: ['6H 7H', 'TS 8S', 'TH 9S', '9C 8C'], next: 'KH TC TD 4H 4D 3H 9H' });
  expect(read()).toContain('use Giả Kim Thuật: 7♥ of yours, card 2, leaves 6 (below 16, non)\n');
  expect(read()).not.toContain('get rid of');
  for (let i = 0; i < 3; i++) choose(/RÚT/);
  expect(read()).toContain('(You can still get rid of 4 of your 5 cards, so you keep at least 1, or at least 2 if you draw again.)');
  for (let i = 0; i < 3; i++) choose(/RÚT/);
  expect(read()).toContain('use Giả Kim Thuật: K♥ of yours, card 3, leaves 44 (over 21, quắc)\n');
  expect(read()).toContain('so you keep at least 4, or at least 5 if you draw again.)');
  for (const card of [/K♥/, /10♣/, /10♦/]) choose(card);
  expect(read()).toMatch(/3♥ of yours, card 5, leaves 21\n/);
  choose(/3♥/);
  expect(read()).toMatch(/YOU, Claude: .*cards: 6♥ 7♥ 4♥ 4♦ = 21\n/);
  expect(read()).not.toContain('get rid of'); // it cannot any more
});

it('adds up for the third card of Tố Giác too, but not where a card only changes hands', () => {
  const police = sitDown({ hands: ['KC QD', 'TS 8S', 'TH 9S', '9C 8C'], next: '2D', skills: ['batBai', 'hackNao', 'traHang', 'traHang'] });
  expect(police.read()).toMatch(/1\. K♣ .*, leaves 12 \(below 16, non\)\n2\. Q♦ .*, leaves 12 \(below 16, non\)\n3\. 2♦ .*, leaves 20\n/);
  const eraser = sitDown({ hands: ['KC QD', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['xoaSo', 'hackNao', 'traHang', 'traHang'] });
  eraser.choose(/Xoá Sổ/);
  expect(eraser.read()).toContain('4. K♣ of yours, card 1\n');
  expect(eraser.read()).not.toContain('leaves');
});

it('asks for the card only once a skill for any card on the table is going to be used', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['KC QD', 'TS 8S', 'TH 9S', '9C 8C'], next: '2D', skills: ['xoaSo', 'hackNao', 'traHang', 'traHang'] });
  const short = /\n1\. RÚT: .*\n2\. DẰN: .*\n3\. use Xoá Sổ: then you get the list of cards to choose from\nAnswer with/;
  expect(read()).toMatch(short);
  w.call(agent, { play: { ask: agent.last.ask!.id, answer: 3 } });
  expect(agent.snag).toBe('illegal'); // it has not seen that card on a list yet
  for (let i = 0; i < 2; i++) {
    w.call(agent, { play: { ask: agent.last.ask!.id, answer: 2 } }); // twice, as if the first answer had got lost
    expect(agent.snag).toBeNull();
    expect(read()).toMatch(/\n1\. RÚT: .*\n2\. DẰN: .*\nOr use Xoá Sổ on one of these:\n4\. K♣ of yours, card 1\n5\. Q♦ of yours, card 2\n6\. \? of an, card 1\n/);
    expect(read().match(/^\d+\. /gm)).toHaveLength(2 + 8);
  }
  choose(/RÚT/); // it may still think better of it
  expect(read()).toMatch(short);
  choose(/Xoá Sổ/);
  choose(/\? of binh, card 2/);
  expect(w.truth(0).seats[2]!.hand[1]!.zero).toBe(true);
});

it('explains a skill once in a match, and after that says where to look', () => {
  const { w, agent, read } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['anhEm', 'hackNao', 'traHang', 'traHang'] });
  const dealt = () => {
    const desk = w.core.state.members[0]!.desk!;
    desk.news = [{ t: 'event', event: { t: 'skillsDealt', skills: ['anhEm', 'hackNao', 'xoaSo', 'beLai'], uses: [1, 2, 1, 3], disguises: [null, null, null, null] } }];
    w.call(agent);
    return read();
  };
  const known = agent.heard.flatMap((b) => b.fresh);
  const first = dealt();
  for (const id of ['anhEm', 'hackNao', 'xoaSo', 'beLai'] as const) expect(first.includes(skillText(id))).toBe(!known.includes(id));
  const second = dealt();
  expect(second).toContain(`\n  YOU: Vũ Hội\n  an: Giao Kèo\n  binh: Xoá Sổ\n  ${w.core.state.match!.bots[3]!.name}: Chí Mạng\n  (\`rules\` explains a skill again.)\n`);
  expect(second).toMatch(/\n3\. use Vũ Hội: TRỐN NỢ\n4\. use Vũ Hội: LÁCH LUẬT\n/);
  w.core.state.members[0]!.desk!.read = undefined; // as at the start of a match
  expect(dealt()).toContain(skillText('hackNao'));
});

it('reminds an AI of who it is once a round, and not in every answer', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['5C 4H', 'TS 8S', 'TH 9S', '9C 8C'], next: '2D 2S', skills: ['traHang', 'hackNao', 'traHang', 'traHang'] });
  expect(read()).toContain('(Stay in character: salty;');
  choose(/RÚT/);
  expect(read()).not.toContain('Stay in character');
  expect(read()).toMatch(/add `say` if you want to\.$/);
  w.core.state.members[0]!.desk!.read!.round = 7;
  w.call(agent);
  expect(read()).toContain('Stay in character');
});

it('says whom the table is waiting for, and that a turn is over once somebody has stood', () => {
  const { w, read, choose } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['traHang', 'hackNao', 'quyNhap', 'traHang'] });
  w.answer('binh', { do: 'pass' }); // no talisman on Claude
  expect(read()).toMatch(/YOU, Claude: match score 0, has the turn;/);
  choose(/DẰN/);
  w.tell('an', { t: 'chat', text: 'Claude ơi' });
  expect(read()).toMatch(/YOU, Claude: match score 0, stood;/); // binh is asked before the next turn, too
  expect(read()).toMatch(/Nothing to decide for you right now\. The table is waiting for binh\. Answer with `say` if you like, or call `wait` to go on\.$/);
  expect(read()).toContain('an (person) says: "Claude ơi" (you should answer this)');
  w.answer('binh', { do: 'pass' });
  expect(w.core.awaited([...w.agents.keys()][0]!)).toEqual(['an']);
});

it('says what every minigame is about, and who plays it', () => {
  const { read } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['anhEm', 'hackNao', 'traHang', 'traHang'] });
  for (const id of MINIGAME_IDS) expect(read()).toMatch(new RegExp(`use Vũ Hội: ${vi.minigames[id].name}, .{40,}\\n`));
  expect(read()).toContain('A bot plays it for you.');
});

it('goes on saying what an AI knows of the deck, and nobody else', () => {
  const { w, read, choose } = sitDown({ hands: ['5C 6H', 'TS 8S', 'TH 9S', '9C 8C'], next: '2S 3S 4S', skills: ['beLai', 'gatGio', 'tienTri', 'traHang'] });
  const row = (cards: string): string => `\n    You know these cards on top of the deck, the next one first: ${cards}\n`;
  expect(read()).toContain(row('2♠ 3♠ 4♠'));
  choose(/RÚT/);
  expect(read()).toContain(row('3♠ 4♠'));
  choose(/BỎ QUA/);
  choose(/DẰN/);
  w.answer('an', { do: 'skill', choice: { kind: 'card', card: w.truth(1).seats[1]!.hand[0]!.id } });
  const state = () => w.truthful().state;
  expect(foreseen(state(), 0)).toEqual([null, ...cards('3S 4S')]); // it has seen that a card went on top
  expect(foreseen(state(), 1)).toEqual(cards('TS'));
  expect(foreseen(state(), 3)).toEqual([]);
  const after = state();
  after.table.seats[2]!.uses--; // Tiên Tri may have moved them
  expect(foreseen(after, 0)).toEqual([]);
});

it('does not let an AI forget its crush, and tells nobody else', () => {
  const { w, read, choose } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['chiemHuu', 'hackNao', 'traHang', 'traHang'] });
  choose(/binh/);
  expect(read()).toMatch(/YOU, Claude: .*, has a crush on binh \(Chiếm Hữu\), which nobody else knows;/);
  expect(w.truth(1).seats[0]!.crush).toBeNull();
});

it.each([
  ['20 nút nè, dằn luôn!', true],
  ['20nút!', true],
  ['Giữ J với Q cho sang nha', true],
  ['Con J này đẹp ghê', false],
  ['Kệ, Quá đã, Jq', false],
  ['karrot 20 điểm rồi kìa', false],
  ['120 nút', false],
  ['21 nút, thề luôn', false], // a lie
  ['Trả lại con 9 cho em nè', false],
])('notices when a hand of J and Q is given away: %s', (text, given) => {
  const hand = cards('JS QH').map((face, id): TableCard => ({ id, face, faceUp: false, bonus: 0 }));
  expect(blurts(text, hand, false)).toBe(given);
  expect(blurts(text, [], false)).toBe(false);
});

it('warns an AI that gives its hand away, with the next thing it hears', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['JS QH', 'TC 8S', 'TH 9S', '9C 8C'], next: '2D' });
  const free = () => (w.core.state.members[0]!.desk!.talk = { said: 0, cue: true, owed: false });
  free();
  w.call(agent, { say: 'karrot chắc 17 nút' });
  expect(read()).not.toContain('WARNING');
  free();
  choose(/RÚT/, '20 mà vẫn rút!');
  expect(read()).toContain('- WARNING: you have just said your own total');
  expect(w.clients.get('an')!.chat).toHaveLength(1);
  w.wait(3000);
  expect(w.clients.get('an')!.chat.at(-1)!.text).toBe('20 mà vẫn rút!'); // it is still said
  free();
  w.call(agent, { say: 'rồi, im luôn' });
  expect(read()).not.toContain('WARNING');
});

describe('when an AI may talk', () => {
  const NEVER = 'No talking with this one.';
  const REFUSED = '- Your line was not sent.';

  it('is while it uses its skill or stands, twice in a turn, and then only to answer a person', () => {
    const { w, agent, read, choose } = sitDown({ hands: ['2H 3H', 'TC 8S', 'TH 9S', '9C 8C'], next: '2D 9D TD' });
    const heard = () => w.clients.get('an')!.chat.map((line) => line.text);
    expect(read()).toContain('You can only talk with move 2-4: add `say` if you want to.');
    choose(/RÚT/, 'một lá nha');
    expect(read()).toContain(REFUSED);
    choose(/RÚT/);
    expect(read()).not.toContain(REFUSED);
    choose(/2♥/, 'biến!');
    w.wait(3000);
    choose(/3♥/, 'biến luôn!');
    w.wait(3000);
    expect(heard()).toEqual(['biến!', 'biến luôn!']);
    expect(read()).toContain(NEVER);
    choose(/DẰN/, 'xong');
    w.tell('an', { t: 'chat', text: 'Claude ơi' });
    expect(read()).toContain(REFUSED);
    w.call(agent, { say: 'gì?' });
    expect(agent.snag).toBeNull();
    w.wait(3000);
    w.call(agent, { say: 'gì nữa?' });
    expect(agent.snag).toBe('muted');
    expect(heard()).toEqual(['biến!', 'biến luôn!', 'Claude ơi', 'gì?']);
  });

  it('is after a battle of its own, also with a question that has nothing to do with it', () => {
    const { w, read, choose } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', 'KC 8C'], skills: ['traHang', 'hackNao', 'traHang', 'beLai'] });
    choose(/DẰN/);
    w.answer('an', { do: 'stand' });
    w.answer('binh', { do: 'stand' }); // the host is a bot and battles everybody
    expect(w.truth(0).phase).toBe('draft');
    expect(read()).toContain('Add `say` if you want to talk.');
    choose(/^1\. /, 'thắng rồi nha');
    expect(read()).not.toContain(REFUSED);
    expect(w.clients.get('an')!.chat.at(-1)!.text).toBe('thắng rồi nha');
  });

  it('is after the skill of somebody else, but not after its own', () => {
    const { w, agent, read, choose } = sitDown({ hands: ['TC 2H', 'TS 8S', 'TH 9S', '9C 8C'], next: '3D 4D', skills: ['latKeo', 'xoaSo', 'traHang', 'traHang'] });
    choose(/DẰN/);
    const [card] = w.truth(0).seats[0]!.hand;
    w.answer('an', { do: 'skill', choice: { kind: 'card', card: card!.id } });
    w.answer('an', { do: 'hit' });
    expect(agent.last.ask).toMatchObject({ kind: 'react', skill: 'latKeo' });
    expect(agent.last.talk).toBe(true); // even with a pass
    choose(/BỎ QUA: /, 'ác vậy');
    w.answer('an', { do: 'hit' });
    expect(agent.last.talk).toEqual([0, 1]); // now only with a swap
    expect(read()).toContain('You can only talk with move 1-2: ');
  });
});

it('asks an AI no more in this turn if it says so, and again in the next', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['TC 9H', '2S 3S', '2D 3H', '9C 8C'], next: '2C 2H 3D 4D', skills: ['latKeo', 'hackNao', 'traHang', 'traHang'] });
  expect(read()).not.toContain('for the whole turn');
  choose(/DẰN/);
  const asked = () => w.core.awaited('nobody').includes('Claude');
  w.answer('an', { do: 'hit' });
  expect(read()).toMatch(/\n3\. BỎ QUA: do nothing\n4\. BỎ QUA for the whole turn: /);
  choose(/for the whole turn/);
  expect(asked()).toBe(false);
  w.answer('an', { do: 'hit' });
  expect(asked()).toBe(false);
  w.answer('an', { do: 'stand' });
  w.answer('binh', { do: 'hit' });
  expect(asked()).toBe(true);
  expect(agent.last.ask).toMatchObject({ kind: 'react', skill: 'latKeo' });
});

it('says what people find out from the small print: Án Tử and Quỷ Nhập cannot touch each other', () => {
  expect(skillText('chemDau')).toContain('It does nothing to whoever has Quỷ Nhập.');
  expect(skillText('quyNhap')).toContain('It does nothing to whoever has Án Tử.');
  const line = 'Quỷ Nhập and Án Tử are both here: neither can do anything to whoever has the other one.';
  const both = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'] });
  const told = (skills: SkillId[]): string => {
    both.w.core.state.members[0]!.desk!.news = [{ t: 'event', event: { t: 'skillsDealt', skills, uses: [1, 1, 1, 1], disguises: [null, null, null, null] } }];
    both.w.call(both.agent);
    return both.read();
  };
  expect(told(['traHang', 'quyNhap', 'hackNao', 'chemDau'])).toContain(line);
  expect(told(['traHang', 'quyNhap', 'hackNao', 'xoaSo'])).not.toContain('are both here');
});

it('says why half of five cards is no Ngũ linh', () => {
  const { w, agent, read } = sitDown({ hands: ['TC 6H', 'TS 8S', 'TH 9S', '9C 8C'], next: '5D 4D 9D' });
  for (let i = 0; i < 3; i++) w.call(agent, { play: { ask: agent.last.ask!.id, answer: 0 } });
  expect(read()).toMatch(/YOU, Claude: .* = 34 \(over 21, quắc\)\n/);
  agent.last.table!.seats[0]!.halved = true;
  expect(read()).toMatch(/YOU, Claude: .* = 34, of which half counts: 17\. No Ngũ linh: that goes by the whole 34, not by half of it\n/);
});

/** Two AIs and two bots play whole matches, and everything the AIs get to read is looked at. */
it.each([1, 2, 3])('puts whole matches into words, without a gap and without a secret (seed %i)', (seed) => {
  const w = new World(seed);
  const agents = ['Claude', 'Gemini'].map((name) => w.admit(name) as Agent);
  w.call(agents[0]!, { start: true });
  const texts: string[] = [];
  for (let i = 0; i < 3000 && w.core.state.match; i++) {
    const agent = agents.find((a) => !a.holding);
    w.wait(1000);
    if (!agent || agent.holding) continue;
    const { ask, table, you, moves } = agent.last;
    const text = briefingText(agent.last, LINK);
    texts.push(text);
    if (table) {
      const rows = text.split('\n').filter((l) => /^\[\d\]/.test(l));
      expect(rows).toHaveLength(4);
      for (const [seat, s] of table.seats.entries()) {
        expect(rows[seat]).toContain(`match score ${s.points}`);
        // A total is there exactly when every card is.
        if (s.hand.length > 0) expect(rows[seat]!.includes('hidden from you')).toBe(s.hand.some((c) => c.face === null));
        expect(rows[seat]!.includes('YOU')).toBe(seat === you.seat);
      }
    }
    if (!ask) {
      w.call(agent, {});
      continue;
    }
    const wish = botAnswer(ask, table!, w.random);
    if (ask.kind === 'pick' && ask.choices.kind === 'exchange') {
      w.call(agent, { play: { ask: ask.id, answer: { swaps: [] } } });
      continue;
    }
    if ('choice' in wish && wish.choice.kind === 'seats') wish.choice.seats.sort();
    const numbered = text.slice(text.indexOf(`QUESTION ${ask.id}`)).split('\n').filter((l) => /^\d+\. /.test(l));
    const aim = moves.findIndex((one) => one.do === 'aim');
    const listed = moves.findIndex((one) => JSON.stringify(one) === JSON.stringify(wish));
    // Once the cards are listed, the line above them has no number.
    expect(numbered.map((l) => Number.parseInt(l, 10))).toEqual(moves.flatMap((_, n) => (n === aim && n < moves.length - 1 ? [] : n + 1)));
    expect(new Set(numbered.map((l) => l.replace(/^\d+\. /, ''))).size).toBe(numbered.length); // no two that read the same
    w.call(agent, { play: { ask: ask.id, answer: listed >= 0 ? listed : aim } });
    expect(agent.snag).toBeNull();
  }
  expect(w.core.state.match).toBeNull();
  expect(texts.length).toBeGreaterThan(20);
  for (const text of texts) expect(text).not.toMatch(BROKEN);
});
