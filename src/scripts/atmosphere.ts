/**
 * Site-wide Circadian Sky Atmosphere & Reactive Ambient Canvas.
 *
 * Uses the exact same Breckenridge, TX solar-elevation astronomy as Outside
 * (src/scripts/sky/astro.ts) to adapt the site's palette across
 * day (paper), golden hour (dusk), and Bortle-3 dark sky (night), with a
 * user-selectable override persisted in localStorage.
 */
import { sunPosition } from './sky/astro';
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

export const SKY_STORAGE_KEY = 'tomfoolery:sky-mode';
export const SKY_RESOLVED_STORAGE_KEY = 'tomfoolery:sky-resolved';

export type SkyMode = 'live' | 'paper' | 'golden' | 'night';
export type ResolvedSkyTheme = 'paper' | 'golden' | 'night';

const MODES: readonly SkyMode[] = ['live', 'paper', 'golden', 'night'];

let currentSolarState: SolarState | null = null;

export function computeBreckenridgeTheme(date: Date = new Date()): ResolvedSkyTheme {
  const { altitude } = sunPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
  if (altitude < -4) return 'night';
  if (altitude <= 10) return 'golden';
  return 'paper';
}

export function getSavedSkyMode(): SkyMode {
  try {
    const raw = localStorage.getItem(SKY_STORAGE_KEY);
    if (raw === 'live' || raw === 'paper' || raw === 'golden' || raw === 'night') {
      return raw;
    }
  } catch {
    // Ignore storage errors (private mode / sandboxed iframe).
  }
  return 'live';
}

