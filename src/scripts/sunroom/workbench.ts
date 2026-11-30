import { moonIllumination, moonPosition, sunPosition } from '../sky/astro';
import { cssRGB, ridgeColors, skyColors, starOpacity } from '../sky/sky';
import {
  BRECKENRIDGE_LAT,
  BRECKENRIDGE_LON,
  getCurrentSolarState,
  previewSolarHour,
  type SolarState,
} from '../atmosphere';
import { dateForBreckenridgeHour } from '../solar-engine';
import { playDialTick, playPaperFlick } from '../foley';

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

interface SeedStar {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  speed: number;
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

const STAR_SEED: readonly SeedStar[] = Array.from({ length: 64 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
  const s2 = Math.sin(i * 78.233 + 4.56) * 24634.6345;
  const s3 = Math.sin(i * 45.164 + 7.89) * 19583.1928;
  const frac = (n: number) => n - Math.floor(n);
  return {
    x: 0.04 + frac(s1) * 0.92,
    y: 0.05 + frac(s2) * 0.66,
    r: 0.65 + frac(s3) * 1.15,
    alpha: 0.35 + frac(s1 + s2) * 0.55,
    phase: frac(s2 + s3) * Math.PI * 2,
    speed: 0.8 + frac(s1 + s3) * 1.4,
  };
});

let cleanupController: AbortController | null = null;
let skyResizeObserver: ResizeObserver | null = null;
let skyRaf = 0;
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

function normalizeAzimuth(az: number): number {
  const mod = az % 360;
  return mod < 0 ? mod + 360 : mod;
}

function projectSkyPoint(
  azimuthDeg: number,
  altitudeDeg: number,
  width: number,
  horizonY: number
): { x: number; y: number } {
  const az = normalizeAzimuth(azimuthDeg);
  // Map 60° (ENE) .. 180° (South) .. 300° (WNW) across window width
  const clampedAz = Math.max(55, Math.min(305, az));
  const x = ((clampedAz - 55) / 250) * width;
  const altRatio = Math.max(-0.18, Math.min(1, altitudeDeg / 72));
  const y = horizonY - altRatio * (horizonY - width * 0.08);
  return { x, y };
}

function drawOakHorizon(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  altitude: number
): void {
  const { far, near } = ridgeColors(altitude);

  // Distant limestone shelf
  ctx.fillStyle = far;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, horizonY - 4);
  ctx.quadraticCurveTo(w * 0.24, horizonY - 18, w * 0.48, horizonY - 6);
  ctx.quadraticCurveTo(w * 0.74, horizonY + 4, w, horizonY - 12);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Foreground West Texas live-oak silhouette
  ctx.fillStyle = near;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, horizonY + 8);
  ctx.lineTo(w * 0.08, horizonY + 4);
  // Left live oak crown
  ctx.bezierCurveTo(w * 0.09, horizonY - 18, w * 0.19, horizonY - 22, w * 0.22, horizonY - 2);
  ctx.lineTo(w * 0.34, horizonY + 6);
  // Mid mesquite / oak cluster
  ctx.bezierCurveTo(w * 0.37, horizonY - 9, w * 0.45, horizonY - 10, w * 0.48, horizonY + 4);
  ctx.lineTo(w * 0.68, horizonY + 7);
  // Right wide live oak crown
  ctx.bezierCurveTo(w * 0.71, horizonY - 14, w * 0.84, horizonY - 20, w * 0.89, horizonY + 2);
  ctx.lineTo(w, horizonY + 5);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

