/**
 * The whole game through real browsers, a few stories at the same time. Four
 * people, one of them on a phone, join a room in three different ways and click
 * their way through a match. Somebody plays three bots. Two people play the minigames.
 * Somebody takes the tutorial on a phone. The phones visit the way they do on a
 * wifi, without https.
 *
 * Needs Google Chrome. Run with `npm run test:browser`, or with the names of
 * some stories behind it, like `npm run test:browser -- cuopNgoi tutorial`.
 * Set SHOTS=folder to keep a picture of each kind of moment.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import type { Contest } from '../../src/client/game/minigame/contest.ts';
import type { Race } from '../../src/client/game/minigame/race.ts';
import type { Scramble } from '../../src/client/game/minigame/scramble.ts';
import { isRace, type MinigameId, type Table, type TableEvent } from '../../src/engine/index.ts';
import type { Dir } from '../../src/engine/minigames/grid.ts';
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
        panel: { screen?: string; buttons: { id: string; blocked?: string }[] } | null;
        contest: Contest | null;
        log: { text: string }[];
      };
      subscribe(listener: () => void): void;
    };
    send(message: ClientMessage): void;
  };
  stage: {
    wants(): { cards: number[]; seats: number[]; peeked: number[] };
    locate(what: { card: number } | { seat: number } | { peeked: number }): { x: number; y: number } | null;
  };
};

/** What the phones' pages keep for this test. */
declare const phone: { lines: WebSocket[]; films: HTMLMediaElement[] };

/** Nothing in here takes so long, not even on a slow computer that has got hot. */
const STUCK = 180_000;
/** An address reserved for examples, which leads back to this computer. Browsers trust `localhost` with more than they trust a phone's page. */
const WIFI = '192.0.2.1';

