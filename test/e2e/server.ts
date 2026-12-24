/** Starts the real app on a spare port, in Cloudflare's own runtime, and stops it again. */
import { spawn } from 'node:child_process';

export async function startServer(port: number): Promise<{ url: string; stop: () => void; log: () => string }> {
  let output = '';
  // Through node itself: Windows cannot start the wrappers in node_modules/.bin.
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', 'localhost', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d: Buffer) => (output += d.toString()));
  child.stderr.on('data', (d: Buffer) => (output += d.toString()));
  const url = `http://localhost:${port}`;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`the server did not start:\n${output}`);
    const ok = await fetch(`${url}/api/me`).then((r) => r.ok, () => false);
    if (ok) return { url, stop: () => child.kill(), log: () => output };
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error(`the server never answered:\n${output}`);
}
