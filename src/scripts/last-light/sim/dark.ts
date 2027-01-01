// The Dark (section 4): it waits, then sweeps in from the left. It keeps its own clock, so slow time costs something.
import { updateGate } from './flame';
import { loseLight } from './damage';
import { DT } from './physics';
import type { Flight, Input } from './types';

const DRAIN = 12, EVERY = 4, FADE = 0.5, NEAR = 250, AGAIN = 300;

/** Foes are placed after the flame's setup, so a hunt's Gate is counted again here, last of all. */
export function setup(f: Flight): void {
  updateGate(f);
}

export function system(f: Flight, _input: Input, _dt: number): void {
  if (f.spec.kind === 'boss' || f.state === 'lost') return; // the Dark does not come to a boss
  const { ship } = f;
  f.darkTime += DT;
  f.darkX = Math.max(0, f.darkSpeed * (f.darkTime - f.darkStart));
  if (f.darkX <= 0) return;

  const gap = ship.x - f.darkX;
  if (!f.darkWarned && gap < NEAR) { f.darkWarned = true; f.events.push({ type: 'dark-near' }); }
  else if (f.darkWarned && gap > AGAIN) f.darkWarned = false;

  const pad = ship.landed === null ? null : f.pads[ship.landed];
  const safe = ship.flicker > 0 || pad?.kind === 'gate' || pad?.kind === 'boss';
  if (gap >= 0 || safe) { f.inDark = Math.max(0, (f.inDark ?? 0) - DT * FADE); return; }
  ship.fuel = Math.max(0, ship.fuel - DRAIN * DT);
  f.inDark = (f.inDark ?? 0) + DT;
  if (f.inDark >= EVERY - 1e-9) { f.inDark = 0; loseLight(f, 'The Dark took a light'); }
}
