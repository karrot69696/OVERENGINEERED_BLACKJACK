/** A player in a minigame: a cube with their picture on the front. */
import { CanvasSource, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Suit } from '../../../engine/index.ts';
import type { Dir } from '../../../engine/minigames/grid.ts';
import type { Runner } from '../../../engine/minigames/runner.ts';
import { C } from '../art/palette.ts';
import { Pix } from '../art/pix.ts';
import { portrait, PORTRAIT } from '../art/portraits.ts';
import { clamp, Spring } from '../spring.ts';
import { METRE, wing } from './art.ts';

export interface Person {
  name: string;
  portrait: string;
  colour: string;
  /** The same, in the shade. */
  shade: string;
  suit: Suit;
}

const HALF = METRE / 2;
/** How far its back lies behind the front, to the right and up. */
const DEPTH = 9;
const FULL = Math.PI * 2;
/** A jump takes half a second, and so does the somersault. */
const SOMERSAULT = FULL / 0.5;
/** How far it leans over while it slides. */
const LEAN = 0.1;

/** What just happened to a cube, for whoever makes noise and sparks. */
export type Moment = 'jump' | 'land' | 'crash' | 'back';

export class Cube {
  readonly root = new Container();
  readonly #person: Person;
  readonly #sides = new Graphics();
  readonly #front: Sprite;
  readonly #wing: Sprite | null;
  readonly #stretch = new Spring(1, 4, 0.42);
  #turn = 0;
  /** Where the somersault ends. */
  #upright = 0;
  #age = 0;
  /** How long ago the wings beat. */
  #beat = 1;
  #before: Pick<Runner, 'vy' | 'grounded' | 'crashes' | 'down'> | null = null;
  #way: Dir | null = null;

  constructor(person: Person, winged: boolean) {
    this.#person = person;
    this.#front = new Sprite({ texture: faceOf(person), anchor: 0.5 });
    this.#wing = winged ? new Sprite({ texture: wing(), anchor: { x: 0.92, y: 0.75 }, scale: 2 }) : null;
    if (this.#wing) this.root.addChild(this.#wing);
    this.root.addChild(this.#sides, this.#front);
    this.draw();
  }

  /** Moves the way its runner does, and says what became of it. */
  follow(r: Runner, dt: number): Moment | null {
    const before = this.#before ?? r;
    this.#before = { vy: r.vy, grounded: r.grounded, crashes: r.crashes, down: r.down };
    this.#age += dt;
    this.root.visible = r.down === 0;
    // Small corrections to what somebody else is doing must not look like a jump.
    const jumped = this.#wing ? r.vy > before.vy + 1 : !r.grounded && r.vy > 0 && (before.grounded || before.vy <= 0);
    let moment: Moment | null = null;
    if (r.crashes > before.crashes) moment = 'crash';
    else if (r.down === 0 && before.down > 0) moment = 'back';
    else if (jumped) moment = 'jump';
    else if (r.grounded && !before.grounded) moment = 'land';
    if (moment === 'back') this.#stand();
    if (moment === 'jump') this.#stretch.snap(1.16), (this.#beat = 0), (this.#upright += FULL);
    if (moment === 'land') this.#stretch.snap(0.76);
    this.#stretch.to = 1;
    this.#stretch.step(dt);
    if (this.#wing) this.#glide(r, dt);
    else this.#tumble(r, dt);
    this.draw();
    return moment;
  }

  /** Pops up out of nothing, the right way up. */
  #stand(): void {
    this.#turn = this.#upright = 0;
    this.#stretch.snap(0.25);
  }

  #tumble(r: Runner, dt: number): void {
    const left = this.#upright - this.#turn;
    this.#turn += r.grounded ? left * (1 - Math.exp(-dt * 26)) : Math.min(left, dt * SOMERSAULT);
  }

  #glide(r: Runner, dt: number): void {
    const lean = clamp(-r.vy / 11, -0.7, 1) * 0.42;
    this.#turn += (lean - this.#turn) * (1 - Math.exp(-dt * 13));
    this.#beat = Math.min(1, this.#beat + dt / 0.28);
    const flutter = this.#beat < 1 ? Math.cos(this.#beat * FULL) : 0.8 + Math.sin(this.#age * 9) * 0.2;
    this.#wing!.scale.set(2, 2 * flutter);
  }

