/** A room with its clock and its browsers, without Cloudflare or a network. */
import { applyEvent, botAnswer, isRace, Match, viewOf, type Seat, type Table, type TableAnswer } from '../src/engine/index.ts';
import { beatsIn, DIRS, LATE_MS, type Dir, type Turn } from '../src/engine/minigames/grid.ts';
import { reach, stepsIn, type Runner } from '../src/engine/minigames/runner.ts';
import type { AgentCard } from '../src/protocol/agents.ts';
import { CODE_ALPHABET, parseClientMessage, type ChatLine, type ClientMessage, type RoomView, type ServerMessage, type Waiting } from '../src/protocol/messages.ts';
import { durationOf, NETWORK_GRACE } from '../src/protocol/pacing.ts';
import { readKey } from '../src/server/agent/key.ts';
import { newRoomState, RoomCore, type AgentCall, type Briefing, type FeedbackReport, type MatchReport, type RoomPorts, type RoomState, type Snag } from '../src/server/room-core.ts';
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
  /** Other people's cubes in a race, as often as they were heard of. */
  runs: { seat: Seat; run: Runner }[] = [];
  /** Every turn on a board. */
  turns: { seat: Seat; turn: Turn }[] = [];
  chat: ChatLine[] = [];

  take(m: ServerMessage): void {
    this.raw.push(JSON.stringify(m));
    if (m.t === 'room') this.room = m.room;
    if (m.t === 'chat') this.chat.push(...m.lines.filter((line) => this.chat.every((known) => known.id !== line.id)));
    if (m.t === 'run') this.runs.push({ seat: m.seat, run: m.run });
    if (m.t === 'turn') this.turns.push({ seat: m.seat, turn: m.turn });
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

/** An AI reduced to what matters: whether it holds the line, and the last thing it heard. */
export class Agent {
  holding = false;
  /** Everything it heard, the last one at the end. */
  heard: Briefing[] = [];
  snag: Snag | null = null;
  gone = false;
  readonly key: string;
  readonly id: string;

  constructor(key: string) {
    this.key = key;
    this.id = readKey(key)!.id;
  }

  get last(): Briefing {
    return this.heard.at(-1)!;
  }
}

export class World {
  now = 1_000_000;
  clients = new Map<string, Client>();
  agents = new Map<string, Agent>();
  reports: MatchReport[] = [];
  feedback: FeedbackReport[] = [];
  random: () => number;
  /** Secret, in a real room. */
  letters = (): string => `KEY${CODE_ALPHABET[this.agents.size]}`;
  core: RoomCore;
  sleepy: boolean;
  #ports: RoomPorts;

  constructor(seed: number, { sleepy = true, testing = true } = {}) {
    this.random = dice(seed);
    this.sleepy = sleepy;
    this.#ports = {
      send: (id, m) => this.clients.get(id)!.take(JSON.parse(JSON.stringify(m))),
      close: (id, code) => {
        const agent = this.agents.get(id);
        if (agent) [agent.holding, agent.gone] = [false, true];
        else this.clients.get(id)!.closed = code;
      },
      finished: (r) => void ('rating' in r ? this.feedback.push(r) : this.reports.push(r)),
      holding: (id) => this.agents.get(id)!.holding,
      brief: (id, briefing) => {
        const agent = this.agents.get(id)!;
        agent.holding = false;
        agent.heard.push(JSON.parse(JSON.stringify(briefing)) as Briefing);
      },
      random: this.random,
      key: () => Array.from({ length: 8 }, () => Math.floor(this.random() * 2 ** 32)),
      letters: () => this.letters(),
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
    this.core.join({ id, name: id, portrait: 'dark-blue', guest }, this.now);
    this.#after();
    return client;
  }

  /** An AI comes in, or is told why not. */
  admit(name: string, card: Partial<AgentCard> = {}): Agent | string {
    const admitted = this.core.admit({ name, ai: { model: 'Test', traits: ['salty'], language: 'vi', ...card } }, this.now);
    this.#after();
    if (typeof admitted === 'string') return admitted;
    const agent = new Agent(admitted.key);
    this.agents.set(agent.id, agent);
    agent.heard.push(JSON.parse(JSON.stringify(admitted.briefing)) as Briefing);
    return agent;
  }

  /** An AI calls, and stays on the line if there is nothing to say. Returns whether anything had to be saved. */
  call(agent: Agent, call: Partial<AgentCall> = {}): boolean {
    const reply = this.core.call(agent.id, { hold: true, ...call }, this.now);
    if (!reply) agent.gone = true;
    else {
      agent.snag = reply.snag;
      if (reply.briefing) agent.heard.push(JSON.parse(JSON.stringify(reply.briefing)) as Briefing);
      else agent.holding = call.hold ?? !call.leave;
    }
    this.#after();
    return reply?.changed ?? false;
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

  tell(id: string, message: ClientMessage): boolean | 'soon' {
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
  answer(id: string, answer?: TableAnswer): boolean | 'soon' {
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
  report(id: string, share = 1, change: Partial<Runner> = {}): boolean | 'soon' {
    const { asks } = this.clients.get(id)!.waiting;
    const minigame = this.clients.get(id)!.table!.minigame!;
    const tick = Math.min(stepsIn(minigame.playMs), stepsIn(this.now - this.race.from));
    const best = isRace(minigame) ? Math.floor(reach(minigame.game, tick) * share) : 1;
    const run: Runner = { tick, x: best, y: 0, vy: 0, grounded: true, down: 0, hang: 0, early: 0, flag: 0, best, crashes: 0, steered: true, ...change };
    return this.tell(id, { t: 'run', ask: asks[0]!.id, run });
  }

  /** Somebody turns on the board, in the next beat or in this one. */
  turn(id: string, dir: Dir, beat = Math.ceil(beatsIn(this.now - this.race.from))): boolean | 'soon' {
    return this.tell(id, { t: 'turn', ask: this.clients.get(id)!.waiting.asks[0]!.id, turn: { beat, dir } });
  }

  /** Everyone plays until the match ends or `until` says stop. */
  play(ids: string[], until: () => boolean = () => false): void {
    for (let i = 0; i < 5000; i++) {
      if (!this.core.state.match || until()) return;
      const waiting = ids.filter((id) => this.clients.get(id)!.waiting.asks.length > 0);
      if (waiting.length === 0) throw new Error('nobody is being asked anything');
      const { minigame } = this.clients.get(waiting[0]!)!.table!;
      if (minigame && isRace(minigame)) {
        this.now = this.race.to;
        for (const id of waiting) this.report(id, this.random());
        continue;
      }
      if (minigame) {
        this.now = this.race.from + Math.floor(minigame.playMs * this.random());
        for (const id of waiting) this.turn(id, DIRS[Math.floor(this.random() * 4)]!);
        this.wait(this.race.to + LATE_MS - this.now);
        continue;
      }
      this.now += 1500;
      if (!this.answer(waiting[Math.floor(this.random() * waiting.length)]!)) throw new Error('answer refused');
    }
    throw new Error('match never ended');
  }
}
