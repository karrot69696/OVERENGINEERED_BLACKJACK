/**
 * Tiên Tri's girl. She stands there from the moment her player uses her until their turn is over, and swings her orb. When she looks into the future an eye
 * opens over the whole screen, she whirls the orb above her head until a circle of stars hangs there, and when the light of the zodiac fades, the next cards
 * of the deck lie on the table. She holds the circle up for as long as her player thinks about them.
 * She sees to herself and says how much of the table she covers. The table does the rest, see `Stage`.
 *
 * Pictures, paths, times and the order of the layers are those of the owner's `fortune.js`, and so is her clock: everything follows from how many milliseconds
 * ago she began. What belongs to her is measured in pixels of her pictures, from the point she stands on. She is as tall as the other girls and so
 * a little smaller than in it. She is never mirrored.
 */
import { ColorMatrixFilter, Container, Graphics, Mesh, MeshGeometry, MeshPlane, Sprite, Texture } from 'pixi.js';
import type { Seat } from '../../engine/index.ts';
import { EFFECTS, VISION_HITS, VISION_SHOWN } from '../../protocol/pacing.ts';
import { drawn, SEER } from './art/figure.ts';
import { EYE, ZODIAC, type Film } from './art/film.ts';
import { Breath, orbAt, REST, SWING, Wind } from './art/sway.ts';
import { Circle, Light, RADIUS, TILT, TONES, Trail } from './art/zodiac.ts';
import type { Point } from './fx.ts';
import type { Bounds } from './layout.ts';
import { clamp, lerp } from './spring.ts';

type Art = NonNullable<Awaited<ReturnType<typeof SEER.load>>>;

const T = EFFECTS.vision;
type Beat = keyof typeof T;
const ORDER = Object.keys(T) as Beat[];
const start = (beat: Beat): number => ORDER.slice(0, ORDER.indexOf(beat)).reduce((sum, b) => sum + T[b], 0);
const [CAST, SWINGS, OVER, WHIRLS, BURSTS, BEAMS, STARS, WIDENS] = [start('crouch'), start('swing'), start('over'), start('whirl'), start('grow'), start('beams'), start('zodiac'), start('light')];
/** The last of the white is gone. The question is there already. */
const CLEAR = VISION_SHOWN + 2 * T.clear;
/** When her player has decided, the circle folds up into the orb, and that drops back to where she swings it. */
const [FOLDS, DROPS] = [240, 150] as const;

/** In milliseconds, from the beginning of `deckPeeked`: when she does what can be heard, and from when on the cards lie there. */
export const VISION = {
  eye: 0, swings: SWINGS, over: OVER, whirls: [WHIRLS + T.whirl * 0.212, WHIRLS + T.whirl * 0.693], bursts: BURSTS, beams: BEAMS, hits: VISION_HITS, stars: STARS, widens: WIDENS, shown: VISION_SHOWN,
} as const;
/** And from the moment her player has decided. */
export const FOLD = { folds: 0, drops: FOLDS, over: FOLDS + DROPS } as const;

/** How she comes and goes, in seconds. */
const COMES = 0.25;
const LEAVES = 0.3;

/** The owner's code counts in steps of two pixels. */
const STEP = 2;
/** The middle of the circle over her head, the hand that swings the cord, and how wide the owner's table was. */
const CROWN = { x: 7 * STEP, y: -286 * STEP } as const;
const FIST = { x: -37 * STEP, y: -219 * STEP } as const;
const TABLE = 2044;
const INK = 0x07090f;
const GLARE = 0xeefffd;

const TAU = Math.PI * 2;
const part = (at: number, from: number, to: number): number => clamp((at - from) / (to - from), 0, 1);
const slow = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;
const random = (i: number): number => {
  const v = Math.sin(i * 127.1 + 3.7) * 43758.5;
  return v - Math.floor(v);
};

/** The orb over her head, while she whirls it: it spirals out, goes round twice and falls back into the middle. `far` is how far out. */
function whirled(p: number, far = 1): Point {
  const q = clamp(p, 0, 1);
  const r = far * Math.sin(Math.PI * Math.min(1, 0.12 + q * 0.88)) ** 0.55;
  const a = -0.6 + TAU * 2.05 * q ** 1.15;
  return { x: CROWN.x + Math.cos(a) * 92 * r * STEP, y: CROWN.y + (10 * (1 - q) + Math.sin(a) * 38 * r) * STEP };
}

