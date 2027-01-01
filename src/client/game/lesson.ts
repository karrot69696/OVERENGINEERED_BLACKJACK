/**
 * The tutorial: two rounds against one bot. It is the real game with the real
 * rules, except that the server is this file, the cards are stacked, and the one
 * move being taught is the only one allowed. So the story always ends the same way.
 */
import {
  DEFAULT_RULES, emptyTable, freshDeck, isLegal, Match, newMatchState,
  type ActionAsk, type Answer, type Face, type Rank, type Seat, type SkillId, type Suit, type TableEvent,
} from '../../engine/index.ts';
import type { ClientMessage, ServerMessage } from '../../protocol/messages.ts';
import { LESSON } from '../i18n/lesson.ts';
import { Store } from '../store.ts';

const YOU: Seat = 0;
const RIVAL: Seat = 1;

type Card = readonly [Rank, Suit];

type Step =
  /** The coach talks, and waits for you to go on. */
  | { say: string }
  /** Your move. `cards` are the ranks a skill may be used on. */
  | { say: string; move: 'hit' | 'stand' }
  | { say: string; move: 'skill'; cards: readonly Rank[] }
  /** The bot's move. */
  | { rival: Answer };

interface Scene {
  host: Seat;
  skills: readonly [SkillId, SkillId];
  /** Skills stay out of sight until they are taught. */
  plain: boolean;
  points: number;
  hands: readonly [readonly [Card, Card], readonly [Card, Card]];
  draws: readonly Card[];
  steps: readonly Step[];
}

const SCENES: readonly Scene[] = [
  {
    host: RIVAL,
    skills: ['hackNao', 'hackNao'], // never acts on its own
    plain: true,
    points: 0,
    hands: [[[5, 'S'], [4, 'H']], [[10, 'C'], [6, 'H']]],
    draws: [[6, 'D'], [6, 'C'], [9, 'D']],
    steps: [
      { say: LESSON.firstHit, move: 'hit' },
      { say: LESSON.secondHit, move: 'hit' },
      { say: LESSON.stand, move: 'stand' },
      { rival: { do: 'hit' } },
      { say: LESSON.battle },
      { rival: { do: 'battle', seat: YOU } },
      { say: LESSON.won },
    ],
  },
  {
    host: YOU,
    skills: ['traHang', 'beLai'],
    plain: false,
    points: 2,
    hands: [[[13, 'S'], [5, 'D']], [[10, 'C'], [7, 'H']]],
    draws: [[9, 'C'], [8, 'H'], [1, 'S']],
    steps: [
      { rival: { do: 'pass' } }, // it has seen the next three cards
      { say: LESSON.skills },
      { rival: { do: 'hit' } },
      { rival: { do: 'pick', choice: { kind: 'seats', seats: [YOU] } } },
      { rival: { do: 'stand' } },
      { say: LESSON.returnNine, move: 'skill', cards: [9] },
      { say: LESSON.thirdHit, move: 'hit' },
      { say: LESSON.returnMore, move: 'skill', cards: [8, 5] },
      { say: LESSON.returnLast, move: 'skill', cards: [8, 5] },
      { say: LESSON.lastHit, move: 'hit' },
      { say: LESSON.blackjack },
    ],
  },
];

const faces = (cards: readonly Card[]): Face[] => cards.map(([rank, suit]) => ({ rank, suit }));

function deal(scene: Scene, round: number): Match {
  const state = newMatchState({ seats: 2, key: [1, 2, 3, 4, 5, 6, 7, 8] });
  const { table } = state;
  state.offers = null; // the lesson says who has what
  Object.assign(table, { round, host: scene.host });
  table.seats.forEach((seat, i) => Object.assign(seat, { skill: scene.skills[i], uses: DEFAULT_RULES.uses[scene.skills[i]!], disguise: null }));
  table.seats[YOU]!.points = scene.points;
  // The deck is dealt from its end: one card each, starting after the host, twice over, then the draws.
  const [first, second] = [scene.hands[1 - scene.host]!, scene.hands[scene.host]!];
  const top = faces([first[0], second[0], first[1], second[1], ...scene.draws]);
  const rest = freshDeck().filter((f) => !top.some((t) => t.rank === f.rank && t.suit === f.suit));
  state.deck = [...rest, ...top.reverse()];
  return new Match(state);
}

export interface Coach {
  /** null while there is nothing to say. */
  say: string | null;
  /** Waits for `next`, rather than for a move. */
  more: boolean;
  /** Everything has been taught. */
  over: boolean;
}

/** The part of the browser's game that a lesson talks to. */
interface Screen {
  plain: boolean;
  receive(message: ServerMessage): void;
}

