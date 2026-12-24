/**
 * Hero portraits. Drop images into `src/client/assets/portraits` and they appear
 * here by file name. Until then, stand-ins are drawn from the portrait's id.
 */
import { C } from './palette.ts';
import { hash, Pix } from './pix.ts';

export const PORTRAIT = { w: 64, h: 80 } as const;
/** Art up to this size is taken to be pixel art already, and is not resampled. */
const PIXEL_ART_MAX = 128;

const files = import.meta.glob<string>('../../assets/portraits/*.{png,webp,jpg,jpeg,gif}', {
  eager: true,
  query: '?url',
  import: 'default',
});
/** 'Triệu Vân.png' becomes 'trieu-van', short and plain enough for the server to accept. */
const idOf = (path: string): string =>
  path.split('/').at(-1)!.replace(/\.\w+$/, '').normalize('NFD').replaceAll(/\p{M}/gu, '').replaceAll(/đ/gi, 'd')
    .toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replaceAll(/^-|-$/g, '').slice(0, 28);

const supplied = new Map<string, string>();
for (const [path, url] of Object.entries(files)) {
  let id = idOf(path) || 'hero';
  while (supplied.has(id)) id += 'x';
  supplied.set(id, url);
}

const STAND_INS = Array.from({ length: 8 }, (_, i) => `hero-${i + 1}`);

/** What a player can choose from. Files named bot-1, bot-2… are kept for the bots. */
export const PORTRAIT_IDS: readonly string[] = (() => {
  const own = [...supplied.keys()].filter((id) => !id.startsWith('bot-')).sort();
  return own.length > 0 ? own : STAND_INS;
})();

const cache = new Map<string, Promise<HTMLCanvasElement>>();
export function portrait(id: string): Promise<HTMLCanvasElement> {
  let art = cache.get(id);
  if (!art) {
    const url = supplied.get(id);
    cache.set(id, (art = url ? load(url).catch(() => standIn(id)) : Promise.resolve(standIn(id))));
  }
  return art;
}

/** Fills the frame with the picture, cropping from the bottom and sides so faces stay in view. */
async function load(url: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const p = new Pix(PORTRAIT.w, PORTRAIT.h);
  const scale = Math.max(PORTRAIT.w / image.width, PORTRAIT.h / image.height);
  const [w, h] = [PORTRAIT.w / scale, PORTRAIT.h / scale];
  p.ctx.imageSmoothingEnabled = image.width > PIXEL_ART_MAX;
  p.ctx.imageSmoothingQuality = 'high';
  p.ctx.drawImage(image, (image.width - w) / 2, (image.height - h) * 0.15, w, h, 0, 0, PORTRAIT.w, PORTRAIT.h);
  return p.canvas;
}

const BACKDROPS = [[C.wine, '#7c1530'], [C.pine, '#0c5c46'], [C.navy, '#212f70'], [C.plum, C.night], ['#8a4b2a', '#5f301a'], [C.teal, '#136f7a']] as const;
const HAIR = [C.ink, '#3d2418', '#6b2c1c', '#4a3b78', '#1d4a52', '#b8862e'];
const CLOTHES = [C.red, C.jade, C.sky, C.gold, C.violet, C.amber, C.pink, C.cream];

function standIn(id: string): HTMLCanvasElement {
  // Numbered ids walk through the options one by one, so no two in the picker look alike.
  const n = Number(/(\d+)$/.exec(id)?.[1] ?? 0) || (hash(id) % 97) + 1;
  const { w, h } = PORTRAIT;
  const p = new Pix(w, h);
  const [light, dark] = BACKDROPS[n % BACKDROPS.length]!;
  p.rect(0, 0, w, h, light);
  p.shape(0, 0, w, h, dark, (x, y) => Math.floor((Math.atan2(y - 40, x - 32) / Math.PI) * 9 + 9) % 2 === 0);
  if (id.startsWith('bot-')) robot(p, n);
  else hero(p, n);
  return p.canvas;
}

