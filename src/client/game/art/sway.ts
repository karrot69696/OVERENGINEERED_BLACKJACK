/**
 * Tiên Tri's girl is one drawing that is bent anew in every moment: while she waits and swings her orb, and in the wind below her circle. Nothing is
 * swapped but her eyes.
 *
 * Which part of her follows which movement, and how far, is the owner's `fortune.js`, number by number. It asks for every pixel where it comes from. Here
 * the corners of a fine grid ask, and the graphics chip fills in what lies between them.
 */
import { Container, Mesh, MeshGeometry, Texture, type TextureSource } from 'pixi.js';
import type { Picture } from './figure.ts';

const TAU = Math.PI * 2;
/** Goes from 0 to 1 between `a` and `b`, smoothly. `b` can be the smaller one. */
export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const { sin, cos, min, max, pow } = Math;

/** A picture on a grid that stays where it is, while what is seen through it moves. All of it in pixels of her pictures, from the point she stands on. */
export class Cloth {
  readonly mesh: Mesh<MeshGeometry>;
  /** The corners of the grid, and how far away what belongs there is. */
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly dx: Float32Array;
  readonly dy: Float32Array;
  #sheet: TextureSource | null = null;

  constructor([left, top, right, bottom]: readonly [number, number, number, number], step: number) {
    const [cols, rows] = [Math.ceil((right - left) / step), Math.ceil((bottom - top) / step)];
    const count = (cols + 1) * (rows + 1);
    const positions = new Float32Array(count * 2);
    const indices = new Uint32Array(cols * rows * 6);
    [this.xs, this.ys, this.dx, this.dy] = [new Float32Array(count), new Float32Array(count), new Float32Array(count), new Float32Array(count)];
    for (let i = 0, at = 0; i < count; i++) {
      const col = i % (cols + 1);
      const row = Math.floor(i / (cols + 1));
      positions[i * 2] = this.xs[i] = left + col * step;
      positions[i * 2 + 1] = this.ys[i] = top + row * step;
      if (col === cols || row === rows) continue;
      for (const corner of [0, 1, cols + 2, 0, cols + 2, cols + 1]) indices[at++] = i + corner;
    }
    this.mesh = new Mesh({ geometry: new MeshGeometry({ positions, uvs: new Float32Array(count * 2), indices }), texture: Texture.EMPTY });
    this.mesh.visible = false;
  }

  dress(source: TextureSource): void {
    this.#sheet = source;
    this.mesh.texture = new Texture({ source });
    this.mesh.visible = true;
  }

