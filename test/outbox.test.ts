import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FIRST_RETRY, MAX_TRIES, Outbox, type KeyValue } from '../src/server/outbox.ts';
import type { MatchReport } from '../src/server/room-core.ts';

const report = (id: string): MatchReport => ({ id, code: 'ABCDE', startedAt: 0, endedAt: 1, rounds: 5, players: [] });

/** Storage that survives, and copies what it is given, like the real one. */
class Disk implements KeyValue {
  data = new Map<string, string>();
  put(key: string, value: unknown): void {
    this.data.set(key, JSON.stringify(value));
  }
  delete(key: string): void {
    this.data.delete(key);
  }
  *list({ prefix }: { prefix: string }): Iterable<[string, never]> {
    for (const [key, value] of this.data) if (key.startsWith(prefix)) yield [key, JSON.parse(value) as never];
  }
}

let disk: Disk;
let working: boolean;
let arrived: string[];
const open = (): Outbox =>
  new Outbox(disk, async ({ id }) => {
    if (!working) throw new Error('the database is down');
    arrived.push(id);
  });

beforeEach(() => {
  [disk, working, arrived] = [new Disk(), true, []];
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

it('sends a result once and forgets it', async () => {
  const box = open();
  box.add(report('a'));
  await box.send(1000);
  await box.send(2000);
  expect(arrived).toEqual(['a']);
  expect(box.nextTry).toBeNull();
  expect(disk.data.size).toBe(0);
});

it('waits longer after every failure, across restarts, and still delivers', async () => {
  disk.put('room', 'something else in the same storage');
  open().add(report('a'));
  working = false;
  let now = 1000;
  for (let i = 0; i < 4; i++) {
    const box = open(); // the room was asleep in between
    await box.send(now);
    expect(box.nextTry).toBe(now + FIRST_RETRY * 2 ** i);
    await box.send(box.nextTry! - 1); // woken early for something else
    expect(console.error).toHaveBeenCalledTimes(i + 1);
    now = box.nextTry!;
  }
  working = true;
  await open().send(now);
  expect(arrived).toEqual(['a']);
  expect([...disk.data.keys()]).toEqual(['room']);
});

it('keeps an unsent result when another match finishes', async () => {
  const box = open();
  working = false;
  box.add(report('a'));
  await box.send(0);
  working = true;
  box.add(report('b'));
  await box.send(1);
  expect(arrived).toEqual(['b']);
  await box.send(FIRST_RETRY);
  expect(arrived).toEqual(['b', 'a']);
});

it('has the next try booked while this one is still under way', async () => {
  const box = new Outbox(disk, () => new Promise(() => {}));
  box.add(report('a'));
  void box.send(1000);
  expect(open().nextTry).toBe(1000 + FIRST_RETRY);
});

it('gives up in the end instead of trying forever', async () => {
  const box = open();
  working = false;
  box.add(report('a'));
  let now = 0;
  while (box.nextTry !== null) await box.send((now = Math.max(now, box.nextTry)));
  expect(console.error).toHaveBeenCalledTimes(MAX_TRIES);
  expect(now).toBeGreaterThan(24 * 3600_000);
  expect(disk.data.size).toBe(0);
});
