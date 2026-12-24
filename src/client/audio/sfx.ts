/** Every sound effect, made on the spot from oscillators and noise. No files. */
import type { SkillId } from '../../engine/index.ts';
import { settings } from '../settings.ts';

let context: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;

/** Browsers only allow sound after a tap, and an iPhone interrupts it whenever you leave the page. So every tap calls this. */
export function wakeAudio(): AudioContext {
  if (!context) {
    context = new AudioContext({ latencyHint: 'interactive' });
    const squash = context.createDynamicsCompressor();
    out = context.createGain();
    out.connect(squash).connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state !== 'running') void context.resume().catch(() => {});
  return context;
}

interface Tone {
  at?: number;
  for?: number;
  from: number;
  to?: number;
  wave?: OscillatorType;
  gain?: number;
}

function tone({ at = 0, for: length = 0.12, from, to = from, wave = 'square', gain = 0.12 }: Tone): void {
  const t = context!.currentTime + at;
  const osc = context!.createOscillator();
  const env = context!.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0008, t + length);
  osc.connect(env).connect(out!);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

interface Hiss {
  at?: number;
  for?: number;
  from: number;
  to?: number;
  sharp?: number;
  gain?: number;
}

function hiss({ at = 0, for: length = 0.08, from, to = from, sharp = 1.2, gain = 0.3 }: Hiss): void {
  const t = context!.currentTime + at;
  const src = context!.createBufferSource();
  const filter = context!.createBiquadFilter();
  const env = context!.createGain();
  src.buffer = noise;
  filter.type = 'bandpass';
  filter.Q.value = sharp;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + length);
  env.gain.setValueAtTime(gain, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + length);
  src.connect(filter).connect(env).connect(out!);
  src.start(t, Math.random() * 0.8, length + 0.02);
}

/** Pentatonic, so any run of notes sounds right. */
const SCALE = [0, 2, 4, 7, 9];
const note = (step: number, base = 392): number => base * 2 ** ((SCALE[((step % 5) + 5) % 5]! + 12 * Math.floor(step / 5)) / 12);
const run = (steps: readonly number[], gap: number, look: Partial<Tone> = {}): void =>
  steps.forEach((s, i) => tone({ from: note(s), for: 0.14, ...look, at: (look.at ?? 0) + i * gap }));
const wobble = (): number => 0.94 + Math.random() * 0.12;

const thud = (): void => {
  tone({ from: 170, to: 48, for: 0.2, wave: 'sine', gain: 0.5 });
  hiss({ from: 380, for: 0.07, gain: 0.4 });
};

