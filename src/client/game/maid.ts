/**
 * Chí Mạng's maid. She sets out while the card is still in the air, stops it with her blade in the middle of the table, and
 * stands there with it until somebody has decided. Then she lets it go on, or takes it apart and knocks it over to its new owner.
 * She sees to herself and says where the card is. The table does the rest, see `Stage`.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import { EFFECTS } from '../../protocol/pacing.ts';
import { Figure, MAID, type Way } from './art/figure.ts';
import { SKILL_COLOUR } from './art/icons.ts';
import { sunburst } from './art/light.ts';
import { C, hex } from './art/palette.ts';
import type { Spot } from './cardView.ts';
import type { Point } from './fx.ts';
import { deckSpot, maidSpot, type Bounds } from './layout.ts';
import { clamp, lerp } from './spring.ts';

/** In pixels of her pictures, from the point she stands on: where her blade meets the card, where it hangs after that, and where the last blow finds it. */
const CONTACT = [300, -264] as const;
const HANG = [226, -196] as const;
const SMASH = [238, -228] as const;
/** The picture of `rising` with the big arc, and those of `combo` in which a blow lands. */
const PARRY = 1;
const BLOWS = [1, 5, 9, 20] as const;
/** From this one on she gets ready to leap. That is when she turns to whoever gets the card. */
const LEAP = 13;
/** She is there a moment before the card. */
const DASH = 0.5;
/** For somebody who wants less motion the big attack is only this: the card goes over, and then she fades. */
export const CALM = { hand: 0.4, gone: 1.2 } as const;
const GHOST = 0.24;
/** How long the light of a blow stays when everything moves again. */
const GLOW = 0.1;

const part = (age: number, from: number, to: number): number => clamp((age - from) / (to - from), 0, 1);
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** When each part of the big attack begins, in seconds: `blows` are the four hits, and after the last one everything stands still until `thawed`. */
export function comboBeats(): { blows: number[]; stop: number; thawed: number; gone: number } {
  const { stops, freeze, toss } = EFFECTS.combo;
  const stop = stops / 3000;
  const blows = BLOWS.map((picture, i) => MAID.until('combo', picture) + i * stop);
  const thawed = blows[3]! + freeze / 1000;
  return { blows, stop, thawed, gone: thawed + toss / 1000 };
}

/** What she is doing. `caught` is the blow that stops the card, and all the time she waits after it. */
type Deed = 'dash' | 'caught' | 'combo' | 'leave';

export class Maid {
  readonly root = new Container({ eventMode: 'none' });
  /** The card she is after, or has stopped. null once it is on its way again. */
  card: number | null;
  /** Where that card belongs right now. */
  readonly spot: Required<Pick<Spot, 'x' | 'y' | 'size' | 'scale' | 'lift'>> = { x: 0, y: 0, size: 'small', scale: 1.35, lift: 14 };
  /** A colour that hides everything on the card but its shape. */
  flash: [number, number, number] | null = null;
  readonly #calm: boolean;
  readonly #her = new Figure<keyof typeof MAID.pictures>(MAID);
  readonly #ghosts: { sprite: Sprite; born: number }[] = [];
  readonly #night = new Sprite({ texture: Texture.WHITE, visible: false });
  readonly #rays = new Sprite({ texture: sunburst(), anchor: 0.5, blendMode: 'add', visible: false });
  readonly #glint = [0, 1].map(() => new Sprite({ texture: Texture.WHITE, anchor: 0.5, visible: false }));
  readonly #beats = comboBeats();
  #deed: Deed = 'dash';
  #age = 0;
  #time = 0;
  #nextGhost = 0;
  /** Which way she strikes in the end. */
  #aim: Way = 1;
  #bounds: Bounds = { w: 0, h: 0, left: 0, right: 0 };
  #pixel = 1;
  #home: Point = { x: 0, y: 0 };
  #stand: Point = { x: 0, y: 0 };

