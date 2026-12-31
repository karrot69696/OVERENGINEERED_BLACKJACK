/** Every sound effect: the owner's recording if there is one, or else made on the spot by the synths next door. */
import type { SkillId } from '../../engine/index.ts';
import { BEAT } from '../../protocol/pacing.ts';
import how from '../assets/sfx/sounds.json';
import { settings } from '../settings.ts';
import { COUNT_NOTE, noteOfCount } from './melody.ts';
import { rhythm } from './rhythm.ts';
import { chord, glass, growl, hiss, makeEcho, makeNoise, playOn, pluck, slide, sub, up, write, type Desk, type Note, type Written } from './synth.ts';

let context: AudioContext | null = null;
let out: GainNode | null = null;
let desk: Desk | null = null;

/** The last thing before the speakers. It only steps in when many sounds come at once, so that they never crackle. */
export function master(context: AudioContext): AudioNode {
  const limiter = new DynamicsCompressorNode(context, { threshold: -12, knee: 6, ratio: 20, attack: 0.001, release: 0.12 });
  const after = context.createGain();
  after.gain.value = 0.7; // browsers make up for what the limiter takes, and more
  limiter.connect(after).connect(context.destination);
  return limiter;
}

/** Browsers only allow sound after a tap, and an iPhone interrupts it whenever you leave the page. So every tap calls this. */
export function wakeAudio(): AudioContext {
  if (!context) {
    context = new AudioContext({ latencyHint: 'interactive' });
    out = context.createGain();
    out.connect(master(context));
    desk = { context, out, echo: makeEcho(context, out), noise: makeNoise(context) };
    for (const [path, url] of Object.entries(FILES)) void load(context, path, url);
  }
  if (context.state !== 'running') void context.resume().catch(() => {});
  return context;
}

/** How much higher every step of a recording that climbs is. It is recorded on G#, or it leaves the key. */
const CLIMB = [0, 2, 4, 7, 9];
const climb = (step: number): number => 2 ** (CLIMB[step % 5]! / 12 + Math.floor(step / 5));

/** Notes one after another, a quarter of a beat apart unless it says otherwise. */
const run = (play: (note: Note, look: { at: number }) => void, notes: readonly Note[], at = 0, gap = 0.25): void => notes.forEach((n, i) => play(n, { at: at + i * gap }));
const plucks = (notes: readonly Note[], at = 0, look: Parameters<typeof pluck>[1] = {}, gap = 0.25): void => run((n, t) => pluck(n, { ...look, ...t }), notes, at, gap);
const bells = (notes: readonly Note[], at = 0, look: Parameters<typeof glass>[1] = {}, gap = 0.25): void => run((n, t) => glass(n, { ...look, ...t }), notes, at, gap);

/** The theme of the soundtrack at twice its speed: G#, G, D#, G#, D#. It leads to beat 2. */
const THEME = [0, 0.5, 0.75, 1.5, 1.75];
const theme = (notes: readonly [Note, Note, Note, Note, Note], look: Parameters<typeof pluck>[1]): void =>
  notes.forEach((n, i) => pluck(n, { ...look, at: THEME[i]! }));

const thud = (at = 0): void => {
  sub({ at });
  hiss({ at, from: 380, for: 0.23, gain: 0.4 });
};
/** The sounds that only the owner makes. Until there is a recording of one, this other sound plays for it. */
const STANDS_IN = {
  cuffThrow: 'whoosh', cuffSnap: 'parry', cuffPull: 'chains', giveBack: 'whoosh',
  tiger: 'hit', slam: 'thud', firePillar: 'crash', wreckFlies: 'whoosh', wreckLands: 'thud',
  seerEye: 'whoosh', seerTheme: 'sparkle', seerSwing: 'whoosh', seerWhirl: 'whoosh', seerGather: 'sparkle', seerBurst: 'thud', seerBeams: 'whoosh', seerImpact: 'thud',
  seerZodiac: 'whoosh', seerLight: 'whoosh', seerShimmer: 'sparkle', seerFold: 'whoosh',
  memorySpark: 'sparkle', memoryFlash: 'whoosh', memoryFilm: 'whoosh', clockTick: 'tick', clockRewind: 'whoosh', clockStop: 'thud', clockOpen: 'whoosh',
} as const;
/** Many sounds of one scene at once: the owner has the ones that carry it louder than the others. */
const SOFTER: Partial<Record<SoundId, number>> = {
  seerSwing: 0.4, seerWhirl: 0.45, seerGather: 0.5, seerBurst: 0.5, seerBeams: 0.6, seerImpact: 0.9, seerLight: 0.5, seerShimmer: 0.45, seerFold: 0.45,
  memorySpark: 0.6, memoryFlash: 0.45, clockStop: 0.6, clockOpen: 0.45,
};
const instead = (id: keyof typeof STANDS_IN): void => void SOUNDS[STANDS_IN[id]](0);
/** When the blade arrives, in beats. The table plays `slash` this much earlier. */
const STEEL = 120 / BEAT;

