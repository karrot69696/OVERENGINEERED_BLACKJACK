/**
 * Quyết Đấu's gunslinger. She comes to her player's side before every battle of theirs, and shoots the card they want to be rid of.
 * Then she stands between the two hands, and if her player wins, she fires at the other one. A lost hand she shoots to pieces, jumps
 * back to her player, and waits there while they play their new one.
 * She sees to herself. What happens to the cards is up to the table, see `Stage`.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import type { Seat } from '../../engine/index.ts';
import { EFFECTS } from '../../protocol/pacing.ts';
import { Figure, GUN, Shadows, type Way } from './art/figure.ts';
import { SKILL_COLOUR } from './art/icons.ts';
import { sunburst } from './art/light.ts';
import { C, hex } from './art/palette.ts';
import type { Point } from './fx.ts';
import { duelSpot, guardSpot, seatSpot, volleySpot, type Bounds, type Place } from './layout.ts';
import { clamp, lerp } from './spring.ts';

/** The pictures of `combo` in which she fires, and those in which the bullet hits. */
const FIRES = [19, 26, 38] as const;
const HITS = [21, 28, 40] as const;
/** The first and the last picture of her other moves in it. */
const TURN = [15, 17] as const;
const AIM = 18;
const SHOT = [19, 25] as const;
const ROLL = [31, 37] as const;
const LOWER = 44;
const CROUCH = 46;
const JUMP = [47, 50] as const;
const LAND = [51, 52] as const;
/** The idle loop is this long, and after so many of them she spins her gun once. The first time comes sooner. */
const ROUND = GUN.until('idle', 8);
const LOOPS = 4;
/** How she gets about, in seconds. */
const JUMPS = 0.24;
const ROLLS = 0.36;
/** The last shot: how long she aims, and how soon after a verdict she turns to it. */
const AIMS = 0.28;
const LEAVES = 0.25;
/** How long she stands there with her gun lowered. */
const SIGHS = 0.55;
/** How long the light of a shot stays when everything moves again. */
const GLOW = 0.16;
/** The two lines of a bullet, by the picture of her gunfire: how far from the muzzle they begin, how high and how thick they are. */
const BULLETS: Record<number, readonly (readonly [from: number, y: number, h: number, colour: string])[]> = {
  1: [[160, -7, 12, '#d61022'], [160, -3, 4, '#ff7868']],
  2: [[120, -7, 12, '#d61022'], [120, -3, 4, '#fff0ea']],
  3: [[280, -3, 4, '#ff7868']],
};

const part = (age: number, from: number, to: number): number => clamp((age - from) / (to - from), 0, 1);
const smooth = (t: number): number => t * t * (3 - 2 * t);
const between = (picture: number, [first, last]: readonly [number, number]): boolean => picture >= first && picture <= last;
const step = (picture: number): (typeof GUN.pictures.combo)[number] => GUN.pictures.combo[picture]!;

/** When each of her shots is fired and hits, in seconds. After the last hit everything stands still until `thawed`. */
export interface Beats {
  fired: number[];
  hits: number[];
  stop: number;
  thawed: number;
}
function beats(shots: number, { arrive, freeze }: { arrive: number; freeze: number }): Beats {
  const stop = EFFECTS.volley.stops / 2000;
  const at = (pictures: readonly number[]): number[] => pictures.slice(0, shots).map((p, i) => arrive / 1000 + GUN.until('combo', p) + i * stop);
  const hits = at(HITS);
  return { fired: at(FIRES), hits, stop, thawed: hits.at(-1)! + freeze / 1000 };
}
/** Three shots for a lost hand, and one for a card that her player gets rid of. */
export const volleyBeats = (): Beats => beats(3, EFFECTS.volley);
export const singleBeats = (): Beats => beats(1, EFFECTS.shot);

/** The same for the one shot that ends a second battle. */
export function lastShotBeats(): { fired: number; hit: number; thawed: number } {
  const fired = GUN.until('combo', TURN[1] + 1) - GUN.until('combo', TURN[0]) + AIMS;
  const hit = fired + GUN.until('combo', HITS[0]) - GUN.until('combo', FIRES[0]);
  return { fired, hit, thawed: hit + EFFECTS.volley.freeze / 1000 };
}

/**
 * `volley` is all of the three shots up to the jump, and `single` the first of them alone. `guard` is her place beside her player,
 * `duel` the one between two hands, and `last` the shot after a win.
 */
