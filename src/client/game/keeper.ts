/**
 * Vùng Ký Ức's girl, who keeps her player's memories. She stands there from the first time they go back until the turn is over. When she turns back time her eye
 * lights up, her film covers the whole screen, and then a storm and a huge clock take the place of the table behind everybody. Its hands race
 * back while the cards of the hand fly into the deck. It stops, the cards of the saved hand come out, and the table returns.
 * She sees to herself, to what lies behind the table, and to what covers it. The table does the rest, see `Stage`.
 *
 * Pictures, places, times and the order of the layers are those of the owner's `memory.js`. What belongs to her is measured in pixels of her pictures, from
 * the point she stands on, and what belongs to the clock in the same ones from its middle. She is as tall as the other girls and never mirrored.
 */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Seat } from '../../engine/index.ts';
import { EFFECTS } from '../../protocol/pacing.ts';
import { Clock, FACE, turned } from './art/clock.ts';
import { CLOCK, drawn, KEEPER } from './art/figure.ts';
import { MARGIN, MEMORY, Screen } from './art/film.ts';
import { Gale, lift, type Pose } from './art/gale.ts';
import type { Point } from './fx.ts';
import type { Bounds } from './layout.ts';
import type { Cue } from './seer.ts';
import { clamp, lerp } from './spring.ts';

const T = EFFECTS.turnBack;
const GLOWS = T.gasp;
const FLASHES = GLOWS + T.glow;
const FILM = FLASHES + T.flash;
const SCENE = FILM + T.film;
const AWAY = SCENE + T.ticks;
/** In milliseconds, from the beginning of `timeTurned`: her eye lights up, its light fills the screen, her film, the clock behind the table, and the cards fly off. */
export const TURN = { glows: GLOWS, flashes: FLASHES, film: FILM, scene: SCENE, away: AWAY } as const;
/** The last of the white is gone so long after her film. */
const CLEAR = 200;
/** The table comes back in a circle: how long that grows, when she lowers her hands and when she just stands there again, and when her hair has settled. */
export const BACK = { open: 220, lowers: 99, idles: 249, settles: 749 } as const;

/** How she comes and goes, in seconds. */
const COMES = 0.25;
const LEAVES = 0.3;

/** How large the owner's table was, how much of it the clock takes, and the size of its coarse pixels there. */
const TABLE = { w: 2044, h: 1138, clock: 960 } as const;
/** Where the light in her eye is. */
const EYE = { gasp: [-8, -344], glow: [-7, -330] } as const;

