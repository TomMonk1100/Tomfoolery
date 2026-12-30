/**
 * IndexedDB-backed photo album store for Theo's Room 2.0.
 * Zero Three.js or DOM dependency; falls back cleanly to in-memory storage
 * whenever IndexedDB or localStorage is missing, blocked, or over quota.
 */

export const ALBUM_DB = 'theo-album';
export const ALBUM_STORE = 'photos';
export const META_STORE = 'meta';
export const LEGACY_PHOTO_KEY = 'theo-photos';
export const MAX_PHOTOS = 60;
export const MAX_BYTES = 30 * 1024 * 1024;

const BLOCKED = Symbol('idb-blocked');

const isDataImg = (s) => typeof s === 'string' && s.startsWith('data:image/');
const cleanNote = (s) => String(s ?? '').trim().slice(0, 140);
const cleanCaption = (s) => String(s ?? '').trim().slice(0, 120);

function safeIdb() {
  try {
    return globalThis.indexedDB ?? null;
  } catch {
    return BLOCKED;
  }
}

function safeStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function idbReq(req) {
  if (req && typeof req.then === 'function') return req;
  return new Promise((resolve, reject) => {
    req.onsuccess = (ev) => resolve(req.result !== undefined ? req.result : ev?.target?.result);
    req.onerror = (ev) => reject(req.error ?? ev?.target?.error ?? new Error('IDB request failed'));
  });
}

function hasObjectStore(database, name) {
  const names = database?.objectStoreNames;
  if (!names) return false;
  if (typeof names.contains === 'function') return names.contains(name);
  if (typeof names.has === 'function') return names.has(name);
  if (Array.isArray(names)) return names.includes(name);
  return false;
}

