/**
 * Site-wide Circadian Sky Atmosphere.
 *
 * Uses the exact same Breckenridge, TX solar-elevation astronomy as Outside
 * (src/scripts/sky/astro.ts) to adapt the site's palette across
 * day (paper), golden hour (dusk), and Bortle-3 dark sky (night), at the hour
 * the visitor's own clock reads. They can pick another sky for a while.
 */
import { sunPosition } from './sky/astro';
import { skyDate } from './sky/visitor-clock';
import {
  applySolarTokens,
  computeSolarPalette,
  computeSolarState,
  dateForBreckenridgeHour,
  type SolarState,
} from './solar-engine';

import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from './sky/observer';
export { BRECKENRIDGE_LAT, BRECKENRIDGE_LON };
export type { SolarState };

/** The sky picked by hand and when, as "night 1798130000000". The head of Layout.astro reads it too. */
export const SKY_PICK_KEY = 'tomfoolery:sky-pick';
/** After this long a pick is forgotten, so nobody comes back to last night's sky. */
export const SKY_PICK_MS = 60 * 60_000;

export type SkyMode = 'live' | 'paper' | 'golden' | 'night';
export type ResolvedSkyTheme = 'paper' | 'golden' | 'night';

const MODES: readonly SkyMode[] = ['live', 'paper', 'golden', 'night'];

let currentSolarState: SolarState | null = null;

export function computeBreckenridgeTheme(date: Date = skyDate()): ResolvedSkyTheme {
  const { altitude } = sunPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
  if (altitude < -4) return 'night';
  if (altitude <= 10) return 'golden';
  return 'paper';
}

export function getSavedSkyMode(): SkyMode {
  try {
    const [mode, at] = (sessionStorage.getItem(SKY_PICK_KEY) ?? '').split(' ');
    if ((mode === 'paper' || mode === 'golden' || mode === 'night') && Date.now() - Number(at) < SKY_PICK_MS) {
      return mode;
    }
  } catch {
    // Ignore storage errors (private mode / sandboxed iframe).
  }
  return 'live';
}

export function resolveSkyTheme(mode: SkyMode, date: Date = skyDate()): ResolvedSkyTheme {
  return mode === 'live' ? computeBreckenridgeTheme(date) : mode;
}

export function nextSkyMode(mode: SkyMode): SkyMode {
  const idx = MODES.indexOf(mode);
  return MODES[(idx + 1) % MODES.length];
}

export function skyModeLabel(mode: SkyMode, resolved: ResolvedSkyTheme): string {
  if (mode === 'live') {
    const glyph = resolved === 'night' ? '☾' : resolved === 'golden' ? '◐' : '☀';
    return `${glyph} sky`;
  }
  if (mode === 'night') return '☾ night';
  if (mode === 'golden') return '◐ dusk';
  return '☀ day';
}

/** The header's sky sign: where the sun is on its arc, and what that is called. */
function updateSkyToggleButtons(mode: SkyMode, solar: SolarState): void {
  const rising = solar.azimuth < 180;
  const when = solar.resolved === 'golden' && rising ? 'dawn' : solar.resolved;
  const word = when === 'paper' ? 'day' : when === 'golden' ? 'dusk' : when;
  // A quarter circle from the horizon to the top, up the left side and down the right.
  const climb = Math.min(1, Math.max(0, solar.altitude / 60)) * (Math.PI / 2);
  const x = 20 + 15 * Math.cos(climb) * (rising ? -1 : 1);
  const y = 21 - 15 * Math.sin(climb);
  const how = mode === 'live' && !solar.isPreviewOverride
    ? 'following your clock'
    : 'picked by hand';
  const name = `${word[0].toUpperCase()}${word.slice(1)}, ${how}. Change the time of day`;
  document.querySelectorAll<HTMLButtonElement>('[data-sky-toggle]').forEach((btn) => {
    btn.dataset.when = when;
    btn.style.setProperty('--sun-x', `${x.toFixed(1)}px`);
    btn.style.setProperty('--sun-y', `${y.toFixed(1)}px`);
    btn.setAttribute('aria-label', name);
    btn.title = name;
  });
}

function applySkyModeInternal(
  mode: SkyMode,
  persist: boolean
): ResolvedSkyTheme {
  const solar = computeSolarState(
    skyDate(),
    mode === 'live' ? undefined : { forcedTheme: mode }
  );
  const palette = computeSolarPalette(solar);
  const resolved = solar.resolved;
  currentSolarState = solar;

  if (persist) {
    try {
      sessionStorage.setItem(SKY_PICK_KEY, `${mode} ${Date.now()}`);
    } catch {
      // ignore
    }
  }

  const root = document.documentElement;
  delete root.dataset.skyPreview;
  root.dataset.skyMode = mode;
  root.dataset.skyTheme = resolved;
  applySolarTokens(root, solar, palette);

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = palette.themeColorHex;

  updateSkyToggleButtons(mode, solar);
  window.dispatchEvent(
    new CustomEvent('tomfoolery:sky-change', { detail: { mode, resolved, solar } })
  );
  return resolved;
}