/** Times and lengths are in beats. `G G# G D#` is a run in the soundtrack, and `C C# C` the answer to its theme. Good news ends high on C or F, bad news low on F. */
const SOUNDS = {
  hover: () => glass('C6', { for: 0.2, gain: 0.1, echo: 0 }),
  click: () => (pluck('F5', { for: 0.25, bright: 6, echo: 0.1 }), hiss({ from: 4200, for: 0.06, gain: 0.12 })),
  error: () => plucks(['G#3', 'F3'], 0, { for: 0.4, bright: 5, gain: 0.26, echo: 0 }),
  card: () => (hiss({ from: 2600, to: 5200, for: 0.23, gain: 0.34 }), pluck('C4', { for: 0.2, bright: 4, echo: 0, gain: 0.14 })),
  flip: (n: number) => (hiss({ from: 4200, for: 0.1, gain: 0.26 }), pluck(up(n + 3), { for: 0.3, gain: 0.16 })),
  shuffle: () => {
    for (let i = 0; i < 16; i++) hiss({ at: i / 8, from: 2200 + i * 110, for: 0.12, gain: 0.2 + (i % 4 === 0 ? 0.08 : 0), pan: i % 2 ? 0.4 : -0.4 });
    pluck('F4', { at: 2, for: 0.4, bright: 6 });
    hiss({ at: 2, from: 1500, for: 0.2, gain: 0.35 });
  },
  whoosh: () => hiss({ from: 500, to: 3800, for: 0.9, sharp: 0.7, gain: 0.9, swell: 0.35 }),
  tick: (n: number) => glass(up(n + 3), { for: 0.25, gain: 0.14, echo: 0.1 }),
  warn: () => glass('F6', { for: 0.25, gain: 0.16, echo: 0.15 }),
  thud: () => thud(),
  turn: () => plucks(['C5', 'F5'], 0, { gain: 0.18 }),
  yourTurn: () => (plucks(['C5', 'F5', 'C6'], 0, { gain: 0.2 }), glass('C6', { at: 0.5, for: 1.5, gain: 0.1 })),
  /** Climbs for eight cards, and then goes back and forth, like the owner's. */
  count: (n: number) => {
    const i = noteOfCount(n);
    pluck(i < 8 ? up(i) : i % 2 ? 'G#5' : 'D#6', { for: 0.4, gain: 0.2, echo: 0.12 });
  },
  coin: (n: number) => (glass(up(5 + n), { for: 0.25, gain: 0.14 }), glass(up(7 + n), { at: 0.25, for: 0.5, gain: 0.16 })),
  hit: () => (thud(), plucks(['C5', 'F5', 'C6'], 0, { gain: 0.16 })),
  /** Nobody won, and it stays open. */
  tie: () => plucks(['A#4', 'A#4'], 0, { for: 0.75, gain: 0.22 }, 0.5),
  lose: () => {
    plucks(['G4', 'G#4', 'G4', 'D#4'], 0, { gain: 0.2, bright: 6 });
    pluck('F3', { at: 1, for: 2, gain: 0.24, bright: 6 });
    growl('F2', { at: 1, for: 1.75, gain: 0.14 });
  },
  boost: () => (thud(), slide('F4', 'F6', { for: 1, gain: 0.14 }), plucks(['F5', 'G#5', 'C6', 'F6'], 0, { gain: 0.14 })),
  camera: () => (hiss({ from: 5200, for: 0.1, gain: 0.4 }), hiss({ at: 0.25, from: 3000, for: 0.17, gain: 0.35 })),
  jackpot: () => {
    thud();
    chord(['F3', 'C4', 'F4'], { for: 1.75, gain: 0.08 });
    plucks(['F5', 'G#5', 'A#5', 'C6', 'D#6', 'F6', 'G#6', 'C7'], 0, { gain: 0.13, for: 0.4 });
    sub({ at: 2 });
    chord(['F3', 'C4', 'F4', 'C5'], { at: 2, for: 3, gain: 0.09 });
    bells(['G6', 'G#6', 'G6', 'C7'], 2, { gain: 0.12, for: 0.5 });
  },
  /** A new host: a drum, the answer to the theme, and a chord. */
  crown: () => {
    thud();
    plucks(['C5', 'C#5', 'C5', 'C5'], 0, { for: 0.35, gain: 0.18 });
    sub({ at: 1, gain: 0.4 });
    chord(['F3', 'C4', 'F4', 'C5', 'F5'], { at: 1, for: 3, gain: 0.085 });
    bells(['C6', 'F6', 'C7'], 1, { gain: 0.12, for: 1 });
  },
  /** The theme, and this time it goes up. */
  win: () => {
    theme(['G#5', 'G5', 'D#5', 'G#5', 'D#5'], { gain: 0.2 });
    growl('F2', { for: 2, gain: 0.12 });
    thud(2);
    chord(['F3', 'C4', 'F4', 'C5', 'F5'], { at: 2, for: 4, gain: 0.085 });
    bells(['C6', 'F6', 'C7', 'F6', 'C7'], 2, { gain: 0.12 });
  },
  over: () => {
    theme(['G#4', 'G4', 'D#4', 'G#4', 'D#4'], { gain: 0.2, bright: 6 });
    chord(['F3', 'C4', 'F4'], { at: 2, for: 3, gain: 0.12, bright: 5 });
  },
  join: () => plucks(['F5', 'C6'], 0, { gain: 0.18 }),
  /** A tape that is wound back. */
  traHang: () => {
    hiss({ from: 3000, to: 400, for: 1, sharp: 0.8 });
    slide('F5', 'C4', { for: 0.75, gain: 0.16 });
    sub({ at: 0.75, for: 0.5, from: 110, gain: 0.4 });
    pluck('C5', { at: 1, for: 0.75 });
  },
  hackNao: () => {
    for (let i = 0; i < 9; i++) pluck(up(Math.random() * 12), { at: i / 8, for: 0.2, gain: 0.15, bright: 12, echo: 0.15 });
  },
  latKeo: () => (hiss({ from: 900, to: 5000, for: 0.4 }), hiss({ at: 0.5, from: 5000, to: 900, for: 0.45 }), slide('C5', 'C6', { at: 0.25, for: 0.5, gain: 0.18 })),
  quayXe: () => {
    slide('F6', 'F3', { for: 1.75, gain: 0.14 });
    plucks(['F6', 'D#6', 'C6', 'A#5', 'G#5', 'F5'], 0.25, { for: 0.3, gain: 0.14 });
  },
  beLai: () => (slide('A#5', 'F4', { for: 0.5, gain: 0.16 }), hiss({ at: 0.25, from: 1800, to: 4600, for: 0.75, sharp: 6, gain: 0.5 })),
  /** Up, down, and flat on the floor. */
  gatGio: () => {
    slide('F4', 'F6', { for: 0.75, gain: 0.16 });
    slide('F6', 'F3', { at: 0.75, for: 0.75, gain: 0.16 });
    thud(1.5);
  },
  /** A till opening. */
  choVay: () => {
    hiss({ from: 5200, for: 0.13, gain: 0.35 });
    hiss({ at: 0.25, from: 3600, for: 0.16 });
    bells(['C6', 'F6'], 0.5, { for: 1.5, gain: 0.16 }, 0);
    glass('C7', { at: 0.75, for: 1.5, gain: 0.12 });
  },
  /** Catches fire and crackles. */
  daoLua: () => {
    hiss({ from: 260, to: 1500, for: 1.8, sharp: 0.6, gain: 0.45 });
    for (let i = 0; i < 8; i++) hiss({ at: 0.25 + i * 0.2 + Math.random() * 0.1, from: 2500 + Math.random() * 2500, for: 0.07, gain: 0.3, pan: Math.random() - 0.5 });
    plucks(['F4', 'G#4', 'A#4', 'C5', 'F5'], 0.5, { gain: 0.16 });
  },
  /** "Aha", and the cuffs click shut. */
  batBai: () => {
    plucks(['C6', 'F5'], 0, { gain: 0.18 });
    hiss({ at: 0.75, from: 4400, for: 0.1, gain: 0.45 });
    hiss({ at: 1, from: 3000, for: 0.16, gain: 0.45 });
    pluck('F3', { at: 1, for: 0.75, gain: 0.2 });
  },
  /** Knocked down, and up again. */
  liDon: () => {
    thud();
    growl('F1', { at: 0.5, for: 1, to: 'F3', gain: 0.16 });
    plucks(['C5', 'F5', 'C6'], 1, { gain: 0.18 });
  },
  /** A coin drops in, and the machine wakes up. */
  anhEm: () => {
    bells(['C6', 'F6'], 0, { gain: 0.15 });
    plucks(['F4', 'G#4', 'A#4', 'C5', 'D#5', 'F5', 'G#5', 'C6'], 1, { for: 0.35, gain: 0.15 });
  },
  /** A heart that beats a little too fast, and the run, whispered. */
  chiemHuu: () => {
    for (const at of [0, 0.5, 1.5, 2]) sub({ at, for: 0.4, from: 95, gain: 0.55 });
    bells(['G5', 'G#5', 'G5', 'D#5'], 0.5, { for: 0.5, gain: 0.13 });
    glass('C5', { at: 2, for: 1.5, gain: 0.13 });
  },
  /** A gong, and something that hops. */
  quyNhap: () => {
    chord(['F2', 'C3'], { for: 3, gain: 0.16, bright: 12 });
    hiss({ from: 5200, to: 2400, for: 1.3, sharp: 4, gain: 0.18 });
    for (const at of [1, 1.5]) (sub({ at, for: 0.3, from: 130, gain: 0.4 }), pluck('C#5', { at, for: 0.2, gain: 0.1 }), pluck('C5', { at: at + 0.25, for: 0.3, gain: 0.12 }));
  },
  /** A machine that forgets something. */
  xoaSo: () => {
    plucks(['C7', 'A#6', 'G#6', 'F6', 'D#6', 'C6', 'A#5', 'G#5'], 0, { for: 0.15, gain: 0.13, echo: 0 }, 0.125);
    growl('F2', { at: 1, for: 0.75, gain: 0.2 });
    hiss({ at: 1, from: 2200, to: 300, for: 0.65, gain: 0.3 });
  },
  /** Only the wand. The star itself is `sparkle`. */
  bienHinh: () => bells(['C6', 'F6', 'A#6', 'C7'], 0, { gain: 0.15 }),
  /** Glitter that rises, and a chord when the star lands. */
  sparkle: () => {
    for (let i = 0; i < 10; i++) glass(up(5 + ((i * 3) % 8)), { at: i / 4, for: 0.5, gain: 0.1 });
    hiss({ from: 6000, to: 9000, for: 2.5, sharp: 5, gain: 0.08 });
    bells(['F5', 'C6', 'F6', 'C7'], 2.5, { for: 3, gain: 0.1 }, 0);
    chord(['F4', 'C5'], { at: 2.5, for: 2.5, gain: 0.07 });
  },
  /** Coins on the table, and a growl. */
  khoMau: () => {
    thud();
    growl('F1', { to: 'F2', for: 1.5, gain: 0.22 });
    bells(['C6', 'D#6', 'F6'], 0.25, { gain: 0.14 });
  },
  chemDau: () => {
    growl('F1', { for: 3.5, gain: 0.2 });
    bells(['F5', 'C6'], 0, { for: 3, gain: 0.08 }, 0);
    hiss({ at: 0.5, from: 5200, to: 7600, for: 1.1, sharp: 7, gain: 0.25 });
  },
  chains: () => {
    for (let i = 0; i < 14; i++) hiss({ at: i * 0.145 + Math.random() * 0.06, from: 2600 + Math.random() * 3200, for: 0.1, sharp: 9, gain: 0.4, pan: Math.random() - 0.5 });
    growl('F1', { for: 2.5, gain: 0.16, open: 400 });
  },
  step: () => {
    for (let i = 0; i < 4; i++) (sub({ at: i, for: 0.25, from: 150, gain: 0.24 }), hiss({ at: i, from: 3400, for: 0.1, sharp: 8, gain: 0.12 }));
  },
  /** Air, steel, and what is left. */
  slash: () => {
    hiss({ from: 700, to: 7200, for: 0.5, sharp: 0.8, gain: 0.55 });
    glass('F6', { at: STEEL, for: 1.75, gain: 0.12 });
    sub({ at: STEEL, for: 1, from: 140, gain: 0.55 });
  },
  /** Steel on steel: it rings for as long as everything stands still. */
  parry: () => {
    hiss({ from: 7600, for: 0.16, sharp: 0.6, gain: 0.6 });
    bells(['C7', 'F6', 'C6'], 0, { for: 2, gain: 0.12 }, 0);
    sub({ for: 0.7, from: 190 });
  },
  /** A pistol. The third shot is the big one. */
  shot: (n: number) => {
    const big = n >= 2 ? 1.35 : 1;
    hiss({ from: 5200, to: 700, for: 0.3 * big, sharp: 0.5, gain: 0.6 });
    hiss({ at: 0.16, from: 900, to: 260, for: big, sharp: 0.6, gain: 0.28, echo: 0.3 });
    sub({ for: 0.8 * big, from: 210, gain: 0.6 });
    growl('F2', { for: 0.4, gain: 0.16, open: 3000 });
  },
  /** It spins around her finger. */
  gunSpin: () => {
    for (let i = 0; i < 6; i++) hiss({ at: i / 8, from: 2600 + (i % 2) * 900, for: 0.08, sharp: 7, gain: 0.22, pan: i % 2 ? 0.5 : -0.5 });
    glass('A#6', { at: 0.75, for: 0.15, gain: 0.12, echo: 0 });
  },
  /** "Hmm", which stays a question, and a pen on paper. */
  suyLuan: () => {
    plucks(['C5', 'A#4', 'D#5'], 0, { for: 0.75, gain: 0.2 }, 0.5);
    for (let i = 0; i < 5; i++) hiss({ at: 1.5 + i / 8, from: 3800 + (i % 2) * 900, for: 0.11, gain: 0.2 });
  },
  /** A small bell over water. */
  tienTri: () => {
    bells(['C5', 'F5', 'C6'], 0, { for: 2.5, gain: 0.16 }, 0.5);
    hiss({ from: 900, to: 1600, for: 2.25, sharp: 2, gain: 0.1 });
  },
  jump: () => slide('F4', 'F5', { for: 0.35, gain: 0.16, echo: 0 }),
  flap: () => (hiss({ from: 700, to: 1500, for: 0.3, sharp: 0.8, gain: 0.3 }), slide('C4', 'C5', { for: 0.25, gain: 0.14, echo: 0 })),
  crash: () => (hiss({ from: 1600, to: 220, for: 0.85, sharp: 0.6, gain: 0.5 }), growl('F4', { to: 'F2', for: 0.85, gain: 0.2, open: 2500 })),
  flag: () => bells(['C6', 'F6'], 0, { for: 0.5, gain: 0.14 }),
  /** One more plot of land. A long streak climbs. */
  plot: (n: number) => pluck(up(n), { for: 0.3, gain: 0.18, echo: 0.1 }),
  /** This one belonged to somebody. */
  rob: (n: number) => (hiss({ from: 2400, to: 900, for: 0.23, gain: 0.3 }), slide(up(3 + n), up(5 + n), { for: 0.35, gain: 0.16 })),
  /** You have the crown. */
  usurp: () => {
    hiss({ from: 900, to: 4200, for: 0.4, gain: 0.3 });
    plucks(['F5', 'G#5', 'C6'], 0, { gain: 0.18 });
    bells(['F6', 'C7'], 0.75, { for: 1.5, gain: 0.11 }, 0);
  },
  /** You had it, and the run laughs at you. */
  dethroned: () => {
    thud();
    slide('D#5', 'F3', { at: 0.25, for: 1.25, gain: 0.18 });
    plucks(['G5', 'G#5', 'G5', 'D#5'], 1.25, { for: 0.3, gain: 0.13 });
  },
  /** One of the others took it from another. */
  snatch: () => (hiss({ from: 1200, to: 3400, for: 0.3, gain: 0.2 }), slide('C5', 'C6', { for: 0.4, gain: 0.16 })),
  /** Off they go. */
  go: () => chord(['F5', 'C6', 'F6'], { for: 1.5, gain: 0.12 }),
  /** The mask comes off. */
  unmask: () => {
    thud();
    hiss({ from: 1200, to: 6000, for: 0.65, sharp: 0.7, gain: 0.45 });
    growl('F2', { at: 0.5, for: 2.5, gain: 0.16, open: 1800 });
    chord(['F3', 'C4', 'F4'], { at: 0.5, for: 3, gain: 0.1 });
    plucks(['C6', 'C#6', 'C6', 'G#5'], 0.5, { gain: 0.16 });
    pluck('F5', { at: 1.5, for: 1.5, gain: 0.16 });
  },
  /** Tố Giác's girl fetches a portrait. */
  cuffThrow: () => instead('cuffThrow'),
  cuffSnap: () => instead('cuffSnap'),
  cuffPull: () => instead('cuffPull'),
  /** She throws it back in one piece. */
  giveBack: () => instead('giveBack'),
  /** Or she beats it to pieces, and what is left flies home. */
  tiger: () => instead('tiger'),
  slam: () => instead('slam'),
  firePillar: () => instead('firePillar'),
  wreckFlies: () => instead('wreckFlies'),
  wreckLands: () => instead('wreckLands'),
  /** Tiên Tri's girl: the sound of her first film, and the melody that leads to the burst. */
  seerEye: () => instead('seerEye'),
  seerTheme: () => instead('seerTheme'),
  /** She swings her orb up and over her head, whirls it, and light gathers around it until it bursts into a circle. */
  seerSwing: () => instead('seerSwing'),
  seerWhirl: () => instead('seerWhirl'),
  seerGather: () => instead('seerGather'),
  seerBurst: () => instead('seerBurst'),
  /** Beams break out of the circle, and everything is black and white. */
  seerBeams: () => instead('seerBeams'),
  seerImpact: () => instead('seerImpact'),
  /** The sound of her second film, the light that swallows it, and the table that comes back. */
  seerZodiac: () => instead('seerZodiac'),
  seerLight: () => instead('seerLight'),
  seerShimmer: () => instead('seerShimmer'),
  /** The circle folds up into her orb. */
  seerFold: () => instead('seerFold'),
  /** Vùng Ký Ức's girl: her eye lights up, the light fills the screen, and the sound of her film. */
  memorySpark: () => instead('memorySpark'),
  memoryFlash: () => instead('memoryFlash'),
  memoryFilm: () => instead('memoryFilm'),
  /** Her clock ticks, its hands race back, it stops, and the table comes back. */
  clockTick: () => instead('clockTick'),
  clockRewind: () => instead('clockRewind'),
  clockStop: () => instead('clockStop'),
  clockOpen: () => instead('clockOpen'),
} satisfies Record<SkillId, () => unknown> & Record<string, (n: number) => unknown>;

