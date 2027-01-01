import { MINIGAME_IDS, SKILL_IDS, type SkillId } from '../../engine/index.ts';
import { useState } from 'react';
import type { Rig, RoomView } from '../../protocol/messages.ts';
import type { Game } from '../game/game.ts';
import { vi } from '../i18n/vi.ts';
import { session } from '../net/api.ts';
import { useStore } from '../store.ts';
import { AgentInfo, InviteDialog, RemoveAgent } from './agents.tsx';
import { ChatCorner } from './chat.tsx';
import { AskTimeSetting, WinPointsSetting } from './dialogs.tsx';
import { FeedbackBox } from './feedback.tsx';
import { Btn, Dialog, Icon, Portrait, useCopied } from './parts.tsx';

/** A link others can open. "localhost" only works on this computer, so there `npm run dev` supplies its network address. */
function roomLink(code: string): string {
  const network = document.querySelector<HTMLMetaElement>('meta[name="network-address"]')?.content;
  return new URL(`/r/${code}`, location.hostname === 'localhost' && network ? network : location.origin).href;
}

export function Lobby({ room, game, onLeave }: { room: RoomView; game: Game; onLeave: () => void }) {
  const [copied, copy] = useCopied();
  const [inviting, setInviting] = useState(false);
  const [read, setRead] = useState<number | null>(null);
  const guest = read === null ? undefined : room.seats[read];
  const leads = room.you !== null && room.you === room.leader;
  const link = roomLink(room.code);
  const canShare = 'share' in navigator && matchMedia('(pointer: coarse)').matches;
  return (
    <main className="lobby">
      <section className="panel">
        <header>
          <div>
            <small>{vi.lobby.room}</small>
            <strong className="room-code" data-id="room-code">{room.code}</strong>
          </div>
          <Btn tone="blue" id="copy" onClick={() => (canShare ? void navigator.share({ title: vi.title, url: link }).catch(() => {}) : copy(link))}>
            {copied ? vi.lobby.copied : canShare ? vi.lobby.share : vi.lobby.copy}
          </Btn>
          {room.agents && <Btn tone="gold" id="invite" onClick={() => setInviting(true)}>{vi.agents.button}</Btn>}
          <span className="gap" />
          <Btn id="leave" onClick={onLeave}>{vi.lobby.leave}</Btn>
        </header>
        <ul className="chairs">
          {room.seats.map((s, i) => (
            <li key={i} className={`${s.kind}${s.kind !== 'empty' && !s.online ? ' away' : ''}`}>
              <div className="frame">
                {s.kind === 'empty' ? <span>?</span> : <Portrait id={s.portrait} />}
                {s.ai && <button type="button" className="about" data-id={`about-${i}`} aria-label={s.name} onClick={() => setRead(i)}><i className="ai-mark">AI</i></button>}
                {i === room.leader && <span className="crown" title={vi.lobby.leader}><Icon id="crown" /></span>}
              </div>
              <b>{s.kind === 'empty' ? vi.lobby.empty : s.name}</b>
              <small>{i === room.you ? vi.lobby.you : s.kind === 'empty' ? vi.lobby.botHere : (s.ai?.model ?? '\u00a0')}</small>
            </li>
          ))}
        </ul>
        <footer>
          <div className="options">
            <label className="setting">
              {vi.lobby.shuffle}
              <input type="checkbox" role="switch" checked={room.shuffleSkills} disabled={!leads} onChange={(e) => game.send({ t: 'options', shuffleSkills: e.target.checked })} />
            </label>
            <label className="setting">
              {vi.agents.allow}
              <input type="checkbox" role="switch" data-id="allow-agents" checked={room.agents} disabled={!leads} onChange={(e) => game.send({ t: 'options', agents: e.target.checked })} />
            </label>
            <AskTimeSetting inRoom={{ room, game }} note={false} />
            <WinPointsSetting inRoom={{ room, game }} note={false} />
            {import.meta.env.DEV && leads && <RigSetting room={room} game={game} />}
          </div>
          <span className="gap" />
          {room.you === null ? (
            <p>{vi.hints.watching}</p>
          ) : leads ? (
            <Btn tone="hit" big id="start" onClick={() => game.send({ t: 'start' })}>{vi.lobby.start}</Btn>
          ) : (
            <p>{vi.lobby.waitLeader(room.seats[room.leader ?? 0]?.name ?? '')}</p>
          )}
        </footer>
        {room.watching > 0 && <p className="note">{vi.lobby.watching(room.watching)}</p>}
      </section>
      <ChatCorner game={game} room={room} />
      {inviting && <InviteDialog room={room} link={link} onClose={() => setInviting(false)} />}
      {guest?.ai && (
        <Dialog title={guest.name} onClose={() => setRead(null)}>
          <AgentInfo card={guest.ai} />
          <RemoveAgent game={game} room={room} seat={read!} onDone={() => setRead(null)} />
        </Dialog>
      )}
    </main>
  );
}

