/**
 * Immutable per-frame simulation snapshot and clock state machine.
 *
 * Separates real UTC astronomy time from monotonic animation elapsed time so:
 * - Waking a sleeping laptop immediately shows the true sky with no fast-forward replay
 * - Preview / Light Study never mutate the site's picked `tomfoolery:sky-pick`
 * - Paused freezes animation while keeping navigation and manual controls live
 */

import { BRECKENRIDGE_TOWN_OBSERVER, type ObserverOrigin } from './observer';

export type SceneTimeMode = 'live' | 'preview' | 'light-study' | 'paused';
export type QualityTier = 'auto' | 'low-power' | 'high-detail';
export type MotionPolicy = 'full' | 'reduced';

export interface SceneWeatherSample {
  /** Model valid timestamp (UTC ms) from Open-Meteo `current.time`, or null if unknown. */
  validAtMs: number | null;
  /** Client retrieval timestamp (UTC ms). */
  fetchedAtMs: number;
  source: 'open-meteo' | 'cached' | 'forecast-slice' | 'none';
  cloudCover: number; // 0..100
  weatherCode: number; // WMO 0..99
  windSpeedMph: number;
  windDirectionDeg: number; // source direction (where wind blows FROM, CW from N)
  temperatureF?: number;
  apparentTemperatureF?: number;
  humidityPct?: number;
  isStale: boolean;
}

export interface SceneCameraPose {
  yawDeg: number;
  pitchDeg: number;
  zoom: number;
}

export interface SceneSnapshot {
  readonly observerId: string;
  readonly observer: ObserverOrigin;
  readonly utcMs: number;
  readonly timeZone: string;
  readonly mode: SceneTimeMode;
  readonly animTimeSec: number;
  readonly cloudTimeSec: number;
  readonly weather: SceneWeatherSample | null;
  readonly weatherAgeLabel: string;
  readonly cameraPose: SceneCameraPose;
  readonly qualityTier: QualityTier;
  readonly motionPolicy: MotionPolicy;
  readonly worldSeed: number;
  readonly isLiveDataAllowed: boolean;
}

export interface SceneClockOptions {
  observer?: ObserverOrigin;
  worldSeed?: number;
  nowMs?: () => number;
  monoMs?: () => number;
  /** Turns the real moment into the one the sky shows (visitor-clock.ts). Weather ages keep real time. */
  toSky?: (realMs: number) => number;
}

export const STALE_WEATHER_THRESHOLD_MS = 30 * 60_000;

export function describeWeatherAge(
  weather: SceneWeatherSample | null,
  nowMs: number,
  mode: SceneTimeMode
): string {
  if (mode === 'preview' && weather?.source === 'forecast-slice') {
    return 'Forecast slice';
  }
  if (mode === 'light-study' || (mode === 'preview' && !weather)) {
    return 'Light study';
  }
  if (!weather || weather.source === 'none') {
    return 'No weather just now';
  }
  const refMs = weather.validAtMs ?? weather.fetchedAtMs;
  const ageMin = Math.max(0, Math.round((nowMs - refMs) / 60_000));
  if (weather.isStale || nowMs - weather.fetchedAtMs > STALE_WEATHER_THRESHOLD_MS) {
    return ageMin < 60 ? `Recent · ${ageMin}m ago` : `Recent · ${Math.round(ageMin / 60)}h ago`;
  }
  if (ageMin <= 2) return 'Modeled now';
  return `Modeled · ${ageMin}m ago`;
}

export class SceneClock {
  private observer: ObserverOrigin;
  private mode: SceneTimeMode = 'live';
  private pausedFromMode: 'live' | 'preview' | 'light-study' = 'live';
  private heldUtcMs: number;
  private animTimeSec = 0;
  private cloudTimeSec = 0;
  private lastMonoMs: number | null = null;
  private weather: SceneWeatherSample | null = null;
  private qualityTier: QualityTier = 'auto';
  private motionPolicy: MotionPolicy = 'full';
  private readonly worldSeed: number;
  private readonly nowFn: () => number;
  private readonly monoFn: () => number;
  private readonly toSky: (realMs: number) => number;

  constructor(options: SceneClockOptions = {}) {
    this.observer = options.observer ?? BRECKENRIDGE_TOWN_OBSERVER;
    this.worldSeed = options.worldSeed ?? 327557;
    this.nowFn = options.nowMs ?? (() => Date.now());
    this.monoFn = options.monoMs ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.toSky = options.toSky ?? ((ms) => ms);
    this.heldUtcMs = this.liveMs();
  }

