/**
 * Demand-driven rAF scheduler for the Breckenridge Sky Window.
 *
 * Frame pacing policy (from technical decisions D5):
 * - Active interaction (drag, zoom, transition, time-lapse): 60 fps desktop / 30 fps low-power
 * - Settled calm visible scene: ~12 fps (ambient clouds/water/grass, minimal CPU/GPU wake)
 * - Paused / reduced-motion / static: 0 rAF frames (redraw strictly on invalidation)
 * - Document hidden / offscreen (IntersectionObserver): 0 rAF frames
 *
 * Also measures rolling 2s draw-work durations (excluding idle sleep intervals!)
 * with 10s hysteresis for adaptive quality scaling without oscillation.
 */

export type QualityTier = 'low' | 'auto' | 'high';
export type ResolvedQuality = 'low' | 'medium' | 'high';

export interface SchedulerOptions {
  /** Called to render one frame. Receives monotonic timestamp (ms) and whether it is an active-interaction frame. */
  readonly onFrame: (nowMs: number, active: boolean) => void;
  /** Optional callback whenever resolved adaptive quality changes. */
  readonly onQualityChange?: (resolved: ResolvedQuality) => void;
  /** Initial quality preference. Defaults to 'auto'. */
  readonly qualityTier?: QualityTier;
  /** Initial prefers-reduced-motion value. */
  readonly prefersReducedMotion?: boolean;
  /** Settled ambient cadence in Hz. Defaults to 12. */
  readonly settledFps?: number;
  /** Active cadence ceiling in Hz on high/medium tier. Defaults to 60. */
  readonly activeFps?: number;
}

export interface SchedulerStats {
  readonly running: boolean;
  readonly visible: boolean;
  readonly documentVisible: boolean;
  readonly paused: boolean;
  readonly framesRendered: number;
  readonly lastWorkMs: number;
  readonly p95WorkMs: number;
  readonly resolvedQuality: ResolvedQuality;
  readonly qualityTier: QualityTier;
}

interface WorkSample {
  tMs: number;
  workMs: number;
  /** The screen waited far longer for this frame than it should have. */
  stalled: boolean;
}

export class SkyFrameScheduler {
  private readonly onFrame: SchedulerOptions['onFrame'];
  private readonly onQualityChange?: SchedulerOptions['onQualityChange'];
  private readonly settledIntervalMs: number;
  private readonly activeIntervalMs: number;

  private qualityTier: QualityTier;
  private resolvedQuality: ResolvedQuality;
  private prefersReducedMotion: boolean;
  private paused = false;
  private visible = true;
  private documentVisible = true;
  private disposed = false;

  private activeUntilMs = 0;
  private rafId: number | null = null;
  private settledTimerId: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;
  private lastRenderMs = 0;
  private framesRendered = 0;

  private workSamples: WorkSample[] = [];
  private lastWorkMs = 0;
  private lastQualityShiftMs = 0;
  private lastLowCheckMs = 0;
  private lastWasActive = false;
  private slowChecks = 0;
  /** Set once the graphics chip, not our own work, turns out to be the limit. */
  private fillBound = false;

