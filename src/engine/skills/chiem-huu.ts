import { onEvent, seatsIn, type Ctx, type Skill } from '../skill.ts';
import type { Seat } from '../table.ts';

const crushOf = (g: Ctx): Seat | null => g.table.seats[g.me]!.crush?.seat ?? null;
/** Nobody misses a card once they have been battled. */
const canSwap = (g: Ctx, crush: Seat | null): crush is Seat => crush !== null && !g.table.seats[crush]!.battled && g.loose().length > 0 && g.loose(crush).length > 0;

const court = { kind: 'mode' as const, modes: ['court' as const] };
/** Who can be one. The host cannot, because what a crush gets is what they get from the host. */
const lovable = (g: Ctx): Seat[] => g.seats().filter((s) => s !== g.me && s !== g.table.host);
/** Both hands change, or neither. */
const bothHands = (g: Ctx): Seat[] => [g.me, crushOf(g)].filter((s) => s !== null);
/** Their cards are yours to look through. Cancelling somebody can cost a last card, so there may be nothing left to swap. */
function* visit(g: Ctx) {
  const crush = crushOf(g);
  if (!canSwap(g, crush)) return;
  g.showCrush();
  yield* g.courtship(crush);
}

/** Chiếm Hữu: a secret crush. Your cards are theirs and theirs are yours, and so is what they get from the host. */
export const chiemHuu: Skill = {
  id: 'chiemHuu',
  active: {
    touches: bothHands,
    prey: (g) => (crushOf(g) === null ? lovable(g) : []), // nobody was left to pick
    choices: (g) => (canSwap(g, crushOf(g)) ? court : null),
    /** A hand without cards, or with nothing but an erased one, or a Xì bành is there for all to see. */
    unsaid: (g) => (g.table.seats[g.me]!.crush?.shown === false && g.loose().length > 0 ? court : null),
    run: visit,
  },
  triggers: [
    onEvent('handsDealt', {
      id: 'chiemHuu.choose',
      when: () => true,
      *run(g) {
        const [chosen] = yield* g.askEach([{ seat: g.me, step: 'crush', ms: g.rules.answerMs, choices: { kind: 'seats', seats: lovable(g), count: 1 } }]);
        if (chosen) g.setCrush(seatsIn(chosen)[0]!); // or they all have a Xì bành
      },
    }),
    // Right before the first time they have to show their cards, whoever that is against.
    onEvent('battleNext', {
      id: 'chiemHuu.rescue',
      touches: bothHands,
      when: (g, e) => [e.a, e.b].some((s) => s === crushOf(g) && !g.table.seats[s]!.met) && canSwap(g, crushOf(g)),
      ask: () => court,
      run: visit,
    }),
    // A crush never hosts, so whatever a battle brings them comes from beating the host or from a tie.
    onEvent('pointsGained', {
      id: 'chiemHuu.proud',
      when: (g, e) => e.seat === crushOf(g) && (e.reason === 'battle' || e.reason === 'tie'),
      run(g, e) {
        g.showCrush();
        g.gain(e.amount, 'crush');
      },
    }),
    onEvent('battleResolved', {
      id: 'chiemHuu.heartbreak',
      when: (g, e) => e.foe === crushOf(g) && e.winner === e.host,
      run(g) {
        g.showCrush();
        g.lose(g.rules.heartbreak, 'crush');
      },
    }),
  ],
};
