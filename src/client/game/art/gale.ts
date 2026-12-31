/**
 * Vùng Ký Ức's girl is one drawing for each of her poses, and her long hair behind it is the same one for all of them. Both are bent anew in every moment:
 * she breathes, and while she turns back time a wind takes her hair and her clothes.
 *
 * Which part of her follows which movement, and how far, is the owner's `memory.js`, number by number, see also `sway.ts`. `clock` is a time in
 * milliseconds that never stops or starts again, also not between waiting and the wind, or her hair would jump. `wind` goes from 0 to 1.
 */
import { Container, type TextureSource } from 'pixi.js';
import { lerp } from '../spring.ts';
import { KEEPER } from './figure.ts';
import { around, Cloth, smooth } from './sway.ts';

const { abs, cos, max, min, pow, sin, sqrt } = Math;
const TAU = Math.PI * 2;
export type Pose = Exclude<keyof typeof KEEPER.pictures, 'hair'>;

/** Where she stands in her drawings, and how far her body has moved in each since the first one. The places below are those of the first. */
const STANDS = [233, 502] as const;
const MOVED: Record<Pose, readonly [number, number]> = { idle: [0, 0], gasp: [-1, 13], glow: [1, 27], lower: [-2, 3], pray: [0, 1] };
/** How long she takes to go down and up once. She blinks every third time. */
const LOOP = 1120;
const [BLINK, SHUT, OPEN] = [LOOP * 3, 700, 550] as const;
/** The empty space around her in the file, and how far beyond her pictures anything of her gets. */
const ROOM = 20;
const REACH = { body: 16, hair: 64 } as const;

/** Every part that bends in place: how strongly a spot follows, how late the wave gets there, and how far it goes at rest and in the wind, sideways and up. */
interface Region { w: (x: number, y: number) => number; late: (x: number, y: number) => number; rest: readonly [number, number]; blown: readonly [number, number] }
const REGIONS: readonly Region[] = [
  { w: (_, y) => smooth(292, 366, y) * (1 - smooth(376, 398, y)), late: (x) => x / 110, rest: [1.6, 1.4], blown: [3.6, 3.2] }, // skirt
  { w: (x, y) => smooth(308, 350, x) * smooth(98, 112, y) * (1 - smooth(178, 192, y)), late: (x, y) => (x - 308) / 62 + (y - 110) / 150, rest: [2, 4], blown: [3.5, 8] }, // ribbons on the flower
  { w: (x, y) => smooth(192, 160, x) * smooth(92, 150, y) * (1 - smooth(186, 200, y)), late: (_, y) => y / 190, rest: [2.4, 1], blown: [4.5, 2] }, // loop of hair, on the left
  { w: (x, y) => smooth(298, 314, x) * (1 - smooth(330, 340, x)) * smooth(120, 160, y) * (1 - smooth(184, 196, y)), late: (_, y) => y / 190 + 0.3, rest: [2, 1], blown: [3.5, 1.5] }, // and on the right
  { w: (x, y) => smooth(196, 206, x) * (1 - smooth(222, 236, x)) * smooth(168, 214, y) * (1 - smooth(222, 234, y)), late: (_, y) => y / 160 + 0.5, rest: [1.6, 0], blown: [3, 0] }, // the lock in front
  { w: (x, y) => smooth(176, 150, x) * smooth(222, 232, y) * (1 - smooth(258, 268, y)), late: () => 0.4, rest: [0, 1.4], blown: [1, 2.6] }, // the bow on her sleeve
];

/** What bends in one region: which corners of a grid, how strongly, and how late the wave gets there. */
interface Wave { rest: Region['rest']; blown: Region['blown']; at: Uint16Array; w: Float32Array; c: Float32Array; s: Float32Array }

/** One pose. Its grid knows for each of its corners how strongly it follows every movement. */
class Body extends Cloth {
  /** Everything but her feet goes up and down, and her head a little more. */
  readonly #rise: Float32Array;
  readonly #head: Float32Array;
  readonly #waves: readonly Wave[];

