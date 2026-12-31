/** What everybody thinks of the game, once a match is over. */
import { useState } from 'react';
import { FEEDBACK_MAX, type RoomView } from '../../protocol/messages.ts';
import type { Game } from '../game/game.ts';
import { vi } from '../i18n/vi.ts';
import { Btn } from './parts.tsx';

const STARS = [1, 2, 3, 4, 5];

export function FeedbackBox({ game, room }: { game: Game; room: RoomView }) {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const { results, feedback, asksFeedback } = room;
  const send = (): void => void (rating > 0 && game.send({ t: 'feedback', rating, text }));
  if (!asksFeedback && feedback.length === 0) return null;
  return (
    <section className="feedback" data-id="feedback">
      {asksFeedback && (
        <form onSubmit={(e) => (e.preventDefault(), send())}>
          <span>{vi.feedback.ask}</span>
          <span className="stars" role="radiogroup" aria-label={vi.feedback.ask}>
            {STARS.map((n) => <button key={n} type="button" role="radio" aria-checked={n === rating} aria-label={vi.feedback.stars(n)} data-id={`star-${n}`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>)}
          </span>
          <input data-id="opinion" value={text} maxLength={FEEDBACK_MAX} placeholder={vi.feedback.placeholder} aria-label={vi.feedback.placeholder} autoComplete="off" onChange={(e) => setText(e.target.value)} />
          <Btn tone="hit" id="send-feedback" disabled={rating === 0} onClick={send}>{vi.chat.send}</Btn>
        </form>
      )}
      {feedback.length > 0 && (
        <ul>
          {feedback.map((f) => {
            const who = results?.find((r) => r.seat === f.seat);
            return <li key={f.seat}><b>{who?.ai && <i className="ai-mark">AI</i>}{who?.name}</b> <span className="given" aria-label={vi.feedback.stars(f.rating)}>{'★'.repeat(f.rating)}</span> {f.text}</li>;
          })}
        </ul>
      )}
    </section>
  );
}
