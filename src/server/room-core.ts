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
  answersTo,
  botAnswer,
  DEFAULT_RULES,
  emptyTable,
  foreseen,
  Match,
  newMatchState,
  timeoutAnswer,
  unpaidOf,
  viewOf,
  type Answer,
  type Ask,
  type Emission,
  type Face,
  type MatchSave,
  type Rules,
  type Seat,
  type SkillId,
  type Table,
  type TableAnswer,
  type TableEvent,
  type TableSeat,
  type Tally,
  type Unpaid,
} from '../engine/index.ts';
import { finalScores, settleTurn } from '../engine/minigames/arena.ts';
import { LATE_MS, type Turn } from '../engine/minigames/grid.ts';
import { isRace } from '../engine/minigames/index.ts';
import { metresOf, reach, stepsIn, type Runner } from '../engine/minigames/runner.ts';
import type { AgentCard } from '../protocol/agents.ts';
import {
  CHAT_GAP,
  CHAT_KEPT,
  CLOSE,
  NAME_MAX,
  plain,
  SEATS,
  type AskTime,
  type ChatLine,
  type ClientMessage,
  type Feedback,
  type NewRoom,
  type Opinion,
  type Result,
  type Rig,
  type RoomView,
  type ServerMessage,
  type Waiting,
} from '../protocol/messages.ts';
import { durationOf, NETWORK_GRACE, TURN_LIMIT, TURN_REST } from '../protocol/pacing.ts';
import { PORTRAIT_IDS } from '../protocol/portraits.ts';
import { blurts } from './agent/blurts.ts';
import { remember, stirs, whoAnswers, type Deed } from './agent/hearing.ts';
import { agentId, keyOf } from './agent/key.ts';
import { isLoud, movesFor, topicsOf, type Aim, type Move, type Topic } from './agent/moves.ts';

/** A dropped player gets this long to come back before a bot plays for them. */
export const AWAY_GRACE = 7_000;
/** In the lobby there is no hurry, but an abandoned seat should free up. */
export const LOBBY_GRACE = 45_000;
/** A room nobody is connected to is deleted after this long. */
export const EMPTY_ROOM_TTL = 10 * 60_000;
/** If only spectators are left, they wait this long before the match is called off. */
export const ABANDONED_TTL = 90_000;
const MAX_PEOPLE = 16;
/** An AI needs a while to read a question at all, so it always gets this long. */
export const AGENT_TIME = 25_000;
/** An AI has no connection that could break. If it has not called for this long, a bot plays for it. */
export const AGENT_GRACE = 120_000;
/** Between matches it may be waiting for whoever has sent it. */
export const AGENT_LOBBY_GRACE = 10 * 60_000;
/** How exactly the room knows when an AI last called. Writing that down every time would cost too much. */
const AGENT_NOTED = 30_000;
/** AIs would fill the screen if they were let. */
export const AGENT_CHAT_GAP = 3_000;
/** So many lines each of them has in a turn of the game, whoever's turn it is. Answers to people come on top. */
export const AGENT_LINES = 2;
/** So much news waits for an AI. The oldest goes first. */
const NEWS_KEPT = 200;
/** Steps a cube may be ahead of our clock: a browser's runs a little differently. */
const AHEAD = 15;

export interface Person {
  id: string;
  name: string;
  portrait: string;
  guest: boolean;
  /** Only for an AI. */
  ai?: AgentCard;
}

/** Something an AI has not been told yet. */
export type News =
  /** `then`: who sat where, this AI included. Only for a match that is over, because the seats change hands after it. */
  | { t: 'event'; event: TableEvent; then?: { seat: Seat | null; names: string[] } }
  /** The match they watched stopped, because nobody who played in it was left. */
  | { t: 'calledOff' }
  /** `to`: the names of the AIs that should answer. */
  | { t: 'chat'; line: ChatLine; to?: string[] }
  /** It took too long, and a bot has answered for it. */
  | { t: 'late' }
  /** It has told the table what it is holding. */
  | { t: 'blurted' }
  /** It wanted to say something with its move when it was not its time to talk. */
  | { t: 'muted' };

/** What the room keeps for an AI, which only hears something when it calls. */
interface Desk {
  /** When it last called, give or take `AGENT_NOTED`. */
  seen: number;
  news: News[];
  /** Some of it should not wait until it is asked something. */
  urgent: boolean;
  /** What it need not be told again in this match, and in which round it was last told who it is. */
  read?: { round: number; topics: Topic[] };
  /** The question in which it has said that it will use its skill or a contract, and which of them, see `movesFor`. */
  aiming?: { ask: number; aimed: Aim[] };
  /** How many lines it has said in this turn. `cue`: something has happened to it since the last one. `owed`: a person is waiting for its answer. */
  talk?: { said: number; cue: boolean; owed: boolean };
}

interface Member extends Person {
  /** See `ChatLine`. */
  who: number;
  seat: Seat | null;
  /** When their connection dropped. null while connected. */
  awaySince: number | null;
  autoPass: boolean;
  /** When they last said something. */
  spoke?: number;
  /** Only for an AI: a line that came too soon after the last one. It is said as soon as it may be. */
  later?: string;
  desk?: Desk;
}

