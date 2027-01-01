import { expect, it, vi } from 'vitest';
import type { ServerMessage } from '../src/protocol/messages.ts';
import { newRoomState, RoomCore } from '../src/server/room-core.ts';

vi.mock('../src/engine/bot.ts', () => ({ botAnswer: () => ({ do: 'battle', seat: 99 }) }));

it('a bot that only answers nonsense does not freeze the room', () => {
  const got: ServerMessage[] = [];
  const room = new RoomCore(newRoomState('ABCDE', 0), {
    send: (_id, message) => got.push(message),
    close: () => {},
    finished: () => {},
    holding: () => false,
    brief: () => {},
    random: () => 0.5,
    key: () => [1, 2, 3, 4, 5, 6, 7, 8],
    letters: () => 'KEYS', newId: () => 'match',
    testing: false,
  });
  room.join({ id: 'an', name: 'An', portrait: 'hero-1', guest: true }, 0);
  room.receive('an', { t: 'start' }, 0);
  const last = got.at(-1)!;
  expect(last.t).toBe('events');
  expect(last.t === 'events' && last.waiting.asks.length).toBe(1);
});
