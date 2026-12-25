/**
 * A player at the table, laid out like a Sanguosha hero card: uses left top
 * left, points as beads down the left edge and on a chip, name below, and under
 * it the time they have left. The host sits in a carved gold frame.
 * The card itself is one picture on a Slab, so it can tilt, flash and shake. Everything on it is pixel art, with a window for
 * the painting of whoever plays.
 */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import type { SeatStatus, SkillId } from '../../engine/index.ts';
import { SKILL_COLOUR } from './art/icons.ts';
import { pixels } from './art/light.ts';
import { C, hex } from './art/palette.ts';
import { Pix, textWidth } from './art/pix.ts';
import { PORTRAIT, portraitTexture } from './art/portraits.ts';
import { drawHeart, drawSwords, drawTalisman } from './art/props.ts';
import { vi } from '../i18n/vi.ts';
import { ScoreChip } from './scoreChip.ts';
import { Slab } from './slab.ts';
import { popIn } from './text.ts';

/** The frame, without the parts that hang over its edges. */
export const FRAME = { w: PORTRAIT.w + 8, h: PORTRAIT.h + 8 } as const;
const PAD = 22;
const TOP = 10;
const SHEET = { w: FRAME.w + PAD * 2, h: FRAME.h + TOP + 18 } as const;
const BAR = { w: FRAME.w + 8, h: 8 } as const;
const FONT = '16px "LastDeal Pixel"';

export interface SeatLook {
  name: string;
  portrait: string;
  bot: boolean;
  online: boolean;
  skill: SkillId | null;
  uses: number;
  points: number;
  goal: number;
  host: boolean;
  acting: boolean;
  battled: boolean;
  status: SeatStatus;
  bust: boolean;
  snapshot: boolean;
  /** Quỷ Nhập's paper on their forehead, a crush that you know of, and a duel to come. */
  talisman: boolean;
  crush: boolean;
  duel: boolean;
  /** Which way the name ribbon grows, so it never leaves the screen. */
  side: 'left' | 'center' | 'right';
}

const DIGITS: Record<string, string[]> = {
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
};

const CROWN = ['..k...k...k..', '.kyk.kyk.kyk.', '.kyykyyykyyk.', '.kyyyyyyyyyk.', '.kyryyryyryk.', '.kaaaaaaaaak.', '..kkkkkkkkk..'];
const GLINT = ['...w...', '...w...', '..www..', 'wwwwwww', '..www..', '...w...', '...w...'];

export function digits(p: Pix, x: number, y: number, n: number, colour: string): void {
  [...String(n)].forEach((d, i) => p.bitmap(x + i * 4, y, DIGITS[d]!, colour));
}

export class SeatView {
  readonly root = new Container();
  readonly slab: Slab;
  readonly #pix = new Pix(SHEET.w, SHEET.h);
  readonly #source = new CanvasSource({ resource: this.#pix.canvas, scaleMode: 'linear' });
  readonly #timer = new Container();
  readonly #burning = new Container();
  readonly #fill: Sprite;
  readonly #chip = new ScoreChip();
  readonly #glint: Sprite;
  /** Their painting has arrived. Until then the window is shut. */
  #open = false;
  #faceId = '';
  #key = '';
  look: SeatLook | null = null;

