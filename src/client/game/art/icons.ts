/** 16 by 16 pictures for buttons, and the colour of every skill. */
import type { SkillId } from '../../../engine/index.ts';
import { C } from './palette.ts';
import { Pix, type Bitmap } from './pix.ts';

const KEY: Record<string, string> = {
  k: C.ink, w: C.white, c: C.cream, s: C.sand, b: C.brown, y: C.gold, a: C.amber, r: C.red, d: C.wine,
  g: C.jade, p: C.pine, t: C.teal, u: C.sky, n: C.navy, v: C.violet, i: C.pink, m: C.mauve, x: C.ash,
};

/** Taken from the picture of each skill, see `heroes.ts`. */
export const SKILL_COLOUR: Record<SkillId, string> = {
  traHang: '#a994ff',
  hackNao: '#ff8ad4',
  latKeo: '#2fd6c6',
  quayXe: '#6a8cff',
  beLai: '#3fb6ff',
  gatGio: '#5be36c',
  choVay: '#e0243f',
  daoLua: '#ffc21f',
  batBai: '#b9cbe0',
  liDon: '#ff6b6b',
  anhEm: '#f0338f',
  chiemHuu: '#4f6bd8',
  quyNhap: '#c8353f',
  xoaSo: '#ff7a2e',
  bienHinh: '#c77dff',
  khoMau: '#9b4dff',
  chemDau: '#a8dcea',
  suyLuan: '#d9a520',
  tienTri: '#5cc7c0',
};

const ART = {
  crown: [
    '................', '................', '.......kk.......', '..k...kyyk...k..', '.kyk..kyyk..kyk.', '.kyyk.kyyk.kyyk.', '.kyyykyyyykyyyk.', '.kyyyyyyyyyyyyk.',
    '.kyyyyyrryyyyyk.', '.kyryyyrryyyryk.', '.kyyyyyyyyyyyyk.', '.kaaaaaaaaaaaak.', '.kkkkkkkkkkkkkk.', '................', '................', '................',
  ],
  // A page of notes.
  log: [
    '................', '..kkkkkkkkkkk...', '..kcccccccccck..', '..kcccccccccck..', '..kcmmmmmmmcck..', '..kcccccccccck..', '..kcmmmmmcccck..', '..kcccccccccck..',
    '..kcmmmmmmmcck..', '..kcccccccccck..', '..kcmmmmcccrck..', '..kccccccccrck..', '..kcccccccccck..', '..kssssssssssk..', '..kkkkkkkkkkkk..', '................',
  ],
  // A speech bubble.
  chat: [
    '................', '..kkkkkkkkkkkk..', '.kcccccccccccck.', '.kcccccccccccck.', '.kcccccccccccck.', '.kcckkcckkccckk.', '.kcckkcckkccckk.', '.kcccccccccccck.',
    '.kcccccccccccck.', '.kssssssssssssk.', '..kkkkkcckkkkk..', '......kck.......', '......kk........', '......k.........', '................', '................',
  ],
  // A cog.
  menu: [
    '................', '......kkkk......', '..kkk.kcck.kkk..', '..kcckkcckkcck..', '..kccccccccck...', '...kcccccccck...', '.kkkccckkccckkk.', '.kcccck..kcccck.',
    '.ksscck..kccssk.', '.kkksccccccskkk.', '...kcccccccck...', '..kccsccccscck..', '..ksskkssksskk..', '..kkk.kssk.kkk..', '......kkkk......', '................',
  ],
} satisfies Record<string, Bitmap>;

export type IconId = keyof typeof ART;

const cache = new Map<IconId, Pix>();
export function icon(id: IconId): Pix {
  let art = cache.get(id);
  if (!art) cache.set(id, (art = new Pix(16, 16).bitmap(0, 0, ART[id], C.ink, KEY)));
  return art;
}

const urls = new Map<IconId, string>();
export function iconUrl(id: IconId): string {
  let url = urls.get(id);
  if (!url) urls.set(id, (url = icon(id).canvas.toDataURL()));
  return url;
}
