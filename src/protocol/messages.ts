/**
 * What travels over the WebSocket.
 *
 * Client messages come from the internet, so they are parsed with valibot
 * before anything reads them. Server messages are only typed.
 */
import * as v from 'valibot';
import { DEFAULT_RULES, MINIGAME_IDS, SKILL_IDS, type Ask, type Face, type Seat, type SkillId, type Table, type TableEvent, type Tally } from '../engine/index.ts';
import { DIRS, type Turn } from '../engine/minigames/grid.ts';
import type { Runner } from '../engine/minigames/runner.ts';
import type { AgentCard, Language } from './agents.ts';

export const SEATS = 4;
export const NAME_MAX = 12;
export const MESSAGE_MAX_BYTES = 1024;

/** Letters that cannot be mistaken for one another when read out loud. */
export const CODE_ALPHABET = 'ABCDEFGHKLMNPQRSTUVXY';
export const CODE_LENGTH = 5;
export const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

/** What the room leader can choose. All times to answer are multiplied by it, so 1 is how the rules have them. */
export const ASK_TIMES = [0.5, 1, 1.5, 2, 3] as const;
export type AskTime = (typeof ASK_TIMES)[number];
/** The same for how many points win a match. It counts from the next match on. */
export const WIN_POINTS = { least: 10, most: 30 } as const;

/** Phrases for whoever would rather tap than type. They go out as chat like anything else. */
export const EMOTES = ['lendi', 'runtay', 'ngon', 'thoixong', 'bao', 'cay', 'tinhqua', 'hehe'] as const;
export type EmoteId = (typeof EMOTES)[number];

export const CHAT_MAX = 200;
export const FEEDBACK_MAX = 300;
/** One person can say something this often, in milliseconds. */
export const CHAT_GAP = 1_200;
/** So many lines are kept for whoever comes later. */
export const CHAT_KEPT = 50;

/** What somebody typed, on one line: without anything invisible that could turn the text around, or marks piled up over the lines above. */
export const tidy = (text: string): string =>
  text.normalize('NFC').replace(/\s+/g, ' ').replace(/[\p{C}\u2800\u3164]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim();
/** For comparing names however somebody typed them, with or without accents. */
export const plain = (text: string): string => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
/** Counted in characters the way people do. */
const typed = (least: number, most: number) => v.pipe(v.string(), v.transform(tidy), v.check((s) => [...s].length >= least && [...s].length <= most));
export const ChatText = typed(1, CHAT_MAX);
export const Opinion = v.strictObject({ rating: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(5)), text: typed(0, FEEDBACK_MAX) });
export type Opinion = v.InferOutput<typeof Opinion>;

const seat = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(SEATS - 1));
const id = v.pipe(v.number(), v.safeInteger(), v.minValue(0));

const some = v.pipe(v.array(id), v.maxLength(8));
const Choice = v.variant('kind', [
  v.strictObject({ kind: v.literal('card'), card: id }),
  v.strictObject({ kind: v.literal('seats'), seats: v.pipe(v.array(seat), v.maxLength(SEATS)), times: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(8))) }),
  v.strictObject({ kind: v.literal('mode'), mode: v.picklist(['snapshot', 'rewind', 'raise', 'light', 'court', 'erase', 'accept', 'fold', 'top', 'bottom', 'hit', 'skill', 'bust', 'alive', 'liar', ...MINIGAME_IDS]) }),
  v.strictObject({ kind: v.literal('exchange'), give: some, take: some, top: some, bottom: some }),
  /** A hand can grow long, so this is as many as anybody could ever hold. */
  v.strictObject({ kind: v.literal('swap'), give: v.pipe(v.array(id), v.maxLength(24)), take: v.pipe(v.array(id), v.maxLength(24)) }),
  v.strictObject({ kind: v.literal('tags'), plus: v.nullable(seat), minus: v.nullable(seat) }),
  v.strictObject({ kind: v.literal('contract'), card: id, plus: v.boolean() }),
]);

const Answer = v.variant('do', [
  v.strictObject({ do: v.literal('draft'), skill: v.picklist(SKILL_IDS) }),
  v.strictObject({ do: v.literal('hit') }),
  v.strictObject({ do: v.literal('stand') }),
  v.strictObject({ do: v.literal('battle'), seat }),
  v.strictObject({ do: v.literal('skill'), choice: Choice }),
  v.strictObject({ do: v.literal('stick'), contract: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(8)), card: id, plus: v.boolean() }),
  v.strictObject({ do: v.literal('pick'), choice: Choice }),
  v.strictObject({ do: v.literal('pass') }),
]);

const count = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100_000));
const metres = v.pipe(v.number(), v.minValue(-1000), v.maxValue(10_000));
const Run = v.strictObject({
  tick: count, x: metres, y: metres, vy: metres, grounded: v.boolean(), down: count, hang: count, early: count, flag: count, best: metres, crashes: count, steered: v.boolean(),
});

/**
 * For trying out the minigames: the leader gets the skill for them in every round, or nobody ever does. They can be made
 * shorter, too. `gifts` does the same for any skill, seat by seat.
 */
const Rig = v.strictObject({
  deal: v.nullable(v.picklist([...MINIGAME_IDS, 'any', 'never'])),
  playMs: v.optional(count),
  gifts: v.optional(v.pipe(v.array(v.nullable(v.picklist(SKILL_IDS))), v.maxLength(SEATS))),
});
export type Rig = v.InferOutput<typeof Rig>;

