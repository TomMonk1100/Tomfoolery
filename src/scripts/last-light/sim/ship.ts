// The four ships. Each starts with its own card and flies its own way; everything after that is cards.
import type { Cards, ShipStats } from './types';

export interface Frame { id: string; name: string; text: string; cards: Cards; lights: number; dashes: number; stats: ShipStats }
const BASE: ShipStats = { power: 190, turn: 3.6, quick: 1, speedTol: 68, angleTol: 0.3, windX: 1, feet: 22, halfWidth: 16 };
const frame = (id: string, name: string, text: string, cards: Cards, lights: number, dashes: number, stats: Partial<ShipStats> = {}): Frame => ({ id, name, text, cards, lights, dashes, stats: { ...BASE, ...stats } });
export const FRAMES: readonly Frame[] = [
  frame('ninth', 'The Ninth Life', 'Theo’s own ship. Plain, patched, and it flies. The cards do the rest.', { pilot: 1 }, 0, 1),
  frame('matchstick', 'Matchstick', 'A racer. Very quick, two dashes, one hull fewer.', { pilot: 1, tinder: 1 }, -1, 2, { quick: 1.3, power: 240, turn: 4.6, halfWidth: 13 }),
  frame('guard', 'The Old Guard', 'A gunship. Slow and hard to kill: two more hull, and the clock hand.', { pilot: 1, secondhand: 1 }, 2, 1, { quick: 0.8, power: 165, turn: 3, halfWidth: 19, speedTol: 82 }),
  frame('ferry', 'The Night Ferry', 'A crew ship. Everyone aboard shoots. Two of the crew are always aboard.', { windows: 2 }, 1, 1, { quick: 0.92, halfWidth: 20, speedTol: 74 }),
];
export const FRAME: Readonly<Record<string, Frame>> = Object.fromEntries(FRAMES.map((f) => [f.id, f]));
