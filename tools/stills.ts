/**
 * Takes the pictures that AIs get to see with `look`: for every skill one moment of its cutscene, from a real match in a real browser.
 * `npm run stills` for all of them, `npm run stills -- chemDau tienTri` for some. Needs Google Chrome, and no `npm run dev` in this folder.
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';
import { answersTo, applyEvent, botAnswer, SKILL_IDS, type Ask, type Mode, type SkillId, type Table, type TableAnswer, type TableEvent } from '../src/engine/index.ts';
import type { ClientMessage, ServerMessage, Waiting } from '../src/protocol/messages.ts';
import { startServer } from '../test/e2e/server.ts';

/** The event to wait for, and how long after its beginning the picture is best. Without an entry it is the stripe with the girl on it. */
const MOMENTS: Partial<Record<SkillId, [TableEvent['t'], number]>> = {
  chemDau: ['scytheSwung', 2900],
  beLai: ['cardParried', 260],
  latKeo: ['cardTied', 330],
  traHang: ['cardReturned', 1050],
  batBai: ['skillCancelled', 1150],
  liDon: ['cardShot', 740],
  bienHinh: ['fakeAdded', 900],
  tienTri: ['deckPeeked', 2650],
};
const STRIPE: [TableEvent['t'], number] = ['skillUsed', 620];
const AT_ONCE = 3;
const PATIENCE = 200_000;
const FOLDER = 'public/stills';

declare const lastdeal: { game: { view: { value: { showing: TableEvent['t'] | null; table: Table | null }; subscribe(listener: () => void): () => void } } };

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const wanted = process.argv.slice(2).filter((id): id is SkillId => (SKILL_IDS as readonly string[]).includes(id));
const { url, stop } = await startServer(5195);

const post = (path: string, body: unknown, cookie = ''): Promise<Response> => fetch(url + path, { method: 'POST', body: JSON.stringify(body), headers: { origin: url, cookie } });
const signIn = async (name: string): Promise<string> => (await post('/api/me', { name, portrait: 'hero-1' })).headers.get('set-cookie')!.split(';')[0]!;

/** Somebody at the table who uses their skill whenever they can. */
class Actor {
  table!: Table;
  #waiting: Waiting = { asks: [], clocks: [], autoPass: false };
  #from = 0;
  readonly #ws: WebSocket;
  readonly #skill: SkillId | null;

