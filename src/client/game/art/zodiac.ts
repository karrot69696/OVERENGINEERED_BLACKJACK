/**
 * What Tiên Tri's girl conjures up: the circle with the twelve signs of the zodiac, the light trail of her orb, and the light that breaks through at the
 * end of her film. All of it is new in every moment, so it is painted while it is shown. Shapes, colours and numbers are those of the owner's `fortune.js`,
 * and so is its measure: one step here is two pixels of her pictures.
 */
import { BufferImageSource, CanvasSource, Texture } from 'pixi.js';
import { clamp, lerp } from '../spring.ts';

const { PI, abs, ceil, cos, floor, max, min, round, sin } = Math;
const TAU = PI * 2;
export const TONES = { mid: '#4fb4b8', high: '#7ff0e8', white: '#e6fffb', gold: '#e6cf8e', deep: '#2f8296' } as const;

type Line = readonly (readonly [number, number])[];
const arc = (x: number, y: number, r: number, from: number, to: number, ry = r): Line =>
  Array.from({ length: 13 }, (_, i) => [x + r * cos(from + ((to - from) * i) / 12), y + ry * sin(from + ((to - from) * i) / 12)] as const);
/** Every sign in a box from -1 to 1, y down. Aries first. */
const SIGNS: readonly (readonly Line[])[] = [
  [[...arc(-0.45, -0.3, 0.45, 0.6 * PI, 2 * PI), [0, 0.9]], [...arc(0.45, -0.3, 0.45, 0.4 * PI, -PI), [0, 0.9]]],
  [arc(0, 0.35, 0.55, 0, TAU), arc(0, -0.75, 0.7, PI * 0.95, 0.05 * PI, 0.55)],
  [arc(0, -1.2, 1, PI * 0.85, PI * 0.15, 0.5), arc(0, 1.2, 1, -PI * 0.85, -PI * 0.15, 0.5), [[-0.35, -0.75], [-0.35, 0.75]], [[0.35, -0.75], [0.35, 0.75]]],
  [
    arc(-0.5, -0.2, 0.3, 0, TAU), [[-0.75, -0.45], ...arc(0.1, -0.1, 0.9, -0.8 * PI, -0.1 * PI, 0.7)],
    arc(0.5, 0.3, 0.3, 0, TAU), [[0.75, 0.55], ...arc(-0.1, 0.2, 0.9, 0.2 * PI, 0.9 * PI, 0.7)],
  ],
  [arc(-0.5, 0.25, 0.3, 0, TAU), [[-0.3, 0.05], ...arc(0, -0.4, 0.5, 0.8 * PI, 2.1 * PI), [0.3, 0.6], [0.55, 0.9], [0.85, 0.65]]],
  [
    [[-0.9, -0.7], [-0.7, -0.8], [-0.7, 0.7]], [[-0.7, -0.6], [-0.45, -0.8], [-0.2, -0.6], [-0.2, 0.7]],
    [[-0.2, -0.6], [0.05, -0.8], [0.3, -0.6], [0.3, 0.5], [0.7, 1]], [[0.3, -0.2], [0.7, -0.4], [0.8, 0], [0.1, 0.9]],
  ],
  [[[-0.9, 0.75], [0.9, 0.75]], [[-0.9, 0.3], [-0.35, 0.3], ...arc(0, -0.2, 0.5, 0.75 * PI, 2.25 * PI), [0.35, 0.3], [0.9, 0.3]]],
  [
    [[-0.9, -0.7], [-0.7, -0.8], [-0.7, 0.7]], [[-0.7, -0.6], [-0.45, -0.8], [-0.2, -0.6], [-0.2, 0.7]],
    [[-0.2, -0.6], [0.05, -0.8], [0.3, -0.6], [0.3, 0.6], [0.6, 0.85], [0.95, 0.6]], [[0.65, 0.45], [0.95, 0.6], [0.85, 0.95]],
  ],
  [[[-0.8, 0.8], [0.8, -0.8]], [[0.1, -0.8], [0.8, -0.8], [0.8, -0.1]], [[-0.6, -0.1], [0.1, 0.6]]],
  [[[-0.9, -0.7], [-0.6, -0.3], [-0.6, 0.5]], [[-0.6, -0.3], [-0.3, -0.75], [0, -0.5], [0.05, 0.4], [-0.2, 0.95]], arc(0.4, 0.35, 0.35, 0, TAU)],
  [
    [[-0.95, -0.15], [-0.55, -0.5], [-0.3, -0.15], [0.1, -0.5], [0.35, -0.15], [0.75, -0.5], [0.95, -0.2]],
    [[-0.95, 0.5], [-0.55, 0.15], [-0.3, 0.5], [0.1, 0.15], [0.35, 0.5], [0.75, 0.15], [0.95, 0.45]],
  ],
  [arc(-1.1, 0, 0.75, -0.38 * PI, 0.38 * PI, 0.95), arc(1.1, 0, 0.75, 0.62 * PI, 1.38 * PI, 0.95), [[-0.7, 0], [0.7, 0]]],
];

