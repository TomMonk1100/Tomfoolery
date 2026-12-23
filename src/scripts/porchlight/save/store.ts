import { advance, apply, createInitialState } from '../sim/engine';
import type { ApplyResult, Command, PorchlightState } from '../sim/types';
import { parseSaveExport, serializeSave, type ParseExportResult } from './export';
import type { StorageBackend } from './idb';
import { validateState } from './validate';

export const STORAGE_LABEL_BROWSER = 'On this browser' as const;
export const STORAGE_LABEL_TEMP = 'Temporary visit. Export before closing.' as const;

export type SaveMode =
  | 'persisted'
  | 'recovered_previous'
  | 'temporary_play'
  | 'recovery_future_schema'
  | 'recovery_corrupt';

export interface SaveStatus {
  mode: SaveMode;
  storageLabel: typeof STORAGE_LABEL_BROWSER | typeof STORAGE_LABEL_TEMP;
  notice: string | null;
  persistedRevision: number | null;
  futureSchemaVersion?: number;
}

export interface CommitResult {
  applyResult: ApplyResult;
  persisted: boolean;
  status: SaveStatus;
}

export interface PorchlightStore {
  load(now?: number): Promise<{ state: PorchlightState; status: SaveStatus }>;
  getState(): PorchlightState;
  getStatus(): SaveStatus;
  commit(command: Command): Promise<CommitResult>;
  advanceAndSave(
    now: number,
    visibleElapsed?: number,
  ): Promise<{ state: PorchlightState; changed: boolean; persisted: boolean; status: SaveStatus }>;
  exportJson(now?: number): string;
  previewImport(jsonText: string): ParseExportResult;
  importJson(
    jsonText: string,
  ): Promise<
    | { ok: true; state: PorchlightState; status: SaveStatus }
    | { ok: false; status: 'too_large' | 'invalid_json' | 'future_schema' | 'corrupt'; reason: string }
  >;
  restorePrevious(): Promise<
    { ok: true; state: PorchlightState; status: SaveStatus } | { ok: false; reason: string }
  >;
  close(): void;
}

export interface StoreOptions {
  saveId?: string;
  seed?: number;
  name?: string;
}

/**
 * Coordinates validated IndexedDB snapshots, keeps one previous good revision,
 * protects unknown future schemas from accidental overwrite, and degrades cleanly
 * to disclosed temporary play on storage failure.
 */