  /** `skill`: the one that this actor is here to show. */
  constructor(code: string, cookie: string, skill: SkillId | null) {
    this.#skill = skill;
    this.#ws = new WebSocket(`${url.replace('http', 'ws')}/api/rooms/${code}/ws`, { headers: { cookie, origin: url } } as unknown as string[]);
    this.#ws.addEventListener('message', ({ data }) => {
      const m = JSON.parse(data as string) as ServerMessage;
      if (m.t === 'sync') this.table = m.table;
      if (m.t === 'events') for (const e of m.events) applyEvent(this.table, e);
      if (!('waiting' in m)) return;
      this.#waiting = m.waiting;
      const [clock] = m.waiting.clocks;
      this.#from = Date.now() + (clock ? clock.endsIn - clock.ms - 1500 : 0) + 400; // once everybody has seen what came before
    });
  }

  get ready(): Promise<void> {
    return new Promise((done) => this.#ws.addEventListener('open', () => done()));
  }

  send(message: ClientMessage): void {
    this.#ws.send(JSON.stringify(message));
  }

  act(): void {
    const [ask] = this.#waiting.asks;
    if (!ask || Date.now() < this.#from) return;
    this.#waiting = { ...this.#waiting, asks: [] };
    this.send({ t: 'answer', ask: ask.id, answer: this.#eager(ask) });
  }

  #eager(ask: Ask): TableAnswer {
    const usual = botAnswer(ask, this.table, Math.random) as TableAnswer;
    if (ask.kind === 'draft' && this.#skill && ask.options.includes(this.#skill)) return { do: 'draft', skill: this.#skill };
    if (ask.kind === 'game' || ask.kind === 'look' || ask.kind === 'draft') return usual;
    const all = answersTo(ask);
    if (this.#skill === 'liDon') return all.find((a) => a.do === 'stand' || (a.do === 'pick' && ask.kind === 'pick')) ?? usual; // on to the battle, where she shoots a card
    if (this.#skill === 'quayXe') {
      const mode = (wanted: Mode) => all.find((a) => 'choice' in a && a.choice.kind === 'mode' && a.choice.mode === wanted);
      return mode('rewind') ?? mode('snapshot') ?? all.find((a) => a.do === 'hit') ?? usual;
    }
    const bold = all.filter((a) => a.do === 'skill' || (a.do === 'pick' && ask.kind === 'react'));
    return bold[Math.floor(Math.random() * bold.length)] ?? usual;
  }

  close(): void {
    this.#ws.close();
  }
}

/** A match in which this skill is on the table, and a browser that watches until its moment comes. */
async function take(browser: Browser, id: SkillId): Promise<boolean> {
  const [event, after] = MOMENTS[id] ?? STRIPE;
  const cookies = await Promise.all(['Mây', 'Gió', 'Nắng'].map(signIn));
  const { code } = (await (await post('/api/rooms', { askTime: 0.5 }, cookies[0])).json()) as { code: string };
  const actors: Actor[] = [];
  for (const cookie of cookies.slice(0, 2)) {
    const actor = new Actor(code, cookie, actors.length === 0 ? id : null);
    await actor.ready;
    actors.push(actor);
  }
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  const [name, value] = cookies[2]!.split('=') as [string, string];
  await context.addCookies([{ name, value, url }]);
  const page = await context.newPage();
  const play = setInterval(() => actors.forEach((a) => a.act()), 100);
  try {
    // Tố Giác needs somebody else to use a skill.
    actors[0]!.send({ t: 'rig', rig: { deal: 'never', gifts: [id, id === 'batBai' ? 'gatGio' : null] } });
    actors[0]!.send({ t: 'start' });
    await wait(400);
    await page.goto(`${url}/r/${code}`);
    await page.waitForFunction(() => 'lastdeal' in window && Boolean(lastdeal.game.view.value.table));
    await page.addStyleTag({ content: '.hud { visibility: hidden }' }); // the picture is about the table
    await page.evaluate(
      (what) => new Promise<void>((seen) => {
        let uses = 0;
        lastdeal.game.view.subscribe(() => {
          const { showing, table } = lastdeal.game.view.value;
          const [actor] = table?.seats ?? [];
          // These two happen to everybody, and only the actor's own count.
          const own = what === 'skillUsed' ? actor!.uses < uses : what !== 'cardReturned' || table!.turn === 0;
          uses = actor?.uses ?? 0;
          if (showing === what && own) seen();
        });
      }),
      event,
      // `evaluate` has no time limit of its own.
    ).then(() => wait(after));
    await page.screenshot({ path: `${FOLDER}/${id}.jpg`, type: 'jpeg', quality: 72 });
    return true;
  } finally {
    clearInterval(play);
    actors.forEach((a) => a.close());
    await context.close();
  }
}

mkdirSync(FOLDER, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=default'] });
const todo = wanted.length > 0 ? wanted : [...SKILL_IDS];
const missing: string[] = [];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let id = todo.shift(); id; id = todo.shift()) {
    const skill = id;
    const done = await Promise.race([take(browser, skill).catch((e: Error) => (console.error(skill, e.message.split('\n')[0]), false)), wait(PATIENCE).then(() => false)]);
    console.log(done ? `✓ ${skill}` : `✗ ${skill}: its moment never came`);
    if (!done) missing.push(skill);
  }
}));
await browser.close();
stop();
process.exit(missing.length > 0 ? 1 : 0);
