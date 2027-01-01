/**
 * Four real browsers' worth of traffic against the real server: cookies, sockets,
 * the Durable Object, its storage and the database. Run with `npm run test:e2e`.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { applyEvent, botAnswer, type ArenaGame, type ArenaId, type EventOf, type MinigameId, type Seat, type Table, type TableAnswer, type TableEvent } from '../../src/engine/index.ts';
import { finalScores } from '../../src/engine/minigames/arena.ts';
import type { Turn } from '../../src/engine/minigames/grid.ts';
import { reach, type Runner } from '../../src/engine/minigames/runner.ts';
import { MCP_PATH } from '../../src/protocol/agents.ts';
import { CLOSE, type ChatLine, type ClientMessage, type RoomView, type ServerMessage, type Waiting } from '../../src/protocol/messages.ts';
import { NETWORK_GRACE } from '../../src/protocol/pacing.ts';
import { GUESSES, readKey } from '../../src/server/agent/key.ts';
import { seal } from '../../src/server/session.ts';
import { startServer } from './server.ts';

const sql = (command: string): Record<string, unknown>[] =>
  JSON.parse(
    execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'lastdeal', '--local', '--json', '--command', command], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }),
  )[0].results;

const secret = /^SESSION_SECRET=(.+)$/m.exec(readFileSync('.dev.vars', 'utf8'))![1]!;
const run = Date.now().toString(36);

// Two Google accounts, as they would look after signing in.
const accounts = ['An', 'Bình'].map((name, i) => ({ id: `u_test_${run}_${i}`, name, portrait: 'hero-1', guest: false }));
sql(
  accounts
    .map((a) => `INSERT INTO users VALUES ('${a.id}', '${a.id}', '${a.name}', '${a.portrait}', 1, 1)`)
    .join(';'),
);

const { url, stop, log } = await startServer(5199);

class Player {
  room!: RoomView;
  table!: Table;
  waiting: Waiting = { asks: [], clocks: [], autoPass: false };
  closed: number | null = null;
  received = 0;
  syncs = 0;
  chat: ChatLine[] = [];
  events: TableEvent[] = [];
  /** Other people's cubes in a race, and every turn on a board. */
  runs: { seat: Seat; run: Runner }[] = [];
  turns: { seat: Seat; turn: Turn }[] = [];
  #lastAnswer = 0;
  #ws!: WebSocket;
  readonly name: string;
  readonly cookie: string;

  constructor(name: string, cookie: string) {
    this.name = name;
    this.cookie = cookie;
  }

  async connect(code: string): Promise<this> {
    // Node's WebSocket takes headers, which browsers fill in by themselves.
    const init = { headers: { cookie: this.cookie, origin: url } } as unknown as string[];
    this.closed = null;
    const ws = new WebSocket(`${url.replace('http', 'ws')}/api/rooms/${code}/ws`, init);
    this.#ws = ws;
    ws.addEventListener('message', ({ data }) => {
      if (data === 'pong') return;
      this.received += (data as string).length;
      this.#take(JSON.parse(data as string) as ServerMessage);
    });
    ws.addEventListener('close', (e) => {
      if (ws === this.#ws) this.closed ??= e.code;
    });
    await until(() => ws.readyState === WebSocket.OPEN || this.closed !== null, `${this.name} connects`);
    return this;
  }

  #take(m: ServerMessage): void {
    if (m.t === 'bye') this.closed = m.code;
    if (m.t === 'room') this.room = m.room;
    if (m.t === 'chat') this.chat.push(...m.lines);
    if (m.t === 'run') this.runs.push({ seat: m.seat, run: m.run });
    if (m.t === 'turn') this.turns.push({ seat: m.seat, turn: m.turn });
    if (m.t === 'sync') [this.table, this.waiting, this.syncs] = [m.table, m.waiting, this.syncs + 1];
    if (m.t === 'events') {
      for (const e of m.events) applyEvent(this.table, e);
      this.events.push(...m.events);
      this.waiting = m.waiting;
    }
  }

  send(message: ClientMessage | string): void {
    this.#ws.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  /** Answers at once, but never so fast that the server takes it for a flood. */
  act(): boolean {
    const [ask] = this.waiting.asks;
    if (!ask || Date.now() - this.#lastAnswer < 60) return false;
    this.#lastAnswer = Date.now();
    this.waiting = { ...this.waiting, asks: [] };
    this.send({ t: 'answer', ask: ask.id, answer: botAnswer(ask, this.table, Math.random) as TableAnswer });
    return true;
  }

  disconnect(): void {
    this.#ws.close();
  }
}

/** An AI without any intelligence: it reads what the tools tell it, and picks any move on the list. */
class Agent {
  key = '';
  calls = 0;
  moves = 0;
  said = false;
  /** Everything it was told, one text per call. */
  told: string[] = [];
  /** The size of every picture it has got. */
  seen: number[] = [];
  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  async use(tool: string, args: Record<string, unknown> = {}): Promise<string> {
    this.calls++;
    const reply = await fetch(url + MCP_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' },
      body: JSON.stringify({ jsonrpc: '2.0', id: this.calls, method: 'tools/call', params: { name: tool, arguments: { ...(this.key && { key: this.key }), ...args } } }),
    });
    const body = await reply.text();
    const { result, error } = JSON.parse(/^data: (.+)$/m.exec(body)?.[1] ?? body) as { result?: { content: { text?: string; mimeType?: string; data?: string }[] }; error?: unknown };
    assert.ok(result, `${tool} failed: ${JSON.stringify(error)}`);
    // It is faster than any real AI, so in a long match it gets some of its answers late.
    const text = result.content.map((c) => c.text ?? '').join('\n').replace(/NOTE: You are calling far too often.*/, '');
    this.seen.push(...result.content.filter((c) => c.mimeType === 'image/jpeg').map((c) => atob(c.data!).length));
    this.told.push(text);
    return text;
  }

  async join(room: string | undefined, language: string): Promise<string> {
    const text = await this.use('join', { room, name: this.name, model: 'Test robot', personality: ['dumb', 'playful'], language });
    this.key = /YOUR KEY: (\S+)/.exec(text)?.[1] ?? '';
    return text;
  }

  /** Until the match is over. */
  async play(): Promise<void> {
    let heard = await this.use('wait');
    while (!heard.includes('THE MATCH IS OVER')) {
      const hushed = heard.includes('NOTE: Your line was not sent');
      assert.ok(hushed || !heard.includes('NOTE:'), heard);
      const question = /^QUESTION (\d+), (\d+) seconds left/m.exec(heard);
      const moves = [...heard.slice(question?.index).matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1])); // not all of them in a row
      if (!question) heard = await this.use('wait');
      else {
        assert.ok(moves.length > 0 && Number(question[2]) >= 20, heard);
        this.moves++;
        const say = !this.said && heard.includes('You can talk: add `say`') ? `đỡ này ${run}` : undefined;
        heard = await this.use('play', { question: Number(question[1]), move: moves[Math.floor(Math.random() * moves.length)], say });
        if (say && !this.told.at(-1)!.includes('Your line was not sent')) this.said = true;
      }
    }
  }
}

