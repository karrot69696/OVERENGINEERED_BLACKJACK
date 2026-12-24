/** A board on screen: a plan of building plots on the card table. Whoever slides over a plot gets it in their colour. */
import { Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import type { Seat } from '../../../engine/index.ts';
import { COLUMNS, ROWS, STEP, type Dir } from '../../../engine/minigames/grid.ts';
import { sfx } from '../../audio/sfx.ts';
import { vi } from '../../i18n/vi.ts';
import { C, hex } from '../art/palette.ts';
import { Fx, type Point } from '../fx.ts';
import type { Bounds } from '../layout.ts';
import { Spring } from '../spring.ts';
import { PixelText } from '../text.ts';
import { arrow, felt, MARGIN, METRE, owned, plan, PLOT, ROW } from './art.ts';
import { Overhead } from './board.ts';
import { Cube, type Person } from './cube.ts';
import type { Scramble } from './scramble.ts';
import type { Scene } from './show.ts';

/** Cubes are a little smaller than plots, so that you see whose land they are on. */
const ZOOM = 0.86;
const HALF = (METRE * ZOOM) / 2;
/** From the front edge of a plot to the cube that stands on it. */
const FOOT = 5;
/** What is left of the ranking and the clock. */
const [BESIDE, UNDER] = [ROW.w + 10, 45];
/** Without a new plot for so many seconds, a streak is over. */
const LULL = 0.3;
/** So many plots in a row that belonged to somebody are worth a shout. */
const ROBBERY = 4;
const ANGLE: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 };

interface Plot {
  sprite: Sprite;
  owner: Seat | null;
  /** It jumps when it changes hands. */
  size: Spring;
}

export class Field implements Scene {
  readonly root = new Container();
  readonly #scramble: Scramble;
  readonly #people: readonly Person[];
  /** The whole screen's effects, for what shakes it. */
  readonly #screen: Fx;
  readonly #sparks = new Fx();
  readonly #cloth: TilingSprite;
  /** Everything that lies on the cloth. Its middle is the corner of the first plot. */
  readonly #board = new Container();
  readonly #plots: Plot[];
  readonly #shadows: Sprite[];
  readonly #cubes: Cube[];
  /** Points to where you are going. */
  readonly #pointer: Sprite;
  /** Shows which one you are, until you move. */
  readonly #you = new Container();
  readonly #overhead: Overhead;
  #streak = 0;
  #robbed = 0;
  #lull = 0;
  #age = 0;
  #stopped = false;

