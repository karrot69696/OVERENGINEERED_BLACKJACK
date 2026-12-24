/**
 * Deterministic random numbers built on the ChaCha block function (8 rounds).
 *
 * Two properties matter here. The state is plain JSON, so a match can be saved
 * and replayed exactly. And seeing past cards does not let anyone work out the
 * next shuffle, which a small generator such as sfc32 would not guarantee.
 */
export interface RngState {
  key: number[]; // eight 32-bit words
  block: number;
  used: number; // words already taken from the current block
}

export function seedRng(key: readonly number[]): RngState {
  if (key.length !== 8) throw new Error('RNG key must be eight 32-bit words');
  return { key: key.map((w) => w >>> 0), block: 0, used: 0 };
}

const rotl = (x: number, n: number): number => ((x << n) | (x >>> (32 - n))) >>> 0;

function chachaBlock(key: readonly number[], counter: number): Uint32Array {
  const start = new Uint32Array(16);
  start.set([0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]);
  start.set(key, 4);
  start[12] = counter;
  const s = start.slice();
  const quarter = (a: number, b: number, c: number, d: number): void => {
    s[a] = s[a]! + s[b]!;
    s[d] = rotl(s[d]! ^ s[a]!, 16);
    s[c] = s[c]! + s[d]!;
    s[b] = rotl(s[b]! ^ s[c]!, 12);
    s[a] = s[a]! + s[b]!;
    s[d] = rotl(s[d]! ^ s[a]!, 8);
    s[c] = s[c]! + s[d]!;
    s[b] = rotl(s[b]! ^ s[c]!, 7);
  };
  for (let i = 0; i < 4; i++) {
    quarter(0, 4, 8, 12);
    quarter(1, 5, 9, 13);
    quarter(2, 6, 10, 14);
    quarter(3, 7, 11, 15);
    quarter(0, 5, 10, 15);
    quarter(1, 6, 11, 12);
    quarter(2, 7, 8, 13);
    quarter(3, 4, 9, 14);
  }
  for (let i = 0; i < 16; i++) s[i] = s[i]! + start[i]!;
  return s;
}

function nextWord(rng: RngState): number {
  if (rng.used === 16) {
    rng.block++;
    rng.used = 0;
  }
  return chachaBlock(rng.key, rng.block)[rng.used++]!;
}

/** Uniform integer in [0, n). Rejects the biased tail instead of using a bare modulo. */
export function randomInt(rng: RngState, n: number): number {
  const limit = 2 ** 32 - (2 ** 32 % n);
  let word = nextWord(rng);
  while (word >= limit) word = nextWord(rng);
  return word % n;
}

export function shuffle<T>(rng: RngState, items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
