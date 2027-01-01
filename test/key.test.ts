import { beforeEach, describe, expect, it } from 'vitest';
import { addressOf, agentId, Guesses, GUESSES, GUESSES_IN, GUESSES_OF_ALL, keyOf, readKey } from '../src/server/agent/key.ts';
import { World, type Agent } from './world.ts';

describe('the key of an AI', () => {
  it('is the room, the name, the seat and four letters', () => {
    expect(keyOf('PYDAL', 'Gemini', 2, 'KXQT')).toBe('PYDAL-gemini-2-KXQT');
    expect(keyOf('PYDAL', 'Cờ Lốt Đỏ', 0, 'KXQT')).toBe('PYDAL-colotdo-0-KXQT');
    expect(keyOf('PYDAL', 'claude 2', 1, 'KXQT')).toBe('PYDAL-claude2-1-KXQT');
    expect(keyOf('PYDAL', '克劳德', 3, 'KXQT')).toBe('PYDAL-ai-3-KXQT');
    expect(keyOf('PYDAL', 'Gemini', null, 'KXQT')).toBe('PYDAL-gemini-KXQT'); // it came in the middle of a match
  });

  it('leads back to the same AI, for every name and seat', () => {
    for (const name of ['Gemini', 'Cờ Lốt Đỏ', 'claude 2', 'GPT-5.5', '克劳德', '7', '!?', 'a_b']) {
      for (const seat of [null, 0, 1, 2, 3]) expect(readKey(keyOf('PYDAL', name, seat, 'KXQT')), `${name} ${seat}`).toEqual({ code: 'PYDAL', id: agentId(name, 'KXQT') });
    }
  });

  it('may be written a little differently, and with another seat', () => {
    const right = readKey('PYDAL-claude2-1-KXQT');
    for (const key of ['pydal-claude2-1-kxqt', ' PYDAL-Claude 2-1-KXQT\n', '`PYDAL-claude2-1-KXQT`', 'PYDAL_claude2_1_KXQT', 'PYDAL-claude-2-3-KXQT', 'PYDAL-claude2-KXQT', 'PYDAL-claude-2-KXQT']) expect(readKey(key), key).toEqual(right);
  });

  it('may have the name as it is at the table, in every script', () => {
    for (const name of ['GPT-5', 'GPT-5.5', 'Cờ Lốt Đỏ', 'claude 2', '克劳德', 'Клод 3', '!?', '7']) {
      for (const seat of ['', '-0', '-3']) expect(readKey(`PYDAL-${name}${seat}-KXQT`), `${name} ${seat}`).toEqual(readKey(keyOf('PYDAL', name, 2, 'KXQT')));
    }
  });

  it('is no key when it is far too long, because the room remembers the wrong ones', () => {
    expect(readKey(`PYDAL-${'a'.repeat(1_000_000)}-2-KXQT`)).toBeNull();
    expect(Math.max(...['GPT-5.5', 'Cờ Lốt Đỏ', 'w'.repeat(12)].map((name) => keyOf('PYDAL', name, 3, 'KXQT').length))).toBeLessThan(30);
  });

  it('is somebody else’s with another name, room or letter, and none at all when a part is missing', () => {
    const { id } = readKey('PYDAL-gemini-2-KXQT')!;
    for (const key of ['PYDAL-claude-2-KXQT', 'PYDAL-gemini-2-KXQA', 'PYDAL-KXQT']) expect(readKey(key)!.id, key).not.toBe(id);
    expect(readKey('PYDAM-gemini-2-KXQT')).toEqual({ code: 'PYDAM', id });
    for (const key of ['', 'PYDAL', 'gemini-2-KXQT', 'PYDAL-gemini-2', 'PYDAL-gemini-2-1234', 'PYDAL-gemini-2-KXQ', 'PYDAL-gemini-2-KXQTA', 'PYDAO-gemini-2-KXQT', 'https://x/r/PYDAL']) expect(readKey(key), key).toBeNull();
  });

  it('still works as it was before', () => {
    expect(readKey('PYDAL-0123456789abcdef0123456789abcdef')).toEqual({ code: 'PYDAL', id: 'a_0123456789abcdef0123456789abcdef' });
  });
});

