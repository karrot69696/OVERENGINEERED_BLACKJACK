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
 * A trigger that asks its owner costs a use. One that does not is a passive and
 * is free, unless it says what it costs. Tố Giác can cancel whatever was paid for.
 *
 * `onChange` is for conditions that need constant checking. The engine reads the
 * watched value every time the table settles, whatever caused the change, so no
 * other code has to remember to check it. Watching a yes/no question works too:
 * `onChange((g) => g.table.deckCount <= 10, { when: (_, c) => c.now, ... })`.
 */
import type { Face } from './cards.ts';
import type { AskDraft, Answer, Choice, ChoiceSpec, PickStep } from './asks.ts';
import type { MinigameId } from './minigames/index.ts';
import type { Rules } from './rules.ts';
import type { BonusHand, DebtReason, DeckEnd, Guess, Mode, PointReason, RevealReason, Seat, SkillId, Table, TableCard, TableEvent } from './table.ts';

/** Steps of play. Yields questions and is resumed with the answers, in order. */
export type Flow<T = void> = Generator<AskDraft[], T, Answer[]>;

export type KnownCard = TableCard & { face: Face };

export interface Question {
  seat: Seat;
  step: PickStep;
  choices: ChoiceSpec;
  /** Time to answer. Without it, the usual for a pick. */
  ms?: number;
  /** What happens when the clock runs out. Without it, chance decides. */
  fallback?: Choice;
  /**
   * Quỷ Nhập may be answering for this player, without seeing their cards. Then these are the cards to choose from,
   * because a shorter list would say something about them. If the one they choose will not do, chance picks one that does.
   */
  blind?: number[];
  /** Whom it is about, when that is somebody other than the one who asks. */
  target?: Seat;
  /** The card stays as it is and where it is, so one that Xoá Sổ has erased will do. */
  inPlace?: true;
}

/**
 * Moments that only skills care about. They change nothing on the table, so no browser hears of them.
 *   turnNext      this player's turn is about to start
 *   battleNext    these two are about to compare their hands, in a battle or in a duel
 */
export type Signal = { t: 'turnNext'; seat: Seat } | { t: 'battleNext'; a: Seat; b: Seat; duel?: true };
type Cause = TableEvent | Signal;

/**
 * What a skill can see and do, from its owner's seat.
 *
 * In a disguise the same skill code runs, so the table notices no difference.
 * Only the context is false: it shows its owner nothing, see `#ctx` in match.ts.
 */
export interface Ctx {
  readonly me: Seat;
  readonly table: Readonly<Table>;
  readonly rules: Readonly<Rules>;
  readonly uses: number;
  hand(seat?: Seat): readonly KnownCard[];
  /** The cards of a hand that a skill can still move or change. Not those that Xoá Sổ has erased. */
  loose(seat?: Seat): readonly KnownCard[];
  value(seat?: Seat): number;
  card(cardId: number): KnownCard;
  holderOf(cardId: number): Seat | null;
  seats(): Seat[];
  /** What the owner could do with a snapshot right now. */
  timeModes(): Mode[];
  /** The hand that pays on the spot, if somebody has one that lies open. */
  shows(seat?: Seat): BonusHand | null;

