/**
 * With its key an AI says who it is, in every single call. So that a model can remember it, a key is made of what the model knows anyway: the room, its
 * name and its seat, as in `PYDAL-gemini-2-KXQT`. Only the letters at the end are secret. They are few, so wrong ones are counted.
 */
import type { Seat } from '../../engine/index.ts';
import { CODE_PATTERN, plain } from '../../protocol/messages.ts';

export const KEY_LETTERS = 4;
/** How many different wrong keys a room listens to in this time: from one address, and from all of them. */
export const GUESSES = 30;
export const GUESSES_OF_ALL = 100;
export const GUESSES_IN = 5 * 60_000;

/** No key is nearly as long. A room remembers the wrong ones, so they must not be of any length. */
const LONGEST = 100;

/** Digits do not count, so nobody has to tell the seat from the end of a name like GPT-5. An AI can get another seat between two matches anyway, or have none yet. */
export const agentId = (name: string, letters: string): string => `a_${plain(name).replace(/[^a-z]/g, '') || 'ai'}-${letters}`;

/** The name is written without hyphens, which stand between the parts. */
export const keyOf = (code: string, name: string, seat: Seat | null, letters: string): string =>
  [code, plain(name).replace(/[^a-z0-9]/g, '') || 'ai', ...(seat === null ? [] : [seat]), letters].join('-');

/** Which room and which AI. null if it cannot be a key. It does no harm to write the name as it is at the table, or another seat. */
export function readKey(key: string): { code: string; id: string } | null {
  if (key.length > LONGEST) return null;
  const [code = '', ...rest] = plain(key).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const room = code.toUpperCase();
  const letters = rest.pop() ?? '';
  if (!CODE_PATTERN.test(room)) return null;
  // Keys until January 2027 were the room and this. It can go when no room from back then is open.
  if (rest.length === 0 && /^[0-9a-f]{32}$/.test(letters)) return { code: room, id: `a_${letters}` };
  return /^[a-z]+$/.test(letters) && letters.length === KEY_LETTERS ? { code: room, id: agentId(rest.join(''), letters.toUpperCase()) } : null;
}

/** Where somebody calls from. A home has countless IPv6 addresses, so only the half that they share counts. */
export function addressOf(request: Request): string {
  const address = request.headers.get('cf-connecting-ip') ?? '';
  if (!address.includes(':')) return address;
  const [head = [], tail = []] = address.split('::').map((part) => part.split(':').filter(Boolean));
  const zeros = Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'); // what :: stands for
  return [...head, ...zeros, ...tail].slice(0, 4).join(':');
}

/** Counts the wrong keys in a room. The same one again is no new guess: that is an AI that has not understood that it was sent away. */
export class Guesses {
  #since = 0;
  #wrong = new Map<string, Set<string>>();

  /** Then not even the right key helps whoever calls from there. Otherwise guessing on would still find it. */
  tooMany(address: string, now: number): boolean {
    const since = now - (now % GUESSES_IN);
    if (since !== this.#since) [this.#since, this.#wrong] = [since, new Map()];
    const all = [...this.#wrong.values()].reduce((sum, { size }) => sum + size, 0);
    return (this.#wrong.get(address)?.size ?? 0) >= GUESSES || all >= GUESSES_OF_ALL;
  }

  add(address: string, id: string): void {
    this.#wrong.set(address, (this.#wrong.get(address) ?? new Set()).add(id));
  }
}
