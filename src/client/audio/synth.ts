/**
 * The instruments that the effects made in code are played on: plucked electronic synths, in the key and on the grid of the
 * soundtrack. Every time and length here is in beats.
 */
import { beats } from '../../protocol/pacing.ts';

/** What the soundtrack hardly ever clashes with. Only these may ring for longer than half a beat. */
type Steady = 'F' | 'A#' | 'C' | 'D#';
/** These rub against some of its chords, so they are over quickly. The theme of the soundtrack lives on them all the same. */
type Passing = 'G' | 'G#' | 'C#';
type Octave = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Held = `${Steady}${Octave}`;
/** There is no A, B, D, E or F#, so a wrong note does not compile. */
export type Note = Held | `${Passing}${Octave}`;

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Its number in a MIDI file. 69 is the A at 440 Hz. */
export const midi = (note: Note): number => NAMES.indexOf(note.slice(0, -1)) + 12 * (Number(note.at(-1)) + 1);
const hertz = (note: Note): number => 440 * 2 ** ((midi(note) - 69) / 12);

/** F minor with five notes. Sounds that climb go up here, and two of them always fit. */
const LADDER = ['F4', 'G#4', 'A#4', 'C5', 'D#5', 'F5', 'G#5', 'A#5', 'C6', 'D#6', 'F6', 'G#6', 'A#6', 'C7', 'D#7'] as const satisfies readonly Note[];
/** Above the top it goes round in the highest five. */
export const up = (n: number): Note => LADDER[n < LADDER.length ? Math.max(0, Math.floor(n)) : LADDER.length - 5 + (Math.floor(n) % 5)]!;

export interface Desk {
  context: BaseAudioContext;
  out: AudioNode;
  /** Whatever goes in here comes back in time with the music. */
  echo: AudioNode;
  noise: AudioBuffer;
}
export interface Written { note: Note; at: number; for: number; gain: number }

let desk: Desk | null = null;
/** How many beats from now everything begins. */
let later = 0;
let score: Written[] | null = null;

/** Everything that `play` plays goes to this desk. */
export function playOn(to: Desk, play: () => void, at = 0): void {
  [desk, later] = [to, at];
  try {
    play();
  } finally {
    desk = null;
  }
}

/** The notes of `play`, and no sound. */
export function write(play: () => void): Written[] {
  const notes: Written[] = (score = []);
  try {
    play();
  } finally {
    score = null;
  }
  return notes.sort((a, b) => a.at - b.at);
}

export function makeNoise(context: BaseAudioContext): AudioBuffer {
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** Left after half a beat, right after another half, and softer and darker each time. */
export function makeEcho(context: BaseAudioContext, out: AudioNode): AudioNode {
  const half = beats(0.5) / 1000;
  const dark = new BiquadFilterNode(context, { type: 'lowpass', frequency: 2600 });
  const thin = new BiquadFilterNode(context, { type: 'highpass', frequency: 300 });
  const [left, right] = [new DelayNode(context, { delayTime: half }), new DelayNode(context, { delayTime: half })];
  const again = new GainNode(context, { gain: 0.28 });
  dark.connect(thin).connect(left).connect(new StereoPannerNode(context, { pan: -0.7 })).connect(out);
  left.connect(right).connect(new StereoPannerNode(context, { pan: 0.7 })).connect(out);
  right.connect(again).connect(dark);
  return dark;
}

const seconds = (n: number): number => beats(n) / 1000;

interface Sounding { t: number; end: number; env: GainNode }

/** Something that begins at once and dies away. */
function decay(at: number, length: number, gain: number, echo: number, attack = 0.003): Sounding {
  const { context, out, echo: hall } = desk!;
  const t = context.currentTime + seconds(later + at);
  const end = t + Math.max(0.02, seconds(length));
  const env = context.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + attack);
  env.gain.exponentialRampToValueAtTime(gain * 0.004, end);
  env.gain.linearRampToValueAtTime(0, end + 0.01);
  env.connect(out);
  if (echo > 0) env.connect(new GainNode(context, { gain: echo })).connect(hall);
  return { t, end: end + 0.02, env };
}

function oscillator(type: OscillatorType, from: number, { t, end }: Sounding, detune = 0): OscillatorNode {
  const osc = new OscillatorNode(desk!.context, { type, frequency: from, detune });
  osc.start(t);
  osc.stop(end);
  return osc;
}

interface Look { at?: number; for?: number; gain?: number; echo?: number }

