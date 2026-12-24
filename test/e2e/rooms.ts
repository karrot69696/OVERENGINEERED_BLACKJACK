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
import { CLOSE, type ClientMessage, type RoomView, type ServerMessage, type Waiting } from '../../src/protocol/messages.ts';
import { NETWORK_GRACE } from '../../src/protocol/pacing.ts';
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
  emotes = 0;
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
    if (m.t === 'emote') this.emotes++;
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
  binh.send({ t: 'emote', id: 'hehe' }); // messages are handled in order, so the wish before it has been dealt with
  await until(() => players.every((p) => p.emotes === 1), 'everyone sees Bình laugh');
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
  await Promise.all([playRace(), playOnBoard('sotDat', ['Lan', 'Huy', 'Vy']), playOnBoard('cuopNgoi', ['Tí', 'Sửu', 'Dần'])]);

  // ---- leaving
  second.send({ t: 'leave' });
  await until(() => second.closed === CLOSE.left && an.room.seats[2]!.kind === 'empty', 'the seat is freed');
  step('leaving frees the seat');
} finally {
  stop();
  sql(
    `DELETE FROM matches WHERE id IN (SELECT match_id FROM match_players WHERE user_id LIKE 'u_test_%'); DELETE FROM users WHERE id LIKE 'u_test_%'`,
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
    if (inviting()) host.send({ t: 'answer', ask: ask!.id, answer: { do: 'skill', choice: { kind: 'seats', seats: [1, 2, 3] } } });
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

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
