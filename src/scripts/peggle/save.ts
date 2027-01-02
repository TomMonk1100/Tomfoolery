/**
 * Safe localStorage persistence for Jungle Bounce stats, trophies, and
 * unlockable animal roster.
 */
import { isAnimalUnlockedByStats, MASTER_LIST, STARTER_ANIMALS } from './data/masters';
import type { MasterId, SaveData, TrophyDef } from './sim/types';

export const SAVE_KEY = 'tomfoolery:jungle-bounce:v2';

export const TROPHIES: readonly TrophyDef[] = [
  { id: 'first-clearing', label: 'First Clearing', detail: 'Clear any jungle board.' },
  { id: 'ace-explorer', label: 'Ace Explorer', detail: 'Beat a board Ace score.' },
  { id: 'spotless-temple', label: 'Spotless Temple', detail: 'Full Clear every gem on a board.' },
  { id: 'mid-air-clink', label: 'Mid-Air Clink', detail: 'Collide two player orbs mid-flight.' },
  { id: 'sun-god-champ', label: 'Sun Sanctuary Champ', detail: 'Beat the Stage 5 Sun God Sanctuary boss.' },
  { id: 'pack-leader', label: 'Full Pack', detail: 'Unlock all 8 jungle animals.' },
];

export function defaultSave(): SaveData {
  return {
    bestSoloScore: 0,
    highestStage: 1,
    stagesCleared: 0,
    runsWon: 0,
    aceClears: 0,
    fullClears: 0,
    maxCombo: 0,
    multiplayerWins: 0,
    totalClinks: 0,
    totalShots: 0,
    unlockedAnimals: [...STARTER_ANIMALS],
    trophies: [],
    settings: {
      muted: false,
      volume: 0.7,
      reducedShake: false,
    },
  };
}

export function loadSave(): SaveData {
  const base = defaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const validIds = new Set(MASTER_LIST.map((m) => m.id));
    const savedAnimals = Array.isArray(parsed.unlockedAnimals)
      ? parsed.unlockedAnimals.filter((x): x is MasterId => validIds.has(x as MasterId))
      : [];
    const merged = Array.from(new Set<MasterId>([...STARTER_ANIMALS, ...savedAnimals]));
    const save: SaveData = {
      bestSoloScore: Number(parsed.bestSoloScore) || 0,
      highestStage: Math.max(1, Number(parsed.highestStage) || 1),
      stagesCleared: Math.max(0, Number(parsed.stagesCleared) || 0),
      runsWon: Number(parsed.runsWon) || 0,
      aceClears: Number(parsed.aceClears) || 0,
      fullClears: Number(parsed.fullClears) || 0,
      maxCombo: Math.max(0, Number(parsed.maxCombo) || 0),
      multiplayerWins: Math.max(0, Number(parsed.multiplayerWins) || 0),
      totalClinks: Number(parsed.totalClinks) || 0,
      totalShots: Number(parsed.totalShots) || 0,
      unlockedAnimals: merged,
      trophies: Array.isArray(parsed.trophies) ? parsed.trophies.filter((x) => typeof x === 'string') : [],
      settings: {
        muted: Boolean(parsed.settings?.muted),
        volume: typeof parsed.settings?.volume === 'number' ? Math.max(0, Math.min(1, parsed.settings.volume)) : 0.7,
        reducedShake: Boolean(parsed.settings?.reducedShake),
      },
    };
    syncAnimalUnlocks(save);
    return save;
  } catch {
    return base;
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Blocked storage (private browsing): keep in memory without crashing.
  }
}

export function unlockTrophy(save: SaveData, id: string): boolean {
  if (save.trophies.includes(id)) return false;
  save.trophies.push(id);
  persistSave(save);
  return true;
}

/**
 * Evaluates all unlockable animals against current save stats, persists any
 * newly unlocked ones, and returns the list of IDs just unlocked.
 */
export function syncAnimalUnlocks(save: SaveData): MasterId[] {
  const newlyUnlocked: MasterId[] = [];
  for (const m of MASTER_LIST) {
    if (save.unlockedAnimals.includes(m.id)) continue;
    if (isAnimalUnlockedByStats(m.id, save)) {
      save.unlockedAnimals.push(m.id);
      newlyUnlocked.push(m.id);
    }
  }
  if (save.unlockedAnimals.length >= MASTER_LIST.length) {
    unlockTrophy(save, 'pack-leader');
  }
  if (newlyUnlocked.length > 0) persistSave(save);
  return newlyUnlocked;
}