type Deed = 'comes' | 'single' | 'volley' | 'jump' | 'guard' | 'roll' | 'duel' | 'last' | 'sigh' | 'leave';

export class Gunslinger {
  readonly root = new Container({ eventMode: 'none' });
  /** The dark and the red light of a big hit. They belong behind the cards. */
  readonly light = new Container({ eventMode: 'none', zIndex: -5 });
  readonly seat: Seat;
  /** The table has heard that she stays. Before that she has only come for a lost hand. */
  expected = false;
  readonly #calm: boolean;
  readonly #her = new Figure<keyof typeof GUN.pictures>(GUN);
  readonly #fire = new Figure<keyof typeof GUN.pictures>(GUN);
  readonly #shadows = new Shadows(this.#her, hex(SKILL_COLOUR.liDon));
  readonly #bullets = [0, 1].map(() => new Sprite({ texture: Texture.WHITE, visible: false }));
  readonly #night = new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), visible: false });
  readonly #rays = new Sprite({ texture: sunburst(), tint: hex(C.red), anchor: 0.5, blendMode: 'add', visible: false });
  readonly #volley = volleyBeats();
  readonly #single = singleBeats();
  readonly #last = lastShotBeats();
  #deed: Deed;
  #age = 0;
  #time = 0;
  /** Where she set out from, for a jump or a roll. */
  #from: Point = { x: 0, y: 0 };
  /** Where her bullets end. */
  #mark: Point = { x: 0, y: 0 };
  /** Which way her enemy is. */
  #foe: Way = 1;
  #pixel = 1;
  #range: Point = { x: 0, y: 0 };
  #guard: Point & { way: Way } = { x: 0, y: 0, way: 1 };
  /** Where she comes from: her player's portrait. */
  #home: Point = { x: 0, y: 0 };
  #middle: Point = { x: 0, y: 0 };

