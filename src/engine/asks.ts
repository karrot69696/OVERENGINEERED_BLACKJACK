/** Questions the engine puts to players, and the answers it accepts. */
import type { Face } from './cards.ts';
import type { Mode, Seat, SkillId } from './table.ts';

/** What a player has to choose from. The engine lists every legal option up front. */
export type ChoiceSpec =
  | { kind: 'card'; cards: number[] }
  /** Exactly `count` players, or anything from `atLeast` up to that. `times`: for how many uses at most, where more of them do more. */
  | { kind: 'seats'; seats: Seat[]; count: number; atLeast?: number; times?: number }
  /** One of these players or one of these cards. */
  | { kind: 'target'; seats: Seat[]; cards: number[] }
  | { kind: 'mode'; modes: Mode[] }
  /** Some of these for as many of the next `count` cards of the deck, and where each of the cards goes that are left. */
  | { kind: 'exchange'; cards: number[]; count: number }
  /** Cards of one hand for as many of another. */
  | { kind: 'swap'; mine: number[]; theirs: number[] }
  /** Points to add to one of these hands, and to take off one of them. */
  | { kind: 'tags'; seats: Seat[]; amount: number }
  /** A contract for so many points, to put on one of these cards. */
  | { kind: 'contract'; cards: number[]; amount: number };

export type Choice =
  | { kind: 'card'; card: number }
  /** `times`: for so many uses, when that is not one. */
  | { kind: 'seats'; seats: Seat[]; times?: number }
  | { kind: 'mode'; mode: Mode }
  /**
   * As many of the one as of the other. `take` counts from the top of the deck, and the last one gets Duyên. Each card that is given lies where the one was
   * that is taken for it. `top` and `bottom` say where every one of those places ends up, in the order in which the deck has them: the next card comes
   * first, and the very last card of the deck last.
   */
  | { kind: 'exchange'; give: number[]; take: number[]; top: number[]; bottom: number[] }
  /** As many of the one as of the other, pair by pair. */
  | { kind: 'swap'; give: number[]; take: number[] }
  /** Either of them can stay unused. */
  | { kind: 'tags'; plus: Seat | null; minus: Seat | null }
  /** For more points or for fewer. */
  | { kind: 'contract'; card: number; plus: boolean };

/** 'invincible' and 'erased': there would be something to choose, if a Xì bành could be touched, or a card that Xoá Sổ has erased. */
export type SkillBlock = 'reactiveOnly' | 'automatic' | 'noUses' | 'fewUses' | 'noTarget' | 'invincible' | 'erased';

/** Before the cards are dealt: which skill to play this round with. Nobody else is offered any of these. */
export interface DraftAsk {
  id: number;
  kind: 'draft';
  seat: Seat;
  ms: number;
  options: SkillId[];
}

/** Your turn: skill, hit, then stand (players) or battle (host). */
export interface ActionAsk {
  id: number;
  kind: 'action';
  seat: Seat;
  ms: number;
  hit: boolean;
  stand: boolean;
  battle: Seat[];
  skill: { choices: ChoiceSpec } | { blocked: SkillBlock };
  /** Giao Kèo: the contracts they hold, and the cards that one can go on. That is free, and not a use of the skill. */
  contracts?: { amounts: number[]; cards: number[] };
}

/** Something happened that your skill can respond to. Passing is always allowed. */
export interface ReactAsk {
  id: number;
  kind: 'react';
  seat: Seat;
  ms: number;
  skill: SkillId;
  choices: ChoiceSpec;
  /** The card that set this off, if there was one, and whoever holds it now. */
  about: { seat: Seat; cardId: number } | null;
  /** The skill that could be cancelled, and whose it is. */
  against?: { seat: Seat; skill: SkillId };
  /** Quỷ Nhập answers this for somebody else: what they do first, or whether their skill reacts. */
  puppet?: Seat;
  /** Only for show, see `Disguise`. The choices are what the disguise can really do, which may be nothing. */
  decoy?: true;
}

/** A skill already in progress needs a decision. No passing. */
export interface PickAsk {
  id: number;
  kind: 'pick';
  seat: Seat;
  ms: number;
  skill: SkillId;
  step: PickStep;
  by: Seat;
  choices: ChoiceSpec;
  /** What the rules pick when the clock runs out. Without it, chance decides. */
  fallback?: Choice;
  /** This one can be skipped, and is when the clock runs out. */
  optional?: true;
  /** Tiên Tri: the next cards of the deck, the very next one first. */
  faces?: (Face | null)[];
  /** Quỷ Nhập answers this for somebody else. */
  puppet?: Seat;
  /** Suy Luận: whom it is about. */
  target?: Seat;
}