function hero(p: Pix, n: number): void {
  const hair = HAIR[n % HAIR.length]!;
  const cloth = CLOTHES[(n * 3) % CLOTHES.length]!;
  const style = n % 4;
  const hat = n % 8;

  if (style === 1) p.panel(11, 18, 42, 50, C.ink, [6, 4, 2, 1]).panel(12, 19, 40, 48, hair, [6, 4, 2, 1]); // long hair behind
  p.panel(6, 58, 52, 30, C.ink, [10, 6, 3, 1]).panel(7, 59, 50, 30, cloth, [10, 6, 3, 1]);
  p.shape(22, 58, 20, 14, C.cream, (x, y) => Math.abs(x - 10) < 10 - y);
  p.rect(26, 50, 12, 10, C.ink).rect(27, 50, 10, 10, C.tan);

  p.panel(15, 20, 34, 36, C.ink, [5, 3, 2, 1, 1]).panel(16, 21, 32, 34, C.skin, [5, 3, 2, 1, 1]);
  p.rect(12, 36, 4, 7, C.ink).rect(13, 37, 3, 5, C.skin).rect(48, 36, 4, 7, C.ink).rect(48, 37, 3, 5, C.skin);
  p.rect(20, 45, 5, 2, C.pink).rect(39, 45, 5, 2, C.pink);
  for (const x of [22, 37]) {
    if (n % 5 === 3) p.rect(x, 40, 6, 2, C.ink); // smug
    else p.rect(x, 36, 5, 8, C.ink).rect(x + 1, 37, 2, 3, C.white).dot(x + 3, 42, C.white);
  }
  p.rect(20, 33, 8, 2, hair).rect(36, 33, 8, 2, hair);
  if (n % 3 === 0) p.panel(27, 47, 10, 5, C.ink, [1]).rect(28, 48, 8, 2, C.red);
  else p.rect(28, 48, 8, 1, C.ink).dot(27, 47, C.ink).dot(36, 47, C.ink);

  // Hair on top, one of four fringes.
  p.panel(13, 14, 38, 18, C.ink, [8, 5, 3, 2, 1]).panel(14, 15, 36, 16, hair, [8, 5, 3, 2, 1]);
  p.shape(16, 27, 32, 7, C.skin, (x, y) => {
    if (style === 0) return y > 3 + Math.abs(((x + 4) % 8) - 4) * 0.9;
    if (style === 1) return y > 6 - Math.abs(x - 16) * 0.28;
    if (style === 2) return y > 1 + x * 0.16;
    return y > 5 - (Math.floor(x / 5) % 2) * 3;
  });
  p.rect(20, 18, 10, 2, '#ffffff40');

  if (hat === 1 || hat === 6) nonLa(p);
  else if (hat === 2) p.rect(13, 25, 38, 5, C.ink).rect(13, 26, 38, 3, C.red).rect(28, 25, 8, 5, C.gold);
  else if (hat === 3) p.rect(20, 35, 11, 10, C.ink).rect(34, 35, 11, 10, C.ink).rect(31, 38, 3, 2, C.ink).rect(22, 37, 7, 6, '#8fe3ff').rect(36, 37, 7, 6, '#8fe3ff').rect(23, 38, 2, 2, C.white).rect(37, 38, 2, 2, C.white);
  else if (hat === 4) p.bitmap(22, 6, ['#...##...#', '##..##..##', '##########', '##########', '##########'].map((r) => [...r].map((c) => c + c).join('')), C.gold).rect(22, 11, 20, 2, C.amber);
  else if (hat === 5) p.oval(38, 10, 14, 14, C.ink).oval(39, 11, 12, 12, C.pink).oval(43, 15, 4, 4, C.gold);
  else if (hat === 7) p.oval(22, 2, 20, 16, C.ink).oval(23, 3, 18, 14, hair);
}

function nonLa(p: Pix): void {
  for (let i = 0; i < 22; i++) {
    const half = Math.round(2 + i * 1.32);
    p.rect(32 - half - 1, 6 + i, half * 2 + 2, 1, C.ink);
    p.rect(32 - half, 6 + i, half * 2, 1, i > 19 ? C.brown : i % 5 === 4 ? C.sand : '#f0d79a');
  }
}

function robot(p: Pix, n: number): void {
  const shell = [C.ash, C.sky, C.jade, C.gold, C.pink, C.violet][n % 6]!;
  const glow = [C.jade, C.gold, C.red, C.sky, C.jade, C.amber][n % 6]!;
  p.panel(8, 60, 48, 26, C.ink, [6, 3, 1]).panel(9, 61, 46, 26, shell, [6, 3, 1]);
  p.panel(22, 66, 20, 12, C.ink, [1]).rect(25, 69, 3, 3, glow).rect(31, 69, 3, 3, C.red).rect(37, 69, 3, 3, C.gold);
  p.rect(26, 54, 12, 8, C.ink).rect(27, 55, 10, 2, C.ash).rect(27, 58, 10, 2, C.ash);
  p.rect(31, 8, 2, 12, C.ink).oval(27, 3, 10, 9, C.ink).oval(28, 4, 8, 7, glow).rect(29, 5, 2, 2, C.white);
  p.panel(9, 18, 46, 38, C.ink, [3, 2, 1]).panel(10, 19, 44, 36, shell, [3, 2, 1]);
  p.rect(12, 20, 40, 2, '#ffffff60').rect(12, 52, 40, 2, '#00000030');
  p.rect(5, 30, 4, 12, C.ink).rect(55, 30, 4, 12, C.ink);
  p.panel(14, 25, 36, 24, C.ink, [2, 1]);
  const eyes = [
    ['.####.', '######', '######', '######', '.####.'],
    ['######', '######', '......', '......', '......'],
    ['#....#', '.#..#.', '..##..', '.#..#.', '#....#'],
    ['..##..', '.####.', '######', '##..##', '#....#'],
  ][n % 4]!;
  p.bitmap(19, 31, eyes, glow).bitmap(39, 31, eyes, glow);
  if (n % 2) for (let i = 0; i < 5; i++) p.rect(23 + i * 4, 42 + (i % 2) * 2, 3, 2, glow);
  else p.rect(24, 43, 16, 2, glow);
}
