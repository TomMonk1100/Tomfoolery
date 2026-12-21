import {
  applySkyMode,
  getCurrentSolarState,
  previewSolarHour,
  type SolarState,
} from '../atmosphere';
import { dateForBreckenridgeHour } from '../solar-engine';
import { playDialTick, playPaperFlick } from '../foley';
import { sunPosition } from '../sky/astro';
import {
  assessSunsetPotential,
  parseOpenMeteoHourly,
  validateForecastHours,
  type ForecastHour,
  type SunsetPotentialBand,
} from '../sky/forecast';
import {
  projectPlanets,
  type PlanetId,
  type ProjectedPlanet,
} from '../sky/planets';
import type { SatelliteCatalogState, VisiblePass } from '../sky/satellites';
import type {
  SkyWeatherState,
  SkyWindow360Controller,
  SkyWindow360State,
} from './sky-window-360';

interface LattePourDesign {
  name: string;
  path: string;
  caption: string;
  pipNote: string;
}

interface SnoopyThumbItem {
  thumbnail: string;
  alt: string;
  index: number;
  displayNumber?: number;
}

const LATTE_POURS: readonly LattePourDesign[] = [
  {
    name: 'Rosetta',
    path: 'M90 66c12-8 32-8 44 0-13 6-31 6-44 0Zm8 0c7-4 21-4 28 0-8 4-20 4-28 0Zm14-9v18',
    caption: 'Rosetta pour · ceramic & crema rituals.',
    pipNote: 'Fresh rosetta on the bench. Espresso machine is warm and Scout is hoping for crumbs.',
  },
  {
    name: 'Heart',
    path: 'M112 74c-16-4-20-12-10-14 5-1 10 2 10 5 0-3 5-6 10-5 10 2 6 10-10 14Z',
    caption: 'Monk’s head heart · steamed milk & steady hands.',
    pipNote: 'Monk’s head heart—clean crema contrast. Theo barely blinked from the warm router.',
  },
  {
    name: 'Tulip',
    path: 'M112 58c-14 1-16 10 0 15 16-5 14-14 0-15Zm-8 4c-5 3-3 7 8 9 11-2 13-6 8-9m-8-4v15',
    caption: 'Three-tier tulip · morning pour at the bench.',
    pipNote: 'Three-tier tulip! Next stop is the full barista pour bench inside Coffee.',
  },
  {
    name: 'Snoopy',
    path: 'M96 67c0-5 8-8 16-7 6 1 11 3 11 6 0 3-5 5-11 5-6 0-16-1-16-4Zm19-5c4-1 7 1 6 4m-13-2a1.3 1.3 0 1 0 0 .1Zm-10 2c-3 1-5 3-2 5',
    caption: 'Snoopy foam doodle · Scout approves from the floor.',
    pipNote: 'A tiny Snoopy in the foam! Even Scout gave that pour a tail wag.',
  },
];

const ARTIFACT_DISPATCHES: Record<string, string> = {
  coffee: 'Ceramic cup’s warm—hit Re-pour or step into the Coffee gallery for the fluid espresso bench.',
  pokemon: 'Tilt the sleeve to catch the Breckenridge sun. Real binder pages and pulls live in Pokémon.',
  art: 'Scrub right across the sketchbook page to flip through Tom’s Daily Snoopy ink studies.',
  archive: 'Ten years of tweets (2008–2018) mapped onto a Bortle-3 star dial. Spin into the archive.',
};

const PIP_POKE_LINES: readonly string[] = [
  'Scout’s guarding the porch and Theo’s supervising from the warm power brick.',
  'Pip’s Lab is humming—there’s a whole workshop of interactive toys down the hall.',
  'Try opening Tools and dragging the Time of day slider to watch the room shadows shift.',
  'Everything on this desk opens into a real room. Pick up whatever catches the light.',
  'Bortle-3 skies out here in Breckenridge mean the Milky Way shows up right on cue after dusk.',
];

const BRECKENRIDGE_LAT = 32.7557;
const BRECKENRIDGE_LON = -98.9023;
const TONIGHT_SCAN_HOURS = [20, 22, 23.75, 5.5] as const;
const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const COMPASS_16_LABELS = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
] as const;

const WEATHER_CACHE_KEY = 'sunroom:breckenridge-weather:v1';
const WEATHER_CACHE_TTL_MS = 30 * 60_000;
const WEATHER_REFRESH_MS = 15 * 60_000;
const WEATHER_TIMEOUT_MS = 12_000;

const WMO_LABELS: Record<number, string> = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime Fog',
  51: 'Light Drizzle',
  53: 'Drizzle',
  55: 'Heavy Drizzle',
  56: 'Freezing Drizzle',
  57: 'Heavy Freezing Drizzle',
  61: 'Light Rain',
  63: 'Rain',
  65: 'Heavy Rain',
  66: 'Freezing Rain',
  67: 'Heavy Freezing Rain',
  71: 'Light Snow',
  73: 'Snow',
  75: 'Heavy Snow',
  77: 'Snow Grains',
  80: 'Rain Showers',
  81: 'Rain Showers',
  82: 'Violent Showers',
  85: 'Snow Showers',
  86: 'Heavy Snow Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm & Hail',
  99: 'Thunderstorm & Hail',
};

const SUNSET_BAND_LABELS: Readonly<Record<SunsetPotentialBand, string>> = {
  promising: 'Promising',
  mixed: 'Mixed',
  subtle: 'Subtle',
  obscured: 'Obscured',
};

interface BreckenridgeWeatherSnapshot {
  observedAt: number;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  weatherCode: number;
  cloudCover: number;
  windSpeed: number;
  windDirection: number;
  hourly: ForecastHour[];
}

interface InertRecord {
  el: HTMLElement;
  prevInert: boolean;
}

type SkyWindow360ZoomController = SkyWindow360Controller & {
  setZoom?: (zoom: number, animate?: boolean) => void;
  getZoom?: () => number;
  resetZoom?: (animate?: boolean) => void;
};

type SkyWindow360ZoomState = SkyWindow360State & {
  zoom?: number;
};

let cleanupController: AbortController | null = null;
let sky360: SkyWindow360ZoomController | null = null;
let swirlTimer = 0;
let waveTimer = 0;
let weatherRefreshTimer = 0;
let inertRecords: InertRecord[] = [];
let swapHookBound = false;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getBreckenridgeHour(date: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Chicago',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 12) % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    return hour + minute / 60;
  } catch {
    return ((date.getUTCHours() - 6 + 24) % 24) + date.getUTCMinutes() / 60;
  }
}

function formatHour12(hourFloat: number): string {
  const normalized = ((hourFloat % 24) + 24) % 24;
  const totalMinutes = Math.round(normalized * 60) % (24 * 60);
  const h24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

function formatPassTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Chicago',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return formatHour12(getBreckenridgeHour(date));
  }
}