  constructor() {
    this.slab = new Slab(this.#source, SHEET.w, SHEET.h);
    const whole = [0, 0, SHEET.w, SHEET.h] as const;
    this.slab.frames(whole, whole, SHEET.w, SHEET.h);
    this.slab.float = 0.55;

    const bar = (w: number, h: number, colour: string, x: number, y: number): Sprite => {
      const s = new Sprite({ texture: Texture.WHITE, tint: hex(colour) });
      s.setSize(w, h);
      s.position.set(x, y);
      return s;
    };
    this.#fill = bar(BAR.w - 4, BAR.h - 4, C.jade, 0, 0);
    const shine = bar(BAR.w - 4, 1, C.white, 0, 0);
    shine.alpha = 0.5;
    this.#burning.addChild(this.#fill, shine);
    this.#burning.position.set(-BAR.w / 2 + 2, 2);
    this.#timer.addChild(bar(BAR.w, BAR.h, C.ink, -BAR.w / 2, 0), bar(BAR.w - 2, BAR.h - 2, C.plum, -BAR.w / 2 + 1, 1), this.#burning);
    this.#timer.y = FRAME.h / 2 + 10;
    this.#timer.visible = false;

    const star = new Pix(7, 7).bitmap(0, 0, GLINT, C.white, { w: C.white });
    this.#glint = new Sprite({ texture: pixels(star), anchor: 0.5 });
    this.#chip.root.y = 17;
    this.slab.root.addChildAt(this.#chip.behind, 0);
    this.slab.root.addChild(this.#glint, this.#timer, this.#chip.root);
    this.root.addChild(this.slab.root);
  }

  /** 1 is a full clock, 0 is out of time, null hides it. */
  timer(left: number | null): void {
    this.#timer.visible = left !== null;
    if (left === null) return;
    this.#burning.scale.x = left;
    this.#fill.tint = hex(left > 0.5 ? C.jade : left > 0.25 ? C.gold : C.red);
  }

  set(look: SeatLook): void {
    this.look = look;
    this.#chip.root.visible = look.goal > 0;
    if (look.goal > 0) this.#chip.set(look.points, look.goal, FRAME.w / 2 + 5);
    if (look.portrait !== this.#faceId) {
      this.#faceId = look.portrait;
      void portraitTexture(look.portrait).then((painting) => {
        if (this.#faceId !== look.portrait) return;
        this.slab.paint(painting, [PAD + 4, TOP + 4, PORTRAIT.w, PORTRAIT.h]);
        this.#open = true;
        this.#draw();
      });
    }
    const key = JSON.stringify(look);
    if (key === this.#key) return;
    this.#key = key;
    this.#draw();
  }

  #draw(): void {
    const look = this.look;
    if (!look) return;
    const p = this.#pix;
    p.ctx.clearRect(0, 0, p.w, p.h);
    const [fx, fy] = [PAD, TOP];
    const accent = look.skill ? SKILL_COLOUR[look.skill] : C.mauve;

    if (look.host) {
      this.#gild(p, fx, fy);
    } else {
      p.panel(fx, fy, FRAME.w, FRAME.h, C.ink, [3, 2, 1]);
      p.panel(fx + 1, fy + 1, FRAME.w - 2, FRAME.h - 2, look.acting ? C.cream : accent, [2, 1]);
    }
    p.rect(fx + 3, fy + 3, FRAME.w - 6, FRAME.h - 6, C.ink);
    const [px, py] = [fx + 4, fy + 4];
    if (this.#open) p.ctx.clearRect(px, py, PORTRAIT.w, PORTRAIT.h);
    if (!look.online || look.battled) p.rect(px, py, PORTRAIT.w, PORTRAIT.h, '#1a132699');

    if (look.goal > 0) this.#beads(p, px, py, look);
    this.#stamp(p, px, py, look);

    if (look.skill) {
      // Uses left, on a diamond in the colour of the skill. They can go above nine.
      const gem = (r: number, colour: string): Pix => p.shape(fx + 4 - r, fy + 5 - r, r * 2, r * 2, colour, (x, y) => Math.abs(x - r) + Math.abs(y - r) <= r);
      gem(13, C.ink);
      gem(11, look.uses > 0 ? accent : C.mauve);
      gem(8, C.ink);
      digits(p, fx + 5 - String(look.uses).length * 2, fy + 3, look.uses, look.uses > 0 ? C.cream : C.red);
      if (look.snapshot) p.panel(fx - 5, fy + 20, 13, 11, C.ink, [1]).rect(fx - 3, fy + 22, 9, 7, C.cream).rect(fx - 2, fy + 23, 7, 4, C.violet);
    }
    if (look.talisman) drawTalisman(p, px + 24, fy - 6);
    if (look.crush) drawHeart(p, fx + FRAME.w - 11, fy + 18);
    if (look.duel) drawSwords(p, fx + FRAME.w - 11, fy + 34);
    if (look.host) {
      p.panel(fx + FRAME.w - 26, fy - 5, 31, 20, C.ink, [2, 1]).panel(fx + FRAME.w - 25, fy - 4, 29, 18, C.gold, [1]).rect(fx + FRAME.w - 24, fy + 11, 27, 2, C.amber);
      p.text(fx + FRAME.w - 21, fy + 11, vi.table.hostBadge, C.wine);
    }
    this.#ribbon(p, fx, fy + FRAME.h - 9, look);
    this.#source.update();
  }

  /** The host's frame: twisted gold, a crown on top and a ruby on either side. */
  #gild(p: Pix, x: number, y: number): void {
    const [w, h] = [FRAME.w, FRAME.h];
    p.panel(x - 4, y - 4, w + 8, h + 8, C.ink, [3, 2, 1]).panel(x - 3, y - 3, w + 6, h + 6, C.gold, [2, 1]);
    p.shape(x - 2, y - 2, w + 4, h + 4, C.amber, (px, py) => (px + py) % 7 < 3);
    p.rect(x - 1, y - 3, w + 2, 1, C.cream).rect(x - 3, y - 1, 1, h + 2, C.cream);
    p.rect(x + w + 2, y - 1, 1, h + 2, C.brown).rect(x - 1, y + h + 2, w + 2, 1, C.brown);
    p.rect(x + 2, y + 2, w - 4, h - 4, C.brown);
    for (const side of [x - 4, x + w - 5]) {
      p.panel(side, y + 34, 9, 13, C.ink, [2, 1]).panel(side + 1, y + 35, 7, 11, C.gold, [1]).panel(side + 2, y + 37, 5, 7, C.red, [1]);
      p.rect(side + 3, y + 38, 1, 2, C.cream);
    }
    p.bitmap(x + w / 2 - 9, y - 9, CROWN, C.ink, { k: C.ink, y: C.gold, a: C.amber, r: C.red });
  }

  #beads(p: Pix, x: number, y: number, { points, goal }: SeatLook): void {
    const step = (PORTRAIT.h - 20) / goal;
    p.rect(x, y + 17, 8, PORTRAIT.h - 17, '#1a1326cc');
    for (let i = 0; i < goal; i++) {
      const top = Math.round(y + PORTRAIT.h - 1 - (i + 1) * step);
      const h = Math.max(2, Math.round(y + PORTRAIT.h - 1 - i * step) - top - 1);
      const on = i < points;
      p.rect(x + 2, top, 5, h, on ? (i >= goal - 5 ? C.gold : C.jade) : '#ffffff22');
      if (on) p.rect(x + 2, top, 2, 1, C.white);
    }
  }

  #stamp(p: Pix, x: number, y: number, look: SeatLook): void {
    const stamp: [string, string, string] | null = !look.online
      ? [vi.table.offline, C.ash, C.ink]
      : look.status === 'out'
        ? [vi.table.blackjack, C.gold, C.wine]
        : look.bust
          ? [vi.table.bust, C.red, C.cream]
          : look.battled
            ? [vi.table.battled, C.mauve, C.cream]
            : look.status === 'stood'
              ? [vi.table.stood, C.sky, C.ink]
              : null;
    if (!stamp) return;
    const [text, back, front] = stamp;
    const low = look.online; // below her face, where the points cover its end. RỚT MẠNG is too long for that
    const top = y + (low ? 55 : 28);
    const room = low && look.goal > 0 ? PORTRAIT.w - 14 : PORTRAIT.w;
    p.rect(x, top, PORTRAIT.w, 19, C.ink).rect(x, top + 1, PORTRAIT.w, 17, back);
    p.rect(x, top + 1, PORTRAIT.w, 1, '#ffffff66').rect(x, top + 16, PORTRAIT.w, 2, '#00000033');
    p.text(Math.round(x + (room - textWidth(p.ctx, text, FONT)) / 2), top + 15, text, front);
  }

  #ribbon(p: Pix, x: number, y: number, { name, side, acting, host }: SeatLook): void {
    const w = Math.max(FRAME.w - 8, Math.ceil(textWidth(p.ctx, name, FONT)) + 11);
    const left = { left: x + 1, center: x + Math.round((FRAME.w - w) / 2), right: x + FRAME.w - w - 1 }[side];
    p.panel(left, y, w, 20, C.ink, [2, 1]);
    const [back, shade] = acting ? [C.gold, C.amber] : host ? [C.wine, C.gold] : [C.plum, C.night];
    p.panel(left + 1, y + 1, w - 2, 18, back, [1]).rect(left + 2, y + (host && !acting ? 17 : 16), w - 4, host && !acting ? 1 : 2, shade);
    if (host && !acting) p.rect(left + 2, y + 1, w - 4, 1, C.gold);
    p.text(Math.round(left + (w - textWidth(p.ctx, name, FONT)) / 2), y + 15, name, acting ? C.ink : C.cream);
  }

  update(dt: number, time: number): void {
    this.slab.update(dt, time);
    this.#chip.update(dt, time + this.slab.phase);
    this.#twinkle(time + this.slab.phase);
  }

  /** Light catching the gold, somewhere else along the frame every time. */
  #twinkle(time: number): void {
    const beat = time * 0.9;
    const t = beat % 1;
    this.#glint.visible = this.look?.host === true && t < 0.5;
    if (!this.#glint.visible) return;
    const spin = Math.floor(beat) * 2.4; // the golden angle, so neighbours in time are far apart
    const [x, y] = [Math.cos(spin), Math.sin(spin)];
    const reach = Math.max(Math.abs(x), Math.abs(y)); // from a circle out to the rectangle
    this.#glint.position.set((x / reach) * (FRAME.w / 2 + 1), (y / reach) * (FRAME.h / 2 + 1) - 4);
    this.#glint.scale.set(popIn(Math.sin(t * 2 * Math.PI)));
    this.#glint.rotation = t * 1.5;
  }
}
