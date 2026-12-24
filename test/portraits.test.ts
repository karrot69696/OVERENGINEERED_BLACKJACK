import { existsSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SKILL_IDS } from '../src/engine/table.ts';
import { PORTRAIT_IDS } from '../src/protocol/portraits.ts';
import { World } from './world.ts';

it('every portrait has a picture, and every picture is on the list', () => {
  const files = readdirSync('src/client/assets/portraits').filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5));
  expect(files.sort()).toEqual(PORTRAIT_IDS.filter((id) => !(SKILL_IDS as readonly string[]).includes(id)).sort());
  for (const id of SKILL_IDS) expect(existsSync(`src/client/assets/skills/${id}.webp`), id).toBe(true);
});

it('bots get different faces from the list, and never the one of a player', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const w = new World(seed);
    const an = w.join('an');
    w.tell('an', { t: 'start' });
    const faces = an.room.seats.map((s) => s.portrait);
    expect(faces[0]).toBe('dark-blue');
    expect(new Set(faces).size).toBe(4);
    for (const face of faces) expect(PORTRAIT_IDS).toContain(face);
    faces.forEach((face) => seen.add(face));
  }
  expect(seen.size).toBeGreaterThan(15);
});
