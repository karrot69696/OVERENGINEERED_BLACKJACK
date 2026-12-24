/** A room with its clock and its browsers, without Cloudflare or a network. */
import { applyEvent, botAnswer, Match, viewOf, type Seat, type Table, type TableAnswer } from '../src/engine/index.ts';
import { reach, stepsIn, type Runner } from '../src/engine/minigames/runner.ts';
import { parseClientMessage, type ClientMessage, type RoomView, type ServerMessage, type Waiting } from '../src/protocol/messages.ts';
import { durationOf, NETWORK_GRACE } from '../src/protocol/pacing.ts';
import { newRoomState, RoomCore, type MatchReport, type RoomPorts, type RoomState } from '../src/server/room-core.ts';
import { dice } from './simulate.ts';

/** A browser reduced to what matters: it knows only what it was sent. */
export class Client {
  room!: RoomView;
  table: Table | null = null;
  waiting: Waiting = { asks: [], clocks: [], autoPass: false };
  closed: number | null = null;
  animation = 0;
  log: string[] = [];
  /** Everything that came over the line, word for word. */
  raw: string[] = [];
  /** Other people's cubes in a minigame, as often as they were heard of. */
  runs: { seat: Seat; run: Runner }[] = [];

  take(m: ServerMessage): void {
    this.raw.push(JSON.stringify(m));
    if (m.t === 'room') this.room = m.room;
    if (m.t === 'run') this.runs.push({ seat: m.seat, run: m.run });
    if (m.t === 'sync') [this.table, this.waiting] = [structuredClone(m.table), m.waiting];
    if (m.t === 'events') {
      for (const e of m.events) {
        applyEvent(this.table!, structuredClone(e));
        this.log.push(e.t);
      }
      this.animation = m.events.reduce((sum, e) => sum + durationOf(e), 0);
      this.waiting = m.waiting;
    }
  }
}

export class World {
  now = 1_000_000;
  clients = new Map<string, Client>();
  reports: MatchReport[] = [];
  random: () => number;
  core: RoomCore;
  sleepy: boolean;
  #ports: RoomPorts;

  constructor(seed: number, { sleepy = true, testing = true } = {}) {
    this.random = dice(seed);
    this.sleepy = sleepy;
    this.#ports = {
      send: (id, m) => this.clients.get(id)!.take(JSON.parse(JSON.stringify(m))),
      close: (id, code) => (this.clients.get(id)!.closed = code),
      finished: (r) => this.reports.push(r),
      random: this.random,
      key: () => Array.from({ length: 8 }, () => Math.floor(this.random() * 2 ** 32)),
      newId: () => 'match',
      testing,
    };
    this.core = new RoomCore(newRoomState('ABCDE', this.now), this.#ports);
  }

  /** Every call may be the last before the room is evicted, so rebuild it from JSON each time. */
  #after(): void {
    const wake = this.core.nextWake();
    if (wake !== null && wake <= this.now) throw new Error('the alarm would fire forever');
    if (this.sleepy) this.core = new RoomCore(JSON.parse(JSON.stringify(this.core.save())) as RoomState, this.#ports);
  }

  join(id: string, guest = false): Client {
    const client = this.clients.get(id) ?? new Client();
    client.closed = null;
    this.clients.set(id, client);
    this.core.join({ id, name: id, portrait: 'hero-1', guest }, this.now);
    this.#after();
    return client;
  }

  /** Puts a match with known cards on the table, in place of the one that is being played. */
  deal(match: Match): void {
    const state = structuredClone(this.core.save());
    Object.assign(state, { busyUntil: this.now, deadlines: {}, decoys: {} });
    state.match!.save = structuredClone(match.save());
    this.core = new RoomCore(state, this.#ports);
    for (const id of this.clients.keys()) this.tell(id, { t: 'sync' });
    this.core.tick(this.now);
    this.#after();
  }

  drop(id: string): void {
    this.core.drop(id, this.now);
    this.#after();
  }

  tell(id: string, message: ClientMessage): boolean {
    const changed = this.core.receive(id, parseClientMessage(JSON.stringify(message))!, this.now);
    this.#after();
    return changed;
  }

  wait(ms: number): void {
    const end = this.now + ms;
    for (let wake = this.core.nextWake(); wake !== null && wake <= end; wake = this.core.nextWake()) {
      this.now = Math.max(this.now, wake);
      if (this.core.expired(this.now)) break;
      this.core.tick(this.now);
      this.#after();
    }
    this.now = end;
  }

  /** The match with everything in it, as only the server has it. */
  truthful(): Match {
    return Match.restore(structuredClone(this.core.save().match!.save));
  }

  /** The table as the server says this viewer should see it. */
  truth(viewer: number): Table {
    return viewOf(this.truthful().state, viewer);
  }

  /** Someone answers their first open question the way the bot would, from what their browser knows. */
  answer(id: string, answer?: TableAnswer): boolean {
    const client = this.clients.get(id)!;
    const ask = client.waiting.asks[0];
    if (!ask) return false;
    return this.tell(id, { t: 'answer', ask: ask.id, answer: answer ?? (botAnswer(ask, client.table!, this.random) as TableAnswer) });
  }

  /** When the minigame that is going on starts and ends. */
  get race(): { from: number; to: number } {
    const to = Math.min(...Object.values(this.core.state.deadlines)) - NETWORK_GRACE;
    return { from: to - this.core.state.match!.save.base.rules.minigameMs, to };
  }

  /** What somebody's browser reports of their cube, as if it had run `share` of the way that is possible by now. */
  report(id: string, share = 1, change: Partial<Runner> = {}): boolean {
    const { asks } = this.clients.get(id)!.waiting;
    const { minigame } = this.clients.get(id)!.table!;
    const tick = Math.min(stepsIn(minigame!.playMs), stepsIn(this.now - this.race.from));
    const best = Math.floor(reach(minigame!.game, tick) * share);
    const run: Runner = { tick, x: best, y: 0, vy: 0, grounded: true, down: 0, hang: 0, early: 0, flag: 0, best, crashes: 0, steered: true, ...change };
    return this.tell(id, { t: 'run', ask: asks[0]!.id, run });
  }

  /** Everyone plays until the match ends or `until` says stop. */
  play(ids: string[], until: () => boolean = () => false): void {
    for (let i = 0; i < 5000; i++) {
      if (!this.core.state.match || until()) return;
      const waiting = ids.filter((id) => this.clients.get(id)!.waiting.asks.length > 0);
      if (waiting.length === 0) throw new Error('nobody is being asked anything');
      if (this.clients.get(waiting[0]!)!.table!.minigame) {
        this.now = this.race.to;
        for (const id of waiting) this.report(id, this.random());
        continue;
      }
      this.now += 1500;
      if (!this.answer(waiting[Math.floor(this.random() * waiting.length)]!)) throw new Error('answer refused');
    }
    throw new Error('match never ended');
  }
}
