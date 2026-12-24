import { cardIds, cardIn, onEvent, type Ctx, type Skill } from '../skill.ts';

/** Bẻ Lái may already have sent the card elsewhere, even to us. */
const heldByOther = (g: Ctx, cardId: number): boolean => ![null, g.me].includes(g.holderOf(cardId));

/** Lật Kèo (Fatal Deal): when someone else draws, swap one of your cards for theirs. */
export const latKeo: Skill = {
  id: 'latKeo',
  uses: 3,
  triggers: [
    // Passive: you always see what others draw, even with no uses left.
    onEvent('cardDrawn', {
      id: 'latKeo.peek',
      when: (g, e) => e.reason === 'hit' && e.seat !== g.me,
      run: (g, e) => g.peekCard(e.cardId),
    }),
    onEvent('cardDrawn', {
      id: 'latKeo.swap',
      when: (g, e) =>
        e.reason === 'hit' && e.seat !== g.me && g.hand().length > 0 && heldByOther(g, e.cardId),
      about: (e) => e.cardId,
      ask: (g) => ({ kind: 'card', cards: cardIds(g.hand()) }),
      run: (g, e, choice) => g.swap(cardIn(choice), e.cardId),
    }),
  ],
};
