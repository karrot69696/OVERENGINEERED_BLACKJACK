/** The sound lab: hear every effect in the scene it belongs to, drop in your own, cut it, and compare. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SKILL_IDS } from '../../src/engine/index.ts';
import { wakeAudio, type SoundId } from '../../src/client/audio/sfx.ts';
import { vi } from '../../src/client/i18n/vi.ts';
import music from '../../src/client/assets/music/music.json';
import ost from '../../src/client/assets/music/soundtrack.mp3?url';
import fixes from 'virtual:fixes';
import scenes from 'virtual:scenes';
import { cut, keep, lengthOf, render, wav, withoutEnds, withoutSilence, zip, type Clip, type Span } from './audio.ts';
import { examples } from './example.ts';
import './lab.css';
import { catchUp, onState, send, served } from './mac.ts';
import { forget, save, saved } from './shelf.ts';
import { Theatre, type Mine, type Voice } from './theatre.tsx';
import type { RowId, Scene } from './types.ts';
import { Wave, type Selection } from './wave.tsx';

const GROUPS: [string, RowId[]][] = [
  ['Music', ['soundtrack']],
  ['Buttons', ['hover', 'click', 'error', 'warn', 'join']],
  ['Cards and turns', ['card', 'flip', 'shuffle', 'whoosh', 'thud', 'turn', 'yourTurn', 'tick', 'camera']],
  ['Battles and points', ['count', 'hit', 'lose', 'tie', 'coin', 'boost', 'jackpot', 'crown', 'win', 'over']],
  ['Skills', [...SKILL_IDS]],
  ['Big scenes', ['unmask', 'sparkle', 'chains', 'step', 'slash', 'parry', 'shot', 'gunSpin']],
  ['Tố Giác’s girl', ['cuffThrow', 'cuffSnap', 'cuffPull', 'giveBack', 'tiger', 'slam', 'firePillar', 'wreckFlies', 'wreckLands']],
  ['Tiên Tri’s girl', ['seerEye', 'seerTheme', 'seerSwing', 'seerWhirl', 'seerGather', 'seerBurst', 'seerBeams', 'seerImpact', 'seerZodiac', 'seerLight', 'seerShimmer', 'seerFold']],
  ['Vùng Ký Ức’s girl', ['memorySpark', 'memoryFlash', 'memoryFilm', 'clockTick', 'clockRewind', 'clockStop', 'clockOpen']],
  ['Minigames', ['go', 'jump', 'flap', 'crash', 'flag', 'plot', 'rob', 'usurp', 'dethroned', 'snatch']],
];
const ALL = GROUPS.flatMap(([, ids]) => ids);
/** The game plays these several times in a row, each time a little higher. */
const CLIMBING = new Set<RowId>(['flip', 'count', 'coin', 'tick', 'plot', 'rob']);
const QUIET = -45;
/** Music may fade in and out, so less of it counts as silence. */
const quietOf = (id: RowId): number => (id === 'soundtrack' ? -60 : QUIET);
const silenceOff = (id: RowId) => (id === 'soundtrack' ? withoutEnds : withoutSilence);
const title = (id: RowId): string => ((SKILL_IDS as readonly string[]).includes(id) ? vi.skills[id as keyof typeof vi.skills].name : id);
/** The music has no moment of its own, so it plays under every scene of every effect. */
const scenesOf = (id: RowId): Scene[] =>
  id === 'soundtrack' ? ALL.flatMap((s) => (s === 'soundtrack' ? [] : scenes[s]!.map((scene) => ({ ...scene, label: `${title(s)}: ${scene.label}` })))) : scenes[id]!;
const SCENES = Object.fromEntries(ALL.map((id) => [id, scenesOf(id)])) as Record<RowId, Scene[]>;
const seconds = (samples: number, rate: number): string => `${(samples / rate).toFixed(2)} s`;

/** What has been done to a clip, for undo. `auto` is what the last cutting of silence started from. */
interface History { past: Span[][]; future: Span[][]; auto: Span[] | null }
const FRESH: History = { past: [], future: [], auto: null };

