/**
 * Everyone plays as the girl of their skill. Her picture is a file in `src/client/assets/skills`, named after the skill's id.
 * It is shown whole while a skill is picked, and as a portrait at the table.
 */
import { SKILL_IDS, type SkillId } from '../../../engine/table.ts';
import { SKILL_COLOUR } from './icons.ts';
import { C } from './palette.ts';
import { Pix } from './pix.ts';

const files = import.meta.glob<string>('../../assets/skills/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' });
const urls = new Map(Object.entries(files).map(([path, url]) => [path.split('/').at(-1)!.replace(/\.\w+$/, ''), url]));

/** Where the face is: its middle, and how wide it is, as shares of the picture's width and height. */
const FACES: Partial<Record<SkillId, readonly [x: number, y: number, width: number]>> = {
  traHang: [0.51, 0.27, 0.5],
  hackNao: [0.55, 0.32, 0.4],
  latKeo: [0.51, 0.25, 0.4],
  quayXe: [0.45, 0.33, 0.44],
  beLai: [0.36, 0.17, 0.36],
  gatGio: [0.58, 0.3, 0.38],
  choVay: [0.49, 0.225, 0.44],
  daoLua: [0.55, 0.24, 0.56],
  batBai: [0.51, 0.34, 0.44],
  liDon: [0.58, 0.29, 0.42],
  anhEm: [0.49, 0.27, 0.42],
  chiemHuu: [0.49, 0.33, 0.42],
  quyNhap: [0.49, 0.32, 0.4],
  xoaSo: [0.57, 0.29, 0.44],
  bienHinh: [0.49, 0.33, 0.42],
  khoMau: [0.57, 0.23, 0.42],
  chemDau: [0.6, 0.255, 0.32],
  suyLuan: [0.44, 0.25, 0.44],
  tienTri: [0.52, 0.28, 0.38],
};
/** A portrait shows more than the face. */
const AROUND = 1.45;

export const isSkill = (id: string): id is SkillId => (SKILL_IDS as readonly string[]).includes(id);

/** The whole picture, if there is one. */
export const heroUrl = (id: SkillId): string | undefined => urls.get(id);

const pictures = new Map<SkillId, Promise<HTMLImageElement | null>>();
/** null when there is no picture, or when it does not load. */
function picture(id: SkillId): Promise<HTMLImageElement | null> {
  let known = pictures.get(id);
  if (!known) {
    const url = urls.get(id);
    const load = async (): Promise<HTMLImageElement | null> => {
      if (!url) return null;
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    };
    pictures.set(id, (known = load().catch(() => (pictures.delete(id), null)))); // the next one to ask tries again
  }
  return known;
}

async function crop(id: SkillId, w: number, h: number, zoom: number): Promise<HTMLCanvasElement> {
  const image = await picture(id);
  if (!image) return shadow(SKILL_COLOUR[id], w, h);
  const [x, y, face] = FACES[id] ?? [0.5, 0.28, 0.45];
  const width = Math.min(1, face * zoom) * image.width;
  const height = (width * h) / w;
  const within = (at: number, size: number, all: number): number => Math.max(0, Math.min(all - size, at * all - size / 2));
  const p = new Pix(w, h);
  p.ctx.imageSmoothingEnabled = true;
  p.ctx.imageSmoothingQuality = 'high';
  p.ctx.drawImage(image, within(x, width, image.width), within(y, height, image.height), width, height, 0, 0, w, h);
  return p.canvas;
}

/** Head and shoulders in the size of a portrait. */
export const heroPortrait = (id: SkillId, w: number, h: number): Promise<HTMLCanvasElement> => crop(id, w, h, AROUND);

const faces = new Map<SkillId, Promise<string>>();
/** Only the face, for places as small as a button. */
export function faceUrl(id: SkillId): Promise<string> {
  let url = faces.get(id);
  if (!url) faces.set(id, (url = crop(id, 192, 192, 1).then((art) => art.toDataURL())));
  return url;
}

/** Somebody in a hood, in front of diamonds. Stands in for a picture that is missing. */
export function shadow(colour: string, width: number, height: number): HTMLCanvasElement {
  const [w, h] = [64, Math.round((64 * height) / width)];
  const p = new Pix(w, h);
  p.rect(0, 0, w, h, C.ink);
  p.shape(0, 0, w, h, colour, (x, y) => (Math.floor(x / 16 + y / 24) + Math.floor(x / 16 - y / 24)) % 2 === 0);
  const [cx, top] = [w / 2, h * 0.18];
  p.shape(0, 0, w, h, C.ink, (x, y) => y > top && Math.abs(x - cx) < Math.min(w * 0.44, 4 + (y - top) * 0.62));
  p.rect(cx - 9, h * 0.44, 5, 2, colour).rect(cx + 4, h * 0.44, 5, 2, colour);
  const large = new Pix(width, height); // this one is pixel art
  large.ctx.drawImage(p.canvas, 0, 0, width, height);
  return large.canvas;
}
