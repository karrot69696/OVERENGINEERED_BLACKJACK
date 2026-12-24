/**
 * How skills plug into the game.
 *
 * A skill is data plus small effects. It says what it listens for, under what
 * condition, what the owner may choose, and what then happens. The engine does
 * the rest: ordering, prompting, paying uses and re-checking the condition.
 *
 * There are two kinds of trigger:
 *   onEvent('cardDrawn', ...)        something happened
 *   onChange((g) => g.value(), ...)  something about the table is now different
 *
 * `onChange` is for conditions that need constant checking. The engine reads the
 * watched value every time the table settles, whatever caused the change, so no
 * other code has to remember to check it. Watching a yes/no question works too:
 * `onChange((g) => g.table.deckCount <= 10, { when: (_, c) => c.now, ... })`.
 */
import type { Face } from './cards.ts';
import type { AskDraft, Answer, Choice, ChoiceSpec, PickAsk } from './asks.ts';
import type { EventOf, Mode, RevealReason, Seat, SkillId, Table, TableCard, TableEvent } from './table.ts';

/** Steps of play. Yields questions and is resumed with the answers, in order. */
export type Flow<T = void> = Generator<AskDraft[], T, Answer[]>;

export type KnownCard = TableCard & { face: Face };

/** What a skill can see and do, from its owner's seat. */
export interface Ctx {
  readonly me: Seat;
  readonly table: Readonly<Table>;
  readonly uses: number;
  hand(seat?: Seat): readonly KnownCard[];
  value(seat?: Seat): number;
  card(cardId: number): KnownCard;
  holderOf(cardId: number): Seat | null;
  seats(): Seat[];
  /** What the owner could do with a snapshot right now. */
  timeModes(): Mode[];

  returnToDeck(cardId: number): void;
  swap(myCardId: number, theirCardId: number): void;
  move(cardId: number, to: Seat): void;
  reveal(cardIds: readonly number[], reason: RevealReason): void;
  hide(cardIds: readonly number[]): void;
  boost(cardId: number, amount: number): void;
  peekCard(cardId: number): void;
  /** Shows the owner the top of the deck, and waits until they have seen enough. */
  peekDeck(count: number): Flow;
  gainUses(amount: number): void;
  snapshot(): void;
  rewind(): void;

  /** Ask several players at once. Play resumes when all of them have answered. */
  askEach(questions: { seat: Seat; step: PickAsk['step']; choices: ChoiceSpec }[]): Flow<Choice[]>;
}

export type Watched = string | number | boolean;

export interface Change<V extends Watched> {
  was: V;
  now: V;
  /** Everything that happened since the last time the table settled. */
  causes: ReadonlySet<SkillId | 'hit'>;
}

interface Reaction<Cause> {
  id: string;
  /** Checked right before the prompt and again before the effect, so it is never stale. */
  when(g: Ctx, cause: Cause): boolean;
  /** The owner's options. Leave this out for passives, which just happen. */
  ask?(g: Ctx, cause: Cause): ChoiceSpec;
  /** The card in question, so the prompt can point at it. */
  about?(cause: Cause): number;
  /** Uses spent. Defaults to 1 when the owner is asked, 0 for passives. */
  cost?(choice: Choice): number;
  run(g: Ctx, cause: Cause, choice?: Choice): Flow | void;
}

// The cause type is checked where a trigger is defined and erased once it is in the registry.
export type Trigger = Reaction<any> & ({ on: TableEvent['t'] } | { watch(g: Ctx): Watched });

export function onEvent<T extends TableEvent['t']>(on: T, reaction: Reaction<EventOf<T>>): Trigger {
  return { on, ...reaction };
}

export function onChange<V extends Watched>(watch: (g: Ctx) => V, reaction: Reaction<Change<V>>): Trigger {
  return { watch, ...reaction };
}

export interface ActiveSkill {
  /** Every legal target right now, or null when there is none. */
  choices(g: Ctx): ChoiceSpec | null;
  cost?(choice: Choice): number;
  run(g: Ctx, choice: Choice): Flow | void;
}

export interface Skill {
  id: SkillId;
  uses: number;
  active?: ActiveSkill;
  triggers: Trigger[];
}

// Answers are validated against the ChoiceSpec before a skill sees them, so a
// mismatch here means the skill asked for one thing and read another.
export function cardIn(choice: Choice | undefined): number {
  if (choice?.kind !== 'card') throw new Error('expected a card choice');
  return choice.card;
}
export function seatsIn(choice: Choice | undefined): Seat[] {
  if (choice?.kind !== 'seats') throw new Error('expected a seat choice');
  return choice.seats;
}
export function modeIn(choice: Choice | undefined): Mode {
  if (choice?.kind !== 'mode') throw new Error('expected a mode choice');
  return choice.mode;
}

export const cardIds = (cards: readonly TableCard[]): number[] => cards.map((c) => c.id);
