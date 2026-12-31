/** Everything around the table while a match is on. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { battleValue, BUST_OVER, type Seat } from '../../engine/index.ts';
import { EMOTES, type RoomView } from '../../protocol/messages.ts';
import { sfx } from '../audio/sfx.ts';
import { RANK_TEXT } from '../game/art/cards.ts';
import { SKILL_COLOUR } from '../game/art/icons.ts';
import type { Clock, Game, Snapshot } from '../game/game.ts';
import { handZone, placeOf, seatSpot, type Place } from '../game/layout.ts';
import { vi } from '../i18n/vi.ts';
import { useStore, type Store } from '../store.ts';
import { viewport } from '../viewport.ts';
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
        <Btn id="chat" title={vi.misc.chat} disabled={you === null} onClick={() => toggle('chat')}><Icon id="chat" /></Btn>
        <Btn id="menu" title={vi.misc.menu} onClick={() => toggle('menu')}><Icon id="menu" /></Btn>
      </div>

      {view.panel?.screen === 'draft' ? <Draft game={game} view={view} panel={view.panel} />
        : view.panel?.screen === 'party' ? <Party view={view} panel={view.panel} />
        : <Console game={game} view={view} />}
      <Skills game={game} view={view} inspected={inspected} />

      <Emotes game={game} room={room} />

      {film && <button type="button" className="curtain" aria-label={vi.buttons.skip} onPointerDown={game.skip} />}
      {open === 'log' && (
        <Dialog title={vi.misc.log} onClose={() => setOpen(null)}>
          <Log lines={view.log} />
        </Dialog>
      )}
      {open === 'chat' && (
        <div className="panel phrases" style={{ left: bounds.left + 50 }}>
          {EMOTES.map((id) => <Btn key={id} onClick={() => (game.send({ t: 'emote', id }), setOpen(null))}>{vi.emotes[id]}</Btn>)}
        </div>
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
  const { hand: mine, halved } = you === null ? { hand: [], halved: false } : view.table!.seats[you]!;
  const hand = view.swapped ?? mine;
  const sum = hand.length > 0 && hand.every((c) => c.face) ? battleValue(hand.map((c) => ({ ...c, face: c.face! })), halved) : null;
  // One Quyết Đấu a round at most, so if you have it, the hand being shot at is yours.
  const shot = view.showing === 'handShot' && you !== null && view.table!.seats[you]!.skill === 'liDon';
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
              {b.skill && <Face id={b.skill} />}{b.label}{b.uses !== undefined && <sub>{b.uses}</sub>}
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
      <div className="fuse-row">
        {sum && !onStage(view) && !shot && <Total text={vi.table.points(halved ? vi.table.half(sum.total, sum.value) : sum.value)} bust={sum.value > BUST_OVER} landed={game.myCardsLanded} />}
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
  if (view.plain || round === 0 || phase === 'draft') return null;
  const mine = you === null ? null : seats[you]!;
  const read = inspect === null ? null : seats[inspect];
  return (
    <>
      {mine && !onStage(view) && view.showing !== 'scytheSwung' && view.panel?.screen !== 'party' && (
        <button type="button" className="my-skill panel" style={{ right: bounds.right + 90, '--tone': SKILL_COLOUR[mine.skill] } as React.CSSProperties} onClick={() => inspected.set(you)}>
          <span className="crest"><Face id={mine.skill} size={34} /></span>
          <b>{vi.skills[mine.skill].name}</b>
          <small>{mine.disguise ? vi.disguise.as(vi.skills[mine.disguise.skill].name) : vi.rules.usesLeft(mine.uses)}</small>
        </button>
      )}
      {read && (
        <Dialog title={game.name(inspect!)} onClose={() => inspected.set(null)}>
          <SkillInfo id={read.skill} uses={read.uses} />
          {read.disguise && <h3>{vi.disguise.seen}</h3>}
          {read.disguise && <SkillInfo id={read.disguise.skill} uses={read.disguise.uses} />}
        </Dialog>
      )}
    </>
  );
}

/** Your total. It changes once the cards have landed, however slow the device, so the number never gives a card away. */
function Total({ text, bust, landed }: { text: string; bust: boolean; landed: () => boolean }) {
  const [shown, setShown] = useState<{ text: string; bust: boolean } | null>(null);
  useEffect(() => {
    let timer = setTimeout(function look() {
      if (landed()) setShown({ text, bust });
      else timer = setTimeout(look, 30);
    }, 260);
    return () => clearTimeout(timer);
  }, [text, bust, landed]);
  if (shown === null) return null;
  return <b key={shown.text} className={shown.bust ? 'total bust' : 'total'} data-id="total">{shown.text}</b>;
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

function Emotes({ game, room }: { game: Game; room: RoomView }) {
  const latest = useStore(game.emotes);
  const bounds = useStore(viewport);
  const [shown, setShown] = useState<NonNullable<typeof latest>[]>([]);
  useEffect(() => {
    if (latest) setShown((s) => [...s.filter((e) => e.seat !== latest.seat), latest]);
  }, [latest]);
  return shown.map((e) => {
    const place = placeOf(e.seat, room.you, room.seats.length);
    const at = seatSpot(place, bounds);
    const gone = (): void => setShown((s) => s.filter((other) => other.key !== e.key));
    return <Bubble key={e.key} text={vi.emotes[e.id]} place={place} x={at.x} y={at.y - 34} onGone={gone} />;
  });
}

/** Each bubble times itself, so one person talking never keeps another's on screen. */
function Bubble({ text, place, x, y, onGone }: { text: string; place: Place; x: number; y: number; onGone: () => void }) {
  const gone = useRef(onGone);
  useEffect(() => {
    const t = setTimeout(() => gone.current(), 2600);
    return () => clearTimeout(t);
  }, []);
  return <div className={`bubble ${place}`} style={{ left: x, top: y }}>{text}</div>;
}
