import { describe, expect, it } from 'vitest';
import { botAnswer, foreseen, MINIGAME_IDS, SKILL_IDS, type Seat, type SkillId, type TableAnswer, type TableCard, type TableEvent } from '../src/engine/index.ts';
import { noteOn } from '../src/client/game/log.ts';
import { RULES } from '../src/client/i18n/rules.ts';
import { vi } from '../src/client/i18n/vi.ts';
import { LANGUAGES, MAX_TRAITS, TRAITS, type AgentCard } from '../src/protocol/agents.ts';
import { blurts } from '../src/server/agent/blurts.ts';
import { aimOf } from '../src/server/agent/moves.ts';
import { personaOf, reminderOf, TRAIT_GUIDE } from '../src/server/agent/persona.ts';
import { briefingText, findSkill, newsText, rulesText, skillText } from '../src/server/agent/words.ts';
import type { Briefing } from '../src/server/room-core.ts';
import { cards, hand, pickCard, pickSeat, rig, show, skill, swap } from './helpers.ts';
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
function sitDown(options: Parameters<typeof rig>[0]): { w: World; agent: Agent; read: () => string; full: () => string; choose: (move: RegExp, say?: string) => void } {
  const w = new World(1);
  const agent = w.admit('Claude') as Agent;
  w.join('an');
  w.join('binh');
  w.tell('an', { t: 'start' });
  w.deal(rig(options));
  w.call(agent);
  const full = (): string => briefingText(agent.last, LINK);
  const read = (): string => full().replaceAll(' [can talk]', ''); // only some of the tests are about that
  const choose = (move: RegExp, say?: string): void => {
    const line = read().split('\n').find((l) => /^\d+\. /.test(l) && move.test(l))!;
    w.call(agent, { play: { ask: agent.last.ask!.id, answer: Number.parseInt(line, 10) - 1 }, ...(say && { say }) });
    expect(agent.snag).toBeNull();
  };
  return { w, agent, read, full, choose };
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
  const star = sitDown({ hands: ['KC QD', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['bienHinh', 'hackNao', 'traHang', 'traHang'] });
  star.choose(/Biến Hình on a card/);
  expect(star.read()).toContain('. K♣ of yours, card 1');
  expect(star.read()).not.toContain('leaves');
});

it('says when a hand only looks as if it pays, and why, to whoever may know', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['AS 5S', 'TH 6H', 'TD KD', 'TC 9C'], next: 'KS QS', skills: ['traHang', 'bienHinh', 'hackNao', 'khoMau'] });
  choose(/5♠/), choose(/RÚT/);
  expect(read()).not.toContain('pays nothing');
  choose(/K♠/), choose(/RÚT/);
  expect(read()).toMatch(/- Xì dách của Claude bị vô hiệu: \+0 điểm\n/);
  expect(read()).toMatch(/YOU, Claude: .*A♠\S* Q♠ = 21\. This Xì dách pays nothing: a skill had a part in it, and you have had 1 bonus that way already/);
  expect(w.truth(0).seats[0]!.hand.every((c) => c.faceUp)).toBe(false);
  choose(/DẰN/);
  expect(read()).toContain('pays nothing'); // for as long as it holds that hand
  w.call(agent);
  expect(read()).toMatch(/\(person\): .*hidden from you\n/);

  const star = sitDown({ hands: ['TS 8S', 'TH 6H', 'TD 4D', 'TC 9C'], next: '3S', skills: ['bienHinh', 'hackNao', 'traHang', 'khoMau'] });
  const mine = star.w.truth(0).seats[0]!.hand[1]!.id;
  star.w.call(star.agent, { play: { ask: star.agent.last.ask!.id, answer: star.agent.last.moves.findIndex((m) => m.do === 'aim') } });
  star.choose(/8♠ of yours/);
  expect(star.w.truth(0).seats[0]!.hand[1]).toMatchObject({ id: mine, fake: true });
  expect(star.read()).toMatch(/YOU, Claude: .*10♠ A♥\(fake ace\) = 21\. This is no Xì dách and pays nothing: fake aces are left out when a hand is judged for that\n/);
});

it('tells an AI who made it draw, and who made it use its skill', () => {
  const { w, read } = sitDown({ hands: ['TS 2S', 'TH 6H', 'TD 6D', 'TC 9C'], skills: ['bienHinh', 'quyNhap', 'hackNao', 'traHang'], host: 2 });
  while (w.truth(0).turn !== 0) {
    if (!w.answer('an', { do: 'pick', choice: { kind: 'seats', seats: [0], times: 2 } }) && !w.answer('an', { do: 'pass' })) w.wait(1000); // about the bot, which goes first
  }
  expect(w.truth(0).seats[0]!.talisman).toEqual({ by: 1, count: 2 });
  w.answer('an', { do: 'pick', choice: { kind: 'mode', mode: 'hit' } });
  w.answer('an', { do: 'pick', choice: { kind: 'mode', mode: 'skill' } });
  w.answer('an', { do: 'pick', choice: { kind: 'seats', seats: [2] } });
  expect(read()).toMatch(/\n- an makes you draw \(Quỷ Nhập\): \S+\n/);
  expect(read()).toMatch(/\n- an ép Claude dùng Biến Hình lên binh\n/);
  expect(read()).not.toMatch(/\n- Claude dùng/);
});

