import { describe, expect, it } from 'vitest';
import {
  ALBUM_DB,
  ALBUM_STORE,
  LEGACY_PHOTO_KEY,
  MAX_BYTES,
  MAX_PHOTOS,
  META_STORE,
  makeAlbumStore,
} from './album-store.js';

function makeError(message: string, name: string): Error {
  const err = new Error(message);
  err.name = name;
  return err;
}

class MockStorage implements Storage {
  readonly store = new Map<string, string>();
  throwOnGet: Error | null;
  throwOnSet: Error | null;
  throwOnRemove: Error | null;

  constructor(
    opts: {
      initial?: Record<string, string>;
      throwOnGet?: Error | null;
      throwOnSet?: Error | null;
      throwOnRemove?: Error | null;
    } = {},
  ) {
    if (opts.initial) {
      for (const [k, v] of Object.entries(opts.initial)) {
        this.store.set(k, v);
      }
    }
    this.throwOnGet = opts.throwOnGet ?? null;
    this.throwOnSet = opts.throwOnSet ?? null;
    this.throwOnRemove = opts.throwOnRemove ?? null;
  }

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  getItem(key: string): string | null {
    if (this.throwOnGet) throw this.throwOnGet;
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    if (this.throwOnSet) throw this.throwOnSet;
    this.store.set(key, String(value));
  }

  removeItem(key: string): void {
    if (this.throwOnRemove) throw this.throwOnRemove;
    this.store.delete(key);
  }
}

type EventHandler = ((event: any) => void) | null;

class MockEventTarget {
  private readonly listeners = new Map<string, Set<(event: any) => void>>();

  addEventListener(type: string, fn: (event: any) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: (event: any) => void): void {
    this.listeners.get(type)?.delete(fn);
  }

  protected emit(type: string, event: any, propHandler?: EventHandler): void {
    propHandler?.(event);
    const set = this.listeners.get(type);
    if (set) {
      for (const fn of Array.from(set)) {
        fn(event);
      }
    }
  }
}

class MockIDBRequest<T = any> extends MockEventTarget {
  result!: T;
  error: Error | null = null;
  source: any = null;
  transaction: MockIDBTransaction | null = null;
  readyState: 'pending' | 'done' = 'pending';
  onsuccess: EventHandler = null;
  onerror: EventHandler = null;

  _succeed(result: T): void {
    this.result = result;
    this.error = null;
    this.readyState = 'done';
    this.emit('success', { type: 'success', target: this }, this.onsuccess);
  }

  _fail(error: Error): { defaultPrevented: boolean } {
    this.error = error;
    this.readyState = 'done';
    let defaultPrevented = false;
    const ev = {
      type: 'error',
      target: this,
      preventDefault() {
        defaultPrevented = true;
      },
      stopPropagation() {},
    };
    this.emit('error', ev, this.onerror);
    return { defaultPrevented };
  }
}

class MockIDBOpenDBRequest extends MockIDBRequest<MockIDBDatabase> {
  onupgradeneeded: EventHandler = null;
  onblocked: EventHandler = null;

  _upgrade(oldVersion: number, newVersion: number): void {
    this.emit(
      'upgradeneeded',
      { type: 'upgradeneeded', target: this, oldVersion, newVersion },
      this.onupgradeneeded,
    );
  }
}

interface StoreMeta {
  keyPath: string | string[] | null;
  autoIncrement: boolean;
  nextAutoKey: number;
}

type UndoAction = () => void;

class MockIDBObjectStore {
  readonly name: string;
  readonly keyPath: string | string[] | null;
  readonly autoIncrement: boolean;

  constructor(
    private readonly factory: MockIDBFactory,
    private readonly tx: MockIDBTransaction,
    name: string,
  ) {
    this.name = name;
    const meta = this.factory.storeMeta.get(name);
    this.keyPath = meta?.keyPath ?? null;
    this.autoIncrement = meta?.autoIncrement ?? false;
  }