const AskTime = v.picklist(ASK_TIMES);
const WinPoints = v.pipe(v.number(), v.integer(), v.minValue(WIN_POINTS.least), v.maxValue(WIN_POINTS.most));
export const NewRoom = v.object({ askTime: v.optional(AskTime, 1), winPoints: v.optional(WinPoints, DEFAULT_RULES.winPoints) });
export type NewRoom = v.InferOutput<typeof NewRoom>;

export const ClientMessage = v.variant('t', [
  v.strictObject({ t: v.literal('answer'), ask: id, answer: Answer }),
  /** "Stop asking me until the next turn." */
  v.strictObject({ t: v.literal('autoPass'), on: v.boolean() }),
  v.strictObject({ t: v.literal('options'), shuffleSkills: v.optional(v.boolean()), askTime: v.optional(AskTime), winPoints: v.optional(WinPoints), agents: v.optional(v.boolean()) }),
  v.strictObject({ t: v.literal('start') }),
  v.strictObject({ t: v.literal('leave') }),
  v.strictObject({ t: v.literal('chat'), text: ChatText }),
  /** What you think of the game, once a match is over. */
  v.strictObject({ t: v.literal('feedback'), ...Opinion.entries }),
  /** The leader sends an AI away. */
  v.strictObject({ t: v.literal('remove'), seat }),
  /** Where your cube is in the race that is being asked about. */
  v.strictObject({ t: v.literal('run'), ask: id, run: Run }),
  /** On a board nobody says where they are, only which way they turn, and in which beat. */
  v.strictObject({ t: v.literal('turn'), ask: id, turn: v.strictObject({ beat: count, dir: v.picklist(DIRS) }) }),
  /** Only `npm run dev` listens to this. */
  v.strictObject({ t: v.literal('rig'), rig: Rig }),
  /** The client lost its place, for instance after a long time in the background. */
  v.strictObject({ t: v.literal('sync') }),
]);
export type ClientMessage = v.InferOutput<typeof ClientMessage>;

export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > MESSAGE_MAX_BYTES) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = v.safeParse(ClientMessage, json);
  return result.success ? result.output : null;
}

export interface SeatView {
  kind: 'human' | 'ai' | 'bot' | 'empty';
  name: string;
  portrait: string;
  /** false while a bot stands in for someone who dropped. */
  online: boolean;
  /** Only for an AI. */
  ai?: AgentCard;
}

export interface ChatLine {
  /** Counts up. */
  id: number;
  /** The same number for as long as somebody is in the room, whatever they are called and wherever they sit. */
  who: number;
  /** null for somebody who is watching. */
  seat: Seat | null;
  name: string;
  text: string;
  /** Said by an AI, and what it talks in. */
  ai?: Language;
}

export interface Result {
  seat: Seat;
  name: string;
  portrait: string;
  bot: boolean;
  ai?: AgentCard;
  points: number;
  tally: Tally;
}

export interface Feedback extends Opinion {
  /** Whose it is, by their seat in the match that is over. */
  seat: Seat;
}

export interface RoomView {
  code: string;
  playing: boolean;
  /** Your seat, or null when you are watching. */
  you: Seat | null;
  /** The person who can start the match and change options. */
  leader: Seat | null;
  seats: SeatView[];
  watching: number;
  shuffleSkills: boolean;
  askTime: AskTime;
  /** What the match that is on is played for, or else the next one. */
  winPoints: number;
  /** Whether AIs may join. */
  agents: boolean;
  /** Which lines in the chat are yours. */
  who: number;
  /** The last finished match, best first. */
  results: Result[] | null;
  /** What people and AIs thought of it. */
  feedback: Feedback[];
  /** You were in that match, and have not said yet what you think. */
  asksFeedback: boolean;
  /** Whether that match counted towards statistics. */
  ranked: boolean;
  /** Only on the computer the game is made on. */
  rig: Rig | null;
}

/** Who the table is waiting for. Everyone sees the clocks; only you see your questions. */
export interface Waiting {
  asks: Ask[];
  clocks: Clock[];
  /** You asked not to be offered reactions until the next turn. */
  autoPass: boolean;
}

export interface Clock {
  seat: Seat;
  kind: Ask['kind'];
  skill: SkillId | null;
  /** Time left from when the message was sent, so clocks never need to agree. */
  endsIn: number;
  /** Full length of the timer. */
  ms: number;
  /** In a race: where their cube was last heard of. */
  run?: Runner;
  /** On a board: every turn they have made. */
  turns?: Turn[];
}

export type ServerMessage =
  | { t: 'room'; room: RoomView }
  /** The whole table as you may see it. Sent on joining and reconnecting. */
  /** `foreseen`: what you know of the top of the deck, if anything. */
  | { t: 'sync'; table: Table; waiting: Waiting; foreseen?: (Face | null)[] }
  | { t: 'events'; events: TableEvent[]; waiting: Waiting }
  /** One line at a time, or everything that is remembered when you join. */
  | { t: 'chat'; lines: ChatLine[]; history?: true }
  /** Somebody else's cube in a race. */
  | { t: 'run'; seat: Seat; run: Runner }
  /** Somebody turns, from this beat on. Whoever did it hears this too, because the server may have had to move it. */
  | { t: 'turn'; seat: Seat; turn: Turn }
  /** Said just before closing. The runtime can keep a closed line up for ten seconds, and browsers report nothing until it is gone. */
  | { t: 'bye'; code: number };

/** WebSocket close codes the client reacts to. Anything else means "try again". */
export const CLOSE = { noRoom: 4404, full: 4409, elsewhere: 4410, left: 4411, signedOut: 4401 } as const;