  /** Shows `picture` through the grid, as far away from its place as `dx` and `dy` say. `room`: how much empty space there is around it. Nobody looks past that. */
  show({ x, y, w, h, left, top }: Picture, room = Infinity): void {
    if (!this.#sheet) return;
    const { width, height } = this.#sheet;
    const { uvs } = this.mesh.geometry;
    for (let i = 0; i < this.xs.length; i++) {
      uvs[i * 2] = (x + min(w + room, max(-room, this.xs[i]! - this.dx[i]! - left))) / width;
      uvs[i * 2 + 1] = (y + min(h + room, max(-room, this.ys[i]! - this.dy[i]! - top))) / height;
    }
    this.mesh.geometry.getBuffer('aUV').update();
  }
}

export const around = ({ left, top, w, h }: Picture, room: number): readonly [number, number, number, number] => [left - room, top - room, left + w + room, top + h + room];

/** Her pictures while she waits are doubled, and her code counts in pixels of the drawing. `FOOT` is where she stands in that. */
const TWICE = 2;
const FOOT = [96, 244] as const;
/** The hand she holds the cord with. */
const HAND = [37, 108] as const;
/** How long the orb takes to swing there and back, and she to go down and up twice. */
export const SWING = 1358;
const [BOUNCE, WIDE, CENTRE, CORD] = [4.8, 110, 30, 27] as const;
const [BLINK, SHUT] = [4074, 150] as const;

/** How far every part of her has gone at this moment, in pixels of the drawing. */
function pose(ms: number) {
  const p = (TAU * ms) / SWING;
  const nod = (late: number): number => -cos(2 * (p - late)); // + is down, and lowest when the orb whips through the middle
  const dip = nod(0) * BOUNCE;
  return {
    dip, knee: -(nod(0) + 1) * 0.5 * BOUNCE * 0.32, head: nod(0.22) * BOUNCE * 0.22, hair: nod(0.55) * BOUNCE * 0.36, side: sin(p - 0.5) * 0.7, curl: nod(0.6) * BOUNCE * 0.4,
    arm: nod(0.35) * BOUNCE * 0.28 - cos(p - 0.15) * 1.6, sleeve: nod(0.5) * BOUNCE * 0.36, hem: nod(0.5) * BOUNCE * 0.42, tassel: nod(0.55) * BOUNCE * 0.8,
    angle: ((CENTRE + WIDE * cos(p)) * Math.PI) / 180, speed: Math.abs(sin(p)), flick: sin(p - 0.8) * 1.4,
  };
}
type Pose = ReturnType<typeof pose>;

/** The parts of her, and how strongly a spot follows each of them. */
const PARTS: readonly ((x: number, y: number) => number)[] = [
  (_, y) => 1 - (y > 163 ? min(1, (y - 163) / 40) : 0), // everything but her legs
  (_, y) => (y > 160 && y < 206 ? sin((Math.PI * (y - 160)) / 46) ** 2 : 0), // her knees
  (_, y) => 1 - smooth(78, 95, y), // her head
  (x, y) => smooth(58, 84, y) * (1 - smooth(84, 93, y)) * smooth(90, 74, x), // her hair, on the left and on the right
  (x, y) => smooth(58, 82, y) * (1 - smooth(82, 90, y)) * smooth(118, 134, x),
  (x, y) => smooth(90, 74, x) * (1 - smooth(36, 43, y)), // the curl on her hat
  (x, y) => (x < 84 && y > 84 ? pow(min(1, (84 - x) / 48), 1.3) * smooth(86, 94, y) * (1 - smooth(140, 154, y)) : 0), // the arm with the orb
  (x, y) => smooth(118, 160, x) * smooth(100, 130, y) * (1 - smooth(163, 172, y)), // the other sleeve
  (x, y) => smooth(138, 180, y) * smooth(80, 68, x) * (1 - smooth(186, 196, y)), // her coat, on the left and on the right
  (x, y) => smooth(145, 182, y) * smooth(125, 136, x) * (1 - smooth(186, 196, y)),
];
/** The red tassels on her ears: where each begins and ends, and the side it flares out to. */
const TASSELS = [[57, 93, -1], [50, 84, 1]] as const;

/** Her while she waits. The orb, its cord and what it leaves in the air are drawn by whoever holds her. */
export class Breath {
  readonly root = new Container();
  readonly #pictures: readonly Picture[];
  readonly #hanging: readonly Picture[];
  readonly #body: Cloth;
  readonly #tassels: readonly Cloth[];
  readonly #follows: Float32Array;

