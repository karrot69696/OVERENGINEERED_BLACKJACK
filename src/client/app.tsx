import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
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
import { Lobby, Results } from './ui/lobby.tsx';
import { Menu } from './ui/menu.tsx';
import { Btn, Dialog } from './ui/parts.tsx';
import { viewport } from './viewport.ts';

const codeInUrl = (): string | null => {
  const code = /^\/r\/(\w+)\/?$/.exec(location.pathname)?.[1]?.toUpperCase() ?? null;
  return code && CODE_PATTERN.test(code) ? code : null;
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
  const [code, setCode] = useState(codeInUrl);

  useEffect(() => {
    const onBack = (): void => setCode(codeInUrl());
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);
  useEffect(() => {
    stage.ornaments(code === null);
  }, [stage, code]);

  const enter = (next: string | null): void => {
    history.pushState(null, '', next ? `/r/${next}` : '/');
    setCode(next);
  };

  return (
    <>
      <div className="ui" style={{ width: w, height: h, transform: `scale(${unit})` }}>
        <Rescue>
          {!ready ? null : code === null ? (
            <Menu onEnter={enter} />
          ) : me ? (
            <Room key={code} code={code} game={game} inspected={inspected} onExit={() => enter(null)} />
          ) : (
            <ProfileDialog onDone={() => {}} onClose={() => enter(null)} />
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
  const inspect = useStore(inspected);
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.scrim')) return;
      const button = game.view.value.panel?.buttons.find((b) => b.key.toLowerCase() === e.key.toLowerCase());
      if (!button || button.blocked !== undefined) return;
      e.preventDefault();
      button.press();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);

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
        <Hud game={game} view={view} room={room} inspect={inspect} onInspect={(s) => inspected.set(s)} onLeave={leave} />
      ) : results && results !== seenResults ? (
        <Results room={room} game={game} onClose={() => setSeenResults(results)} />
      ) : (
        <Lobby room={room} game={game} onLeave={leave} />
      )}
      {line === 'lost' && <p className="toast" role="alert">{vi.misc.reconnecting}</p>}
    </>
  );
}
