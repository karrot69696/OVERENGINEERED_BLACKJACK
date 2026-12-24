/** One card on screen: a Slab that knows which face it carries and the tags pinned to it. */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import type { Face, TableCard } from '../../engine/index.ts';
import { CARD, drawCardSheet, RANK_TEXT, type CardSheet, type CardSize } from './art/cards.ts';
import { C, hex } from './art/palette.ts';
import { SUIT_COLOUR } from './art/suits.ts';
import { Slab } from './slab.ts';
import { PixelText } from './text.ts';

let sheet: CardSheet | undefined;
let source: CanvasSource | undefined;

export interface Spot {
  x: number;
  y: number;
  angle?: number;
  size?: CardSize;
  scale?: number;
  lift?: number;
}

export class CardView {
  readonly slab: Slab;
  readonly root: Container;
  size: CardSize = 'small';
  hovered = false;
  /** Where the layout wants it, before hovering lifts it. */
  spot: Spot = { x: 0, y: 0 };
  #face: Face | null = null;
  #shown = '';
  #faceUp = false;
  #bonus: PixelText | null = null;
  #memo: Container | null = null;
  #tags = new Container();
  #flipAt = 0;
  #glanceEnd = 0;
  #clock = 0;

  constructor(at: { x: number; y: number }, size: CardSize = 'small') {
    sheet ??= drawCardSheet();
    source ??= new CanvasSource({ resource: sheet.canvas, scaleMode: 'linear' });
    this.slab = new Slab(source, 1, 1);
    this.slab.x.snap(at.x);
    this.slab.y.snap(at.y);
    this.slab.flip.snap(Math.PI);
    this.root = this.slab.root;
    this.root.addChild(this.#tags);
    this.size = size;
    this.#frames();
  }

  get face(): Face | null {
    return this.#face;
  }

  set face(face: Face | null) {
    this.#face = face;
    this.#frames();
  }

  /** `own` cards are shown to you even though the rest of the table sees a back. */
  show(card: TableCard, own: boolean, delay = 0): void {
    if (card.face) this.face = card.face;
    this.turn(card.face !== null && (own || card.faceUp), delay);
    this.slab.foil = card.bonus > 0 ? 1 : 0;
    this.#tag(card, own);
  }

  /** Turn over, now or after a moment. Asking again only matters if it has not started and should wait. */
  turn(up: boolean, delay = 0): void {
    const waiting = this.#flipAt >= this.#clock;
    if (up === this.#faceUp && !(waiting && delay > 0)) return;
    this.#faceUp = up;
    this.#flipAt = this.#clock + delay;
  }

  /** Let its owner see the face for a moment without turning it for good. */
  glance(seconds: number): void {
    this.#glanceEnd = this.#clock + seconds;
  }

  go(spot: Spot): void {
    this.spot = spot;
    const size = spot.size ?? 'small';
    if (size !== this.size) {
      // Change artwork without a visible jump, then let the spring grow or shrink it.
      this.slab.scale.x *= CARD[this.size].w / CARD[size].w;
      this.size = size;
      this.#frames();
    }
    this.#aim();
  }

  /** In its place, give or take a wobble. */
  get landed(): boolean {
    const { x, y } = this.slab;
    return Math.hypot(x.to - x.x, y.to - y.x) < 12;
  }

  hover(on: boolean): void {
    if (on === this.hovered) return;
    this.hovered = on;
    if (on) this.slab.juice(0.35);
    else [this.slab.tiltX.to, this.slab.tiltY.to] = [0, 0];
    this.#aim();
  }

  /** Lean towards the pointer. Both values run from -1 to 1 across the card. */
  lean(dx: number, dy: number): void {
    this.slab.tiltX.to = -dy * 0.38;
    this.slab.tiltY.to = dx * 0.42;
  }

  #aim(): void {
    const { x, y, angle = 0, scale = 1, lift = 0 } = this.spot;
    const raise = this.hovered && this.size === 'big' ? 10 : 0;
    this.slab.x.to = x;
    this.slab.y.to = y;
    this.slab.angle.to = angle;
    this.slab.scale.to = scale * (this.hovered ? 1.06 : 1);
    this.slab.lift.to = lift + raise;
  }

  #frames(): void {
    const key = `${this.size}${this.#face ? this.#face.rank + this.#face.suit : ''}`;
    if (key === this.#shown) return;
    this.#shown = key;
    const front = sheet!.frame(this.#face, this.size);
    this.slab.frames(front, sheet!.frame(null, this.size), front[2], front[3]);
    if (this.root.eventMode === 'static') this.slab.interactive();
  }

  #tag(card: TableCard, own: boolean): void {
    if (card.bonus !== 0) {
      this.#bonus ??= this.#tags.addChild(new PixelText(''));
      if (card.bonus > 0) this.#bonus.set(`+${card.bonus}`, C.gold);
      else this.#bonus.set(String(card.bonus), C.red);
    } else if (this.#bonus) {
      this.#bonus.destroy({ children: true });
      this.#bonus = null;
    }
    // A face-down card you have seen before keeps a note of what it is.
    const noted = card.face && !card.faceUp && !own ? card.face : null;
    if (noted) {
      if (!this.#memo) {
        const plate = new Sprite({ texture: Texture.WHITE, tint: hex(C.cream), anchor: 0.5 });
        plate.setSize(18, 15);
        const text = new PixelText(RANK_TEXT[noted.rank], { colour: SUIT_COLOUR[noted.suit], edge: C.cream });
        text.y = 1;
        this.#memo = this.#tags.addChild(new Container());
        this.#memo.addChild(plate, text);
      }
    } else if (this.#memo) {
      this.#memo.destroy({ children: true });
      this.#memo = null;
    }
  }

  update(dt: number, time: number): void {
    this.#clock += dt;
    const side = this.#faceUp || this.#clock < this.#glanceEnd ? 0 : Math.PI;
    if (this.slab.flip.to !== side && this.#clock >= this.#flipAt) {
      this.slab.flip.to = side;
      this.slab.lift.kick(140);
    }
    this.slab.update(dt, time);
    const { w, h } = CARD[this.size];
    this.#bonus?.position.set(9 - w / 2, h / 2 - 7); // the one corner that the next card never covers
    this.#memo?.position.set(0, -h / 2 + 9);
    this.#tags.visible = this.slab.dissolve === 0;
  }

  destroy(): void {
    this.slab.destroy();
  }
}
