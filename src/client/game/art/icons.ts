/** 16 by 16 pictures: one per skill, and a few for buttons. */
import type { SkillId } from '../../../engine/index.ts';
import { C } from './palette.ts';
import { Pix, type Bitmap } from './pix.ts';

const KEY: Record<string, string> = {
  k: C.ink, w: C.white, c: C.cream, s: C.sand, b: C.brown, y: C.gold, a: C.amber, r: C.red, d: C.wine,
  g: C.jade, p: C.pine, t: C.teal, u: C.sky, n: C.navy, v: C.violet, i: C.pink, m: C.mauve, x: C.ash,
};

export const SKILL_COLOUR: Record<SkillId, string> = {
  traHang: C.amber,
  hackNao: C.pink,
  latKeo: C.red,
  quayXe: C.violet,
  beLai: C.sky,
};

const ART = {
  // A parcel with a return arrow.
  traHang: [
    '................', '.....kkkkk......', '....kgggggk.....', '..k.kkkkkkgk....', '.kgk....kggk....', 'kggkkkkkkggk....', 'kgggggggggk.....', '.kgkkkkkkk......',
    '..kkkkkkkkkkkkk.', '..kssssyysssssk.', '..kaaaayyaaaaak.', '..kaaaayyaaaaak.', '..kaaaaaaaaaaak.', '..kbbbbbbbbbbbk.', '..kkkkkkkkkkkkk.', '................',
  ],
  // A brain with a lightning bolt.
  hackNao: [
    '................', '....kkkkkkk.....', '...kiiikiiikk...', '..kiiiikiiiiik..', '.kiikiikiikiiik.', '.kiiikkkiiikiik.', '.kikiiikiiiiiik.', '.kiiikiiyykiiik.',
    '.kiikiiyykiikik.', '..kiiiyyyykiik..', '..kkiiikyykiik..', '....kkiyykkkk...', '......kykdk.....', '.......kkdk.....', '........kk......', '................',
  ],
  // Two arrows trading places.
  latKeo: [
    '................', '.........kk.....', '.kkkkkkkkkrkk...', '.krrrrrrrrrrrk..', '.krrrrrrrrrrrrk.', '.kddddddddrdrk..', '.kkkkkkkkkrkk...', '.........kk.....',
    '.....kk.........', '...kkykkkkkkkkk.', '..kyyyyyyyyyyyk.', '.kyyyyyyyyyyyyk.', '..kyayaaaaaaaak.', '...kkykkkkkkkkk.', '.....kk.........', '................',
  ],
  // A U-turn arrow around a clock.
  quayXe: [
    '................', '....kkkkkkk.....', '...kvvvvvvvk....', '..kvvkkkkkvvk...', '.kvvkcccccvvk...', '.kvkccckccckvk..', '.kvkccckccckvk..', '.kvkccckkcckvk..',
    '.kvkcccccckkvk..', '.kvvkccccckvvkk.', 'kkvvkkkkkkvvvvvk', 'kvvvvk....kvvvk.', '.kvvk......kvk..', '..kk........k...', '................', '................',
  ],
  // A steering wheel.
  beLai: [
    '................', '.....kkkkkk.....', '...kkuuuuuukk...', '..kuukkkkkkuuk..', '..kuk......kuk..', '.kuk........kuk.', '.kukkkkkkkkkkuk.', '.kuuuuuyyuuuuuk.',
    '.kukkkuyyukkkuk.', '.kuk..kuuk..kuk.', '..kuk.kuuk.kuk..', '..kuukkuukkuuk..', '...kkuuuuuukk...', '.....kkkkkk.....', '................', '................',
  ],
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

/** The tile behind a skill icon: its own colour, dark enough for the icon to stand out. */
export const SKILL_TILE: Record<SkillId, string> = {
  traHang: '#6b3413',
  hackNao: '#6b2350',
  latKeo: '#5c1526',
  quayXe: '#432375',
  beLai: '#1d3f76',
};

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
