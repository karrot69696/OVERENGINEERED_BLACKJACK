/** Sparks, beams, floating words and screen shake. */
import { Container, Sprite, Texture } from 'pixi.js';
import { C, hex } from './art/palette.ts';
import { star } from './art/props.ts';
import { PixelText, type TextLook } from './text.ts';

interface Spark {
  sprite: Sprite;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  age: number;
  size: number;
  spin: number;
}

interface Word {
  text: PixelText;
  age: number;
  life: number;
  rise: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

const MAX_SPARKS = 420;

export class Fx {
  readonly root = new Container();
  readonly shake = { x: 0, y: 0, angle: 0 };
  /** Players who get motion sick can turn this off. */
  shakeOn = true;
  readonly #sparks: Spark[] = [];
  readonly #pool: Sprite[] = [];
  readonly #words: Word[] = [];
  readonly #sparkLayer = new Container();
  #trauma = 0;
  #time = 0;

  constructor() {
    this.root.addChild(this.#sparkLayer);
    this.root.eventMode = 'none';
  }

  rumble(amount: number): void {
    this.#trauma = Math.min(1, this.#trauma + amount);
  }

  #spark(at: Point, colour: string, o: { vx: number; vy: number; gravity: number; life: number; size: number }, texture: Texture = Texture.WHITE): void {
    if (this.#sparks.length >= MAX_SPARKS) return;
    const sprite = this.#pool.pop() ?? new Sprite({ texture: Texture.WHITE, anchor: 0.5 });
    sprite.texture = texture;
    sprite.tint = hex(colour);
    sprite.position.set(at.x, at.y);
    this.#sparkLayer.addChild(sprite);
    this.#sparks.push({ sprite, age: 0, spin: (Math.random() - 0.5) * 12, ...o });
  }

  burst(at: Point, colours: readonly string[], count = 18, power = 120): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = power * (0.35 + Math.random() * 0.8);
      this.#spark(at, colours[i % colours.length]!, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - power * 0.35,
        gravity: 260,
        life: 0.45 + Math.random() * 0.45,
        size: 2 + Math.floor(Math.random() * 3),
      });
    }
  }

  /** Little stars that hang in the air for a while before they go out. */
  stars(at: Point, colours: readonly string[], count = 12, power = 70): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = power * (0.3 + Math.random() * 0.9);
      this.#spark(at, colours[i % colours.length]!, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - power * 0.2,
        gravity: 45,
        life: 0.55 + Math.random() * 0.5,
        size: 6 + Math.floor(Math.random() * 3) * 2,
      }, star());
    }
  }

  /** One more bit of the trail behind something quick. It stays where it is and goes out. */
  trail(at: Point, colour: string): void {
    this.#spark(at, colour, { vx: 0, vy: 0, gravity: 0, life: 0.4, size: 5 });
  }

  confetti(w: number): void {
    const colours = [C.gold, C.red, C.jade, C.sky, C.pink, C.violet];
    for (let i = 0; i < 160; i++) {
      this.#spark({ x: Math.random() * w, y: -10 - Math.random() * 160 }, colours[i % colours.length]!, {
        vx: (Math.random() - 0.5) * 50,
        vy: 60 + Math.random() * 90,
        gravity: 26,
        life: 2.5 + Math.random() * 1.5,
        size: 3 + Math.floor(Math.random() * 3),
      });
    }
  }

  /** The dotted line from whoever acts to whoever it is aimed at. */
  beam(from: Point, to: Point, colour: string): void {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.max(6, Math.floor(distance / 9));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const arc = Math.sin(t * Math.PI) * distance * 0.12;
      this.#sparks.push({
        sprite: this.#dot({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - arc }, i % 3 === 0 ? C.cream : colour),
        age: -t * 0.28,
        life: 0.42,
        vx: 0,
        vy: 0,
        gravity: 0,
        size: 4,
        spin: 6,
      });
    }
  }

  #dot(at: Point, colour: string): Sprite {
    const sprite = this.#pool.pop() ?? new Sprite({ texture: Texture.WHITE, anchor: 0.5 });
    sprite.texture = Texture.WHITE;
    sprite.tint = hex(colour);
    sprite.position.set(at.x, at.y);
    sprite.visible = false;
    return this.#sparkLayer.addChild(sprite);
  }

  /** Words that jump up, hang for a moment and fade. */
  say(at: Point, text: string, look: TextLook = {}, life = 1.1, rise = 22): PixelText {
    const word = this.root.addChild(new PixelText(text, { pop: true, ...look }));
    word.position.set(at.x, at.y);
    this.#words.push({ text: word, age: 0, life, rise, y: at.y });
    return word;
  }

  clear(): void {
    for (const s of this.#sparks.splice(0)) this.#recycle(s.sprite);
    for (const w of this.#words.splice(0)) w.text.destroy({ children: true });
  }

  #recycle(sprite: Sprite): void {
    this.#sparkLayer.removeChild(sprite);
    sprite.visible = true;
    this.#pool.push(sprite);
  }

  update(dt: number): void {
    this.#time += dt;
    for (let i = this.#sparks.length - 1; i >= 0; i--) {
      const s = this.#sparks[i]!;
      s.age += dt;
      if (s.age < 0) continue;
      if (s.age >= s.life) {
        this.#sparks.splice(i, 1);
        this.#recycle(s.sprite);
        continue;
      }
      s.sprite.visible = true;
      s.vy += s.gravity * dt;
      s.sprite.x += s.vx * dt;
      s.sprite.y += s.vy * dt;
      s.sprite.rotation += s.spin * dt;
      const left = 1 - s.age / s.life;
      s.sprite.setSize(Math.max(1, s.size * Math.min(1, left * 1.8)));
    }
    for (let i = this.#words.length - 1; i >= 0; i--) {
      const w = this.#words[i]!;
      w.age += dt;
      w.text.update(dt);
      w.text.y = w.y - w.rise * (1 - Math.exp(-w.age * 5));
      w.text.alpha = Math.min(1, (w.life - w.age) * 5);
      if (w.age >= w.life) {
        this.#words.splice(i, 1);
        w.text.destroy({ children: true });
      }
    }
    this.#trauma = Math.max(0, this.#trauma - dt * 1.9);
    const power = this.shakeOn ? this.#trauma ** 2 : 0;
    const wobble = (seed: number): number => Math.sin(this.#time * 61 + seed) * Math.sin(this.#time * 37 + seed * 2.3);
    this.shake.x = wobble(1) * 9 * power;
    this.shake.y = wobble(5) * 9 * power;
    this.shake.angle = wobble(9) * 0.02 * power;
  }
}
