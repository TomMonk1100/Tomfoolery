import { stream } from './rng';
import type { Reward, Stop } from './run-types';
import type { StopKind } from './types';

const DRAW: [StopKind, number][] = [['rescue', 30], ['salvage', 25], ['hunt', 20], ['beacon', 15], ['signal', 10]];

const REWARDS: readonly Reward[] = ['guns', 'engine', 'hull', 'odd'];
const flies = (k: StopKind) => k === 'rescue' || k === 'salvage' || k === 'hunt' || k === 'beacon';

/** One act: four layers three lanes wide, then the boss alone at layer 4, in lane 1. */
export function makeMap(seed: number, act: number): Stop[][] {
  const rng = stream(seed, `map:${act}`);
  const draw = () => { let r = rng() * 100; return DRAW.find(([, w]) => (r -= w) < 0)![0]; };
  const mixed = (): StopKind[] => {
    const kinds = [draw(), draw(), draw()];
    // Never three alike, and one signal at most, so there is always flying to choose between.
    while (kinds.every((k) => k === kinds[0]) || kinds.filter((k) => k === 'signal').length > 1) { kinds[1] = draw(); kinds[2] = draw(); }
    return kinds;
  };
  const first: StopKind[] = ['rescue', 'rescue', 'rescue'];
  first[Math.floor(rng() * 3)] = 'hunt';
  const layers: StopKind[][] = [first, mixed(), mixed(), ['forge', 'beacon', 'forge']];
  const shuffled = <T>(list: readonly T[]) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  /** What each lane's stop gives. No two alike in a layer, and guns in each of the first three, so every road passes one. */
  const rewards = (kinds: StopKind[], layer: number): (Reward | undefined)[] => {
    const lanes = kinds.flatMap((k, lane) => (flies(k) ? [lane] : [])), others = shuffled(REWARDS.slice(1));
    let gun = -1;
    if (layer === 0) { const calm = lanes.filter((l) => kinds[l] === 'rescue'); gun = calm[Math.floor(rng() * calm.length)]; } // a first gun without a hunt
    else if (layer < 3) gun = lanes.includes(1) ? 1 : lanes[Math.floor(rng() * lanes.length)];
    else others.splice(Math.floor(rng() * 4), 0, 'guns'); // the one beacon may give anything
    return kinds.map((_, lane) => (!lanes.includes(lane) ? undefined : lane === gun ? 'guns' : others.pop()));
  };
  const map: Stop[][] = layers.map((kinds, layer) => {
    const gives = rewards(kinds, layer);
    return kinds.map((kind, lane) => ({
      layer, lane, kind, next: layer === 3 ? [1] : [lane - 1, lane, lane + 1].filter((l) => l >= 0 && l < 3), ...(gives[lane] && { reward: gives[lane] }),
    }));
  });
  map.push([{ layer: 4, lane: 1, kind: 'boss', next: [] }]);
  return map;
}