function compassFromAzimuth(az: number): string {
  const norm = ((az % 360) + 360) % 360;
  return COMPASS_LABELS[Math.round(norm / 45) % 8];
}

function compass16FromAzimuth(az: number): string {
  const norm = ((az % 360) + 360) % 360;
  return COMPASS_16_LABELS[Math.round(norm / 22.5) % 16];
}

function formatWmoLabel(code: number): string {
  return WMO_LABELS[Math.round(code)] ?? 'Fair';
}

function breckenridgeWeatherUrl(): string {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(BRECKENRIDGE_LAT));
  url.searchParams.set('longitude', String(BRECKENRIDGE_LON));
  url.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m'
  );
  url.searchParams.set(
    'hourly',
    'temperature_2m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation_probability,weather_code'
  );
  url.searchParams.set('temperature_unit', 'fahrenheit');
  url.searchParams.set('wind_speed_unit', 'mph');
  url.searchParams.set('timezone', 'America/Chicago');
  url.searchParams.set('timeformat', 'unixtime');
  url.searchParams.set('forecast_days', '2');
  return url.toString();
}

function boundedNumber(val: unknown, min: number, max: number): number | null {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max
    ? val
    : null;
}

function validateWeatherSnapshot(
  input: unknown,
  now = Date.now()
): BreckenridgeWeatherSnapshot | null {
  if (!input || typeof input !== 'object') return null;
  const rec = input as Partial<BreckenridgeWeatherSnapshot>;
  const observedAt = boundedNumber(rec.observedAt, 0, now + 60_000);
  if (observedAt === null) return null;
  const age = now - observedAt;
  if (age < -60_000 || age > WEATHER_CACHE_TTL_MS) return null;

  const temperature = boundedNumber(rec.temperature, -150, 160);
  const apparentTemperature = boundedNumber(rec.apparentTemperature, -180, 200);
  const humidity = boundedNumber(rec.humidity, 0, 100);
  const weatherCode = boundedNumber(rec.weatherCode, 0, 99);
  const cloudCover = boundedNumber(rec.cloudCover, 0, 100);
  const windSpeed = boundedNumber(rec.windSpeed, 0, 300);
  const windDirection = boundedNumber(rec.windDirection, 0, 360);

  if (
    temperature === null ||
    apparentTemperature === null ||
    humidity === null ||
    weatherCode === null ||
    cloudCover === null ||
    windSpeed === null ||
    windDirection === null
  ) {
    return null;
  }

  const hourly = validateForecastHours(rec.hourly, {
    minAt: observedAt - 24 * 3600_000,
    maxAt: observedAt + 56 * 3600_000,
  });

  return {
    observedAt,
    temperature,
    apparentTemperature,
    humidity,
    weatherCode,
    cloudCover,
    windSpeed,
    windDirection,
    hourly,
  };
}

function parseOpenMeteoWeatherPayload(
  payload: unknown,
  now = Date.now()
): BreckenridgeWeatherSnapshot | null {
  if (!payload || typeof payload !== 'object') return null;
  const root = payload as { current?: Record<string, unknown>; hourly?: Record<string, unknown> };
  const cur = root.current;
  if (!cur || typeof cur !== 'object') return null;

  const hourly = parseOpenMeteoHourly(root.hourly);
  return validateWeatherSnapshot(
    {
      observedAt: now,
      temperature: cur.temperature_2m,
      apparentTemperature: cur.apparent_temperature,
      humidity: cur.relative_humidity_2m,
      weatherCode: cur.weather_code,
      cloudCover: cur.cloud_cover,
      windSpeed: cur.wind_speed_10m,
      windDirection: cur.wind_direction_10m,
      hourly,
    },
    now
  );
}

