/**
 * Chém Đầu, played out: she walks past everyone who could be hit, and only then do the scythes come down.
 * Everything has happened already when she sets out. The table decides what is shown when, see `Stage`, and she only looks the part.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import { EFFECTS } from '../../protocol/pacing.ts';
import { sfx } from '../audio/sfx.ts';
import { C, hex } from './art/palette.ts';
import { portrait } from './art/portraits.ts';
import { butterfly, chain, girl, GRIP, scythe, swoosh } from './art/props.ts';
import type { Point } from './fx.ts';
import type { Bounds } from './layout.ts';
import { clamp } from './spring.ts';
import { popIn } from './text.ts';

const { enter, walk, windUp, slash, freeze, fall, leave } = EFFECTS.scythe;
/** When each part ends, in seconds. */
const at = (() => {
  let sum = 0;
  const [entered, walked, raised, slashed, thawed, fallen, gone] = [enter, walk, windUp, slash, freeze, fall, leave].map((ms) => (sum += ms / 1000)) as [number, number, number, number, number, number, number];
  return { entered, walked, raised, slashed, thawed, fallen, gone };
})();
export const REAPER_BEATS = at;

const ease = (t: number): number => t * t * (3 - 2 * t);
const part = (age: number, from: number, to: number): number => clamp((age - from) / (to - from), 0, 1);
/** Over her shoulder, drawn back, and through. */
const [REST, DRAWN, THROUGH] = [0.35, 1.15, -1.35];

/** A blade starts on the side of the middle of the table, where there is room for it. */
export type Target = Point & { /** Swings to the right instead of to the left. */ mirrored: boolean };

export interface Walk {
  bounds: Bounds;
  /** The picture she steps out of. */
  face: string;
  /** Where her feet are when she stops, one for everyone who could be hit. */
  stops: readonly Point[];
  /** Above whom a scythe comes down. */
  hits: readonly Target[];
  /** Her own player was hit: where she stands for that, and does it herself. */
  own: Target | null;
  /** No walking and no swinging, only a picture that fades. */
  calm: boolean;
}
/** Seconds between two steps. */
const STRIDE = 0.2;

export class Reaper {
  readonly root = new Container();
  readonly #walk: Walk;
  readonly #middle: Point;
  /** The portrait that slides in. */
  readonly #picture = new Container();
  readonly #her = new Container({ visible: false });
  readonly #figure = new Container();
  readonly #body = new Sprite({ texture: girl.stand(), anchor: { x: 0.5, y: 1 } });
  readonly #own = new Sprite({ texture: scythe(), anchor: { x: GRIP.x, y: GRIP.y }, scale: 1.3 });
  readonly #chains: Sprite[] = [];
  readonly #blades: { root: Container; blade: Sprite; arc: Sprite }[];
  readonly #butterflies: { sprite: Sprite; born: number; dx: number; size: number }[] = [];
  #nextButterfly = 0;
  #steps = 0;
  #last: Point;