  createIndex(name: string, keyPath: string | string[]): { name: string; keyPath: string | string[] } {
    return { name, keyPath };
  }

  index(name: string): {
    name: string;
    getAll: () => MockIDBRequest<any[]>;
    get: (key: IDBValidKey) => MockIDBRequest<any>;
  } {
    return {
      name,
      getAll: () => this.getAll(),
      get: (key: IDBValidKey) => this.get(key),
    };
  }

  put(value: any, key?: IDBValidKey): MockIDBRequest<IDBValidKey> {
    this.factory.putCount += 1;
    const currentPut = this.factory.putCount;
    return this.enqueueWrite(() => {
      if (this.factory.failPutAt !== null && currentPut === this.factory.failPutAt) {
        throw makeError(`Mock IDB put failure at #${currentPut}`, 'UnknownError');
      }
      if (this.factory.failQuota) {
        throw makeError('Mock IDB quota exceeded', 'QuotaExceededError');
      }
      const effectiveKey = this.resolveKey(value, key);
      const map = this.getMap();
      const hadKey = map.has(effectiveKey);
      const prev = hadKey ? structuredClone(map.get(effectiveKey)) : undefined;
      this.tx._recordUndo(() => {
        if (hadKey) map.set(effectiveKey, prev);
        else map.delete(effectiveKey);
      });
      map.set(effectiveKey, structuredClone(value));
      return effectiveKey;
    });
  }

  add(value: any, key?: IDBValidKey): MockIDBRequest<IDBValidKey> {
    return this.enqueueWrite(() => {
      if (this.factory.failQuota) {
        throw makeError('Mock IDB quota exceeded', 'QuotaExceededError');
      }
      const effectiveKey = this.resolveKey(value, key);
      const map = this.getMap();
      if (map.has(effectiveKey)) {
        throw makeError(`Key already exists: ${String(effectiveKey)}`, 'ConstraintError');
      }
      this.tx._recordUndo(() => {
        map.delete(effectiveKey);
      });
      map.set(effectiveKey, structuredClone(value));
      return effectiveKey;
    });
  }

  get(key: IDBValidKey): MockIDBRequest<any> {
    return this.enqueueRead(() => {
      const map = this.getMap();
      return map.has(key) ? structuredClone(map.get(key)) : undefined;
    });
  }

  getAll(_query?: any, count?: number): MockIDBRequest<any[]> {
    return this.enqueueRead(() => {
      const values = Array.from(this.getMap().values()).map((v) => structuredClone(v));
      return typeof count === 'number' ? values.slice(0, count) : values;
    });
  }

  getAllKeys(): MockIDBRequest<IDBValidKey[]> {
    return this.enqueueRead(() => Array.from(this.getMap().keys()));
  }

  count(): MockIDBRequest<number> {
    return this.enqueueRead(() => this.getMap().size);
  }

  delete(key: IDBValidKey): MockIDBRequest<undefined> {
    return this.enqueueWrite(() => {
      const map = this.getMap();
      const hadKey = map.has(key);
      const prev = hadKey ? structuredClone(map.get(key)) : undefined;
      this.tx._recordUndo(() => {
        if (hadKey) map.set(key, prev);
        else map.delete(key);
      });
      map.delete(key);
      return undefined;
    });
  }

  clear(): MockIDBRequest<undefined> {
    return this.enqueueWrite(() => {
      const map = this.getMap();
      const snapshot = Array.from(map.entries()).map(([k, v]) => [k, structuredClone(v)] as const);
      this.tx._recordUndo(() => {
        map.clear();
        for (const [k, v] of snapshot) map.set(k, v);
      });
      map.clear();
      return undefined;
    });
  }

  private getMap(): Map<IDBValidKey, any> {
    const map = this.factory.stores.get(this.name);
    if (!map) {
      throw makeError(`Object store "${this.name}" not found`, 'NotFoundError');
    }
    return map;
  }

