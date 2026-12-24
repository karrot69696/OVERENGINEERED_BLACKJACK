/**
 * The whole game through real browsers, a few stories at the same time. Four
 * people, one of them on a phone, join a room in three different ways and click
 * their way through a match. Somebody plays three bots. Two people play a minigame.
 * Somebody takes the tutorial on a phone. The phones visit the way they do on a
 * wifi, without https.
 *
 * Needs Google Chrome. Run with `npm run test:browser`. Set SHOTS=folder to
 * keep a picture of each kind of moment.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import type { Race } from '../../src/client/game/minigame/race.ts';
import type { MinigameId, Table, TableEvent } from '../../src/engine/index.ts';
import type { ClientMessage, RoomView } from '../../src/protocol/messages.ts';
import { startServer } from './server.ts';

/** The part of the page's development hook that this test looks at. */
declare const lastdeal: {
  game: {
    view: {
      value: {
        table: Table | null;
        room: RoomView | null;
        showing: TableEvent['t'] | null;
        busy: boolean;
        panel: { buttons: { id: string; blocked?: string }[] } | null;
        race: Race | null;
        log: { text: string }[];
      };
      subscribe(listener: () => void): void;
    };
    send(message: ClientMessage): void;
  };
  stage: {
    wants(): { cards: number[]; seats: number[] };
    locate(what: { card: number } | { seat: number }): { x: number; y: number } | null;
  };
};

/** What the phones' pages keep for this test. */
declare const phone: { lines: WebSocket[]; films: HTMLMediaElement[] };

/** An address reserved for examples, which leads back to this computer. Browsers trust `localhost` with more than they trust a phone's page. */
const WIFI = '192.0.2.1';

const { url, stop, log } = await startServer(5198);
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=default', `--host-resolver-rules=MAP ${WIFI} localhost`],
});
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const pictured = new Set<string>();

class Player {
  readonly problems: string[] = [];
  readonly name: string;
  readonly touch: boolean;
  page!: Page;

  constructor(name: string, touch = false) {
    this.name = name;
    this.touch = touch;
  }

  async open(path: string): Promise<this> {
    const context = await browser.newContext(
      this.touch
        ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
        : { viewport: { width: 1280, height: 720 } },
    );
    await context.addInitScript(() => localStorage.setItem('lastdeal.settings', JSON.stringify({ pace: 20 })));
    if (this.touch) {
      await context.addInitScript(() => {
        const kept: typeof phone = { lines: [], films: [] };
        const { play } = HTMLMediaElement.prototype;
        HTMLMediaElement.prototype.play = function () {
          kept.films.push(this);
          return play.call(this);
        };
        window.WebSocket = class extends WebSocket {
          constructor(address: string | URL, protocols?: string | string[]) {
            super(address, protocols);
            kept.lines.push(this);
          }
        };
        Object.assign(window, { phone: kept });
      });
    }
    this.page = await context.newPage();
    this.watch(this.page);
    await this.page.goto((this.touch ? url.replace('localhost', WIFI) : url) + path);
    return this;
  }

