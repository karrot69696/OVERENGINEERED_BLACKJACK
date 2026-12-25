/** Questions the engine puts to players, and the answers it accepts. */
import type { Face } from './cards.ts';
import type { Mode, Seat, SkillId } from './table.ts';

/** What a player has to choose from. The engine lists every legal option up front. */
export type ChoiceSpec =
  | { kind: 'card'; cards: number[] }
  /** Exactly `count` players, or anything from `atLeast` up to that. */
  | { kind: 'seats'; seats: Seat[]; count: number; atLeast?: number }
  | { kind: 'mode'; modes: Mode[] }
  /** So many cards, to be laid out in two rows. */
  | { kind: 'sort'; count: number };

export type Choice =
  | { kind: 'card'; card: number }
  | { kind: 'seats'; seats: Seat[] }
  | { kind: 'mode'; mode: Mode }
  /** Every card is in one of the two, by its number. The next one to be drawn comes first, and the very last card of the deck last. */
  | { kind: 'sort'; top: number[]; bottom: number[] };

export type SkillBlock = 'reactiveOnly' | 'automatic' | 'noUses' | 'noTarget';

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
  /** Quỷ Nhập: whose first deed this is. */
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
  /** Tiên Tri: the cards to be sorted, the next one first. */
  faces?: (Face | null)[];
  /** Quỷ Nhập answers this for somebody else. */
  puppet?: Seat;
  /** Suy Luận: whom it is about. */
  target?: Seat;
}

export type PickStep =
  | 'reveal' // Giao Kèo: a card to show
  | 'boost' // Giao Kèo: which of the two gets stronger
  | 'lend' // Nợ Máu: the card that gives
  | 'borrow' // Nợ Máu: the card that gets
  | 'pool' // Lừa Đảo: a card to put in
  | 'take' // Lừa Đảo: the card to take out
  | 'drop' // Tố Giác: one of three to give up
  | 'crush' // Chiếm Hữu: whom
  | 'trade' // Chiếm Hữu: the card to give away
  | 'puppet' // Quỷ Nhập: what somebody else's skill is aimed at
  | 'duel' // Khô Máu: accept, or pay to get out of it
  | 'stake' // Khô Máu as the host: the same for a battle
  | 'claim' // Chém Đầu: a card that was cut off
  | 'give' // Chém Đầu: the card to leave for it
  | 'guess' // Suy Luận: what to accuse them of
  | 'toss' // Suy Luận, right: a card to get rid of
  | 'expose' // Suy Luận, wrong: a card to show
  | 'sort'; // Tiên Tri: what goes where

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
  | { do: 'pick'; choice: Choice }
  | { do: 'pass' };
export type Answer = TableAnswer | { do: 'score'; score: number };

export function choiceFits(spec: ChoiceSpec, choice: Choice): boolean {
  switch (spec.kind) {
    case 'card':
      return choice.kind === 'card' && spec.cards.includes(choice.card);
    case 'mode':
      return choice.kind === 'mode' && spec.modes.includes(choice.mode);
    case 'sort':
      return choice.kind === 'sort' && [...choice.top, ...choice.bottom].sort().join() === [...Array(spec.count).keys()].join();
    case 'seats':
      return choice.kind === 'seats' && enough(spec, choice.seats) && choice.seats.every((s) => spec.seats.includes(s));
  }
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
  switch (spec.kind) {
    case 'card':
      return { kind: 'card', card: pick(spec.cards) };
    case 'mode':
      return { kind: 'mode', mode: pick(spec.modes) };
    case 'sort': {
      const [top, bottom]: [number[], number[]] = [[], []];
      for (let i = 0; i < spec.count; i++) {
        const row = random() < 0.5 ? top : bottom;
        row.splice(Math.floor(random() * (row.length + 1)), 0, i);
      }
      return { kind: 'sort', top, bottom };
    }
    case 'seats': {
      const left = spec.seats.slice();
      const seats: Seat[] = [];
      const { count, atLeast = count } = spec;
      const wanted = atLeast + Math.floor(random() * (count - atLeast + 1));
      while (seats.length < wanted) {
        seats.push(left.splice(Math.floor(random() * left.length), 1)[0]!);
      }
      return { kind: 'seats', seats };
    }
  }
}
