import { onEvent, seatsIn, type Ctx, type Skill } from '../skill.ts';
import type { Seat } from '../table.ts';

const targets = (g: Ctx, cardId: number): Seat[] => {
  const holder = g.holderOf(cardId);
  return holder === null ? [] : g.seats().filter((s) => s !== g.me && s !== holder);
};

/** Chí Mạng: when anyone draws, even you, send that card to someone else. */
export const beLai: Skill = {
  id: 'beLai',
  triggers: [
    // Passive: see the top of the deck before the first turn.
    onEvent('playStarted', {
      id: 'beLai.foresee',
      when: () => true,
      run: (g) => g.peekDeck(g.rules.foresight),
    }),
    // The table sees the card stop before anyone is asked about it, whoever that is.
    onEvent('cardDrawn', {
      id: 'beLai.parry',
      when: (g, e) => e.reason === 'hit' && g.uses > 0 && targets(g, e.cardId).length > 0,
      run: (g, e) => g.parry(e.cardId),
    }),
    onEvent('cardDrawn', {
      id: 'beLai.deflect',
      when: (g, e) => e.reason === 'hit' && targets(g, e.cardId).length > 0,
      about: (e) => e.cardId,
      ask: (g, e) => ({ kind: 'seats', seats: targets(g, e.cardId), count: 1 }),
      run: (g, e, choice) => g.move(e.cardId, seatsIn(choice)[0]!),
      otherwise: (g) => g.letGo(),
    }),
  ],
};