  constructor(walk: Walk) {
    this.#walk = walk;
    const { w, h } = walk.bounds;
    this.#middle = { x: w / 2, y: h * 0.44 };
    this.#last = this.#middle;
    this.root.eventMode = 'none';

    if (!walk.calm) {
      for (const [x, tilt] of [[4, 0.02], [20, -0.07], [w - 4, -0.02], [w - 20, 0.07]] as const) {
        this.#chains.push(this.root.addChild(new Sprite({ texture: chain(), anchor: { x: 0.5, y: 0 }, position: { x, y: -20 }, rotation: tilt })));
      }
    }
    for (const [size, tint] of [[4, C.ink], [2, '#a8dcea']] as const) {
      const edge = this.#picture.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(tint), anchor: 0.5 }));
      edge.setSize(64 + size * 2, 80 + size * 2);
    }
    void portrait(walk.face).then((art) => {
      if (!this.root.destroyed) this.#picture.addChild(new Sprite({ texture: Texture.from(art), anchor: 0.5 })).texture.source.scaleMode = 'nearest';
    });
    const shade = this.#her.addChild(new Sprite({ texture: Texture.WHITE, tint: 0, alpha: 0.35, anchor: 0.5 }));
    shade.setSize(34, 5);
    this.#own.position.set(13, -22); // in her hand, behind her
    this.#figure.addChild(this.#own, this.#body);
    this.#her.addChild(this.#figure);
    this.root.addChild(this.#picture, this.#her);

    this.#blades = (walk.calm ? [] : walk.hits).map(({ x, y, mirrored }) => {
      const root = this.root.addChild(new Container({ x, y, visible: false }));
      root.scale.x = mirrored ? -1 : 1;
      const arc = root.addChild(new Sprite({ texture: swoosh(), anchor: 0.5, tint: 0xe9fbff, blendMode: 'add', visible: false, scale: 1.25 }));
      const blade = root.addChild(new Sprite({ texture: scythe(), anchor: { x: GRIP.x, y: GRIP.y }, position: { x: 34, y: 26 }, scale: 1.6 }));
      return { root, blade, arc };
    });
  }

  get #struck(): boolean {
    return this.#walk.hits.length > 0 || this.#walk.own !== null;
  }

  update(age: number): void {
    if (this.#walk.calm) {
      this.#picture.position.set(this.#middle.x, this.#middle.y);
      this.root.alpha = Math.min(part(age, 0, at.entered), 1 - part(age, at.raised, at.slashed));
      return;
    }
    this.#rattle(age);
    this.#move(age);
    this.#swing(age);
    this.#flutter(age);
    this.root.alpha = 1 - part(age, at.gone - 0.15, at.gone);
  }

  /** Loud while she comes in, and once more when the blades hit. */
  #rattle(age: number): void {
    const force = Math.max(1 - part(age, 0.3, 1.1), this.#struck && age > at.slashed ? 1 - part(age, at.thawed, at.fallen) : 0);
    this.#chains.forEach((c, i) => {
      const side = i < 2 ? -1 : 1;
      const out = (1 - ease(part(age, 0, 0.3))) * 40 + ease(part(age, at.fallen, at.gone)) * 40;
      c.x = (side < 0 ? 4 + i * 16 : this.#walk.bounds.w - 4 - (i - 2) * 16) + side * out + Math.sin(age * 31 + i * 2) * 2.4 * force;
      c.y = -20 + Math.sin(age * 23 + i) * 5 * force;
    });
  }

  /** Between two stops she walks for most of the time, and stands still for the rest. Nobody gets more of it than anyone else. */
  #move(age: number): void {
    const { stops, own, bounds } = this.#walk;
    const door = { x: this.#middle.x, y: this.#middle.y + 34 };
    let here = door;
    let walking = false;
    if (age < at.entered) {
      // The portrait slides in, and she steps out of it.
      const out = part(age, at.entered * 0.72, at.entered);
      this.#picture.position.set(-60 + (this.#middle.x + 60) * ease(part(age, 0, at.entered * 0.55)), this.#middle.y);
      this.#picture.scale.set(1.2 + out * 0.25);
      this.#picture.alpha = 1 - out;
      this.#her.visible = out > 0;
      this.#her.scale.set(0.6 + 0.4 * popIn(out));
    } else if (age < at.walked) {
      this.#picture.visible = false;
      this.#her.visible = true;
      this.#her.scale.set(1);
      const leg = (at.walked - at.entered) / stops.length;
      const i = Math.min(stops.length - 1, Math.floor((age - at.entered) / leg));
      const [from, to] = [stops[i - 1] ?? door, stops[i]!];
      const t = clamp(((age - at.entered) / leg - i) / 0.6, 0, 1);
      here = { x: from.x + (to.x - from.x) * ease(t), y: from.y + (to.y - from.y) * ease(t) };
      walking = t < 1;
    } else {
      const last = stops.at(-1) ?? door;
      const back = own ? ease(part(age, at.walked, at.walked + (at.raised - at.walked) * 0.55)) : 0;
      here = { x: last.x + ((own?.x ?? 0) - last.x) * back, y: last.y + ((own?.y ?? 0) - last.y) * back };
      const off = ease(part(age, this.#struck ? at.fallen : at.slashed, at.gone));
      here.x += ((here.x < bounds.w / 2 ? -80 : bounds.w + 80) - here.x) * off;
      walking = (back > 0 && back < 1) || (off > 0 && off < 1);
    }
    const stride = Math.floor(age / STRIDE);
    if (walking && stride !== this.#steps) sfx.play('step');
    this.#steps = stride;
    const lifted = walking && (age / STRIDE) % 1 < 0.6;
    this.#body.texture = girl[!lifted ? 'stand' : stride % 2 === 0 ? 'left' : 'right']();
    // The scythe hangs behind her on the way. For her own player she turns around.
    const dx = here.x - this.#last.x;
    if (Math.abs(dx) > 0.3) this.#figure.scale.x = dx > 0 ? -1 : 1;
    if (own && !walking && age > at.walked && age < at.fallen) this.#figure.scale.x = own.mirrored ? -1 : 1;
    this.#last = here;
    const bob = walking ? Math.abs(Math.sin((age / STRIDE) * Math.PI)) * 4 : 0;
    const shrug = this.#struck ? 0 : Math.sin(part(age, at.walked + 0.05, at.raised) * Math.PI);
    this.#her.position.set(Math.round(here.x), Math.round(here.y));
    this.#figure.y = -Math.round(bob);
    this.#figure.scale.y = 1 + shrug * 0.08;
    this.#figure.rotation = walking ? Math.sin((age / STRIDE / 2) * Math.PI) * 0.05 : shrug * 0.08;
  }

  /** A short wind-up, one quick arc, and then nothing moves for a moment. */
  #swing(age: number): void {
    const raised = popIn(part(age, at.walked, at.raised));
    const through = part(age, at.raised, at.slashed);
    const turn = REST + (DRAWN - REST) * raised + (THROUGH - DRAWN) * ease(through);
    this.#own.rotation = this.#walk.own ? turn : REST - (this.#struck ? 0 : 0.5 * part(age, at.walked, at.raised));
    for (const { root, blade, arc } of this.#blades) {
      root.visible = age > at.walked && age < at.fallen;
      root.alpha = 1 - part(age, at.thawed + 0.1, at.fallen);
      root.scale.set((0.4 + 0.6 * raised) * Math.sign(root.scale.x), 0.4 + 0.6 * raised);
      blade.rotation = turn;
      arc.visible = through > 0.25;
      arc.rotation = -0.4 - ease(through) * 0.9;
      arc.alpha = 0.9 * (1 - part(age, at.thawed, at.thawed + 0.25));
    }
  }

  #flutter(age: number): void {
    if (this.#her.visible && age > this.#nextButterfly && age < at.fallen) {
      this.#nextButterfly = age + 0.13;
      const sprite = this.root.addChildAt(new Sprite({ texture: butterfly[0]!(), anchor: 0.5 }), 0);
      sprite.position.set(this.#her.x + (Math.random() - 0.5) * 44, this.#her.y - 10 - Math.random() * 46);
      this.#butterflies.push({ sprite, born: age, dx: (Math.random() - 0.5) * 26, size: Math.random() < 0.3 ? 2 : 1 });
    }
    for (const b of this.#butterflies) {
      const t = (age - b.born) / 1.1;
      b.sprite.visible = t < 1;
      if (t >= 1) continue;
      b.sprite.texture = butterfly[Math.floor((age + b.born) * 9) % 2]!();
      b.sprite.x += b.dx * 0.016 + Math.sin(age * 5 + b.born * 9) * 0.35;
      b.sprite.y -= 0.35;
      b.sprite.alpha = Math.min(1, (1 - t) * 2);
      b.sprite.scale.set(b.size);
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
