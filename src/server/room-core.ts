/**
 * One room: who is in it, who is asked what, and when time runs out.
 *
 * This is plain logic with no Cloudflare in it. The clock comes in as `now`,
 * messages go out through `ports`, and the whole state is one JSON value, so
 * the room can be put to sleep and woken at any point and tested directly.
 *
 * Time works like this. A batch of events takes a known time to play out on
 * screen, so the room adds that up in `busyUntil`, and a question's clock only
 * starts then. Bots answer at once. Their thinking time is just another event.
 */
import {
  botAnswer,
  emptyTable,
  Match,
  newMatchState,
  timeoutAnswer,
  viewOf,
  type Answer,
  type Ask,
  type Emission,
  type MatchSave,
  type Rules,
  type Seat,
  type Tally,
} from '../engine/index.ts';
import { finalScores, settleTurn } from '../engine/minigames/arena.ts';
import { LATE_MS, type Turn } from '../engine/minigames/grid.ts';
import { isRace } from '../engine/minigames/index.ts';
import { metresOf, reach, stepsIn, type Runner } from '../engine/minigames/runner.ts';
import {
  CLOSE,
  SEATS,
  type AskTime,
  type ClientMessage,
  type Result,
  type Rig,
  type RoomView,
  type ServerMessage,
  type Waiting,
} from '../protocol/messages.ts';
import { durationOf, NETWORK_GRACE } from '../protocol/pacing.ts';
import { PORTRAIT_IDS } from '../protocol/portraits.ts';

/** A dropped player gets this long to come back before a bot plays for them. */
export const AWAY_GRACE = 7_000;
/** In the lobby there is no hurry, but an abandoned seat should free up. */
export const LOBBY_GRACE = 45_000;
/** A room nobody is connected to is deleted after this long. */
export const EMPTY_ROOM_TTL = 10 * 60_000;
/** If only spectators are left, they wait this long before the match is called off. */
export const ABANDONED_TTL = 90_000;
const MAX_PEOPLE = 16;
const EMOTE_GAP = 1_200;
/** Steps a cube may be ahead of our clock: a browser's runs a little differently. */
const AHEAD = 15;

export interface Person {
  id: string;
  name: string;
  portrait: string;
  guest: boolean;
}

interface Member extends Person {
  seat: Seat | null;
  /** When their connection dropped. null while connected. */
  awaySince: number | null;
  autoPass: boolean;
}

interface Look {
  name: string;
  portrait: string;
}

export interface RoomState {
  code: string;
  shuffleSkills: boolean;
  /** Stretches or shortens every time to answer. */
  askTime: AskTime;
  /** In order of arrival. The first one seated and online leads the room. */
  members: Member[];
  match: {
    id: string;
    startedAt: number;
    save: MatchSave;
    /** Whose result this is, seat by seat. null for bots. Fixed at the start. */
    players: (Person | null)[];
    bots: Look[];
  } | null;
  busyUntil: number;
  /** When each open question runs out, by ask id. */
  deadlines: Record<number, number>;
  /**
   * When a disguise's prompt really closes, by ask id, and how long it was open.
   * Only its owner is told. The table sees the usual time, or the difference would give them away.
   */
  decoys?: Record<number, { ends: number; ms: number }>;
  /** In a race: the last believable report from each player, by ask id. */
  runs?: Record<number, Runner>;
  /** On a board: every turn of each player, by ask id. Everything else follows from those. */
  turns?: Record<number, Turn[]>;
  /** See the message `rig`. */
  rig?: Rig | null;
  results: Result[] | null;
  ranked: boolean;
  /** Since when nothing can happen here: nobody connected, or a match with no players connected. */
  idleSince: number | null;
}

export interface MatchReport {
  id: string;
  code: string;
  startedAt: number;
  endedAt: number;
  rounds: number;
  /** Best first. */
  players: { seat: Seat; userId: string | null; name: string; bot: boolean; points: number; tally: Tally }[];
}

export interface RoomPorts {
  send(personId: string, message: ServerMessage): void;
  close(personId: string, code: number): void;
  finished(report: MatchReport): void;
  random(): number;
  /** Fresh secret randomness for shuffling. */
  key(): number[];
  newId(): string;
  /** True on the computer the game is made on, and nowhere else. */
  testing: boolean;
}

