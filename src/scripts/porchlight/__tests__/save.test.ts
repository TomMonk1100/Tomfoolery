import { describe, it, expect } from 'vitest';
import { createPorchlightStore, STORAGE_LABEL_TEMP, STORAGE_LABEL_BROWSER } from '../save/store';
import { createMemoryBackend, createIndexedDBBackend } from '../save/idb';
import { createInitialState } from '../sim/engine';
import { ERRAND_DEF } from '../sim/actions';

describe('Porchlight Save System (Card B02)', () => {
  it('1. Reload mid-errand and settlement', async () => {
    const backend = createMemoryBackend();
    const store1 = createPorchlightStore(backend);

    // Initial state at now=0
    await store1.load(0);
    const startRes = await store1.commit({
      type: 'start_errand',
      actionId: 'errand-1',
      expectedRevision: 0,
      now: 0,
      trade: 'baker',
    });
    expect(startRes.applyResult.ok).toBe(true);

    // Create store2 against the same memory backend
    const store2 = createPorchlightStore(backend);
    const load2 = await store2.load(60_000);
    // Errand is still active mid-flight
    expect(load2.state.activity).not.toBeNull();
    expect(load2.state.activity?.id).toBe('errand-1');

    // Advance and save at 120_000 ms (elapsed 120_000 ms completes errand)
    const adv = await store2.advanceAndSave(120_000, 120_000);
    expect(adv.changed).toBe(true);
    // Settles to 30 + 6 = 36 coins and 2 baker XP
    expect(adv.state.coins).toBe(30 + ERRAND_DEF.coinReward);
    expect(adv.state.resident.skills.baker).toBe(ERRAND_DEF.xpReward);

    // Survives a third store load
    const store3 = createPorchlightStore(backend);
    const load3 = await store3.load(120_000);
    expect(load3.state.coins).toBe(36);
    expect(load3.state.resident.skills.baker).toBe(2);
    expect(load3.state.activity).toBeNull();
  });

  it('2. Previous good revision retention & restorePrevious()', async () => {
    const backend = createMemoryBackend();
    const store = createPorchlightStore(backend);

    await store.load(0);
    // rev 0 -> rev 1 (start errand)
    await store.commit({
      type: 'start_errand',
      actionId: 'act-1',
      expectedRevision: 0,
      now: 0,
    });
    // advance and settle to finish errand (rev 1 -> rev 2)
    await store.advanceAndSave(120_000, 120_000);
    // commit another action to get rev 2 -> rev 3
    await store.commit({
      type: 'start_errand',
      actionId: 'act-2',
      expectedRevision: store.getState().header.revision,
      now: 120_000,
    });

    const raw = backend.peekRaw();
    expect(raw.latest).toBeDefined();
    expect(raw.previous).toBeDefined();
    const latestState = raw.latest as any;
    const prevPressed = raw.previous as any;
    expect(latestState.header.revision).toBe(2);
    expect(prevPressed.header.revision).toBe(1);

    const restoreRes = await store.restorePrevious();
    expect(restoreRes.ok).toBe(true);
    if (restoreRes.ok) {
      expect(restoreRes.state.header.revision).toBe(1);
    }
    expect(store.getState().header.revision).toBe(1);
  });

  it('3. Corrupt latest snapshot falls back to previous', async () => {
    const backend = createMemoryBackend();
    const store = createPorchlightStore(backend);

    await store.load(0);
    await store.commit({
      type: 'start_errand',
      actionId: 'act-1',
      expectedRevision: 0,
      now: 0,
    });
    // advance and settle to establish rev 1 in previous and rev 2 in latest
    await store.advanceAndSave(120_000, 120_000);

    // Corrupt latest snapshot with invalid object structure so validateState returns 'corrupt'
    backend.corruptRaw('latest', { header: 'not-an-object' });

    const loaded = await store.load(200_000);
    expect(loaded.status.mode).toBe('recovered_previous');
    expect(loaded.state.header.revision).toBe(1);
  });

  it('4. Unknown future schema protection', async () => {
    const backend = createMemoryBackend();
    backend.corruptRaw('latest', { header: { schemaVersion: 99, saveId: 'test', revision: 1 } });

    const store = createPorchlightStore(backend);
    const loaded = await store.load(0);

    expect(loaded.status.mode).toBe('recovery_future_schema');
    expect(loaded.status.storageLabel).toBe(STORAGE_LABEL_TEMP);

    // Committing refuses to overwrite raw disk data
    await store.commit({
      type: 'start_errand',
      actionId: 'act-future',
      expectedRevision: 0,
      now: 0,
    });
    const raw = backend.peekRaw();
    expect((raw.latest as any).header.schemaVersion).toBe(99);
  });

  it('5. Simulated failed write (QuotaExceededError)', async () => {
    const backend = createMemoryBackend();
    const store = createPorchlightStore(backend);

    await store.load(0);
    // Establish a good state on disk
    await store.commit({
      type: 'start_errand',
      actionId: 'act-1',
      expectedRevision: 0,
      now: 0,
    });

    const rawBefore = backend.peekRaw();

    // Fail next write
    backend.failNextWrite(new Error('QuotaExceededError'));

    const commitRes = await store.commit({
      type: 'settle',
      actionId: 'act-1',
      expectedRevision: 1,
      now: 120_000,
    });

    expect(commitRes.persisted).toBe(false);
    expect(commitRes.status.mode).toBe('temporary_play');
    expect(commitRes.status.storageLabel).toBe(STORAGE_LABEL_TEMP);

    // On-disk last good home untouched
    const rawAfter = backend.peekRaw();
    expect(rawAfter.latest).toEqual(rawBefore.latest);

    // Keeps working in-memory state exportable via exportJson()
    const exported = store.exportJson(120_000);
    expect(typeof exported).toBe('string');
    const preview = store.previewImport(exported);
    expect(preview.ok).toBe(true);
  });

  it('6. JSON export, preview & safe rejection', async () => {
    const store = createPorchlightStore(createMemoryBackend());
    await store.load(0);

    const json = store.exportJson(1000);
    const preview = store.previewImport(json);
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.preview.coins).toBe(30);
      expect(preview.preview.revision).toBe(0);
      expect(preview.preview.hasActiveActivity).toBe(false);
    }

    // Oversized payload rejection (> MAX_EXPORT_BYTES)
    const giantJson = JSON.stringify({
      format: 'porchlight.save.v1',
      exportedAt: 0,
      schemaVersion: 1,
      state: { padding: 'x'.repeat(300 * 1024) },
    });
    const giantPreview = store.previewImport(giantJson);
    expect(giantPreview.ok).toBe(false);
    if (!giantPreview.ok) {
      expect(giantPreview.status).toBe('too_large');
    }

    // Invalid JSON
    const badJsonPreview = store.previewImport('{ invalid json');
    expect(badJsonPreview.ok).toBe(false);
    if (!badJsonPreview.ok) {
      expect(badJsonPreview.status).toBe('invalid_json');
    }

    // Valid importJson backs up old latest to previous and loads cleanly
    const importRes = await store.importJson(json);
    expect(importRes.ok).toBe(true);
  });

  it('7. createIndexedDBBackend mock IDBFactory check', async () => {
    const objectStores = new Map<string, Map<string, unknown>>();

    const mockIdbFactory: IDBFactory = {
      open(name: string, version?: number) {
        const req: any = {};
        const db: any = {
          objectStoreNames: {
            contains(storeName: string) {
              return objectStores.has(storeName);
            },
          },
          createObjectStore(storeName: string) {
            const map = new Map<string, unknown>();
            objectStores.set(storeName, map);
            return {
              put(val: unknown, key: string) {
                map.set(key, val);
                const pReq: any = {};
                setTimeout(() => pReq.onsuccess?.(), 0);
                return pReq;
              },
            };
          },
          transaction(storeNames: string | string[], mode: IDBTransactionMode = 'readonly') {
            const names = Array.isArray(storeNames) ? storeNames : [storeNames];
            const storeMap = objectStores.get(names[0]) || new Map<string, unknown>();
            let aborted = false;

            const tx: any = {
              objectStore(name: string) {
                return {
                  get(key: string) {
                    const getReq: any = { result: storeMap.get(key) };
                    setTimeout(() => getReq.onsuccess?.(), 0);
                    return getReq;
                  },
                  put(val: unknown, key: string) {
                    if (!aborted) storeMap.set(key, val);
                    const putReq: any = {};
                    setTimeout(() => putReq.onsuccess?.(), 0);
                    return putReq;
                  },
                  delete(key: string) {
                    if (!aborted) storeMap.delete(key);
                    const delReq: any = {};
                    setTimeout(() => delReq.onsuccess?.(), 0);
                    return delReq;
                  },
                };
              },
              abort() {
                aborted = true;
                setTimeout(() => tx.onabort?.(), 0);
              },
            };

            setTimeout(() => {
              if (!aborted) tx.oncomplete?.();
            }, 20);

            return tx;
          },
          close() {},
        };

        req.result = db;
        setTimeout(() => {
          if (version === 1 && !objectStores.has('snapshots')) {
            db.createObjectStore('snapshots');
          }
          req.onsuccess?.();
        }, 10);

        return req;
      },
      deleteDatabase(name: string) {
        objectStores.clear();
        const req: any = {};
        setTimeout(() => req.onsuccess?.(), 5);
        return req;
      },
    } as unknown as IDBFactory;

    const backend = createIndexedDBBackend(mockIdbFactory, 'test-db');
    const bundle = await backend.readBundle();
    expect(bundle.latest).toBeUndefined();

    const testState = createInitialState({ saveId: 'idb-test', now: 0 });
    const writeResult = await backend.writeTransaction((b) => ({
      next: { previous: b.latest, latest: testState },
      result: 'saved-ok',
    }));

    expect(writeResult).toBe('saved-ok');
    const bundleAfter = await backend.readBundle();
    expect(bundleAfter.latest).toEqual(testState);
  });
});