export function applySkyMode(mode: SkyMode, persist = true): ResolvedSkyTheme {
  return applySkyModeInternal(mode, persist);
}

export function getCurrentSolarState(): SolarState {
  if (currentSolarState) return currentSolarState;
  const mode = getSavedSkyMode();
  return computeSolarState(
    skyDate(),
    mode === 'live' ? undefined : { forcedTheme: mode }
  );
}

export function previewSolarHour(hour: number | null): SolarState {
  const root = document.documentElement;
  if (hour === null) {
    delete root.dataset.skyPreview;
    const savedMode = getSavedSkyMode();
    applySkyModeInternal(savedMode, false);
    return getCurrentSolarState();
  }

  const clampedHour = Math.max(0, Math.min(24, hour));
  const previewDate = dateForBreckenridgeHour(clampedHour, skyDate());
  const solar = computeSolarState(previewDate, { isPreviewOverride: true });
  const palette = computeSolarPalette(solar);
  currentSolarState = solar;

  const savedMode = getSavedSkyMode();
  root.dataset.skyTheme = solar.resolved;
  root.dataset.skyPreview = 'true';
  applySolarTokens(root, solar, palette);

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = palette.themeColorHex;

  updateSkyToggleButtons(savedMode, solar);
  window.dispatchEvent(
    new CustomEvent('tomfoolery:sky-change', {
      detail: { mode: savedMode, resolved: solar.resolved, solar },
    })
  );
  return solar;
}

// --- The weather behind the page (styles/weather.css) ---
let installed = false;
let appliedOnSwap = false;
let suspendCount = 0;
let shootTimer = 0;

/**
 * Temporarily stop the sky's weather when an opaque full-viewport sky theater
 * or standalone `/sky/` page covers it (ref-counted).
 */
export function suspendAtmosphereCanvas(suspended: boolean): void {
  suspendCount = Math.max(0, suspendCount + (suspended ? 1 : -1));
}

/** One shooting star, somewhere off to the side of what is on screen. */
function shoot(): void {
  const star = document.querySelector<HTMLElement>('.weather b');
  if (!star?.animate) return;
  const leftward = Math.random() < 0.5;
  const w = document.documentElement.clientWidth;
  const x = w * (leftward ? 0.62 + Math.random() * 0.34 : 0.04 + Math.random() * 0.34);
  const y = window.scrollY + window.innerHeight * (0.12 + Math.random() * 0.5);
  const run = leftward ? -1 : 1;
  const far = 180 + Math.random() * 160;
  star.style.left = `${x}px`;
  star.style.top = `${y}px`;
  star.style.rotate = `${leftward ? 152 : 28}deg`;
  star.animate(
    [
      { translate: '0 0', opacity: 0, scale: '0.2 1' },
      { opacity: 1, scale: '1 1', offset: 0.3 },
      { translate: `${run * far * 0.88}px ${far * 0.47}px`, opacity: 0, scale: '0.5 1' },
    ],
    { duration: 900, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
  );
}

/** Now and then at night, while someone is looking. */
function waitForStar(first = false): void {
  clearTimeout(shootTimer);
  shootTimer = window.setTimeout(() => {
    if (
      !document.hidden &&
      suspendCount === 0 &&
      document.documentElement.dataset.skyTheme === 'night' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      shoot();
    }
    waitForStar();
  }, first ? 3500 : 9000 + Math.random() * 14000);
}

/** A change the visitor asked for: the new light washes over the page. */
export function turnSky(mode: SkyMode): void {
  const root = document.documentElement;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const same = resolveSkyTheme(mode) === root.dataset.skyTheme;
  if (still || same || !document.startViewTransition) {
    applySkyMode(mode, true);
    return;
  }
  root.classList.add('is-sky-turning');
  document
    .startViewTransition(() => {
      applySkyMode(mode, true);
    })
    .finished.finally(() => root.classList.remove('is-sky-turning'));
}

function bindSkyToggles() {
  document.querySelectorAll<HTMLButtonElement>('[data-sky-toggle]').forEach((btn) => {
    if (btn.dataset.skyBound) return;
    btn.dataset.skyBound = 'true';
    btn.addEventListener('click', () => {
      const current = getSavedSkyMode();
      const next = nextSkyMode(current);
      turnSky(next);
      window.dispatchEvent(new CustomEvent('tomfoolery:sky-picked', { detail: next }));
    });
  });
}

export function initAtmosphere() {
  if (appliedOnSwap) {
    appliedOnSwap = false;
    bindSkyToggles();
    return;
  }
  const mode = getSavedSkyMode();
  applySkyMode(mode, false);
  bindSkyToggles();

  if (installed) return;
  installed = true;

  waitForStar(true);

  // A page left open, or a tab come back to, keeps up with the clock.
  const keepUp = () => {
    if (!document.hidden && !document.documentElement.dataset.skyPreview) applySkyMode(getSavedSkyMode(), false);
  };
  document.addEventListener('visibilitychange', keepUp);
  window.setInterval(keepUp, 5 * 60_000);

  document.addEventListener('astro:after-swap', () => {
    const m = getSavedSkyMode();
    applySkyMode(m, false);
    bindSkyToggles();
    appliedOnSwap = true;
  });
}