  watch(page: Page): void {
    page.setDefaultTimeout(8000);
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && this.problems.push(m.text()));
    page.on('pageerror', (e) => this.problems.push(e.stack ?? e.message));
  }

  /** Every open page draws all the time, and an ordinary computer can only keep up with a few of them. */
  close = (): Promise<void> => this.page.context().close();

  press = (id: string): Promise<void> => this.page.locator(`[data-id="${id}"]`).click();

  async introduce(): Promise<void> {
    await this.page.locator('[data-id="name"]').fill(this.name);
    await this.press('save-profile');
  }

  async picture(name: string): Promise<void> {
    if (!shots || pictured.has(name)) return;
    pictured.add(name);
    await this.page.screenshot({ path: `${shots}/${name}.png` });
  }

  table = (): Promise<Table | null> => this.page.evaluate(() => lastdeal.game.view.value.table);

  /** Looks at another tab for a while. A hidden page gets no frames to draw, but its timers go on. */
  async lookAway(meanwhile: () => Promise<void>): Promise<void> {
    await this.page.evaluate(() => {
      const real = window.requestAnimationFrame;
      const held: FrameRequestCallback[] = [];
      window.requestAnimationFrame = (run) => held.push(run);
      const comeBack = (): void => {
        window.requestAnimationFrame = real;
        for (const run of held) real(run);
      };
      Object.assign(window, { comeBack });
    });
    await meanwhile();
    await this.page.evaluate(() => (window as unknown as { comeBack(): void }).comeBack());
  }

  /** Minigames take as long as they take, so a match that is not about them does without. Only the leader can say so. */
  withoutMinigames = (): Promise<void> => this.page.evaluate(() => lastdeal.game.send({ t: 'rig', rig: { deal: 'never' } }));

  racing = (): Promise<boolean> => this.page.evaluate(() => lastdeal.game.view.value.race !== null);

  /** Waits until so many milliseconds after the start of the race. That is the same moment for everyone, and this page has hurried far ahead of it. */
  async raceAt(ms: number): Promise<void> {
    await this.page.waitForFunction((t) => (lastdeal.game.view.value.race?.elapsed(performance.now()) ?? -Infinity) >= t, ms, { timeout: 60_000, polling: 'raf' });
  }

  metres = (): Promise<number> =>
    this.page.evaluate(() => {
      const { race, room } = lastdeal.game.view.value;
      return race!.metres[room!.you!]!;
    });

  /** From here on somebody who knows the way steers with this player's keys or finger. */
  async steer(): Promise<void> {
    await this.page.evaluate(async ([from, touch]) => {
      const { pilotFor } = (await import(from)) as typeof import('../../src/engine/minigames/pilot.ts');
      const { view } = lastdeal.game;
      const race = view.value.race!;
      const { run } = race.racers.find((r) => r.driver === 'you')!;
      const pilot = pilotFor(race.course);
      const send = (down: boolean): boolean =>
        window.dispatchEvent(touch ? new PointerEvent(down ? 'pointerdown' : 'pointerup', { pointerId: 9 }) : new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'ArrowUp', cancelable: true }));
      requestAnimationFrame(function look() {
        if (race.elapsed(performance.now()) >= 0 && pilot(run)) send(true), send(false);
        if (view.value.race === race) requestAnimationFrame(look);
      });
      // The results are up for a blink only, because this page plays everything so fast.
      view.subscribe(() => {
        if (view.value.showing === 'minigameEnded') Object.assign(window, { ended: view.value.race!.metres });
      });
    }, ['/src/engine/minigames/pilot.ts', this.touch] as const);
  }

  /** How far everyone got on this screen, what the server says about it, and the points after that. */
  async endOfRace(): Promise<{ seen: number[]; told: number[]; points: number[] }> {
    await this.page.waitForFunction(() => 'ended' in window && !lastdeal.game.view.value.busy, null, { timeout: 25_000 });
    return this.page.evaluate(() => {
      const { log, table } = lastdeal.game.view.value;
      const line = log.map((l) => l.text).findLast((text) => text.includes(' m, '))!;
      return {
        seen: (window as unknown as { ended: number[] }).ended,
        told: [...line.matchAll(/(\d+) m/g)].map((m) => Number(m[1])),
        points: table!.seats.map((s) => s.points),
      };
    });
  }

  /** One step of play, the way a person would do it. Returns false once the results are up. */
  async step(): Promise<boolean> {
    const now = await this.page.evaluate(() => {
      const { game, stage } = lastdeal;
      const { panel, table, room } = game.view.value;
      if (!table) return { over: Boolean(room?.results), buttons: [], targets: [] };
      const { cards, seats } = stage.wants();
      return {
        over: false,
        buttons: (panel?.buttons ?? []).filter((b) => b.blocked === undefined).map((b) => b.id),
        targets: [...cards.map((card) => stage.locate({ card })), ...seats.map((seat) => stage.locate({ seat }))],
      };
    });
    if (now.over) return false;
    const { buttons } = now;
    const targets = now.targets.filter((t) => t !== null);
    if (buttons.length > 0) await this.picture(buttons.join('+'));

    const choices = buttons.filter((id) => id !== 'cancel');
    if (targets.length > 0 && !choices.includes('confirm')) {
      const at = targets[Math.floor(Math.random() * targets.length)]!;
      await (this.touch ? this.page.touchscreen.tap(at.x, at.y) : this.page.mouse.click(at.x, at.y));
    } else if (choices.length > 0) {
      // Mostly at random, but leaning towards whatever ends the turn, or matches would drag on.
      const eager = ['confirm', 'rewind', 'battle', ...(Math.random() < 0.5 ? ['stand'] : [])];
      const wanted = eager.find((id) => choices.includes(id)) ?? choices[Math.floor(Math.random() * choices.length)]!;
      // The clock may run out just as we press, which is fine. The next step looks again.
      await this.page.locator(`[data-id="${wanted}"]`).click({ timeout: 700 }).catch(() => {});
    }
    await this.page.waitForTimeout(30);
    return true;
  }

  async play(until: () => Promise<boolean> = async () => false): Promise<void> {
    const end = Date.now() + 150_000;
    while (await this.step()) {
      if (await until()) return;
      assert(Date.now() < end, `${this.name} is stuck`);
    }
  }
}

