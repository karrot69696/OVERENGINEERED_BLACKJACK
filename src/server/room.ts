/** The Durable Object: one per room. Sockets, storage and the alarm clock around RoomCore. */
import { DurableObject } from 'cloudflare:workers';
import type { AgentCard } from '../protocol/agents.ts';
import { CLOSE, parseClientMessage, type NewRoom, type ServerMessage } from '../protocol/messages.ts';
import { Guesses, KEY_LETTERS } from './agent/key.ts';
import { randomLetters } from './doors.ts';
import type { Env } from './env.ts';
import { Outbox } from './outbox.ts';
import { newRoomState, RoomCore, type AgentCall, type Briefing, type Person, type RoomPorts, type RoomState, type Snag } from './room-core.ts';
import { saveFeedback, saveMatch } from './stats.ts';

export const PERSON_HEADER = 'x-lastdeal-person';
/** What an AI wants, and who it is. A request that opens a line cannot have a body. */
export const AGENT_HEADER = 'x-lastdeal-agent';
export interface AgentRequest {
  id: string;
  /** Its address on the internet. Only remembered for a few minutes, and only after a wrong key. */
  from: string;
  call: AgentCall;
}
/** What it hears: at once, or over the line it is holding. */
export type AgentReply =
  | {
      briefing: Briefing | null;
      snag: Snag | null;
      /** It calls far too often, and should wait for this. */
      slow?: boolean;
      /** When nothing has happened for too long: whom the table is waiting for. */
      awaited?: string[];
    }
  | { gone: true }
  /** Too many wrong keys came from there. */
  | { barred: true };
/** Marks the line of an AI. Unlike a browser's it only stays until there is something to say. */
const AGENT_LINE = 'agent';
/** Calls an AI can make in this time. One that plays along needs about ten a minute. */
const CALLS = 150;
const CALLS_IN = 5 * 60_000;
/** Messages one connection may send per second before the rest are ignored. */
const MAX_PER_SECOND = 20;
/** What happens inside a minigame comes too often to write all of it down. This much of it, in milliseconds, may be lost in a crash. */
const WRITE_DOWN = 5_000;

function tell(ws: WebSocket, message: ServerMessage): void {
  try {
    ws.send(JSON.stringify(message));
  } catch {
    // The line just broke. Its close event will mark them away.
  }
}

function dismiss(ws: WebSocket, code: number): void {
  tell(ws, { t: 'bye', code });
  ws.close(code);
}

/** Browsers hide the status of a refused socket, so accept it and close it again with the reason. */
export function refuse(code: number): Response {
  const { 0: client, 1: server } = new WebSocketPair();
  server.accept();
  dismiss(server, code);
  return new Response(null, { status: 101, webSocket: client });
}

export class Room extends DurableObject<Env> {
  #core: RoomCore | null = null;
  readonly #outbox: Outbox;
  #alarmAt: number | null = null;
  #soon: number | null = null;
  #traffic = new WeakMap<WebSocket, { second: number; count: number }>();
  #calls = new Map<string, { since: number; count: number }>();
  readonly #guesses = new Guesses();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.#outbox = new Outbox(ctx.storage.kv, (report) => ('rating' in report ? saveFeedback(env.DB, report) : saveMatch(env.DB, report)));
    const state = ctx.storage.kv.get<RoomState>('room');
    if (!state) return;
    this.#core = this.#open(state);
    const connected = new Set(this.#lines().flatMap((ws) => ctx.getTags(ws)));
    this.#core.reconcile(connected, Date.now());
  }

