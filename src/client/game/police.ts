/**
 * Tố Giác's girl. While her player may cancel somebody's skill she has that one's portrait: she throws her handcuffs at it and pulls it over. If the
 * skill is cancelled she beats it to pieces, and what is left flies back to its seat. If not, it goes back in one piece.
 * She sees to herself and says when the seat is empty. The table does the rest, see `Stage`.
 *
 * The pictures, their paths, their times and the order of the layers are those of the owner's `police.js`, and so is `e`, its clock: it stops while she
 * waits for the answer. Everything is measured in pixels of her pictures, from the point she stands on. She is as tall as the other girls and so a
 * little smaller than in it, but the portraits are not. So a portrait shrinks on its way to her until it is as large next to her as it was there.
 */
import { CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Seat } from '../../engine/index.ts';
import { EFFECTS, leadOf } from '../../protocol/pacing.ts';
import { drawn, ember, OFFICER, puff, Reel, STRIKE, type Pair, type Picture, type Way } from './art/figure.ts';
import { bits, chance, dent } from './art/wreck.ts';
import type { Point } from './fx.ts';
import type { Bounds } from './layout.ts';
import { ASKEW, FRAME, SHOT, type Pieces } from './seatView.ts';
import { clamp, lerp } from './spring.ts';

const { cuff, arrest, acquit } = EFFECTS;
/** On her clock: when she throws, the cuffs snap shut, she pulls, has it, and is done with that. */
const THROWS = cuff.windup;
const CLAMPS = THROWS + cuff.cast;
const YANKS = CLAMPS + cuff.clamp;
const GOT = YANKS + cuff.yank;
const HOLDS = GOT + cuff.got;
/** And then: she raises her arm, hits, leaps, slams it down, stands in the fire, and it flies back and lands. */
const RAISES = HOLDS + arrest.charge;
const HITS = RAISES + arrest.raise + arrest.swing;
const LEAPS = HITS + arrest.tiger;
const SLAMS = LEAPS + arrest.leap;
const ERUPTS = SLAMS + arrest.slam;
const RETURNS = ERUPTS + arrest.pillar;
const LANDS = RETURNS + arrest.back;
const OVER = LANDS + arrest.settle;

/** She begins this much later, so that the blow falls on the beat. */
const LEAD = leadOf({ t: 'skillCancelled', seat: 0, skill: 'batBai', by: 0 });
const struck = (at: number): number => (LEAD + at - HOLDS) / 1000;

/** In seconds, from the beginning of `seatCuffed` and of `skillCancelled`. */
export const CUFFS = { throws: (cuff.arrive + THROWS) / 1000, clamps: (cuff.arrive + CLAMPS) / 1000, yanks: (cuff.arrive + YANKS) / 1000, holds: (cuff.arrive + HOLDS) / 1000 } as const;
export const ARREST = { hits: struck(HITS), slams: struck(ERUPTS - arrest.slam / 2), erupts: struck(ERUPTS), returns: struck(RETURNS), lands: struck(LANDS), over: struck(OVER) } as const;
/** Without any fighting, she and the portrait are gone after this. */
const CALM = 0.3;

/** The first pictures of `strike` are `hold`, `arm_up` and `swing_down`. When each of them comes up. */
const { grab, strike } = { grab: OFFICER.pictures.grab, strike: STRIKE.pictures.strike };
const starts = (pictures: readonly Picture[], from: number): number[] => pictures.map((_, i) => pictures.slice(0, i).reduce((sum, { ms }) => sum + ms, from));
const GRAB = starts(grab, 0);
const STRIKES = starts(strike, RAISES);
const DONE = STRIKES.at(-1)! + strike.at(-1)!.ms;
const [ARM_UP, SPIRAL, SMOKE, STAND, SETTLE] = [STRIKES[1]!, STRIKES[10]!, STRIKES[17]!, STRIKES[19]!, STRIKES[20]!];

/** From her feet to a point of a picture. */
const p = (x: number, y: number): Pair => [x - 366.5, y - 703];
const CORNER = p(0, 0);
/** Where a portrait hangs before her, the flame in her hand, and her fist while she throws and while she pulls. */
const NEAR = p(592, 500);
const PALM = p(251, 470);
const FISTS: Readonly<Record<number, Pair>> = { 2: p(513, 468), 3: p(511, 468), 4: p(511, 468), 5: p(460, 483) };
/** The way up in the claws of the tiger. */
const RISE = [p(612, 560), p(668, 400), p(625, 285), p(545, 210), p(485, 165)] as const;
/** How wide a whole picture of a portrait is next to her, in her pixels. */
const WIDE = 254;
const TALL = (WIDE * SHOT.h) / SHOT.w;
/** The portrait turns twice on its way up, and twice on its way back. */
const TWICE = Math.PI * 4;

