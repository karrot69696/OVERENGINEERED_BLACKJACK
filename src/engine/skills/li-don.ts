import { onEvent, type Skill } from '../skill.ts';

/**
 * Vua Lì Đòn (King of the Beaten): lose to the host, and you are back with a new
 * hand, a new turn and one more battle, in which only half of your hand counts.
 */
export const liDon: Skill = {
  id: 'liDon',
  neverHost: true, // there would be nobody to lose to
  disguises: ['latKeo', 'beLai', 'quayXe'],
  triggers: [
    // By itself, but not for free. So it can be cancelled, and it happens only once.
    onEvent('battleResolved', {
      id: 'liDon.again',
      when: (g, e) => e.foe === g.me && e.winner === e.host && g.uses > 0,
      cost: () => 1,
      run: (g) => g.rematch(),
    }),
  ],
};
