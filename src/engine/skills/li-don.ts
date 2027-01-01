import { cardIds, cardIn, onEvent, ownHand, type Skill } from '../skill.ts';

/**
 * Quyết Đấu: fail to beat the host, and you are back with a new
 * hand, a new turn and one more battle, in which only half of your hand counts.
 */
export const liDon: Skill = {
  id: 'liDon',
  neverHost: true, // there would be nobody to lose to
  disguises: ['latKeo', 'beLai', 'quayXe'],
  triggers: [
    // Cuồng Nộ, before every battle with the host: the mask comes off, and one card may go. For free, so nobody can cancel it. A duel leaves it on.
    onEvent('battleNext', {
      id: 'liDon.rage',
      when: (g, e) => !e.duel && [e.a, e.b].includes(g.me) && !g.table.seats[g.me]!.spoiled,
      *run(g) {
        g.expose(g.me, false);
        g.drawGun();
        if (g.hand().length === 0) return;
        const choice = yield* g.offer({ seat: g.me, step: 'rage', ms: g.rules.answerMs, choices: { kind: 'card', cards: cardIds(g.hand()) } });
        if (choice) g.shootAway(cardIn(choice));
      },
    }),
    // By itself, but not for free. So it can be cancelled, and it happens only once.
    onEvent('battleResolved', {
      id: 'liDon.again',
      touches: ownHand, // two of those tie
      when: (g, e) => e.foe === g.me && e.winner !== g.me && g.uses > 0,
      cost: () => 1,
      run: (g) => g.rematch(),
    }),
  ],
};
