import { Store } from './store.ts';

export interface Settings {
  /** Volumes from 0 to 1. */
  music: number;
  sfx: number;
  crt: boolean;
  shake: boolean;
  /** How fast animations play. 1 is normal. */
  pace: number;
}

const KEY = 'lastdeal.settings';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const defaults: Settings = { music: 0.5, sfx: 0.7, crt: true, shake: !calm, pace: 1 };

function read(): Settings {
  try {
    return { ...defaults, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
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
