/** Everything on the table happens on the beat of the music, and still nobody loses any time to think. */
import { afterEach, expect, it, vi } from 'vitest';
import { countPace } from '../src/client/audio/melody.ts';
import { nextBeat, rhythm } from '../src/client/audio/rhythm.ts';
import type { TableEvent } from '../src/engine/index.ts';
import { BAR, BAR_WAIT, BEAT, beats, cueOf, durationOf, playTime } from '../src/protocol/pacing.ts';
import { World } from './world.ts';

afterEach(() => (rhythm.follow(null), vi.restoreAllMocks()));

const halves = (ms: number): number => (ms / BEAT) * 2;

it('gives every event of a real match a whole number of half beats, and room for the bar it may wait for', () => {
  const seen = new Map<string, TableEvent>();
  for (const seed of [1, 2, 3]) {
    const w = new World(seed);
    const an = w.join('an');
    w.tell('an', { t: 'start' });
    w.play(['an'], () => an.room.results !== null);
    for (const line of an.raw) for (const e of (JSON.parse(line) as { events?: TableEvent[] }).events ?? []) seen.set(JSON.stringify([e.t, 'reason' in e && e.reason]), e);
  }
  expect(seen.size).toBeGreaterThan(20);
  for (const [name, e] of seen) {
    expect(halves(playTime(e)), name).toBeCloseTo(Math.round(halves(playTime(e))), 6);
    expect(durationOf(e) - playTime(e), name).toBeCloseTo(cueOf(e) === null ? 0 : BAR_WAIT, 6);
  }
});

it('finds the next beat, and takes one that has only just gone by for now', () => {
  expect(nextBeat(1000, 1, 0, 1000)).toBe(1000);
  expect(nextBeat(1005, 1, 0, 1000)).toBe(1000);
  expect(nextBeat(1050, 1, 0, 1000)).toBeCloseTo(1000 + BEAT);
  expect(nextBeat(1050, 0.5, 0, 1000)).toBeCloseTo(1000 + BEAT / 2);
});

it('begins a great moment so that its climax falls on a bar, and never waits longer than the server allows', () => {
  for (const cue of [beats(1), beats(4), beats(9.5), beats(12)]) {
    for (let from = 0; from < 16; from += 0.5) {
      const at = nextBeat(beats(from), BAR, cue, 0);
      expect((at + cue) / beats(BAR)).toBeCloseTo(Math.round((at + cue) / beats(BAR)), 6);
      expect(at - beats(from)).toBeLessThanOrEqual(BAR_WAIT + 0.001);
    }
  }
});

it('tells nobody by a wait whether Án Tử is going to hit someone', () => {
  const swing: TableEvent = { t: 'scytheSwung', by: 0, checked: [1, 2], cuts: [] };
  expect(cueOf(swing)).toBe(cueOf({ ...swing, cuts: [{ seat: 1, cardId: 5 } as never] }));
});

it('waits for nothing without music, and follows the clock of the audio with it', () => {
  let now = 5000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  expect(rhythm.next(now, 4)).toBe(now);
  expect(rhythm.beat()).toBeNull();
  const context = { state: 'running', currentTime: 2 };
  rhythm.follow(context as never, 1);
  expect(rhythm.beat()).toBeCloseTo(1000 / BEAT);
  [now, context.currentTime] = [now + 3000, context.currentTime + 2.99]; // it lags a little between two of its jumps
  expect(rhythm.beat()).toBeCloseTo(4000 / BEAT, 2);
  context.state = 'interrupted';
  expect(rhythm.beat()).toBeNull();
});

it('counts two cards to a beat, and long hands twice as fast', () => {
  expect(countPace(3)).toBeCloseTo(BEAT / 2000);
  expect(countPace(9)).toBeCloseTo(BEAT / 4000);
});