  returnToDeck(cardId: number, to?: DeckEnd): void;
  /** The same with somebody else's card. */
  stash(cardId: number, to: DeckEnd): void;
  /** The same, to the bottom, but Giả Kim Thuật's chemist blasts it there. */
  blast(cardId: number): void;
  /** Hands the owner cards from the top of the deck. Nobody can react to these. */
  draw(count: number): void;
  swap(myCardId: number, theirCardId: number): void;
  move(cardId: number, to: Seat): void;
  /** Stops a card in the middle of the table until it moves on, or until `letGo`. That changes nothing about whose it is. */
  parry(cardId: number): void;
  /** The same, on Đoạt Mệnh's string. */
  tie(cardId: number): void;
  /** Nothing to do if the owner has not stopped a card. */
  letGo(): void;
  /** Somebody else's card, for the owner. */
  steal(cardId: number): void;
  reveal(cardIds: readonly number[], reason: RevealReason): void;
  hide(cardIds: readonly number[]): void;
  /** The owner holds a contract for so many points, until they put it on a card or until their turn is over. The engine sees to both. */
  sign(amount: number): void;
  /** If somebody else decides for the owner, they put the new contract on a card now, or it is gone. */
  stickFor(): Flow;
  /** Moves points from one of the owner's cards to somebody else's. */
  lend(myCardId: number, theirCardId: number, amount: number): void;
  /** Puts cards face-down in the middle, where only the owner sees them. */
  pool(cardIds: readonly number[]): void;
  takeFromPool(cardId: number): void;
  /** Shuffles what is left in the middle and deals these players one card each. */
  dealPool(seats: readonly Seat[]): void;
  peekCard(cardId: number): void;
  /** Every card in somebody's hand, for the owner. */
  peekHand(seat: Seat): void;
  /** And in everybody's. */
  peekTable(): void;
  /** Shows the owner the top of the deck, and waits until they have seen enough. */
  peekDeck(count: number): Flow;
  gainUses(amount: number): void;
  snapshot(): void;
  rewind(): void;
  /** A new hand for the owner, who gets another turn and another battle in which half of it counts. */
  rematch(): void;
  /** Quyết Đấu's gunslinger comes to the owner's side for the battle ahead, unless she is there already. */
  drawGun(): void;
  /** Puts one of the owner's cards at the bottom of the deck, by her hand. */
  shootAway(cardId: number): void;
  /** Everyone plays, the owner too, and the best of them get points. The round goes on where it stopped. */
  minigame(game: MinigameId): Flow;

  /** Can this player's skill answer what others do, for a use that they still have? It goes by what the table believes. */
  reacts(seat: Seat): boolean;
  /** Is there nothing that the owner's skill can do to this player? */
  immune(seat: Seat): boolean;
  /** True the first time in a round that somebody asks for this, and never again. */
  first(what: string): boolean;
  gain(amount: number, reason: PointReason): void;
  /** As much of it as `from` has. */
  owe(from: Seat, to: Seat, amount: number, reason: DebtReason): void;
  /** Quyết Đấu is found out. `spoil` takes away its use as well. */
  expose(seat: Seat, spoil: boolean): void;
  accuse(target: Seat, guess: Guess, right: boolean): void;
  setCrush(target: Seat): void;
  /** From now on everyone knows. */
  showCrush(): void;
  /** The owner sees what the crush has, and may swap as many cards with them as they like. */
  courtship(crush: Seat): Flow;
  /** The owner loses points, as far as they have any. */
  lose(amount: number, reason: 'crush'): void;
  haunt(target: Seat, count: number): void;
  /** Xoá Sổ: worth nothing from now on, and nothing moves it or changes it any more. */
  erase(cardId: number): void;
  addFake(target: Seat): void;
  /** Makes a fake ace out of a card that is there already. */
  transform(cardId: number): void;
  answerDuel(from: Seat, accepted: boolean): void;
  /** Two hands are compared right now, and nobody but those two sees the cards. */
  duel(foe: Seat): Flow;
  /** As the host: a battle for several times the points, if the other side does not back out. */
  battle(foe: Seat, stakes: number): Flow;
  raiseScythe(): void;
  /** Shows the owner the next cards, and lets them take some of those for their own. The last one they take gets Duyên. */
  foretell(count: number): Flow;

  /**
   * Ask several players at once. Play resumes when all of them have answered. The answers come in the order of the questions. One that only a Xì bành could
   * be chosen for is not asked, and has no answer.
   */
  askEach(questions: Question[]): Flow<(Choice | undefined)[]>;
  /** One question that can be left alone. Then this is null. */
  offer(question: Question): Flow<Choice | null>;
}

export type Watched = string | number | boolean;

export interface Change<V extends Watched> {
  was: V;
  now: V;
  /** Everything that happened since the last time the table settled. */
  causes: ReadonlySet<SkillId | 'hit'>;
}

