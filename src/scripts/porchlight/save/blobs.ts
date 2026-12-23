import { MAX_PERSONAL_SOURCES, MAX_PERSONAL_TOTAL_BYTES } from './media';

export const BLOB_DB_NAME = 'tomfoolery-porchlight-blobs';
export const BLOB_DB_VERSION = 1;
export const BLOB_STORE_NAME = 'blobs';

export interface StoredBlobRecord {
  sourceId: string;
  mime: 'image/png';
  width: number;
  height: number;
  imageBytes: Uint8Array;
  thumbBytes: Uint8Array;
  totalBytes: number;
  createdAt: number;
}

export interface BlobUsage {
  count: number;
  maxCount: number;
  bytes: number;
  maxBytes: number;
}

export interface BlobStore {
  get(sourceId: string): Promise<StoredBlobRecord | null>;
  list(): Promise<StoredBlobRecord[]>;
  put(record: StoredBlobRecord): Promise<{ ok: true; usage: BlobUsage } | { ok: false; reason: string }>;
  remove(sourceId: string): Promise<BlobUsage>;
  replaceAll(
    records: readonly StoredBlobRecord[],
  ): Promise<{ ok: true; usage: BlobUsage } | { ok: false; reason: string }>;
  getUsage(): Promise<BlobUsage>;
  close?(): void;
}

function cloneRecord(r: StoredBlobRecord): StoredBlobRecord {
  return {
    sourceId: r.sourceId,
    mime: 'image/png',
    width: r.width,
    height: r.height,
    imageBytes: new Uint8Array(r.imageBytes),
    thumbBytes: new Uint8Array(r.thumbBytes),
    totalBytes: r.imageBytes.byteLength + r.thumbBytes.byteLength,
    createdAt: r.createdAt,
  };
}

function computeUsage(records: readonly StoredBlobRecord[]): BlobUsage {
  let bytes = 0;
  for (const r of records) {
    bytes += r.totalBytes;
  }
  return {
    count: records.length,
    maxCount: MAX_PERSONAL_SOURCES,
    bytes,
    maxBytes: MAX_PERSONAL_TOTAL_BYTES,
  };
}

function checkQuota(next: readonly StoredBlobRecord[]): { ok: true; usage: BlobUsage } | { ok: false; reason: string } {
  const usage = computeUsage(next);
  if (usage.count > MAX_PERSONAL_SOURCES) {
    return {
      ok: false,
      reason: `Personal artwork limit reached (${MAX_PERSONAL_SOURCES} items). Delete an unused image first.`,
    };
  }
  if (usage.bytes > MAX_PERSONAL_TOTAL_BYTES) {
    return {
      ok: false,
      reason: `Personal artwork storage limit reached (16 MiB). Remove an older image first.`,
    };
  }
  return { ok: true, usage };
}

/** In-memory BlobStore enforcing the exact 24-item / 16 MiB caps atomically. */
export function createMemoryBlobStore(initial: readonly StoredBlobRecord[] = []): BlobStore {
  const map = new Map<string, StoredBlobRecord>();
  for (const r of initial) {
    map.set(r.sourceId, cloneRecord(r));
  }

  return {
    async get(sourceId) {
      const hit = map.get(sourceId);
      return hit ? cloneRecord(hit) : null;
    },
    async list() {
      return Array.from(map.values()).map(cloneRecord);
    },
    async put(record) {
      const cloned = cloneRecord(record);
      const nextMap = new Map(map);
      nextMap.set(cloned.sourceId, cloned);
      const quota = checkQuota(Array.from(nextMap.values()));
      if (!quota.ok) return quota;
      map.set(cloned.sourceId, cloned);
      return quota;
    },
    async remove(sourceId) {
      map.delete(sourceId);
      return computeUsage(Array.from(map.values()));
    },
    async replaceAll(records) {
      const cloned = records.map(cloneRecord);
      const quota = checkQuota(cloned);
      if (!quota.ok) return quota;
      map.clear();
      for (const r of cloned) {
        map.set(r.sourceId, r);
      }
      return quota;
    },
    async getUsage() {
      return computeUsage(Array.from(map.values()));
    },
  };
}

