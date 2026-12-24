/** The tutorial: the same table and buttons as a match, with a coach above them. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Seat } from '../../engine/index.ts';
import { anyPortrait } from '../game/art/portraits.ts';
import type { Game } from '../game/game.ts';
import { Lesson } from '../game/lesson.ts';
import { LESSON } from '../i18n/lesson.ts';
import { session } from '../net/api.ts';
import { useStore, type Store } from '../store.ts';
import { viewport } from '../viewport.ts';
import { Console, Skills } from './hud.tsx';
import { useKeys } from './keys.ts';
import { Btn, Dialog, Icon, Portrait } from './parts.tsx';

export function LessonScreen({ game, inspected, onExit }: { game: Game; inspected: Store<Seat | null>; onExit: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const lesson = useMemo(() => {
    const { me } = session.value;
    return new Lesson({ name: me?.name ?? LESSON.you, portrait: me?.portrait ?? anyPortrait() }, game);
  }, [game, attempt]);
  const view = useStore(game.view);
  const coach = useStore(lesson.coach);
  const bounds = useStore(viewport);

  useEffect(() => {
    game.send = lesson.send;
    lesson.start();
    return () => {
      lesson.stop();
      game.clear();
    };
  }, [game, lesson]);

  const waiting = !view.busy && coach.say !== null;
  useKeys(useCallback((key) => {
    if (!waiting || !coach.more) return game.press(key);
    if (key === 'Enter') lesson.next();
    return key === 'Enter';
  }, [game, lesson, waiting, coach.more]));

  if (!view.table) return null;
  return (
    <div className="hud lesson">
      <div className="corner" style={{ left: bounds.left + 6 }}>
        <b>{LESSON.title}</b>
        <Btn id="leave" onClick={onExit}>{LESSON.leave}</Btn>
      </div>
      <Console game={game} view={view} coach={waiting && (
        <div key={coach.say} className="panel coach" role="status">
          <p><Loud text={coach.say!} /></p>
          {coach.more && <Btn tone="hit" id="lesson-next" onClick={lesson.next}>{LESSON.next}</Btn>}
        </div>
      )} />
      <Skills game={game} view={view} inspected={inspected} />
      {coach.over && <LessonEnd onAgain={() => setAttempt(attempt + 1)} onPlay={onExit} />}
    </div>
  );
}

/** Words in capitals are the names of buttons and other things to remember, so they get the lettering of buttons. */
const Loud = ({ text }: { text: string }) =>
  text.split(/(\p{Lu}[\p{Lu} ]*\p{Lu})/u).map((part, i) => (i % 2 === 1 ? <b key={i}>{part}</b> : part));

const LAST_ROUND = [['jiangshi', 9], ['orange', 17], ['young-teal-white', 12], ['dark-blue', 15]] as const;

function LessonEnd({ onAgain, onPlay }: { onAgain: () => void; onPlay: () => void }) {
  const best = Math.max(...LAST_ROUND.map(([, points]) => points));
  return (
    <Dialog title={LESSON.end.title}>
      <ol className="last-round">
        {LAST_ROUND.map(([id, points]) => (
          <li key={id} className={points === best ? 'first' : ''}>
            <div className="frame small">
              <Portrait id={id} width={48} />
              {points === best && <span className="crown"><Icon id="crown" /></span>}
            </div>
            <strong>{points}</strong>
          </li>
        ))}
      </ol>
      <p><Loud text={LESSON.end.rule} /></p>
      <p className="note">{LESSON.end.tie}</p>
      <div className="row ends">
        <Btn id="lesson-again" onClick={onAgain}>{LESSON.end.again}</Btn>
        <Btn tone="hit" big id="lesson-play" onClick={onPlay}>{LESSON.end.play}</Btn>
      </div>
    </Dialog>
  );
}
