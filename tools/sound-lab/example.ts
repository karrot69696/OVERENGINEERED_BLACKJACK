/** The effects made in code as files: the audio, and the notes for your own instruments. */
import { notesOf, renderMade, SOUND_IDS, type SoundId } from '../../src/client/audio/sfx.ts';
import { midi, type Written } from '../../src/client/audio/synth.ts';
import { BPM } from '../../src/protocol/pacing.ts';
import { wav } from './audio.ts';

/** These are played several times in a row, each time with the next note. How often, and how many beats apart. */
const SERIES: Partial<Record<SoundId, [times: number, gap: number]>> = {
  count: [16, 0.5], flip: [8, 0.25], coin: [5, 0.25], tick: [5, 1], plot: [12, 0.5], rob: [8, 0.5],
};
const seriesOf = (id: SoundId): number[] => {
  const [times, gap] = SERIES[id] ?? [1, 0];
  return Array.from({ length: times }, (_, i) => i * gap);
};
export const melodyOf = (id: SoundId): Written[] => notesOf(id, seriesOf(id));

const TICKS = 96;
const text = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
const size = (n: number): number[] => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const chunk = (name: string, data: number[]): number[] => [...text(name), ...size(data.length), ...data];
/** Seven bits to a byte, and every byte but the last says that there is more. */
function delta(n: number): number[] {
  const out = [n & 127];
  for (let rest = n >>> 7; rest > 0; rest >>>= 7) out.unshift((rest & 127) | 128);
  return out;
}

/** One track at the tempo of the soundtrack. */
export function midiFile(name: string, notes: readonly Written[]): Uint8Array<ArrayBuffer> {
  const loudest = Math.max(...notes.map((n) => n.gain));
  const events = notes.flatMap(({ note, at, for: length, gain }) => {
    const from = Math.round(at * TICKS);
    const key = midi(note);
    return [
      { at: from, on: 1, bytes: [0x90, key, Math.round(50 + (gain / loudest) * 70)] },
      { at: Math.max(from + 1, Math.round((at + length) * TICKS)), on: 0, bytes: [0x80, key, 0] },
    ];
  }).sort((a, b) => a.at - b.at || a.on - b.on);
  let now = 0;
  const track = [
    0, 0xff, 3, name.length, ...text(name),
    0, 0xff, 0x51, 3, ...size(Math.round(60e6 / BPM)).slice(1),
    0, 0xff, 0x58, 4, 4, 2, 24, 8,
    0, 0xff, 0x59, 2, 0xfc, 1, // four flats, minor
    ...events.flatMap(({ at, bytes }) => {
      const gap = at - now;
      now = at;
      return [...delta(gap), ...bytes];
    }),
    0, 0xff, 0x2f, 0,
  ];
  return Uint8Array.from([...chunk('MThd', [0, 0, 0, 1, 0, TICKS]), ...chunk('MTrk', track)]);
}

/** Without what is silence at the end. */
async function audio(id: SoundId): Promise<Uint8Array<ArrayBuffer>> {
  const buffer = await renderMade(id, seriesOf(id), 7);
  const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
  let end = buffer.length;
  while (end > 1 && channels.every((data) => Math.abs(data[end - 1]!) < 0.001)) end--;
  return wav(channels.map((data) => data.subarray(0, end)), buffer.sampleRate);
}

/** A sound without any notes has no MIDI file. */
export async function examples(ids: readonly SoundId[] = SOUND_IDS): Promise<{ name: string; data: Uint8Array<ArrayBuffer> }[]> {
  const files = [];
  for (const id of ids) {
    files.push({ name: `${id}.wav`, data: await audio(id) });
    const notes = melodyOf(id);
    if (notes.length > 0) files.push({ name: `${id}.mid`, data: midiFile(id, notes) });
  }
  return files;
}