export type SoundId = keyof typeof SOUNDS;

/** What brings each of them to the loudness of the recordings, in decibels. Very short ones stay a little quieter. */
const EVEN: Partial<Record<SoundId, number>> = {
  hover: 3, click: 4, error: 0, card: 6, flip: -2, shuffle: 4, whoosh: 4, tick: 6, warn: 8, thud: 1, turn: 1, yourTurn: -3,
  count: 0, coin: -1, hit: -2, tie: -2, lose: -5, boost: -3, camera: 13, jackpot: -5, crown: -6, win: -6, over: -3, join: 1,
  traHang: -1, hackNao: 0, latKeo: 4, quayXe: -1, beLai: 5, gatGio: -1, choVay: -2, daoLua: -1, batBai: -1, liDon: -2,
  anhEm: 0, chiemHuu: -2, quyNhap: -4, xoaSo: 0, bienHinh: -1, sparkle: -4, khoMau: -3, chemDau: -1, chains: 4, step: 4,
  slash: -3, parry: -4, shot: -3, gunSpin: 11, suyLuan: -2, tienTri: -3, jump: 5, flap: 7, crash: 3, flag: 5, plot: 0,
  rob: 1, usurp: -2, dethroned: -2, snatch: 6, go: 0, unmask: -5,
  cuffThrow: 4, cuffSnap: -4, cuffPull: 4, giveBack: 4, tiger: -2, slam: 1, firePillar: 3, wreckFlies: 4, wreckLands: 1,
  seerEye: 0, seerTheme: -6, seerSwing: -4, seerWhirl: -3, seerGather: -10, seerBurst: -5, seerBeams: 0, seerImpact: 0, seerZodiac: 4, seerLight: -2, seerShimmer: -11, seerFold: -3,
  memorySpark: -6, memoryFlash: -2, memoryFilm: 0, clockTick: 2, clockRewind: 0, clockStop: -3, clockOpen: -3,
};

