/**
 * The small girls who stand and fight on the table. Their pictures are in `src/client/assets/figures`.
 * All pictures of one girl are drawn at one size and placed by the point she stands on, so nothing jumps when one follows another.
 */
import { CanvasSource, ColorMatrixFilter, Container, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import antu from '../../assets/figures/antu.json';
import antuUrl from '../../assets/figures/antu.webp?url';
import chimang from '../../assets/figures/chimang.json';
import chimangUrl from '../../assets/figures/chimang.webp?url';
import doatmenh from '../../assets/figures/doatmenh.json';
import doatmenhUrl from '../../assets/figures/doatmenh.webp?url';
import giakimthuat from '../../assets/figures/giakimthuat.json';
import giakimthuatUrl from '../../assets/figures/giakimthuat.webp?url';
import circlesUrl from '../../assets/figures/giakimthuat-circles.webp?url';
import explosionUrl from '../../assets/figures/giakimthuat-explosion.webp?url';
import quyetdau from '../../assets/figures/quyetdau.json';
import quyetdauUrl from '../../assets/figures/quyetdau.webp?url';
import tientri from '../../assets/figures/tientri.json';
import tientriUrl from '../../assets/figures/tientri.webp?url';
import togiac from '../../assets/figures/togiac.json';
import togiacUrl from '../../assets/figures/togiac.webp?url';
import strikeUrl from '../../assets/figures/togiac-strike.webp?url';
import vungkyuc from '../../assets/figures/vungkyuc.json';
import vungkyucUrl from '../../assets/figures/vungkyuc.webp?url';
import clockUrl from '../../assets/figures/vungkyuc-clock.webp?url';
import { GUN_SPEED, MAID_SPEED } from '../../../protocol/pacing.ts';
import type { Point } from '../fx.ts';

export interface Picture {
  x: number;
  y: number;
  w: number;
  h: number;
  left: number;
  top: number;
  ms: number;
  /** For a figure who moves about: how far she has gone by now, and which picture of her gunfire belongs where. All in pixels of her pictures. */
  go?: number;
  fire?: number[];
}
export type Pair = readonly [x: number, y: number];
/** Looking to the right, as they were drawn, or to the left. */
export type Way = 1 | -1;

/** The last picture of `idle` has her eyes closed. Now and then it takes the place of the second one. */
const BLINK = 8;
const BLINKS = new Set([2, 5, 9]);
/** What she does while she waits. Never any faster than it was drawn. */
const AT_EASE = new Set(['idle', 'twirl']);
const seconds = (pictures: readonly Picture[]): number => pictures.reduce((sum, { ms }) => sum + ms, 0) / 1000;

/** How tall Án Tử stands in her pictures, from the ground to the top of her head. */
const TALL = 265;
/** About as tall as a portrait, or a little more. Quarters of a screen pixel, because the pictures have more detail than the table around them. */
const figureSize = (pixel: number): number => Math.max(1, Math.round(0.36 * pixel * 4)) / 4 / pixel;

/** Everything there is of one girl, and how to get it. */
export class Cast<Pose extends string> {
  readonly pictures: Record<Pose, readonly Picture[]>;
  readonly #url: string;
  readonly #tall: number;
  readonly #speed: number;
  readonly #scaleMode: 'linear' | 'nearest';
  #art: Promise<Record<Pose, Texture[]> | null> | undefined;

  /**
   * `tall`: from the ground to the top of her head when she stands there. `speed`: how much faster than her pictures say she does what is not waiting.
   * `scaleMode`: 'nearest' for coarse pixels that are shown larger than they are.
   */
  constructor(pictures: Record<Pose, readonly Picture[]>, url: string, tall: number, speed = 1, scaleMode: 'linear' | 'nearest' = 'linear') {
    this.pictures = pictures;
    this.#url = url;
    this.#tall = tall;
    this.#speed = speed;
    this.#scaleMode = scaleMode;
  }

  /** Art pixels per pixel of her pictures. All girls end up equally tall, on every screen: only Án Tử's size is rounded, the others follow it. */
  size(pixel: number): number {
    return (figureSize(pixel) * TALL) / this.#tall;
  }

  #rate(pose: Pose): number {
    return AT_EASE.has(pose) ? 1 : this.#speed;
  }

  /** Up to five megabytes, so it is only fetched once somebody at the table has her skill. */
  load(): Promise<Record<Pose, Texture[]> | null> {
    return (this.#art ??= (async () => {
      const file = await fetch(this.#url);
      if (!file.ok) throw new Error(`${this.#url}: ${file.status}`);
      // Unpacked away from the page, unlike an <img>, which would hold everything up for as long as that takes.
      const source = new ImageSource({ resource: await createImageBitmap(await file.blob()), scaleMode: this.#scaleMode });
      const cut = ({ x, y, w, h }: Picture): Texture => new Texture({ source, frame: new Rectangle(x, y, w, h) });
      const poses = Object.entries(this.pictures) as [Pose, readonly Picture[]][];
      return Object.fromEntries(poses.map(([pose, list]) => [pose, list.map(cut)])) as Record<Pose, Texture[]>;
    })().catch(() => {
      this.#art = undefined; // the next one to need her tries again
      return null; // everything else about what she does can be seen without her
    }));
  }

  /** How long a pose takes from its first picture to this one, or to its end. */
  until(pose: Pose, picture?: number): number {
    return seconds(this.pictures[pose].slice(0, picture)) / this.#rate(pose);
  }

  /** Which picture of a pose is up after this many seconds. The last one stays. */
  at(pose: Pose, age: number): number {
    let left = age * 1000 * this.#rate(pose) + 0.001; // sums of seconds are a hair off, and a blow has to be there the moment it lands
    const i = this.pictures[pose].findIndex(({ ms }) => (left -= ms) < 0);
    return i < 0 ? this.pictures[pose].length - 1 : i;
  }
}

/** Án Tử, who walks past everyone and swings her scythe. */
export const ANTU = new Cast(antu, antuUrl, TALL);
/** Chí Mạng's maid. `combo` is all four of her blows in a row. */
export const MAID = new Cast(chimang, chimangUrl, 313, MAID_SPEED);
/** Quyết Đấu's gunslinger. `combo` is gun spin, turn, two shots, roll, third shot and back jump. `fire` is what comes out of her gun. */
export const GUN = new Cast(quyetdau, quyetdauUrl, 399, GUN_SPEED);
/** Đoạt Mệnh's girl. `cast`, `yank` and `low` are one picture each, and the rest belongs to her string. `left` and `top` of those only say what was cut off. */
export const GRAPPLER = new Cast(doatmenh, doatmenhUrl, 408);
/**
 * Giả Kim Thuật's chemist, without her pigtails: `tail` is one of them, and they swing by themselves. `cast_` are one picture each, `orb` is the one in her
 * hand and `orbfly` the one that she charges and shoots. `left` and `top` of what is not her only say what was cut off. The circles behind
 * her and the explosion have large files of their own, and she does not wait for them.
 */
const { circles, explosion, ...chemist } = giakimthuat;
export const CHEMIST = new Cast(chemist, giakimthuatUrl, 398);
export const CIRCLES = new Cast({ circles }, circlesUrl, 398);
export const EXPLOSION = new Cast({ explosion }, explosionUrl, 398);

/**
 * Tố Giác's girl. Her hair is a layer of its own, behind the flame in her hand, and `body` is the rest of her: 28 pictures of her breath, 18 in which the
 * flame grows, and 4 for closed eyes. `grab` is everything up to the moment in which she has a portrait. The rest of the fight, and the fire of it, has a
 * large file of its own, which nobody needs before her player has decided.
 */
const { strike, curl, spiral, ...officer } = togiac;
export const OFFICER = new Cast(officer, togiacUrl, 411);
export const STRIKE = new Cast({ strike, curl, spiral }, strikeUrl, 411);

/**
 * Tiên Tri's girl. `idle` and `wind` are two pictures each, with her eyes open and closed, and the game bends them itself, see `sway.ts`: `tassels` hang from
 * her ears, and `ribbons` is what flies loose in the wind. `ball`, `cap` and `tail` are her orb while she waits, `orb` is the same one over her head. The
 * others are the poses in between, and the burst.
 */
export const SEER = new Cast(tientri, tientriUrl, 456);

/**
 * Vùng Ký Ức's girl. `idle` is her with her eyes open and closed, the others are what she does while she turns back time, one picture each. `hair` is what hangs
 * behind her in all of them. The game bends both itself, see `gale.ts`. The sky and the parts of her clock have coarser pixels and a file of their own,
 * and `gear` is a whole turn of each of five wheels.
 */
const { sky, face, hand, hub, gear0, gear1, gear2, gear3, gear4, ...keeper } = vungkyuc;
export const KEEPER = new Cast(keeper, vungkyucUrl, 455);
export const CLOCK = new Cast({ sky, face, hand, hub, gear0, gear1, gear2, gear3, gear4 }, clockUrl, 455, 1, 'nearest');

/** Something small that is painted once, when it is first needed. */
export const drawn = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): (() => Texture) => {
  let made: Texture | undefined;
  return () => {
    if (made) return made;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [w, h];
    draw(canvas.getContext('2d')!);
    return (made = new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: 'linear' }) }));
  };
};