const TAU = Math.PI * 2;
const part = (at: number, from: number, to: number): number => clamp((at - from) / (to - from), 0, 1);
const slow = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;
const random = (i: number): number => {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** When the long hand passes a third of a turn while it races back, but never twice in a moment. Until shortly before it `stops`. For its ticking. */
export function racing(stops: number): number[] {
  const all: number[] = [];
  let thirds = 0;
  for (let at = AWAY; at < stops - 60; at += 5) {
    const now = Math.floor(-turned(at - SCENE, T.ticks, stops - SCENE) * 3);
    if (now === thirds) continue;
    thirds = now;
    if (at - (all.at(-1) ?? -Infinity) > 85) all.push(at);
  }
  return all;
}

const round = (stops: readonly (readonly [number, string])[]): (() => Texture) => drawn(256, 256, (g) => {
  const glow = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, colour] of stops) glow.addColorStop(at, colour);
  g.fillStyle = glow;
  g.fillRect(0, 0, 256, 256);
});
const spark = round([[0, 'rgba(255,250,215,1)'], [0.25, 'rgba(255,205,110,.6)'], [1, 'rgba(255,140,40,0)']]);
const flood = round([[0, 'rgba(255,251,230,1)'], [0.35, 'rgba(255,251,230,1)'], [1, 'rgba(255,205,110,0)']]);
const halo = round([[0, 'rgba(255,214,140,1)'], [0.12, 'rgba(255,214,140,1)'], [1, 'rgba(255,170,80,0)']]);
const ember = round([[0, 'rgba(255,170,80,1)'], [1 / 3, 'rgba(255,170,80,1)'], [1, 'rgba(255,120,40,0)']]);
const streak = (w: number, h: number): (() => Texture) => drawn(w, h, (g) => {
  const fade = g.createLinearGradient(0, 0, w > 1 ? w : 0, h > 1 ? h : 0);
  for (const [at, colour] of [[0, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']] as const) fade.addColorStop(at, colour);
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
});
const [across, down] = [streak(256, 1), streak(1, 256)];

/** Gold light with a long flat streak. */
class Flare extends Container {
  readonly #glow = this.addChild(new Sprite({ texture: spark(), anchor: 0.5, blendMode: 'add' }));
  readonly #streaks = ([[across, 0xffeebe], [across, 0xffbe5f], [down, 0xffdc96]] as const).map(([texture, tint]) => this.addChild(new Sprite({ texture: texture(), tint, anchor: 0.5, blendMode: 'add' })));

  show(x: number, y: number, radius: number, long: number, alpha: number): void {
    this.visible = alpha > 0;
    this.position.set(x, y);
    this.#glow.setSize(radius * 2, radius * 2);
    ([[long * 2, 3], [long * 1.2, 8], [6, long * 0.64]] as const).forEach(([w, h], i) => this.#streaks[i]!.setSize(w, h));
    for (const s of [this.#glow, ...this.#streaks]) s.alpha = Math.min(1, alpha);
  }
}

/** The storm, the clock and the rain that falls upwards, in place of the table's background. */
class Storm {
  readonly root = new Container({ visible: false, eventMode: 'none' });
  readonly #all = this.root.addChild(new Container());
  readonly #sky = this.#all.addChild(new Sprite({ anchor: 0.5 }));
  readonly #middle = this.#all.addChild(new Container());
  readonly #ember = this.#middle.addChild(new Sprite({ texture: ember(), anchor: 0.5, alpha: 0.34 }));
  readonly #rain = Array.from({ length: 90 }, (_, i) => this.#middle.addChild(new Sprite({ texture: Texture.WHITE, tint: i % 4 ? 0x78a0eb : 0xbed7ff, alpha: i % 4 ? 0.3 : 0.5 })));
  readonly #dusk = this.#middle.addChild(new Sprite({ texture: Texture.WHITE, tint: 0x040612, alpha: 0.2, anchor: 0.5 }));
  readonly #clock = new Clock();
  readonly #face = this.#middle.addChild(new Sprite({ texture: this.#clock.texture, anchor: 0.5 }));
  readonly #flare = this.#middle.addChild(new Flare());
  readonly #wave = this.#middle.addChild(new Graphics({ blendMode: 'add' }));
  readonly #sparks = Array.from({ length: 46 }, (_, i) => this.#middle.addChild(new Sprite({ texture: Texture.WHITE, tint: i % 3 ? 0xffcd6e : 0xfff0c8 })));
  /** Where the table can be seen again. */
  readonly #hole = this.root.addChild(new Graphics());
  readonly #rings = this.root.addChild(new Graphics());
  #opened = false;
  #sheet: CanvasImageSource | null = null;
  /** Half of what can be seen, in pixels of the owner's table. And how many pixels of the screen one of the clock takes. */
  #half = { x: TABLE.w / 2, y: TABLE.h / 2 };
  #size = 1;

  dress(art: NonNullable<Awaited<ReturnType<typeof CLOCK.load>>>): void {
    this.#sheet = art.face[0]!.source.resource as CanvasImageSource;
    this.#sky.texture = art.sky[0]!;
  }

  place({ w, h }: Bounds, pixel: number): void {
    const size = Math.min(w / TABLE.w, h / TABLE.h);
    this.#half = { x: w / 2 / size, y: h / 2 / size };
    for (const c of [this.#sky, this.#middle, this.#hole, this.#rings]) c.position.set(w / 2, h / 2);
    for (const c of [this.#middle, this.#hole, this.#rings]) c.scale.set(size);
    const { w: wide, h: high } = CLOCK.pictures.sky[0]!;
    this.#sky.scale.set(Math.max((w + 2 * MARGIN) / wide, (h + 2 * MARGIN) / high));
    // Every pixel of the clock is as large as the next one, when that makes hardly a difference to its size.
    const exact = (TABLE.clock / FACE) * size * pixel;
    const even = Math.max(1, Math.round(exact));
    this.#size = (Math.abs(even / exact - 1) < 0.12 ? even : exact) / size / pixel;
    this.#ember.setSize(1800, 1800);
    this.#dusk.setSize(this.#half.x * 2 + 200, this.#half.y * 2 + 200);
  }

  /** `since`: for how long it has been there. `stops`: when the clock does, and `hit`: how long ago that was. `open`: from 0 to 1. All in milliseconds. */
  show(since: number, stops: number, hit: number | null, open: number, still: boolean): void {
    this.root.visible = this.#sheet !== null && open < 1;
    if (!this.root.visible) return;
    this.root.alpha = still ? part(since, 0, T.ticks) : 1;
    const at = turned(since, T.ticks, stops);
    const speed = hit !== null ? 0 : ((at - turned(since - 16, T.ticks, stops)) / 16) * 1000;
    this.#clock.paint(this.#sheet!, at, speed);
    this.#face.scale.set(this.#size * (1 + 0.05 * (1 - slow(since / 500))));
    const { x: hx, y: hy } = this.#half;
    const run = since * 0.35 + Math.abs(at) * 520;
    const long = 2 * hy + 122;
    this.#rain.forEach((drop, i) => {
      drop.visible = !still;
      drop.position.set(Math.round((random(i) * 2 - 1) * hx / 4) * 4, hy + 31 - ((run * (0.7 + random(i + 300) * 0.9) + random(i + 600) * long) % long));
      drop.setSize(3, 12 + Math.round(random(i + 900) * 5) * 6);
    });
    const struck = hit === null ? 0 : 1 - part(hit, 0, 520);
    const beat = 0.35 + 0.5 * Math.min(1, Math.abs(speed) / 3) + struck * 0.9;
    this.#flare.show(0, 0, 70 + 150 * beat, 420 + 900 * struck + 180 * beat, 0.55 * Math.min(1, beat));
    this.#wave.clear();
    if (struck > 0) this.#wave.circle(0, 0, 220 + slow(1 - struck) * 760).stroke({ width: 6 + 20 * struck, color: 0xffce78, alpha: struck * struck });
    this.#sparks.forEach((s, i) => {
      const p = (since / (1500 + random(i) * 900) + random(i + 50)) % 1;
      const [r, a, z] = [lerp(1000, 120, p * p * (3 - 2 * p)), random(i + 100) * TAU - p * 2.6, 3 * Math.ceil(1 + random(i + 150) * 1.6)];
      s.visible = !still;
      s.position.set(Math.round((Math.cos(a) * r) / 3) * 3, Math.round((Math.sin(a) * r) / 3) * 3);
      s.setSize(z, z);
      s.alpha = Math.sin(p * Math.PI) * 0.9;
    });
    this.#open(open);
  }

  /** The table comes back from the middle outwards. */
  #open(open: number): void {
    const reach = 1.12 * Math.hypot(this.#half.x, this.#half.y) * open ** 1.5;
    this.#rings.clear();
    this.#hole.clear();
    this.#hole.visible = open > 0;
    if (open > 0 !== this.#opened) this.#all.setMask((this.#opened = open > 0) ? { mask: this.#hole, inverse: true } : { mask: null });
    if (open <= 0) return;
    this.#hole.circle(0, 0, reach).fill(0xffffff);
    const alpha = 1 - open ** 3;
    this.#rings.circle(0, 0, reach).stroke({ width: 16, color: 0xffe2a0, alpha }).circle(0, 0, reach + 26).stroke({ width: 5, color: 0xffb450, alpha });
    for (let i = 0; i < 60; i++) {
      const a = (i * TAU) / 60 - reach * 0.0006;
      const [from, to] = [reach + 34, reach + 34 + (i % 5 ? 20 : 44)];
      this.#rings.moveTo(Math.cos(a) * from, Math.sin(a) * from).lineTo(Math.cos(a) * to, Math.sin(a) * to);
    }
    this.#rings.stroke({ width: 7, color: 0xfff0c8, alpha });
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.#clock.destroy();
  }
}

export class Keeper {
  /** She herself. In here everything is measured in art pixels, and only what is `#hers` in pixels of her pictures. */
  readonly root = new Container({ eventMode: 'none' });
  /** What takes the place of the table's background, and what covers everything there is. */
  readonly #storm = new Storm();
  readonly behind = this.#storm.root;
  readonly over = new Container({ eventMode: 'none' });
  readonly seat: Seat;
  readonly #calm: boolean;
  readonly #hers = this.root.addChild(new Container());
  readonly #shade = this.#hers.addChild(new Graphics());
  readonly #halo = this.#hers.addChild(new Sprite({ texture: halo(), anchor: 0.5, y: -210 }));
  readonly #gale = new Gale();
  readonly #eye = new Flare();
  readonly #motes = Array.from({ length: 26 }, (_, i) => new Sprite({ texture: Texture.WHITE, tint: i % 3 ? 0xffcf6a : 0xfff6d0, visible: false }));
  readonly #light = this.over.addChild(new Container());
  readonly #flood = this.#light.addChild(new Sprite({ texture: flood(), anchor: 0.5 }));
  readonly #burst = this.#light.addChild(new Flare());
  readonly #screen = new Screen(0xfff8e2);
  readonly #white = new Sprite({ texture: Texture.WHITE });
  #bounds: Bounds = { w: 640, h: 360, left: 0, right: 0 };
  #size = 1;

  /** Until she is there, and since she has gone. In seconds. */
  #age: number;
  #left: number | null = null;
  /** Her hair moves by this one, in milliseconds. It never starts again. */
  #time = 0;
  /** Since she began to turn back time. null when she does not. It waits where the cards leave, and where the clock stops, until the table has got that far. In milliseconds. */
  #ms: number | null = null;
  #waits: 'away' | 'stop' | null = null;
  #stops = AWAY;
  /** Since the table comes back. */
  #back: number | null = null;
  /** Her film was not seen to its end. From the clock on it is the music that says when the cards leave, and that can take a moment longer. */
  #cut = false;
  #cues: Cue[] = [];

  /** `delay`: she comes in so many seconds. null for somebody who has just sat down and finds her standing there. */
  constructor(seat: Seat, calm: boolean, delay: number | null) {
    [this.seat, this.#calm, this.#age] = [seat, calm, delay === null ? COMES : -delay];
    for (const [w, y, h] of [[60, 0, 4], [72, 4, 6], [60, 10, 4]] as const) this.#shade.rect(-w, y - 8, w * 2, h);
    this.#shade.fill({ color: 0x06020c, alpha: 0.38 });
    this.#hers.addChild(this.#gale.root, this.#eye, ...this.#motes);
    this.#halo.setSize(660, 660);
    this.over.addChild(this.#screen.root, this.#white);
    this.#hers.visible = false;
    void KEEPER.load().then((art) => {
      if (!art || this.root.destroyed) return;
      this.#gale.dress(art.idle[0]!.source);
      this.#hers.visible = true;
      this.update(0, 1);
    });
    void CLOCK.load().then((art) => art && !this.root.destroyed && this.#storm.dress(art));
  }

  /** `stand`: see `seerSpot`. */
  place(bounds: Bounds, pixel: number, { x, y }: Point): void {
    this.#bounds = bounds;
    this.#size = KEEPER.size(pixel);
    for (const c of [this.#hers, this.#light]) {
      c.position.set(Math.round(x * pixel) / pixel, Math.round(y * pixel) / pixel);
      c.scale.set(this.#size);
    }
    this.#white.position.set(-MARGIN, -MARGIN);
    this.#white.setSize(bounds.w + 2 * MARGIN, bounds.h + 2 * MARGIN);
    this.#storm.place(bounds, pixel);
    this.update(0, 1);
  }

  /**
   * She turns back time. The cards take `flight` milliseconds until the last one is in the deck and the clock stops. Every one of `cues` happens when her clock
   * gets there. Without her film (`filmed`) she begins with the storm.
   */
  turn(flight: number, filmed: boolean, cues: (stops: number) => readonly Cue[]): void {
    [this.#ms, this.#back, this.#left, this.#age] = [0, null, null, Math.max(this.#age, COMES)];
    [this.#waits, this.#stops] = ['away', AWAY + flight];
    this.#cues = [...cues(this.#stops)].sort((a, b) => a.at - b.at);
    this.#cut = false;
    if (!filmed) this.#toClock();
  }

  /** The first card leaves. */
  go(): void {
    if (this.#ms === null || this.#waits !== 'away') return;
    this.#waits = 'stop';
    if (this.#ms < AWAY) this.#jump(AWAY);
  }

  /** The last one is in the deck, and the clock stops. */
  stop(): void {
    if (this.#ms === null) return;
    this.go();
    if (this.#ms < this.#stops) this.#jump(this.#stops);
    this.#waits = null;
  }

  /** The saved hand is there, and so is the table again. */
  finish(): void {
    if (this.#ms === null) return;
    this.stop();
    this.#back = 0;
  }

  /** Nothing that would have happened on the way does. What is due then still does. */
  #jump(to: number): void {
    this.#ms = to;
    this.#cues = this.#cues.filter(({ at }) => at >= to);
    this.update(0, 1);
  }

  /** The table is hidden, and there is something to skip. */
  get covers(): boolean {
    return this.#ms !== null && this.#ms >= FLASHES && this.#ms < SCENE;
  }

  skip(): void {
    if (this.covers) this.#toClock();
  }

  #toClock(): void {
    this.#cut = true;
    this.#jump(SCENE);
  }

  get cut(): boolean {
    return this.#cut;
  }

  /** Behind the hands, or in front of the cards that fly. */
  get level(): 'back' | 'front' {
    return this.#ms === null || (this.#back !== null && this.#back >= BACK.idles) ? 'back' : 'front';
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
    if (this.#ms !== null) {
      this.#ms += dt * 1000;
      if (this.#waits) this.#ms = Math.min(this.#ms, (this.#waits === 'away' ? AWAY : this.#stops) - 1);
      while (this.#cues[0] && this.#cues[0].at <= this.#ms) this.#cues.shift()!.run();
    }
    if (this.#back !== null) this.#back += dt * 1000;
    if (this.#back !== null && this.#back >= BACK.settles) this.#ms = this.#back = null;
    this.root.visible = this.#age > 0;
    this.root.alpha = part(this.#age, 0, COMES) * (1 - part(this.#left ?? 0, 0, LEAVES));
    this.#draw(rate);
  }

  #draw(rate: number): void {
    const [ms, back] = [this.#ms, this.#back];
    const clock = this.#calm ? 0 : this.#time;
    const eased = back === null ? 0 : back / BACK.settles;
    const wind = ms === null || this.#calm ? 0 : back === null ? slow(ms / 500) : 1 - eased * eased * (3 - 2 * eased);
    const pose: Pose = ms === null || (back !== null && back >= BACK.idles) ? 'idle' : ms < GLOWS ? 'gasp' : ms < SCENE ? 'glow' : back === null || back < BACK.lowers ? 'pray' : 'lower';
    this.#gale.show(pose, clock, wind);
    const open = back === null ? 0 : back / BACK.open;
    this.#halo.visible = ms !== null && ms >= SCENE && open < 1;
    this.#halo.alpha = 0.5 * (1 - open);
    if (ms !== null && ms >= SCENE) this.#storm.show(ms - SCENE, this.#stops - SCENE, ms >= this.#stops && this.#waits === null ? ms - this.#stops : null, open, this.#calm);
    else this.behind.visible = false;
    this.#lights(ms !== null && ms < FILM ? ms : null, clock, wind);
    this.#covers(ms, rate);
  }

  /** Her eye lights up, and gold gathers around it. */
  #lights(ms: number | null, clock: number, wind: number): void {
    this.#eye.visible = ms !== null;
    for (const mote of this.#motes) mote.visible = ms !== null;
    if (ms === null) return;
    const [x, y] = EYE[ms < GLOWS ? 'gasp' : 'glow'];
    const [up, grown] = [lift(clock, wind), part(ms, 0, 100)];
    const pop = ms >= GLOWS ? (1 - part(ms, GLOWS, GLOWS + 160)) ** 2 : 0;
    this.#eye.show(x, y + up, 46 + 50 * grown + 110 * pop, 80 + 230 * grown + 420 * pop, 0.13 + 0.07 * grown + 0.4 * pop);
    this.#motes.forEach((mote, i) => {
      const q = (ms / (420 + random(i) * 260) + random(i + 20)) % 1;
      const [a, r, z] = [random(i + 40) * TAU + q * 1.4, lerp(210, 8, q * q), 3 * Math.ceil(2.4 * (1 - q))];
      mote.alpha = Math.sin(q * Math.PI) * part(ms, 0, 150);
      mote.position.set(x + Math.cos(a) * r, y + up + Math.sin(a) * r);
      mote.setSize(z, z);
    });
  }

  /** The light from her eye, her film, and the white after it. */
  #covers(ms: number | null, rate: number): void {
    const flash = ms !== null && ms >= FLASHES && ms < FILM;
    this.#light.visible = flash;
    if (flash) {
      const q = (ms - FLASHES) / T.flash;
      const [x, y] = EYE.glow;
      // A wider screen than the owner's needs more of it.
      const r = (60 + 2300 * q * q) * Math.max(1, this.#bounds.w / this.#size / TABLE.w);
      this.#flood.position.set(x, y);
      this.#flood.setSize(r * 2, r * 2);
      this.#flood.alpha = 0.35 + 0.65 * q;
      this.#burst.show(x, y, 200, 900 + 2200 * q, 1);
    }
    const filmed = ms !== null && ms >= FILM && ms < SCENE;
    if (filmed) {
      MEMORY.roll((ms - FILM) / 1000, rate);
      this.#screen.show(MEMORY, this.#bounds, 1);
    } else {
      MEMORY.stop();
      this.#screen.root.visible = false;
    }
    const [tint, alpha] = filmed ? [0xfff8e2, (1 - part(ms, FILM, FILM + 220)) ** 2] : ms !== null && ms >= SCENE && !this.#calm ? [0xfcfdff, (1 - part(ms, SCENE, SCENE + CLEAR)) ** 2] : [0, 0];
    this.#white.visible = alpha > 0;
    this.#white.tint = tint;
    this.#white.alpha = alpha;
  }

  destroy(): void {
    MEMORY.stop();
    this.#storm.destroy();
    this.over.destroy({ children: true });
    this.root.destroy({ children: true });
  }
}