  private liveMs(): number {
    return this.toSky(this.nowFn());
  }

  setObserver(observer: ObserverOrigin): void {
    this.observer = observer;
  }

  getObserver(): ObserverOrigin {
    return this.observer;
  }

  setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
  }

  getQualityTier(): QualityTier {
    return this.qualityTier;
  }

  setMotionPolicy(policy: MotionPolicy): void {
    this.motionPolicy = policy;
  }

  getMotionPolicy(): MotionPolicy {
    return this.motionPolicy;
  }

  setWeather(sample: SceneWeatherSample | null): void {
    this.weather = sample ? Object.freeze({ ...sample }) : null;
  }

  getMode(): SceneTimeMode {
    return this.mode;
  }

  /** Switches to live wall-clock time without touching any site theme storage. */
  returnToLive(): void {
    this.mode = 'live';
    this.pausedFromMode = 'live';
    this.heldUtcMs = this.liveMs();
  }

  /** Enters preview at a specific absolute UTC instant (never mutates site theme). */
  setPreviewInstant(utcMs: number, hasForecastSlice: boolean): void {
    this.heldUtcMs = Math.round(utcMs);
    this.mode = hasForecastSlice ? 'preview' : 'light-study';
    this.pausedFromMode = this.mode;
  }

  /** Freezes animation clock and holds current UTC instant. */
  pause(): void {
    if (this.mode === 'paused') return;
    this.pausedFromMode = this.mode;
    this.heldUtcMs = this.mode === 'live' ? this.liveMs() : this.heldUtcMs;
    this.mode = 'paused';
    this.lastMonoMs = null;
  }

  /**
   * Resumes from pause: Live resumes at actual current time; Preview / Light study
   * resumes at its held UTC instant.
   */
  resume(): void {
    if (this.mode !== 'paused') return;
    this.mode = this.pausedFromMode;
    if (this.mode === 'live') {
      this.heldUtcMs = this.liveMs();
    }
    this.lastMonoMs = this.monoFn();
  }

  /** Resets monotonic frame anchor after tab visibility hide or laptop sleep. */
  resetFrameAnchor(): void {
    this.lastMonoMs = null;
  }

  /**
   * Advances monotonic animation clocks by bounded elapsed seconds.
   * Permits slow settled cadence (e.g., 2–4 fps / software renderers) up to 5 s;
   * genuine sleep/background gaps are cleared via `resetFrameAnchor()` and any
   * spike > 5 s is ignored so nothing fast-forwards hours of missed animation.
   */
  tick(windSpeedMph = 8): void {
    const nowMono = this.monoFn();
    if (this.lastMonoMs === null) {
      this.lastMonoMs = nowMono;
      return;
    }
    const rawDtSec = (nowMono - this.lastMonoMs) / 1000;
    this.lastMonoMs = nowMono;

    if (this.mode === 'paused' || this.motionPolicy === 'reduced') return;
    if (!Number.isFinite(rawDtSec) || rawDtSec <= 0 || rawDtSec > 5.0) return;

    this.animTimeSec += rawDtSec;
    const windScale = Math.min(3.2, Math.max(0.35, 0.35 + windSpeedMph / 12));
    this.cloudTimeSec += rawDtSec * windScale;
  }

  /** Returns an immutable snapshot for one rendered frame. */
  snapshot(cameraPose: SceneCameraPose): Readonly<SceneSnapshot> {
    const wallNow = this.nowFn();
    const utcMs = this.mode === 'live' ? this.toSky(wallNow) : this.heldUtcMs;

    // Live weather may only be displayed as "current" in live mode (never over Preview/Light study!).
    const isLiveWeatherMode = this.mode === 'live' || (this.mode === 'paused' && this.pausedFromMode === 'live');
    const effectiveWeather =
      isLiveWeatherMode
        ? this.weather
        : this.weather?.source === 'forecast-slice'
          ? this.weather
          : null;

    return Object.freeze({
      observerId: this.observer.id,
      observer: this.observer,
      utcMs,
      timeZone: this.observer.timeZone,
      mode: this.mode,
      animTimeSec: this.animTimeSec,
      cloudTimeSec: this.cloudTimeSec,
      weather: effectiveWeather,
      weatherAgeLabel: describeWeatherAge(effectiveWeather, wallNow, this.mode),
      cameraPose: Object.freeze({ ...cameraPose }),
      qualityTier: this.qualityTier,
      motionPolicy: this.motionPolicy,
      worldSeed: this.worldSeed,
      isLiveDataAllowed: isLiveWeatherMode,
    });
  }
}
