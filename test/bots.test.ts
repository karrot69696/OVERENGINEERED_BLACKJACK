import { expect, it } from 'vitest';
import { botAnswer, isLegal, SKILL_IDS, viewOf, type Answer, type Ask, type ChoiceSpec, type Match, type PickStep, type SkillId } from '../src/engine/index.ts';
import { askFor, cardId, hit, pass, pickCard, rig, say, skill, stand } from './helpers.ts';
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
  ];
  const base = { id: 1, seat: 0, ms: 1000 };
  const random = dice(5);
  for (const choices of specs) {
    const own: Ask = { ...base, kind: 'action', hit: true, stand: true, battle: [], skill: { choices } };
    const event: Ask = { ...base, kind: 'react', skill: 'beLai', choices, about: null };
    const aboutCard: Ask = { ...event, about: unseen };
    const cancel: Ask = { ...event, skill: 'batBai', against: { seat: 1, skill: 'hackNao' } };
    const steps: PickStep[] = ['reveal', 'boost', 'lend', 'borrow', 'pool', 'take', 'drop', 'trade', 'toss', 'expose', 'puppet'];
    const halfway = steps.map((step): Ask => ({ ...base, kind: 'pick', skill: 'hackNao', step, by: 1, choices }));
    for (const ask of [own, event, aboutCard, cancel, ...halfway]) {
      const answers = Array.from({ length: 200 }, () => botAnswer(ask, table, random));
      expect(answers.filter((a) => !isLegal(ask, a))).toEqual([]);
      // Sending a card away waits for someone who already stood, and 16 is too good to break up for a cancellation.
      if (ask !== cancel && (ask !== aboutCard || choices.kind !== 'seats')) {
        expect(answers.some((a) => a.do === 'skill' || a.do === 'pick'), JSON.stringify(ask)).toBe(true);
      }
    }
  }
});

it('bots get something out of every skill', () => {
  const used = new Map<SkillId, number>(SKILL_IDS.map((id) => [id, 0]));
  for (let seed = 1; seed <= 100; seed++) {
    for (const { output } of playMatch(seed)) {
      for (const { event: e } of output) if (e.t === 'skillUsed' && e.mode !== 'snapshot') used.set(e.skill, used.get(e.skill)! + 1);
    }
  }
  expect([...used].filter(([, n]) => n < 20)).toEqual([]);
});

const skills: [SkillId, SkillId, SkillId, SkillId] = ['traHang', 'hackNao', 'traHang', 'traHang'];
/** What a bot in this seat would say now, if chance always fell in the middle. */
const think = (m: Match, seat: number): Answer => botAnswer(askFor(m, seat), viewOf(m.state, seat), () => 0.5);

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
