/**
 * Packs the animations of a small figure into one picture without the empty space, and writes down where every frame is.
 *
 *   node tools/pack-figure.mjs <folder with the sheets and their .json> <name>
 *
 * It needs ffmpeg and cwebp. No pixel changes: the frames are only cut out and moved together, and one that is there twice is
 * kept once. The .json is a list of `animations`, each with its sheet, `columns` and `frames`. `frame_size` and `pivot_px`, the
 * point the figure stands on, are either there or said once for all of them. Next to the list there can be a sequence of
 * frames that has no sheet of its own, like `full_combo`. It becomes an animation called `combo`.
 *
 * A figure who moves about has `sheets` with `cells`, a list of `frames` that says how far she has gone in each (`x`), and `clips`.
 * Of those, `combo` is taken. Her gunfire is a layer of its own, `muzzle_fx`, and becomes an animation called `fire`.
 *
 * A figure with things that are drawn between her and a card has one `body` sheet with named frames, and `effects`: either one
 * picture (`size`), or a sheet of them (`cell`, `columns`, `frames`). The frames of `idle` and `blink` become one animation, every other frame one
 * with a single picture, and every effect one of its own.
 * How far an effect lies from its own middle is not said there, so `left` and `top` are what was cut off. An effect that comes as a .webp is
 * compressed already. It is copied as it is, to a file of its own, and its places are those in that file.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [folder, name] = process.argv.slice(2);
if (!folder || !name) throw new Error('usage: node tools/pack-figure.mjs <folder> <name>');
const out = new URL(`../src/client/assets/figures/${name}`, import.meta.url).pathname;
const about = JSON.parse(readFileSync(join(folder, readdirSync(folder).find((f) => f.endsWith('.json'))), 'utf8'));

/** Both ways of writing it down as one: every animation with its sheet, and the sequences made out of them. */
function read() {
  if (about.body) {
    const { body, effects, idle, pivot_px: pivot } = about;
    const cell = ({ index, rect: [x, y, w, h] }, ms = 0) => ({ index, x, y, w, h, ms });
    const of = (frames) => ({ file: body.file, width: about.cell_size[0] * body.columns, pivot, frames });
    const still = [...idle.frames, idle.blink.frame];
    const sheets = {
      idle: of(still.map((i) => cell(body.frames[i], idle.frame_ms))),
      ...Object.fromEntries(body.frames.filter((f) => !still.includes(f.index)).map((f) => [f.name, of([cell(f)])])),
      ...Object.fromEntries(Object.entries(effects).map(([name, { file, size, cell: one = size, columns = 1, frames = 1, frame_ms: ms }]) => [name, {
        file, width: one[0] * columns, pivot: [0, 0], alone: file.endsWith('.webp'),
        frames: Array.from({ length: frames }, (_, index) => cell({ index, rect: [(index % columns) * one[0], Math.floor(index / columns) * one[1], ...one] }, ms)),
      }])),
    };
    return { sheets, shown: Object.keys(sheets) };
  }
  if (!about.sheets) {
    const { animations, full_combo: combo } = about;
    const sheets = Object.entries(animations).map(([name, a]) => [name, {
      file: a.images.with_shadow, width: (a.frame_size ?? about.frame_size)[0] * a.columns, pivot: a.pivot_px ?? about.pivot_px,
      frames: a.frames.map((f) => ({ ...f, ms: f.duration_ms })),
    }]);
    return { sheets: Object.fromEntries(sheets), shown: Object.keys(animations), combo: combo?.sequence.map((f) => ({ sheet: f.animation, index: f.frame, ms: f.duration_ms })) };
  }
  const { idle, idle_twirl: twirl, muzzle_fx: fire, clips, cell_size: size, pivot_px: pivot } = about;
  const cells = (count, columns, [w, h]) => Array.from({ length: count }, (_, i) => ({ index: i, x: (i % columns) * w, y: Math.floor(i / columns) * h, w, h, ms: 0 }));
  const still = ({ with_shadow: file, columns, frames }) => {
    const ms = frames.map((f) => f.duration_ms);
    return { file, width: columns * size[0], pivot, frames: cells(frames.length, columns, size).map((c) => ({ ...c, ms: ms[c.index] })) };
  };
  const moves = Object.entries(about.sheets).map(([name, a]) => [name, { file: a.with_shadow, width: a.columns * size[0], pivot, frames: cells(a.cells, a.columns, size) }]);
  return {
    sheets: {
      idle: still(idle), ...(twirl && { twirl: still(twirl) }), ...Object.fromEntries(moves),
      fire: { file: fire.image, width: fire.columns * fire.cell_size[0], pivot: fire.pivot_px, frames: cells(fire.frames, fire.columns, fire.cell_size) },
    },
    shown: ['idle', ...(twirl ? ['twirl'] : []), 'fire'],
    combo: clips.combo.frames.map((n, i) => {
      const { sheet, cell, x, muzzle_fx: shot } = about.frames[n];
      return { sheet, index: cell, ms: clips.combo.duration_ms[i], more: { go: x, ...(shot && { fire: [shot.frame, shot.x, shot.y] }) } };
    }),
  };
}
const { sheets, shown, combo } = read();

