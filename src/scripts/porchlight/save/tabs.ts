import { advance, apply, createInitialState } from '../sim/engine';
import type {
  Clock,
  Command,
  PorchlightState,
  PresentationEvent,
} from '../sim/types';
import type { ChannelAdapter, LockHandle, LocksAdapter } from './bus';
import type { KeptHome, OwnerLease, SnapshotBundle, StorageBackend } from './idb';
import { STORAGE_LABEL_BROWSER, STORAGE_LABEL_TEMP, type SaveStatus } from './store';
import { validateState } from './validate';

export const LOCK_NAME = 'tomfoolery-porchlight-writer';
export const LEASE_TTL_MS = 15_000;

export type TabRole = 'writer' | 'mirror' | 'stale_readonly';

export function isQuietMode(search: string): boolean {
  if (!search) return false;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const val = params.get('quiet');
  return val === '1' || val === 'true';
}

export interface TabCoordinatorOptions {
  backend: StorageBackend;
  clock: Clock;
  viewId: string;
  saveId?: string;
  seed?: number;
  name?: string;
  locks?: LocksAdapter | null;
  channel?: ChannelAdapter | null;
  quiet?: boolean;
  visible?: boolean;
  leaseTtlMs?: number;
  onSoundCue?: (event: PresentationEvent) => void;
  onStateChange?: (state: PorchlightState, role: TabRole) => void;
  onBlobDeleted?: (sourceId: string) => void;
}

