/** Everything that opens on top of a screen: profile, rules, settings, leaderboard, hero details. */
import { useEffect, useState } from 'react';
import { DEFAULT_RULES, type SkillId } from '../../engine/index.ts';
import { SKILL_IDS } from '../../engine/table.ts';
import type { HistoryRow, LeaderboardRow, Stats } from '../../protocol/api.ts';
import { ASK_TIMES, NAME_MAX, WIN_POINTS, type RoomView } from '../../protocol/messages.ts';
import { PORTRAIT_IDS } from '../../protocol/portraits.ts';
import { hasMusic } from '../audio/music.ts';
import { canSpeak, lacksVietnamese } from '../audio/voice.ts';
import { SKILL_COLOUR } from '../game/art/icons.ts';
import { anyPortrait, portraitId } from '../game/art/portraits.ts';
import type { Game } from '../game/game.ts';
import { LEGAL, type LegalPage } from '../i18n/legal.ts';
import { RULES } from '../i18n/rules.ts';
import { vi, type SkillText } from '../i18n/vi.ts';
import { googleUrl, inAppBrowser, loadBoard, loadStats, saveProfile, session, signOut } from '../net/api.ts';
import { changeSettings, settings, VOICES, type Settings } from '../settings.ts';
import { useStore } from '../store.ts';
import { Btn, Dialog, Hero, Portrait } from './parts.tsx';

export function ProfileDialog({ onDone, onClose }: { onDone: () => void; onClose?: () => void }) {
  const { me, google } = useStore(session);
  const [name, setName] = useState(me?.name ?? '');
  const [face, setFace] = useState(() => (me ? portraitId(me.portrait) : anyPortrait()));
  const [error, setError] = useState('');

  const save = (): void => {
    if (!name.trim()) return setError(vi.menu.badName);
    saveProfile(name, face).then(onDone, (e: Error) => setError(e.message === 'badName' ? vi.menu.badName : vi.menu.offline));
  };

  return (
    <Dialog title={vi.menu.editProfile} onClose={onClose} wide>
      <form className="profile" onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="faces" role="radiogroup" aria-label={vi.menu.editProfile}>
          {PORTRAIT_IDS.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={id === face} className="face" onClick={() => setFace(id)}>
              <Portrait id={id} width={40} />
            </button>
          ))}
        </div>
        <label>
          {vi.menu.yourName}
          <input data-id="name" value={name} maxLength={NAME_MAX} placeholder={vi.menu.namePlaceholder} autoComplete="nickname" spellCheck={false} onChange={(e) => (setName(e.target.value), setError(''))} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <Btn tone="hit" big id="save-profile" onClick={save}>{vi.menu.save}</Btn>
          {google && (!me || me.guest) && !inAppBrowser && <Btn tone="blue" href={googleUrl()}>{vi.menu.google}</Btn>}
          {me && !me.guest && <Btn onClick={() => void signOut().then(onDone)}>{vi.menu.logout}</Btn>}
        </div>
        {google && (!me || me.guest) && <p className="note">{inAppBrowser ? vi.menu.inApp : vi.menu.guestNote}</p>}
      </form>
    </Dialog>
  );
}

/** What a skill does. Without `uses` it is about the skill as such, and says how many a round starts with. */
export function SkillInfo({ id, uses }: { id: SkillId; uses?: number }) {
  const text: SkillText = vi.skills[id];
  return (
    <article className="ability" style={{ '--tone': SKILL_COLOUR[id] } as React.CSSProperties}>
      <Hero id={id} />
      <div>
        <h3>{text.name} <small>{uses === undefined ? vi.rules.usesInRound(DEFAULT_RULES.uses[id]) : vi.rules.usesLeft(uses)}</small></h3>
        <p>{text.use}</p>
        {text.passive && <p className="passive">{text.passive}</p>}
        {text.quip && <p className="quip">{text.quip}</p>}
      </div>
    </article>
  );
}

const Sections = ({ of }: { of: { title: string; lines: string[] }[] }) =>
  of.map((r) => (
    <section key={r.title} className="rule">
      <h3>{r.title}</h3>
      {r.lines.map((l) => <p key={l}>{l}</p>)}
    </section>
  ));

/** Privacy and terms. Google links to both, so each has an address of its own. */
export const LegalDialog = ({ page, onClose }: { page: LegalPage; onClose: () => void }) => (
  <Dialog title={LEGAL[page].title} onClose={onClose} wide>
    <Sections of={LEGAL[page].sections} />
  </Dialog>
);

