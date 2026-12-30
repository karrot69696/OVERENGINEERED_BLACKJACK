/**
 * Giả Kim Thuật's chemist. She appears when her player uses her for the first time in a turn, and stands there until it is over. For every
 * card that has to go she floats up while an orb charges over her head, and shoots it. The card explodes, and flies back to the deck in a
 * straight line.
 * She sees to herself and says where the card is. The table does the rest, see `Stage`.
 *
 * Times, paths and the order of the layers are those of the owner's `chemist.js`. Whatever belongs to her is measured in pixels of her
 * pictures, as it was there. She is as tall as the other girls and so a little smaller than in it, but what happens around a card is as
 * large, next to that card, as it was.
 */
import { CanvasSource, Container, MeshPlane, Sprite, Texture } from 'pixi.js';
import type { Seat } from '../../engine/index.ts';
import { BLAST_HITS, EFFECTS } from '../../protocol/pacing.ts';
import { CHEMIST, CIRCLES, EXPLOSION, Figure, type Picture, type Way } from './art/figure.ts';
import type { Bounds } from './layout.ts';
import type { Point } from './fx.ts';
import type { Lie } from './grappler.ts';
import { clamp, lerp } from './spring.ts';

type Pose = keyof typeof CHEMIST.pictures;
type Pair = readonly [x: number, y: number];
type Beat = keyof typeof EFFECTS.blast;

const T = EFFECTS.blast;
const ORDER = Object.keys(T) as Beat[];
const start = (beat: Beat): number => ORDER.slice(0, ORDER.indexOf(beat)).reduce((sum, b) => sum + T[b], 0);
const [RISE, PAUSE, SWING, SHOOT, HIT, FLY, LAND] = [start('rise'), start('pause'), start('swing'), start('orb'), start('boom'), start('fly'), start('land')];
/** After the shot she takes a new orb in her hand, in two pictures, and is herself again. Her hair takes a little longer. */
const BACK = [110, 90] as const;
const SETTLED = FLY + 950;

/** When she takes off, shoots and hits, when the card sets out for the deck, she stands there again, and the card is there. In seconds. */
export const BLAST = { rises: RISE / 1000, shoots: SHOOT / 1000, hits: BLAST_HITS / 1000, flies: FLY / 1000, idles: (FLY + BACK[0] + BACK[1]) / 1000, lands: LAND / 1000 } as const;

/** In pixels of her pictures, from the point she stands on: the orb in her hand, the one that she shoots, the middle of the circles, and how high she floats. */
const HAND: Pair = [107.5, -294.6];
const TOP: Pair = [130, -500];
const RINGS = -205;
const LIFT = 100;
/** How large the orb is once it is charged, compared with its picture. */
const FULL = 2.4;
/** How long the pictures of the effects stay, in milliseconds. */
const [ORB, FLAME, RING, BOOM] = [CHEMIST.pictures.orb[0]!.ms, CHEMIST.pictures.orbfly[0]!.ms, CIRCLES.pictures.circles[0]!.ms, EXPLOSION.pictures.explosion[0]!.ms];
/** Art pixels for a pixel of the pictures in the owner's demo. Around a card everything keeps that size. */
const DEMO = 1 / 3;
const VIOLET = 0xcfa8ff;

