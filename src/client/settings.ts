import { DEFAULT_RULES } from '../engine/index.ts';
import { ASK_TIMES, WIN_POINTS, type AskTime } from '../protocol/messages.ts';
import { Store } from './store.ts';

/** Whose chat lines are read out loud, from nobody to everybody. */
export const VOICES = ['off', 'ai', 'all'] as const;

export interface Settings {
  /** Volumes from 0 to 1. */
  music: number;
  sfx: number;
  /** The stripes of an old television, over everything. */
  scanlines: boolean;
  shake: boolean;
  /** How fast animations play. 1 is normal. */
  pace: number;
  /** How long people get to answer in the rooms you open. The room itself remembers it from then on. */
  askTime: AskTime;
  /** The same for how many points win a match there. */
  winPoints: number;
  voice: (typeof VOICES)[number];
  /** The address for AIs has been copied once, so it is no longer the first thing to read about. */
  connected: boolean;
}

const KEY = 'lastdeal.settings';
const still = matchMedia('(prefers-reduced-motion: reduce)');
/** Somebody who asked their device for less motion. Big effects fade for them instead of flying about. */
export const isCalm = (): boolean => still.matches;
const defaults: Settings = { music: 0.5, sfx: 0.7, scanlines: false, shake: !isCalm(), pace: 1, askTime: 1, winPoints: DEFAULT_RULES.winPoints, voice: 'off', connected: false };

function read(): Settings {
  try {
    const saved = { ...defaults, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
    // Out of an older version, or changed by hand.
    const { least, most } = WIN_POINTS;
    const winPoints = Number.isInteger(saved.winPoints) && saved.winPoints >= least && saved.winPoints <= most ? saved.winPoints : defaults.winPoints;
    return { ...saved, winPoints, askTime: ASK_TIMES.includes(saved.askTime) ? saved.askTime : defaults.askTime };
  } catch {
    return defaults; // storage blocked or damaged
  }
}

export const settings = new Store<Settings>(read());

export function changeSettings(change: Partial<Settings>): void {
  settings.set({ ...settings.value, ...change });
  try {
    localStorage.setItem(KEY, JSON.stringify(settings.value));
  } catch {
    // Private mode: the change lasts until the page closes.
  }
}