const say = (text: string): void => console.log(`✓ ${text}`);

async function fourPeople(): Promise<void> {
  const an = await new Player('An').open('/');
  await an.picture('menu');
  await an.press('create');
  await an.introduce();
  const code = (await an.page.locator('[data-id="room-code"]').textContent())!;
  assert.match(code, /^[A-Z]{5}$/);
  say(`An made room ${code} from the menu`);

  const [binh, chi, dung] = await Promise.all([
    new Player('Bình').open('/').then(async (p) => {
      await p.press('join');
      await p.introduce();
      await p.page.locator('[data-id="code"]').fill(code.toLowerCase());
      await p.press('join-go');
      return p;
    }),
    new Player('Chi').open(`/r/${code}`).then(async (p) => (await p.introduce(), p)),
    new Player('Dũng', true).open(`/r/${code}`).then(async (p) => (await p.introduce(), p)),
  ]);
  const everyone = [an, binh, chi, dung];
  for (const p of everyone) for (const q of everyone) await p.page.locator('.chairs b', { hasText: q.name }).waitFor();
  await an.picture('lobby');
  say('Bình joined by code, Chi and Dũng by link, and everyone sees everyone');

  assert.equal(await dung.page.evaluate(() => isSecureContext), false, 'the phone is meant to visit without https');
  await dung.press('copy');
  await dung.page.locator('[data-id="copy"]', { hasText: 'ĐÃ CHÉP!' }).waitFor();
  await dung.page.waitForFunction(() => phone.films.some((film) => !film.paused && film.readyState > 2));
  say('Dũng’s phone can copy the link, and its screen stays on');

  await an.press('time-more');
  for (const p of everyone) await p.page.locator('[data-id="ask-time"]', { hasText: '90 giây' }).waitFor();
  assert.equal(await binh.page.locator('[data-id="time-more"]').count(), 0, 'only the leader may change the waiting time');
  say('An gives everyone more time to answer');

  await an.withoutMinigames();
  await an.press('start');
  const roundTwo = async (): Promise<boolean> => ((await an.table())?.round ?? 0) >= 2;
  await Promise.all(everyone.map((p) => p.play(roundTwo)));
  say('round 1 played by clicking and tapping');

  // Same person, second tab: the newer tab takes over, and the first can take the room back.
  const second = await binh.page.context().newPage();
  binh.watch(second);
  await second.goto(`${url}/r/${code}`);
  await second.waitForFunction(() => 'lastdeal' in window && lastdeal.game.view.value.table);
  await binh.page.getByRole('button', { name: 'CHƠI Ở ĐÂY' }).click();
  await binh.page.waitForFunction(() => lastdeal.game.view.value.table);
  await second.close();
  say('a second tab takes over, and the first one takes it back');

  await chi.page.reload();
  await chi.page.waitForFunction(() => 'lastdeal' in window && lastdeal.game.view.value.table);
  say('reloading in the middle of a match returns to the table');

  await dung.page.evaluate(() => {
    Object.assign(window, { samePage: true });
    for (const line of phone.lines.splice(0)) line.close();
  });
  await dung.page.waitForFunction(() => phone.lines.some((line) => line.readyState === WebSocket.OPEN));
  await dung.page.waitForTimeout(1500); // Vite would have loaded the page again by now
  assert(await dung.page.evaluate(() => 'samePage' in window), 'a phone that locks its screen has to load the page again');
  say('a phone that loses its line comes back to the same page');

  await Promise.all(everyone.map((p) => p.play()));
  const results = await Promise.all(
    everyone.map(async (p) => {
      await p.page.locator('.results li').nth(3).waitFor();
      return p.page.locator('.results li').evaluateAll((rows) => rows.map((r) => r.textContent));
    }),
  );
  for (const r of results) assert.deepEqual(r, results[0]);
  await an.page.waitForTimeout(700);
  await an.picture('results');
  await dung.picture('results-phone');
  const inView = await dung.page.locator('.results footer').evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight);
  assert(inView, 'the results do not fit on a phone');
  say(`match finished and all four see the same result: ${results[0]!.map((r) => /^\D+\d+/.exec(r ?? '')?.[0]).join(', ')}`);

  await an.press('again');
  for (const p of everyone) await p.page.waitForFunction(() => lastdeal.game.view.value.table?.round === 1);
  say('and it starts again');

  await dung.press('menu');
  await dung.page.locator('.dialog [data-id="leave"]').click();
  await dung.page.locator('[data-id="create"]').waitFor();
  await an.page.waitForFunction(() => lastdeal.game.view.value.room?.seats.filter((s) => !s.online).length === 1);
  say('leaving goes back to the menu, and the others see it');

  for (const p of everyone) assert.deepEqual(p.problems, [], `${p.name}'s console`);
}