export type PickStep =
  | 'reveal' // Giao Kèo: a card to show
  | 'stick' // Giao Kèo, when Quỷ Nhập made somebody use it: where the new contract goes
  | 'erase' // Xoá Sổ: the card to erase, out of every card on the table
  | 'lend' // Nợ Máu: the card that gives
  | 'borrow' // Nợ Máu: the card that gets
  | 'pool' // Lừa Đảo: a card to put in
  | 'take' // Lừa Đảo: the card to take out
  | 'drop' // Tố Giác: one of three to give up
  | 'crush' // Chiếm Hữu: whom
  | 'swap' // Chiếm Hữu: which cards change places
  | 'puppet' // Quỷ Nhập: what somebody else's skill is aimed at
  | 'duel' // Khô Máu: accept, or pay to get out of it
  | 'stake' // Khô Máu as the host: the same for a battle
  | 'tags' // Khô Máu: points for either hand
  | 'rage' // Quyết Đấu: a card to get rid of before a battle
  | 'claim' // Án Tử: a card that was cut off
  | 'give' // Án Tử: the card to leave for it
  | 'guess' // Suy Luận: what to accuse them of
  | 'toss' // Suy Luận, right: a card to get rid of
  | 'place' // Giấu Bài: where somebody else's card goes
  | 'exchange'; // Tiên Tri: which cards change places

/** Cards only you may see. The table waits until you pass, which here means "seen enough". */
export interface LookAsk {
  id: number;
  kind: 'look';
  seat: Seat;
  ms: number;
  skill: SkillId;
  /** The next card comes first. */
  faces: (Face | null)[];
  /** Only for show, see `Disguise`. The faces are all null. */
  decoy?: true;
}

/** Questions that somebody answers by choosing something at the table. */
export type TableAsk = DraftAsk | ActionAsk | ReactAsk | PickAsk | LookAsk;

/**
 * Everyone plays a minigame at the same time. What they do in it never gets here, only the score, and that comes from the
 * room, which watches them play. No browser may send this answer.
 */
export interface GameAsk {
  id: number;
  kind: 'game';
  seat: Seat;
  /** The countdown and the game together. Nothing stretches this. */
  ms: number;
  skill: SkillId;
}

export type Ask = TableAsk | GameAsk;
export type AskDraft = Omit<DraftAsk, 'id'> | Omit<ActionAsk, 'id'> | Omit<ReactAsk, 'id'> | Omit<PickAsk, 'id'> | Omit<LookAsk, 'id'> | Omit<GameAsk, 'id'>;

export type TableAnswer =
  | { do: 'draft'; skill: SkillId }
  | { do: 'hit' }
  | { do: 'stand' }
  | { do: 'battle'; seat: Seat }
  | { do: 'skill'; choice: Choice }
  /** Giao Kèo: the contract with this number goes on a card, for more points or for fewer. */
  | { do: 'stick'; contract: number; card: number; plus: boolean }
  | { do: 'pick'; choice: Choice }
  | { do: 'pass' };
export type Answer = TableAnswer | { do: 'score'; score: number };

export function choiceFits(spec: ChoiceSpec, choice: Choice): boolean {
  switch (spec.kind) {
    case 'card':
      return choice.kind === 'card' && spec.cards.includes(choice.card);
    case 'contract':
      return choice.kind === 'contract' && spec.cards.includes(choice.card);
    case 'mode':
      return choice.kind === 'mode' && spec.modes.includes(choice.mode);
    case 'target':
      return choice.kind === 'card' ? spec.cards.includes(choice.card) : choice.kind === 'seats' && choice.times === undefined && choice.seats.length === 1 && spec.seats.includes(choice.seats[0]!);
    case 'exchange': {
      if (choice.kind !== 'exchange') return false;
      const places = [...Array(spec.count).keys()];
      const left = [...choice.top, ...choice.bottom];
      return paired(choice, spec.cards, places) && left.length === spec.count && places.every((i) => left.includes(i));
    }
    case 'swap':
      return choice.kind === 'swap' && choice.give.length > 0 && paired(choice, spec.mine, spec.theirs);
    case 'tags':
      return choice.kind === 'tags' && [choice.plus, choice.minus].every((s) => s === null || spec.seats.includes(s));
    case 'seats':
      return choice.kind === 'seats' && enough(spec, choice.seats) && choice.seats.every((s) => spec.seats.includes(s)) && fewEnough(spec, choice.times);
  }
}

const fewEnough = ({ times: most = 1 }: { times?: number }, times = 1): boolean => Number.isInteger(times) && times >= 1 && times <= most;

