/** Every answer there is to a question, one after another, for a player who picks from a list instead of tapping. */
import type { ActionAsk, Choice, ChoiceSpec, DraftAsk, PickAsk, ReactAsk, TableAnswer } from './asks.ts';
import type { Seat } from './table.ts';

/** All groups of `least` to `most` of these players, the small ones first. */
function groups(seats: readonly Seat[], least: number, most: number): Seat[][] {
  let bigger: Seat[][] = [[]];
  const all: Seat[][] = [];
  for (let size = 0; size <= most; size++) {
    if (size >= least) all.push(...bigger);
    bigger = bigger.flatMap((group) => seats.slice(group.length === 0 ? 0 : seats.indexOf(group.at(-1)!) + 1).map((seat) => [...group, seat]));
  }
  return all;
}

/** One contract on every card, for more points and for fewer. If it is worth nothing either way, each card is only listed once. */
const waysOf = (amount: number, cards: readonly number[]): { card: number; plus: boolean }[] =>
  cards.flatMap((card) => (amount > 0 ? [true, false] : [true]).map((plus) => ({ card, plus })));

/** Swapping cards can be done in hundreds of ways, so nobody gets a list of those. */
function choicesOf(spec: ChoiceSpec): Choice[] {
  switch (spec.kind) {
    case 'card':
      return spec.cards.map((card) => ({ kind: 'card', card }));
    case 'contract':
      return waysOf(spec.amount, spec.cards).map((way) => ({ kind: 'contract', ...way }));
    case 'mode':
      return spec.modes.map((mode) => ({ kind: 'mode', mode }));
    case 'seats': {
      const uses = Array.from({ length: spec.times ?? 1 }, (_, i) => i + 1);
      return groups(spec.seats, spec.atLeast ?? spec.count, spec.count).flatMap((seats) => uses.map((times) => ({ kind: 'seats', seats, ...(times > 1 && { times }) }) as const));
    }
    case 'target':
      return [...spec.seats.map((seat): Choice => ({ kind: 'seats', seats: [seat] })), ...spec.cards.map((card): Choice => ({ kind: 'card', card }))];
    case 'tags': {
      const whose = [...spec.seats, null];
      return whose.flatMap((plus) => whose.map((minus) => ({ kind: 'tags', plus, minus }) as const));
    }
    case 'exchange':
    case 'swap':
      return [];
  }
}

const sticksOf = ({ contracts }: ActionAsk): TableAnswer[] =>
  (contracts?.amounts ?? []).flatMap((amount, contract) => waysOf(amount, contracts!.cards).map((way) => ({ do: 'stick', contract, ...way }) as const));

/** The order never changes for the same question, so a number is enough to say which one is meant. */
export function answersTo(ask: DraftAsk | ActionAsk | ReactAsk | PickAsk): TableAnswer[] {
  switch (ask.kind) {
    case 'draft':
      return ask.options.map((skill) => ({ do: 'draft', skill }));
    case 'action':
      return [
        ...(ask.hit ? [{ do: 'hit' } as const] : []),
        ...(ask.stand ? [{ do: 'stand' } as const] : []),
        ...ask.battle.map((seat) => ({ do: 'battle', seat }) as const),
        ...('choices' in ask.skill ? choicesOf(ask.skill.choices).map((choice) => ({ do: 'skill', choice }) as const) : []),
        ...sticksOf(ask),
      ];
    case 'react':
    case 'pick': {
      const picks = choicesOf(ask.choices).map((choice) => ({ do: 'pick', choice }) as const);
      return ask.kind === 'react' || ask.optional ? [...picks, { do: 'pass' }] : picks;
    }
  }
}
