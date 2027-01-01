import type { HistoryRow, LeaderboardRow, Me, Stats } from '../../protocol/api.ts';
import type { NewRoom } from '../../protocol/messages.ts';
import { Store } from '../store.ts';

export const session = new Store<{ me: Me | null; google: boolean; ready: boolean }>({ me: null, google: false, ready: false });

async function call<T>(path: string, body?: unknown): Promise<T> {
  const reply = await fetch(path, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) });
  if (reply.status === 401) forgetMe();
  if (!reply.ok) throw new Error(((await reply.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${reply.status}`);
  return reply.json() as Promise<T>;
}

/** The server does not know this browser any more, for instance after its cookies were cleared. */
export const forgetMe = (): void => session.set({ ...session.value, me: null });

export async function loadSession(): Promise<void> {
  const { me, google } = await call<{ me: Me | null; google: boolean }>('/api/me');
  session.set({ me, google, ready: true });
}

export async function saveProfile(name: string, portrait: string): Promise<void> {
  const { me } = await call<{ me: Me }>('/api/me', { name, portrait });
  session.set({ ...session.value, me });
}

export async function signOut(): Promise<void> {
  await call('/api/auth/logout', {});
  forgetMe();
}

export const createRoom = async ({ askTime, winPoints }: NewRoom): Promise<string> => (await call<{ code: string }>('/api/rooms', { askTime, winPoints })).code;
export const loadBoard = async (): Promise<LeaderboardRow[]> => (await call<{ rows: LeaderboardRow[] }>('/api/leaderboard')).rows;
export const loadStats = (): Promise<{ stats: Stats | null; history: HistoryRow[] }> => call('/api/me/stats');

/** Google refuses to sign people in inside these apps' built-in browsers. */
export const inAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|MicroMessenger|TikTok|BytedanceWebview/i.test(navigator.userAgent);

export const googleUrl = (): string => `/api/auth/google?back=${encodeURIComponent(location.pathname)}`;