export interface TabCommitResult {
  ok: boolean;
  reason?: string;
  detail?: string;
  state: PorchlightState;
  persisted: boolean;
  events: PresentationEvent[];
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type TabCommand = DistributiveOmit<Command, 'expectedRevision'> & { expectedRevision?: number };

export interface KeptSummary {
  at: number;
  /** Null when the kept copy is damaged. It can still be downloaded. */
  name: string | null;
  raw: unknown;
}

function summarize(kept: KeptHome | undefined): KeptSummary | null {
  if (!kept) return null;
  const check = validateState(kept.state);
  return { at: kept.at, name: check.status === 'ok' ? check.state.resident.name : null, raw: kept.state };
}

/** Sets both damaged copies aside once, before a fresh home is written over them. */
function rescueDamaged(bundle: SnapshotBundle, now: number): Pick<SnapshotBundle, 'kept'> {
  if (bundle.kept) return { kept: bundle.kept };
  const bad = (raw: unknown) => raw !== undefined && validateState(raw).status !== 'ok';
  return bad(bundle.latest) && (bundle.previous === undefined || bad(bundle.previous))
    ? { kept: { at: now, state: bundle.latest } }
    : {};
}

export interface TabCoordinator {
  start(): Promise<{ state: PorchlightState; role: TabRole; status: SaveStatus }>;
  getRole(): TabRole;
  getState(): PorchlightState;
  getStatus(): SaveStatus;
  isQuiet(): boolean;
  canPlaySound(): boolean;
  getVisibleTimeCountedMs(): number;
  setVisible(visible: boolean): Promise<void>;
  onFocus(): Promise<void>;
  requestControl(): Promise<boolean>;
  refreshFromStorage(): Promise<PorchlightState>;
  commit(command: TabCommand): Promise<TabCommitResult>;
  importState(nextState: PorchlightState): Promise<{ ok: boolean; reason?: string; state: PorchlightState }>;
  /** The home set aside by an import, or one that could not be read. */
  getKept(): KeptSummary | null;
  /** Swaps the kept home with the current one, so this can be undone the same way. */
  restoreKept(): Promise<{ ok: boolean; reason?: string; state: PorchlightState }>;
  purgeDesignFromPrevious(designId: string, sourceId?: string | null): Promise<void>;
  tickVisible(visibleMs: number): Promise<{ state: PorchlightState; changed: boolean }>;
  close(): Promise<void>;
}

const SOUND_EVENT_TYPES = new Set<PresentationEvent['type']>([
  'activity_started',
  'activity_completed',
  'meal_eaten',
  'played_together',
]);

/**
 * Coordinates single-writer ownership across browser tabs/windows using Web Locks
 * when available and a transactional time-limited lease fallback otherwise.
 * Mirrors committed revisions over BroadcastChannel (or storage reread on focus).
 */
export function createTabCoordinator(options: TabCoordinatorOptions): TabCoordinator {
  const {
    backend,
    clock,
    viewId,
    locks = null,
    channel = null,
    quiet = false,
    leaseTtlMs = LEASE_TTL_MS,
    onSoundCue,
    onStateChange,
    onBlobDeleted,
  } = options;

  let kept: KeptSummary | null = null;
  let role: TabRole = 'mirror';
  let visible = options.visible ?? true;
  let visibleTimeCountedMs = 0;
  let lockHandle: LockHandle | null = null;
  let unsubscribe: (() => void) | null = null;
  let closing = false;
  let closed = false;

  let state: PorchlightState = createInitialState({
    saveId: options.saveId,
    seed: options.seed,
    name: options.name,
    now: clock.now(),
  });
  let status: SaveStatus = {
    mode: 'persisted',
    storageLabel: STORAGE_LABEL_BROWSER,
    notice: null,
    persistedRevision: null,
  };

  // The visible clock and the player both write. Each write reads its base
  // revision only after the one before it settles, so a tick that lands during
  // a click can never make this tab look stale to itself.
  let tail: Promise<unknown> = Promise.resolve();
  function inTurn<T>(write: () => Promise<T>): Promise<T> {
    const next = tail.then(write);
    tail = next.catch(() => undefined);
    return next;
  }

  function notify() {
    onStateChange?.(state, role);
  }

  function canPlaySound(): boolean {
    return role === 'writer' && !quiet && state.settings.soundEnabled;
  }

  function emitSounds(events: readonly PresentationEvent[]) {
    if (!onSoundCue || !canPlaySound()) return;
    for (const ev of events) {
      if (SOUND_EVENT_TYPES.has(ev.type)) {
        onSoundCue(ev);
      }
    }
  }

  function makeLease(now: number): OwnerLease {
    return { ownerId: viewId, claimedAt: now, expiresAt: now + leaseTtlMs };
  }

  function leaseHeldByOther(owner: OwnerLease | null | undefined, now: number): boolean {
    return Boolean(owner && owner.ownerId !== viewId && owner.expiresAt > now);
  }

  async function tryClaimOwnership(): Promise<boolean> {
    if (closed || !visible) return false;
    if (status.mode === 'recovery_future_schema') return false;

    if (locks) {
      if (lockHandle) {
        role = 'writer';
        return true;
      }
      const acquired = await locks.tryAcquire(LOCK_NAME);
      if (acquired) {
        lockHandle = acquired;
        role = 'writer';
        return true;
      }
      role = 'mirror';
      return false;
    }

    // No-lock fallback: claim a transactional time-limited lease inside IndexedDB.
    try {
      const now = clock.now();
      const claimed = await backend.writeTransaction<boolean>((bundle) => {
        if (leaseHeldByOther(bundle.owner, now)) {
          return { next: bundle, result: false };
        }
        return {
          next: { ...bundle, owner: makeLease(now) },
          result: true,
        };
      });
      role = claimed ? 'writer' : 'mirror';
      return claimed;
    } catch {
      role = 'mirror';
      status = {
        mode: 'temporary_play',
        storageLabel: STORAGE_LABEL_TEMP,
        notice: 'Storage unavailable for ownership lease. Temporary visit.',
        persistedRevision: status.persistedRevision,
      };
      return false;
    }
  }

  async function releaseOwnership(): Promise<void> {
    const wasWriter = role === 'writer';
    role = 'mirror';
    if (lockHandle) {
      const h = lockHandle;
      lockHandle = null;
      h.release();
    } else if (wasWriter) {
      try {
        await backend.writeTransaction<void>((bundle) => {
          if (bundle.owner?.ownerId === viewId) {
            return { next: { ...bundle, owner: null }, result: undefined };
          }
          return { next: bundle, result: undefined };
        });
      } catch {
        // Best-effort lease release on hide/close.
      }
    }
    if (wasWriter) {
      channel?.postMessage({ type: 'owner_released', senderId: viewId });
    }
  }

  async function refreshFromStorage(): Promise<PorchlightState> {
    try {
      const bundle = await backend.readBundle();
      kept = summarize(bundle.kept);
      if (bundle.latest !== undefined) {
        let unreadable = false;
        const check = validateState(bundle.latest);
        if (check.status === 'future_schema') {
          status = {
            mode: 'recovery_future_schema',
            storageLabel: STORAGE_LABEL_TEMP,
            notice: check.reason,
            persistedRevision: null,
            futureSchemaVersion: check.schemaVersion,
          };
          role = 'stale_readonly';
          notify();
          return state;
        }
        if (check.status === 'ok') {
          state = check.state;
          status = {
            mode: 'persisted',
            storageLabel: STORAGE_LABEL_BROWSER,
            notice: null,
            persistedRevision: check.state.header.revision,
          };
        } else if (bundle.previous !== undefined) {
          const prevCheck = validateState(bundle.previous);
          if (prevCheck.status === 'ok') {
            state = prevCheck.state;
            status = {
              mode: 'recovered_previous',
              storageLabel: STORAGE_LABEL_BROWSER,
              notice: `Recovered previous save: ${check.reason}`,
              persistedRevision: prevCheck.state.header.revision,
            };
          } else unreadable = true;
        } else unreadable = true;
        if (unreadable) {
          status = {
            mode: 'persisted',
            storageLabel: STORAGE_LABEL_BROWSER,
            notice: 'The home saved here could not be read. A copy is set aside under Home, and you can start fresh or import a backup.',
            persistedRevision: null,
          };
          kept ??= { at: clock.now(), name: null, raw: bundle.latest };
        }
      }
      if (role === 'stale_readonly') {
        role = 'mirror';
      }
      notify();
      return state;
    } catch {
      status = {
        mode: 'temporary_play',
        storageLabel: STORAGE_LABEL_TEMP,
        notice: 'Storage read failed. Temporary visit. Export before closing.',
        persistedRevision: status.persistedRevision,
      };
      notify();
      return state;
    }
  }

  async function start() {
    await refreshFromStorage();
    if (channel) {
      unsubscribe = channel.subscribe((msg) => {
        if (closed || msg.senderId === viewId) return;
        if (msg.type === 'committed') {
          if (msg.revision >= state.header.revision) {
            state = msg.state;
            status = {
              mode: 'persisted',
              storageLabel: STORAGE_LABEL_BROWSER,
              notice: null,
              persistedRevision: msg.revision,
            };
            notify();
          }
        } else if (msg.type === 'request_control' && !visible && role === 'writer') {
          void inTurn(releaseOwnership);
        } else if (msg.type === 'owner_released' && visible && role === 'mirror') {
          void tryClaimOwnership().then(() => notify());
        } else if (msg.type === 'blob_deleted') {
          onBlobDeleted?.(msg.sourceId);
        }
      });
    }
    if (visible) {
      await tryClaimOwnership();
    }
    notify();
    return { state, role, status };
  }

  async function setVisible(nextVisible: boolean): Promise<void> {
    if (visible === nextVisible || closed) return;
    visible = nextVisible;
    // Hand over after any write already in line, such as a look saved on the way out.
    await inTurn(async () => {
      if (!nextVisible) {
        if (role === 'writer') await releaseOwnership();
      } else {
        await refreshFromStorage();
        await tryClaimOwnership();
      }
    });
    notify();
  }

  async function requestControl(): Promise<boolean> {
    if (closed) return false;
    await refreshFromStorage();
    if (role === 'writer') return true;
    channel?.postMessage({ type: 'request_control', senderId: viewId });
    const ok = await tryClaimOwnership();
    notify();
    return ok;
  }

  async function onFocus(): Promise<void> {
    if (closed) return;
    await refreshFromStorage();
    if (visible && role !== 'writer') {
      await tryClaimOwnership();
    }
    notify();
  }

  async function commitNow(command: TabCommand): Promise<TabCommitResult> {
    if (closed) return { ok: false, reason: 'closed', state, persisted: false, events: [] };
    if (role === 'stale_readonly') {
      return { ok: false, reason: 'stale_readonly', state, persisted: false, events: [] };
    }
    if (role !== 'writer') {
      return { ok: false, reason: 'readonly_mirror', state, persisted: false, events: [] };
    }
    if (status.mode === 'recovery_future_schema') {
      return { ok: false, reason: 'future_schema', state, persisted: false, events: [] };
    }

    const now = command.now;
    const expectedRev = command.expectedRevision ?? state.header.revision;
    const fullCommand: Command = { ...command, expectedRevision: expectedRev } as Command;

    try {
      type Outcome =
        | { kind: 'stale_owner' }
        | { kind: 'future_schema'; version: number; reason: string }
        | { kind: 'rejected'; reason: string; detail?: string }
        | { kind: 'committed'; nextState: PorchlightState; events: PresentationEvent[] };

      const outcome = await backend.writeTransaction<Outcome>((bundle) => {
        // Verify lease ownership transactionally when Web Locks is unavailable.
        // Reject only if ownership was released or claimed by a different tab.
        if (!locks && (!bundle.owner || bundle.owner.ownerId !== viewId)) {
          return { next: bundle, result: { kind: 'stale_owner' } };
        }
        const latestCheck = bundle.latest !== undefined ? validateState(bundle.latest) : null;
        if (latestCheck && latestCheck.status === 'future_schema') {
          return {
            next: bundle,
            result: { kind: 'future_schema', version: latestCheck.schemaVersion, reason: latestCheck.reason },
          };
        }
        const diskBase = latestCheck && latestCheck.status === 'ok' ? latestCheck.state : state;
        const applied = apply(diskBase, fullCommand);
        if (!applied.ok) {
          return {
            next: bundle,
            result: { kind: 'rejected', reason: applied.reason, detail: applied.detail },
          };
        }
        return {
          next: {
            ...rescueDamaged(bundle, now),
            previous: latestCheck && latestCheck.status === 'ok' ? latestCheck.state : bundle.previous,
            latest: applied.state,
            owner: locks ? bundle.owner : makeLease(now),
          },
          result: { kind: 'committed', nextState: applied.state, events: applied.events },
        };
      });

      if (outcome.kind === 'stale_owner') {
        role = 'stale_readonly';
        notify();
        return { ok: false, reason: 'stale_owner', state, persisted: false, events: [] };
      }
      if (outcome.kind === 'future_schema') {
        role = 'stale_readonly';
        status = {
          mode: 'recovery_future_schema',
          storageLabel: STORAGE_LABEL_TEMP,
          notice: outcome.reason,
          persistedRevision: status.persistedRevision,
          futureSchemaVersion: outcome.version,
        };
        notify();
        return { ok: false, reason: 'future_schema', state, persisted: false, events: [] };
      }
      if (outcome.kind === 'rejected') {
        if (outcome.reason === 'stale_revision') {
          role = 'stale_readonly';
          notify();
        }
        return {
          ok: false,
          reason: outcome.reason,
          ...(outcome.detail !== undefined ? { detail: outcome.detail } : {}),
          state,
          persisted: false,
          events: [],
        };
      }

      state = outcome.nextState;
      status = {
        mode: 'persisted',
        storageLabel: STORAGE_LABEL_BROWSER,
        notice: null,
        persistedRevision: state.header.revision,
      };
      channel?.postMessage({
        type: 'committed',
        senderId: viewId,
        revision: state.header.revision,
        state,
      });
      emitSounds(outcome.events);
      notify();
      return { ok: true, state, persisted: true, events: outcome.events };
    } catch (err) {
      status = {
        mode: 'temporary_play',
        storageLabel: STORAGE_LABEL_TEMP,
        notice: `Save failed (${err instanceof Error ? err.message : 'write error'}). Temporary visit.`,
        persistedRevision: status.persistedRevision,
      };
      notify();
      return { ok: false, reason: 'write_failed', state, persisted: false, events: [] };
    }
  }

  async function tickNow(visibleMs: number): Promise<{ state: PorchlightState; changed: boolean }> {
    // A reload can start before the old page lets go, and a crashed tab never
    // announces its exit. Ask again instead of waiting for the next focus.
    if (!closed && visible && role === 'mirror' && await tryClaimOwnership()) {
      return { state: await refreshFromStorage(), changed: true };
    }
    if (closed || role !== 'writer' || !visible || visibleMs <= 0) {
      return { state, changed: false };
    }
    const now = clock.now();
    try {
      type Outcome =
        | { kind: 'stale_owner' }
        | { kind: 'noop'; state: PorchlightState }
        | { kind: 'committed'; state: PorchlightState; events: PresentationEvent[] };

      const outcome = await backend.writeTransaction<Outcome>((bundle) => {
        if (!locks && (!bundle.owner || bundle.owner.ownerId !== viewId)) {
          return { next: bundle, result: { kind: 'stale_owner' } };
        }
        const latestCheck = bundle.latest !== undefined ? validateState(bundle.latest) : null;
        if (latestCheck && latestCheck.status === 'future_schema') {
          return { next: bundle, result: { kind: 'stale_owner' } };
        }
        const diskBase = latestCheck && latestCheck.status === 'ok' ? latestCheck.state : state;
        const adv = advance(diskBase, now, visibleMs);
        if (!adv.changed) {
          return {
            next: locks ? bundle : { ...bundle, owner: makeLease(now) },
            result: { kind: 'noop', state: diskBase },
          };
        }
        const nextState: PorchlightState = {
          ...adv.state,
          header: {
            ...adv.state.header,
            revision: diskBase.header.revision + 1,
          },
        };
        return {
          next: {
            ...rescueDamaged(bundle, now),
            previous: latestCheck && latestCheck.status === 'ok' ? latestCheck.state : bundle.previous,
            latest: nextState,
            owner: locks ? bundle.owner : makeLease(now),
          },
          result: { kind: 'committed', state: nextState, events: adv.events },
        };
      });

      if (outcome.kind === 'stale_owner') {
        role = 'stale_readonly';
        notify();
        return { state, changed: false };
      }
      visibleTimeCountedMs += visibleMs;
      state = outcome.state;
      if (outcome.kind === 'committed') {
        status = {
          mode: 'persisted',
          storageLabel: STORAGE_LABEL_BROWSER,
          notice: null,
          persistedRevision: state.header.revision,
        };
        channel?.postMessage({
          type: 'committed',
          senderId: viewId,
          revision: state.header.revision,
          state,
        });
        emitSounds(outcome.events);
        notify();
        return { state, changed: true };
      }
      return { state, changed: false };
    } catch {
      return { state, changed: false };
    }
  }

  async function importNow(
    chosen: PorchlightState | 'kept',
  ): Promise<{ ok: boolean; reason?: string; state: PorchlightState }> {
    if (closed) return { ok: false, reason: 'closed', state };
    if (status.mode === 'recovery_future_schema') {
      return { ok: false, reason: 'future_schema', state };
    }
    if (role !== 'writer') {
      return { ok: false, reason: 'readonly_mirror', state };
    }
    const now = clock.now();
    try {
      type Outcome = { ok: false; reason: string } | { ok: true; next: PorchlightState; kept?: KeptHome };
      const outcome = await backend.writeTransaction<Outcome>((bundle) => {
        if (!locks && (!bundle.owner || bundle.owner.ownerId !== viewId)) {
          return { next: bundle, result: { ok: false, reason: 'stale_owner' } };
        }
        const latestCheck = bundle.latest !== undefined ? validateState(bundle.latest) : null;
        if (latestCheck && latestCheck.status === 'future_schema') {
          return { next: bundle, result: { ok: false, reason: 'future_schema' } };
        }
        const current = latestCheck && latestCheck.status === 'ok' ? latestCheck.state : null;
        let incoming: PorchlightState;
        if (chosen === 'kept') {
          const check = bundle.kept ? validateState(bundle.kept.state) : null;
          if (check?.status !== 'ok') return { next: bundle, result: { ok: false, reason: 'nothing_kept' } };
          incoming = check.state;
        } else incoming = chosen;
        // Later than either home, so every open tab accepts it.
        const revision = Math.max(incoming.header.revision, (current?.header.revision ?? -1) + 1);
        const next = { ...incoming, header: { ...incoming.header, revision } };
        const setAside = current?.home.movedIn ? { kept: { at: now, state: current } } : rescueDamaged(bundle, now);
        return {
          next: {
            ...(bundle.kept ? { kept: bundle.kept } : {}),
            ...setAside,
            previous: current ?? bundle.previous,
            latest: next,
            owner: locks ? bundle.owner : makeLease(now),
          },
          result: { ok: true, next, kept: setAside.kept ?? bundle.kept },
        };
      });
      if (!outcome.ok) return { ok: false, reason: outcome.reason, state };
      state = outcome.next;
      kept = summarize(outcome.kept);
      status = {
        mode: 'persisted',
        storageLabel: STORAGE_LABEL_BROWSER,
        notice: null,
        persistedRevision: state.header.revision,
      };
      channel?.postMessage({
        type: 'committed',
        senderId: viewId,
        revision: state.header.revision,
        state,
      });
      notify();
      return { ok: true, state };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : 'write_failed',
        state,
      };
    }
  }

