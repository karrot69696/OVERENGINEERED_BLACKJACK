/**
 * Packs the animations of a small figure into one picture without the empty space, and writes down where every frame is.
 *
 *   node tools/pack-figure.mjs <folder with the sheets and their .json> <name>
 *
 * It needs ffmpeg and cwebp. No pixel changes: the frames are only cut out and moved together. The .json is a list of
 * `animations`, each with its sheet, `frame_size`, `columns`, `pivot_px` (the point the figure stands on) and `frames`.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [folder, name] = process.argv.slice(2);
if (!folder || !name) throw new Error('usage: node tools/pack-figure.mjs <folder> <name>');
const out = new URL(`../src/client/assets/figures/${name}`, import.meta.url).pathname;
const { animations } = JSON.parse(readFileSync(join(folder, readdirSync(folder).find((f) => f.endsWith('.json'))), 'utf8'));

const WIDTH = 1536;
/** Between two frames, or the edge of one shows up beside the other when they are drawn smaller. */
const GAP = 2;
const run = (command, args, input) => execFileSync(command, args, { input, maxBuffer: 2 ** 28 });

/** The smallest box around everything in a frame that can be seen. */
function crop(pixels, sheetWidth, f) {
  let [left, top, right, bottom] = [f.w, f.h, 0, 0];
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      if (pixels[((f.y + y) * sheetWidth + f.x + x) * 4 + 3] === 0) continue;
      [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(bottom, y + 1)];
    }
  }
  return { left, top, w: right - left, h: bottom - top };
}

const frames = Object.entries(animations).flatMap(([animation, a]) => {
  const pixels = run('ffmpeg', ['-v', 'error', '-i', join(folder, a.images.with_shadow), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  const sheetWidth = a.frame_size[0] * a.columns;
  return a.frames.map((f) => ({ animation, pixels, sheetWidth, from: f, box: crop(pixels, sheetWidth, f), x: 0, y: 0 }));
});

// Tall ones first, in rows.
let [x, y, row] = [0, 0, 0];
for (const f of [...frames].sort((a, b) => b.box.h - a.box.h)) {
  if (x + f.box.w > WIDTH) [x, y, row] = [0, y + row + GAP, 0];
  [f.x, f.y] = [x, y];
  x += f.box.w + GAP;
  row = Math.max(row, f.box.h);
}
const height = y + row;
const sheet = Buffer.alloc(WIDTH * height * 4);
for (const f of frames) {
  for (let line = 0; line < f.box.h; line++) {
    const start = ((f.from.y + f.box.top + line) * f.sheetWidth + f.from.x + f.box.left) * 4;
    f.pixels.copy(sheet, ((f.y + line) * WIDTH + f.x) * 4, start, start + f.box.w * 4);
  }
}
const png = run('ffmpeg', ['-v', 'fatal', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${WIDTH}x${height}`, '-i', '-', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], sheet);
writeFileSync(`${out}.webp`, run('cwebp', ['-quiet', '-lossless', '-z', '9', '-o', '-', '--', '-'], png));

/** `x y w h`: where it is in the picture. `left top`: how far that is from the point she stands on. */
const lines = Object.entries(animations).map(([animation, { pivot_px: [px, py] }]) => {
  const list = frames.filter((f) => f.animation === animation).map((f) =>
    `    { "x": ${f.x}, "y": ${f.y}, "w": ${f.box.w}, "h": ${f.box.h}, "left": ${f.box.left - px}, "top": ${f.box.top - py}, "ms": ${f.from.duration_ms} }`);
  return `  "${animation}": [\n${list.join(',\n')}\n  ]`;
});
writeFileSync(`${out}.json`, `{\n${lines.join(',\n')}\n}\n`);
console.log(`${WIDTH}x${height}, ${frames.length} frames`);
