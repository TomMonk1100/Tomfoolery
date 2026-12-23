export const DB_NAME = 'tomfoolery-porchlight';
export const DB_VERSION = 1;
export const STORE_NAME = 'snapshots';
export const RECORD_KEYS = { latest: 'latest', previous: 'previous', owner: 'owner', kept: 'kept' } as const;

export interface OwnerLease {
  ownerId: string;
  claimedAt: number;
  expiresAt: number;
}

/** A whole home set aside, because another took its place or because it could not be read. */
export interface KeptHome {
  at: number;
  state: unknown;
}

export interface SnapshotBundle {
  latest: unknown;
  previous: unknown;
  owner?: OwnerLease | null;
  kept?: KeptHome;
}

export interface StorageBackend {
  readBundle(): Promise<SnapshotBundle>;
  writeTransaction<T>(
    fn: (bundle: SnapshotBundle) => { next: SnapshotBundle; result: T },
  ): Promise<T>;
  close?(): void;
}

export interface MemoryBackend extends StorageBackend {
  failNextWrite(error?: Error): void;
  failReads(error?: Error | null): void;
  corruptRaw(key: 'latest' | 'previous', value: unknown): void;
  peekRaw(): SnapshotBundle;
}

function bundleOf(latest: unknown, previous: unknown, owner?: OwnerLease | null, kept?: KeptHome): SnapshotBundle {
  return { latest, previous, ...(owner === undefined ? {} : { owner }), ...(kept === undefined ? {} : { kept }) };
}

function toError(err: unknown, fallbackMessage: string): Error {
  if (err instanceof Error) return err;
  if (err !== undefined && err !== null) return new Error(String(err));
  return new Error(fallbackMessage);
}

