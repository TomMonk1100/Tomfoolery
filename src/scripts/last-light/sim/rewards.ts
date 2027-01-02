import { PART, PARTS } from './parts';
import type { Offer, Reward } from './run-types';
import type { PartClass, PartDef, Rarity, StopKind } from './types';

export const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const WEIGHT: Record<Rarity, number> = { common: 100, uncommon: 55, rare: 22, epic: 9, legendary: 3.5 };
const ACT_LUCK = [1, 1.5, 2.2], ACT_PRICE = [1, 1.15, 1.3];

export const STOP_SCRAP: Record<StopKind, number> = { rescue: 25, salvage: 0, hunt: 40, beacon: 30, boss: 80, signal: 0, forge: 0 };
const AT_LEAST: Partial<Record<StopKind, Rarity>> = { hunt: 'uncommon', beacon: 'rare', boss: 'epic' };

/** Which parts a stop's reward draws from. Every part but the Bell is in exactly one. */
export const REWARD: Record<Reward, readonly string[]> = {
  guns: ['pepper', 'arc', 'rivet', 'rocket', 'bees', 'tesla', 'bell', 'belt', 'lens', 'boiler', 'tall-boiler', 'star-boiler'],
  engine: ['stub', 'whisper', 'twin', 'jalapeno', 'noodle', 'hole', 'tank', 'tall-tank', 'scoop', 'gyro', 'winch'],
  hull: ['leg', 'claw', 'skate', 'gecko', 'cot', 'bunks', 'diner', 'plate', 'bubble', 'deflector', 'ram', 'spring', 'coil', 'fins', 'sextant', 'magnet', 'radio'],
  odd: ['shell', 'firework', 'overload', 'hook', 'hourglass', 'door', 'furnace', 'cheese', 'clock', 'goose', 'phoenix'],
};
export const rewardOf = (id: string) => (Object.keys(REWARD) as Reward[]).find((r) => REWARD[r].includes(id));

export const rarityWeight = (r: Rarity, act: number) => WEIGHT[r] * (r === 'common' ? 1 : ACT_LUCK[act]);
export const sellPrice = (id: string) => Math.floor(PART[id].cost * 0.4);
export const forgePrice = (id: string, act: number, deeper: number) => Math.round(PART[id].cost * ACT_PRICE[act] * (deeper >= 3 ? 1.2 : 1));

export const pool = (unlocked: readonly string[], cls?: PartClass): PartDef[] =>
  PARTS.filter((p) => p.id !== 'core' && unlocked.includes(p.id) && (!cls || p.class === cls));

/** A rarity by weight among those on offer, then any part of it. */
export function draw(rng: () => number, from: readonly PartDef[], act: number): PartDef | undefined {
  const kinds = RARITIES.filter((r) => from.some((p) => p.rarity === r));
  let n = rng() * kinds.reduce((s, r) => s + rarityWeight(r, act), 0);
  const rarity = kinds.find((r) => (n -= rarityWeight(r, act)) < 0);
  const same = from.filter((p) => p.rarity === rarity);
  return same[Math.floor(rng() * same.length)];
}

/** `min` or better; if nothing that good is unlocked, the best there is below it. */
export function atLeast(from: readonly PartDef[], min: Rarity): PartDef[] {
  for (let i = RARITIES.indexOf(min); i >= 0; i--) {
    const good = from.filter((p) => RARITIES.indexOf(p.rarity) >= i);
    if (good.length) return good;
  }
  return [];
}

/**
 * Up to `count` different parts, priced at 0. Hunts, beacons and bosses promise one good one.
 * With a `reward`, all but the last come from its class and the last from outside it: the wild card.
 */
export function offers(rng: () => number, count: number, act: number, unlocked: readonly string[], kind?: StopKind, reward?: Reward): Offer[] {
  let left = pool(unlocked);
  const got: PartDef[] = [], min = kind && AT_LEAST[kind];
  const good = (p: PartDef) => !min || RARITIES.indexOf(p.rarity) >= RARITIES.indexOf(min);
  const weapon = (p: PartDef) => p.class === 'weapon';
  const inside = (p: PartDef) => !reward || REWARD[reward].includes(p.id);
  while (got.length < count && left.length) {
    const wild = !!reward && got.length === count - 1;
    let from = left.filter((p) => inside(p) !== wild);
    if (!from.length) from = left; // the class has run dry
    // The first is the promised good one. The wild card makes it up if the class had nothing that good.
    if (min && (!got.length || (wild && !got.some(good)))) from = atLeast(from, min);
    // A guns stop must offer a gun, not only boilers and belts.
    if (reward === 'guns' && !wild && !got.some(weapon) && (!got.length || got.length >= count - 2) && from.some(weapon)) from = from.filter(weapon);
    const part = draw(rng, from, act)!;
    got.push(part);
    left = left.filter((p) => p !== part);
  }
  // The promised one can sit anywhere but the wild card's place.
  if (min && got.length) { const at = Math.floor(rng() * Math.min(got.length, reward ? count - 1 : count)); [got[0], got[at]] = [got[at], got[0]]; }
  return got.map((p) => ({ part: p.id, price: 0 }));
}
