import { expect, it, vi } from 'vitest';

vi.stubGlobal('window', globalThis);
vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { isRead, languageOf } = await import('../src/client/audio/voice.ts');

it.each([
  ['Bài này quắc chắc rồi', undefined, 'vi'],
  ['đi', 'en', 'vi'], // an AI that was told to speak English, and does not
  ['bai nay quac chac roi', undefined, 'vi'], // people who type without accents
  ['bai nay quac', 'vi', 'vi'],
  ['Hit me one more time!', 'en', 'en'],
  ['Hit me one more time!', 'both', 'en'],
] as const)('reads "%s" from %s as %s', (text, ai, language) => {
  expect(languageOf({ text, ...(ai && { ai }) })).toBe(language);
});

it('reads only the ones that were asked for', () => {
  const [person, ai] = [{}, { ai: 'vi' as const }];
  expect([isRead(person, 'off'), isRead(ai, 'off')]).toEqual([false, false]);
  expect([isRead(person, 'ai'), isRead(ai, 'ai')]).toEqual([false, true]);
  expect([isRead(person, 'all'), isRead(ai, 'all')]).toEqual([true, true]);
});