/** The server is done with a match long before the browser has shown it. The bots have to stay until then. */
async function onePersonAndBots(): Promise<void> {
  const mai = await new Player('Mai').open('/');
  await mai.press('settings');
  await mai.press('time-more');
  await mai.page.locator('.dialog .close').click();
  await mai.press('create');
  await mai.introduce();
  assert.equal(await mai.page.locator('[data-id="ask-time"]').textContent(), '90 giây', 'a new room starts with your own waiting time');
  await mai.withoutMinigames();
  await mai.press('start');
  await mai.page.evaluate(() => {
    const seen = { rounds: 0, ghosts: [] as string[] };
    Object.assign(window, { seen });
    lastdeal.game.view.subscribe(() => {
      const { table, room, showing } = lastdeal.game.view.value;
      if (!table) return;
      seen.rounds = table.round;
      const missing = room!.seats.filter((s) => s.kind === 'empty' || !s.online || !s.name).length;
      if (missing > 0) seen.ghosts.push(`${missing} missing in round ${table.round} at ${showing}`);
    });
  });
  await mai.play();
  await mai.page.locator('.results li').nth(3).waitFor();
  const seen = await mai.page.evaluate(() => (window as unknown as { seen: { rounds: number; ghosts: string[] } }).seen);
  assert.deepEqual(seen.ghosts, []);
  assert.deepEqual(mai.problems, [], 'Mai’s console');
  await mai.close();
  say(`${seen.rounds} rounds against three bots, who stay at the table until the end`);
}

/** Lan at a keyboard and Huy on a phone, who has some trouble in the middle of it: the page has to be loaded again, or only the line drops. */
async function minigame(game: MinigameId, trouble: 'page' | 'line'): Promise<void> {
  const PLAY = 12_000;
  const lan = await new Player('Lan').open('/');
  await lan.press('create');
  await lan.introduce();
  const code = (await lan.page.locator('[data-id="room-code"]').textContent())!;
  const huy = await new Player('Huy', true).open(`/r/${code}`);
  await huy.introduce();
  await lan.page.locator('.chairs b', { hasText: 'Huy' }).waitFor();
  const both = [lan, huy];

  await lan.press('rig');
  await lan.page.locator('[data-id="rig"]', { hasText: 'NGẪU NHIÊN' }).waitFor();
  assert.equal(await huy.page.locator('[data-id="rig"]').count(), 0, 'only the leader may stack the deck');
  await lan.page.evaluate(([deal, playMs]) => lastdeal.game.send({ t: 'rig', rig: { deal, playMs } }), [game, PLAY] as const);
  await lan.press('start');
  // A bot may cancel it, and then there is another one in the next round.
  const end = Date.now() + 60_000;
  const skill = lan.page.locator('[data-id="skill"]:not([aria-disabled="true"])');
  while (!(await lan.racing())) {
    assert(Date.now() < end, 'Lan never gets to start a minigame');
    if (await skill.count()) await skill.click({ timeout: 700 }).then(() => lan.press('confirm')).catch(() => {});
    else await Promise.all(both.map((p) => p.step()));
  }

  await lan.raceAt(-2500);
  assert.equal(await lan.page.locator('.hud').count(), 0, 'the table’s buttons are in the way');
  await Promise.all(both.map((p) => p.raceAt(100)));
  await lan.page.keyboard.press('Space');
  await huy.page.touchscreen.tap(400, 200);
  await Promise.all(both.map((p) => p.steer()));
  await huy.raceAt(PLAY / 4);
  const before = await huy.metres();
  assert(before > 5, `Huy’s taps do nothing: ${before} m`);
  if (trouble === 'page') {
    await huy.page.reload();
    await huy.page.waitForFunction(() => 'lastdeal' in window && lastdeal.game.view.value.race);
    await huy.steer();
  } else {
    await huy.page.evaluate(() => {
      Object.assign(window, { cube: lastdeal.game.view.value.race });
      for (const line of phone.lines.splice(0)) line.close();
    });
    await lan.page.waitForFunction(() => lastdeal.game.view.value.room!.seats.some((s) => !s.online));
    await lan.page.waitForFunction(() => lastdeal.game.view.value.room!.seats.every((s) => s.online));
    assert(await huy.page.evaluate(() => (window as unknown as { cube: Race }).cube === lastdeal.game.view.value.race), 'Huy has to start over because of the line');
  }
  await huy.page.waitForTimeout(200);
  const after = await huy.metres();
  assert(after >= before - (trouble === 'page' ? 6 : 0), `Huy had ${before} m, and ${after} m after the trouble with the ${trouble}`);
  await Promise.all([lan.picture(`race-${game}`), huy.picture(`race-${game}-phone`)]);

  const ends = await Promise.all(both.map((p) => p.endOfRace()));
  assert.deepEqual(ends[0], ends[1], 'Lan and Huy do not see the same');
  assert.deepEqual(ends[0]!.seen, ends[0]!.told, 'what they saw is not what the server counted');
  await lan.page.locator('.hud').waitFor();
  for (const p of both) assert.deepEqual(p.problems, [], `${p.name}’s console`);
  await Promise.all(both.map((p) => p.close()));
  say(`${game}: ${ends[0]!.told.join(', ')} m on both screens, with keys, taps and trouble with the ${trouble} in between`);
}