function clone<T>(value: T): T {
  if (value === undefined || value === null || typeof value !== 'object') {
    return value;
  }
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fall back to JSON cloning for plain data containing unsupported fields.
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Creates the IndexedDB-backed snapshot storage for Porchlight.
 * Uses a single object store with 'latest' and 'previous' keys and executes
 * write callbacks synchronously within a single readwrite transaction.
 */
export function createIndexedDBBackend(
  factory?: IDBFactory,
  dbName: string = DB_NAME,
): StorageBackend {
  const maybeFactory = factory ?? (typeof indexedDB !== 'undefined' ? indexedDB : undefined);
  if (!maybeFactory) {
    throw new Error('IndexedDB unavailable');
  }
  const idbFactory: IDBFactory = maybeFactory;

  let dbPromise: Promise<IDBDatabase> | null = null;
  let openDb: IDBDatabase | null = null;
  let closedGeneration = 0;

  function getDb(): Promise<IDBDatabase> {
    if (dbPromise) return dbPromise;

    const generation = closedGeneration;
    const promise = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        request = idbFactory.open(dbName, DB_VERSION);
      } catch (err) {
        if (dbPromise === promise) dbPromise = null;
        reject(toError(err, 'Failed to open IndexedDB'));
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        if (generation !== closedGeneration) {
          db.close();
          if (dbPromise === promise) dbPromise = null;
          reject(new Error('IndexedDB backend closed'));
          return;
        }
        openDb = db;
        db.onversionchange = () => {
          db.close();
          if (openDb === db) openDb = null;
          if (dbPromise === promise) dbPromise = null;
        };
        db.onclose = () => {
          if (openDb === db) openDb = null;
          if (dbPromise === promise) dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        if (dbPromise === promise) dbPromise = null;
        reject(toError(request.error, 'Failed to open IndexedDB'));
      };

      request.onblocked = () => {
        if (dbPromise === promise) dbPromise = null;
        reject(new Error('IndexedDB open blocked'));
      };
    });

    dbPromise = promise;
    return promise;
  }

  async function readBundle(): Promise<SnapshotBundle> {
    const db = await getDb();
    return new Promise<SnapshotBundle>((resolve, reject) => {
      let settled = false;
      const fail = (err: unknown, fallback: string) => {
        if (settled) return;
        settled = true;
        reject(toError(err, fallback));
      };

      let tx: IDBTransaction;
      try {
        tx = db.transaction(STORE_NAME, 'readonly');
      } catch (err) {
        fail(err, 'Failed to start IndexedDB read transaction');
        return;
      }

      const store = tx.objectStore(STORE_NAME);
      let latest: unknown = undefined;
      let previous: unknown = undefined;
      let owner: OwnerLease | null | undefined = undefined;
      let kept: KeptHome | undefined = undefined;

      const latestReq = store.get(RECORD_KEYS.latest);
      const previousReq = store.get(RECORD_KEYS.previous);
      const ownerReq = store.get(RECORD_KEYS.owner);
      const keptReq = store.get(RECORD_KEYS.kept);
      keptReq.onsuccess = () => {
        kept = keptReq.result as KeptHome | undefined;
      };
      keptReq.onerror = () => fail(keptReq.error, 'Failed to read the kept home');

      latestReq.onsuccess = () => {
        latest = latestReq.result;
      };
      previousReq.onsuccess = () => {
        previous = previousReq.result;
      };
      ownerReq.onsuccess = () => {
        owner = ownerReq.result as OwnerLease | null | undefined;
      };
      latestReq.onerror = () => fail(latestReq.error, 'Failed to read latest snapshot');
      previousReq.onerror = () => fail(previousReq.error, 'Failed to read previous snapshot');
      ownerReq.onerror = () => fail(ownerReq.error, 'Failed to read owner lease');

      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(bundleOf(latest, previous, owner, kept));
      };
      tx.onerror = () => fail(tx.error, 'IndexedDB read transaction failed');
      tx.onabort = () => fail(tx.error, 'IndexedDB read transaction aborted');
    });
  }

  async function writeTransaction<T>(
    fn: (bundle: SnapshotBundle) => { next: SnapshotBundle; result: T },
  ): Promise<T> {
    const db = await getDb();
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      let pendingError: unknown = null;
      let fnRan = false;
      let txResult!: T;

      const fail = (err: unknown, fallback: string) => {
        if (settled) return;
        settled = true;
        reject(toError(err, fallback));
      };

      let tx: IDBTransaction;
      try {
        tx = db.transaction(STORE_NAME, 'readwrite');
      } catch (err) {
        fail(err, 'Failed to start IndexedDB write transaction');
        return;
      }

      const store = tx.objectStore(STORE_NAME);
      let latest: unknown = undefined;
      let previous: unknown = undefined;
      let owner: OwnerLease | null | undefined = undefined;
      let kept: KeptHome | undefined = undefined;
      let latestDone = false;
      let previousDone = false;
      let ownerDone = false;
      let keptDone = false;

      const applyWrite = () => {
        if (!latestDone || !previousDone || !ownerDone || !keptDone || settled) return;
        try {
          const outcome = fn(bundleOf(latest, previous, owner, kept));
          txResult = outcome.result;
          fnRan = true;

          if (!Object.is(outcome.next.latest, latest)) {
            if (outcome.next.latest === undefined) {
              store.delete(RECORD_KEYS.latest);
            } else {
              store.put(outcome.next.latest, RECORD_KEYS.latest);
            }
          }

          if (!Object.is(outcome.next.previous, previous)) {
            if (outcome.next.previous === undefined) {
              store.delete(RECORD_KEYS.previous);
            } else {
              store.put(outcome.next.previous, RECORD_KEYS.previous);
            }
          }

          if (outcome.next.kept && !Object.is(outcome.next.kept, kept)) store.put(outcome.next.kept, RECORD_KEYS.kept);
          if ('owner' in outcome.next && !Object.is(outcome.next.owner, owner)) {
            if (outcome.next.owner === undefined || outcome.next.owner === null) {
              store.delete(RECORD_KEYS.owner);
            } else {
              store.put(outcome.next.owner, RECORD_KEYS.owner);
            }
          }
        } catch (err) {
          pendingError = err;
          try {
            tx.abort();
          } catch {
            // Transaction may already be inactive/aborted.
          }
          fail(err, 'IndexedDB write transaction callback failed');
        }
      };

      const latestReq = store.get(RECORD_KEYS.latest);
      const previousReq = store.get(RECORD_KEYS.previous);
      const ownerReq = store.get(RECORD_KEYS.owner);
      const keptReq = store.get(RECORD_KEYS.kept);
      keptReq.onsuccess = () => {
        kept = keptReq.result as KeptHome | undefined;
        keptDone = true;
        applyWrite();
      };
      keptReq.onerror = () => fail(keptReq.error, 'Failed to read the kept home');

      latestReq.onsuccess = () => {
        latest = latestReq.result;
        latestDone = true;
        applyWrite();
      };
      previousReq.onsuccess = () => {
        previous = previousReq.result;
        previousDone = true;
        applyWrite();
      };
      ownerReq.onsuccess = () => {
        owner = ownerReq.result as OwnerLease | null | undefined;
        ownerDone = true;
        applyWrite();
      };
      latestReq.onerror = () => fail(latestReq.error, 'Failed to read latest snapshot');
      previousReq.onerror = () => fail(previousReq.error, 'Failed to read previous snapshot');
      ownerReq.onerror = () => fail(ownerReq.error, 'Failed to read owner lease');

      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        if (!fnRan) {
          reject(new Error('IndexedDB write transaction completed before callback ran'));
          return;
        }
        resolve(txResult);
      };
      tx.onerror = () =>
        fail(pendingError ?? tx.error, 'IndexedDB write transaction failed');
      tx.onabort = () =>
        fail(pendingError ?? tx.error, 'IndexedDB write transaction aborted');
    });
  }

  function close(): void {
    closedGeneration += 1;
    if (openDb) {
      openDb.close();
      openDb = null;
    }
    dbPromise = null;
  }

  return {
    readBundle,
    writeTransaction,
    close,
  };
}

