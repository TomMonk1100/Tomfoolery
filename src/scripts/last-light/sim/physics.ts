import { groundAt } from './ground';
import type { Point } from './types';

export const DT = 1 / 120;
export const CEILING = 130;
/** How high this flight may go. There is open sky over a boss: the Last Hour's long hand can be flown over. */
export const ceiling = (f: { spec: { kind: string; act: number } }) => (f.spec.kind === 'boss' ? [70, 70, -70][f.spec.act] : CEILING);

const under = (ground: Point[], x: number, y: number) => y > groundAt(ground, x) + 1e-6;

/**
 * Where along a step (0..1) the point first goes into the ground, or -1. Samples
 * the segment and then bisects, so a fast fall can't tunnel through a spike.
 */
export function sweptGround(ground: Point[], x0: number, y0: number, x1: number, y1: number): number {
  const n = Math.max(5, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!under(ground, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) continue;
    let lo = (i - 1) / n, hi = t;
    for (let k = 0; k < 6; k++) {
      const m = (lo + hi) / 2;
      if (under(ground, x0 + (x1 - x0) * m, y0 + (y1 - y0) * m)) hi = m; else lo = m;
    }
    return hi;
  }
  return -1;
}