  private resolveKey(value: any, explicitKey?: IDBValidKey): IDBValidKey {
    if (explicitKey !== undefined) return explicitKey;
    if (typeof this.keyPath === 'string' && value && typeof value === 'object') {
      const k = value[this.keyPath];
      if (k !== undefined) return k as IDBValidKey;
    }
    if (this.autoIncrement) {
      const meta = this.factory.storeMeta.get(this.name)!;
      const next = meta.nextAutoKey;
      meta.nextAutoKey += 1;
      if (typeof this.keyPath === 'string' && value && typeof value === 'object') {
        value[this.keyPath] = next;
      }
      return next;
    }
    throw makeError('Missing key for object store operation', 'DataError');
  }

  private enqueueRead<T>(fn: () => T): MockIDBRequest<T> {
    return this.tx._enqueue(this, fn);
  }

  private enqueueWrite<T>(fn: () => T): MockIDBRequest<T> {
    if (this.tx.mode === 'readonly') {
      throw makeError('Transaction is readonly', 'ReadOnlyError');
    }
    return this.tx._enqueue(this, fn);
  }
}

class MockIDBTransaction extends MockEventTarget {
  error: Error | null = null;
  oncomplete: EventHandler = null;
  onerror: EventHandler = null;
  onabort: EventHandler = null;
  private pending = 0;
  private aborted = false;
  private completed = false;
  private undoLog: UndoAction[] = [];

  constructor(
    private readonly factory: MockIDBFactory,
    readonly db: MockIDBDatabase,
    private readonly storeNames: string[],
    readonly mode: IDBTransactionMode,
  ) {
    super();
    queueMicrotask(() => this.tryComplete());
  }

  objectStore(name: string): MockIDBObjectStore {
    if (this.mode !== 'versionchange' && !this.storeNames.includes(name)) {
      throw makeError(`Store "${name}" is not in transaction scope`, 'NotFoundError');
    }
    if (!this.factory.stores.has(name)) {
      throw makeError(`Store "${name}" does not exist`, 'NotFoundError');
    }
    return new MockIDBObjectStore(this.factory, this, name);
  }

  abort(): void {
    if (this.aborted || this.completed) return;
    this.aborted = true;
    for (let i = this.undoLog.length - 1; i >= 0; i -= 1) {
      this.undoLog[i]!();
    }
    this.undoLog = [];
    this.emit('abort', { type: 'abort', target: this }, this.onabort);
  }

  _recordUndo(fn: UndoAction): void {
    this.undoLog.push(fn);
  }

  _enqueue<T>(source: MockIDBObjectStore, fn: () => T): MockIDBRequest<T> {
    if (this.aborted || this.completed) {
      throw makeError('Transaction has finished', 'TransactionInactiveError');
    }
    const req = new MockIDBRequest<T>();
    req.source = source;
    req.transaction = this;
    this.pending += 1;

    queueMicrotask(() => {
      if (this.aborted) {
        this.pending -= 1;
        req._fail(this.error ?? makeError('Transaction aborted', 'AbortError'));
        return;
      }
      try {
        const result = fn();
        this.pending -= 1;
        req._succeed(result);
      } catch (err) {
        this.pending -= 1;
        const e = err instanceof Error ? err : makeError(String(err), 'UnknownError');
        this.error = e;
        const { defaultPrevented } = req._fail(e);
        if (!defaultPrevented) {
          this.emit('error', { type: 'error', target: this }, this.onerror);
          this.abort();
        }
      }
      queueMicrotask(() => this.tryComplete());
    });

    return req;
  }

  _finishUpgrade(): void {
    if (!this.aborted && !this.completed) {
      this.completed = true;
      this.emit('complete', { type: 'complete', target: this }, this.oncomplete);
    }
  }

  private tryComplete(): void {
    if (this.mode === 'versionchange') return;
    if (this.aborted || this.completed || this.pending > 0) return;
    this.completed = true;
    this.undoLog = [];
    this.emit('complete', { type: 'complete', target: this }, this.oncomplete);
  }
}

