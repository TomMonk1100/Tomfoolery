import type { Clock } from './types';

export interface TestClock extends Clock {
  advance(ms: number): number;
  setNow(ms: number): void;
}

export function createSystemClock(): Clock {
  return {
    now: () => Date.now(),
    monotonic: () => performance.now(),
  };
}

export function createTestClock(initialMs = 0): TestClock {
  let currentWall = initialMs;
  let currentMono = 0;

  return {
    now: () => currentWall,
    monotonic: () => currentMono,
    advance(ms: number): number {
      if (ms > 0) {
        currentMono += ms;
      }
      currentWall += ms;
      return currentWall;
    },
    setNow(ms: number): void {
      currentWall = ms;
    },
  };
}
