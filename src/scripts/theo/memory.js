/**
 * Privacy-preserving local memory & bounded temperament store for Theo's Room.
 * Remembers only allowlisted interactions/objects as decayed strengths and
 * gentle temperament nudges, never storing personal data or raw timelines.
 */
import { clamp } from './util.js';

export const MEMORY_KEY = 'theo-memory';
export const MEMORY_SCHEMA_VERSION = 1;
export const MAX_MEMORY_ENTRIES = 32;

const DAY_MS = 864e5;
const ENTRY_DECAY_DAYS = 21;
const TRAIT_DECAY_DAYS = 35;
const MAX_DECAY_DAYS = 365;
const TRAIT_BOUND = 0.25;
const TRAIT_STEP = 0.018;

const KNOWN_KINDS = new Set(['play', 'record', 'visitor', 'pet', 'spot']);
const KNOWN_OBJECTS = new Set([
  'yarn',
  'string',
  'box',
  'treat',
  'side-0',
  'side-1',
  'side-2',
  'orangeCat',
  'chair',
  'bench',
  'pet',
  'shelf',
]);

const STORAGE_ACCESS_BLOCKED = Symbol('storage-blocked');

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return STORAGE_ACCESS_BLOCKED;
  }
}

const finiteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const cleanZero = (v) => (v === 0 ? 0 : v);

function freshState(nowMs) {
  return {
    version: MEMORY_SCHEMA_VERSION,
    updatedAt: nowMs,
    visitCount: 0,
    entries: [],
    traits: { playfulness: 0, affection: 0, curiosity: 0 },
  };
}

function pruneEntries(entries) {
  if (entries.length <= MAX_MEMORY_ENTRIES) return;
  entries.sort((a, b) => (a.strength - b.strength) || (a.lastObserved - b.lastObserved));
  entries.splice(0, entries.length - MAX_MEMORY_ENTRIES);
}

function sanitizeState(parsed, nowMs) {
  const base = freshState(nowMs);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;

  if (finiteNumber(parsed.updatedAt) && parsed.updatedAt >= 0) {
    base.updatedAt = parsed.updatedAt;
  }
  if (finiteNumber(parsed.visitCount) && parsed.visitCount >= 0) {
    base.visitCount = Math.floor(parsed.visitCount);
  }

  const rawTraits = parsed.traits && typeof parsed.traits === 'object' && !Array.isArray(parsed.traits)
    ? parsed.traits
    : null;
  if (rawTraits) {
    for (const key of ['playfulness', 'affection', 'curiosity']) {
      if (finiteNumber(rawTraits[key])) {
        base.traits[key] = cleanZero(clamp(rawTraits[key], -TRAIT_BOUND, TRAIT_BOUND));
      }
    }
  }

  if (Array.isArray(parsed.entries)) {
    const byKey = new Map();
    for (const item of parsed.entries) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      if (!KNOWN_KINDS.has(item.kind) || !KNOWN_OBJECTS.has(item.objectId)) continue;

      const entry = {
        kind: item.kind,
        objectId: item.objectId,
        strength: finiteNumber(item.strength) ? cleanZero(clamp(item.strength, 0, 1)) : 0,
        count: finiteNumber(item.count) && item.count >= 0 ? Math.floor(item.count) : 0,
        visits: finiteNumber(item.visits) && item.visits >= 0 ? Math.floor(item.visits) : 0,
        lastVisit: finiteNumber(item.lastVisit) && item.lastVisit >= 0 ? Math.floor(item.lastVisit) : 0,
        lastObserved: finiteNumber(item.lastObserved) && item.lastObserved >= 0 ? item.lastObserved : nowMs,
      };
      const k = `${entry.kind}:${entry.objectId}`;
      const prev = byKey.get(k);
      if (!prev || entry.strength > prev.strength || entry.lastObserved > prev.lastObserved) {
        byKey.set(k, entry);
      }
    }
    base.entries = Array.from(byKey.values());
    pruneEntries(base.entries);
  }

  return base;
}

function decayedStrength(entry, nowMs) {
  if (!entry) return 0;
  const days = clamp((nowMs - entry.lastObserved) / DAY_MS, 0, MAX_DECAY_DAYS);
  return cleanZero(clamp(entry.strength * Math.exp(-days / ENTRY_DECAY_DAYS), 0, 1));
}