class MockIDBDatabase extends MockEventTarget {
  onversionchange: EventHandler = null;
  onclose: EventHandler = null;
  onerror: EventHandler = null;
  onabort: EventHandler = null;
  private upgradeTx: MockIDBTransaction | null = null;

  constructor(
    private readonly factory: MockIDBFactory,
    readonly name: string,
    readonly version: number,
  ) {
    super();
  }

  get objectStoreNames(): DOMStringList {
    const names = Array.from(this.factory.stores.keys());
    return {
      length: names.length,
      item: (i: number) => names[i] ?? null,
      contains: (name: string) => this.factory.stores.has(name),
      [Symbol.iterator]: () => names[Symbol.iterator](),
    } as unknown as DOMStringList;
  }

  _setUpgradeTx(tx: MockIDBTransaction | null): void {
    this.upgradeTx = tx;
  }

  createObjectStore(
    name: string,
    options: { keyPath?: string | string[] | null; autoIncrement?: boolean } = {},
  ): MockIDBObjectStore {
    if (!this.factory.stores.has(name)) {
      this.factory.stores.set(name, new Map());
      this.factory.storeMeta.set(name, {
        keyPath: options.keyPath ?? null,
        autoIncrement: Boolean(options.autoIncrement),
        nextAutoKey: 1,
      });
    }
    const tx = this.upgradeTx ?? new MockIDBTransaction(this.factory, this, [name], 'versionchange');
    return new MockIDBObjectStore(this.factory, tx, name);
  }

  deleteObjectStore(name: string): void {
    this.factory.stores.delete(name);
    this.factory.storeMeta.delete(name);
  }

  transaction(
    storeNames: string | string[],
    mode: IDBTransactionMode = 'readonly',
  ): MockIDBTransaction {
    const list = Array.isArray(storeNames) ? storeNames : [storeNames];
    for (const n of list) {
      if (!this.factory.stores.has(n)) {
        throw makeError(`Object store "${n}" does not exist`, 'NotFoundError');
      }
    }
    return new MockIDBTransaction(this.factory, this, list, mode);
  }

  close(): void {}
}

class MockIDBFactory {
  readonly stores = new Map<string, Map<IDBValidKey, any>>();
  readonly storeMeta = new Map<string, StoreMeta>();
  version = 0;
  failOnOpen: boolean | Error = false;
  failPutAt: number | null = null;
  failQuota = false;
  putCount = 0;

  constructor(
    opts: {
      failOnOpen?: boolean | Error;
      failPutAt?: number | null;
      failQuota?: boolean;
    } = {},
  ) {
    this.failOnOpen = opts.failOnOpen ?? false;
    this.failPutAt = opts.failPutAt ?? null;
    this.failQuota = opts.failQuota ?? false;
  }

  open(name: string, requestedVersion = 1): MockIDBOpenDBRequest {
    if (this.failOnOpen) {
      throw this.failOnOpen instanceof Error
        ? this.failOnOpen
        : makeError('IndexedDB access denied', 'SecurityError');
    }

    const req = new MockIDBOpenDBRequest();
    queueMicrotask(() => {
      const oldVersion = this.version;
      const needsUpgrade = oldVersion < requestedVersion;
      if (needsUpgrade) {
        this.version = requestedVersion;
      }
      const db = new MockIDBDatabase(this, name, this.version);
      req.result = db;

      if (needsUpgrade) {
        const upgradeTx = new MockIDBTransaction(this, db, [], 'versionchange');
        db._setUpgradeTx(upgradeTx);
        req.transaction = upgradeTx;
        req._upgrade(oldVersion, requestedVersion);
        db._setUpgradeTx(null);
        upgradeTx._finishUpgrade();
      }

      req.transaction = null;
      req._succeed(db);
    });

    return req;
  }

  deleteDatabase(_name: string): MockIDBOpenDBRequest {
    const req = new MockIDBOpenDBRequest();
    queueMicrotask(() => {
      this.stores.clear();
      this.storeMeta.clear();
      this.version = 0;
      req._succeed(undefined as unknown as MockIDBDatabase);
    });
    return req;
  }
}