  constructor(pose: Pose) {
    super(around(KEEPER.pictures[pose][0]!, REACH.body), 6);
    const [ox, oy] = MOVED[pose];
    const { xs, ys } = this;
    const [across, down] = [STANDS[0] - ox, STANDS[1] - oy];
    this.#rise = ys.map((y) => 1 - smooth(376, 462, y + STANDS[1]));
    this.#head = ys.map((y) => 1 - smooth(186, 222, y + down));
    // Plain loops, and only what moves: she has thousands of corners, and is made while the table is moving.
    this.#waves = REGIONS.map(({ w: weigh, late, rest, blown }) => {
      const [at, w, c, s]: [number[], number[], number[], number[]] = [[], [], [], []];
      for (let i = 0; i < xs.length; i++) {
        const [x, y] = [xs[i]! + across, ys[i]! + down];
        const weight = weigh(x, y);
        if (weight <= 0.01) continue;
        const wave = TAU * late(x, y);
        at.push(i);
        w.push(weight);
        c.push(cos(wave));
        s.push(sin(wave));
      }
      return { rest, blown, at: new Uint16Array(at), w: new Float32Array(w), c: new Float32Array(c), s: new Float32Array(s) };
    });
  }

  sway(t: number, dip: number, nod: number, wind: number): void {
    const { dx, dy } = this;
    const [st, ct] = [sin(t), cos(t)];
    dx.fill(0);
    for (let i = 0; i < dy.length; i++) dy[i] = this.#rise[i]! * dip + this.#head[i]! * nod;
    for (const { rest, blown, at, w, c, s } of this.#waves) {
      const [ax, ay] = [lerp(rest[0], blown[0], wind), lerp(rest[1], blown[1], wind)];
      for (let k = 0; k < at.length; k++) {
        const i = at[k]!;
        dx[i]! += ax * w[k]! * (ct * c[k]! + st * s[k]!);
        dy[i]! += ay * w[k]! * (st * c[k]! - ct * s[k]!);
      }
    }
  }
}

/** Her long hair: still at her head, and further and further out towards the tips. */
class Hair extends Cloth {
  readonly #far: Float32Array;
  readonly #c: Float32Array;
  readonly #s: Float32Array;
  /** Where the wind blows it, away from her on both sides and up. */
  readonly #out: Float32Array;
  readonly #up: Float32Array;

  constructor() {
    const { left, top, w } = KEEPER.pictures.hair[0]!;
    super(around(KEEPER.pictures.hair[0]!, REACH.hair), 8);
    const empty = (): Float32Array => new Float32Array(this.xs.length);
    [this.#far, this.#c, this.#s, this.#out, this.#up] = [empty(), empty(), empty(), empty(), empty()];
    for (let i = 0; i < this.xs.length; i++) {
      const [across, y] = [this.xs[i]! - left - w / 2, this.ys[i]! - top];
      const s = pow(min(1, max(0, (y - 84) / 170)), 1.25);
      const far = min(1, abs(across) / 120);
      const late = TAU * (y / 215 + abs(across) / 330 + (across > 0 ? 0.18 : 0));
      this.#far[i] = s * (0.55 + 0.45 * far);
      this.#c[i] = cos(late);
      this.#s[i] = sin(late);
      this.#out[i] = (across / sqrt(across * across + 900)) * s * far * 30;
      this.#up[i] = -s * far * far * 26;
    }
  }

  sway(t: number, down: number, wind: number): void {
    const [s1, c1, s2, c2] = [sin(t / 2), cos(t / 2), sin(t + 0.6), cos(t + 0.6)];
    const [ax, ay, ripple, lag] = [lerp(5.5, 8, wind), lerp(3.5, 7, wind), lerp(1.6, 5, wind), -cos(t - 0.8) * lerp(2.6, 1.2, wind)];
    for (let i = 0; i < this.dx.length; i++) {
      const [far, c, s] = [this.#far[i]!, this.#c[i]!, this.#s[i]!];
      this.dx[i] = far * (ax * (c1 * c + s1 * s) + ripple * (s2 * c - c2 * s)) + this.#out[i]! * wind;
      this.dy[i] = down + far * (ay * (s1 * c - c1 * s) + ripple * 0.6 * (c2 * c + s2 * s) + lag) + this.#up[i]! * wind;
    }
  }
}

const dipAt = (t: number, wind: number): number => -cos(t) * lerp(5.5, 2.6, wind);
/** How far below its place in the drawings her head is at this moment. */
export const lift = (clock: number, wind: number): number => dipAt((TAU * clock) / LOOP, wind);

export class Gale {
  readonly root = new Container();
  readonly #hair = new Hair();
  readonly #bodies = Object.fromEntries((Object.keys(MOVED) as Pose[]).map((pose) => [pose, new Body(pose)])) as Record<Pose, Body>;

  constructor() {
    this.root.addChild(this.#hair.mesh, ...Object.values(this.#bodies).map((b) => b.mesh));
  }

  dress(source: TextureSource): void {
    for (const cloth of [this.#hair, ...Object.values(this.#bodies)]) cloth.dress(source);
  }

  show(pose: Pose, clock: number, wind: number): void {
    const t = (TAU * clock) / LOOP;
    const [dip, nod] = [dipAt(t, wind), -cos(t - 0.35) * lerp(1.2, 0.6, wind)];
    this.#hair.mesh.position.set(...MOVED[pose]);
    this.#hair.sway(t, dip + nod, wind);
    this.#hair.show(KEEPER.pictures.hair[0]!, ROOM - 2);
    for (const [name, body] of Object.entries(this.#bodies)) body.mesh.visible = name === pose;
    const blink = ((clock % BLINK) + BLINK) % BLINK;
    const body = this.#bodies[pose];
    body.sway(t, dip, nod, wind);
    body.show(KEEPER.pictures[pose][pose === 'idle' && blink > BLINK - SHUT && blink < BLINK - OPEN ? 1 : 0]!, ROOM - 2);
  }
}
