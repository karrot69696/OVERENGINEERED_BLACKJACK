import * as v from 'valibot';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLOSE, NewRoom, parseClientMessage, WIN_POINTS } from '../src/protocol/messages.ts';
import { NETWORK_GRACE } from '../src/protocol/pacing.ts';
import { ABANDONED_TTL, AWAY_GRACE, EMPTY_ROOM_TTL, LOBBY_GRACE, newRoomState, RoomCore, type RoomPorts, type RoomState } from '../src/server/room-core.ts';
import { World, type Client } from './world.ts';
import { cardId, rig, say, skill } from './helpers.ts';

let w: World;
beforeEach(() => {
  w = new World(8);
});

describe('a whole match', () => {
  it('one person and three bots, unranked', () => {
    const an = w.join('an');
    w.tell('an', { t: 'start' });
    expect(an.room.seats.map((s) => s.kind)).toEqual(['human', 'bot', 'bot', 'bot']);
    w.play(['an'], () => {
      expect(an.table).toEqual(w.truth(0));
      return false;
    });
    expect(an.table!.winner).not.toBeNull();
    expect(an.room).toMatchObject({ playing: false, ranked: false });
    expect(an.room.results).toHaveLength(4);
    expect(an.room.results![0]!.seat).toBe(an.table!.winner);
    expect(w.reports).toEqual([]);
  });

  it('four people, asleep between every message, all seeing the same game', () => {
    const ids = ['an', 'binh', 'chi', 'dung'];
    for (const id of ids) w.join(id, id === 'dung');
    w.tell('an', { t: 'start' });
    w.play(ids, () => {
      ids.forEach((id, seat) => expect(w.clients.get(id)!.table).toEqual(w.truth(seat)));
      return false;
    });
    const [report] = w.reports;
    expect(report!.players.map((p) => p.userId).sort()).toEqual(['an', 'binh', 'chi', null].sort()); // guests are not recorded
    expect(report!.players[0]!.points).toBe(Math.max(...report!.players.map((p) => p.points)));
    // Straight into another one, with scores back at zero.
    w.tell('an', { t: 'start' });
    expect(w.clients.get('binh')!.room.results).toBeNull();
    expect(w.clients.get('binh')!.table!.round).toBe(1);
  });
});

describe('the clock', () => {
  it('starts only after the animations have played', () => {
    const an = w.join('an');
    w.tell('an', { t: 'start' });
    const [clock] = an.waiting.clocks;
    const spare = clock!.endsIn - (an.animation + clock!.ms + NETWORK_GRACE);
    expect(spare).toBeGreaterThanOrEqual(0); // other players may be shown a little more than you
    expect(spare).toBeLessThan(3000);
  });

  it('answers for someone who lets it run out', () => {
    w.join('an');
    const binh = w.join('binh');
    w.tell('an', { t: 'start' });
    w.play(['an', 'binh'], () => binh.waiting.asks[0]?.kind === 'action' && !binh.waiting.asks[0].battle.length);
    const { id } = binh.waiting.asks[0]!;
    w.wait(binh.waiting.clocks[0]!.endsIn - 1);
    expect(binh.waiting.asks[0]!.id).toBe(id);
    w.wait(1);
    expect(binh.waiting.asks[0]?.id).not.toBe(id);
    expect(binh.table!.seats[1]!.status).not.toBe('acting');
  });
});

