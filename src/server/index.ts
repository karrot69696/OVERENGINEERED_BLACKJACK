/** The Worker: a few JSON routes, and the door into each room. Everything else is static files. */
import * as v from 'valibot';
import { CLOSE, CODE_ALPHABET, CODE_LENGTH, CODE_PATTERN, NewRoom } from '../protocol/messages.ts';
import { googleCallback, googleStart, saveProfile, signOut, whoIs } from './auth.ts';
import type { Env } from './env.ts';
import { PERSON_HEADER, refuse } from './room.ts';
import { historyOf, leaderboard, statsOf } from './stats.ts';

export { Room } from './room.ts';

const fail = (error: string, status: number): Response => Response.json({ error }, { status });

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname, origin } = new URL(request.url);
    if (!env.SESSION_SECRET) return fail('SESSION_SECRET is not set, see README', 500);

    const isSocket = request.headers.get('upgrade') === 'websocket';
    // Cookies are sent along by any site, so changes and sockets must come from our own pages.
    if ((isSocket || request.method !== 'GET') && request.headers.get('origin') !== origin) return fail('badOrigin', 403);

    const route = `${request.method} ${pathname}`;
    switch (route) {
      case 'GET /api/me':
        return Response.json({
          me: await whoIs(request, env),
          google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        });
      case 'POST /api/me':
        return saveProfile(request, env);
      case 'POST /api/auth/logout':
        return signOut(request);
      case 'GET /api/auth/google':
        return googleStart(request, env);
      case 'GET /api/auth/google/callback':
        return googleCallback(request, env);
      case 'GET /api/leaderboard':
        return Response.json({ rows: await leaderboard(env.DB) }, { headers: { 'cache-control': 'public, max-age=30' } });
      case 'GET /api/me/stats': {
        const me = await whoIs(request, env);
        if (!me || me.guest) return Response.json({ stats: null, history: [] });
        const [stats, history] = await Promise.all([statsOf(env.DB, me.id), historyOf(env.DB, me.id)]);
        return Response.json({ stats, history });
      }
      case 'POST /api/rooms':
        return createRoom(request, env);
    }

    const code = /^\/api\/rooms\/([^/]+)\/ws$/.exec(pathname)?.[1];
    if (code && isSocket) {
      const me = await whoIs(request, env);
      if (!me) return refuse(CLOSE.signedOut);
      if (!CODE_PATTERN.test(code)) return refuse(CLOSE.noRoom);
      const headers = new Headers(request.headers);
      const { id, name, portrait, guest } = me;
      headers.set(PERSON_HEADER, encodeURIComponent(JSON.stringify({ id, name, portrait, guest })));
      return roomStub(env, code).fetch(new Request(request, { headers }));
    }
    return fail('notFound', 404);
  },
} satisfies ExportedHandler<Env>;

/** Rooms live in Asia, close to the players. */
const roomStub = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code), { locationHint: 'apac-se' });

async function createRoom(request: Request, env: Env): Promise<Response> {
  if (!(await whoIs(request, env))) return fail('signedOut', 401);
  const wish = v.safeParse(NewRoom, await request.json().catch(() => null));
  if (!wish.success) return fail('badRequest', 400);
  for (let attempt = 0; attempt < 5; attempt++) {
    const bytes = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
    const code = Array.from(bytes, (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('');
    if (await roomStub(env, code).create(code, wish.output.askTime)) return Response.json({ code });
  }
  return fail('busy', 503);
}