describe('guessing keys', () => {
  let guesses: Guesses;
  beforeEach(() => void (guesses = new Guesses()));
  const now = 1000 * GUESSES_IN;
  const guess = (address: string, count: number, from = 0): void => {
    for (let i = from; i < from + count; i++) guesses.add(address, `a_gemini-${i}`);
  };

  it('ends for an address after a few, and for nobody else', () => {
    expect(guesses.tooMany('1.1.1.1', now)).toBe(false);
    guess('1.1.1.1', GUESSES - 1);
    expect(guesses.tooMany('1.1.1.1', now)).toBe(false);
    guess('1.1.1.1', 1, GUESSES);
    expect(guesses.tooMany('1.1.1.1', now)).toBe(true);
    expect(guesses.tooMany('2.2.2.2', now)).toBe(false);
    expect(guesses.tooMany('1.1.1.1', now + GUESSES_IN - 1)).toBe(true);
    expect(guesses.tooMany('1.1.1.1', now + GUESSES_IN)).toBe(false);
  });

  it('ends for everybody when it comes from everywhere', () => {
    for (let i = 0; i < GUESSES_OF_ALL; i++) {
      expect(guesses.tooMany('2.2.2.2', now)).toBe(false);
      guess(`1.1.1.${i}`, 1);
    }
    expect(guesses.tooMany('2.2.2.2', now)).toBe(true);
  });

  it('is not what an AI does that goes on calling after it was sent away', () => {
    for (let i = 0; i < 10 * GUESSES; i++) guesses.add('1.1.1.1', 'a_gemini-KXQT');
    expect(guesses.tooMany('1.1.1.1', now)).toBe(false);
  });

  it('counts a whole home as one address', () => {
    const from = (address?: string): string => addressOf(new Request('https://x/mcp', { headers: address ? { 'cf-connecting-ip': address } : {} }));
    expect(from('2402:800:6213:9a5b:1:2:3:4')).toBe(from('2402:800:6213:9a5b:ffff::9'));
    expect(from('2402:800:6213:9a5b:1:2:3:4')).not.toBe(from('2402:800:6213:9a5c:1:2:3:4'));
    expect(from('2001:db8::1')).toBe(from('2001:db8::a:b:c:d'));
    expect(from('2001:db8::1')).not.toBe(from('2001:db8:0:1::1'));
    expect(from('::1')).toBe('0:0:0:0');
    expect(from('1.1.1.1')).toBe('1.1.1.1');
    expect(from()).toBe('');
  });
});

describe('in a room', () => {
  const admit = (w: World, name: string): Agent => w.admit(name) as Agent;

  it('has the name and the seat that the AI got, and not the ones it wanted', () => {
    const w = new World(8);
    w.join('Gemini');
    expect([admit(w, 'Gemini'), admit(w, 'Cờ Lốt')].map((a) => a.key)).toEqual(['ABCDE-gemini2-1-KEYA', 'ABCDE-colot-2-KEYB']);
  });

  it('never leads to two AIs, even if they drew the same letters', () => {
    const w = new World(8);
    w.join('an');
    const drawn = ['SAME', 'SAME', 'SAME', 'LAST'];
    w.letters = () => drawn.shift()!;
    expect([admit(w, '克劳德'), admit(w, 'Клод')].map((a) => a.key)).toEqual(['ABCDE-ai-1-SAME', 'ABCDE-ai-2-LAST']);
  });

  it('stays the same for an AI that gives its seat to a person and gets another one', () => {
    const w = new World(8);
    for (const name of ['an', 'binh', 'chi']) w.join(name);
    const agent = admit(w, 'Gemini');
    expect(agent.key).toBe('ABCDE-gemini-3-KEYA');
    w.join('dung');
    w.tell('an', { t: 'leave' });
    w.tell('dung', { t: 'chat', text: 'gemini ơi' });
    w.call(agent);
    expect(agent.gone).toBe(false);
    expect(agent.last.you.seat).toBe(0);
  });

  it('has no seat yet for an AI that comes in the middle of a match', () => {
    const w = new World(8);
    for (const name of ['an', 'binh']) w.join(name);
    w.tell('an', { t: 'start' });
    const agent = admit(w, 'Gemini');
    expect(agent.key).toBe('ABCDE-gemini-KEYA');
    w.call(agent);
    expect(agent.gone).toBe(false);
  });
});
