/** The portraits people choose for themselves. During a match everyone wears the one of their skill, see `heroes.ts`. */
import { PORTRAIT_IDS, type PortraitId } from '../../../protocol/portraits.ts';
import { heroPortrait, isSkill, shadow } from './heroes.ts';
import { C } from './palette.ts';
import { hash, Pix } from './pix.ts';

export const PORTRAIT = { w: 64, h: 80 } as const;

const files = import.meta.glob<string>('../../assets/portraits/*.webp', { eager: true, query: '?url', import: 'default' });

/** The portrait itself, or always the same one for a name that is not in the list, like those of the drawn faces there once were. */
export const portraitId = (id: string): PortraitId =>
  PORTRAIT_IDS.find((known) => known === id) ?? PORTRAIT_IDS[hash(id) % PORTRAIT_IDS.length]!;

export const anyPortrait = (): PortraitId => PORTRAIT_IDS[Math.floor(Math.random() * PORTRAIT_IDS.length)]!;

const cache = new Map<string, Promise<HTMLCanvasElement>>();
/** Somebody's own portrait, or the one that goes with a skill. */
export function portrait(name: string): Promise<HTMLCanvasElement> {
  const id = isSkill(name) ? name : portraitId(name);
  let art = cache.get(id);
  if (!art) {
    const { w, h } = PORTRAIT;
    art = isSkill(id) ? heroPortrait(id, w, h) : load(files[`../../assets/portraits/${id}.webp`]!).catch(() => (cache.delete(id), shadow(C.violet, w, h)));
    cache.set(id, art);
  }
  return art;
}

/** The pictures are cut to the shape of the frame already. */
async function load(url: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const p = new Pix(PORTRAIT.w, PORTRAIT.h);
  p.ctx.imageSmoothingEnabled = true;
  p.ctx.imageSmoothingQuality = 'high';
  p.ctx.drawImage(image, 0, 0, PORTRAIT.w, PORTRAIT.h);
  return p.canvas;
}