it('marks whoever has a Xì bành, and says why no skill can choose them', () => {
  const missing = /\n\(Lừa Đảo cannot choose an: vô địch with a Xì bành\. No skill can aim at it or change those cards until the round ends\.\)\n?/;
  const { read, choose } = sitDown({ hands: ['TS 6S', 'AH AD', 'TD 6D', 'TC 9C'], skills: ['daoLua', 'anhEm', 'hackNao', 'traHang'] });
  expect(read()).toMatch(/an \(person\): .*VÔ ĐỊCH \(invincible\).*A♥ A♦ = Xì bành, which beats any total/);
  expect(read()).toMatch(missing);
  expect(read().split('\n').filter((l) => /^\d+\. use /.test(l)).some((l) => /\ban\b/.test(l))).toBe(false);
  choose(/DẰN/);

  // Nothing to aim at, nothing to explain.
  const own = sitDown({ hands: ['TS 6S', 'AH AD', 'TD 6D', 'TC 9C'], skills: ['traHang', 'anhEm', 'hackNao', 'choVay'] });
  expect(own.read()).not.toMatch(missing);
  const alone = sitDown({ hands: ['TS 6S', 'AH AD', 'TD 6D', 'TC 9C'], skills: ['khoMau', 'anhEm', 'hackNao', 'choVay'] });
  expect(alone.read()).toContain(`(Your Khô Máu cannot be used now: ${vi.blocked.invincible})`);
});

it('says it about the skill and not about the battles, and only where somebody could be chosen', () => {
  const host = sitDown({ hands: ['TC 9C', 'AH AD', 'TD 6D', 'TS 8S'], host: 0, skills: ['gatGio', 'hackNao', 'choVay', 'traHang'] });
  while (host.w.truth(0).turn !== 0) if (!host.w.answer('binh', { do: 'stand' })) host.w.wait(1000);
  expect(host.read()).toMatch(/\d+\. XÉT BÀI: battle an\n/);
  expect(host.read()).toMatch(/\n\(Giấu Bài cannot choose an: vô địch with a Xì bành\./);
  host.choose(/battle binh/), host.choose(/battle Bot/);
  expect(host.read()).toMatch(/\n\(Giấu Bài cannot choose an: /); // nothing but its own cards is left on the list

  const pool = sitDown({ hands: ['TS 6S', 'AH AD', 'TD 6D', 'TC 9C'], skills: ['daoLua', 'anhEm', 'hackNao', 'traHang'] });
  pool.choose(/Lừa Đảo: binh$/), pool.choose(/6♠/);
  while (pool.agent.last.ask?.kind !== 'pick' || pool.agent.last.ask.step !== 'take') if (!pool.w.answer('binh')) pool.w.wait(1000);
  expect(pool.read()).not.toContain('cannot choose');

  // Somebody else's skill, which only ever takes that player's own cards.
  const driver = sitDown({ hands: ['TS 6S', '5H 6H', 'AS AD', 'TC 9C'], skills: ['quyNhap', 'traHang', 'hackNao', 'choVay'] });
  driver.choose(/Quỷ Nhập: an/), driver.choose(/DẰN/);
  while (driver.agent.last.ask?.kind !== 'pick' || driver.agent.last.ask.step !== 'puppet') driver.agent.last.ask ? driver.choose(/skill/) : driver.w.wait(1000);
  expect(driver.read()).toMatch(/Chọn giùm an: Giả Kim Thuật/);
  expect(driver.read()).not.toContain('cannot choose');
});

it('does not call two aces vô địch as long as somebody can still take one of them', () => {
  const { w, read, choose } = sitDown({ hands: ['TS 8S', '5H 6H', 'TD 6D', 'TC 9C'], next: 'AH AD', skills: ['latKeo', 'traHang', 'hackNao', 'choVay'] });
  const an = (answer: TableAnswer): void => {
    for (let i = 0; i < 60 && w.answer('an', answer) !== true; i++) w.wait(500);
  };
  const card = (n: number): number => w.truthful().table.seats[1]!.hand[n]!.id;
  choose(/DẰN/);
  an({ do: 'hit' });
  choose(/BỎ QUA: /);
  an(skill(card(0))), an(skill(card(0))), an({ do: 'hit' });
  expect(w.truth(0).seats[1]!.hand.map((c) => c.face?.rank)).toEqual([1, 1]);
  expect(read()).toMatch(/an \(person\): .*A♥.* A♦/);
  expect(read()).not.toMatch(/VÔ ĐỊCH|vô địch/);
  choose(/BỎ QUA: /);
  expect(w.truth(0).seats[1]!.invincible).toBe(true);
});

it('says what a hand without a card would be, also when that is a Xì bành', () => {
  const { read, choose } = sitDown({ hands: ['AS 5S', 'TH 6H', 'TD 6D', 'TC 9C'], next: 'KC AH', skills: ['traHang', 'hackNao', 'choVay', 'khoMau'] });
  choose(/RÚT/), choose(/RÚT/), choose(/5♠/);
  expect(read()).toMatch(/K♣ of yours, card 2, leaves a Xì bành\n/);
  expect(read()).toMatch(/A♠ of yours, card 1, leaves 21\n/);
});

it('says why a hand that looks like a bonus pays nothing, when the star makes it 21, and when the same cards come back', () => {
  const star = sitDown({ hands: ['2S 8S', 'TH 6H', 'TD 6D', 'TC 9C'], skills: ['bienHinh', 'hackNao', 'choVay', 'khoMau'] });
  star.choose(/use Biến Hình: yourself/);
  expect(star.read()).toContain('= 21. This is no Xì dách and pays nothing: fake aces are left out when a hand is judged for that');

  const back = sitDown({ hands: ['2S 3S', 'TH 6H', 'TD 6D', 'TC 9C'], next: '2H 3H 4H KH', skills: ['quayXe', 'hackNao', 'choVay', 'khoMau'] });
  for (let i = 0; i < 3; i++) back.choose(/RÚT/);
  expect(back.w.truth(0).seats[0]!.points).toBe(5);
  back.choose(/save your hand/), back.choose(/RÚT/);
  back.choose(/go back to the saved hand/);
  expect(back.w.truth(0).seats[0]).toMatchObject({ points: 5 });
  expect(back.read()).toMatch(/= 14\. This Ngũ linh has been paid: the same cards pay only once in a round\. Ngũ linh vẫn/);

  // The usual way back to the same cards: one more, and that one away again. They lie open all the time.
  const open = sitDown({ hands: ['AS 5S', 'TH 6H', 'TD 6D', 'TC 9C'], next: 'TS 7S', skills: ['traHang', 'hackNao', 'choVay', 'khoMau'] });
  open.choose(/RÚT/), open.choose(/5♠/), open.choose(/RÚT/);
  expect(open.read()).not.toContain('has been paid');
  open.choose(/7♠/);
  expect(open.w.truth(0).seats[0]!.points).toBe(3);
  expect(open.read()).toMatch(/A♠\(face-up\) 10♠\(face-up\) = 21\. This Xì dách has been paid: the same cards pay only once in a round/);
});

it('tells its owner about their own Xì bành, also when it pays nothing', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['KS 5S', 'TH 6H', 'TD KD', 'TC 9C'], next: 'AS AH', skills: ['traHang', 'hackNao', 'choVay', 'khoMau'] });
  choose(/5♠/), choose(/RÚT/), choose(/K♠/), choose(/RÚT/);
  w.tell('an', { t: 'chat', text: '@Claude ăn gì may vậy' }); // its turn is over, so there is nothing else to wake it up
  expect(read()).toMatch(/YOU, Claude: .*A♠\(face-up\) A♥\(face-up\) = Xì bành, which beats any total/);
  expect(read()).toContain(vi.hints.twoAces);
  expect(read()).toMatch(/This Xì bành pays nothing: .* It is vô địch all the same/);
  expect(read()).toContain('Claude hết lượt thưởng ván này: +0 điểm, nhưng vẫn vô địch');
});

