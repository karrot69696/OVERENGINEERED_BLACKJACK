/** The way to a room, for browsers and for AIs. */
import { CODE_ALPHABET, CODE_LENGTH, type AskTime } from '../protocol/messages.ts';
import type { Env } from './env.ts';

/** Rooms live in Asia, close to the players. */
export const roomStub = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code), { locationHint: 'apac-se' });

/** Opens a room nobody has yet. null in the odd case that every code it tried is taken. */
export async function openRoom(env: Env, askTime: AskTime): Promise<string | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const bytes = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
    const code = Array.from(bytes, (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('');
    if (await roomStub(env, code).create(code, askTime)) return code;
  }
  return null;
}
