// What the bosses share.
import { sendTo } from '../fight';
import type { Flight } from '../types';

/** A few small ones, thrown out around a point. */
export function summon(f: Flight, kind: string, x: number, y: number, n: number): void {
  if (f.foes.filter((e) => e.kind === kind && e.mode !== 'dead').length > 10) return;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; sendTo(f, kind, x + Math.cos(a) * 30, y + Math.sin(a) * 26); }
}
