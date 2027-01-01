import { cardValue } from '../cards.ts';
import { cardIds, cardIn, ownHand, seatsIn, type Ctx, type KnownCard, type Skill } from '../skill.ts';

/** An ace is worth 1 here, and no card may drop below that. */
const lendable = (g: Ctx): KnownCard[] => g.hand().filter((c) => cardValue(c, 1) - g.rules.loan >= 1);

/**
 * Nợ Máu: you and somebody else each show a card, and
 * points move from yours to theirs. Never to the same player twice in a row.
 */
export const choVay: Skill = {
  id: 'choVay',
  active: {
    touches: ownHand,
    choices: (g) => {
      const { lentTo } = g.table.seats[g.me]!;
      const seats = g.seats().filter((s) => s !== g.me && s !== lentTo && g.loose(s).length > 0);
      return seats.length > 0 && lendable(g).length > 0 ? { kind: 'seats', seats, count: 1 } : null;
    },
    *run(g, choice) {
      const [borrower] = seatsIn(choice) as [number];
      const picks = yield* g.askEach([
        { seat: g.me, step: 'lend', choices: { kind: 'card', cards: cardIds(lendable(g)) }, blind: cardIds(g.hand()) },
        { seat: borrower, step: 'borrow', choices: { kind: 'card', cards: cardIds(g.loose(borrower)) } },
      ]);
      const pair = picks.map(cardIn) as [number, number];
      const wereHidden = pair.filter((id) => !g.card(id).faceUp);
      g.reveal(pair, 'skill');
      g.lend(...pair, g.rules.loan);
      g.hide(wereHidden);
    },
  },
  triggers: [],
};
