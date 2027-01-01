/** The list an AI chooses from, and what on it needs explaining. */
import { answersTo, MINIGAME_IDS, type MinigameId, type Mode, type SkillId, type TableAnswer } from '../../engine/index.ts';
import type { Briefing } from '../room-core.ts';

/** What an AI can aim at a card: its skill, or a contract of Giao Kèo by its number. */
export type Aim = 'skill' | number;
/** `aim`: it wants to use that, and has yet to say on which card. `mute`: pass, and do not ask again before the next turn. */
export type Move = TableAnswer | { do: 'aim'; what: Aim } | { do: 'mute' };
/** Everything there is a longer text about. */
export type Topic = SkillId | MinigameId;

export const isGame = (mode: Mode): mode is MinigameId => (MINIGAME_IDS as readonly Mode[]).includes(mode);

/** What this move is aimed with, if it can go on any card of the table. */
export const aimOf = (move: Move): Aim | null => (move.do === 'stick' ? move.contract : move.do === 'skill' && move.choice.kind === 'card' ? 'skill' : null);

/**
 * A skill for any card on the table would bring its long list back after every card that is drawn, and so would a contract. So it is one move at first, and
 * the cards follow once an AI has chosen that. `aimed`: what it has chosen so far, in that order. No number ever changes its meaning, so a call that comes
 * twice does no harm.
 */
export function movesFor(ask: NonNullable<Briefing['ask']>, own: readonly { id: number }[], aimed: readonly Aim[]): Move[] {
  const answers = answersTo(ask);
  // Somebody draws card after card, or uses skill after skill, and each of them brings the same question.
  if (ask.kind === 'react' && ask.puppet === undefined && (ask.about || ask.against)) return [...answers, { do: 'mute' }];
  if (ask.kind !== 'action') return answers;
  const choices = 'choices' in ask.skill ? ask.skill.choices : null;
  const far = choices !== null && (choices.kind === 'card' || choices.kind === 'target') && choices.cards.some((card) => !own.some((c) => c.id === card));
  const aims: Aim[] = [...(far ? ['skill' as const] : []), ...(ask.contracts?.amounts.keys() ?? [])];
  const late = (move: Move): boolean => aims.some((aim) => aimOf(move) === aim);
  return [...answers.filter((move) => !late(move)), ...aims.map((what) => ({ do: 'aim', what }) as const), ...aimed.flatMap((aim) => answers.filter((move) => late(move) && aimOf(move) === aim))];
}

/** Whether an AI may talk while it does this: when it uses a skill, decides something about one, or stands. */
export const isLoud = (ask: NonNullable<Briefing['ask']>, move: Move): boolean => ask.kind === 'pick' || ['skill', 'pick', 'stick', 'stand'].includes(move.do);

export const topicsOf = (moves: readonly Move[]): Topic[] =>
  moves.flatMap((move) => {
    if (move.do === 'draft') return [move.skill];
    return 'choice' in move && move.choice.kind === 'mode' && isGame(move.choice.mode) ? [move.choice.mode] : [];
  });
