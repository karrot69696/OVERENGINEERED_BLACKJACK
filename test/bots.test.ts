import { expect, it } from 'vitest';
import { botAnswer, isLegal, SKILL_IDS, viewOf, type Answer, type Ask, type ChoiceSpec, type Match, type PickStep, type SkillId } from '../src/engine/index.ts';
import { askFor, cardId, erase, hit, pass, pickCard, pickContract, pickMode, pickSeat, rig, say, skill, stand, swap } from './helpers.ts';
import { dice, playMatch } from './simulate.ts';

/** Questions that no skill asks today. The next one may, before anybody teaches the bots about it. */
it('a bot can answer every kind of question, and does not pass on all of them', () => {
  const m = rig({ hands: ['TH 6H', '2D 3D', '4C 5C', '9S 9D'] });
  const table = viewOf(m.state, 0);
  const mine = table.seats[0]!.hand.map((c) => c.id);
  const unseen = { seat: 1, cardId: table.seats[1]!.hand[0]!.id };
  const specs: ChoiceSpec[] = [
    { kind: 'card', cards: mine },
    { kind: 'mode', modes: ['snapshot', 'rewind'] },
    ...[1, 2, 3].map((count) => ({ kind: 'seats' as const, seats: [1, 2, 3], count })),
    ...[1, 2, 3, 4].map((count) => ({ kind: 'seats' as const, seats: [0, 1, 2, 3], count })),
    ...[1, 2, 3].map((count) => ({ kind: 'seats' as const, seats: [1, 2, 3], count, atLeast: 1 })),
    { kind: 'seats', seats: [1, 2, 3], count: 1, times: 2 },
    { kind: 'target', seats: [0, 1, 2, 3], cards: mine },
  ];
  const base = { id: 1, seat: 0, ms: 1000 };
  const random = dice(5);
  for (const choices of specs) {
    const own: Ask = { ...base, kind: 'action', hit: true, stand: true, battle: [], skill: { choices } };
    const event: Ask = { ...base, kind: 'react', skill: 'beLai', choices, about: null };
    const aboutCard: Ask = { ...event, about: unseen };
    const cancel: Ask = { ...event, skill: 'batBai', against: { seat: 1, skill: 'hackNao' } };
    const steps: PickStep[] = ['reveal', 'erase', 'lend', 'borrow', 'pool', 'take', 'drop', 'toss', 'place', 'puppet'];
    const halfway = steps.map((step): Ask => ({ ...base, kind: 'pick', skill: 'hackNao', step, by: 1, choices, ...(step === 'erase' && { optional: true }) }));
    for (const ask of [own, event, aboutCard, cancel, ...halfway]) {
      const answers = Array.from({ length: 200 }, () => botAnswer(ask, table, random));
      expect(answers.filter((a) => !isLegal(ask, a))).toEqual([]);
      // Sending a card away waits for someone who already stood, and 16 is too good to break up for a cancellation. An ace makes it no better as long as it can hit.
      if (ask !== cancel && !(ask.kind === 'pick' && ask.optional) && (ask !== aboutCard || choices.kind !== 'seats') && (ask.kind === 'pick' || choices.kind !== 'target')) {
        expect(answers.some((a) => a.do === 'skill' || a.do === 'pick'), JSON.stringify(ask)).toBe(true);
      }
    }
  }
});

it('bots get something out of every skill, and out of everything that it can do', () => {
  const used = new Map<SkillId, number>(SKILL_IDS.map((id) => [id, 0]));
  const ways = { 'two talismans': 0, 'a card turned into an ace': 0, 'an ace for somebody': 0, "somebody else's card in the deck": 0, 'cards of a crush': 0, 'an erased card': 0, 'a contract for more': 0, 'a contract for less': 0 };
  for (let seed = 1; seed <= 100; seed++) {
    for (const { output } of playMatch(seed)) {
      for (const { event: e } of output) {
        if (e.t === 'skillUsed' && e.mode !== 'snapshot') used.set(e.skill, used.get(e.skill)! + 1);
        if (e.t === 'talismanSet' && e.count === 2) ways['two talismans']++;
        if (e.t === 'cardTransformed') ways['a card turned into an ace']++;
        if (e.t === 'fakeAdded') ways['an ace for somebody']++;
        if (e.t === 'cardPeeked' && output.some(({ event }) => event.t === 'cardReturned' && event.cardId === e.cardId && event.seat !== e.viewer)) ways["somebody else's card in the deck"]++;
        if (e.t === 'handsTraded') ways['cards of a crush']++;
        if (e.t === 'cardVoided') ways['an erased card']++;
        if (e.t === 'contractStuck' && e.amount !== 0) ways[e.amount > 0 ? 'a contract for more' : 'a contract for less']++;
      }
    }
  }
  expect([...used, ...Object.entries(ways)].filter(([, n]) => n < 20)).toEqual([]);
});

