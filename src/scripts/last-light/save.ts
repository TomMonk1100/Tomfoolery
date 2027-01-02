import { CARD } from './sim/cards';
import type { Run } from './sim/run-types';
import type { FlyStyle } from './sim/types';
import { nowCalled, PERSON } from './data/people';
import { HOURS } from './data/hours';
import { STARS } from './data/sky';
import { FRAMES } from './sim/ship';

export interface Settings { music: number; effects: number; quality: 'auto' | 'low' | 'medium' | 'high' | 'flat'; shake: boolean; touch: 'corner' | 'classic'; slow: boolean; gentle: boolean; fly: FlyStyle }
/** What lasts between runs. `hour` is how many of the twelve have been turned back; `lit` the stars bought with starlight. */
export interface Save { version: 2; starlight: number; lit: string[]; hour: number; runs: number; people: string[]; coPilot: string; frame: string; settings: Settings; seen: string[]; run: Run | null }
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'last-light-v2', FIRST_KEY = 'last-light-v1';
export const DEFAULT_SETTINGS: Readonly<Settings> = { music: 0.6, effects: 0.8, quality: 'auto', shake: true, touch: 'corner', slow: false, gentle: false, fly: 'smooth' };

/** The ships were renamed when they became spaceships. */
const SHIPS: Record<string, string> = { kettle: 'ninth', grandpa: 'guard', bus: 'ferry' };
const shipNow = (id: unknown) => (typeof id === 'string' ? SHIPS[id] ?? id : FRAMES[0].id);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string'))] : []);

function readRun(v: unknown): Run | null {
  if (!isObj(v) || v.version !== 2 || !isObj(v.phase) || !isObj(v.cards) || !isObj(v.next)) return null;
  const at = v.phase.at as string;
  const ok = ['seed', 'hour', 'act', 'layer', 'lane', 'scrap', 'stars', 'lights', 'maxLights', 'shuffles', 'rolls', 'flights', 'kills', 'time', 'actDarkDelay'].every((k) => isNum(v[k]))
    && ['cadet', 'pilot'].includes(v.difficulty as string) && ['map', 'flying', 'pick', 'forge', 'signal', 'over'].includes(at)
    && Array.isArray(v.map) && v.map.length === 5 && v.map.every((l) => Array.isArray(l) && l.length > 0 && l.every((s) => isObj(s) && Array.isArray(s.next)))
    && Object.entries(v.cards).every(([id, n]) => Object.hasOwn(CARD, id) && isNum(n))
    && [v.home, v.signalsUsed, v.path, v.perks].every(Array.isArray)
    && (at !== 'pick' || (Array.isArray(v.phase.cards) && v.phase.cards.every((c) => Object.hasOwn(CARD, c as string))))
    && (at !== 'forge' || (Array.isArray(v.phase.shelf) && v.phase.shelf.every((c) => c === null || Object.hasOwn(CARD, c as string))));
  if (!ok) return null;
  const run = v as unknown as Run, phase = run.phase.at === 'signal' ? { at: 'signal' as const, id: run.phase.id === 'theo' ? 'nap' : run.phase.id } : run.phase;
  return { ...run, phase, frame: shipNow(run.frame), home: run.home.map(nowCalled), coPilot: run.coPilot && nowCalled(run.coPilot) };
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
    quality: (['auto', 'low', 'medium', 'high', 'flat'] as const).find((q) => q === s.quality) ?? d.quality,
    shake: bool(s.shake, d.shake),
    touch: s.touch === 'corner' || s.touch === 'classic' ? s.touch : old('lander-touch-layout') === 'classic' ? 'classic' : d.touch,
    slow: bool(s.slow, d.slow), gentle: bool(s.gentle, d.gentle),
    fly: (['smooth', 'hover', 'classic'] as const).find((q) => q === s.fly) ?? d.fly,
  };
}

const browser = (): Store | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
const read = (storage: Store | undefined, key: string, version: number): Obj | null => {
  try { const v: unknown = JSON.parse(storage?.getItem(key) ?? 'null'); return isObj(v) && v.version === version ? v : null; } catch { return null; }
};

export function load(storage: Store | undefined = browser()): Save {
  const data = read(storage, KEY, 2);
  if (data) {
    const lit = strings(data.lit).filter((id) => STARS.some((s) => s.id === id)), people = [...new Set(strings(data.people).map(nowCalled))].filter((id) => Object.hasOwn(PERSON, id));
    return {
      version: 2, starlight: isNum(data.starlight) ? Math.max(0, Math.floor(data.starlight)) : 0, lit, hour: isNum(data.hour) ? Math.max(0, Math.min(HOURS.length, Math.floor(data.hour))) : 0,
      runs: isNum(data.runs) ? data.runs : 0, people, coPilot: typeof data.coPilot === 'string' && Object.hasOwn(PERSON, nowCalled(data.coPilot)) ? nowCalled(data.coPilot) : 'bramble',
      frame: shipNow(data.frame), settings: readSettings(data.settings, storage), seen: strings(data.seen), run: readRun(data.run),
    };
  }
  // From the first playtests: the people come along, each old star is worth three, and a win already turned the clock back.
  const first = read(storage, FIRST_KEY, 1) ?? {}, stars = strings(first.stars);
  const won = isObj(first.best) && Object.values(first.best).some((b) => isObj(b) && b.won === true);
  return {
    version: 2, starlight: stars.length * 3, lit: [], hour: Number(won), runs: 0, people: strings(first.seen).filter((s) => s.startsWith('home:')).map((s) => nowCalled(s.slice(5))).filter((id) => Object.hasOwn(PERSON, id)),
    coPilot: 'bramble', frame: FRAMES[0].id, settings: readSettings(first.settings, storage), seen: [], run: null,
  };
}

export function store(save: Save, storage: Store | undefined = browser()): void {
  try { storage?.setItem(KEY, JSON.stringify(save)); } catch { /* full or blocked: play on */ }
}