/** Separate IndexedDB database storing normalized personal art PNG blobs. */
export function createIndexedDBBlobStore(
  factory?: IDBFactory,
  dbName: string = BLOB_DB_NAME,
): BlobStore {
  const maybeFactory = factory ?? (typeof indexedDB !== 'undefined' ? indexedDB : undefined);
  if (!maybeFactory) {
    throw new Error('IndexedDB unavailable');
  }
  const idbFactory: IDBFactory = maybeFactory;
  let dbPromise: Promise<IDBDatabase> | null = null;
  let openDb: IDBDatabase | null = null;

  function getDb(): Promise<IDBDatabase> {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = idbFactory.open(dbName, BLOB_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BLOB_STORE_NAME)) {
          db.createObjectStore(BLOB_STORE_NAME, { keyPath: 'sourceId' });
        }
      };
      req.onsuccess = () => {
        openDb = req.result;
        openDb.onversionchange = () => {
          openDb?.close();
          openDb = null;
          dbPromise = null;
        };
        resolve(openDb);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error ?? new Error('Failed to open blob database'));
      };
      req.onblocked = () => {
        dbPromise = null;
        reject(new Error('Blob database open blocked'));
      };
    });
    return dbPromise;
  }

  async function list(): Promise<StoredBlobRecord[]> {
    const db = await getDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE_NAME, 'readonly');
      const req = tx.objectStore(BLOB_STORE_NAME).getAll();
      req.onsuccess = () => resolve(((req.result as StoredBlobRecord[]) ?? []).map(cloneRecord));
      req.onerror = () => reject(req.error ?? new Error('Failed to list blobs'));
    });
  }

  return {
    async get(sourceId) {
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE_NAME, 'readonly');
        const req = tx.objectStore(BLOB_STORE_NAME).get(sourceId);
        req.onsuccess = () =>
          resolve(req.result ? cloneRecord(req.result as StoredBlobRecord) : null);
        req.onerror = () => reject(req.error ?? new Error('Failed to read blob'));
      });
    },
    list,
    async put(record) {
      const db = await getDb();
      const cloned = cloneRecord(record);
      return new Promise((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(BLOB_STORE_NAME);
        const allReq = store.getAll();
        let outcome: { ok: true; usage: BlobUsage } | { ok: false; reason: string } = {
          ok: false,
          reason: 'Transaction did not complete.',
        };
        allReq.onsuccess = () => {
          const existing = ((allReq.result as StoredBlobRecord[]) ?? []).filter(
            (r) => r.sourceId !== cloned.sourceId,
          );
          const quota = checkQuota([...existing, cloned]);
          if (!quota.ok) {
            outcome = quota;
            return;
          }
          outcome = quota;
          store.put(cloned);
        };
        tx.oncomplete = () => resolve(outcome);
        tx.onerror = () => reject(tx.error ?? new Error('Blob write failed'));
        tx.onabort = () => reject(tx.error ?? new Error('Blob write aborted'));
      });
    },
    async remove(sourceId) {
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(BLOB_STORE_NAME);
        store.delete(sourceId);
        const allReq = store.getAll();
        let usage: BlobUsage = computeUsage([]);
        allReq.onsuccess = () => {
          usage = computeUsage((allReq.result as StoredBlobRecord[]) ?? []);
        };
        tx.oncomplete = () => resolve(usage);
        tx.onerror = () => reject(tx.error ?? new Error('Blob delete failed'));
      });
    },
    async replaceAll(records) {
      const cloned = records.map(cloneRecord);
      const quota = checkQuota(cloned);
      if (!quota.ok) return quota;
      const db = await getDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(BLOB_STORE_NAME);
        store.clear();
        for (const r of cloned) {
          store.put(r);
        }
        tx.oncomplete = () => resolve(quota);
        tx.onerror = () => reject(tx.error ?? new Error('Blob replaceAll failed'));
        tx.onabort = () => reject(tx.error ?? new Error('Blob replaceAll aborted'));
      });
    },
    async getUsage() {
      return computeUsage(await list());
    },
    close() {
      openDb?.close();
      openDb = null;
      dbPromise = null;
    },
  };
}
