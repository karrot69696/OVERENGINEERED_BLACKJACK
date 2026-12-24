/**
 * A game on a board as this page sees it. It works out the same as the server, only a little earlier: your own turns count
 * at once, and everybody else goes straight on until the news of a turn arrives. When the news says something different,
 * the cubes slide over to where they belong.
 */
import type { ArenaGame, ArenaId, Seat } from '../../../engine/index.ts';
import type { Arena, Boards } from '../../../engine/minigames/arena.ts';
import { beatsIn, BEATS_PER_SECOND, beyond, type Dir, type Slider, type Turn } from '../../../engine/minigames/grid.ts';
import { clamp } from '../spring.ts';
import { Contest, type Known } from './contest.ts';

/** So many turns can wait for their beats. Turning around into the next lane takes two. */
const QUEUE = 3;
/** A turn that is made while you cannot move is told so many milliseconds before you can. Then you get going at the same moment on every screen. */
const EARLY = 400;
/** Whatever the server has not confirmed after so many milliseconds never got there. */
const UNHEARD = 2000;
/** Half of a wrong guess is made good in so many milliseconds. */
const HALF = 45;
/** The part of a beat after which something that others have a say in seems to have happened. Any sooner, and news that is only a little late would undo it. */
export const SETTLED = 0.9;

export interface Spot {
  x: number;
  y: number;
}

export abstract class Scramble<Id extends ArenaId = ArenaId> extends Contest<ArenaGame> {
  readonly arena: Arena<Id>;
  readonly you: Seat | null;
  lost: readonly boolean[];
  /** The turns that count, seat by seat. */
  readonly #heard: Turn[][];
  /** Your own turns that the server has not confirmed yet, and when you made them. */
  #sent: { turn: Turn; at: number }[] = [];
  /** Where you want to go once you can move. */
  #wish: Dir | null = null;
  /** How far everyone is still drawn from where they belong. */
  #slips: Spot[];
  readonly #report: (turn: Turn) => boolean;
  #now = -Infinity;

  /** `report` tells the server about a turn of yours. It returns false when that is impossible right now. */
  constructor(game: ArenaGame, arena: Arena<Id>, you: Seat | null, report: (turn: Turn) => boolean) {
    super(game);
    this.arena = arena;
    this.you = you;
    const { sliders } = arena.at(0);
    this.lost = sliders.map(() => false);
    this.#heard = sliders.map(() => []);
    this.#slips = sliders.map(() => ({ x: 0, y: 0 }));
    this.#report = report;
  }