const skills: [SkillId, SkillId, SkillId, SkillId] = ['traHang', 'hackNao', 'traHang', 'traHang'];
/** What a bot in this seat would say now, if chance always fell in the middle. */
const think = (m: Match, seat: number): Answer => botAnswer(askFor(m, seat), viewOf(m.state, seat), () => 0.5);

it('a bot puts a contract where it helps most, and never lets one go to waste', () => {
  const signed = (own: string, next = '', shown = ['5H', '9C']) => {
    const m = rig({ hands: [own, '5H 6H', 'TD 4D', 'TC 9C'], next, skills: ['hackNao', 'traHang', 'traHang', 'traHang'] });
    for (let i = 0; i < next.length / 3; i++) say(m, 0, hit);
    say(m, 0, skill([1, 3]));
    say(m, 1, pickCard(cardId(m, 1, shown[0]!))), say(m, 3, pickCard(cardId(m, 3, shown[1]!)));
    return m;
  };
  const small = signed('TS 6S'); // 16, and 4 more is 20
  expect(think(small, 0)).toMatchObject({ do: 'stick', plus: true });
  say(small, 0, think(small, 0));
  expect(small.table.seats[0]!.hand.reduce((n, c) => n + c.bonus, 0)).toBe(4);
  const bust = signed('TS 6S', '8S'); // 24, and 4 less is 20
  expect(think(bust, 0)).toMatchObject({ do: 'stick', plus: false });
  say(bust, 0, think(bust, 0));
  expect(bust.table.seats[0]!.hand.reduce((n, c) => n + c.bonus, 0)).toBe(-4);
});

it('a bot puts the contract of somebody else where it helps itself', () => {
  const m = rig({ hands: ['TS 6S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['quyNhap', 'hackNao', 'traHang', 'traHang'] });
  say(m, 0, skill([1])), say(m, 0, stand), say(m, 0, pickMode('skill')), say(m, 0, pickSeat(2, 3));
  say(m, 2, pickCard(cardId(m, 2, '4D'))), say(m, 3, pickCard(cardId(m, 3, '9C')));
  const answer = think(m, 0);
  expect([pickContract(cardId(m, 0, 'TS')), pickContract(cardId(m, 0, '6S'))]).toContainEqual(answer); // 16 and 5 are 21
});

it('a bot makes somebody use Giao Kèo when its own hand needs that, and a hit is better otherwise', () => {
  const asked = (own: string, next = '') => {
    const m = rig({ hands: [own, '5H 6H', 'TD 4D', 'TC 9C'], next, skills: ['quyNhap', 'hackNao', 'traHang', 'traHang'] });
    if (next) say(m, 0, hit);
    say(m, 0, skill([1])), say(m, 0, stand);
    return think(m, 0);
  };
  expect(asked('TS 6S', '8S')).toEqual(pickMode('skill')); // 24
  expect(asked('TS 9S')).toEqual(pickMode('hit'));
});

it('a bot erases what puts it over 21, or the best card of the host', () => {
  const m = rig({ hands: ['TS 9S', '5H 6H', 'TD 4D', 'TC 9C'], next: '8S', skills: ['xoaSo', 'hackNao', 'traHang', 'traHang'] });
  say(m, 0, skill('erase'));
  expect(think(m, 0)).toEqual(pickCard(cardId(m, 3, 'TC')));
  const bust = rig({ hands: ['TS 9S', '5H 6H', 'TD 4D', 'TC 9C'], next: '8S', skills: ['xoaSo', 'hackNao', 'traHang', 'traHang'] });
  say(bust, 0, hit);
  say(bust, 0, skill('erase'));
  expect(think(bust, 0)).toEqual(pickCard(cardId(bust, 0, '8S')));
});

it('a bot does not pay for a swap that an erased card makes impossible', () => {
  const m = rig({ hands: ['TS 9S', 'TH KH', 'TD 8D', 'TC 9C'], skills: ['xoaSo', 'chiemHuu', 'traHang', 'traHang'] });
  say(m, 1, pickSeat(2));
  erase(m, 0, cardId(m, 1, 'KH'));
  say(m, 0, stand);
  say(m, 1, skill('court'));
  say(m, 1, swap([cardId(m, 1, 'TH')], [cardId(m, 2, '8D')]));
  for (let i = 0; i < 20; i++) expect(think(m, 1)).not.toMatchObject({ do: 'skill' }); // it knows every card, and could only gain by giving the king
});

it('a bot takes from Lừa Đảo what makes its best hand, and gives up what it needs least', () => {
  const m = rig({ hands: ['6S 5S', '9H 6H', 'TD 4D', 'TC 9C'], skills: ['daoLua', ...skills.slice(1)] as typeof skills });
  say(m, 0, skill([1, 2, 3]));
  expect(think(m, 0)).toEqual(pickCard(cardId(m, 0, '5S'))); // 6 and about 7 is more than 5 and about 7
  say(m, 0, pickCard(cardId(m, 0, '5S')));
  for (const [seat, card] of [[1, '9H'], [2, 'TD'], [3, '9C']] as const) say(m, seat, pickCard(cardId(m, seat, card)));
  const ten = m.table.pool!.cards.find((c) => c.face!.rank === 10)!.id;
  expect(think(m, 0)).toEqual(pickCard(ten));
});

it('a bot lends points when that saves it', () => {
  const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '5S', skills: ['choVay', ...skills.slice(1)] as typeof skills });
  expect(think(m, 0)).not.toMatchObject({ do: 'skill' }); // 18 is fine as it is
  say(m, 0, hit);
  expect(think(m, 0)).toEqual(skill([3])); // 23: three less is 20
});

it('a bot keeps the two best of three, and cancels a skill with the card that was in its way', () => {
  const m = rig({ hands: ['TS 2D', '5H 6H', 'TD 4D', 'TC 9C'], next: '8S 5S', skills: ['batBai', ...skills.slice(1)] as typeof skills });
  expect(think(m, 0)).toEqual(pickCard(cardId(m, 0, '2D')));
  say(m, 0, think(m, 0));
  say(m, 0, stand);
  say(m, 1, skill([1, 2]));
  expect(think(m, 0)).toEqual(pass); // 18, and nobody it has to beat
  const n = rig({ hands: ['TS 2D', '5H 6H', 'TD 4D', 'TC 9C'], next: '8S 5S', skills: ['batBai', ...skills.slice(1)] as typeof skills });
  say(n, 0, think(n, 0));
  say(n, 0, hit);
  say(n, 0, stand);
  say(n, 1, skill([1, 2]));
  expect(think(n, 0)).toEqual(pickCard(cardId(n, 0, '5S'))); // 23 becomes 18
});

it('a bot swaps cards with its crush until both hands are good, and leaves them alone when they are', () => {
  const courting = (mine: string, theirs: string) => {
    const m = rig({ hands: [mine, theirs, 'TD 4D', 'TC 9C'], skills: ['chiemHuu', ...skills.slice(1)] as typeof skills });
    say(m, 0, pickSeat(1));
    say(m, 0, skill('court'));
    return m;
  };
  const m = courting('TS 6S', 'TH 5H');
  expect(think(m, 0)).toEqual(swap([cardId(m, 0, '6S')], [cardId(m, 1, 'TH')])); // 20, and an 11 that can still hit
  expect(think(courting('TS KS', 'JH QH'), 0)).toEqual(pass);
});

it('a bot turns a card into an ace when that saves it, and gives itself one when that is enough', () => {
  const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '5S', skills: ['bienHinh', ...skills.slice(1)] as typeof skills });
  expect(think(m, 0)).toEqual(skill([0])); // 19 for it alone is one more than 18
  say(m, 0, hit);
  expect(think(m, 0)).toEqual(skill(cardId(m, 0, '5S'))); // 23 becomes 19
});