describe('the time to answer', () => {
  const clockOf = (client: Client) => client.waiting.clocks[0]!;

  it('is the rules\' own unless the leader stretches it, and then everybody gets the same', () => {
    const an = w.join('an');
    const binh = w.join('binh');
    expect(an.room.askTime).toBe(1);
    expect(w.tell('binh', { t: 'options', askTime: 3 })).toBe(false);
    expect(w.tell('an', { t: 'options', askTime: 2 })).toBe(true);
    expect([binh.room.askTime, binh.room.shuffleSkills]).toEqual([2, true]);
    w.tell('an', { t: 'start' });
    w.play(['an', 'binh'], () => binh.waiting.asks[0]?.kind === 'action');
    expect(clockOf(binh).ms).toBe(120_000);
    expect(clockOf(an)).toEqual(clockOf(binh));
    expect(clockOf(an).endsIn).toBeGreaterThan(120_000);
    const { id } = binh.waiting.asks[0]!;
    w.wait(120_000);
    expect(binh.waiting.asks[0]!.id).toBe(id);
    w.wait(clockOf(binh).endsIn - 120_000);
    expect(binh.waiting.asks[0]?.id).not.toBe(id);
  });

  it('can change in the middle of a match, for whoever is being asked too', () => {
    const an = w.join('an');
    const binh = w.join('binh');
    w.tell('an', { t: 'start' });
    w.play(['an', 'binh'], () => binh.waiting.asks[0]?.kind === 'action');
    const { id } = binh.waiting.asks[0]!;
    w.wait(clockOf(binh).endsIn - 1000);
    expect(w.tell('binh', { t: 'options', askTime: 3 })).toBe(false);
    expect(w.tell('an', { t: 'options', askTime: 0.5 })).toBe(true);
    expect(an.waiting.clocks).toEqual([{ seat: 1, kind: 'action', skill: null, endsIn: 30_000 + NETWORK_GRACE, ms: 30_000 }]);
    expect(binh.waiting.clocks).toEqual(an.waiting.clocks);
    expect(binh.waiting.asks[0]!.id).toBe(id);
    expect(w.tell('an', { t: 'options', shuffleSkills: false })).toBe(false); // the rules of a running match stand
    w.wait(30_000 + NETWORK_GRACE);
    expect(binh.waiting.asks[0]?.id).not.toBe(id);
  });

  it('accepts only the choices on offer', () => {
    for (const askTime of [0, 0.1, 4, -1, '2', null]) expect(parseClientMessage(JSON.stringify({ t: 'options', askTime }))).toBeNull();
    expect(parseClientMessage('{"t":"options","askTime":1.5}')).toEqual({ t: 'options', askTime: 1.5 });
  });

  it('is what the rules say in a room saved before it could be chosen', () => {
    w.join('an');
    const { askTime: _, ...older } = structuredClone(w.core.save());
    const core = new RoomCore(older as RoomState, { ...({} as RoomPorts), send: () => {} });
    expect(core.state.askTime).toBe(1);
  });
});

