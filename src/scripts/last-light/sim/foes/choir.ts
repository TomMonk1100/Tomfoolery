// Choir: three heads sing in turn. While one sings, nothing near it can be hurt, and only that head can burn.
import { inFlame } from '../flame';
import type { Flight, Foe } from '../types';
import { airSite, type FoeDef, make, setMode, shipDistance, tell } from './common';

const BREATH = 0.7, SONG = 2.3, HEAR = 500, HEAD = 9;
export const HEAD_GAP = 19;

/** `a` is which head sings, or is about to. Between songs all three mouths are shut and the ward is down. */
function step(f: Flight, foe: Foe): void {
  if (foe.mode === 'sing') {
    if (foe.t < SONG) return;
    foe.a = (foe.a! + 1) % 3;
    setMode(foe, 'idle');
  } else if (foe.mode === 'idle') {
    if (shipDistance(f, foe.x, foe.y) < HEAR) tell(f, foe);
  } else if (foe.t >= BREATH) setMode(foe, 'sing');
}

export const choir: FoeDef = {
  kind: 'choir', cost: 5, act: 1, hp: 90, r: 28, step,
  burns: (f, foe) => foe.mode === 'sing' && inFlame(f, foe.x + (foe.a! - 1) * HEAD_GAP, foe.y, HEAD),
  spawn(f, rand) {
    const at = airSite(f, rand, 70, 180);
    return at && { ...make('choir', at.x, at.y), a: Math.floor(rand() * 3) };
  },
};
