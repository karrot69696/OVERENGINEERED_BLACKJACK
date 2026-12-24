import { beforeEach, describe, expect, it } from 'vitest';
import { applyEvent, botAnswer, Match, viewOf, type Answer, type Table } from '../src/engine/index.ts';
import { CLOSE, parseClientMessage, type ClientMessage, type RoomView, type ServerMessage, type Waiting } from '../src/protocol/messages.ts';
import { durationOf, NETWORK_GRACE } from '../src/protocol/pacing.ts';
import {
  ABANDONED_TTL, AWAY_GRACE, EMPTY_ROOM_TTL, LOBBY_GRACE, newRoomState, RoomCore, type MatchReport, type RoomPorts, type RoomState,
} from '../src/server/room-core.ts';
import { dice } from './simulate.ts';

/** A browser reduced to what matters: it knows only what it was sent. */
class Client {
  room!: RoomView;
  table: Table | null = null;
  waiting: Waiting = { asks: [], clocks: [], autoPass: false };
  closed: number | null = null;
  animation = 0;
  log: string[] = [];

  take(m: ServerMessage): void {
    if (m.t === 'room') this.room = m.room;
    if (m.t === 'sync') [this.table, this.waiting] = [structuredClone(m.table), m.waiting];
    if (m.t === 'events') {
      for (const e of m.events) {
        applyEvent(this.table!, structuredClone(e));
        this.log.push(e.t);
      }
      this.animation = m.events.reduce((sum, e) => sum + durationOf(e), 0);
      this.waiting = m.waiting;
    }
  }
}

class World {
  now = 1_000_000;
  clients = new Map<string, Client>();
  reports: MatchReport[] = [];
  random: () => number;
  core: RoomCore;
  sleepy: boolean;
  #ports: RoomPorts;

  constructor(seed: number, sleepy = true) {
    this.random = dice(seed);
    this.sleepy = sleepy;
    this.#ports = {
      send: (id, m) => this.clients.get(id)!.take(JSON.parse(JSON.stringify(m))),
      close: (id, code) => (this.clients.get(id)!.closed = code),
      finished: (r) => this.reports.push(r),
      random: this.random,
      key: () => Array.from({ length: 8 }, () => Math.floor(this.random() * 2 ** 32)),
      newId: () => 'match',
    };
    this.core = new RoomCore(newRoomState('ABCDE', this.now), this.#ports);
  }

  /** Every call may be the last before the room is evicted, so rebuild it from JSON each time. */
  #after(): void {
    const wake = this.core.nextWake();
    if (wake !== null && wake <= this.now) throw new Error('the alarm would fire forever');
    if (this.sleepy) this.core = new RoomCore(JSON.parse(JSON.stringify(this.core.save())) as RoomState, this.#ports);
  }

  join(id: string, guest = false): Client {
    const client = this.clients.get(id) ?? new Client();
    client.closed = null;
    this.clients.set(id, client);
    this.core.join({ id, name: id, portrait: 'hero-1', guest }, this.now);
    this.#after();
    return client;
  }

  drop(id: string): void {
    this.core.drop(id, this.now);
    this.#after();
  }

  tell(id: string, message: ClientMessage): boolean {
    const changed = this.core.receive(id, parseClientMessage(JSON.stringify(message))!, this.now);
    this.#after();
    return changed;
  }

  wait(ms: number): void {
    const end = this.now + ms;
    for (let wake = this.core.nextWake(); wake !== null && wake <= end; wake = this.core.nextWake()) {
      this.now = Math.max(this.now, wake);
      if (this.core.expired(this.now)) break;
      this.core.tick(this.now);
      this.#after();
    }
    this.now = end;
  }

  /** The table as the server says this viewer should see it. */
  truth(viewer: number): Table {
    return viewOf(Match.restore(structuredClone(this.core.save().match!.save)).state, viewer);
  }

  /** Someone answers their first open question the way the bot would, from what their browser knows. */
  answer(id: string, answer?: Answer): boolean {
    const client = this.clients.get(id)!;
    const ask = client.waiting.asks[0];
    if (!ask) return false;
    return this.tell(id, { t: 'answer', ask: ask.id, answer: answer ?? botAnswer(ask, client.table!, this.random) });
  }

  /** Everyone plays until the match ends or `until` says stop. */
  play(ids: string[], until: () => boolean = () => false): void {
    for (let i = 0; i < 5000; i++) {
      if (!this.core.state.match || until()) return;
      const waiting = ids.filter((id) => this.clients.get(id)!.waiting.asks.length > 0);
      if (waiting.length === 0) throw new Error('nobody is being asked anything');
      this.now += 1500;
      if (!this.answer(waiting[Math.floor(this.random() * waiting.length)]!)) throw new Error('answer refused');
    }
    throw new Error('match never ended');
  }
}

let w: World;
beforeEach(() => {
  w = new World(7);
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

describe('dropping out', () => {
  const twoPlaying = () => {
    w.join('an');
    const binh = w.join('binh');
    w.tell('an', { t: 'start' });
    w.play(['an', 'binh'], () => binh.waiting.asks.length > 0);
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