/** A bit of smoke, twenty pixels wide, to be tinted. */
export const puff = drawn(20, 20, (g) => {
  g.fillStyle = '#fff';
  g.fillRect(0, 4, 20, 12);
  g.fillRect(4, 0, 12, 20);
});
/** A blue spark, ten pixels wide. */
export const ember = drawn(10, 10, (g) => {
  g.fillStyle = '#0f7dff';
  g.fillRect(0, 0, 10, 10);
  g.fillStyle = '#8fdcff';
  g.fillRect(2.5, 2.5, 5, 5);
});

/** An effect with several pictures, held by the same point in all of them. */
export class Reel {
  readonly sprite = new Sprite({ visible: false });
  readonly #pictures: readonly Picture[];
  readonly #pin: Pair;
  #art: readonly Texture[] | null = null;

  constructor(pictures: readonly Picture[], pin: Pair) {
    [this.#pictures, this.#pin] = [pictures, pin];
  }

  dress(art: readonly Texture[]): void {
    this.#art = art;
  }

  /** The picture that is up after so many milliseconds of theirs. They go round and round. */
  put([x, y]: Pair, picture: number, size: number, { alpha = 1, angle = 0 }: { alpha?: number; angle?: number } = {}): void {
    const { sprite } = this;
    const list = this.#pictures;
    const i = ((Math.floor(picture) % list.length) + list.length) % list.length;
    if (!this.#art || alpha <= 0) return;
    const { left, top, w, h } = list[i]!;
    sprite.visible = true;
    sprite.texture = this.#art[i]!;
    sprite.anchor.set((this.#pin[0] - left) / w, (this.#pin[1] - top) / h);
    sprite.position.set(x, y);
    sprite.scale.set(size);
    sprite.rotation = angle;
    sprite.alpha = alpha;
  }
}

export class Figure<Pose extends string> {
  readonly root = new Container({ eventMode: 'none' });
  readonly #sprite = this.root.addChild(new Sprite());
  readonly #cast: Cast<Pose | 'idle'>;
  readonly #round: number;
  #art: Record<Pose | 'idle', Texture[]> | null = null;
  #shown = '';
  #way: Way = 1;

  constructor(cast: Cast<Pose | 'idle'>) {
    this.#cast = cast;
    this.#round = cast.until('idle', BLINK);
    void cast.load().then((art) => {
      if (this.root.destroyed) return;
      this.#art = art;
      this.#shown = '';
    });
  }

  /** `pixel`: screen pixels per art pixel. She only ever stands on whole ones, or her outline would shimmer. */
  place({ x, y }: Point, way: Way, pixel: number): void {
    this.#way = way;
    this.root.position.set(Math.round(x * pixel) / pixel, Math.round(y * pixel) / pixel);
    const size = this.#cast.size(pixel);
    this.root.scale.set(way * size, size);
  }

  get way(): Way {
    return this.#way;
  }

  show(pose: Pose | 'idle', picture: number): void {
    if (!this.#art || this.#shown === `${pose}${picture}`) return;
    this.#shown = `${pose}${picture}`;
    const { left, top } = this.#cast.pictures[pose][picture]!;
    this.#sprite.texture = this.#art[pose][picture]!;
    this.#sprite.position.set(left, top);
  }

  idle(age: number): void {
    const i = this.#cast.at('idle', age % this.#round);
    this.show('idle', i === 1 && BLINKS.has(Math.floor(age / this.#round) % 11) ? BLINK : i);
  }

  sigh(): void {
    this.show('idle', BLINK);
  }

  /** Only her shape, in black or in white. */
  silhouette(colour: 'black' | 'white' | null): void {
    this.#sprite.tint = colour === 'black' ? 0 : 0xffffff;
    if ((colour === 'white') === (this.#sprite.filters?.length === 1)) return;
    if (colour !== 'white') return void (this.#sprite.filters = []);
    const white = new ColorMatrixFilter();
    white.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0];
    this.#sprite.filters = [white];
  }

  /** A copy of the way she looks at this moment, for her to leave behind. */
  echo(): Sprite {
    const { texture, x, y } = this.#sprite;
    const { position, scale } = this.root;
    return new Sprite({ texture, position: { x: position.x + x * scale.x, y: position.y + y * scale.y }, scale: { x: scale.x, y: scale.y } });
  }
}

/** The copies of herself somebody quick leaves behind her. */
export class Shadows {
  readonly #of: Figure<string>;
  readonly #colour: number;
  readonly #all: { sprite: Sprite; born: number }[] = [];
  #next = 0;

  constructor(of: Figure<string>, colour: number) {
    [this.#of, this.#colour] = [of, colour];
  }

  /** Leaves one, if it is time for another. */
  drop(time: number): void {
    const { parent } = this.#of.root;
    if (time < this.#next || !parent) return;
    this.#next = time + 0.035;
    const sprite = this.#of.echo();
    sprite.tint = this.#colour;
    parent.addChildAt(sprite, parent.getChildIndex(this.#of.root));
    this.#all.push({ sprite, born: time });
  }

  fade(time: number): void {
    for (const { sprite, born } of this.#all) sprite.alpha = 0.5 * Math.max(0, 1 - (time - born) / GHOST);
    while (this.#all[0] && time > this.#all[0].born + GHOST) this.#all.shift()!.sprite.destroy();
  }
}
const GHOST = 0.24;

/** In pixels of her pictures: how far her feet carry her in one round of `walk`, where the blade lands, and where a strike leaves her. */
const STRIDE = 155;
const REACH = 346;
export const LUNGE = 176;
/** How far in front of her the scythe comes down. */
export const reach = (pixel: number): number => REACH * ANTU.size(pixel);
/** How long a strike takes, without the moment in which everything stands still. The blade is down after `EFFECTS.scythe.swing`. */
export const SLAM = ANTU.until('slam');

/** Án Tử. */
export class Walker extends Figure<keyof typeof antu> {
  #walked = 0;

  constructor() {
    super(ANTU);
  }

  override idle(age: number): void {
    this.#walked = 0; // whenever she sets out again, she begins with the same foot
    super.idle(age);
  }

  /** One more bit of the way. Her legs go by the distance and not by the clock, so her feet never slide. */
  step(distance: number, pixel: number): void {
    const count = ANTU.pictures.walk.length;
    this.#walked += distance / ANTU.size(pixel);
    this.show('walk', Math.floor((this.#walked / STRIDE) * count) % count);
  }
}