/** Her breath, in pictures of 40 ms, and how large her flame is while she waits and before she strikes. */
const BREATH = 28;
const GROWS = 18;
const LOOP = BREATH * 40;
const [SMALL, LARGE] = [0.72, 1.45];

/** How she comes and goes, in seconds. */
const COMES = 0.1;
const LEAVES = 0.3;

const part = (at: number, from: number, to: number): number => clamp((at - from) / (to - from), 0, 1);
const slow = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;
const bob = (t: number): number => 4 * (1 - Math.abs(2 * (t % 1) - 1));

const glow = drawn(240, 240, (g) => {
  const light = g.createRadialGradient(120, 120, 6, 120, 120, 120);
  light.addColorStop(0, 'rgba(40,140,255,.4)');
  light.addColorStop(1, 'rgba(20,110,255,0)');
  g.fillStyle = light;
  g.fillRect(0, 0, 240, 240);
});
/** The two links that a chain is made of, twice as large as they are shown. */
const LINKS = [
  drawn(32, 14, (g) => {
    g.fillStyle = '#23233a';
    g.fillRect(0, 0, 32, 14);
    g.fillStyle = '#8d95a8';
    g.fillRect(4, 4, 24, 6);
  }),
  drawn(36, 24, (g) => {
    for (const [colour, x, y, w, h] of [['#23233a', 0, 0, 36, 24], ['#b4bccb', 4, 4, 28, 16], ['#e4e9f2', 4, 4, 28, 4], ['#23233a', 10, 9, 16, 6]] as const) {
      g.fillStyle = colour;
      g.fillRect(x, y, w, h);
    }
  }),
] as const;

/** The closed cuff, and the point by which it is held. */
const RING = { w: 117, h: 123, at: 64 } as const;
/** The half of it that passes in front of a portrait: the lower part of the ring, its plate, and the lock. */
function frontOf({ source, frame }: Texture, { left, top, w, h }: Picture): Sprite[] {
  const cut = (x: number, y: number, right: number, bottom: number): Sprite => {
    const texture = new Texture({ source, frame: new Rectangle(frame.x + x, frame.y + y, right - x, bottom - y) });
    return new Sprite({ texture, x: left + x - RING.at, y: top + y - RING.h / 2 });
  };
  const middle = Math.round(RING.h / 2) - top;
  const lock = [[36, -9, 20, 18], [33, -5, 26, 10]].map(([x, y, wide, high]) => {
    const s = new Sprite({ texture: Texture.WHITE, tint: 0x0b0810, x: x!, y: y! });
    s.setSize(wide!, high!);
    return s;
  });
  return [cut(0, middle, w, h), cut(0, 0, Math.round(RING.at * 0.55) - left, middle), ...lock];
}

/** From back to front. She stands behind the portrait only while a tiger carries it up. */
const LAYERS = [
  'shade', 'ring', 'behind', 'back', 'hair', 'glow', 'flame', 'charge', 'body', 'falling', 'frame', 'front', 'carried', 'spiral', 'sparks', 'bits', 'chain', 'cuff', 'lines', 'trail', 'embers', 'smoke',
  'returning', 'heat',
] as const;
type Layer = (typeof LAYERS)[number];
const Z = Object.fromEntries(LAYERS.map((layer, i) => [layer, i])) as Record<Layer, number>;

type Deed = 'comes' | 'holds' | 'fights' | 'frees' | 'leaves';
/** Where a portrait is, how it is turned, how large and how visible, and what is left of it. */
interface Pose { x: number; y: number; turn: number; size: number; alpha: number; state: 'whole' | 'dented' | 'cracked' | 'burnt' }

