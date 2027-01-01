// Mine: hangs still. Come close and it goes off 0.7 s later, and it hurts the other Hush too.
import { hurtShip } from '../damage';
import type { Flight, Foe } from '../types';
import { airSite, die, type FoeDef, hurtFoe, make, shipDistance, tell } from './common';

const TRIP = 45, FUSE = 0.7, BLAST = 60, BLAST_DAMAGE = 40;

function step(f: Flight, foe: Foe): void {
  if (foe.mode === 'idle') {
    if (shipDistance(f, foe.x, foe.y) < TRIP) tell(f, foe);
    return;
  }
  if (foe.t < FUSE) return;
  die(f, foe);
  foe.b = BLAST; // it went off, so the view draws the blast
  if (shipDistance(f, foe.x, foe.y) <= BLAST) hurtShip(f, foe.x, foe.y, 'A mine got you');
  for (const other of f.foes) {
    if (other !== foe && Math.hypot(other.x - foe.x, other.y - foe.y) <= BLAST) hurtFoe(f, other, BLAST_DAMAGE);
  }
}

export const mine: FoeDef = {
  kind: 'mine', cost: 1, act: 0, hp: 1, r: 10, step,
  spawn(f, rand) {
    const at = airSite(f, rand, 45, 170);
    return at && make('mine', at.x, at.y);
  },
};
