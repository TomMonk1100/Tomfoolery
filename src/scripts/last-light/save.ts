import { STARTING_PARTS, UNLOCK_ORDER } from './data/stars';
import { PART } from './sim/parts';
import type { FlyStyle } from './sim/types';
import type { Run } from './sim/run-types';

export interface Settings { music: number; effects: number; quality: 'auto' | 'low' | 'medium' | 'high'; shake: boolean; touch: 'corner' | 'classic'; slow: boolean; fly: FlyStyle }
export interface Best { act: number; layer: number; home: number; won: boolean }
/** `best` is keyed by what it was the best of: a difficulty, or a daily's date. */
export interface Save { version: 1; stars: string[]; best: Record<string, Best>; settings: Settings; seen: string[]; run: Run | null }
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'last-light-v1';
export const DEFAULT_SETTINGS: Readonly<Settings> = { music: 0.6, effects: 0.8, quality: 'auto', shake: true, touch: 'corner', slow: false, fly: 'smooth' };

/** The parts a player with these stars can be offered. Hulls in the order are not parts. */
export function unlockedParts(stars: string[]): string[] {
  const earned = UNLOCK_ORDER.slice(0, Math.floor(new Set(stars).size / 2));
  return [...STARTING_PARTS, ...earned.filter((id) => Object.hasOwn(PART, id))];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
const parts = (v: unknown) => Array.isArray(v) && v.every((p) => isObj(p) && typeof p.part === 'string' && Object.hasOwn(PART, p.part) && isNum(p.col) && isNum(p.row));

function readRun(v: unknown): Run | null {
  if (!isObj(v) || v.version !== 1 || !isObj(v.phase) || !isObj(v.build) || !isObj(v.next)) return null;
  const ok = ['seed', 'deeper', 'act', 'layer', 'lane', 'scrap', 'lights', 'rolls', 'flights', 'time', 'actDarkDelay'].every((k) => isNum(v[k]))
    && ['cadet', 'pilot', 'ace'].includes(v.difficulty as string) && ['map', 'flying', 'pick', 'yard', 'forge', 'signal', 'over'].includes(v.phase.at as string)
    && Array.isArray(v.map) && v.map.length === 5 && v.map.every((l) => Array.isArray(l) && l.length > 0 && l.every((s) => isObj(s) && Array.isArray(s.next)))
    && parts(v.build.parts) && parts(v.hold) && Array.isArray(v.home) && Array.isArray(v.signalsUsed)
    && (!['pick', 'forge'].includes(v.phase.at as string) || (Array.isArray(v.phase.offers) && v.phase.offers.every((o) => o === null || (isObj(o) && Object.hasOwn(PART, o.part as string)))));
  if (!ok) return null;
  // Runs from the first playtest have no guns and no reward doors: start those again. Stars and bests stay.
  if (!(v.map as Obj[][])[0].some((s) => 'reward' in s)) return null;
  const run = v as unknown as Run;
  // A flight is never saved halfway: you are back on the map before it.
  return run.phase.at === 'flying' ? { ...run, phase: { at: 'map' } } : run;
}

function readSettings(v: unknown, storage: Store | undefined): Settings {
  const s = isObj(v) ? v : {};
  const old = (key: string) => { try { return storage?.getItem(key) ?? null; } catch { return null; } };
  const volume = (value: unknown, key: string, fallback: number) => {
    const n = isNum(value) ? value : parseFloat(old(key) ?? '') / 100; // the old game kept 0 to 100
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
  };
  const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
  const d = DEFAULT_SETTINGS;
  return {
    music: volume(s.music, 'lander-music-vol', d.music),
    effects: volume(s.effects, 'lander-sfx-vol', d.effects),
    quality: (['auto', 'low', 'medium', 'high'] as const).find((q) => q === s.quality) ?? d.quality,
    shake: bool(s.shake, d.shake),
    touch: s.touch === 'corner' || s.touch === 'classic' ? s.touch : old('lander-touch-layout') === 'classic' ? 'classic' : d.touch,
    slow: bool(s.slow, d.slow),
    fly: (['smooth', 'hover', 'classic'] as const).find((q) => q === s.fly) ?? d.fly,
  };
}

const browser = (): Store | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };

export function load(storage: Store | undefined = browser()): Save {
  let data: Obj = {};
  try {
    const read: unknown = JSON.parse(storage?.getItem(KEY) ?? 'null');
    if (isObj(read) && read.version === 1) data = read;
  } catch { /* unreadable: start fresh */ }
  const best: Record<string, Best> = {};
  for (const [k, b] of Object.entries(isObj(data.best) ? data.best : {}))
    if (isObj(b) && isNum(b.act) && isNum(b.layer) && isNum(b.home)) best[k] = { act: b.act, layer: b.layer, home: b.home, won: b.won === true };
  return { version: 1, stars: strings(data.stars), best, settings: readSettings(data.settings, storage), seen: strings(data.seen), run: readRun(data.run) };
}

export function store(save: Save, storage: Store | undefined = browser()): void {
  try { storage?.setItem(KEY, JSON.stringify(save)); } catch { /* full or blocked: play on */ }
}