  /** `waiting`: for somebody who comes back to the table while she stands there. */
  constructor(card: number, calm: boolean, waiting: boolean) {
    this.card = card;
    this.#calm = calm;
    this.root.addChild(this.#night, this.#rays, this.#her.root, ...this.#glint);
    if (waiting) [this.#deed, this.#age] = ['caught', 60];
  }

  /** `home` is where she comes from. */
  place(bounds: Bounds, pixel: number, home: Point): void {
    [this.#bounds, this.#pixel, this.#home, this.#stand] = [bounds, pixel, home, maidSpot(bounds)];
    this.#night.setSize(bounds.w + 60, bounds.h + 60);
    this.#night.position.set(-30, -30);
    this.update(0);
  }

  /** She stands there with the card and nothing else to do. */
  get waits(): boolean {
    return this.#deed === 'caught';
  }

  /** What she came for is over. */
  get done(): boolean {
    return this.#deed === 'combo' || this.#deed === 'leave';
  }

  #begin(deed: Deed): void {
    [this.#deed, this.#age] = [deed, 0];
    this.update(0);
  }

  strike(): void {
    this.#begin('caught');
  }

  letGo(): void {
    this.card = null;
    this.#begin('leave');
  }

  /** The whole thing, with the last blow towards `aim`. */
  attack(aim: Way): void {
    this.#aim = aim;
    this.#begin('combo');
  }

  update(dt: number): void {
    this.#age += dt;
    this.#time += dt;
    this.flash = null;
    const age = this.#age;
    if (this.#calm) this.#fade(age);
    else if (this.#deed === 'dash') this.#dash(age);
    else if (this.#deed === 'caught') this.#hold(age);
    else if (this.#deed === 'combo') this.#fight(age);
    else this.#go(age);
    this.#haunt();
  }

  /** Without any fighting: she is there, and the card moves from her to its owner. */
  #fade(age: number): void {
    this.#her.place(this.#stand, 1, this.#pixel);
    this.#her.show('idle', 0);
    const there = this.#deed === 'dash' ? part(age, 0, DASH) : this.#deed === 'leave' ? 1 - part(age, 0, EFFECTS.release.leave / 1000) : this.#deed === 'combo' ? 1 - part(age, CALM.gone - 0.4, CALM.gone) : 1;
    this.root.alpha = there;
    this.#hang(HANG, 1);
  }

  /** The card at this point before her. */
  #hang([x, y]: readonly [number, number], way: Way): void {
    const size = MAID.size(this.#pixel);
    this.spot.x = this.#stand.x + way * x * size;
    this.spot.y = this.#stand.y + y * size;
  }

  #dash(age: number): void {
    const t = 1 - (1 - part(age, 0, DASH)) ** 3;
    const { x, y } = this.#home;
    this.#her.place({ x: lerp(x, this.#stand.x, t), y: lerp(y, this.#stand.y, t) }, x <= this.#stand.x ? 1 : -1, this.#pixel);
    this.#her.show('rising', 0);
    this.root.alpha = part(age, 0, 0.08);
    if (t < 0.97) this.#leaveGhost();
    // It comes from the deck, and is where her blade will be just when she swings.
    const from = deckSpot(this.#bounds);
    this.#hang(CONTACT, 1);
    const u = part(age, 0.04, 0.56);
    this.spot.x = lerp(from.x, this.spot.x, u);
    this.spot.y = lerp(from.y, this.spot.y, smooth(u));
  }

  #hold(age: number): void {
    const freeze = EFFECTS.parry.freeze / 1000;
    this.root.alpha = 1;
    this.#her.place(this.#stand, 1, this.#pixel);
    const swing = MAID.until('rising', PARRY) + Math.max(0, age - freeze);
    if (swing < MAID.until('rising')) this.#her.show('rising', MAID.at('rising', swing));
    else this.#her.idle(swing - MAID.until('rising'));
    this.#hang(age < freeze ? CONTACT : HANG, 1);
    if (age > freeze) this.spot.y += Math.sin(this.#time * 2.4) * 2.5;
    this.#impact(age, freeze, true);
  }

  #fight(age: number): void {
    const { blows, stop, thawed, gone } = this.#beats;
    // Time stands still at every blow, so her pictures fall behind the clock by that much.
    const lost = blows.reduce((sum, at, i) => sum + clamp(age - at, 0, i < 3 ? stop : thawed - at), 0);
    const picture = MAID.at('combo', age - lost);
    const way = picture < LEAP ? 1 : this.#aim;
    this.root.alpha = 1;
    this.#her.place(this.#stand, way, this.#pixel);
    this.#her.show('combo', picture);
    if (age > gone) this.#slip(part(age, gone, gone + EFFECTS.combo.leave / 1000));
    // Two blows knock it about, the third sends it up over her head, and the last one is waiting where it comes down.
    this.#hang(HANG, 1);
    const [first, second, third, last] = blows as [number, number, number, number];
    if (age < third) {
      this.spot.x += age < first ? 0 : age < second ? 12 : 4;
      this.spot.y += age < first ? 0 : age < second ? -8 : 7;
    } else {
      const { x, y } = this.spot;
      const u = part(age, third + stop, last);
      this.#hang(SMASH, this.#aim);
      const high = Math.max(0, Math.min(y, this.spot.y) - 54); // as far up as there is room for the whole card
      this.spot.x = lerp(x, this.spot.x, smooth(u));
      this.spot.y = lerp(y, this.spot.y, u) - high * 4 * u * (1 - u);
    }
    this.#impact(age - last, thawed - last, false);
  }

  #go(age: number): void {
    this.#slip(part(age, 0, EFFECTS.release.leave / 1000));
  }

  /** Off, back to where she came from. She is out of sight long before she gets there. */
  #slip(t: number): void {
    const { x, y } = this.#home;
    const far = t * t * 0.45;
    this.#her.place({ x: lerp(this.#stand.x, x, far), y: lerp(this.#stand.y, y, far) }, x >= this.#stand.x ? 1 : -1, this.#pixel);
    this.#her.show('rising', 0);
    this.#her.root.alpha = 1 - t;
    if (t < 1) this.#leaveGhost();
  }

  /**
   * The moment in which everything stands still, `age` seconds after the blow. White with black shapes, black with white ones, and
   * then the colours again, with a flash of steel where it hit. Only one of these pictures is bright, and only when `bright` says so.
   */
  #impact(age: number, freeze: number, bright: boolean): void {
    const on = age >= 0 && age < freeze + GLOW;
    const white = on && bright && age < 0.05;
    const black = on && !white && age < freeze * 0.65;
    const { x } = this.spot;
    const y = this.spot.y - this.spot.lift; // the card floats above its place
    this.#her.silhouette(white ? 'black' : black ? 'white' : null);
    this.flash = white ? [0.02, 0.01, 0.04] : black ? [1, 1, 1] : null;
    const fading = 1 - part(age, freeze, freeze + GLOW);
    this.#night.visible = this.#rays.visible = on;
    for (const g of this.#glint) g.visible = on && !white && age < freeze;
    if (!on) return;
    this.#night.tint = white ? 0xffffff : hex(C.ink);
    this.#night.alpha = white ? 1 : black ? 0.96 : 0.6 * fading;
    this.#rays.position.set(x, y);
    this.#rays.tint = hex(white ? C.ink : black ? C.white : SKILL_COLOUR.beLai);
    this.#rays.blendMode = white ? 'normal' : 'add';
    this.#rays.alpha = white ? 0.35 : black ? 0.55 : 0.7 * fading;
    this.#rays.rotation = white ? 0.1 : black ? 0.25 : 0.4;
    this.#rays.scale.set((this.#bounds.w / this.#rays.texture.width) * 1.6);
    const left = 1 - part(age, 0, freeze) * 0.8;
    this.#glint.forEach((g, i) => {
      g.position.set(x, y);
      g.setSize((i ? 90 : 230) * left, (i ? 4 : 5) * left + 1);
      g.rotation = i ? 0.9 : -0.65;
    });
  }

  #leaveGhost(): void {
    if (this.#time < this.#nextGhost) return;
    this.#nextGhost = this.#time + 0.035;
    const sprite = this.#her.echo();
    sprite.tint = hex(SKILL_COLOUR.beLai);
    this.root.addChildAt(sprite, this.root.getChildIndex(this.#her.root));
    this.#ghosts.push({ sprite, born: this.#time });
  }

  #haunt(): void {
    for (const g of this.#ghosts) g.sprite.alpha = 0.5 * (1 - part(this.#time, g.born, g.born + GHOST));
    while (this.#ghosts[0] && this.#time > this.#ghosts[0].born + GHOST) this.#ghosts.shift()!.sprite.destroy();
  }

  destroy(): void {
    this.root.destroy({ children: true });
  }
}
