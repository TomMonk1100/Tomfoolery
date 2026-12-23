import { mulberry32 } from '../../lander/rng';
import type { RngResult } from './types';

export function sampleUnit(seed: number, calls: number): RngResult {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < calls; i++) {
    rng();
  }
  const value = rng();
  return {
    value,
    nextCalls: calls + 1,
  };
}

export function sampleInt(seed: number, calls: number, min: number, maxInclusive: number): RngResult {
  const unit = sampleUnit(seed, calls);
  const value = min + Math.floor(unit.value * (maxInclusive - min + 1));
  return {
    value,
    nextCalls: unit.nextCalls,
  };
}

export function createSeededRng(seed: number, startCalls = 0) {
  let calls = startCalls;
  const s = seed >>> 0;
  return {
    next(): number {
      const res = sampleUnit(s, calls);
      calls = res.nextCalls;
      return res.value;
    },
    int(min: number, maxInclusive: number): number {
      const res = sampleInt(s, calls, min, maxInclusive);
      calls = res.nextCalls;
      return res.value;
    },
    get calls() {
      return calls;
    },
  };
}