function make(on: Desk, id: SoundId, n: number, at = 0): void {
  const gain = 10 ** ((EVEN[id] ?? 0) / 20);
  const [dry, wet] = [new GainNode(on.context, { gain }), new GainNode(on.context, { gain })];
  dry.connect(on.out);
  wet.connect(on.echo);
  playOn({ ...on, out: dry, echo: wet }, () => void SOUNDS[id](n), at);
}

/** The one made in code as audio. `at` is when it begins, in beats. More than once, and every time is a step further on. */
export async function renderMade(id: SoundId, at: readonly number[], seconds: number): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(2, seconds * 48_000, 48_000);
  const out = context.destination;
  const on = { context, out, echo: makeEcho(context, out), noise: makeNoise(context) };
  at.forEach((beat, n) => make(on, id, n, beat));
  return context.startRendering();
}
/** And its notes. */
export const notesOf = (id: SoundId, at: readonly number[] = [0]): Written[] =>
  at.flatMap((beat, n) => write(() => void SOUNDS[id](n)).map((w) => ({ ...w, at: w.at + beat })));
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];
/** Whose recording plays while this one has none of its own. */
export const standIn = (id: SoundId): SoundId => (STANDS_IN as Partial<Record<SoundId, SoundId>>)[id] ?? id;