  /**
   * Removes a deleted design (and any placements referencing it) from the stored
   * `previous` backup snapshot and notifies peer tabs so deleted personal art
   * cannot resurrect on recovery or reload.
   */
  async function purgeDesignFromPrevious(designId: string, sourceId?: string | null): Promise<void> {
    if (closed) return;
    try {
      const without = (raw: unknown): unknown => {
        const check = raw === undefined ? null : validateState(raw);
        if (check?.status !== 'ok') return raw;
        const { drawer } = check.state.home;
        const designs = drawer.designs.filter(
          (d) => d.id !== designId && !(sourceId && d.sourceKind === 'personal_image' && d.sourceId === sourceId),
        );
        const keepIds = new Set(designs.map((d) => d.id));
        const placements = drawer.placements.filter((p) => keepIds.has(p.designId));
        if (designs.length === drawer.designs.length && placements.length === drawer.placements.length) return raw;
        return { ...check.state, home: { ...check.state.home, drawer: { ...drawer, designs, placements } } };
      };
      await backend.writeTransaction<void>((bundle) => ({
        next: {
          ...bundle,
          previous: without(bundle.previous),
          ...(bundle.kept ? { kept: { ...bundle.kept, state: without(bundle.kept.state) } } : {}),
        },
        result: undefined,
      }));
    } catch {
      // Best-effort purge; primary snapshot already dropped the design atomically.
    }
    if (sourceId) {
      channel?.postMessage({ type: 'blob_deleted', senderId: viewId, sourceId });
      onBlobDeleted?.(sourceId);
    }
  }

  async function close(): Promise<void> {
    if (closing) return;
    closing = true;
    await tail;
    closed = true;
    unsubscribe?.();
    unsubscribe = null;
    await releaseOwnership();
    channel?.close();
  }

  return {
    start,
    getRole: () => role,
    getState: () => state,
    getStatus: () => status,
    isQuiet: () => quiet,
    canPlaySound,
    getVisibleTimeCountedMs: () => visibleTimeCountedMs,
    setVisible,
    onFocus,
    requestControl,
    refreshFromStorage,
    commit: (command) => closing
      ? Promise.resolve({ ok: false, reason: 'closed', state, persisted: false, events: [] })
      : inTurn(() => commitNow(command)),
    importState: (nextState) => inTurn(() => importNow(nextState)),
    getKept: () => kept,
    restoreKept: () => inTurn(() => importNow('kept')),
    purgeDesignFromPrevious,
    tickVisible: (visibleMs) => inTurn(() => tickNow(visibleMs)),
    close,
  };
}
