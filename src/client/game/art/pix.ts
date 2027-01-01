/** A tiny pixel-art brush: whole pixels only, no smoothing. */
export type Bitmap = readonly string[];

export class Pix {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.ctx.imageSmoothingEnabled = false;
  }

  rect(x: number, y: number, w: number, h: number, colour: string): this {
    this.ctx.fillStyle = colour;
    this.ctx.fillRect(x, y, w, h);
    return this;
  }

  dot(x: number, y: number, colour: string): this {
    return this.rect(x, y, 1, 1, colour);
  }

  /** A rectangle with stepped corners. `cut` lists how far each row from the edge is inset. */
  panel(x: number, y: number, w: number, h: number, colour: string, cut: readonly number[] = [2, 1]): this {
    cut.forEach((inset, i) => {
      this.rect(x + inset, y + i, w - inset * 2, 1, colour);
      this.rect(x + inset, y + h - 1 - i, w - inset * 2, 1, colour);
    });
    return this.rect(x, y + cut.length, w, h - cut.length * 2, colour);
  }

  /** Any shape, tested at the centre of every pixel in a box. */
  shape(x: number, y: number, w: number, h: number, colour: string, inside: (px: number, py: number) => boolean): this {
    this.ctx.fillStyle = colour;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) if (inside(i + 0.5, j + 0.5)) this.ctx.fillRect(x + i, y + j, 1, 1);
    }
    return this;
  }

  oval(x: number, y: number, w: number, h: number, colour: string): this {
    return this.shape(x, y, w, h, colour, (px, py) => ((px - w / 2) / (w / 2)) ** 2 + ((py - h / 2) / (h / 2)) ** 2 <= 1);
  }

  /** A drawing in text. '#' uses `colour`; other letters look themselves up in `key`. */
  bitmap(x: number, y: number, rows: Bitmap, colour: string, key: Record<string, string> = {}): this {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = row[i]!;
        if (c === '#') this.dot(x + i, y + j, colour);
        else if (key[c]) this.dot(x + i, y + j, key[c]);
      }
    });
    return this;
  }

  /** Text at the font's natural size, with hard edges. */
  text(x: number, y: number, text: string, colour: string, font = '16px "LastDeal Pixel"'): this {
    const { ctx } = this;
    const layer = new Pix(Math.max(1, Math.ceil(textWidth(ctx, text, font)) + 2), 26);
    layer.ctx.font = font;
    layer.ctx.fillStyle = colour;
    layer.ctx.textBaseline = 'alphabetic';
    layer.ctx.fillText(text, 0, 20);
    layer.harden(colour);
    ctx.drawImage(layer.canvas, x, y - 20);
    return this;
  }

  /** Turns soft edges into full pixels or none. */
  harden(colour: string): this {
    const image = this.ctx.getImageData(0, 0, this.w, this.h);
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(colour.slice(i, i + 2), 16)) as [number, number, number];
    for (let i = 0; i < image.data.length; i += 4) {
      const on = image.data[i + 3]! > 127;
      image.data.set(on ? [r, g, b, 255] : [0, 0, 0, 0], i);
    }
    this.ctx.putImageData(image, 0, 0);
    return this;
  }

  /** Copies the top half to the bottom, turned upside down, the way court cards are drawn. */
  doubleHead(x: number, y: number, w: number, h: number): this {
    const half = Math.floor(h / 2);
    this.ctx.save();
    this.ctx.translate(x + w, y + h);
    this.ctx.rotate(Math.PI);
    this.ctx.drawImage(this.canvas, x, y, w, half, 0, 0, w, half);
    this.ctx.restore();
    return this;
  }

  /** Puts an edge of one pixel around everything drawn so far. */
  edge(colour: string): this {
    const { data } = this.ctx.getImageData(0, 0, this.w, this.h);
    const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < this.w && y < this.h && data[(y * this.w + x) * 4 + 3]! > 0;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) this.dot(x, y, colour);
    }
    return this;
  }

  draw(other: Pix, x: number, y: number): this {
    this.ctx.drawImage(other.canvas, x, y);
    return this;
  }
}

export function textWidth(ctx: CanvasRenderingContext2D, text: string, font: string): number {
  ctx.font = font;
  return ctx.measureText(text).width;
}

/** The same whole number for the same text every time, for choosing looks. */
export function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

const DIGITS: Record<string, string[]> = {
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
};
/** Small numbers, three pixels wide. */
export function digits(p: Pix, x: number, y: number, n: number, colour: string): void {
  [...String(n)].forEach((d, i) => p.bitmap(x + i * 4, y, DIGITS[d]!, colour));
}