const FILES = import.meta.glob<string>('../assets/sfx/*.{mp3,flac}', { eager: true, query: '?url', import: 'default' });

export interface Recording {
  buffer: AudioBuffer;
  /** 1 is as loud as the file. */
  volume: number;
  /** Higher with every step. */
  climbs: boolean;
  /** How long it takes until it hits, in milliseconds. */
  hit?: number;
}
const recordings = new Map<string, Recording>();

/** Until it is there, and if it never comes, the sound made in code plays. */
async function load(context: AudioContext, path: string, url: string): Promise<void> {
  const id = path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.'));
  try {
    const buffer = await context.decodeAudioData(await (await fetch(url)).arrayBuffer());
    recordings.set(id, { volume: 1, climbs: false, ...(how as Record<string, Omit<Recording, 'buffer'>>)[id], buffer });
  } catch (e) {
    console.warn(`no recording of ${id}`, e);
  }
}

/** `step` is a whole walk. It goes on until `sfx.stop`, or for this many seconds if nobody is left to call it. */
const LONGEST_WALK = 8;

/** Those that can end before their file does. */
const playing = new Map<SoundId, { source: AudioBufferSourceNode; gain: GainNode }>();
/** The films of the girls can be skipped, and then it is over with all that belongs to them. */
const cutShort = (id: SoundId): boolean => id === 'count' || id === 'step' || id.startsWith('seer') || id.startsWith('memory');