/** Two saws side by side and a sine below them, through a filter that snaps shut. That snap is the pluck. */
export function pluck(note: Note, { at = 0, for: length = 0.5, gain = 0.2, echo = 0.22, bright = 9, to }: Look & { bright?: number; to?: Note } = {}): void {
  if (score) return void score.push({ note: to ?? note, at, for: length, gain });
  const { context } = desk!;
  const sound = decay(at, length, gain, echo);
  const [f, goal] = [hertz(note), hertz(to ?? note)];
  const slide = (osc: OscillatorNode): OscillatorNode => {
    // It has arrived well before it has died away, so that the note can be heard.
    if (to) (osc.frequency.setValueAtTime(f, sound.t), osc.frequency.exponentialRampToValueAtTime(goal, sound.t + seconds(length) * 0.3));
    return osc;
  };
  const filter = new BiquadFilterNode(context, { type: 'lowpass', Q: 3 });
  const [open, shut] = [Math.min(13_000, Math.max(900, Math.max(f, goal) * bright)), Math.max(260, goal * 1.6)];
  filter.frequency.setValueAtTime(open, sound.t);
  filter.frequency.exponentialRampToValueAtTime(shut, sound.t + Math.min(0.3, 0.05 + seconds(length) * 0.45));
  filter.connect(sound.env);
  for (const side of [-1, 1]) slide(oscillator('sawtooth', f, sound, side * 9)).connect(new StereoPannerNode(context, { pan: side * 0.55 })).connect(filter);
  slide(oscillator('sine', f, sound)).connect(new GainNode(context, { gain: 0.9 })).connect(sound.env);
}

/** The same synth, sliding from one note to another. */
export const slide = (from: Note, to: Note, look: Look & { bright?: number } = {}): void => pluck(from, { for: 1, bright: 6, ...look, to });

/** A sine that another sine shakes for a moment: a small glass bell, but electronic. */
export function glass(note: Note, { at = 0, for: length = 0.75, gain = 0.2, echo = 0.3 }: Look = {}): void {
  if (score) return void score.push({ note, at, for: length, gain });
  const { context } = desk!;
  const sound = decay(at, length, gain, echo, 0.002);
  const f = hertz(note);
  const carrier = oscillator('sine', f, sound);
  // Three times as high is a fifth, and the fifth of every steady note is in the key as well.
  const shake = new GainNode(context, { gain: 0 });
  shake.gain.setValueAtTime(Math.min(f * 2.4, 6000), sound.t);
  shake.gain.exponentialRampToValueAtTime(f * 0.05, sound.t + Math.min(0.16, seconds(length) * 0.6));
  oscillator('sine', f * 3, sound).connect(shake).connect(carrier.frequency);
  carrier.connect(sound.env);
  oscillator('sine', f, sound, 8).connect(new GainNode(context, { gain: 0.35 })).connect(sound.env);
}

/** Several at once, wide and long. Only what may ring. */
export function chord(notes: readonly Held[], { at = 0, for: length = 2.5, gain = 0.1, bright = 7, echo = 0.2 }: Look & { bright?: number } = {}): void {
  for (const note of notes) pluck(note, { at, for: length, gain, bright, echo });
}

/** Low, rough and mono: two saws that rub against each other. One at a time. */
export function growl(from: Note, { at = 0, for: length = 1.5, gain = 0.2, to = from, open = 900 }: Look & { to?: Note; open?: number } = {}): void {
  if (score) return void score.push({ note: to, at, for: length, gain });
  const { context } = desk!;
  const sound = decay(at, length, gain, 0, 0.012);
  const filter = new BiquadFilterNode(context, { type: 'lowpass', Q: 5 });
  filter.frequency.setValueAtTime(open, sound.t);
  filter.frequency.exponentialRampToValueAtTime(140, sound.end);
  filter.connect(sound.env);
  for (const detune of [-14, 14]) {
    const osc = oscillator('sawtooth', hertz(from), sound, detune);
    if (to !== from) (osc.frequency.setValueAtTime(hertz(from), sound.t), osc.frequency.exponentialRampToValueAtTime(hertz(to), sound.t + seconds(length) * 0.6));
    osc.connect(filter);
  }
}

/** The belly of a blow: a sine that falls. It has no note of its own, but it comes to rest on F. */
export function sub({ at = 0, for: length = 0.65, from = 170, gain = 0.5 }: Look & { from?: number } = {}): void {
  if (score) return;
  const sound = decay(at, length, gain, 0);
  const osc = oscillator('sine', from, sound);
  osc.frequency.setValueAtTime(from, sound.t);
  osc.frequency.exponentialRampToValueAtTime(hertz('F1'), sound.t + seconds(length) * 0.6);
  osc.connect(sound.env);
}

/** Air, cloth, cards, steel and fire. */
export function hiss({ at = 0, for: length = 0.26, from, to = from, sharp = 1.2, gain = 0.3, echo = 0, pan = 0, swell = 0 }: Look & { from: number; to?: number; sharp?: number; pan?: number; swell?: number }): void {
  if (score) return;
  const { context, noise } = desk!;
  const sound = decay(at, length, gain, echo, Math.max(0.001, seconds(swell)));
  const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
  const filter = new BiquadFilterNode(context, { type: 'bandpass', Q: sharp, frequency: from });
  filter.frequency.setValueAtTime(from, sound.t);
  filter.frequency.exponentialRampToValueAtTime(to, sound.end);
  source.connect(filter).connect(new StereoPannerNode(context, { pan })).connect(sound.env);
  source.start(sound.t, Math.random() * 0.8);
  source.stop(sound.end);
}