export function resolveSkyTheme(mode: SkyMode, date: Date = new Date()): ResolvedSkyTheme {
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
    ? 'following the real sun over Breckenridge'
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
  persist: boolean,
  writeResolvedCache: boolean
): ResolvedSkyTheme {
  const solar = computeSolarState(
    new Date(),
    mode === 'live' ? undefined : { forcedTheme: mode }
  );
  const palette = computeSolarPalette(solar);
  const resolved = solar.resolved;
  currentSolarState = solar;

  if (persist) {
    try {
      localStorage.setItem(SKY_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }
  if (writeResolvedCache) {
    try {
      localStorage.setItem(SKY_RESOLVED_STORAGE_KEY, resolved);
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
  syncCanvas(resolved);
  window.dispatchEvent(
    new CustomEvent('tomfoolery:sky-change', { detail: { mode, resolved, solar } })
  );
  return resolved;
}

export function applySkyMode(mode: SkyMode, persist = true): ResolvedSkyTheme {
  return applySkyModeInternal(mode, persist, true);
}

export function getCurrentSolarState(): SolarState {
  if (currentSolarState) return currentSolarState;
  const mode = getSavedSkyMode();
  return computeSolarState(
    new Date(),
    mode === 'live' ? undefined : { forcedTheme: mode }
  );
}

export function previewSolarHour(hour: number | null): SolarState {
  const root = document.documentElement;
  if (hour === null) {
    delete root.dataset.skyPreview;
    const savedMode = getSavedSkyMode();
    applySkyModeInternal(savedMode, false, false);
    return getCurrentSolarState();
  }

  const clampedHour = Math.max(0, Math.min(24, hour));
  const previewDate = dateForBreckenridgeHour(clampedHour);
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
  syncCanvas(solar.resolved);
  window.dispatchEvent(
    new CustomEvent('tomfoolery:sky-change', {
      detail: { mode: savedMode, resolved: solar.resolved, solar },
    })
  );
  return solar;
}

// --- Reactive Ambient Canvas (Bortle-3 starfield in night, warm motes in golden) ---
interface Particle {
  x: number;
  y: number;
  r: number;
  a: number;
  twinkleSpeed: number;
  phase: number;
  vx: number;
  vy: number;
  depth: number;
}

let canvasRaf = 0;
let particles: Particle[] = [];
let pointerX = 0.5;
let pointerY = 0.5;
let smoothX = 0.5;
let smoothY = 0.5;
let activeTheme: ResolvedSkyTheme = 'paper';
let canvasEl: HTMLCanvasElement | null = null;
let installed = false;
let appliedOnSwap = false;
let suspendCount = 0;

/**
 * Temporarily suspend the ambient site-wide particle canvas when an opaque
 * full-viewport sky theater or standalone `/sky/` page covers it (ref-counted).
 */
export function suspendAtmosphereCanvas(suspended: boolean): void {
  suspendCount = Math.max(0, suspendCount + (suspended ? 1 : -1));
  if (suspendCount > 0) {
    stopLoop();
  } else if (canvasEl && activeTheme !== 'paper' && !document.hidden) {
    startLoop();
  }
}

function seedParticles(w: number, h: number, theme: ResolvedSkyTheme): Particle[] {
  const count = theme === 'night' ? Math.min(90, Math.max(40, Math.round((w * h) / 18000))) : 28;
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: theme === 'night' ? 0.6 + Math.random() * 1.4 : 1.0 + Math.random() * 1.8,
      a: theme === 'night' ? 0.2 + Math.random() * 0.6 : 0.08 + Math.random() * 0.14,
      twinkleSpeed: 0.4 + Math.random() * 1.2,
      phase: Math.random() * Math.PI * 2,
      vx: theme === 'night' ? (Math.random() - 0.5) * 0.03 : 0.08 + Math.random() * 0.14,
      vy: theme === 'night' ? (Math.random() - 0.5) * 0.02 : -0.05 - Math.random() * 0.08,
      depth: 0.3 + Math.random() * 0.7,
    });
  }
  return out;
}

function resizeCanvas() {
  if (!canvasEl) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvasEl.width = Math.round(w * dpr);
  canvasEl.height = Math.round(h * dpr);
  canvasEl.style.width = `${w}px`;
  canvasEl.style.height = `${h}px`;
  const ctx = canvasEl.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (activeTheme !== 'paper') {
    particles = seedParticles(w, h, activeTheme);
  }
}

function stopLoop() {
  if (canvasRaf) {
    cancelAnimationFrame(canvasRaf);
    canvasRaf = 0;
  }
  if (canvasEl) {
    const ctx = canvasEl.getContext('2d');
    ctx?.clearRect(0, 0, canvasEl.width, canvasEl.height);
  }
}

function startLoop() {
  if (suspendCount > 0 || canvasRaf || !canvasEl || activeTheme === 'paper' || document.hidden) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    drawStaticFrame();
    return;
  }
  const tick = (ts: number) => {
    if (!canvasEl || document.hidden || activeTheme === 'paper') {
      canvasRaf = 0;
      return;
    }
    const ctx = canvasEl.getContext('2d');
    if (!ctx) {
      canvasRaf = 0;
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    smoothX += (pointerX - smoothX) * 0.05;
    smoothY += (pointerY - smoothY) * 0.05;
    const ox = (smoothX - 0.5) * 22;
    const oy = (smoothY - 0.5) * 16 - (window.scrollY * 0.03);

    ctx.clearRect(0, 0, w, h);
    const t = ts * 0.001;
    const isNight = activeTheme === 'night';

    for (const p of particles) {
      p.x = (p.x + p.vx + w) % w;
      p.y = (p.y + p.vy + h) % h;
      const px = ((p.x + ox * p.depth) % w + w) % w;
      const py = ((p.y + oy * p.depth) % h + h) % h;
      const alpha = p.a * (0.65 + 0.35 * Math.sin(t * p.twinkleSpeed + p.phase));
      ctx.fillStyle = isNight
        ? `rgba(244, 232, 206, ${alpha.toFixed(3)})`
        : `rgba(194, 120, 58, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    canvasRaf = requestAnimationFrame(tick);
  };
  canvasRaf = requestAnimationFrame(tick);
}

function drawStaticFrame() {
  if (!canvasEl || activeTheme === 'paper') return;
  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);
  const isNight = activeTheme === 'night';
  for (const p of particles) {
    ctx.fillStyle = isNight
      ? `rgba(244, 232, 206, ${(p.a * 0.7).toFixed(3)})`
      : `rgba(194, 120, 58, ${(p.a * 0.7).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function syncCanvas(theme: ResolvedSkyTheme) {
  activeTheme = theme;
  canvasEl = document.getElementById('atmosphere-canvas') as HTMLCanvasElement | null;
  if (!canvasEl) return;
  stopLoop();
  if (theme === 'paper' || suspendCount > 0) return;
  resizeCanvas();
  startLoop();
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

  window.addEventListener('pointermove', (e) => {
    if (window.innerWidth > 0 && window.innerHeight > 0) {
      pointerX = e.clientX / window.innerWidth;
      pointerY = e.clientY / window.innerHeight;
    }
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (activeTheme !== 'paper') {
      resizeCanvas();
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        drawStaticFrame();
      }
    }
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (activeTheme !== 'paper' && suspendCount === 0) startLoop();
  });

  document.addEventListener('astro:before-swap', () => {
    stopLoop();
    canvasEl = null;
  });

  document.addEventListener('astro:after-swap', () => {
    const m = getSavedSkyMode();
    applySkyMode(m, false);
    bindSkyToggles();
    appliedOnSwap = true;
  });
}