function hush(id: SoundId, fade: number): void {
  const now = playing.get(id);
  if (!now) return;
  playing.delete(id);
  now.gain.gain.setTargetAtTime(0, context!.currentTime, fade / 4);
  now.source.stop(context!.currentTime + fade);
}

/** These answer a finger, or belong to one picture of a fight or a race, and wait for nothing. */
const AT_ONCE = new Set<SoundId>([
  'hover', 'click', 'error', 'join', 'warn', 'tick', 'count', 'step', 'parry', 'slash', 'shot', 'gunSpin', 'snatch',
  'jump', 'flap', 'crash', 'flag', 'plot', 'rob', 'usurp', 'dethroned', 'go',
  'cuffThrow', 'cuffSnap', 'cuffPull', 'giveBack', 'tiger', 'slam', 'firePillar', 'wreckFlies', 'wreckLands',
  'seerEye', 'seerTheme', 'seerSwing', 'seerWhirl', 'seerGather', 'seerBurst', 'seerBeams', 'seerImpact', 'seerZodiac', 'seerLight', 'seerShimmer', 'seerFold',
  'memorySpark', 'memoryFlash', 'memoryFilm', 'clockTick', 'clockRewind', 'clockStop', 'clockOpen',
]);
/** A picture can be this late, in milliseconds, and its sound still counts as on time. */
const LATE_PICTURE = 20;

