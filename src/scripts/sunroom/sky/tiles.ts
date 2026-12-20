/**
 * LRU byte-budgeted progressive tile cache for the Breckenridge Sky Window.
 *
 * Budget tiers (from technical decisions D3):
 * - low (constrained/mobile): 32 MiB decoded GPU/RGBA estimate
 * - medium (standard desktop): 80 MiB
 * - high (4K / high-detail): 128 MiB
 *
 * Supports:
 * - Generation-ID cancellation when switching views (`town` <-> `bridge-study`)
 * - Exponential retry backoff on transient tile errors
 * - Always-resident overview fallback (never shows blank tile gaps!)
 * - Clean disposal callback to release WebGL textures / ImageBitmaps
 */

import type { ResolvedQuality } from './scheduler';

export interface TileDescriptor {
  readonly key: string;
  readonly url: string;
  readonly maskUrl?: string;
  readonly sectorIndex: number;
  readonly azMinDeg: number;
  readonly azSpanDeg: number;
  readonly pxWidth: number;
  readonly pxHeight: number;
  readonly isOverview?: boolean;
}

export interface LoadedTilePayload<T = HTMLImageElement> {
  readonly albedo: T;
  readonly mask?: T | null;
  readonly byteSize: number;
}

export interface TileCacheEntry<T> {
  readonly desc: TileDescriptor;
  readonly payload: LoadedTilePayload<T>;
  readonly loadedAtMs: number;
  lastUsedMs: number;
}

export function tileBudgetBytesForQuality(quality: ResolvedQuality): number {
  if (quality === 'low') return 32 * 1024 * 1024;
  if (quality === 'medium') return 80 * 1024 * 1024;
  return 128 * 1024 * 1024;
}

export class SkyTileCache<T = HTMLImageElement> {
  private readonly entries = new Map<string, TileCacheEntry<T>>();
  private readonly inflight = new Map<string, Promise<TileCacheEntry<T> | null>>();
  private readonly failures = new Map<string, { count: number; nextRetryMs: number }>();
  private readonly loader: (desc: TileDescriptor, signal: AbortSignal) => Promise<LoadedTilePayload<T>>;
  private readonly onEvict?: (entry: TileCacheEntry<T>) => void;

  private budgetBytes: number;
  private residentBytes = 0;
  private generation = 0;
  private abortController = new AbortController();

  constructor(opts: {
    budgetBytes: number;
    loader: (desc: TileDescriptor, signal: AbortSignal) => Promise<LoadedTilePayload<T>>;
    onEvict?: (entry: TileCacheEntry<T>) => void;
  }) {
    this.budgetBytes = opts.budgetBytes;
    this.loader = opts.loader;
    this.onEvict = opts.onEvict;
  }

  setBudgetBytes(budgetBytes: number): void {
    this.budgetBytes = budgetBytes;
    this.evictIfNeeded();
  }

  get(key: string): TileCacheEntry<T> | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    entry.lastUsedMs = performance.now();
    // Refresh Map insertion order for O(1) LRU
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry;
  }

  request(desc: TileDescriptor): Promise<TileCacheEntry<T> | null> {
    const cached = this.get(desc.key);
    if (cached) return Promise.resolve(cached);

    const existing = this.inflight.get(desc.key);
    if (existing) return existing;

    const fail = this.failures.get(desc.key);
    const now = performance.now();
    if (fail && now < fail.nextRetryMs) {
      return Promise.resolve(null);
    }

    const gen = this.generation;
    const signal = this.abortController.signal;

    const promise = this.loader(desc, signal)
      .then((payload) => {
        this.inflight.delete(desc.key);
        if (gen !== this.generation || signal.aborted) {
          this.onEvict?.({ desc, payload, loadedAtMs: now, lastUsedMs: now });
          return null;
        }
        this.failures.delete(desc.key);
        const entry: TileCacheEntry<T> = {
          desc,
          payload,
          loadedAtMs: performance.now(),
          lastUsedMs: performance.now(),
        };
        this.entries.set(desc.key, entry);
        this.residentBytes += payload.byteSize;
        this.evictIfNeeded();
        return entry;
      })
      .catch(() => {
        this.inflight.delete(desc.key);
        if (gen !== this.generation || signal.aborted) return null;
        const prev = this.failures.get(desc.key)?.count ?? 0;
        const count = prev + 1;
        const backoffMs = Math.min(30_000, 800 * Math.pow(2, count - 1));
        this.failures.set(desc.key, { count, nextRetryMs: performance.now() + backoffMs });
        return null;
      });

    this.inflight.set(desc.key, promise);
    return promise;
  }

  /** Cancel all in-flight loads and clear non-overview entries (e.g., on view switch or unmount). */
  reset(clearOverview = false): void {
    this.generation += 1;
    this.abortController.abort();
    this.abortController = new AbortController();
    this.inflight.clear();
    this.failures.clear();
    for (const [key, entry] of Array.from(this.entries.entries())) {
      if (!clearOverview && entry.desc.isOverview) continue;
      this.entries.delete(key);
      this.residentBytes -= entry.payload.byteSize;
      this.onEvict?.(entry);
    }
    this.residentBytes = Math.max(0, this.residentBytes);
  }

  getStats(): { count: number; residentBytes: number; budgetBytes: number; inflight: number } {
    return {
      count: this.entries.size,
      residentBytes: this.residentBytes,
      budgetBytes: this.budgetBytes,
      inflight: this.inflight.size,
    };
  }

  dispose(): void {
    this.reset(true);
  }

  private evictIfNeeded(): void {
    if (this.residentBytes <= this.budgetBytes) return;
    for (const [key, entry] of Array.from(this.entries.entries())) {
      if (this.residentBytes <= this.budgetBytes) break;
      if (entry.desc.isOverview) continue;
      this.entries.delete(key);
      this.residentBytes = Math.max(0, this.residentBytes - entry.payload.byteSize);
      this.onEvict?.(entry);
    }
  }
}