const decode = async (url: string): Promise<AudioBuffer> => wakeAudio().decodeAudioData(await (await fetch(url)).arrayBuffer());
/** Every one is only decoded once it is wanted. */
const corrected = new Map<RowId, AudioBuffer>();
let soundtrack: Promise<AudioBuffer> | null = null;
/** Some browsers leave the silence in that every .mp3 begins with, in seconds. */
const PADDING = 1105 / 48000;

const theatre = await Theatre.open(document.getElementById('scene')!);

function Lab() {
  const [id, setId] = useState<RowId>('card');
  const [which, setWhich] = useState(0);
  const [clips, setClips] = useState<Partial<Record<RowId, Clip>>>({});
  const [histories, setHistories] = useState<Partial<Record<RowId, History>>>({});
  const [selection, setSelection] = useState<Selection>(null);
  const [only, setOnly] = useState(false);
  const [db, setDb] = useState(QUIET);
  const [playing, setPlaying] = useState<Voice | null>(null);
  const [heard, setHeard] = useState<{ id: SoundId; key: number }[]>([]);
  const [note, setNote] = useState('');
  const [band, setBand] = useState(false);
  const [over, setOver] = useState(false);
  const [sent, setSent] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const head = useRef<{ context: AudioContext; at: number; from: number; to: number; rate: number; loops?: boolean } | null>(null);

  const isMusic = id === 'soundtrack';
  const list = SCENES[id];
  const scene = list[which] ?? list[0]!;
  const clip = clips[id];
  const history = histories[id] ?? FRESH;
  /** Only for the recording it was made from, and in a browser that does not have it. */
  const fits = fixes[id] && (!clip || Math.abs(lengthOf(clip.spans) / clip.rate - fixes[id].seconds) < 0.01 || clip.before);
  const fix = fits ? fixes[id]! : null;

  useEffect(() => {
    onState(setSent);
    saved().then((all) => (setClips((now) => ({ ...all, ...now })), catchUp(all)), () => setNote('This browser does not let the page store anything, so your audio is gone when you close it.'));
  }, []);
  useEffect(() => theatre.pose(scene), [scene]);
  useEffect(() => (setSelection(null), setPlaying(null), setDb(quietOf(id)), (head.current = null), undefined), [id]);

  /** Every clip the way it sounds now. A cut makes new spans, so the old buffer is found no more. */
  const buffers = useRef(new WeakMap<readonly Span[], AudioBuffer>());
  const bufferOf = useCallback((c: Clip): AudioBuffer | null => {
    if (lengthOf(c.spans) === 0) return null;
    let buffer = buffers.current.get(c.spans);
    if (!buffer) {
      const channels = render(c, c.spans);
      buffer = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0]!.length, sampleRate: c.rate });
      channels.forEach((data, i) => buffer!.copyToChannel(data, i));
      buffers.current.set(c.spans, buffer);
    }
    return buffer;
  }, []);
  const mineOf = useCallback((of: SoundId, voice: Voice): Mine | null => {
    const better = voice === 'fixed' && of === id && corrected.get(of);
    if (better) return { buffer: better, volume: fixes[of]?.volume ?? clips[of]?.volume ?? 1, climbs: clips[of]?.climbs ?? false };
    const c = clips[of];
    const buffer = c && bufferOf(c);
    return buffer ? { buffer, volume: c.volume, climbs: c.climbs } : null;
  }, [clips, bufferOf, id]);
  theatre.mine = mineOf;
  const buffer = clip ? bufferOf(clip) : null;
  const shape = useMemo(() => buffer?.getChannelData(0) ?? null, [buffer]);

  const change = (of: RowId, now: Clip): void => {
    const next = { ...now, at: Date.now() };
    send(of, next);
    setClips((all) => ({ ...all, [of]: next }));
    save(of, next).catch(() => setNote('This one could not be stored. Save your sounds before you close the page.'));
  };
  const edit = (spans: Span[], auto: Span[] | null = null): void => {
    if (!clip) return;
    if (lengthOf(spans) === 0) return setNote('Nothing would be left of it.');
    // Moving the silence slider is one step, however far it goes.
    const past = auto && history.auto === auto ? history.past : [...history.past, clip.spans];
    setHistories((all) => ({ ...all, [id]: { past, future: [], auto } }));
    change(id, { ...clip, spans });
    setSelection(null);
  };
  const step = (from: 'past' | 'future', to: 'past' | 'future'): void => {
    const spans = history[from].at(-1);
    if (!clip || !spans) return;
    setHistories((all) => ({ ...all, [id]: { ...history, [from]: history[from].slice(0, -1), [to]: [...history[to], clip.spans], auto: null } }));
    change(id, { ...clip, spans });
    setSelection(null);
  };
  const cutSilence = (limit: number): void => {
    if (!clip) return;
    const base = history.auto ?? clip.spans;
    const spans = silenceOff(id)(clip, base, limit);
    if (spans.length === 0) return setNote('There is nothing to hear in it.');
    edit(spans, base);
    setNote(`Cut ${seconds(lengthOf(base) - lengthOf(spans), clip.rate)} of silence.`);
  };

  const load = async (files: File[]): Promise<void> => {
    const notes: string[] = [];
    for (const file of files) {
      const name = file.name.replace(/\.[^.]*$/, '').toLowerCase();
      const of = files.length === 1 ? id : ALL.find((s) => s.toLowerCase() === name || title(s).toLowerCase() === name.normalize());
      if (!of) {
        notes.push(`${file.name}: no sound has that name.`);
        continue;
      }
      try {
        const audio = await wakeAudio().decodeAudioData(await file.arrayBuffer());
        const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) => audio.getChannelData(i).slice());
        const all: Span[] = [[0, audio.length]];
        const raw = { channels, rate: audio.sampleRate };
        const spans = silenceOff(of)(raw, all, quietOf(of));
        if (spans.length === 0) {
          notes.push(`${file.name} is silent.`);
          continue;
        }
        change(of, { name: file.name, ...raw, spans, volume: 1, climbs: false, music: clips[of]?.music ?? (of === 'soundtrack' || undefined) });
        setHistories((h) => ({ ...h, [of]: { past: [all], future: [], auto: all } }));
        notes.push(`${file.name} is now ${title(of)}. Cut ${seconds(audio.length - lengthOf(spans), audio.sampleRate)} of silence.`);
      } catch {
        notes.push(`${file.name} is not audio that this browser can read.`);
      }
    }
    setSelection(null);
    setDb(quietOf(id));
    setNote(notes.join(' '));
  };

  const better = async (): Promise<AudioBuffer> => {
    const buffer = corrected.get(id) ?? (await decode(fix!.url));
    corrected.set(id, buffer);
    return buffer;
  };
  const takeFix = async (): Promise<void> => {
    if (!clip || !fix) return;
    const audio = await better();
    const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i).slice());
    setHistories(({ [id]: _, ...rest }) => rest);
    setSelection(null);
    change(id, { name: `${clip.name} (corrected)`, channels, rate: audio.sampleRate, spans: [[0, audio.length]], volume: fix.volume ?? clip.volume, climbs: clip.climbs, music: clip.music, before: clip });
    setNote('The corrected one is yours now. Your recording is kept, and "Back to my recording" brings it back.');
  };
  const goBack = (): void => {
    if (!clip?.before) return;
    setHistories(({ [id]: _, ...rest }) => rest);
    setSelection(null);
    change(id, clip.before);
    setNote('Your own recording is back.');
  };
  const toggleBand = async (): Promise<void> => {
    head.current = null;
    setPlaying(null);
    setBand(!band);
    if (band) return theatre.music(null);
    setNote('Getting the soundtrack…');
    try {
      const buffer = await (soundtrack ??= decode(ost));
      const { first, seconds: length } = music.soundtrack;
      await theatre.music({ buffer, volume: 1, climbs: false }, first + (buffer.duration - length > PADDING / 2 ? PADDING : 0));
      setNote('The soundtrack plays under everything now, and the scenes keep its beat.');
    } catch {
      soundtrack = null;
      setBand(false);
      setNote('This browser cannot play the soundtrack.');
    }
  };

  const preview = async (voice: Voice): Promise<void> => {
    if (isMusic && voice === 'original') return setNote('The game has no music of its own to compare with.');
    if (voice === 'mine' && !buffer) return setNote('Drop your audio in first.');
    if (voice === 'fixed') {
      if (!fix) return setNote('Nothing about this one needed correcting.');
      await better();
    }
    if (isMusic) setBand(false);
    head.current = null;
    setPlaying(voice);
    setHeard([]);
    theatre.onSound = (s) => setHeard((all) => [...all, { id: s, key: performance.now() + Math.random() }].slice(-14));
    if (isMusic) {
      const [{ rate }, song] = [clip!, buffer!];
      return theatre.score(list, which, { buffer: song, volume: clip!.volume, climbs: false }, only ? id : null, (at) => {
        head.current = { context: wakeAudio(), at, from: 0, to: song.length, rate, loops: true };
      }, (n) => setNote(`Scene ${n + 1} of ${list.length}, ${list[n]!.label}`));
    }
    if (await theatre.play(scene, voice, only ? id : null)) setPlaying(null);
  };
  const stop = (): void => (theatre.stop(), (head.current = null), setPlaying(null));
  const listen = async (): Promise<void> => {
    if (!clip || !buffer) return;
    if (head.current) return stop();
    setPlaying(null);
    const [from, to] = selection ?? [0, buffer.length];
    const { context, source } = await theatre.listen({ mine: { buffer, volume: clip.volume, climbs: false }, from: from / clip.rate, length: (to - from) / clip.rate, music: isMusic });
    const mine = (head.current = { context, at: context.currentTime, from, to, rate: clip.rate });
    source!.addEventListener('ended', () => head.current === mine && (head.current = null));
  };
  const playhead = useCallback((): number | null => {
    const h = head.current;
    if (!h) return null;
    const gone = (h.context.currentTime - h.at) * h.rate;
    return h.loops ? gone % h.to : Math.min(h.to, h.from + gone);
  }, []);

  const download = (name: string, files: Parameters<typeof zip>[0]): void => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(zip(files));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };
  const saveExamples = async (ids?: SoundId[]): Promise<void> => {
    setNote('Making the files…');
    const files = await examples(ids);
    download(ids ? `${ids[0]}-example.zip` : 'lastdeal-examples.zip', files);
    setNote(files.some((f) => f.name.endsWith('.mid')) ? 'Saved. The .mid files are at 194 BPM, in F minor.' : 'Saved. This one has no notes, so there is no .mid file.');
  };
  const pack = (): void => {
    const mine = ALL.flatMap((s) => (clips[s] ? [{ id: s, clip: clips[s] }] : []));
    const about = Object.fromEntries(mine.map(({ id: s, clip: c }) => [s, { from: c.name, volume: c.volume, climbs: c.climbs, music: c.music }]));
    download('lastdeal-sounds.zip', [
      ...mine.map(({ id: s, clip: c }) => ({ name: `${s}.wav`, data: wav(render(c, c.spans), c.rate) })),
      { name: 'sounds.json', data: new TextEncoder().encode(JSON.stringify(about, null, 2)) },
    ]);
  };

  const keepIt = (): void => void (clip && selection && edit(keep(clip.spans, ...selection)));
  const cutIt = (): void => void (clip && selection && edit(cut(clip.spans, ...selection)));
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const { target } = e;
    if (target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && target.type === 'text')) return;
    const key = e.key.toLowerCase();
    const run = e.metaKey || e.ctrlKey
      ? { z: () => (e.shiftKey ? step('future', 'past') : step('past', 'future')), y: () => step('future', 'past') }[key]
      : e.altKey ? undefined
      : { o: () => void preview('original'), m: () => void preview('mine'), c: () => void preview('fixed'), s: () => void (isMusic || toggleBand()), ' ': () => void listen(), k: keepIt, x: cutIt, delete: cutIt, backspace: cutIt, escape: () => (selection ? setSelection(null) : stop()) }[key];
    if (!run) return;
    e.preventDefault();
    if (!e.repeat) run();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => keys.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const drop = useRef(load);
  drop.current = load;
  useEffect(() => {
    const files = (e: DragEvent): boolean => e.dataTransfer?.types.includes('Files') ?? false;
    const onOver = (e: DragEvent): void => void (files(e) && (e.preventDefault(), setOver(true)));
    const onLeave = (e: DragEvent): void => void (e.relatedTarget === null && setOver(false));
    const onDrop = (e: DragEvent): void => {
      if (!files(e)) return;
      e.preventDefault();
      setOver(false);
      void drop.current([...e.dataTransfer!.files]);
    };
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const count = ALL.filter((s) => clips[s]).length;
  const chosen = selection && clip ? seconds(selection[1] - selection[0], clip.rate) : null;
  return (
    <>
      <nav className="sl-list">
        <header>
          <b>LastDeal sounds</b>
          <span>{count} of {ALL.length} are yours</span>
          {served && <span role="status" data-id="sent">{sent || 'What you drop goes to the Mac'}</span>}
          <button type="button" disabled={count === 0} onClick={pack}>Save my sounds (.zip)</button>
          <button type="button" data-id="examples" title="Every original as audio, and its notes as MIDI" onClick={() => void saveExamples()}>Save all examples (.zip)</button>
        </header>
        {GROUPS.map(([name, ids]) => (
          <section key={name}>
            <h2>{name}</h2>
            {ids.map((s) => (
              <button key={s} type="button" data-sound={s} aria-current={s === id} onClick={() => (setId(s), setWhich(0), setNote(''), setHeard([]))}>
                {title(s)}{title(s) !== s && <small>{s}</small>}{clips[s] && <i title="You have replaced this one">yours</i>}{fixes[s] && !clips[s]?.before && <i className="fix" title="There is a corrected copy">fix</i>}
              </button>
            ))}
          </section>
        ))}
      </nav>
      <main className="sl-desk">
        <div className="sl-bar">
          <button type="button" className="sl-play og" data-id="original" disabled={isMusic} aria-pressed={playing === 'original'} onClick={() => void preview('original')}>▶ Original <kbd>O</kbd></button>
          <button type="button" className="sl-play my" data-id="mine" disabled={!buffer} aria-pressed={playing === 'mine'} onClick={() => void preview('mine')}>▶ Mine <kbd>M</kbd></button>
          {fix && <button type="button" className="sl-play fix" data-id="fixed" title={fix.what} aria-pressed={playing === 'fixed'} onClick={() => void preview('fixed')}>▶ Corrected <kbd>C</kbd></button>}
          <button type="button" disabled={!playing} onClick={stop}>Stop</button>
          {!isMusic && <button type="button" className="sl-play ost" data-id="ost" title="The soundtrack of the game under everything you play" aria-pressed={band} onClick={() => void toggleBand()}>{band ? '■' : '♫'} OST <kbd>S</kbd></button>}
          <label>Scene{' '}
            <select data-id="which" value={which} onChange={(e) => (setPlaying(null), setHeard([]), setWhich(Number(e.target.value)), e.target.blur())}>
              {list.map((s, i) => <option key={i} value={i}>{s.label}</option>)}
            </select>
          </label>
          <label title="Everything else in the scene stays silent"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Only this sound</label>
          <span className="sl-heard">{heard.map((h) => <em key={h.key} className={h.id === id ? 'this' : ''}>{h.id}</em>)}</span>
        </div>
        <div className="sl-bench">
          <div className="sl-bar">
            {!isMusic && <button type="button" onClick={() => void theatre.listen({ original: id }).then(() => setPlaying(null))}>Hear the original alone</button>}
            {!isMusic && <button type="button" data-id="example" title="The original as audio, and its notes as MIDI" onClick={() => void saveExamples([id])}>Save as example (.mid, .wav)</button>}
            <button type="button" onClick={() => picker.current!.click()}>{clip ? 'Replace file…' : 'Choose file…'}</button>
            <input ref={picker} type="file" accept="audio/*" multiple hidden data-id="file" onChange={(e) => (void load([...e.target.files!]), (e.target.value = ''))} />
            {clip && (
              <>
                <button type="button" data-id="listen" onClick={() => void listen()}>{selection ? 'Hear selection' : 'Hear mine alone'} <kbd>Space</kbd></button>
                <button type="button" data-id="keep" disabled={!selection} title="Trim everything that is not selected" onClick={keepIt}>Keep selection <kbd>K</kbd></button>
                <button type="button" data-id="cut" disabled={!selection} title="Trim the selected span" onClick={cutIt}>Cut selection <kbd>X</kbd></button>
                <button type="button" data-id="undo" disabled={history.past.length === 0} onClick={() => step('past', 'future')}>Undo</button>
                <button type="button" disabled={history.future.length === 0} onClick={() => step('future', 'past')}>Redo</button>
                <button type="button" data-id="whole" onClick={() => edit([[0, clip.channels[0]!.length]])}>Whole file</button>
              </>
            )}
          </div>
          {fix && (
            <div className="sl-bar sl-fix" data-id="fix">
              <span><b>Corrected:</b> {fix.what}.</span>
              {clip?.before
                ? <button type="button" data-id="back" onClick={goBack}>Back to my recording</button>
                : <button type="button" data-id="take" disabled={!clip} title={clip ? 'It takes the place of your recording, which is kept' : 'This browser does not have your recording'} onClick={() => void takeFix()}>Use the corrected one</button>}
            </div>
          )}
          {clip && shape ? (
            <Wave data={shape} rate={clip.rate} selection={selection} onSelect={setSelection} playhead={playhead} />
          ) : (
            <button type="button" className="sl-empty" onClick={() => picker.current!.click()}>Drop your audio for <b>{title(id)}</b> anywhere on this page</button>
          )}
          <div className="sl-bar sl-foot">
            {clip && (
              <>
                <span data-id="length"><b>{clip.name}</b> {seconds(lengthOf(clip.spans), clip.rate)}{chosen && `, ${chosen} selected`}</span>
                <button type="button" data-id="silence" onClick={() => cutSilence(db)}>Cut silence</button>
                <label title="Further right, and quieter parts count as silence too">below{' '}
                  <input type="range" min={-70} max={-15} value={db} onChange={(e) => (setDb(Number(e.target.value)), cutSilence(Number(e.target.value)))} /> {db} dB
                </label>
                <label>Volume <input type="range" min={0} max={2} step={0.05} value={clip.volume} onChange={(e) => change(id, { ...clip, volume: Number(e.target.value) })} /> {Math.round(clip.volume * 100)}%</label>
                {CLIMBING.has(id) && <label title="The original gets higher each time it repeats"><input type="checkbox" checked={clip.climbs} onChange={(e) => change(id, { ...clip, climbs: e.target.checked })} /> Climb in pitch</label>}
                <label title="Tick it when there is a melody or a chord in it, so that its key gets checked. Not for percussion or a sub bass that slides down">
                  <input type="checkbox" data-id="music" checked={clip.music ?? false} onChange={(e) => change(id, { ...clip, music: e.target.checked })} /> Has notes
                </label>
                <button type="button" data-id="remove" onClick={() => {
                  if (playing === 'mine' || head.current) stop();
                  setClips(({ [id]: _, ...rest }) => rest);
                  setHistories(({ [id]: _, ...rest }) => rest);
                  setSelection(null);
                  setNote('');
                  send(id, null);
                  void forget(id).catch(() => {});
                }}>Remove mine</button>
              </>
            )}
            <span className="sl-note" role="status">{note}</span>
          </div>
        </div>
      </main>
      {over && <div className="sl-over">Drop it for <b>{title(id)}</b><small>Several files at once go to the sounds they are named after, like slash.wav</small></div>}
    </>
  );
}

createRoot(document.getElementById('lab')!).render(<Lab />);