  /** She `comes` to her player's side or for a `volley`. `guard`: for somebody who comes to the table when she has been there for a while. */
  constructor(seat: Seat, calm: boolean, deed: 'comes' | 'volley' | 'guard') {
    this.seat = seat;
    this.#calm = calm;
    this.#deed = deed;
    this.#fire.root.visible = false;
    this.light.addChild(this.#night, this.#rays);
    this.root.addChild(this.#her.root, ...this.#bullets, this.#fire.root);
  }

  place(bounds: Bounds, pixel: number, place: Place): void {
    this.#pixel = pixel;
    [this.#range, this.#guard, this.#middle] = [volleySpot(bounds), guardSpot(place, bounds), duelSpot(bounds)];
    this.#home = { x: seatSpot(place, bounds).x, y: this.#guard.y };
    this.#night.setSize(bounds.w + 60, bounds.h + 60);
    this.#night.position.set(-30, -30);
    this.#rays.scale.set((bounds.w / this.#rays.texture.width) * 1.5);
    this.update(0);
  }

  /** She stands beside her player and has nothing else to do. */
  get waits(): boolean {
    return this.#deed === 'guard';
  }

  /** She is in the middle of the table, or was until a moment ago. */
  get fights(): boolean {
    return this.#deed === 'roll' || this.#deed === 'duel' || this.#deed === 'last' || this.#deed === 'sigh';
  }

  get gone(): boolean {
    return this.#deed === 'leave' && this.#age >= LEAVES;
  }

  #begin(deed: Deed): void {
    this.#from = { x: this.#her.root.x, y: this.#her.root.y };
    [this.#deed, this.#age] = [deed, 0];
    this.update(0);
  }

  /** What the first three shots are for. */
  aim(mark: Point): void {
    this.#mark = mark;
  }

  /** One shot from the middle of the table, where she stays. */
  fire(mark: Point): void {
    this.#mark = mark;
    this.#begin('single');
  }

  /** Into the battle. Her enemy is on this side. */
  enter(foe: Way): void {
    this.#foe = foe;
    this.#begin('roll');
  }

  shoot(mark: Point): void {
    this.#mark = mark;
    this.#begin('last');
  }

  sigh(): void {
    this.#begin('sigh');
  }

  leave(): void {
    if (this.#deed !== 'leave') this.#begin('leave');
  }

  update(dt: number): void {
    this.#age += dt;
    this.#time += dt;
    this.#fire.root.visible = this.#night.visible = this.#rays.visible = false;
    for (const b of this.#bullets) b.visible = false;
    if (this.#calm) this.#fade(this.#age);
    else this.#move(this.#age);
    this.#shadows.fade(this.#time);
  }

  #move(age: number): void {
    switch (this.#deed) {
      case 'comes':
        return this.#come(age);
      case 'single':
        return this.#shootAway(age, this.#from, this.#single);
      case 'volley':
        return this.#shootAway(age, this.#guard, this.#volley);
      case 'jump':
        return this.#jump(age);
      case 'guard':
        return this.#stand(this.#guard, this.#guard.way, age);
      case 'roll':
        return this.#roll(age);
      case 'duel':
        return this.#stand(this.#middle, this.#foe, age);
      case 'last':
        return this.#shootOnce(age);
      case 'sigh':
        return this.#lower(age);
      case 'leave':
        return this.#go(age);
    }
  }

  /** Without any jumping and shooting: she is there, and then she is not. */
  #fade(age: number): void {
    const deed = this.#deed;
    const away = deed === 'comes' || deed === 'single' || deed === 'volley' || deed === 'guard';
    if (deed !== 'leave') this.#her.place(away ? this.#guard : this.#middle, away ? this.#guard.way : this.#foe, this.#pixel);
    if (deed === 'last' && age < 1.2) this.#her.show('combo', AIM);
    else this.#her.show('idle', 0);
    this.root.alpha = deed === 'volley' ? part(age, 0.3, 0.8) : deed === 'roll' || deed === 'comes' ? part(age, 0, 0.3) : deed === 'leave' ? 1 - part(age, 0, LEAVES) : 1;
    if ((deed === 'volley' && age > this.#volley.thawed) || (deed === 'comes' && age > 0.3)) this.#begin('guard');
    if (deed === 'sigh' && age > SIGHS) this.#begin('leave');
  }

  /** One picture of `combo`, with her gunfire. `at` is where she stood before all of it. */
  #show(at: Point, way: Way, picture: number): void {
    const size = GUN.size(this.#pixel);
    const { go, fire } = step(picture);
    this.#her.place({ x: at.x + way * go! * size, y: at.y }, way, this.#pixel);
    this.#her.show('combo', picture);
    if (!fire) return;
    const [shown, x, y] = fire as [number, number, number];
    const muzzle = { x: at.x + way * x * size, y: at.y + y * size };
    this.#fire.root.visible = true;
    this.#fire.place(muzzle, way, this.#pixel);
    this.#fire.show('fire', shown);
    for (const [i, [from, up, h, colour]] of (BULLETS[shown] ?? []).entries()) {
      const start = muzzle.x + way * from * size;
      const far = way * (this.#mark.x - start);
      if (far <= 0) continue; // it has hit already
      const bullet = this.#bullets[i]!;
      bullet.visible = true;
      bullet.tint = hex(colour);
      bullet.setSize(far, Math.max(1 / this.#pixel, h * size));
      bullet.position.set(way > 0 ? start : start - far, muzzle.y + up * size);
    }
  }

  /** She breathes and blinks, and every now and then she spins her gun. */
  #stand(at: Point, way: Way, age: number): void {
    this.#her.place(at, way, this.#pixel);
    const cycle = LOOPS * ROUND + GUN.until('twirl');
    const shifted = age + (LOOPS - 1) * ROUND;
    const t = shifted % cycle;
    if (t < LOOPS * ROUND) this.#her.idle(Math.floor(shifted / cycle) * LOOPS * ROUND + t);
    else this.#her.show('twirl', GUN.at('twirl', t - LOOPS * ROUND));
  }

  /** To the middle, a spin, a turn, and as many shots as there are. After three she jumps back, and after one she keeps aiming. */
  #shootAway(age: number, from: Point, { hits, stop, thawed }: Beats): void {
    const arrive = EFFECTS.volley.arrive / 1000;
    if (age < arrive) return this.#leap(from, this.#range, 1, part(age, 0, arrive));
    const last = hits.at(-1)!;
    // Time stands still at every hit, so her pictures fall behind the clock by that much.
    const lost = hits.reduce((sum, at) => sum + clamp(age - at, 0, at === last ? thawed - at : stop), 0);
    const picture = GUN.at('combo', age - arrive - lost);
    if (picture >= CROUCH) return this.#begin('jump');
    this.root.alpha = 1;
    this.#show(this.#range, 1, hits.length === 1 && picture > SHOT[1] ? AIM : picture);
    this.#impact(age - last, thawed - last);
  }

  /** Out of her player's portrait, to their side. */
  #come(age: number): void {
    const { way } = this.#guard;
    if (age < JUMPS) return this.#leap(this.#home, this.#guard, way, part(age, 0, JUMPS));
    this.#land(age - JUMPS);
  }

  #land(age: number): void {
    const landed = GUN.until('combo', LAND[0]) + age;
    if (landed >= GUN.until('combo')) return this.#begin('guard');
    this.root.alpha = 1;
    this.#her.place(this.#guard, this.#guard.way, this.#pixel);
    this.#her.show('combo', GUN.at('combo', landed));
  }

  /** Through the air in the pictures of her back jump, with shadows of herself behind her. */
  #leap(from: Point, to: Point, way: Way, t: number): void {
    const count = JUMP[1] - JUMP[0] + 1;
    this.#her.place({ x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) }, way, this.#pixel);
    this.#her.show('combo', JUMP[0] + Math.min(count - 1, Math.floor(t * count)));
    this.root.alpha = this.#deed === 'volley' || this.#deed === 'comes' ? part(t, 0, 0.3) : 1;
    this.#shadows.drop(this.#time);
  }

  /** From the middle back to her player, looking at the table all the way. */
  #jump(age: number): void {
    const { way } = this.#guard;
    const crouched = GUN.until('combo', JUMP[0]) - GUN.until('combo', CROUCH);
    const flown = crouched + JUMPS;
    if (age >= crouched && age < flown) return this.#leap(this.#from, this.#guard, way, part(age, crouched, flown));
    if (age >= flown) return this.#land(age - flown);
    this.#her.place(this.#from, way, this.#pixel);
    this.#her.show('combo', CROUCH);
  }

  #roll(age: number): void {
    const [first, last] = ROLL;
    const t = part(age, 0, ROLLS);
    if (t >= 1) return this.#begin('duel');
    const picture = GUN.at('combo', lerp(GUN.until('combo', first), GUN.until('combo', last + 1), t) - 0.001);
    // As far as she gets in the pictures, stretched to the way she has to go.
    const far = (step(picture).go! - step(first).go!) / (step(last).go! - step(first).go!);
    const way = this.#middle.x >= this.#from.x ? 1 : -1;
    this.#her.place({ x: lerp(this.#from.x, this.#middle.x, far), y: lerp(this.#from.y, this.#middle.y, far) }, way, this.#pixel);
    this.#her.show('combo', picture);
    this.#shadows.drop(this.#time);
  }

  /** She turns to her enemy, aims, fires once, looks after it, and turns back. */
  #shootOnce(age: number): void {
    const { fired, hit, thawed } = this.#last;
    const turn = fired - AIMS;
    const start = GUN.until('combo', TURN[0]);
    const t = age - clamp(age - hit, 0, thawed - hit);
    const smoke = fired + GUN.until('combo', SHOT[1] + 1) - GUN.until('combo', SHOT[0]);
    const back = smoke + 0.3;
    if (t >= back + turn) return this.#begin('duel');
    const picture =
      t < turn ? GUN.at('combo', start + t)
      : t >= fired && t < smoke ? GUN.at('combo', GUN.until('combo', SHOT[0]) + t - fired)
      : t >= back ? GUN.at('combo', start + turn - (t - back) - 0.001)
      : AIM;
    this.#show(this.#middle, this.#foe, between(picture, TURN) || between(picture, SHOT) ? picture : AIM);
    this.#impact(age - hit, thawed - hit);
  }

  /** Not this time. */
  #lower(age: number): void {
    if (age > SIGHS) return this.#begin('leave');
    this.#her.place(this.#middle, this.#foe, this.#pixel);
    this.#her.show('combo', LOWER);
  }

  /** One jump back, and she is out of sight. */
  #go(age: number): void {
    const { way } = this.#her;
    const t = part(age, 0, LEAVES);
    this.#leap(this.#from, { x: this.#from.x - way * 70, y: this.#from.y }, way, t);
    this.#her.root.alpha = 1 - t;
  }

  /** `age` seconds after a big hit: the table gets dark, and there is red light where it was. */
  #impact(age: number, freeze: number): void {
    if (age < 0 || age >= freeze + GLOW) return;
    const fading = 1 - smooth(part(age, freeze, freeze + GLOW));
    this.#night.visible = this.#rays.visible = true;
    this.#night.alpha = 0.6 * fading;
    this.#rays.alpha = 0.8 * fading;
    this.#rays.position.set(this.#mark.x, this.#mark.y);
    this.#rays.rotation = 0.3;
  }

  destroy(): void {
    this.light.destroy({ children: true });
    this.root.destroy({ children: true });
  }
}