it('reminds whoever holds a Ngũ linh that it can still lose, in the words of the rules', () => {
  const note = 'Ngũ linh vẫn có thể thua bài có điểm cao hơn.';
  expect(RULES.flatMap((r) => r.lines).filter((l) => l.includes(note))).toHaveLength(1);
  const { w, read, choose } = sitDown({ hands: ['2S 3S', 'TH 6H', 'TD 8D', 'TC 9C'], next: '4S 2C 5C', skills: ['hackNao', 'traHang', 'daoLua', 'khoMau'] });
  choose(/RÚT/), choose(/RÚT/);
  expect(read()).not.toContain(note);
  choose(/RÚT/);
  expect(read()).toMatch(new RegExp(`YOU, Claude: .* = 16\\. This Ngũ linh has been paid: the same cards pay only once in a round\\. ${note}\n`));
  expect(noteOn(w.truth(0).seats[0]!)).toBe(note); // above the cards, for people
  // Everybody can see a hand that has paid.
  expect(noteOn(w.truth(1).seats[0]!)).toBe(note);
  expect(noteOn({ hand: w.truth(1).seats[0]!.hand.map((c) => ({ ...c, face: null })), halved: false, battled: false, invincible: false })).toBeNull();
  expect(noteOn({ ...w.truth(0).seats[0]!, battled: true })).toBeNull();
});

it('asks for the card only once a skill for any card on the table is going to be used', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['KC QD', 'TS 8S', 'TH 9S', '9C 8C'], next: '2D', skills: ['latKeo', 'hackNao', 'traHang', 'traHang'] });
  const short = /\n1\. RÚT: .*\n2\. DẰN: .*\n3\. use Đoạt Mệnh on a card: then you get the list of cards to choose from(\n\(Stay in character.*)?$/;
  expect(read()).toMatch(short);
  w.call(agent, { play: { ask: agent.last.ask!.id, answer: 3 } });
  expect(agent.snag).toBe('illegal'); // it has not seen that card on a list yet
  for (let i = 0; i < 2; i++) {
    w.call(agent, { play: { ask: agent.last.ask!.id, answer: 2 } }); // twice, as if the first answer had got lost
    expect(agent.snag).toBeNull();
    expect(read()).toMatch(/\n1\. RÚT: .*\n2\. DẰN: .*\n3\. use Đoạt Mệnh on a card: the cards are listed below\nOr use Đoạt Mệnh on one of these:\n4\. \? of an, card 1\n5\. \? of an, card 2\n6\. \? of binh, card 1\n/);
    expect(read().match(/^\d+\. /gm)).toHaveLength(3 + 6);
  }
  choose(/RÚT/); // it may still think better of it
  expect(read()).toMatch(short);
  choose(/Đoạt Mệnh/);
  choose(/\? of binh, card 2/);
  expect(w.truth(0).seats[2]!.hand).toHaveLength(1);
});

