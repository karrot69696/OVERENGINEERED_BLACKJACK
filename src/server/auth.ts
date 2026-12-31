/** Who is playing: a guest with a nickname, or a Google account. */
import * as v from 'valibot';
import { NAME_MAX } from '../protocol/messages.ts';
import { PORTRAIT_IDS } from '../protocol/portraits.ts';
import type { Env } from './env.ts';
import type { Person } from './room-core.ts';
import { cookie, fromBase64Url, readCookie, seal, toBase64Url, unseal } from './session.ts';

const SESSION = 'ld_session';
const OAUTH = 'ld_oauth';
const SESSION_AGE = 180 * 24 * 3600;
const OAUTH_AGE = 600;

/** Letters of any language, digits, spaces and a little punctuation. No control or invisible characters. */
export const cleanName = v.pipe(
  v.string(),
  v.transform((s) => s.normalize('NFC').replace(/\s+/g, ' ').trim()),
  v.regex(/^[\p{L}\p{M}\p{N} ._\-!?]+$/u),
  v.check((s) => [...s].length >= 1 && [...s].length <= NAME_MAX),
);
const Profile = v.object({ name: cleanName, portrait: v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]{1,40}$/)) });

export async function whoIs(request: Request, env: Env): Promise<Person | null> {
  return unseal<Person>(env.SESSION_SECRET, SESSION, readCookie(request, SESSION));
}

async function signIn(request: Request, env: Env, person: Person, response: Response): Promise<Response> {
  const { id, name, portrait, guest } = person;
  const token = await seal(env.SESSION_SECRET, SESSION, { id, name, portrait, guest }, SESSION_AGE);
  response.headers.append('set-cookie', cookie(request, SESSION, token, SESSION_AGE));
  return response;
}

export function signOut(request: Request): Response {
  const response = Response.json({ me: null });
  response.headers.append('set-cookie', cookie(request, SESSION, '', 0));
  return response;
}

/** Sets the name and portrait, creating a guest if nobody is signed in yet. */
export async function saveProfile(request: Request, env: Env): Promise<Response> {
  const input = v.safeParse(Profile, await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: 'badName' }, { status: 400 });
  const current = await whoIs(request, env);
  const person: Person = { ...(current ?? { id: `g_${crypto.randomUUID()}`, guest: true }), ...input.output };
  if (!person.guest) {
    await env.DB.prepare('UPDATE users SET name = ?, portrait = ? WHERE id = ?')
      .bind(person.name, person.portrait, person.id)
      .run();
  }
  const { id, name, portrait, guest } = person;
  return signIn(request, env, person, Response.json({ me: { id, name, portrait, guest } }));
}

// ------------------------------------------------------------------ Google

interface OauthTrip {
  state: string;
  verifier: string;
  back: string;
}

const redirectUri = (request: Request): string => new URL('/api/auth/google/callback', request.url).href;
const randomToken = (): string => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export async function googleStart(request: Request, env: Env): Promise<Response> {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return Response.json({ error: 'noGoogle' }, { status: 404 });
  const back = new URL(request.url).searchParams.get('back') ?? '/';
  const trip: OauthTrip = {
    state: randomToken(),
    verifier: randomToken(),
    back: /^\/(?![/\\])[\w\-/?=&]*$/.test(back) ? back : '/', // only ever return to our own pages
  };
  const challenge = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(trip.verifier));
  const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  target.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(request),
    response_type: 'code',
    scope: 'openid profile',
    state: trip.state,
    code_challenge: toBase64Url(new Uint8Array(challenge)),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  const sealed = await seal(env.SESSION_SECRET, OAUTH, trip, OAUTH_AGE);
  return new Response(null, {
    status: 302,
    headers: { location: target.href, 'set-cookie': cookie(request, OAUTH, sealed, OAUTH_AGE) },
  });
}

export async function googleCallback(request: Request, env: Env): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const trip = await unseal<OauthTrip>(env.SESSION_SECRET, OAUTH, readCookie(request, OAUTH));
  const code = query.get('code');
  const go = (path: string): Response => {
    const headers = new Headers({ location: path });
    headers.append('set-cookie', cookie(request, OAUTH, '', 0));
    return new Response(null, { status: 302, headers });
  };
  if (!trip || !code || query.get('state') !== trip.state) return go('/?login=failed');

  const reply = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(request),
      grant_type: 'authorization_code',
      code_verifier: trip.verifier,
    }),
  });
  if (!reply.ok) {
    console.error('google token exchange failed', reply.status, await reply.text());
    return go('/?login=failed');
  }
  const google = readIdToken((await reply.json<{ id_token: string }>()).id_token, env.GOOGLE_CLIENT_ID!);
  if (!google) return go('/?login=failed');

  const now = Date.now();
  const guest = await whoIs(request, env);
  const user = await env.DB.prepare(
    `INSERT INTO users (id, google_sub, name, portrait, created_at, last_seen_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
     ON CONFLICT (google_sub) DO UPDATE SET last_seen_at = ?5
     RETURNING id, name, portrait`,
  )
    .bind(`u_${crypto.randomUUID()}`, google.sub, guest?.name ?? firstName(google.name), guest?.portrait ?? PORTRAIT_IDS[Math.floor(Math.random() * PORTRAIT_IDS.length)]!, now)
    .first<{ id: string; name: string; portrait: string }>();
  return signIn(request, env, { ...user!, guest: false }, go(trip.back));
}

/**
 * This token came straight from Google over TLS in reply to our own request, so
 * its signature needs no second check (OpenID Connect Core 3.1.3.7, rule 6).
 */
function readIdToken(token: string, clientId: string): { sub: string; name?: string } | null {
  const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(token.split('.')[1]!))) as {
    iss: string;
    aud: string;
    exp: number;
    sub: string;
    name?: string;
  };
  const issuer = claims.iss.replace('https://', '') === 'accounts.google.com';
  return issuer && claims.aud === clientId && claims.exp * 1000 > Date.now() ? claims : null;
}

/** A starting nickname. In Vietnamese the given name comes last. They can change it. */
function firstName(full: string | undefined): string {
  const word = v.safeParse(cleanName, full?.trim().split(/\s+/).at(-1));
  return word.success ? word.output : 'Người chơi';
}