/** One round of `idle`, in milliseconds, and how far her ribbons and her hand go down in each of its pictures. */
const LOOP = CHEMIST.until('idle', 8) * 1000;
const NODS = [0, 1, 3, 4, 5, 4, 3, 1] as const;
const BOBS = [0, 1, 2, 3, 4, 3, 2, 1] as const;
/** Where the two ribbons are in her pictures, near one first, from the corner of a picture. Her feet are at `FEET` there. */
const FEET: Pair = [270, 452];
const RIBBONS = {
  idle: [229.5, 78, 310, 79],
  cast_gather: [229, 78, 310.5, 79],
  cast_absorb: [233, 86, 313, 86],
  cast_rise1: [225.5, 95, 306, 95],
  cast_rise2: [226.5, 94, 306, 95],
  cast_pause: [227, 92, 309, 93],
  cast_swing: [233.5, 84, 311, 89],
  cast_shoot: [231, 89, 309, 91],
  cast_down: [233, 90, 314, 91],
} as const satisfies Partial<Record<Pose, readonly number[]>>;
/** The root of a pigtail in its picture, and how large that one is drawn. The far one is a little smaller. */
const ROOT: Pair = [120.6, 35.24];
const HAIR = 0.702;
const FAR = 0.92;
/** While she shoots: from when on, how far her pigtails are lifted, and how far they swing. In between it goes smoothly from one to the next. */
const WIND: readonly (readonly [at: number, up: number, swing: number])[] = [
  [RISE - 90, 0, 0.14], [RISE + T.rise * 0.45, 0.5, 0.17], [PAUSE, 0.72, 0.18], [SWING, 0.66, 0.12], [SWING + 110, 1.08, 0.12],
  [HIT + 140, 0.95, 0.14], [FLY, 1.08, 0.12], [FLY + 360, 0.14, 0.16], [FLY + 660, -0.05, 0.14], [SETTLED, 0, 0.14],
];

/** How she comes and goes, in seconds. */
const COMES = 0.75;
const LEAVES = 0.4;

const part = (at: number, from: number, to: number): number => clamp((at - from) / (to - from), 0, 1);
const smooth = (t: number): number => t * t * (3 - 2 * t);
const mix = ([ax, ay]: Pair, [bx, by]: Pair, t: number): Pair => [lerp(ax, bx, t), lerp(ay, by, t)];

/** How high she floats, up and down fast at first and slow in the end. */
const lifted = (ms: number): number =>
  ms < HIT + 60 ? LIFT * (1 - (1 - part(ms, RISE, PAUSE)) ** 3) : LIFT * (1 - part(ms, HIT + 60, FLY)) ** 3;

function wind(ms: number): readonly [up: number, swing: number] {
  const next = WIND.findIndex(([at]) => ms < at);
  if (next === 0) return [WIND[0]![1], WIND[0]![2]];
  if (next < 0) return [WIND.at(-1)![1], WIND.at(-1)![2]];
  const [[from, up, swing], [to, goalUp, goalSwing]] = [WIND[next - 1]!, WIND[next]!];
  const t = smooth(part(ms, from, to));
  return [lerp(up, goalUp, t), lerp(swing, goalSwing, t)];
}

/** How far along its way to the deck the card is. It gets faster and then slower, on one straight line. */
export const flown = (t: number): number => (t < 0.4 ? (t * t) / 0.4 : 1 - ((1 - t) * (1 - t)) / 0.6);

const drawn = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): (() => Texture) => {
  let made: Texture | undefined;
  return () => {
    if (made) return made;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [w, h];
    draw(canvas.getContext('2d')!);
    return (made = new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: 'linear' }) }));
  };
};
const spark = drawn(18, 18, (g) => {
  g.fillStyle = '#cfa8ff';
  g.fillRect(7, 0, 4, 18);
  g.fillRect(0, 7, 18, 4);
  g.fillStyle = '#fff';
  g.fillRect(7, 5, 4, 8);
});
/** The light around the charging orb. */
const shine = drawn(190, 190, (g) => {
  const light = g.createRadialGradient(95, 95, 4, 95, 95, 95);
  light.addColorStop(0, 'rgba(170,90,255,.5)');
  light.addColorStop(1, 'rgba(120,40,255,0)');
  g.fillStyle = light;
  g.fillRect(0, 0, 190, 190);
});
/** What the orb leaves behind it on its way. */
const tracer = (colour: string): (() => Texture) => drawn(64, 4, (g) => {
  const light = g.createLinearGradient(0, 0, 64, 0);
  light.addColorStop(0, `rgba(${colour},0)`);
  light.addColorStop(1, `rgba(${colour},.6)`);
  g.fillStyle = light;
  g.fillRect(0, 0, 64, 4);
});
const TRACERS = [[90, tracer('150,70,255')], [42, tracer('225,190,255')]] as const;

