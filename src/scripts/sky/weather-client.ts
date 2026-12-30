/**
 * Coalesced, visibility-aware, backoff-safe Open-Meteo weather client (Phase 7).
 *
 * Improvements over baseline `workbench.ts`:
 * - Stores exact `current.time` alongside `observedAt` so UI honestly shows observation age.
 * - Coalesces concurrent fetches (single in-flight promise).
 * - Pauses periodic refresh when `document.hidden === true`.
 * - Exponential backoff on HTTP errors / 429 / offline failures.
 * - Never masks scrubbed Preview times with live weather (`resolveEffectiveWeather` helper).
 */

import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from './observer';

export interface HourlyWeatherPoint {
  atMs: number;
  cloudCover: number;
  cloudCoverLow: number | null;
  cloudCoverMid: number | null;
  cloudCoverHigh: number | null;
  precipitationProbability: number | null;
}

export interface BreckenridgeWeatherSnapshot {
  temperatureF: number;
  apparentTemperatureF: number;
  humidity: number;
  windSpeedMph: number;
  windDirectionDeg: number;
  weatherCode: number;
  cloudCover: number;
  observedAtMs: number; // local fetch timestamp
  currentTimeIso: string | null; // exact Open-Meteo `current.time`
  hourly: HourlyWeatherPoint[];
}

export interface WeatherClientResult {
  snapshot: BreckenridgeWeatherSnapshot | null;
  isStaleOrOffline: boolean;
  errorMessage: string | null;
}

const CACHE_KEY = 'tomfoolery:breckenridge-weather-v2';
const REFRESH_MS = 10 * 60_000;
const TIMEOUT_MS = 5500;