export function teardownSunroomWorkbench(): void {
  if (skyRaf) {
    cancelAnimationFrame(skyRaf);
    skyRaf = 0;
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
  if (skyResizeObserver) {
    skyResizeObserver.disconnect();
    skyResizeObserver = null;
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

  // --- 2. Live Breckenridge Sky Window & 24h Solar Scrubber ---
  const skyCanvas = root.querySelector<HTMLCanvasElement>('[data-sky-window]');
  const skyBadge = root.querySelector<HTMLElement>('[data-sky-window-badge]');
  const scrubber = root.querySelector<HTMLInputElement>('[data-solar-scrubber]');
  const readout = root.querySelector<HTMLElement>('[data-solar-readout]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-solar-reset]');

  let activeSolar: SolarState = getCurrentSolarState();
  let activePreviewHour: number | null = null;
  let lastAnnouncedPhase = activeSolar.phaseLabel;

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
  }

  function renderSkyWindow(timeMs: number): boolean {
    if (!skyCanvas) return false;
    const rect = skyCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (skyCanvas.width !== Math.round(w * dpr) || skyCanvas.height !== Math.round(h * dpr)) {
      skyCanvas.width = Math.round(w * dpr);
      skyCanvas.height = Math.round(h * dpr);
    }

    const ctx = skyCanvas.getContext('2d');
    if (!ctx) return false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const skyDate = activePreviewHour !== null
      ? dateForBreckenridgeHour(activePreviewHour)
      : new Date();
    const savedMode = document.documentElement.dataset.skyMode;
    const liveSun = sunPosition(skyDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const useAstronomicalSun = activeSolar.isPreviewOverride || savedMode === 'live';
    const sunAlt = useAstronomicalSun ? liveSun.altitude : activeSolar.altitude;
    const sunAz = useAstronomicalSun ? normalizeAzimuth(liveSun.azimuth) : activeSolar.azimuth;

    const horizonY = h * 0.78;
    const { top, bottom } = skyColors(sunAlt);

    // 1. Sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 12);
    skyGrad.addColorStop(0, cssRGB(top));
    skyGrad.addColorStop(1, cssRGB(bottom));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Warm horizon glow around sun azimuth at low sun
    const sunPt = projectSkyPoint(sunAz, sunAlt, w, horizonY);
    if (sunAlt > -8 && sunAlt < 24) {
      const glowAlpha = Math.max(0, 0.35 * (1 - Math.abs(sunAlt - 4) / 20));
      const glow = ctx.createRadialGradient(sunPt.x, Math.min(horizonY, sunPt.y), 4, sunPt.x, horizonY, w * 0.55);
      glow.addColorStop(0, `rgba(255, 196, 112, ${glowAlpha.toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 196, 112, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, horizonY + 10);
    }

    // 2. Bortle-3 stars at night / twilight
    const starsAlpha = starOpacity(sunAlt);
    const tSec = timeMs * 0.001;
    const animateStars = starsAlpha > 0 && !prefersReducedMotion();
    if (starsAlpha > 0) {
      for (const star of STAR_SEED) {
        const twinkle = animateStars
          ? 0.62 + 0.38 * Math.sin(tSec * star.speed + star.phase)
          : 0.85;
        const alpha = star.alpha * starsAlpha * twinkle;
        ctx.fillStyle = `rgba(248, 240, 222, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(star.x * w, star.y * horizonY, star.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Subtle solar arc track across Breckenridge sky
    ctx.save();
    ctx.strokeStyle = sunAlt < -4
      ? 'rgba(244, 232, 206, 0.14)'
      : 'rgba(255, 250, 238, 0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    let startedArc = false;
    for (let hr = 5; hr <= 20; hr += 0.75) {
      const arcSun = sunPosition(dateForBreckenridgeHour(hr, skyDate), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
      if (arcSun.altitude < -2) continue;
      const pt = projectSkyPoint(arcSun.azimuth, arcSun.altitude, w, horizonY);
      if (!startedArc) {
        ctx.moveTo(pt.x, pt.y);
        startedArc = true;
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
    }
    ctx.stroke();
    ctx.restore();

    // 4. Moon disc with illuminated phase
    const moon = moonPosition(skyDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    if (moon.altitude > -3) {
      const moonPt = projectSkyPoint(moon.azimuth, moon.altitude, w, horizonY);
      const illum = moonIllumination(skyDate);
      const moonR = Math.max(6, Math.min(9.5, w * 0.025));
      ctx.save();
      ctx.beginPath();
      ctx.arc(moonPt.x, moonPt.y, moonR, 0, Math.PI * 2);
      ctx.fillStyle = sunAlt < 0 ? '#f6ebd2' : 'rgba(250, 244, 230, 0.78)';
      ctx.fill();

      // Subtle dark limb clip based on illumination fraction
      if (illum.fraction < 0.96) {
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = cssRGB(top);
        ctx.beginPath();
        const offset = (illum.waxing ? -1 : 1) * moonR * (0.35 + illum.fraction * 1.4);
        ctx.arc(moonPt.x + offset, moonPt.y, moonR * 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Sun disc + halo
    if (sunAlt > -5) {
      const sunR = Math.max(8, Math.min(13, w * 0.032));
      const halo = ctx.createRadialGradient(sunPt.x, sunPt.y, sunR * 0.3, sunPt.x, sunPt.y, sunR * 4.2);
      halo.addColorStop(0, sunAlt <= 10 ? 'rgba(255, 198, 110, 0.72)' : 'rgba(255, 248, 224, 0.78)');
      halo.addColorStop(1, 'rgba(255, 220, 150, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunPt.x, sunPt.y, sunR * 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = sunAlt <= 8 ? '#ffd384' : '#fff7dc';
      ctx.beginPath();
      ctx.arc(sunPt.x, sunPt.y, sunR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. West Texas live-oak horizon silhouette
    drawOakHorizon(ctx, w, h, horizonY, sunAlt);

    return animateStars;
  }

  function scheduleSkyFrame(): void {
    if (skyRaf) {
      cancelAnimationFrame(skyRaf);
      skyRaf = 0;
    }
    const needsLoop = renderSkyWindow(performance.now());
    if (needsLoop && !document.hidden && !prefersReducedMotion()) {
      const tick = (ts: number) => {
        if (document.hidden || prefersReducedMotion()) {
          skyRaf = 0;
          return;
        }
        const keepGoing = renderSkyWindow(ts);
        if (keepGoing) {
          skyRaf = requestAnimationFrame(tick);
        } else {
          skyRaf = 0;
        }
      };
      skyRaf = requestAnimationFrame(tick);
    }
  }

  const initialHour = getBreckenridgeHour();
  syncScrubberUi(initialHour, activeSolar);
  scheduleSkyFrame();

  if (skyCanvas && typeof ResizeObserver !== 'undefined') {
    skyResizeObserver = new ResizeObserver(() => {
      scheduleSkyFrame();
    });
    skyResizeObserver.observe(skyCanvas);
  }

  if (scrubber) {
    scrubber.addEventListener('input', () => {
      const hour = Number.parseFloat(scrubber.value);
      if (!Number.isFinite(hour)) return;
      activePreviewHour = hour;
      activeSolar = previewSolarHour(hour);
      syncScrubberUi(hour, activeSolar);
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
      scheduleSkyFrame();
    }, { signal });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      activePreviewHour = null;
      activeSolar = previewSolarHour(null);
      lastAnnouncedPhase = activeSolar.phaseLabel;
      syncScrubberUi(getBreckenridgeHour(), activeSolar);
      playDialTick(0.8);
      sayPip('Back on live Breckenridge sky time.');
      scheduleSkyFrame();
    }, { signal });
  }

  window.addEventListener('tomfoolery:sky-change', (event) => {
    const detail = (event as CustomEvent<{ solar?: SolarState }>).detail;
    if (!detail?.solar) return;
    activeSolar = detail.solar;
    if (!detail.solar.isPreviewOverride) {
      activePreviewHour = null;
      syncScrubberUi(getBreckenridgeHour(), activeSolar);
    }
    scheduleSkyFrame();
  }, { signal });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (skyRaf) {
        cancelAnimationFrame(skyRaf);
        skyRaf = 0;
      }
    } else {
      scheduleSkyFrame();
    }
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