const VALID_PRINT_0 = 'data:image/jpeg;base64,PRINT0';
const VALID_PRINT_1 = 'data:image/jpeg;base64,PRINT1';
const VALID_PRINT_2 = 'data:image/jpeg;base64,PRINT2';

function makeImage(tag: string, size = 32): string {
  const prefix = `data:image/jpeg;base64,${tag}_`;
  const pad = Math.max(0, size - prefix.length);
  return prefix + 'A'.repeat(pad);
}

function makeClock(start = 1_735_000_000_000, step = 1_000): () => number {
  let current = start;
  return () => {
    const value = current;
    current += step;
    return value;
  };
}

interface AlbumPhoto {
  id: string;
  capturedAt: number;
  caption: string;
  note: string;
  weather: string;
  favorite: boolean;
  surprise: boolean;
  pinnedSlot: number | null;
  byteSize: number;
  thumbnail: string;
  image: string;
}

interface AlbumUsage {
  count: number;
  maxCount: number;
  bytes: number;
  maxBytes: number;
  full: boolean;
  storageBlocked: boolean;
}

interface AlbumStoreOptions {
  idb?: IDBFactory | null;
  storage?: Storage | null;
  now?: () => number;
  maxPhotos?: number;
  maxBytes?: number;
}

interface AlbumStore {
  readonly initialized: boolean;
  readonly storageBlocked: boolean;
  init(): Promise<{ ok: boolean; count: number; storageBlocked: boolean; migrated: boolean }>;
  usage(): AlbumUsage;
  list(opts?: { favoritesOnly?: boolean }): Promise<AlbumPhoto[]>;
  pinned(): Array<AlbumPhoto | null>;
  syncLegacyCache(): void;
  add(opts: {
    caption?: string;
    note?: string;
    weather?: string;
    thumbnail?: string;
    image: string;
    surprise?: boolean;
    autoPin?: boolean;
  }): Promise<{ ok: boolean; reason?: string; item?: AlbumPhoto; usage: AlbumUsage }>;
  setPin(id: string, slot: number | null): Promise<{ ok: boolean; reason?: string; pinned?: Array<AlbumPhoto | null> }>;
  setFavorite(id: string, fav: boolean): Promise<{ ok: boolean; reason?: string; item?: AlbumPhoto }>;
  setNote(id: string, text: string): Promise<{ ok: boolean; reason?: string; item?: AlbumPhoto }>;
  remove(id: string): Promise<{ ok: boolean; reason?: string; pinned: Array<AlbumPhoto | null>; usage: AlbumUsage }>;
  get(id: string): AlbumPhoto | null;
  dispose(): void;
}

const createStore = makeAlbumStore as unknown as (opts?: AlbumStoreOptions) => AlbumStore;

function addedPhotoId(res: { ok: boolean; item?: AlbumPhoto }): string {
  const id = res?.item?.id;
  if (typeof id !== 'string' || !id) {
    throw new Error(`Expected added photo id in result: ${JSON.stringify(res)}`);
  }
  return id;
}

describe('album store exports & constants', () => {
  it('exports expected constants', () => {
    expect(ALBUM_DB).toBe('theo-album');
    expect(ALBUM_STORE).toBe('photos');
    expect(META_STORE).toBe('meta');
    expect(LEGACY_PHOTO_KEY).toBe('theo-photos');
    expect(MAX_PHOTOS).toBe(60);
    expect(MAX_BYTES).toBe(30 * 1024 * 1024);
  });
});