/** What an AI does with one call, in this order. `play` counts the moves it was given from 0. */
export interface AgentCall {
  say?: string;
  feedback?: Opinion;
  /** The leader's button. */
  start?: true;
  /** `swaps` for Tiên Tri and Chiếm Hữu: places in the hand, and in the row of cards or the other hand. `bottom`: which places of the row sink to the bottom. */
  play?: { ask: number; answer: number | { swaps: [number, number][]; bottom: number[] } };
  leave?: true;
  /** Wait for something to happen, if nothing has. */
  hold: boolean;
}

/** Why something it wanted did not happen. */
export type Snag = 'tooLate' | 'illegal' | 'hushed' | 'muted' | 'noFeedback' | 'notLeader';

/** All an AI needs to know to go on. */
export interface Briefing {
  you: { name: string; seat: Seat | null; card: AgentCard };
  room: RoomView;
  table: Table | null;
  ask: Exclude<Ask, { kind: 'game' | 'look' }> | null;
  /** What it can answer. */
  moves: Move[];
  /** Until a bot answers for it. */
  endsIn: number;
  news: News[];
  /** Whoever sits where. News of a match that is over has its own. */
  names: string[];
  /** Whom the table is waiting for, apart from this AI. */
  awaited: string[];
  /** What it knows of the top of the deck, see `foreseen`. */
  ahead: (Face | null)[];
  /** Seat by seat: a hand that looks as if it pays and does not, as far as this AI may know. */
  unpaid: (Unpaid | null)[];
  /** What is mentioned here for the first time in this match. */
  fresh: Topic[];
  /** Whether it is time to remind it of who it is. */
  remind: boolean;
  /** Whether it may say something, or with which of its moves it may, counted from 0. */
  talk: boolean | number[];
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
  /** What a match is played for. Missing in rooms from before it could be chosen. */
  winPoints?: number;
  /** Whether AIs may join. Missing in rooms from before there were any. */
  agents?: boolean;
  /** In order of arrival. The first one seated and online leads the room. */
  members: Member[];
  match: {
    id: string;
    startedAt: number;
    save: MatchSave;
    /** Whose result this is, seat by seat. null for bots. Fixed at the start. */
    players: (Person | null)[];
    bots: Look[];
    /** Seat by seat, the skill of every round so far. */
    skills?: SkillId[][];
  } | null;
  busyUntil: number;
  /** When each open question runs out, by ask id. */
  deadlines: Record<number, number>;
  /** How long a question lasts if that is less than usual, because the turn has taken long already. */
  cuts?: Record<number, number>;
  /** For how long whoever has the turn has been thinking in it. */
  thought?: number;
  /** Who has lately done something, and to whom. */
  deeds?: Deed[];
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
  /** The match those results are of: who played, seat by seat, and with what in every round. */
  last?: { id: string; rounds: number; players: (Person | null)[]; skills: SkillId[][] } | null;
  feedback?: Feedback[];
  /** The last lines, oldest first, and how many there have ever been. */
  chat?: ChatLine[];
  said?: number;
  /** How many different members there have been. */
  met?: number;
  /** Since when nothing can happen here: nobody connected, or a match with no players connected. */
  idleSince: number | null;
}

export interface MatchReport {
  id: string;
  code: string;
  startedAt: number;
  endedAt: number;
  rounds: number;
  /** Best first. An AI counts as a bot. */
  players: { seat: Seat; userId: string | null; name: string; bot: boolean; points: number; tally: Tally }[];
}

/** What somebody thinks of the game, for whoever makes it. */
export interface FeedbackReport extends Opinion {
  id: string;
  matchId: string;
  at: number;
  userId: string | null;
  name: string;
  ai: AgentCard | null;
  context: { place: number; points: number; rounds: number; people: number; ais: number; skills: SkillId[] };
}

export interface RoomPorts {
  send(personId: string, message: ServerMessage): void;
  close(personId: string, code: number): void;
  /** To be sent to the database. */
  finished(report: MatchReport | FeedbackReport): void;
  /** Is this AI holding the line? Then it can be told something. */
  holding(agentId: string): boolean;
  brief(agentId: string, briefing: Briefing): void;
  random(): number;
  /** Fresh secret randomness for shuffling. */
  key(): number[];
  /** Fresh secret letters for the key of an AI. */
  letters(): string;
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

export function newRoomState(code: string, now: number, { askTime = 1, winPoints = DEFAULT_RULES.winPoints }: Partial<NewRoom> = {}): RoomState {
  return {
    code,
    shuffleSkills: true,
    askTime,
    winPoints,
    agents: true,
    members: [],
    match: null,
    busyUntil: 0,
    deadlines: {},
    results: null,
    ranked: false,
    idleSince: now,
  };
}

type Newer = 'winPoints' | 'decoys' | 'runs' | 'turns' | 'agents' | 'cuts' | 'thought' | 'deeds' | 'last' | 'feedback' | 'chat' | 'said' | 'met';

export class RoomCore {
  readonly state: RoomState & Required<Pick<RoomState, Newer>>;
  readonly #ports: RoomPorts;
  #match: Match | null;

