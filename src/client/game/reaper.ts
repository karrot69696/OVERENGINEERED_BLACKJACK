/**
 * Án Tử, played out: from where she has been waiting she walks past everyone who could be hit, and then she is gone.
 * The next moment she stands before whoever it is, and strikes. Everything has happened already when she sets out. The table
 * decides what is shown when, see `Stage`, and she only looks the part.
 */
import { Container, Sprite } from 'pixi.js';
import { EFFECTS } from '../../protocol/pacing.ts';
import { sfx } from '../audio/sfx.ts';
import { Figure, figureSize, LUNGE, pictureAt, SLAM, type Way } from './art/figure.ts';
import { butterfly, chain } from './art/props.ts';
import type { Point } from './fx.ts';
import type { Bounds } from './layout.ts';
import { clamp } from './spring.ts';

/** She stands still for this long before each player, and walks for the rest of the time. Nobody gets more of it than anyone else. */
const LOOK = 0.22;

/** When each part ends, in seconds. */
export function reaperBeats(checked: number) {
  const { setOut, perPlayer, vanish, swing, freeze, fall, leave } = EFFECTS.scythe;
  /** When she has come to a halt before each of them. */
  const stops = Array.from({ length: checked }, (_, i) => (setOut + perPlayer * (i + 1)) / 1000 - LOOK);
  let sum = 0;
  const [walked, vanished, struck, thawed, fallen, gone] = [setOut + perPlayer * checked, vanish, swing, freeze, fall, leave].map((ms) => (sum += ms / 1000)) as [number, number, number, number, number, number];
  return { stops, walked, vanished, struck, thawed, fallen, gone };
}

const part = (age: number, from: number, to: number): number => clamp((age - from) / (to - from), 0, 1);
/** Up to her pace, and down from it again, in the first and the last sixth of the way. */
const pace = (t: number): number => {
  const [ramp, top] = [1 / 6, 6 / 5];
  return t < ramp ? (top * t * t) / (2 * ramp) : t > 1 - ramp ? 1 - (top * (1 - t) ** 2) / (2 * ramp) : top * (t - ramp / 2);
};

export type Stand = Point & { way: Way };

export interface Walk {
  bounds: Bounds;
  /** Screen pixels per art pixel. */
  pixel: number;
  /** Where she has been waiting. */
  from: Stand;
  /** Where she stops, one for everyone who could be hit. */
  stops: readonly Stand[];
  /** Where she stands when she strikes. There is one of her for everyone who is hit. */
  hits: readonly Stand[];
  /** No walking and no swinging, only a picture that fades. */
  calm: boolean;
}

export class Reaper {
  readonly root = new Container({ eventMode: 'none' });
  readonly #walk: Walk;
  readonly #at: ReturnType<typeof reaperBeats>;
  readonly #her = new Figure();
  readonly #strikers: { figure: Figure; spot: Stand }[];
  readonly #gone = new Set<Figure>();
  readonly #chains: Sprite[] = [];
  readonly #butterflies: { sprite: Sprite; born: number; last: number; dx: number; dy: number; size: number }[] = [];
  #nextButterfly = 0;
  #last: Point;

