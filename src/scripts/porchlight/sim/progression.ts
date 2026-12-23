import { SHOP_ITEM_BY_ID, type ItemCatalogId } from '../room/catalog';
import type { HomeShellId, PorchlightState } from './types';

export interface CozyRank {
  level: number;
  title: string;
  minXp: number;
  unlocks: readonly string[];
}

export const COZY_RANKS: readonly CozyRank[] = [
  {
    level: 1,
    title: 'New Neighbor',
    minXp: 0,
    unlocks: ['Mesquite Cottage', 'Starter shop items', 'Bread Bench & Window Box'],
  },
  {
    level: 2,
    title: 'Settling In',
    minXp: 40,
    unlocks: ['Handcrafted shop tier', 'Adopt a companion', 'Sticker print pack'],
  },
  {
    level: 3,
    title: 'Regular',
    minXp: 100,
    unlocks: ['Brick Street Loft', 'Work Orders (25m)', 'Maker wardrobe staples'],
  },
  {
    level: 4,
    title: 'Bread Winner',
    minXp: 190,
    unlocks: ['Vintage & Comfort shop tier', 'Evening lamp accents'],
  },
  {
    level: 5,
    title: 'Hearth Keeper',
    minXp: 310,
    unlocks: ['Creekside Cabin', 'Porch Set', 'Glass Pear Porch Light'],
  },
  {
    level: 6,
    title: 'Porch Regular',
    minXp: 460,
    unlocks: ['Town collector badge', 'Full print archive bonus'],
  },
  {
    level: 7,
    title: 'Town Favorite',
    minXp: 650,
    unlocks: ['Heirloom finish flair', 'Golden hour title'],
  },
  {
    level: 8,
    title: 'Local Legend',
    minXp: 900,
    unlocks: ['Master neighbor crest'],
  },
] as const;

export interface ProgressionState {
  xp: number;
  level: number;
  completedGoals: number;
  claimedMilestoneLevels: number[];
}

export const COZY_XP_REWARDS = {
  goalMin: 15,
  goalMax: 25,
  bakeLoaf: 20,
  saveTune: 15,
  harvestGarden: 15,
  buyDecor: 10,
  placeDecor: 5,
  petCompanion: 5,
  errand: 10,
  practice: 15,
  workOrder: 25,
  wishGrant: 15,
} as const;

export function createInitialProgression(): ProgressionState {
  return {
    xp: 0,
    level: 1,
    completedGoals: 0,
    claimedMilestoneLevels: [1],
  };
}

export function cloneProgression(p: ProgressionState): ProgressionState {
  return {
    xp: p.xp,
    level: p.level,
    completedGoals: p.completedGoals,
    claimedMilestoneLevels: [...p.claimedMilestoneLevels],
  };
}

export function rankForLevel(level: number): CozyRank {
  const clamped = Math.max(1, Math.min(COZY_RANKS.length, Math.floor(level)));
  return COZY_RANKS[clamped - 1];
}

export function levelForXp(xp: number): number {
  const safe = Math.max(0, Number.isFinite(xp) ? xp : 0);
  let level = 1;
  for (const rank of COZY_RANKS) {
    if (safe >= rank.minXp) level = rank.level;
  }
  return level;
}

export interface NextLevelInfo {
  level: number;
  rank: CozyRank;
  nextRank: CozyRank | null;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progress: number; // 0..1
}

export function nextLevelInfo(xp: number): NextLevelInfo {
  const safe = Math.max(0, Number.isFinite(xp) ? xp : 0);
  const level = levelForXp(safe);
  const rank = rankForLevel(level);
  const nextRank = level < COZY_RANKS.length ? rankForLevel(level + 1) : null;
  if (!nextRank) {
    return {
      level,
      rank,
      nextRank: null,
      xpIntoLevel: safe - rank.minXp,
      xpNeededForNext: 0,
      progress: 1,
    };
  }
  const span = Math.max(1, nextRank.minXp - rank.minXp);
  const into = Math.max(0, safe - rank.minXp);
  return {
    level,
    rank,
    nextRank,
    xpIntoLevel: into,
    xpNeededForNext: span,
    progress: Math.min(1, into / span),
  };
}

export function requiredLevelForShopItem(catalogId: ItemCatalogId): number {
  if (catalogId === 'porch_set') return 5;
  const shop = SHOP_ITEM_BY_ID[catalogId];
  const price = shop?.price ?? 0;
  if (price >= 48) return 4;
  if (price >= 24) return 3;
  if (price >= 14) return 2;
  return 1;
}

export function requiredLevelForShell(shellId: HomeShellId): number {
  if (shellId === 'creekside_cabin') return 5;
  if (shellId === 'brick_street_loft') return 3;
  return 1;
}

/** Never locks items the player already owns. */
export function isShopItemUnlocked(state: PorchlightState, catalogId: ItemCatalogId): boolean {
  if (state.home.inventory.some((item) => item.catalogId === catalogId)) return true;
  const level = state.home.life.progression.level;
  return level >= requiredLevelForShopItem(catalogId);
}

/** Never locks the shell the player is already living in. */
export function isShellUnlocked(state: PorchlightState, shellId: HomeShellId): boolean {
  if (state.home.shellId === shellId) return true;
  const level = state.home.life.progression.level;
  return level >= requiredLevelForShell(shellId);
}

export function addCozyXp(
  progression: ProgressionState,
  amount: number,
): { next: ProgressionState; leveledUp: CozyRank[] } {
  if (amount <= 0) return { next: progression, leveledUp: [] };
  const nextXp = Math.max(0, Math.round(progression.xp + amount));
  const oldLevel = progression.level;
  const newLevel = levelForXp(nextXp);
  const leveledUp: CozyRank[] = [];
  const claimed = [...progression.claimedMilestoneLevels];
  for (let lv = oldLevel + 1; lv <= newLevel; lv++) {
    leveledUp.push(rankForLevel(lv));
    if (!claimed.includes(lv)) claimed.push(lv);
  }
  return {
    next: {
      xp: nextXp,
      level: Math.max(oldLevel, newLevel),
      completedGoals: progression.completedGoals,
      claimedMilestoneLevels: claimed,
    },
    leveledUp,
  };
}