/** As many of the one as of the other, and nothing twice. */
function paired({ give, take }: { give: readonly number[]; take: readonly number[] }, from: readonly number[], to: readonly number[]): boolean {
  const some = (chosen: readonly number[], all: readonly number[]): boolean => new Set(chosen).size === chosen.length && chosen.every((x) => all.includes(x));
  return give.length === take.length && some(give, from) && some(take, to);
}

/** As many different players as the question wants. */
export function enough({ count, atLeast = count }: Extract<ChoiceSpec, { kind: 'seats' }>, seats: readonly Seat[]): boolean {
  return seats.length >= atLeast && seats.length <= count && new Set(seats).size === seats.length;
}

/** The one place legality is decided. The client uses it to enable buttons, the server to enforce. */
export function isLegal(ask: Ask, answer: Answer): boolean {
  if (ask.kind === 'action') {
    switch (answer.do) {
      case 'hit':
        return ask.hit;
      case 'stand':
        return ask.stand;
      case 'battle':
        return ask.battle.includes(answer.seat);
      case 'skill':
        return 'choices' in ask.skill && choiceFits(ask.skill.choices, answer.choice);
      case 'stick':
        return ask.contracts?.amounts[answer.contract] !== undefined && ask.contracts.cards.includes(answer.card);
      default:
        return false;
    }
  }
  if (ask.kind === 'draft') return answer.do === 'draft' && ask.options.includes(answer.skill);
  if (ask.kind === 'look') return answer.do === 'pass';
  if (ask.kind === 'game') return answer.do === 'score' && Number.isSafeInteger(answer.score) && answer.score >= 0;
  if (answer.do === 'pass') return ask.kind === 'react' || ask.optional === true;
  return answer.do === 'pick' && choiceFits(ask.choices, answer.choice);
}

/** What happens when the clock runs out: stand, battle the next player in line, pass, score nothing, take any skill, or pick what the rules say. */
export function timeoutAnswer(ask: Ask, random: () => number): Answer {
  if (ask.kind === 'react' || ask.kind === 'look' || (ask.kind === 'pick' && ask.optional)) return { do: 'pass' };
  if (ask.kind === 'game') return { do: 'score', score: 0 };
  if (ask.kind === 'draft') return { do: 'draft', skill: ask.options[Math.floor(random() * ask.options.length)]! };
  if (ask.kind === 'action') {
    return ask.stand ? { do: 'stand' } : { do: 'battle', seat: ask.battle[0]! };
  }
  return { do: 'pick', choice: ask.fallback ?? randomChoice(ask.choices, random) };
}

export function randomChoice(spec: ChoiceSpec, random: () => number): Choice {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;
  const some = (from: readonly number[], n: number): number[] => {
    const left = [...from];
    return Array.from({ length: n }, () => left.splice(Math.floor(random() * left.length), 1)[0]!);
  };
  switch (spec.kind) {
    case 'card':
      return { kind: 'card', card: pick(spec.cards) };
    case 'contract':
      return { kind: 'contract', card: pick(spec.cards), plus: spec.amount === 0 || random() < 0.5 };
    case 'mode':
      return { kind: 'mode', mode: pick(spec.modes) };
    case 'target': {
      const i = Math.floor(random() * (spec.seats.length + spec.cards.length));
      return i < spec.seats.length ? { kind: 'seats', seats: [spec.seats[i]!] } : { kind: 'card', card: spec.cards[i - spec.seats.length]! };
    }
    case 'exchange': {
      const places = [...Array(spec.count).keys()];
      const n = Math.floor(random() * (1 + Math.min(spec.cards.length, spec.count)));
      const left = some(places, spec.count);
      const sunk = Math.floor(random() * (spec.count + 1));
      return { kind: 'exchange', give: some(spec.cards, n), take: some(places, n), top: left.slice(sunk), bottom: left.slice(0, sunk) };
    }
    case 'swap': {
      const n = 1 + Math.floor(random() * Math.min(spec.mine.length, spec.theirs.length));
      return { kind: 'swap', give: some(spec.mine, n), take: some(spec.theirs, n) };
    }
    case 'tags':
      return { kind: 'tags', plus: pick([null, ...spec.seats]), minus: pick([null, ...spec.seats]) };
    case 'seats': {
      const left = spec.seats.slice();
      const seats: Seat[] = [];
      const { count, atLeast = count } = spec;
      const wanted = atLeast + Math.floor(random() * (count - atLeast + 1));
      while (seats.length < wanted) {
        seats.push(left.splice(Math.floor(random() * left.length), 1)[0]!);
      }
      const times = 1 + Math.floor(random() * (spec.times ?? 1));
      return { kind: 'seats', seats, ...(times > 1 && { times }) };
    }
  }
}
