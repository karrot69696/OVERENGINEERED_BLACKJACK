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
 * A figure with an `ability` has one `sheet` with a list of `steps`, and an `idle` of two layers, her hair and the rest of her, whose cells lie
 * somewhere in those of the sheet. Whatever comes before the step called `flame_grows` is `grab`, and the rest is `strike`. That and the effects around it
 * are so large that they get a picture of their own.
 * A figure who comes as a list of `images`, each with a file of its own, is bent by the game and has no frames at all. Where she stands in them is only said
 * in her code, so it is written down here. The images of one girl's `idle` are half as large as her others. They are doubled, every pixel becomes four, and
 * whatever is bent gets more empty space around it. A clock that turns behind her gets a picture of its own, `-clock`.
 *
 * How far an effect lies from its own middle is not said there, so `left` and `top` are what was cut off. An effect that comes as a .webp is
 * compressed already. It is copied as it is, to a file of its own, and its places are those in that file.
 */
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [folder, name] = process.argv.slice(2);
if (!folder || !name) throw new Error('usage: node tools/pack-figure.mjs <folder> <name>');
const out = new URL(`../src/client/assets/figures/${name}`, import.meta.url).pathname;
const run = (command, args, input) => execFileSync(command, args, { input, maxBuffer: 2 ** 28 });
const about = JSON.parse(readFileSync(join(folder, readdirSync(folder).find((f) => f.endsWith('.json'))), 'utf8'));

/**
 * For a figure made of `images`: which of them belong together, and which point of them she stands on or they are held by. `cut` takes a circle out of one:
 * its middle, and how far it goes. `turns`: so many pictures of a wheel, side by side, each held by its middle.
 */
const FORTUNE = {
  idle: { of: ['i_body', 'i_closed'], pivot: [192, 488], twice: true, room: 40 },
  tassels: { of: ['i_tl', 'i_tr'], pivot: [192, 488], twice: true, room: 40 },
  ball: { of: ['i_ball'], pivot: [20, 20], twice: true },
  cap: { of: ['i_cap'], pivot: [22, 29], twice: true },
  tail: { of: ['i_tail'], pivot: [22, -12], twice: true },
  crouch: { of: ['a_s0'], pivot: [114, 434] },
  swing: { of: ['a_s1'], pivot: [193, 456] },
  over: { of: ['a_s2'], pivot: [170, 578] },
  whirl: { of: ['a_s4', 'a_s5'], pivots: [[124, 456], [138, 456]] },
  burst: { of: ['a_burst'], pivot: [80, 73] },
  orb: { of: ['a_burst'], pivot: [80, 73], cut: [80, 73, 23.6] },
  wind: { of: ['w_body', 'w_closed'], pivot: [177, 480], room: 40 },
  ribbons: { of: ['w_rl', 'w_rr', 'w_rd', 'w_tl', 'w_tr'], pivot: [177, 480], room: 40 },
};
const MEMORY = {
  ...Object.fromEntries([['idle', ['idle', 'closed']], ...['gasp', 'glow', 'pray', 'lower'].map((n) => [n, [n]])].map(([n, of]) => [n, { of, pivot: [233, 502], room: 20 }])),
  hair: { of: ['back'], pivot: [132, 451], room: 20 },
  sky: { of: ['sky'], pivot: [0, 0], apart: 'clock' },
  face: { of: ['face'], pivot: [0, 0], apart: 'clock' },
  hand: { of: ['hand'], pivot: [15, 98], apart: 'clock' },
  hub: { of: ['hub'], pivot: [0, 0], apart: 'clock' },
  ...Object.fromEntries([0, 1, 2, 3, 4].map((n) => [`gear${n}`, { of: [`gear${n}`], turns: 48, apart: 'clock' }])),
};

/** All ways of writing it down as one: every animation with its sheet, and the sequences made out of them. */
function read() {
  if (about.images) {
    const size = (file) => run('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', join(folder, file)]).toString().trim().split(',').map(Number);
    const sheets = Object.fromEntries(Object.entries('sky' in about.images ? MEMORY : FORTUNE).map(([name, { of, pivot, pivots, twice, room, cut, turns = 1, apart }]) => [name, {
      pivot, apart, frames: of.flatMap((key, index) => {
        const [width, h] = size(about.images[key]).map((n) => n * (twice ? 2 : 1));
        const w = width / turns;
        return Array.from({ length: turns }, (_, i) => ({
          index: index + i, x: i * w, y: 0, w, h, ms: 0, file: about.images[key], width, twice, room, cut, pivot: pivots?.[index] ?? (turns > 1 ? [w / 2, h / 2] : undefined),
        }));
      }),
    }]));
    return { sheets, shown: Object.keys(sheets) };
  }
  if (about.ability) {
    const { ability, idle, effects, cell_size: size, pivot_px: [px, py] } = about;
    const grid = (count, columns, [w, h], ms) => Array.from({ length: count }, (_, i) => ({ index: i, x: (i % columns) * w, y: Math.floor(i / columns) * h, w, h, ms }));
    const layer = (file, count) => ({ file, width: idle.columns * idle.cell[0], pivot: [px - idle.offset_in_cell[0], py - idle.offset_in_cell[1]], frames: grid(count, idle.columns, idle.cell, idle.frame_ms) });
    const steps = (list) => ({ file: about.sheet.file, width: about.sheet.size[0], pivot: [px, py], frames: list.map(({ rect: [x, y] }, index) => ({ index, x, y, w: size[0], h: size[1], ms: list[index].duration_ms })) });
    const charge = ability.steps.findIndex((s) => s.name === 'flame_grows');
    const effect = (name, { cell, columns = 1, frames = 1, frame_ms = 0 } = { cell: effects[name] }) => ({ file: ['webp', 'png'].map((e) => `${name}.${e}`).find((f) => readdirSync(folder).includes(f)), width: cell[0] * columns, pivot: [0, 0], frames: grid(frames, columns, cell, frame_ms) });
    const [hair, body] = idle.files;
    const sheets = {
      hair: layer(hair, idle.blink.body_frames[0]), body: layer(body, idle.blink.body_frames.at(-1) + 1), grab: steps(ability.steps.slice(0, charge)),
      flame: effect('flame', effects.flame), open: effect('cuff_open'), closed: effect('cuff_closed'), sparks: effect('sparks'),
      strike: { ...steps(ability.steps.slice(charge + 1)), apart: 'strike' }, curl: { ...effect('curl', effects.curl), apart: 'strike' }, spiral: { ...effect('spiral', effects.spiral), apart: 'strike' },
    };
    return { sheets, shown: Object.keys(sheets) };
  }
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