export class Police {
  readonly root = new Container({ eventMode: 'none', sortableChildren: true });
  /** A faint light over everything while the fire is at its brightest. */
  readonly flash = new Sprite({ texture: Texture.WHITE, tint: 0xd6ecff, alpha: 0, eventMode: 'none' });
  /** Whose portrait she is after. */
  readonly seat: Seat;
  readonly #calm: boolean;
  readonly #shade = new Container({ zIndex: Z.shade, visible: false });
  readonly #hair = this.#layer(Z.hair);
  readonly #body = this.#layer(Z.body);
  readonly #frame = this.#layer(Z.frame);
  readonly #glow = this.#layer(Z.glow, glow());
  readonly #flame = this.#reel(OFFICER.pictures.flame, [72, 213], Z.flame);
  readonly #open = this.#reel(OFFICER.pictures.open, [80, 94.5], Z.cuff);
  readonly #ring = this.#reel(OFFICER.pictures.closed, [RING.at, RING.h / 2], Z.ring);
  readonly #lock = this.root.addChild(new Container({ zIndex: Z.cuff, visible: false }));
  readonly #burst = this.#reel(OFFICER.pictures.sparks, [100, 141], Z.sparks);
  readonly #curl = this.#reel(STRIKE.pictures.curl, [0, 0], Z.back);
  readonly #spiral = this.#reel(STRIKE.pictures.spiral, [0, 0], Z.spiral);
  readonly #portrait = this.#layer(Z.behind);
  /** The cracks in it, still hot. */
  readonly #heat = this.#layer(Z.heat);
  readonly #ghosts = this.#layers(5, Z.trail);
  readonly #lines = this.#layers(5, Z.lines, Texture.WHITE);
  readonly #embers = this.#layers(11, Z.embers, ember());
  readonly #puffs = this.#layers(12, Z.smoke, puff());
  readonly #links: Sprite[] = [];
  #linked = 0;
  #bits: Sprite[] = [];
  #scraps: Sprite[] = [];
  #art: { officer: Awaited<ReturnType<typeof OFFICER.load>>; strike: Awaited<ReturnType<typeof STRIKE.load>> } = { officer: null, strike: null };
  #looks: Record<Pose['state'], Texture> | null = null;
  readonly #made: Texture[] = [];
  #deed: Deed;
  #age = 0;
  /** Never starts again, so neither her breath nor her flame ever jumps. */
  #time = 0;
  #pixel = 1;
  #stand: Point & { way: Way } = { x: 0, y: 0, way: 1 };
  #home: Pair = [0, 0];
  /** The size of a portrait in its seat, compared with the one next to her. */
  #full = 1;

