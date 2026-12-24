/** The line to a room. Reconnects by itself unless the server said not to. */
import { CLOSE, type ClientMessage, type ServerMessage } from '../../protocol/messages.ts';
import { Store } from '../store.ts';

export type Line = 'connecting' | 'open' | 'lost' | keyof typeof CLOSE;

const PING_EVERY = 25_000;
const PONG_WITHIN = 4_000;
const RETRY = [300, 1000, 2000, 4000, 6000];

export class RoomSocket {
  readonly state = new Store<Line>('connecting');
  #ws: WebSocket | null = null;
  #retries = 0;
  #timers: { ping?: number; pong?: number; retry?: number } = {};
  #done = false;
  readonly #url: string;
  readonly #receive: (message: ServerMessage) => void;

  constructor(code: string, receive: (message: ServerMessage) => void) {
    this.#url = `${location.origin.replace(/^http/, 'ws')}/api/rooms/${code}/ws`;
    this.#receive = receive;
    document.addEventListener('visibilitychange', this.#check);
    window.addEventListener('online', this.#check);
    this.#connect();
  }

  /** Returns false when the line is down. */
  send = (message: ClientMessage): boolean => {
    if (this.#ws?.readyState !== WebSocket.OPEN) return false;
    this.#ws.send(JSON.stringify(message));
    return true;
  };

  close(): void {
    this.#done = true;
    document.removeEventListener('visibilitychange', this.#check);
    window.removeEventListener('online', this.#check);
    for (const t of Object.values(this.#timers)) clearTimeout(t);
    this.#ws?.close();
  }

  #connect(): void {
    clearTimeout(this.#timers.retry);
    const ws = new WebSocket(this.#url);
    this.#ws = ws;
    ws.addEventListener('open', () => {
      if (ws !== this.#ws) return;
      this.#retries = 0;
      this.state.set('open');
      this.#timers.ping = window.setInterval(() => this.#ping(), PING_EVERY);
    });
    ws.addEventListener('message', ({ data }: MessageEvent<string>) => {
      if (ws !== this.#ws) return;
      clearTimeout(this.#timers.pong);
      if (data === 'pong') return;
      const message = JSON.parse(data) as ServerMessage;
      if (message.t === 'bye') this.#lost(message.code);
      else this.#receive(message);
    });
    ws.addEventListener('close', ({ code }) => ws === this.#ws && this.#lost(code));
  }

  #lost(code: number): void {
    this.#ws = null;
    clearInterval(this.#timers.ping);
    clearTimeout(this.#timers.pong);
    if (this.#done) return;
    const reason = (Object.keys(CLOSE) as (keyof typeof CLOSE)[]).find((k) => CLOSE[k] === code);
    if (reason) {
      this.state.set(reason);
      return;
    }
    this.state.set('lost');
    this.#timers.retry = window.setTimeout(() => this.#connect(), RETRY[Math.min(this.#retries++, RETRY.length - 1)]);
  }

  #ping(): void {
    const ws = this.#ws;
    if (ws?.readyState !== WebSocket.OPEN) return;
    ws.send('ping');
    clearTimeout(this.#timers.pong);
    this.#timers.pong = window.setTimeout(() => {
      ws.close();
      if (ws === this.#ws) this.#lost(1006); // a dead line can take minutes to report its own closing
    }, PONG_WITHIN);
  }

  /** Phones drop sockets while asleep, so look as soon as someone is back. */
  #check = (): void => {
    if (document.hidden || this.#done) return;
    if (this.#ws) this.#ping();
    else if (this.state.value === 'lost') this.#connect();
  };
}
