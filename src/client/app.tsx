import { Component, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Seat } from '../engine/index.ts';
import { CODE_PATTERN } from '../protocol/messages.ts';
import type { Game } from './game/game.ts';
import type { Stage } from './game/stage.ts';
import { vi } from './i18n/vi.ts';
import { forgetMe, session } from './net/api.ts';
import { RoomSocket } from './net/socket.ts';
import { settings } from './settings.ts';
import { useStore, type Store } from './store.ts';
import { ProfileDialog } from './ui/dialogs.tsx';
import { Hud } from './ui/hud.tsx';
import { useKeys } from './ui/keys.ts';
import { LessonScreen } from './ui/lesson.tsx';
import { Lobby, Results } from './ui/lobby.tsx';
import { Menu } from './ui/menu.tsx';
import { Btn, Dialog } from './ui/parts.tsx';
import { viewport } from './viewport.ts';

const LESSON = '/huong-dan';

/** The address decides which screen is open, so any of them can be reloaded, shared or left with the back button. */
type Place = { at: 'menu' } | { at: 'lesson' } | { at: 'room'; code: string };
const placeInUrl = (): Place => {
  if (location.pathname.replace(/\/$/, '') === LESSON) return { at: 'lesson' };
  const code = /^\/r\/(\w+)\/?$/.exec(location.pathname)?.[1]?.toUpperCase();
  return code && CODE_PATTERN.test(code) ? { at: 'room', code } : { at: 'menu' };
};

/** The match lives on the server, so reloading after a crash loses nothing. */
class Rescue extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }

  override render(): ReactNode {
    if (!this.state.broken) return this.props.children;
    return (
      <Dialog title={vi.title}>
        <p>{vi.misc.crashed}</p>
        <Btn tone="hit" big onClick={() => location.reload()}>{vi.misc.reload}</Btn>
      </Dialog>
    );
  }
}

export function App({ game, stage, inspected }: { game: Game; stage: Stage; inspected: Store<Seat | null> }) {
  const { w, h, unit } = useStore(viewport);
  const { crt } = useStore(settings);
  const { me, ready } = useStore(session);
  const [place, setPlace] = useState(placeInUrl);

  useEffect(() => {
    const onBack = (): void => setPlace(placeInUrl());
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);
  useEffect(() => {
    stage.ornaments(place.at === 'menu');
  }, [stage, place]);

  const go = (path: string): void => {
    history.pushState(null, '', path);
    setPlace(placeInUrl());
  };

  return (
    <>
      <div className="ui" style={{ width: w, height: h, transform: `scale(${unit})` }}>
        <Rescue>
          {!ready ? null : place.at === 'menu' ? (
            <Menu onEnter={(code) => go(`/r/${code}`)} onLearn={() => go(LESSON)} />
          ) : place.at === 'lesson' ? (
            <LessonScreen game={game} inspected={inspected} onExit={() => go('/')} />
          ) : me ? (
            <Room key={place.code} code={place.code} game={game} inspected={inspected} onExit={() => go('/')} />
          ) : (
            <ProfileDialog onDone={() => {}} onClose={() => go('/')} />
          )}
        </Rescue>
      </div>
      {crt && <div className="crt" aria-hidden />}
      <div className="rotate" role="alert"><span>⟳</span>{vi.misc.rotate}</div>
    </>
  );
}

/** Waiting for others is no reason for the phone to lock itself. */
function keepAwake(): () => void {
  let lock: WakeLockSentinel | undefined;
  const ask = async (): Promise<void> => {
    if (!document.hidden) lock = await navigator.wakeLock?.request('screen').catch(() => undefined);
  };
  void ask();
  document.addEventListener('visibilitychange', ask); // the lock is dropped whenever the page is hidden
  return () => {
    document.removeEventListener('visibilitychange', ask);
    void lock?.release();
  };
}

function Room({ code, game, inspected, onExit }: { code: string; game: Game; inspected: Store<Seat | null>; onExit: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const socket = useMemo(() => new RoomSocket(code, (m) => game.receive(m)), [code, game, attempt]);
  const line = useStore(socket.state);
  const view = useStore(game.view);
  const [seenResults, setSeenResults] = useState('');
  const { room } = view;
  const results = room?.results ? JSON.stringify(room.results) : '';

  useEffect(() => {
    game.send = socket.send;
    return () => {
      socket.close();
      game.clear();
    };
  }, [game, socket]);

  useEffect(keepAwake, []);

  // Without `me`, App asks for a name and then opens this room again.
  useEffect(() => {
    if (line === 'signedOut') forgetMe();
  }, [line]);

  useKeys(useCallback((key) => game.press(key), [game]));

  const leave = (): void => {
    game.leave();
    onExit();
  };

  if (line === 'left' || line === 'signedOut') return null;
  if (line === 'noRoom' || line === 'full' || line === 'elsewhere') {
    return (
      <Dialog title={`${vi.lobby.room} ${code}`}>
        <p>{vi.closed[line]}</p>
        <div className="row">
          {line === 'elsewhere' && <Btn tone="hit" onClick={() => setAttempt((n) => n + 1)}>{vi.closed.here}</Btn>}
          <Btn tone="blue" id="back" onClick={onExit}>{vi.closed.back}</Btn>
        </div>
      </Dialog>
    );
  }
  return (
    <>
      {!room ? (
        <p className="loading">{vi.misc.loading}</p>
      ) : view.table ? (
        <Hud game={game} view={view} room={room} inspected={inspected} onLeave={leave} />
      ) : results && results !== seenResults ? (
        <Results room={room} game={game} onClose={() => setSeenResults(results)} />
      ) : (
        <Lobby room={room} game={game} onLeave={leave} />
      )}
      {line === 'lost' && <p className="toast" role="alert">{vi.misc.reconnecting}</p>}
    </>
  );
}