const pixelsOf = (file, { twice, cut, width } = {}) => {
  const pixels = run('ffmpeg', ['-v', 'error', '-i', join(folder, file), ...(twice ? ['-vf', 'scale=iw*2:ih*2:flags=neighbor'] : []), '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  if (cut) for (let i = 0; i < pixels.length / 4; i++) if (Math.hypot((i % width) + 0.5 - cut[0], Math.floor(i / width) + 0.5 - cut[1]) > cut[2]) pixels.fill(0, i * 4, i * 4 + 4);
  return pixels;
};
const frames = Object.entries(sheets).flatMap(([animation, { file, width, frames: list }]) => {
  const sheet = file && pixelsOf(file);
  const single = new Map();
  return list.map((f) => {
    if (f.file && !single.has(f.file)) single.set(f.file, pixelsOf(f.file, f));
    const [pixels, sheetWidth] = f.file ? [single.get(f.file), f.width] : [sheet, width];
    return { animation, pixels, sheetWidth, from: f, box: crop(pixels, sheetWidth, f), x: 0, y: 0 };
  });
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
  f.first = kept.find((k) => sheets[k.animation].apart === sheets[f.animation].apart && same(k, f)) ?? f;
  if (f.first === f) kept.push(f);
}

// Tall ones first, in rows.
function lay(list, width) {
  let [x, y, row] = [0, 0, 0];
  const [wide, high] = ['w', 'h'].map((side) => (f) => f.box[side] + 2 * (f.from.room ?? 0));
  for (const f of [...list].sort((a, b) => high(b) - high(a))) {
    if (x + wide(f) > width) [x, y, row] = [0, y + row + GAP, 0];
    [f.x, f.y] = [x + (f.from.room ?? 0), y + (f.from.room ?? 0)];
    x += wide(f) + GAP;
    row = Math.max(row, high(f));
  }
  return y + row;
}
/** One picture with all of these. */
function pack(list, file) {
  const width = WIDTHS.find((w) => lay(list, w) <= HIGHEST) ?? WIDTHS.at(-1);
  const height = lay(list, width);
  const sheet = Buffer.alloc(width * height * 4);
  for (const f of list) for (let line = 0; line < f.box.h; line++) lineOf(f, line).copy(sheet, ((f.y + line) * width + f.x) * 4);
  const png = run('ffmpeg', ['-v', 'fatal', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', '-', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], sheet);
  // Takes a minute for a large one, so they are all done at the same time.
  execFile('cwebp', ['-quiet', '-lossless', '-z', '9', '-o', file, '--', '-'], (error) => {
    if (error) throw error;
    console.log(`${file.split('/').at(-1)}: ${width}x${height}, ${list.length} pictures`);
  }).stdin.end(png);
}
for (const [animation, { file, alone }] of Object.entries(sheets)) if (alone) copyFileSync(join(folder, file), `${out}-${animation}.webp`);
for (const apart of new Set(kept.map((f) => sheets[f.animation].apart))) pack(kept.filter((f) => sheets[f.animation].apart === apart), `${out}${apart ? `-${apart}` : ''}.webp`);

/** `x y w h`: where it is in the picture. `left top`: how far that is from the point she stands on. */
const entry = ({ animation, from, first: { x, y, box } }, ms, more = {}) => {
  const [px, py] = from.pivot ?? sheets[animation].pivot;
  const all = { x, y, w: box.w, h: box.h, left: box.left - px, top: box.top - py, ms, ...more };
  return `    { ${Object.entries(all).map(([key, value]) => `"${key}": ${JSON.stringify(value).replaceAll(',', ', ')}`).join(', ')} }`;
};
const of = (animation) => frames.filter((f) => f.animation === animation);
const lists = shown.map((animation) => [animation, of(animation).map((f) => entry(f, f.from.ms))]);
if (combo) lists.push(['combo', combo.map(({ sheet, index, ms, more }) => entry(of(sheet).find((f) => f.from.index === index), ms, more))]);
writeFileSync(`${out}.json`, `{\n${lists.map(([name, list]) => `  "${name}": [\n${list.join(',\n')}\n  ]`).join(',\n')}\n}\n`);
console.log(`${kept.length} of ${frames.length} frames are different`);
