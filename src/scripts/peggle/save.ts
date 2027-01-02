/**
 * Safe localStorage persistence for Roast & Bounce stats, trophy shelf, and audio settings.
 */
import type { SaveData, TrophyDef } from './sim/types';

export const SAVE_KEY = 'tomfoolery:peggle:v1';

export const TROPHIES: readonly TrophyDef[] = [
  { id: 'first-pour', label: 'First Pour', detail: 'Clear any board.' },
  { id: 'ace-roaster', label: 'Ace Roaster', detail: 'Beat a board Ace score.' },
  { id: 'spotless-cup', label: 'Spotless Cup', detail: 'Full Clear every peg on a board.' },
  { id: 'mid-air-clink', label: 'Mid-Air Clink', detail: 'Collide two player balls mid-flight.' },
  { id: 'morning-champ', label: 'Morning Champ', detail: 'Beat the Stage 5 Morning Rush boss.' },
  { id: 'high-caffeine', label: 'High Caffeine', detail: 'Score 250,000+ in a solo run.' },
];

export function defaultSave(): SaveData {
  return {
    bestSoloScore: 0,
    highestStage: 1,
    runsWon: 0,
    aceClears: 0,
    fullClears: 0,
    totalClinks: 0,
    totalShots: 0,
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
    return {
      bestSoloScore: Number(parsed.bestSoloScore) || 0,
      highestStage: Math.max(1, Number(parsed.highestStage) || 1),
      runsWon: Number(parsed.runsWon) || 0,
      aceClears: Number(parsed.aceClears) || 0,
      fullClears: Number(parsed.fullClears) || 0,
      totalClinks: Number(parsed.totalClinks) || 0,
      totalShots: Number(parsed.totalShots) || 0,
      trophies: Array.isArray(parsed.trophies) ? parsed.trophies.filter((x) => typeof x === 'string') : [],
      settings: {
        muted: Boolean(parsed.settings?.muted),
        volume: typeof parsed.settings?.volume === 'number' ? Math.max(0, Math.min(1, parsed.settings.volume)) : 0.7,
        reducedShake: Boolean(parsed.settings?.reducedShake),
      },
    };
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
