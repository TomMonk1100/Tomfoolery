// Section 5: hold both parts and the pair lights up. What each one does is in sim/behaviors.ts.
import type { Build } from '../sim/types';

export interface Pair { id: string; name: string; parts: [string, string]; extra: string }

export const PAIRS: readonly Pair[] = [
  { id: 'texmex', name: 'Tex-Mex Afterburner', parts: ['jalapeno', 'diner'], extra: 'Each pickup gives 3 s of double flame damage' },
  { id: 'carb', name: 'Carb Overload', parts: ['noodle', 'twin'], extra: 'Noodles pile up twice as fast' },
  { id: 'breakfast', name: 'Breakfast Rush', parts: ['bell', 'diner'], extra: 'Camp landings ring twice' },
  { id: 'nest', name: 'Royal Nest', parts: ['goose', 'magnet'], extra: 'Each egg is worth 4 more' },
  { id: 'night', name: 'Night Shift', parts: ['star-boiler', 'arc'], extra: 'The lamp reaches twice as far' },
  { id: 'borrowed', name: 'Borrowed Time', parts: ['hourglass', 'clock'], extra: 'The Dark stops during slow time' },
  { id: 'hive', name: 'Hive Mind', parts: ['bees', 'radio'], extra: 'One more bee' },
  { id: 'soft', name: 'Soft Landing', parts: ['noodle', 'gecko'], extra: 'Digs give double scrap' },
];

/** The pairs this ship has both halves of. A broken part counts for nothing. */
export function pairsIn(build: Build): Pair[] {
  const has = (id: string) => build.parts.some((p) => p.part === id && !p.broken);
  return PAIRS.filter((pair) => pair.parts.every(has));
}
