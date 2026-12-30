/**
 * Đoạt Mệnh's girl. A card that somebody hits she ties up in the middle of the table, and holds it there while her player decides.
 * For one that her player steals she waits beside them, and then goes to stand across the table from it and throws her string.
 * Either way she pulls, and the card flies to its new owner in a straight line.
 * She sees to herself and says where the cards are. The table does the rest, see `Stage`.
 *
 * Times, paths and the order of the layers are those of the owner's `grapple.js`. Everything about the string is measured in pixels
 * of her pictures, as it was there.
 */
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Seat } from '../../engine/index.ts';
import { EFFECTS, HIT } from '../../protocol/pacing.ts';
import { CARD } from './art/cards.ts';
import { Figure, GRAPPLER, Shadows, type Way } from './art/figure.ts';
import { SKILL_COLOUR } from './art/icons.ts';
import { sunburst } from './art/light.ts';
import { C, hex } from './art/palette.ts';
import type { Spot } from './cardView.ts';
import type { Point } from './fx.ts';
import { seatSpot, thiefSpot, tieSpot, type Bounds, type Place } from './layout.ts';
import { clamp, lerp } from './spring.ts';

type Beat = keyof typeof EFFECTS.grapple;
type Pose = keyof typeof GRAPPLER.pictures;
type Pair = readonly [x: number, y: number];

/** Where her hand is when she throws, pulls and has let go, from the point she stands on. */
const HAND: Record<'cast' | 'yank' | 'low', Pair> = { cast: [192, -231], yank: [86, -290], low: [143, -128] };
/** This much of its way the card is still tied to her string. */
const TIED = 0.36;
/** How she gets about, in seconds. */
const DASHES = 0.2;
const LEAVES = 0.22;
/** She stays for a moment when nobody wants her any more. The answer may be on its way to the server. */
const LINGERS = 0.5;
/** How long the burst of the string stays. */
const BURST = 0.185;
/** When the string closes and when it breaks, a pale light goes over the table, then it is dark for a moment. In seconds. */
const PALE = 0.05;
const FLASH = 0.26;
/** While she holds a card it tears at the string now and then, and she pulls it back. In seconds, from one time to the next. */
const ROUND = 2.2;
const TEARS = 0.4;
const PULLS = 0.32;
/** How large a card is that hangs on her string, as large as before the maid. */
const HELD = 1.35;

const part = (age: number, from: number, to: number): number => clamp((age - from) / (to - from), 0, 1);
const mix = ([ax, ay]: Pair, [bx, by]: Pair, t: number): Pair => [lerp(ax, bx, t), lerp(ay, by, t)];
const long = (beat: Beat): number => EFFECTS.grapple[beat] / 1000;
const ORDER = Object.keys(EFFECTS.grapple) as Beat[];
const start = (beat: Beat): number => ORDER.slice(0, ORDER.indexOf(beat)).reduce((sum, b) => sum + long(b), 0);

/** When the string is thrown, has reached the card, is tight around it, pulls, and breaks, when the card lands, and when all of it is over. In seconds. */
export const GRAB = { thrown: start('cast'), caught: start('wrap'), tight: start('hold'), pulls: start('yank'), breaks: start('follow'), eases: start('fly'), lands: start('land'), over: start('land') + long('land') } as const;

/** How far along its way the card is, `age` seconds after the pull. Faster and faster while it is tied, then slower into the hand. */
export function progress(age: number): number {
  const yank = long('yank');
  if (age <= 0) return 0;
  if (age < yank) return TIED * (age / yank) ** 2;
  const flight = long('follow') + long('fly');
  // It leaves the string as fast as it was pulled, so nobody sees a seam.
  return TIED + (1 - TIED) * (1 - (1 - Math.min(1, (age - yank) / flight)) ** ((2 * TIED * flight) / yank / (1 - TIED)));
}

/** How large the loops are around a card of this width, both in pixels of her pictures. */
const loops = (wide: number): number => (wide * 1.5) / 203;

/** A card on the table: its middle, how wide it is, and how far it is turned. */
export interface Lie extends Point {
  w: number;
  angle: number;
}
/** From one hand to another. */
export interface Route {
  from: Lie;
  to: Lie;
}

/** One picture, held by a point in it. */
class Prop {
  readonly sprite = new Sprite({ visible: false });
  constructor(readonly pose: Pose, protected readonly pin: Pair) {}