it('lists the cards for a contract once an AI wants to use it, and no number ever changes what it means', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['TC 2H', 'TS 8S', 'TH 9S', '9C KC'], skills: ['hackNao', 'traHang', 'traHang', 'traHang'] });
  const first = (seat: Seat) => w.truth(0).seats[seat]!.hand[0]!.id;
  const sign = (who: RegExp, other: string, seat: Seat): void => {
    choose(who);
    choose(/2♥/);
    w.answer(other, { do: 'pick', choice: { kind: 'card', card: first(seat) } });
    w.call(agent);
  };
  sign(/Giao Kèo: yourself and an$/, 'an', 1);
  expect(read()).toMatch(/YOU, Claude: .*holds a contract \(Giao Kèo\) for 8, not on a card yet/);
  sign(/Giao Kèo: yourself and binh$/, 'binh', 2);
  const before = agent.last.moves;
  expect(before.slice(-2)).toEqual([{ do: 'aim', what: 0 }, { do: 'aim', what: 1 }]);
  expect(read()).toMatch(/\n3\. put your contract for 8, the first one, on a card: then you get the list of cards to choose from\n4\. put your contract for 8, the second one, on a card: then /);
  expect(read()).toContain('Whoever holds the card when it goes back into the deck pays you 1 point. No card counts below 0.)');
  choose(/the second one/);
  const second = agent.last.moves;
  expect(second.slice(0, before.length)).toEqual(before);
  expect(second).toHaveLength(before.length + 8 * 2);
  choose(/the first one/);
  expect(agent.last.moves.slice(0, second.length)).toEqual(second);
  expect(agent.last.moves).toHaveLength(before.length + 2 * 8 * 2);
  expect(read()).toMatch(/\nOr put your contract for 8, the second one, on one of these:\n5\. \+8 on 10♣ of yours, card 1, leaves you with 20\n6\. -8 on 10♣ of yours, card 1, leaves you with 4 \(below 16, non\)\n/);
  choose(/\+8 on 2♥ of yours/);
  expect(w.truth(0).seats[0]).toMatchObject({ contracts: [8], hand: [{ bonus: 0 }, { bonus: 8, deals: [0] }] });
  expect(read()).toMatch(/YOU, Claude: .*2♥\(\+8, contract\) = 20/);
  expect(agent.last.moves.filter((m) => m.do === 'aim')).toEqual([{ do: 'aim', what: 0 }]); // a new question, and nothing is open
});

it('shows an AI with Xoá Sổ the whole table, and what every card would leave behind', () => {
  const { read, choose } = sitDown({ hands: ['TC 2H', 'TS 8S', 'TH 9S', '9C KC'], skills: ['xoaSo', 'hackNao', 'traHang', 'traHang'] });
  choose(/Xoá Sổ: look at every card/);
  expect(read()).toMatch(/\n- You see every card on the table\. an: 10♠ 8♠; binh: 10♥ 9♠; .*: 9♣ K♣\n/);
  expect(read()).toMatch(/\n5\. 10♥ of binh, card 1, leaves binh with 9 \(below 16, non\)\n/);
  choose(/10♥ of binh/);
  expect(read()).toMatch(/binh \(person\): .*10♥\(erased: counts 0, and stays as it is\) 9♠ = 9/);
});

it('lets an AI with Quỷ Nhập put a contract on a card for somebody else, and says whose it is', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['TC 8C', 'TS 8S', 'TH 9S', '9C KC'], skills: ['quyNhap', 'hackNao', 'traHang', 'traHang'] });
  choose(/Quỷ Nhập: an$/), choose(/DẰN/);
  w.call(agent);
  choose(/skill/);
  choose(/yourself and binh/);
  choose(/8♣ of yours/);
  w.answer('binh', pickCard(w.truth(2).seats[2]!.hand.find((c) => c.face!.rank === 10)!.id));
  w.call(agent);
  expect(read()).toContain('"Dán hợp đồng của an lên 1 lá bất kỳ, sau đó chọn cộng hoặc trừ 2 nút. Bỏ qua thì hợp đồng bị huỷ"');
  expect(read()).toMatch(/\n1\. \+2 on 10♣ of yours, card 1, leaves you with 20\n2\. -2 on 10♣ of yours, card 1, leaves you with 16\n/);
  expect(read()).toMatch(/\n\d+\. none: then the contract is gone\n\(You decide this for an, and it is the only chance\. Whoever holds the card when it goes back into the deck pays an 1 point, and not you\./);
  expect(read()).toMatch(/\[1\] an .*holds a contract \(Giao Kèo\) for 2, not on a card yet/);
  choose(/\+2 on 10♣ of yours/);
  expect(w.truth(0).seats[0]!.hand[0]).toMatchObject({ bonus: 2, deals: [1] });
  w.answer('an', { do: 'stand' }); // now there is something to decide again
  expect(read()).toMatch(/Claude ép an dán \+2 nút lên bài Claude/);
});

it('tells an AI that decides Xoá Sổ for somebody else whose total each card would change', () => {
  const { w, agent, read, choose } = sitDown({ hands: ['TC 8C', 'TS 8S', 'TH 9S', '9C KC'], skills: ['quyNhap', 'xoaSo', 'traHang', 'traHang'] });
  choose(/Quỷ Nhập.*: an\b/);
  choose(/DẰN/);
  w.call(agent);
  choose(/skill/);
  expect(read()).toMatch(/\n1\. 10♣ of yours, card 1, leaves you with 8 \(below 16, non\)\n2\. 8♣ of yours, card 2, leaves you with 10 /);
  expect(read()).not.toMatch(/\n\d+\. .* of an, .*leaves/); // what an holds is not known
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
  expect(read()).toMatch(/\n\d+\. .*$/); // the moves are the last thing it reads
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
  expect(read()).toMatch(/\nNEXT: wait\. Nothing to decide for you right now\. The table is waiting for binh\. You can talk: answer with `say` first if you like\.$/);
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
});