  constructor(walk: Walk) {
    this.#walk = walk;
    this.#at = reaperBeats(walk.stops.length);
    this.#last = walk.from;
    if (!walk.calm) {
      const { w } = walk.bounds;
      for (const [x, tilt] of [[4, 0.02], [20, -0.07], [w - 4, -0.02], [w - 20, 0.07]] as const) {
        this.#chains.push(this.root.addChild(new Sprite({ texture: chain(), anchor: { x: 0.5, y: 0 }, position: { x, y: -20 }, rotation: tilt })));
      }
    }
    this.root.addChild(this.#her.root);
    this.#her.place(walk.from, walk.from.way, walk.pixel);
    // Whoever stands nearer to us is in front.
    this.#strikers = (walk.calm ? [] : [...walk.hits].sort((a, b) => a.y - b.y)).map((spot) => {
      const figure = new Figure();
      figure.place(spot, spot.way, walk.pixel);
      figure.root.visible = false;
      this.root.addChild(figure.root);
      return { figure, spot };
    });
  }

  update(age: number): void {
    const { calm, bounds, pixel, hits } = this.#walk;
    const at = this.#at;
    if (calm) {
      this.#her.place({ x: bounds.w / 2, y: bounds.h / 2 + 40 }, 1, pixel);
      this.#her.show('idle', 0);
      this.root.alpha = Math.min(part(age, 0, 0.5), 1 - part(age, at.vanished, at.struck));
      return;
    }
    this.#rattle(age);
    if (age < at.walked) this.#go(age);
    else if (hits.length > 0) this.#strike(age);
    else if (age < at.struck) this.#her.sigh(); // nobody
    else {
      this.#her.idle(age - at.struck);
      if (age > at.fallen) this.#leave(this.#her, age);
    }
    this.#flutter(age);
  }

  /** Loud while she sets out, and once more when the blades hit. */
  #rattle(age: number): void {
    const { struck, thawed, fallen, gone } = this.#at;
    const { hits, bounds } = this.#walk;
    const ease = (t: number): number => t * t * (3 - 2 * t);
    const force = Math.max(1 - part(age, 0.3, 1.1), hits.length > 0 && age > struck ? 1 - part(age, thawed, fallen) : 0);
    this.#chains.forEach((c, i) => {
      const side = i < 2 ? -1 : 1;
      const out = (1 - ease(part(age, 0, 0.3))) * 40 + ease(part(age, fallen, gone)) * 40;
      c.x = (side < 0 ? 4 + i * 16 : bounds.w - 4 - (i - 2) * 16) + side * out + Math.sin(age * 31 + i * 2) * 2.4 * force;
      c.y = -20 + Math.sin(age * 23 + i) * 5 * force;
    });
  }

  #go(age: number): void {
    const { stops, from, pixel } = this.#walk;
    const i = this.#at.stops.findIndex((stop) => age < stop + LOOK);
    const [start, end] = [stops[i - 1] ?? from, stops[i] ?? from];
    const began = i > 0 ? this.#at.stops[i - 1]! + LOOK : 0;
    const there = this.#at.stops[i] ?? 0;
    const t = there > 0 ? pace(part(age, began, there)) : 1;
    const here = { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
    const far = Math.hypot(here.x - this.#last.x, here.y - this.#last.y);
    if (t < 1) {
      const dx = end.x - start.x;
      this.#her.place(here, Math.abs(dx) < 4 ? this.#her.way : dx > 0 ? 1 : -1, pixel);
      if (this.#her.step(far, pixel)) sfx.play('step');
    } else {
      this.#her.place(end, end.way, pixel);
      this.#her.idle(age - there);
    }
    this.#last = here;
  }

  #strike(age: number): void {
    const { vanished, struck, thawed, fallen } = this.#at;
    const { pixel } = this.#walk;
    if (this.#her.root.visible) this.#puff(this.#her, age);
    this.#her.root.visible = false;
    if (age < vanished) return;
    for (const { figure, spot } of this.#strikers) {
      if (!figure.root.visible) this.#puff(figure, age);
      figure.root.visible = true;
      // Nothing moves while the blade hits. After that the strike goes on where it was.
      const seconds = age < struck ? age - vanished : Math.max(struck, age - (thawed - struck)) - vanished;
      if (seconds < SLAM) figure.show('slam', pictureAt('slam', seconds));
      else {
        // The strike has carried her forward in the pictures themselves. From here on she stands there.
        figure.place({ x: spot.x + spot.way * LUNGE * figureSize(pixel), y: spot.y }, spot.way, pixel);
        figure.idle(seconds - SLAM);
      }
      if (age > fallen) this.#leave(figure, age);
    }
  }

  #leave(figure: Figure, age: number): void {
    if (!this.#gone.has(figure)) this.#puff(figure, age);
    this.#gone.add(figure);
    figure.root.alpha = 1 - part(age, this.#at.fallen, this.#at.fallen + 0.2);
  }

  /** All that is left where she was a moment ago. */
  #puff({ root }: Figure, age: number): void {
    for (let i = 0; i < 12; i++) {
      const [around, far] = [Math.random() * Math.PI * 2, Math.random()];
      this.#release({ x: root.x + Math.cos(around) * 20 * far, y: root.y - 44 + Math.sin(around) * 38 * far }, Math.cos(around) * (20 + 50 * far), Math.sin(around) * 40 * far - 18, age);
    }
  }

  #release({ x, y }: Point, dx: number, dy: number, age: number): void {
    const sprite = this.root.addChild(new Sprite({ texture: butterfly[0]!(), anchor: 0.5 }));
    sprite.position.set(x, y);
    this.#butterflies.push({ sprite, born: age, last: age, dx, dy, size: Math.random() < 0.3 ? 2 : 1 });
  }

  #flutter(age: number): void {
    if (age > this.#nextButterfly && age < this.#at.walked) {
      this.#nextButterfly = age + 0.13;
      const { x, y } = this.#her.root;
      this.#release({ x: x + (Math.random() - 0.5) * 50, y: y - 14 - Math.random() * 70 }, (Math.random() - 0.5) * 26, -21, age);
    }
    for (const b of this.#butterflies) {
      const t = (age - b.born) / 1.1;
      b.sprite.visible = t < 1;
      if (t >= 1) continue;
      const dt = age - b.last;
      b.last = age;
      b.sprite.texture = butterfly[Math.floor((age + b.born) * 9) % 2]!();
      b.sprite.x += (b.dx + Math.sin(age * 5 + b.born * 9) * 21) * dt;
      b.sprite.y += b.dy * dt;
      b.sprite.alpha = Math.min(1, (1 - t) * 2);
      b.sprite.scale.set(b.size);
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