describe('the points that win a match', () => {
  const played = () => w.truthful().state.rules.winPoints;

  it('are what the rules say, unless the leader chooses otherwise, and everybody hears of it', () => {
    const an = w.join('an');
    const binh = w.join('binh');
    expect([an.room.winPoints, binh.room.winPoints]).toEqual([15, 15]);
    expect(w.tell('binh', { t: 'options', winPoints: 20 })).toBe(false);
    expect(w.tell('an', { t: 'options', winPoints: 20 })).toBe(true);
    expect([an.room.winPoints, binh.room.winPoints]).toEqual([20, 20]);
    expect(an.room).toMatchObject({ shuffleSkills: true, askTime: 1 });
    w.tell('an', { t: 'options', askTime: 2 });
    expect(w.join('chi').room).toMatchObject({ winPoints: 20, askTime: 2 });
    w.tell('an', { t: 'start' });
    expect(played()).toBe(20);
  });

  it('stay what they are until the match is over', () => {
    const an = w.join('an');
    w.join('binh');
    w.tell('an', { t: 'options', winPoints: 10 });
    w.tell('an', { t: 'start' });
    expect(w.tell('an', { t: 'options', winPoints: 30 })).toBe(false);
    expect(w.tell('an', { t: 'options', winPoints: 30, askTime: 2 })).toBe(false);
    expect([an.room.winPoints, an.room.askTime, played()]).toEqual([10, 1, 10]);
    expect(w.tell('an', { t: 'options', winPoints: 10, askTime: 2 })).toBe(true); // that is what they are
    w.play(['an', 'binh']);
    expect(w.tell('an', { t: 'options', winPoints: 30 })).toBe(true);
    expect(an.room.winPoints).toBe(30);
    w.tell('an', { t: 'start' });
    expect(played()).toBe(30);
  });

  it.each([10, 30])('end a match at %i, and not before everyone has been the host equally often', (winPoints) => {
    const decided = (points: number[]): boolean => {
      const [best, second] = points.toSorted((a, b) => b - a) as [number, number];
      return best >= winPoints && best > second;
    };
    let early = 0;
    for (let seed = 1; seed <= 4; seed++) {
      w = new World(seed, { sleepy: false });
      const an = w.join('an');
      w.tell('an', { t: 'options', winPoints });
      w.tell('an', { t: 'start' });
      const points = () => an.table!.seats.map((s) => s.points);
      let overtime = false;
      let round = 1;
      w.play(['an'], () => {
        if (an.table!.round === round) return false;
        // Another round has begun, so nobody has won after the last one.
        if (round % 4 === 0) expect(decided(points())).toBe(false);
        else if (decided(points()) && !overtime) early++;
        overtime ||= round % 4 === 0 && Math.max(...points()) >= winPoints;
        round = an.table!.round;
        return false;
      });
      expect(decided(points())).toBe(true);
      expect(points()[an.table!.winner!]).toBe(Math.max(...points()));
      expect(overtime || round % 4 === 0).toBe(true);
    }
    expect(early).toBeGreaterThan(0); // somebody had enough, and the others still got to be the host
  });

  it('can only be one of those on offer', () => {
    expect(WIN_POINTS).toEqual({ least: 10, most: 30 });
    for (const winPoints of [9, 31, 0, -15, 15.5, '15', null]) {
      expect(parseClientMessage(JSON.stringify({ t: 'options', winPoints })), `${winPoints}`).toBeNull();
      expect(v.safeParse(NewRoom, { winPoints }).success, `${winPoints}`).toBe(false);
    }
    for (const winPoints of [10, 15, 30]) expect(parseClientMessage(JSON.stringify({ t: 'options', winPoints }))).toEqual({ t: 'options', winPoints });
  });

  it('come with a new room, or are what the rules say', () => {
    expect(v.parse(NewRoom, {})).toEqual({ askTime: 1, winPoints: 15 });
    const wish = v.parse(NewRoom, { askTime: 0.5, winPoints: 25 });
    expect(newRoomState('ABCDE', w.now, wish)).toMatchObject({ askTime: 0.5, winPoints: 25 });
    expect(newRoomState('ABCDE', w.now)).toMatchObject({ askTime: 1, winPoints: 15 });
  });

  it('are what the rules say in a room saved before they could be chosen', () => {
    w.join('an');
    const { winPoints: _, ...older } = structuredClone(w.core.save());
    const core = new RoomCore(older as RoomState, { ...({} as RoomPorts), send: () => {} });
    expect(core.state.winPoints).toBe(15);
  });
});

