import { describe, expect, it } from 'vitest';
import { RACE_IDS, type RaceGame, type RaceId } from '../src/engine/index.ts';
import { botMetres, pilotFor } from '../src/engine/minigames/pilot.ts';
import { DOWN, metresOf, reach, type Runner } from '../src/engine/minigames/runner.ts';
import { Race, type Driver } from '../src/client/game/minigame/race.ts';

const PLAY = 30_000;
const START = 5000;
const game = (id: RaceId): RaceGame => ({ game: id, seed: 5, playMs: PLAY });

/** One page with a race on it. */
function page(id: RaceId, drivers: Driver[] = ['you', 'bot', 'other', 'other']) {
  const sent: Runner[] = [];
  const race = new Race(game(id), drivers, (run) => sent.push(JSON.parse(JSON.stringify(run)) as Runner));
  race.start(START + PLAY, [], 0);
  return { race, sent, me: race.racers[0]! };
}

/** Frames of a screen that draws `rate` times a second, with somebody at the keys who knows the way. */
function play({ race, me }: ReturnType<typeof page>, from: number, to: number, { rate = 60, skilled = true, each = () => {} }: { rate?: number; skilled?: boolean; each?: (now: number) => void } = {}): void {
  const pilot = pilotFor(race.course);
  for (let now = from; now <= to; now += 1000 / rate) {
    if (skilled && pilot(me.run)) race.press(), race.release();
    race.update(now);
    each(now);
  }
}

describe.each(RACE_IDS)('your own cube in %s', (id) => {
  it('gets as far on a slow screen as on a fast one, and says so twice a second', () => {
    for (const rate of [60, 144]) {
      const mine = page(id);
      play(mine, START - 3000, START + PLAY + 200, { rate });
      expect(mine.me.run.crashes, `${rate} frames a second`).toBe(0);
      expect(mine.sent.at(-1)).toMatchObject({ tick: 1800, best: expect.closeTo(reach(id, 1800), 2) });
      expect(mine.sent.length).toBeLessThanOrEqual(62);
      const ticks = mine.sent.map((r) => r.tick);
      expect(ticks).toEqual([...ticks].sort((a, b) => a - b));
    }
  });

  it('waits for the start, and a press during the countdown is not a press', () => {
    const { race, me, sent } = page(id);
    race.press();
    race.release();
    race.update(START - 500);
    race.update(START + 10);
    expect(me.run).toMatchObject({ tick: 0, x: 0 });
    race.update(START + 40);
    expect(me.run).toMatchObject({ tick: 2, steered: false });
    expect(sent).toEqual([]);
  });

  it('tells about a crash at once', () => {
    const mine = page(id);
    play(mine, START, START + 6000, { skilled: false });
    const crash = mine.sent.find((r) => r.crashes === 1)!;
    expect(crash.down).toBe(DOWN);
    expect(crash.tick % 30).not.toBe(0);
  });

  it('goes on from the last flag when the page was asleep, without the time it missed', () => {
    const mine = page(id);
    play(mine, START, START + 9000);
    const { best, flag } = mine.me.run;
    mine.race.update(START + 14_000);
    expect(mine.me.run).toMatchObject({ tick: 840, best, flag, crashes: 0, x: mine.race.course.flags[flag]!.x });
    play(mine, START + 14_000, START + 14_600);
    expect(mine.me.run.x).toBeGreaterThan(mine.race.course.flags[flag]!.x + 3);
  });

  it('goes on after a reload with what the server last heard', () => {
    const before = page(id);
    play(before, START, START + 12_000);
    const known = before.sent.at(-1)!;
    const after = new Race(game(id), ['you', 'bot', 'other', 'other'], () => {});
    after.start(START + PLAY, [{ run: known }], START + 15_000);
    after.update(START + 15_000);
    expect(after.racers[0]!.run).toMatchObject({ tick: 900, best: known.best, flag: known.flag, steered: true });
    after.start(START + PLAY + 40, [{ run: { ...known, best: 0 } }], START + 15_100); // the server repeats itself
    expect(after.racers[0]!.run.best).toBe(known.best);
    expect(after.ends).toBe(START + PLAY);
  });
});