/** The beams that break out of the circle. There is none straight down, because she stands there. */
const BEAM = Array.from({ length: 18 }, (_, i) => ({
  angle: Math.PI / 2 + ((i + 0.5) * TAU) / 18 + (i === 0 || i === 17 ? 0 : (random(i + 3) - 0.5) * 0.17),
  wide: [0.105, 0.034, 0.075, 0.022, 0.09, 0.05][i % 6]! * (0.85 + 0.3 * random(i + 50)), short: random(i + 20),
}));

const oval = drawn(256, 256, (g) => {
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(128, 128, 127, 0, TAU);
  g.fill();
});
const light = (stops: readonly (readonly [number, string])[]): (() => Texture) => drawn(256, 256, (g) => {
  const glow = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, colour] of stops) glow.addColorStop(at, colour);
  g.fillStyle = glow;
  g.fillRect(0, 0, 256, 256);
});
const shine = light([[0, 'rgba(120,255,240,1)'], [1, 'rgba(60,210,210,0)']]);
const glare = light([[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(200,255,248,.63)'], [1, 'rgba(120,240,235,0)']]);
/** Three sizes of a star. */
const STAR = [1, 2, 3].map((s) => drawn(7, 7, (g) => {
  g.fillStyle = '#fff';
  g.fillRect(3 - s, 3, 2 * s + 1, 1);
  g.fillRect(3, 3 - s, 1, 2 * s + 1);
  if (s > 2) g.fillRect(2, 2, 3, 3);
}));

/** A film that covers the whole table, or as much of it as an eye that opens. */
class Screen {
  readonly root = new Container({ visible: false });
  readonly #dark = this.root.addChild(new Sprite({ texture: Texture.WHITE, tint: 0x04060f }));
  readonly #mesh = this.root.addChild(new Mesh({
    geometry: new MeshGeometry({ positions: new Float32Array(8), uvs: new Float32Array(8), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) }), texture: Texture.EMPTY,
  }));
  readonly #lids = [0, 1].map(() => this.root.addChild(new Sprite({ texture: Texture.WHITE, tint: 0x8ff7ee, anchor: { x: 0, y: 0.5 } })));

  /** `open`: from 0 to 1. */
  show(film: Film, { w, h }: Bounds, open: number): void {
    const { texture } = film;
    this.root.visible = texture !== null && open > 0;
    if (!texture || open <= 0) return;
    const half = (h / 2 + MARGIN) * open;
    const middle = h / 2;
    const size = Math.max((w + 2 * MARGIN) / texture.width, (h + 2 * MARGIN) / texture.height);
    const [across, down] = [(w / 2 + MARGIN) / (texture.width * size), half / (texture.height * size)];
    const { geometry } = this.#mesh;
    this.#mesh.texture = texture;
    geometry.positions.set([-MARGIN, middle - half, w + MARGIN, middle - half, w + MARGIN, middle + half, -MARGIN, middle + half]);
    geometry.uvs.set([0.5 - across, 0.5 - down, 0.5 + across, 0.5 - down, 0.5 + across, 0.5 + down, 0.5 - across, 0.5 + down]);
    geometry.getBuffer('aPosition').update();
    geometry.getBuffer('aUV').update();
    this.#dark.position.set(-MARGIN, middle - half);
    this.#dark.setSize(w + 2 * MARGIN, 2 * half);
    this.#lids.forEach((lid, i) => {
      lid.visible = open < 1;
      lid.position.set(-MARGIN, middle + (i ? half : -half));
      lid.setSize(w + 2 * MARGIN, (h * 8) / 1138);
    });
  }
}
/** The table shakes, and nothing that covers it may show its edge. */
const MARGIN = 16;

/** Something that happens when her clock gets there. */
export interface Cue { at: number; run: () => void }