/** An effect with several pictures, held by the same point in all of them. */
class Reel {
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

/** One of her pigtails: a picture on a grid that is bent around its ribbon, further out more than close to it. */
class Pigtail {
  readonly root = new Container();
  readonly #size: number;
  readonly #late: number;
  #mesh: MeshPlane | null = null;

  constructor(far: boolean) {
    this.#size = far ? FAR : 1;
    this.#late = far ? 0.9 : 0;
    this.root.scale.x = far ? -1 : 1;
  }

  dress(texture: Texture): void {
    this.#mesh = this.root.addChild(new MeshPlane({ texture, verticesX: 8, verticesY: 12 }));
  }

  bend(up: number, swing: number, clock: number): void {
    if (!this.#mesh) return;
    const { geometry } = this.#mesh;
    const { left, top, w, h } = CHEMIST.pictures.tail[0]!;
    const phase = (2 * Math.PI * clock) / LOOP - this.#late;
    const size = HAIR * this.#size;
    const { positions } = geometry;
    for (let i = 0; i < positions.length; i += 2) {
      const n = i / 2;
      const x = (left + ((n % 8) / 7) * w - ROOT[0]) * size;
      const y = (top + (Math.floor(n / 8) / 11) * h - ROOT[1]) * size;
      const far = Math.hypot(x, y) / this.#size / 118;
      const angle = (up * 1.12 * far) / (far + 0.28) + swing * far ** 1.3 * (Math.sin(phase - 1.7 * far) + 0.28 * Math.sin(2 * phase - 3.1 * far + 0.6));
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      positions[i] = x * c - y * s;
      positions[i + 1] = x * s + y * c;
    }
    geometry.getBuffer('aPosition').update();
  }
}

type Deed = 'comes' | 'waits' | 'blasts' | 'leaves';

export class Chemist {
  /** She, and the circles behind her. */
  readonly root = new Container({ eventMode: 'none' });
  /** The orb on its way, the explosion, and what flies about with the card. All of it goes in front of the cards in a hand. */
  readonly front = new Container({ eventMode: 'none', visible: false }); // nothing glows around somebody whose pictures are still on their way
  /** A faint light over everything when the orb hits. */
  readonly flash = new Sprite({ texture: Texture.WHITE, alpha: 0, eventMode: 'none' });
  readonly seat: Seat;
  /** Where the card is, from the hit until it has landed. Before that it lies where it has been. */
  card: Lie | null = null;
  readonly #calm: boolean;
  readonly #her = new Figure<Pose>(CHEMIST);
  readonly #ground = new Container({ visible: false });
  readonly #hair = [new Pigtail(false), new Pigtail(true)] as const;
  readonly #hand = new Reel(CHEMIST.pictures.orb, [55, 102]);
  readonly #halo = new Reel(CIRCLES.pictures.circles, [256, 256]);
  readonly #circles = new Reel(CIRCLES.pictures.circles, [256, 256]);
  readonly #orbs = Array.from({ length: 5 }, () => new Reel(CHEMIST.pictures.orbfly, [80, 92]));
  readonly #boom = new Reel(EXPLOSION.pictures.explosion, [264, 450]);
  readonly #shine = new Sprite({ anchor: 0.5, visible: false });
  readonly #tracers = TRACERS.map(() => new Sprite({ anchor: { x: 1, y: 0.5 }, visible: false }));
  readonly #ghosts = Array.from({ length: 5 }, () => new Sprite({ texture: Texture.WHITE, tint: VIOLET, anchor: 0.5, visible: false }));
  readonly #sparks = Array.from({ length: 9 }, () => new Sprite({ anchor: 0.5, visible: false }));
  #deed: Deed;
  #age = 0;
  /** Never starts again, so neither her breath nor her hair ever jumps. */
  #time = 0;
  #pixel = 1;
  #stand: Point & { way: Way } = { x: 0, y: 0, way: 1 };
  #from: Lie = { x: 0, y: 0, w: 1, angle: 0 };
  /** null for a card that breaks where it is. */
  #deck: Lie | null = null;

