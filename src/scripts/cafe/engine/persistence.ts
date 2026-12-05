import type { SaveData } from '../types';

export const SAVE_KEY = 'tomfoolery:warm-stone-cafe:v1';

export function saveGame(data: SaveData): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    data.meta.lastSavedAt = Date.now();
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Failed to save game:', err);
  }
}

export function loadGame(): SaveData | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveData;
    if (!parsed || typeof parsed !== 'object' || !parsed.meta || !parsed.run) {
      return null;
    }
    return parsed;
  } catch (err) {
    console.error('Failed to load game:', err);
    return null;
  }
}

export function exportSave(data: SaveData): string {
  try {
    const json = JSON.stringify(data);
    if (typeof btoa === 'function') {
      return btoa(unescape(encodeURIComponent(json)));
    }
    return Buffer.from(json, 'utf-8').toString('base64');
  } catch (err) {
    console.error('Failed to export save:', err);
    return '';
  }
}

export function importSave(encoded: string): SaveData | null {
  try {
    let json = '';
    if (typeof atob === 'function') {
      json = decodeURIComponent(escape(atob(encoded.trim())));
    } else {
      json = Buffer.from(encoded.trim(), 'base64').toString('utf-8');
    }
    const parsed = JSON.parse(json) as SaveData;
    if (!parsed || typeof parsed !== 'object' || !parsed.meta || !parsed.run) {
      return null;
    }
    return parsed;
  } catch (err) {
    console.error('Failed to import save:', err);
    return null;
  }
}

export function clearSave(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch (err) {
    console.error('Failed to clear save:', err);
  }
}

export function computeOfflineEarnings(
  save: SaveData,
  nowMs: number,
  cps: number,
  offlineEfficiency: number
): { seconds: number; earned: number } {
  const lastTime = save.meta.lastSavedAt || nowMs;
  const elapsedSec = Math.max(0, (nowMs - lastTime) / 1000);
  if (elapsedSec < 30) {
    return { seconds: 0, earned: 0 };
  }
  const cappedSec = Math.min(elapsedSec, 14400); // 4 hours max
  const earned = cappedSec * cps * Math.max(0, offlineEfficiency);
  return { seconds: Math.floor(cappedSec), earned };
}
