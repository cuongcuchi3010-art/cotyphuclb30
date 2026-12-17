import type { Rng } from './types.js';

/** RNG có seed (mulberry32): cùng seed + cùng log hành động thì tái hiện đúng ván */
export function seededRng(seed: number): Rng & { seed: () => number } {
  let a = seed >>> 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    seed: () => a,
  };
}