/** A recording that does not hit at once waits a moment, never more than a twentieth of a second, so that it hits on a quarter of a beat. */
function patience(id: SoundId, hit = 0): number {
  if (AT_ONCE.has(id)) return 0;
  const at = performance.now() + hit;
  return Math.max(0, rhythm.next(at - LATE_PICTURE, 0.25) - at) / 1000;
}

/** For a sound that is needed more than one way. `loud`: 1 is as usual. `rate`: faster, and so higher. `within`: it has to end in exactly so many seconds, whatever of it is heard before. */
export interface Manner { loud?: number; rate?: number; within?: number }
/** How long it takes a sound to come in that begins in the middle, in seconds. */
const FADE_IN = 0.04;

export function playRecording(id: SoundId, { buffer, volume, climbs, hit }: Recording, n: number, to: AudioNode, { loud = 1, rate = 1, within }: Manner = {}): AudioBufferSourceNode {
  const t = context!.currentTime + patience(id, hit);
  const source = context!.createBufferSource();
  const gain = context!.createGain();
  source.buffer = buffer;
  source.playbackRate.value = (climbs ? climb(n) : 1) * rate;
  gain.gain.setValueAtTime(volume * loud, t);
  source.connect(gain).connect(to);
  if (id === 'count') {
    hush(id, 0.01);
    source.start(t, noteOfCount(n) * COUNT_NOTE, COUNT_NOTE);
    gain.gain.setTargetAtTime(0, t + COUNT_NOTE - 0.02, 0.005);
  } else if (id === 'step') {
    hush(id, 0.01);
    source.loop = true;
    source.start(t);
    source.stop(t + LONGEST_WALK);
  } else if (within !== undefined) {
    const skipped = Math.max(0, buffer.duration - within);
    if (skipped > 0) {
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume * loud, t + FADE_IN);
    }
    source.start(t + Math.max(0, within - buffer.duration), skipped);
  } else source.start(t);
  if (cutShort(id)) playing.set(id, { source, gain });
  return source;
}

export const sfx = {
  play(id: SoundId, n = 0, manner?: Manner): void {
    if (!context || !out || settings.value.sfx === 0 || context.state !== 'running') return;
    out.gain.value = settings.value.sfx;
    const recording = recordings.get(id) ?? recordings.get(standIn(id));
    if (recording) playRecording(id, { ...recording, volume: recording.volume * (SOFTER[id] ?? 1) }, n, out, manner);
    else if (desk) make(desk, id, n);
  },
  /** The one made in code, even if there is a recording. The sound lab compares the two. */
  playMade(id: SoundId, n = 0): void {
    if (!desk || !out) return;
    out.gain.value = settings.value.sfx;
    make(desk, id, n);
  },
  stop(id: SoundId): void {
    hush(id, 0.08);
  },
};