describe('1. Legacy 3-print preservation & idempotent migration', () => {
  it('migrates 3 valid legacy prints into legacy-0..2, skips invalid URLs, and keeps theo-photos intact', async () => {
    const rawLegacy = JSON.stringify([VALID_PRINT_0, 'http://bad', VALID_PRINT_1, VALID_PRINT_2]);
    const storage = new MockStorage({ initial: { [LEGACY_PHOTO_KEY]: rawLegacy } });
    const idb = new MockIDBFactory();

    const store = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });

    const initRes = await store.init();
    expect(initRes.migrated).toBe(true);
    expect(idb.stores.get(META_STORE)?.get('migratedLegacy')?.value).toBe(true);
    expect(storage.getItem(LEGACY_PHOTO_KEY)).toBe(rawLegacy);

    const p0 = store.get('legacy-0');
    const p1 = store.get('legacy-1');
    const p2 = store.get('legacy-2');

    expect(p0).toBeTruthy();
    expect(p1).toBeTruthy();
    expect(p2).toBeTruthy();

    expect(p0?.image).toBe(VALID_PRINT_0);
    expect(p1?.image).toBe(VALID_PRINT_1);
    expect(p2?.image).toBe(VALID_PRINT_2);

    expect(p0?.pinnedSlot).toBe(0);
    expect(p1?.pinnedSlot).toBe(1);
    expect(p2?.pinnedSlot).toBe(2);

    const wall = store.pinned();
    expect(wall).toHaveLength(3);
    expect(wall[0]?.id).toBe('legacy-0');
    expect(wall[1]?.id).toBe('legacy-1');
    expect(wall[2]?.id).toBe('legacy-2');
    const listed = await store.list();
    expect(listed).toHaveLength(3);
    expect(listed.some((p: any) => p.image === 'http://bad')).toBe(false);

    store.dispose();
  });

  it('recovers cleanly from interrupted migration without throwing or duplicating records', async () => {
    const rawLegacy = JSON.stringify([VALID_PRINT_0, VALID_PRINT_1, VALID_PRINT_2]);
    const storage = new MockStorage({ initial: { [LEGACY_PHOTO_KEY]: rawLegacy } });
    const idb = new MockIDBFactory({ failPutAt: 2 });

    const firstStore = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });

    const firstInit = await firstStore.init();
    expect(firstInit.migrated).toBe(false);
    expect(idb.stores.get(META_STORE)?.get('migratedLegacy')?.value).not.toBe(true);
    firstStore.dispose();

    // Clear failure flag and retry against the exact same IDB backing maps.
    idb.failPutAt = null;
    const retryStore = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });

    const retryInit = await retryStore.init();
    expect(retryInit.migrated).toBe(true);
    expect(idb.stores.get(META_STORE)?.get('migratedLegacy')?.value).toBe(true);

    const photosMap = idb.stores.get(ALBUM_STORE);
    expect(photosMap?.size).toBe(3);
    expect(Array.from(photosMap?.keys() ?? []).sort()).toEqual(['legacy-0', 'legacy-1', 'legacy-2']);

    const ids = (await retryStore.list()).map((p: any) => p.id).sort();
    expect(ids).toEqual(['legacy-0', 'legacy-1', 'legacy-2']);
    expect(storage.getItem(LEGACY_PHOTO_KEY)).toBe(rawLegacy);

    // Subsequent init remains idempotent.
    const thirdInit = await retryStore.init();
    expect(thirdInit.migrated).toBe(false);
    expect(idb.stores.get(ALBUM_STORE)?.size).toBe(3);

    retryStore.dispose();
  });
});