export function createPorchlightStore(
  backend: StorageBackend,
  options: StoreOptions = {},
): PorchlightStore {
  let state: PorchlightState = createInitialState({
    saveId: options.saveId,
    seed: options.seed,
    name: options.name,
  });
  let status: SaveStatus = {
    mode: 'persisted',
    storageLabel: STORAGE_LABEL_BROWSER,
    notice: null,
    persistedRevision: null,
  };

  function makeTempStatus(notice: string, baseMode: SaveMode = 'temporary_play'): SaveStatus {
    return {
      mode: baseMode,
      storageLabel: STORAGE_LABEL_TEMP,
      notice,
      persistedRevision: status.persistedRevision,
      futureSchemaVersion: status.futureSchemaVersion,
    };
  }

  async function load(now?: number): Promise<{ state: PorchlightState; status: SaveStatus }> {
    try {
      const bundle = await backend.readBundle();

      if (bundle.latest === undefined && bundle.previous === undefined) {
        state = createInitialState({
          saveId: options.saveId,
          seed: options.seed,
          name: options.name,
          now: now ?? 0,
        });
        status = {
          mode: 'persisted',
          storageLabel: STORAGE_LABEL_BROWSER,
          notice: null,
          persistedRevision: null,
        };
        return { state, status };
      }

      const latestCheck = validateState(bundle.latest);
      if (latestCheck.status === 'future_schema') {
        state = createInitialState({
          saveId: options.saveId,
          seed: options.seed,
          name: options.name,
          now: now ?? 0,
        });
        status = {
          mode: 'recovery_future_schema',
          storageLabel: STORAGE_LABEL_TEMP,
          notice: latestCheck.reason,
          persistedRevision: null,
          futureSchemaVersion: latestCheck.schemaVersion,
        };
        return { state, status };
      }

      if (latestCheck.status === 'ok') {
        state = latestCheck.state;
        status = {
          mode: 'persisted',
          storageLabel: STORAGE_LABEL_BROWSER,
          notice: null,
          persistedRevision: latestCheck.state.header.revision,
        };
        return { state, status };
      }

      // Latest snapshot is corrupt — attempt safe recovery from the previous good revision.
      if (bundle.previous !== undefined) {
        const prevCheck = validateState(bundle.previous);
        if (prevCheck.status === 'ok') {
          state = prevCheck.state;
          status = {
            mode: 'recovered_previous',
            storageLabel: STORAGE_LABEL_BROWSER,
            notice: `Recovered previous good save (rev ${prevCheck.state.header.revision}). Latest snapshot was unreadable: ${latestCheck.reason}`,
            persistedRevision: prevCheck.state.header.revision,
          };
          return { state, status };
        }
      }

      state = createInitialState({
        saveId: options.saveId,
        seed: options.seed,
        name: options.name,
        now: now ?? 0,
      });
      status = {
        mode: 'recovery_corrupt',
        storageLabel: STORAGE_LABEL_TEMP,
        notice: `Stored home could not be read (${latestCheck.reason}). Opened a temporary visit; existing data was left untouched.`,
        persistedRevision: null,
      };
      return { state, status };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Storage unavailable';
      state = createInitialState({
        saveId: options.saveId,
        seed: options.seed,
        name: options.name,
        now: now ?? 0,
      });
      status = makeTempStatus(`Storage read failed (${msg}). Temporary visit. Export before closing.`);
      return { state, status };
    }
  }

  async function commit(command: Command): Promise<CommitResult> {
    // Never overwrite an unknown newer schema stored on disk.
    if (status.mode === 'recovery_future_schema') {
      const applyResult = apply(state, command);
      if (applyResult.ok) state = applyResult.state;
      return { applyResult, persisted: false, status };
    }

    try {
      type TxOutcome =
        | { kind: 'future_schema'; version: number; reason: string }
        | { kind: 'rejected'; applyResult: ApplyResult }
        | { kind: 'committed'; applyResult: ApplyResult };
      const outcome = await backend.writeTransaction<TxOutcome>((bundle) => {
        const latestCheck = bundle.latest !== undefined ? validateState(bundle.latest) : null;
        if (latestCheck && latestCheck.status === 'future_schema') {
          return {
            next: bundle,
            result: { kind: 'future_schema' as const, version: latestCheck.schemaVersion, reason: latestCheck.reason },
          };
        }

        const diskBase =
          latestCheck && latestCheck.status === 'ok'
            ? latestCheck.state
            : state;
        const applyResult = apply(diskBase, command);
        if (!applyResult.ok) {
          return {
            next: bundle,
            result: { kind: 'rejected' as const, applyResult },
          };
        }

        const nextPrevious =
          latestCheck && latestCheck.status === 'ok'
            ? latestCheck.state
            : bundle.previous;

        return {
          next: {
            previous: nextPrevious,
            latest: applyResult.state,
          },
          result: { kind: 'committed' as const, applyResult },
        };
      });

      if (outcome.kind === 'future_schema') {
        status = {
          mode: 'recovery_future_schema',
          storageLabel: STORAGE_LABEL_TEMP,
          notice: outcome.reason,
          persistedRevision: status.persistedRevision,
          futureSchemaVersion: outcome.version,
        };
        const applyResult = apply(state, command);
        if (applyResult.ok) state = applyResult.state;
        return { applyResult, persisted: false, status };
      }

      if (outcome.kind === 'rejected') {
        return { applyResult: outcome.applyResult, persisted: false, status };
      }

      state = outcome.applyResult.state;
      status = {
        mode: 'persisted',
        storageLabel: STORAGE_LABEL_BROWSER,
        notice: null,
        persistedRevision: state.header.revision,
      };
      return { applyResult: outcome.applyResult, persisted: true, status };
    } catch (error) {
      const applyResult = apply(state, command);
      if (applyResult.ok) state = applyResult.state;
      const msg = error instanceof Error ? error.message : 'Write failed';
      status = makeTempStatus(`Save failed (${msg}). Temporary visit. Export before closing.`);
      return { applyResult, persisted: false, status };
    }
  }

  async function advanceAndSave(now: number, visibleElapsed = 0) {
    const advanced = advance(state, now, visibleElapsed);
    if (!advanced.changed) {
      return { state, changed: false, persisted: false, status };
    }
    if (status.mode === 'recovery_future_schema') {
      state = advanced.state;
      return { state, changed: true, persisted: false, status };
    }

    try {
      type AdvOutcome =
        | { kind: 'future_schema'; version: number; reason: string }
        | { kind: 'noop'; state: PorchlightState }
        | { kind: 'saved'; state: PorchlightState };
      const outcome = await backend.writeTransaction<AdvOutcome>((bundle) => {
        const latestCheck = bundle.latest !== undefined ? validateState(bundle.latest) : null;
        if (latestCheck && latestCheck.status === 'future_schema') {
          return { next: bundle, result: { kind: 'future_schema' as const, version: latestCheck.schemaVersion, reason: latestCheck.reason } };
        }
        const diskBase = latestCheck && latestCheck.status === 'ok' ? latestCheck.state : state;
        const nextAdv = advance(diskBase, now, visibleElapsed);
        if (!nextAdv.changed) {
          return { next: bundle, result: { kind: 'noop' as const, state: diskBase } };
        }
        return {
          next: {
            previous: latestCheck && latestCheck.status === 'ok' ? latestCheck.state : bundle.previous,
            latest: nextAdv.state,
          },
          result: { kind: 'saved' as const, state: nextAdv.state },
        };
      });

      if (outcome.kind === 'future_schema') {
        state = advanced.state;
        status = {
          mode: 'recovery_future_schema',
          storageLabel: STORAGE_LABEL_TEMP,
          notice: outcome.reason,
          persistedRevision: status.persistedRevision,
          futureSchemaVersion: outcome.version,
        };
        return { state, changed: true, persisted: false, status };
      }

      state = outcome.state;
      if (outcome.kind === 'saved') {
        status = {
          mode: 'persisted',
          storageLabel: STORAGE_LABEL_BROWSER,
          notice: null,
          persistedRevision: state.header.revision,
        };
        return { state, changed: true, persisted: true, status };
      }
      return { state, changed: false, persisted: false, status };
    } catch (error) {
      state = advanced.state;
      const msg = error instanceof Error ? error.message : 'Write failed';
      status = makeTempStatus(`Save failed (${msg}). Temporary visit. Export before closing.`);
      return { state, changed: true, persisted: false, status };
    }
  }

  async function importJson(jsonText: string) {
    const parsed = parseSaveExport(jsonText);
    if (!parsed.ok) return parsed;
    if (status.mode === 'recovery_future_schema') {
      return {
        ok: false as const,
        status: 'future_schema' as const,
        reason: 'Refusing to overwrite a newer schema version saved on this browser.',
      };
    }

    try {
      type ImportOutcome =
        | { ok: false; status: 'future_schema'; reason: string }
        | { ok: true };
      const outcome = await backend.writeTransaction<ImportOutcome>((bundle) => {
        const latestCheck = bundle.latest !== undefined ? validateState(bundle.latest) : null;
        if (latestCheck && latestCheck.status === 'future_schema') {
          return {
            next: bundle,
            result: { ok: false as const, status: 'future_schema' as const, reason: latestCheck.reason },
          };
        }
        return {
          next: {
            previous: latestCheck && latestCheck.status === 'ok' ? latestCheck.state : bundle.previous,
            latest: parsed.state,
          },
          result: { ok: true as const },
        };
      });
      if (!outcome.ok) return outcome;
      state = parsed.state;
      status = {
        mode: 'persisted',
        storageLabel: STORAGE_LABEL_BROWSER,
        notice: null,
        persistedRevision: state.header.revision,
      };
      return { ok: true as const, state, status };
    } catch (error) {
      state = parsed.state;
      const msg = error instanceof Error ? error.message : 'Write failed';
      status = makeTempStatus(`Import save failed (${msg}). Temporary visit. Export before closing.`);
      return { ok: true as const, state, status };
    }
  }

  async function restorePrevious() {
    try {
      type RestoreOutcome =
        | { ok: false; reason: string }
        | { ok: true; state: PorchlightState };
      const outcome = await backend.writeTransaction<RestoreOutcome>((bundle) => {
        const prevCheck = bundle.previous !== undefined ? validateState(bundle.previous) : null;
        if (!prevCheck || prevCheck.status !== 'ok') {
          return { next: bundle, result: { ok: false as const, reason: 'No valid previous snapshot available.' } };
        }
        return {
          next: {
            previous: bundle.previous,
            latest: prevCheck.state,
          },
          result: { ok: true as const, state: prevCheck.state },
        };
      });
      if (!outcome.ok) return outcome;
      state = outcome.state;
      status = {
        mode: 'persisted',
        storageLabel: STORAGE_LABEL_BROWSER,
        notice: null,
        persistedRevision: state.header.revision,
      };
      return { ok: true as const, state, status };
    } catch (error) {
      return { ok: false as const, reason: error instanceof Error ? error.message : 'Restore failed.' };
    }
  }

  return {
    load,
    getState: () => state,
    getStatus: () => status,
    commit,
    advanceAndSave,
    exportJson: (now = state.header.lastSettledAt) => serializeSave(state, now),
    previewImport: (jsonText: string) => parseSaveExport(jsonText),
    importJson,
    restorePrevious,
    close: () => backend.close?.(),
  };
}
