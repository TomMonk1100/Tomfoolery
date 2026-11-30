import { playDialTick } from '../foley';

export interface TweetStarfieldIndex {
  total: number;
  minYear: number;
  maxYear: number;
  yearCounts: Record<string, number>;
  monthDayCounts: Record<string, number>;
  points: Array<[number, number, number, number]>;
}

interface PreparedStarfield {
  index: TweetStarfieldIndex;
  count: number;
  yearSpan: number;
  displayX: Float32Array;
  displayY: Float32Array;
  hourNorm: Float32Array;
  starColorIdx: Uint8Array;
  starSize: Float32Array;
  starAlpha: Float32Array;
  pointsByDay: Map<number, number[]>;
  peakYearByDay: Map<number, number>;
  peakYearLabel: string;
}

interface PixiRuntime {
  app: import('pixi.js').Application;
  bgSprite: import('pixi.js').Sprite;
  bgTexture: import('pixi.js').Texture;
  overlay: import('pixi.js').Graphics;
}

interface DecadeDialInstance {
  root: HTMLElement;
  stageEl: HTMLElement;
  canvas: HTMLCanvasElement;
  rangeEl: HTMLInputElement | null;
  dateLabelEl: HTMLElement | null;
  dayCountEl: HTMLElement | null;
  densityHintEl: HTMLElement | null;
  hoverReadoutEl: HTMLElement | null;
  offCanvas: HTMLCanvasElement;
  offCtx: CanvasRenderingContext2D;
  offDirty: boolean;
  pixi: PixiRuntime | null;
  ctx2d: CanvasRenderingContext2D | null;
  mode: 'pending' | 'pixi' | 'canvas2d' | 'reduced';
  width: number;
  height: number;
  dpr: number;
  curM: number;
  curD: number;
  activeYearIdx: number;
  reticleYNorm: number;
  userPinnedYear: boolean;
  isDragging: boolean;
  lastPointerX: number;
  lastMoveTime: number;
  lastSliderVal: number;
  lastSliderTime: number;
  hoverPos: { x: number; y: number } | null;
  hoverStarIdx: number;
  debounceTimer: number;
  rafId: number;
  isVisible: boolean;
  initialized: boolean;
  destroyed: boolean;
  abortController: AbortController;
  intersectionObserver: IntersectionObserver;
  resizeObserver: ResizeObserver | null;
  reducedMotionQuery: MediaQueryList;
  destroy: () => void;
}

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const STAR_COLORS_CSS = [
  '#f7efe0', // warm ivory
  '#dce7f9', // cool starlight blue
  '#f0cf93', // soft amber
  '#c9d8ef', // silver-blue
];

const PAD_X = 8;
const PAD_Y = 10;
const DEBOUNCE_MS = 90;

let cachedPrepared: PreparedStarfield | null = null;
let pendingLoad: Promise<PreparedStarfield | null> | null = null;
const activeInstances = new Map<HTMLElement, DecadeDialInstance>();
let swapHookBound = false;

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

function dayKey(m: number, d: number): number {
  return (m << 5) | d;
}