export function RulesDialog({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState<'rules' | 'skills'>('rules');
  return (
    <Dialog title={vi.menu.rules} onClose={onClose} wide>
      <nav className="tabs">
        <Btn tone={page === 'rules' ? 'gold' : 'quiet'} onClick={() => setPage('rules')}>{vi.rules.howTo}</Btn>
        <Btn tone={page === 'skills' ? 'gold' : 'quiet'} onClick={() => setPage('skills')}>{vi.rules.skills(SKILL_IDS.length)}</Btn>
      </nav>
      {page === 'rules'
        ? <Sections of={RULES} />
        : SKILL_IDS.map((id) => <SkillInfo key={id} id={id} />)}
    </Dialog>
  );
}

/** The room somebody is in, for settings that belong to all of it. */
export interface InRoom {
  room: RoomView;
  game: Game;
}

/**
 * How long people get to answer. Everyone waits for everyone, so inside a room it
 * is the room's, and only its leader can change it. Outside, it is what your next room starts with.
 */
export function AskTimeSetting({ inRoom, note = true }: { inRoom?: InRoom | undefined; note?: boolean }) {
  const own = useStore(settings).askTime;
  const value = inRoom?.room.askTime ?? own;
  const mine = !inRoom || (inRoom.room.you !== null && inRoom.room.you === inRoom.room.leader);
  const seconds = (ms: number): number => (ms * value) / 1000;
  const step = (id: string, by: -1 | 1) => {
    const next = ASK_TIMES[ASK_TIMES.indexOf(value) + by];
    return (
      <Btn
        id={id}
        title={by < 0 ? vi.settings.less : vi.settings.more}
        disabled={next === undefined}
        onClick={() => {
          if (next === undefined) return;
          changeSettings({ askTime: next });
          inRoom?.game.send({ t: 'options', askTime: next });
        }}
      >
        {by < 0 ? '-' : '+'}
      </Btn>
    );
  };
  return (
    <div className="setting" role="group" aria-label={vi.settings.askTime}>
      <span>
        {vi.settings.askTime}
        {note && (
          <small>
            {vi.settings.askTimeNote(seconds(DEFAULT_RULES.actionMs), seconds(DEFAULT_RULES.reactMs))}{' '}
            {!inRoom ? vi.settings.askTimeOwn : mine ? vi.settings.askTimeRoom : vi.settings.askTimeLeader}
          </small>
        )}
      </span>
      <span className="stepper">
        {mine && step('time-less', -1)}
        <b data-id="ask-time">{vi.settings.seconds(seconds(DEFAULT_RULES.actionMs))}</b>
        {mine && step('time-more', 1)}
      </span>
    </div>
  );
}

/** How many points win a match. Like the time, it is the room's, but it stays what it is for as long as a match is on. */
export function WinPointsSetting({ inRoom, note = true }: { inRoom?: InRoom | undefined; note?: boolean }) {
  const own = useStore(settings).winPoints;
  const value = inRoom?.room.winPoints ?? own;
  const mine = !inRoom || (inRoom.room.you !== null && inRoom.room.you === inRoom.room.leader);
  const playing = inRoom?.room.playing === true;
  /** Where the slider is until the room has heard of it. */
  const [wanted, setWanted] = useState<number | null>(null);
  useEffect(() => setWanted(null), [value]);
  const shown = wanted ?? value;
  /** Said once the slider rests: the room does not listen to somebody who talks without a pause. */
  const say = (): void => {
    if (wanted !== null && wanted !== value) inRoom?.game.send({ t: 'options', winPoints: wanted });
  };
  useEffect(() => {
    const pause = setTimeout(say, 250);
    return () => clearTimeout(pause);
  }, [wanted]);
  return (
    <label className="setting">
      <span>
        {vi.settings.winPoints}
        {note && (
          <small>
            {vi.settings.winPointsNote}{' '}
            {!inRoom ? vi.settings.askTimeOwn : !mine ? vi.settings.askTimeLeader : playing ? vi.settings.winPointsNext : vi.settings.askTimeRoom}
          </small>
        )}
      </span>
      <span className="stepper">
        {mine && (
          <input
            type="range" data-id="win-points-slider" min={WIN_POINTS.least} max={WIN_POINTS.most} step={1} value={shown} disabled={playing}
            onChange={(e) => {
              const next = Number(e.target.value);
              changeSettings({ winPoints: next });
              if (inRoom) setWanted(next);
            }}
            onPointerUp={say} // before anything else can be pressed, BẮT ĐẦU for instance
            onBlur={say}
          />
        )}
        <b data-id="win-points">{shown}</b>
      </span>
    </label>
  );
}

export function SettingsDialog({ inRoom, onClose }: { inRoom?: InRoom; onClose: () => void }) {
  const s = useStore(settings);
  const slider = (key: 'music' | 'sfx') => (
    <label className="setting">
      {vi.settings[key]}
      <input type="range" min={0} max={1} step={0.1} value={s[key]} onChange={(e) => changeSettings({ [key]: Number(e.target.value) })} />
    </label>
  );
  const toggle = (label: string, on: boolean, change: (on: boolean) => Partial<Settings>) => (
    <label className="setting">
      {label}
      <input type="checkbox" role="switch" checked={on} onChange={(e) => changeSettings(change(e.target.checked))} />
    </label>
  );
  return (
    <Dialog title={vi.menu.settings} onClose={onClose}>
      <AskTimeSetting inRoom={inRoom} />
      <WinPointsSetting inRoom={inRoom} />
      {hasMusic && slider('music')}
      {slider('sfx')}
      {canSpeak && (
        <label className="setting">
          <span>{vi.chat.voice}{lacksVietnamese() && <small>{vi.chat.noVoice}</small>}</span>
          <select data-id="voice-setting" value={s.voice} onChange={(e) => changeSettings({ voice: e.target.value as Settings['voice'] })}>
            {VOICES.map((v) => <option key={v} value={v}>{vi.chat.voices[v]}</option>)}
          </select>
        </label>
      )}
      {toggle(vi.settings.fast, s.pace > 1, (on) => ({ pace: on ? 2 : 1 }))}
      {toggle(vi.settings.shake, s.shake, (shake) => ({ shake }))}
      {toggle(vi.settings.scanlines, s.scanlines, (scanlines) => ({ scanlines }))}
    </Dialog>
  );
}

export function BoardDialog({ onClose }: { onClose: () => void }) {
  const { me } = useStore(session);
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [mine, setMine] = useState<{ stats: Stats | null; history: HistoryRow[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    Promise.all([loadBoard(), loadStats()]).then(([r, m]) => (setRows(r), setMine(m)), () => setFailed(true));
  }, []);
  const stats = mine?.stats;
  return (
    <Dialog title={vi.menu.board} onClose={onClose} wide>
      {failed && <p className="error">{vi.menu.offline}</p>}
      {!rows && !failed && <p>{vi.misc.loading}</p>}
      {rows && (
        <div className="board">
          {rows.length === 0 ? <p>{vi.board.empty}</p> : (
            <ol>
              {rows.map((r, i) => (
                <li key={i}>
                  <b>{i + 1}</b><Portrait id={r.portrait} width={24} /><span>{r.name}</span>
                  <em>{r.wins} {vi.board.wins}</em><small>{r.matches} {vi.board.matches}</small>
                </li>
              ))}
            </ol>
          )}
          <aside>
            <h3>{vi.board.yours}</h3>
            {!stats && <p>{me && !me.guest ? vi.board.none : vi.board.signIn}</p>}
            {stats && (
              <dl>
                <dt>{vi.board.matches}</dt><dd>{stats.matches}</dd>
                <dt>{vi.board.wins}</dt><dd>{stats.wins}</dd>
                <dt>{vi.results.blackjacks}</dt><dd>{stats.blackjacks}</dd>
                <dt>{vi.results.fiveCards}</dt><dd>{stats.five_cards}</dd>
                <dt>{vi.results.record}</dt><dd>{stats.battles_won} / {stats.battles_tied} / {stats.battles_lost}</dd>
                <dt>{vi.results.busts}</dt><dd>{stats.busts}</dd>
              </dl>
            )}
            {mine && mine.history.length > 0 && <h3>{vi.board.recent}</h3>}
            {mine?.history.slice(0, 5).map((h) => (
              <p key={h.ended_at} className="past"><b>{vi.board.place(h.place)}</b> {h.points} {vi.results.points} {vi.board.with(h.rivals)}</p>
            ))}
          </aside>
        </div>
      )}
    </Dialog>
  );
}