  constructor(scramble: Scramble, people: readonly Person[], screen: Fx) {
    this.#scramble = scramble;
    this.#people = people;
    this.#screen = screen;
    this.#cloth = new TilingSprite({ texture: felt(), width: 1, height: 1 });
    const land = this.#board.addChild(new Container());
    land.addChild(new Sprite({ texture: plan(), x: -MARGIN, y: -MARGIN }));
    this.#plots = Array.from({ length: COLUMNS * ROWS }, (_, tile) => {
      const sprite = land.addChild(new Sprite({ anchor: 0.5, visible: false }));
      sprite.position.set((tile % COLUMNS + 0.5) * PLOT.w, (Math.floor(tile / COLUMNS) + 0.5) * PLOT.h);
      return { sprite, owner: null, size: new Spring(1, 4.5, 0.45) };
    });
    this.#shadows = people.map(() => {
      const shadow = this.#board.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), anchor: 0.5, alpha: 0.3 }));
      shadow.setSize(METRE * ZOOM + 8, 9);
      return shadow;
    });
    this.#pointer = this.#board.addChild(new Sprite({ texture: arrow(), anchor: 0.5, visible: false }));
    const standing = this.#board.addChild(new Container({ sortableChildren: true }));
    this.#cubes = people.map((person) => {
      const cube = new Cube(person, false);
      cube.root.scale.set(ZOOM);
      return standing.addChild(cube.root), cube;
    });
    this.#you.addChild(new Sprite({ texture: arrow(), anchor: 0.5, angle: 180 }));
    this.#you.addChild(new PixelText(vi.minigame.you, { colour: C.gold })).y = -16;
    this.#board.addChild(this.#you, this.#sparks.root);
    this.#overhead = new Overhead(people, scramble.you);
    this.root.addChild(this.#cloth, this.#board, this.#overhead.root);
  }

  get middle(): number {
    return this.#board.x + (COLUMNS * PLOT.w) / 2;
  }

  resize(bounds: Bounds): void {
    const { w, h, left } = bounds;
    const [wide, high] = [COLUMNS * PLOT.w, ROWS * PLOT.h];
    this.#cloth.setSize(w, h);
    this.#board.x = Math.round(Math.max(left + BESIDE, (w - wide) / 2 - MARGIN)) + MARGIN;
    this.#board.y = Math.round(Math.max(UNDER, (h - high) / 2 - MARGIN)) + MARGIN;
    this.#overhead.place(bounds, { x: this.middle, y: this.#board.y + high + MARGIN + 13 });
  }

  remind(text: string): void {
    this.#overhead.remind(text);
  }

  stop(): void {
    this.#stopped = true;
  }

  update(dt: number, now: number): void {
    if (this.#stopped) return;
    this.#age += dt;
    this.#scramble.update(now);
    this.#cubes.forEach((cube, seat) => this.#move(cube, seat, dt));
    this.#sell(dt);
    this.#point();
    this.#sparks.update(dt);
    this.#overhead.show(this.#scramble, dt, now);
  }

  /** The middle of somebody's cube. */
  #middle(seat: Seat): Point {
    const { x, y } = this.#scramble.spot(seat);
    return { x: (x + 0.5) * PLOT.w - 3, y: (y + 1) * PLOT.h - FOOT - HALF };
  }

  #move(cube: Cube, seat: Seat, dt: number): void {
    const at = this.#middle(seat);
    const mine = seat === this.#scramble.you;
    cube.root.position.set(at.x, at.y);
    cube.root.zIndex = at.y + Number(mine); // whoever stands further down is in front, and you are in front of who is beside you
    cube.root.alpha = this.#scramble.lost[seat] ? 0.35 : 1;
    this.#shadows[seat]!.position.set(at.x + 3, at.y + HALF);
    cube.slide(this.#scramble.way(seat), dt);
  }

  /** Every plot looks like it belongs to its owner, and jumps when that has just changed. */
  #sell(dt: number): void {
    const { you, owners } = this.#scramble;
    this.#lull += dt;
    if (this.#lull > LULL) this.#streak = this.#robbed = 0;
    this.#plots.forEach((plot, tile) => {
      const owner = owners[tile]!;
      const { sprite, size, owner: before } = plot;
      if (owner !== before) {
        plot.owner = owner;
        sprite.visible = owner !== null;
        if (owner !== null) sprite.texture = owned(this.#people[owner]!);
        size.snap(0.45);
        size.to = 1;
        if (owner === you && owner !== null) this.#take(sprite, before);
      }
      if (size.x !== 1) {
        size.step(dt);
        if (Math.abs(size.x - 1) < 0.01 && Math.abs(size.v) < 0.1) size.snap(1);
        sprite.scale.set(size.x);
      }
    });
  }

  /** You have got one more. */
  #take(at: Point, from: Seat | null): void {
    if (this.#age < 0.1) return; // the corner you start in, or what you had before the page was loaded
    this.#lull = 0;
    this.#streak++;
    const mine = this.#people[this.#scramble.you!]!;
    if (from === null) {
      this.#sparks.burst(at, [mine.colour, C.cream], 3, 60);
      return void sfx.play('plot', Math.min(this.#streak, 12));
    }
    this.#robbed++;
    this.#sparks.burst(at, [this.#people[from]!.colour, this.#people[from]!.shade, C.cream], 9, 110);
    sfx.play('rob', Math.min(this.#robbed, 10));
    if (this.#robbed !== ROBBERY) return;
    const shout = this.#sparks.say({ x: at.x, y: Math.max(at.y - 44, 4) }, vi.minigame.robbing, { size: 2, colour: C.red }, 0.8, 14);
    shout.x = Math.min(Math.max(at.x, shout.wide / 2), COLUMNS * PLOT.w - shout.wide / 2); // the board always fits on the screen
    this.#screen.rumble(0.35);
  }

  /** Your own cube is the only one with something around it. */
  #point(): void {
    const { you, heading, idle } = this.#scramble;
    this.#you.visible = you !== null && idle;
    this.#pointer.visible = heading !== null;
    if (you === null) return;
    const at = this.#middle(you);
    this.#you.position.set(at.x + 3, at.y - HALF - 20 + Math.round(Math.sin(this.#age * 7) * 2));
    if (!heading) return;
    const [x, y] = STEP[heading];
    this.#pointer.angle = ANGLE[heading];
    this.#pointer.position.set(at.x + 3 + x * PLOT.w * 1.05, at.y + 4 + y * PLOT.h * 1.2);
  }

  destroy(): void {
    this.#sparks.clear();
    this.root.destroy({ children: true });
  }
}
