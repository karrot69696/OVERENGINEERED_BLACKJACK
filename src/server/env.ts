import type { Room } from './room.ts';

export interface Env {
  DB: D1Database;
  ROOMS: DurableObjectNamespace<Room>;
  /** The files of the page. */
  ASSETS: Fetcher;
  /** Signs session cookies. Create it once with `npx wrangler secret put SESSION_SECRET`. */
  SESSION_SECRET: string;
  /** Optional. Without these two, the game simply hides the Google button. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}
