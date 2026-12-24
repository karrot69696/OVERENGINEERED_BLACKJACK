/** The marker that floats over whoever's turn it is. */
import { Container, Sprite } from 'pixi.js';
import { vi } from '../i18n/vi.ts';
import { pixels } from './art/light.ts';
import { C } from './art/palette.ts';
import { Pix, textWidth } from './art/pix.ts';
import { turnSpot, type Bounds, type Place } from './layout.ts';
import { popIn } from './text.ts';

const H = 18;
const ARROW = { w: 13, h: 7 } as const;

const sprite = (p: Pix): Sprite => {
  const s = new Sprite(pixels(p));
  s.pivot.set(Math.floor(p.w / 2), 0);
  return s;
};

export class TurnTag {
  readonly root = new Container({ visible: false });
  readonly #plate: Sprite;
  readonly #arrow: Sprite;
  readonly #width: number;
  #place: Place | null = null;
  #below = false;
  #y = 0;
  #age = 0;

  constructor() {
    const text = vi.table.turnTag;
    this.#width = Math.ceil(textWidth(new Pix(1, 1).ctx, text, '16px "LastDeal Pixel"')) + 14;
    const plate = new Pix(this.#width, H)
      .panel(0, 0, this.#width, H, C.ink)
      .panel(1, 1, this.#width - 2, H - 2, C.gold, [1])
      .rect(2, 1, this.#width - 4, 1, C.cream)
      .rect(2, H - 3, this.#width - 4, 1, C.amber)
      .text(7, 14, text, C.ink);
    const wedge = (p: Pix, y: number, w: number, colour: string): void => {
      for (let i = 0; w - i * 2 > 0; i++) p.rect((ARROW.w - w) / 2 + i, y + i, w - i * 2, 1, colour);
    };
    const arrow = new Pix(ARROW.w, ARROW.h);
    wedge(arrow, 0, ARROW.w, C.ink);
    wedge(arrow, 0, ARROW.w - 4, C.amber);
    this.#plate = sprite(plate);
    this.#arrow = sprite(arrow);
    this.root.addChild(this.#plate, this.#arrow);
    this.root.eventMode = 'none';
  }

  /** Points at someone, or at nobody. */
  show(place: Place | null, b: Bounds): void {
    if (place !== this.#place) this.#age = 0; // it pops up again at the next player
    this.#place = place;
    this.root.visible = place !== null;
    if (!place) return;
    const { x, y, below, shift } = turnSpot(place, this.#width, b);
    this.root.x = Math.round(x);
    [this.#y, this.#below] = [y, below];
    this.#plate.position.set(Math.round(shift), below ? ARROW.h - 2 : -H - ARROW.h + 2);
    this.#arrow.y = below ? ARROW.h : -ARROW.h;
    this.#arrow.scale.y = below ? -1 : 1;
  }

  update(dt: number): void {
    if (!this.root.visible) return;
    this.#age += dt;
    // Slow and never touching the player: it only ever drifts away from them and back.
    const drift = (1 - Math.cos(this.#age * 2.4)) * 2;
    this.root.y = this.#y + (this.#below ? drift : -drift);
    this.root.scale.set(popIn(this.#age / 0.3));
  }
}