it('a bot hides a card of somebody it has to beat, also out of a dealt xì dách, and says where it goes', () => {
  const m = rig({ hands: ['5S 6S', 'AH KH', 'TD 4D', 'TC 9C'], skills: ['traHang', 'hackNao', 'traHang', 'gatGio'] });
  for (const seat of [0, 2]) say(m, seat, stand);
  expect(m.table.seats[1]!.hand.map((c) => skill(c.id))).toContainEqual(think(m, 3));
  say(m, 3, think(m, 3));
  expect([pickMode('top'), pickMode('bottom')]).toContainEqual(think(m, 3));
});

it('a bot in disguise passes, and never chooses what a disguise cannot do', () => {
  for (const disguise of ['latKeo', 'beLai'] as const) {
    const m = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], next: '7S', skills: ['liDon', ...skills.slice(1)] as typeof skills, disguise });
    say(m, 0, stand);
    say(m, 1, hit);
    expect(think(m, 0)).toEqual(pass);
  }
});

it('a bot knows when a hand has too few points, and that five cards never have', () => {
  const m = rig({ hands: ['2S 2H', '5H 6H', 'TD 4D', 'TC 9C'], next: '2D 2C 3S 3H' });
  for (let i = 0; i < 3; i++) say(m, 0, hit);
  expect(think(m, 0)).toEqual(stand); // 11, and a Ngũ linh
  say(m, 0, hit);
  expect(think(m, 0)).toEqual(hit); // 14 with six cards is worth no more than a bust
  const swapping = (drawn: string) => {
    const n = rig({ hands: ['TS 4S', '5H 6H', 'TD 4D', 'TC 9C'], next: drawn, skills: ['latKeo', ...skills.slice(1)] as typeof skills });
    say(n, 0, stand);
    say(n, 1, hit);
    return [think(n, 0), pickCard(cardId(n, 0, '4S'))];
  };
  const [no] = swapping('5S');
  expect(no).toEqual(pass); // 15 is still too little
  const [yes, four] = swapping('6S');
  expect(yes).toEqual(four);
});
