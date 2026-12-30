/**
 * Puts the owner's sounds into the game: node tools/pack-sounds.ts [folder]
 *
 * The folder is what the sound lab makes, `sound-lab-sounds` or its zip unpacked: a `.wav` for each sound under its name in
 * SOUNDS, and `sounds.json`. Sounds that are not in it stay as they are. All of them come out equally loud, with their loudest
 * moments tamed. `soundtrack` is the music, and goes to `assets/music`. Needs ffmpeg.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** These start in the middle or go round in a circle, so every moment has to stay where it is. An .mp3 may add silence. */
const EXACT = new Set(['count', 'step']);

/** How loud the loudest 0.4 seconds of every sound are, in LUFS, and how high no sample may go. An .mp3 goes a little above that. */
const LOUDNESS = -20;
const CEILING = -3;

const run = (...args: string[]): void => void execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);

function loudness(file: string): { lufs: number; peak: number } {
  const { stdout, stderr } = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'aformat=channel_layouts=stereo,apad=pad_dur=1,ebur128=peak=true:metadata=1,ametadata=print:key=lavfi.r128.M:file=-', '-f', 'null', '-'], { encoding: 'utf8' });
  const lufs = Math.max(...[...stdout.matchAll(/r128\.M=(-?[\d.]+)/g)].map((m) => Number(m[1])));
  const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(stderr)?.[1]);
  if (!Number.isFinite(lufs) || !Number.isFinite(peak)) throw new Error(`cannot tell how loud ${file} is`);
  return { lufs, peak };
}

/** Evens it out, brings it to the common loudness, and holds down what sticks out. Nothing moves in time. */
function level(file: string, work: string): string {
  const [even, done] = [join(work, 'even.wav'), join(work, 'done.wav')];
  const pcm = ['-ar', '48000', '-c:a', 'pcm_f32le'];
  const gentle = 'acompressor=threshold=-20dB:ratio=3:attack=5:release=80:knee=6:makeup=1';
  run('-i', file, '-af', `aformat=channel_layouts=stereo,volume=${LOUDNESS - loudness(file).lufs}dB:precision=float,${gentle}`, ...pcm, even);
  let gain = 0;
  // The limiter takes some of the loudness away again, so it needs a few rounds.
  for (let i = 0; i < 4; i++) {
    gain += LOUDNESS - loudness(i === 0 ? even : done).lufs;
    run('-i', even, '-af', `volume=${gain}dB:precision=float,aresample=192000,alimiter=limit=${CEILING}dB:attack=2:release=60:level=disabled:latency=1,aresample=48000`, ...pcm, done);
  }
  return done;
}

/** How long it takes until it is half as loud as it gets, in milliseconds. That is when it hits. */
function hitOf(file: string): number {
  const RATE = 8000;
  const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1e9 });
  const samples = new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length));
  const size = RATE / 200;
  const loud = Array.from({ length: Math.ceil(samples.length / size) }, (_, i) => Math.hypot(...samples.subarray(i * size, (i + 1) * size)));
  return loud.findIndex((v) => v >= Math.max(...loud) / 2) * 5;
}

/**
 * Music keeps its own ups and downs: it is only made louder or quieter as a whole, so that the effects stay in front of it.
 * The game plays it from a plain file, so the volume that was chosen in the lab goes into the file.
 */
function score(file: string, to: string, volume: number): void {
  const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const lufs = Number(/Integrated loudness:\s+I:\s+(-?[\d.]+) LUFS/.exec(stderr)?.[1]);
  if (!Number.isFinite(lufs)) throw new Error(`cannot tell how loud ${file} is`);
  const gain = LOUDNESS - lufs + 20 * Math.log10(Math.max(0.001, volume));
  run('-i', file, '-af', `volume=${gain}dB:precision=float,aresample=192000,alimiter=limit=${CEILING}dB:attack=2:release=60:level=disabled:latency=1,aresample=48000`, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '160k', to);
  // The game has to know where its first bar begins. Whoever changes that by hand keeps it.
  const list = join(dirname(to), 'music.json');
  const known = JSON.parse(readFileSync(list, 'utf8')) as Record<string, { first: number; seconds: number }>;
  const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }));
  known.soundtrack = { first: known.soundtrack?.first ?? 0, seconds };
  writeFileSync(list, `${JSON.stringify(known, null, 2)}\n`);
  console.log(`soundtrack ${lufs.toFixed(1).padStart(6)} -> ${(lufs + gain).toFixed(1)} LUFS, ${(statSync(to).size / 1e6).toFixed(1)} MB`);
}

const root = join(import.meta.dirname, '..');
const from = process.argv[2] ?? join(root, 'sound-lab-sounds');
const to = join(root, 'src/client/assets/sfx');
const list = join(to, 'sounds.json');
type How = { volume: number; climbs: boolean; music?: boolean; hit?: number };

mkdirSync(to, { recursive: true });
const given = JSON.parse(readFileSync(join(from, 'sounds.json'), 'utf8')) as Record<string, How>;
const all: Record<string, How> = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : {};
const work = mkdtempSync(join(tmpdir(), 'sounds-'));
let size = 0;
for (const [id, { volume, climbs, music }] of Object.entries(given)) {
  if (!/^\w+$/.test(id)) throw new Error(`not a sound: ${id}`);
  if (id === 'soundtrack') {
    score(join(from, `${id}.wav`), join(root, 'src/client/assets/music/soundtrack.mp3'), volume);
    continue;
  }
  const [name, other, codec] = EXACT.has(id) ? [`${id}.flac`, `${id}.mp3`, ['-sample_fmt', 's16', '-c:a', 'flac']] : [`${id}.mp3`, `${id}.flac`, ['-c:a', 'libmp3lame', '-q:a', '2']];
  const before = loudness(join(from, `${id}.wav`));
  run('-i', level(join(from, `${id}.wav`), work), '-map_metadata', '-1', ...codec, join(to, name));
  const now = loudness(join(to, name));
  console.log(`${id.padEnd(10)} ${before.lufs.toFixed(1).padStart(6)} -> ${now.lufs.toFixed(1)} LUFS, peak ${now.peak.toFixed(1)} dB${music ? ', has notes' : ''}`);
  rmSync(join(to, other), { force: true });
  all[id] = { volume, climbs, hit: hitOf(join(to, name)) };
  size += statSync(join(to, name)).size;
}
rmSync(work, { recursive: true });
writeFileSync(list, `${JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 2)}\n`);
const notes = Object.keys(given).filter((id) => given[id]!.music);
if (notes.length > 0) console.log(`Check the key of: ${notes.join(', ')}`);
console.log(`${Object.keys(given).length} sounds, ${(size / 1e6).toFixed(2)} MB`);