  constructor(state: RoomState, ports: RoomPorts) {
    // Rooms saved before these existed lack them.
    const later = { askTime: 1, winPoints: DEFAULT_RULES.winPoints, decoys: {}, runs: {}, turns: {}, agents: true, cuts: {}, thought: 0, deeds: [], last: null, feedback: [], chat: [], said: 0, met: state.members.length } as const;
    this.state = { ...structuredClone(later), ...state } as RoomCore['state'];
    this.state.members.forEach((m, i) => (m.who ??= i));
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
      member = this.#welcome(person);
    }
    Object.assign(member, { name: person.name, portrait: person.portrait });
    this.#present(member, now, () => {
      this.#ports.send(member.id, { t: 'chat', lines: state.chat, history: true });
      this.#sendTable(member, now);
    });
    this.#ring(now);
  }

  #welcome(person: Person): Member {
    const member: Member = { ...person, who: this.state.met++, seat: null, awaySince: null, autoPass: false };
    this.state.members.push(member);
    return member;
  }

  /** Somebody is here, for the first time or again. `greet` tells them what they have missed. */
  #present(member: Member, now: number, greet?: () => void): void {
    const { state } = this;
    const wasPaused = this.#paused();
    member.awaySince = null;
    this.#fillSeats();
    this.#noteIdle(now);
    this.#sendRoom();
    greet?.();
    if (wasPaused && !this.#paused()) {
      state.busyUntil = now;
      state.deadlines = {};
      [state.decoys, state.cuts] = [{}, {}];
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
    for (const m of [...this.state.members]) if (!m.desk && !connected.has(m.id)) this.drop(m.id, now);
  }

  // ------------------------------------------------------------------- AIs

  /** An AI wants to play. Returns its key and how things stand, or why it cannot come in. */
  admit({ name: wanted, ai }: { name: string; ai: AgentCard }, now: number): { key: string; briefing: Briefing } | 'full' | 'noAgents' {
    const { members, agents } = this.state;
    if (!agents) return 'noAgents';
    if (members.length >= SEATS) return 'full'; // people who watch are waiting for a seat, too
    const looks = PORTRAIT_IDS.filter((id) => members.every((m) => m.portrait !== id));
    const name = this.#newName(wanted);
    let letters = this.#ports.letters();
    while (this.#member(agentId(name, letters))) letters = this.#ports.letters(); // or two would share a hand
    const member = this.#welcome({ id: agentId(name, letters), name, ai, portrait: looks[Math.floor(this.#ports.random() * looks.length)]!, guest: true });
    member.desk = { seen: now, news: [], urgent: false };
    this.#present(member, now);
    this.#ring(now);
    return { key: keyOf(this.state.code, name, member.seat, letters), briefing: this.#briefing(member, now) };
  }

  /** People call an AI by its name, so there cannot be two of them. */
  #newName(wanted: string): string {
    const taken = new Set(this.state.members.map((m) => plain(m.name)));
    if (!taken.has(plain(wanted))) return wanted;
    for (let n = 2; ; n++) {
      const name = `${[...wanted].slice(0, NAME_MAX - String(n).length - 1).join('').trim()} ${n}`;
      if (!taken.has(plain(name))) return name;
    }
  }

  /**
   * An AI calls. `briefing` is what it gets to hear at once. If that is null although it wanted to hold the line, it hears from `ports.brief` as soon as
   * there is something. Returns null when nobody here goes by that id, any more or ever.
   */
  call(id: string, { say, feedback, start, play, leave, hold }: AgentCall, now: number): { briefing: Briefing | null; snag: Snag | null; changed: boolean } | null {
    const member = this.#member(id);
    const desk = member?.desk;
    if (!desk) return null;
    let changed = this.#sayWaiting(now);
    let snag: Snag | null = null;
    const attempt = (worked: boolean, otherwise: Snag): void => {
      changed ||= worked;
      if (!worked) snag ??= otherwise;
    };
    if (now - desk.seen > AGENT_NOTED || member.awaySince !== null) {
      desk.seen = now;
      changed = true;
      if (member.awaySince !== null) this.#present(member, now);
    }
    const ask = play ? this.#questionFor(member) : null;
    const move = play && ask?.id === play.ask ? this.#meant(member, ask, play.answer) : null;
    if (say !== undefined && !this.#mayTalk(member, move !== null && isLoud(ask!, move))) {
      if (play) this.#note(member, [{ t: 'muted' }]); // it hears that with its next question, which is soon enough
      else attempt(false, 'muted');
    } else if (say !== undefined) {
      const said = this.#say(member, say, now);
      attempt(said, 'hushed');
      if (said) desk.talk = { said: this.#talkOf(desk).said + 1, cue: false, owed: false };
      if (said && this.#blurts(member, say)) this.#note(member, [{ t: 'blurted' }]);
    }
    if (feedback) attempt(this.#judge(member, feedback, now), 'noFeedback');
    if (start) attempt(this.#leader() === member && !this.state.match && (this.#start(now), true), 'notLeader');
    if (play) {
      if (move?.do === 'mute') member.autoPass = true; // the same as the switch that people have
      if (move?.do === 'aim') [desk.aiming, changed] = [{ ask: play.ask, aimed: [...new Set([...this.#aimed(desk, play.ask), move.what])] }, true];
      else attempt(move !== null && this.#answer(ask!, move.do === 'mute' ? { do: 'pass' } : move, now), ask?.id === play.ask ? 'illegal' : 'tooLate');
    }
    if (leave) {
      if (member.later !== undefined) this.#utter(member, member.later, now); // there is no later
      this.#leave(member, now);
      this.#ring(now);
      return { briefing: null, snag, changed: true };
    }
    this.#ring(now);
    const briefing = hold && (snag || this.#due(member)) ? this.#briefing(member, now) : null;
    return { briefing, snag, changed: changed || briefing !== null };
  }

  #movesFor({ desk }: Member, ask: NonNullable<Briefing['ask']>): Move[] {
    return movesFor(ask, this.#match!.table.seats[ask.seat]!.hand, this.#aimed(desk!, ask.id));
  }

  #aimed({ aiming }: Desk, ask: number): readonly Aim[] {
    return aiming?.ask === ask ? aiming.aimed : [];
  }

  #talkOf({ talk }: Desk): NonNullable<Desk['talk']> {
    return talk ?? { said: 0, cue: false, owed: false };
  }

  /** Between matches there is nothing to wait for. `loud`: what it does right now is worth a line. */
  #mayTalk({ desk }: Member, loud: boolean): boolean {
    const { said, cue, owed } = this.#talkOf(desk!);
    return owed || (said < AGENT_LINES && (loud || cue || !this.#match));
  }

  /** Which move an AI means. The rules still have to allow it. */
  #meant(member: Member, ask: NonNullable<Briefing['ask']>, answer: NonNullable<AgentCall['play']>['answer']): Move | null {
    if (typeof answer === 'number') return this.#movesFor(member, ask)[answer] ?? null;
    if (ask.kind !== 'pick') return null;
    const { choices } = ask;
    const give = (from: readonly number[]): number[] => answer.swaps.map(([mine]) => from[mine] ?? -1);
    if (choices.kind === 'swap') return { do: 'pick', choice: { kind: 'swap', give: give(choices.mine), take: answer.swaps.map(([, theirs]) => choices.theirs[theirs] ?? -1) } };
    if (choices.kind !== 'exchange') return null;
    const { bottom } = answer;
    const top = Array.from({ length: choices.count }, (_, i) => i).filter((i) => !bottom.includes(i));
    return { do: 'pick', choice: { kind: 'exchange', give: give(choices.cards), take: answer.swaps.map(([, place]) => place), top, bottom } };
  }

  /** What an AI has to decide. The rest is done for it: minigames, a look at some cards, and pretending to think. */
  #questionFor(member: Member): Briefing['ask'] {
    for (const ask of this.#match?.asks ?? []) {
      if (ask.seat === member.seat && ask.kind !== 'game' && ask.kind !== 'look' && !('decoy' in ask && ask.decoy)) return ask;
    }
    return null;
  }

  #due(member: Member): boolean {
    return member.desk!.urgent || this.#questionFor(member) !== null;
  }

  /** Whatever it has not heard. After this, it has. */
  #briefing(member: Member, now: number): Briefing {
    const { state } = this;
    const desk = member.desk!;
    const ask = this.#questionFor(member);
    const { news, read = { round: 0, topics: [] } } = desk;
    [desk.news, desk.urgent] = [[], false];
    const moves = ask ? this.#movesFor(member, ask) : [];
    const current = news.flatMap((n) => (n.t === 'event' && !n.then ? n.event : [])); // nobody needs to learn the skills of a match that is over
    const topics = [...current.flatMap((e) => (e.t === 'skillsDealt' ? e.skills : [])), ...topicsOf(moves)];
    const fresh = [...new Set(topics)].filter((topic) => !read.topics.includes(topic));
    const talk = this.#talkOf(desk);
    desk.talk = {
      said: talk.said,
      cue: talk.cue || (member.seat !== null && stirs(current, member.seat)),
      owed: talk.owed || news.some((n) => n.t === 'chat' && n.to?.includes(member.name) === true),
    };
    const loud = ask ? [...moves.keys()].filter((i) => isLoud(ask, moves[i]!)) : [];
    const round = this.#match?.table.round ?? read.round;
    desk.read = { round, topics: [...read.topics, ...fresh] };
    return {
      you: { name: member.name, seat: member.seat, card: member.ai! },
      room: this.#roomFor(member),
      table: this.#match && viewOf(this.#match.state, member.seat ?? SEATS),
      ask,
      moves,
      endsIn: ask ? (state.deadlines[ask.id] ?? now) - now : 0,
      news,
      names: this.#names(),
      awaited: this.awaited(member.id),
      ahead: this.#match && member.seat !== null ? foreseen(this.#match.state, member.seat) : [],
      unpaid: this.#match?.table.seats.map((_, seat) => unpaidOf(this.#match!.state, seat, member.seat)) ?? [],
      fresh,
      remind: round !== read.round,
      talk: this.#mayTalk(member, false) || (loud.length > 0 && this.#mayTalk(member, true) && (loud.length === moves.length || loud)),
    };
  }

  #names(): string[] {
    const { match, results } = this.state;
    return Array.from({ length: SEATS }, (_, seat) => (match ? (match.players[seat] ?? match.bots[seat]) : (results?.find((r) => r.seat === seat) ?? this.#playerAt(seat)))?.name ?? '');
  }

  /** Everybody but this one who is being asked something. False questions are among them, like in the clocks that people see. */
  awaited(id: string): string[] {
    const names = this.#names();
    const seats = new Set(this.#match?.asks.map((ask) => ask.seat));
    return names.filter((_, seat) => seats.has(seat) && this.#playerAt(seat)?.id !== id);
  }

  /** Tells every AI on the line that has something to hear. Returns whether there was one. */
  #ring(now: number): boolean {
    let rang = false;
    for (const m of this.state.members) {
      if (!m.desk || !this.#due(m) || !this.#ports.holding(m.id)) continue;
      this.#ports.brief(m.id, this.#briefing(m, now));
      rang = true;
    }
    return rang;
  }

  #note(member: Member, news: News[], urgent = false): void {
    const desk = member.desk!;
    desk.news = [...desk.news, ...news].slice(-NEWS_KEPT);
    desk.urgent ||= urgent;
  }

  /** How long an AI can stay silent before it counts as gone. */
  get #patience(): number {
    return this.state.match ? AGENT_GRACE : AGENT_LOBBY_GRACE;
  }

  #rollCall(now: number): void {
    let gone = false;
    for (const m of this.state.members) {
      if (!m.desk || m.awaySince !== null || now < m.desk.seen + this.#patience) continue;
      if (this.#ports.holding(m.id)) m.desk.seen = now;
      else [m.awaySince, gone] = [now - AWAY_GRACE, true]; // it has been waited for long enough
    }
    if (!gone) return;
    this.#noteIdle(now);
    this.#sendRoom();
  }

  // ------------------------------------------------------------------ chat

  /** False when they have only just said something. An AI cannot see that coming, so one line of it waits. */
  #say(member: Member, text: string, now: number): boolean {
    if (now - (member.spoke ?? -Infinity) >= (member.ai ? AGENT_CHAT_GAP : CHAT_GAP)) this.#utter(member, text, now);
    else if (member.ai && member.later === undefined) member.later = text;
    else return false;
    return true;
  }

  /** Whether they are giving away a hand that the others cannot see. */
  #blurts({ seat }: Member, text: string): boolean {
    if (!this.#match || seat === null) return false;
    const [mine, outside] = [seat, SEATS].map((viewer) => viewOf(this.#match!.state, viewer).seats[seat]!) as [TableSeat, TableSeat];
    return outside.hand.some((c) => c.face === null) && blurts(text, mine.hand, mine.halved);
  }

  /** Lines that have waited long enough. Returns whether there was one. */
  #sayWaiting(now: number): boolean {
    const ready = this.state.members.filter((m) => m.later !== undefined && now >= m.spoke! + AGENT_CHAT_GAP);
    for (const m of ready) this.#utter(m, m.later!, now);
    return ready.length > 0;
  }

  #utter(member: Member, text: string, now: number): void {
    member.spoke = now;
    delete member.later;
    const { state } = this;
    const line: ChatLine = { id: ++state.said, who: member.who, seat: member.seat, name: member.name, text, ...(member.ai && { ai: member.ai.language }) };
    state.chat = [...state.chat, line].slice(-CHAT_KEPT);
    this.#broadcast({ t: 'chat', lines: [line] });
    // An AI is only disturbed by people, or two of them would keep each other talking for ever.
    const answering = member.ai ? [] : this.#whoAnswers(member, text, now);
    const to = answering.map((m) => m.name);
    for (const m of state.members) if (m.desk && m !== member) this.#note(m, [{ t: 'chat', line, ...(to.length > 0 && { to }) }], answering.includes(m));
  }

  /** Which AIs a person is talking to. */
  #whoAnswers(speaker: Member, text: string, now: number): Member[] {
    const { members, deeds } = this.state;
    const here = members.filter((m) => m.awaySince === null);
    // Deeds go by seat, and after a match somebody else may have it.
    const played = this.#match ? undefined : this.state.last?.players;
    const seatOf = ({ id, seat }: Member): Seat | null => (played ? played.findIndex((p) => p?.id === id) : seat);
    const ears = here.filter((m) => m.desk).map((m) => ({
      member: m,
      named: plain(text).includes(plain(m.name)),
      dealt: deeds.filter((deed) => [speaker, m].map(seatOf).every((seat) => seat !== null && deed.includes(seat))).length,
      moved: deeds.at(-1)?.[0] === seatOf(m),
      quiet: now - (m.spoke ?? -Infinity),
      busy: !this.#ports.holding(m.id),
    }));
    return whoAnswers(ears, here.length - ears.length < 2).map((ear) => ear.member);
  }

  /** What somebody thinks of the match they have played. Once. */
  #judge(member: Member, opinion: Opinion, now: number): boolean {
    const { last, results, match } = this.state;
    const seat = this.#mayJudge(member);
    if (seat === null || !last || !results || match) return false;
    const { rating, text } = opinion;
    this.state.feedback.push({ seat, rating, text });
    const players = last.players.filter((p) => p !== null);
    const ais = players.filter((p) => p.ai).length;
    this.#ports.finished({
      id: `${last.id}:${seat}`,
      matchId: last.id,
      at: now,
      userId: member.guest ? null : member.id,
      name: last.players[seat]!.name,
      ai: member.ai ?? null,
      rating,
      text,
      context: {
        place: results.findIndex((r) => r.seat === seat) + 1,
        points: results.find((r) => r.seat === seat)!.points,
        rounds: last.rounds,
        people: players.length - ais,
        ais,
        skills: last.skills[seat] ?? [],
      },
    });
    this.#sendRoom();
    return true;
  }

  /** The seat they had in the last match, if they have not said anything about it. */
  #mayJudge(member: Member): Seat | null {
    const seat = this.state.last?.players.findIndex((p) => p?.id === member.id) ?? -1;
    return seat < 0 || this.state.feedback.some((f) => f.seat === seat) ? null : seat;
  }

  // -------------------------------------------------------------- messages

  /** Returns true when the room changed and must be saved, and 'soon' when that can wait for a few seconds. */
  receive(personId: string, message: ClientMessage, now: number): boolean | 'soon' {
    const member = this.#member(personId);
    if (!member) return false;
    const spoken = this.#sayWaiting(now);
    const changed = this.#handle(member, message, now);
    return this.#ring(now) || spoken || changed;
  }

  #handle(member: Member, message: ClientMessage, now: number): boolean | 'soon' {
    const { state } = this;
    const leads = this.#leader() === member;

    switch (message.t) {
      case 'answer': {
        const ask = this.#match?.asks.find((a) => a.id === message.ask && a.seat === member.seat);
        return ask !== undefined && this.#answer(ask, message.answer, now);
      }
      case 'autoPass':
        if (member.autoPass === message.on) return false;
        member.autoPass = message.on;
        this.#advance(now);
        return true;
      case 'options': {
        const { shuffleSkills = state.shuffleSkills, askTime = state.askTime, winPoints = state.winPoints, agents = state.agents } = message;
        // The time can change halfway through a match, the rules of the match cannot.
        if (!leads || (state.match && (shuffleSkills !== state.shuffleSkills || winPoints !== state.winPoints))) return false;
        [state.shuffleSkills, state.winPoints, state.agents] = [shuffleSkills, winPoints, agents];
        if (askTime !== state.askTime) {
          state.askTime = askTime;
          // Whoever is being asked right now gets the whole new time. A minigame always takes as long as it takes.
          if (!this.#match?.table.minigame) [state.deadlines, state.cuts] = [{}, {}];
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
      case 'chat':
        // In a match the next answer saves it, unless an AI still has to hear it. A sleeping room would forget.
        return this.#say(member, message.text, now) && (!state.match || state.members.some((m) => m.desk));
      case 'feedback':
        return this.#judge(member, message, now);
      case 'remove': {
        const agent = this.#playerAt(message.seat);
        if (!leads || !agent?.desk) return false;
        state.members = state.members.filter((m) => m !== agent);
        this.#ports.close(agent.id, CLOSE.left);
        this.#settle(now);
        return true;
      }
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
    this.#sayWaiting(now);
    this.#rollCall(now);
    if (!this.#match) this.#freeAbandonedSeats(now - LOBBY_GRACE);
    else if (!this.#paused()) this.#timeUp(this.#match, now);
    else if (this.#online() && now >= this.state.idleSince! + ABANDONED_TTL) this.#callOff(now);
    this.#ring(now);
  }

  /** Answers whatever has been open for too long. */
  #timeUp(match: Match, now: number): void {
    let scores: number[] | undefined; // once for everybody, because on a board they hang together
    for (const ask of match.asks.filter((a) => now >= this.#closes(a))) {
      const agent = this.#playerAt(ask.seat);
      const slow = ask.kind !== 'game' && agent?.desk !== undefined && !('decoy' in ask && ask.decoy);
      this.state.thought += this.#thinking(ask, now);
      if (ask.kind === 'game') match.submit(ask.id, { do: 'score', score: (scores ??= this.#scores())[ask.seat]! });
      // An AI that is too slow has not decided to stand there, so a bot plays for it.
      else if (!slow || !match.submit(ask.id, botAnswer(ask, viewOf(match.state, ask.seat), this.#ports.random))) match.submit(ask.id, timeoutAnswer(ask, this.#ports.random));
      if (slow) this.#note(agent, [{ t: 'late' }]);
    }
    this.#advance(now);
  }

  #answer(ask: Ask, answer: Answer, now: number): boolean {
    const thinking = this.#thinking(ask, now);
    if (!this.#match!.submit(ask.id, answer)) return false;
    this.state.thought += thinking;
    this.#advance(now);
    return true;
  }

  /** How long somebody has been thinking about a question of their own turn. */
  #thinking(ask: Ask, now: number): number {
    if (ask.kind === 'game' || ask.seat !== this.#match!.table.turn) return 0;
    return Math.max(0, now - (this.state.deadlines[ask.id]! - NETWORK_GRACE - this.#timeFor(ask)));
  }

  /** What everyone has reached in a minigame when time is up, seat by seat. Whoever is not here has nothing. */
  #scores(): number[] {
    const { state } = this;
    const { asks, table } = this.#match!;
    const known = <T>(kept: Record<number, T>): (T | undefined)[] => table.seats.map((_, seat) => kept[asks.find((a) => a.seat === seat)?.id ?? -1]);
    const reached = isRace(table.minigame!)
      ? known(state.runs).map((run) => (run ? metresOf(run) : 0))
      : finalScores(table.minigame!, table.seats.map((_, seat) => !this.#personAt(seat)), known(state.turns).map((turns) => turns ?? []));
    return reached.map((score, seat) => (typeof this.#personAt(seat)?.awaySince === 'number' ? 0 : score));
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
      if (m.awaySince === null && m.seat !== ask.seat && !m.desk) this.#ports.send(m.id, { t: 'run', seat: ask.seat, run });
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
    const calls = state.members.flatMap((m) => [
      ...(m.desk && m.awaySince === null ? [m.desk.seen + this.#patience] : []),
      ...(m.later !== undefined ? [m.spoke! + AGENT_CHAT_GAP] : []),
    ]);
    if (state.idleSince !== null) return Math.min(state.idleSince + (this.#online() ? ABANDONED_TTL : EMPTY_ROOM_TTL), ...calls);
    const times = this.#match
      ? this.#match.asks.map((ask) => {
          const away = ask.kind === 'game' ? Infinity : (this.#playerAt(ask.seat)?.awaySince ?? Infinity);
          return Math.min(this.#closes(ask), away + AWAY_GRACE);
        })
      : state.members.flatMap((m) => (m.awaySince === null ? [] : m.awaySince + LOBBY_GRACE));
    return times.length + calls.length > 0 ? Math.min(...times, ...calls) : null;
  }

  // ----------------------------------------------------------------- match

  #start(now: number): void {
    const { state } = this;
    this.#freeAbandonedSeats(now - AWAY_GRACE); // someone reloading the page keeps their seat
    const players = Array.from({ length: SEATS }, (_, seat): Person | null => {
      const m = this.#playerAt(seat);
      return m ? { id: m.id, name: m.name, portrait: m.portrait, guest: m.guest, ...(m.ai && { ai: m.ai }) } : null;
    });
    const mixed = <T>(all: readonly T[]): T[] =>
      all.map((one) => ({ one, order: this.#ports.random() })).sort((a, b) => a.order - b.order).map(({ one }) => one);
    const names = mixed(BOTS);
    const free = mixed(PORTRAIT_IDS.filter((id) => players.every((p) => p?.portrait !== id))); // nobody at the table looks like a bot
    this.#match = new Match(
      newMatchState({ seats: SEATS, key: this.#ports.key(), rules: { shuffleSkills: state.shuffleSkills, winPoints: state.winPoints, ...this.#rigged() } }),
    );
    state.match = {
      id: this.#ports.newId(),
      startedAt: now,
      save: this.#match.save(),
      players,
      bots: names.slice(0, SEATS).map((name, i): Look => ({ name, portrait: free[i]! })),
      skills: Array.from({ length: SEATS }, () => []),
    };
    [state.results, state.last, state.feedback] = [null, null, []];
    state.busyUntil = now;
    [state.deadlines, state.cuts, state.thought, state.deeds] = [{}, {}, 0, []];
    for (const { desk } of state.members) if (desk) [desk.read, desk.aiming, desk.talk] = [undefined, undefined, undefined];
    this.#rollCall(now); // an AI that has fallen asleep in the lobby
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
        const { event, views } = emission;
        output.push(emission);
        const seen = views[SEATS]; // by everybody
        if (seen) state.deeds = remember(state.deeds, seen);
        if (event.t === 'skillsDealt') event.skills.forEach((skill, seat) => state.match!.skills?.[seat]?.push(skill));
        if (event.t !== 'turnStarted' && event.t !== 'turnResumed' && event.t !== 'roundStarted') continue;
        for (const { desk } of state.members) if (desk?.talk) desk.talk.said = 0;
        if (event.t === 'roundStarted') continue;
        for (const m of state.members) m.autoPass = false;
        state.thought = 0;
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
    for (const ask of match.asks) {
      const left = Math.max(TURN_REST, TURN_LIMIT * state.askTime - state.thought);
      if (ask.id in state.deadlines || ask.kind === 'game' || ask.seat !== match.table.turn || left >= this.#timeFor(ask)) continue;
      state.cuts[ask.id] = left;
    }
    state.deadlines = Object.fromEntries(
      match.asks.map((ask) => [ask.id, state.deadlines[ask.id] ?? state.busyUntil + this.#timeFor(ask) + NETWORK_GRACE]),
    );
    state.decoys = Object.fromEntries(
      match.asks.flatMap((ask) => ('decoy' in ask && ask.decoy ? [[ask.id, state.decoys[ask.id] ?? this.#pretend(match)]] : [])),
    );
    const open = <T>(kept: Record<number, T>): Record<number, T> => Object.fromEntries(match.asks.flatMap(({ id }) => (kept[id] ? [[id, kept[id]]] : [])));
    [state.runs, state.turns, state.cuts] = [open(state.runs), open(state.turns), open(state.cuts)];
    for (const m of state.members) {
      const events = output.flatMap(({ views }) => views[m.seat ?? SEATS] ?? []);
      if (m.desk) this.#note(m, events.flatMap((event) => (event.t === 'thinking' ? [] : [{ t: 'event', event }])));
      else if (m.awaySince === null) this.#ports.send(m.id, { t: 'events', events, waiting: this.#waiting(m, now) });
    }
    if (match.table.winner !== null) this.#finish(match, now);
  }

  #timeFor(ask: Ask): number {
    if (ask.kind === 'game') return ask.ms;
    const usual = ask.ms * this.state.askTime;
    return this.state.cuts[ask.id] ?? (this.#playerAt(ask.seat)?.desk ? Math.max(usual, AGENT_TIME) : usual);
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
      // Nobody plays a minigame for a person, and what a bot has on a board is only known once everybody is done.
      if (ask.kind === 'game' && (this.#personAt(ask.seat) || !isRace(this.#match!.table.minigame!))) continue;
      if (!player || gone || ask.kind === 'game') {
        return { ask, answer: botAnswer(ask, viewOf(this.#match!.state, ask.seat), this.#ports.random) };
      }
      // It has been told what the cards are. In a disguise it is just as quick, or the wait would give it away.
      if (ask.kind === 'look' && player.desk) return { ask, answer: { do: 'pass' } };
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
      ...(players[seat]?.ai && { ai: players[seat].ai }),
      points: seats[seat]!.points,
      tally: match.state.tally[seat]!,
    }));
    state.last = { id, rounds: round, players, skills: state.match!.skills ?? [] };
    state.ranked = players.filter((p) => p && !p.ai).length >= 2;
    // A match between guests has nobody to remember it for.
    if (state.ranked && players.some((p) => p && !p.guest)) {
      this.#ports.finished({
        id,
        code: state.code,
        startedAt,
        endedAt: now,
        rounds: round,
        players: state.results.map(({ seat, name, bot, ai, points, tally }) => {
          const person = players[seat];
          return { seat, name, bot: bot || ai !== undefined, points, tally, userId: person && !person.guest ? person.id : null };
        }),
      });
    }
    this.#endMatch(now);
  }

  /** Only spectators are left. How far the match had come is of no use to an AI any more. */
  #callOff(now: number): void {
    for (const { desk } of this.state.members) if (desk) desk.news = [...desk.news.filter((n) => n.t !== 'event' || n.then), { t: 'calledOff' }];
    this.state.deeds = [];
    this.#endMatch(now);
  }

  /** Back to the lobby. Players keep their seats and spectators take the free ones. */
  #endMatch(now: number): void {
    const { state } = this;
    const names = this.#names();
    for (const { desk, seat } of state.members) if (desk) desk.news = desk.news.map((n) => (n.t === 'event' && !n.then ? { ...n, then: { seat, names } } : n));
    this.#match = null;
    state.match = null;
    state.deadlines = {};
    [state.decoys, state.cuts] = [{}, {}];
    [state.runs, state.turns] = [{}, {}];
    state.members = state.members.filter((m) => m.awaySince === null || now < m.awaySince + AWAY_GRACE);
    for (const { desk } of state.members) if (desk) [desk.urgent, desk.talk] = [true, undefined];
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
    this.#settle(now);
  }

  /** Somebody has gone for good. */
  #settle(now: number): void {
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

  /** Between matches, whoever is waiting takes the free seats. People come first, and an AI gets up for them. */
  #fillSeats(): void {
    const { match, members } = this.state;
    if (match) return;
    for (const m of [...members.filter((m) => !m.desk), ...members.filter((m) => m.desk)]) {
      if (m.seat !== null) continue;
      const free = Array.from({ length: SEATS }, (_, s) => s).find((s) => !this.#playerAt(s));
      const polite = free === undefined && !m.desk ? members.findLast((other) => other.desk && other.seat !== null) : undefined;
      if (free === undefined && !polite) return;
      m.seat = free ?? polite!.seat;
      if (polite) polite.seat = null;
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

  /** The person in this seat. An AI is none. */
  #personAt(seat: Seat): Member | undefined {
    const player = this.#playerAt(seat);
    return player?.desk ? undefined : player;
  }

  /** An AI only leads a room without people. */
  #leader(): Member | undefined {
    const seated = this.state.members.filter((m) => m.seat !== null);
    const people = seated.filter((m) => !m.desk);
    const candidates = people.length > 0 ? people : seated;
    return candidates.find((m) => m.awaySince === null) ?? candidates[0];
  }

  // ---------------------------------------------------------------- output

  #sendRoom(): void {
    for (const m of this.state.members) {
      if (m.awaySince === null && !m.desk) this.#ports.send(m.id, { t: 'room', room: this.#roomFor(m) });
    }
  }

  #broadcast(message: ServerMessage): void {
    for (const m of this.state.members) if (m.awaySince === null && !m.desk) this.#ports.send(m.id, message);
  }

  #sendTable(member: Member, now: number): void {
    if (!this.#match) return;
    const table = viewOf(this.#match.state, member.seat ?? SEATS);
    const known = member.seat === null ? [] : foreseen(this.#match.state, member.seat);
    this.#ports.send(member.id, { t: 'sync', table, waiting: this.#waiting(member, now), ...(known.length > 0 && { foreseen: known }) });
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
          kind: !player ? 'bot' : player.ai ? 'ai' : 'human',
          name: look.name,
          portrait: look.portrait,
          online: player ? player.awaySince === null : true,
          ...(player?.ai && { ai: player.ai }),
        };
      }),
      watching: state.members.filter((m) => m.seat === null && m.awaySince === null && !m.desk).length,
      shuffleSkills: state.shuffleSkills,
      askTime: state.askTime,
      winPoints: state.winPoints,
      agents: state.agents,
      who: member.who,
      results: state.results,
      feedback: state.feedback,
      asksFeedback: state.results !== null && this.#mayJudge(member) !== null,
      ranked: state.ranked,
      rig: state.rig ?? null,
    };
  }
}