describe.each(RACE_IDS)('the others in %s', (id) => {
  it('bots end where the server says they do', () => {
    const { race } = page(id, ['bot', 'bot', 'bot', 'bot']);
    race.update(START + 7000);
    race.update(START + PLAY + 1);
    expect(race.scores).toEqual([0, 1, 2, 3].map((seat) => botMetres(game(id), seat)));
  });

  it('are drawn close to where they really are, without jumping about', () => {
    const theirs = page(id);
    const mine = page(id);
    const late: { at: number; run: Runner }[] = [];
    let told = 0;
    const [far, jumps]: [number[], number[]] = [[], []];
    let last: { x: number; y: number } | null = null;
    play(theirs, START, START + 20_000, {
      each: (now) => {
        for (; told < theirs.sent.length; told++) late.push({ at: now + 120, run: theirs.sent[told]! }); // on its way for a while
        while (late[0] && late[0].at <= now) mine.race.heard(2, late.shift()!.run);
        mine.race.update(now);
        const real = theirs.race.spot(theirs.me, now);
        const seen = mine.race.spot(mine.race.racers[2]!, now);
        if (now > START + 1000) far.push(Math.hypot(real.x - seen.x, real.y - seen.y));
        if (last) jumps.push(Math.hypot(seen.x - last.x, seen.y - last.y));
        last = seen;
      },
    });
    expect(far.sort((a, b) => a - b)[Math.floor(far.length * 0.95)]).toBeLessThan(0.7);
    expect(Math.max(...jumps)).toBeLessThan(0.6); // they run 0.14 metres in a step, and rise 0.26
  });

  it('that fall silent stop, and are found again when they come back', () => {
    const theirs = page(id);
    const { race } = page(id);
    play(theirs, START, START + 4000);
    for (const run of theirs.sent) race.heard(2, run);
    for (let now = START; now < START + 9000; now += 16) race.update(now);
    const gone = race.racers[2]!;
    expect(gone.lost).toBe(true);
    expect(gone.run.tick).toBeLessThan(400);
    play(theirs, START + 4000, START + 9000);
    race.heard(2, theirs.sent.at(-1)!);
    race.update(START + 9010);
    expect(gone).toMatchObject({ lost: false, run: { tick: 540 } });
  });

  it('that were gone before it began wait at the start, until they are back', () => {
    const { race } = page(id, ['you', 'away', 'other', 'other']);
    race.update(START + 1000);
    expect(race.racers[1]).toMatchObject({ lost: true, run: { tick: 0 } });
    expect(race.racers[2]).toMatchObject({ lost: false, run: { tick: 60 } });
    const theirs = page(id);
    play(theirs, START, START + 2000);
    race.heard(1, theirs.sent.at(-1)!);
    race.update(START + 2100);
    expect(race.racers[1]).toMatchObject({ lost: false, run: { tick: 126, steered: true } });
  });

  it('cannot break this page with numbers that make no sense', () => {
    const { race } = page(id);
    const { run } = race.racers[2]!;
    for (const odd of [{ flag: 9999 }, { tick: 5000 }]) race.heard(2, { ...run, ...odd });
    race.heard(0, { ...run, best: 200 }); // that is you
    race.heard(1, { ...run, best: 200 }); // and that is a bot
    race.update(START + 2000);
    expect(race.scores.every((m) => m < 30)).toBe(true);
    expect(metresOf(race.racers[2]!.run)).toBe(0);
  });
});

it('knows whether the server still means the same game', () => {
  const { race } = page('chayNo');
  expect(race.is(game('chayNo'), START + PLAY + 300)).toBe(true);
  expect(race.is(game('chayNo'), START + PLAY + 40_000)).toBe(false); // it started over
  expect(race.is(game('lachLuat'), START + PLAY)).toBe(false);
  expect(new Race(game('chayNo'), ['you'], () => {}).is(game('chayNo'), 123)).toBe(true);
});

it('believes the latest news about the end for as long as it has not begun', () => {
  const { race } = page('chayNo');
  race.start(START + PLAY + 700, [], START - 1000); // everybody was gone for a blink, and the countdown started over
  expect(race.ends).toBe(START + PLAY + 700);
  race.start(START + PLAY, [], START + 900);
  expect(race.ends).toBe(START + PLAY + 700);
});
