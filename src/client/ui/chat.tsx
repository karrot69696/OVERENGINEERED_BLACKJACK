/** Talking to everybody in the room: a button, the panel behind it, and the bubbles over the seats. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CHAT_GAP, CHAT_MAX, EMOTES, type ChatLine, type RoomView } from '../../protocol/messages.ts';
import { canSpeak, isRead, lacksVietnamese } from '../audio/voice.ts';
import type { Game } from '../game/game.ts';
import { placeOf, seatSpot, type Place } from '../game/layout.ts';
import { vi } from '../i18n/vi.ts';
import { changeSettings, settings, VOICES } from '../settings.ts';
import { useStore } from '../store.ts';
import { viewport } from '../viewport.ts';
import { Btn, Icon } from './parts.tsx';

/** For as long as it takes to read it. */
const readingTime = (text: string): number => Math.min(9000, 2200 + text.length * 55);

/** How many lines have come since the panel was last open. */
export function useUnread(game: Game, open: boolean): number {
  const lines = useStore(game.chat);
  const last = lines.at(-1)?.id ?? 0;
  const [seen, setSeen] = useState(last);
  useEffect(() => {
    if (open) setSeen(last);
  }, [open, last]);
  return open ? 0 : lines.filter((l) => l.id > seen && l.who !== game.view.value.room?.who).length;
}

export const ChatButton = ({ unread, open, onClick }: { unread: number; open: boolean; onClick: () => void }) => (
  <Btn id="chat" title={vi.misc.chat} chosen={open || undefined} onClick={onClick}>
    <Icon id="chat" />
    {unread > 0 && <sup data-id="unread">{Math.min(unread, 99)}</sup>}
  </Btn>
);

export function ChatPanel({ game, room, onClose }: { game: Game; room: RoomView; onClose: () => void }) {
  const lines = useStore(game.chat);
  const muted = useStore(game.muted);
  const { voice } = useStore(settings);
  const [text, setText] = useState('');
  const [phrases, setPhrases] = useState(false);
  const spoke = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [lines, phrases]);
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches) field.current?.focus(); // on a phone the keyboard would cover the table
  }, []);

  const say = (what: string): boolean => {
    const now = performance.now();
    if (!what.trim() || now - spoke.current < CHAT_GAP || !game.send({ t: 'chat', text: what })) return false;
    spoke.current = now;
    return true;
  };
  return (
    <section className="panel chat" data-id="chat-panel" onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onClose())}>
      <header>
        <b>{vi.chat.title}</b>
        {canSpeak && (
          <Btn id="voice" title={vi.chat.voice} onClick={() => changeSettings({ voice: VOICES[(VOICES.indexOf(voice) + 1) % VOICES.length]! })}>
            {vi.chat.voices[voice]}
          </Btn>
        )}
        <button type="button" className="close" aria-label={vi.misc.close} onClick={onClose}>×</button>
      </header>
      {voice !== 'off' && lacksVietnamese() && <p className="note">{vi.chat.noVoice}</p>}
      <ul ref={list} aria-live="polite">
        {lines.length === 0 && <li className="note">{vi.chat.empty}</li>}
        {lines.map((line) => {
          const mine = line.who === room.who;
          const off = muted.has(line.who);
          return (
            <li key={line.id} className={mine ? 'mine' : off ? 'off' : ''}>
              <button type="button" disabled={mine} title={mine ? undefined : off ? vi.chat.unmute(line.name) : vi.chat.mute(line.name)} onClick={() => game.mute(line.who)}>
                {line.ai && <i className="ai-mark">AI</i>}{line.name}
              </button>{' '}
              {off ? vi.chat.muted : line.text}
            </li>
          );
        })}
      </ul>
      {phrases && (
        <div className="phrases">
          {EMOTES.map((id) => <Btn key={id} onClick={() => say(vi.emotes[id]) && setPhrases(false)}>{vi.emotes[id]}</Btn>)}
        </div>
      )}
      <form onSubmit={(e) => (e.preventDefault(), say(text) && setText(''))}>
        <Btn id="phrases" title={vi.chat.phrases} chosen={phrases} onClick={() => setPhrases(!phrases)}>…</Btn>
        <input ref={field} data-id="say" value={text} maxLength={CHAT_MAX} placeholder={vi.chat.placeholder} aria-label={vi.chat.placeholder} autoComplete="off" enterKeyHint="send" onChange={(e) => setText(e.target.value)} />
        <Btn tone="hit" id="send" disabled={!text.trim()} onClick={() => say(text) && setText('')}>{vi.chat.send}</Btn>
      </form>
    </section>
  );
}