const SOUNDS = {
  hover: () => tone({ from: 900 * wobble(), for: 0.02, wave: 'triangle', gain: 0.05 }),
  click: () => (tone({ from: 520, to: 780, for: 0.05, gain: 0.09 }), hiss({ from: 3000, for: 0.02, gain: 0.12 })),
  error: () => (tone({ from: 220, for: 0.08 }), tone({ at: 0.09, from: 165, for: 0.14 })),
  card: () => (hiss({ from: 2600 * wobble(), to: 5200, for: 0.07, gain: 0.34 }), tone({ from: 260 * wobble(), to: 140, for: 0.05, wave: 'triangle', gain: 0.12 })),
  flip: (n: number) => (hiss({ from: 4200, for: 0.03, gain: 0.3 }), tone({ at: 0.03, from: note(n, 523), for: 0.06, wave: 'triangle', gain: 0.12 })),
  shuffle: () => {
    for (let i = 0; i < 16; i++) hiss({ at: i * 0.033 + (i > 7 ? 0.12 : 0), from: 2200 + i * 90, for: 0.035, gain: 0.22 });
  },
  whoosh: () => hiss({ from: 500, to: 3800, for: 0.22, sharp: 0.7, gain: 0.3 }),
  tick: (n: number) => tone({ from: note(n), for: 0.07, gain: 0.08 }),
  warn: () => tone({ from: 1180, for: 0.045, gain: 0.08 }),
  thud,
  turn: () => run([2, 4], 0.08, { wave: 'triangle', gain: 0.16 }),
  yourTurn: () => run([2, 4, 7], 0.075, { gain: 0.12 }),
  /** Climbs with every card, the way a jackpot counter does. */
  count: (n: number) => (tone({ from: note(n), for: 0.1, gain: 0.12 }), tone({ from: note(n) * 2, for: 0.06, wave: 'triangle', gain: 0.08 })),
  coin: (n: number) => (tone({ from: note(5 + n), for: 0.05, gain: 0.08 }), tone({ at: 0.05, from: note(7 + n), for: 0.16, gain: 0.08 })),
  hit: () => (thud(), run([5, 7, 9], 0.05, { at: 0.02, gain: 0.1 })),
  tie: () => run([4, 4], 0.12, { wave: 'triangle', gain: 0.18 }),
  lose: () => (tone({ from: 392, to: 370, for: 0.16 }), tone({ at: 0.16, from: 330, to: 311, for: 0.16 }), tone({ at: 0.32, from: 262, to: 160, for: 0.4 })),
  boost: () => (tone({ from: 300, to: 1500, for: 0.32, gain: 0.12 }), run([5, 7, 9, 10], 0.06, { gain: 0.09 }), thud()),
  camera: () => (hiss({ from: 5200, for: 0.03, gain: 0.4 }), hiss({ at: 0.08, from: 3000, for: 0.05, gain: 0.35 })),
  jackpot: () => {
    thud();
    run([0, 2, 4, 5, 7, 9, 10, 12], 0.055, { gain: 0.11, for: 0.2 });
    run([5, 7, 9, 12], 0.11, { wave: 'triangle', gain: 0.12, for: 0.4 });
  },
  /** A new host: a drum, then a short fanfare. */
  crown: () => {
    thud();
    run([0, 0, 2], 0.09, { at: 0.05, for: 0.1, gain: 0.1 });
    [4, 7].forEach((s) => tone({ at: 0.34, from: note(s), for: 0.7, gain: 0.09 }));
    run([9, 10, 12], 0.07, { at: 0.4, wave: 'triangle', gain: 0.12, for: 0.3 });
  },
  win: () => {
    run([0, 2, 4, 5], 0.12, { for: 0.2 });
    [5, 7, 9].forEach((s) => tone({ at: 0.5, from: note(s), for: 0.9, gain: 0.1 }));
    run([10, 9, 10, 12], 0.09, { wave: 'triangle', gain: 0.12 });
  },
  over: () => run([4, 2, 0, 2], 0.16, { wave: 'triangle', for: 0.3, gain: 0.16 }),
  join: () => run([0, 4], 0.09, { wave: 'triangle', gain: 0.16 }),
  traHang: () => (hiss({ from: 3000, to: 400, for: 0.3, sharp: 0.8 }), tone({ from: 620, to: 200, for: 0.24, gain: 0.1 }), tone({ at: 0.26, from: 90, for: 0.12, wave: 'sine', gain: 0.4 })),
  hackNao: () => {
    for (let i = 0; i < 9; i++) tone({ at: i * 0.045, from: 300 + Math.random() * 1500, for: 0.04, gain: 0.08 });
  },
  latKeo: () => (hiss({ from: 900, to: 5000, for: 0.12 }), hiss({ at: 0.13, from: 5000, to: 900, for: 0.14 }), tone({ at: 0.1, from: 440, to: 880, for: 0.12, gain: 0.12 })),
  quayXe: () => {
    tone({ from: 1300, to: 120, for: 0.5, wave: 'sawtooth', gain: 0.1 });
    for (let i = 0; i < 6; i++) tone({ at: 0.05 + i * 0.07, from: note(9 - i * 2), for: 0.06, wave: 'triangle', gain: 0.12 });
  },
  beLai: () => (tone({ from: 900, to: 420, for: 0.16, wave: 'sawtooth', gain: 0.08 }), hiss({ at: 0.06, from: 1800, to: 4600, for: 0.24, sharp: 6, gain: 0.5 })),
  /** Up, down, and flat on the floor. */
  gatGio: () => {
    tone({ from: 380, to: 1500, for: 0.2, wave: 'triangle', gain: 0.16 });
    tone({ at: 0.2, from: 1500, to: 160, for: 0.3, wave: 'triangle', gain: 0.16 });
    tone({ at: 0.5, from: 120, to: 50, for: 0.16, wave: 'sine', gain: 0.5 });
    hiss({ at: 0.5, from: 500, for: 0.08, gain: 0.35 });
  },
  /** A till opening. */
  choVay: () => {
    hiss({ from: 5200, for: 0.04, gain: 0.35 });
    hiss({ at: 0.09, from: 3600, for: 0.05 });
    tone({ at: 0.16, from: 1320, for: 0.5, gain: 0.07 });
    tone({ at: 0.17, from: 1980, for: 0.5, wave: 'triangle', gain: 0.12 });
  },
  /** Catches fire and crackles. */
  daoLua: () => {
    hiss({ from: 260, to: 1500, for: 0.55, sharp: 0.6, gain: 0.45 });
    for (let i = 0; i < 8; i++) hiss({ at: 0.08 + i * 0.06 + Math.random() * 0.03, from: 2500 + Math.random() * 2500, for: 0.02, gain: 0.3 });
    run([0, 2, 4, 5], 0.09, { at: 0.12, gain: 0.07 });
  },
  /** "Aha", and the cuffs click shut. */
  batBai: () => {
    run([9, 5], 0.09, { gain: 0.12 });
    hiss({ at: 0.24, from: 4400, for: 0.03, gain: 0.45 });
    hiss({ at: 0.32, from: 3000, for: 0.05, gain: 0.45 });
  },
  /** Knocked down, and up again. */
  liDon: () => {
    thud();
    tone({ at: 0.16, from: 90, to: 330, for: 0.3, wave: 'sawtooth', gain: 0.1 });
    run([2, 4, 7], 0.09, { at: 0.36, for: 0.2, gain: 0.12 });
  },
  /** A coin drops in, and the machine wakes up. */
  anhEm: () => {
    tone({ from: 988, for: 0.07, gain: 0.1 });
    tone({ at: 0.07, from: 1319, for: 0.3, gain: 0.1 });
    run([0, 2, 4, 5, 7, 9], 0.06, { at: 0.36, gain: 0.09, for: 0.1 });
  },
  jump: () => tone({ from: 320 * wobble(), to: 720, for: 0.11, gain: 0.07 }),
  flap: () => (hiss({ from: 700, to: 1500, for: 0.09, sharp: 0.8, gain: 0.3 }), tone({ from: 260 * wobble(), to: 430, for: 0.07, wave: 'triangle', gain: 0.14 })),
  crash: () => (hiss({ from: 1600, to: 220, for: 0.26, sharp: 0.6, gain: 0.5 }), tone({ from: 300, to: 60, for: 0.26, wave: 'sawtooth', gain: 0.12 })),
  flag: () => run([5, 9], 0.06, { gain: 0.09, for: 0.12 }),
  /** One more plot of land. A long streak climbs. */
  plot: (n: number) => tone({ from: note(n), for: 0.07, wave: 'triangle', gain: 0.13 }),
  /** This one belonged to somebody. */
  rob: (n: number) => (hiss({ from: 2400, to: 900, for: 0.07, gain: 0.3 }), tone({ from: note(3 + n), to: note(5 + n), for: 0.09, gain: 0.1 })),
  /** You have the crown. */
  usurp: () => {
    hiss({ from: 900, to: 4200, for: 0.12, gain: 0.3 });
    run([2, 5, 7], 0.06, { at: 0.05, gain: 0.11 });
    [9, 12].forEach((s) => tone({ at: 0.23, from: note(s), for: 0.45, gain: 0.08 }));
  },
  /** You had it. */
  dethroned: () => {
    thud();
    tone({ at: 0.05, from: 620, to: 130, for: 0.45, wave: 'sawtooth', gain: 0.1 });
    for (let i = 0; i < 4; i++) tone({ at: 0.4 + i * 0.09, from: i % 2 ? 1500 : 1900, for: 0.07, wave: 'triangle', gain: 0.08 });
  },
  /** One of the others took it from another. */
  snatch: () => (hiss({ from: 1200, to: 3400, for: 0.09, gain: 0.2 }), tone({ at: 0.03, from: 520, to: 780, for: 0.09, wave: 'triangle', gain: 0.1 })),
  /** Off they go. */
  go: () => [5, 7, 10].forEach((s) => tone({ from: note(s), for: 0.45, gain: 0.08 })),
  /** The mask comes off. */
  unmask: () => {
    hiss({ from: 1200, to: 6000, for: 0.2, sharp: 0.7, gain: 0.45 });
    thud();
    [0, 3, 5].forEach((s) => tone({ at: 0.18, from: note(s, 196), to: note(s, 185), for: 0.8, wave: 'sawtooth', gain: 0.06 }));
    run([10, 8, 5], 0.08, { at: 0.18, wave: 'triangle', gain: 0.12, for: 0.24 });
  },
} satisfies Record<SkillId, () => unknown> & Record<string, (n: number) => unknown>;

export type SoundId = keyof typeof SOUNDS;

export const sfx = {
  play(id: SoundId, n = 0): void {
    if (!context || !out || settings.value.sfx === 0 || context.state !== 'running') return;
    out.gain.value = settings.value.sfx;
    SOUNDS[id](n);
  },
};
