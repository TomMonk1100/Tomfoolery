// The Dark (section 4): it waits, then sweeps in from the left. It keeps its own clock, so slow time costs something.
// Flying just ahead of it is the edge: every spark is two, and some cards wake up there.
import { loseLight } from './damage';
import { DT } from './physics';
import { EDGE } from './powers';
import { updateGate } from './things';
import type { Flight, Input } from './types';

const EVERY = 4, FADE = 0.5, NEAR = 250, AGAIN = 330;

/** Foes are placed after the things, so a hunt's Gate is counted here, last of all. */
export function setup(f: Flight): void { updateGate(f); }

export function system(f: Flight, _input: Input, _dt: number): void {
  if (f.spec.kind === 'boss' || f.state === 'lost') return; // the Dark does not come to a boss
  const { ship } = f;
  if (!(f.cards.weekend && ship.landed !== null)) f.darkTime += DT;
  f.darkX = Math.max(0, f.darkSpeed * (f.darkTime - f.darkStart));
  const gap = ship.x - f.darkX;
  f.edge = f.darkX > 0 && gap < EDGE && gap > -30 && ship.landed === null;
  if (f.darkX <= 0) return;
  if (!f.darkWarned && gap < NEAR) { f.darkWarned = true; f.events.push({ type: 'dark-near' }); }
  else if (f.darkWarned && gap > AGAIN) f.darkWarned = false;

  const pad = ship.landed === null ? null : f.pads[ship.landed];
  const safe = ship.flicker > 0 || pad?.kind === 'gate' || pad?.kind === 'engine';
  if (gap >= 0 || safe) { f.inDark = Math.max(0, (f.inDark ?? 0) - DT * FADE); return; }
  f.heat = Math.max(0, f.heat - 0.15 * DT);
  f.inDark = (f.inDark ?? 0) + DT;
  if (f.inDark >= EVERY - 1e-9) { f.inDark = 0; loseLight(f, 'The Dark took a light'); }
}
