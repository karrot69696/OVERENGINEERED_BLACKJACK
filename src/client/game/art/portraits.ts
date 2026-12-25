/** The portraits people choose for themselves. During a match everyone wears the one of their skill, see `heroes.ts`. */
import { CanvasSource, Texture } from 'pixi.js';
import { PORTRAIT_IDS, type PortraitId } from '../../../protocol/portraits.ts';
import { heroPortrait, isSkill, shadow } from './heroes.ts';
import { C } from './palette.ts';
import { hash, Pix } from './pix.ts';

/** The room a portrait takes, in art pixels. */
export const PORTRAIT = { w: 64, h: 80 } as const;
/** The girls are paintings and not pixel art, so they keep this many pixels for every art pixel. */
const FINE = 7;
const [W, H] = [PORTRAIT.w * FINE, PORTRAIT.h * FINE];

const files = import.meta.glob<string>('../../assets/portraits/*.webp', { eager: true, query: '?url', import: 'default' });

/** The portrait itself, or always the same one for a name that is not in the list, like those of the drawn faces there once were. */
export const portraitId = (id: string): PortraitId =>
  PORTRAIT_IDS.find((known) => known === id) ?? PORTRAIT_IDS[hash(id) % PORTRAIT_IDS.length]!;

export const anyPortrait = (): PortraitId => PORTRAIT_IDS[Math.floor(Math.random() * PORTRAIT_IDS.length)]!;

const cache = new Map<string, Promise<HTMLCanvasElement>>();
/** Somebody's own portrait, or the one that goes with a skill. Four wide by five tall, and much larger than `PORTRAIT`. */
export function portrait(name: string): Promise<HTMLCanvasElement> {
  const id = isSkill(name) ? name : portraitId(name);
  let art = cache.get(id);
  if (!art) {
    art = isSkill(id) ? heroPortrait(id, W, H) : load(files[`../../assets/portraits/${id}.webp`]!).catch(() => (cache.delete(id), shadow(C.violet, W, H)));
    cache.set(id, art);
  }
  return art;
}

const textures = new Map<HTMLCanvasElement, Texture>();
/** The same for the table, where it stays smooth at any size and angle. */
export async function portraitTexture(name: string): Promise<Texture> {
  const art = await portrait(name);
  let texture = textures.get(art);
  if (!texture) textures.set(art, (texture = new Texture({ source: new CanvasSource({ resource: art, scaleMode: 'linear', autoGenerateMipmaps: true }) })));
  return texture;
}

/** The pictures are cut to the shape of the frame already. */
async function load(url: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const p = new Pix(W, H);
  p.ctx.imageSmoothingEnabled = true;
  p.ctx.imageSmoothingQuality = 'high';
  p.ctx.drawImage(image, 0, 0, W, H);
  return p.canvas;
}