const DEALS: Rig['deal'][] = [null, 'any', ...MINIGAME_IDS];

/** For whoever makes the game: deals you the skill for minigames in every round, or any other skill, so that you need not wait for it. */
function RigSetting({ room, game }: { room: RoomView; game: Game }) {
  const deal = room.rig?.deal ?? null;
  const next = DEALS[(DEALS.indexOf(deal) + 1) % DEALS.length]!;
  const name = deal === null || deal === 'never' ? vi.rig.off : deal === 'any' ? vi.rig.any : vi.minigames[deal].name;
  const gifts = room.rig?.gifts ?? room.seats.map(() => null);
  const give = (id: string): boolean => game.send({ t: 'rig', rig: { deal: null, gifts: gifts.map((_, seat) => (seat === room.you && id ? (id as SkillId) : null)) } });
  return (
    <>
      <div className="setting" title={vi.rig.note}>
        {vi.rig.label}
        <Btn id="rig" tone={deal ? 'gold' : 'quiet'} onClick={() => game.send({ t: 'rig', rig: { deal: next } })}>{name}</Btn>
      </div>
      <label className="setting" title={vi.rig.skillNote}>
        {vi.rig.skill}
        <select data-id="rig-skill" value={gifts[room.you!] ?? ''} onChange={(e) => give(e.target.value)}>
          <option value="">{vi.rig.off}</option>
          {SKILL_IDS.map((id) => <option key={id} value={id}>{vi.skills[id].name}</option>)}
        </select>
      </label>
    </>
  );
}

export function Results({ room, game, onClose }: { room: RoomView; game: Game; onClose: () => void }) {
  const leads = room.you !== null && room.you === room.leader;
  const { me } = useStore(session);
  const note = me?.guest ? vi.results.guest : room.ranked ? vi.results.ranked : vi.results.unranked;
  return (
    <main className="lobby results">
      <section className="panel">
        <h2>{vi.results.title}</h2>
        <ol>
          {room.results!.map((r, i) => (
            <li key={r.seat} className={i === 0 ? 'first' : ''} style={{ animationDelay: `${(3 - i) * 0.14}s` }}>
              <div className="frame small"><Portrait id={r.portrait} width={40} />{i === 0 && <span className="crown"><Icon id="crown" /></span>}</div>
              <b>{r.ai && <i className="ai-mark">AI</i>}{r.name}</b>
              <strong>{r.points}<small> {vi.results.points}</small></strong>
              <dl>
                <dt>{vi.results.record}</dt><dd>{r.tally.won}/{r.tally.tied}/{r.tally.lost}</dd>
                <dt>{vi.results.blackjacks}</dt><dd>{r.tally.blackjacks}</dd>
                <dt>{vi.results.fiveCards}</dt><dd>{r.tally.fiveCards}</dd>
                <dt>{vi.results.busts}</dt><dd>{r.tally.busts}</dd>
                <dt>{vi.results.skills}</dt><dd>{r.tally.skills}</dd>
              </dl>
            </li>
          ))}
        </ol>
        <FeedbackBox game={game} room={room} />
        <footer>
          <p className="note">{note}</p>
          <span className="gap" />
          <Btn id="to-lobby" onClick={onClose}>{vi.results.toLobby}</Btn>
          {leads && <Btn tone="hit" big id="again" onClick={() => game.send({ t: 'start' })}>{vi.lobby.again}</Btn>}
        </footer>
      </section>
      <ChatCorner game={game} room={room} />
    </main>
  );
}