  constructor(opts: SchedulerOptions) {
    this.onFrame = opts.onFrame;
    this.onQualityChange = opts.onQualityChange;
    this.qualityTier = opts.qualityTier ?? 'auto';
    this.resolvedQuality =
      this.qualityTier === 'low' ? 'low' : this.qualityTier === 'high' ? 'high' : 'high';
    this.prefersReducedMotion = opts.prefersReducedMotion ?? false;
    this.settledIntervalMs = 1000 / Math.max(1, opts.settledFps ?? 12);
    this.activeIntervalMs = 1000 / Math.max(15, opts.activeFps ?? 60);
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.activeUntilMs = 0;
      this.cancelScheduled();
    } else {
      this.scheduleNext(performance.now());
    }
  }

  setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    if (!visible) {
      this.cancelScheduled();
    } else if (this.dirty || this.shouldRunAmbient()) {
      this.scheduleNext(performance.now());
    }
  }

  setDocumentVisible(docVisible: boolean): void {
    if (this.documentVisible === docVisible) return;
    this.documentVisible = docVisible;
    if (!docVisible) {
      this.cancelScheduled();
    } else if (this.dirty || this.shouldRunAmbient()) {
      this.scheduleNext(performance.now());
    }
  }

  setReducedMotion(reduced: boolean): void {
    if (this.prefersReducedMotion === reduced) return;
    this.prefersReducedMotion = reduced;
    if (reduced) {
      this.activeUntilMs = 0;
      this.cancelScheduled();
    } else {
      this.scheduleNext(performance.now());
    }
  }

  setQualityTier(tier: QualityTier): void {
    if (this.qualityTier === tier) return;
    this.qualityTier = tier;
    this.fillBound = false;
    this.slowChecks = 0;
    const next: ResolvedQuality =
      tier === 'low' ? 'low' : tier === 'high' ? 'high' : this.resolvedQuality;
    if (next !== this.resolvedQuality) {
      this.resolvedQuality = next;
      this.onQualityChange?.(next);
    }
    this.invalidate(0);
  }

  /**
   * Request an immediate redraw. If `keepActiveMs > 0`, temporarily unlocks full
   * active cadence (e.g., camera drag, transition, zoom, scrubber scrub).
   */
  invalidate(keepActiveMs = 0): void {
    if (this.disposed) return;
    const now = performance.now();
    this.dirty = true;
    // Never spin 60fps active cadence while paused or under prefers-reduced-motion: draw 1 dirty frame only.
    if (keepActiveMs > 0 && !this.paused && !this.prefersReducedMotion) {
      this.activeUntilMs = Math.max(this.activeUntilMs, now + keepActiveMs);
    }
    if (!this.canDraw()) return;
    this.scheduleNext(now);
  }

  getStats(): SchedulerStats {
    const sorted = this.workSamples.map((s) => s.workMs).sort((a, b) => a - b);
    const p95 = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.95)] ?? sorted[sorted.length - 1] : 0;
    return {
      running: this.rafId !== null || this.settledTimerId !== null,
      visible: this.visible,
      documentVisible: this.documentVisible,
      paused: this.paused,
      framesRendered: this.framesRendered,
      lastWorkMs: +this.lastWorkMs.toFixed(2),
      p95WorkMs: +p95.toFixed(2),
      resolvedQuality: this.resolvedQuality,
      qualityTier: this.qualityTier,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.cancelScheduled();
    this.workSamples = [];
  }

  private canDraw(): boolean {
    return !this.disposed && this.visible && this.documentVisible;
  }

  private shouldRunAmbient(): boolean {
    return this.canDraw() && !this.paused && !this.prefersReducedMotion;
  }

  private cancelScheduled(): void {
    this.lastWasActive = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.settledTimerId !== null) {
      clearTimeout(this.settledTimerId);
      this.settledTimerId = null;
    }
  }

  private scheduleNext(nowMs: number): void {
    if (!this.canDraw()) return;
    const isActive = nowMs < this.activeUntilMs;

    if (this.dirty || isActive) {
      if (this.settledTimerId !== null) {
        clearTimeout(this.settledTimerId);
        this.settledTimerId = null;
        this.lastWasActive = false;
      }
      if (this.rafId === null) {
        this.rafId = requestAnimationFrame(this.handleRaf);
      }
      return;
    }

    if (!this.shouldRunAmbient()) {
      this.cancelScheduled();
      return;
    }

    if (this.rafId !== null || this.settledTimerId !== null) return;
    this.lastWasActive = false;
    const elapsed = nowMs - this.lastRenderMs;
    const waitMs = Math.max(8, this.settledIntervalMs - elapsed);
    this.settledTimerId = setTimeout(() => {
      this.settledTimerId = null;
      if (this.shouldRunAmbient() && this.rafId === null) {
        this.rafId = requestAnimationFrame(this.handleRaf);
      }
    }, waitMs);
  }

  private readonly handleRaf = (ts: number): void => {
    this.rafId = null;
    if (!this.canDraw()) return;

    const isActive = ts < this.activeUntilMs;
    const targetInterval =
      this.resolvedQuality === 'low' && isActive
        ? 1000 / 30
        : isActive
          ? this.activeIntervalMs
          : this.settledIntervalMs;

    if (!this.dirty && ts - this.lastRenderMs < targetInterval * 0.85) {
      this.scheduleNext(ts);
      return;
    }

    const stalled = isActive && this.lastWasActive && ts - this.lastRenderMs > 40;
    this.lastWasActive = isActive;
    this.dirty = false;
    const t0 = performance.now();
    this.onFrame(ts, isActive);
    const workMs = Math.max(0, performance.now() - t0);

    this.lastRenderMs = ts;
    this.lastWorkMs = workMs;
    this.framesRendered += 1;

    this.recordWorkSample(ts, workMs, stalled);
    this.scheduleNext(performance.now());
  };

  private recordWorkSample(nowMs: number, workMs: number, stalled: boolean): void {
    const cutoff = nowMs - 2000;
    this.workSamples.push({ tMs: nowMs, workMs, stalled });
    while (this.workSamples.length > 0 && this.workSamples[0].tMs < cutoff) {
      this.workSamples.shift();
    }
    if (this.qualityTier !== 'auto' || this.workSamples.length < 4) return;
    if (nowMs - this.lastLowCheckMs < 1000) return;
    const fresh = this.workSamples.filter((s) => s.tMs > this.lastLowCheckMs);
    this.lastLowCheckMs = nowMs;

    // Our own work can be quick while the graphics chip falls behind. Two slow
    // seconds in a row settle it, and the detail then stays down, because a
    // sharper picture would only stall again.
    this.slowChecks = fresh.filter((s) => s.stalled).length > fresh.length / 2 ? this.slowChecks + 1 : 0;
    if (this.slowChecks >= 2 && this.resolvedQuality !== 'low') {
      this.fillBound = true;
      this.resolvedQuality = 'low';
      this.lastQualityShiftMs = nowMs;
      this.onQualityChange?.(this.resolvedQuality);
      return;
    }
    if (this.workSamples.length < 6) return;

    const sorted = this.workSamples.map((s) => s.workMs).sort((a, b) => a - b);
    const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 0;

    // Step down promptly if sustained work exceeds frame budget; 10s hysteresis before stepping back up.
    if (p90 > 24 && this.resolvedQuality !== 'low' && nowMs - this.lastQualityShiftMs > 2500) {
      this.resolvedQuality = this.resolvedQuality === 'high' ? 'medium' : 'low';
      this.lastQualityShiftMs = nowMs;
      this.onQualityChange?.(this.resolvedQuality);
    } else if (p90 < 8 && !this.fillBound && this.resolvedQuality !== 'high' && nowMs - this.lastQualityShiftMs > 10000) {
      this.resolvedQuality = this.resolvedQuality === 'low' ? 'medium' : 'high';
      this.lastQualityShiftMs = nowMs;
      this.onQualityChange?.(this.resolvedQuality);
    }
  }
}
