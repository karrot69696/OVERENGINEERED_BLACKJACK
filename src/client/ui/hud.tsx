/** Everything around the table while a match is on. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { battleValue, flawOf, leastOf, type Flaw, type Seat } from '../../engine/index.ts';
import type { RoomView } from '../../protocol/messages.ts';
import { sfx } from '../audio/sfx.ts';
import { RANK_TEXT } from '../game/art/cards.ts';
import { SKILL_COLOUR } from '../game/art/icons.ts';
import { contractUrl } from '../game/art/props.ts';
import type { Clock, Game, Snapshot } from '../game/game.ts';
import { handZone } from '../game/layout.ts';
import { noteOn } from '../game/log.ts';
import { vi } from '../i18n/vi.ts';
import { useStore, type Store } from '../store.ts';
import { viewport } from '../viewport.ts';
import { AgentInfo, RemoveAgent } from './agents.tsx';
import { Bubbles, ChatButton, ChatPanel, useUnread, Whispers } from './chat.tsx';
import { RulesDialog, SettingsDialog, SkillInfo } from './dialogs.tsx';
import { Draft } from './draft.tsx';
import { Party } from './party.tsx';
import { Btn, Dialog, Face, Icon } from './parts.tsx';

export function Hud({ game, view, room, inspected, onLeave }: {
  game: Game;
  view: Snapshot;
  room: RoomView;
  inspected: Store<Seat | null>;
  onLeave: () => void;
}) {
  const [open, setOpen] = useState<'log' | 'chat' | 'menu' | 'rules' | 'settings' | null>(null);
  const bounds = useStore(viewport);
  const table = view.table!;
  const { you } = room;
  const film = useStore(game.film);
  const unread = useUnread(game, open === 'chat');
  const toggle = (what: typeof open): void => setOpen(open === what ? null : what);

  return (
    <div className={film ? 'hud away' : 'hud'}>
      <div className={view.showing === 'skillUsed' ? 'corner hushed' : 'corner'} style={{ left: bounds.left + 6 }}>
        <b>{table.round > 0 ? vi.table.round(table.round) : ''}</b> <span>{vi.lobby.room} {room.code}</span>{you === null && <em> {vi.misc.watching}</em>}
        <ul className="ticker" aria-live="polite">
          {view.log.slice(-3).map((l) => <li key={l.id} className={l.strong ? 'strong' : ''}>{l.text}</li>)}
        </ul>
      </div>

      {view.foresight.some(Boolean) && (
        <div className="foresight" style={{ right: bounds.right + 54 }} title={vi.table.deckTop}>
          {view.foresight.map((f, i) => <b key={i} className={f?.suit}>{f ? RANK_TEXT[f.rank] : '?'}</b>)}
        </div>
      )}

      <div className="tools" style={{ left: bounds.left + 6 }}>
        <Btn id="log" title={vi.misc.log} onClick={() => toggle('log')}><Icon id="log" /></Btn>
        <ChatButton unread={unread} open={open === 'chat'} onClick={() => toggle('chat')} />
        <Btn id="menu" title={vi.misc.menu} onClick={() => toggle('menu')}><Icon id="menu" /></Btn>
      </div>

      {view.panel?.screen === 'draft' ? <Draft game={game} view={view} panel={view.panel} />
        : view.panel?.screen === 'party' ? <Party view={view} panel={view.panel} />
        : <Console game={game} view={view} />}
      <Skills game={game} view={view} inspected={inspected} />

      {/* Nothing may lie over what somebody is choosing from. The chat still has it. */}
      <div hidden={view.panel?.screen !== undefined}><Bubbles game={game} room={room} /></div>
      {open !== 'chat' && <div className="chat-corner" style={{ left: bounds.left + 50 }}><Whispers game={game} /></div>}

      {film && <button type="button" className="curtain" aria-label={vi.buttons.skip} onPointerDown={game.skip} />}
      {open === 'log' && (
        <Dialog title={vi.misc.log} onClose={() => setOpen(null)}>
          <Log lines={view.log} />
        </Dialog>
      )}
      {open === 'chat' && (
        <div className="chat-corner" style={{ left: bounds.left + 50 }}><ChatPanel game={game} room={room} onClose={() => setOpen(null)} /></div>
      )}
      {open === 'menu' && (
        <Dialog title={vi.misc.menu} onClose={() => setOpen(null)}>
          <div className="stack">
            <Btn tone="hit" onClick={() => setOpen('rules')}>{vi.menu.rules}</Btn>
            <Btn tone="blue" onClick={() => setOpen('settings')}>{vi.menu.settings}</Btn>
            <Btn tone="red" id="leave" onClick={onLeave}>{vi.lobby.leave}</Btn>
          </div>
        </Dialog>
      )}
      {open === 'rules' && <RulesDialog onClose={() => setOpen(null)} />}
      {open === 'settings' && <SettingsDialog inRoom={{ room, game }} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Your side of the table: the question and its buttons, your time and your total. In the tutorial the coach asks the questions. */
export function Console({ game, view, coach }: { game: Game; view: Snapshot; coach?: ReactNode }) {
  const bounds = useStore(viewport);
  const zone = handZone(bounds);
  const { panel } = view;
  const you = view.room!.you;
  const me = you === null ? null : view.table!.seats[you]!;
  const { hand: mine, halved, invincible } = me ?? { hand: [], halved: false, invincible: false };
  const hand = view.swapped ?? mine;
  const known = hand.flatMap((c) => (c.face ? [{ ...c, face: c.face }] : []));
  const sum = you !== null && known.length > 0 && known.length === hand.length ? battleValue(known, halved) : null;
  const flaw = sum && flawOf(known, sum.value, leastOf(view.table!, you!));
  // One Quyết Đấu a round at most, so if you have it, the hand being shot at is yours.
  const shot = view.showing === 'handShot' && you !== null && view.table!.seats[you]!.skill === 'liDon';
  const held = useLanded(sum && !onStage(view) && !shot ? {
    total: invincible ? vi.table.twoAces : vi.table.points(halved ? vi.table.half(sum.total, sum.value) : sum.value, flaw === 'young'),
    flaw: invincible ? null : flaw,
    note: noteOn({ ...me!, hand }),
  } : null, game.myCardsLanded);
  const hint = panel ? (
    <p className={view.table!.seer?.held ? 'hint beside' : 'hint'}>{panel.hint}</p>
  ) : (
    <p className="hint waiting">
      {!view.busy && view.waitingFor.length > 0 && vi.hints.waiting(view.waitingFor.map(game.name).join(', '))}
      {you === null && view.waitingFor.length === 0 && vi.hints.watching}
    </p>
  );
  return (
    <section className="console" style={{ left: zone.x - 4, width: zone.w + 8 }}>
      {coach === undefined ? hint : coach}
      {panel && (
        <div className="row">
          {panel.buttons.filter((b) => !(b.skill && view.plain)).map((b) => (
            <Btn
              key={b.id}
              id={b.id}
              tone={b.tone}
              disabled={b.blocked !== undefined}
              title={b.blocked || undefined}
              onClick={b.press}
              chosen={b.chosen}
              {...(b.skill && { style: { '--tone': SKILL_COLOUR[b.skill] } as React.CSSProperties })}
            >
              {b.heart ? <img className="sticker" src={contractUrl()} alt="" /> : b.skill && <Face id={b.skill} />}{b.label}{b.uses !== undefined && <sub>{b.uses}</sub>}
            </Btn>
          ))}
          {panel.canMute && (
            <label className="mute">
              <input type="checkbox" checked={view.autoPass} onChange={(e) => game.setAutoPass(e.target.checked)} />
              {vi.buttons.mute}
            </label>
          )}
        </div>
      )}
      {held?.note && <p className="hint note" data-id="note">{held.note}</p>}
      <div className="fuse-row">
        {held && <b key={held.total} className={`total ${held.flaw ?? ''}`} data-id="total">{held.total}</b>}
        <Fuse clock={view.clock} />
      </div>
    </section>
  );
}

/** Somebody is being shown to the whole table: a new host, or whoever hid behind another skill. Nothing may lie over that. */
const onStage = ({ showing }: Snapshot): boolean => showing === 'roundStarted' || showing === 'unmasked';

/** Your skill beside your portrait, and what anyone's does once you ask. */
export function Skills({ game, view, inspected }: { game: Game; view: Snapshot; inspected: Store<Seat | null> }) {
  const bounds = useStore(viewport);
  const inspect = useStore(inspected);
  useEffect(() => () => inspected.set(null), [inspected]);
  const { seats, round, phase } = view.table!;
  const you = view.room!.you;
  if (view.plain) return null;
  const unknown = round === 0 || phase === 'draft'; // nobody has a skill yet
  const mine = you === null || unknown ? null : seats[you]!;
  const read = inspect === null || unknown ? null : seats[inspect];
  const card = inspect === null ? undefined : view.room!.seats[inspect]?.ai;
  return (
    <>
      {mine && !onStage(view) && view.showing !== 'scytheSwung' && view.panel?.screen !== 'party' && (
        <button type="button" className="my-skill panel" style={{ right: bounds.right + 90, '--tone': SKILL_COLOUR[mine.skill] } as React.CSSProperties} onClick={() => inspected.set(you)}>
          <span className="crest"><Face id={mine.skill} size={34} /></span>
          <b>{vi.skills[mine.skill].name}</b>
          <small>{mine.disguise ? vi.disguise.as(vi.skills[mine.disguise.skill].name) : vi.rules.usesLeft(mine.uses)}</small>
        </button>
      )}
      {(read || card) && (
        <Dialog title={game.name(inspect!)} onClose={() => inspected.set(null)}>
          {card && <AgentInfo card={card} />}
          {card && <RemoveAgent game={game} room={view.room!} seat={inspect!} onDone={() => inspected.set(null)} />}
          {read && <SkillInfo id={read.skill} uses={read.uses} />}
          {read?.disguise && <h3>{vi.disguise.seen}</h3>}
          {read?.disguise && <SkillInfo id={read.disguise.skill} uses={read.disguise.uses} />}
        </Dialog>
      )}
    </>
  );
}

/** What your hand amounts to, and what there is to say about it. */
interface Held {
  total: string;
  flaw: Flaw | null;
  note: string | null;
}

/** It changes once the cards have landed, however slow the device, so the number never gives a card away. What is over goes at once. */
function useLanded(now: Held | null, landed: () => boolean): Held | null {
  const [shown, setShown] = useState<Held | null>(null);
  const key = now && JSON.stringify(now);
  useEffect(() => {
    if (key === null) return setShown(null);
    let timer = setTimeout(function look() {
      if (landed()) setShown(JSON.parse(key) as Held);
      else timer = setTimeout(look, 30);
    }, 260);
    return () => clearTimeout(timer);
  }, [key, landed]);
  return now && shown;
}

/** Your time, burning down. The last five seconds tick, unless there never were any more. */
export function Fuse({ clock }: { clock: Clock | null }) {
  useEffect(() => {
    if (!clock || clock.ms <= 5000) return;
    const timers = [5, 4, 3, 2, 1].map((s) => {
      const wait = clock.ends - performance.now() - s * 1000;
      return wait > 0 ? setTimeout(() => sfx.play('warn'), wait) : 0;
    });
    return () => timers.forEach(clearTimeout);
  }, [clock]);
  if (!clock) return <div className="fuse" />;
  const spent = Math.max(0, clock.ms - (clock.ends - performance.now()));
  return (
    <div className="fuse on">
      <i key={clock.ends} style={{ animationDuration: `${clock.ms}ms`, animationDelay: `${-spent}ms` }} />
    </div>
  );
}

function Log({ lines }: { lines: Snapshot['log'] }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [lines]);
  return (
    <ul className="log" ref={list}>
      {lines.map((l) => <li key={l.id} className={l.strong ? 'strong' : ''}>{l.text}</li>)}
    </ul>
  );
}