/** How large the circle is, and how flat it lies in the air. */
export const RADIUS = 125;
export const TILT = 0.44;
const EDGE = 6;
/** The owner's lines have hard edges and look this much broader than soft ones. */
const BOLD = 1.3;
/** Painted this often at most, in milliseconds. It turns slowly. */
const OFTEN = 32;

/** The circle over her head. It is painted as large as it is shown, so its lines stay sharp on every screen. */
export class Circle {
  readonly texture: Texture;
  readonly #canvas = document.createElement('canvas');
  readonly #g = this.#canvas.getContext('2d')!;
  /** Pixels of the canvas for one step. */
  #detail = 0;
  #painted = '';

  constructor() {
    this.texture = new Texture({ source: new CanvasSource({ resource: this.#canvas, scaleMode: 'linear' }) });
  }

  get detail(): number {
    return this.#detail;
  }

  sharpen(detail: number): void {
    if (abs(detail - this.#detail) < 0.01) return;
    this.#detail = detail;
    this.#painted = '';
    this.texture.source.resize(ceil(2 * (RADIUS + EDGE) * detail), ceil(2 * (RADIUS * TILT + EDGE) * detail), 1);
    this.texture.update();
  }

  /** `age`: since the burst, in milliseconds. `up`: from 0 to 1, how much of it is there. */
  paint(age: number, up: number): void {
    const key = `${floor(age / OFTEN)} ${up.toFixed(2)}`;
    if (key === this.#painted || this.#detail === 0) return;
    this.#painted = key;
    const g = this.#g;
    const d = this.#detail;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
    g.setTransform(d, 0, 0, d, this.#canvas.width / 2, this.#canvas.height / 2);
    g.lineJoin = 'round';
    const reach = RADIUS * lerp(0.16, 1, up);
    const turn = -1.7 + age * 0.00055 + 0.9 * up;
    const at = (r: number, a: number): readonly [number, number] => [cos(a) * r * reach, sin(a) * r * reach * TILT];
    const ring = (r: number, colour: string, width: number): void => {
      [g.strokeStyle, g.lineWidth] = [colour, width * BOLD];
      g.beginPath();
      g.ellipse(0, 0, r * reach, r * reach * TILT, 0, 0, TAU);
      g.stroke();
    };
    const line = (points: Line, colour: string, width: number): void => {
      [g.strokeStyle, g.lineWidth] = [colour, width * BOLD];
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    };
    ring(1, TONES.high, 1.2);
    ring(0.965, TONES.mid, 1);
    ring(0.915, TONES.deep, max(2, reach * 0.034));
    for (let i = 0; i < 72; i++) {
      const a = turn * -1.6 + (i * TAU) / 72;
      if (i % 3) line([at(0.915, a), at(0.915, a + 0.03)], i % 6 === 1 ? TONES.white : TONES.high, 1.3);
    }
    ring(0.875, TONES.high, 1);
    ring(0.63, TONES.mid, 1);
    ring(0.6, TONES.gold, 1.8);
    ring(0.565, TONES.mid, 1);
    SIGNS.forEach((sign, i) => {
      const a = turn + (i * TAU) / 12;
      line([at(0.63, a), at(0.875, a)], TONES.mid, 1.2);
      const lit = (age - 130 - i * 42) / 160; // one after another they light up
      if (lit < 0) return;
      const [middle, size] = [a + TAU / 24, 0.095];
      for (const stroke of sign) line(stroke.map(([u, v]) => at(0.755 - v * size, middle + (u * size) / 0.755)), lit < 1 ? TONES.white : TONES.high, lit < 1 ? 2 : 1.35);
    });
    const drawn = clamp((age - 420) / 300, 0, 1);
    if (drawn > 0) for (let i = 0; i < 12; i++) {
      for (const step of [3, 4]) {
        const a = turn * -0.7 + (i * TAU) / 12;
        const [p, q] = [at(0.565, a), at(0.565, a + (step * TAU) / 12)];
        line([p, [lerp(p[0], q[0], drawn), lerp(p[1], q[1], drawn)]], step === 3 ? TONES.deep : TONES.mid, 1);
      }
    }
    this.texture.source.update();
  }

  destroy(): void {
    this.texture.destroy(true);
  }
}

/** A small picture that is written spot by spot. */
class Spots {
  readonly texture: Texture;
  readonly w: number;
  readonly h: number;
  readonly #bytes: Uint8Array;

  constructor(w: number, h: number) {
    [this.w, this.h] = [w, h];
    this.#bytes = new Uint8Array(w * h * 4);
    this.texture = new Texture({ source: new BufferImageSource({ resource: this.#bytes, width: w, height: h, scaleMode: 'linear', alphaMode: 'premultiplied-alpha' }) });
  }

  clear(): void {
    this.#bytes.fill(0);
  }

  set(x: number, y: number, r: number, g: number, b: number, alpha: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    [this.#bytes[i], this.#bytes[i + 1], this.#bytes[i + 2], this.#bytes[i + 3]] = [r * alpha, g * alpha, b * alpha, 255 * alpha];
  }

  done(): void {
    this.texture.source.update();
  }

  destroy(): void {
    this.texture.destroy(true);
  }
}

/** How far around her hand the light of the orb reaches, in pixels of the drawing. Those are twice as large as the ones of her pictures. */
const AROUND = 46;
/** What the orb leaves in the air while she swings it: streaks that end one after another. */
export class Trail {
  readonly spots = new Spots(AROUND * 2, AROUND * 2);

  /**
   * `orbs`: where it has been, newest first and `count` of them at most. From the hand she held it with, and then how far that hand was below its place.
   * `fade`: from 0 to 1.
   */
  paint(orbs: readonly (readonly [x: number, y: number, low: number])[], count: number, fade: number): void {
    this.spots.clear();
    orbs.forEach(([x, y, low], i) => {
      const t = (i + 2) / count;
      const r = Math.hypot(x, y);
      const [ux, uy] = [x / r, y / r];
      const wide = 8.2 * (1 - t) ** 0.9 * fade;
      const put = (e: number, along: number, r: number, g: number, b: number, alpha: number): void =>
        this.spots.set(round(x + ux * (e + along) + AROUND), round(low + y + uy * (e + along) + AROUND), r, g, b, alpha);
      for (let e = -wide; e <= wide; e += 0.45) {
        const late = ((((round(e) * 7919 + 13) % 11) + 11) % 11) / 11;
        if (t > 0.55 + late * 0.45) continue;
        const z = e / (wide + 0.01);
        const [red, green, blue] = z > 0.62 ? [92, 224, 222] : z > 0.2 ? [132, 240, 228] : z > -0.35 ? [196, 250, 232] : [126, 232, 222];
        put(e, t * 1.5, red!, green!, blue!, (0.95 - 0.35 * t) * (0.4 + 0.6 * fade));
      }
      if (t > 0.12 && t < 0.5 && fade > 0.6) put(wide + 3.2, 0, 92, 224, 222, 0.8);
    });
    this.spots.done();
  }

  /** In pixels of her pictures, half as far as it reaches. */
  static readonly reach = AROUND * 2;
}

const random = (i: number): number => {
  const v = sin(i * 127.1 + 3.7) * 43758.5;
  return v - floor(v);
};
/** A line of random heights with smooth ways between them. */
const HEIGHTS = Float32Array.from({ length: 4096 }, (_, i) => random(i));
const noise = (x: number): number => {
  const [from, t] = [floor(x), x - floor(x)];
  const a = HEIGHTS[from & 4095]!;
  return a + (HEIGHTS[(from + 1) & 4095]! - a) * t * t * (3 - 2 * t);
};
const soft = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** The light at the end of the film, which grows until there is nothing else. The picture is as wide as the film, and four of its steps are one spot. */
const [WIDE, HIGH, STEP] = [1022, 569, 4] as const;
const COLUMNS = 2048;
export class Light {
  readonly spots = new Spots(ceil(WIDE / STEP), ceil(HIGH / STEP));
  readonly #broad = new Float32Array(COLUMNS + 1);
  readonly #fine = new Float32Array(COLUMNS + 1);
  readonly #lane = new Float32Array(COLUMNS + 1);

  constructor() {
    for (let i = 0; i <= COLUMNS; i++) {
      const u = (i / COLUMNS) * 3.2 - 1.6;
      [this.#broad[i], this.#fine[i], this.#lane[i]] = [noise(u * 15 + 400), noise(u * 58 + 900), floor(u * 46 + 300) * 37];
    }
  }

  /** `grown`: from 0 to 1. True as soon as it fills everything, and then there is no need to paint it. */
  paint(grown: number): boolean {
    const size = 0.75 + 14 * clamp(grown / 0.9, 0, 1) ** 2.7;
    if (size >= 13.5) return true;
    const [cx, cy, top, bottom, floorAt] = [498, 44, 74, 470, 569];
    const [from, to] = [lerp(cy, -60, clamp((size - 1.1) / 2.2, 0, 1)), lerp(floorAt, 640, clamp((size - 1) / 1.6, 0, 1))];
    const fall = grown * 200 * 0.0065;
    const { spots } = this;
    spots.clear();
    for (let row = 0; row < spots.h; row++) {
      const y = row * STEP;
      const v = (y - cy) / (floorAt - cy);
      const half = size * (top + (bottom - top) * max(v, -0.6));
      const begun = soft(from - 14, from + 10, y);
      if (begun <= 0 || y > to + 40) continue;
      const last = min(spots.w - 1, ceil((cx + half * 1.5) / STEP));
      for (let column = max(0, floor((cx - half * 1.5) / STEP)); column <= last; column++) {
        const u = (column * STEP - cx) / half;
        const k = floor(((u + 1.6) / 3.2) * COLUMNS);
        if (k < 0 || k > COLUMNS) continue;
        const fine = this.#fine[k]!;
        const away = abs(u) / (1 + 0.5 * (this.#broad[k]! - 0.5) + 0.3 * (fine - 0.5));
        if (away > 1.2) continue;
        const flicker = noise(this.#lane[k]! + v * 3.2 - fall) - 0.5;
        const bright = 1 - soft(0.3, 0.95, away + 0.35 * (fine - 0.5) + 0.5 * flicker);
        let alpha = (1 - soft(0.5, 1.2, away)) * (1 + 0.7 * flicker * soft(0.45, 0.8, away));
        if (to < 600) alpha *= 1 - soft(-6, 8, y - to - bottom * size * 0.16 * Math.sqrt(max(0, 1 - (u * u) / 1.5)));
        alpha = min(1, alpha * begun);
        if (alpha < 0.02) continue;
        const t = bright < 0.5 ? bright * 2 : bright * 2 - 1;
        if (bright < 0.5) spots.set(column, row, 52 + t * 98, 206 + t * 42, 214 + t * 22, alpha);
        else spots.set(column, row, 150 + t * 88, 248 + t * 7, 236 + t * 17, alpha);
      }
    }
    spots.done();
    return false;
  }
}
