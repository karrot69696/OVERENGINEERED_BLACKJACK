import { useEffect, useState } from 'react';
import { CODE_ALPHABET, CODE_LENGTH } from '../../protocol/messages.ts';
import { vi } from '../i18n/vi.ts';
import { createRoom, session } from '../net/api.ts';
import { settings } from '../settings.ts';
import { useStore } from '../store.ts';
import { BoardDialog, ProfileDialog, RulesDialog, SettingsDialog } from './dialogs.tsx';
import { Btn, Dialog, Portrait, Wavy } from './parts.tsx';

type Open = 'rules' | 'board' | 'settings' | 'profile' | 'join' | null;

const cleanCode = (text: string): string =>
  [...text.toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH);

export function Menu({ onEnter, onLearn }: { onEnter: (code: string) => void; onLearn: () => void }) {
  const { me } = useStore(session);
  const [open, setOpen] = useState<Open>(null);
  const [next, setNext] = useState<'create' | 'join' | null>(null);
  const [problem, setProblem] = useState(() => (new URLSearchParams(location.search).get('login') === 'failed' ? vi.menu.loginFailed : ''));
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (location.search) history.replaceState(null, '', location.pathname);
  }, []);

  const go = (what: 'create' | 'join'): void => {
    setProblem('');
    if (!session.value.me) {
      setNext(what);
      setOpen('profile');
    } else if (what === 'join') {
      setOpen('join');
    } else if (!creating) {
      setCreating(true);
      createRoom(settings.value.askTime).then(onEnter, () => {
        setCreating(false);
        if (session.value.me) setProblem(vi.menu.offline);
        else go('create'); // signed out in the meantime: ask for a name first
      });
    }
  };

  return (
    <main className="menu">
      <h1>
        <Wavy text="LAST" className="last" /><Wavy text="DEAL" className="deal" />
        <small>{vi.subtitle}</small>
      </h1>
      {problem && <p className="toast" role="alert">{problem}</p>}
      <footer className="legal">
        <a href="/privacy">{vi.menu.privacy}</a>
        <a href="/terms">{vi.menu.terms}</a>
      </footer>
      <div className="dock">
        <button type="button" className="me panel" data-id="profile" onClick={() => setOpen('profile')}>
          {me ? <Portrait id={me.portrait} width={40} /> : <span className="who">?</span>}
          <span>
            <b>{me?.name ?? vi.menu.guest}</b>
            <small>{me && !me.guest ? vi.menu.saved : vi.menu.editProfile}</small>
          </span>
        </button>
        <nav className="panel">
          <Btn tone="blue" big id="create" disabled={creating} onClick={() => go('create')}>{vi.menu.create}</Btn>
          <Btn tone="battle" big id="join" onClick={() => go('join')}>{vi.menu.join}</Btn>
          <div className="stack">
            <Btn tone="hit" id="rules" onClick={() => setOpen('rules')}>{vi.menu.rules}</Btn>
            <Btn id="board" onClick={() => setOpen('board')}>{vi.menu.board}</Btn>
          </div>
        </nav>
        <div className="stack">
          <Btn tone="gold" id="learn" onClick={onLearn}>{vi.menu.learn}</Btn>
          <Btn id="settings" onClick={() => setOpen('settings')}>{vi.menu.settings}</Btn>
        </div>
      </div>

      {open === 'rules' && <RulesDialog onClose={() => setOpen(null)} />}
      {open === 'board' && <BoardDialog onClose={() => setOpen(null)} />}
      {open === 'settings' && <SettingsDialog onClose={() => setOpen(null)} />}
      {open === 'join' && <JoinDialog onJoin={onEnter} onClose={() => setOpen(null)} />}
      {open === 'profile' && (
        <ProfileDialog
          onClose={() => (setOpen(null), setNext(null))}
          onDone={() => {
            setOpen(null);
            if (next) go(next);
            setNext(null);
          }}
        />
      )}
    </main>
  );
}

function JoinDialog({ onJoin, onClose }: { onJoin: (code: string) => void; onClose: () => void }) {
  const [code, setCode] = useState('');
  const ready = code.length === CODE_LENGTH;
  return (
    <Dialog title={vi.menu.join} onClose={onClose}>
      <form className="join" onSubmit={(e) => (e.preventDefault(), ready && onJoin(code))}>
        <label>
          {vi.menu.codeLabel}
          <input data-id="code" className="code" value={code} autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABCDE" onChange={(e) => setCode(cleanCode(e.target.value))} />
        </label>
        <Btn tone="battle" big id="join-go" disabled={!ready} onClick={() => onJoin(code)}>{vi.menu.go}</Btn>
      </form>
    </Dialog>
  );
}
