import { expect, it, vi } from 'vitest';
import { SOUND_IDS } from '../src/client/audio/sfx.ts';
import { midi } from '../src/client/audio/synth.ts';
import { melodyOf, midiFile } from '../tools/sound-lab/example.ts';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
});

const HELD = new Set(['F', 'A#', 'C', 'D#']);
/** Its note comes with the blade, and the table sees to it that the blade is on the beat. */
const IN_TIME_WITH_A_PICTURE = new Set(['slash']);

it.each(SOUND_IDS)('%s is in the key and on the beat of the soundtrack', (id) => {
  for (const { note, at, for: length } of melodyOf(id)) {
    expect(['F', 'G', 'G#', 'A#', 'C', 'C#', 'D#']).toContain(note.slice(0, -1));
    if (!HELD.has(note.slice(0, -1))) expect(length, `${note} rings on`).toBeLessThanOrEqual(0.5);
    // One low note at a time, or it turns to mud.
    if (midi(note) < 48) expect(['F', 'C', 'D#']).toContain(note.slice(0, -1));
    if (!IN_TIME_WITH_A_PICTURE.has(id)) expect(at % 0.125, `${note} at ${at}`).toBe(0);
  }
});

it('writes a MIDI file at the tempo of the soundtrack', () => {
  const file = midiFile('join', [{ note: 'A#4', at: 0, for: 0.5, gain: 1 }, { note: 'C5', at: 2, for: 1, gain: 0.5 }]);
  const at = file.findIndex((b, i) => b === 0xff && file[i + 1] === 0x51);
  expect(60e6 / ((file[at + 3]! << 16) | (file[at + 4]! << 8) | file[at + 5]!)).toBeCloseTo(194, 2);
  expect([...file.slice(-21)]).toEqual([0, 0x90, 70, 120, 48, 0x80, 70, 0, 0x81, 0x10, 0x90, 72, 85, 96, 0x80, 72, 0, 0, 0xff, 0x2f, 0]);
  expect(new DataView(file.buffer).getUint32(18)).toBe(file.length - 22);
});
