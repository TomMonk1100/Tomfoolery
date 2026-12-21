export const SAVE_KEY = 'tomfoolery:warm-stone-cafe:v2';

export interface Save {
  /** The next night to play. */
  night: number;
  bestTips: number;
  /** Ids of every lizard served correctly at least once. */
  met: string[];
  muted: boolean;
}

export function freshSave(): Save {
  return { night: 1, bestTips: 0, met: [], muted: true };
}

export function parseSave(raw: string | null): Save {
  const save = freshSave();
  if (!raw) return save;
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof Save, unknown>> | null;
    if (!data || typeof data !== 'object') return save;
    if (Number.isInteger(data.night) && (data.night as number) >= 1) save.night = data.night as number;
    if (typeof data.bestTips === 'number' && data.bestTips >= 0) save.bestTips = data.bestTips;
    if (Array.isArray(data.met)) save.met = [...new Set(data.met.filter((id): id is string => typeof id === 'string'))];
    if (typeof data.muted === 'boolean') save.muted = data.muted;
  } catch {
    // A damaged save just means starting over.
  }
  return save;
}

export function loadSave(): Save {
  try {
    return parseSave(window.localStorage.getItem(SAVE_KEY));
  } catch {
    return freshSave();
  }
}

export function storeSave(save: Save): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private browsing: the night still plays, it just isn't remembered.
  }
}