  /** `delay`: she `comes` in so many seconds. null for somebody who has just sat down and finds her standing there. */
  constructor(seat: Seat, calm: boolean, delay: number | null) {
    this.seat = seat;
    this.#calm = calm;
    [this.#deed, this.#age] = delay === null ? ['waits', 0] : ['comes', -delay];
    // Her pictures come without a shadow. Without her it would lie there alone.
    for (const [w, h] of [[270, 8], [230, 16], [130, 24]] as const) {
      const shade = this.#ground.addChild(new Sprite({ texture: Texture.WHITE, tint: 0x0c0410, alpha: 0.5, anchor: 0.5, y: 2 }));
      shade.setSize(w, h);
    }
    this.root.addChild(this.#halo.sprite, this.#circles.sprite, this.#ground, this.#her.root);
    this.#her.root.addChildAt(this.#hair[1].root, 0);
    this.#her.root.addChildAt(this.#hair[0].root, 0);
    this.#her.root.addChild(this.#hand.sprite);
    this.front.addChild(this.#shine, ...this.#tracers, ...this.#orbs.map((o) => o.sprite), this.#boom.sprite, ...this.#ghosts.toReversed(), ...this.#sparks);
    this.#shine.texture = shine();
    for (const [i, [, texture]] of TRACERS.entries()) this.#tracers[i]!.texture = texture();
    for (const s of this.#sparks) s.texture = spark();
    void CHEMIST.load().then((art) => {
      if (!art || this.root.destroyed) return;
      this.#hand.dress(art.orb);
      for (const orb of this.#orbs) orb.dress(art.orbfly);
      for (const tail of this.#hair) tail.dress(art.tail[0]!);
      this.#ground.visible = this.front.visible = true;
    });
    void CIRCLES.load().then((art) => art && [this.#halo, this.#circles].forEach((reel) => reel.dress(art.circles)));
    void EXPLOSION.load().then((art) => art && this.#boom.dress(art.explosion));
  }

  get #reels(): Reel[] {
    return [this.#hand, this.#halo, this.#circles, ...this.#orbs, this.#boom];
  }

  /** `stand`: see `blastSpot`. */
  place(bounds: Bounds, pixel: number, stand: Point & { way: Way }): void {
    this.#pixel = pixel;
    this.#stand = stand;
    this.flash.setSize(bounds.w + 60, bounds.h + 60);
    this.flash.position.set(-30, -30);
    this.front.scale.set(CHEMIST.size(pixel));
    this.update(0);
  }

  /** She has work to do, and stands in front of everything. */
  get busy(): boolean {
    return this.#deed === 'blasts' && this.#age * 1000 < LAND;
  }

  get leaves(): boolean {
    return this.#deed === 'leaves';
  }

  get gone(): boolean {
    return this.#deed === 'leaves' && this.#age >= LEAVES;
  }

  /** At a card that lies at `from`. It flies to `deck`, or breaks right there if there is none. */
  blast(from: Lie, deck: Lie | null): void {
    [this.#from, this.#deck] = [from, deck];
    [this.#deed, this.#age] = ['blasts', 0];
    this.update(0);
  }

  leave(): void {
    if (this.#deed === 'leaves') return;
    [this.#deed, this.#age] = ['leaves', 0];
    this.update(0);
  }

  update(dt: number): void {
    this.#age += dt;
    this.#time += dt;
    for (const { sprite } of this.#reels) sprite.visible = false;
    for (const s of [this.#shine, ...this.#tracers, ...this.#ghosts, ...this.#sparks]) s.visible = false;
    this.flash.alpha = 0;
    this.card = null;
    const [age, ms] = [this.#age, this.#age * 1000];
    if ((this.#deed === 'comes' && age >= COMES) || (this.#deed === 'blasts' && ms >= SETTLED)) this.#deed = 'waits';
    const deed = this.#deed;
    this.root.visible = age >= 0 || deed !== 'comes';
    this.root.alpha = deed === 'comes' ? part(age, 0.05, 0.25) : deed === 'leaves' ? 1 - part(age, 0.05, LEAVES) : 1;
    if (this.#calm) return this.#stay(0, -Infinity);
    if (deed === 'comes') this.#ring(this.#halo, age * (1000 / RING), lerp(0.3, 1.05, 1 - (1 - part(age, 0, 0.45)) ** 3), part(age, 0, 0.1) * (1 - part(age, 0.35, COMES)));
    if (deed === 'leaves') this.#ring(this.#halo, 47 - age * (1000 / RING), lerp(1, 0.3, part(age, 0, LEAVES) ** 2), 0.8);
    if (deed === 'blasts') this.#work(ms);
    else this.#stay(this.#time * 1000, -Infinity);
  }

  #ring(reel: Reel, picture: number, size: number, alpha: number, up = 0): void {
    const k = CHEMIST.size(this.#pixel);
    reel.put([this.#stand.x, this.#stand.y + (RINGS - up) * k], clamp(picture, 0, 47), size * k, { alpha });
  }

  /** She breathes, and blinks now and then. `ms` is how long ago she began to shoot, as long as her hair remembers it. */
  #stay(clock: number, ms: number): void {
    const age = clock / 1000;
    this.#body('idle', ms, clock, NODS[CHEMIST.at('idle', age % (LOOP / 1000)) % 8]!);
    if (this.#calm) this.#her.show('idle', 0);
    else this.#her.idle(age);
    const bob = Math.round(BOBS[CHEMIST.at('idle', age % (LOOP / 1000)) % 8]! * 1.364);
    this.#hand.put([HAND[0], HAND[1] + bob], clock / ORB, 1);
  }

  /** Where she is, her shadow and her hair. */
  #body(pose: keyof typeof RIBBONS, ms: number, clock: number, nod = 0): void {
    const up = Math.round(lifted(ms));
    const { x, y, way } = this.#stand;
    const size = CHEMIST.size(this.#pixel);
    const small = 1 - (0.45 * up) / LIFT;
    this.#her.place({ x, y: y - up * size }, way, this.#pixel);
    this.#ground.position.set(x, y);
    this.#ground.scale.set(size * small, size);
    this.#ground.alpha = small;
    const [nearX, nearY, farX, farY] = RIBBONS[pose];
    const [near, far] = this.#hair;
    near.root.position.set(nearX - FEET[0], nearY - FEET[1] + nod);
    far.root.position.set(farX - FEET[0], farY - FEET[1] + nod);
    for (const tail of this.#hair) tail.bend(...wind(ms), clock);
  }

  #strike(pose: Exclude<keyof typeof RIBBONS, 'idle'>, ms: number, clock: number, orb = 0): void {
    this.#body(pose, ms, clock);
    this.#her.show(pose, 0);
    if (orb > 0) this.#hand.put(HAND, clock / ORB, orb);
  }

  /** From the moment she takes the orb until the card has landed, and her hair hangs down again. */
  #work(ms: number): void {
    const clock = this.#time * 1000;
    const out = part(ms, SWING + 40, HIT + 200);
    if (out < 1) this.#ring(this.#circles, ms / RING, lerp(0.35, 1.14, 1 - (1 - part(ms, 0, 420)) ** 3) * (1 + 0.35 * out * out), part(ms, 0, 200) * (1 - out) ** 1.2 * 0.95, Math.round(lifted(ms)));

    const back = ms - FLY;
    if (ms < T.gather) this.#strike('cast_gather', ms, clock, 1);
    else if (ms < RISE) this.#strike('cast_absorb', ms, clock, lerp(1, 0.45, part(ms, T.gather, RISE)));
    else if (ms < PAUSE) this.#strike(part(ms, RISE, PAUSE) < 0.4 ? 'cast_rise1' : 'cast_rise2', ms, clock);
    else if (ms < SWING) this.#strike('cast_pause', ms, clock);
    else if (ms < SHOOT) this.#strike('cast_swing', ms, clock);
    else if (ms < HIT) this.#strike('cast_shoot', ms, clock);
    else if (ms < FLY) this.#strike('cast_down', ms, clock);
    else if (back < BACK[0]) this.#strike('cast_absorb', ms, clock, lerp(0.2, 0.7, back / BACK[0]));
    else if (back < BACK[0] + BACK[1]) this.#strike('cast_gather', ms, clock, lerp(0.7, 1, (back - BACK[0]) / BACK[1]));
    else this.#stay(clock, ms);

    if (ms >= RISE && ms < SWING) this.#charge(ms, clock);
    if (ms >= SWING && ms < HIT) this.#shoot(ms, clock);
    if (ms >= HIT) this.#explode(ms);
  }

  /** A point next to her, on the scale of `front`. */
  #beside([x, y]: Pair, ms: number): Pair {
    const size = CHEMIST.size(this.#pixel);
    return [this.#stand.x / size + x * this.#stand.way, this.#stand.y / size + y - Math.round(lifted(ms))];
  }

  /** How much larger things around a card are than those around her, how large that card is, and where. On the scale of `front`. */
  get #aim(): { unit: number; big: number; at: Pair } {
    const size = CHEMIST.size(this.#pixel);
    const { x, y, w } = this.#from;
    return { unit: DEMO / size, big: (w / DEMO - 92) / 90, at: [x / size, y / size] }; // `big`: 0 for the cards of the others, 1 for your own
  }

  #twinkle(i: number, [x, y]: Pair, size: number, alpha: number): void {
    const s = this.#sparks[i]!;
    s.visible = alpha > 0;
    s.alpha = clamp(alpha, 0, 1);
    s.position.set(x, y);
    s.scale.set(size);
  }

  /** The orb grows and goes straight up over her head, and stays there. */
  #charge(ms: number, clock: number): void {
    const t = part(ms, RISE, PAUSE);
    const size = lerp(0.3, FULL, 1 - (1 - t) ** 2.4);
    const at = this.#beside([TOP[0], lerp(-262 - 34 * size, TOP[1], smooth(clamp((t - 0.3) / 0.65, 0, 1)))], ms);
    this.#shine.visible = true;
    this.#shine.alpha = t;
    this.#shine.position.set(...at);
    this.#shine.scale.set(size);
    if (t < 0.93) {
      for (let i = 0; i < 9; i++) {
        const v = (ms - RISE) / 420 + i / 9;
        const [u, a] = [v % 1, i * 2.4 + Math.floor(v)];
        const far = lerp(150, 24, u * u);
        this.#twinkle(i, [at[0] + Math.cos(a) * far, at[1] + Math.sin(a) * far], i % 2 ? 1 : 0.65, Math.min(1, u * 2.5) * clamp(t * 5, 0, 1));
      }
    }
    this.#orbs[0]!.put(at, clock / FLAME, size);
  }

  /** It turns to the card, and is there in no time. */
  #shoot(ms: number, clock: number): void {
    const { unit, big, at } = this.#aim;
    const from = this.#beside(TOP, ms);
    const angle = Math.atan2(from[0] - at[0], at[1] - from[1]);
    if (ms < SHOOT) return this.#orbs[0]!.put(from, clock / FLAME, FULL, { angle: angle * part(ms, SWING, SHOOT) });
    const t = part(ms, SHOOT, HIT);
    const way = (u: number): Pair => mix(from, at, u ** 1.25);
    const size = (u: number): number => lerp(FULL, (2.2 + 0.4 * big) * unit, u);
    const [here, tail] = [way(t), way(Math.max(0, t - 0.6))];
    const length = Math.hypot(here[0] - tail[0], here[1] - tail[1]);
    if (length > 1) {
      TRACERS.forEach(([thick], i) => {
        const line = this.#tracers[i]!;
        line.visible = true;
        line.setSize(length, thick * lerp(1, unit, t));
        line.position.set(...here);
        line.rotation = Math.atan2(here[1] - tail[1], here[0] - tail[0]);
      });
    }
    for (let i = 4; i > 0; i--) {
      const u = t - i * 0.09;
      // The one that is furthest behind lies at the bottom.
      if (u > 0) this.#orbs[4 - i]!.put(way(u), (clock - i * 20) / FLAME, size(u) * (1 - i * 0.1), { alpha: 0.11 * (5 - i), angle });
    }
    this.#orbs[4]!.put(here, clock / FLAME, size(t), { angle });
  }

  /** The card is thrown about in the explosion, and then it flies off, turning over once. */
  #explode(ms: number): void {
    const { unit, big, at } = this.#aim;
    const { x, y, w, angle } = this.#from;
    const size = CHEMIST.size(this.#pixel);
    const since = ms - HIT;
    this.flash.alpha = since < 70 ? 0.2 * (1 - since / 70) : 0;
    const picture = since / BOOM;
    if (picture < EXPLOSION.pictures.explosion.length) this.#boom.put([at[0], at[1] + (w * 0.695 + 2) / size], picture, Math.max(0.6, 1.05 + 0.5 * big) * unit);
    if (ms < FLY) {
      const fading = 1 - since / T.boom;
      this.card = { x, y, w: w * (1 + 0.06 * fading), angle: angle + Math.sin(since / 22) * 0.07 * fading };
      return;
    }
    if (!this.#deck) return;
    const goal = this.#deck;
    const to: Pair = [goal.x / size, goal.y / size];
    const wide = (s: number): number => lerp(w, goal.w, s);
    const turned = (t: number): number => lerp(angle, goal.angle, clamp(t, 0, 1)) + Math.PI * 2 * (1 - (1 - clamp(t, 0, 1)) ** 1.6);
    if (ms >= LAND) {
      const t = part(ms, LAND, LAND + 260);
      for (let i = 0; i < 8 && t < 1; i++) {
        const a = (i * Math.PI) / 4 + 0.3;
        const far = lerp(50, 100, 1 - (1 - t) ** 2) * unit;
        this.#twinkle(i, [to[0] + Math.cos(a) * far, to[1] + Math.sin(a) * far * 1.1], (i % 2 ? 1.2 : 0.8) * unit, 1 - t);
      }
      return;
    }
    const t = part(ms, FLY, LAND);
    this.#ghosts.forEach((ghost, i) => {
      const u = t - (i + 1) * 0.045;
      if (u <= 0) return;
      const s = flown(u);
      const width = (wide(s) / size) * (1 - (i + 1) * 0.07);
      ghost.visible = true;
      ghost.alpha = 0.1 * (5 - i) * (1 - t * 0.5);
      ghost.position.set(...mix(at, to, s));
      ghost.rotation = turned(u);
      ghost.setSize(width, width * 1.38);
    });
    for (let i = 1; i < 7; i++) {
      const u = t - i * 0.08;
      if (u <= 0) continue;
      const [sx, sy] = mix(at, to, flown(u));
      this.#twinkle(i, [sx + (((i * 37) % 50) - 25) * unit, sy + (((i * 53) % 60) - 30) * unit], (i % 2 ? 1.1 : 0.7) * unit, 1 - i / 7);
    }
    const s = flown(t);
    this.card = { x: lerp(x, goal.x, s), y: lerp(y, goal.y, s), w: wide(s) * (1 + 0.12 * Math.sin(Math.PI * t)), angle: turned(t) };
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.front.destroy({ children: true });
    this.flash.destroy();
  }
}