describe('dropping out', () => {
  const twoPlaying = () => {
    w.join('an');
    const binh = w.join('binh');
    w.tell('an', { t: 'start' });
    w.play(['an', 'binh'], () => binh.waiting.asks.some((a) => a.kind !== 'draft'));
    return binh;
  };

  it('a bot steps in after a grace period, and the player can come back', () => {
    const binh = twoPlaying();
    const { id } = binh.waiting.asks[0]!;
    w.drop('binh');
    expect(w.clients.get('an')!.room.seats[1]).toMatchObject({ kind: 'human', online: false });
    w.wait(AWAY_GRACE - 1);
    expect(w.clients.get('an')!.waiting.clocks[0]!.seat).toBe(1);
    w.wait(1);
    w.join('binh');
    expect(binh.room.seats[1]!.online).toBe(true);
    expect(binh.waiting.asks.find((a) => a.id === id)).toBeUndefined();
    expect(binh.table).toEqual(w.truth(1));
    w.play(['an', 'binh']);
  });

  it('coming back in time keeps the question', () => {
    const binh = twoPlaying();
    const { id } = binh.waiting.asks[0]!;
    w.drop('binh');
    w.wait(AWAY_GRACE - 1000);
    w.join('binh');
    w.wait(5000);
    expect(binh.waiting.asks[0]!.id).toBe(id);
  });

  it('the match waits when every player is gone, then gives the full time again', () => {
    const an = w.join('an');
    w.tell('an', { t: 'start' });
    const { id } = an.waiting.asks[0]!;
    w.drop('an');
    w.wait(EMPTY_ROOM_TTL - 1);
    w.join('an');
    expect(an.waiting.asks[0]!.id).toBe(id);
    expect(an.waiting.clocks[0]!.endsIn).toBe(an.waiting.clocks[0]!.ms + NETWORK_GRACE);
  });

  it('leaving on purpose hands over to a bot at once, and the door stays open', () => {
    const binh = twoPlaying();
    const { id } = binh.waiting.asks[0]!;
    w.tell('binh', { t: 'leave' });
    expect(binh.closed).toBe(CLOSE.left);
    expect(w.clients.get('an')!.waiting.clocks.every((c) => c.seat !== 1)).toBe(true);
    w.join('binh');
    expect(binh.room.you).toBe(1);
    expect(binh.waiting.asks.some((a) => a.id === id)).toBe(false);
  });
});

describe('watching', () => {
  it('a late joiner sees only what is face-up, then gets a seat', () => {
    w.join('an');
    w.join('binh');
    w.tell('an', { t: 'start' });
    const chi = w.join('chi');
    expect(chi.room.you).toBeNull();
    const spy = (): void => {
      expect(chi.table).toEqual(w.truth(4));
      expect(chi.waiting.asks).toEqual([]);
    };
    spy();
    w.play(['an', 'binh'], () => (spy(), false));
    expect(chi.room.you).toBe(2);
  });

  it('calls the match off if only spectators are left', () => {
    w.join('an');
    w.tell('an', { t: 'start' });
    const chi = w.join('chi');
    w.drop('an');
    w.wait(ABANDONED_TTL);
    expect(chi.room).toMatchObject({ playing: false, you: 0, leader: 0 });
  });
});

describe('skipping reactions', () => {
  it('passes at once, and is switched off by the next turn', () => {
    const an = w.join('an');
    w.tell('an', { t: 'start' });
    w.play(['an'], () => an.waiting.asks[0]?.kind === 'react');
    const { id } = an.waiting.asks[0]!;
    w.tell('an', { t: 'autoPass', on: true });
    expect(an.waiting.asks.some((a) => a.id === id)).toBe(false);
    const turns = an.log.filter((t) => t === 'turnStarted').length;
    w.play(['an'], () => an.log.filter((t) => t === 'turnStarted').length > turns);
    expect(an.waiting.autoPass).toBe(false);
  });
});

describe('the lobby', () => {
  it('only the leader starts and changes options, and the lead passes on', () => {
    const an = w.join('an');
    const binh = w.join('binh');
    expect([an.room.leader, binh.room.leader, binh.room.you]).toEqual([0, 0, 1]);
    expect(w.tell('binh', { t: 'start' })).toBe(false);
    expect(w.tell('binh', { t: 'options', shuffleSkills: false })).toBe(false);
    w.tell('an', { t: 'leave' });
    expect(binh.room.leader).toBe(1);
    expect(w.tell('binh', { t: 'options', shuffleSkills: false })).toBe(true);
    w.tell('binh', { t: 'start' });
    w.play(['binh'], () => (binh.table?.round ?? 0) >= 2);
    const skills = binh.table!.seats.map((s) => s.skill);
    w.play(['binh'], () => binh.table!.round >= 3);
    expect(binh.table!.seats.map((s) => s.skill)).toEqual(skills);
  });

  it('frees the seat of someone who went away, but not right away', () => {
    const an = w.join('an');
    w.join('binh');
    w.drop('binh');
    w.wait(LOBBY_GRACE - 1);
    expect(an.room.seats[1]!.kind).toBe('human');
    w.wait(1);
    expect(an.room.seats[1]!.kind).toBe('empty');
  });

  it('seats four and lets the fifth watch, up to a limit', () => {
    for (let i = 0; i < 16; i++) w.join(`p${i}`);
    expect(w.clients.get('p3')!.room.you).toBe(3);
    expect(w.clients.get('p4')!.room).toMatchObject({ you: null, watching: 12 });
    expect(w.join('late').closed).toBe(CLOSE.full);
    w.tell('p1', { t: 'leave' });
    expect(w.clients.get('p4')!.room.you).toBe(1);
  });

  it('expires once it has been empty for a while', () => {
    w.join('an');
    w.drop('an');
    w.wait(EMPTY_ROOM_TTL - 1);
    expect(w.core.expired(w.now)).toBe(false);
    w.wait(1);
    expect(w.core.expired(w.now)).toBe(true);
  });
});

