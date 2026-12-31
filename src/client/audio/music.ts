/**
 * Plays whatever is in `src/client/assets/music`, one track after another. No files, no music.
 *
 * It goes through the same audio clock as the effects, so that everything on the table can happen on its beat.
 */
import { beats } from '../../protocol/pacing.ts';
import about from '../assets/music/music.json';
import { settings } from '../settings.ts';
import { rhythm } from './rhythm.ts';
import { wakeAudio } from './sfx.ts';

const tracks = Object.entries(
  import.meta.glob<string>('../assets/music/*.{mp3,ogg,m4a,wav,opus}', { eager: true, query: '?url', import: 'default' }),
).map(([path, url]) => ({ url, ...(about as Record<string, { first: number; seconds: number }>)[path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.'))] }));
export const hasMusic = tracks.length > 0;

/** Some browsers leave the silence in that every .mp3 begins with. In seconds. */
const PADDING = 1105 / 48000;
const BAR = beats(4) / 1000;

interface Track {
  buffer: AudioBuffer;
  /** Where in it the first bar begins, and where the last whole one ends. */
  from: number;
  to: number;
}

let current = Math.floor(Math.random() * Math.max(1, tracks.length));
let out: GainNode | null = null;
let loaded: Promise<Track | null> | null = null;
let playing: { source: AudioBufferSourceNode; track: Track; first: number } | null = null;
/** How far into the track it was switched off. */
let paused = 0;

/** Quieter, while somebody is talking. */
let ducked = false;
export function duckMusic(on: boolean): void {
  if (ducked === on) return;
  ducked = on;
  if (out) apply();
}

const wanted = (): boolean => settings.value.music > 0 && !document.hidden;

/** Every tap calls this, because browsers allow no sound before the first one. */
export function startMusic(): void {
  if (!hasMusic) return;
  if (!out) {
    const context = wakeAudio();
    out = context.createGain();
    out.gain.value = settings.value.music;
    out.connect(context.destination); // not through the limiter of the effects
    settings.subscribe(apply);
    document.addEventListener('visibilitychange', apply);
  }
  apply();
}

function apply(): void {
  out!.gain.setTargetAtTime(settings.value.music * (ducked ? 0.3 : 1), wakeAudio().currentTime, ducked ? 0.1 : 0.02);
  if (wanted()) void play();
  else halt();
}

async function load({ url, first = 0, seconds }: (typeof tracks)[number]): Promise<Track | null> {
  try {
    const buffer = await wakeAudio().decodeAudioData(await (await fetch(url)).arrayBuffer());
    const from = first + (seconds && buffer.duration - seconds > PADDING / 2 ? PADDING : 0);
    // A few milliseconds are missing at the end sometimes, and that is no reason to lose a bar.
    const bars = Math.floor((buffer.duration - from) / BAR + 0.02);
    return { buffer, from, to: Math.min(buffer.duration, from + bars * BAR) };
  } catch (e) {
    console.warn('no music', e);
    return null;
  }
}

async function play(): Promise<void> {
  if (playing) return;
  const loading = (loaded ??= load(tracks[current]!));
  const track = await loading;
  if (!track) {
    if (loaded === loading) loaded = null; // the next tap tries again
    return;
  }
  if (playing || loaded !== loading || !wanted()) return;
  const context = wakeAudio();
  const source = context.createBufferSource();
  source.buffer = track.buffer;
  source.connect(out!);
  source.loop = tracks.length === 1;
  [source.loopStart, source.loopEnd] = [track.from, track.to];
  const at = context.currentTime + 0.05;
  source.start(at, paused);
  const mine = (playing = { source, track, first: at - paused + track.from });
  source.onended = () => {
    if (playing !== mine) return;
    playing = loaded = null;
    paused = 0;
    current = (current + 1) % tracks.length;
    if (wanted()) void play();
  };
  rhythm.follow(context, mine.first);
}

function halt(): void {
  if (!playing) return;
  const { source, first, track: { from, to } } = playing;
  const gone = wakeAudio().currentTime - first;
  paused = Math.max(0, from + (source.loop ? gone % (to - from) : gone));
  playing = null;
  source.stop();
  rhythm.follow(null);
}