describe('cards that change places', () => {
  const row = (text: string, start: string): string | undefined => text.split('\n').find((l) => l.startsWith(start));

  describe('with the deck', () => {
    const foretelling = () => {
      const all = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], next: '2S 3S 4S 5S', bottom: '7D', skills: ['tienTri', 'hackNao', 'traHang', 'traHang'] });
      all.choose(/use Tiên Tri: use it/);
      const { ask } = all.agent.last;
      const play = (swaps: [number, number][], bottom: number[]) => all.w.call(all.agent, { play: { ask: ask!.id, answer: { swaps, bottom } } });
      const deck = () => show(all.w.truthful().state.deck.toReversed());
      return { ...all, play, deck };
    };

    it('are both on a list, with how to send pairs of them and what may go to the bottom', () => {
      const { read } = foretelling();
      expect(read()).toContain('\n1. none\nOr swap: hand [1] 10♣ [2] 9♥ with the deck, next card first: [1] 2♠ [2] 3♠ [3] 4♠\n');
      expect(read()).toContain('send `swaps` as [hand, deck] pairs');
      expect(read()).toContain('`bottom` sends places of the deck row to the bottom of the deck');
    });

    it('go where they are sent: a card of the hand lies where the one was that came for it', () => {
      const { agent, read, play, deck, w } = foretelling();
      play([[0, 2]], [2, 0]); // the ten for the 4, and both the ten and the 2 to the bottom
      expect(agent.snag).toBeNull();
      expect(hand(w.truthful(), 0)).toBe('9H 4S');
      expect(deck()).toMatch(/^3S 5S .* 7D TC 2S$/);
      expect(read()).toContain('- You draw 4♠\n');
      expect(row(read(), '    You know')).toMatch(/the next one first: 3♠$/);
    });

    it('can go to the bottom without any swap, and all of them can stay', () => {
      const sinking = foretelling();
      sinking.play([], [1]);
      expect([sinking.agent.snag, hand(sinking.w.truthful(), 0)]).toEqual([null, 'TC 9H']);
      expect(sinking.deck()).toMatch(/^2S 4S 5S .* 7D 3S$/);
      const staying = foretelling();
      staying.choose(/^1\. none/);
      expect(staying.deck()).toMatch(/^2S 3S 4S 5S .* 7D$/);
    });

    it('are refused when there is no such card or one of them is named twice, and can be sent again', () => {
      const { agent, play, deck } = foretelling();
      const before = deck();
      for (const [swaps, bottom] of [[[[0, 3]], []], [[[2, 0]], []], [[[-1, 0]], []], [[[0, 0], [0, 1]], []], [[[0, 0], [1, 0]], []], [[], [3]], [[], [1, 1]], [[], [0.5]]] as [[number, number][], number[]][]) {
        play(swaps, bottom);
        expect(agent.snag, JSON.stringify([swaps, bottom])).toBe('illegal');
      }
      expect(deck()).toBe(before);
      play([[1, 0], [0, 1]], [0, 1, 2]);
      expect(agent.snag).toBeNull();
      expect(deck()).toMatch(/^5S .* 7D 9H TC 4S$/);
    });
  });

  describe('with the crush', () => {
    const courting = () => {
      const all = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['chiemHuu', 'hackNao', 'traHang', 'traHang'] });
      all.choose(/binh/);
      all.choose(/use Chiếm Hữu: look at the hand of your crush, and swap cards with it if you like/);
      const { ask } = all.agent.last;
      const play = (swaps: [number, number][]) => all.w.call(all.agent, { play: { ask: ask!.id, answer: { swaps, bottom: [] } } });
      return { ...all, play };
    };

    it('lie there face by face, once the crush has been chosen and looked at', () => {
      const { read } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['chiemHuu', 'hackNao', 'traHang', 'traHang'] });
      expect(read()).toMatch(/\n1\. an\n2\. binh\n\(Stay in character/); // not the host
      const asked = courting().read();
      expect(asked).toContain('- You see the hand of binh: 10♥ 9♠\n');
      expect(asked).toContain('\n1. none\nOr swap: your hand [1] 10♣ [2] 9♥ with the hand of binh [1] 10♥ [2] 9♠\n');
      expect(asked).toContain('send `swaps` as [first hand, second hand] pairs');
      expect(asked).not.toContain('`bottom`');
    });

    it('change places pair by pair, and the others only hear that it has happened', () => {
      const { w, agent, play } = courting();
      const an = w.clients.get('an')!;
      an.raw = [];
      play([[0, 1]]);
      expect(agent.snag).toBeNull();
      expect([hand(w.truthful(), 0), hand(w.truthful(), 2)]).toEqual(['9S 9H', 'TH TC']);
      expect(an.raw.join('')).toContain('"t":"handsTraded"');
      expect(an.raw.join('')).not.toMatch(/"rank":(10|9),/);
      expect(agent.last.news.map((n) => n.t === 'event' && n.event.t)).toContain('handsTraded');
    });

    it('are refused when there is no such card, none at all or one of them is named twice', () => {
      const { w, agent, play, choose } = courting();
      for (const swaps of [[], [[0, 2]], [[2, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0]]] as [number, number][][]) {
        play(swaps);
        expect(agent.snag, JSON.stringify(swaps)).toBe('illegal');
      }
      choose(/^1\. none/);
      expect([hand(w.truthful(), 0), hand(w.truthful(), 2)]).toEqual(['TC 9H', 'TH 9S']);
    });

    it('are only backs to whoever makes somebody else do it', () => {
      const { read, choose, w, agent } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['quyNhap', 'chiemHuu', 'traHang', 'traHang'] });
      w.answer('an', pickSeat(2));
      w.call(agent);
      choose(/use Quỷ Nhập: an$/);
      choose(/DẰN/);
      choose(/they have to use their skill first/);
      expect(read()).toContain('\nOr swap: the hand of an [1] ? [2] ? with the hand of binh [1] ? [2] ?\n');
      expect(read()).not.toContain('You see the hand of');
      w.call(agent, { play: { ask: agent.last.ask!.id, answer: { swaps: [[1, 0]], bottom: [] } } });
      expect([agent.snag, hand(w.truthful(), 1), hand(w.truthful(), 2)]).toEqual([null, 'TS TH', '8S 9S']);
    });
  });

  it('are on no list that was not asked for', () => {
    const { w, agent } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'] });
    for (const swaps of [[], [[0, 0]]] as [number, number][][]) {
      w.call(agent, { play: { ask: agent.last.ask!.id, answer: { swaps, bottom: [0] } } });
      expect(agent.snag).toBe('illegal');
    }
  });
});