/**
 * Whose hands a skill changes that are not among its choices. While one of them has a Xì bành, it cannot be used. What is among the choices needs nothing:
 * the engine takes a Xì bành off every list, and every erased card, see `#reachable` in match.ts.
 */
type Touches = (g: Ctx) => readonly Seat[];
export const ownHand: Touches = (g) => [g.me];

interface Reaction<Cause> {
  id: string;
  touches?: Touches;
  /** Checked right before the prompt and again before the effect, so it is never stale. */
  when(g: Ctx, cause: Cause): boolean;
  /** The owner's options. Leave this out for passives, which just happen. */
  ask?(g: Ctx, cause: Cause): ChoiceSpec;
  /** The card in question, so the prompt can point at it. */
  about?(cause: Cause): number;
  /** Uses spent. Defaults to 1 when the owner is asked, 0 for passives. */
  cost?(choice?: Choice): number;
  /** What the table sees right before the owner is asked, whoever answers for them. If nothing comes of it, `otherwise` has to undo it. */
  before?(g: Ctx, cause: Cause): void;
  run(g: Ctx, cause: Cause, choice?: Choice): Flow | void;
  /** When nothing came of it: the condition did not hold, the owner let it pass, or somebody cancelled it. */
  otherwise?(g: Ctx, cause: Cause): void;
}

// The cause type is checked where a trigger is defined and erased once it is in the registry.
export type Trigger = Reaction<any> & ({ on: Cause['t'] } | { watch(g: Ctx): Watched });

export function onEvent<T extends Cause['t']>(on: T, reaction: Reaction<Extract<Cause, { t: T }>>): Trigger {
  return { on, ...reaction };
}

export function onChange<V extends Watched>(watch: (g: Ctx) => V, reaction: Reaction<Change<V>>): Trigger {
  return { watch, ...reaction };
}

export interface ActiveSkill {
  touches?: Touches;
  /** Whom it is for, if that is not among the choices. While all of them have a Xì bành, it cannot be used. */
  prey?: Touches;
  /** What somebody who decides for the owner is offered when `choices` has nothing, because that would tell a secret. `run` then has to cope with it. */
  unsaid?(g: Ctx): ChoiceSpec | null;
  /** Every legal target right now, or null when there is none. What the owner cannot pay for is not one. */
  choices(g: Ctx): ChoiceSpec | null;
  /** Uses spent, when that is not always one. Without a choice: the least it can cost. */
  price?(g: Ctx, choice?: Choice): number;
  /** The same, when some of it is free. */
  cost?(choice?: Choice): number;
  run(g: Ctx, choice: Choice): Flow | void;
}

/** An answer to somebody else's skill between paying for it and its effect. Costs a use, and cancels it. */
export interface Counter {
  when(g: Ctx): boolean;
  ask(g: Ctx): ChoiceSpec;
  run(g: Ctx, choice: Choice): void;
}

/** How often it can be used is in rules.ts, with every other number. */
export interface Skill {
  id: SkillId;
  active?: ActiveSkill;
  counter?: Counter;
  /** Where the owner's hits come from, when that is not the top. */
  drawsFrom?: DeckEnd;
  /** The host is never dealt this. Neither is anyone who keeps their skill, because everyone hosts in turn. */
  neverHost?: true;
  /** Until it is used, everyone else is told that it is one of these. */
  disguises?: readonly SkillId[];
  /** Skills that can do nothing to whoever has this one. */
  immune?: readonly SkillId[];
  /** Nobody can cancel it. */
  unstoppable?: true;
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
/** For how many uses. */
export const timesIn = (choice: Choice | undefined): number => (choice?.kind === 'seats' ? (choice.times ?? 1) : 1);
export function modeIn(choice: Choice | undefined): Mode {
  if (choice?.kind !== 'mode') throw new Error('expected a mode choice');
  return choice.mode;
}

export const cardIds = (cards: readonly TableCard[]): number[] => cards.map((c) => c.id);