/** The button and its panel, for screens without a table. What is said shows beside the button for a moment. */
export function ChatCorner({ game, room }: { game: Game; room: RoomView }) {
  const [open, setOpen] = useState(false);
  const bounds = useStore(viewport);
  const unread = useUnread(game, open);
  return (
    <div className="chat-corner" style={{ left: bounds.left + 6 }}>
      {open ? <ChatPanel game={game} room={room} onClose={() => setOpen(false)} /> : <Whispers game={game} everybody />}
      <div className="tools"><ChatButton unread={unread} open={open} onClick={() => setOpen(!open)} /></div>
    </div>
  );
}

/** What was said last, where there is no seat to put a bubble over: by people who watch, or by everybody. */
export function Whispers({ game, everybody = false }: { game: Game; everybody?: boolean }) {
  const [shown, drop] = useSpoken(game, useCallback((line: ChatLine) => everybody || line.seat === null, [everybody]));
  return (
    <ul className="whispers">
      {shown.slice(-3).map((line) => <Whisper key={line.id} line={line} onGone={drop} />)}
    </ul>
  );
}

function Whisper({ line, onGone }: { line: ChatLine; onGone: (id: number) => void }) {
  useFading(line, onGone);
  return <li><b>{line.name}</b> {line.text}</li>;
}

export function Bubbles({ game, room }: { game: Game; room: RoomView }) {
  const [shown, drop] = useSpoken(game, useCallback((line: ChatLine) => line.seat !== null, []));
  const bounds = useStore(viewport);
  // One for each seat, the last thing they have said.
  return shown.filter((line, i) => shown.findLastIndex((l) => l.seat === line.seat) === i).map((line) => {
    const place = placeOf(line.seat!, room.you, room.seats.length);
    const at = seatSpot(place, bounds);
    return <Bubble key={line.id} line={line} place={place} x={at.x} y={at.y - 34} onGone={drop} />;
  });
}

/** Each bubble times itself, so one person talking never keeps another's on screen. */
function Bubble({ line, place, x, y, onGone }: { line: ChatLine; place: Place; x: number; y: number; onGone: (id: number) => void }) {
  useFading(line, onGone);
  const read = isRead(line, useStore(settings).voice);
  return <div className={`bubble ${place}`} style={{ left: x, top: y }} title={read ? vi.chat.voice : undefined}>{line.text}</div>;
}

function useFading({ id, text }: ChatLine, onGone: (id: number) => void): void {
  useEffect(() => {
    const t = setTimeout(() => onGone(id), readingTime(text));
    return () => clearTimeout(t);
  }, [id, text, onGone]);
}

/** Lines as they are spoken, until they are dropped again. */
function useSpoken(game: Game, which: (line: ChatLine) => boolean): [ChatLine[], (id: number) => void] {
  const [shown, setShown] = useState<ChatLine[]>([]);
  useEffect(() => game.spoken.subscribe(() => {
    const line = game.spoken.value;
    if (line && which(line)) setShown((s) => [...s, line].slice(-8));
  }), [game, which]);
  return [shown, useCallback((id) => setShown((s) => s.filter((l) => l.id !== id)), [])];
}
