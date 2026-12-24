/** A board on screen, and the cubes that slide over it. What the board looks like and what happens on it is up to the game. */
import { Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import type { Seat } from '../../../engine/index.ts';
import { COLUMNS, ROWS, STEP, type Dir } from '../../../engine/minigames/grid.ts';
import { vi } from '../../i18n/vi.ts';
import { C, hex } from '../art/palette.ts';
import { Fx, type Point } from '../fx.ts';
import type { Bounds } from '../layout.ts';
import { clamp } from '../spring.ts';
import { PixelText } from '../text.ts';
import { arrow, MARGIN, METRE, PLOT, ROW } from './art.ts';
import { Overhead } from './board.ts';
import { Cube, type Person } from './cube.ts';
import type { Scramble, Spot } from './scramble.ts';
import type { Scene } from './show.ts';

/** Cubes are a little smaller than tiles, so that you see which one they are on. */
export const ZOOM = 0.86;
/** From the middle of a cube to its edge. */
export const HALF = (METRE * ZOOM) / 2;
/** From the front edge of a tile to the cube that stands on it. */
const FOOT = 5;
/** What is left of the ranking and the clock. */
const [BESIDE, UNDER] = [ROW.w + 10, 45];
const ANGLE: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 };
/** In art pixels. */
const WIDE = COLUMNS * PLOT.w;
const HIGH = ROWS * PLOT.h;

export abstract class Floor<Game extends Scramble> implements Scene {
  readonly root = new Container();
  protected readonly contest: Game;
  protected readonly people: readonly Person[];
  protected readonly cubes: Cube[];
  /** Flat things on the board, below everybody. */
  protected readonly ground = new Container();
  /** Cubes and whatever else stands on the board. What stands further down is in front. */
  protected readonly standing = new Container({ sortableChildren: true });
  /** What flies about. The middle of everything in here is the corner of the first tile. */
  protected readonly sparks = new Fx();
  protected age = 0;
  /** The whole screen's effects, for what shakes it. */
  readonly #screen: Fx;
  readonly #cloth: TilingSprite;
  readonly #board = new Container();
  readonly #shadows: Sprite[];
  /** Points to where you are going. */
  readonly #pointer: Sprite;
  /** Shows which one you are, until you move. */
  readonly #you = new Container();
  readonly #overhead: Overhead;
  #stopped = false;

  constructor(contest: Game, people: readonly Person[], screen: Fx, cloth: Texture, board: Texture) {
    this.contest = contest;
    this.people = people;
    this.#screen = screen;
    this.#cloth = new TilingSprite({ texture: cloth, width: 1, height: 1 });
    this.ground.addChild(new Sprite({ texture: board, x: -MARGIN, y: -MARGIN }));
    this.#board.addChild(this.ground);
    this.#shadows = people.map(() => {
      const shadow = this.#board.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), anchor: 0.5, alpha: 0.3 }));
      shadow.setSize(METRE * ZOOM + 8, 9);
      return shadow;
    });
    this.#pointer = this.#board.addChild(new Sprite({ texture: arrow(), anchor: 0.5, visible: false }));
    this.cubes = people.map((person) => {
      const cube = new Cube(person, false);
      cube.root.scale.set(ZOOM);
      return this.standing.addChild(cube.root), cube;
    });
    this.#you.addChild(new Sprite({ texture: arrow(), anchor: 0.5, angle: 180 }));
    this.#you.addChild(new PixelText(vi.minigame.you, { colour: C.gold })).y = -16;
    this.#board.addChild(this.standing, this.#you, this.sparks.root);
    this.#overhead = new Overhead(people, contest.you);
    this.root.addChild(this.#cloth, this.#board, this.#overhead.root);
  }

  get middle(): number {
    return this.#board.x + WIDE / 2;
  }

  resize(bounds: Bounds): void {
    const { w, h, left } = bounds;
    this.#cloth.setSize(w, h);
    this.#board.x = Math.round(Math.max(left + BESIDE, (w - WIDE) / 2 - MARGIN)) + MARGIN;
    this.#board.y = Math.round(Math.max(UNDER, (h - HIGH) / 2 - MARGIN)) + MARGIN;
    this.#overhead.place(bounds, { x: this.middle, y: this.#board.y + HIGH + MARGIN + 13 });
  }

  remind(text: string): void {
    this.#overhead.remind(text);
  }

  stop(): void {
    this.#stopped = true;
  }

  update(dt: number, now: number): void {
    if (this.#stopped) return;
    this.age += dt;
    this.contest.update(now);
    this.cubes.forEach((cube, seat) => this.#place(cube, seat));
    this.play(dt);
    this.#point();
    this.sparks.update(dt);
    this.#overhead.show(this.contest, dt, now);
  }

  /** Everybody is in place. The rest of the game follows from that. */
  protected abstract play(dt: number): void;

  /** The middle of a cube that stands there. */
  protected middleOf({ x, y }: Spot): Point {
    return { x: (x + 0.5) * PLOT.w - 3, y: (y + 1) * PLOT.h - FOOT - HALF };
  }

  #place(cube: Cube, seat: Seat): void {
    const at = this.middleOf(this.contest.spot(seat));
    cube.root.position.set(at.x, at.y);
    cube.root.zIndex = at.y + Number(seat === this.contest.you); // you are in front of who is beside you
    cube.root.alpha = this.contest.lost[seat] ? 0.35 : 1;
    this.#shadows[seat]!.position.set(at.x + 3, at.y + HALF);
  }

  /**
   * A few big letters about something that has just happened to you. They hide neither you nor the other one, and stay on the
   * board, because the board always fits on the screen.
   */
  protected shout({ x, y }: Point, text: string, colour: string, rumble: number, other: Seat | null = null): void {
    const inTheWay = [this.contest.you, other].flatMap((seat) => (seat === null ? [] : [this.#soon(seat)]));
    const free = (at: Point): boolean =>
      at.y > 4 && at.y < HIGH + 20 && at.x > 0 && at.x < WIDE && !inTheWay.some((p) => Math.abs(p.x - at.x) < 75 && Math.abs(p.y - 8 - at.y) < 36);
    const places: Point[] = [{ x, y: y - 58 }, { x, y: y + 48 }, { x: x + 95, y }, { x: x - 95, y }];
    const at = places.find(free) ?? places[0]!;
    const word = this.sparks.say(at, text, { size: 2, colour }, 0.8, 14);
    word.x = clamp(at.x, word.wide / 2, WIDE - word.wide / 2);
    this.#screen.rumble(rumble);
  }

  /** Where somebody is going to be in a moment. */
  #soon(seat: Seat): Point {
    const { x, y } = this.contest.spot(seat);
    const way = this.contest.way(seat);
    const [dx, dy] = way ? STEP[way] : [0, 0];
    return this.middleOf({ x: x + dx * 1.5, y: y + dy * 1.5 });
  }

  /** Your own cube is the only one with something around it. */
  #point(): void {
    const { you, heading, idle } = this.contest;
    this.#you.visible = you !== null && idle;
    this.#pointer.visible = heading !== null;
    if (you === null) return;
    const at = this.middleOf(this.contest.spot(you));
    this.#you.position.set(at.x + 3, at.y - HALF - 20 + Math.round(Math.sin(this.age * 7) * 2));
    if (!heading) return;
    const [x, y] = STEP[heading];
    this.#pointer.angle = ANGLE[heading];
    this.#pointer.position.set(at.x + 3 + x * PLOT.w * 1.05, at.y + 4 + y * PLOT.h * 1.2);
  }

  destroy(): void {
    this.sparks.clear();
    this.root.destroy({ children: true });
  }
}
