/**
 * A player at the table, laid out like a Sanguosha hero card: skill crest top
 * left, dealer badge top right, points as beads down the left edge, name below.
 * The whole card is one picture on a Slab, so it can tilt, flash and shake.
 */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import type { SeatStatus, SkillId } from '../../engine/index.ts';
import { icon, SKILL_COLOUR, SKILL_TILE } from './art/icons.ts';
import { C, hex } from './art/palette.ts';
import { Pix, textWidth } from './art/pix.ts';
import { portrait, PORTRAIT } from './art/portraits.ts';
import { vi } from '../i18n/vi.ts';
import { Slab } from './slab.ts';

/** The frame, without the parts that hang over its edges. */
export const FRAME = { w: PORTRAIT.w + 8, h: PORTRAIT.h + 8 } as const;
const PAD = 22;
const SHEET = { w: FRAME.w + PAD * 2, h: FRAME.h + 20 } as const;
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
  /** Which way the name ribbon grows, so it never leaves the screen. */
  side: 'left' | 'center' | 'right';
}

const DIGITS: Record<string, string[]> = {
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
};

export function digits(p: Pix, x: number, y: number, n: number, colour: string): void {
  [...String(n)].forEach((d, i) => p.bitmap(x + i * 4, y, DIGITS[d]!, colour));
}

export class SeatView {
  readonly root = new Container();
  readonly slab: Slab;
  readonly #pix = new Pix(SHEET.w, SHEET.h);
  readonly #source = new CanvasSource({ resource: this.#pix.canvas, scaleMode: 'linear' });
  readonly #timer = new Container();
  readonly #fill: Sprite;
  #face: HTMLCanvasElement | null = null;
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
    this.#fill = bar(FRAME.w - 4, 3, C.jade, -FRAME.w / 2 + 2, 1);
    this.#timer.addChild(bar(FRAME.w, 5, C.ink, -FRAME.w / 2, 0), this.#fill);
    this.#timer.y = FRAME.h / 2 + 11;
    this.#timer.visible = false;
    this.slab.root.addChild(this.#timer);
    this.root.addChild(this.slab.root);
  }

  /** 1 is a full clock, 0 is out of time, null hides it. */
  timer(left: number | null): void {
    this.#timer.visible = left !== null;
    if (left === null) return;
    this.#fill.width = Math.max(0, (FRAME.w - 4) * left);
    this.#fill.tint = hex(left > 0.5 ? C.jade : left > 0.25 ? C.gold : C.red);
  }

  set(look: SeatLook): void {
    this.look = look;
    if (look.portrait !== this.#faceId) {
      this.#faceId = look.portrait;
      void portrait(look.portrait).then((art) => {
        if (this.#faceId !== look.portrait) return;
        this.#face = art;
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
    const [fx, fy] = [PAD, 6];
    const accent = look.skill ? SKILL_COLOUR[look.skill] : C.mauve;

    p.panel(fx, fy, FRAME.w, FRAME.h, C.ink, [3, 2, 1]);
    p.panel(fx + 1, fy + 1, FRAME.w - 2, FRAME.h - 2, look.acting ? C.gold : accent, [2, 1]);
    p.rect(fx + 3, fy + 3, FRAME.w - 6, FRAME.h - 6, C.ink);
    const [px, py] = [fx + 4, fy + 4];
    if (this.#face) p.ctx.drawImage(this.#face, px, py);
    if (!look.online || look.battled) p.rect(px, py, PORTRAIT.w, PORTRAIT.h, '#1a132699');

    if (look.goal > 0) this.#beads(p, px, py, look);
    this.#stamp(p, px, py, look);

    if (look.skill) {
      p.panel(fx - 5, fy - 5, 24, 24, C.ink, [2, 1]).panel(fx - 4, fy - 4, 22, 22, accent, [1]).panel(fx - 2, fy - 2, 18, 18, SKILL_TILE[look.skill]);
      p.draw(icon(look.skill), fx - 1, fy - 1);
      // Uses left, tucked under the crest.
      const w = String(look.uses).length * 4 + 5;
      p.panel(fx + 19 - w, fy + 12, w, 9, C.ink, [1]);
      digits(p, fx + 22 - w, fy + 14, look.uses, look.uses > 0 ? C.cream : C.red);
      if (look.snapshot) p.panel(fx - 5, fy + 20, 13, 11, C.ink, [1]).rect(fx - 3, fy + 22, 9, 7, C.cream).rect(fx - 2, fy + 23, 7, 4, C.violet);
    }
    if (look.host) {
      p.panel(fx + FRAME.w - 26, fy - 5, 31, 20, C.ink, [2, 1]).panel(fx + FRAME.w - 25, fy - 4, 29, 18, C.gold, [1]).rect(fx + FRAME.w - 24, fy + 11, 27, 2, C.amber);
      p.text(fx + FRAME.w - 21, fy + 11, vi.table.hostBadge, C.wine);
    }
    this.#ribbon(p, fx, fy + FRAME.h - 9, look);
    this.#source.update();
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
    const text = String(points);
    const w = textWidth(p.ctx, text, FONT) + 7;
    p.panel(x + 9, y + PORTRAIT.h - 26, w, 15, C.ink, [1]).panel(x + 10, y + PORTRAIT.h - 25, w - 2, 13, C.gold, [1]);
    p.text(x + 13, y + PORTRAIT.h - 14, text, C.ink);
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
    const top = y + 33;
    p.rect(x, top, PORTRAIT.w, 19, C.ink).rect(x, top + 1, PORTRAIT.w, 17, back);
    p.rect(x, top + 1, PORTRAIT.w, 1, '#ffffff66').rect(x, top + 16, PORTRAIT.w, 2, '#00000033');
    p.text(Math.round(x + (PORTRAIT.w - textWidth(p.ctx, text, FONT)) / 2), top + 15, text, front);
  }

  #ribbon(p: Pix, x: number, y: number, { name, side, acting }: SeatLook): void {
    const w = Math.max(FRAME.w - 8, Math.ceil(textWidth(p.ctx, name, FONT)) + 11);
    const left = { left: x + 1, center: x + Math.round((FRAME.w - w) / 2), right: x + FRAME.w - w - 1 }[side];
    p.panel(left, y, w, 20, C.ink, [2, 1]);
    p.panel(left + 1, y + 1, w - 2, 18, acting ? C.gold : C.plum, [1]).rect(left + 2, y + 16, w - 4, 2, acting ? C.amber : C.night);
    p.text(Math.round(left + (w - textWidth(p.ctx, name, FONT)) / 2), y + 15, name, acting ? C.ink : C.cream);
  }

  update(dt: number, time: number): void {
    this.slab.update(dt, time);
  }
}