describe('2. Capacity limits & never evicting favorites', () => {
  it('enforces maxPhotos=3, refuses 4th add without evicting favorites, and allows add after remove', async () => {
    const idb = new MockIDBFactory();
    const storage = new MockStorage();
    const store = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
      maxPhotos: 3,
    });
    await store.init();

    const r1 = await store.add({ image: makeImage('one'), caption: 'First' });
    const r2 = await store.add({ image: makeImage('two'), caption: 'Second' });
    const r3 = await store.add({ image: makeImage('three'), caption: 'Third' });

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(true);

    const id1 = addedPhotoId(r1);
    const id2 = addedPhotoId(r2);
    const id3 = addedPhotoId(r3);

    await store.setFavorite(id1, true);

    const r4 = await store.add({ image: makeImage('four'), caption: 'Fourth' });
    expect(r4).toMatchObject({ ok: false, reason: 'full' });

    expect(store.usage().count).toBe(3);
    expect(store.get(id1)?.favorite).toBe(true);
    expect(store.get(id1)?.caption).toBe('First');
    expect(store.get(id2)?.caption).toBe('Second');
    expect(store.get(id3)?.caption).toBe('Third');

    await store.remove(id2);
    expect(store.usage().count).toBe(2);

    const r5 = await store.add({ image: makeImage('five'), caption: 'Fifth' });
    expect(r5.ok).toBe(true);
    const id5 = addedPhotoId(r5);
    expect(store.usage().count).toBe(3);
    expect(store.get(id1)?.favorite).toBe(true);
    expect(store.get(id3)).toBeTruthy();
    expect(store.get(id5)).toBeTruthy();

    store.dispose();
  });

  it('enforces maxBytes=120 and returns full when image exceeds remaining byte budget', async () => {
    const idb = new MockIDBFactory();
    const storage = new MockStorage();
    const store = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
      maxBytes: 120,
    });
    await store.init();

    const small = await store.add({ image: makeImage('ok', 40), caption: 'Small' });
    expect(small.ok).toBe(true);

    const tooBig = await store.add({ image: makeImage('big', 100), caption: 'Too big' });
    expect(tooBig).toMatchObject({ ok: false, reason: 'full' });
    expect(store.usage().count).toBe(1);
    expect(store.usage().bytes).toBeLessThanOrEqual(120);

    store.dispose();
  });

  it('falls back cleanly to in-memory storage on QuotaExceededError without crashing', async () => {
    const idb = new MockIDBFactory();
    const storage = new MockStorage();
    const store = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });
    await store.init();

    idb.failQuota = true;
    const res = await store.add({ image: makeImage('quota', 48), caption: 'Quota hit' });
    expect(res.ok).toBe(true);
    expect(store.storageBlocked).toBe(true);
    expect(store.usage().storageBlocked).toBe(true);
    expect(store.usage().count).toBe(1);

    store.dispose();
  });
});

describe('3. Pinning survives reload & deletion updates wall', () => {
  it('persists pinned slot across fresh store instances and clears wall slot on remove', async () => {
    const idb = new MockIDBFactory();
    const storage = new MockStorage();

    const store1 = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });
    await store1.init();

    const added = await store1.add({ image: makeImage('pinme'), caption: 'Pin me', autoPin: false });
    expect(added.ok).toBe(true);
    const id = addedPhotoId(added);

    await store1.setPin(id, 1);
    expect(store1.pinned()[1]?.id).toBe(id);
    store1.dispose();

    // Fresh store against the same backing IDB simulates page reload.
    const store2 = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });
    await store2.init();

    expect(store2.pinned()[1]?.id).toBe(id);
    const countBefore = store2.usage().count;

    await store2.remove(id);
    expect(store2.pinned()[1]).toBeNull();
    expect(store2.usage().count).toBe(countBefore - 1);
    expect(store2.get(id)).toBeFalsy();

    store2.dispose();
  });
});

