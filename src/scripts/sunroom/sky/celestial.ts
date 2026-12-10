/**
 * Celestial, Astronomical & ISS Renderer for the Breckenridge 360° Sky Window.
 *
 * Renders daily Sun/Moon sky paths and crossing pills, Bortle-3 meteors,
 * Hipparcos stars and constellation stick figures, crepuscular rays & Sun disc,
 * Sun-oriented Moon with maria and twilight earthshine, ephemeris planets with
 * foreground frosted pills, and non-overlapping ISS trajectory & pass beacons.
 */

import { moonIllumination, moonPosition, sunPosition } from '../../sky/astro';
import type { PlanetId, ProjectedPlanet } from '../../sky/planets';
import type { SatellitePoint, SatelliteTrack, VisiblePass } from '../../sky/satellites';
import type { ProjectedConstellation, ProjectedStar } from '../../sky/stars';
import { buildHudOccupiedBoxes, projectSkyPoint, skylineClearancePx } from './camera';
import {
  BRECKENRIDGE_LAT,
  BRECKENRIDGE_LON,
  DEFAULT_SKY_WEATHER,
  POLARIS_HIP_ID,
  clamp,
  clamp01,
  hexToRgb,
  lerp,
  lerpRgb,
  rgbStr,
  smoothstep,
  tryReserveLabelBox,
  wrap180,
  wrap360,
  type CelestialCrossing,
  type CelestialSample,
  type DailyCelestialPaths,
  type LabelBox,
  type MeteorState,
  type RGB,
  type ResolvedSkyWeather,
  type ScreenBeacon,
  type ScreenMoon,
  type ScreenPlanet,
  type ScreenStar,
  type ScreenSun,
  type SkyCameraMetrics,
  type SkyLighting,
} from './types';

const DEG2RAD = Math.PI / 180;
const ISS_COLOR = '#ffd97d';

// ---------------------------------------------------------------------------
// Module-Scoped Bounded Caches
// ---------------------------------------------------------------------------

const TEXT_WIDTH_CACHE = new Map<string, number>();
const HEX_RGB_CACHE = new Map<string, RGB>();

function measureCachedTextWidth(
  ctx: CanvasRenderingContext2D,
  font: string,
  text: string
): number {
  const key = `${font}|${text}`;
  const cached = TEXT_WIDTH_CACHE.get(key);
  if (cached !== undefined) return cached;
  if (TEXT_WIDTH_CACHE.size > 500) {
    TEXT_WIDTH_CACHE.clear();
  }
  ctx.font = font;
  const width = ctx.measureText(text).width;
  TEXT_WIDTH_CACHE.set(key, width);
  return width;
}

function cachedHexToRgb(hex: string): RGB {
  let rgb = HEX_RGB_CACHE.get(hex);
  if (!rgb) {
    if (HEX_RGB_CACHE.size > 256) {
      HEX_RGB_CACHE.clear();
    }
    rgb = hexToRgb(hex);
    HEX_RGB_CACHE.set(hex, rgb);
  }
  return rgb;
}

function ensureHudOccupied(
  occupied: LabelBox[],
  camera: SkyCameraMetrics
): LabelBox[] {
  if (occupied.length === 0) {
    occupied.push(...buildHudOccupiedBoxes(camera, false));
  }
  return occupied;
}

// ---------------------------------------------------------------------------
// Daily Celestial Paths (Sun & Moon)
// ---------------------------------------------------------------------------

const CHICAGO_DAY_FMT =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Chicago',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    : null;

const CHICAGO_TIME_FMT =
  typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Chicago',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : null;

export function getBreckenridgeDayInfo(date: Date): { dayKey: string; midnightMs: number } {
  if (CHICAGO_DAY_FMT) {
    try {
      const parts = CHICAGO_DAY_FMT.formatToParts(date);
      const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? NaN);
      const getStr = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
      const y = getStr('year');
      const m = getStr('month');
      const d = getStr('day');
      const hh = getNum('hour');
      const mm = getNum('minute');
      const ss = getNum('second');
      if (y && m && d && Number.isFinite(hh) && Number.isFinite(mm) && Number.isFinite(ss)) {
        const elapsedMs = ((hh % 24) * 3600 + mm * 60 + ss) * 1000;
        const midnightMs = Math.round((date.valueOf() - elapsedMs) / 60_000) * 60_000;
        return { dayKey: `${y}-${m}-${d}`, midnightMs };
      }
    } catch {
      // Fallback below
    }
  }
  const offsetMs = 6 * 3600 * 1000;
  const shifted = new Date(date.valueOf() - offsetMs);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  const midnightMs =
    Date.UTC(y, shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0) + offsetMs;
  return { dayKey: `${y}-${m}-${d}`, midnightMs };
}

