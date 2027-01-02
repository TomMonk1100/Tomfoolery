/**
 * Deterministic PRNG (mulberry32) and friendly 5-character seed/room codes.
 * Pure TypeScript with zero DOM dependencies so boards and multiplayer replays
 * reproduce bit-for-bit across clients and tests.
 */

export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** Float in [min, max). */
  float(min: number, max: number): number;
  /** Picks one element from a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Returns a shuffled shallow copy of the array. */
  shuffle<T>(items: readonly T[]): T[];
  /** Returns a boolean that is true with probability `p`. */
  chance(p: number): boolean;
}

export function createRng(seed: number): Rng {
  let a = (seed >>> 0) || 0x9e3779b9;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min: number, max: number): number {
      const lo = Math.ceil(min);
      const hi = Math.floor(max);
      if (hi <= lo) return lo;
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    float(min: number, max: number): number {
      return min + next() * (max - min);
    },
    pick<T>(items: readonly T[]): T {
      return items[Math.floor(next() * items.length)];
    },
    shuffle<T>(items: readonly T[]): T[] {
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    },
    chance(p: number): boolean {
      return next() < p;
    },
  };
}

/** Alphabet excludes ambiguous 0, O, 1, I. */
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Derives a stable unsigned 32-bit seed from any user-typed seed or room code. */
export function seedFromCode(raw: string): number {
  const clean = raw.trim().toUpperCase();
  if (!clean) return 0xc0ffee11 >>> 0;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

/** Encodes a numeric seed into a readable 5-character code. */
export function codeFromSeed(seed: number): string {
  let n = seed >>> 0;
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += CODE_ALPHABET[n % CODE_ALPHABET.length];
    n = Math.floor(n / CODE_ALPHABET.length) ^ ((seed >>> (i * 5)) & 31);
    n = Math.abs(n);
  }
  return out;
}

/** Generates a random room code using crypto when available. */
export function randomRoomCode(): string {
  const bytes = new Uint8Array(5);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 5; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < 5; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

/** Mixes two 32-bit integers into a deterministic sub-seed. */
export function hashSeed(a: number, b: number): number {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0 || 1;
}
