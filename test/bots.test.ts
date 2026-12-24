import { expect, it } from 'vitest';
import { botAnswer, isLegal, viewOf, type Ask, type ChoiceSpec } from '../src/engine/index.ts';
import { rig } from './helpers.ts';
import { dice } from './simulate.ts';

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
  ];
  const base = { id: 1, seat: 0, ms: 1000 };
  const random = dice(5);
  for (const choices of specs) {
    const own: Ask = { ...base, kind: 'action', hit: true, stand: true, battle: [], skill: { choices } };
    const event: Ask = { ...base, kind: 'react', skill: 'beLai', choices, about: null };
    const aboutCard: Ask = { ...event, about: unseen };
    const halfway: Ask = { ...base, kind: 'pick', skill: 'hackNao', step: 'reveal', by: 1, choices };
    for (const ask of [own, event, aboutCard, halfway]) {
      const answers = Array.from({ length: 200 }, () => botAnswer(ask, table, random));
      expect(answers.filter((a) => !isLegal(ask, a))).toEqual([]);
      // Sending a card away waits for someone who already stood, so there passing every time is right.
      if (ask !== aboutCard || choices.kind !== 'seats') {
        expect(answers.some((a) => a.do === 'skill' || a.do === 'pick'), JSON.stringify(ask)).toBe(true);
      }
    }
  }
});
