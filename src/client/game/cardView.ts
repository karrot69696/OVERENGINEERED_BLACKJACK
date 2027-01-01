/** One card on screen: a Slab that knows which face it carries and the tags pinned to it. */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import { faceKey, type Face, type TableCard } from '../../engine/index.ts';
import { CARD, drawCardSheet, RANK_TEXT, type CardSheet, type CardSize } from './art/cards.ts';
import { C, hex } from './art/palette.ts';
import { contract, glow, knot, star } from './art/props.ts';
import { vi } from '../i18n/vi.ts';
import { isCalm } from '../settings.ts';
import { SKILL_COLOUR } from './art/icons.ts';
import { SUIT_COLOUR } from './art/suits.ts';
import { Slab } from './slab.ts';
import { PixelText } from './text.ts';

let sheet: CardSheet | undefined;
let source: CanvasSource | undefined;

/** What lies on top of what. */
const LAYER = { cross: 0, thread: 1, worth: 2, memo: 3, bonus: 4, pooled: 5, heart: 6 } as const;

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
  /** What the note says. */
  #noted: string | null = null;
  /** Lừa Đảo: this one cannot go into the next pool. */
  #pooled: PixelText | null = null;
  /** Which card of the table it is right now. */
  id = 0;
  #tags = new Container({ sortableChildren: true });
  /** Biến Hình's ace: the light behind it, and what glitters around it. */
  #shine: { halo: Sprite; glints: Sprite[] } | null = null;
  /** Xoá Sổ: a cross over the card, under everything else that is on it, and what it is worth now. */
  #struck: { cross: Container; worth: Container } | null = null;
  /** Giao Kèo: one sticker for every contract, and when the last of them was slapped on. */
  #hearts: Sprite[] = [];
  #slapped = -Infinity;
  /** Duyên, from Tiên Tri: a red thread around the card. Everyone sees it, on either side. */
  #thread: { root: Container; edge: Sprite; line: Sprite; knot: Sprite } | null = null;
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
    this.#fake(card.fake === true);
    if (card.face) this.face = card.face;
    this.turn(card.face !== null && (own || card.faceUp), delay);
    this.slab.foil = card.bonus !== 0 ? 1 : card.fake && !isCalm() ? 0.6 : 0;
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
    const fake = this.#shine !== null;
    const key = `${this.size}${this.#face ? this.#face.rank + this.#face.suit : ''}${fake}`;
    if (key === this.#shown) return;
    this.#shown = key;
    const front = sheet!.frame(this.#face, this.size, fake);
    this.slab.frames(front, sheet!.frame(null, this.size, fake), front[2], front[3]);
    if (this.root.eventMode === 'static') this.slab.interactive();
  }

  #fake(on: boolean): void {
    if (on === (this.#shine !== null)) return;
    if (!on) {
      for (const s of [this.#shine!.halo, ...this.#shine!.glints]) s.destroy();
      this.#shine = null;
    } else {
      const halo = this.root.addChildAt(new Sprite({ texture: glow(), anchor: 0.5, tint: hex(C.pink), blendMode: 'add' }), 0);
      const glints = Array.from({ length: isCalm() ? 0 : 3 }, () => this.root.addChild(new Sprite({ texture: star(), anchor: 0.5, tint: hex(C.cream) })));
      this.#shine = { halo, glints };
    }
    this.#frames();
  }

  #glitter(time: number): void {
    if (!this.#shine) return;
    const { halo, glints } = this.#shine;
    const { w, h } = CARD[this.size];
    const t = time + this.slab.phase;
    const up = Math.cos(this.slab.flip.x) > 0;
    halo.setSize(w * 1.46, h * 1.34);
    halo.alpha = this.slab.dissolve > 0 ? 0 : (up ? 0.75 : 0.4) + (isCalm() ? 0 : Math.sin(t * 1.6) * 0.12);
    glints.forEach((g, i) => {
      const age = (t * 0.32 + i / 3) % 1;
      const lane = Math.floor(t * 0.32 + i / 3) * 2.4 + i * 2.1; // somewhere else every time
      g.position.set(Math.cos(lane) * w * 0.52, h * 0.5 * Math.sin(lane) - age * 12);
      const size = Math.sin(age * Math.PI) * (this.size === 'big' ? 8 : 6);
      g.visible = this.slab.dissolve === 0 && size > 1.5;
      g.setSize(size);
    });
  }

  tie(on: boolean): void {
    if (on === (this.#thread !== null)) return;
    if (!on) {
      this.#thread!.root.destroy({ children: true });
      this.#thread = null;
      return;
    }
    const root = this.#tags.addChild(new Container({ zIndex: LAYER.thread }));
    const [edge, line] = [C.wine, '#ff3b52'].map((tint) => root.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(tint), anchor: 0.5 }))) as [Sprite, Sprite];
    this.#thread = { root, edge, line, knot: root.addChild(new Sprite({ texture: knot(), anchor: 0.5 })) };
  }

  #tag(card: TableCard, own: boolean): void {
    this.tie(card.fate === true);
    if (card.zero && !this.#struck) this.#struck = { cross: this.#tags.addChild(new Container({ zIndex: LAYER.cross })), worth: this.#tags.addChild(new Container({ zIndex: LAYER.worth })) };
    if (!card.zero && this.#struck) {
      for (const part of Object.values(this.#struck)) part.destroy({ children: true });
      this.#struck = null;
    }
    const count = card.deals?.length ?? 0;
    while (this.#hearts.length > count) this.#hearts.pop()!.destroy();
    while (this.#hearts.length < count) this.#hearts.push(this.#tags.addChild(new Sprite({ texture: contract[this.size](), anchor: 0.5, zIndex: LAYER.heart + this.#hearts.length })));
    if (card.bonus !== 0) {
      if (!this.#bonus) {
        this.#bonus = this.#tags.addChild(new PixelText(''));
        this.#bonus.zIndex = LAYER.bonus;
      }
      if (card.bonus > 0) this.#bonus.set(`+${card.bonus}`, C.gold);
      else this.#bonus.set(String(card.bonus), C.red);
    } else if (this.#bonus) {
      this.#bonus.destroy({ children: true });
      this.#bonus = null;
    }
    const marked = card.pooled === true && own;
    if (marked && !this.#pooled) {
      this.#pooled = this.#tags.addChild(new PixelText(vi.table.pooled, { colour: SKILL_COLOUR.daoLua, maxWidth: 58 }));
      this.#pooled.zIndex = LAYER.pooled;
    }
    if (!marked && this.#pooled) {
      this.#pooled.destroy({ children: true });
      this.#pooled = null;
    }
    // A face-down card you have seen before keeps a note of what it is.
    const noted = card.face && !card.faceUp && !own ? card.face : null;
    const note = noted && `${faceKey(noted)}${card.fake ? '*' : ''}`;
    if (note !== this.#noted) {
      this.#memo?.destroy({ children: true });
      this.#memo = null;
      this.#noted = note;
    }
    if (noted) {
      if (!this.#memo) {
        const plate = new Sprite({ texture: Texture.WHITE, tint: hex(C.cream), anchor: 0.5 });
        plate.setSize(noted.rank === 10 ? 16 : 12, 13);
        const text = new PixelText(RANK_TEXT[noted.rank], { colour: card.fake ? '#8a3dff' : SUIT_COLOUR[noted.suit], edge: C.cream });
        text.y = 1;
        this.#memo = this.#tags.addChild(new Container({ zIndex: LAYER.memo }));
        this.#memo.addChild(plate, text);
      }
    } else if (this.#memo) {
      this.#memo.destroy({ children: true });
      this.#memo = null;
    }
  }

  /** Drawn again when the card changes its size, so that the lines stay as thin as they are. */
  #crossed: CardSize | null = null;
  #cross(): void {
    if (!this.#struck) return void (this.#crossed = null);
    if (this.#crossed === this.size) return;
    this.#crossed = this.size;
    const { cross, worth } = this.#struck;
    for (const old of [...cross.removeChildren(), ...worth.removeChildren()]) old.destroy({ children: true });
    const { w, h } = CARD[this.size];
    const big = this.size === 'big';
    const bar = (tint: string, thick: number, way: number): void => {
      const line = cross.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(tint), anchor: 0.5, rotation: way * Math.atan2(h, w) }));
      line.setSize(Math.hypot(w, h) * (big ? 0.66 : 0.62), thick); // the rank in the corner can still be read
    };
    for (const way of [-1, 1]) bar(C.ink, big ? 6 : 4, way);
    for (const way of [-1, 1]) bar(C.red, big ? 3 : 2, way);
    const plate = worth.addChild(new Sprite({ texture: Texture.WHITE, tint: hex(C.ink), anchor: 0.5 }));
    plate.setSize(big ? 18 : 11, big ? 17 : 13);
    worth.addChild(new PixelText('0', { colour: C.red }));
  }

  /** Somebody has just put a contract on it. */
  slap(): void {
    this.#slapped = this.#clock;
  }

  /**
   * Cards lie on top of each other, and then only the left side of most of them can be seen. So every mark has a place of its own there, from the top to
   * the bottom: what the card is, the contract, the thread, and the points. The cross lies under all of them.
   */
  #place(): void {
    const { w, h } = CARD[this.size];
    const big = this.size === 'big';
    this.#memo?.position.set(big ? 0 : 9 - w / 2, 8 - h / 2);
    this.#struck?.worth.position.set(big ? 4 : 1, big ? -3 : -1);
    this.#hearts.forEach((heart, i) => {
      heart.texture = contract[this.size]();
      const age = i === this.#hearts.length - 1 ? this.#clock - this.#slapped : Infinity;
      // Down on the card, flat for a moment, and then it has its shape.
      const size = age < 0.1 ? 2.2 - age * 13 : age < 0.3 ? 0.9 + Math.sin((age - 0.1) * 16) * 0.16 : 1;
      heart.scale.set(size);
      heart.rotation = -0.2 + i * 0.42;
      heart.position.set((big ? 8 : 4) - w / 2 + i * (big ? 7 : 5), (big ? -5 : -3) + i * (big ? 5 : 3));
    });
    if (this.#thread) {
      const { root, edge, line, knot } = this.#thread;
      root.y = big ? 14 : 7;
      edge.setSize(w - 2, 4);
      line.setSize(w - 2, 2);
      knot.x = 8 - w / 2;
    }
    this.#bonus?.position.set(Math.max(9, this.#bonus.wide / 2 + 1) - w / 2, h / 2 - 7);
    this.#pooled?.position.set(0, -4); // clear of your total, which lies over the upper edge
  }

  update(dt: number, time: number): void {
    this.#clock += dt;
    const side = this.#faceUp || this.#clock < this.#glanceEnd ? 0 : Math.PI;
    if (this.slab.flip.to !== side && this.#clock >= this.#flipAt) {
      this.slab.flip.to = side;
      this.slab.lift.kick(140);
    }
    this.slab.update(dt, time);
    this.#cross();
    this.#place();
    this.#glitter(time);
    this.#tags.visible = this.slab.dissolve === 0 && this.slab.flash.amount < 0.85; // nothing but its shape while it is all one colour
  }

  destroy(): void {
    this.slab.destroy();
  }
}