function isValidCalendarDay(m: number, d: number): boolean {
  if (!Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12 || d < 1) {
    return false;
  }
  const dt = new Date(Date.UTC(2012, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function dayOfYearToMonthDay(dayOfYear: number): { m: number; d: number } {
  const clamped = clamp(Math.round(dayOfYear), 1, 366);
  const dt = new Date(Date.UTC(2012, 0, clamped));
  return { m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function monthDayToDayOfYear(m: number, d: number): number {
  const start = Date.UTC(2012, 0, 1);
  const target = Date.UTC(2012, m - 1, d);
  return clamp(Math.round((target - start) / 86_400_000) + 1, 1, 366);
}

function formatHour(hourFloat: number): string {
  const totalMins = Math.round(clamp(hourFloat, 0, 23.99) * 60);
  const h24 = Math.floor(totalMins / 60) % 24;
  const min = totalMins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, '0')} ${period}`;
}

function hashPoint(
  idx: number,
  a: number,
  b: number,
  c: number,
  d: number
): [number, number] {
  let h1 = (idx + 1) * 0x9e3779b1;
  h1 ^= Math.imul(Math.round(a * 1000) + 17, 0x85ebca6b);
  h1 ^= Math.imul(Math.round(b * 1000) + 31, 0xc2b2ae35);
  h1 ^= Math.imul(c * 131 + d, 0x27d4eb2f);
  h1 = Math.imul(h1 ^ (h1 >>> 15), 0x85ebca6b);
  h1 = Math.imul(h1 ^ (h1 >>> 13), 0xc2b2ae35);
  h1 ^= h1 >>> 16;

  let h2 = Math.imul(h1 ^ 0x6c078965, 0x27d4eb2f);
  h2 ^= h2 >>> 15;
  h2 = Math.imul(h2, 0x9e3779b1);
  h2 ^= h2 >>> 13;

  return [(h1 >>> 0) / 4294967296, (h2 >>> 0) / 4294967296];
}

function prepareStarfield(index: TweetStarfieldIndex): PreparedStarfield {
  const count = index.points.length;
  const yearSpan = Math.max(1, index.maxYear - index.minYear + 1);
  const displayX = new Float32Array(count);
  const displayY = new Float32Array(count);
  const hourNorm = new Float32Array(count);
  const starColorIdx = new Uint8Array(count);
  const starSize = new Float32Array(count);
  const starAlpha = new Float32Array(count);
  const pointsByDay = new Map<number, number[]>();
  const dayYearCounts = new Map<number, Map<number, number>>();

  for (let i = 0; i < count; i++) {
    const pt = index.points[i];
    const yearOffset = pt[0];
    const hour = pt[1];
    const m = pt[2];
    const d = pt[3];

    const [u1, u2] = hashPoint(i, yearOffset, hour, m, d);
    const isExactHour = Math.abs(hour - Math.round(hour)) < 1e-4;

    let jitteredYear = yearOffset;
    let jitteredHour = hour;

    if (isExactHour) {
      if (hour < 0.01) {
        // Midnight :00 bursts form a soft West Texas star band near the zenith edge
        jitteredHour = 0.06 + u1 * 0.88;
      } else {
        jitteredHour = clamp(hour + (u1 - 0.5) * 0.56, 0.05, 23.95);
      }
      jitteredYear = clamp(yearOffset + (u2 - 0.5) * 0.0045, 0.002, yearSpan - 0.002);
    } else {
      jitteredHour = clamp(hour + (u1 - 0.5) * 0.04, 0.04, 23.96);
      jitteredYear = clamp(yearOffset + (u2 - 0.5) * 0.0015, 0.002, yearSpan - 0.002);
    }

    displayX[i] = clamp(jitteredYear / yearSpan, 0.0015, 0.9985);
    displayY[i] = clamp(jitteredHour / 24, 0.003, 0.997);
    hourNorm[i] = clamp(hour / 24, 0, 1);

    // Deterministic visual variety: ~12% brighter landmark stars, ~88% quiet background stars
    const tier = (u1 * 13 + u2 * 7) % 1;
    if (tier > 0.88) {
      starSize[i] = 1.25 + u2 * 0.45;
      starAlpha[i] = 0.62 + u1 * 0.22;
    } else if (tier > 0.55) {
      starSize[i] = 0.95 + u2 * 0.28;
      starAlpha[i] = 0.42 + u1 * 0.18;
    } else {
      starSize[i] = 0.72 + u2 * 0.22;
      starAlpha[i] = 0.24 + u1 * 0.16;
    }

    starColorIdx[i] = u2 < 0.5 ? 0 : u2 < 0.72 ? 1 : u2 < 0.9 ? 2 : 3;

    const k = dayKey(m, d);
    let arr = pointsByDay.get(k);
    if (!arr) {
      arr = [];
      pointsByDay.set(k, arr);
    }
    arr.push(i);

    const yIdx = clamp(Math.floor(yearOffset), 0, yearSpan - 1);
    let yMap = dayYearCounts.get(k);
    if (!yMap) {
      yMap = new Map<number, number>();
      dayYearCounts.set(k, yMap);
    }
    yMap.set(yIdx, (yMap.get(yIdx) ?? 0) + 1);
  }

  const peakYearByDay = new Map<number, number>();
  for (const [k, yMap] of dayYearCounts.entries()) {
    let bestY = 0;
    let bestCount = -1;
    for (const [yIdx, c] of yMap.entries()) {
      if (c > bestCount) {
        bestCount = c;
        bestY = yIdx;
      }
    }
    peakYearByDay.set(k, bestY);
  }

  let peakYear = '';
  let peakCount = 0;
  for (const [yr, c] of Object.entries(index.yearCounts ?? {})) {
    if (c > peakCount) {
      peakCount = c;
      peakYear = yr;
    }
  }
  const peakYearLabel = peakYear
    ? `Peak year ${peakYear} (${peakCount.toLocaleString()})`
    : '2008–2018 archive';

  return {
    index,
    count,
    yearSpan,
    displayX,
    displayY,
    hourNorm,
    starColorIdx,
    starSize,
    starAlpha,
    pointsByDay,
    peakYearByDay,
    peakYearLabel,
  };
}

async function loadStarfield(): Promise<PreparedStarfield | null> {
  if (cachedPrepared) return cachedPrepared;
  if (pendingLoad) return pendingLoad;

  pendingLoad = (async () => {
    try {
      const res = await fetch('/archive/tweet-starfield.json');
      if (!res.ok) return null;
      const data = (await res.json()) as TweetStarfieldIndex;
      if (!data || !Array.isArray(data.points)) return null;
      cachedPrepared = prepareStarfield(data);
      return cachedPrepared;
    } catch {
      return null;
    } finally {
      pendingLoad = null;
    }
  })();

  return pendingLoad;
}

function getInitialDateFromPage(): { m: number; d: number } {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const dateParam = params.get('date');
    if (dateParam && /^\d{2}-\d{2}$/.test(dateParam)) {
      const m = parseInt(dateParam.slice(0, 2), 10);
      const d = parseInt(dateParam.slice(3), 10);
      if (isValidCalendarDay(m, d)) {
        return { m, d };
      }
    }
  }
  const now = new Date();
  return { m: now.getMonth() + 1, d: now.getDate() };
}

function getStageDimensions(stageEl: HTMLElement): { width: number; height: number } {
  const rect = stageEl.getBoundingClientRect();
  const width = Math.max(240, Math.round(rect.width || stageEl.clientWidth || 640));
  const height = Math.max(180, Math.round(rect.height || stageEl.clientHeight || 260));
  return { width, height };
}

function normXToPx(nx: number, width: number): number {
  const plotW = Math.max(1, width - PAD_X * 2);
  return PAD_X + nx * plotW;
}

function normYToPx(ny: number, height: number): number {
  const plotH = Math.max(1, height - PAD_Y * 2);
  return PAD_Y + ny * plotH;
}

function pxToNormX(px: number, width: number): number {
  const plotW = Math.max(1, width - PAD_X * 2);
  return clamp((px - PAD_X) / plotW, 0, 0.9999);
}

function pxToNormY(py: number, height: number): number {
  const plotH = Math.max(1, height - PAD_Y * 2);
  return clamp((py - PAD_Y) / plotH, 0.02, 0.98);
}

function renderBackgroundCanvas(instance: DecadeDialInstance): void {
  const { width, height, dpr, offCanvas, offCtx } = instance;
  const targetW = Math.round(width * dpr);
  const targetH = Math.round(height * dpr);

  if (offCanvas.width !== targetW || offCanvas.height !== targetH) {
    offCanvas.width = targetW;
    offCanvas.height = targetH;
  }

  offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  offCtx.clearRect(0, 0, width, height);

  // West Texas Bortle-3 observatory backdrop
  const skyGrad = offCtx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, '#070b14');
  skyGrad.addColorStop(0.55, '#0c1322');
  skyGrad.addColorStop(1, '#131b2b');
  offCtx.fillStyle = skyGrad;
  offCtx.fillRect(0, 0, width, height);

  // Subtle warm zodiacal / Milky Way glow
  const glowA = offCtx.createRadialGradient(
    width * 0.34,
    height * 0.42,
    10,
    width * 0.34,
    height * 0.42,
    width * 0.45
  );
  glowA.addColorStop(0, 'rgba(224, 178, 90, 0.045)');
  glowA.addColorStop(0.55, 'rgba(130, 165, 220, 0.025)');
  glowA.addColorStop(1, 'rgba(0, 0, 0, 0)');
  offCtx.fillStyle = glowA;
  offCtx.fillRect(0, 0, width, height);

  const glowB = offCtx.createRadialGradient(
    width * 0.72,
    height * 0.62,
    8,
    width * 0.72,
    height * 0.62,
    width * 0.38
  );
  glowB.addColorStop(0, 'rgba(194, 103, 58, 0.035)');
  glowB.addColorStop(1, 'rgba(0, 0, 0, 0)');
  offCtx.fillStyle = glowB;
  offCtx.fillRect(0, 0, width, height);

  const yearSpan = cachedPrepared?.yearSpan ?? 11;

  // Vertical year meridian hairlines
  offCtx.lineWidth = 1;
  offCtx.strokeStyle = 'rgba(228, 208, 170, 0.075)';
  for (let y = 0; y <= yearSpan; y++) {
    const x = Math.round(normXToPx(y / yearSpan, width)) + 0.5;
    offCtx.beginPath();
    offCtx.moveTo(x, PAD_Y * 0.5);
    offCtx.lineTo(x, height - PAD_Y * 0.5);
    offCtx.stroke();
  }

  // Horizontal hour hairlines (6 AM, 12 PM, 6 PM)
  offCtx.strokeStyle = 'rgba(228, 208, 170, 0.055)';
  for (const hrFrac of [0.25, 0.5, 0.75]) {
    const y = Math.round(normYToPx(hrFrac, height)) + 0.5;
    offCtx.beginPath();
    offCtx.moveTo(PAD_X, y);
    offCtx.lineTo(width - PAD_X, y);
    offCtx.stroke();
  }

  // Render all 13,686 background stars onto the cached backdrop canvas
  if (cachedPrepared) {
    const { count, displayX, displayY, starColorIdx, starSize, starAlpha } =
      cachedPrepared;

    for (let i = 0; i < count; i++) {
      const sx = normXToPx(displayX[i], width);
      const sy = normYToPx(displayY[i], height);
      const r = starSize[i];
      const a = starAlpha[i];

      offCtx.globalAlpha = a;
      offCtx.fillStyle = STAR_COLORS_CSS[starColorIdx[i]];
      offCtx.beginPath();
      offCtx.arc(sx, sy, r, 0, Math.PI * 2);
      offCtx.fill();

      // Subtle soft halo on brighter landmark stars
      if (r > 1.32) {
        offCtx.globalAlpha = a * 0.22;
        offCtx.beginPath();
        offCtx.arc(sx, sy, r * 2.1, 0, Math.PI * 2);
        offCtx.fill();
      }
    }
    offCtx.globalAlpha = 1;
  }

  instance.offDirty = false;
}

function getDayFraction(m: number, d: number): number {
  const doy = monthDayToDayOfYear(m, d);
  return (doy - 1) / 366;
}

function paintPixiOverlay(instance: DecadeDialInstance, nowMs: number): void {
  const pixi = instance.pixi;
  if (!pixi) return;

  if (instance.offDirty) {
    renderBackgroundCanvas(instance);
    pixi.bgTexture.source.update();
  }

  const { width, height } = instance;
  const g = pixi.overlay;
  g.clear();

  const yearSpan = cachedPrepared?.yearSpan ?? 11;
  const dayFrac = getDayFraction(instance.curM, instance.curD);
  const pulse = instance.reducedMotionQuery.matches
    ? 0.5
    : 0.5 + 0.5 * Math.sin(nowMs * 0.0032);

  // Subtle brass meridian ticks for matching MM-DD across all 11 years
  for (let y = 0; y < yearSpan; y++) {
    const mx = normXToPx((y + dayFrac) / yearSpan, width);
    const isActiveYear = y === instance.activeYearIdx;
    g.moveTo(mx, PAD_Y * 0.5)
      .lineTo(mx, height - PAD_Y * 0.5)
      .stroke({
        width: isActiveYear ? 1.25 : 0.75,
        color: isActiveYear ? 0xe5b85c : 0xd4a44a,
        alpha: isActiveYear ? 0.36 : 0.14,
      });

    // Top & bottom brass notch ticks
    g.moveTo(mx, 0)
      .lineTo(mx, isActiveYear ? 7 : 4)
      .stroke({
        width: isActiveYear ? 1.6 : 1,
        color: 0xf2ca74,
        alpha: isActiveYear ? 0.85 : 0.42,
      });
    g.moveTo(mx, height)
      .lineTo(mx, height - (isActiveYear ? 7 : 4))
      .stroke({
        width: isActiveYear ? 1.6 : 1,
        color: 0xf2ca74,
        alpha: isActiveYear ? 0.85 : 0.42,
      });
  }

  // Hover cluster glow (when hovering over stars without dragging)
  if (instance.hoverPos && !instance.isDragging) {
    const hx = instance.hoverPos.x;
    const hy = instance.hoverPos.y;
    g.circle(hx, hy, 22).fill({ color: 0xe8b454, alpha: 0.07 });

    if (instance.hoverStarIdx >= 0 && cachedPrepared) {
      const sx = normXToPx(cachedPrepared.displayX[instance.hoverStarIdx], width);
      const sy = normYToPx(cachedPrepared.displayY[instance.hoverStarIdx], height);
      g.circle(sx, sy, 8.5).stroke({ width: 1, color: 0xf6d383, alpha: 0.55 });
      g.circle(sx, sy, 2.2).fill({ color: 0xfff5d6, alpha: 0.95 });
    }
  }

  // Luminous warm-gold highlights for all matching MM-DD stars across 2008–2018
  if (cachedPrepared) {
    const matches = cachedPrepared.pointsByDay.get(dayKey(instance.curM, instance.curD));
    if (matches && matches.length > 0) {
      const haloAlpha = 0.22 + pulse * 0.12;
      for (let i = 0; i < matches.length; i++) {
        const ptIdx = matches[i];
        const sx = normXToPx(cachedPrepared.displayX[ptIdx], width);
        const sy = normYToPx(cachedPrepared.displayY[ptIdx], height);

        g.circle(sx, sy, 6.2 + pulse * 1.4).fill({ color: 0xe8a838, alpha: haloAlpha });
        g.circle(sx, sy, 3.1).fill({ color: 0xffd372, alpha: 0.72 });
        g.circle(sx, sy, 1.55).fill({ color: 0xfff7dc, alpha: 0.98 });
      }
    }
  }

  // Primary brass tuning reticle
  const rx = normXToPx((instance.activeYearIdx + dayFrac) / yearSpan, width);
  const ry = normYToPx(instance.reticleYNorm, height);

  // Subtle horizontal sighting hairline
  g.moveTo(PAD_X, ry)
    .lineTo(Math.max(PAD_X, rx - 15), ry)
    .stroke({ width: 0.85, color: 0xf2c56b, alpha: 0.24 });
  g.moveTo(Math.min(width - PAD_X, rx + 15), ry)
    .lineTo(width - PAD_X, ry)
    .stroke({ width: 0.85, color: 0xf2c56b, alpha: 0.24 });

  // Brass reticle rings & 4 cardinal ticks
  g.circle(rx, ry, 13).stroke({ width: 1.35, color: 0xf2c56b, alpha: 0.86 });
  g.circle(rx, ry, 4.5).stroke({ width: 1, color: 0xffe4a0, alpha: 0.9 });

  g.moveTo(rx - 18, ry).lineTo(rx - 9, ry).stroke({ width: 1.2, color: 0xf2c56b, alpha: 0.85 });
  g.moveTo(rx + 9, ry).lineTo(rx + 18, ry).stroke({ width: 1.2, color: 0xf2c56b, alpha: 0.85 });
  g.moveTo(rx, ry - 18).lineTo(rx, ry - 9).stroke({ width: 1.2, color: 0xf2c56b, alpha: 0.85 });
  g.moveTo(rx, ry + 9).lineTo(rx, ry + 18).stroke({ width: 1.2, color: 0xf2c56b, alpha: 0.85 });

  pixi.app.renderer.render(pixi.app.stage);
}

function replaceCanvasFor2DFallback(instance: DecadeDialInstance): HTMLCanvasElement {
  const old = instance.canvas;
  const fresh = old.cloneNode(false) as HTMLCanvasElement;
  old.replaceWith(fresh);
  instance.canvas = fresh;
  return fresh;
}

function setupCanvas2DContext(instance: DecadeDialInstance): CanvasRenderingContext2D | null {
  let ctx = instance.canvas.getContext('2d');
  if (!ctx) {
    const fresh = replaceCanvasFor2DFallback(instance);
    ctx = fresh.getContext('2d');
  }
  if (!ctx) return null;
  syncCanvas2DBackingSize(instance, ctx);
  instance.ctx2d = ctx;
  return ctx;
}

function syncCanvas2DBackingSize(
  instance: DecadeDialInstance,
  ctx: CanvasRenderingContext2D
): void {
  const targetW = Math.round(instance.width * instance.dpr);
  const targetH = Math.round(instance.height * instance.dpr);
  if (instance.canvas.width !== targetW || instance.canvas.height !== targetH) {
    instance.canvas.width = targetW;
    instance.canvas.height = targetH;
  }
  ctx.setTransform(instance.dpr, 0, 0, instance.dpr, 0, 0);
}

function paintCanvas2DOverlay(instance: DecadeDialInstance, nowMs: number): void {
  if (instance.offDirty) {
    renderBackgroundCanvas(instance);
  }

  const ctx = instance.ctx2d ?? setupCanvas2DContext(instance);
  if (!ctx) return;
  syncCanvas2DBackingSize(instance, ctx);

  const { width, height } = instance;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(instance.offCanvas, 0, 0, width, height);

  const yearSpan = cachedPrepared?.yearSpan ?? 11;
  const dayFrac = getDayFraction(instance.curM, instance.curD);
  const pulse = instance.reducedMotionQuery.matches
    ? 0.5
    : 0.5 + 0.5 * Math.sin(nowMs * 0.0032);

  // Subtle brass meridian ticks for matching MM-DD across all 11 years
  for (let y = 0; y < yearSpan; y++) {
    const mx = normXToPx((y + dayFrac) / yearSpan, width);
    const isActiveYear = y === instance.activeYearIdx;

    ctx.strokeStyle = isActiveYear
      ? 'rgba(229, 184, 92, 0.36)'
      : 'rgba(212, 164, 74, 0.14)';
    ctx.lineWidth = isActiveYear ? 1.25 : 0.75;
    ctx.beginPath();
    ctx.moveTo(mx, PAD_Y * 0.5);
    ctx.lineTo(mx, height - PAD_Y * 0.5);
    ctx.stroke();

    ctx.strokeStyle = isActiveYear
      ? 'rgba(242, 202, 116, 0.85)'
      : 'rgba(242, 202, 116, 0.42)';
    ctx.lineWidth = isActiveYear ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(mx, 0);
    ctx.lineTo(mx, isActiveYear ? 7 : 4);
    ctx.moveTo(mx, height);
    ctx.lineTo(mx, height - (isActiveYear ? 7 : 4));
    ctx.stroke();
  }

  // Hover glow
  if (instance.hoverPos && !instance.isDragging) {
    const hx = instance.hoverPos.x;
    const hy = instance.hoverPos.y;
    ctx.fillStyle = 'rgba(232, 180, 84, 0.07)';
    ctx.beginPath();
    ctx.arc(hx, hy, 22, 0, Math.PI * 2);
    ctx.fill();

    if (instance.hoverStarIdx >= 0 && cachedPrepared) {
      const sx = normXToPx(cachedPrepared.displayX[instance.hoverStarIdx], width);
      const sy = normYToPx(cachedPrepared.displayY[instance.hoverStarIdx], height);
      ctx.strokeStyle = 'rgba(246, 211, 131, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 245, 214, 0.95)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Highlighted matching MM-DD stars
  if (cachedPrepared) {
    const matches = cachedPrepared.pointsByDay.get(dayKey(instance.curM, instance.curD));
    if (matches && matches.length > 0) {
      const haloAlpha = 0.22 + pulse * 0.12;
      for (let i = 0; i < matches.length; i++) {
        const ptIdx = matches[i];
        const sx = normXToPx(cachedPrepared.displayX[ptIdx], width);
        const sy = normYToPx(cachedPrepared.displayY[ptIdx], height);

        ctx.fillStyle = `rgba(232, 168, 56, ${haloAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 6.2 + pulse * 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 211, 114, 0.72)';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 247, 220, 0.98)';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Primary brass tuning reticle
  const rx = normXToPx((instance.activeYearIdx + dayFrac) / yearSpan, width);
  const ry = normYToPx(instance.reticleYNorm, height);

  ctx.strokeStyle = 'rgba(242, 197, 107, 0.24)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(PAD_X, ry);
  ctx.lineTo(Math.max(PAD_X, rx - 15), ry);
  ctx.moveTo(Math.min(width - PAD_X, rx + 15), ry);
  ctx.lineTo(width - PAD_X, ry);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(242, 197, 107, 0.86)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.arc(rx, ry, 13, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 228, 160, 0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(242, 197, 107, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rx - 18, ry);
  ctx.lineTo(rx - 9, ry);
  ctx.moveTo(rx + 9, ry);
  ctx.lineTo(rx + 18, ry);
  ctx.moveTo(rx, ry - 18);
  ctx.lineTo(rx, ry - 9);
  ctx.moveTo(rx, ry + 9);
  ctx.lineTo(rx, ry + 18);
  ctx.stroke();
}

function paintFrame(instance: DecadeDialInstance, nowMs = performance.now()): void {
  if (instance.destroyed) return;
  if (instance.mode === 'pixi' && instance.pixi) {
    paintPixiOverlay(instance, nowMs);
  } else if (instance.mode !== 'pending') {
    paintCanvas2DOverlay(instance, nowMs);
  }
}

function stopLoop(instance: DecadeDialInstance): void {
  if (instance.rafId) {
    cancelAnimationFrame(instance.rafId);
    instance.rafId = 0;
  }
}

function startLoop(instance: DecadeDialInstance): void {
  if (instance.destroyed || !instance.isVisible || document.hidden) return;
  if (instance.reducedMotionQuery.matches || instance.mode === 'reduced') {
    paintFrame(instance);
    return;
  }
  if (instance.mode === 'pending' || instance.rafId) return;

  const tick = (now: number) => {
    instance.rafId = 0;
    if (instance.destroyed || !instance.isVisible || document.hidden) return;
    if (instance.reducedMotionQuery.matches) {
      instance.mode = 'reduced';
      paintFrame(instance, now);
      return;
    }
    paintFrame(instance, now);
    instance.rafId = requestAnimationFrame(tick);
  };

  instance.rafId = requestAnimationFrame(tick);
}

function updateReadouts(instance: DecadeDialInstance): void {
  const { curM, curD } = instance;
  if (instance.dateLabelEl) {
    instance.dateLabelEl.textContent = `${MONTH_LONG[curM - 1]} ${curD}`;
  }

  if (instance.dayCountEl) {
    if (cachedPrepared) {
      const mmdd = `${String(curM).padStart(2, '0')}-${String(curD).padStart(2, '0')}`;
      const count =
        cachedPrepared.index.monthDayCounts[mmdd] ??
        cachedPrepared.pointsByDay.get(dayKey(curM, curD))?.length ??
        0;
      instance.dayCountEl.textContent =
        count === 0
          ? '0 stars'
          : count === 1
            ? '1 star across decade'
            : `${count} stars across decade`;
    } else {
      instance.dayCountEl.textContent = 'tuning…';
    }
  }

  if (instance.densityHintEl && cachedPrepared) {
    instance.densityHintEl.textContent = cachedPrepared.peakYearLabel;
  }

  if (instance.rangeEl) {
    const doy = String(monthDayToDayOfYear(curM, curD));
    if (instance.rangeEl.value !== doy) {
      instance.rangeEl.value = doy;
    }
    instance.rangeEl.setAttribute(
      'aria-valuetext',
      `${MONTH_LONG[curM - 1]} ${curD}`
    );
  }
}

function dispatchDialDate(m: number, d: number): void {
  window.dispatchEvent(
    new CustomEvent('tomfoolery:dial-date', {
      detail: { m, d },
    })
  );
}

function scheduleDialDateDispatch(instance: DecadeDialInstance, immediate = false): void {
  if (instance.debounceTimer) {
    window.clearTimeout(instance.debounceTimer);
    instance.debounceTimer = 0;
  }
  const { curM, curD } = instance;
  if (immediate) {
    dispatchDialDate(curM, curD);
    return;
  }
  instance.debounceTimer = window.setTimeout(() => {
    instance.debounceTimer = 0;
    if (!instance.destroyed) {
      dispatchDialDate(instance.curM, instance.curD);
    }
  }, DEBOUNCE_MS);
}

function findNearestStar(
  instance: DecadeDialInstance,
  px: number,
  py: number,
  maxDistPx: number
): number {
  if (!cachedPrepared) return -1;
  const { count, displayX, displayY } = cachedPrepared;
  const { width, height } = instance;
  const maxD2 = maxDistPx * maxDistPx;

  let bestIdx = -1;
  let bestD2 = maxD2;
  for (let i = 0; i < count; i++) {
    const sx = normXToPx(displayX[i], width);
    const dx = sx - px;
    if (Math.abs(dx) > maxDistPx) continue;
    const sy = normYToPx(displayY[i], height);
    const dy = sy - py;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function setTunedDay(
  instance: DecadeDialInstance,
  m: number,
  d: number,
  options: {
    yearIdx?: number;
    reticleYNorm?: number;
    playTick?: boolean;
    velocity?: number;
    dispatch?: 'none' | 'debounced' | 'immediate';
  } = {}
): void {
  if (!isValidCalendarDay(m, d)) return;
  const changed = m !== instance.curM || d !== instance.curD;
  instance.curM = m;
  instance.curD = d;

  if (typeof options.yearIdx === 'number') {
    const yearSpan = cachedPrepared?.yearSpan ?? 11;
    instance.activeYearIdx = clamp(Math.floor(options.yearIdx), 0, yearSpan - 1);
  }
  if (typeof options.reticleYNorm === 'number') {
    instance.reticleYNorm = clamp(options.reticleYNorm, 0.04, 0.96);
  }

  updateReadouts(instance);
  paintFrame(instance);

  if (changed && options.playTick) {
    playDialTick(options.velocity ?? 1);
  }
  if (options.dispatch === 'immediate') {
    scheduleDialDateDispatch(instance, true);
  } else if (options.dispatch === 'debounced') {
    scheduleDialDateDispatch(instance, false);
  }
}

function pointerPosInStage(
  instance: DecadeDialInstance,
  e: PointerEvent
): { x: number; y: number } {
  const rect = instance.canvas.getBoundingClientRect();
  return {
    x: clamp(e.clientX - rect.left, 0, instance.width),
    y: clamp(e.clientY - rect.top, 0, instance.height),
  };
}

function scrubAtCanvasPoint(
  instance: DecadeDialInstance,
  px: number,
  py: number,
  now: number
): void {
  const yearSpan = cachedPrepared?.yearSpan ?? 11;
  const nx = pxToNormX(px, instance.width);
  const ny = pxToNormY(py, instance.height);
  const yearOffset = clamp(nx * yearSpan, 0, yearSpan - 1e-6);
  const yearIdx = Math.floor(yearOffset);
  const dayFrac = yearOffset - yearIdx;
  const doy = clamp(Math.floor(dayFrac * 366) + 1, 1, 366);
  const { m, d } = dayOfYearToMonthDay(doy);

  const dt = Math.max(8, now - instance.lastMoveTime);
  const dx = Math.abs(px - instance.lastPointerX);
  const vel = clamp((dx / dt) * 1.4, 0.35, 2.6);
  instance.lastPointerX = px;
  instance.lastMoveTime = now;
  instance.userPinnedYear = true;

  setTunedDay(instance, m, d, {
    yearIdx,
    reticleYNorm: ny,
    playTick: true,
    velocity: vel,
    dispatch: 'debounced',
  });
}

function updateHoverReadout(instance: DecadeDialInstance, starIdx: number): void {
  if (!instance.hoverReadoutEl) return;
  if (starIdx < 0 || !cachedPrepared) {
    instance.hoverReadoutEl.textContent = '';
    return;
  }
  const pt = cachedPrepared.index.points[starIdx];
  const yr = cachedPrepared.index.minYear + Math.floor(pt[0]);
  const mName = MONTH_SHORT[pt[2] - 1] ?? '';
  instance.hoverReadoutEl.textContent = `${yr} · ${mName} ${pt[3]} · ${formatHour(pt[1])}`;
}

async function initializeRenderer(instance: DecadeDialInstance): Promise<void> {
  if (instance.initialized || instance.destroyed) return;
  instance.initialized = true;

  const dims = getStageDimensions(instance.stageEl);
  instance.width = dims.width;
  instance.height = dims.height;
  instance.dpr = Math.min(window.devicePixelRatio || 1, 2);
  instance.offDirty = true;

  // Kick off starfield JSON fetch immediately in parallel with PixiJS lazy chunk
  const starfieldPromise = loadStarfield().then((prepared) => {
    if (instance.destroyed) return null;
    if (prepared) {
      if (!instance.userPinnedYear) {
        const peakY = prepared.peakYearByDay.get(dayKey(instance.curM, instance.curD));
        if (typeof peakY === 'number') {
          instance.activeYearIdx = peakY;
        }
      }
      instance.offDirty = true;
      updateReadouts(instance);
      paintFrame(instance);
    }
    return prepared;
  });

  if (instance.reducedMotionQuery.matches) {
    instance.mode = 'reduced';
    setupCanvas2DContext(instance);
    paintFrame(instance);
    await starfieldPromise;
    return;
  }

  try {
    const PIXI = await import('pixi.js');
    if (instance.destroyed) return;

    const app = new PIXI.Application();
    await app.init({
      canvas: instance.canvas,
      width: instance.width,
      height: instance.height,
      backgroundAlpha: 0,
      preference: 'webgpu',
      antialias: true,
      autoDensity: true,
      autoStart: false,
      resolution: instance.dpr,
    });

    if (instance.destroyed) {
      try {
        app.destroy(
          { removeView: false },
          { children: true, texture: true, textureSource: true }
        );
      } catch {
        // ignore teardown errors on aborted init
      }
      return;
    }

    renderBackgroundCanvas(instance);
    const bgTexture = PIXI.Texture.from(instance.offCanvas);
    const bgSprite = new PIXI.Sprite(bgTexture);
    bgSprite.width = instance.width;
    bgSprite.height = instance.height;

    const overlay = new PIXI.Graphics();
    app.stage.addChild(bgSprite, overlay);

    instance.pixi = { app, bgSprite, bgTexture, overlay };
    instance.mode = 'pixi';
  } catch {
    if (instance.destroyed) return;
    instance.pixi = null;
    instance.mode = 'canvas2d';
    setupCanvas2DContext(instance);
  }

  paintFrame(instance);
  startLoop(instance);
  await starfieldPromise;
}

function bindInteractions(instance: DecadeDialInstance): void {
  const { signal } = instance.abortController;

  instance.stageEl.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const pos = pointerPosInStage(instance, e);
      instance.isDragging = true;
      instance.lastPointerX = pos.x;
      instance.lastMoveTime = performance.now();

      try {
        instance.stageEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      const hitIdx = findNearestStar(instance, pos.x, pos.y, 18);
      if (hitIdx >= 0 && cachedPrepared) {
        const pt = cachedPrepared.index.points[hitIdx];
        const yearIdx = Math.floor(pt[0]);
        instance.userPinnedYear = true;
        setTunedDay(instance, pt[2], pt[3], {
          yearIdx,
          reticleYNorm: cachedPrepared.displayY[hitIdx],
          playTick: true,
          velocity: 1.1,
          dispatch: 'debounced',
        });
      } else {
        scrubAtCanvasPoint(instance, pos.x, pos.y, performance.now());
      }
    },
    { signal }
  );

  instance.stageEl.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      const pos = pointerPosInStage(instance, e);
      if (instance.isDragging) {
        const dx = Math.abs(pos.x - instance.lastPointerX);
        if (dx < 1.5 && Math.abs(pos.y - normYToPx(instance.reticleYNorm, instance.height)) < 2) {
          return;
        }
        scrubAtCanvasPoint(instance, pos.x, pos.y, performance.now());
        return;
      }

      instance.hoverPos = pos;
      const hitIdx = findNearestStar(instance, pos.x, pos.y, 20);
      if (hitIdx !== instance.hoverStarIdx) {
        instance.hoverStarIdx = hitIdx;
        updateHoverReadout(instance, hitIdx);
      }
      if (instance.reducedMotionQuery.matches || instance.mode === 'reduced') {
        paintFrame(instance);
      }
    },
    { signal }
  );

  const endDrag = (e: PointerEvent) => {
    if (!instance.isDragging) return;
    instance.isDragging = false;
    try {
      if (instance.stageEl.hasPointerCapture(e.pointerId)) {
        instance.stageEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    scheduleDialDateDispatch(instance, true);
  };

  instance.stageEl.addEventListener('pointerup', endDrag, { signal });
  instance.stageEl.addEventListener('pointercancel', endDrag, { signal });
  instance.stageEl.addEventListener(
    'pointerleave',
    () => {
      instance.hoverPos = null;
      instance.hoverStarIdx = -1;
      updateHoverReadout(instance, -1);
      if (instance.reducedMotionQuery.matches || instance.mode === 'reduced') {
        paintFrame(instance);
      }
    },
    { signal }
  );

  if (instance.rangeEl) {
    instance.rangeEl.addEventListener(
      'input',
      () => {
        if (!instance.rangeEl) return;
        const val = parseInt(instance.rangeEl.value, 10);
        const now = performance.now();
        const dt = Math.max(10, now - instance.lastSliderTime);
        const delta = Math.abs(val - instance.lastSliderVal);
        const vel = clamp((delta / dt) * 18, 0.35, 2.5);
        instance.lastSliderVal = val;
        instance.lastSliderTime = now;

        const { m, d } = dayOfYearToMonthDay(val);
        setTunedDay(instance, m, d, {
          playTick: true,
          velocity: vel,
          dispatch: 'debounced',
        });
      },
      { signal }
    );

    instance.rangeEl.addEventListener(
      'change',
      () => {
        if (!instance.rangeEl) return;
        const val = parseInt(instance.rangeEl.value, 10);
        const { m, d } = dayOfYearToMonthDay(val);
        setTunedDay(instance, m, d, {
          dispatch: 'immediate',
        });
      },
      { signal }
    );
  }

  // Sync from #prev-day / #next-day / #today-btn / search results in tweets.astro
  window.addEventListener(
    'tomfoolery:tweets-day',
    (e: Event) => {
      const detail = (e as CustomEvent<{ m?: number; d?: number }>).detail;
      if (!detail || !isValidCalendarDay(Number(detail.m), Number(detail.d))) return;
      const m = Number(detail.m);
      const d = Number(detail.d);

      if (instance.debounceTimer) {
        window.clearTimeout(instance.debounceTimer);
        instance.debounceTimer = 0;
      }

      let nextYearIdx = instance.activeYearIdx;
      if (cachedPrepared && !instance.userPinnedYear) {
        const peakY = cachedPrepared.peakYearByDay.get(dayKey(m, d));
        if (typeof peakY === 'number') {
          nextYearIdx = peakY;
        }
      }

      setTunedDay(instance, m, d, {
        yearIdx: nextYearIdx,
        dispatch: 'none',
      });
    },
    { signal }
  );

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        stopLoop(instance);
      } else if (instance.isVisible && instance.initialized) {
        startLoop(instance);
      }
    },
    { signal }
  );

  const onMotionChange = () => {
    if (instance.reducedMotionQuery.matches) {
      stopLoop(instance);
      instance.mode = 'reduced';
      paintFrame(instance);
    } else if (instance.pixi) {
      instance.mode = 'pixi';
      if (instance.isVisible) startLoop(instance);
    } else if (instance.initialized) {
      instance.mode = 'canvas2d';
      if (instance.isVisible) startLoop(instance);
    }
  };

  if (typeof instance.reducedMotionQuery.addEventListener === 'function') {
    instance.reducedMotionQuery.addEventListener('change', onMotionChange, { signal });
  }
}

function createDialInstance(root: HTMLElement): DecadeDialInstance | null {
  const stageEl = root.querySelector<HTMLElement>('[data-dial-stage]');
  const canvas = root.querySelector<HTMLCanvasElement>('[data-dial-canvas]');
  if (!stageEl || !canvas) return null;

  const offCanvas = document.createElement('canvas');
  const offCtx = offCanvas.getContext('2d');
  if (!offCtx) return null;

  const initial = getInitialDateFromPage();
  const dims = getStageDimensions(stageEl);
  const abortController = new AbortController();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const instance: DecadeDialInstance = {
    root,
    stageEl,
    canvas,
    rangeEl: root.querySelector<HTMLInputElement>('[data-dial-range]'),
    dateLabelEl: root.querySelector<HTMLElement>('[data-dial-date-label]'),
    dayCountEl: root.querySelector<HTMLElement>('[data-dial-day-count]'),
    densityHintEl: root.querySelector<HTMLElement>('[data-dial-density-hint]'),
    hoverReadoutEl: root.querySelector<HTMLElement>('[data-dial-hover]'),
    offCanvas,
    offCtx,
    offDirty: true,
    pixi: null,
    ctx2d: null,
    mode: 'pending',
    width: dims.width,
    height: dims.height,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    curM: initial.m,
    curD: initial.d,
    activeYearIdx: 3, // default around 2011 until data/interaction tunes it
    reticleYNorm: 0.45,
    userPinnedYear: false,
    isDragging: false,
    lastPointerX: 0,
    lastMoveTime: 0,
    lastSliderVal: monthDayToDayOfYear(initial.m, initial.d),
    lastSliderTime: 0,
    hoverPos: null,
    hoverStarIdx: -1,
    debounceTimer: 0,
    rafId: 0,
    isVisible: false,
    initialized: false,
    destroyed: false,
    abortController,
    intersectionObserver: null as unknown as IntersectionObserver,
    resizeObserver: null,
    reducedMotionQuery,
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      stopLoop(this);
      if (this.debounceTimer) {
        window.clearTimeout(this.debounceTimer);
        this.debounceTimer = 0;
      }
      this.intersectionObserver.disconnect();
      this.resizeObserver?.disconnect();
      this.abortController.abort();

      if (this.pixi) {
        try {
          this.pixi.app.ticker?.stop?.();
          this.pixi.app.destroy(
            { removeView: false },
            { children: true, texture: true, textureSource: true }
          );
        } catch {
          // Guard against rapid swap mid-init or lost context
        }
        this.pixi = null;
      }
      this.ctx2d = null;
    },
  };

  updateReadouts(instance);
  bindInteractions(instance);

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.target !== root) continue;
        instance.isVisible = entry.isIntersecting;
        if (entry.isIntersecting) {
          if (!instance.initialized) {
            void initializeRenderer(instance);
          } else if (!document.hidden) {
            startLoop(instance);
          }
        } else {
          stopLoop(instance);
        }
      }
    },
    { threshold: 0.05 }
  );

  instance.intersectionObserver = observer;
  observer.observe(root);

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (instance.destroyed) return;
      const next = getStageDimensions(instance.stageEl);
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (
        next.width === instance.width &&
        next.height === instance.height &&
        nextDpr === instance.dpr
      ) {
        return;
      }
      instance.width = next.width;
      instance.height = next.height;
      instance.dpr = nextDpr;
      instance.offDirty = true;

      if (instance.pixi) {
        try {
          instance.pixi.app.renderer.resize(next.width, next.height);
          instance.pixi.bgSprite.width = next.width;
          instance.pixi.bgSprite.height = next.height;
        } catch {
          // ignore resize errors during teardown
        }
      }
      if (instance.initialized) {
        paintFrame(instance);
      }
    });
    ro.observe(stageEl);
    instance.resizeObserver = ro;
  }

  return instance;
}

export function initDecadeTuningDial(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  for (const [el, inst] of activeInstances.entries()) {
    if (!el.isConnected) {
      inst.destroy();
      activeInstances.delete(el);
    }
  }

  if (!swapHookBound) {
    swapHookBound = true;
    document.addEventListener('astro:before-swap', destroyDecadeTuningDial);
  }

  document.querySelectorAll<HTMLElement>('[data-decade-dial]').forEach((root) => {
    if (activeInstances.has(root)) return;
    const inst = createDialInstance(root);
    if (inst) {
      activeInstances.set(root, inst);
    }
  });
}

export function destroyDecadeTuningDial(): void {
  for (const inst of activeInstances.values()) {
    inst.destroy();
  }
  activeInstances.clear();
}
