/** The list an AI chooses from, and what on it needs explaining. */
import { answersTo, MINIGAME_IDS, type MinigameId, type Mode, type SkillId, type TableAnswer } from '../../engine/index.ts';
import type { Briefing } from '../room-core.ts';

/** `aim`: it wants to use its skill, and has yet to say on which card. `mute`: pass, and do not ask again before the next turn. */
export type Move = TableAnswer | { do: 'aim' } | { do: 'mute' };
/** Everything there is a longer text about. */
export type Topic = SkillId | MinigameId;

export const isGame = (mode: Mode): mode is MinigameId => (MINIGAME_IDS as readonly Mode[]).includes(mode);

/**
 * A skill for any card on the table would bring its long list back after every card that is drawn. So it is one move at first, and the cards follow once an
 * AI has chosen that. No number ever changes its meaning, so a call that comes twice does no harm.
 */
export function movesFor(ask: NonNullable<Briefing['ask']>, own: readonly { id: number }[], aiming: boolean): Move[] {
  const answers = answersTo(ask);
  // Somebody draws card after card, or uses skill after skill, and each of them brings the same question.
  if (ask.kind === 'react' && ask.puppet === undefined && (ask.about || ask.against)) return [...answers, { do: 'mute' }];
  if (ask.kind !== 'action' || !('choices' in ask.skill)) return answers;
  const { choices } = ask.skill;
  if ((choices.kind !== 'card' && choices.kind !== 'target') || choices.cards.every((card) => own.some((c) => c.id === card))) return answers;
  const [uses, others] = [true, false].map((wanted) => answers.filter((a) => (a.do === 'skill' && a.choice.kind === 'card') === wanted)) as [TableAnswer[], TableAnswer[]];
  return [...others, { do: 'aim' }, ...(aiming ? uses : [])];
}

/** Whether an AI may talk while it does this: when it uses a skill, decides something about one, or stands. */
export const isLoud = (ask: NonNullable<Briefing['ask']>, move: Move): boolean => ask.kind === 'pick' || ['skill', 'pick', 'stand'].includes(move.do);

export const topicsOf = (moves: readonly Move[]): Topic[] =>
  moves.flatMap((move) => {
    if (move.do === 'draft') return [move.skill];
    return 'choice' in move && move.choice.kind === 'mode' && isGame(move.choice.mode) ? [move.choice.mode] : [];
  });