/** The first of these that keeps the picture low enough for every phone. */
const WIDTHS = [1536, 2048, 3072, 4096];
const HIGHEST = 4096;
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

const frames = Object.entries(sheets).flatMap(([animation, { file, width, frames: list }]) => {
  const pixels = run('ffmpeg', ['-v', 'error', '-i', join(folder, file), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  return list.map((f) => ({ animation, pixels, sheetWidth: width, from: f, box: crop(pixels, width, f), x: 0, y: 0 }));
});

const lineOf = (f, line) => {
  const start = ((f.from.y + f.box.top + line) * f.sheetWidth + f.from.x + f.box.left) * 4;
  return f.pixels.subarray(start, start + f.box.w * 4);
};
const same = (a, b) => ['left', 'top', 'w', 'h'].every((k) => a.box[k] === b.box[k]) && Array.from({ length: a.box.h }, (_, i) => i).every((i) => lineOf(a, i).equals(lineOf(b, i)));
const kept = [];
for (const f of frames) {
  if (sheets[f.animation].alone) {
    [f.first, f.x, f.y] = [f, f.from.x + f.box.left, f.from.y + f.box.top];
    continue;
  }
  f.first = kept.find((k) => same(k, f)) ?? f;
  if (f.first === f) kept.push(f);
}

// Tall ones first, in rows.
function lay(width) {
  let [x, y, row] = [0, 0, 0];
  for (const f of [...kept].sort((a, b) => b.box.h - a.box.h)) {
    if (x + f.box.w > width) [x, y, row] = [0, y + row + GAP, 0];
    [f.x, f.y] = [x, y];
    x += f.box.w + GAP;
    row = Math.max(row, f.box.h);
  }
  return y + row;
}
const WIDTH = WIDTHS.find((width) => lay(width) <= HIGHEST) ?? WIDTHS.at(-1);
const height = lay(WIDTH);
const sheet = Buffer.alloc(WIDTH * height * 4);
for (const f of kept) for (let line = 0; line < f.box.h; line++) lineOf(f, line).copy(sheet, ((f.y + line) * WIDTH + f.x) * 4);
const png = run('ffmpeg', ['-v', 'fatal', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${WIDTH}x${height}`, '-i', '-', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], sheet);
for (const [animation, { file, alone }] of Object.entries(sheets)) if (alone) copyFileSync(join(folder, file), `${out}-${animation}.webp`);
writeFileSync(`${out}.webp`, run('cwebp', ['-quiet', '-lossless', '-z', '9', '-o', '-', '--', '-'], png));

/** `x y w h`: where it is in the picture. `left top`: how far that is from the point she stands on. */
const entry = ({ animation, first: { x, y, box } }, ms, more = {}) => {
  const [px, py] = sheets[animation].pivot;
  const all = { x, y, w: box.w, h: box.h, left: box.left - px, top: box.top - py, ms, ...more };
  return `    { ${Object.entries(all).map(([key, value]) => `"${key}": ${JSON.stringify(value).replaceAll(',', ', ')}`).join(', ')} }`;
};
const of = (animation) => frames.filter((f) => f.animation === animation);
const lists = shown.map((animation) => [animation, of(animation).map((f) => entry(f, f.from.ms))]);
if (combo) lists.push(['combo', combo.map(({ sheet, index, ms, more }) => entry(of(sheet).find((f) => f.from.index === index), ms, more))]);
writeFileSync(`${out}.json`, `{\n${lists.map(([name, list]) => `  "${name}": [\n${list.join(',\n')}\n  ]`).join(',\n')}\n}\n`);
console.log(`${WIDTH}x${height}, ${kept.length} of ${frames.length} frames`);