it('offers one talisman or two, says what two of them cost, and shows how many somebody has on', () => {
  const { w, read, choose } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['quyNhap', 'hackNao', 'traHang', 'traHang'] });
  const moves = read().match(/^\d+\. use Quỷ Nhập: .*$/gm)!;
  expect(moves.slice(0, 4).map((l) => l.replace(/^\d+\. use Quỷ Nhập: /, ''))).toEqual(['an', 'an, 2 talismans for 2 uses', 'binh', 'binh, 2 talismans for 2 uses']);
  choose(/binh, 2 talismans for 2 uses$/);
  expect(w.truth(0).seats[2]!.talisman).toEqual({ by: 0, count: 2 });
  expect(read()).toMatch(/\[2\] binh .*, has 2 talismans \(Quỷ Nhập\) on;/);
  expect(read()).not.toContain('2 talismans for 2 uses'); // there is only one use left
  choose(/use Quỷ Nhập: an$/);
  expect(read()).toMatch(/\[1\] an .*, has a talisman \(Quỷ Nhập\) on;/);
});

it('offers players and cards side by side, and says what the dearer way does', () => {
  const { w, read, choose } = sitDown({ hands: ['KC QD', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['bienHinh', 'hackNao', 'traHang', 'traHang'] });
  const bot = w.core.state.match!.bots[3]!.name;
  const list = (from: string) => read().slice(read().indexOf(from)).split('\n').filter((l) => /^(\d+\. |Or use)/.test(l));
  expect(list('QUESTION').slice(2)).toEqual([
    '3. use Biến Hình: yourself', '4. use Biến Hình: an', '5. use Biến Hình: binh', `6. use Biến Hình: ${bot}`, '7. use Biến Hình on a card: then you get the list of cards to choose from',
  ]);
  choose(/on a card/);
  expect(list('Or use').slice(0, 4)).toEqual([
    'Or use Biến Hình on one of these:', '8. K♣ of yours, card 1: it turns into an ace, for 2 uses', '9. Q♦ of yours, card 2: it turns into an ace, for 2 uses', '10. ? of an, card 1: it turns into an ace, for 2 uses',
  ]);
  expect(list('Or use')).toHaveLength(1 + 8);
  choose(/\? of an, card 2/);
  expect(read()).toMatch(/\[1\] an .*cards: \? A♥\(fake ace\) = hidden from you\n/);
  expect(w.truth(0).seats[0]!.uses).toBe(0);
});

it('offers an ace for somebody and nothing else once there is one use left', () => {
  const { read, choose } = sitDown({ hands: ['5C 4D', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['bienHinh', 'hackNao', 'traHang', 'traHang'] });
  choose(/use Biến Hình: an$/);
  expect(read()).toMatch(/\n6\. use Biến Hình: .*$/);
  expect(read()).not.toContain('on a card');
});

it('tells the two ways of Giấu Bài apart, asks where a card goes before showing it, and remembers that it lies there', () => {
  const { w, read, choose } = sitDown({ hands: ['5C 4D', 'TS 8S', 'TH 9S', '9C 8C'], skills: ['gatGio', 'hackNao', 'traHang', 'traHang'] });
  choose(/on a card/);
  expect(read()).toContain('. 5♣ of yours, card 1, leaves 4');
  expect(read()).toContain('. ? of an, card 2: into the deck, for 2 uses\n');
  expect(read()).not.toMatch(/\? of .*leaves/);
  choose(/\? of an, card 2/);
  expect(read()).toMatch(/\n1\. on top of the deck\n2\. to the bottom of the deck$/);
  expect(read()).not.toContain('8♠');
  choose(/on top of the deck/);
  expect(hand(w.truthful(), 1)).toBe('TS');
  expect(read()).toMatch(/^- You see .*8♠$/m);
  expect(read()).toContain('\n    You know these cards on top of the deck, the next one first: 8♠\n');
  choose(/4♦/);
  expect(read()).toContain('the next one first: 4♦ 8♠\n');
});

it('marks the card that cannot go into the next Lừa Đảo, for nobody but its owner', () => {
  const pooled = (you: Seat) => {
    const skills = (you === 0 ? ['traHang', 'daoLua', 'hackNao', 'traHang'] : ['daoLua', 'traHang', 'hackNao', 'traHang']) as [SkillId, SkillId, SkillId, SkillId];
    const all = sitDown({ hands: ['5C 4D', 'TS 8S', 'TH 9S', '9C 8C'], skills });
    if (you === 0) all.choose(/DẰN/);
    return all;
  };
  const invited = pooled(0);
  invited.w.answer('an', skill([0]));
  const [first] = invited.w.truth(0).seats[0]!.hand;
  invited.choose(/5♣/);
  invited.w.answer('an', { do: 'pick', choice: { kind: 'card', card: invited.w.truth(1).seats[1]!.hand[0]!.id } });
  invited.w.answer('an', { do: 'pick', choice: { kind: 'card', card: first!.id } }); // takes the 5, and the ten comes to Claude
  invited.w.answer('an', skill([0]));
  expect(invited.read()).toMatch(/YOU, Claude: .*cards: 4♦ 10♠\(cannot go into the next Lừa Đảo\) = 14/);
  expect(invited.read()).toMatch(/\n1\. 4♦ of yours, card 1$/);

  const inviting = pooled(1);
  inviting.choose(/use Lừa Đảo: an$/);
  inviting.choose(/5♣/);
  inviting.w.answer('an', { do: 'pick', choice: { kind: 'card', card: inviting.w.truth(1).seats[1]!.hand[0]!.id } });
  inviting.choose(/10♠/);
  expect([0, 1].map((seat) => inviting.w.truth(seat).seats[1]!.hand.map((c) => c.pooled))).toEqual([[undefined, undefined], [undefined, true]]);
  expect(inviting.read()).not.toContain('cannot go into');
});

it('says what this match is played for', () => {
  const w = new World(3);
  w.join('an');
  const agent = w.admit('Claude') as Agent;
  w.tell('an', { t: 'options', winPoints: 20 });
  w.tell('an', { t: 'start' });
  w.call(agent);
  expect(briefingText(agent.last, LINK)).toContain('a match score of 20 wins once everybody has been the host equally often');
});

it('says who has won a duel to everybody, and what the two had only to them', () => {
  const duelling = (foe: 0 | 1) => {
    const all = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 7S', '9C 8C'], skills: ['traHang', 'hackNao', 'khoMau', 'traHang'] });
    all.choose(/DẰN/);
    all.w.answer('an', { do: 'stand' });
    all.w.answer('binh', skill([foe]));
    if (foe === 0) all.choose(/accept/);
    else all.w.answer('an', { do: 'pick', choice: { kind: 'mode', mode: 'accept' } });
    all.w.answer('binh', { do: 'pass' }); // no Áp Chế
    all.w.tell('an', { t: 'chat', text: 'Claude ơi' });
    return all.read();
  };
  const watching = duelling(1);
  expect(watching).toContain(vi.log.duelWon('an', 'binh'));
  expect(watching).toMatch(/\[1\] an .*cards: \? \? = hidden from you\n\[2\] binh .*cards: \? \? = hidden from you\n/);
  const inside = duelling(0);
  expect(inside).toContain('- Duel (Khô Máu): binh 17 vs Claude 19, Claude wins\n');
  expect(inside).toMatch(/\[2\] binh .*cards: 10♥ 7♠ = 17\n/);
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

describe('the result of a battle', () => {
  const told = (event: Partial<Extract<TableEvent, { t: 'battleResolved' | 'duelResolved' }>>): string =>
    newsText({ news: [{ t: 'event', event: { young: [], halfOf: null, ...event } }], names: ['karrot', 'khoi', 'Minh', 'Lan'], you: { seat: 2 }, fresh: [] } as unknown as Briefing).split('\n- ')[1]!;
  const battle = { t: 'battleResolved', host: 0, foe: 1 } as const;

  it('says who has won and why', () => {
    expect(told({ ...battle, hostValue: 16, foeValue: 27, winner: 0 })).toBe('Battle: karrot 16 vs khoi 27 (quắc, over 21), karrot wins');
    expect(told({ ...battle, hostValue: 19, foeValue: 20, winner: 1 })).toBe('Battle: karrot 19 vs khoi 20, khoi wins');
    expect(told({ ...battle, hostValue: 14, foeValue: 15, young: [0, 1], winner: null })).toBe('Battle: karrot 14 (non, below 15) vs khoi 15 (non, below 16), a tie');
    expect(told({ ...battle, hostValue: 20, foeValue: 21, halfOf: 42, winner: 1 })).toBe('Battle: karrot 20 vs khoi 21 (half of 42), khoi wins');
  });

  it('says what Áp Chế had to do with it', () => {
    const tags = [{ seat: 0, amount: -3 }, { seat: 1, amount: 3 }];
    expect(told({ ...battle, hostValue: 17, foeValue: 20, tags, winner: 1 })).toBe('Battle: karrot 17 (after Áp Chế -3) vs khoi 20 (after Áp Chế +3), khoi wins');
    expect(told({ ...battle, hostValue: 18, foeValue: 24, halfOf: 42, tags: [tags[1]!], winner: 0 })).toBe('Battle: karrot 18 vs khoi 24 (half of 42, after Áp Chế +3, quắc, over 21), karrot wins');
    expect(told({ t: 'duelResolved', by: 2, foe: 3, byValue: 20, foeValue: 13, young: [3], tags: [{ seat: 3, amount: -3 }], winner: 2 })).toBe('Duel (Khô Máu): Minh 20 vs Lan 13 (after Áp Chế -3, non, too few points), Minh wins');
  });

  it('gets that from the match itself', () => {
    const { w, read, choose } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', 'KC 7C'], host: 3, skills: ['khoMau', 'hackNao', 'traHang', 'beLai'] });
    choose(/DẰN/);
    w.answer('an', { do: 'stand' });
    w.answer('binh', { do: 'stand' });
    expect(read()).toContain('+3 on yourself');
    choose(/^\d+\. -3 on yourself/);
    expect(read()).toMatch(/- Battle: .* 17.* vs Claude 16 \(after Áp Chế -3\), .* wins\n/);
  });
});

describe('when an AI may talk', () => {
  const NEVER = 'No talking this time.';
  const SOME = 'You can talk with the moves that say [can talk]: add `say` if you want to.';
  const REFUSED = '- Your line was not sent.';

  it('is while it uses its skill or stands, twice in a turn, and then only to answer a person', () => {
    const { w, agent, read, full, choose } = sitDown({ hands: ['2H 3H', 'TC 8S', 'TH 9S', '9C 8C'], next: '2D 9D TD' });
    const heard = () => w.clients.get('an')!.chat.map((line) => line.text);
    expect(full()).toMatch(/\nNEXT: play\(question: \d+, move: a number from this list\)\. You can talk with .*\n1\. RÚT: draw a card\n2\. DẰN: .* \[can talk\]\n3\. use .* \[can talk\]\n4\. use .* \[can talk\]\n\(Stay in character/);
    expect(full()).toContain(SOME);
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
    const { w, read, full, choose } = sitDown({ hands: ['TC 9H', 'TS 8S', 'TH 9S', 'KC 8C'], skills: ['traHang', 'hackNao', 'traHang', 'beLai'] });
    choose(/DẰN/);
    w.answer('an', { do: 'stand' });
    w.answer('binh', { do: 'stand' }); // the host is a bot and battles everybody
    expect(w.truth(0).phase).toBe('draft');
    expect(full()).toContain('. You can talk: add `say` if you want to.\n1. ');
    expect(full()).not.toContain('[can talk]'); // with all of them
    choose(/^1\. /, 'thắng rồi nha');
    expect(read()).not.toContain(REFUSED);
    expect(w.clients.get('an')!.chat.at(-1)!.text).toBe('thắng rồi nha');
  });

  it('is after the skill of somebody else, but not after its own', () => {
    const { w, agent, read, full, choose } = sitDown({ hands: ['TC 2H', 'TS 8S', 'TH 9S', '9C 8C'], next: '3D 4D', skills: ['latKeo', 'xoaSo', 'traHang', 'traHang'] });
    choose(/DẰN/);
    const [card] = w.truth(0).seats[0]!.hand;
    w.answer('an', { do: 'skill', choice: { kind: 'mode', mode: 'erase' } });
    w.answer('an', { do: 'pick', choice: { kind: 'card', card: card!.id } });
    w.answer('an', { do: 'hit' });
    expect(agent.last.ask).toMatchObject({ kind: 'react', skill: 'latKeo' });
    expect(agent.last.talk).toBe(true); // even with a pass
    choose(/BỎ QUA: /, 'ác vậy');
    w.answer('an', { do: 'hit' });
    expect(agent.last.talk).toEqual([0]); // now only with a swap, and not for the erased one
    expect(full()).toMatch(/\n1\. .* \[can talk\]\n2\. BỎ QUA: do nothing\n3\. BỎ QUA for the whole turn: [^[]*$/);
    expect(full()).toContain(SOME);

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
    if (ask.kind === 'pick' && (ask.choices.kind === 'exchange' || (ask.choices.kind === 'swap' && wish.do === 'pick'))) {
      const answer = ask.choices.kind === 'exchange' ? { swaps: [], bottom: [ask.choices.count - 1] } : { swaps: [[0, 0]] as [number, number][], bottom: [] };
      w.call(agent, { play: { ask: ask.id, answer } });
      expect(agent.snag).toBeNull();
      continue;
    }
    if ('choice' in wish && wish.choice.kind === 'seats') wish.choice.seats.sort();
    const numbered = text.slice(text.indexOf(`QUESTION ${ask.id}`)).split('\n').filter((l) => /^\d+\. /.test(l));
    const aim = moves.findIndex((one) => one.do === 'aim' && one.what === aimOf(wish as TableAnswer));
    const listed = moves.findIndex((one) => JSON.stringify(one) === JSON.stringify(wish));
    expect(numbered.map((l) => Number.parseInt(l, 10))).toEqual(moves.map((_, n) => n + 1));
    expect(new Set(numbered.map((l) => l.replace(/^\d+\. /, ''))).size).toBe(numbered.length); // no two that read the same
    w.call(agent, { play: { ask: ask.id, answer: listed >= 0 ? listed : aim } });
    expect(agent.snag).toBeNull();
  }
  expect(w.core.state.match).toBeNull();
  expect(texts.length).toBeGreaterThan(20);
  for (const text of texts) expect(text).not.toMatch(BROKEN);
});

describe('when Quỷ Nhập decides for somebody else', () => {
  /** A person in the first seat, whom the AI in the second one decides for. */
  const possessing = (skill: SkillId) => {
    const w = new World(1);
    w.join('an');
    const agent = w.admit('Claude') as Agent;
    w.tell('an', { t: 'start' });
    w.deal(rig({ hands: ['TC 9H', 'TS 8S', 'TH 9S', '9C 8C'], skills: [skill, 'quyNhap', 'hackNao', 'traHang'] }));
    w.call(agent);
    const read = (): string => briefingText(agent.last, LINK);
    const choose = (move: RegExp): void => {
      const line = read().split('\n').find((l) => /^\d+\. /.test(l) && move.test(l))!;
      w.call(agent, { play: { ask: agent.last.ask!.id, answer: Number.parseInt(line, 10) - 1 } });
      expect(agent.snag).toBeNull();
    };
    expect(read()).toContain('Your Quỷ Nhập can react, which costs a use.');
    choose(/an/);
    return { read, choose };
  };

  it('does not say that it costs a use again, whoever it is', () => {
    const { read } = possessing('traHang');
    expect(read()).toContain('they have to draw a card first');
    expect(read()).not.toContain('can react');
  });

  it('says what becomes of every card, and who pays for it', () => {
    const star = possessing('bienHinh');
    star.choose(/use their skill first/);
    expect(star.read()).toMatch(/10♠ of yours, card 1: it turns into an ace, for 2 of their uses\n/);
    const stash = possessing('gatGio');
    stash.choose(/use their skill first/);
    expect(stash.read()).toMatch(/10♠ of yours, card 1: into the deck, for 2 of their uses\n/);
    expect(stash.read()).toMatch(/\? of an, card 1: onto the deck, for 1 of their uses\n/);
  });
});