/**
 * Create a validated local memory & bounded temperament store.
 */
export function makeMemory(opts = {}) {
  const {
    storage = defaultStorage(),
    now = () => Date.now(),
    startVisit = true,
  } = opts ?? {};

  const safeNow = () => {
    const t = now();
    return finiteNumber(t) ? t : 0;
  };

  let storageBlocked = storage === STORAGE_ACCESS_BLOCKED;
  let readOnlyFuture = false;
  const activeStorage = storage === STORAGE_ACCESS_BLOCKED ? null : storage;

  const initNow = safeNow();
  let state = freshState(initNow);

  let raw = null;
  if (activeStorage && typeof activeStorage.getItem === 'function') {
    try {
      raw = activeStorage.getItem(MEMORY_KEY);
    } catch {
      storageBlocked = true;
    }
  }

  if (typeof raw === 'string' && raw.length > 0) {
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }

    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      finiteNumber(parsed.version) &&
      parsed.version > MEMORY_SCHEMA_VERSION
    ) {
      // Preserve future schema saves untouched; run cleanly in-memory on defaults.
      readOnlyFuture = true;
    } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      state = sanitizeState(parsed, initNow);
    }
  }

  function persist() {
    if (readOnlyFuture || storageBlocked) return false;
    if (!activeStorage || typeof activeStorage.setItem !== 'function') return false;
    try {
      activeStorage.setItem(MEMORY_KEY, JSON.stringify(state));
      return true;
    } catch {
      storageBlocked = true;
      return false;
    }
  }

  function findEntry(kind, objectId) {
    return state.entries.find((e) => e.kind === kind && e.objectId === objectId) ?? null;
  }

  function decay(nowMs = safeNow()) {
    if (!finiteNumber(nowMs)) return;

    for (const entry of state.entries) {
      const days = clamp((nowMs - entry.lastObserved) / DAY_MS, 0, MAX_DECAY_DAYS);
      entry.strength = cleanZero(clamp(entry.strength * Math.exp(-days / ENTRY_DECAY_DAYS), 0, 1));
      if (days > 0) {
        entry.lastObserved = Math.max(entry.lastObserved, nowMs);
      }
    }

    const tdays = clamp((nowMs - state.updatedAt) / DAY_MS, 0, MAX_DECAY_DAYS);
    if (tdays > 0) {
      const factor = Math.exp(-tdays / TRAIT_DECAY_DAYS);
      state.traits.playfulness = cleanZero(clamp(state.traits.playfulness * factor, -TRAIT_BOUND, TRAIT_BOUND));
      state.traits.affection = cleanZero(clamp(state.traits.affection * factor, -TRAIT_BOUND, TRAIT_BOUND));
      state.traits.curiosity = cleanZero(clamp(state.traits.curiosity * factor, -TRAIT_BOUND, TRAIT_BOUND));
      state.updatedAt = Math.max(state.updatedAt, nowMs);
    }
  }

  decay(initNow);
  if (startVisit) {
    state.visitCount += 1;
    persist();
  }

  function observe(kind, objectId, observeOpts = {}) {
    if (!KNOWN_KINDS.has(kind) || !KNOWN_OBJECTS.has(objectId)) return false;
    const { amount = 0.22, nowMs = safeNow() } = observeOpts ?? {};
    if (!finiteNumber(amount) || amount <= 0) return false;
    const t = finiteNumber(nowMs) ? nowMs : safeNow();

    decay(t);

    let entry = findEntry(kind, objectId);
    if (!entry) {
      entry = {
        kind,
        objectId,
        strength: 0,
        count: 0,
        visits: 0,
        lastVisit: 0,
        lastObserved: t,
      };
      state.entries.push(entry);
    }

    entry.count += 1;
    if (entry.lastVisit !== state.visitCount) {
      entry.visits += 1;
      entry.lastVisit = state.visitCount;
    }
    entry.strength = cleanZero(clamp(entry.strength + amount * (1 - entry.strength * 0.45), 0, 1));
    entry.lastObserved = Math.max(entry.lastObserved, t);

    pruneEntries(state.entries);

    if (kind === 'play') {
      state.traits.playfulness = cleanZero(clamp(state.traits.playfulness + TRAIT_STEP, -TRAIT_BOUND, TRAIT_BOUND));
    } else if (kind === 'pet') {
      state.traits.affection = cleanZero(clamp(state.traits.affection + TRAIT_STEP, -TRAIT_BOUND, TRAIT_BOUND));
    } else if (kind === 'record' || kind === 'visitor' || (kind === 'spot' && objectId === 'shelf')) {
      state.traits.curiosity = cleanZero(clamp(state.traits.curiosity + TRAIT_STEP, -TRAIT_BOUND, TRAIT_BOUND));
    }

    state.updatedAt = Math.max(state.updatedAt, t);
    persist();
    return true;
  }

  function ignore() {}

  function get(kind, objectId) {
    const entry = findEntry(kind, objectId);
    return entry ? { ...entry } : null;
  }

  function count(kind, objectId) {
    return findEntry(kind, objectId)?.count ?? 0;
  }

  function likesYarn(nowMs = safeNow()) {
    const t = finiteNumber(nowMs) ? nowMs : safeNow();
    const entry = findEntry('play', 'yarn');
    return !!(entry && entry.count >= 3 && entry.visits >= 2 && decayedStrength(entry, t) >= 0.35);
  }

  function preferredRecord(nowMs = safeNow()) {
    const t = finiteNumber(nowMs) ? nowMs : safeNow();
    let bestSide = null;
    let bestStrength = -1;
    for (let side = 0; side <= 2; side += 1) {
      const entry = findEntry('record', `side-${side}`);
      if (!entry || entry.count < 2) continue;
      const s = decayedStrength(entry, t);
      if (s >= 0.3 && s > bestStrength) {
        bestStrength = s;
        bestSide = side;
      }
    }
    return bestSide;
  }

  function shouldGlanceAtSill(nowMs = safeNow()) {
    const t = finiteNumber(nowMs) ? nowMs : safeNow();
    const entry = findEntry('visitor', 'orangeCat');
    return !!(entry && entry.count >= 1 && entry.lastVisit < state.visitCount && decayedStrength(entry, t) >= 0.2);
  }

  function weightBias(act, nowMs = safeNow()) {
    const t = finiteNumber(nowMs) ? nowMs : safeNow();
    const tdays = clamp((t - state.updatedAt) / DAY_MS, 0, MAX_DECAY_DAYS);
    const k = Math.exp(-tdays / TRAIT_DECAY_DAYS);
    const playfulness = state.traits.playfulness * k;
    const affection = state.traits.affection * k;
    const curiosity = state.traits.curiosity * k;

    let delta = 0;
    if (act === 'gift' || act === 'yarn') {
      delta = (likesYarn(t) ? 0.22 : 0) + playfulness * 0.35;
    } else if (act === 'vibe') {
      delta = (preferredRecord(t) !== null ? 0.16 : 0) + curiosity * 0.3;
    } else if (act === 'love' || act === 'glass' || act === 'biscuits') {
      delta = affection * 0.35;
    } else if (act === 'window' || act === 'plant' || act === 'sill' || act === 'sillGlance') {
      delta = curiosity * 0.35;
    } else if (act === 'zoom' || act === 'tail' || act === 'box') {
      delta = playfulness * 0.3;
    }

    return cleanZero(clamp(1 + delta, 0.85, 1.25));
  }

  function forget() {
    state.entries = [];
    state.traits = { playfulness: 0, affection: 0, curiosity: 0 };
    state.visitCount = startVisit ? 1 : 0;
    state.updatedAt = safeNow();
    readOnlyFuture = false;
    try {
      activeStorage?.removeItem?.(MEMORY_KEY);
    } catch {
      storageBlocked = true;
    }
  }

  function snapshot() {
    return {
      version: MEMORY_SCHEMA_VERSION,
      updatedAt: state.updatedAt,
      visitCount: state.visitCount,
      entries: state.entries.map((e) => ({ ...e })),
      traits: { ...state.traits },
      storageBlocked,
      readOnlyFuture,
    };
  }

  return {
    observe,
    ignore,
    decay,
    get,
    count,
    likesYarn,
    preferredRecord,
    shouldGlanceAtSill,
    weightBias,
    forget,
    snapshot,
  };
}
