/**
 * Án Tử as a small figure that stands, walks and strikes. Her pictures are in `src/client/assets/figures`.
 * All of them are drawn at one size and placed by the point she stands on, so nothing jumps when one follows another.
 */
import { Container, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import data from '../../assets/figures/antu.json';
import url from '../../assets/figures/antu.webp?url';
import type { Point } from '../fx.ts';

export type Pose = keyof typeof data;
/** Looking to the right, as she was drawn, or to the left. */
export type Way = 1 | -1;

/** In pixels of her pictures: how far her feet carry her in one round of `walk`, where the blade lands, and where a strike leaves her. */
const STRIDE = 155;
const REACH = 346;
export const LUNGE = 176;
/** The blade is down at this picture of `slam`. `EFFECTS.scythe.swing` is how long it takes to get there. */
export const IMPACT = 7;
/** The last picture of `idle` has her eyes closed. Now and then it takes the place of the second one. */
const BLINK = 8;
const BLINKS = new Set([2, 5, 9]);

/** About as tall as a portrait. Quarters of a screen pixel, because the pictures have more detail than the table around them. */
export const figureSize = (pixel: number): number => Math.max(1, Math.round(0.36 * pixel * 4)) / 4 / pixel;
/** How far in front of her the blade comes down. */
export const reach = (pixel: number): number => REACH * figureSize(pixel);

let art: Promise<Record<Pose, Texture[]> | null> | undefined;
/** Half a megabyte, so it is only fetched once somebody at the table has her skill. */
export function loadFigure(): Promise<Record<Pose, Texture[]> | null> {
  return (art ??= (async () => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const source = new ImageSource({ resource: image, scaleMode: 'linear' });
    const cut = (pose: Pose): Texture[] => data[pose].map(({ x, y, w, h }) => new Texture({ source, frame: new Rectangle(x, y, w, h) }));
    return { idle: cut('idle'), walk: cut('walk'), slam: cut('slam') };
  })().catch(() => {
    art = undefined; // the next one to need her tries again
    return null; // everything else about the strike can be seen without her
  }));
}

/** Which picture of a pose is up after this many seconds. The last one stays. */
export function pictureAt(pose: Pose, seconds: number): number {
  let left = seconds * 1000;
  const i = data[pose].findIndex(({ ms }) => (left -= ms) < 0);
  return i < 0 ? data[pose].length - 1 : i;
}
const lengthOf = (pictures: readonly { ms: number }[]): number => pictures.reduce((sum, { ms }) => sum + ms, 0) / 1000;
const IDLE = lengthOf(data.idle.slice(0, BLINK));
/** How long a strike takes, without the moment in which everything stands still. */
export const SLAM = lengthOf(data.slam);

export class Figure {
  readonly root = new Container({ eventMode: 'none' });
  readonly #sprite = this.root.addChild(new Sprite());
  #art: Record<Pose, Texture[]> | null = null;
  #shown = '';
  #walked = 0;
  #way: Way = 1;

  constructor() {
    void loadFigure().then((art) => {
      if (this.root.destroyed) return;
      this.#art = art;
      this.#shown = '';
    });
  }

  /** `pixel`: screen pixels per art pixel. She only ever stands on whole ones, or her outline would shimmer. */
  place({ x, y }: Point, way: Way, pixel: number): void {
    this.#way = way;
    this.root.position.set(Math.round(x * pixel) / pixel, Math.round(y * pixel) / pixel);
    this.root.scale.set(way * figureSize(pixel), figureSize(pixel));
  }

  get way(): Way {
    return this.#way;
  }

  show(pose: Pose, picture: number): void {
    if (!this.#art || this.#shown === `${pose}${picture}`) return;
    this.#shown = `${pose}${picture}`;
    const { left, top } = data[pose][picture]!;
    this.#sprite.texture = this.#art[pose][picture]!;
    this.#sprite.position.set(left, top);
  }

  idle(seconds: number): void {
    this.#walked = 0; // whenever she sets out again, she begins with the same foot
    const i = pictureAt('idle', seconds % IDLE);
    this.show('idle', i === 1 && BLINKS.has(Math.floor(seconds / IDLE) % 11) ? BLINK : i);
  }

  sigh(): void {
    this.show('idle', BLINK);
  }

  /** One more bit of the way. Her legs go by the distance and not by the clock, so her feet never slide. True when one of them lands. */
  step(distance: number, pixel: number): boolean {
    const count = data.walk.length;
    const before = Math.floor((this.#walked / STRIDE) * count);
    this.#walked += distance / figureSize(pixel);
    const now = Math.floor((this.#walked / STRIDE) * count);
    this.show('walk', now % count);
    return Math.floor(now / 4) > Math.floor(before / 4); // the first and the fifth picture
  }
}