  constructor(pictures: readonly Picture[], tassels: readonly Picture[]) {
    [this.#pictures, this.#hanging] = [pictures, tassels];
    this.#body = new Cloth(around(pictures[0]!, 24), 6);
    this.#tassels = tassels.map((t) => new Cloth(around(t, 24), 6));
    this.root.addChild(this.#body.mesh, ...this.#tassels.map((t) => t.mesh));
    const { xs, ys } = this.#body;
    this.#follows = new Float32Array(xs.length * PARTS.length);
    xs.forEach((x, i) => PARTS.forEach((part, k) => (this.#follows[i * PARTS.length + k] = part(x / TWICE + FOOT[0], ys[i]! / TWICE + FOOT[1]))));
  }

  dress(source: TextureSource): void {
    for (const cloth of [this.#body, ...this.#tassels]) cloth.dress(source);
  }

  show(ms: number): void {
    const p = pose(ms);
    const f = this.#follows;
    const [left, right, low, high] = [p.hair + p.side, p.hair - p.side, p.hem + p.side, p.hem - p.side];
    const { dx, dy } = this.#body;
    for (let i = 0, k = 0; i < dx.length; i++, k += PARTS.length) {
      dx[i] = TWICE * (f[k + 1]! * p.knee - f[k + 3]! * left + f[k + 4]! * right - f[k + 5]! * p.curl * 0.5 - f[k + 8]! * low + f[k + 9]! * high);
      dy[i] = TWICE * (f[k]! * p.dip + f[k + 2]! * p.head + f[k + 5]! * p.curl + f[k + 6]! * p.arm + f[k + 7]! * p.sleeve);
    }
    const blink = ((ms % BLINK) + BLINK) % BLINK;
    this.#body.show(this.#pictures[blink > BLINK - 900 && blink < BLINK - 900 + SHUT ? 1 : 0]!);
    const down = p.dip + p.head;
    this.#tassels.forEach((cloth, n) => {
      const [from, , side] = TASSELS[n]!;
      cloth.ys.forEach((y, i) => {
        const along = max(0, y / TWICE + FOOT[1] - down - from) / 36;
        cloth.dx[i] = TWICE * (side * (p.tassel + 1.2) + p.flick) * pow(along, 1.25) * 1.5;
        cloth.dy[i] = TWICE * down;
      });
      cloth.show(this.#hanging[n]!);
    });
  }
}

/** Where her hand rests. */
export const REST = [(HAND[0] - FOOT[0]) * TWICE, (HAND[1] - FOOT[1]) * TWICE] as const;
/**
 * Where her hand and the orb are at this moment, from her feet. `low`: how far the hand is below its place, in pixels of the drawing. `slack`: how far the
 * cord sags. `speed`: from 0 to 1. `way`: which way it swings. `lag`: how far the tassel below it stays behind.
 */
export interface Orb { hand: readonly [number, number]; at: readonly [number, number]; low: number; slack: number; speed: number; way: number; lag: number }
export function orbAt(ms: number): Orb {
  const p: Pose = pose(ms);
  const hand = [(HAND[0] - FOOT[0]) * TWICE, (HAND[1] - FOOT[1] + p.dip + p.arm) * TWICE] as const;
  return {
    hand, at: [hand[0] - sin(p.angle) * CORD * TWICE, hand[1] + cos(p.angle) * CORD * TWICE],
    low: p.dip + p.arm, slack: smooth(60, 105, (p.angle * 180) / Math.PI) * 18 * TWICE, speed: p.speed, way: Math.sign(sin((TAU * ms) / SWING)), lag: -sin((TAU * ms) / SWING) * 0.77,
  };
}

/** The empty edge around her in the pictures with wind. Her code counts from inside it. */
const EDGE = 24;
const STANDS = [177, 480] as const;
interface Region { w: (x: number, y: number) => number; late: (x: number, y: number) => number; reach: readonly [number, number]; fast: number; off: number }
const region = (w: Region['w'], late: Region['late'], reach: Region['reach'], off = 0, fast = 1): Region => ({ w, late, reach, off, fast });
/** What bends in place: how strongly a spot follows, how late the wave gets to it, how far it goes, and when it begins, in waves. */
const REGIONS: readonly Region[] = [
  region((x, y) => smooth(150, 104, x) * smooth(72, 100, y) * (1 - smooth(118, 130, y)), (x, y) => (150 - x) / 70 + (y - 72) / 140, [3.2, 5]), // hair, on the left
  region((x, y) => smooth(212, 248, x) * smooth(84, 104, y) * (1 - smooth(118, 130, y)), (x, y) => (x - 212) / 60 + (y - 84) / 140, [3, 5], 0.3), // and on the right
  region((x, y) => smooth(128, 150, x) * (1 - smooth(182, 200, x)) * smooth(38, 68, y) * (1 - smooth(70, 84, y)), (x, y) => (y - 38) / 90 + x / 160, [2.2, 0], 0.2), // fringe
  region((x, y) => smooth(156, 140, x) * smooth(100, 108, x) * max(0, min(1, (38 - y) / 30)), (_, y) => (38 - y) / 260, [5, 0], 0.55), // the curl on her hat
  region((x, y) => max(0, min(1, (152 - x) / 34)) * smooth(100, 108, x) * (1 - smooth(36, 44, y)), () => 0, [0, 2.6], 0.3),
  region((x, y) => smooth(112, 48, x) * smooth(196, 250, y) * (1 - smooth(312, 330, y)), (x, y) => (112 - x) / 95 + (y - 200) / 260, [4, 8], 0.1), // coat, on the left
  region((x, y) => smooth(100, 64, x) * smooth(236, 280, y) * (1 - smooth(312, 330, y)), (x) => x / 34, [0, 2.6], 0.4, 2), // small ripples on its hem
  region((x, y) => smooth(206, 252, x) * smooth(236, 296, y) * (1 - smooth(312, 330, y)), (x, y) => (x - 206) / 80 + (y - 236) / 160, [3.4, 4], 0.6), // coat, on the right
  region((x, y) => smooth(108, 46, x) * smooth(46, 70, y) * (1 - smooth(118, 160, y)), (x, y) => (108 - x) / 90 + y / 200, [1.6, 2.4], 0.75), // the raised sleeve
  region((x, y) => smooth(228, 290, x) * smooth(196, 216, y) * (1 - smooth(268, 284, y)), (x, y) => (x - 228) / 90 + (y - 196) / 160, [2, 3], 0.85), // and the other one
];
/** What flies loose: 0 where it is tied on and 1 at its tip, how far it swings, and up and down or from side to side. In the order of `ribbons`. */
const LOOSE = [
  { box: [-10, 150, 112, 250], along: (x: number) => (108 - x) / 100, up: true, swing: 17, wave: 0.95, off: 0 },
  { box: [250, 125, 350, 235], along: (x: number) => (x - 258) / 74, up: true, swing: 17, wave: 0.9, off: 0.35 },
  { box: [215, 268, 315, 335], along: (_: number, y: number) => (y - 272) / 50, up: false, swing: 14, wave: 0.7, off: 0.6 },
  { box: [-20, 25, 60, 125], along: (x: number) => (56 - x) / 56, up: true, swing: 13, wave: 0.75, off: 0.5 },
  { box: [256, 40, 345, 160], along: (x: number) => (x - 259) / 62, up: true, swing: 15, wave: 0.85, off: 0.15 }, // the only one in front of her
] as const;
/** How long one flutter takes. */
const FLUTTER = 950;

/** A grid in the wind. It knows for each of its corners how strongly it follows every region, and how late. */
class Sail extends Cloth {
  readonly #waves: { reach: readonly [number, number]; fast: number; off: number; w: Float32Array; c: Float32Array; s: Float32Array }[];

  constructor(box: readonly [number, number, number, number]) {
    super(box, 8);
    const spots = [...this.xs].map((x, i) => [x + STANDS[0] - EDGE, this.ys[i]! + STANDS[1] - EDGE] as const);
    this.#waves = REGIONS.map(({ w, late, reach, fast, off }) => ({
      reach, fast, off,
      w: Float32Array.from(spots, ([x, y]) => w(x, y)), c: Float32Array.from(spots, ([x, y]) => cos(TAU * late(x, y))), s: Float32Array.from(spots, ([x, y]) => sin(TAU * late(x, y))),
    }));
  }

  blow(t: number, gust: number): void {
    const { dx, dy } = this;
    dx.fill(0);
    dy.fill(0);
    for (const { reach, fast, off, w, c, s } of this.#waves) {
      const p = t * fast - off * TAU;
      const [sp, cp, ax, ay] = [sin(p), cos(p), reach[0] * gust, reach[1] * gust];
      for (let i = 0; i < dx.length; i++) {
        if (w[i] === 0) continue;
        dx[i]! += ax * w[i]! * (cp * c[i]! + sp * s[i]!);
        dy[i]! += ay * w[i]! * (sp * c[i]! - cp * s[i]!);
      }
    }
  }
}

/** Her in the wind, with her arm up. */
export class Wind {
  readonly root = new Container();
  readonly #pictures: readonly Picture[];
  readonly #ribbons: readonly Picture[];
  readonly #body: Sail;
  readonly #loose: readonly Sail[];

  constructor(pictures: readonly Picture[], ribbons: readonly Picture[]) {
    [this.#pictures, this.#ribbons] = [pictures, ribbons];
    this.#body = new Sail(around(pictures[0]!, 16));
    const [ox, oy] = [EDGE - STANDS[0], EDGE - STANDS[1]];
    this.#loose = LOOSE.map(({ box: [left, top, right, bottom] }) => new Sail([left + ox, top + oy, right + ox, bottom + oy]));
    const front = this.#loose.at(-1)!;
    this.root.addChild(...this.#loose.slice(0, -1).map((l) => l.mesh), this.#body.mesh, front.mesh);
  }

  dress(source: TextureSource): void {
    for (const cloth of [this.#body, ...this.#loose]) cloth.dress(source);
  }

  show(ms: number): void {
    const t = (TAU * ms) / FLUTTER;
    const gust = 0.82 + 0.18 * sin(t * 0.31);
    const float = sin(t * 0.5) * 1.6;
    this.#body.blow(t, gust);
    this.#body.ys.forEach((y, i) => (this.#body.dy[i]! += float * min(1, max(0, (392 - (y + STANDS[1] - EDGE)) / 92)))); // her legs stretch a little, and her feet stay
    this.#body.show(this.#pictures[ms % 3900 > 3300 && ms % 3900 < 3450 ? 1 : 0]!);
    this.#loose.forEach((cloth, n) => {
      const { along, up, swing, wave, off } = LOOSE[n]!;
      cloth.blow(t, gust);
      for (let i = 0; i < cloth.xs.length; i++) {
        const s = max(0, along(cloth.xs[i]! + STANDS[0] - EDGE, cloth.ys[i]! + STANDS[1] - EDGE));
        const phase = t - off * TAU - s * wave * TAU;
        const bend = swing * gust * pow(s, 1.15) * (sin(phase) + 0.22 * sin(phase * 2 - s * 3));
        const held = up ? max(0, 1 - s * 3) : 1;
        cloth.dx[i] = up ? cloth.dx[i]! * held : bend;
        cloth.dy[i] = cloth.dy[i]! * held + float + (up ? bend : 0);
      }
      cloth.show(this.#ribbons[n]!);
    });
  }

  /** Another one of her that looks the same in every moment, for her outline. */
  twin(): Container {
    const twin = new Container();
    for (const child of this.root.children) if (child instanceof Mesh) twin.addChild(new Mesh({ geometry: child.geometry, texture: child.texture }));
    return twin;
  }
}
