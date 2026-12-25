/**
 * Makes the picture for a skill's stripe out of a girl without a background.
 *
 *   node tools/pack-cutin.mjs <picture> <skill id> [rows]
 *
 * It needs ffmpeg and cwebp. The empty space around her goes, and where the picture cuts her off at the top she fades out.
 * The bottom stays as it is, because the edge of the stripe hides it. With `rows` only that many rows of the picture count, from the
 * top: the less there is of her legs, the bigger she stands on the stripe.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [picture, skill, rows] = process.argv.slice(2);
if (!picture || !skill) throw new Error('usage: node tools/pack-cutin.mjs <picture> <skill id> [rows]');
const out = new URL(`../src/client/assets/cutins/${skill}.webp`, import.meta.url).pathname;

/** Fainter than this is a leftover of the background. */
const SEEN = 40;
/** Loose bits smaller than this many pixels, such as the mark of an image generator in a corner, do not make the frame any wider. */
const LOOSE = 1500;
const FADE = 44;
const run = (command, args, input) => execFileSync(command, args, { input, maxBuffer: 2 ** 28 });

const [w, all] = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', picture]).toString().trim().split(',').map(Number);
const h = Math.min(all, Number(rows ?? all));
const pixels = run('ffmpeg', ['-v', 'error', '-i', picture, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
const seen = (i) => pixels[i * 4 + 3] > SEEN;

// The frame around every piece that is big enough.
let [left, top, right, bottom] = [w, h, 0, 0];
const known = new Uint8Array(w * h);
for (let start = 0; start < w * h; start++) {
  if (known[start] || !seen(start)) continue;
  const piece = [start];
  known[start] = 1;
  let [l, t, r, b] = [w, h, 0, 0];
  for (const i of piece) { // grows while it is being read
    const [x, y] = [i % w, Math.floor(i / w)];
    [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x + 1), Math.max(b, y + 1)];
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const next = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || known[next] || !seen(next)) continue;
      known[next] = 1;
      piece.push(next);
    }
  }
  if (piece.length < LOOSE) continue;
  [left, top, right, bottom] = [Math.min(left, l), Math.min(top, t), Math.max(right, r), Math.max(bottom, b)];
}

const [cw, ch] = [right - left, bottom - top];
const cut = Buffer.alloc(cw * ch * 4);
for (let y = 0; y < ch; y++) {
  const from = ((top + y) * w + left) * 4;
  pixels.copy(cut, y * cw * 4, from, from + cw * 4);
  if (top > 0 || y >= FADE) continue;
  const t = y / FADE;
  for (let x = 0; x < cw; x++) cut[(y * cw + x) * 4 + 3] *= t * t * (3 - 2 * t);
}
const png = run('ffmpeg', ['-v', 'fatal', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${cw}x${ch}`, '-i', '-', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], cut);
const webp = run('cwebp', ['-quiet', '-q', '84', '-alpha_q', '90', '-m', '6', '-o', '-', '--', '-'], png);
writeFileSync(out, webp);
console.log(`${skill}: ${cw}x${ch}, ${Math.round(webp.length / 1024)} KB`);
