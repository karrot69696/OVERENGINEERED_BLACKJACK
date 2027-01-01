import { cardIds, cardIn, type Ctx, type KnownCard, type Skill } from '../skill.ts';

/** Every card on the table that is not erased yet, your own ones too. */
const erasable = (g: Ctx): KnownCard[] => g.seats().flatMap((s) => g.loose(s));

/**
 * Xoá Sổ: look at every card on the table, and erase one of them. Until the round is over it counts as 0 and stays where it is. Nothing takes it out of that
 * hand and nothing changes it again, which the engine sees to: see `#reachable` and `#loose` in match.ts.
 */
export const xoaSo: Skill = {
  id: 'xoaSo',
  active: {
    prey: (g) => g.seats().filter((s) => g.loose(s).length > 0),
    choices: (g) => (erasable(g).length > 0 ? { kind: 'mode', modes: ['erase'] } : null),
    *run(g) {
      g.peekTable();
      const choice = yield* g.offer({ seat: g.me, step: 'erase', ms: g.rules.answerMs, choices: { kind: 'card', cards: cardIds(erasable(g)) } });
      if (choice) g.erase(cardIn(choice));
    },
  },
  triggers: [],
};
