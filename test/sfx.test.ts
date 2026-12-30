import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import how from '../src/client/assets/sfx/sounds.json';
import { noteOfCount } from '../src/client/audio/melody.ts';

it('counts the first eight cards up the melody, and the rest between its last two notes', () => {
  expect(Array.from({ length: 18 }, (_, i) => noteOfCount(i))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 8, 9]);
});

it('has one file for each recording', () => {
  const files = readdirSync('src/client/assets/sfx').filter((f) => /\.(mp3|flac)$/.test(f)).map((f) => f.split('.')[0]);
  expect(files.sort()).toEqual(Object.keys(how).sort());
});