  dress(texture: Texture): void {
    const { left, top, w, h } = GRAPPLER.pictures[this.pose][0]!;
    this.sprite.texture = texture;
    this.sprite.anchor.set((this.pin[0] - left) / w, (this.pin[1] - top) / h);
  }

  put([x, y]: Pair, size: number, { alpha = 1, angle = 0, way = 1, thick = size }: { alpha?: number; angle?: number; way?: Way; thick?: number } = {}): void {
    this.sprite.visible = alpha > 0;
    this.sprite.alpha = alpha;
    this.sprite.position.set(x, y);
    this.sprite.rotation = angle;
    this.sprite.scale.set(way * size, thick);
  }
}

/** One that is longer than it needs to be. Only its last part is shown. */
class Strip extends Prop {
  #part: Texture | null = null;

  override dress({ source }: Texture): void {
    const { x, y, w, h } = GRAPPLER.pictures[this.pose][0]!;
    this.#part = new Texture({ source, frame: new Rectangle(x, y, w, h), dynamic: true });
    super.dress(this.#part);
  }

  cut(width: number): void {
    if (!this.#part) return;
    const { x, w, left } = GRAPPLER.pictures[this.pose][0]!;
    const shown = clamp(width, 1, w);
    this.#part.frame.x = x + w - shown;
    this.#part.frame.width = shown;
    this.#part.update();
    this.sprite.anchor.x = (this.pin[0] - left - (w - shown)) / shown;
  }

  destroy(): void {
    this.#part?.destroy();
  }
}

/** `comes` and `waits` are for a player who wants to steal. `catches` and `holds` are for a card that has just been hit. */
type Deed = 'comes' | 'waits' | 'catches' | 'holds' | 'takes' | 'leaves';

export class Grappler {
  /** She, and whatever of her string goes behind the card. */
  readonly root = new Container({ eventMode: 'none' });
  /** What goes in front of it. */
  readonly front = new Container({ eventMode: 'none' });
  /** The light when the string closes and when it breaks. It belongs behind the cards. */
  readonly light = new Container({ eventMode: 'none', zIndex: -5 });
  readonly seat: Seat;
  /** The card she is about to tie up, or has on her string. null once it is on its way again. */
  card: number | null = null;
  /** Where that card belongs while she holds it. */
  readonly spot: Required<Pick<Spot, 'x' | 'y' | 'size' | 'scale' | 'lift'>> = { x: 0, y: 0, size: 'small', scale: HELD, lift: 0 };
  /** Her player is still thinking about it, or has said yes. */
  wanted = true;
  /** Where the card on her string is, from the moment she has it until it lands, and the one that is given for it. */
  pulled: Lie | null = null;
  given: Lie | null = null;
  readonly #calm: boolean;
  readonly #her = new Figure<Pose>(GRAPPLER);
  readonly #shadows = new Shadows(this.#her, hex(SKILL_COLOUR.latKeo));
  readonly #ground = new Container({ visible: false });
  readonly #behind = new Container();
  readonly #rope = new Strip('rope', [1147, 65]);
  readonly #head = new Strip('head', [438, 108]);
  readonly #flare = new Prop('flare', [58.5, 109]);
  readonly #loops = [new Prop('wrap_back', [143, 165]), new Prop('wrap_front', [143, 165])] as const;
  readonly #burst = new Prop('burst', [294.5, 174.9]);
  readonly #bits = new Prop('bits', [271, 78]);
  readonly #night = new Sprite({ texture: Texture.WHITE, visible: false });
  readonly #rays = new Sprite({ texture: sunburst(), tint: hex(SKILL_COLOUR.latKeo), anchor: 0.5, blendMode: 'add', visible: false });
  readonly #streaks = Array.from({ length: 5 }, () => new Sprite({ texture: Texture.WHITE, tint: 0x45e0dc, anchor: 0.5, visible: false }));
  readonly #trail = Array.from({ length: 6 }, () => new Prop('star', [16.5, 18.5]));
  readonly #sparks = Array.from({ length: 8 }, () => new Prop('star', [16.5, 18.5]));
  #deed: Deed = 'comes';
  #age = 0;
  #time = 0;
  #alone = 0;
  #pixel = 1;
  #guard: Point & { way: Way } = { x: 0, y: 0, way: 1 };
  /** Where she comes from, and goes back to: her player's portrait. */
  #home: Point = { x: 0, y: 0 };
  #from: Point = { x: 0, y: 0 };
  #stand: Point & { way: Way } = { x: 0, y: 0, way: 1 };
  #pull: Route = { from: { x: 0, y: 0, w: 1, angle: 0 }, to: { x: 0, y: 0, w: 1, angle: 0 } };
  #give: Route | null = null;
  #bounds: Bounds = { w: 0, h: 0, left: 0, right: 0 };
  /** Which way she looks while she holds a card, where the string gets hold of it if that is not where it hangs, and where it comes from if it is still in the air. */
  #side: Way = 1;
  #grip: Lie | null = null;
  #empty = false;
  #flies: Lie | null = null;
  /** When that card left the deck, on her own clock. It can be before she sets out herself. */
  #sets = 0;
  /** Where the card was when she let it go. */
  #loosed: Lie | null = null;

  constructor(seat: Seat, calm: boolean) {
    this.seat = seat;
    this.#calm = calm;
    // Her pictures come without a shadow. Without her it would lie there alone.
    for (const [w, h] of [[250, 8], [210, 16], [120, 24]] as const) {
      const shade = this.#ground.addChild(new Sprite({ texture: Texture.WHITE, tint: 0x0c0410, alpha: 0.5, anchor: 0.5, y: 2 }));
      shade.setSize(w, h);
    }
    this.root.addChild(this.#ground, this.#her.root, this.#behind);
    this.light.addChild(this.#night, this.#rays);
    this.#behind.addChild(...[this.#rope, this.#flare, this.#loops[0], this.#burst, this.#bits].map((p) => p.sprite), ...this.#streaks, ...this.#trail.map((p) => p.sprite));
    this.front.addChild(...[this.#head, this.#loops[1], ...this.#sparks].map((p) => p.sprite));
    void GRAPPLER.load().then((art) => {
      if (!art || this.root.destroyed) return;
      for (const prop of this.#props) prop.dress(art[prop.pose][0]!);
      this.#ground.visible = true;
    });
  }

  get #props(): Prop[] {
    return [this.#rope, this.#head, this.#flare, ...this.#loops, this.#burst, this.#bits, ...this.#trail, ...this.#sparks];
  }

  place(bounds: Bounds, pixel: number, place: Place): void {
    this.#pixel = pixel;
    this.#bounds = bounds;
    this.#night.setSize(bounds.w + 60, bounds.h + 60);
    this.#night.position.set(-30, -30);
    this.#rays.scale.set((bounds.w / this.#rays.texture.width) * 1.3);
    this.#guard = thiefSpot(place, bounds);
    this.#home = { x: seatSpot(place, bounds).x, y: this.#guard.y };
    if (this.#deed === 'comes') this.#from = this.#home;
    const size = GRAPPLER.size(pixel);
    for (const layer of [this.#behind, this.front, this.#ground]) layer.scale.set(size);
    if (this.card !== null) this.#post();
    this.update(0);
  }

  /** Where she stands with a card, and where it hangs. */
  #post(): void {
    const { stand, card } = tieSpot(this.#side, this.#bounds);
    this.#stand = stand;
    [this.spot.x, this.spot.y] = [card.x, card.y];
  }

  get #hang(): Lie {
    return { x: this.spot.x, y: this.spot.y, w: CARD.small.w * HELD, angle: 0 };
  }

  /** Beside her player, or on the way there. */
  get aside(): boolean {
    return this.#deed === 'comes' || this.#deed === 'waits';
  }

  /** She has a card on her string, and nothing else to do. */
  get holds(): boolean {
    return this.#deed === 'holds';
  }

  get leaves(): boolean {
    return this.#deed === 'leaves';
  }

  get gone(): boolean {
    return this.#deed === 'leaves' && this.#age >= LEAVES;
  }

  #begin(deed: Deed): void {
    this.#from = { x: this.#her.root.x, y: this.#her.root.y };
    [this.#deed, this.#age] = [deed, 0];
    this.update(0);
  }

  /**
   * Sets out to stop a card. `from` is where it is. If it sets out from there as well, the string has it in `due` seconds. That can be
   * a while after it has come to the middle, because her player gets to look at it first. Otherwise it lies there until then.
   */
  catch(card: number, side: Way, from: Lie, due: number | null): void {
    [this.card, this.#side, this.#flies, this.#grip] = [card, side, due === null ? null : from, due === null ? from : null];
    this.#sets = GRAB.caught - (due ?? GRAB.caught);
    this.#post();
    this.#begin('catches');
    [this.#from, this.#age] = [this.#home, this.#sets];
    this.update(0);
  }

  /** The string has reached it. `waiting`: for somebody who comes back to the table while she stands there. */
  tie(waiting: { card: number; side: Way } | null = null): void {
    if (waiting) [this.card, this.#side] = [waiting.card, waiting.side];
    this.#begin('holds');
    if (!waiting) return;
    this.#post();
    this.#age = 60;
    this.update(0);
  }

  /** The card on her string has gone back to the deck. */
  lose(): void {
    this.#empty = true;
  }

  /** Her player does not want it. The string bursts, and she is off. */
  letGo(): void {
    if (this.card === null) return;
    this.#loosed = this.pulled;
    this.card = null;
    this.#begin('leaves');
  }

  /** Takes a card that lies in a hand. `stand` is where she throws from. */
  take(stand: Point & { way: Way }, pull: Route): void {
    [this.#stand, this.#pull, this.#give] = [stand, pull, null];
    this.#begin('takes');
  }

  /** Takes the one that she has on her string already. `give` is the card that goes the other way. */
  reel(to: Lie, give: Route): void {
    [this.#pull, this.#give, this.card] = [{ from: this.pulled ?? this.#hang, to }, give, null];
    this.#begin('takes');
    this.#age = GRAB.tight;
    this.update(0);
  }

  leave(): void {
    if (this.#deed !== 'leaves') this.#begin('leaves');
  }

  update(dt: number): void {
    this.#age += dt;
    this.#time += dt;
    for (const { sprite } of this.#props) sprite.visible = false;
    for (const s of this.#streaks) s.visible = false;
    this.#night.visible = this.#rays.visible = false;
    this.pulled = this.given = null;
    this.#alone = this.wanted ? 0 : this.#alone + dt;
    if (this.#deed === 'waits' && this.#alone > LINGERS) this.leave();
    if (this.#calm) this.#fade(this.#age);
    else this.#move(this.#age);
    this.#ground.position.set(this.#her.root.x, this.#her.root.y);
    this.#shadows.fade(this.#time);
  }

  /** Without any string: she is there, and then she is not. */
  #fade(age: number): void {
    const deed = this.#deed;
    if (deed !== 'leaves') {
      const at = this.aside ? this.#guard : this.#stand;
      this.#her.place(at, at.way, this.#pixel);
    }
    this.#her.show('idle', 0);
    this.root.alpha = deed === 'leaves' ? 1 - part(age, 0, LEAVES) : deed === 'waits' || deed === 'holds' ? 1 : part(age, 0, 0.3);
    if (deed === 'comes' && age > 0.3) this.#begin('waits');
  }

  #move(age: number): void {
    switch (this.#deed) {
      case 'comes':
        if (age >= DASHES) return this.#begin('waits');
        this.root.alpha = part(age, 0, 0.08);
        return this.#dash(this.#from, this.#guard, this.#guard.way, part(age, 0, DASHES));
      case 'waits':
        this.root.alpha = 1;
        this.#her.place(this.#guard, this.#guard.way, this.#pixel);
        return this.#her.idle(age);
      case 'catches':
        this.root.alpha = part(age, 0, 0.08);
        this.#act(age);
        if (this.#flies) this.pulled = this.#fall(this.#flies, part(age, this.#sets + 0.04, this.#sets + HIT / 1000));
        return this.#toss(Math.min(age, GRAB.caught - 0.001), this.#grip ?? this.#hang);
      case 'holds':
        this.root.alpha = 1;
        return this.#hold(age);
      case 'takes':
        this.root.alpha = 1;
        this.#act(age);
        return this.#throw(age);
      case 'leaves': {
        if (this.#loosed) this.#scatter(this.#loosed, age);
        const t = part(age, 0, LEAVES);
        const { x, y } = this.#from;
        this.root.alpha = 1 - t;
        return this.#dash(this.#from, { x: lerp(x, this.#home.x, 0.5), y: lerp(y, this.#home.y, 0.5) }, this.#home.x >= x ? 1 : -1, t * t);
      }
    }
  }

  /** Low above the ground, with shadows of herself behind her. */
  #dash(from: Point, to: Point, way: Way, t: number): void {
    this.#her.place({ x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) }, way, this.#pixel);
    this.#her.show('low', 0);
    if (t < 0.97) this.#shadows.drop(this.#time);
  }

  /** What she does herself. She breathes again long before the card has landed. */
  #act(age: number): void {
    const { way } = this.#stand;
    if (age < GRAB.thrown) return this.#dash(this.#from, this.#stand, way, 1 - (1 - part(age, 0, GRAB.thrown)) ** 3);
    this.#her.place(this.#stand, way, this.#pixel);
    if (age >= GRAB.eases) this.#her.idle(age - GRAB.eases);
    else this.#her.show(age < GRAB.pulls ? 'cast' : age < GRAB.breaks ? 'yank' : 'low', 0);
  }

  /** Where her hand is. */
  #hand(pose: keyof typeof HAND): Pair {
    const size = GRAPPLER.size(this.#pixel);
    return [this.#stand.x / size + HAND[pose][0] * this.#stand.way, this.#stand.y / size + HAND[pose][1]];
  }

  /** Where the string meets the loops around a card, on the side that faces her. `ws` is how large they are. */
  #knot([x, y]: Pair, ws: number, pose: 'cast' | 'yank' = 'cast'): Pair {
    const [hx, hy] = this.#hand(pose);
    const [dx, dy] = [hx - x, hy - (y - 22 * ws)];
    const l = Math.hypot(dx / 100, dy / 95) || 1;
    return [x + (dx / l) * ws, y - 22 * ws + (dy / l) * ws];
  }

  #line([ax, ay]: Pair, [bx, by]: Pair, thick: number): void {
    const [dx, dy] = [bx - ax, by - ay];
    const length = Math.hypot(dx, dy);
    if (length < 4) return;
    const stretch = Math.max(1, length / GRAPPLER.pictures.rope[0]!.w);
    this.#rope.cut(length / stretch);
    this.#rope.put([bx, by], stretch, { angle: Math.atan2(dy, dx), thick: dx < 0 ? -thick : thick });
  }

  #tie(at: Pair, size: number): void {
    for (const loop of this.#loops) loop.put(at, size, { way: this.#stand.way });
  }

  /** The way of a card from the deck to where she catches it, like that of one which the maid is after. */
  #fall(from: Lie, t: number): Lie {
    const to = this.#hang;
    return { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t * t * (3 - 2 * t)), w: lerp(from.w, to.w, t), angle: Math.sin(t * Math.PI) * 0.25 * this.#side };
  }

  /** The string on its way to a card that lies there. */
  #toss(age: number, to: Lie): void {
    if (age < GRAB.thrown) return;
    const { way } = this.#stand;
    const size = GRAPPLER.size(this.#pixel);
    const [hx, hy] = this.#hand('cast');
    const reached = part(age, start('extend'), GRAB.caught);
    const thrown = part(age, GRAB.thrown, start('extend'));
    if (thrown < 1) return this.#flare.put([hx + 18 * way, hy], 0.8 + 0.3 * thrown, { way });
    const goal = this.#knot([to.x / size, to.y / size], loops(to.w / size));
    const t = 1 - (1 - reached) ** 1.5;
    const length = Math.hypot(goal[0] - hx, goal[1] - hy) * t;
    if (length > 250) this.#line([hx, hy], mix([hx, hy], goal, t * (1 - 200 / length)), 0.7);
    this.#head.cut(length + 90);
    this.#head.put(mix([hx, hy], goal, t), 0.85, { angle: Math.atan2(goal[1] - hy, goal[0] - hx), thick: 0.85 * way });
    this.#flare.put([hx + 18 * way, hy], 1, { way, alpha: reached < 0.5 ? 1 - reached : 0 });
  }

  /**
   * She ties it up, everything stands still, and the card is jerked to where it hangs. It trembles, and hangs there until her player
   * has decided. Now and then it tears at the string, and she leans back and pulls.
   */
  #hold(age: number): void {
    const { way } = this.#stand;
    const size = GRAPPLER.size(this.#pixel);
    const tight = EFFECTS.tie.wrap / 1000;
    const thawed = tight + EFFECTS.tie.freeze / 1000;
    const settled = thawed + EFFECTS.tie.settle / 1000;
    if (this.#empty) {
      this.#her.place(this.#stand, way, this.#pixel);
      return this.#her.idle(age);
    }
    const round = Math.max(0, age - settled) % ROUND;
    const tears = part(round, ROUND - TEARS - PULLS, ROUND - PULLS);
    const back = Math.sin(part(round, ROUND - PULLS, ROUND) * Math.PI);
    const jerked = 1 - (1 - part(age, thawed, settled)) ** 3;
    const pose = back > 0 || (jerked > 0 && jerked < 1) ? 'yank' : 'cast';
    this.#her.place({ x: this.#stand.x + way * (2 * Math.sin(tears * Math.PI) - 3 * back), y: this.#stand.y }, way, this.#pixel);
    this.#her.show(pose, 0);

    const shake = age < thawed ? 0 : 5 * Math.exp((thawed - age) * 7) + 2.4 * Math.sin(tears * Math.PI);
    const now = Math.floor(age / 0.03) % 2 ? shake : -shake;
    const hang = this.#hang;
    const grip = this.#grip ?? hang;
    const lie: Lie = {
      x: lerp(grip.x, hang.x, jerked) + now - way * 7 * back,
      y: lerp(grip.y, hang.y, jerked) - now * 0.6 + (age > settled ? Math.sin((age - settled) * 2.4) * 2 : 0),
      w: lerp(grip.w, hang.w, jerked),
      angle: lerp(grip.angle, 0, jerked) + now * 0.022,
    };
    const at: Pair = [lie.x / size, lie.y / size];
    const ws = loops(lie.w / size);
    this.#line(this.#hand(pose), this.#knot(at, ws, pose), age < tight ? 0.75 : 0.5);
    this.#tie(at, ws * lerp(1.55, 0.96, 1 - (1 - part(age, 0, tight)) ** 2));
    this.#flash(age - tight, lie);
    this.pulled = lie;
  }

  /** What is left of the string where a card was. */
  #scatter(from: Lie, age: number): void {
    const t = age / BURST;
    if (t >= 1) return;
    const size = GRAPPLER.size(this.#pixel);
    this.#burst.put([from.x / size, from.y / size], loops(from.w / size) * lerp(0.75, 1.15, t), { alpha: 1 - t * t, way: this.#side });
  }

  /** `age` seconds after the string has closed or broken: a pale light over the table, then it is darker than before, with beams from the card. */
  #flash(age: number, { x, y }: Point): void {
    if (age < 0 || age >= FLASH) return;
    const pale = age < PALE;
    const fading = 1 - part(age, 0.1, FLASH);
    this.#night.visible = this.#rays.visible = true;
    this.#night.tint = pale ? 0xc8fffa : hex(C.ink);
    this.#night.alpha = pale ? 0.2 : 0.45 * fading;
    this.#rays.alpha = 0.32 * fading;
    this.#rays.position.set(x, y);
    this.#rays.rotation = 0.2;
  }

  /** The string, the card on it, and everything that flies about. */
  #throw(age: number): void {
    const size = GRAPPLER.size(this.#pixel);
    const { way } = this.#stand;
    const { from, to } = this.#pull;
    const begin: Pair = [from.x / size, from.y / size];
    const end: Pair = [to.x / size, to.y / size];
    const since = age - GRAB.pulls;
    const loose = age - GRAB.breaks;
    const done = progress(since);
    const wide = (t: number): number => lerp(from.w, to.w, t) / size;
    const ws = loops(wide(done));
    const here = mix(begin, end, done);
    const spin = (t: number): number => {
      const turned = from.angle - 0.16 * way;
      if (t < long('yank')) return from.angle - 0.16 * way * clamp(t / long('yank'), 0, 1);
      return lerp(turned, to.angle - Math.PI * 2 * way, 1 - (1 - part(t, long('yank'), GRAB.lands - GRAB.pulls)) ** 1.6);
    };
    /** Where the card is now, back on the table's own scale. `pop`: a little larger than it is. */
    const card = ([x, y]: Pair, angle: number, pop: number): void => void (this.pulled = { x: x * size, y: y * size, w: wide(done) * size * pop, angle });

    if (!this.#give) this.#flash(age - GRAB.tight, from); // the other one has been tied up for a while
    if (age < GRAB.caught) this.#toss(age, from);
    else if (age < GRAB.tight) {
      const t = part(age, GRAB.caught, GRAB.tight);
      this.#line(this.#hand('cast'), this.#knot(begin, ws), 0.75);
      this.#tie(begin, ws * lerp(1.55, 1, 1 - (1 - t) ** 2));
      card(begin, from.angle, 1 + 0.05 * t);
    } else if (age < GRAB.pulls) {
      const shake = (Math.floor(age / 0.027) % 2 ? 2.6 : -2.6) / size;
      const at: Pair = [begin[0] + shake, begin[1] - shake * 0.6];
      this.#line(this.#hand('cast'), this.#knot(at, ws), 0.5);
      this.#tie(at, ws * 0.96);
      card(at, from.angle + shake * size * 0.02, 1.05);
    } else if (loose < 0) {
      this.#line(this.#hand('yank'), this.#knot(here, ws, 'yank'), 0.42);
      this.#tie(here, ws * 0.96);
      card(here, spin(since), 1.05);
      this.#sparks.slice(0, 4).forEach((star, i) => {
        const a = i * 1.7 + 0.4;
        star.put([here[0] + Math.cos(a) * wide(0) * 1.1, here[1] + Math.sin(a) * wide(0) * 1.05], i % 2 ? 1 : 0.7, { alpha: 1 - part(age, GRAB.pulls, GRAB.breaks) * 0.5 });
      });
    }
    if (loose < 0) return;

    const torn = mix(begin, end, TIED);
    this.#flash(loose, { x: torn[0] * size, y: torn[1] * size });
    if (loose < BURST) {
      const t = loose / BURST;
      const [rx, ry] = torn;
      const far = Math.hypot(end[0] - begin[0], end[1] - begin[1]) || 1;
      this.#burst.put([rx + (50 * t * (end[0] - begin[0])) / far, ry + (50 * t * (end[1] - begin[1])) / far], ws * lerp(0.75, 1.15, t), { alpha: 1 - t * t, way });
      const [hx, hy] = this.#hand('low');
      const angle = Math.atan2(ry - hy, rx - hx);
      const reach = 215 + 60 * t;
      const side: Way = Math.cos(angle) < 0 ? -1 : 1;
      this.#bits.put([hx + Math.cos(angle) * reach, hy + Math.sin(angle) * reach], lerp(0.7, 0.85, t), { alpha: 1 - t, angle: angle + (side < 0 ? Math.PI : 0), way: side });
    }
    if (age < GRAB.lands) {
      const flown = part(age, GRAB.breaks, GRAB.lands);
      this.#streaks.forEach((s, n) => {
        const i = n + 1;
        const back = since - i * 0.017;
        if (back <= long('yank') * 0.6) return;
        const t = progress(back);
        const w = wide(t) * (1 - i * 0.07);
        s.visible = true;
        s.alpha = 0.09 * (6 - i) * (1 - flown * 0.6);
        s.position.set(...mix(begin, end, t));
        s.rotation = spin(back);
        s.setSize(w, w * 1.38);
      });
      this.#trail.forEach((star, n) => {
        const i = n + 1;
        const back = since - i * 0.035;
        if (back <= long('yank')) return;
        const [x, y] = mix(begin, end, progress(back));
        star.put([x + ((i * 37) % 50) - 25, y + ((i * 53) % 60) - 30], i % 2 ? 0.9 : 0.6, { alpha: 1 - i / 7 });
      });
      card(here, spin(since), lerp(1.05, 1, flown));
      if (this.#give) this.given = this.#cross(this.#give, flown, way);
      return;
    }
    const t = part(age, GRAB.lands, GRAB.over);
    if (t < 1) {
      this.#sparks.forEach((star, i) => {
        const a = (i * Math.PI) / 4 + 0.3;
        const far = wide(1) * lerp(0.55, 1.05, 1 - (1 - t) ** 2);
        star.put([end[0] + Math.cos(a) * far, end[1] + Math.sin(a) * far * 1.2], i % 2 ? 1 : 0.65, { alpha: 1 - t });
      });
    }
  }

  /** What is given for the card sets out when the string breaks. It keeps a little to one side, or the two would run into each other. */
  #cross({ from, to }: Route, t: number, way: Way): Lie {
    const far = 1 - (1 - t) ** 2;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const aside = (Math.sin(far * Math.PI) * 30) / (Math.hypot(dx, dy) || 1);
    return { x: lerp(from.x, to.x, far) - dy * aside, y: lerp(from.y, to.y, far) + dx * aside, w: lerp(from.w, to.w, far), angle: lerp(from.angle, to.angle + Math.PI * 2 * way, far) };
  }

  destroy(): void {
    this.#rope.destroy();
    this.#head.destroy();
    this.root.destroy({ children: true });
    this.front.destroy({ children: true });
    this.light.destroy({ children: true });
  }
}