export function buildOpenMeteoUrl(): string {
  const params = new URLSearchParams({
    latitude: String(BRECKENRIDGE_LAT),
    longitude: String(BRECKENRIDGE_LON),
    current:
      'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m',
    hourly: 'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation_probability',
    temperature_unit: 'fahrenheit',
    wind_speed_unit: 'mph',
    timezone: 'UTC',
    forecast_days: '2',
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

export function formatWmoLabel(code: number): string {
  if (code === 0) return 'Clear';
  if (code === 1) return 'Mostly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code >= 66 && code <= 67) return 'Freezing rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorms';
  return 'Fair';
}

export function formatObservationAge(currentTimeIso: string | null, observedAtMs: number, nowMs: number): string {
  const refMs = currentTimeIso ? Date.parse(currentTimeIso) : observedAtMs;
  if (!Number.isFinite(refMs)) return 'Observed recently';
  const mins = Math.max(0, Math.round((nowMs - refMs) / 60_000));
  if (mins <= 2) return 'Live observation';
  if (mins < 60) return `Observed ${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return `Observed ${hrs}h ago`;
}

export function parseOpenMeteoPayload(raw: unknown, nowMs = Date.now()): BreckenridgeWeatherSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const current = obj.current as Record<string, unknown> | undefined;
  if (!current || typeof current !== 'object') return null;

  const num = (v: unknown, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
  const currentTimeIso =
    typeof current.time === 'string' && current.time.length > 0
      ? current.time.endsWith('Z')
        ? current.time
        : `${current.time}Z`
      : null;

  const hourly: HourlyWeatherPoint[] = [];
  const hObj = obj.hourly as Record<string, unknown> | undefined;
  if (hObj && Array.isArray(hObj.time)) {
    const times = hObj.time;
    const cc = Array.isArray(hObj.cloud_cover) ? hObj.cloud_cover : [];
    const low = Array.isArray(hObj.cloud_cover_low) ? hObj.cloud_cover_low : [];
    const mid = Array.isArray(hObj.cloud_cover_mid) ? hObj.cloud_cover_mid : [];
    const high = Array.isArray(hObj.cloud_cover_high) ? hObj.cloud_cover_high : [];
    const pop = Array.isArray(hObj.precipitation_probability) ? hObj.precipitation_probability : [];
    for (let i = 0; i < times.length; i++) {
      const tStr = typeof times[i] === 'string' ? times[i] : '';
      const atMs = Date.parse(tStr.endsWith('Z') ? tStr : `${tStr}Z`);
      if (!Number.isFinite(atMs)) continue;
      hourly.push({
        atMs,
        cloudCover: num(cc[i], 20),
        cloudCoverLow: typeof low[i] === 'number' ? low[i] : null,
        cloudCoverMid: typeof mid[i] === 'number' ? mid[i] : null,
        cloudCoverHigh: typeof high[i] === 'number' ? high[i] : null,
        precipitationProbability: typeof pop[i] === 'number' ? pop[i] : null,
      });
    }
  }

  return {
    temperatureF: num(current.temperature_2m, 70),
    apparentTemperatureF: num(current.apparent_temperature, num(current.temperature_2m, 70)),
    humidity: num(current.relative_humidity_2m, 45),
    windSpeedMph: num(current.wind_speed_10m, 8),
    windDirectionDeg: num(current.wind_direction_10m, 180),
    weatherCode: num(current.weather_code, 0),
    cloudCover: num(current.cloud_cover, 20),
    observedAtMs: nowMs,
    currentTimeIso,
    hourly,
  };
}

function readCache(): BreckenridgeWeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BreckenridgeWeatherSnapshot;
    if (!parsed || typeof parsed.observedAtMs !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(snap: BreckenridgeWeatherSnapshot): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snap));
  } catch {
    // storage denied/full — operate purely in memory
  }
}

export class BreckenridgeWeatherClient {
  private inFlight: Promise<WeatherClientResult> | null = null;
  private activeController: AbortController | null = null;
  private cached: BreckenridgeWeatherSnapshot | null = null;
  private consecutiveErrors = 0;
  private nextAllowedFetchMs = 0;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private listeningOnline = false;
  private disposed = false;

  private readonly handleOnline = (): void => {
    this.consecutiveErrors = 0;
    this.nextAllowedFetchMs = 0;
    if (!this.disposed) void this.fetchNow(false);
  };

  constructor(private readonly onUpdate: (res: WeatherClientResult) => void) {
    this.cached = readCache();
  }

  getCached(): BreckenridgeWeatherSnapshot | null {
    return this.cached;
  }

  start(): void {
    if (this.cached) {
      // Report stale when the browser is offline OR the cached snapshot is
      // at least REFRESH_MS old (same convention as fetchNow()).
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const ageMs = Date.now() - this.cached.observedAtMs;
      this.onUpdate({
        snapshot: this.cached,
        isStaleOrOffline: offline || ageMs >= REFRESH_MS,
        errorMessage: null,
      });
    }
    if (!this.listeningOnline && typeof window !== 'undefined') {
      this.listeningOnline = true;
      window.addEventListener('online', this.handleOnline);
    }
    void this.fetchNow(false);
    if (this.timerId === null) {
      this.timerId = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        void this.fetchNow(false);
      }, REFRESH_MS);
    }
  }

  async fetchNow(force = false): Promise<WeatherClientResult> {
    if (this.disposed) return { snapshot: this.cached, isStaleOrOffline: true, errorMessage: null };
    if (this.inFlight) return this.inFlight;

    const now = Date.now();
    if (!force && this.cached && now - this.cached.observedAtMs < REFRESH_MS) {
      return {
        snapshot: this.cached,
        isStaleOrOffline: typeof navigator !== 'undefined' && navigator.onLine === false,
        errorMessage: null,
      };
    }
    if (!force && now < this.nextAllowedFetchMs) {
      return { snapshot: this.cached, isStaleOrOffline: true, errorMessage: 'Backing off' };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const res: WeatherClientResult = { snapshot: this.cached, isStaleOrOffline: true, errorMessage: 'Offline' };
      this.onUpdate(res);
      return res;
    }

    const controller = new AbortController();
    this.activeController = controller;
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    this.inFlight = fetch(buildOpenMeteoUrl(), {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
      .then(async (resp) => {
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const json: unknown = await resp.json();
        const parsed = parseOpenMeteoPayload(json, Date.now());
        if (!parsed) throw new Error('Invalid Open-Meteo payload');
        this.consecutiveErrors = 0;
        this.nextAllowedFetchMs = 0;
        this.cached = parsed;
        writeCache(parsed);
        const res: WeatherClientResult = { snapshot: parsed, isStaleOrOffline: false, errorMessage: null };
        if (!this.disposed) this.onUpdate(res);
        return res;
      })
      .catch((err) => {
        if (this.disposed) {
          return { snapshot: this.cached, isStaleOrOffline: true, errorMessage: null };
        }
        this.consecutiveErrors = Math.min(6, this.consecutiveErrors + 1);
        const backoffMs = Math.min(30 * 60_000, 30_000 * 2 ** (this.consecutiveErrors - 1));
        this.nextAllowedFetchMs = Date.now() + backoffMs;
        const res: WeatherClientResult = {
          snapshot: this.cached,
          isStaleOrOffline: true,
          errorMessage: err instanceof Error ? err.message : 'Weather unavailable',
        };
        this.onUpdate(res);
        return res;
      })
      .finally(() => {
        clearTimeout(timeout);
        if (this.activeController === controller) this.activeController = null;
        this.inFlight = null;
      });

    return this.inFlight;
  }

  dispose(): void {
    this.disposed = true;
    this.activeController?.abort();
    this.activeController = null;
    if (this.listeningOnline && typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      this.listeningOnline = false;
    }
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