  /** Slides over the floor that way. Every turn squeezes it a little. */
  slide(way: Dir | null, dt: number): void {
    if (way !== this.#way) this.push();
    this.#way = way;
    const lean = way === 'right' ? LEAN : way === 'left' ? -LEAN : 0;
    this.#turn += (lean - this.#turn) * (1 - Math.exp(-dt * 16));
    this.#stretch.to = 1;
    this.idle(dt);
  }

  /** Ducks down to get going. */
  push(): void {
    this.#stretch.snap(0.8);
  }

  /** Has been knocked silly, and sways on the spot. */
  reel(dt: number): void {
    this.#way = null;
    this.#age += dt;
    this.#turn = Math.sin(this.#age * 10) * 0.17;
    this.#stretch.to = 0.84;
    this.idle(dt);
  }

  /** Bounces once, for the joy of it. */
  hop(): void {
    this.#stretch.kick(5);
    this.#stretch.to = 1;
  }

  /** On its own, when there is no runner to follow. */
  idle(dt: number): void {
    this.#stretch.step(dt);
    this.draw();
  }

  /** The sides you can see depend on how it is turned, so they are drawn anew. */
  draw(): void {
    const tall = this.#stretch.x;
    const wide = 2 - tall;
    const [cos, sin] = [Math.cos(this.#turn), Math.sin(this.#turn)];
    const sink = (1 - tall) * HALF; // squashed towards the floor
    const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => {
      const [x, y] = [a * wide * HALF, b * tall * HALF];
      return { x: x * cos - y * sin, y: x * sin + y * cos + sink };
    });
    const back = corners.map(({ x, y }) => ({ x: x + DEPTH, y: y - DEPTH }));
    // How much each edge faces right and up, where the back is. The others hide their side.
    const facing = corners.map((from, i) => {
      const to = corners[(i + 1) % 4]!;
      const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      return { shown: to.y - from.y + (to.x - from.x) > 0, up: (to.x - from.x) / length };
    });
    const outline = corners.flatMap((near, i) => {
      const [into, out] = [facing[(i + 3) % 4]!.shown, facing[i]!.shown];
      return into && out ? [back[i]!] : into ? [back[i]!, near] : out ? [near, back[i]!] : [near];
    });
    const g = this.#sides.clear().poly(outline).fill(C.ink).stroke({ width: 4, color: C.ink, join: 'round' });
    facing.forEach(({ shown, up }, i) => {
      if (!shown) return;
      const next = (i + 1) % 4;
      const side = [corners[i]!, back[i]!, back[next]!, corners[next]!];
      g.poly(side).fill(this.#person.shade);
      if (up > 0) g.poly(side).fill({ color: this.#person.colour, alpha: up }).poly(side).fill({ color: C.white, alpha: up * 0.35 }); // the light comes from above
    });
    this.#front.position.set(0, sink);
    this.#front.rotation = this.#turn;
    this.#front.setSize(METRE * wide, METRE * tall);
    this.#wing?.position.set(-HALF + 2, sink - 2);
  }
}

/** So many pixels for each pixel of the picture. Its edges stay sharp when it turns, and even when it is tiny. */
const FINE = 4;
const SIDE = METRE * 2;
const faces = new Map<string, Texture>();

/** The front of somebody's cube, for the ranking as well. The picture itself may arrive a moment later. */
export function faceOf({ portrait: id, colour }: Person): Texture {
  const known = faces.get(id + colour);
  if (known) return known;
  const large = new Pix(SIDE * FINE, SIDE * FINE);
  const source = new CanvasSource({ resource: large.canvas, scaleMode: 'linear', autoGenerateMipmaps: true });
  const paint = (art?: HTMLCanvasElement): void => {
    const rect = (x: number, y: number, w: number, h: number, tone: string): void => void large.rect(x * FINE, y * FINE, w * FINE, h * FINE, tone);
    rect(0, 0, SIDE, SIDE, colour);
    rect(3, 3, SIDE - 6, SIDE - 6, C.ink);
    if (art) {
      const unit = art.width / PORTRAIT.w;
      large.ctx.imageSmoothingEnabled = true;
      large.ctx.imageSmoothingQuality = 'high';
      large.ctx.drawImage(art, 2 * unit, 10 * unit, 60 * unit, 60 * unit, 4 * FINE, 4 * FINE, 60 * FINE, 60 * FINE);
    }
    rect(4, 4, 60, 2, '#ffffff55');
    rect(4, 60, 60, 4, '#00000033');
    source.update();
  };
  paint();
  void portrait(id).then(paint);
  const texture = new Texture({ source });
  faces.set(id + colour, texture);
  return texture;
}
