import {
  getCurrentSolarState,
  previewSolarHour,
  type SolarState,
} from '../atmosphere';
import { dateForBreckenridgeHour } from '../solar-engine';
import { playDialTick, playPaperFlick } from '../foley';
import {
  createSkyWindow360,
  type SatelliteFilterMode,
  type SkyWindow360Controller,
  type SkyWindow360State,
} from './sky-window-360';
import type { SatelliteCatalogState, VisiblePass } from '../sky/satellites';

interface StampMotto {
  line1: string;
  line2: string;
  glyph: string;
  angle: number;
}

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

const STAMP_MOTTOS: readonly StampMotto[] = [
  { line1: 'FIELD NOTES', line2: 'NO. 001', glyph: '✳', angle: -5 },
  { line1: 'DARK SKY', line2: 'BORTLE 3', glyph: '✦', angle: -3 },
  { line1: 'ESPRESSO', line2: 'CALIBRATED', glyph: '☕', angle: -7 },
  { line1: 'CERTIFIED', line2: 'TOMFOOLERY', glyph: '✷', angle: -4 },
  { line1: 'SCOUT & THEO', line2: 'APPROVED', glyph: '🐾', angle: -6 },
];

const LATTE_POURS: readonly LattePourDesign[] = [
  {
    name: 'Rosetta',
    path: 'M90 76c12-10 32-10 44 0-13 8-31 8-44 0Zm8 0c7-5 21-5 28 0-8 5-20 5-28 0Zm14-11v20',
    caption: 'Rosetta pour · ceramic & crema rituals.',
    pipNote: 'Fresh rosetta on the bench. Espresso machine is warm and Scout is hoping for crumbs.',
  },
  {
    name: 'Heart',
    path: 'M112 85c-18-7-22-17-11-20 6-2 11 3 11 7 0-4 5-9 11-7 11 3 7 13-11 20Z',
    caption: 'Monk’s head heart · steamed milk & steady hands.',
    pipNote: 'Monk’s head heart—clean crema contrast. Theo barely blinked from the warm router.',
  },
  {
    name: 'Tulip',
    path: 'M112 65c-15 2-18 14 0 21 18-7 15-19 0-21Zm-9 5c-6 4-4 10 9 13 13-3 15-9 9-13m-9-6v22',
    caption: 'Three-tier tulip · morning pour at the bench.',
    pipNote: 'Three-tier tulip! Next stop is the full fluid latte cup inside the Coffee gallery.',
  },
  {
    name: 'Snoopy',
    path: 'M98 78c0-7 8-12 16-11 6 1 11 5 11 9 0 4-5 7-11 7-6 0-16-1-16-5Zm19-7c4-1 7 2 6 6m-14-3a1.5 1.5 0 1 0 0 .1Zm-10 3c-4 1-6 5-3 7',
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
  'Try dragging the Texas sun slider under the window to watch the room shadows shift.',
  'Everything on this desk opens into a real room. Pick up whatever catches the light.',
  'Bortle-3 skies out here in Breckenridge mean the Milky Way shows up right on cue after dusk.',
];

const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const COMPASS_WORDS: Record<string, string> = {
  N: 'north',
  NE: 'northeast',
  E: 'east',
  SE: 'southeast',
  S: 'south',
  SW: 'southwest',
  W: 'west',
  NW: 'northwest',
};

let cleanupController: AbortController | null = null;
let sky360: SkyWindow360Controller | null = null;
let stampTimer = 0;
let swirlTimer = 0;
let waveTimer = 0;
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

function angularDistanceDeg(a: number, b: number): number {
  const diff = ((((a - b) % 360) + 540) % 360) - 180;
  return Math.abs(diff);
}

function getPassKey(pass: VisiblePass): string {
  return `${pass.sat.id}:${pass.peakTime.valueOf()}`;
}

export function teardownSunroomWorkbench(): void {
  if (sky360) {
    sky360.destroy();
    sky360 = null;
  }
  if (stampTimer) {
    window.clearTimeout(stampTimer);
    stampTimer = 0;
  }
  if (swirlTimer) {
    window.clearTimeout(swirlTimer);
    swirlTimer = 0;
  }
  if (waveTimer) {
    window.clearTimeout(waveTimer);
    waveTimer = 0;
  }
  if (cleanupController) {
    cleanupController.abort();
    cleanupController = null;
  }
}

export function initSunroomWorkbench(): void {
  teardownSunroomWorkbench();

  const root = document.querySelector<HTMLElement>('[data-sunroom-workbench]');
  if (!root) return;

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

  // --- 1. Hero Field Stamp ---
  const stampBtn = root.querySelector<HTMLButtonElement>('[data-hero-stamp]');
  if (stampBtn) {
    let stampIdx = 0;
    const l1 = stampBtn.querySelector<HTMLElement>('[data-stamp-line1]');
    const l2 = stampBtn.querySelector<HTMLElement>('[data-stamp-line2]');
    const glyph = stampBtn.querySelector<HTMLElement>('[data-stamp-glyph]');

    stampBtn.addEventListener('click', () => {
      stampIdx = (stampIdx + 1) % STAMP_MOTTOS.length;
      const next = STAMP_MOTTOS[stampIdx];
      if (l1) l1.textContent = next.line1;
      if (l2) l2.textContent = next.line2;
      if (glyph) glyph.textContent = next.glyph;

      if (prefersReducedMotion()) {
        stampBtn.style.transform = `rotate(${next.angle}deg)`;
      } else {
        stampBtn.style.transform = `rotate(${next.angle}deg) scale(0.9)`;
        if (stampTimer) window.clearTimeout(stampTimer);
        stampTimer = window.setTimeout(() => {
          stampBtn.style.transform = `rotate(${next.angle}deg) scale(1)`;
        }, 120);
      }
      sayPip(`Stamped: ${next.line1} · ${next.line2}.`);
    }, { signal });
  }

  // --- 2. Live 360° Breckenridge Sky Window, Compass Sill & Satellite Passes ---
  const skyGlCanvas = root.querySelector<HTMLCanvasElement>('[data-sky-gl]');
  const skySceneCanvas = root.querySelector<HTMLCanvasElement>('[data-sky-window]');
  const skyBadge = root.querySelector<HTMLElement>('[data-sky-window-badge]');
  const headingBadge = root.querySelector<HTMLElement>('[data-sky-heading-badge]');
  const telemetryPill = root.querySelector<HTMLElement>('[data-sat-telemetry]');
  const sillCaption = root.querySelector<HTMLElement>('[data-sky-sill-caption]');
  const dirButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sky-dir]'));
  const satFilterBtn = root.querySelector<HTMLButtonElement>('[data-sat-filter-toggle]');
  const satFilterLabel = root.querySelector<HTMLElement>('[data-sat-filter-label]');
  const satCountBadge = root.querySelector<HTMLElement>('[data-sat-count]');
  const passesTitleEl = root.querySelector<HTMLElement>('.sunroom-passes__title');
  const passesListEl = root.querySelector<HTMLElement>('[data-sat-passes-list]');
  const passesSourceEl = root.querySelector<HTMLElement>('[data-sat-passes-source]');
  const scrubber = root.querySelector<HTMLInputElement>('[data-solar-scrubber]');
  const readout = root.querySelector<HTMLElement>('[data-solar-readout]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-solar-reset]');

  let activeSolar: SolarState = getCurrentSolarState();
  let activePreviewHour: number | null = null;
  let activePreviewDate: Date | null = null;
  let lastAnnouncedPhase = activeSolar.phaseLabel;
  let satFilterMode: SatelliteFilterMode = 'all';
  let activeFocusedPassKey: string | null = null;
  let cachedPasses: VisiblePass[] = [];
  let cachedPassSource: SatelliteCatalogState['source'] = 'fallback';

  function isSkyLiveOrPreview(solar: SolarState): boolean {
    return solar.isPreviewOverride || document.documentElement.dataset.skyMode === 'live';
  }

  function resolveSkyDate(): Date {
    if (activePreviewDate) return activePreviewDate;
    if (activePreviewHour !== null) return dateForBreckenridgeHour(activePreviewHour);
    return new Date();
  }

  function syncDirButtons(viewAzimuth: number): void {
    for (const btn of dirButtons) {
      const rawDir = btn.dataset.skyDir ?? '';
      let isPressed = false;
      if (rawDir === 'sun') {
        isPressed = angularDistanceDeg(viewAzimuth, activeSolar.azimuth) < 10;
      } else {
        const dirDeg = Number.parseFloat(rawDir);
        if (Number.isFinite(dirDeg)) {
          isPressed = angularDistanceDeg(viewAzimuth, dirDeg) < 12;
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
      resetBtn.hidden = !solar.isPreviewOverride;
    }
    if (sky360) {
      syncDirButtons(sky360.getViewAzimuth());
    }
  }

  function syncCompassUi(state: SkyWindow360State): void {
    const roundedAz = Math.round(state.viewAzimuth) % 360;
    if (headingBadge) {
      headingBadge.textContent = `${roundedAz}° ${state.compassLabel} · drag 360°`;
    }
    if (sillCaption) {
      const dirWord = COMPASS_WORDS[state.compassLabel] ?? state.compassLabel;
      sillCaption.textContent = `Facing ${dirWord} over Breckenridge oak country — drag sky to look 360°`;
    }
    if (satCountBadge) {
      satCountBadge.textContent = String(state.activeSatCount);
    }
    if (telemetryPill) {
      if (state.hoveredSat) {
        const sat = state.hoveredSat;
        const satDir = compassFromAzimuth(sat.azimuth);
        const litStr = sat.sunlit ? 'sunlit' : 'in shadow';
        telemetryPill.textContent = `🛰 ${sat.name} · ${Math.round(sat.altitude)}° ${satDir} · ${sat.rangeKm} km · ${litStr}`;
        telemetryPill.hidden = false;
      } else {
        telemetryPill.hidden = true;
        telemetryPill.textContent = '';
      }
    }

    syncDirButtons(state.viewAzimuth);
  }

  function syncPassChipSelection(): void {
    if (!passesListEl) return;
    passesListEl.querySelectorAll<HTMLButtonElement>('[data-pass-key]').forEach((chip) => {
      const pressed = activeFocusedPassKey !== null && chip.dataset.passKey === activeFocusedPassKey;
      chip.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    });
  }

  function renderPassChips(
    passes: readonly VisiblePass[] = cachedPasses,
    source: SatelliteCatalogState['source'] = cachedPassSource
  ): void {
    cachedPasses = passes.slice();
    cachedPassSource = source;

    if (passesTitleEl) {
      passesTitleEl.textContent =
        satFilterMode === 'iss'
          ? 'Visible ISS passes over Breckenridge'
          : 'Visible passes over Breckenridge';
    }
    if (passesSourceEl) {
      passesSourceEl.textContent = source === 'fallback' ? 'Estimated orbit' : 'Live CelesTrak';
    }
    if (!passesListEl) return;

    const visiblePool =
      satFilterMode === 'iss'
        ? cachedPasses.filter((pass) => pass.sat.category === 'iss')
        : cachedPasses;
    const topPasses = visiblePool.slice(0, 4);
    if (topPasses.length === 0) {
      passesListEl.replaceChildren();
      const empty = document.createElement('span');
      empty.className = 'sunroom-passes__empty';
      empty.textContent =
        satFilterMode === 'iss'
          ? 'No ISS passes in the next 24h window.'
          : 'No bright passes in the next 24h window.';
      passesListEl.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const pass of topPasses) {
      const key = getPassKey(pass);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'sunroom-pass-chip';
      chip.dataset.passKey = key;
      chip.setAttribute('role', 'listitem');
      chip.setAttribute(
        'aria-pressed',
        activeFocusedPassKey === key ? 'true' : 'false'
      );

      const peakTimeStr = formatPassTime(pass.peakTime);
      const riseDir = compassFromAzimuth(pass.riseAz);
      const setDir = compassFromAzimuth(pass.setAz);
      const prefix = pass.sat.category === 'iss' ? '🛰 ' : '';
      const peakDeg = Math.round(pass.peakAlt);

      chip.textContent = `${prefix}${pass.label} · ${peakTimeStr} · ${peakDeg}° ${riseDir}→${setDir}`;
      chip.title = `${pass.label} pass peaking at ${peakDeg}° (${compassFromAzimuth(pass.peakAz)}) at ${peakTimeStr}`;

      chip.addEventListener('click', () => {
        const passHour = getBreckenridgeHour(pass.peakTime);
        activeFocusedPassKey = key;
        activePreviewHour = passHour;
        activePreviewDate = new Date(pass.peakTime.valueOf());
        activeSolar = previewSolarHour(passHour);
        lastAnnouncedPhase = activeSolar.phaseLabel;
        syncScrubberUi(passHour, activeSolar);
        syncPassChipSelection();

        if (sky360) {
          sky360.setSolarContext(activePreviewDate, activeSolar, true);
          sky360.focusPass(pass);
        }

        playDialTick(1.1);
        sayPip(`Eyes on the sky — ${pass.label} peaking at ${peakDeg}° over Breckenridge!`);
      }, { signal });

      fragment.appendChild(chip);
    }

    passesListEl.replaceChildren(fragment);
  }

  function pushSolarContextToSky(): void {
    if (!sky360) return;
    sky360.setSolarContext(resolveSkyDate(), activeSolar, isSkyLiveOrPreview(activeSolar));
  }

  const initialHour = getBreckenridgeHour();
  syncScrubberUi(initialHour, activeSolar);

  if (skyGlCanvas && skySceneCanvas) {
    sky360 = createSkyWindow360({
      skyCanvas: skyGlCanvas,
      sceneCanvas: skySceneCanvas,
      initialAzimuth: 180,
      onStateChange: (state) => {
        syncCompassUi(state);
      },
      onPassesLoaded: (passes, source) => {
        renderPassChips(passes, source);
      },
    });
    pushSolarContextToSky();
    renderPassChips(sky360.getPasses(), 'fallback');
  }

  for (const btn of dirButtons) {
    btn.addEventListener('click', () => {
      if (!sky360) return;
      const rawDir = btn.dataset.skyDir ?? '';
      if (rawDir === 'sun') {
        sky360.faceSun(true);
        playDialTick(1.0);
        sayPip(`Swung the window toward the Texas sun (${Math.round(activeSolar.azimuth)}°).`);
        return;
      }
      const dirDeg = Number.parseFloat(rawDir);
      if (Number.isFinite(dirDeg)) {
        sky360.setViewAzimuth(dirDeg, true);
        playDialTick(0.95);
      }
    }, { signal });
  }

  if (satFilterBtn) {
    satFilterBtn.addEventListener('click', () => {
      satFilterMode = satFilterMode === 'all' ? 'iss' : 'all';
      const isIssOnly = satFilterMode === 'iss';
      satFilterBtn.setAttribute('aria-pressed', isIssOnly ? 'true' : 'false');
      if (satFilterLabel) {
        satFilterLabel.textContent = isIssOnly ? '🛰 ISS only' : '🛰 All visible';
      }
      if (isIssOnly && activeFocusedPassKey) {
        const focused = cachedPasses.find((p) => getPassKey(p) === activeFocusedPassKey);
        if (focused && focused.sat.category !== 'iss') {
          activeFocusedPassKey = null;
          sky360?.clearFocusedPass();
        }
      }
      sky360?.setSatelliteFilter(satFilterMode);
      renderPassChips();
      playDialTick(isIssOnly ? 1.15 : 0.9);
      sayPip(
        isIssOnly
          ? 'Filtered the sky tracker to ISS (Zarya) only.'
          : 'Showing all bright satellites crossing Breckenridge.'
      );
    }, { signal });
  }

  if (scrubber) {
    scrubber.addEventListener('input', () => {
      const hour = Number.parseFloat(scrubber.value);
      if (!Number.isFinite(hour)) return;
      activeFocusedPassKey = null;
      activePreviewDate = null;
      activePreviewHour = hour;
      sky360?.clearFocusedPass();
      activeSolar = previewSolarHour(hour);
      syncScrubberUi(hour, activeSolar);
      syncPassChipSelection();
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
    }, { signal });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      activeFocusedPassKey = null;
      activePreviewDate = null;
      activePreviewHour = null;
      sky360?.clearFocusedPass();
      activeSolar = previewSolarHour(null);
      lastAnnouncedPhase = activeSolar.phaseLabel;
      syncScrubberUi(getBreckenridgeHour(), activeSolar);
      syncPassChipSelection();
      playDialTick(0.8);
      sayPip('Back on live Breckenridge sky time.');
      pushSolarContextToSky();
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
      sky360?.clearFocusedPass();
      syncScrubberUi(getBreckenridgeHour(), activeSolar);
      syncPassChipSelection();
    }
    pushSolarContextToSky();
  }, { signal });

  // --- 3. Artifact 01: Interactive Latte Pour ---
  const pourBtn = root.querySelector<HTMLButtonElement>('[data-latte-pour]');
  const foamPath = root.querySelector<SVGPathElement>('[data-latte-foam]');
  const cupSvg = root.querySelector<SVGSVGElement>('[data-latte-cup]');
  const designLabel = root.querySelector<HTMLElement>('[data-latte-design]');
  const coffeeCaption = root.querySelector<HTMLElement>('[data-latte-caption]');

  if (pourBtn && foamPath) {
    let pourIdx = 0;
    pourBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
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
    }, { signal });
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
