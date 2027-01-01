/**
 * A player at the table, laid out like a Sanguosha hero card: uses left top
 * left, points as beads down the left edge and on a chip, name below, and under
 * it the time they have left. The host sits in a carved gold frame.
 * The card itself is one picture on a Slab, so it can tilt, flash and shake. Everything on it is pixel art, with a window for
 * the painting of whoever plays.
 */
import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import type { Flaw, SeatStatus, SkillId } from '../../engine/index.ts';
import { SKILL_COLOUR } from './art/icons.ts';
import { pixels } from './art/light.ts';
import { ember, puff } from './art/figure.ts';
import { C, hex } from './art/palette.ts';
import { Pix, textWidth } from './art/pix.ts';
import { PORTRAIT, portraitTexture } from './art/portraits.ts';
import { drawHeart, drawTalisman } from './art/props.ts';
import { brush, chance, wreck, type Box, type Wreck } from './art/wreck.ts';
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
/** A picture of the whole portrait with everything that hangs over its edges, but without the name. The frame is in the middle of it. */
export const SHOT = { w: FRAME.w + 16, h: FRAME.h + 20 } as const;
/** How far the middle of the frame is above the middle of the slab. */
export const RAISED = SHEET.h / 2 - TOP - FRAME.h / 2;
/** How a wreck hangs in its seat. */
export const ASKEW = 0.07;
/** Art pixels for a pixel of the owner's demo. */
const DEMO = SHOT.w / 254;

export interface SeatLook {
  name: string;
  portrait: string;
  ai: boolean;
  online: boolean;
  skill: SkillId | null;
  uses: number;
  points: number;
  goal: number;
  host: boolean;
  acting: boolean;
  battled: boolean;
  status: SeatStatus;
  /** A Xì bành. This stays on when they have been battled, because it still keeps every skill away. */
  invincible: boolean;
  /** Of a hand that everybody can see: a Xì dách that has yet to be battled, or too many points, or too few. */
  blackjack: boolean;
  flaw: Flaw | null;
  snapshot: boolean;
  /** Quỷ Nhập's papers on their forehead, and a crush that you know of. */
  talisman: number;
  crush: boolean;
  /** Tố Giác's girl has taken the portrait and left an empty place, or it has come back from her in pieces. */
  state: 'whole' | 'taken' | 'wrecked';
  /** Which way the name ribbon grows, so it never leaves the screen. */
  side: 'left' | 'center' | 'right';
}

/** What there is to draw of a seat. */
interface Parts {
  /** The frame, with a window for the painting. */
  card: boolean;
  /** What changes during a round, and has to stay readable. */
  signs: boolean;
  ribbon: boolean;
}

