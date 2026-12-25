/**
 * The girls without a background, for the stripe that says which skill is being used. The pictures are in `src/client/assets/cutins`,
 * named after the skill's id. They have more detail than the table around them and are never pixelated.
 */
import { ImageSource, Texture } from 'pixi.js';
import type { SkillId } from '../../../engine/index.ts';
import { portraitTexture } from './portraits.ts';

const files = import.meta.glob<string>('../../assets/cutins/*.webp', { eager: true, query: '?url', import: 'default' });

const known = new Map<SkillId, Promise<Texture>>();
/** Only ask for skills this player has seen at the table. Without a picture it is the portrait that everybody wears. */
export function cutIn(id: SkillId): Promise<Texture> {
  let art = known.get(id);
  if (!art) known.set(id, (art = load(files[`../../assets/cutins/${id}.webp`]).catch(() => (known.delete(id), portraitTexture(id)))));
  return art;
}

async function load(url: string | undefined): Promise<Texture> {
  if (!url) throw new Error('no picture');
  const image = new Image();
  image.src = url;
  await image.decode();
  return new Texture({ source: new ImageSource({ resource: image, scaleMode: 'linear', autoGenerateMipmaps: true }) });
}