/** Create an isolated photo album store instance. */
export function makeAlbumStore(opts = {}) {
  const {
    idb = safeIdb(),
    storage = safeStorage(),
    now = () => Date.now(),
    maxPhotos = MAX_PHOTOS,
    maxBytes = MAX_BYTES,
  } = opts;

  let storageBlocked = idb === BLOCKED;
  let db = null;
  let initialized = false;
  let initPromise = null;
  let mutatedAfterInit = false;
  let seq = 0;

  const items = new Map();
  const memPhotos = new Map();
  const memMeta = new Map();

  const normalize = (rec) => (rec ? { ...rec, thumbnail: rec.thumbnail || rec.image } : rec);

  function syncItemsToMem() {
    memPhotos.clear();
    for (const [id, rec] of items.entries()) {
      memPhotos.set(id, { ...rec });
    }
  }

  function ensureInit() {
    if (initialized) {
      return Promise.resolve({ ok: true, count: items.size, storageBlocked, migrated: false });
    }
    if (!initPromise) {
      initPromise = runInit().finally(() => {
        if (!initialized) initPromise = null;
      });
    }
    return initPromise;
  }

  async function openDb() {
    if (!idb || idb === BLOCKED) {
      storageBlocked = true;
      return null;
    }
    try {
      const req = idb.open(ALBUM_DB, 1);
      if (req && typeof req.then === 'function') {
        return (await req) ?? null;
      }
      return await new Promise((resolve, reject) => {
        req.onupgradeneeded = (ev) => {
          const database = req.result ?? ev?.target?.result;
          if (!database) return;
          if (!hasObjectStore(database, ALBUM_STORE)) {
            database.createObjectStore(ALBUM_STORE, { keyPath: 'id' });
          }
          if (!hasObjectStore(database, META_STORE)) {
            database.createObjectStore(META_STORE, { keyPath: 'key' });
          }
        };
        req.onsuccess = (ev) => resolve(req.result ?? ev?.target?.result ?? null);
        req.onerror = (ev) => reject(req.error ?? ev?.target?.error ?? new Error('IDB open failed'));
        req.onblocked = () => reject(new Error('IDB open blocked'));
      });
    } catch {
      storageBlocked = true;
      return null;
    }
  }

  function idbGetAll(storeName) {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    if (typeof store.getAll === 'function') {
      return idbReq(store.getAll());
    }
    return new Promise((resolve, reject) => {
      const out = [];
      const req = store.openCursor();
      req.onsuccess = (ev) => {
        const cursor = req.result ?? ev?.target?.result;
        if (cursor) {
          out.push(cursor.value);
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = (ev) => reject(req.error ?? ev?.target?.error ?? new Error('IDB cursor failed'));
    });
  }

  function idbGet(storeName, key) {
    const tx = db.transaction(storeName, 'readonly');
    return idbReq(tx.objectStore(storeName).get(key));
  }

  function idbPut(storeName, value) {
    const tx = db.transaction(storeName, 'readwrite');
    return idbReq(tx.objectStore(storeName).put(value));
  }

  function idbDelete(storeName, key) {
    const tx = db.transaction(storeName, 'readwrite');
    return idbReq(tx.objectStore(storeName).delete(key));
  }

  async function readAll() {
    if (!db) return Array.from(memPhotos.values(), (r) => ({ ...r }));
    const rows = await idbGetAll(ALBUM_STORE);
    return Array.isArray(rows) ? rows : [];
  }

  async function getMeta(key) {
    if (!db) return memMeta.get(key)?.value;
    try {
      const rec = await idbGet(META_STORE, key);
      return rec?.value;
    } catch {
      storageBlocked = true;
      return memMeta.get(key)?.value;
    }
  }

  async function putMeta(key, value) {
    memMeta.set(key, { key, value });
    if (!db) return;
    await idbPut(META_STORE, { key, value });
  }

  async function putPhotoStrict(rec) {
    const copy = { ...rec };
    if (!db || storageBlocked) {
      memPhotos.set(copy.id, copy);
      return;
    }
    await idbPut(ALBUM_STORE, copy);
  }

  async function persistPhotoSafe(rec) {
    const copy = { ...rec };
    if (!db || storageBlocked) {
      memPhotos.set(copy.id, copy);
      return;
    }
    try {
      await idbPut(ALBUM_STORE, copy);
    } catch {
      storageBlocked = true;
      syncItemsToMem();
      memPhotos.set(copy.id, { ...copy });
    }
  }

  async function deletePhotoSafe(id) {
    if (!db || storageBlocked) {
      memPhotos.delete(id);
      return;
    }
    try {
      await idbDelete(ALBUM_STORE, id);
    } catch {
      storageBlocked = true;
      syncItemsToMem();
      memPhotos.delete(id);
    }
  }

  function readLegacyPrints() {
    if (!storage) return [];
    try {
      const raw = storage.getItem(LEGACY_PHOTO_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isDataImg).slice(0, 3) : [];
    } catch {
      return [];
    }
  }

  async function runInit() {
    if (idb && idb !== BLOCKED) {
      storageBlocked = false;
    }
    if (!db) {
      db = await openDb();
    }

    items.clear();
    try {
      const existing = await readAll();
      for (const rec of existing) {
        if (rec && typeof rec.id === 'string') {
          items.set(rec.id, { ...rec, thumbnail: rec.thumbnail && rec.thumbnail !== rec.image ? rec.thumbnail : '' });
        }
      }
      if (!db || storageBlocked) syncItemsToMem();
    } catch {
      storageBlocked = true;
      db = null;
      for (const rec of memPhotos.values()) {
        if (rec && typeof rec.id === 'string') {
          items.set(rec.id, { ...rec, thumbnail: rec.thumbnail && rec.thumbnail !== rec.image ? rec.thumbnail : '' });
        }
      }
    }

    let migrated = false;
    const alreadyMigrated = await getMeta('migratedLegacy');

    if (alreadyMigrated !== true) {
      const prints = readLegacyPrints();
      if (prints.length > 0) {
        try {
          const baseTime = now();
          for (let i = 0; i < prints.length; i++) {
            const id = `legacy-${i}`;
            if (items.has(id)) continue;
            const s = prints[i];
            const rec = {
              id,
              capturedAt: baseTime - (2 - i) * 1000,
              caption: 'An earlier print.',
              note: '',
              weather: '',
              favorite: false,
              surprise: false,
              pinnedSlot: i,
              byteSize: s.length,
              thumbnail: '',
              image: s,
            };
            await putPhotoStrict(rec);
            items.set(id, rec);
          }

          const readBack = await readAll();
          const presentIds = new Set(readBack.map((r) => r?.id));
          const allPresent = prints.every((_, i) => presentIds.has(`legacy-${i}`));
          if (!allPresent) {
            initialized = true;
            return { ok: true, count: items.size, storageBlocked, migrated: false };
          }

          items.clear();
          for (const rec of readBack) {
            if (rec && typeof rec.id === 'string') {
              items.set(rec.id, { ...rec, thumbnail: rec.thumbnail && rec.thumbnail !== rec.image ? rec.thumbnail : '' });
            }
          }
          await putMeta('migratedLegacy', true);
          migrated = true;
        } catch {
          if (idb && idb !== BLOCKED) {
            storageBlocked = true;
            syncItemsToMem();
          }
          initialized = true;
          return { ok: true, count: items.size, storageBlocked, migrated: false };
        }
      }
    }

    initialized = true;
    return { ok: true, count: items.size, storageBlocked, migrated };
  }

  function usage() {
    let bytes = 0;
    for (const item of items.values()) {
      const sz = Number.isFinite(item.byteSize)
        ? item.byteSize
        : (typeof item.image === 'string' ? item.image.length : 0);
      bytes += sz;
    }
    return {
      count: items.size,
      maxCount: maxPhotos,
      bytes,
      maxBytes,
      full: items.size >= maxPhotos || bytes >= maxBytes,
      storageBlocked,
    };
  }

  async function list({ favoritesOnly = false } = {}) {
    await ensureInit();
    const out = [];
    for (const item of items.values()) {
      if (favoritesOnly && !item.favorite) continue;
      out.push(normalize(item));
    }
    out.sort((a, b) => b.capturedAt - a.capturedAt);
    return out;
  }

  function pinned() {
    const slots = [null, null, null];
    for (const item of items.values()) {
      if (item.pinnedSlot === 0 || item.pinnedSlot === 1 || item.pinnedSlot === 2) {
        slots[item.pinnedSlot] = normalize(item);
      }
    }
    return slots;
  }

  function syncLegacyCache() {
    if (storageBlocked || !storage || !mutatedAfterInit) return;
    try {
      const urls = pinned()
        .map((item) => (item ? (item.thumbnail || item.image || '') : ''))
        .filter(Boolean);
      storage.setItem(LEGACY_PHOTO_KEY, JSON.stringify(urls));
    } catch {
      // Ignore localStorage quota or security errors
    }
  }

  async function add({
    caption = '',
    note = '',
    weather = '',
    thumbnail,
    image,
    surprise = false,
    autoPin = !surprise,
  } = {}) {
    await ensureInit();
    if (!isDataImg(image)) {
      return { ok: false, reason: 'invalid', usage: usage() };
    }
    const rawThumb = isDataImg(thumbnail) ? thumbnail : '';
    const storedThumb = rawThumb && rawThumb !== image ? rawThumb : '';
    const byteSize = image.length;
    const u = usage();
    if (u.count >= maxPhotos || u.bytes + byteSize > maxBytes) {
      return { ok: false, reason: 'full', usage: u };
    }

    const ts = now();
    const rec = {
      id: `p-${ts}-${++seq}`,
      capturedAt: ts,
      caption: cleanCaption(caption),
      note: cleanNote(note),
      weather: cleanCaption(weather),
      favorite: false,
      surprise: !!surprise,
      pinnedSlot: null,
      byteSize,
      thumbnail: storedThumb,
      image,
    };

    const shouldPin = !!(autoPin && !surprise);
    if (shouldPin) {
      const shifted = [];
      for (const item of items.values()) {
        if (item.pinnedSlot === 2) {
          item.pinnedSlot = null;
          shifted.push(item);
        } else if (item.pinnedSlot === 1) {
          item.pinnedSlot = 2;
          shifted.push(item);
        } else if (item.pinnedSlot === 0) {
          item.pinnedSlot = 1;
          shifted.push(item);
        }
      }
      rec.pinnedSlot = 0;
      for (const item of shifted) {
        await persistPhotoSafe(item);
      }
    }

    await persistPhotoSafe(rec);
    items.set(rec.id, rec);
    mutatedAfterInit = true;
    if (shouldPin) syncLegacyCache();

    return { ok: true, item: normalize(rec), usage: usage() };
  }

  async function setPin(id, slot) {
    await ensureInit();
    const item = items.get(id);
    if (!item) return { ok: false, reason: 'missing' };

    const target = slot === 0 || slot === 1 || slot === 2 ? slot : null;
    if (target !== null) {
      for (const other of items.values()) {
        if (other.id !== id && other.pinnedSlot === target) {
          other.pinnedSlot = null;
          await persistPhotoSafe(other);
        }
      }
    }

    item.pinnedSlot = target;
    await persistPhotoSafe(item);
    mutatedAfterInit = true;
    syncLegacyCache();

    return { ok: true, pinned: pinned() };
  }

  async function setFavorite(id, fav) {
    await ensureInit();
    const item = items.get(id);
    if (!item) return { ok: false, reason: 'missing' };

    item.favorite = !!fav;
    await persistPhotoSafe(item);
    mutatedAfterInit = true;

    return { ok: true, item: normalize(item) };
  }

  async function setNote(id, text) {
    await ensureInit();
    const item = items.get(id);
    if (!item) return { ok: false, reason: 'missing' };

    item.note = cleanNote(text);
    await persistPhotoSafe(item);
    mutatedAfterInit = true;

    return { ok: true, item: normalize(item) };
  }

  async function remove(id) {
    await ensureInit();
    if (!items.has(id)) {
      return { ok: false, reason: 'missing', pinned: pinned(), usage: usage() };
    }

    items.delete(id);
    await deletePhotoSafe(id);
    mutatedAfterInit = true;
    syncLegacyCache();

    return { ok: true, pinned: pinned(), usage: usage() };
  }

  function get(id) {
    const item = items.get(id);
    return item ? normalize(item) : null;
  }

  function dispose() {
    if (db) {
      try {
        db.close?.();
      } catch {
        // Ignore close errors
      }
      db = null;
    }
  }

  return {
    get initialized() {
      return initialized;
    },
    get storageBlocked() {
      return storageBlocked;
    },
    init: ensureInit,
    usage,
    list,
    pinned,
    syncLegacyCache,
    add,
    setPin,
    setFavorite,
    setNote,
    remove,
    get,
    dispose,
  };
}