async function until(done: () => boolean, what: string, ms = 10_000): Promise<void> {
  const end = Date.now() + ms;
  while (!done()) {
    if (Date.now() > end) throw new Error(`timed out waiting until ${what}\n${log().slice(-2000)}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> =>
  fetch(url + path, { method: 'POST', body: JSON.stringify(body), headers: { origin: url, ...headers } });

async function guest(name: string): Promise<Player> {
  const reply = await post('/api/me', { name, portrait: 'hero-2' });
  assert.equal(reply.status, 200);
  return new Player(name, reply.headers.get('set-cookie')!.split(';')[0]!);
}

async function nameOf(cookie: string): Promise<string | null> {
  const reply = await fetch(`${url}/api/me`, { headers: { cookie } });
  return ((await reply.json()) as { me: { name: string } | null }).me?.name ?? null;
}

const step = (text: string): void => console.log(`  ok  ${text}`);

try {
  // ---- identity
  assert.equal((await post('/api/me', { name: '   ', portrait: 'x' })).status, 400);
  assert.equal((await post('/api/me', { name: '<script>', portrait: 'x' })).status, 400);
  assert.equal((await post('/api/me', { name: 'Tên này dài quá trời luôn', portrait: 'x' })).status, 400);
  assert.equal((await post('/api/me', { name: 'An', portrait: 'x' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/rooms', {})).status, 401);
  const chi = await guest('Chị Đẹp');
  const dung = await guest('Dũng Sĩ');
  const forged = chi.cookie.slice(0, -4) + 'AAAA';
  assert.equal(await nameOf(forged), null);
  assert.equal(await nameOf(chi.cookie), 'Chị Đẹp');
  step('guests get a signed cookie; bad names, forged cookies and other origins are refused');

  const [an, binh] = await Promise.all(
    accounts.map(async (a) => new Player(a.name, `ld_session=${await seal(secret, 'ld_session', a, 3600)}`)),
  ) as [Player, Player];

  // ---- rooms
  assert.equal((await post('/api/rooms', { askTime: 99 }, { cookie: an.cookie })).status, 400);
  const { code } = (await (await post('/api/rooms', { askTime: 2 }, { cookie: an.cookie })).json()) as { code: string };
  assert.match(code, /^[A-Z]{5}$/);
  const lost = await new Player('lost', chi.cookie).connect('AAAAA');
  await until(() => lost.closed !== null, 'a room that does not exist turns us away');
  assert.equal(lost.closed, CLOSE.noRoom);
  const stranger = await new Player('stranger', '').connect(code);
  await until(() => stranger.closed !== null, 'a browser without a session is told so');
  assert.equal(stranger.closed, CLOSE.signedOut);
  const players = [an, binh, chi, dung];
  for (const p of players) await p.connect(code);
  await until(() => players.every((p) => p.room?.seats.every((s) => s.kind === 'human')), 'all four are seated');
  assert.deepEqual(players.map((p) => p.room.you), [0, 1, 2, 3]);
  assert.deepEqual(an.room.seats.map((s) => s.name), ['An', 'Bình', 'Chị Đẹp', 'Dũng Sĩ']);
  step(`room ${code} seats four people, Vietnamese names intact`);

  assert.deepEqual(players.map((p) => p.room.askTime), [2, 2, 2, 2]);
  an.send({ t: 'options', askTime: 1 });
  await until(() => players.every((p) => p.room.askTime === 1), 'everyone hears about the new waiting time');
  binh.send({ t: 'options', askTime: 3 });
  binh.send({ t: 'chat', text: 'hehe' }); // messages are handled in order, so the wish before it has been dealt with
  await until(() => players.every((p) => p.chat.at(-1)?.name === 'Bình'), 'everyone hears Bình laugh');
  assert.deepEqual(players.map((p) => p.room.askTime), [1, 1, 1, 1]);
  step('the waiting time is set by whoever opened the room, and nobody else');

  an.send({ t: 'rig', rig: { deal: 'never' } }); // minigames take as long as they take, so they have a room of their own, below
  binh.send({ t: 'start' });
  dung.send('not json');
  dung.send('x'.repeat(5000));
  an.send({ t: 'start' });
  await until(() => players.every((p) => p.table?.round >= 1), 'the match starts'); // a host dealt a blackjack ends round 1 at once

  dung.syncs = 0;
  for (let i = 0; i < 200; i++) dung.send({ t: 'sync' });
  await wait(2100); // the flood can run over into a second clock second, and Dũng is not heard before that one is over
  assert.ok(dung.syncs > 0 && dung.syncs <= 40, `200 messages at once got ${dung.syncs} replies`); // 20 in each clock second
  step('a flood of messages is cut off');

  // ---- play, with one player reconnecting and one opening a second tab
  const second = new Player('second tab', chi.cookie);
  let answers = 0;
  let dropped = false;
  const started = Date.now();
  while (an.room.playing) {
    await until(() => !an.room.playing || players.some((p) => p.waiting.asks.length > 0), 'someone is asked');
    for (const p of players) if (p.act()) answers++;
    await wait(3);
    if (answers >= 4 && !dropped) {
      dropped = true;
      dung.disconnect();
      await until(() => an.room.seats[3]!.online === false, 'the others see Dũng drop');
      await dung.connect(code);
      await until(() => an.room.seats[3]!.online === true, 'Dũng is back');
    }
    if (answers >= 8 && players[2] === chi) {
      await second.connect(code);
      await until(() => chi.closed !== null, 'the first tab is told to stop', 3000);
      assert.equal(chi.closed, CLOSE.elsewhere);
      players[2] = second;
    }
  }
  const took = Date.now() - started;
  assert.ok(dropped && second.room, 'the match was long enough for both');
  step(`a full match: ${an.table.round} rounds, ${answers} answers in ${(took / 1000).toFixed(1)} s, reconnect and second tab included`);

  await until(() => players.every((p) => p.table.winner !== null && !p.room.playing), 'everyone sees the end');
  for (const p of players) {
    assert.deepEqual(p.table.seats.map((s) => s.points), an.table.seats.map((s) => s.points));
    assert.equal(p.table.winner, an.table.winner);
    assert.equal(p.room.results!.length, 4);
  }
  step('all four agree on the score and the winner');

  // ---- the database
  await wait(300);
  const stats = (await (await fetch(`${url}/api/me/stats`, { headers: { cookie: an.cookie } })).json()) as {
    stats: { matches: number; points: number; wins: number };
    history: { rivals: string; points: number }[];
  };
  assert.equal(stats.stats.matches, 1);
  assert.equal(stats.stats.points, an.table.seats[0]!.points);
  assert.equal(stats.stats.wins, Number(an.table.winner === 0));
  assert.equal(stats.history[0]!.rivals.split(', ').sort().join(), 'Bình,Chị Đẹp,Dũng Sĩ');
  const board = (await (await fetch(`${url}/api/leaderboard`)).json()) as { rows: { name: string }[] };
  assert.ok(board.rows.some((r) => r.name === 'An'));
  step('results reach the database: totals, history and leaderboard');
  console.log(`      bytes received by one player over the match: ${an.received}`);

  // ---- the minigames, each in a room of two people and two bots, with somebody watching
  await Promise.all([playRace(), playOnBoard('sotDat', ['Lan', 'Huy', 'Vy']), playOnBoard('cuopNgoi', ['Tí', 'Sửu', 'Dần']), playWithAgents(), keepWaiting(), guessKeys()]);

  // ---- leaving
  second.send({ t: 'leave' });
  await until(() => second.closed === CLOSE.left && an.room.seats[2]!.kind === 'empty', 'the seat is freed');
  step('leaving frees the seat');
} finally {
  stop();
  sql(
    `DELETE FROM feedback WHERE text LIKE '%${run}%'; DELETE FROM matches WHERE id IN (SELECT match_id FROM match_players WHERE user_id LIKE 'u_test_%'); DELETE FROM users WHERE id LIKE 'u_test_%'`,
  );
}

/** A room in which the leader has just started this minigame. `from` is when it begins, on this computer's clock. */
async function arcade(names: [string, string, string], deal: MinigameId, playMs: number): Promise<{ people: [Player, Player, Player]; code: string; from: number }> {
  const people = (await Promise.all(names.map(guest))) as [Player, Player, Player];
  const [host, other, viewer] = people;
  const { code } = (await (await post('/api/rooms', {}, { cookie: host.cookie })).json()) as { code: string };
  for (const p of [host, other]) await p.connect(code);
  host.send({ t: 'rig', rig: { deal, playMs } });
  host.send({ t: 'start' });
  await until(() => host.table?.round >= 1 && other.table?.round >= 1, 'the match starts');
  await viewer.connect(code);
  await until(() => viewer.table !== undefined, `${viewer.name} sees the table`);
  const inviting = (): boolean => host.waiting.asks[0]?.kind === 'action' && 'choices' in host.waiting.asks[0].skill;
  while (!host.table.minigame) {
    const [ask] = host.waiting.asks;
    if (inviting()) host.send({ t: 'answer', ask: ask!.id, answer: { do: 'skill', choice: { kind: 'mode', mode: deal } } });
    if (inviting()) host.waiting = { ...host.waiting, asks: [] };
    host.act();
    other.act();
    await wait(5);
  }
  await until(() => [host, other].every((p) => p.waiting.asks[0]?.kind === 'game'), 'both are asked to play');
  return { people, code, from: Date.now() + host.waiting.clocks[0]!.endsIn - NETWORK_GRACE - playMs };
}

async function ending(people: readonly Player[]): Promise<EventOf<'minigameEnded'>> {
  await until(() => people.every((p) => p.events.some((e) => e.t === 'minigameEnded')), 'everyone hears how it went');
  const [first, ...others] = people.map((p) => p.events.find((e) => e.t === 'minigameEnded')!);
  for (const same of others) assert.deepEqual(same, first);
  for (const p of people) {
    assert.equal(p.table.minigame, null);
    p.disconnect();
  }
  return first!;
}

async function playRace(): Promise<void> {
  const { people, from } = await arcade(['Mai', 'Nam', 'Em'], 'lachLuat', 1500);
  const [mai, nam, em] = people;
  const cube = (tick: number, best: number): Runner => ({ tick, x: best, y: 3, vy: 0, grounded: false, down: 0, hang: 0, early: 0, flag: 0, best, crashes: 0, steered: true });
  const tell = (p: Player, run: Runner): void => p.send({ t: 'run', ask: p.waiting.asks[0]!.id, run });
  await wait(from + 600 - Date.now());
  tell(mai, cube(30, 3));
  tell(mai, cube(36, 40)); // nobody is that fast
  await until(() => nam.runs.length > 0 && em.runs.length > 0, 'the others see where Mai is');
  await wait(from + 1500 - Date.now());
  tell(nam, cube(90, 9));
  tell(mai, cube(90, 7));
  const { scores, rewards } = await ending(people);
  for (const p of [nam, em]) assert.deepEqual(p.runs.filter((r) => r.seat === 0).map((r) => r.run.best), [3, 7]);
  assert.deepEqual(mai.runs.map((r) => r.seat), [1]);
  assert.deepEqual(scores.slice(0, 2), [7, 9]);
  assert.ok(scores.every((s) => s <= reach('lachLuat', 90)));
  step(`a race: ${scores.join(', ')} metres are worth ${rewards.join(', ')} points`);
}

async function playOnBoard(id: ArenaId, names: [string, string, string]): Promise<void> {
  const { people, code, from } = await arcade(names, id, 4000);
  const [lan, huy, vy] = people;
  const game = { ...lan.table.minigame } as ArenaGame;
  const turn = (p: Player, beat: number, dir: Turn['dir']): void => p.send({ t: 'turn', ask: p.waiting.asks[0]!.id, turn: { beat, dir } });
  const heard = (p: Player, count: number): Promise<void> => until(() => p.turns.length === count, `${p.name} hears of ${count} turns`);
  turn(lan, 0, 'right'); // already during the countdown
  await wait(from + 1000 - Date.now());
  turn(huy, 7, 'up');
  await Promise.all(people.map((p) => heard(p, 2)));
  huy.disconnect();
  await until(() => !lan.room.seats[1]!.online, 'Huy is gone');
  turn(lan, 1, 'up'); // from a second ago, so it counts from when nobody has seen anything else yet
  await Promise.all([lan, vy].map((p) => heard(p, 3)));
  const { syncs } = huy;
  await huy.connect(code);
  await until(() => huy.syncs > syncs, 'Huy is back');
  const told = [0, 1, 2, 3].map((seat) => lan.turns.filter((t) => t.seat === seat).map((t) => t.turn));
  assert.deepEqual(huy.waiting.clocks.map((c) => c.turns ?? []), told);
  assert.ok(told[0]![1]!.beat > 1 && told[0]![1]!.beat < 12, `a late turn counts from beat ${told[0]![1]!.beat} on`);
  const { scores, rewards } = await ending(people);
  assert.deepEqual(scores, finalScores(game, [false, false, true, true], told));
  step(`${id}: ${scores.join(', ')}, as every page works it out, is worth ${rewards.join(', ')} points`);
}

async function playWithAgents(): Promise<void> {
  const people = await Promise.all(['Hà', 'Sơn'].map(guest));
  const [ha, son] = people as [Player, Player];
  const [lot, gem, late] = ['Cờ Lốt', 'Gem', 'Trễ'].map((name) => new Agent(name)) as [Agent, Agent, Agent];
  const welcome = await lot.join(undefined, 'vi');
  const code = /\/r\/([A-Z]{5})/.exec(welcome)![1]!;
  assert.match(welcome, /You lead this room/);
  for (const p of people) await p.connect(code);
  assert.match(await gem.join(`${url}/r/${code}`, 'both'), /Hà starts the match/);
  assert.match(await late.join(code, 'en'), /full/);
  assert.match(await late.join('XXXXX', 'en'), /no such room/);
  await until(() => ha.room.seats.every((s) => s.kind !== 'empty'), 'all four are seated');
  assert.deepEqual(ha.room.seats.map((s) => s.kind), ['ai', 'human', 'human', 'ai']);
  assert.equal(ha.room.leader, 1);

  assert.match(await lot.use('look', { skill: 'an tu' }), /Án Tử/);
  assert.match(await lot.use('look', { skill: 'poker' }), /no such skill/);
  assert.ok(lot.seen.length === 1 && lot.seen[0]! > 20_000, `it should have seen one picture: ${lot.seen}`);
  const waiting = lot.use('wait');
  await wait(300);
  ha.send({ t: 'chat', text: 'co lot ơi, chơi không?' });
  assert.match(await waiting, /Hà \(person\) says: "co lot ơi, chơi không\?"/);
  const saying = lot.use('say', { text: 'x'.repeat(500) }); // goes on waiting, until it is asked something
  await until(() => ha.chat.some((line) => line.name === 'Cờ Lốt' && line.text.length === 200 && line.ai === 'vi'), 'everyone reads what it says');

  // What the Worker tells a room about an AI cannot come from a browser, or nobody would look at what is in it.
  const smuggled = { id: readKey(lot.key)!.id, from: '', call: { say: 'smuggled', hold: false } };
  const sneak = new WebSocket(`${url.replace('http', 'ws')}/api/rooms/${code}/ws`, { headers: { cookie: ha.cookie, origin: url, 'x-lastdeal-agent': encodeURIComponent(JSON.stringify(smuggled)) } } as unknown as string[]);
  await new Promise((done) => sneak.addEventListener('message', done, { once: true })); // it is just another tab of Hà's
  await ha.connect(code);
  await wait(300); // she gets the whole chat again
  assert.ok(ha.chat.length > 0 && !ha.chat.some((line) => line.text === 'smuggled'), 'a browser can speak for an AI');

  ha.send({ t: 'rig', rig: { deal: 'never' } });
  // Nobody here waits for animations, and a false question lasts until the browsers have caught up. Without a draft there is no Quyết Đấu.
  ha.send({ t: 'options', shuffleSkills: false });
  const started = Date.now();
  ha.send({ t: 'start' });
  assert.match(await saying, /QUESTION/);
  let over = false;
  const agents = Promise.all([lot.play(), gem.play()]).then(() => (over = true));
  while (!over && (ha.room.playing || Date.now() - started < 1000)) {
    ha.act();
    son.act();
    await Promise.race([wait(5), agents]);
  }
  await agents;
  assert.equal(ha.room.seats[0]!.online, true);
  await until(() => ha.chat.some((line) => line.text === `đỡ này ${run}`), 'everyone has read what it said in between');
  const all = [lot, gem].flatMap((a) => a.told).join('\n');
  assert.ok(!/undefined|null|NaN|\[object/.test(all), 'something is missing in what the AIs are told');
  assert.match(all, /No talking this time\.|\[can talk\]/);

  assert.match(await gem.use('feedback', { rating: 4, text: `needs more cats ${run}` }), /Thank you/);
  assert.match(await gem.use('feedback', { rating: 1, text: 'again' }), /No feedback is wanted/);
  ha.send({ t: 'feedback', rating: 5, text: `vui ${run}` });
  await until(() => son.room.feedback.length === 2, 'everyone reads both');
  await wait(300);
  const saved = sql(`SELECT name, ai, rating, context FROM feedback WHERE text LIKE '%${run}%' ORDER BY rating`);
  assert.deepEqual(saved.map((r) => [r.name, r.rating]), [['Gem', 4], ['Hà', 5]]);
  assert.deepEqual(JSON.parse(saved[0]!.ai as string), { model: 'Test robot', traits: ['dumb', 'playful'], language: 'both' });
  assert.match(await gem.use('leave'), /left the table/);
  assert.match(await gem.use('wait'), /not in this room any more/);
  for (const p of people) p.disconnect();
  if (process.env.TELL) for (const text of lot.told) console.log(`\n---------\n${text}`);
  step(`two AIs play a match with two people: ${lot.moves + gem.moves} moves in ${lot.calls + gem.calls} calls, ${((Date.now() - started) / 1000).toFixed(1)} s, and say what they think`);
}

/** An AI app gives up after a minute, so before that the AI hears why nothing has happened. */
async function keepWaiting(): Promise<void> {
  const tam = await guest('Tám');
  const { code } = (await (await post('/api/rooms', {}, { cookie: tam.cookie })).json()) as { code: string };
  await tam.connect(code);
  const agent = new Agent('Kiên');
  await agent.join(code, 'vi');
  tam.send({ t: 'options', askTime: 2 });
  tam.send({ t: 'start' });
  const question = /^QUESTION (\d+)/m.exec(await agent.use('wait'))![1];
  const from = Date.now();
  const heard = await agent.use('play', { question: Number(question), move: 1 }); // Tám does not choose a skill
  assert.match(heard, /^NEXT: wait\. That is done, and nothing needs you right now\. The table is waiting for Tám\.$/);
  assert.ok(Date.now() - from > 40_000 && Date.now() - from < 55_000, `it took ${Date.now() - from} ms`);
  tam.disconnect();
  step('an AI that has waited for too long hears whom the table is waiting for');
}

/** A key is short, so that an AI can remember it. Trying them all out must not work. */
async function guessKeys(): Promise<void> {
  const agent = new Agent('Đoán Mò');
  await agent.join(undefined, 'vi');
  const { key } = agent;
  assert.match(key, /^[A-Z]{5}-doanmo-0-[A-Z]{4}$/);
  const judge = (): Promise<string> => agent.use('feedback', { rating: 5, text: 'x' }); // answers at once
  for (const same of [key, key.toLowerCase(), key.replace('-0-', '-3-')]) {
    agent.key = same;
    assert.match(await judge(), /No feedback is wanted/);
  }
  const wrong = [...'ABCDEFGHKLMNPQRSTUVXY'].flatMap((a) => ['A', 'B', 'C'].map((b) => key.slice(0, -4) + 'XX' + a + b)).filter((other) => other !== key);
  let heard = 0;
  for (agent.key = wrong[0]!; /Nobody in this room has that key/.test(await judge()); agent.key = wrong[heard]!) heard++;
  assert.ok(heard >= GUESSES && heard < 2 * GUESSES, `${heard} guesses were heard`); // more than that only if the 5 minutes were over in between
  agent.key = key;
  assert.match(await judge(), /Too many wrong keys/);
  step(`an AI gets a key like ${key}, and after ${GUESSES} wrong ones nobody listens any more`);
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
