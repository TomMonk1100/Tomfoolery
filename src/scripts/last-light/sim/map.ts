import { stream } from './rng';
import type { Stop } from './run-types';
import type { StopKind } from './types';

const DRAW: [StopKind, number][] = [['rescue', 30], ['salvage', 25], ['hunt', 20], ['beacon', 15], ['signal', 10]];

/** One act: four layers three lanes wide, then the boss alone at layer 4, in lane 1. */
export function makeMap(seed: number, act: number): Stop[][] {
  const rng = stream(seed, `map:${act}`);
  const draw = () => { let r = rng() * 100; return DRAW.find(([, w]) => (r -= w) < 0)![0]; };
  const mixed = (): StopKind[] => {
    const kinds = [draw(), draw(), draw()];
    while (kinds.every((k) => k === kinds[0])) kinds[2] = draw();
    return kinds;
  };
  const layers: StopKind[][] = [['rescue', 'rescue', 'rescue'], mixed(), mixed(), ['forge', 'beacon', 'forge']];
  const map: Stop[][] = layers.map((kinds, layer) => kinds.map((kind, lane) => (
    { layer, lane, kind, next: layer === 3 ? [1] : [lane - 1, lane, lane + 1].filter((l) => l >= 0 && l < 3) })));
  map.push([{ layer: 4, lane: 1, kind: 'boss', next: [] }]);
  return map;
}