export class Lesson {
  readonly coach = new Store<Coach>({ say: null, more: false, over: false });
  readonly #player: { name: string; portrait: string };
  readonly #screen: Screen;
  #scene = -1;
  #step = 0;
  #match!: Match;
  #open: ActionAsk | null = null;
  #reply: ReturnType<typeof setTimeout> | undefined;

  constructor(player: { name: string; portrait: string }, screen: Screen) {
    this.#player = player;
    this.#screen = screen;
  }

  start(): void {
    const chair = (kind: 'human' | 'bot', name: string, portrait: string) => ({ kind, name, portrait, online: true });
    this.#screen.plain = true;
    this.#screen.receive({
      t: 'room',
      room: {
        code: '', playing: true, you: YOU, leader: null, watching: 0, shuffleSkills: false, askTime: 1, winPoints: DEFAULT_RULES.winPoints, agents: false, who: 0, results: null, feedback: [], asksFeedback: false, ranked: false, rig: null,
        seats: [chair('human', this.#player.name, this.#player.portrait), chair('bot', LESSON.rival, 'orange')],
      },
    });
    this.#screen.receive({ t: 'sync', table: emptyTable(2), waiting: { asks: [], clocks: [], autoPass: false } });
    this.coach.set({ say: LESSON.hello, more: true, over: false });
  }

  stop(): void {
    clearTimeout(this.#reply);
    this.#screen.plain = false;
  }

  /** Past something the coach said. */
  next = (): void => {
    if (!this.coach.value.more) return;
    if (this.#step < (SCENES[this.#scene]?.steps.length ?? 0)) this.#go([]);
    else if (this.#scene + 1 < SCENES.length) this.#begin(this.#scene + 1);
    else this.coach.set({ say: null, more: false, over: true });
  };

  /** What the browser would send to a server. */
  send = (message: ClientMessage): boolean => {
    if (message.t !== 'answer' || message.ask !== this.#open?.id || !isLegal(this.#open, message.answer)) return false;
    this.#match.submit(message.ask, message.answer);
    this.#open = null;
    this.coach.set({ ...this.coach.value, say: null });
    this.#reply = setTimeout(() => this.#go(this.#happened())); // a server never answers on the spot either
    return true;
  };

  #begin(scene: number): void {
    const { points, plain } = SCENES[scene]!;
    [this.#scene, this.#step] = [scene, 0];
    this.#screen.plain = plain;
    this.#match = deal(SCENES[scene]!, scene + 1);
    const table = emptyTable(2);
    table.seats[YOU]!.points = points;
    this.#screen.receive({ t: 'sync', table, waiting: { asks: [], clocks: [], autoPass: false } });
    this.#go(this.#happened());
  }

  /** Plays on to the next moment that needs you, and shows everything up to it. */
  #go(events: TableEvent[]): void {
    const { steps } = SCENES[this.#scene]!;
    let step = steps[this.#step++]!;
    for (; 'rival' in step; step = steps[this.#step++]!) {
      if (step.rival.do !== 'pass') events.push({ t: 'thinking', seat: RIVAL, ms: 900 });
      const ask = this.#match.asks.find((a) => a.seat === RIVAL);
      if (!ask || !this.#match.submit(ask.id, step.rival)) throw new Error(`the lesson no longer fits the rules at ${JSON.stringify(step)}`);
      events.push(...this.#happened());
    }
    this.#open = 'move' in step ? this.#only(step) : null;
    this.#screen.receive({ t: 'events', events, waiting: { asks: this.#open ? [this.#open] : [], clocks: [], autoPass: false } });
    this.coach.set({ say: step.say, more: this.#open === null, over: false });
  }

  /** Your turn, with everything but this one move taken away. */
  #only(step: Extract<Step, { move: string }>): ActionAsk {
    const ask = this.#match.asks.find((a) => a.seat === YOU);
    if (ask?.kind !== 'action') throw new Error('the lesson expected it to be your turn');
    const hand = this.#match.table.seats[YOU]!.hand;
    const cards = step.move === 'skill' ? hand.filter((c) => step.cards.includes(c.face!.rank)).map((c) => c.id) : [];
    return {
      ...ask,
      hit: step.move === 'hit',
      stand: step.move === 'stand',
      battle: [],
      skill: cards.length > 0 ? { choices: { kind: 'card', cards } } : { blocked: 'noTarget' },
    };
  }

  /** What you see of what just happened. The match plays on into another round, which is not part of the lesson. */
  #happened(): TableEvent[] {
    const events = this.#match.takeOutput().flatMap((o) => o.views[YOU] ?? []);
    const end = events.findIndex((e) => e.t === 'roundEnded');
    return end < 0 ? events : events.slice(0, end + 1);
  }
}
