/** The way to a room, for browsers and for AIs. */
import { CODE_ALPHABET, CODE_LENGTH, type NewRoom } from '../protocol/messages.ts';
import type { Env } from './env.ts';

/** Rooms live in Asia, close to the players. */
export const roomStub = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code), { locationHint: 'apac-se' });

export const randomLetters = (count: number): string =>
  Array.from(crypto.getRandomValues(new Uint32Array(count)), (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('');

/** Opens a room nobody has yet. null in the odd case that every code it tried is taken. */
export async function openRoom(env: Env, wish: NewRoom): Promise<string | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomLetters(CODE_LENGTH);
    if (await roomStub(env, code).create(code, wish)) return code;
  }
  return null;
}