function readWeatherCache(): BreckenridgeWeatherSnapshot | null {
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    return validateWeatherSnapshot(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeWeatherCache(snapshot: BreckenridgeWeatherSnapshot): void {
  try {
    window.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function findNextSunsetAt(nowMs: number): number | null {
  const stepMs = 5 * 60_000;
  let prev = sunPosition(new Date(nowMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
  for (let offset = stepMs; offset <= 26 * 3600_000; offset += stepMs) {
    const tMs = nowMs + offset;
    const cur = sunPosition(new Date(tMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    if (prev.altitude >= 0 && cur.altitude < 0) {
      const frac = (0 - prev.altitude) / Math.min(-1e-5, cur.altitude - prev.altitude);
      return tMs - stepMs + frac * stepMs;
    }
    prev = cur;
  }
  return null;
}

function releaseInertBackground(): void {
  for (const record of inertRecords) {
    record.el.inert = record.prevInert;
  }
  inertRecords = [];
}

function applyInertBackground(overlayEl: HTMLElement, backdropEl: HTMLElement | null): void {
  releaseInertBackground();
  let cur: HTMLElement | null = overlayEl;
  while (cur && cur.parentElement && cur !== document.body) {
    const parent: HTMLElement = cur.parentElement;
    for (const child of Array.from(parent.children)) {
      if (child === cur || child === backdropEl || !(child instanceof HTMLElement)) continue;
      inertRecords.push({ el: child, prevInert: child.inert });
      child.inert = true;
    }
    cur = parent;
  }
}

function angularDistanceDeg(a: number, b: number): number {
  const diff = ((((a - b) % 360) + 540) % 360) - 180;
  return Math.abs(diff);
}

function getPassKey(pass: VisiblePass): string {
  return `${pass.sat.id}:${pass.peakTime.valueOf()}`;
}

export function teardownSunroomWorkbench(): void {
  releaseInertBackground();
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('is-sky-expanded');
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }
  if (sky360) {
    sky360.destroy();
    sky360 = null;
  }
  if (swirlTimer) {
    window.clearTimeout(swirlTimer);
    swirlTimer = 0;
  }
  if (waveTimer) {
    window.clearTimeout(waveTimer);
    waveTimer = 0;
  }
  if (weatherRefreshTimer) {
    window.clearInterval(weatherRefreshTimer);
    weatherRefreshTimer = 0;
  }
  if (cleanupController) {
    cleanupController.abort();
    cleanupController = null;
  }
}

export function initSunroomWorkbench(): void {
  teardownSunroomWorkbench();

  const rootEl = document.querySelector<HTMLElement>('[data-sunroom-workbench]');
  if (!rootEl) return;
  const root: HTMLElement = rootEl;

  if (!swapHookBound) {
    swapHookBound = true;
    document.addEventListener('astro:before-swap', () => {
      teardownSunroomWorkbench();
    });
  }

  cleanupController = new AbortController();
  const { signal } = cleanupController;

  // --- Reactive Pip Helper ---
  const pipBubble = root.querySelector<HTMLElement>('[data-pip-bubble]');
  const pipBtn = root.querySelector<HTMLButtonElement>('[data-pip-poke]');
  let pipPokeIdx = 0;

  function sayPip(text: string): void {
    if (pipBubble) {
      pipBubble.textContent = text;
    }
  }

  function wavePip(): void {
    if (!pipBtn || prefersReducedMotion()) return;
    pipBtn.classList.remove('is-waving');
    void pipBtn.offsetWidth;
    pipBtn.classList.add('is-waving');
    if (waveTimer) window.clearTimeout(waveTimer);
    waveTimer = window.setTimeout(() => {
      pipBtn.classList.remove('is-waving');
    }, 900);
  }

  if (pipBtn) {
    pipBtn.addEventListener('click', () => {
      sayPip(PIP_POKE_LINES[pipPokeIdx % PIP_POKE_LINES.length]);
      pipPokeIdx += 1;
      wavePip();
    }, { signal });
  }

  root.querySelectorAll<HTMLElement>('[data-workbench-artifact]').forEach((card) => {
    const key = card.dataset.workbenchArtifact ?? '';
    const line = ARTIFACT_DISPATCHES[key];
    if (!line) return;
    card.addEventListener('pointerenter', () => sayPip(line), { signal });
    card.addEventListener('focusin', () => sayPip(line), { signal });
  });

  // --- 1. Live 360° Breckenridge Sky Viewport, Observatory Deck, ISS & Planets ---
  const windowWrap = root.querySelector<HTMLElement>('[data-sky-window-wrap]');
  const skyBackdrop = root.querySelector<HTMLElement>('[data-sky-backdrop]');
  const expandBtn = root.querySelector<HTMLButtonElement>('[data-sky-expand]');
  const expandIconEl = root.querySelector<HTMLElement>('[data-sky-expand-icon]');
  const expandLabelEl = root.querySelector<HTMLElement>('[data-sky-expand-label]');
  const fullscreenBtn = root.querySelector<HTMLButtonElement>('[data-sky-fullscreen]');
  const fullscreenLabelEl = root.querySelector<HTMLElement>('[data-sky-fullscreen-label]');
  const zoomGroupEl = root.querySelector<HTMLElement>('[data-sky-zoom-group]');
  const zoomOutBtn = root.querySelector<HTMLButtonElement>('[data-sky-zoom-out]');
  const zoomResetBtn = root.querySelector<HTMLButtonElement>('[data-sky-zoom-reset]');
  const zoomInBtn = root.querySelector<HTMLButtonElement>('[data-sky-zoom-in]');
  const skyGlCanvas = root.querySelector<HTMLCanvasElement>('[data-sky-gl]');
  const skySceneCanvas = root.querySelector<HTMLCanvasElement>('[data-sky-window]');
  const skyBadge = root.querySelector<HTMLElement>('[data-sky-window-badge]');
  const headingBadge = root.querySelector<HTMLElement>('[data-sky-heading-badge]');
  const telemetryPill = root.querySelector<HTMLElement>('[data-sky-telemetry]');
  const weatherPill = root.querySelector<HTMLElement>('[data-sky-weather-pill]');
  const weatherSummaryEl = root.querySelector<HTMLElement>('[data-weather-summary]');
  const weatherTempEl = root.querySelector<HTMLElement>('[data-weather-temp]');
  const weatherFeelsEl = root.querySelector<HTMLElement>('[data-weather-feels]');
  const weatherHumidityEl = root.querySelector<HTMLElement>('[data-weather-humidity]');
  const weatherWindEl = root.querySelector<HTMLElement>('[data-weather-wind]');
  const weatherRainEl = root.querySelector<HTMLElement>('[data-weather-rain]');
  const weatherSunsetEl = root.querySelector<HTMLElement>('[data-weather-sunset]');
  const landmarkEl = root.querySelector<HTMLElement>('[data-sky-landmark]');
  const dirButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sky-dir]'));
  const pathsToggleBtn = root.querySelector<HTMLButtonElement>('[data-sky-paths-toggle]');
  const issPassesListEl = root.querySelector<HTMLElement>('[data-iss-passes-list]');
  const issPassesSourceEl = root.querySelector<HTMLElement>('[data-iss-passes-source]');
  const issOverheadBadge = root.querySelector<HTMLElement>('[data-iss-overhead]');
  const planetChipsEl = root.querySelector<HTMLElement>('[data-planet-chips]');
  const planetGroupTitleEl = root.querySelector<HTMLElement>('[data-planet-group-title]');
  const planetGroupMetaEl = root.querySelector<HTMLElement>('[data-planet-group-meta]');
  const scrubber = root.querySelector<HTMLInputElement>('[data-solar-scrubber]');
  const readout = root.querySelector<HTMLElement>('[data-solar-readout]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-solar-reset]');

  let activeSolar: SolarState = getCurrentSolarState();
  let activePreviewHour: number | null = null;
  let activePreviewDate: Date | null = null;
  let lastAnnouncedPhase = activeSolar.phaseLabel;
  let activeFocusedPassKey: string | null = null;
  let activeFocusedPlanetId: PlanetId | null = null;
  let cachedIssPasses: VisiblePass[] = [];
  let cachedPassSource: SatelliteCatalogState['source'] = 'fallback';
  let lastPlanetListKey = '';
  let latestSkyWeather: SkyWeatherState | null = null;
  let activeWeatherSnapshot: BreckenridgeWeatherSnapshot | null = null;

  function isSkyLiveOrPreview(solar: SolarState): boolean {
    return solar.isPreviewOverride || document.documentElement.dataset.skyMode === 'live';
  }

  function resolveSkyDate(): Date {
    if (activePreviewDate) return activePreviewDate;
    if (activePreviewHour !== null) return dateForBreckenridgeHour(activePreviewHour);
    return new Date();
  }

  function syncDirButtons(viewAzimuth: number): void {
    const normAz = ((viewAzimuth % 360) + 360) % 360;
    for (const btn of dirButtons) {
      const rawDir = btn.dataset.skyDir ?? '';
      let isPressed = false;
      if (rawDir === 'sun') {
        isPressed = angularDistanceDeg(normAz, activeSolar.azimuth) < 10;
      } else {
        const dirDeg = Number.parseFloat(rawDir);
        if (dirDeg === 0) {
          isPressed = normAz >= 315 || normAz < 45;
        } else if (dirDeg === 90) {
          isPressed = normAz >= 45 && normAz < 135;
        } else if (dirDeg === 180) {
          isPressed = normAz >= 135 && normAz < 225;
        } else if (dirDeg === 270) {
          isPressed = normAz >= 225 && normAz < 315;
        } else if (Number.isFinite(dirDeg)) {
          isPressed = angularDistanceDeg(normAz, dirDeg) < 20;
        }
      }
      btn.setAttribute('aria-pressed', isPressed ? 'true' : 'false');
    }
  }

  function syncScrubberUi(hourValue: number, solar: SolarState): void {
    if (scrubber) {
      scrubber.value = String(Math.round(hourValue * 4) / 4);
    }
    if (readout) {
      readout.textContent = `${formatHour12(hourValue)} · ${solar.phaseLabel}`;
    }
    if (skyBadge) {
      const altRounded = Math.round(solar.altitude);
      const altSign = altRounded > 0 ? `+${altRounded}°` : altRounded < 0 ? `−${Math.abs(altRounded)}°` : '0°';
      skyBadge.textContent = `32.76° N · ${solar.phaseLabel} (${altSign})`;
    }
    if (resetBtn) {
      resetBtn.hidden = !solar.isPreviewOverride
        && document.documentElement.dataset.skyMode === 'live';
    }
    if (sky360) {
      syncDirButtons(sky360.getViewAzimuth());
    }
  }

  function syncPassChipSelection(): void {
    if (!issPassesListEl) return;
    issPassesListEl.querySelectorAll<HTMLButtonElement>('[data-pass-key]').forEach((chip) => {
      const pressed = activeFocusedPassKey !== null && chip.dataset.passKey === activeFocusedPassKey;
      chip.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    });
  }

  function syncPlanetChipSelection(): void {
    if (!planetChipsEl) return;
    planetChipsEl.querySelectorAll<HTMLButtonElement>('[data-planet-id]').forEach((chip) => {
      const pressed = activeFocusedPlanetId !== null && chip.dataset.planetId === activeFocusedPlanetId;
      chip.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    });
  }

  interface DiscoveredPlanet {
    planet: ProjectedPlanet;
    bestHour: number;
    alreadyUpNow: boolean;
  }

  function resolveTonightPlanets(controllerPlanets?: readonly ProjectedPlanet[]): {
    planets: DiscoveredPlanet[];
    isDarkSkyNow: boolean;
  } {
    const isDarkSkyNow = activeSolar.altitude < 3;
    const currentList =
      controllerPlanets && controllerPlanets.length > 0
        ? controllerPlanets
        : sky360
          ? sky360.getVisiblePlanets()
          : projectPlanets(resolveSkyDate(), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);

    const bestById = new Map<PlanetId, DiscoveredPlanet>();

    for (const hour of TONIGHT_SCAN_HOURS) {
      const scanDate = dateForBreckenridgeHour(hour);
      const sun = sunPosition(scanDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
      if (sun.altitude >= -6) continue;

      const projected = projectPlanets(scanDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
      for (const planet of projected) {
        if (planet.altitude < 12 || planet.elongationDeg < 12) continue;
        const existing = bestById.get(planet.id);
        if (!existing || planet.altitude > existing.planet.altitude) {
          bestById.set(planet.id, {
            planet,
            bestHour: hour,
            alreadyUpNow: false,
          });
        }
      }
    }

    if (isDarkSkyNow) {
      for (const planet of currentList) {
        if (planet.altitude < 6) continue;
        const currentHour = activePreviewHour ?? getBreckenridgeHour(resolveSkyDate());
        bestById.set(planet.id, {
          planet,
          bestHour: currentHour,
          alreadyUpNow: true,
        });
      }
    }

    const planets = Array.from(bestById.values()).sort(
      (a, b) => a.planet.magnitude - b.planet.magnitude
    );
    return { planets, isDarkSkyNow };
  }

  function renderPlanetChips(controllerPlanets?: readonly ProjectedPlanet[]): void {
    const { planets, isDarkSkyNow } = resolveTonightPlanets(controllerPlanets);

    if (planetGroupTitleEl) {
      planetGroupTitleEl.textContent = 'Planets Tonight';
    }
    if (planetGroupMetaEl) {
      planetGroupMetaEl.textContent = isDarkSkyNow ? activeSolar.phaseLabel : 'Dark-sky hours';
    }
    if (!planetChipsEl) return;

    const listKey = `${isDarkSkyNow ? 'dark' : 'day'}:${planets
      .map((entry) => `${entry.planet.id}@${entry.alreadyUpNow ? 'now' : entry.bestHour}`)
      .join(',')}`;
    if (listKey === lastPlanetListKey) {
      syncPlanetChipSelection();
      return;
    }
    lastPlanetListKey = listKey;

    if (planets.length === 0) {
      planetChipsEl.replaceChildren();
      const empty = document.createElement('span');
      empty.className = 'sunroom-sky-empty';
      empty.setAttribute('role', 'listitem');
      empty.textContent = 'No naked-eye planets clear of the sun tonight.';
      planetChipsEl.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const entry of planets) {
      const { planet, bestHour, alreadyUpNow } = entry;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'sunroom-sky-chip sunroom-sky-chip--planet';
      chip.dataset.planetId = planet.id;
      chip.setAttribute('role', 'listitem');
      chip.setAttribute('aria-pressed', activeFocusedPlanetId === planet.id ? 'true' : 'false');

      const glyph = planet.hasRings || planet.id === 'saturn' ? '🪐' : '✦';
      const altDeg = Math.round(planet.altitude);
      const dir = compassFromAzimuth(planet.azimuth);
      const bestHourStr = formatHour12(bestHour);
      chip.textContent = `${glyph} ${planet.name}`;
      chip.title = alreadyUpNow
        ? `Look at ${planet.name} (${altDeg}° ${dir}, mag ${planet.magnitude.toFixed(1)})`
        : `Jump to ${bestHourStr} and view ${planet.name} (${altDeg}° ${dir}, mag ${planet.magnitude.toFixed(1)})`;

      chip.addEventListener('click', () => {
        if (!sky360) return;

        activeFocusedPassKey = null;
        activeFocusedPlanetId = planet.id;
        syncPassChipSelection();
        sky360.clearFocusedPass();

        if (!alreadyUpNow) {
          activePreviewHour = bestHour;
          activePreviewDate = null;
          activeSolar = previewSolarHour(bestHour);
          lastAnnouncedPhase = activeSolar.phaseLabel;
          syncScrubberUi(bestHour, activeSolar);
          sky360.setSolarContext(dateForBreckenridgeHour(bestHour), activeSolar, true);
        }

        sky360.focusPlanet(planet.id);
        renderPlanetChips(sky360.getVisiblePlanets());
        syncPlanetChipSelection();

        playDialTick(1.08);
        if (alreadyUpNow) {
          sayPip(
            `Centered on ${planet.name} at ${altDeg}° ${dir} (mag ${planet.magnitude.toFixed(1)}).`
          );
        } else {
          sayPip(
            `Jumped to ${bestHourStr} dark sky — ${planet.name} shines at ${altDeg}° ${dir} (mag ${planet.magnitude.toFixed(1)}).`
          );
        }
      }, { signal });

      fragment.appendChild(chip);
    }

    planetChipsEl.replaceChildren(fragment);
  }

  function syncCompassUi(state: SkyWindow360ZoomState): void {
    const roundedAz = Math.round(state.viewAzimuth) % 360;
    if (headingBadge) {
      headingBadge.textContent = `${roundedAz}° ${state.compassLabel} · drag 360°`;
    }
    if (landmarkEl) {
      landmarkEl.textContent = state.landmarkLabel;
    }
    if (issOverheadBadge) {
      issOverheadBadge.hidden = !state.issOverhead;
    }
    if (telemetryPill) {
      if (state.hoveredTarget) {
        telemetryPill.textContent = `${state.hoveredTarget.name} · ${state.hoveredTarget.detail}`;
        telemetryPill.hidden = false;
      } else {
        telemetryPill.hidden = true;
        telemetryPill.textContent = '';
      }
    }
    if (typeof state.zoom === 'number') {
      if (zoomResetBtn) {
        zoomResetBtn.textContent = `${state.zoom.toFixed(1)}×`;
      }
      if (zoomOutBtn) {
        zoomOutBtn.disabled = state.zoom <= 0.86;
      }
      if (zoomInBtn) {
        zoomInBtn.disabled = state.zoom >= 1.84;
      }
    }

    syncDirButtons(state.viewAzimuth);
    renderPlanetChips(state.visiblePlanets);
  }

  function renderIssPassChips(
    passes: readonly VisiblePass[] = cachedIssPasses,
    source: SatelliteCatalogState['source'] = cachedPassSource
  ): void {
    cachedIssPasses = passes.slice();
    cachedPassSource = source;

    if (issPassesSourceEl) {
      issPassesSourceEl.textContent = source === 'fallback' ? 'Estimated orbit' : 'Live CelesTrak';
    }
    if (!issPassesListEl) return;

    const topPasses = cachedIssPasses.slice(0, 2);
    if (topPasses.length === 0) {
      issPassesListEl.replaceChildren();
      const empty = document.createElement('span');
      empty.className = 'sunroom-sky-empty';
      empty.setAttribute('role', 'listitem');
      empty.textContent = 'No visible ISS passes in the next 24h window.';
      issPassesListEl.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const pass of topPasses) {
      const key = getPassKey(pass);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'sunroom-sky-chip sunroom-sky-chip--iss';
      chip.dataset.passKey = key;
      chip.setAttribute('role', 'listitem');
      chip.setAttribute(
        'aria-pressed',
        activeFocusedPassKey === key ? 'true' : 'false'
      );

      const peakTimeStr = formatPassTime(pass.peakTime);
      const riseDir = compassFromAzimuth(pass.riseAz);
      const setDir = compassFromAzimuth(pass.setAz);
      const peakDeg = Math.round(pass.peakAlt);

      chip.textContent = `🛰 ISS · ${peakTimeStr} · ${peakDeg}° ${riseDir}→${setDir}`;
      chip.title = `${pass.label} pass peaking at ${peakDeg}° (${compassFromAzimuth(pass.peakAz)}) at ${peakTimeStr}`;

      chip.addEventListener('click', () => {
        const passHour = getBreckenridgeHour(pass.peakTime);
        activeFocusedPassKey = key;
        activeFocusedPlanetId = null;
        activePreviewHour = passHour;
        activePreviewDate = new Date(pass.peakTime.valueOf());
        activeSolar = previewSolarHour(passHour);
        lastAnnouncedPhase = activeSolar.phaseLabel;
        syncScrubberUi(passHour, activeSolar);
        syncPassChipSelection();
        syncPlanetChipSelection();

        if (sky360) {
          sky360.setSolarContext(activePreviewDate, activeSolar, true);
          sky360.focusPass(pass);
          renderPlanetChips(sky360.getVisiblePlanets());
        }

        playDialTick(1.1);
        sayPip(`Eyes on the sky — ${pass.label} peaking at ${peakDeg}° over Breckenridge!`);
      }, { signal });

      fragment.appendChild(chip);
    }

    issPassesListEl.replaceChildren(fragment);
  }

  function applyWeatherSnapshot(
    snapshot: BreckenridgeWeatherSnapshot | null,
    isOffline = false
  ): void {
    if (!snapshot) {
      if (weatherPill) {
        weatherPill.hidden = true;
        weatherPill.textContent = '';
      }
      if (weatherSummaryEl) {
        weatherSummaryEl.textContent = isOffline ? 'Unavailable offline' : 'Weather unavailable';
      }
      if (weatherTempEl) weatherTempEl.textContent = '—';
      if (weatherFeelsEl) weatherFeelsEl.textContent = '—';
      if (weatherHumidityEl) weatherHumidityEl.textContent = '—';
      if (weatherWindEl) weatherWindEl.textContent = '—';
      if (weatherRainEl) weatherRainEl.textContent = '—';
      if (weatherSunsetEl) {
        weatherSunsetEl.textContent = 'Unavailable';
        weatherSunsetEl.removeAttribute('title');
      }
      return;
    }

    activeWeatherSnapshot = snapshot;
    const nowMs = Date.now();
    const condLabel = formatWmoLabel(snapshot.weatherCode);
    const windDir = compass16FromAzimuth(snapshot.windDirection);
    const tempRounded = Math.round(snapshot.temperature);
    const feelsRounded = Math.round(snapshot.apparentTemperature);
    const humidityRounded = Math.round(snapshot.humidity);
    const windRounded = Math.round(snapshot.windSpeed);

    if (weatherPill) {
      weatherPill.textContent = `${tempRounded}°F · ${condLabel} · ${windRounded} mph ${windDir}`;
      weatherPill.hidden = false;
    }
    if (weatherSummaryEl) {
      weatherSummaryEl.textContent = isOffline
        ? `${tempRounded}°F · ${condLabel} (cached)`
        : `${tempRounded}°F · ${condLabel}`;
    }
    if (weatherTempEl) weatherTempEl.textContent = `${tempRounded}°F`;
    if (weatherFeelsEl) weatherFeelsEl.textContent = `${feelsRounded}°F`;
    if (weatherHumidityEl) weatherHumidityEl.textContent = `${humidityRounded}%`;
    if (weatherWindEl) weatherWindEl.textContent = `${windRounded} mph ${windDir}`;

    // Nearest hourly rain chance
    if (weatherRainEl) {
      let nearestHour: ForecastHour | null = null;
      let nearestDiff = Infinity;
      for (const h of snapshot.hourly) {
        const diff = Math.abs(h.at - nowMs);
        if (diff <= 65 * 60_000 && diff < nearestDiff && h.precipitationProbability !== null) {
          nearestDiff = diff;
          nearestHour = h;
        }
      }
      weatherRainEl.textContent =
        nearestHour && nearestHour.precipitationProbability !== null
          ? `${Math.round(nearestHour.precipitationProbability)}%`
          : '—';
    }

    // Sunset potential via src/scripts/sky/forecast.ts
    if (weatherSunsetEl) {
      const nextSunset = findNextSunsetAt(nowMs);
      const potential =
        nextSunset !== null ? assessSunsetPotential(snapshot.hourly, nextSunset) : null;
      if (nextSunset !== null && potential) {
        const sunsetTimeStr = formatPassTime(new Date(nextSunset));
        weatherSunsetEl.textContent = `${SUNSET_BAND_LABELS[potential.band]} · ${sunsetTimeStr}`;
        weatherSunsetEl.title = 'Cloud-layer estimate around sunset, not a visibility guarantee.';
      } else {
        weatherSunsetEl.textContent = 'Unavailable';
        weatherSunsetEl.removeAttribute('title');
      }
    }

    latestSkyWeather = {
      cloudCover: snapshot.cloudCover,
      weatherCode: snapshot.weatherCode,
      windSpeedMph: snapshot.windSpeed,
      windDirectionDeg: snapshot.windDirection,
      temperatureF: snapshot.temperature,
      isOffline,
    };
    sky360?.setWeather(latestSkyWeather);
  }

  async function refreshBreckenridgeWeather(forceFetch = false): Promise<void> {
    if (signal.aborted || !root.isConnected) return;

    const cached = readWeatherCache();
    if (cached) {
      applyWeatherSnapshot(cached, typeof navigator !== 'undefined' && navigator.onLine === false);
      if (!forceFetch && Date.now() - cached.observedAt < WEATHER_REFRESH_MS) {
        return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!cached && !activeWeatherSnapshot) {
        applyWeatherSnapshot(null, true);
      }
      return;
    }

    const fetchController = new AbortController();
    const onParentAbort = () => fetchController.abort();
    signal.addEventListener('abort', onParentAbort, { once: true });
    const timeoutId = window.setTimeout(() => fetchController.abort(), WEATHER_TIMEOUT_MS);

    try {
      const response = await fetch(breckenridgeWeatherUrl(), {
        signal: fetchController.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`Weather HTTP ${response.status}`);
      const payload: unknown = await response.json();
      if (signal.aborted || !root.isConnected) return;
      const parsed = parseOpenMeteoWeatherPayload(payload, Date.now());
      if (parsed) {
        writeWeatherCache(parsed);
        applyWeatherSnapshot(parsed, false);
      } else if (!cached && !activeWeatherSnapshot) {
        applyWeatherSnapshot(null, false);
      }
    } catch {
      if (signal.aborted || !root.isConnected) return;
      if (cached) {
        applyWeatherSnapshot(cached, true);
      } else if (activeWeatherSnapshot) {
        applyWeatherSnapshot(activeWeatherSnapshot, true);
      } else {
        applyWeatherSnapshot(null, typeof navigator !== 'undefined' && navigator.onLine === false);
      }
    } finally {
      window.clearTimeout(timeoutId);
      signal.removeEventListener('abort', onParentAbort);
    }
  }

  function pushSolarContextToSky(): void {
    if (!sky360) return;
    sky360.setSolarContext(resolveSkyDate(), activeSolar, isSkyLiveOrPreview(activeSolar));
  }

  const initialHour = getBreckenridgeHour();
  syncScrubberUi(initialHour, activeSolar);

  let showPaths = true;

  if (skyGlCanvas && skySceneCanvas) {
    void import('./sky-window-360')
      .then(({ createSkyWindow360 }) => {
        if (signal.aborted || !root.isConnected) return;
        sky360 = createSkyWindow360({
          skyCanvas: skyGlCanvas,
          sceneCanvas: skySceneCanvas,
          initialAzimuth: 270,
          onStateChange: (state) => {
            syncCompassUi(state);
          },
          onIssPassesLoaded: (passes, source) => {
            renderIssPassChips(passes, source);
          },
        });
        sky360.setShowCelestialPaths(showPaths);
        if (latestSkyWeather) {
          sky360.setWeather(latestSkyWeather);
        }
        pushSolarContextToSky();
        renderIssPassChips(sky360.getIssPasses(), 'fallback');
        renderPlanetChips(sky360.getVisiblePlanets());
        syncScrubberUi(activePreviewHour ?? getBreckenridgeHour(), activeSolar);
      })
      .catch(() => {
        // Degrade gracefully if 360° sky chunk fails to load
      });
  }

  const hasSkyV2 = Boolean(root.querySelector('[data-sky-v2-root]'));
  if (!hasSkyV2) {
    void refreshBreckenridgeWeather(false);
    weatherRefreshTimer = window.setInterval(() => {
      void refreshBreckenridgeWeather(true);
    }, WEATHER_REFRESH_MS);
    window.addEventListener('online', () => {
      void refreshBreckenridgeWeather(true);
    }, { signal });
  }

  let isExpanded = false;

  function getFocusableInOverlay(): HTMLElement[] {
    if (!windowWrap) return [];
    const selector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      'summary',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');
    return Array.from(windowWrap.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => !el.hidden && el.getClientRects().length > 0 && !el.closest('[hidden]')
    );
  }

  function syncFullscreenUi(): void {
    const isFs = Boolean(windowWrap && document.fullscreenElement === windowWrap);
    if (zoomGroupEl) {
      zoomGroupEl.hidden = !(isExpanded || isFs);
    }
    if (!fullscreenBtn) return;
    fullscreenBtn.setAttribute('aria-pressed', isFs ? 'true' : 'false');
    if (fullscreenLabelEl) {
      fullscreenLabelEl.textContent = isFs ? 'Exit Fullscreen' : 'Fullscreen';
    }
    fullscreenBtn.setAttribute(
      'aria-label',
      isFs ? 'Exit browser fullscreen' : 'Enter browser fullscreen'
    );
  }

  function setExpanded(next: boolean): void {
    if (!windowWrap || isExpanded === next) return;
    isExpanded = next;
    windowWrap.classList.toggle('is-expanded', next);
    document.documentElement.classList.toggle('is-sky-expanded', next);
    if (skyBackdrop) {
      skyBackdrop.hidden = !next;
    }
    if (next) {
      windowWrap.setAttribute('role', 'dialog');
      windowWrap.setAttribute('aria-modal', 'true');
      windowWrap.setAttribute('aria-label', 'Breckenridge Sky Window theater view');
      applyInertBackground(windowWrap, skyBackdrop);
    } else {
      windowWrap.removeAttribute('role');
      windowWrap.removeAttribute('aria-modal');
      windowWrap.removeAttribute('aria-label');
      releaseInertBackground();
      sky360?.resetZoom?.(true);
    }
    if (zoomGroupEl) {
      zoomGroupEl.hidden = !next;
    }
    if (expandBtn) {
      expandBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
      expandBtn.setAttribute(
        'aria-label',
        next
          ? 'Close theater view and return to sunroom workbench'
          : 'Expand Breckenridge Sky Window to theater view'
      );
      expandBtn.title = next
        ? 'Close theater view'
        : 'Expand Sky Window to big theater view';
    }
    if (expandIconEl) {
      expandIconEl.textContent = next ? '✕' : '⤢';
    }
    if (expandLabelEl) {
      expandLabelEl.textContent = next ? 'Close' : 'Expand';
    }
    if (fullscreenBtn) {
      fullscreenBtn.hidden = !(next && Boolean(document.fullscreenEnabled));
    }
    if (!next && document.fullscreenElement === windowWrap) {
      document.exitFullscreen().catch(() => {});
    }
    syncFullscreenUi();
    playDialTick(next ? 1.12 : 0.88);
    sayPip(
      next
        ? 'Big sky mode — drag 360°, scrub the sun, or hunt for the armadillo and opossum!'
        : 'Back to the sunroom workbench.'
    );
    if (next) {
      if (!windowWrap.contains(document.activeElement)) {
        expandBtn?.focus();
      }
    } else {
      expandBtn?.focus();
    }
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
  }

  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', () => {
      if (!sky360?.setZoom || !sky360?.getZoom) return;
      sky360.setZoom(sky360.getZoom() - 0.15, true);
      playDialTick(0.9);
    }, { signal });
  }

  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', () => {
      if (!sky360?.setZoom || !sky360?.getZoom) return;
      sky360.setZoom(sky360.getZoom() + 0.15, true);
      playDialTick(1.12);
    }, { signal });
  }

  if (zoomResetBtn) {
    zoomResetBtn.addEventListener('click', () => {
      if (!sky360?.resetZoom) return;
      sky360.resetZoom(true);
      playDialTick(0.95);
    }, { signal });
  }

  if (expandBtn && windowWrap) {
    expandBtn.addEventListener('click', () => {
      setExpanded(!isExpanded);
    }, { signal });
  }

  if (skyBackdrop) {
    skyBackdrop.addEventListener('click', () => {
      setExpanded(false);
    }, { signal });
  }

  document.addEventListener('keydown', (event) => {
    if (!isExpanded) return;
    if (event.key === 'Escape' && !document.fullscreenElement) {
      event.preventDefault();
      setExpanded(false);
      return;
    }
    if (event.key === 'Tab' && windowWrap) {
      const focusable = getFocusableInOverlay();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !windowWrap.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !windowWrap.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
  }, { signal });

  if (fullscreenBtn && windowWrap) {
    fullscreenBtn.addEventListener('click', () => {
      if (document.fullscreenElement === windowWrap) {
        document.exitFullscreen().catch(() => {});
      } else if (document.fullscreenEnabled && windowWrap.requestFullscreen) {
        windowWrap.requestFullscreen().catch(() => {});
      }
    }, { signal });
  }

  document.addEventListener('fullscreenchange', () => {
    syncFullscreenUi();
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
  }, { signal });

  for (const btn of dirButtons) {
    btn.addEventListener('click', () => {
      if (!sky360) return;
      activeFocusedPlanetId = null;
      syncPlanetChipSelection();

      const rawDir = btn.dataset.skyDir ?? '';
      if (rawDir === 'sun') {
        sky360.faceSun(true);
        playDialTick(1.0);
        sayPip(`Swung the sky view toward the Texas sun (${Math.round(activeSolar.azimuth)}°).`);
        return;
      }
      const dirDeg = Number.parseFloat(rawDir);
      if (Number.isFinite(dirDeg)) {
        sky360.setViewAzimuth(dirDeg, true);
        playDialTick(0.95);
      }
    }, { signal });
  }

  if (pathsToggleBtn) {
    pathsToggleBtn.setAttribute('aria-pressed', showPaths ? 'true' : 'false');
    pathsToggleBtn.addEventListener('click', () => {
      showPaths = !showPaths;
      pathsToggleBtn.setAttribute('aria-pressed', showPaths ? 'true' : 'false');
      sky360?.setShowCelestialPaths(showPaths);
      playDialTick(showPaths ? 1.08 : 0.88);
      sayPip(
        showPaths
          ? 'Showing the 24-hour Sun & Moon paths across the sky.'
          : 'Hid the 24-hour Sun & Moon arcs for an uncluttered sky.'
      );
    }, { signal });
  }

  if (scrubber) {
    scrubber.addEventListener('input', () => {
      const hour = Number.parseFloat(scrubber.value);
      if (!Number.isFinite(hour)) return;
      activeFocusedPassKey = null;
      activeFocusedPlanetId = null;
      activePreviewDate = null;
      activePreviewHour = hour;
      sky360?.clearFocusedPass();
      activeSolar = previewSolarHour(hour);
      syncScrubberUi(hour, activeSolar);
      syncPassChipSelection();
      syncPlanetChipSelection();
      playDialTick(1.05);
      if (activeSolar.phaseLabel !== lastAnnouncedPhase) {
        lastAnnouncedPhase = activeSolar.phaseLabel;
        if (activeSolar.resolved === 'night') {
          sayPip(`${activeSolar.phaseLabel} — Bortle-3 stars come out quick over Breckenridge.`);
        } else if (activeSolar.resolved === 'golden') {
          sayPip(`${activeSolar.phaseLabel} — long warm shadows across the workbench.`);
        } else {
          sayPip(`${activeSolar.phaseLabel} — crisp daylight across the desk.`);
        }
      }
      pushSolarContextToSky();
      renderPlanetChips(sky360?.getVisiblePlanets());
    }, { signal });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      activeFocusedPassKey = null;
      activeFocusedPlanetId = null;
      activePreviewDate = null;
      activePreviewHour = null;
      sky360?.clearFocusedPass();
      applySkyMode('live', true);
      activeSolar = getCurrentSolarState();
      lastAnnouncedPhase = activeSolar.phaseLabel;
      syncScrubberUi(getBreckenridgeHour(), activeSolar);
      syncPassChipSelection();
      syncPlanetChipSelection();
      playDialTick(0.8);
      sayPip('Back on live Breckenridge sky time.');
      pushSolarContextToSky();
      renderPlanetChips(sky360?.getVisiblePlanets());
    }, { signal });
  }

  window.addEventListener('tomfoolery:sky-change', (event) => {
    const detail = (event as CustomEvent<{ solar?: SolarState }>).detail;
    if (!detail?.solar) return;
    activeSolar = detail.solar;
    if (!detail.solar.isPreviewOverride) {
      activePreviewHour = null;
      activePreviewDate = null;
      activeFocusedPassKey = null;
      activeFocusedPlanetId = null;
      sky360?.clearFocusedPass();
      syncScrubberUi(getBreckenridgeHour(), activeSolar);
      syncPassChipSelection();
      syncPlanetChipSelection();
    }
    pushSolarContextToSky();
    renderPlanetChips(sky360?.getVisiblePlanets());
  }, { signal });

  // --- 3. Artifact 01: Interactive Latte Pour ---
  const pourTriggers = Array.from(root.querySelectorAll<HTMLElement>('[data-latte-pour]'));
  const foamPath = root.querySelector<SVGPathElement>('[data-latte-foam]');
  const cupSvg = root.querySelector<SVGSVGElement>('[data-latte-cup]');
  const designLabel = root.querySelector<HTMLElement>('[data-latte-design]');
  const coffeeCaption = root.querySelector<HTMLElement>('[data-latte-caption]');

  if (pourTriggers.length > 0 && foamPath) {
    let pourIdx = 0;
    const triggerPour = (event: Event) => {
      event.preventDefault();
      pourIdx = (pourIdx + 1) % LATTE_POURS.length;
      const next = LATTE_POURS[pourIdx];
      foamPath.setAttribute('d', next.path);
      if (designLabel) designLabel.textContent = next.name;
      if (coffeeCaption) coffeeCaption.textContent = next.caption;
      if (cupSvg && !prefersReducedMotion()) {
        cupSvg.classList.remove('is-swirling');
        void cupSvg.getBoundingClientRect();
        cupSvg.classList.add('is-swirling');
        if (swirlTimer) window.clearTimeout(swirlTimer);
        swirlTimer = window.setTimeout(() => {
          cupSvg.classList.remove('is-swirling');
        }, 460);
      }
      sayPip(next.pipNote);
    };

    for (const el of pourTriggers) {
      el.addEventListener('click', triggerPour, { signal });
      if (el.tagName.toLowerCase() === 'svg') {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') triggerPour(e);
        }, { signal });
      }
    }
  }

  // --- 4. Artifact 02: Sun-Lit Holo Pokémon Card ---
  const holoCardHost = root.querySelector<HTMLElement>('[data-holo-card]');
  const holoCardSurface = root.querySelector<HTMLElement>('[data-holo-surface]');
  if (
    holoCardHost
    && holoCardSurface
    && window.matchMedia('(pointer: fine)').matches
  ) {
    holoCardHost.addEventListener('pointermove', (event) => {
      if (prefersReducedMotion()) return;
      const rect = holoCardHost.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      const rx = ((0.5 - ny) * 14).toFixed(2);
      const ry = ((nx - 0.5) * 16).toFixed(2);
      holoCardSurface.style.setProperty('--rx', `${rx}deg`);
      holoCardSurface.style.setProperty('--ry', `${ry}deg`);
      holoCardSurface.style.setProperty('--gx', `${(nx * 100).toFixed(1)}%`);
      holoCardSurface.style.setProperty('--gy', `${(ny * 100).toFixed(1)}%`);
    }, { signal });

    holoCardHost.addEventListener('pointerleave', () => {
      holoCardSurface.style.setProperty('--rx', '0deg');
      holoCardSurface.style.setProperty('--ry', '0deg');
      holoCardSurface.style.setProperty('--gx', '50%');
      holoCardSurface.style.setProperty('--gy', '50%');
    }, { signal });
  }

  // --- 5. Artifact 03: Scrubbable Daily Snoopy Sketchbook ---
  const snoopyStage = root.querySelector<HTMLElement>('[data-snoopy-stage]');
  const snoopyImg = root.querySelector<HTMLImageElement>('[data-snoopy-img]');
  const snoopyCounter = root.querySelector<HTMLElement>('[data-snoopy-counter]');
  const snoopyPrev = root.querySelector<HTMLButtonElement>('[data-snoopy-prev]');
  const snoopyNext = root.querySelector<HTMLButtonElement>('[data-snoopy-next]');

  if (snoopyStage && snoopyImg) {
    let thumbs: SnoopyThumbItem[] = [];
    try {
      const parsed = JSON.parse(snoopyStage.dataset.snoopyThumbs ?? '[]');
      if (Array.isArray(parsed)) thumbs = parsed;
    } catch {
      thumbs = [];
    }

    const total = Number(snoopyStage.dataset.snoopyTotal || thumbs.length || 0);
    if (thumbs.length > 0) {
      let currentIdx = thumbs.length - 1;
      let isDragging = false;
      let lastScrubTime = 0;

      const preloadIndex = (idx: number) => {
        const item = thumbs[(idx + thumbs.length) % thumbs.length];
        if (!item?.thumbnail) return;
        const img = new Image();
        img.src = item.thumbnail;
      };

      const setFrame = (nextIdx: number, velocity = 1, withSound = true) => {
        const wrapped = ((nextIdx % thumbs.length) + thumbs.length) % thumbs.length;
        if (wrapped === currentIdx && withSound) return;
        currentIdx = wrapped;
        const item = thumbs[currentIdx];
        if (!item) return;
        snoopyImg.src = item.thumbnail;
        snoopyImg.alt = item.alt;
        if (snoopyCounter) {
          const num = item.displayNumber ?? item.index;
          snoopyCounter.textContent = `No. ${String(num).padStart(2, '0')} / ${total}`;
        }
        preloadIndex(currentIdx - 1);
        preloadIndex(currentIdx + 1);
        if (withSound) {
          playPaperFlick(velocity);
        }
      };

      if (snoopyPrev) {
        snoopyPrev.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          setFrame(currentIdx - 1, 1.0, true);
        }, { signal });
      }

      if (snoopyNext) {
        snoopyNext.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          setFrame(currentIdx + 1, 1.0, true);
        }, { signal });
      }

      const scrubFromPointer = (clientX: number) => {
        const rect = snoopyStage.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.max(0, Math.min(0.9999, (clientX - rect.left) / rect.width));
        const targetIdx = Math.floor(ratio * thumbs.length);
        if (targetIdx !== currentIdx) {
          const now = performance.now();
          const dt = Math.max(16, now - lastScrubTime);
          lastScrubTime = now;
          const velocity = Math.max(0.6, Math.min(2.2, 60 / dt));
          setFrame(targetIdx, velocity, true);
        }
      };

      snoopyStage.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if ((event.target as Element)?.closest('button')) return;
        isDragging = true;
        scrubFromPointer(event.clientX);
      }, { signal });

      snoopyStage.addEventListener('pointermove', (event) => {
        if ((event.target as Element)?.closest('button')) return;
        if (event.pointerType === 'mouse' || isDragging) {
          scrubFromPointer(event.clientX);
        }
      }, { signal });

      window.addEventListener('pointerup', () => {
        isDragging = false;
      }, { signal });
      window.addEventListener('pointercancel', () => {
        isDragging = false;
      }, { signal });
    }
  }
}