/**
 * Deterministic in-memory StorageBackend for tests with failure injection,
 * raw corruption helpers, and deep cloning to prevent caller aliasing.
 */
export function createMemoryBackend(
  initial: Partial<SnapshotBundle> = {},
): MemoryBackend {
  let storedLatest: unknown =
    initial.latest !== undefined ? clone(initial.latest) : undefined;
  let storedPrevious: unknown =
    initial.previous !== undefined ? clone(initial.previous) : undefined;
  let storedOwner: OwnerLease | null | undefined =
    initial.owner !== undefined ? clone(initial.owner) : undefined;
  let storedKept: KeptHome | undefined = clone(initial.kept);
  let nextWriteError: Error | null = null;
  let readError: Error | null = null;
  let txQueue: Promise<void> = Promise.resolve();

  function snapshot(): SnapshotBundle {
    const base: SnapshotBundle = {
      latest: clone(storedLatest),
      previous: clone(storedPrevious),
    };
    if (storedOwner !== undefined) {
      base.owner = clone(storedOwner);
    }
    if (storedKept !== undefined) base.kept = clone(storedKept);
    return base;
  }

  function readBundle(): Promise<SnapshotBundle> {
    return txQueue.then(() => {
      if (readError) {
        throw readError;
      }
      return snapshot();
    });
  }

  function writeTransaction<T>(
    fn: (bundle: SnapshotBundle) => { next: SnapshotBundle; result: T },
  ): Promise<T> {
    const run = async (): Promise<T> => {
      if (readError) {
        throw readError;
      }
      const bundle = snapshot();
      const { next, result } = fn(bundle);
      if (nextWriteError) {
        const err = nextWriteError;
        nextWriteError = null;
        throw err;
      }
      storedLatest = next.latest !== undefined ? clone(next.latest) : undefined;
      storedPrevious = next.previous !== undefined ? clone(next.previous) : undefined;
      if (next.kept) storedKept = clone(next.kept);
      if ('owner' in next) {
        storedOwner = next.owner !== undefined ? clone(next.owner) : undefined;
      }
      return result;
    };

    const resultPromise = txQueue.then(run, run);
    txQueue = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    return resultPromise;
  }

  function failNextWrite(error?: Error): void {
    nextWriteError = error ?? new Error('Simulated write failure');
  }

  function failReads(error?: Error | null): void {
    readError = error === null ? null : (error ?? new Error('Simulated read failure'));
  }

  function corruptRaw(key: 'latest' | 'previous', value: unknown): void {
    const cloned = clone(value);
    if (key === RECORD_KEYS.latest) {
      storedLatest = cloned;
    } else {
      storedPrevious = cloned;
    }
  }

  function peekRaw(): SnapshotBundle {
    return snapshot();
  }

  return {
    readBundle,
    writeTransaction,
    failNextWrite,
    failReads,
    corruptRaw,
    peekRaw,
  };
}
