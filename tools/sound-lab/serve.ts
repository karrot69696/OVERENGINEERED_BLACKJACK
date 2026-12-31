/**
 * Offers sound-lab.html to every computer on the same network, and keeps the sounds that are dropped into it there in
 * `sound-lab-sounds`. Anybody on the network can reach this, so it takes nothing but WAV files under the names of sounds, and `soundtrack`.
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..');
const page = join(root, 'sound-lab.html');
const folder = process.env.SOUNDS_DIR ?? join(root, 'sound-lab-sounds');
const list = join(folder, 'sounds.json');
const port = Number(process.env.PORT ?? 8061);
/** Fourteen minutes of music. */
const LARGEST = 150e6;

/** Read anew each time, so that nobody has to start this again after a new sound. */
const names = (): string[] => [...readFileSync(join(root, 'src/client/audio/sfx.ts'), 'utf8').split('const SOUNDS = {')[1]!.split('} satisfies')[0]!.matchAll(/^ {2}(\w+)[:,]/gm)].map((m) => m[1]!).concat('soundtrack');
interface About { from: string; volume: number; climbs: boolean; music?: boolean; at: number }
mkdirSync(folder, { recursive: true });
const known: Record<string, About> = existsSync(list) ? (JSON.parse(readFileSync(list, 'utf8')) as Record<string, About>) : {};

/** Never leaves half a file behind. */
function put(path: string, data: string | Buffer): void {
  writeFileSync(`${path}.part`, data);
  renameSync(`${path}.part`, path);
}

function about(header: unknown): About {
  const { from, volume, climbs, music, at } = JSON.parse(decodeURIComponent(String(header))) as Partial<About>;
  return { from: String(from).slice(0, 200), volume: Math.min(2, Math.max(0, Number(volume) || 0)), climbs: climbs === true, ...(typeof music === 'boolean' && { music }), at: Number(at) || 0 };
}

async function body(request: IncomingMessage): Promise<Buffer | null> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request as AsyncIterable<Buffer>) {
    size += part.length;
    if (size <= LARGEST) parts.push(part);
    else parts.length = 0;
  }
  return size <= LARGEST ? Buffer.concat(parts) : null;
}

const server = createServer(async (request, reply) => {
  const say = (code: number, text = ''): void => void reply.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
  try {
    const { url = '', method } = request;
    // Another website could have its own name point here. This page is only ever opened by address or by .local name.
    if (!/^(\d+\.\d+\.\d+\.\d+|localhost|[\w-]+\.local)(:\d+)?$/i.test(request.headers.host ?? '')) return say(403);
    if (url === '/' && method === 'GET') {
      const file = createReadStream(page);
      file.once('error', () => say(404, 'Run "npm run sounds" first.'));
      file.once('open', () => file.pipe(reply.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })));
      return;
    }
    // Browsers only let a page send this header to where it came from, so no other website can write here.
    if (request.headers['x-sound-lab'] !== '1') return say(404);
    if (url === '/sounds' && method === 'GET') return void reply.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(known));
    const id = /^\/sounds\/(\w+)$/.exec(url)?.[1];
    if (!id || !names().includes(id)) return say(404, 'No sound has that name.');
    if (method === 'DELETE') {
      rmSync(join(folder, `${id}.wav`), { force: true });
      delete known[id];
      put(list, JSON.stringify(known, null, 2));
      console.log(`${id}: removed`);
      return say(200);
    }
    if (method !== 'PUT') return say(405);
    const what = about(request.headers['x-about']);
    const data = await body(request);
    if (!data) return say(413, 'That sound is too long.');
    if (data.length < 45 || data.toString('latin1', 0, 4) !== 'RIFF' || data.toString('latin1', 8, 12) !== 'WAVE') return say(415, 'Not a WAV file.');
    put(join(folder, `${id}.wav`), data);
    known[id] = what;
    put(list, JSON.stringify(known, null, 2));
    console.log(`${id}: ${Math.round(data.length / 1000)} kB, from ${JSON.stringify(what.from)}`);
    say(200);
  } catch (error) {
    if (!reply.headersSent) say(400, 'That could not be read.');
    console.error((error as Error).message);
  }
});
server.listen(port, '0.0.0.0', () => {
  for (const a of Object.values(networkInterfaces()).flat()) if (a?.family === 'IPv4' && !a.internal) console.log(`http://${a.address}:${port}/`);
});