it('ignores anything that is not a well-formed message', () => {
  for (const junk of [
    '', '{', 'null', '[]', '{"t":"nope"}', '{"t":"start","extra":1}', '{"t":"answer","ask":-1,"answer":{"do":"hit"}}',
    '{"t":"answer","ask":1,"answer":{"do":"battle","seat":9}}', '{"t":"answer","ask":1,"answer":{"do":"skill"}}',
    '{"t":"emote","id":"<b>"}', `{"t":"start"${' '.repeat(2000)}}`, new ArrayBuffer(8),
  ]) {
    expect(parseClientMessage(junk)).toBeNull();
  }
  expect(parseClientMessage('{"t":"start"}')).toEqual({ t: 'start' });
});

it('reads answers with more than one part, and no half of one', () => {
  const read = (choice: unknown) => parseClientMessage(JSON.stringify({ t: 'answer', ask: 1, answer: { do: 'pick', choice } }));
  const fine = [
    { kind: 'exchange', give: [7], take: [0], top: [1, 2], bottom: [0] },
    { kind: 'swap', give: [7, 8], take: [9, 10] },
    { kind: 'seats', seats: [1] },
    { kind: 'seats', seats: [1], times: 2 },
    ...['court', 'top', 'bottom'].map((mode) => ({ kind: 'mode', mode })),
  ];
  for (const choice of fine) expect(read(choice)).toEqual({ t: 'answer', ask: 1, answer: { do: 'pick', choice } });
  for (const choice of [
    { kind: 'exchange', give: [7], take: [0] }, // from a page that is older than the second row
    { kind: 'exchange', give: [7], take: [0], top: [1.5], bottom: [] },
    { kind: 'swap', give: [7] },
    { kind: 'swap', give: ['7'], take: [9] },
    { kind: 'swap', give: Array.from({ length: 25 }, (_, i) => i), take: [] },
    { kind: 'seats', seats: [1], times: 0 },
    { kind: 'seats', seats: [1], times: 1.5 },
    { kind: 'mode', mode: 'middle' },
  ]) expect(read(choice), JSON.stringify(choice)).toBeNull();
});

it('tells somebody who reloads what they know of the deck, and nobody else', () => {
  const w = new World(1);
  for (const id of ['an', 'binh']) w.join(id);
  w.tell('an', { t: 'start' });
  const match = rig({ hands: ['TS 8S', '5H 6H', 'TD 4D', 'TC 9C'], skills: ['gatGio', 'traHang', 'hackNao', 'traHang'] });
  say(match, 0, skill(cardId(match, 0, 'TS')));
  w.deal(match);
  const known = (id: string) => (JSON.parse(w.clients.get(id)!.raw.findLast((m) => m.startsWith('{"t":"sync"'))!) as { foreseen?: unknown }).foreseen;
  expect(known('an')).toEqual([{ rank: 10, suit: 'S' }]);
  expect(known('binh')).toBeUndefined();
});
