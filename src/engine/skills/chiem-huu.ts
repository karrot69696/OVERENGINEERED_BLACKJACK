import { cardIds, cardIn, onEvent, seatsIn, type Ctx, type Question, type Skill } from '../skill.ts';
import type { Seat } from '../table.ts';

const crushOf = (g: Ctx): Seat | null => g.table.seats[g.me]!.crush?.seat ?? null;
const canSwap = (g: Ctx, crush: Seat | null): crush is Seat => crush !== null && g.hand().length > 0 && g.hand(crush).length > 0;

/** A player has one battle left until they have had it. The host has one with everyone who has not. */
const stillToBattle = ({ me, table: { host, seats } }: Ctx): boolean =>
  me === host ? seats.some((s, seat) => seat !== host && s.status !== 'out' && !s.battled) : !seats[me]!.battled;

const give = (g: Ctx, seat: Seat): Question => ({ seat, step: 'trade', ms: g.rules.answerMs, choices: { kind: 'card', cards: cardIds(g.hand(seat)) } });

/** Chiếm Hữu: a secret crush. Their victories pay you too, and your cards are theirs. */
export const chiemHuu: Skill = {
  id: 'chiemHuu',
  active: {
    choices: (g) => (canSwap(g, crushOf(g)) ? { kind: 'card', cards: cardIds(g.hand()) } : null),
    *run(g, choice) {
      const crush = crushOf(g);
      if (!canSwap(g, crush)) return; // cancelling somebody can cost a last card
      g.showCrush();
      const [theirs] = yield* g.askEach([give(g, crush)]);
      g.swapOpen(cardIn(choice), cardIn(theirs));
    },
  },
  triggers: [
    onEvent('handsDealt', {
      id: 'chiemHuu.choose',
      when: (g) => g.table.seats[g.me]!.status !== 'out',
      *run(g) {
        const seats = g.seats().filter((s) => s !== g.me && g.table.seats[s]!.status !== 'out');
        if (seats.length === 0) return;
        const [chosen] = yield* g.askEach([{ seat: g.me, step: 'crush', ms: g.rules.answerMs, choices: { kind: 'seats', seats, count: 1 } }]);
        g.setCrush(seatsIn(chosen)[0]!);
      },
    }),
    onEvent('battleClosed', {
      id: 'chiemHuu.proud',
      once: true,
      when: (g, e) => e.foe === crushOf(g) && e.winner === e.foe,
      run(g) {
        g.showCrush();
        g.gain(g.rules.crushPoints, 'crush');
      },
    }),
    onEvent('battleClosed', {
      id: 'chiemHuu.console',
      once: true,
      when: (g, e) => e.winner !== null && [e.host, e.foe].some((s) => s === crushOf(g) && s !== e.winner) && stillToBattle(g) && canSwap(g, crushOf(g)),
      *run(g) {
        const crush = crushOf(g)!;
        g.showCrush();
        const [mine, theirs] = yield* g.askEach([give(g, g.me), give(g, crush)]);
        g.swapOpen(cardIn(mine), cardIn(theirs));
      },
    }),
  ],
};