function formatLocalShortTime(tMs: number): string {
  const dt = new Date(tMs);
  if (CHICAGO_TIME_FMT) {
    try {
      return CHICAGO_TIME_FMT.format(dt)
        .replace(/\s*AM$/i, 'a')
        .replace(/\s*PM$/i, 'p');
    } catch {
      // Fallback below
    }
  }
  const h24 = dt.getHours();
  const ap = h24 >= 12 ? 'p' : 'a';
  const h12 = h24 % 12 || 12;
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${h12}:${min}${ap}`;
}

export function buildDailyCelestialPaths(date: Date): DailyCelestialPaths {
  const { dayKey, midnightMs } = getBreckenridgeDayInfo(date);
  const stepMs = 10 * 60_000;
  const count = 145; // 24 hours in 10-minute intervals

  const sunSamples: CelestialSample[] = [];
  const moonSamples: CelestialSample[] = [];

  for (let i = 0; i < count; i++) {
    const tMs = midnightMs + i * stepMs;
    const sampleDate = new Date(tMs);
    const sp = sunPosition(sampleDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const mp = moonPosition(sampleDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    sunSamples.push({ az: wrap360(sp.azimuth), alt: sp.altitude, tMs });
    moonSamples.push({ az: wrap360(mp.azimuth), alt: mp.altitude, tMs });
  }

  const analyze = (samples: readonly CelestialSample[]) => {
    let rise: CelestialCrossing | null = null;
    let set: CelestialCrossing | null = null;
    let peak: CelestialCrossing | null = null;
    let maxAlt = -90;

    for (let i = 0; i < samples.length; i++) {
      const cur = samples[i];
      if (cur.alt > maxAlt) {
        maxAlt = cur.alt;
        if (cur.alt > 0) {
          peak = { az: cur.az, alt: cur.alt, timeLabel: formatLocalShortTime(cur.tMs) };
        }
      }
      if (i === 0) continue;
      const prev = samples[i - 1];
      if (!rise && prev.alt < 0 && cur.alt >= 0) {
        const frac = (0 - prev.alt) / Math.max(1e-5, cur.alt - prev.alt);
        const az = wrap360(prev.az + wrap180(cur.az - prev.az) * frac);
        const tMs = prev.tMs + (cur.tMs - prev.tMs) * frac;
        rise = { az, alt: 0, timeLabel: formatLocalShortTime(tMs) };
      } else if (!set && prev.alt >= 0 && cur.alt < 0) {
        const frac = (0 - prev.alt) / Math.min(-1e-5, cur.alt - prev.alt);
        const az = wrap360(prev.az + wrap180(cur.az - prev.az) * frac);
        const tMs = prev.tMs + (cur.tMs - prev.tMs) * frac;
        set = { az, alt: 0, timeLabel: formatLocalShortTime(tMs) };
      }
    }

    return { rise, set, peak };
  };

  const sunMeta = analyze(sunSamples);
  const moonMeta = analyze(moonSamples);

  return {
    dayKey,
    sunSamples,
    moonSamples,
    sunrise: sunMeta.rise,
    solarNoon: sunMeta.peak,
    sunset: sunMeta.set,
    moonrise: moonMeta.rise,
    moonPeak: moonMeta.peak,
    moonset: moonMeta.set,
  };
}

function drawAboveHorizonPath(
  ctx: CanvasRenderingContext2D,
  samples: readonly CelestialSample[],
  viewAz: number,
  camera: SkyCameraMetrics,
  strokeStyle: string,
  lineWidth: number,
  dash: number[]
): void {
  if (samples.length < 2) return;

  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.setLineDash(dash);

  const visiblePoints: Array<{ az: number; alt: number } | null> = [];
  for (let i = 0; i < samples.length; i++) {
    const cur = samples[i];
    if (i > 0) {
      const prev = samples[i - 1];
      if (prev.alt < 0 && cur.alt >= 0) {
        const frac = (0 - prev.alt) / Math.max(1e-5, cur.alt - prev.alt);
        visiblePoints.push({
          az: wrap360(prev.az + wrap180(cur.az - prev.az) * frac),
          alt: 0,
        });
      } else if (prev.alt >= 0 && cur.alt < 0) {
        const frac = (0 - prev.alt) / Math.min(-1e-5, cur.alt - prev.alt);
        visiblePoints.push({
          az: wrap360(prev.az + wrap180(cur.az - prev.az) * frac),
          alt: 0,
        });
        visiblePoints.push(null);
      }
    }
    if (cur.alt >= 0) {
      visiblePoints.push({ az: cur.az, alt: cur.alt });
    } else if (visiblePoints.length > 0 && visiblePoints[visiblePoints.length - 1] !== null) {
      visiblePoints.push(null);
    }
  }

  ctx.beginPath();
  let penDown = false;
  let prevX = 0;

  for (const pt of visiblePoints) {
    if (!pt) {
      penDown = false;
      continue;
    }
    const proj = projectSkyPoint(pt.az, pt.alt, viewAz, camera);
    if (!penDown || Math.abs(proj.x - prevX) > camera.width * 0.45) {
      ctx.moveTo(proj.x, proj.y);
    } else {
      ctx.lineTo(proj.x, proj.y);
    }
    prevX = proj.x;
    penDown = true;
  }
  ctx.stroke();
  ctx.restore();
}

export function drawCelestialPathArcs(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  paths: DailyCelestialPaths
): void {
  const s = clamp(camera.uiScale, 0.9, 1.35);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 4);
  ctx.clip();

  const sunAlpha = lerp(0.18, 0.46, smoothstep(-8, 4, lighting.sunAlt));
  drawAboveHorizonPath(
    ctx,
    paths.sunSamples,
    viewAz,
    camera,
    `rgba(255, 220, 145, ${sunAlpha.toFixed(3)})`,
    1.25 * s,
    [2 * s, 5 * s]
  );

  const moonAlpha = lerp(0.20, 0.48, smoothstep(6, -6, lighting.sunAlt));
  drawAboveHorizonPath(
    ctx,
    paths.moonSamples,
    viewAz,
    camera,
    `rgba(198, 214, 248, ${moonAlpha.toFixed(3)})`,
    1.15 * s,
    [2 * s, 6 * s]
  );

  ctx.restore();
}

export function drawCelestialPathLabels(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  paths: DailyCelestialPaths,
  occupied: LabelBox[]
): void {
  ensureHudOccupied(occupied, camera);

  const sunAlpha = lerp(0.58, 0.92, smoothstep(-10, 4, lighting.sunAlt));
  const moonAlpha = lerp(0.62, 0.92, smoothstep(8, -6, lighting.sunAlt));
  const uiScale = camera.uiScale;
  const fontSize = Math.round(9.5 * uiScale * 10) / 10;
  const font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const maxY = camera.horizonY - 8;
  const topSafeY = Math.round(18 * uiScale);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 4);
  ctx.clip();
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const markers: Array<{
    crossing: CelestialCrossing | null;
    prefix: string;
    color: string;
    border: string;
    alpha: number;
    isPeak: boolean;
  }> = [
    {
      crossing: paths.sunrise,
      prefix: 'RISE',
      color: '#ffe5a3',
      border: 'rgba(255, 214, 128, 0.38)',
      alpha: sunAlpha,
      isPeak: false,
    },
    {
      crossing: paths.solarNoon,
      prefix: 'NOON',
      color: '#ffebb8',
      border: 'rgba(255, 224, 152, 0.38)',
      alpha: sunAlpha,
      isPeak: true,
    },
    {
      crossing: paths.sunset,
      prefix: 'SET',
      color: '#ffd792',
      border: 'rgba(255, 188, 110, 0.38)',
      alpha: sunAlpha,
      isPeak: false,
    },
    {
      crossing: paths.moonrise,
      prefix: 'MOONRISE',
      color: '#d8e6ff',
      border: 'rgba(182, 206, 250, 0.38)',
      alpha: moonAlpha,
      isPeak: false,
    },
    {
      crossing: paths.moonset,
      prefix: 'MOONSET',
      color: '#d8e6ff',
      border: 'rgba(182, 206, 250, 0.38)',
      alpha: moonAlpha,
      isPeak: false,
    },
  ];

  for (const m of markers) {
    if (!m.crossing) continue;
    const proj = projectSkyPoint(m.crossing.az, m.crossing.alt, viewAz, camera);
    if (Math.abs(proj.deltaAz) > camera.fovDeg * 0.46) continue;

    const clearance = skylineClearancePx(m.crossing.az, camera);
    const text = `${m.prefix} ${m.crossing.timeLabel}`;
    const tw = measureCachedTextWidth(ctx, font, text);
    const padX = Math.round(6 * uiScale);
    const pw = tw + padX * 2;
    const ph = Math.round(16 * uiScale);
    const baseY = m.isPeak
      ? Math.max(topSafeY, proj.y - Math.round(16 * uiScale))
      : Math.max(topSafeY, camera.horizonY - clearance);
    const shiftX = Math.round(12 * uiScale);
    const candidates: LabelBox[] = [
      { x1: proj.x - pw * 0.5, y1: baseY - ph * 0.5, x2: proj.x + pw * 0.5, y2: baseY + ph * 0.5 },
      { x1: proj.x - pw * 0.5, y1: baseY - ph * 1.9, x2: proj.x + pw * 0.5, y2: baseY - ph * 0.9 },
      { x1: proj.x + shiftX, y1: baseY - ph * 0.5, x2: proj.x + shiftX + pw, y2: baseY + ph * 0.5 },
      { x1: proj.x - shiftX - pw, y1: baseY - ph * 0.5, x2: proj.x - shiftX, y2: baseY + ph * 0.5 },
      { x1: proj.x + shiftX, y1: baseY - ph * 1.9, x2: proj.x + shiftX + pw, y2: baseY - ph * 0.9 },
      { x1: proj.x - shiftX - pw, y1: baseY - ph * 1.9, x2: proj.x - shiftX, y2: baseY - ph * 0.9 },
    ];
    const placed = tryReserveLabelBox(occupied, candidates, camera.width, maxY);
    if (!placed) continue;

    // Subtle tick / leader line from pill to horizon or peak dot
    ctx.globalAlpha = m.alpha * 0.72;
    ctx.strokeStyle = m.color;
    ctx.lineWidth = Math.max(1, 1.05 * uiScale);
    ctx.beginPath();
    if (m.isPeak) {
      ctx.arc(proj.x, proj.y, 2.3 * uiScale, 0, Math.PI * 2);
    } else if (clearance <= 28 * uiScale) {
      ctx.moveTo(proj.x, placed.y2 + 2);
      ctx.lineTo(proj.x, camera.horizonY - 1);
    } else {
      ctx.setLineDash([2 * uiScale, 3 * uiScale]);
      ctx.moveTo(proj.x, placed.y2 + 2);
      ctx.lineTo(proj.x, Math.min(camera.horizonY - 2, placed.y2 + 16 * uiScale));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    const rx = placed.x1;
    const ry = placed.y1;
    const cy = (placed.y1 + placed.y2) * 0.5;
    const radius = Math.round(5 * uiScale);

    ctx.globalAlpha = m.alpha;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pw, ph, radius);
    ctx.fillStyle = 'rgba(10, 15, 26, 0.78)';
    ctx.fill();
    ctx.strokeStyle = m.border;
    ctx.lineWidth = Math.max(0.85, 0.85 * uiScale);
    ctx.stroke();

    ctx.fillStyle = m.color;
    ctx.fillText(text, rx + padX, cy + 0.5);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Meteors
// ---------------------------------------------------------------------------

export function drawMeteor(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  meteor: MeteorState | null
): void {
  if (!meteor) return;
  const p = clamp01(meteor.age / meteor.duration);
  const fade = smoothstep(0, 0.16, p) * (1 - smoothstep(0.55, 1, p));
  if (fade <= 0.01) return;

  const azSpan = wrap180(meteor.endAz - meteor.startAz);
  const headAz = meteor.startAz + azSpan * p;
  const headAlt = lerp(meteor.startAlt, meteor.endAlt, p);
  const tailP = Math.max(0, p - 0.30);
  const tailAz = meteor.startAz + azSpan * tailP;
  const tailAlt = lerp(meteor.startAlt, meteor.endAlt, tailP);

  const head = projectSkyPoint(headAz, headAlt, viewAz, camera);
  const tail = projectSkyPoint(tailAz, tailAlt, viewAz, camera);
  if (Math.abs(head.deltaAz) > camera.fovDeg * 0.6 && Math.abs(tail.deltaAz) > camera.fovDeg * 0.6) {
    return;
  }

  const s = clamp(camera.uiScale, 0.88, 1.4);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY);
  ctx.clip();

  const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
  grad.addColorStop(0, 'rgba(214, 232, 255, 0)');
  grad.addColorStop(0.65, `rgba(255, 240, 205, ${(0.55 * fade).toFixed(3)})`);
  grad.addColorStop(1, `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`);

  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.8 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tail.x, tail.y);
  ctx.lineTo(head.x, head.y);
  ctx.stroke();

  ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(head.x, head.y, 1.8 * s, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Stars & Constellations
// ---------------------------------------------------------------------------

interface FaintStarBatch {
  color: string;
  alpha: number;
  points: Array<{ x: number; y: number; r: number }>;
}

export function drawStarsAndConstellations(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  starAlpha: number,
  deepNightBoost: number,
  animTime: number,
  prefersReducedMotion: boolean,
  stars: ProjectedStar[],
  constellations: ProjectedConstellation[],
  hoveredStarId: number | null
): {
  majorStarCandidates: Array<{ star: ProjectedStar; x: number; y: number; alpha: number }>;
  constellationCandidates: Array<{ name: string; x: number; y: number; alpha: number }>;
  hoverableStars: ScreenStar[];
} {
  const majorStarCandidates: Array<{ star: ProjectedStar; x: number; y: number; alpha: number }> = [];
  const constellationCandidates: Array<{ name: string; x: number; y: number; alpha: number }> = [];
  const hoverableStars: ScreenStar[] = [];

  if (starAlpha <= 0.01) {
    return { majorStarCandidates, constellationCandidates, hoverableStars };
  }

  const s = clamp(camera.uiScale, 0.88, 1.5);
  const halfFov = camera.fovDeg * 0.5;
  const constCullDeg = halfFov + 12 + camera.fovDeg * 0.06;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 8);
  ctx.clip();

  // 1. Delicate constellation guide lines (shown cleanly when >= 3 stars visible)
  ctx.lineWidth = 1.05 * s;
  ctx.setLineDash([2.5 * s, 3 * s]);
  ctx.strokeStyle = `rgba(186, 212, 250, ${((0.23 + 0.13 * deepNightBoost) * starAlpha).toFixed(3)})`;

  for (const constellation of constellations) {
    const visibleVertices = new Map<number, { x: number; y: number }>();
    for (const seg of constellation.segments) {
      for (const st of [seg.from, seg.to]) {
        if (st.altitude <= 1 || visibleVertices.has(st.id)) continue;
        const p = projectSkyPoint(st.azimuth, st.altitude, viewAz, camera);
        if (Math.abs(p.deltaAz) <= camera.fovDeg * 0.54) {
          visibleVertices.set(st.id, { x: p.x, y: p.y });
        }
      }
    }
    if (visibleVertices.size < 3) continue;

    ctx.beginPath();
    for (const seg of constellation.segments) {
      if (seg.from.altitude < -4 && seg.to.altitude < -4) continue;

      // 3D angular separation check so near-zenith constellations retain valid edges
      const alt1 = seg.from.altitude * DEG2RAD;
      const alt2 = seg.to.altitude * DEG2RAD;
      const dAzRad = (seg.to.azimuth - seg.from.azimuth) * DEG2RAD;
      const cosSep =
        Math.sin(alt1) * Math.sin(alt2) +
        Math.cos(alt1) * Math.cos(alt2) * Math.cos(dAzRad);
      if (cosSep < 0.45) continue;

      const p1 = projectSkyPoint(seg.from.azimuth, seg.from.altitude, viewAz, camera);
      const p2 = projectSkyPoint(seg.to.azimuth, seg.to.altitude, viewAz, camera);
      if (Math.abs(p1.deltaAz) > constCullDeg && Math.abs(p2.deltaAz) > constCullDeg) continue;
      // Only skip true anti-meridian wrap-around behind the viewer (|deltaAz1 - deltaAz2| > 180)
      if (Math.abs(p1.deltaAz - p2.deltaAz) > 180) continue;

      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.stroke();

    // Centroid for faint constellation tag
    let sumX = 0;
    let sumY = 0;
    for (const v of visibleVertices.values()) {
      sumX += v.x;
      sumY += v.y;
    }
    const cx = sumX / visibleVertices.size;
    const cy = sumY / visibleVertices.size;
    const centroidAz = wrap360(viewAz + (cx - camera.width * 0.5) / Math.max(1e-3, camera.pxPerDeg));
    const maxConstY = camera.horizonY - skylineClearancePx(centroidAz, camera) - 8 * s;
    const edgePad = 28 * s;
    if (cx >= edgePad && cx <= camera.width - edgePad && cy >= 24 * s && cy <= maxConstY) {
      constellationCandidates.push({
        name: constellation.name.toUpperCase(),
        x: cx,
        y: cy,
        alpha: starAlpha,
      });
    }
  }
  ctx.setLineDash([]);

  // 2. Real Hipparcos stars with altitude-weighted scintillation, batched background stars,
  //    and jewel-like major star diffraction spikes
  const faintBatches = new Map<string, FaintStarBatch>();

  for (const star of stars) {
    if (star.altitude <= 0.3) continue;
    const pos = projectSkyPoint(star.azimuth, star.altitude, viewAz, camera);
    if (Math.abs(pos.deltaAz) > camera.fovDeg * 0.56) continue;

    // Altitude-weighted scintillation: stars below ~25° twinkle noticeably more than steady zenith stars
    const lowAltScint = smoothstep(35, 3, star.altitude);
    const scintAmp = lerp(0.05, 0.24, lowAltScint);
    const twinkle = prefersReducedMotion
      ? 1.0
      : 1 - scintAmp + scintAmp * (0.5 + 0.5 * Math.sin(animTime * (2.0 + lowAltScint * 2.4) + star.id * 0.37));

    const horizonFade = smoothstep(0.3, 8.0, star.altitude);
    const magNorm = clamp01((3.4 - star.mag) / 4.8);
    const isMajorStar = (star.mag <= 1.35 || star.id === POLARIS_HIP_ID) && Boolean(star.name);
    const radius = (isMajorStar ? 1.55 + magNorm * 1.45 : 0.85 + magNorm * 1.45) * s;
    const alpha = clamp01(
      starAlpha * horizonFade * twinkle * (0.52 + 0.48 * magNorm + 0.08 * deepNightBoost)
    );

    if (
      starAlpha > 0.12 &&
      star.name &&
      (star.mag <= 1.45 || star.id === POLARIS_HIP_ID) &&
      star.altitude > 3 &&
      Math.abs(pos.deltaAz) <= camera.fovDeg * 0.54
    ) {
      hoverableStars.push({ star, x: pos.x, y: pos.y });
    }

    if (isMajorStar) {
      const [sr, sg, sb] = cachedHexToRgb(star.color);

      // Crisp radial star halo
      const haloR = radius * (3.6 + 0.45 * deepNightBoost);
      const halo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, haloR);
      halo.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, alpha * 0.95).toFixed(3)})`);
      halo.addColorStop(0.24, `rgba(${sr}, ${sg}, ${sb}, ${(alpha * 0.44).toFixed(3)})`);
      halo.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
      ctx.globalAlpha = 1;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Delicate tapered 4-point diffraction spikes
      const spikeLen = radius * (star.mag < 0.3 ? 4.8 : 3.8);
      const spikeWidth = (star.mag < 0.3 ? 1.0 : 0.8) * s;
      const drawSpike = (dx: number, dy: number) => {
        const sgGrad = ctx.createLinearGradient(
          pos.x - dx * spikeLen,
          pos.y - dy * spikeLen,
          pos.x + dx * spikeLen,
          pos.y + dy * spikeLen
        );
        sgGrad.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0)`);
        sgGrad.addColorStop(0.5, `rgba(248, 252, 255, ${Math.min(1, alpha * 0.78).toFixed(3)})`);
        sgGrad.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
        ctx.strokeStyle = sgGrad;
        ctx.lineWidth = spikeWidth;
        ctx.beginPath();
        ctx.moveTo(pos.x - dx * spikeLen, pos.y - dy * spikeLen);
        ctx.lineTo(pos.x + dx * spikeLen, pos.y + dy * spikeLen);
        ctx.stroke();
      };
      drawSpike(1, 0);
      drawSpike(0, 1);

      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = clamp01(alpha * 0.9);
      ctx.strokeStyle = star.color;
      ctx.lineWidth = 0.95 * s;
      ctx.stroke();

      const starClearY = camera.horizonY - skylineClearancePx(star.azimuth, camera) - 4 * s;
      if (star.altitude > 6.5 && pos.y <= starClearY && Math.abs(pos.deltaAz) <= camera.fovDeg * 0.47) {
        majorStarCandidates.push({ star, x: pos.x, y: pos.y, alpha });
      }
    } else {
      const qAlpha = Math.max(0.08, Math.round(alpha * 8) / 8);
      const batchKey = `${star.color}|${qAlpha}`;
      let batch = faintBatches.get(batchKey);
      if (!batch) {
        batch = { color: star.color, alpha: qAlpha, points: [] };
        faintBatches.set(batchKey, batch);
      }
      batch.points.push({ x: pos.x, y: pos.y, r: radius });
    }

    if (hoveredStarId === star.id) {
      ctx.globalAlpha = clamp01(0.45 + alpha * 0.5);
      ctx.strokeStyle = '#e8f1ff';
      ctx.lineWidth = 1.35 * s;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(10 * s, radius * 3.4), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Flush batched background stars in minimal draw calls
  for (const batch of faintBatches.values()) {
    ctx.globalAlpha = batch.alpha;
    ctx.fillStyle = batch.color;
    ctx.beginPath();
    for (const pt of batch.points) {
      ctx.moveTo(pt.x + pt.r, pt.y);
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  ctx.restore();
  return { majorStarCandidates, constellationCandidates, hoverableStars };
}

// ---------------------------------------------------------------------------
// Sun & Crepuscular Rays
// ---------------------------------------------------------------------------

export function drawSunAndCrepuscularRays(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  isHovered: boolean,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): ScreenSun | null {
  if (lighting.sunAlt <= -4) return null;
  const pos = projectSkyPoint(lighting.sunAz, lighting.sunAlt, viewAz, camera);
  if (Math.abs(pos.deltaAz) > camera.fovDeg * 0.56 + 12) return null;

  const s = clamp(camera.uiScale, 0.88, 1.55);
  const vis = smoothstep(-4, 3, lighting.sunAlt);
  const discAtten = 1 - weather.overcastFactor * 0.75;
  const rayAtten = 1 - weather.overcastFactor * 0.82;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 18);
  ctx.clip();

  if (lighting.sunAlt > -3 && rayAtten > 0.02) {
    const rayAngles = [-0.42, -0.22, -0.04, 0.14, 0.34];
    const rayLength = Math.max(camera.height * 0.85, camera.usableSky * 1.15);
    for (let i = 0; i < rayAngles.length; i++) {
      const ang = Math.PI * 0.5 + rayAngles[i];
      const spread = 0.055 + (i % 2) * 0.025;
      const x1 = pos.x + Math.cos(ang - spread) * rayLength;
      const y1 = pos.y + Math.sin(ang - spread) * rayLength;
      const x2 = pos.x + Math.cos(ang + spread) * rayLength;
      const y2 = pos.y + Math.sin(ang + spread) * rayLength;

      const grad = ctx.createLinearGradient(pos.x, pos.y, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
      const rayAlpha = vis * rayAtten * (0.045 + lighting.goldenFactor * 0.055);
      grad.addColorStop(0, `rgba(255, 224, 162, ${(rayAlpha * 1.4).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(255, 206, 136, ${(rayAlpha * 0.5).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 206, 136, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }
  }

  const glowR = lerp(84, 58, lighting.dayFactor) * s;
  const glow = ctx.createRadialGradient(pos.x, pos.y, 4 * s, pos.x, pos.y, glowR);
  const coreCol: RGB = lerpRgb([255, 198, 118], [255, 252, 236], lighting.dayFactor);
  const effectiveVis = vis * discAtten;
  glow.addColorStop(0, rgbStr(coreCol, 0.95 * effectiveVis));
  glow.addColorStop(0.24, rgbStr([255, 212, 138], 0.55 * effectiveVis));
  glow.addColorStop(0.6, rgbStr([255, 178, 102], 0.18 * effectiveVis));
  glow.addColorStop(1, 'rgba(255,178,102,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
  ctx.fill();

  const discR = lerp(12.5, 9.5, lighting.dayFactor) * s;
  ctx.fillStyle = rgbStr(coreCol, effectiveVis);
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, discR, 0, Math.PI * 2);
  ctx.fill();

  if (isHovered && lighting.sunAlt >= -2) {
    ctx.strokeStyle = 'rgba(255, 240, 190, 0.9)';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, discR + 6 * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  if (lighting.sunAlt >= -2 && Math.abs(pos.deltaAz) <= camera.fovDeg * 0.54) {
    return { x: pos.x, y: pos.y, alt: lighting.sunAlt, az: lighting.sunAz };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Moon (Sun-Oriented Phase Tilt, Soft Maria, Daylight Transparent Unlit Limb)
// ---------------------------------------------------------------------------

export function drawMoon(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  date: Date,
  lighting: SkyLighting,
  isHovered: boolean,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): ScreenMoon | null {
  if (lighting.moonAlt <= -2) return null;
  const pos = projectSkyPoint(lighting.moonAz, lighting.moonAlt, viewAz, camera);
  if (Math.abs(pos.deltaAz) > camera.fovDeg * 0.56) return null;

  const { fraction, waxing } = moonIllumination(date);
  const altFade = smoothstep(-2, 4, lighting.moonAlt);
  const dayWash = lerp(1, 0.42, lighting.dayFactor);
  const cloudAtten = 1 - weather.overcastFactor * 0.72;
  const alpha = clamp01(altFade * dayWash * cloudAtten);
  if (alpha <= 0.01) return null;

  const r = clamp(9.5 * camera.uiScale, 8.2, 16.5);
  const lowAltWarm = 1 - smoothstep(0, 12, lighting.moonAlt);
  const litRgb = lerpRgb([237, 242, 255], [248, 224, 178], lowAltWarm);
  const haloRgb = lerpRgb([222, 234, 255], [248, 214, 162], lowAltWarm * 0.85);

  // Spherical Moon->Sun tangent direction so lit limb always faces the actual Sun
  const moonAltRad = lighting.moonAlt * DEG2RAD;
  const sunAltRad = lighting.sunAlt * DEG2RAD;
  const dAzRad = (lighting.sunAz - lighting.moonAz) * DEG2RAD;
  const east = Math.cos(sunAltRad) * Math.sin(dAzRad);
  const up =
    Math.cos(moonAltRad) * Math.sin(sunAltRad) -
    Math.sin(moonAltRad) * Math.cos(sunAltRad) * Math.cos(dAzRad);
  const tangentMag = Math.hypot(east, up);
  const sunAngle = tangentMag > 1e-5 ? Math.atan2(-up, east) : waxing ? 0 : Math.PI;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 12);
  ctx.clip();

  // Atmospheric lunar halo
  const haloR = r * 4.4;
  const halo = ctx.createRadialGradient(pos.x, pos.y, r * 0.6, pos.x, pos.y, haloR);
  halo.addColorStop(
    0,
    rgbStr(haloRgb, 0.34 * alpha * (0.3 + 0.7 * fraction))
  );
  halo.addColorStop(1, rgbStr(haloRgb, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, haloR, 0, Math.PI * 2);
  ctx.fill();

  if (isHovered) {
    ctx.strokeStyle = 'rgba(224, 236, 255, 0.88)';
    ctx.lineWidth = 1.4 * clamp(camera.uiScale, 0.88, 1.4);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r + 5.5 * clamp(camera.uiScale, 0.88, 1.4), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Clip to circular lunar disc
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.clip();

  // Unlit limb: sky-transparent during daytime, subtle cool slate earthshine during twilight & night
  const earthshineAlpha = clamp01(lighting.nightFactor * 0.85) * alpha;
  if (earthshineAlpha > 0.005) {
    ctx.fillStyle = `rgba(26, 36, 58, ${earthshineAlpha.toFixed(3)})`;
    ctx.fillRect(pos.x - r - 1, pos.y - r - 1, r * 2 + 2, r * 2 + 2);
  }

  // Sun-oriented illuminated phase & soft telescopic maria inside the lit clip
  if (fraction > 0.01) {
    const rx = Math.abs(1 - 2 * fraction) * r;
    const gibbous = fraction > 0.5;

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(sunAngle);

    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.ellipse(0, 0, rx, r, 0, Math.PI / 2, -Math.PI / 2, !gibbous);
    ctx.closePath();

    ctx.globalAlpha = alpha;
    ctx.fillStyle = rgbStr(litRgb, 1);
    ctx.fill();

    // Clip maria strictly to the illuminated limb so daytime dark side stays sky-transparent
    ctx.clip();
    ctx.rotate(-sunAngle);

    const mariaColor = `rgba(56, 68, 92, ${(0.14 * (0.55 + 0.45 * lighting.nightFactor)).toFixed(3)})`;
    ctx.fillStyle = mariaColor;
    const mariaPatches: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-0.22, -0.24, 0.34, 0.24, -0.35],
      [0.24, -0.18, 0.25, 0.19, 0.28],
      [-0.30, 0.16, 0.22, 0.28, 0.18],
      [0.14, 0.14, 0.26, 0.16, -0.2],
    ];
    for (const [mx, my, rxFrac, ryFrac, rot] of mariaPatches) {
      ctx.beginPath();
      ctx.ellipse(mx * r, my * r, rxFrac * r, ryFrac * r, rot, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  ctx.restore();
  if (Math.abs(pos.deltaAz) <= camera.fovDeg * 0.54) {
    return {
      x: pos.x,
      y: pos.y,
      alt: lighting.moonAlt,
      az: lighting.moonAz,
      fraction,
      waxing,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Planets & Labels
// ---------------------------------------------------------------------------

export function planetVisibilityAlpha(
  planet: ProjectedPlanet,
  sunAlt: number,
  weather: ResolvedSkyWeather | number = DEFAULT_SKY_WEATHER
): number {
  if (planet.altitude <= 1 || planet.elongationDeg <= 7) return 0;
  const horizonFade = smoothstep(1, 5.5, planet.altitude);
  // Venus & Jupiter shine through bright dusk (sunAlt up to ~9 deg); others emerge below ~5 deg
  const isBrightDuskPlanet = planet.id === 'venus' || planet.id === 'jupiter';
  const twilightFade = isBrightDuskPlanet
    ? smoothstep(9.5, 1.5, sunAlt) * 0.48 + smoothstep(3.5, -5, sunAlt) * 0.52
    : smoothstep(5, -4.5, sunAlt);
  const cloudCover = typeof weather === 'number' ? weather : weather.cloudCover;
  const cloudAtten = 1 - smoothstep(45, 95, cloudCover) * 0.85;
  return clamp01(horizonFade * twilightFade * cloudAtten);
}

export function drawPlanets(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  lighting: SkyLighting,
  planets: readonly ProjectedPlanet[],
  hoveredPlanetId: PlanetId | null,
  focusedPlanetId: PlanetId | null,
  focusRingAlpha: number,
  animTime: number,
  weather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER
): {
  screenPlanets: ScreenPlanet[];
  planetLabels: Array<{ planet: ProjectedPlanet; x: number; y: number; alpha: number }>;
} {
  const screenPlanets: ScreenPlanet[] = [];
  const planetLabels: Array<{ planet: ProjectedPlanet; x: number; y: number; alpha: number }> = [];
  const s = clamp(camera.uiScale, 0.88, 1.55);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 8);
  ctx.clip();

  for (const planet of planets) {
    const alpha = planetVisibilityAlpha(planet, lighting.sunAlt, weather);
    if (alpha <= 0.02) continue;

    const pos = projectSkyPoint(planet.azimuth, planet.altitude, viewAz, camera);
    if (Math.abs(pos.deltaAz) > camera.fovDeg * 0.55) continue;

    screenPlanets.push({ planet, x: pos.x, y: pos.y });
    planetLabels.push({ planet, x: pos.x, y: pos.y, alpha });

    const isHovered = hoveredPlanetId === planet.id;
    const isFocused = focusedPlanetId === planet.id && focusRingAlpha > 0.02;
    const [pr, pg, pb] = cachedHexToRgb(planet.color);
    const magBoost = clamp01((2.0 - planet.magnitude) / 6.5);
    const coreR = (3.2 + magBoost * 1.8) * s * (isHovered ? 1.15 : 1);

    // Multi-layered luminous planetary aura
    const outerHaloR = (14 + magBoost * 8) * s * (isHovered ? 1.18 : 1);
    const outerHalo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, outerHaloR);
    outerHalo.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`);
    outerHalo.addColorStop(0.25, `rgba(${pr}, ${pg}, ${pb}, ${(alpha * 0.54).toFixed(3)})`);
    outerHalo.addColorStop(0.6, `rgba(${pr}, ${pg}, ${pb}, ${(alpha * 0.20).toFixed(3)})`);
    outerHalo.addColorStop(1, `rgba(${pr}, ${pg}, ${pb}, 0)`);
    ctx.fillStyle = outerHalo;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, outerHaloR, 0, Math.PI * 2);
    ctx.fill();

    // Saturn tilted elliptical rings (back arc, disc, front arc)
    const ringRx = 10 * s * (isHovered ? 1.12 : 1);
    const ringRy = 3.4 * s * (isHovered ? 1.12 : 1);
    const ringTilt = -0.38;
    if (planet.hasRings) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.90;
      ctx.strokeStyle = '#f7e4a8';
      ctx.lineWidth = 1.65 * s;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, ringRx, ringRy, ringTilt, Math.PI, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.52;
      ctx.strokeStyle = '#fff4d2';
      ctx.lineWidth = 0.85 * s;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, ringRx * 0.78, ringRy * 0.78, ringTilt, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Crisp bright planet disc core
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = planet.color;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, coreR, 0, Math.PI * 2);
    ctx.fill();

    // Specular bright inner core
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(pos.x - coreR * 0.15, pos.y - coreR * 0.15, coreR * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (planet.hasRings) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.96;
      ctx.strokeStyle = '#f7e4a8';
      ctx.lineWidth = 1.7 * s;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, ringRx, ringRy, ringTilt, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // Soft golden highlight ring when focusPlanet() is active
    if (isFocused) {
      const ringPulse = 1 + 0.1 * Math.sin(animTime * 4.5);
      const ringR = Math.max(coreR * 3.6 + 5 * s, 17 * s) * ringPulse;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 217, 125, ${(0.88 * focusRingAlpha * alpha).toFixed(3)})`;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
  return { screenPlanets, planetLabels };
}

export interface PlacedPlanetLabel {
  planet: ProjectedPlanet;
  x: number;
  y: number;
  alpha: number;
  label: string;
  placed: LabelBox;
  pw: number;
  ph: number;
  isOccluded: boolean;
}

export function drawSkyLabelsNonOverlapping(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  occupied: LabelBox[],
  deepNightBoost: number,
  planetLabels: ReadonlyArray<{ planet: ProjectedPlanet; x: number; y: number; alpha: number }>,
  majorStars: ReadonlyArray<{ star: ProjectedStar; x: number; y: number; alpha: number }>,
  constellations: ReadonlyArray<{ name: string; x: number; y: number; alpha: number }>
): PlacedPlanetLabel[] {
  ensureHudOccupied(occupied, camera);

  const placedPlanets: PlacedPlanetLabel[] = [];
  const s = camera.uiScale;
  const maxY = camera.horizonY - 6;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 4);
  ctx.clip();
  ctx.lineJoin = 'round';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // 1. Reserve planet pill boxes first (highest priority after ISS);
  // actual pills are painted in a foreground pass above the Breckenridge skyline
  // so planet titles never get stuck behind tall buildings or trees.
  const planetFontSize = Math.round(11 * s * 10) / 10;
  const planetFont = `600 ${planetFontSize}px system-ui, -apple-system, sans-serif`;
  ctx.font = planetFont;

  const padX = Math.round(6 * s);
  const ph = Math.round(17 * s);
  const vertUp2 = Math.round(24 * s);
  const vertUp1 = Math.round(7 * s);
  const vertDn1 = Math.round(9 * s);
  const vertDn2 = Math.round(26 * s);

  for (const item of planetLabels) {
    const label = `${item.planet.name} · ${Math.round(item.planet.altitude)}°`;
    const tw = measureCachedTextWidth(ctx, planetFont, label);
    const pw = tw + padX * 2;
    const ox = Math.round((item.planet.hasRings ? 14 : 11) * s);
    const clearY = camera.horizonY - skylineClearancePx(item.planet.azimuth, camera) - 6 * s;
    const isOccluded = item.y > clearY;
    const anchorY = isOccluded ? Math.max(8 + ph * 0.5, clearY - ph * 0.5) : item.y;
    const hudShiftRightX = Math.min(camera.width - pw - 8, 232 * s);
    const fallbackCandidates: LabelBox[] = [
      { x1: item.x + ox, y1: item.y - ph * 0.5, x2: item.x + ox + pw, y2: item.y + ph * 0.5 },
      { x1: item.x - ox - pw, y1: item.y - ph * 0.5, x2: item.x - ox, y2: item.y + ph * 0.5 },
      { x1: item.x - pw * 0.5, y1: item.y - vertUp2, x2: item.x + pw * 0.5, y2: item.y - vertUp1 },
      { x1: item.x - pw * 0.5, y1: item.y + vertDn1, x2: item.x + pw * 0.5, y2: item.y + vertDn2 },
    ];
    const candidates: LabelBox[] = isOccluded
      ? [
          { x1: item.x - pw * 0.5, y1: anchorY - ph * 0.5, x2: item.x + pw * 0.5, y2: anchorY + ph * 0.5 },
          { x1: item.x + ox, y1: anchorY - ph * 0.5, x2: item.x + ox + pw, y2: anchorY + ph * 0.5 },
          { x1: item.x - ox - pw, y1: anchorY - ph * 0.5, x2: item.x - ox, y2: anchorY + ph * 0.5 },
          {
            x1: item.x - pw * 0.5,
            y1: Math.max(8, anchorY - ph * 1.15 - ph * 0.5),
            x2: item.x + pw * 0.5,
            y2: Math.max(8 + ph, anchorY - ph * 1.15 + ph * 0.5),
          },
          { x1: hudShiftRightX, y1: anchorY - ph * 0.5, x2: hudShiftRightX + pw, y2: anchorY + ph * 0.5 },
          ...fallbackCandidates,
        ]
      : fallbackCandidates;
    const placed = tryReserveLabelBox(occupied, candidates, camera.width, maxY);
    if (!placed) continue;

    placedPlanets.push({
      planet: item.planet,
      x: item.x,
      y: item.y,
      alpha: item.alpha,
      label,
      placed,
      pw,
      ph,
      isOccluded,
    });
  }

  // 2. Major bright star names (sorted brightest first, Polaris prioritized)
  const sortedStars = majorStars.slice().sort((a, b) => {
    if (a.star.id === POLARIS_HIP_ID) return -1;
    if (b.star.id === POLARIS_HIP_ID) return 1;
    return a.star.mag - b.star.mag;
  });

  const starFontSize = Math.round(10.5 * s * 10) / 10;
  const starFont = `500 ${starFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.font = starFont;
  const starH = Math.round(13 * s);
  const starOx = Math.round(9 * s);
  const starTop2 = Math.round(18 * s);
  const starTop1 = Math.round(5 * s);

  for (const item of sortedStars) {
    const label = item.star.name;
    if (!label) continue;
    const tw = measureCachedTextWidth(ctx, starFont, label);
    const candidates: LabelBox[] = [
      { x1: item.x + starOx, y1: item.y - starH * 0.5, x2: item.x + starOx + tw, y2: item.y + starH * 0.5 },
      { x1: item.x - starOx - tw, y1: item.y - starH * 0.5, x2: item.x - starOx, y2: item.y + starH * 0.5 },
      { x1: item.x - tw * 0.5, y1: item.y - starTop2, x2: item.x + tw * 0.5, y2: item.y - starTop1 },
    ];
    const placed = tryReserveLabelBox(occupied, candidates, camera.width, maxY);
    if (!placed) continue;

    const cy = (placed.y1 + placed.y2) * 0.5;
    ctx.globalAlpha = clamp01(item.alpha * (0.88 + 0.12 * deepNightBoost));
    ctx.strokeStyle = 'rgba(6, 10, 20, 0.86)';
    ctx.lineWidth = 3.0 * s;
    ctx.strokeText(label, placed.x1, cy);
    ctx.fillStyle = item.star.id === POLARIS_HIP_ID ? '#e6efff' : item.star.color;
    ctx.fillText(label, placed.x1, cy);
  }

  // 3. Faint constellation name tags
  const constFontSize = Math.round(9.5 * s * 10) / 10;
  const constFont = `600 ${constFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.font = constFont;
  const constH = Math.round(12 * s);
  const constTop2 = Math.round(18 * s);
  const constTop1 = Math.round(6 * s);

  for (const c of constellations) {
    const tw = measureCachedTextWidth(ctx, constFont, c.name);
    const candidates: LabelBox[] = [
      { x1: c.x - tw * 0.5, y1: c.y - constH * 0.5, x2: c.x + tw * 0.5, y2: c.y + constH * 0.5 },
      { x1: c.x - tw * 0.5, y1: c.y - constTop2, x2: c.x + tw * 0.5, y2: c.y - constTop1 },
    ];
    const placed = tryReserveLabelBox(occupied, candidates, camera.width, maxY);
    if (!placed) continue;

    const cy = (placed.y1 + placed.y2) * 0.5;
    ctx.globalAlpha = clamp01(c.alpha * (0.60 + 0.16 * deepNightBoost));
    ctx.strokeStyle = 'rgba(6, 10, 20, 0.78)';
    ctx.lineWidth = 2.6 * s;
    ctx.strokeText(c.name, placed.x1, cy);
    ctx.fillStyle = '#bdd4f8';
    ctx.fillText(c.name, placed.x1, cy);
  }

  ctx.restore();
  return placedPlanets;
}

export function drawPlanetLabelsForeground(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  placedPlanets: ReadonlyArray<PlacedPlanetLabel>
): void {
  if (placedPlanets.length === 0) return;

  const s = camera.uiScale;
  const fontSize = Math.round(11 * s * 10) / 10;
  const font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  const pillRadius = Math.round(8 * s);
  const padX = Math.round(6 * s);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 8);
  ctx.clip();
  ctx.lineJoin = 'round';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = font;

  for (const item of placedPlanets) {
    const [pr, pg, pb] = cachedHexToRgb(item.planet.color);
    const pillAlpha = clamp01(0.48 + item.alpha * 0.52);
    const cy = (item.placed.y1 + item.placed.y2) * 0.5;

    // Subtle translucent ring at the planet's sky coordinate so when a planet sits
    // behind a tall building or oak silhouette, its exact position still reads cleanly.
    const ringR = (item.planet.hasRings ? 8 : 6) * s;
    ctx.save();
    ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, 0.85)`;
    ctx.lineWidth = Math.max(0.9, 1 * s);
    if (item.isOccluded && item.placed.y2 < item.y - ringR - 2 * s) {
      const sightX = clamp(item.x, item.placed.x1 + pillRadius, item.placed.x2 - pillRadius);
      ctx.globalAlpha = pillAlpha * 0.24;
      ctx.setLineDash([2 * s, 3 * s]);
      ctx.beginPath();
      ctx.moveTo(sightX, item.placed.y2 + 1 * s);
      ctx.lineTo(item.x, item.y - ringR - 1 * s);
      ctx.stroke();
    }
    ctx.globalAlpha = pillAlpha * (item.isOccluded ? 0.22 : 0.34);
    ctx.setLineDash([2 * s, 2 * s]);
    ctx.beginPath();
    ctx.arc(item.x, item.y, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Foreground frosted-glass pill with crisp 1.5px dark outer rim (zero CPU shadowBlur)
    ctx.globalAlpha = pillAlpha;
    ctx.beginPath();
    ctx.roundRect(item.placed.x1, item.placed.y1, item.pw, item.ph, pillRadius);
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.82)';
    ctx.lineWidth = Math.max(2.5, 3.0 * s);
    ctx.stroke();
    ctx.fillStyle = 'rgba(8, 13, 24, 0.86)';
    ctx.fill();
    ctx.strokeStyle = `rgba(${pr}, ${pg}, ${pb}, 0.62)`;
    ctx.lineWidth = Math.max(0.95, 1.05 * s);
    ctx.stroke();

    ctx.fillStyle = item.planet.color;
    ctx.fillText(item.label, item.placed.x1 + padX, cy + 0.5);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// ISS Trajectory & Foreground Overlay
// ---------------------------------------------------------------------------

export type IssScreenSegment = Array<{ x: number; y: number; alt: number; sunlit: boolean }>;

export interface IssBackArcsResult {
  combinedPeakSatId: number | null;
  focusedSegments: IssScreenSegment[] | null;
  trackSegmentsBySatId: Map<number, IssScreenSegment[]>;
  issPillBoxesBySatId: Map<number, LabelBox>;
  focusedPeakBox: LabelBox | null;
}

function splitWrapSegments(
  points: readonly SatellitePoint[],
  viewAz: number,
  camera: SkyCameraMetrics
): IssScreenSegment[] {
  const segments: IssScreenSegment[] = [];
  let current: IssScreenSegment = [];
  let prevDeltaAz: number | null = null;

  for (const pt of points) {
    const proj = projectSkyPoint(pt.az, pt.alt, viewAz, camera);
    if (prevDeltaAz !== null && Math.abs(proj.deltaAz - prevDeltaAz) > 120) {
      if (current.length > 1) segments.push(current);
      current = [];
    }
    current.push({ x: proj.x, y: proj.y, alt: pt.alt, sunlit: pt.sunlit });
    prevDeltaAz = proj.deltaAz;
  }
  if (current.length > 1) segments.push(current);
  return segments;
}

function drawIssTrajectorySegments(
  ctx: CanvasRenderingContext2D,
  segments: readonly IssScreenSegment[],
  camera: SkyCameraMetrics,
  highlighted: boolean
): void {
  const s = clamp(camera.uiScale, 0.9, 1.35);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, camera.width, camera.horizonY + 4);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const seg of segments) {
    let idx = 0;
    while (idx < seg.length - 1) {
      const runSunlit = seg[idx].sunlit;
      let endIdx = idx + 1;
      while (endIdx < seg.length && seg[endIdx].sunlit === runSunlit) {
        endIdx++;
      }
      const sliceEnd = Math.min(endIdx, seg.length - 1);

      ctx.beginPath();
      ctx.moveTo(seg[idx].x, seg[idx].y);
      for (let k = idx + 1; k <= sliceEnd; k++) {
        ctx.lineTo(seg[k].x, seg[k].y);
      }

      if (runSunlit) {
        ctx.setLineDash([]);
        // Crisp double-pass wide semi-transparent under-stroke + bright core stroke (zero CPU shadowBlur)
        ctx.strokeStyle = ISS_COLOR;
        ctx.globalAlpha = highlighted ? 0.28 : 0.18;
        ctx.lineWidth = (highlighted ? 6.5 : 4.5) * s;
        ctx.stroke();

        ctx.globalAlpha = highlighted ? 0.96 : 0.74;
        ctx.lineWidth = (highlighted ? 2.5 : 1.7) * s;
        ctx.stroke();
      } else {
        ctx.setLineDash([4 * s, 5 * s]);
        ctx.strokeStyle = 'rgba(148, 168, 200, 0.56)';
        ctx.globalAlpha = highlighted ? 0.8 : 0.5;
        ctx.lineWidth = (highlighted ? 1.6 : 1.2) * s;
        ctx.stroke();
      }

      idx = sliceEnd;
    }

    // Directional travel chevrons along the arc
    ctx.setLineDash([]);
    ctx.strokeStyle = ISS_COLOR;
    ctx.globalAlpha = highlighted ? 0.92 : 0.65;
    ctx.lineWidth = 1.3 * s;
    const step = Math.max(4, Math.floor(seg.length / 4));
    for (let i = step; i < seg.length - 1; i += step) {
      const a = seg[i - 1];
      const b = seg[i];
      if (b.x < -20 || b.x > camera.width + 20) continue;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const len = (highlighted ? 6.5 : 5) * s;
      ctx.beginPath();
      ctx.moveTo(b.x - Math.cos(ang - 0.52) * len, b.y - Math.sin(ang - 0.52) * len);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x - Math.cos(ang + 0.52) * len, b.y - Math.sin(ang + 0.52) * len);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function buildIssBeaconCandidates(
  posX: number,
  posY: number,
  pw: number,
  ph: number,
  s: number
): LabelBox[] {
  const ox = Math.round(10 * s);
  const oy = Math.round(8 * s);
  return [
    { x1: posX + ox, y1: posY - ph * 0.5, x2: posX + ox + pw, y2: posY + ph * 0.5 },
    { x1: posX - ox - pw, y1: posY - ph * 0.5, x2: posX - ox, y2: posY + ph * 0.5 },
    { x1: posX - pw * 0.5, y1: posY - ph - oy, x2: posX + pw * 0.5, y2: posY - oy },
    { x1: posX - pw * 0.5, y1: posY + oy, x2: posX + pw * 0.5, y2: posY + ph + oy },
  ];
}

function buildFocusedPeakCandidates(
  peakX: number,
  peakY: number,
  bw: number,
  bh: number,
  s: number,
  width: number
): LabelBox[] {
  const clampedX = clamp(peakX - bw * 0.5, 8, width - bw - 8);
  const aboveY = peakY - bh - Math.round(7 * s);
  const belowY = peakY + Math.round(10 * s);
  const preferBelow = peakY < Math.round(34 * s);
  const firstY = preferBelow ? belowY : aboveY;
  const secondY = preferBelow ? aboveY : belowY;
  return [
    { x1: clampedX, y1: firstY, x2: clampedX + bw, y2: firstY + bh },
    { x1: clampedX, y1: secondY, x2: clampedX + bw, y2: secondY + bh },
    { x1: peakX + Math.round(10 * s), y1: peakY - bh * 0.5, x2: peakX + Math.round(10 * s) + bw, y2: peakY + bh * 0.5 },
    { x1: peakX - Math.round(10 * s) - bw, y1: peakY - bh * 0.5, x2: peakX - Math.round(10 * s), y2: peakY + bh * 0.5 },
  ];
}

function drawFocusedPassBadges(
  ctx: CanvasRenderingContext2D,
  pass: VisiblePass,
  viewAz: number,
  camera: SkyCameraMetrics,
  suppressPeakLabel: boolean,
  occupiedBoxes: LabelBox[],
  preReservedPeakBox?: LabelBox | null
): void {
  const s = camera.uiScale;
  const riseProj = projectSkyPoint(pass.riseAz, 0, viewAz, camera);
  const setProj = projectSkyPoint(pass.setAz, 0, viewAz, camera);
  const peakProj = projectSkyPoint(pass.peakAz, pass.peakAlt, viewAz, camera);

  const fontSize = Math.round(10 * s * 10) / 10;
  const font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const maxY = camera.horizonY - 4;

  ctx.save();
  ctx.font = font;
  ctx.textBaseline = 'middle';

  const drawTick = (x: number, label: string) => {
    if (x < 12 * s || x > camera.width - 12 * s) return;
    ctx.strokeStyle = ISS_COLOR;
    ctx.lineWidth = 1.5 * clamp(s, 0.9, 1.35);
    ctx.beginPath();
    ctx.moveTo(x, camera.horizonY - 7 * s);
    ctx.lineTo(x, camera.horizonY + 4 * s);
    ctx.stroke();

    const w = measureCachedTextWidth(ctx, font, label) + Math.round(10 * s);
    const h = Math.round(15 * s);
    const baseY1 = camera.horizonY - Math.round(24 * s);
    const shiftUpY1 = camera.horizonY - Math.round(42 * s);
    const candidates: LabelBox[] = [
      { x1: x - w * 0.5, y1: baseY1, x2: x + w * 0.5, y2: baseY1 + h },
      { x1: x - w * 0.5, y1: shiftUpY1, x2: x + w * 0.5, y2: shiftUpY1 + h },
    ];
    const placed = tryReserveLabelBox(occupiedBoxes, candidates, camera.width, maxY);
    if (!placed) return;

    ctx.fillStyle = 'rgba(10, 16, 28, 0.82)';
    ctx.beginPath();
    ctx.roundRect(placed.x1, placed.y1, w, h, Math.round(4 * s));
    ctx.fill();

    ctx.fillStyle = ISS_COLOR;
    ctx.textAlign = 'center';
    ctx.fillText(label, (placed.x1 + placed.x2) * 0.5, (placed.y1 + placed.y2) * 0.5 + 0.5);
  };

  drawTick(riseProj.x, 'RISE');
  drawTick(setProj.x, 'SET');

  if (!suppressPeakLabel && peakProj.x >= 16 * s && peakProj.x <= camera.width - 16 * s) {
    const badge = `ISS · ${Math.round(pass.peakAlt)}° Peak`;
    const bw = measureCachedTextWidth(ctx, font, badge) + Math.round(14 * s);
    const bh = Math.round(19 * s);

    const placed =
      preReservedPeakBox ??
      tryReserveLabelBox(
        occupiedBoxes,
        buildFocusedPeakCandidates(peakProj.x, peakProj.y, bw, bh, s, camera.width),
        camera.width,
        maxY
      );

    ctx.fillStyle = ISS_COLOR;
    ctx.beginPath();
    ctx.arc(peakProj.x, peakProj.y, 4 * clamp(s, 0.9, 1.35), 0, Math.PI * 2);
    ctx.fill();

    if (placed) {
      ctx.fillStyle = 'rgba(10, 16, 28, 0.88)';
      ctx.strokeStyle = ISS_COLOR;
      ctx.lineWidth = Math.max(0.95, 1 * s);
      ctx.beginPath();
      ctx.roundRect(placed.x1, placed.y1, placed.x2 - placed.x1, placed.y2 - placed.y1, Math.round(9 * s));
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fbff';
      ctx.textAlign = 'center';
      ctx.fillText(badge, (placed.x1 + placed.x2) * 0.5, (placed.y1 + placed.y2) * 0.5 + 0.5);
    }
  }

  ctx.restore();
}

export function drawIssBackArcs(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  tracks: readonly SatelliteTrack[],
  focusedPass: VisiblePass | null,
  isHovered: boolean,
  occupiedBoxes: LabelBox[]
): IssBackArcsResult {
  ensureHudOccupied(occupiedBoxes, camera);

  let combinedPeakSatId: number | null = null;
  let focusedSegments: IssScreenSegment[] | null = null;
  const trackSegmentsBySatId = new Map<number, IssScreenSegment[]>();
  const issPillBoxesBySatId = new Map<number, LabelBox>();
  let focusedPeakBox: LabelBox | null = null;

  const s = camera.uiScale;
  const maxY = camera.horizonY - 6;

  if (focusedPass) {
    const peakProj = projectSkyPoint(focusedPass.peakAz, focusedPass.peakAlt, viewAz, camera);
    for (const track of tracks) {
      if (track.sat.id !== focusedPass.sat.id || track.current.alt <= -0.5) continue;
      const pos = projectSkyPoint(track.current.az, track.current.alt, viewAz, camera);
      if (Math.hypot(pos.x - peakProj.x, pos.y - peakProj.y) <= 40 * s) {
        combinedPeakSatId = track.sat.id;
        break;
      }
    }

    focusedSegments = splitWrapSegments(focusedPass.points, viewAz, camera);
    drawIssTrajectorySegments(ctx, focusedSegments, camera, true);
  }

  const beaconFontSize = Math.round(10.5 * s * 10) / 10;
  const beaconFont = `600 ${beaconFontSize}px system-ui, -apple-system, sans-serif`;
  const padX = Math.round(14 * s);
  const ph = Math.round(18 * s);

  for (const track of tracks) {
    const isSameAsFocused = focusedPass?.sat.id === track.sat.id;
    if (!isSameAsFocused) {
      const segs = splitWrapSegments(track.points, viewAz, camera);
      trackSegmentsBySatId.set(track.sat.id, segs);
      drawIssTrajectorySegments(ctx, segs, camera, isHovered);
    }

    if (track.current.alt <= -0.5) continue;
    const pos = projectSkyPoint(track.current.az, track.current.alt, viewAz, camera);
    if (pos.x < -16 || pos.x > camera.width + 16 || pos.y > camera.horizonY + 6) continue;

    // Reserve ISS pill box ahead of planet/star/constellation label placement
    const isCombinedPeak = combinedPeakSatId === track.sat.id;
    const text = isCombinedPeak
      ? `ISS · ${Math.round(track.current.alt)}° Peak`
      : `ISS · ${Math.round(track.current.alt)}°`;
    const tw = measureCachedTextWidth(ctx, beaconFont, text);
    const pw = tw + padX;
    const candidates = buildIssBeaconCandidates(pos.x, pos.y, pw, ph, s);
    const placed = tryReserveLabelBox(occupiedBoxes, candidates, camera.width, maxY);
    if (placed) {
      issPillBoxesBySatId.set(track.sat.id, placed);
    }
  }

  // Reserve focused pass peak badge box ahead of planet/star/constellation placement
  if (focusedPass && combinedPeakSatId === null) {
    const peakProj = projectSkyPoint(focusedPass.peakAz, focusedPass.peakAlt, viewAz, camera);
    if (peakProj.x >= 16 * s && peakProj.x <= camera.width - 16 * s) {
      const peakFontSize = Math.round(10 * s * 10) / 10;
      const peakFont = `600 ${peakFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const badge = `ISS · ${Math.round(focusedPass.peakAlt)}° Peak`;
      const bw = measureCachedTextWidth(ctx, peakFont, badge) + Math.round(14 * s);
      const bh = Math.round(19 * s);
      focusedPeakBox = tryReserveLabelBox(
        occupiedBoxes,
        buildFocusedPeakCandidates(peakProj.x, peakProj.y, bw, bh, s, camera.width),
        camera.width,
        maxY
      );
    }
  }

  return {
    combinedPeakSatId,
    focusedSegments,
    trackSegmentsBySatId,
    issPillBoxesBySatId,
    focusedPeakBox,
  };
}

export function drawIssForegroundOverlay(
  ctx: CanvasRenderingContext2D,
  camera: SkyCameraMetrics,
  viewAz: number,
  tracks: readonly SatelliteTrack[],
  focusedPass: VisiblePass | null,
  combinedPeakSatId: number | null,
  isHovered: boolean,
  animTime: number,
  prefersReducedMotion: boolean,
  occupiedBoxes: LabelBox[],
  cached?: Partial<IssBackArcsResult>
): ScreenBeacon[] {
  ensureHudOccupied(occupiedBoxes, camera);

  const beacons: ScreenBeacon[] = [];
  const s = camera.uiScale;
  const strokeScale = clamp(s, 0.9, 1.35);
  const maxY = camera.horizonY - 6;

  // 1. Subtle dashed golden ghost trace over the panorama so path remains traceable behind tall buildings
  const drawGhostSegments = (segments: readonly IssScreenSegment[], alpha: number) => {
    if (segments.length === 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, camera.width, camera.horizonY + 4);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([4 * strokeScale, 5 * strokeScale]);
    ctx.strokeStyle = ISS_COLOR;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.25 * strokeScale;

    for (const seg of segments) {
      ctx.beginPath();
      ctx.moveTo(seg[0].x, seg[0].y);
      for (let i = 1; i < seg.length; i++) {
        ctx.lineTo(seg[i].x, seg[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  if (focusedPass) {
    const segs =
      cached?.focusedSegments ?? splitWrapSegments(focusedPass.points, viewAz, camera);
    drawGhostSegments(segs, 0.36);
  }
  for (const track of tracks) {
    if (focusedPass?.sat.id === track.sat.id) continue;
    const segs =
      cached?.trackSegmentsBySatId?.get(track.sat.id) ??
      splitWrapSegments(track.points, viewAz, camera);
    drawGhostSegments(segs, isHovered ? 0.35 : 0.28);
  }

  // 2. Crisp moving ISS beacon, halo, and non-overlapping pill above the panorama
  const beaconFontSize = Math.round(10.5 * s * 10) / 10;
  const beaconFont = `600 ${beaconFontSize}px system-ui, -apple-system, sans-serif`;
  const padX = Math.round(14 * s);
  const ph = Math.round(18 * s);
  const pillRadius = Math.round(9 * s);
  const textPadLeft = Math.round(7 * s);

  for (const track of tracks) {
    if (track.current.alt <= -0.5) continue;
    const pos = projectSkyPoint(track.current.az, track.current.alt, viewAz, camera);
    if (pos.x < -16 || pos.x > camera.width + 16 || pos.y > camera.horizonY + 6) continue;

    beacons.push({ track, x: pos.x, y: pos.y });

    const pulse = prefersReducedMotion ? 1 : 1 + 0.28 * Math.sin(animTime * 3.4);
    const baseR = 4.4 * strokeScale;

    ctx.save();
    const glowR = baseR * (isHovered ? 5.2 : 3.8) * pulse;
    const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, glowR);
    glow.addColorStop(0, ISS_COLOR);
    glow.addColorStop(0.35, track.current.sunlit ? ISS_COLOR : 'rgba(148,166,196,0.4)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = track.current.sunlit ? 0.72 : 0.35;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = track.current.sunlit ? '#ffffff' : '#96a6bf';
    ctx.strokeStyle = ISS_COLOR;
    ctx.lineWidth = (isHovered ? 2.2 : 1.6) * strokeScale;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, baseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const isCombinedPeak = combinedPeakSatId === track.sat.id;
    const text = isCombinedPeak
      ? `ISS · ${Math.round(track.current.alt)}° Peak`
      : `ISS · ${Math.round(track.current.alt)}°`;
    const tw = measureCachedTextWidth(ctx, beaconFont, text);
    const pw = tw + padX;

    const placed =
      cached?.issPillBoxesBySatId?.get(track.sat.id) ??
      tryReserveLabelBox(
        occupiedBoxes,
        buildIssBeaconCandidates(pos.x, pos.y, pw, ph, s),
        camera.width,
        maxY
      );

    if (placed) {
      const lx = placed.x1;
      const ly = placed.y1;
      const lw = placed.x2 - placed.x1;
      const lh = placed.y2 - placed.y1;

      ctx.fillStyle =
        isHovered || isCombinedPeak ? 'rgba(18, 28, 46, 0.92)' : 'rgba(10, 16, 28, 0.84)';
      ctx.strokeStyle = isHovered || isCombinedPeak ? ISS_COLOR : 'rgba(255, 217, 125, 0.45)';
      ctx.lineWidth = (isHovered || isCombinedPeak ? 1.3 : 1) * clamp(s, 0.9, 1.35);
      ctx.beginPath();
      ctx.roundRect(lx, ly, lw, lh, pillRadius);
      ctx.fill();
      ctx.stroke();

      ctx.font = beaconFont;
      ctx.fillStyle = track.current.sunlit || isCombinedPeak ? ISS_COLOR : '#b6c4da';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, lx + textPadLeft, ly + lh * 0.5 + 0.5);
    }

    ctx.restore();
  }

  // 3. Focused pass RISE / Peak / SET badges crisp above panorama
  if (focusedPass) {
    drawFocusedPassBadges(
      ctx,
      focusedPass,
      viewAz,
      camera,
      combinedPeakSatId !== null,
      occupiedBoxes,
      cached?.focusedPeakBox
    );
  }

  return beacons;
}