  protected override learn(known: readonly (Known | undefined)[]): void {
    this.#adjust(() => {
      this.#heard.forEach((_, seat) => {
        const turns = (this.#heard[seat] = known[seat]?.turns?.slice() ?? []);
        if (seat === this.you) this.#sent = this.#sent.filter(({ turn }) => turn.beat > (turns.at(-1)?.beat ?? -1)); // the others have arrived
        this.#steer(seat);
      });
    });
  }

  /** You want to go that way. It happens in the next beat about which you have not decided yet. */
  turn(dir: Dir): void {
    if (this.you === null) return;
    const beat = this.free(this.#soonest);
    if (this.#until(beat) <= EARLY) return this.#decide(dir);
    const from = this.#you(beat);
    if (dir === from.dir) this.#wish = null; // on second thought
    else if (beyond(from, dir)) this.#wish = dir;
  }

  #decide(dir: Dir): void {
    const beat = this.free(Math.max(this.#soonest, (this.#mine.at(-1)?.beat ?? -1) + 1));
    const waiting = this.#mine.filter((t) => t.beat >= this.#soonest).length;
    const from = this.#you(beat);
    if (waiting >= QUEUE || beat >= this.arena.beats || dir === from.dir || !beyond(from, dir)) return;
    this.#sent.push({ turn: { beat, dir }, at: this.#now });
    if (!this.#report({ beat, dir })) this.#sent.pop();
    this.#adjust(() => this.#steer(this.you!));
  }

  #you(beat: number): Slider {
    return this.arena.at(beat).sliders[this.you!]!;
  }

  /** The first beat from this one on in which you can move. */
  protected free(beat: number): number {
    return beat;
  }

  /** The first beat that has not begun. */
  get #soonest(): number {
    return this.elapsed(this.#now) < 0 ? 0 : Math.floor(this.beat) + 1;
  }

  /** Milliseconds until a beat begins. */
  #until(beat: number): number {
    return (beat * 1000) / BEATS_PER_SECOND - this.elapsed(this.#now);
  }

  /** The server says from when on a turn counts. */
  heard(seat: Seat, turn: Turn): void {
    const turns = this.#heard[seat];
    if (!turns || turn.beat <= (turns.at(-1)?.beat ?? -1)) return;
    turns.push(turn);
    if (seat === this.you) this.#sent.splice(0, this.#sent.findIndex((s) => s.turn.dir === turn.dir) + 1);
    this.#adjust(() => this.#steer(seat));
  }

  /** What the server has confirmed of you, and behind that what it still should. */
  get #mine(): Turn[] {
    const turns = this.#heard[this.you!]!.slice();
    for (const { turn } of this.#sent) turns.push({ ...turn, beat: Math.max(turn.beat, (turns.at(-1)?.beat ?? -1) + 1) });
    return turns;
  }

  #steer(seat: Seat): void {
    this.arena.steer(seat, seat === this.you ? this.#mine : this.#heard[seat]!);
  }

  /** Somebody's turns change, and with them perhaps where everyone is. */
  #adjust(change: () => void): void {
    const before = this.#slips.map((_, seat) => this.spot(seat));
    change();
    this.#slips = this.#slips.map(() => ({ x: 0, y: 0 }));
    this.#slips = before.map(({ x, y }, seat) => {
      const after = this.spot(seat);
      return { x: x - after.x, y: y - after.y };
    });
  }

  override update(now: number): void {
    const left = Number.isFinite(this.#now) ? 0.5 ** ((now - this.#now) / HALF) : 0;
    this.#slips = this.#slips.map(({ x, y }) => ({ x: x * left, y: y * left }));
    this.#now = now;
    if (this.#sent[0] && now - this.#sent[0].at > UNHEARD) {
      this.#sent = this.#sent.filter(({ at }) => now - at <= UNHEARD);
      this.#adjust(() => this.#steer(this.you!));
    }
    if (this.#wish && this.#until(this.free(this.#soonest)) <= EARLY) {
      this.#decide(this.#wish);
      this.#wish = null;
    }
  }

  /** Beats that have passed, with the part of the one that is going on. */
  protected get beat(): number {
    return clamp(beatsIn(this.elapsed(this.#now)), 0, this.arena.beats);
  }

  /** The board before and after the beat that is going on, and how much of it has passed. */
  protected get moment(): { before: Boards[Id]; after: Boards[Id]; part: number } {
    const n = Math.floor(this.beat);
    return { before: this.arena.at(n), after: this.arena.at(n + 1), part: this.beat - n };
  }

  /** Where to draw somebody right now, in tiles. */
  spot(seat: Seat): Spot {
    const { from, to, part } = this.step(seat);
    const slip = this.#slips[seat]!;
    return { x: from.x + (to.x - from.x) * part + slip.x, y: from.y + (to.y - from.y) * part + slip.y };
  }

  /** The tile somebody comes from, the one they are going to, and how much of the way lies behind them. */
  protected step(seat: Seat): { from: Slider; to: Slider; part: number } {
    const { before, after, part } = this.moment;
    return { from: before.sliders[seat]!, to: after.sliders[seat]!, part };
  }

  /** Which way somebody is sliding. null while they stand. */
  way(seat: Seat): Dir | null {
    const { from, to } = this.step(seat);
    return from.x === to.x && from.y === to.y ? null : to.dir;
  }

  /** Where you want to go, also when that has not happened yet. */
  get heading(): Dir | null {
    return this.#wish ?? (this.you === null ? null : (this.#mine.at(-1)?.dir ?? null));
  }

  override get scores(): number[] {
    return this.arena.scores(Math.floor(this.beat));
  }

  override get idle(): boolean {
    return this.you !== null && this.#wish === null && this.#mine.length === 0;
  }
}
