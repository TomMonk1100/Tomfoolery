import type { Family } from './cards';
import { stream } from './rng';
import type { Stop } from './run-types';
import type { StopKind } from './types';

const DRAW: [StopKind, number][] = [['rescue', 26], ['hunt', 18], ['starfall', 18], ['vigil', 16], ['beacon', 12], ['signal', 10]];
const GIVES: readonly Family[] = ['ember', 'volt', 'clock', 'hollow', 'home', 'flight'];
export const flies = (k: StopKind) => k !== 'signal' && k !== 'forge';

/** One act: four layers three lanes wide, then the boss alone at layer 4, in lane 1. */
export function makeMap(seed: number, act: number): Stop[][] {
  const rng = stream(seed, `map:${act}`);
  const draw = () => { let r = rng() * 100; return DRAW.find(([, w]) => (r -= w) < 0)![0]; };
  // Three different stops in a layer, so there is always something to choose.
  const mixed = (): StopKind[] => { const kinds: StopKind[] = []; while (kinds.length < 3) { const k = draw(); if (!kinds.includes(k)) kinds.push(k); } return kinds; };
  const shuffled = <T>(list: readonly T[]) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  const layers: StopKind[][] = [act ? mixed().map((k) => (k === 'signal' ? 'rescue' : k)) : shuffled<StopKind>(['rescue', 'rescue', 'starfall']), mixed(), mixed(), ['forge', 'vigil', 'forge']];
  const map: Stop[][] = layers.map((kinds, layer) => {
    const gives = shuffled(GIVES);
    return kinds.map((kind, lane) => ({ layer, lane, kind, next: layer === 3 ? [1] : [lane - 1, lane, lane + 1].filter((l) => l >= 0 && l < 3), ...(flies(kind) && { gives: gives[lane] }) }));
  });
  map.push([{ layer: 4, lane: 1, kind: 'boss', next: [] }]);
  return map;
}
