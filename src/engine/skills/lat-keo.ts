import { cardIds, cardIn, onEvent, ownHand, type Ctx, type Skill } from '../skill.ts';

/** Chí Mạng may already have sent the card elsewhere, even to us. */
const heldByOther = (g: Ctx, cardId: number): boolean => ![null, g.me].includes(g.holderOf(cardId));

/** Đoạt Mệnh: when someone else draws, swap one of your cards for theirs. In your own turn, just take one, for more. */
export const latKeo: Skill = {
  id: 'latKeo',
  active: {
    touches: ownHand,
    price: ({ rules }) => rules.robbery,
    // Nobody misses a card once they have been battled, and theirs lie open.
    choices: ({ me, table }) => {
      const cards = table.seats.flatMap(({ hand, battled }, seat) => (seat === me || battled ? [] : cardIds(hand)));
      return cards.length > 0 ? { kind: 'card', cards } : null;
    },
    run: (g, choice) => g.steal(cardIn(choice)),
  },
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
        e.reason === 'hit' && e.seat !== g.me && g.loose().length > 0 && heldByOther(g, e.cardId),
      about: (e) => e.cardId,
      ask: (g) => ({ kind: 'card', cards: cardIds(g.hand()) }),
      before: (g, e) => g.tie(e.cardId),
      run: (g, e, choice) => g.swap(cardIn(choice), e.cardId),
      otherwise: (g) => g.letGo(),
    }),
  ],
};