const BOTS = [
  'Bot Tám Lạng',
  'Bot Cà Khịa',
  'Bot Bà Tám',
  'Bot Chủ Tịch',
  'Bot Hên Xui',
  'Bot Tất Tay',
];

export function newRoomState(code: string, now: number, askTime: AskTime = 1): RoomState {
  return {
    code,
    shuffleSkills: true,
    askTime,
    members: [],
    match: null,
    busyUntil: 0,
    deadlines: {},
    results: null,
    ranked: false,
    idleSince: now,
  };
}

export class RoomCore {
  readonly state: RoomState & Required<Pick<RoomState, 'decoys' | 'runs' | 'turns'>>;
  readonly #ports: RoomPorts;
  #match: Match | null;
  #lastEmote = new Map<string, number>();

  constructor(state: RoomState, ports: RoomPorts) {
    this.state = { ...state, askTime: state.askTime ?? 1, decoys: state.decoys ?? {}, runs: state.runs ?? {}, turns: state.turns ?? {} }; // rooms saved before these existed lack them
    this.#ports = ports;
    this.#match = state.match && Match.restore(state.match.save);
  }

  /** The state to write down. Shares memory with the room, so store it right away. */
  save(): RoomState {
    if (this.state.match && this.#match) this.state.match.save = this.#match.save();
    return this.state;
  }

  // ----------------------------------------------------------- connections

  join(person: Person, now: number): void {
    const { state } = this;
    let member = this.#member(person.id);
    if (!member) {
      if (state.members.length >= MAX_PEOPLE) return this.#ports.close(person.id, CLOSE.full);
      member = { ...person, seat: null, awaySince: null, autoPass: false };
      state.members.push(member);
    }
    const wasPaused = this.#paused();
    Object.assign(member, { name: person.name, portrait: person.portrait, awaySince: null });
    this.#fillSeats();
    this.#noteIdle(now);
    this.#sendRoom();
    this.#sendTable(member, now);
    if (wasPaused && !this.#paused()) {
      state.busyUntil = now;
      state.deadlines = {};
      state.decoys = {};
      [state.runs, state.turns] = [{}, {}]; // a minigame starts over
      this.#advance(now);
    }
  }

  drop(personId: string, now: number): void {
    const member = this.#member(personId);
    if (!member || member.awaySince !== null) return;
    member.awaySince = now;
    this.#noteIdle(now);
    this.#sendRoom();
  }

  /** After a restart, sockets may have gone without a close event. */
  reconcile(connected: ReadonlySet<string>, now: number): void {
    for (const m of [...this.state.members]) if (!connected.has(m.id)) this.drop(m.id, now);
  }

  // -------------------------------------------------------------- messages

  /** Returns true when the room changed and must be saved, and 'soon' when that can wait for a few seconds. */
  receive(personId: string, message: ClientMessage, now: number): boolean | 'soon' {
    const member = this.#member(personId);
    if (!member) return false;
    const { state } = this;
    const leads = this.#leader() === member;

    switch (message.t) {
      case 'answer': {
        const ask = this.#match?.asks.find((a) => a.id === message.ask && a.seat === member.seat);
        if (!ask || !this.#match!.submit(ask.id, message.answer)) return false;
        this.#advance(now);
        return true;
      }
      case 'autoPass':
        if (member.autoPass === message.on) return false;
        member.autoPass = message.on;
        this.#advance(now);
        return true;
      case 'options': {
        const { shuffleSkills = state.shuffleSkills, askTime = state.askTime } = message;
        // The time can change halfway through a match, the rules of the match cannot.
        if (!leads || (state.match && shuffleSkills !== state.shuffleSkills)) return false;
        state.shuffleSkills = shuffleSkills;
        if (askTime !== state.askTime) {
          state.askTime = askTime;
          // Whoever is being asked right now gets the whole new time. A minigame always takes as long as it takes.
          if (!this.#match?.table.minigame) state.deadlines = {};
        }
        this.#sendRoom();
        this.#advance(now);
        return true;
      }
      case 'start':
        if (!leads || state.match) return false;
        this.#start(now);
        return true;
      case 'leave':
        this.#leave(member, now);
        return true;
      case 'emote':
        if (member.seat !== null && now - (this.#lastEmote.get(member.id) ?? 0) >= EMOTE_GAP) {
          this.#lastEmote.set(member.id, now);
          this.#broadcast({ t: 'emote', seat: member.seat, id: message.id });
        }
        return false;
      case 'run':
      case 'turn': {
        const ask = this.#match?.asks.find((a) => a.id === message.ask && a.seat === member.seat && a.kind === 'game');
        if (!ask) return false;
        return message.t === 'run' ? this.#follow(ask, message.run, now) : this.#turn(ask, message.turn, now);
      }
      case 'rig':
        if (!this.#ports.testing || !leads || state.match) return false;
        state.rig = message.rig;
        this.#sendRoom();
        return true;
      case 'sync':
        this.#sendTable(member, now);
        return false;
    }
  }

  // ------------------------------------------------------------------ time

  /** Call when `nextWake` comes due. Calling early or twice does no harm. */
  tick(now: number): void {
    const match = this.#match;
    if (!match) return this.#freeAbandonedSeats(now - LOBBY_GRACE);
    if (this.#paused()) {
      if (this.#online() && now >= this.state.idleSince! + ABANDONED_TTL) this.#endMatch(now);
      return;
    }
    let scores: number[] | undefined; // once for everybody, because on a board they hang together
    for (const ask of match.asks) {
      if (now >= this.#closes(ask)) match.submit(ask.id, ask.kind === 'game' ? { do: 'score', score: (scores ??= this.#scores())[ask.seat]! } : timeoutAnswer(ask, this.#ports.random));
    }
    this.#advance(now);
  }

  /** What everyone has reached in a minigame when time is up, seat by seat. Whoever is not here has nothing. */
  #scores(): number[] {
    const { state } = this;
    const { asks, table } = this.#match!;
    const known = <T>(kept: Record<number, T>): (T | undefined)[] => table.seats.map((_, seat) => kept[asks.find((a) => a.seat === seat)?.id ?? -1]);
    const reached = isRace(table.minigame!)
      ? known(state.runs).map((run) => (run ? metresOf(run) : 0))
      : finalScores(table.minigame!, table.seats.map((_, seat) => !this.#playerAt(seat)), known(state.turns).map((turns) => turns ?? []));
    return reached.map((score, seat) => (typeof this.#playerAt(seat)?.awaySince === 'number' ? 0 : score));
  }

  /** Milliseconds since a minigame started. */
  #elapsed(ask: Ask, now: number): number {
    return now - this.state.deadlines[ask.id]! + NETWORK_GRACE + this.#match!.table.minigame!.playMs;
  }

  /**
   * A player's browser says where their cube is in a race. It moves the cube itself, so all we can tell is whether that is
   * possible: nobody gets further than somebody who never crashes.
   */
  #follow(ask: Ask, run: Runner, now: number): boolean | 'soon' {
    const { state } = this;
    const minigame = this.#match!.table.minigame!;
    if (!isRace(minigame)) return false;
    const before = state.runs[ask.id];
    const end = stepsIn(minigame.playMs);
    const inTime = run.tick <= Math.min(end, stepsIn(this.#elapsed(ask, now)) + AHEAD) && run.tick >= (before?.tick ?? 0);
    const farEnough = run.best <= reach(minigame.game, run.tick) + 0.01 && run.best >= (before?.best ?? 0) && run.x <= run.best;
    if (!inTime || !farEnough) return false;
    state.runs[ask.id] = run;
    for (const m of state.members) {
      if (m.awaySince === null && m.seat !== ask.seat) this.#ports.send(m.id, { t: 'run', seat: ask.seat, run });
    }
    if (run.tick < end) return 'soon';
    this.#match!.submit(ask.id, { do: 'score', score: metresOf(run) });
    this.#advance(now);
    return true;
  }

  /** Somebody turns on a board. From when on that counts is decided here, and everyone is told, whoever did it included. */
  #turn(ask: Ask, wish: Turn, now: number): false | 'soon' {
    const minigame = this.#match!.table.minigame!;
    if (isRace(minigame)) return false;
    const turns = this.state.turns[ask.id] ?? [];
    const turn = settleTurn(minigame, turns, wish, this.#elapsed(ask, now));
    if (!turn) return false;
    this.state.turns[ask.id] = [...turns, turn];
    this.#broadcast({ t: 'turn', seat: ask.seat, turn });
    return 'soon';
  }

  /** When the server stops waiting for an answer. On a board that is as soon as no turn could count any more. */
  #closes(ask: Ask): number {
    const { minigame } = this.#match!.table;
    const early = minigame && !isRace(minigame) ? NETWORK_GRACE - LATE_MS : 0;
    return Math.min(this.state.deadlines[ask.id]! - early, this.state.decoys[ask.id]?.ends ?? Infinity);
  }

  /** True once the room has been empty long enough to delete. */
  expired(now: number): boolean {
    return !this.#online() && now >= (this.state.idleSince ?? now) + EMPTY_ROOM_TTL;
  }

  nextWake(): number | null {
    const { state } = this;
    if (state.idleSince !== null) return state.idleSince + (this.#online() ? ABANDONED_TTL : EMPTY_ROOM_TTL);
    const times = this.#match
      ? this.#match.asks.map((ask) => {
          const away = ask.kind === 'game' ? Infinity : (this.#playerAt(ask.seat)?.awaySince ?? Infinity);
          return Math.min(this.#closes(ask), away + AWAY_GRACE);
        })
      : state.members.flatMap((m) => (m.awaySince === null ? [] : m.awaySince + LOBBY_GRACE));
    return times.length > 0 ? Math.min(...times) : null;
  }

  // ----------------------------------------------------------------- match

  #start(now: number): void {
    const { state } = this;
    this.#freeAbandonedSeats(now - AWAY_GRACE); // someone reloading the page keeps their seat
    const players = Array.from({ length: SEATS }, (_, seat): Person | null => {
      const m = this.#playerAt(seat);
      return m ? { id: m.id, name: m.name, portrait: m.portrait, guest: m.guest } : null;
    });
    const mixed = <T>(all: readonly T[]): T[] =>
      all.map((one) => ({ one, order: this.#ports.random() })).sort((a, b) => a.order - b.order).map(({ one }) => one);
    const names = mixed(BOTS);
    const free = mixed(PORTRAIT_IDS.filter((id) => players.every((p) => p?.portrait !== id))); // nobody at the table looks like a bot
    this.#match = new Match(
      newMatchState({ seats: SEATS, key: this.#ports.key(), rules: { shuffleSkills: state.shuffleSkills, ...this.#rigged() } }),
    );
    state.match = {
      id: this.#ports.newId(),
      startedAt: now,
      save: this.#match.save(),
      players,
      bots: names.slice(0, SEATS).map((name, i): Look => ({ name, portrait: free[i]! })),
    };
    state.results = null;
    state.busyUntil = now;
    state.deadlines = {};
    this.#sendRoom();
    this.#broadcast({ t: 'sync', table: emptyTable(SEATS), waiting: { asks: [], clocks: [], autoPass: false } });
    this.#advance(now);
  }

  /** What somebody who is trying out the minigames wants to be different. */
  #rigged(): Partial<Rules> {
    const { deal = null, playMs, gifts } = this.state.rig ?? {};
    return {
      ...(deal && { rigged: deal === 'never' ? deal : { seat: this.#leader()!.seat!, game: deal === 'any' ? null : deal } }),
      ...(playMs && { minigameMs: playMs }),
      ...(gifts && { gifts }),
    };
  }

  /** Let bots and absent players answer until the table is waiting for a person. */
  #advance(now: number): void {
    const { state } = this;
    const match = this.#match;
    if (!match || this.#paused()) return;

    const output: Emission[] = [];
    const collect = (): void => {
      for (const emission of match.takeOutput()) {
        output.push(emission);
        if (emission.event.t === 'turnStarted' || emission.event.t === 'turnResumed') for (const m of state.members) m.autoPass = false;
      }
    };
    collect();
    for (let next = this.#nextInstant(now); next; next = this.#nextInstant(now)) {
      const { ask, answer } = next;
      if (answer.do !== 'pass' && answer.do !== 'score' && answer.do !== 'draft') {
        const event = { t: 'thinking', seat: ask.seat, ms: Math.round(500 + 700 * this.#ports.random()) } as const;
        output.push({ event, views: Array.from({ length: SEATS + 1 }, () => event) });
      }
      // A bot that gets it wrong must not freeze the room: the same question would come straight back.
      if (!match.submit(ask.id, answer)) match.submit(ask.id, timeoutAnswer(ask, this.#ports.random));
      collect();
    }

    state.busyUntil =
      Math.max(now, state.busyUntil) + Math.ceil(output.reduce((sum, { event }) => sum + durationOf(event), 0));
    state.deadlines = Object.fromEntries(
      match.asks.map((ask) => [ask.id, state.deadlines[ask.id] ?? state.busyUntil + this.#timeFor(ask) + NETWORK_GRACE]),
    );
    state.decoys = Object.fromEntries(
      match.asks.flatMap((ask) => ('decoy' in ask && ask.decoy ? [[ask.id, state.decoys[ask.id] ?? this.#pretend(match)]] : [])),
    );
    const open = <T>(kept: Record<number, T>): Record<number, T> => Object.fromEntries(match.asks.flatMap(({ id }) => (kept[id] ? [[id, kept[id]]] : [])));
    [state.runs, state.turns] = [open(state.runs), open(state.turns)];
    for (const m of state.members) {
      if (m.awaySince !== null) continue;
      const events = output.flatMap(({ views }) => views[m.seat ?? SEATS] ?? []);
      this.#ports.send(m.id, { t: 'events', events, waiting: this.#waiting(m, now) });
    }
    if (match.table.winner !== null) this.#finish(match, now);
  }

  #timeFor(ask: Ask): number {
    return ask.kind === 'game' ? ask.ms : ask.ms * this.state.askTime;
  }

  /** How long somebody in disguise seems to think about it. Not stretched by the room's waiting time, because nobody really does. */
  #pretend(match: Match): { ends: number; ms: number } {
    const [from, to] = match.state.rules.decoyMs;
    const ms = Math.round(from + (to - from) * this.#ports.random());
    return { ends: this.state.busyUntil + ms, ms };
  }

  /** The next question that need not wait for a person, with its answer. */
  #nextInstant(now: number): { ask: Ask; answer: Answer } | null {
    for (const ask of this.#match!.asks) {
      const player = this.#playerAt(ask.seat);
      const gone = player && player.awaySince !== null && now >= player.awaySince + AWAY_GRACE;
      // Nobody plays a minigame for somebody else, and what a bot has on a board is only known once everybody is done.
      if (ask.kind === 'game' && (player || !isRace(this.#match!.table.minigame!))) continue;
      if (!player || gone) {
        return { ask, answer: botAnswer(ask, viewOf(this.#match!.state, ask.seat), this.#ports.random) };
      }
      if (ask.kind === 'react' && ask.puppet === undefined && player.autoPass) return { ask, answer: { do: 'pass' } };
    }
    return null;
  }

  #finish(match: Match, now: number): void {
    const { state } = this;
    const { id, startedAt, players, bots } = state.match!;
    const { seats, winner, round } = match.table;
    const order = seats
      .map((_, seat) => seat)
      .sort((a, b) => Number(b === winner) - Number(a === winner) || seats[b]!.points - seats[a]!.points);
    state.results = order.map((seat) => ({
      seat,
      name: (players[seat] ?? bots[seat]!).name,
      portrait: (players[seat] ?? bots[seat]!).portrait,
      bot: players[seat] === null,
      points: seats[seat]!.points,
      tally: match.state.tally[seat]!,
    }));
    state.ranked = players.filter(Boolean).length >= 2;
    // A match between guests has nobody to remember it for.
    if (state.ranked && players.some((p) => p && !p.guest)) {
      this.#ports.finished({
        id,
        code: state.code,
        startedAt,
        endedAt: now,
        rounds: round,
        players: state.results.map(({ seat, name, bot, points, tally }) => {
          const person = players[seat];
          return { seat, name, bot, points, tally, userId: person && !person.guest ? person.id : null };
        }),
      });
    }
    this.#endMatch(now);
  }

  /** Back to the lobby. Players keep their seats and spectators take the free ones. */
  #endMatch(now: number): void {
    const { state } = this;
    this.#match = null;
    state.match = null;
    state.deadlines = {};
    state.decoys = {};
    [state.runs, state.turns] = [{}, {}];
    state.members = state.members.filter((m) => m.awaySince === null || now < m.awaySince + AWAY_GRACE);
    this.#fillSeats();
    this.#noteIdle(now);
    this.#sendRoom();
  }

  // ---------------------------------------------------------------- people

  #leave(member: Member, now: number): void {
    const { state } = this;
    if (state.match && member.seat !== null) {
      member.awaySince = now - AWAY_GRACE; // no need to wait for them
    } else {
      state.members = state.members.filter((m) => m !== member);
    }
    this.#ports.close(member.id, CLOSE.left);
    this.#fillSeats();
    this.#noteIdle(now);
    this.#sendRoom();
    this.#advance(now);
  }

  #freeAbandonedSeats(goneBefore: number): void {
    const { state } = this;
    const before = state.members.length;
    state.members = state.members.filter((m) => m.awaySince === null || m.awaySince > goneBefore);
    if (state.members.length === before) return;
    this.#fillSeats();
    this.#sendRoom();
  }

  /** Between matches, whoever is waiting takes the free seats. */
  #fillSeats(): void {
    if (this.state.match) return;
    for (const m of this.state.members) {
      if (m.seat !== null) continue;
      const free = Array.from({ length: SEATS }, (_, s) => s).find((s) => !this.#playerAt(s));
      if (free === undefined) return;
      m.seat = free;
    }
  }

  /** A match stops while nobody who is playing is connected. */
  #paused(): boolean {
    return this.#match !== null && !this.state.members.some((m) => m.seat !== null && m.awaySince === null);
  }

  #online(): boolean {
    return this.state.members.some((m) => m.awaySince === null);
  }

  #noteIdle(now: number): void {
    const idle = this.#paused() || !this.#online();
    this.state.idleSince = idle ? (this.state.idleSince ?? now) : null;
  }

  #member(id: string): Member | undefined {
    return this.state.members.find((m) => m.id === id);
  }

  #playerAt(seat: Seat): Member | undefined {
    return this.state.members.find((m) => m.seat === seat);
  }

  #leader(): Member | undefined {
    const seated = this.state.members.filter((m) => m.seat !== null);
    return seated.find((m) => m.awaySince === null) ?? seated[0];
  }

  // ---------------------------------------------------------------- output

  #sendRoom(): void {
    for (const m of this.state.members) {
      if (m.awaySince === null) this.#ports.send(m.id, { t: 'room', room: this.#roomFor(m) });
    }
  }

  #broadcast(message: ServerMessage): void {
    for (const m of this.state.members) if (m.awaySince === null) this.#ports.send(m.id, message);
  }

  #sendTable(member: Member, now: number): void {
    if (!this.#match) return;
    const table = viewOf(this.#match.state, member.seat ?? SEATS);
    this.#ports.send(member.id, { t: 'sync', table, waiting: this.#waiting(member, now) });
  }

  #waiting(member: Member, now: number): Waiting {
    const asks = this.#match?.asks ?? [];
    return {
      autoPass: member.autoPass,
      asks: asks.filter((a) => a.seat === member.seat),
      clocks: asks.map((a) => {
        const decoy = a.seat === member.seat ? this.state.decoys[a.id] : undefined;
        return {
          seat: a.seat,
          kind: a.kind,
          skill: 'skill' in a && typeof a.skill === 'string' ? a.skill : null,
          endsIn: (decoy ? decoy.ends + NETWORK_GRACE : (this.state.deadlines[a.id] ?? now)) - now,
          ms: decoy?.ms ?? this.#timeFor(a),
          ...(this.state.runs[a.id] && { run: this.state.runs[a.id] }),
          ...(this.state.turns[a.id] && { turns: this.state.turns[a.id] }),
        };
      }),
    };
  }

  #roomFor(member: Member): RoomView {
    const { state } = this;
    return {
      code: state.code,
      playing: state.match !== null,
      you: member.seat,
      leader: this.#leader()?.seat ?? null,
      seats: Array.from({ length: SEATS }, (_, seat) => {
        const player = this.#playerAt(seat);
        const look = player ?? state.match?.players[seat] ?? state.match?.bots[seat];
        if (!look) return { kind: 'empty', name: '', portrait: '', online: false };
        return {
          kind: player ? 'human' : 'bot',
          name: look.name,
          portrait: look.portrait,
          online: player ? player.awaySince === null : true,
        };
      }),
      watching: state.members.filter((m) => m.seat === null && m.awaySince === null).length,
      shuffleSkills: state.shuffleSkills,
      askTime: state.askTime,
      results: state.results,
      ranked: state.ranked,
      rig: state.rig ?? null,
    };
  }
}
