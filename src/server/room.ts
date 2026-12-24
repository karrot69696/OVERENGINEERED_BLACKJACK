/** The Durable Object: one per room. Sockets, storage and the alarm clock around RoomCore. */
import { DurableObject } from 'cloudflare:workers';
import { CLOSE, parseClientMessage, type AskTime, type ServerMessage } from '../protocol/messages.ts';
import type { Env } from './env.ts';
import { Outbox } from './outbox.ts';
import { newRoomState, RoomCore, type Person, type RoomPorts, type RoomState } from './room-core.ts';
import { saveMatch } from './stats.ts';

export const PERSON_HEADER = 'x-lastdeal-person';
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

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.#outbox = new Outbox(ctx.storage.kv, (report) => saveMatch(env.DB, report));
    const state = ctx.storage.kv.get<RoomState>('room');
    if (!state) return;
    this.#core = this.#open(state);
    const connected = new Set(this.#lines().flatMap((ws) => ctx.getTags(ws)));
    this.#core.reconcile(connected, Date.now());
  }

  /** False when the code is taken. */
  create(code: string, askTime: AskTime): boolean {
    if (this.#core) return false;
    this.#core = this.#open(newRoomState(code, Date.now(), askTime));
    this.#store();
    return true;
  }

  override async fetch(request: Request): Promise<Response> {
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

  override webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): void {
    const [id] = this.ctx.getTags(ws);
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
    // A newer tab may have taken over from this one.
    if (!id || !this.#core || this.#lines(id).some((other) => other !== ws)) return;
    this.#core.drop(id, Date.now());
    this.#store();
  }

  #open(state: RoomState): RoomCore {
    const ports: RoomPorts = {
      send: (id, message) => this.#lines(id).forEach((ws) => tell(ws, message)),
      close: (id, code) => this.#lines(id).forEach((ws) => dismiss(ws, code)),
      finished: (report) => {
        this.#outbox.add(report);
        this.ctx.waitUntil(this.#sendResults());
      },
      random: Math.random,
      key: () => [...crypto.getRandomValues(new Uint32Array(8))],
      newId: () => crypto.randomUUID(),
      testing: import.meta.env.DEV,
    };
    return new RoomCore(state, ports);
  }

  /** Open connections: one person's, or everyone's. The runtime also lists those still closing. */
  #lines(id?: string): WebSocket[] {
    return this.ctx.getWebSockets(id).filter((ws) => ws.readyState === WebSocket.OPEN);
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