export class Seer {
  /** All there is of her. In here everything is measured in art pixels, and only what is `#hers` in pixels of her pictures. */
  readonly root = new Container({ eventMode: 'none' });
  readonly seat: Seat;
  readonly #calm: boolean;
  readonly #hers = new Container();
  readonly #dusk = new Sprite({ texture: Texture.WHITE, tint: 0x04101e, visible: false });
  readonly #shade = new Graphics();
  readonly #hollow = new Sprite({ texture: oval(), tint: 0x061a28, anchor: 0.5 });
  readonly #shine = new Sprite({ texture: shine(), anchor: 0.5 });
  readonly #circle = new Circle();
  readonly #ring = new Sprite({ texture: this.#circle.texture, anchor: 0.5 });
  readonly #stars = Array.from({ length: 10 }, (_, i) => new Sprite({ texture: STAR[0]!(), tint: i % 3 ? TONES.high : TONES.white, anchor: 0.5, scale: STEP }));
  readonly #beams = new Graphics();
  readonly #glare = new Sprite({ texture: glare(), anchor: 0.5 });
  readonly #breath = new Breath(SEER.pictures.idle, SEER.pictures.tassels);
  readonly #pose = new Sprite();
  readonly #wind = new Wind(SEER.pictures.wind, SEER.pictures.ribbons);
  readonly #trail = new Trail();
  readonly #streaks = new Sprite({ texture: this.#trail.spots.texture, scale: STEP });
  readonly #cord = new Graphics();
  /** The orb while she waits, with a cap and a tassel, and the same one over her head. */
  readonly #ball = new Container();
  readonly #knob = new Container();
  #tail: MeshPlane | null = null;
  readonly #orb = new Sprite({ anchor: 0.5 });
  /** And in the middle of the circle, where the beams break out in front of it. */
  readonly #heart = new Sprite({ anchor: 0.5 });
  readonly #specks = Array.from({ length: 22 }, (_, i) => new Sprite({ texture: Texture.WHITE, tint: i % 4 ? TONES.high : TONES.white }));
  readonly #wave = new Graphics();
  readonly #burst = new Sprite({ anchor: { x: 0.51, y: 0.54 } });
  /** The moment in which everything is black and white: a white screen, the beams, and her shape with a white edge around it. */
  readonly #blank = new Sprite({ texture: Texture.WHITE, visible: false });
  readonly #shapes = new Container({ visible: false });
  readonly #bars = new Graphics();
  readonly #edge = new Container();
  #inked: Container | null = null;
  readonly #screen = new Screen();
  readonly #light = new Light();
  readonly #dawn = new Sprite({ texture: this.#light.spots.texture, visible: false });
  readonly #white = new Sprite({ texture: Texture.WHITE, tint: GLARE, visible: false });
  #art: Art | null = null;
  #bounds: Bounds = { w: 640, h: 360, left: 0, right: 0 };
  #size = 1;

  /** Until she is there, and since she has gone. In seconds. */
  #age: number;
  #left: number | null = null;
  /** Her orb swings by this one, in milliseconds. */
  #time = 0;
  /** Since she began to look into the future, and since her player has decided. null when she does not, and when they have not. In milliseconds. */
  #ms: number | null = null;
  #done: number | null = null;
  #cues: Cue[] = [];
  /** The films can be shown. If they are still on their way she does without them. */
  #filmed = false;