  /** False when the code is taken. */
  create(code: string, wish: NewRoom): boolean {
    if (this.#core) return false;
    this.#core = this.#open(newRoomState(code, Date.now(), wish));
    this.#store();
    return true;
  }

  /**
   * An AI wants to play here. During a deploy the Worker can be newer than the room. Until 2027 this was called `admit` and meant something else, so then
   * it fails, and the AI can try again.
   */
  letIn(person: { name: string; ai: AgentCard }): ReturnType<RoomCore['admit']> | 'noRoom' {
    if (!this.#core) return 'noRoom';
    const admitted = this.#core.admit(person, Date.now());
    if (typeof admitted !== 'string') this.#store();
    return admitted;
  }

  override async fetch(request: Request): Promise<Response> {
    const agent = request.headers.get(AGENT_HEADER);
    if (agent) return this.#answerAgent(JSON.parse(decodeURIComponent(agent)) as AgentRequest);
    if (!this.#core) return refuse(CLOSE.noRoom);
    const person = JSON.parse(decodeURIComponent(request.headers.get(PERSON_HEADER)!)) as Person;
    const { 0: client, 1: server } = new WebSocketPair();
    const older = this.#lines(person.id);
    this.ctx.acceptWebSocket(server, [person.id]);
    for (const ws of older) dismiss(ws, CLOSE.elsewhere);
    this.#core.join(person, Date.now());
    this.#store();
    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * Whoever calls either hears something at once, or gets a line on which it will. The room can sleep in the meantime, so waiting costs nothing.
   */
  #answerAgent({ id, from, call }: AgentRequest): Response {
    const now = Date.now();
    const reply = (it: AgentReply): Response => Response.json(it);
    if (this.#guesses.tooMany(from, now)) return reply({ barred: true });
    const heard = this.#core?.call(id, call, now);
    if (!heard) {
      this.#guesses.add(from, id);
      return reply({ gone: true });
    }
    const slow = this.#calledTooOften(id, now);
    if (heard.changed) this.#store();
    if (heard.briefing || !call.hold) return reply({ briefing: heard.briefing, snag: heard.snag, slow });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [AGENT_LINE, id]);
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): void {
    const [id, agent] = this.ctx.getTags(ws);
    if (id === AGENT_LINE) {
      // It cannot wait any longer. Nothing has changed, so there is nothing to save. If it has just been told something, that was the last word.
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ briefing: null, snag: null, awaited: this.#core?.awaited(agent!) ?? [] } satisfies AgentReply));
      return ws.close(1000);
    }
    const now = Date.now();
    const message = parseClientMessage(data);
    if (!message || !id || !this.#core || this.#tooFast(ws, now)) return;
    const changed = this.#core.receive(id, message, now);
    if (changed === 'soon') this.#soon ??= setTimeout(() => this.#store(), WRITE_DOWN); // the room cannot fall asleep before that
    else if (changed) this.#store();
  }

  override webSocketClose(ws: WebSocket): void {
    this.#gone(ws);
  }

  override webSocketError(ws: WebSocket): void {
    this.#gone(ws);
  }

  override async alarm(): Promise<void> {
    this.#alarmAt = null;
    const now = Date.now();
    if (this.#core && !this.#core.expired(now)) {
      this.#core.tick(now);
      this.#store();
    }
    await this.#sendResults();
    if (this.#core?.expired(Date.now()) && this.#outbox.nextTry === null) {
      this.#core = null;
      await this.ctx.storage.deleteAll();
    }
  }

  #gone(ws: WebSocket): void {
    const [id] = this.ctx.getTags(ws);
    if (id === AGENT_LINE) return; // it will call again
    // A newer tab may have taken over from this one.
    if (!id || !this.#core || this.#lines(id).some((other) => other !== ws)) return;
    this.#core.drop(id, Date.now());
    this.#store();
  }

  #open(state: RoomState): RoomCore {
    /** Says the last thing on the line of an AI. */
    const hangUp = (id: string, reply: AgentReply): void => {
      for (const ws of this.#agentLines(id)) {
        ws.send(JSON.stringify(reply));
        ws.close(1000);
      }
    };
    const ports: RoomPorts = {
      send: (id, message) => this.#lines(id).forEach((ws) => tell(ws, message)),
      close: (id, code) => {
        if (this.#agentLines(id).length > 0) hangUp(id, { gone: true });
        else this.#lines(id).forEach((ws) => dismiss(ws, code));
      },
      holding: (id) => this.#agentLines(id).length > 0,
      brief: (id, briefing) => hangUp(id, { briefing, snag: null }),
      finished: (report) => {
        this.#outbox.add(report);
        this.ctx.waitUntil(this.#sendResults());
      },
      random: Math.random,
      key: () => [...crypto.getRandomValues(new Uint32Array(8))],
      letters: () => randomLetters(KEY_LETTERS),
      newId: () => crypto.randomUUID(),
      testing: import.meta.env.DEV,
    };
    return new RoomCore(state, ports);
  }

  /** Open connections: one person's, or everyone's. The runtime also lists those still closing. */
  #lines(id?: string): WebSocket[] {
    return this.ctx.getWebSockets(id).filter((ws) => ws.readyState === WebSocket.OPEN);
  }

  #agentLines(id: string): WebSocket[] {
    return this.#lines(id).filter((ws) => this.ctx.getTags(ws).includes(AGENT_LINE));
  }

  #calledTooOften(id: string, now: number): boolean {
    const since = now - (now % CALLS_IN);
    const seen = this.#calls.get(id);
    const count = seen?.since === since ? seen.count + 1 : 1;
    this.#calls.set(id, { since, count });
    return count > CALLS;
  }

  #store(): void {
    clearTimeout(this.#soon);
    this.#soon = null;
    if (!this.#core) return;
    this.ctx.storage.kv.put('room', this.#core.save());
    this.#setAlarm();
  }

  async #sendResults(): Promise<void> {
    await this.#outbox.send(Date.now());
    this.#setAlarm();
  }

  /** There is only one alarm, so it rings for whichever comes first: the room or a result to send again. */
  #setAlarm(): void {
    // An expired room only stays for its unsent results.
    const room = this.#core?.expired(Date.now()) ? null : (this.#core?.nextWake() ?? null);
    const times = [room, this.#outbox.nextTry].filter((t) => t !== null);
    const time = times.length > 0 ? Math.min(...times) : null;
    if (time === this.#alarmAt) return;
    this.#alarmAt = time;
    void (time === null ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(time));
  }

  #tooFast(ws: WebSocket, now: number): boolean {
    const second = Math.floor(now / 1000);
    const seen = this.#traffic.get(ws);
    const count = seen?.second === second ? seen.count + 1 : 1;
    this.#traffic.set(ws, { second, count });
    return count > MAX_PER_SECOND;
  }
}
