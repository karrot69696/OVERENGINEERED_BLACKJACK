/** Cutting, saving and packing audio. A cut never touches the file: it only changes which spans of it are kept. */

/** From one sample to another, the second one not included. */
export type Span = readonly [from: number, to: number];

export interface Clip {
  name: string;
  rate: number;
  channels: Float32Array<ArrayBuffer>[];
  spans: Span[];
  /** 1 is as loud as the file. */
  volume: number;
  /** Higher with every step, for sounds that climb. */
  climbs: boolean;
  /** There is a melody or a chord in it, so it has to be in key. */
  music?: boolean;
  /** The recording that a corrected copy has taken the place of. */
  before?: Clip;
  /** When it was last changed. */
  at?: number;
}

export const lengthOf = (spans: readonly Span[]): number => spans.reduce((sum, [from, to]) => sum + to - from, 0);

/** What is left when only `from` to `to` stays, counted in what can be heard now. */
export function keep(spans: readonly Span[], from: number, to: number): Span[] {
  let at = 0;
  const left: Span[] = [];
  for (const [a, b] of spans) {
    const [x, y] = [Math.max(a, a + from - at), Math.min(b, a + to - at)];
    if (y > x) left.push([x, y]);
    at += b - a;
  }
  return left;
}

/** And when just that goes. */
export const cut = (spans: readonly Span[], from: number, to: number): Span[] => [...keep(spans, 0, from), ...keep(spans, to, lengthOf(spans))];

/** Milliseconds that stay before and after whatever can be heard, so that no attack and no echo is clipped. */
const BEFORE = 4;
const AFTER = 30;
const WINDOW = 3;

/** Takes out every silence: before, after and in between. `db` is how far below the loudest moment silence begins. */
export function withoutSilence({ channels, rate }: Pick<Clip, 'channels' | 'rate'>, spans: readonly Span[], db: number): Span[] {
  let peak = 0;
  for (const data of channels) for (const [a, b] of spans) for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(data[i]!));
  if (peak < 0.0005) return [];
  const limit = peak * 10 ** (db / 20);
  const [before, after, size] = [BEFORE, AFTER, WINDOW].map((ms) => Math.round((ms * rate) / 1000)) as [number, number, number];
  const loud: [number, number][] = [];
  for (const [a, b] of spans) {
    let first = true; // a cut that was made by hand stays one
    for (let at = a; at < b; at += size) {
      const end = Math.min(b, at + size);
      if (!channels.some((data) => { for (let i = at; i < end; i++) if (Math.abs(data[i]!) > limit) return true; return false; })) continue;
      const [from, to] = [Math.max(a, at - before), Math.min(b, end + after)];
      const last = loud.at(-1);
      if (last && !first && from <= last[1]) last[1] = to;
      else loud.push([from, to]);
      first = false;
    }
  }
  return loud;
}

/** Takes silence off both ends only. The pauses inside a piece of music belong to it. */
export function withoutEnds(clip: Pick<Clip, 'channels' | 'rate'>, spans: readonly Span[], db: number): Span[] {
  const loud = withoutSilence(clip, spans, db);
  if (loud.length === 0) return [];
  const [from, to] = [loud[0]![0], loud.at(-1)![1]];
  return spans.map(([a, b]): Span => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => b > a);
}

/** What the spans sound like one after another. Two milliseconds of fading at each end, or every cut would click. */
export function render({ channels, rate }: Pick<Clip, 'channels' | 'rate'>, spans: readonly Span[]): Float32Array<ArrayBuffer>[] {
  const fade = Math.round(rate * 0.002);
  return channels.map((data) => {
    const out = new Float32Array(lengthOf(spans));
    let at = 0;
    for (const [a, b] of spans) {
      out.set(data.subarray(a, b), at);
      const n = Math.min(fade, (b - a) >> 1);
      for (let i = 0; i < n; i++) {
        if (a > 0) out[at + i]! *= i / n;
        if (b < data.length) out[at + b - a - 1 - i]! *= i / n;
      }
      at += b - a;
    }
    return out;
  });
}

export function wav(channels: readonly Float32Array[], rate: number): Uint8Array<ArrayBuffer> {
  const [count, length] = [channels.length, channels[0]!.length];
  const bytes = new Uint8Array(44 + length * count * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string): void => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, count, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * count * 2, true);
  view.setUint16(32, count * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, length * count * 2, true);
  let at = 44;
  for (let i = 0; i < length; i++) for (const data of channels) {
    view.setInt16(at, Math.round(Math.max(-1, Math.min(1, data[i]!)) * 32767), true);
    at += 2;
  }
  return bytes;
}

function crc(data: Uint8Array): number {
  let c = ~0;
  for (const byte of data) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}

/** A plain zip, nothing in it is compressed. File names are plain letters. */
export function zip(files: readonly { name: string; data: Uint8Array<ArrayBuffer> }[]): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  for (const { name, data } of files) {
    const title = new TextEncoder().encode(name);
    const common = new DataView(new ArrayBuffer(26));
    [20, 0, 0, 0, 0x21].forEach((n, i) => common.setUint16(i * 2, n, true)); // 1 January 1980
    common.setUint32(10, crc(data), true);
    common.setUint32(14, data.length, true);
    common.setUint32(18, data.length, true);
    common.setUint16(22, title.length, true);
    const shared = new Uint8Array(common.buffer);
    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), shared, title, data);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, at, true);
    index.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), shared, new Uint8Array(tail.buffer), title);
    at += 30 + title.length + data.length;
  }
  const size = index.reduce((sum, p) => sum + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...index, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
