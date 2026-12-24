import { cardIds, cardIn, type Skill } from '../skill.ts';

/** Gạt Giò (Trip Up): leave one of your cards on top of the deck for whoever draws next. */
export const gatGio: Skill = {
  id: 'gatGio',
  // Passive: your own hits come from the bottom, so you never slip on your own card.
  drawsFrom: 'bottom',
  active: {
    choices: (g) => (g.hand().length > 0 ? { kind: 'card', cards: cardIds(g.hand()) } : null),
    run: (g, choice) => g.returnToDeck(cardIn(choice), 'top'),
  },
  triggers: [],
};