  /** `delay`: she comes in so many seconds. null for somebody who has just sat down and finds her standing there. */
  constructor(seat: Seat, calm: boolean, delay: number | null) {
    [this.seat, this.#calm, this.#age] = [seat, calm, delay === null ? COMES : -delay];
    for (const [w, down, h] of [[60, 0, 4], [72, 4, 6], [60, 10, 4]] as const) this.#shade.rect(12 - w, down - 8, w * 2, h);
    this.#shade.fill({ color: 0x06020c, alpha: 0.38 });
    this.#hers.addChild(
      this.#shade, this.#hollow, this.#shine, this.#ring, ...this.#stars, this.#heart, this.#beams, this.#glare, this.#breath.root, this.#pose, this.#wind.root, this.#streaks, this.#cord, this.#ball, this.#orb,
      ...this.#specks, this.#wave, this.#burst,
    );
    this.#ring.position.set(CROWN.x, CROWN.y);
    this.#burst.position.set(CROWN.x, CROWN.y);
    for (const s of [this.#hollow, this.#shine, this.#glare]) s.position.set(CROWN.x, CROWN.y);
    this.#shapes.addChild(this.#bars, this.#edge);
    const white = new ColorMatrixFilter();
    white.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0];
    this.#edge.filters = [white];
    this.root.addChild(this.#dusk, this.#hers, this.#blank, this.#shapes, this.#screen.root, this.#dawn, this.#white);
    this.#hers.visible = false;
    void SEER.load().then((art) => {
      if (!art || this.root.destroyed) return;
      this.#art = art;
      const { source } = art.idle[0]!;
      this.#breath.dress(source);
      this.#wind.dress(source);
      this.#dressBall(art);
      this.#orb.texture = this.#heart.texture = art.orb[0]!;
      this.#burst.texture = art.burst[0]!;
      for (let i = 0; i < 12; i++) {
        const twin = this.#edge.addChild(this.#wind.twin());
        twin.position.set(Math.cos((i * TAU) / 12) * 8, Math.sin((i * TAU) / 12) * 8);
      }
      this.#inked = this.#shapes.addChild(this.#wind.twin());
      this.#inked.tint = INK;
      this.#hers.visible = true;
      this.update(0, 1);
    });
  }

  #dressBall(art: Art): void {
    const { ball, cap, tail } = SEER.pictures;
    const hang = tail[0]!;
    this.#tail = new MeshPlane({ texture: art.tail[0]!, verticesX: 2, verticesY: 7 });
    this.#tail.position.set(hang.left, hang.top);
    this.#knob.addChild(this.#tail);
    this.#ball.addChild(this.#knob, new Sprite({ texture: art.ball[0]!, x: ball[0]!.left, y: ball[0]!.top }));
    const top = this.#ball.addChild(new Container());
    top.addChild(new Sprite({ texture: art.cap[0]!, x: cap[0]!.left, y: cap[0]!.top }));
  }

  /** `stand`: see `seerSpot`. */
  place(bounds: Bounds, pixel: number, { x, y }: Point): void {
    this.#bounds = bounds;
    this.#size = SEER.size(pixel);
    for (const c of [this.#hers, this.#shapes]) {
      c.position.set(Math.round(x * pixel) / pixel, Math.round(y * pixel) / pixel);
      c.scale.set(this.#size);
    }
    for (const s of [this.#dusk, this.#blank, this.#white]) {
      s.position.set(-MARGIN, -MARGIN);
      s.setSize(bounds.w + 2 * MARGIN, bounds.h + 2 * MARGIN);
    }
    const { w, h } = this.#light.spots;
    const cover = Math.max((bounds.w + 2 * MARGIN) / w, (bounds.h + 2 * MARGIN) / h);
    this.#dawn.scale.set(cover);
    this.#dawn.position.set((bounds.w - w * cover) / 2, (bounds.h - h * cover) / 2);
    const detail = clamp(STEP * this.#size * pixel, 0.75, 3);
    this.#circle.sharpen(detail);
    this.#ring.scale.set(STEP / this.#circle.detail);
    this.update(0, 1);
  }

  /** She looks into the future. Every one of `cues` happens when her clock gets there. */
  cast(cues: readonly Cue[]): void {
    [this.#ms, this.#done, this.#left, this.#age] = [0, null, null, Math.max(this.#age, COMES)];
    this.#cues = [...cues].sort((a, b) => a.at - b.at);
    this.#filmed = EYE.texture !== null && ZODIAC.texture !== null;
    if (this.#calm) this.skip(CLEAR);
  }

  /** She has, and her player is thinking about it already. */
  hold(): void {
    [this.#ms, this.#done, this.#cues] = [CLEAR, null, []];
  }

  /** For how many seconds she has been looking into the future. */
  get age(): number {
    return (this.#ms ?? 0) / 1000;
  }

  /** The table is hidden, and there is something to skip. */
  get covers(): boolean {
    return this.#ms !== null && this.#ms < VISION_SHOWN;
  }

  /** Straight to the cards. What would have been heard on the way is not. */
  skip(to = VISION_SHOWN): void {
    if (!this.covers) return;
    this.#ms = to;
    this.#cues = this.#cues.filter(({ at }) => at >= VISION_SHOWN);
    this.update(0, 1);
  }

  /** Her player has decided. */
  close(cues: readonly Cue[]): void {
    if (this.#ms === null || this.#done !== null) return;
    this.#ms = Math.max(this.#ms, CLEAR);
    this.#done = 0;
    this.#cues = [...cues].sort((a, b) => a.at - b.at);
  }

  /** The cards are there, and nobody has decided about them. */
  get holds(): boolean {
    return this.#ms !== null && this.#ms >= VISION_SHOWN && this.#done === null;
  }

  /** Behind the hands, in front of them, or in front of everything there is. */
  get level(): 'back' | 'front' | 'top' {
    const ms = this.#ms;
    if (ms === null) return 'back';
    return ms < CAST || (ms >= BEAMS && ms < CLEAR) ? 'top' : 'front';
  }

  leave(): void {
    this.#left ??= 0;
  }

  get leaves(): boolean {
    return this.#left !== null;
  }

  get gone(): boolean {
    return this.#left !== null && this.#left >= LEAVES;
  }

  /** `rate`: how much faster than usual the table is. */
  update(dt: number, rate: number): void {
    this.#age += dt;
    this.#time += dt * 1000;
    if (this.#left !== null) this.#left += dt;
    if (this.#ms !== null) this.#ms += dt * 1000;
    if (this.#done !== null) this.#done += dt * 1000;
    const clock = this.#done ?? this.#ms ?? 0;
    while (this.#cues[0] && this.#cues[0].at <= clock) this.#cues.shift()!.run();
    if (this.#done !== null && this.#done >= FOLD.over) [this.#time, this.#ms, this.#done] = [this.#done - FOLD.over, null, null]; // her orb is where she begins to swing it
    this.root.visible = this.#age > 0;
    this.root.alpha = part(this.#age, 0, COMES) * (1 - part(this.#left ?? 0, 0, LEAVES));
    this.#draw(rate);
  }

  #draw(rate: number): void {
    const still = this.#calm;
    const ms = this.#ms;
    for (const c of [
      this.#hollow, this.#shine, this.#ring, ...this.#stars, this.#heart, this.#beams, this.#glare, this.#breath.root, this.#pose, this.#wind.root, this.#streaks, this.#cord, this.#ball, this.#orb,
      ...this.#specks, this.#wave, this.#burst, this.#dusk, this.#blank, this.#shapes, this.#screen.root, this.#dawn, this.#white,
    ]) c.visible = false;
    if (ms === null) return this.#idle(still ? 0 : this.#time);
    if (ms < CAST) {
      this.#idle(this.#time);
      this.#show(EYE, ms, rate, Math.min(slow(ms / 130), 1 - part(ms, T.eye, CAST) ** 2));
    } else {
      EYE.stop();
      if (ms < BURSTS) this.#whirl(ms);
      else if (ms < BEAMS) this.#summon(ms - BURSTS, 1);
      else if (ms < VISION_HITS) this.#break(ms);
      else if (ms < STARS) this.#stamp(ms);
      else this.#stay(still ? CLEAR : ms, this.#done);
    }
    if (ms >= STARS && ms < VISION_SHOWN) this.#show(ZODIAC, ms - STARS, rate, 1);
    else if (ms >= VISION_SHOWN) ZODIAC.stop();
    if (ms >= WIDENS && ms < VISION_SHOWN) this.#dawns((ms - WIDENS) / T.light);
    if (ms >= VISION_SHOWN && ms < CLEAR) this.#whiten((1 - part(ms, VISION_SHOWN, CLEAR)) ** 2);
  }

  #show(film: Film, ms: number, rate: number, open: number): void {
    if (!this.#filmed) return;
    film.roll(ms / 1000, rate);
    this.#screen.show(film, this.#bounds, open);
  }

  #whiten(alpha: number): void {
    this.#white.visible = alpha > 0;
    this.#white.alpha = alpha;
  }

  #dawns(grown: number): void {
    if (this.#light.paint(grown)) return this.#whiten(clamp(grown * 4, 0, 1));
    this.#dawn.visible = true;
    this.#dawn.alpha = clamp(grown * 4, 0, 1);
  }

  /** She waits, and swings her orb. */
  #idle(ms: number): void {
    if (!this.#art) return;
    this.#breath.root.visible = this.#cord.visible = this.#ball.visible = true;
    this.#breath.show(ms);
    const { hand: [hx, hy], at: [x, y], slack, speed, way, lag } = orbAt(ms);
    this.#streak(ms, speed, way);
    // The cord sags towards her hand while the orb flies up, and the orb turns with it.
    const [mx, my] = [(hx + x) / 2, (hy + y) / 2 - slack];
    const long = Math.hypot(mx - x, my - y);
    const [ux, uy] = [(mx - x) / long, (my - y) / long];
    const [ex, ey] = [x + ux * 22, y + uy * 22];
    this.#cord.clear();
    for (const [side, colour] of [[-1.35, 0x443f4d], [1.35, 0x2d2a37]] as const) {
      const points = Array.from({ length: 13 }, (_, k) => {
        const t = k / 12;
        const [px, py] = [lerp(lerp(hx, mx, t), lerp(mx, ex, t), t), lerp(lerp(hy, my, t), lerp(my, ey, t), t)];
        const [tx, ty] = [lerp(mx - hx, ex - mx, t), lerp(my - hy, ey - my, t)];
        const off = (side * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.75)) * STEP) / (Math.hypot(tx, ty) || 1);
        return { x: px - ty * off, y: py + tx * off };
      });
      this.#cord.poly(points, false).stroke({ width: 3, color: colour });
    }
    const angle = Math.atan2(ux, -uy);
    this.#ball.position.set(x, y);
    this.#knob.rotation = this.#ball.children.at(-1)!.rotation = angle;
    if (!this.#tail) return;
    const { geometry } = this.#tail;
    const { positions } = geometry;
    const { w, h, top } = SEER.pictures.tail[0]!;
    for (let i = 0; i < positions.length; i += 2) {
      const down = (Math.floor(i / 4) / 6) * h;
      const v = (down + top) / STEP;
      positions[i] = ((i / 2) % 2) * w + (v > 8 ? (lag * (v - 8) ** 2) / 60 : 0) * STEP;
      positions[i + 1] = down;
    }
    geometry.getBuffer('aPosition').update();
  }

  /** The light behind the orb, for as long as it has been swinging this way. */
  #streak(ms: number, speed: number, way: number): void {
    const t = part(speed, 0.18, 0.6);
    const fade = t * t * (3 - 2 * t);
    if (fade <= 0) return;
    const count = 120;
    const been: [number, number, number][] = [];
    for (let k = 2; k < count; k++) {
      const orb = orbAt(ms - (SWING * 0.232 * k) / count);
      if (orb.way !== way) break;
      been.push([(orb.at[0] - orb.hand[0]) / STEP, (orb.at[1] - orb.hand[1]) / STEP, orb.low]);
    }
    this.#trail.paint(been, count, fade);
    this.#streaks.visible = true;
    this.#streaks.position.set(REST[0] - Trail.reach - 1, REST[1] - Trail.reach - 1);
  }

  #strike(pose: 'crouch' | 'swing' | 'over' | 'whirl', picture = 0): void {
    if (!this.#art) return;
    const { left, top } = SEER.pictures[pose][picture]!;
    this.#pose.visible = true;
    this.#pose.texture = this.#art[pose][picture]!;
    this.#pose.position.set(left, top);
  }

  #put(x: number, y: number, size = 1): void {
    this.#orb.visible = true;
    this.#orb.position.set(x, y);
    this.#orb.scale.set(size);
  }

  /** Down, up, over her head, and round and round. */
  #whirl(ms: number): void {
    if (ms < WHIRLS) return this.#strike(ms < SWINGS ? 'crouch' : ms < OVER ? 'swing' : 'over');
    const p = (ms - WHIRLS) / T.whirl;
    this.#strike('whirl', p < 0.5 ? 0 : 1);
    const g = this.#cord.clear();
    g.visible = true;
    const been: Point[] = [];
    for (let k = 0; k <= 64 && p - (k / 64) * 0.4 >= 0; k++) been.push(whirled(p - (k / 64) * 0.4));
    for (const [colour, wide, long, up] of [['#5ce0de', 17, 1, 0], ['#92f2e6', 11, 0.86, 1], ['#c4fae8', 5, 0.6, 2]] as const) {
      const points = been.slice(0, Math.floor((been.length - 1) * long) + 1);
      if (points.length < 2) continue;
      const half = (k: number): number => (Math.max(1, wide * (1 - k / 64 / long) ** 0.85) / 2) * STEP;
      const side = (way: 1 | -1): Point[] => points.map(({ x, y }, k) => {
        const [a, b] = [points[Math.max(0, k - 1)]!, points[Math.min(points.length - 1, k + 1)]!];
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return { x: x - ((b.y - a.y) / l) * half(k) * way, y: y - up * STEP + ((b.x - a.x) / l) * half(k) * way };
      });
      g.poly([...side(1), ...side(-1).reverse()]).fill(colour);
      for (const k of [0, points.length - 1]) g.circle(points[k]!.x, points[k]!.y - up * STEP, half(k)).fill(colour);
    }
    // Loose streaks beside it.
    for (const [far, late, long] of [[1.13, 0.03, 0.26], [0.86, 0.05, 0.2], [1.2, 0.09, 0.14]] as const) {
      const line: Point[] = [];
      for (let i = 0; i <= 24 && p - late - (i / 24) * long >= 0; i++) line.push(whirled(p - late - (i / 24) * long, far));
      if (line.length > 1) g.poly(line, false).stroke({ width: 1.3 * STEP, color: TONES.high });
    }
    const { x, y } = whirled(p);
    for (const [off, colour] of [[0, 0x2d2a37], [2, 0x443f4d]] as const) {
      g.moveTo(FIST.x + off * STEP, FIST.y);
      g.quadraticCurveTo((FIST.x + x) / 2 + off * STEP, Math.min(FIST.y, y) - 10 * STEP * Math.abs(Math.cos(p * 9)), x + (off - 1) * STEP, y);
      g.stroke({ width: 1.8 * STEP, color: colour });
    }
    this.#put(x, y);
  }

  /** She stands in the wind below her circle. `age`: since the burst. `size`: from 0 to 1, how much of the circle there is. */
  #summon(age: number, size: number): void {
    const up = slow(age / T.grow) * size;
    const reach = RADIUS * STEP * lerp(0.16, 1, up);
    const beat = 0.5 + 0.5 * Math.sin(age / 170);
    for (const s of [this.#hollow, this.#shine, this.#ring, this.#heart]) s.visible = true;
    this.#hollow.setSize(reach * 2, reach * 2 * TILT);
    this.#hollow.alpha = 0.42 * up;
    this.#shine.setSize(reach * 2.6, reach * 2.6 * TILT * 1.25);
    this.#shine.alpha = (0.34 + 0.1 * beat) * up;
    this.#circle.paint(age, up);
    this.#stars.forEach((star, i) => {
      const angle = i * 2.399 + 0.4;
      const twinkle = Math.sin(age / 130 + i * 1.9);
      const s = twinkle > 0.5 ? 3 : twinkle > -0.2 ? 2 : twinkle > -0.7 ? 1 : 0;
      star.visible = up > 0.7 && s > 0;
      if (s > 0) star.texture = STAR[s - 1]!();
      star.position.set(CROWN.x + Math.cos(angle) * reach * (1.07 + (i % 3) * 0.07), CROWN.y + Math.sin(angle) * reach * TILT * (1.1 + (i % 3) * 0.09));
    });
    this.#heart.position.set(CROWN.x, CROWN.y + Math.sin(age / 260) * 1.5 * STEP);
    if (this.#art) {
      this.#wind.root.visible = true;
      this.#wind.show(age);
    }
    this.#specks.forEach((speck, i) => {
      const p = (age / (760 + i * 37) + ((i * i * 0.37) % 1)) % 1;
      const angle = i * i * 1.7 + p * 3;
      const r = lerp(78, 20, p);
      speck.visible = age >= i * 25 && !this.#calm;
      speck.position.set((8 + Math.cos(angle) * r) * STEP, (-4 - p * 245 + Math.sin(angle) * r * 0.25) * STEP);
      speck.setSize((p < 0.75 ? 2 : 1) * STEP);
    });
    if (age < 240) {
      const b = age / 240;
      const r = (60 + 150 * slow(b)) * STEP;
      this.#wave.visible = true;
      this.#wave.clear().ellipse(CROWN.x, CROWN.y, r, r * TILT).stroke({ width: (3 * (1 - b) + 0.6) * STEP, color: TONES.high });
    }
    if (age < 170 && this.#art) {
      const b = age / 170;
      this.#burst.visible = true;
      this.#burst.scale.set(1.9 * (1 - b * b * 0.75));
      this.#burst.alpha = b < 0.6 ? 1 : 0.6;
    }
  }

  /** Every beam as a long thin kite, from the edge of the circle outwards. `rims` lie below `core`, widest first. */
  #kites(g: Graphics, long: number, wide: number, rims: readonly (readonly [colour: string, width: number])[], core: number): void {
    g.clear();
    // A wider screen than the owner's needs longer ones, or their ends would show.
    const far = long * Math.max(1, this.#bounds.w / this.#size / TABLE);
    const kites = BEAM.map(({ angle, wide: w, short }) => {
      const [c, s, l] = [Math.cos(angle), Math.sin(angle), far * (1 - 0.35 * short) * STEP];
      const [x, y] = [CROWN.x + c * RADIUS * 0.9 * STEP, CROWN.y + s * RADIUS * 0.9 * TILT * STEP];
      const h = Math.tan(w * wide) * l * 0.8;
      return [x, y, x + c * l * 0.8 - s * h, y + s * l * 0.8 + c * h, x + c * l, y + s * l, x + c * l * 0.8 + s * h, y + s * l * 0.8 - c * h];
    });
    for (const [color, width] of rims) for (const kite of kites) g.poly(kite).stroke({ width: width * 2 * STEP, color, join: 'miter', miterLimit: 6 });
    for (const kite of kites) g.poly(kite).fill(core);
  }

  /** Beams break out of the circle. She stands in front of them. */
  #break(ms: number): void {
    const p = part(ms, BEAMS, VISION_HITS);
    this.#summon(ms - BURSTS, 1);
    this.#dusk.visible = this.#beams.visible = this.#glare.visible = true;
    this.#dusk.alpha = 0.45 * slow(p * 2);
    this.#kites(this.#beams, 60 + 1500 * slow(p * 1.15), 0.45 + 1.05 * p * p, [[TONES.deep, 6], ['#46d6d2', 4.2], ['#a6fbf0', 1.6]], 0xffffff);
    this.#glare.alpha = 0.95 * p;
    this.#glare.setSize(RADIUS * 6.2, RADIUS * 6.2 * TILT);
  }

  /** Everything is black and white, and she stands still. */
  #stamp(ms: number): void {
    this.#blank.visible = this.#shapes.visible = true;
    this.#wind.show(VISION_HITS - BURSTS);
    this.#kites(this.#bars, 1560, 1.15 - 0.35 * part(ms, VISION_HITS, STARS), [], INK);
    this.#bars.ellipse(CROWN.x, -462, 86, 48).fill(0xffffff);
  }

  /** She holds the circle up for as long as her player thinks. Then it folds up, and the orb falls back to where she swings it. */
  #stay(ms: number, done: number | null): void {
    if (done === null || done < FOLDS) return this.#summon(ms - BURSTS, done === null ? 1 : 1 - (done / FOLDS) ** 2 * 0.94);
    const p = slow((done - FOLDS) / DROPS);
    const { at } = orbAt(0);
    this.#strike('whirl');
    this.#put(lerp(CROWN.x, at[0], p), lerp(CROWN.y, at[1], p), lerp(1, 0.85, p));
  }

  destroy(): void {
    EYE.stop();
    ZODIAC.stop();
    this.root.destroy({ children: true });
    this.#circle.destroy();
    this.#trail.spots.destroy();
    this.#light.spots.destroy();
  }
}
