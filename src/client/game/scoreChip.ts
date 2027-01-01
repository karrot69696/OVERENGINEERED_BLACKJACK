/**
 * A player's points, big enough to read across the table. The closer they are to
 * winning, the harder the chip glows, the faster it beats and the more embers fly.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import { pixels, steps, sunburst } from './art/light.ts';
import { C, hex } from './art/palette.ts';
import { Pix } from './art/pix.ts';
import { clamp, Spring } from './spring.ts';

const H = 25;
const EMBERS = 7;

/** Numerals for a scoreboard: thick strokes laid out like the segments of a digital clock. */
const DIGIT = { w: 9, h: 15 } as const;
const SEGMENTS: Record<string, readonly [x: number, y: number, w: number, h: number]> = {
  t: [0, 0, 9, 3], m: [0, 6, 9, 3], b: [0, 12, 9, 3],
  l: [0, 0, 3, 9], r: [6, 0, 3, 9], L: [0, 6, 3, 9], R: [6, 6, 3, 9],
  i: [3, 0, 3, 15], f: [1, 1, 3, 3], // the stem and flag of a 1
};
const DRAWN = ['tblrLR', 'ifb', 'trmLb', 'trmRb', 'lrmR', 'tlmRb', 'tlmLRb', 'trR', 'tmblrLR', 'tlrmRb'];

function digit(p: Pix, x: number, y: number, n: string, colour: string): void {
  for (const part of DRAWN[Number(n)]!) {
    const [dx, dy, w, h] = SEGMENTS[part]!;
    p.rect(x + dx, y + dy, w, h, colour);
  }
}

/** Light spilling over the edges of a chip this wide. */
const halos = new Map<number, Texture>();
function halo(w: number): Texture {
  let made = halos.get(w);
  if (!made) {
    const reach = 20;
    const p = new Pix(w + reach * 2, H + reach * 2);
    for (let y = 0; y < p.h; y++) {
      for (let x = 0; x < p.w; x++) {
        const dx = Math.max(reach + 3 - x, 0, x - (p.w - reach - 4));
        const dy = Math.max(reach + 3 - y, 0, y - (p.h - reach - 4));
        p.dot(x, y, steps(1 - Math.hypot(dx, dy) / (reach + 3)));
      }
    }
    halos.set(w, (made = pixels(p)));
  }
  return made;
}
type Metal = readonly [body: string, light: string, shade: string, ink: string];
const UNLIT: Metal = [C.mauve, C.ash, C.plum, C.night];
const GOLD: Metal = [C.gold, C.cream, C.amber, C.ink];
const RED_HOT: Metal = [C.red, '#ffb08a', C.wine, C.cream];

/** The chip with its number on it. */
const chips = new Map<string, Texture>();
function chip(points: number, goal: number): Texture {
  const key = `${points}${points < goal ? '' : '!'}`; // the next match can have another goal
  let made = chips.get(key);
  if (!made) {
    const text = String(points);
    const w = text.length * (DIGIT.w + 2) + 12;
    const [body, light, shade, ink] = points === 0 ? UNLIT : points < goal ? GOLD : RED_HOT;
    const p = new Pix(w, H).panel(0, 0, w, H, C.ink, [3, 2, 1]).panel(1, 1, w - 2, H - 2, body, [2, 1]);
    p.rect(3, 1, w - 6, 1, light).rect(1, 3, 1, H - 8, light).rect(2, H - 4, w - 4, 2, shade).rect(3, H - 2, w - 6, 1, shade);
    [...text].forEach((n, i) => digit(p, 7 + i * (DIGIT.w + 2), 4, n, ink));
    chips.set(key, (made = pixels(p)));
  }
  return made;
}

export class ScoreChip {
  readonly root = new Container();
  /** Light for behind the player's card, so it never washes out what is on it. */
  readonly behind = new Container();
  readonly #rays = new Sprite({ texture: sunburst(), anchor: 0.5, blendMode: 'add' });
  readonly #halo = new Sprite({ anchor: 0.5, blendMode: 'add' });
  readonly #embers = Array.from({ length: EMBERS }, () => new Sprite({ texture: Texture.WHITE, anchor: 0.5, blendMode: 'add' }));
  readonly #chip = new Sprite({ anchor: 0.5 });
  readonly #pop = new Spring(1, 3.2, 0.42);
  #points: number | null = null;
  /** 0 with no points, 1 with enough to win. */
  #heat = 0;

  constructor() {
    this.behind.addChild(this.#rays);
    this.root.addChild(this.#halo, ...this.#embers, this.#chip);
    this.root.eventMode = this.behind.eventMode = 'none';
  }

  /** `right` is where its right edge goes: the chip grows to the left when a second digit arrives. */
  set(points: number, goal: number, right: number): void {
    if (points === this.#points) return;
    if (this.#points !== null) this.#pop.kick(9);
    this.#points = points;
    this.#heat = clamp(points / goal, 0, 1);
    this.#chip.texture = chip(points, goal);
    const { width } = this.#chip.texture;
    this.#halo.texture = halo(width);
    this.root.x = this.behind.x = right - width / 2;
    this.behind.y = this.root.y;
  }

  /** The chip alone, as it is now, and how wide it is. null before there are any points. */
  picture(): { canvas: HTMLCanvasElement; x: number; y: number } | null {
    if (this.#points === null) return null;
    const { source, width, height } = this.#chip.texture;
    return { canvas: source.resource as HTMLCanvasElement, x: this.root.x - width / 2, y: this.root.y - height / 2 };
  }

  update(dt: number, time: number): void {
    const heat = this.#heat;
    this.#chip.scale.set(this.#pop.step(dt));
    const beat = 0.5 + 0.5 * Math.sin(time * (1.6 + heat * 5));
    const tint = hex(heat < 0.5 ? C.gold : heat < 1 ? C.amber : '#ff5a2e');

    this.#halo.visible = heat > 0;
    this.#halo.tint = tint;
    this.#halo.alpha = (0.2 + 0.8 * heat) * (1 - 0.4 * (1 - beat) * heat);
    this.#halo.scale.set(0.7 + heat * 0.4 + beat * heat * 0.14);

    const blaze = clamp((heat - 0.45) / 0.55, 0, 1);
    this.#rays.visible = blaze > 0;
    this.#rays.tint = tint;
    this.#rays.alpha = 0.25 + blaze * 0.75;
    this.#rays.rotation = time * 0.35;
    this.#rays.scale.set(0.9 + blaze * 0.9 + beat * blaze * 0.12);

    this.#embers.forEach((ember, i) => {
      ember.visible = i < Math.round(heat * EMBERS);
      if (!ember.visible) return;
      const life = (time * (0.45 + heat * 0.5) + i * 0.37) % 1;
      const drift = Math.sin(i * 12.9 + Math.floor(time * (0.45 + heat * 0.5) + i * 0.37) * 7.7);
      ember.tint = i % 3 === 0 ? hex(C.cream) : tint;
      ember.alpha = 1 - life;
      ember.position.set(drift * 18 + Math.sin(life * 7 + i) * 2, -6 - life * (20 + heat * 16));
      ember.setSize(life < 0.5 ? 3 : 2);
    });
  }
}