/** The portrait as it was, only what is on top of it, where its frame is in these pictures, and what becomes of it. */
export type Pieces = Wreck & { whole: HTMLCanvasElement; signs: HTMLCanvasElement; box: Box };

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
  readonly #glow = new Sprite({ anchor: 0.5, y: -RAISED, rotation: ASKEW, visible: false });
  readonly #fumes = Array.from({ length: 10 }, () => new Sprite({ anchor: 0.5, visible: false }));
  /** Their painting, once it has arrived. Until then the window is shut. */
  #painting: Texture | null = null;
  /** The remains of their portrait, on a sheet as large as this one. */
  #remains: Texture | null = null;
  #broken: { key: string; pieces: Pieces } | null = null;
  /** For how many seconds it has been smoking. */
  #smoking = 0;
  /** Screen pixels per art pixel, for pictures of the portrait, and what the remains were painted for. */
  detail = 3;
  #sharp = 0;
  /** For somebody who asked for less motion nothing smokes. */
  calm = false;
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
    this.#fumes.forEach((s, i) => (s.texture = i < 6 ? puff() : ember()));
    this.slab.root.addChild(this.#glow, this.#glint, this.#timer, this.#chip.root, ...this.#fumes);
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
    const before = this.look?.state ?? null;
    this.look = look;
    this.#chip.root.visible = this.#chip.behind.visible = look.goal > 0 && look.state !== 'taken';
    if (look.goal > 0) this.#chip.set(look.points, look.goal, FRAME.w / 2 + 5);
    if (look.portrait !== this.#faceId) {
      this.#faceId = look.portrait;
      void portraitTexture(look.portrait).then((painting) => {
        if (this.#faceId !== look.portrait) return;
        this.#painting = painting;
        this.#dress();
        this.#draw();
      });
    }
    if (look.state !== before || (look.state === 'wrecked' && this.detail !== this.#sharp)) {
      if (look.state !== before) this.#smoking = before === 'taken' ? 0 : 60; // somebody who has just sat down finds it cold
      if (before === 'wrecked' && look.state === 'whole') this.slab.hit([1, 1, 1], 0.8); // as good as new
      this.#dress();
    }
    const key = JSON.stringify(look);
    if (key === this.#key) return;
    this.#key = key;
    this.#draw();
  }

  /** The painting behind the window, or what is left of the whole card. */
  #dress(): void {
    const wrecked = this.look?.state === 'wrecked';
    const old = this.#remains;
    this.#remains = null;
    if (wrecked) {
      const { burnt, glow } = this.pieces();
      this.#sharp = this.detail;
      const d = burnt.width / SHOT.w;
      const g = brush(SHEET.w * d, SHEET.h * d);
      g.translate((PAD + FRAME.w / 2) * d, (TOP + FRAME.h / 2) * d);
      g.rotate(ASKEW);
      g.drawImage(burnt, -burnt.width / 2, -burnt.height / 2);
      this.#remains = new Texture({ source: new CanvasSource({ resource: g.canvas, scaleMode: 'linear' }) });
      this.slab.paint(this.#remains, [0, 0, SHEET.w, SHEET.h]);
      if (this.#glow.texture !== Texture.EMPTY) this.#glow.texture.destroy(true);
      this.#glow.texture = new Texture({ source: new CanvasSource({ resource: glow, scaleMode: 'linear' }) });
      this.#glow.scale.set(1 / d);
    } else if (this.#painting) this.slab.paint(this.#painting, [PAD + 4, TOP + 4, PORTRAIT.w, PORTRAIT.h]);
    old?.destroy(true);
  }

  /** The portrait as it looks right now, and what Tố Giác's girl makes of it. */
  pieces(): Pieces {
    const { state: _, name: __, ...look } = this.look!;
    const key = JSON.stringify([look, this.detail, this.#painting !== null]);
    if (this.#broken?.key !== key) {
      const whole = this.#picture({ card: true, signs: true, ribbon: false });
      const box = this.#frameIn(whole.width / SHOT.w);
      const pieces = wreck(whole, this.#picture({ card: true, signs: false, ribbon: false }), box);
      this.#broken = { key, pieces: { ...pieces, whole, box, signs: this.#picture({ card: false, signs: true, ribbon: false }) } };
    }
    return this.#broken.pieces;
  }

  /** Where the frame is in such a picture, with `d` pixels for every art pixel. */
  #frameIn(d: number): Box {
    return [((SHOT.w - FRAME.w) / 2) * d, ((SHOT.h - FRAME.h) / 2) * d, FRAME.w * d, FRAME.h * d];
  }

  #picture(parts: Parts): HTMLCanvasElement {
    const d = Math.max(1, Math.min(4, Math.ceil(this.detail)));
    const [left, top] = [PAD - (SHOT.w - FRAME.w) / 2, TOP - (SHOT.h - FRAME.h) / 2];
    const g = brush(SHOT.w * d, SHOT.h * d);
    g.imageSmoothingQuality = 'high';
    if (parts.card && this.#painting) g.drawImage(this.#painting.source.resource as HTMLCanvasElement, (PAD + 4 - left) * d, (TOP + 4 - top) * d, PORTRAIT.w * d, PORTRAIT.h * d);
    g.imageSmoothingEnabled = false;
    const p = new Pix(SHEET.w, SHEET.h);
    this.#compose(p, this.look!, parts);
    g.drawImage(p.canvas, -left * d, -top * d, SHEET.w * d, SHEET.h * d);
    const chip = parts.signs && this.look!.goal > 0 ? this.#chip.picture() : null;
    if (chip) g.drawImage(chip.canvas, (chip.x + SHEET.w / 2 - left) * d, (chip.y + SHEET.h / 2 - top) * d, chip.canvas.width * d, chip.canvas.height * d);
    return g.canvas;
  }

  #draw(): void {
    const { look } = this;
    if (!look) return;
    this.#pix.ctx.clearRect(0, 0, SHEET.w, SHEET.h);
    if (look.state === 'taken') {
      this.#pix.panel(PAD, TOP, FRAME.w, FRAME.h, `${C.mauve}66`, [3, 2, 1]);
      this.#pix.ctx.clearRect(PAD + 1, TOP + 3, FRAME.w - 2, FRAME.h - 6);
      this.#pix.rect(PAD + 1, TOP + 3, FRAME.w - 2, FRAME.h - 6, '#0c0a14cc');
    }
    this.#compose(this.#pix, look, { card: look.state === 'whole', signs: look.state !== 'taken', ribbon: true });
    this.#source.update();
  }

  #compose(p: Pix, look: SeatLook, { card, signs, ribbon }: Parts): void {
    const [fx, fy] = [PAD, TOP];
    const [px, py] = [fx + 4, fy + 4];
    const accent = look.skill ? SKILL_COLOUR[look.skill] : C.mauve;
    if (card) this.#frame(p, look, accent, signs);
    if (signs) {
      this.#stamp(p, px, py, look);
      this.#signs(p, look, accent);
    }
    if (ribbon) this.#ribbon(p, fx, fy + FRAME.h - 9, look);
  }

  #frame(p: Pix, look: SeatLook, accent: string, beads: boolean): void {
    const [fx, fy] = [PAD, TOP];
    if (look.host) {
      this.#gild(p, fx, fy);
    } else {
      p.panel(fx, fy, FRAME.w, FRAME.h, C.ink, [3, 2, 1]);
      p.panel(fx + 1, fy + 1, FRAME.w - 2, FRAME.h - 2, look.acting ? C.cream : accent, [2, 1]);
    }
    p.rect(fx + 3, fy + 3, FRAME.w - 6, FRAME.h - 6, C.ink);
    const [px, py] = [fx + 4, fy + 4];
    if (this.#painting) p.ctx.clearRect(px, py, PORTRAIT.w, PORTRAIT.h);
    if (!look.online || look.battled) p.rect(px, py, PORTRAIT.w, PORTRAIT.h, '#1a132699');
    if (beads && look.goal > 0) this.#beads(p, px, py, look);
  }

  /** The uses they have left, what others have done to them, and who hosts. */
  #signs(p: Pix, look: SeatLook, accent: string): void {
    const [fx, fy] = [PAD, TOP];
    if (look.skill) {
      // Uses left, on a diamond in the colour of the skill. They can go above nine.
      const gem = (r: number, colour: string): Pix => p.shape(fx + 4 - r, fy + 5 - r, r * 2, r * 2, colour, (x, y) => Math.abs(x - r) + Math.abs(y - r) <= r);
      gem(13, C.ink);
      gem(11, look.uses > 0 ? accent : C.mauve);
      gem(8, C.ink);
      digits(p, fx + 5 - String(look.uses).length * 2, fy + 3, look.uses, look.uses > 0 ? C.cream : C.red);
      if (look.snapshot) p.panel(fx - 5, fy + 20, 13, 11, C.ink, [1]).rect(fx - 3, fy + 22, 9, 7, C.cream).rect(fx - 2, fy + 23, 7, 4, C.violet);
    }
    for (let i = look.talisman; i > 0; i--) drawTalisman(p, fx + 28 + (i - 1) * 9 - (look.talisman - 1) * 5, fy - 6 - (i - 1) * 2);
    if (look.crush) drawHeart(p, fx + FRAME.w - 11, fy + 18);
    if (look.host) {
      p.panel(fx + FRAME.w - 26, fy - 5, 31, 20, C.ink, [2, 1]).panel(fx + FRAME.w - 25, fy - 4, 29, 18, C.gold, [1]).rect(fx + FRAME.w - 24, fy + 11, 27, 2, C.amber);
      p.text(fx + FRAME.w - 21, fy + 11, vi.table.hostBadge, C.wine);
    }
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
      : look.invincible || look.blackjack
        ? [look.invincible ? vi.table.invincible : vi.table.blackjack, C.gold, C.wine]
        : look.flaw
          ? look.flaw === 'bust' ? [vi.table.bust, C.red, C.cream] : [vi.table.young, C.ash, C.ink]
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

  #ribbon(p: Pix, x: number, y: number, { name, side, acting, host, ai }: SeatLook): void {
    const mark = ai ? 17 : 0; // everybody can tell an AI from a person
    const w = Math.max(FRAME.w - 8, Math.ceil(textWidth(p.ctx, name, FONT)) + 11 + mark);
    const left = { left: x + 1, center: x + Math.round((FRAME.w - w) / 2), right: x + FRAME.w - w - 1 }[side];
    p.panel(left, y, w, 20, C.ink, [2, 1]);
    const [back, shade] = acting ? [C.gold, C.amber] : host ? [C.wine, C.gold] : [C.plum, C.night];
    p.panel(left + 1, y + 1, w - 2, 18, back, [1]).rect(left + 2, y + (host && !acting ? 17 : 16), w - 4, host && !acting ? 1 : 2, shade);
    if (host && !acting) p.rect(left + 2, y + 1, w - 4, 1, C.gold);
    const start = Math.round(left + (w - mark - textWidth(p.ctx, name, FONT)) / 2);
    if (ai) p.panel(start - 2, y + 3, 16, 13, C.ink, [1]).panel(start - 1, y + 4, 14, 11, C.sky, [1]).text(start + 1, y + 14, 'AI', C.ink);
    p.text(start + mark, y + 15, name, acting ? C.ink : C.cream);
  }

  update(dt: number, time: number): void {
    this.slab.update(dt, time);
    this.#chip.update(dt, time + this.slab.phase);
    this.#twinkle(time + this.slab.phase);
    this.#smoke(dt);
  }

  /** The cracks glow for a moment, and a thin smoke rises for as long as it hangs there. */
  #smoke(dt: number): void {
    const wrecked = this.look?.state === 'wrecked';
    this.#smoking += dt;
    const ms = this.#smoking * 1000;
    const heat = 0.9 * Math.max(0, 1 - ms / 1500) * (0.75 + 0.25 * Math.sin(ms / 70));
    this.#glow.visible = wrecked && heat > 0;
    this.#glow.alpha = heat;
    this.#fumes.forEach((s, i) => {
      const smoke = i < 6;
      const v = smoke ? ms / 1500 + i / 6 : ms / 900 + i / 4;
      const [u, round] = [v % 1, Math.floor(v)];
      const alpha = smoke ? 0.5 * (1 - u) : (1 - u) * Math.max(0, 1 - ms / 2600);
      s.visible = wrecked && !this.calm && alpha > 0;
      if (!s.visible) return;
      s.alpha = alpha * Math.min(1, u * 6);
      const across = (chance(smoke ? i * 5 + round : i * 9 + round * 3) - 0.5) * FRAME.w * 0.75;
      if (smoke) s.position.set(across + 10 * DEMO * Math.sin(u * 5 + i), -RAISED - FRAME.h * 0.3 - u * 95 * DEMO);
      else s.position.set(across, -RAISED + FRAME.h * 0.3 - u * 130 * DEMO);
      s.scale.set((smoke ? (5 + 9 * u) / 10 : 0.5) * DEMO);
      if (smoke) s.tint = i % 2 ? 0x7d8299 : 0x565a72;
    });
  }

  /** Light catching the gold, somewhere else along the frame every time. */
  #twinkle(time: number): void {
    const beat = time * 0.9;
    const t = beat % 1;
    this.#glint.visible = this.look?.host === true && this.look.state === 'whole' && t < 0.5;
    if (!this.#glint.visible) return;
    const spin = Math.floor(beat) * 2.4; // the golden angle, so neighbours in time are far apart
    const [x, y] = [Math.cos(spin), Math.sin(spin)];
    const reach = Math.max(Math.abs(x), Math.abs(y)); // from a circle out to the rectangle
    this.#glint.position.set((x / reach) * (FRAME.w / 2 + 1), (y / reach) * (FRAME.h / 2 + 1) - 4);
    this.#glint.scale.set(popIn(Math.sin(t * 2 * Math.PI)));
    this.#glint.rotation = t * 1.5;
  }
}