  /** `waiting`: for somebody who comes to the table while she has it already. */
  constructor(seat: Seat, calm: boolean, waiting: boolean) {
    this.seat = seat;
    this.#calm = calm;
    [this.#deed, this.#age] = waiting ? ['holds', 60] : ['comes', 0];
    for (const [w, h] of [[250, 8], [210, 16], [120, 24]] as const) {
      const s = this.#shade.addChild(new Sprite({ texture: Texture.WHITE, tint: 0x0c0410, alpha: 0.5, anchor: 0.5 }));
      s.setSize(w, h);
    }
    this.root.addChild(this.#shade);
    this.#glow.anchor.set(0.5);
    for (const s of [...this.#lines, ...this.#embers, ...this.#puffs]) s.anchor.set(0.5);
    for (const s of this.#lines) [s.tint, s.anchor.x] = [0xd6e8ff, 0];
    void OFFICER.load().then((art) => {
      if (!art || this.root.destroyed) return;
      this.#art.officer = art;
      for (const [reel, pose] of [[this.#flame, 'flame'], [this.#open, 'open'], [this.#ring, 'closed'], [this.#burst, 'sparks']] as const) reel.dress(art[pose]);
      this.#lock.addChild(...frontOf(art.closed[0]!, OFFICER.pictures.closed[0]!));
    });
    void STRIKE.load().then((art) => {
      if (!art || this.root.destroyed) return;
      this.#art.strike = art;
      this.#curl.dress(art.curl);
      this.#spiral.dress(art.spiral);
    });
  }

  #layer(zIndex: number, texture = Texture.EMPTY): Sprite {
    return this.root.addChild(new Sprite({ texture, zIndex, visible: false }));
  }

  #layers(count: number, zIndex: number, texture = Texture.EMPTY): Sprite[] {
    return Array.from({ length: count }, () => this.#layer(zIndex, texture));
  }

  #reel(pictures: readonly Picture[], pin: Pair, zIndex: number): Reel {
    const reel = new Reel(pictures, pin);
    this.root.addChild(reel.sprite).zIndex = zIndex;
    return reel;
  }

  #own(texture: Texture): Texture {
    this.#made.push(texture);
    return texture;
  }

  /** `stand`: see `cuffSpot`. `home` is the middle of the frame in the seat. */
  place(bounds: Bounds, pixel: number, stand: Point & { way: Way }, home: Point): void {
    this.#pixel = pixel;
    this.#stand = stand;
    const size = OFFICER.size(pixel);
    this.#home = [((home.x - stand.x) / size) * stand.way, (home.y - stand.y) / size];
    this.#full = SHOT.w / size / WIDE;
    this.root.position.set(Math.round(stand.x * pixel) / pixel, Math.round(stand.y * pixel) / pixel);
    this.root.scale.set(size * stand.way, size);
    this.flash.setSize(bounds.w + 60, bounds.h + 60);
    this.flash.position.set(-30, -30);
    this.update(0);
  }

  /** What the portrait looks like, and what will become of it. Once she stands where she belongs. */
  take({ whole, signs, box, cracked, burnt, glow: heat }: Pieces): void {
    const texture = (resource: HTMLCanvasElement): Texture => this.#own(new Texture({ source: new CanvasSource({ resource, scaleMode: 'linear' }) }));
    const [x, y] = this.#edge(FISTS[3]!, this.#pose(0));
    const [w, h] = this.#extent(this.#full);
    const grip: Pair = [((x - this.#home[0]) * this.#stand.way * 0.425) / w, ((y - this.#home[1]) * 0.425) / h];
    this.#looks = { whole: texture(whole), dented: texture(dent(whole, signs, box, grip)), cracked: texture(cracked), burnt: texture(burnt) };
    this.#heat.texture = texture(heat);
    const cut = (of: HTMLCanvasElement, count: number, seed: number): Sprite[] => {
      const { canvas, size } = bits(of, count, seed);
      const { source } = texture(canvas);
      return Array.from({ length: count }, (_, i) => {
        const s = this.#layer(Z.bits, this.#own(new Texture({ source, frame: new Rectangle(i * size, 0, size, size) })));
        s.anchor.set(0.5);
        return s;
      });
    };
    this.#bits = cut(whole, 14, 3);
    this.#scraps = cut(burnt, 8, 60);
    this.update(0);
  }

  /** The seat is empty. */
  get away(): boolean {
    const ms = this.#age * 1000;
    if (this.#deed === 'comes') return ms >= cuff.arrive + CLAMPS;
    if (this.#deed === 'fights') return this.#age < (this.#calm ? CALM : ARREST.lands);
    if (this.#deed === 'frees') return ms < acquit.back;
    return this.#deed === 'holds';
  }

  /** She has the portrait, or is about to, and nobody has decided yet. */
  get waits(): boolean {
    return this.#deed === 'comes' || this.#deed === 'holds';
  }

  get gone(): boolean {
    return this.#deed === 'leaves' && this.#age >= LEAVES;
  }

  #begin(deed: Deed): void {
    [this.#deed, this.#age] = [deed, 0];
    this.update(0);
  }

  arrest(): void {
    this.#waited = this.#deed === 'holds' ? this.#age * 1000 - LEAD : 0;
    this.#begin('fights');
  }

  free(): void {
    this.#begin('frees');
  }

  /** The table goes on, whether she is done or not. */
  leave(): void {
    if (this.#deed !== 'leaves') this.#begin('leaves');
  }

  update(dt: number): void {
    this.#age += dt;
    this.#time += dt;
    const ms = this.#age * 1000;
    if (this.#deed === 'comes' && ms >= cuff.arrive + HOLDS) [this.#deed, this.#age] = ['holds', (ms - cuff.arrive - HOLDS) / 1000];
    if (this.#deed === 'fights' && this.#age >= (this.#calm ? CALM : ARREST.over)) [this.#deed, this.#age] = ['leaves', LEAVES]; // the dust has settled, and she is gone already
    if (this.#deed === 'frees' && ms >= acquit.back + acquit.leave) [this.#deed, this.#age] = ['leaves', 0];
    for (const child of this.root.children) child.visible = false;
    this.#linked = 0;
    this.flash.alpha = 0;
    const [deed, age] = [this.#deed, this.#age * 1000];
    this.#fade(1);
    this.root.alpha = deed === 'comes' ? part(this.#age, 0, COMES) : deed === 'leaves' ? 1 - part(this.#age, 0, LEAVES) : 1;
    if (this.#calm) return this.#stay(deed, age);
    if (deed === 'comes') this.#catch(age - cuff.arrive);
    else if (deed === 'holds') {
      this.#idle(SMALL * lerp(0.76, 1, slow(age / 300)));
      this.#show(this.#pose(HOLDS + age), Z.behind);
    } else if (deed === 'fights') this.#fight(HOLDS + age - LEAD);
    else if (deed === 'frees') this.#release(age);
    else this.#idle(SMALL);
  }

  /** Without any fighting: she is there with the portrait, and then she is not. */
  #stay(deed: Deed, age: number): void {
    this.#breathe(0, 0, 0, SMALL);
    if (deed === 'fights') this.root.alpha = 1 - part(this.#age, 0, CALM);
    if (deed === 'leaves') this.root.alpha = 0;
    if (this.away) this.#show({ ...this.#pose(HOLDS), x: NEAR[0], y: NEAR[1], turn: 0 }, Z.behind);
  }

  // ------------------------------------------------------------- the portrait

  /** Half of what the frame takes up at this size, without what hangs over its edges. */
  #extent(size: number): Pair {
    return [(WIDE * size * FRAME.w) / SHOT.w / 2, (TALL * size * FRAME.h) / SHOT.h / 2];
  }

  /** Where a line from `from` to the middle of the portrait crosses its frame, and the direction of that line. */
  #edge([hx, hy]: Pair, { x, y, size }: Pose): readonly [x: number, y: number, angle: number] {
    const [dx, dy] = [x - hx, y - hy];
    const far = Math.hypot(dx, dy) || 1;
    const [w, h] = this.#extent(size);
    const reach = Math.min(w / Math.max(1e-6, Math.abs(dx) / far), h / Math.max(1e-6, Math.abs(dy) / far)) - 10;
    return [x - (dx / far) * reach, y - (dy / far) * reach, Math.atan2(dy, dx)];
  }

  /** Where it is at this moment. It is not to be seen while the pillar burns. */
  #pose(e: number): Pose {
    const [x, y] = this.#home;
    const pose: Pose = { x, y, turn: 0, size: this.#full, alpha: 1, state: 'whole' };
    if (e < CLAMPS) return pose;
    pose.state = 'dented';
    if (e < YANKS) {
      const u = part(e, CLAMPS, YANKS);
      return { ...pose, turn: 0.1 * Math.sin(u * 9) * (1 - u) };
    }
    if (e < GOT) {
      const u = part(e, YANKS, GOT);
      const v = u * u * (1.6 - 0.6 * u);
      return { ...pose, x: lerp(x, NEAR[0], v), y: lerp(y, NEAR[1], v), size: lerp(this.#full, 1, v), turn: -0.3 * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.7 };
    }
    pose.size = 1;
    if (this.#deed !== 'fights' || e < HITS) {
      // However long she has to wait, it sways, and slower than it did in the owner's film, where she has no time to wait.
      const u = e - GOT + (this.#deed === 'fights' ? this.#waited : 0);
      return { ...pose, x: NEAR[0] + 10 * Math.sin(u / 60) * Math.exp(-u / 200), y: NEAR[1] + 5 * Math.sin(u / 260), turn: 0.13 * Math.sin(u / 70) * Math.exp(-u / 420) };
    }
    pose.state = 'cracked';
    if (e < LEAPS) {
      const v = 1 - (1 - part(e, HITS, LEAPS)) ** 2.6;
      const n = Math.min(3, Math.floor(v * 4));
      const [a, b] = [RISE[n]!, RISE[n + 1]!];
      return { ...pose, x: lerp(a[0], b[0], v * 4 - n), y: lerp(a[1], b[1], v * 4 - n), turn: v * TWICE };
    }
    const [up, down] = [RISE[4], p(490, 600)];
    if (e < SPIRAL) {
      const u = part(e, LEAPS, LEAPS + 98);
      return { ...pose, x: lerp(up[0], down[0], u), y: lerp(up[1], down[1], u * u) };
    }
    if (e < RETURNS) {
      const u = part(e, SPIRAL, SPIRAL + 140);
      return { ...pose, x: down[0] - 100 * u, y: down[1] - 60 * u, alpha: 1 - u * u };
    }
    const u = part(e, RETURNS, LANDS);
    const v = u < 0.3 ? (u * u) / 0.3 : 1 - (1 - u) ** 2 / 0.7;
    const [fromX, fromY] = p(385, 430);
    return {
      x: lerp(fromX, x, v), y: lerp(fromY, y, v), alpha: 1, state: 'burnt',
      size: lerp(0.7, this.#full, clamp(u * 2, 0, 1)) * (1 + 0.1 * Math.sin(Math.PI * u)), turn: ASKEW - (1 - v) * TWICE,
    };
  }
  /** For how long it had been swaying next to her when she began, so that it does not jump. */
  #waited = 0;

  /** Never the wrong way round, also when she looks to the left. */
  #show({ x, y, turn, size, alpha, state }: Pose, zIndex: number, sprite = this.#portrait, fade = 1): void {
    const texture = sprite === this.#heat ? sprite.texture : this.#looks?.[state];
    if (!texture || alpha * fade <= 0) return;
    const { way } = this.#stand;
    sprite.visible = true;
    sprite.zIndex = zIndex;
    sprite.texture = texture;
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    sprite.scale.set((way * size * WIDE) / texture.width, (size * WIDE) / texture.width);
    sprite.rotation = state === 'burnt' ? way * turn : turn; // it hangs in its seat the same way, wherever that is
    sprite.alpha = alpha * fade;
  }

  // ---------------------------------------------------------------- herself

  #put(sprite: Sprite, texture: Texture | undefined, { left, top }: Picture): void {
    if (!texture) return;
    sprite.visible = true;
    sprite.texture = texture;
    sprite.position.set(left, top);
  }

  #burn([x, y]: Pair, size: number): void {
    if (!this.#art.officer) return;
    this.#glow.visible = true;
    this.#glow.position.set(x, y - 55 * size);
    this.#glow.scale.set(size);
    this.#flame.put([x, y], (this.#time * 1000) / 35, size);
  }

  /** All there is of her, but nothing of what flies about. */
  #fade(alpha: number): void {
    for (const s of [this.#shade, this.#hair, this.#body, this.#frame, this.#glow, this.#flame.sprite]) s.alpha = alpha;
  }

  /** Her two layers, with the flame between them. */
  #breathe(hair: number, body: number, down: number, flame: number): void {
    const { officer } = this.#art;
    this.#shade.visible = officer !== null;
    this.#put(this.#hair, officer?.hair[hair], OFFICER.pictures.hair[hair]!);
    this.#put(this.#body, officer?.body[body], OFFICER.pictures.body[body]!);
    this.#burn([PALM[0], PALM[1] + down], flame);
  }

  #idle(flame: number): void {
    const clock = this.#time * 1000;
    const picture = Math.floor((clock % LOOP) / 40);
    const blinks = Math.floor(clock / LOOP) % 3 === 1 && picture >= 6 && picture < 10;
    this.#breathe(picture, blinks ? BREATH + GROWS + picture - 6 : picture, bob(picture / BREATH), flame);
  }

  #act(e: number): void {
    const early = e < RAISES;
    const [times, pictures] = early ? [GRAB, grab] : [STRIKES, strike];
    const i = times.findLastIndex((at) => e >= at);
    this.#put(this.#frame, early ? this.#art.officer?.grab[i] : this.#art.strike?.strike[i], pictures[i]!);
  }

  // ------------------------------------------------------- chains and sparks

  #chain([x0, y0]: Pair, [x1, y1]: Pair, sag: number): void {
    const count = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 11));
    let [px, py] = [x0, y0];
    for (let i = 1; i <= count; i++) {
      const u = i / count;
      const [x, y] = [lerp(x0, x1, u), lerp(y0, y1, u) + sag * 4 * u * (1 - u)];
      const link = (this.#links[this.#linked++] ??= this.#layer(Z.chain));
      link.visible = true;
      link.texture = LINKS[(i % 2) as 0 | 1]();
      link.anchor.set(0.5);
      link.scale.set(0.5);
      link.position.set((x + px) / 2, (y + py) / 2);
      link.rotation = Math.atan2(y - py, x - px);
      [px, py] = [x, y];
    }
  }

  #dot(sprite: Container, x: number, y: number, size: number, alpha: number): void {
    sprite.visible = alpha > 0;
    sprite.position.set(x, y);
    sprite.scale.set(size);
    sprite.alpha = clamp(alpha, 0, 1);
  }

  /** Lines of speed next to something that flies in this direction. */
  #streak(at: Pair, angle: number, alpha: number, line: (i: number) => readonly [x: number, y: number, w: number]): void {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    this.#lines.forEach((sprite, i) => {
      const [x, y, w] = line(i);
      sprite.visible = w > 0;
      sprite.alpha = alpha;
      sprite.rotation = angle;
      sprite.position.set(at[0] + x * c - y * s, at[1] + x * s + y * c);
      sprite.setSize(Math.max(1, w), 3);
    });
  }

  /** Pieces of the portrait itself. */
  #scatter(pieces: readonly Sprite[], ms: number, [x, y]: Pair, way: number, seed: number): void {
    if (ms < 0 || ms > 420) return;
    const u = ms / 420;
    const out = 1 - (1 - u) ** 2;
    pieces.forEach((s, i) => {
      const angle = way + (chance(seed + i) - 0.5) * 2.6;
      const far = (120 + 260 * chance(seed + i * 3)) * out;
      this.#dot(s, x + Math.cos(angle) * far, y + Math.sin(angle) * far + 170 * u * u, 1, 1 - u * u);
      s.scale.x = this.#stand.way;
      s.rotation = u * 18 * (chance(seed + i) - 0.5);
    });
  }

  // --------------------------------------------------------------- her deeds

  /** Up to the moment in which she has it. */
  #catch(e: number): void {
    if (e < 0) return this.#idle(SMALL);
    this.#shade.visible = this.#art.officer !== null;
    this.#act(e);
    const pose = this.#pose(e);
    if (e >= CLAMPS) this.#show(pose, Z.behind);
    if (e >= THROWS && e < CLAMPS) {
      const [x, y] = e < GRAB[3]! ? FISTS[2]! : FISTS[3]!;
      const [ex, ey, angle] = this.#edge([x, y], pose);
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      if (e < GRAB[3]!) {
        this.#chain([x, y], [x + 34 * c, y + 34 * s], 0);
        return this.#open.put([x + 82 * c, y + 82 * s], 0, 0.6, { angle });
      }
      const f = part(e, GRAB[3]!, CLAMPS);
      const at: Pair = [lerp(x + 90 * c, ex, f), lerp(y + 90 * s, ey, f)];
      const size = lerp(0.6, 1.2, f);
      this.#streak(at, angle, 0.75, (j) => [-150 - (j % 3) * 36, -70 + j * 33, 64 + (j % 2) * 30]);
      this.#chain([x, y], [at[0] - 76 * size * c, at[1] - 76 * size * s], 10 * Math.sin(f * 14) * (1 - f));
      return this.#open.put(at, 0, size, { angle });
    }
    if (e < CLAMPS || e >= GOT) return;
    const pulls = e >= YANKS;
    const f = pulls ? part(e, YANKS, GOT) : part(e, CLAMPS, YANKS);
    const fist = FISTS[pulls ? 5 : 4]!;
    const [x, y, angle] = this.#edge(fist, pose);
    const size = pulls ? 1.15 : lerp(1.45, 1.15, clamp(f * 3, 0, 1));
    this.#ring.put([x, y], 0, size, { angle });
    this.#dot(this.#lock, x, y, size, 1);
    this.#lock.rotation = angle;
    this.#chain(fist, [x - 60 * size * Math.cos(angle), y - 60 * size * Math.sin(angle)], pulls ? 0 : 26 * Math.sin(Math.PI * f));
    if (!pulls) return this.#burst.put([x, y], 0, 0.8 + 0.5 * f, { alpha: 1 - f * f });
    const [w] = this.#extent(pose.size);
    this.#streak([pose.x, pose.y], Math.atan2(this.#home[1] - NEAR[1], this.#home[0] - NEAR[0]), 0.6, (j) => [w + 14 + (j % 2) * 24, -90 + j * 45, 60 + 110 * f - (j % 3) * 18]);
  }

  #fight(e: number): void {
    if (e < RAISES) {
      const f = part(e, HOLDS, RAISES);
      const picture = BREATH + Math.min(GROWS - 1, Math.floor(f * GROWS));
      const flame = lerp(SMALL, LARGE, slow(f * 1.05));
      this.#breathe(picture, picture, 6 * slow(f * 1.4), flame);
      this.#show(this.#pose(e), Z.behind);
      if (f <= 0 || f >= 0.92) return;
      for (let j = 0; j < 10; j++) {
        const v = (e - HOLDS) / 300 + j / 10;
        const [u, angle] = [v % 1, j * 2.4 + Math.floor(v) * 1.3];
        const far = lerp(135, 18, u * u);
        this.#embers[j]!.zIndex = Z.charge;
        this.#dot(this.#embers[j]!, PALM[0] + Math.cos(angle) * far, PALM[1] - 60 * flame + Math.sin(angle) * far, (j % 2 ? 4 : 2.5) / 5, Math.min(1, u * 2.5) * clamp(f * 6, 0, 1));
      }
      return;
    }
    if (e < DONE) {
      if (e < SPIRAL || e >= SMOKE) this.#shade.visible = this.#art.strike !== null;
      if (e < ARM_UP) this.#burn(p(252, 462), LARGE);
      if (e >= STAND) {
        const picture = BREATH - (e < SETTLE ? 4 : 2);
        this.#breathe(picture, picture, bob(picture / BREATH), e < SETTLE ? 0.35 : 0.48);
      }
      this.#act(e);
    } else this.#idle(lerp(0.55, SMALL, slow((e - DONE) / 300)));

    const swirl = (reel: Reel, from: number, to: number): void => {
      if (e >= from && e < to) reel.put(CORNER, part(e, from, to) * 12, 2);
    };
    this.#curl.sprite.zIndex = e < HITS ? Z.back : Z.front;
    swirl(this.#curl, ARM_UP, LEAPS);
    swirl(this.#spiral, SPIRAL, SMOKE);
    if (e < ERUPTS + 70) this.#show(this.#pose(e), e < HITS ? Z.behind : e < LEAPS ? Z.carried : Z.falling);
    const hit = e - HITS;
    if (hit >= 0 && hit < 110) this.#burst.put(p(640, 520), 0, 1.3 + hit / 90, { alpha: 1 - hit / 140 });
    this.#scatter(this.#bits, hit, p(622, 480), -0.9, 3);
    const white = e - (ERUPTS + 210);
    if (white >= 0 && white < 160) this.flash.alpha = 0.22 * (1 - white / 160);
    if (e >= RETURNS) this.#fling(e);
    this.#fade(1 - part(e, LANDS, LANDS + LEAVES * 1000));
  }

  /** What is left of it flies home. Once it is there the seat has it, and only the dust is hers. */
  #fling(e: number): void {
    const u = (e - RETURNS) / arrest.back;
    const [w, h] = this.#extent(2 * this.#full);
    if (u < 1) {
      this.#ghosts.forEach((s, i) => e - (5 - i) * 16 >= RETURNS && this.#show(this.#pose(e - (5 - i) * 16), Z.trail, s, 0.1 * (i + 1)));
      const pose = this.#pose(e);
      this.#show(pose, Z.returning);
      this.#show(pose, Z.heat, this.#heat, 0.9);
    }
    if (u < 1.2) {
      for (let j = 1; j < 12; j++) {
        if (e - j * 13 < RETURNS) break;
        const { x, y } = this.#pose(e - j * 13);
        this.#embers[j - 1]!.zIndex = Z.embers;
        this.#dot(this.#embers[j - 1]!, x + (chance(j * 3) - 0.5) * w * 0.7, y + (chance(j * 7) - 0.5) * h * 0.7, (3 + 4 * chance(j)) / 5, 1 - j / 12);
      }
    }
    const landed = e - LANDS;
    if (landed < 0 || landed >= 420) return;
    const [x, y] = this.#home;
    const v = landed / 420;
    const out = 1 - (1 - v) ** 2;
    this.#puffs.forEach((s, j) => {
      const angle = (j / 12) * Math.PI * 2;
      s.tint = j % 2 ? 0x7d8299 : 0x565a72;
      this.#dot(s, x + Math.cos(angle) * w * (0.45 + 0.4 * out), y + Math.sin(angle) * h * (0.45 + 0.32 * out), 1.3 * this.#full * (1 - v * 0.5), 0.75 * (1 - v));
    });
    this.#scatter(this.#scraps, landed, [x, y], -Math.PI / 2, 60);
  }

  /** She throws it back the way she has thrown her handcuffs, and it is as good as new. */
  #release(age: number): void {
    const f = part(age, 0, acquit.back);
    if (f >= 1) return this.#idle(SMALL);
    this.#shade.visible = this.#art.officer !== null;
    const i = age < 40 ? 2 : 3;
    this.#put(this.#frame, this.#art.officer?.grab[i], grab[i]!);
    const [x, y] = this.#home;
    const v = 1 - (1 - f) ** 2;
    this.#show({ x: lerp(NEAR[0], x, v), y: lerp(NEAR[1], y, v) - 40 * Math.sin(Math.PI * v), turn: 0.2 * Math.sin(Math.PI * v), size: lerp(1, this.#full, v), alpha: 1, state: 'whole' }, Z.returning);
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.flash.destroy();
    for (const texture of this.#made) texture.destroy(true);
  }
}