const started = Date.now();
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
    page.setDefaultTimeout(45_000); // six pages that load at once keep a busy computer waiting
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

  playing = (): Promise<boolean> => this.page.evaluate(() => lastdeal.game.view.value.contest !== null);

  /** Waits until so many milliseconds after the start of the minigame. That is the same moment for everyone, and this page has hurried far ahead of it. */
  async momentAt(ms: number): Promise<void> {
    await this.page.waitForFunction((t) => (lastdeal.game.view.value.contest?.elapsed(performance.now()) ?? -Infinity) >= t, ms, { timeout: STUCK, polling: 'raf' });
  }

  score = (): Promise<number> =>
    this.page.evaluate(() => {
      const { contest, room } = lastdeal.game.view.value;
      return contest!.scores[room!.you!]!;
    });

  /** What the board looked like after so many beats, as this page has it. */
  boardAfter = (beat: number): Promise<string> => this.page.evaluate((n) => JSON.stringify((lastdeal.game.view.value.contest as Scramble).arena.at(n)), beat);

  /** How often they have turned on the board so far. */
  turns = (): Promise<number> =>
    this.page.evaluate(() => {
      const { contest, room } = lastdeal.game.view.value;
      const { arena } = contest as Scramble;
      const beats = Math.floor((contest!.elapsed(performance.now()) * 6) / 1000);
      const ways = Array.from({ length: beats + 1 }, (_, n) => arena.at(n).sliders[room!.you!]!.dir);
      return ways.filter((way, n) => n > 0 && way !== ways[n - 1]).length;
    });

  /** A real finger on the glass, so that the browser has its say about what that means. */
  async swipe(dx: number, dy: number): Promise<void> {
    const line = await this.page.context().newCDPSession(this.page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...way: number[]): Promise<unknown> =>
      line.send('Input.dispatchTouchEvent', { type, touchPoints: way.map((part) => ({ x: 420 + dx * part, y: 200 + dy * part })) });
    await touch('touchStart', 0);
    for (const part of [0.25, 0.5, 0.75, 1]) await touch('touchMove', part);
    await touch('touchEnd');
    await line.detach();
  }

  /** From here on somebody who knows the way steers with this player's keys or finger. */
  async steer(): Promise<void> {
    await this.page.evaluate(async ([from, touch]) => {
      const { pilotFor } = (await import(`${from}/pilot.ts`)) as typeof import('../../src/engine/minigames/pilot.ts');
      const { PLAYS } = (await import(`${from}/arena.ts`)) as typeof import('../../src/engine/minigames/arena.ts');
      const { view } = lastdeal.game;
      const contest = view.value.contest as Race | Scramble;
      const you = view.value.room!.you!;
      const key = (type: 'keydown' | 'keyup', code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
      const finger = (type: 'pointerdown' | 'pointermove' | 'pointerup', x = 0, y = 0): boolean => window.dispatchEvent(new PointerEvent(type, { pointerId: 9, clientX: 400 + x, clientY: 200 + y }));
      let look: () => void;
      if ('course' in contest) {
        const { run } = contest.racers[you]!;
        const pilot = pilotFor(contest.course);
        look = () => {
          if (!pilot(run)) return;
          if (touch) finger('pointerdown'), finger('pointerup');
          else key('keydown', 'ArrowUp'), key('keyup', 'ArrowUp');
        };
      } else {
        const keys: Record<Dir, string> = { up: 'ArrowUp', right: 'KeyD', down: 'KeyS', left: 'ArrowLeft' };
        const ways: Record<Dir, [number, number]> = { up: [0, -30], right: [30, 0], down: [0, 30], left: [-30, 0] };
        const { bot } = PLAYS[contest.game.game];
        let beat = 0;
        look = () => {
          const now = Math.floor((contest.elapsed(performance.now()) * 6) / 1000);
          if (now === beat || now >= contest.arena.beats) return;
          beat = now;
          const way = bot(you, you, Array.from({ length: now + 1 }, (_, n) => contest.arena.at(n)) as never);
          if (!way) return;
          if (touch) finger('pointerdown'), finger('pointermove', ...ways[way]), finger('pointerup');
          else key('keydown', keys[way]), key('keyup', keys[way]);
        };
      }
      requestAnimationFrame(function frame() {
        if (contest.elapsed(performance.now()) >= 0) look();
        if (view.value.contest === contest) requestAnimationFrame(frame);
      });
      // The results are up for a blink only, because this page plays everything so fast.
      view.subscribe(() => {
        if (view.value.showing === 'minigameEnded') Object.assign(window, { ended: view.value.contest!.scores });
      });
    }, ['/src/engine/minigames', this.touch] as const);
  }

  /** How well everyone did on this screen, what the server says about it, and the points after that. */
  async ending(): Promise<{ seen: number[]; told: number[]; points: number[] }> {
    await this.page.waitForFunction(() => 'ended' in window && !lastdeal.game.view.value.busy, null, { timeout: 60_000 });
    return this.page.evaluate(() => {
      const { log, table } = lastdeal.game.view.value;
      const line = log.map((l) => l.text).findLast((text) => / (m|lô|vàng), /.test(text))!;
      return {
        seen: (window as unknown as { ended: number[] }).ended,
        told: [...line.matchAll(/(\d+) (m|lô|vàng)/g)].map((m) => Number(m[1])),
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
      const { cards, seats, peeked } = stage.wants();
      return {
        over: false,
        buttons: (panel?.buttons ?? []).filter((b) => b.blocked === undefined).map((b) => b.id),
        targets: [...cards.map((card) => stage.locate({ card })), ...seats.map((seat) => stage.locate({ seat })), ...peeked.map((i) => stage.locate({ peeked: i }))],
      };
    });
    if (now.over) return false;
    const { buttons } = now;
    const targets = now.targets.filter((t) => t !== null);
    if (buttons.length > 0) await this.picture(buttons.join('+'));

    const choices = buttons.filter((id) => id !== 'cancel');
    // Tags go onto hands before anybody is sure. Everything else that may be left alone sometimes is.
    const tag = choices.filter((id) => /^(plus|minus)-/.test(id));
    const enough = choices.includes('pass') && Math.random() < 0.15;
    if (targets.length > 0 && !enough && !choices.includes('confirm')) {
      const at = targets[Math.floor(Math.random() * targets.length)]!;
      await (this.touch ? this.page.touchscreen.tap(at.x, at.y) : this.page.mouse.click(at.x, at.y));
    } else if (choices.length > 0) {
      // Mostly at random, but leaning towards whatever ends the turn, or matches would drag on.
      const eager = ['confirm', 'rewind', 'battle', ...(Math.random() < 0.5 ? ['stand'] : [])];
      const wanted = (tag.length > 0 && Math.random() < 0.6 ? tag[Math.floor(Math.random() * tag.length)] : undefined) ?? eager.find((id) => choices.includes(id)) ?? choices[Math.floor(Math.random() * choices.length)]!;
      // The clock may run out just as we press, which is fine. The next step looks again.
      await this.page.locator(`[data-id="${wanted}"]`).click({ timeout: 700 }).catch(() => {});
    }
    await this.page.waitForTimeout(30);
    return true;
  }

  async play(until: () => Promise<boolean> = async () => false): Promise<void> {
    const end = Date.now() + STUCK;
    while (await this.step()) {
      if (await until()) return;
      assert(Date.now() < end, `${this.name} is stuck`);
    }
  }
}

const say = (text: string): void => console.log(`✓ ${String(Math.round((Date.now() - started) / 1000)).padStart(3)} s  ${text}`);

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

  await dung.press('chat');
  await binh.press('chat');
  await binh.page.locator('[data-id="say"]').fill('chào cả nhà');
  await binh.page.locator('[data-id="say"]').press('Enter');
  await dung.page.locator('[data-id="chat-panel"]', { hasText: 'chào cả nhà' }).waitFor();
  await chi.page.locator('[data-id="unread"]', { hasText: '1' }).waitFor();
  await binh.press('chat');
  await dung.press('chat');
  say('Bình writes a line, Dũng reads it on the phone, and Chi sees that there is one');

  await an.press('invite');
  await an.press('trait-salty');
  const prompt = await an.page.locator('[data-id="mcp-prompt"]').textContent();
  for (const part of [code, `${url}/r/${code}`, 'salty']) assert(prompt!.includes(part), `the invitation for an AI does not say ${part}: ${prompt}`);
  await an.page.locator('.dialog .close').click();
  say('An gets a sentence that invites an AI');

  await an.press('time-more');
  for (const p of everyone) await p.page.locator('[data-id="ask-time"]', { hasText: '90 giây' }).waitFor();
  assert.equal(await binh.page.locator('[data-id="time-more"]').count(), 0, 'only the leader may change the waiting time');
  say('An gives everyone more time to answer');

  await an.withoutMinigames();
  await an.press('start');
  const chiIsAsked = (): Promise<boolean> => chi.page.evaluate(() => { const { panel } = lastdeal.game.view.value; return panel !== null && panel.screen === undefined; });
  // The others go on until Chi has stopped. A question that Chi has answered meanwhile would leave nobody to play the next turn.
  let waits = false;
  await Promise.all(everyone.map((p) => p.play(async () => (p === chi ? (waits = await chiIsAsked()) : waits))));
  await chi.press('chat');
  const before = await chi.page.evaluate(() => JSON.stringify(lastdeal.game.view.value.panel));
  await chi.page.locator('[data-id="say"]').pressSequentially('12 srd l');
  assert.equal(await chi.page.evaluate(() => JSON.stringify(lastdeal.game.view.value.panel)), before, 'writing in the chat pressed a button of the game');
  await chi.press('chat');
  say('Chi writes in the middle of a question, and no letter plays a card');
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

  await dung.press('star-4');
  await dung.page.locator('[data-id="opinion"]').fill('Bài đẹp quá');
  await dung.press('send-feedback');
  await an.page.locator('[data-id="feedback"]', { hasText: 'Bài đẹp quá' }).waitFor();
  await dung.page.locator('[data-id="send-feedback"]').waitFor({ state: 'detached' }); // one match, one opinion. An can hear of it first
  say('Dũng says what the game was like, and An reads it');

  await an.press('again');
  for (const p of everyone) await p.page.waitForFunction(() => lastdeal.game.view.value.table?.round === 1);
  say('and it starts again');

  await dung.press('menu');
  await dung.page.locator('.dialog [data-id="leave"]').click();
  await dung.page.locator('[data-id="create"]').waitFor();
  await an.page.waitForFunction(() => lastdeal.game.view.value.room?.seats.filter((s) => !s.online).length === 1);
  say('leaving goes back to the menu, and the others see it');

  for (const p of everyone) assert.deepEqual(p.problems, [], `${p.name}'s console`);
  await Promise.all(everyone.map((p) => p.close()));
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
async function minigame(game: MinigameId, ...troubles: ('page' | 'line')[]): Promise<void> {
  const TROUBLE = 3_000; // after so many milliseconds
  const PLAY = troubles.includes('page') ? 24_000 : 12_000; // a slow computer takes a while to load a page again
  const onBoard = !isRace({ game });
  const lan = await new Player('Lan').open('/');
  await lan.press('create');
  await lan.introduce();
  const code = (await lan.page.locator('[data-id="room-code"]').textContent())!;
  const huy = await new Player('Huy', true).open(`/r/${code}`);
  await huy.introduce();
  await lan.page.locator('.chairs b', { hasText: 'Huy' }).waitFor();
  const both = [lan, huy];

  await lan.press('rig');
  await lan.page.locator('[data-id="rig"]', { hasText: 'TỰ CHỌN' }).waitFor();
  assert.equal(await huy.page.locator('[data-id="rig"]').count(), 0, 'only the leader may stack the deck');
  await lan.page.evaluate(([deal, playMs]) => lastdeal.game.send({ t: 'rig', rig: { deal, playMs } }), [game, PLAY] as const);
  await lan.press('start');
  // Lan has the first turn, unless the host was dealt a blackjack. Then it is the next round.
  const end = Date.now() + STUCK;
  const skill = lan.page.locator('[data-id="skill"]:not([aria-disabled="true"])');
  while (!(await lan.playing())) {
    assert(Date.now() < end, 'Lan never gets to start a minigame');
    if (await skill.count()) await skill.click({ timeout: 700 }).then(() => lan.press('confirm')).catch(() => {});
    // Lan wants nothing else from this match, and must not stand by chance. But in a later round somebody may want a card first.
    else if ((await lan.page.locator('.console .btn').count()) && !(await lan.page.locator('[data-id="hit"]').count())) await lan.step();
    else await huy.step();
  }

  await lan.momentAt(-2500);
  assert.equal(await lan.page.locator('.hud').count(), 0, 'the table’s buttons are in the way');
  if (onBoard) {
    // Each starts in a corner at the bottom. The countdown is there to choose a way.
    await Promise.all([lan.page.keyboard.press('KeyD'), huy.swipe(0, -60)]);
    const ways = await Promise.all(both.map((p) => p.page.evaluate(() => (lastdeal.game.view.value.contest as Scramble).heading)));
    assert.deepEqual(ways, ['right', 'up'], 'a key or a finger does not turn a cube');
  }
  await Promise.all(both.map((p) => p.momentAt(100)));
  if (!onBoard) await Promise.all([lan.page.keyboard.press('Space'), huy.page.touchscreen.tap(400, 200)]);
  await Promise.all(both.map((p) => p.steer()));
  await huy.momentAt(TROUBLE);
  assert(onBoard ? (await huy.turns()) > 1 : (await huy.score()) > 5, 'Huy’s finger does nothing');
  for (const trouble of troubles) {
    const before = await huy.score();
    if (trouble === 'page') {
      await huy.page.reload();
      await huy.page.waitForFunction(() => 'lastdeal' in window && lastdeal.game.view.value.contest);
      await huy.steer();
    } else {
      await huy.page.evaluate(() => {
        Object.assign(window, { cube: lastdeal.game.view.value.contest });
        for (const line of phone.lines.splice(0)) line.close();
      });
      await lan.page.waitForFunction(() => lastdeal.game.view.value.room!.seats.some((s) => !s.online));
      await lan.page.waitForFunction(() => lastdeal.game.view.value.room!.seats.every((s) => s.online));
      assert(await huy.page.evaluate(() => (window as unknown as { cube: Contest }).cube === lastdeal.game.view.value.contest), 'Huy has to start over because of the line');
    }
    await huy.page.waitForTimeout(200);
    if (onBoard) {
      const [hers, theirs] = await Promise.all(both.map((p) => p.boardAfter((TROUBLE / 1000) * 6)));
      assert.equal(theirs, hers, `Huy’s board is another one after the trouble with the ${trouble}`);
    } else {
      const after = await huy.score();
      assert(after >= before - (trouble === 'page' ? 6 : 0), `Huy had ${before} m, and ${after} m after the trouble with the ${trouble}`);
    }
  }
  await Promise.all([lan.picture(`minigame-${game}`), huy.picture(`minigame-${game}-phone`)]);

  const ends = await Promise.all(both.map((p) => p.ending()));
  assert.deepEqual(ends[0], ends[1], 'Lan and Huy do not see the same');
  assert.deepEqual(ends[0]!.seen, ends[0]!.told, 'what they saw is not what the server counted');
  await lan.page.locator('.hud').waitFor();
  for (const p of both) assert.deepEqual(p.problems, [], `${p.name}’s console`);
  await Promise.all(both.map((p) => p.close()));
  say(`${game}: ${ends[0]!.told.join(', ')} on both screens, with keys, a finger and trouble with the ${troubles.join(' and the ')} in between`);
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
  const end = Date.now() + STUCK;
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
  await em.page.locator('.coach', { hasText: 'Bạn đang chơi Last Deal' }).waitFor();
  await em.press('leave');
  await em.page.locator('[data-id="create"]').waitFor();
  assert.equal(new URL(em.page.url()).pathname, '/');

  // Google sends people straight to these addresses.
  for (const [path, title] of [['/privacy', 'QUYỀN RIÊNG TƯ'], ['/terms', 'ĐIỀU KHOẢN']] as const) {
    await em.page.locator(`a[href="${path}"]`).click();
    await em.page.locator('.dialog h2', { hasText: title }).waitFor();
    await em.page.reload();
    await em.page.locator('.dialog h2', { hasText: title }).waitFor();
    await em.page.locator('.close').click();
    await em.page.locator('[data-id="create"]').waitFor();
  }
  assert.deepEqual(em.problems, [], 'Em’s console');
  await em.close();
  say('the tutorial, by tapping, from the menu and back to it, with a look at another tab in between');
}

const STORIES = {
  match: fourPeople,
  bots: onePersonAndBots,
  tutorial,
  chayNo: () => minigame('chayNo', 'page'),
  lachLuat: () => minigame('lachLuat', 'line'),
  sotDat: () => minigame('sotDat', 'page', 'line'),
  cuopNgoi: () => minigame('cuopNgoi', 'line'),
} satisfies Record<MinigameId, () => Promise<void>> & Record<string, () => Promise<void>>;
type Story = keyof typeof STORIES;

/** One after the other, and only those somebody asked for. */
async function tell(...stories: Story[]): Promise<void> {
  const wanted = process.argv.slice(2);
  for (const story of stories) if (wanted.length === 0 || wanted.includes(story)) await STORIES[story]();
}

try {
  const unknown = process.argv.slice(2).filter((name) => !(name in STORIES));
  assert.deepEqual(unknown, [], `there are only these stories: ${Object.keys(STORIES).join(', ')}`);
  // Minigames go by the real clock, so the computer has to keep up. Six pages at a time are what a laptop can draw.
  await Promise.all([tell('match', 'sotDat'), tell('tutorial', 'chayNo', 'lachLuat', 'cuopNgoi'), tell('bots')]);
  say('nothing in anyone’s console');
} catch (e) {
  console.error(log().slice(-1500));
  for (const [i, context] of browser.contexts().entries()) {
    const page = context.pages()[0];
    const state = page?.evaluate(() => {
      const { contest, room, table, showing, busy, panel, log } = lastdeal.game.view.value;
      const elapsed = contest && Math.round(contest.elapsed(performance.now()));
      return { you: room?.you, online: room?.seats.map((s) => s.online), round: table?.round, turn: table?.turn, showing, busy, buttons: panel?.buttons.map((b) => b.id), minigame: contest && { ...contest.game, elapsed }, last: log.at(-1)?.text };
    });
    console.error(`page ${i}:`, await state?.then(JSON.stringify, String));
    if (shots) await page?.screenshot({ path: `${shots}/failed-${i}.png` });
  }
  throw e;
} finally {
  await browser.close();
  stop();
}
