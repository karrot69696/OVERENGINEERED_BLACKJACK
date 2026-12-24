/**
 * A game on a board as this page sees it. It works out the same as the server, only a little earlier: your own turns count
 * at once, and everybody else goes straight on until the news of a turn arrives. When the news says something different,
 * the cubes slide over to where they belong.
 */
import type { ArenaGame, Seat } from '../../../engine/index.ts';
import { Arena } from '../../../engine/minigames/arena.ts';
import { beatsIn, beyond, type Dir, type Turn } from '../../../engine/minigames/grid.ts';
import { clamp } from '../spring.ts';
import { Contest, type Known } from './contest.ts';

/** So many turns can wait for their beats. Turning around into the next lane takes two. */
const QUEUE = 3;
/** The first turn is told so many milliseconds before the start, and then everybody gets going together on every screen. */
const EARLY = 400;
/** Whatever the server has not confirmed after so many milliseconds never got there. */
const UNHEARD = 2000;
/** Half of a wrong guess is made good in so many milliseconds. */
const HALF = 45;
/** The part of a step after which a tile changes hands. For the others that is late, or it would flicker when they turn. */
const TAKEN = { yours: 0.35, theirs: 0.9 } as const;

interface Spot {
  x: number;
  y: number;
}

export class Scramble extends Contest<ArenaGame> {
  readonly arena: Arena;
  readonly you: Seat | null;
  lost: readonly boolean[];
  /** The turns that count, seat by seat. */
  readonly #heard: Turn[][];
  /** Your own turns that the server has not confirmed yet, and when you made them. */
  #sent: { turn: Turn; at: number }[] = [];
  /** Where you want to go first, chosen before the start. */
  #wish: Dir | null = null;
  /** How far everyone is still drawn from where they belong. */
  readonly #slips: Spot[];
  readonly #report: (turn: Turn) => boolean;
  #now = -Infinity;

  /** `report` tells the server about a turn of yours. It returns false when that is impossible right now. */
  constructor(game: ArenaGame, bots: readonly boolean[], you: Seat | null, report: (turn: Turn) => boolean) {
    super(game);
    this.arena = new Arena(game, bots);
    this.you = you;
    this.lost = bots.map(() => false);
    this.#heard = bots.map(() => []);
    this.#slips = bots.map(() => ({ x: 0, y: 0 }));
    this.#report = report;
  }

  protected override learn(known: readonly (Known | undefined)[]): void {
    this.#heard.forEach((_, seat) => {
      const turns = (this.#heard[seat] = known[seat]?.turns?.slice() ?? []);
      if (seat === this.you) this.#sent = this.#sent.filter(({ turn }) => turn.beat > (turns.at(-1)?.beat ?? -1)); // the others have arrived
      this.#apply(seat);
    });
  }

  /** You want to go that way. It happens in the next beat about which you have not decided yet. */
  turn(dir: Dir): void {
    if (this.you === null) return;
    if (this.elapsed(this.#now) >= -EARLY) this.#decide(dir);
    else if (this.#leads(dir, 0)) this.#wish = dir;
  }

  /** Somewhere else than you are going anyway, and not off the board. */
  #leads(dir: Dir, beat: number): boolean {
    const from = this.arena.at(beat).sliders[this.you!]!;
    return dir !== from.dir && beyond(from, dir) !== null;
  }

  #decide(dir: Dir): void {
    const soonest = this.elapsed(this.#now) < 0 ? 0 : Math.floor(this.#beat) + 1;
    const turn = { beat: Math.max(soonest, (this.#mine.at(-1)?.beat ?? -1) + 1), dir };
    if (turn.beat >= Math.min(this.arena.beats, soonest + QUEUE) || !this.#leads(dir, turn.beat)) return;
    this.#sent.push({ turn, at: this.#now });
    if (!this.#report(turn)) this.#sent.pop();
    this.#apply(this.you!);
  }

  /** The server says from when on a turn counts. */
  heard(seat: Seat, turn: Turn): void {
    const turns = this.#heard[seat];
    if (!turns || turn.beat <= (turns.at(-1)?.beat ?? -1)) return;
    turns.push(turn);
    if (seat === this.you) this.#sent.splice(0, this.#sent.findIndex((s) => s.turn.dir === turn.dir) + 1);
    this.#apply(seat);
  }

  /** What the server has confirmed of you, and behind that what it still should. */
  get #mine(): Turn[] {
    const turns = this.#heard[this.you!]!.slice();
    for (const { turn } of this.#sent) turns.push({ ...turn, beat: Math.max(turn.beat, (turns.at(-1)?.beat ?? -1) + 1) });
    return turns;
  }

  /** Somebody's turns have changed, and with them perhaps where they are. */
  #apply(seat: Seat): void {
    const before = this.spot(seat);
    this.arena.steer(seat, seat === this.you ? this.#mine : this.#heard[seat]!);
    this.#slips[seat] = { x: 0, y: 0 };
    const after = this.spot(seat);
    this.#slips[seat] = { x: before.x - after.x, y: before.y - after.y };
  }

  override update(now: number): void {
    const left = Number.isFinite(this.#now) ? 0.5 ** ((now - this.#now) / HALF) : 0;
    this.#slips.forEach(({ x, y }, seat) => (this.#slips[seat] = { x: x * left, y: y * left }));
    this.#now = now;
    if (this.#sent[0] && now - this.#sent[0].at > UNHEARD) {
      this.#sent = this.#sent.filter(({ at }) => now - at <= UNHEARD);
      this.#apply(this.you!);
    }
    if (this.#wish && this.elapsed(now) >= -EARLY) {
      this.#decide(this.#wish);
      this.#wish = null;
    }
  }

  /** Beats that have passed, with the part of the one that is going on. */
  get #beat(): number {
    return clamp(beatsIn(this.elapsed(this.#now)), 0, this.arena.beats);
  }

  /** Where to draw somebody right now, in tiles. */
  spot(seat: Seat): Spot {
    const beat = this.#beat;
    const n = Math.floor(beat);
    const [from, to] = [this.arena.at(n).sliders[seat]!, this.arena.at(n + 1).sliders[seat]!];
    const slip = this.#slips[seat]!;
    return { x: from.x + (to.x - from.x) * (beat - n) + slip.x, y: from.y + (to.y - from.y) * (beat - n) + slip.y };
  }

  /** Which way somebody is sliding. null while they stand. */
  way(seat: Seat): Dir | null {
    const n = Math.floor(this.#beat);
    const [from, to] = [this.arena.at(n).sliders[seat]!, this.arena.at(n + 1).sliders[seat]!];
    return from.x === to.x && from.y === to.y ? null : to.dir;
  }

  /** Whose each tile seems to be right now. */
  get owners(): (Seat | null)[] {
    const beat = this.#beat;
    const n = Math.floor(beat);
    const next = this.arena.at(n + 1).owners;
    return this.arena.at(n).owners.map((owner, tile) => (beat - n >= (next[tile] === this.you ? TAKEN.yours : TAKEN.theirs) ? next[tile]! : owner));
  }

  /** Where you want to go, also when that has not happened yet. */
  get heading(): Dir | null {
    return this.#wish ?? (this.you === null ? null : (this.#mine.at(-1)?.dir ?? null));
  }

  override get scores(): number[] {
    return this.arena.tiles(Math.floor(this.#beat));
  }

  override get idle(): boolean {
    return this.you !== null && this.#wish === null && this.#mine.length === 0;
  }
}
