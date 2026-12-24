/** Questions the engine puts to players, and the answers it accepts. */
import type { Face } from './cards.ts';
import type { Mode, Seat, SkillId } from './table.ts';

/** What a player has to choose from. The engine lists every legal option up front. */
export type ChoiceSpec =
  | { kind: 'card'; cards: number[] }
  | { kind: 'seats'; seats: Seat[]; count: number }
  | { kind: 'mode'; modes: Mode[] };

export type Choice =
  | { kind: 'card'; card: number }
  | { kind: 'seats'; seats: Seat[] }
  | { kind: 'mode'; mode: Mode };

export type SkillBlock = 'reactiveOnly' | 'noUses' | 'noTarget';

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
}

/** A skill already in progress needs a decision. No passing. */
export interface PickAsk {
  id: number;
  kind: 'pick';
  seat: Seat;
  ms: number;
  skill: SkillId;
  step: 'reveal' | 'boost';
  by: Seat;
  choices: ChoiceSpec;
}

/** Cards only you may see. The table waits until you pass, which here means "seen enough". */
export interface LookAsk {
  id: number;
  kind: 'look';
  seat: Seat;
  ms: number;
  skill: SkillId;
  /** The next card comes first. */
  faces: Face[];
}

export type Ask = ActionAsk | ReactAsk | PickAsk | LookAsk;
export type AskDraft = Omit<ActionAsk, 'id'> | Omit<ReactAsk, 'id'> | Omit<PickAsk, 'id'> | Omit<LookAsk, 'id'>;

export type Answer =
  | { do: 'hit' }
  | { do: 'stand' }
  | { do: 'battle'; seat: Seat }
  | { do: 'skill'; choice: Choice }
  | { do: 'pick'; choice: Choice }
  | { do: 'pass' };

export function choiceFits(spec: ChoiceSpec, choice: Choice): boolean {
  switch (spec.kind) {
    case 'card':
      return choice.kind === 'card' && spec.cards.includes(choice.card);
    case 'mode':
      return choice.kind === 'mode' && spec.modes.includes(choice.mode);
    case 'seats':
      return (
        choice.kind === 'seats' &&
        choice.seats.length === spec.count &&
        new Set(choice.seats).size === spec.count &&
        choice.seats.every((s) => spec.seats.includes(s))
      );
  }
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
  if (ask.kind === 'look') return answer.do === 'pass';
  if (answer.do === 'pass') return ask.kind === 'react';
  return answer.do === 'pick' && choiceFits(ask.choices, answer.choice);
}

/** What happens when the clock runs out: stand, battle the next player in line, pass, or pick at random. */
export function timeoutAnswer(ask: Ask, random: () => number): Answer {
  if (ask.kind === 'react' || ask.kind === 'look') return { do: 'pass' };
  if (ask.kind === 'action') {
    return ask.stand ? { do: 'stand' } : { do: 'battle', seat: ask.battle[0]! };
  }
  return { do: 'pick', choice: randomChoice(ask.choices, random) };
}

export function randomChoice(spec: ChoiceSpec, random: () => number): Choice {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]!;
  switch (spec.kind) {
    case 'card':
      return { kind: 'card', card: pick(spec.cards) };
    case 'mode':
      return { kind: 'mode', mode: pick(spec.modes) };
    case 'seats': {
      const left = spec.seats.slice();
      const seats: Seat[] = [];
      while (seats.length < spec.count) {
        seats.push(left.splice(Math.floor(random() * left.length), 1)[0]!);
      }
      return { kind: 'seats', seats };
    }
  }
}