describe('4. Notes (plain text), favorites & surprise photos', () => {
  it('stores raw plain-text notes trimmed and truncated to 140 characters', async () => {
    const idb = new MockIDBFactory();
    const storage = new MockStorage();
    const store = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });
    await store.init();

    const added = await store.add({ image: makeImage('note'), caption: 'Note test' });
    const id = addedPhotoId(added);

    const rawInput = '  <b>hello</b> ' + 'x'.repeat(200);
    const expected = rawInput.trim().slice(0, 140);
    await store.setNote(id, rawInput);

    const stored = store.get(id);
    expect(stored?.note).toBe(expected);
    expect(stored?.note).toHaveLength(140);
    expect(stored?.note.startsWith('<b>hello</b> x')).toBe(true);

    store.dispose();
  });

  it('filters favorites cleanly with list({ favoritesOnly: true })', async () => {
    const idb = new MockIDBFactory();
    const storage = new MockStorage();
    const store = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });
    await store.init();

    const a = await store.add({ image: makeImage('fav-a'), caption: 'A' });
    const b = await store.add({ image: makeImage('fav-b'), caption: 'B' });
    const idA = addedPhotoId(a);
    const idB = addedPhotoId(b);

    await store.setFavorite(idB, true);

    expect(await store.list()).toHaveLength(2);
    const favs = await store.list({ favoritesOnly: true });
    expect(favs).toHaveLength(1);
    expect(favs[0]?.id).toBe(idB);
    expect(store.get(idA)?.favorite).toBe(false);

    store.dispose();
  });

  it('keeps surprise photos unpinned and returns full when album reaches capacity', async () => {
    const idb = new MockIDBFactory();
    const storage = new MockStorage();
    const store = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
      maxPhotos: 4,
    });
    await store.init();

    const p0 = addedPhotoId(await store.add({ image: makeImage('p0'), caption: 'P0' }));
    const p1 = addedPhotoId(await store.add({ image: makeImage('p1'), caption: 'P1' }));
    const p2 = addedPhotoId(await store.add({ image: makeImage('p2'), caption: 'P2' }));
    await store.setPin(p0, 0);
    await store.setPin(p1, 1);
    await store.setPin(p2, 2);

    const surprise = await store.add({
      image: makeImage('surprise'),
      caption: 'He took this himself.',
      surprise: true,
    });
    expect(surprise.ok).toBe(true);
    const surpriseId = addedPhotoId(surprise);
    expect(store.get(surpriseId)?.pinnedSlot).toBeNull();
    expect(store.pinned().map((p: any) => p?.id)).toEqual([p0, p1, p2]);

    const overflow = await store.add({
      image: makeImage('surprise-overflow'),
      caption: 'Too many',
      surprise: true,
    });
    expect(overflow).toMatchObject({ ok: false, reason: 'full' });

    store.dispose();
  });
});

describe('5. Blocked storage resilience', () => {
  it('operates cleanly in memory when idb is null and localStorage throws', async () => {
    const blockedErr = makeError('Storage blocked', 'SecurityError');
    const throwingStorage = new MockStorage({
      throwOnGet: blockedErr,
      throwOnSet: blockedErr,
      throwOnRemove: blockedErr,
    });

    const store = createStore({
      idb: null as unknown as IDBFactory,
      storage: throwingStorage,
      now: makeClock(),
    });

    await expect(store.init()).resolves.toBeDefined();
    expect(store.storageBlocked).toBe(true);

    const added = await store.add({ image: makeImage('mem-only'), caption: 'In memory' });
    expect(added.ok).toBe(true);
    const id = addedPhotoId(added);

    expect((await store.list()).map((p: any) => p.id)).toContain(id);
    await store.setPin(id, 0);
    expect(store.pinned()[0]?.id).toBe(id);

    await store.remove(id);
    expect(await store.list()).toHaveLength(0);
    expect(store.pinned()[0]).toBeNull();

    store.dispose();
  });

  it('sets storageBlocked=true and works in memory when idb.open() throws SecurityError', async () => {
    const idb = new MockIDBFactory({
      failOnOpen: makeError('IndexedDB disabled in private mode', 'SecurityError'),
    });
    const storage = new MockStorage();

    const store = createStore({
      idb: idb as unknown as IDBFactory,
      storage,
      now: makeClock(),
    });

    await expect(store.init()).resolves.toBeDefined();
    expect(store.storageBlocked).toBe(true);

    const added = await store.add({ image: makeImage('sec-err'), caption: 'Fallback' });
    expect(added.ok).toBe(true);
    const id = addedPhotoId(added);

    await store.setPin(id, 2);
    await store.setFavorite(id, true);
    await store.setNote(id, 'Still works!');

    expect(store.pinned()[2]?.id).toBe(id);
    expect(await store.list({ favoritesOnly: true })).toHaveLength(1);
    expect(store.get(id)?.note).toBe('Still works!');

    await store.remove(id);
    expect(store.usage().count).toBe(0);

    store.dispose();
  });
});
