/** The waveform. Drag over it to select, drag an edge to adjust, scroll to zoom. */
import { useEffect, useMemo, useRef, useState } from 'react';

export type Selection = readonly [from: number, to: number] | null;
interface View { from: number; to: number }

const EDGE = 7;
const MIN = 64;
/** Lowest and highest of every so many samples, or a long piece of music would be read whole for every movement of the mouse. */
const BLOCK = 256;
interface Outline { low: Float32Array; high: Float32Array; peak: number }
function outline(data: Float32Array): Outline {
  const count = Math.ceil(data.length / BLOCK);
  const [low, high] = [new Float32Array(count).fill(1), new Float32Array(count).fill(-1)];
  let peak = 0.02;
  for (let i = 0; i < data.length; i++) {
    const [v, n] = [data[i]!, (i / BLOCK) | 0];
    if (v < low[n]!) low[n] = v;
    if (v > high[n]!) high[n] = v;
  }
  for (let n = 0; n < count; n++) peak = Math.max(peak, -low[n]!, high[n]!);
  return { low, high, peak };
}
const clamp = (n: number, a: number, b: number): number => Math.min(b, Math.max(a, n));

export function Wave({ data, rate, selection, onSelect, playhead }: {
  data: Float32Array;
  rate: number;
  selection: Selection;
  onSelect: (s: Selection) => void;
  /** The sample that can be heard right now. */
  playhead: () => number | null;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ from: 0, to: data.length });
  const shape = useMemo(() => outline(data), [data]);
  const drag = useRef<number | null>(null);
  const latest = useRef({ view, size, selection });
  latest.current = { view, size, selection };

  useEffect(() => setView({ from: 0, to: data.length }), [data]);

  useEffect(() => {
    const el = canvas.current!;
    const look = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    look.observe(el);
    // React listens to the wheel passively, and then the page would scroll as well.
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const { view: { from, to }, size: { w } } = latest.current;
      const span = to - from;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const by = clamp((e.deltaX / w) * span, -from, data.length - to);
        return setView({ from: from + by, to: to + by });
      }
      const at = from + (e.offsetX / w) * span;
      const next = clamp(span * 1.0025 ** clamp(e.deltaY, -200, 200), Math.min(MIN, data.length), data.length);
      const start = clamp(at - (e.offsetX / w) * next, 0, data.length - next);
      setView({ from: start, to: start + next });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => (look.disconnect(), el.removeEventListener('wheel', onWheel));
  }, [data]);

  useEffect(() => {
    const { w, h } = size;
    if (!w) return;
    const ratio = window.devicePixelRatio || 1;
    const still = document.createElement('canvas');
    const el = canvas.current!;
    [still.width, still.height] = [el.width, el.height] = [Math.round(w * ratio), Math.round(h * ratio)];
    paint(still.getContext('2d')!, ratio, w, h, data, shape, rate, view, selection);
    const c = el.getContext('2d')!;
    let frame = 0;
    const draw = (): void => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, el.width, el.height);
      c.drawImage(still, 0, 0);
      const at = playhead();
      if (at !== null) {
        c.fillStyle = '#fff4d9';
        c.fillRect(((at - view.from) / (view.to - view.from)) * el.width, 0, ratio * 1.5, el.height);
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [data, shape, rate, view, selection, size, playhead]);

  const sampleAt = (e: React.PointerEvent): number => {
    const x = e.clientX - canvas.current!.getBoundingClientRect().left;
    return Math.round(clamp(view.from + (x / size.w) * (view.to - view.from), 0, data.length));
  };
  const pixels = (samples: number): number => (samples / (view.to - view.from)) * size.w;
  const edgeNear = (at: number): number => (selection ? selection.findIndex((s) => Math.abs(pixels(s - at)) < EDGE) : -1);

  return (
    <canvas
      ref={canvas}
      className="sl-wave"
      data-id="wave"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const at = sampleAt(e);
        const edge = edgeNear(at);
        drag.current = edge < 0 ? at : selection![1 - edge]!; // the other end stays where it is
        if (edge < 0) onSelect(null);
      }}
      onPointerMove={(e) => {
        const at = sampleAt(e);
        const from = drag.current;
        if (from === null) return void (e.currentTarget.style.cursor = edgeNear(at) < 0 ? 'text' : 'ew-resize');
        onSelect(Math.abs(pixels(at - from)) < 3 ? null : [Math.min(from, at), Math.max(from, at)]);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    />
  );
}

function paint(c: CanvasRenderingContext2D, ratio: number, w: number, h: number, data: Float32Array, { low: lows, high: highs, peak }: Outline, rate: number, { from, to }: View, selection: Selection): void {
  c.scale(ratio, ratio);
  const x = (sample: number): number => ((sample - from) / (to - from)) * w;
  const ruler = 16;
  const middle = ruler + (h - ruler) / 2;
  const half = (h - ruler) / 2 - 4;

  const seconds = (to - from) / rate;
  const step = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 60].find((s) => (s / seconds) * w > 70) ?? 120;
  c.font = '11px ui-monospace, monospace';
  for (let n = Math.ceil(from / rate / step); n * step <= to / rate; n++) {
    const at = x(n * step * rate);
    c.fillStyle = '#ffffff14';
    c.fillRect(at, ruler, 1, h);
    c.fillStyle = '#b5a6c9';
    c.fillText(`${Number((n * step).toFixed(3))}s`, at + 3, 11);
  }
  if (selection) {
    c.fillStyle = '#3d9be940';
    c.fillRect(x(selection[0]), ruler, x(selection[1]) - x(selection[0]), h);
  }
  const per = (to - from) / w;
  for (let px = 0; px < w; px++) {
    const [a, b] = [Math.floor(from + px * per), Math.max(Math.floor(from + px * per) + 1, Math.floor(from + (px + 1) * per))];
    let [low, high] = [1, -1];
    if (per > 4 * BLOCK) for (let n = (a / BLOCK) | 0; n * BLOCK < b && n < lows.length; n++) [low, high] = [Math.min(low, lows[n]!), Math.max(high, highs[n]!)];
    else for (let i = a; i < b && i < data.length; i++) [low, high] = [Math.min(low, data[i]!), Math.max(high, data[i]!)];
    if (high < low) continue;
    const lit = selection && a >= selection[0] && a < selection[1];
    c.fillStyle = lit ? '#9fd4ff' : '#ffc83d';
    c.fillRect(px, middle - (high / peak) * half, 1, Math.max(1, ((high - low) / peak) * half));
  }
  if (selection) {
    c.fillStyle = '#9fd4ff';
    for (const s of selection) c.fillRect(x(s) - 1, ruler, 2, h);
  }
}