/** On a phone, where there is the least room for the coach. */
async function tutorial(): Promise<void> {
  const em = await new Player('Em', true).open('/');
  await em.press('learn');
  const inView = (what: string): Promise<boolean> =>
    em.page.locator(what).evaluate((el) => {
      const { left, top, right, bottom } = el.getBoundingClientRect();
      return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
    });
  const lines = new Set<string>();
  const end = Date.now() + 60_000;
  while ((await em.page.locator('[data-id="lesson-play"]').count()) === 0) {
    assert(Date.now() < end, `the tutorial is stuck after “${[...lines].at(-1)}”`);
    const line = await em.page.evaluate(() => document.querySelector('.coach p')?.textContent ?? null);
    if (!line) {
      await em.page.waitForTimeout(20);
      continue;
    }
    if (!lines.has(line)) {
      lines.add(line);
      await em.page.waitForTimeout(400); // it drops in from above
      assert(await inView('.coach'), `“${line}” does not fit on a phone`);
      await em.picture(`tutorial-${lines.size}`);
      if (lines.size === 2) {
        // Curious about the bot. There are no skills to read about yet, not now and not once they appear.
        const bot = (await em.page.evaluate(() => lastdeal.stage.locate({ seat: 1 })))!;
        await em.page.touchscreen.tap(bot.x, bot.y);
      }
      assert.equal(await em.page.locator('.dialog').count(), 0, 'a dialog covers the tutorial');
    }
    const next = em.page.locator('[data-id="lesson-next"]');
    if (line.includes('XÉT BÀI')) {
      // The whole battle happens while Em is not looking.
      await em.lookAway(async () => {
        await em.page.keyboard.press('Enter');
        await em.page.waitForTimeout(1500);
      });
    } else if (await next.count()) await next.click({ timeout: 700 }).catch(() => {});
    else await em.step();
  }
  assert.equal((await em.table())!.seats[0]!.points, 5);
  assert.equal(lines.size, 13);
  await em.page.waitForTimeout(400);
  assert(await inView('.dialog'), 'the last panel does not fit on a phone');
  await em.picture('tutorial-end');

  await em.press('lesson-again');
  await em.page.locator('.coach', { hasText: 'Chơi thử 2 ván' }).waitFor();
  await em.press('leave');
  await em.page.locator('[data-id="create"]').waitFor();
  assert.equal(new URL(em.page.url()).pathname, '/');
  assert.deepEqual(em.problems, [], 'Em’s console');
  await em.close();
  say('the tutorial, by tapping, from the menu and back to it, with a look at another tab in between');
}

try {
  await Promise.all([fourPeople(), tutorial().then(() => minigame('chayNo', 'page')), onePersonAndBots().then(() => minigame('lachLuat', 'line'))]);
  say('nothing in anyone’s console');
} catch (e) {
  console.error(log().slice(-1500));
  for (const [i, context] of browser.contexts().entries()) {
    if (shots) await context.pages()[0]?.screenshot({ path: `${shots}/failed-${i}.png` });
  }
  throw e;
} finally {
  await browser.close();
  stop();
}
