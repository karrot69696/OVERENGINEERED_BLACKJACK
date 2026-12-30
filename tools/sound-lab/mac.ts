/** Sends your sounds to the computer that serves this page. A page opened as a file has nobody to send them to. */
import { render, wav, type Clip } from './audio.ts';

/** A slider or a few quick cuts are one change. */
const CALM = 600;
const AGAIN = 4000;
const HEADERS = { 'X-Sound-Lab': '1' };
export const served = location.protocol.startsWith('http');

/** What still has to be sent. null is a sound that you have removed. */
const waiting = new Map<string, Clip | null>();
let timer = 0;
let busy = false;
let tell: (state: string) => void = () => {};
export const onState = (listener: (state: string) => void): void => void (tell = listener);

export function send(id: string, clip: Clip | null, soon = CALM): void {
  if (!served) return;
  waiting.set(id, clip);
  tell('Sending to the Mac…');
  clearTimeout(timer);
  timer = window.setTimeout(() => void flush(), soon);
}

async function flush(): Promise<void> {
  if (busy) return;
  busy = true;
  const refused: string[] = [];
  try {
    for (const [id, clip] of waiting) {
      const reply = clip
        ? await fetch(`/sounds/${id}`, {
            method: 'PUT',
            headers: { ...HEADERS, 'X-About': encodeURIComponent(JSON.stringify({ from: clip.name, volume: clip.volume, climbs: clip.climbs, music: clip.music, at: clip.at ?? 0 })) },
            body: wav(render(clip, clip.spans), clip.rate),
          })
        : await fetch(`/sounds/${id}`, { method: 'DELETE', headers: HEADERS });
      if (!reply.ok) refused.push(`${id}: ${await reply.text()}`); // it would say the same again, so it is not sent again
      if (waiting.get(id) === clip) waiting.delete(id); // or it has changed again meanwhile
    }
    tell(refused.length > 0 ? `The Mac refused ${refused.join(' ')}` : 'All of them are on the Mac');
  } catch (error) {
    tell(error instanceof TypeError ? 'The Mac does not answer. Trying again…' : `Something went wrong: ${(error as Error).message}. Trying again…`);
    clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), AGAIN);
  }
  busy = false;
  if (waiting.size > 0) {
    clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), AGAIN);
  }
}

/** What this browser has and the Mac does not, or only in an older version. */
export async function catchUp(clips: Record<string, Clip>): Promise<void> {
  if (!served) return;
  const there = await fetch('/sounds', { headers: HEADERS }).then((r) => r.json() as Promise<Record<string, { at: number }>>).catch(() => null);
  for (const [id, clip] of Object.entries(clips)) if (!there?.[id] || there[id].at < (clip.at ?? 0)) if (!waiting.has(id)) send(id, clip, 0);
}
