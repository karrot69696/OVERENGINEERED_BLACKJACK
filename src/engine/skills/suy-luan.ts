import { battleValue, BUST_OVER } from '../cards.ts';
import { cardIds, cardIn, modeIn, seatsIn, type Ctx, type Question, type Skill } from '../skill.ts';
import type { Guess, Seat } from '../table.ts';

/** Nobody can be accused twice, and nobody whose cards everyone has seen: then there is nothing to guess. */
const suspects = (g: Ctx): Seat[] =>
  g.seats().filter((s) => {
    const { status, battled, hand } = g.table.seats[s]!;
    return s !== g.me && status !== 'out' && !battled && hand.some((c) => !c.faceUp) && !g.table.seats[g.me]!.accused.includes(s);
  });

const isRight = (g: Ctx, target: Seat, guess: Guess): boolean => {
  const { skill, halved } = g.table.seats[target]!;
  if (guess === 'liar') return skill === 'liDon';
  return battleValue(g.hand(target), halved).value > BUST_OVER === (guess === 'bust');
};

const one = (g: Ctx, step: 'toss' | 'expose', cards: number[]): Question => ({ seat: g.me, step, ms: g.rules.answerMs, choices: { kind: 'card', cards } });

/** Suy Luận: say what somebody is hiding. Everyone hears whether you are right. */
export const suyLuan: Skill = {
  id: 'suyLuan',
  active: {
    choices: (g) => {
      const seats = suspects(g);
      return seats.length > 0 ? { kind: 'seats', seats, count: 1 } : null;
    },
    *run(g, choice) {
      const [target] = seatsIn(choice) as [number];
      const { skill, disguise } = g.table.seats[target]!;
      // Always the same three, unless everyone has seen through them already.
      const modes: Guess[] = skill === 'liDon' && !disguise ? ['bust', 'alive'] : ['bust', 'alive', 'liar'];
      const [said] = yield* g.askEach([{ seat: g.me, step: 'guess', ms: g.rules.answerMs, choices: { kind: 'mode', modes }, target }]);
      const guess = modeIn(said) as Guess;
      const right = isRight(g, target, guess);
      g.accuse(target, guess, right);
      if (!right) {
        const hidden = cardIds(g.hand().filter((c) => !c.faceUp));
        if (hidden.length === 0) return;
        const [shown] = yield* g.askEach([one(g, 'expose', hidden)]);
        return g.reveal([cardIn(shown)], 'expose');
      }
      if (guess === 'bust') return g.owe(target, g.me, g.rules.stealPoints, 'steal');
      // Where Quỷ Nhập is about, it can find a disguise out for free. So then that is worth less, and spoils nothing.
      const easy = g.table.seats.some((s) => s.skill === 'quyNhap');
      if (guess === 'liar') g.expose(target, !easy);
      if ((guess === 'liar' && !easy) || g.hand().length === 0) return;
      const [tossed] = yield* g.askEach([one(g, 'toss', cardIds(g.hand()))]);
      g.returnToDeck(cardIn(tossed));
    },
  },
  triggers: [],
};
