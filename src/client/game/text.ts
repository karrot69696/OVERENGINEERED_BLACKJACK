/**
 * Lettering for the canvas: outlined pixel glyphs that can pop in, ripple and
 * shake one by one. Every glyph lives in a single shared texture.
 */
import { CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { C, hex } from './art/palette.ts';
import { Pix, textWidth } from './art/pix.ts';

const FONT = '16px "LastDeal Pixel"';
const CELL_H = 28;
const BASELINE = 21;
const PAD = 3;
/** Empty space between glyphs in the sheet, so none picks up a row of its neighbour. */
const GAP = 1;

interface Glyph {
  fill: Texture;
  edge: Texture;
  advance: number;
}

class GlyphSheet {
  readonly #pix = new Pix(1024, 512);
  readonly #source = new CanvasSource({ resource: this.#pix.canvas, scaleMode: 'nearest' });
  readonly #glyphs = new Map<string, Glyph>();
  #x = 0;
  #y = 0;

  /** All the letters of a line. New ones are drawn together, because each upload sends the whole sheet. */
  line(text: string): Glyph[] {
    let fresh = false;
    const glyphs = [...text].map((char) => {
      let glyph = this.#glyphs.get(char);
      if (!glyph) {
        this.#glyphs.set(char, (glyph = this.#draw(char)));
        fresh = true;
      }
      return glyph;
    });
    if (fresh) this.#source.update();
    return glyphs;
  }

  #draw(char: string): Glyph {
    const advance = Math.round(textWidth(this.#pix.ctx, char, FONT));
    const w = advance + PAD * 2 + 2;
    const place = (p: Pix): Texture => {
      if (this.#x + w > this.#pix.w) [this.#x, this.#y] = [0, this.#y + CELL_H + GAP];
      this.#pix.draw(p, this.#x, this.#y);
      const frame = new Rectangle(this.#x, this.#y, w, CELL_H);
      this.#x += w + GAP;
      return new Texture({ source: this.#source, frame });
    };
    const fill = new Pix(w, CELL_H).text(PAD, BASELINE, char, C.white);
    // The outline is the letter stamped all around itself, and once more below for weight.
    const edge = new Pix(w, CELL_H);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [-1, 2], [0, 2], [1, 2]]) {
      edge.draw(fill, dx!, dy!);
    }
    return { fill: place(fill), edge: place(edge), advance };
  }
}

let sheet: GlyphSheet | undefined;

export interface TextLook {
  /** Whole multiples keep the pixels square. */
  size?: number;
  colour?: string;
  edge?: string;
  align?: 'left' | 'center' | 'right';
  /** Height of the ripple, in art pixels. */
  wave?: number;
  /** Letters drop in one after another. */
  pop?: boolean;
  /** Shrink by whole sizes until it fits. */
  maxWidth?: number;
}

export class PixelText extends Container {
  wave: number;
  /** How much room it takes from left to right, also while its letters are still popping up. */
  wide = 0;
  #text = '';
  #letters: { fill: Sprite; edge: Sprite; x: number }[] = [];
  #look: Required<TextLook>;
  #age = 0;

  constructor(text: string, look: TextLook = {}) {
    super();
    this.#look = { size: 1, colour: C.cream, edge: C.ink, align: 'center', wave: 0, pop: false, maxWidth: Infinity, ...look };
    this.wave = this.#look.wave;
    this.set(text);
  }

  set(text: string, colour = this.#look.colour): void {
    if (colour !== this.#look.colour) {
      this.#look.colour = colour;
      for (const l of this.#letters) l.fill.tint = hex(colour);
    }
    if (text === this.#text) return;
    this.#text = text;
    for (const child of this.removeChildren()) child.destroy();
    sheet ??= new GlyphSheet();
    const glyphs = sheet.line(text.normalize('NFC'));
    const width = glyphs.reduce((w, g) => w + g.advance, 0);
    let { size } = this.#look;
    while (size > 1 && width * size > this.#look.maxWidth) size--;
    this.scale.set(size);
    this.wide = width * size;
    let x = { left: 0, center: -Math.round(width / 2), right: -width }[this.#look.align];
    this.#letters = glyphs.map((g) => {
      const make = (texture: Texture, tint: string): Sprite => {
        const s = new Sprite({ texture, tint: hex(tint) });
        s.pivot.set(g.advance / 2 + PAD, BASELINE - 5);
        return s;
      };
      const letter = { fill: make(g.fill, this.#look.colour), edge: make(g.edge, this.#look.edge), x: x + g.advance / 2 };
      x += g.advance;
      return letter;
    });
    if (glyphs.length === 0) return;
    // All outlines sit below all fills, so neighbours never cut into each other.
    this.addChild(...this.#letters.map((l) => l.edge), ...this.#letters.map((l) => l.fill));
    this.#pose();
  }

  update(dt: number): void {
    this.#age += dt;
    if (this.wave > 0 || (this.#look.pop && this.#age < 1.5)) this.#pose();
  }

  #pose(): void {
    const beat = Math.min(0.028, 0.4 / this.#letters.length); // a long line is there as soon as a short one
    this.#letters.forEach(({ fill, edge, x }, i) => {
      const y = this.wave ? Math.sin(this.#age * 5 - i * 0.55) * this.wave : 0;
      const s = this.#look.pop ? popIn((this.#age - i * beat) / 0.32) : 1;
      for (const sprite of [fill, edge]) {
        sprite.position.set(x, y);
        sprite.scale.set(s);
      }
    });
  }
}

/** 0 to 1 with a hop past the end. */
export function popIn(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const u = t - 1;
  return 1 + u * u * (2.9 * u + 1.9);
}
