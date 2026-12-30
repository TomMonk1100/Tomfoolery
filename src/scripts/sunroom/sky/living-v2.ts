import type { Painting } from './windows';
/** Animated details aligned to the flat, 16:9 landscape paintings. */
import type { SceneViewId } from './landmarks';
import { drawWindmill } from './ranch-machinery';
import { NightLife } from './night-life';
import { azAltToDir, projectDirection, type RectilinearCamera } from './camera-v2';

// Top-left source UV coordinates. Adjust these after the final paintings are available.
export const LANDSCAPE_DETAILS = {
  windmill: { hub: [0.38, 0.38], baseY: 0.61 },
  ranchBarn: [896 / 1672, 535 / 940] as const,
  burch: { center: [1158 / 1672, 165 / 940], height: 43 / 940 },
  townBeacons: [
    [1251 / 1672, 163 / 940],
    [634 / 1672, 365 / 940],
  ] as const,
  // Red-lens centers of the two Walker Street signal heads, in source pixels; amber and green follow to the right.
  // Cross heads serve Breckenridge Avenue. They are seen edge-on, so each shows one glint of its current color.
  townSignals: {
    heads: [[906, 637.5], [954.2, 637.5]] as const,
    crossHeads: [[726, 638.7], [716.2, 634.3], [1092.4, 628.5], [1107.4, 623.3]] as const,
    lensStep: [9.9, 0] as const,
    lensRadius: 2.5,
  },
  homestead: {
    pets: [0.50, 0.76],
    theo: [0.464, 0.794],
    scout: [0.512, 0.777],
    lantern: [0.405, 0.486],
  },
  bridge: {
    road: [[0, 0.646], [0.25, 0.602], [0.5, 0.562], [0.7, 0.526], [0.83, 0.506]],
    waterTowerBeacon: [953 / 1672, 399 / 940] as const,
  },
} as const;

export interface LivingMeteor {
  startAz: number;
  startAlt: number;
  endAz: number;
  endAlt: number;
  startedAtMs: number;
  durationMs: number;
}

export interface LivingHitTarget {
  readonly id: string;
  readonly kind: 'landmark' | 'pet' | 'lantern' | 'moon' | 'sun' | 'wildlife' | 'sign';
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  readonly label: string;
  readonly detail: string;
  readonly href?: string;
}

export interface LivingFrameState {
  readonly viewId: SceneViewId;
  readonly camera: RectilinearCamera;
  readonly sunAltDeg: number;
  readonly sunAzDeg?: number;
  readonly moonAltDeg?: number;
  readonly moonFrac?: number;
  readonly stormGlow?: number;
  readonly windSpeedMph: number;
  readonly windDirectionDeg: number;
  readonly rainIntensity: number; // 0..1
  readonly overcastFactor: number; // 0..1
  readonly animTimeSec: number;
  readonly nowMs: number;
  readonly month1to12: number;
  readonly prefersReducedMotion: boolean;
  readonly activeEventId: string | null;
  readonly mothResting: boolean;
  readonly neonPower?: number;
  readonly konamiFireflyUntilMs: number;
  readonly meteor: LivingMeteor | null;
  readonly speechBubble?: { text: string; uv?: readonly [number, number]; azDeg?: number; altDeg?: number; alpha: number } | null;
  /** Where the landscape sits on the stage right now. */
  readonly painting: Painting;
}

export interface LivingHitResult {
  readonly targets: LivingHitTarget[];
  /** Something is on the move and wants smooth frames. */
  readonly busy: boolean;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smooth(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Mix sepia-walnut daytime ink smoothly down to twilight/night silhouettes matching the sky. */
function sceneInkColor(sunAltDeg: number, alpha = 1): string {
  const day = smooth(-4, 16, sunAltDeg);
  const r = Math.round(18 + day * 41);
  const g = Math.round(20 + day * 23);
  const b = Math.round(26 + day * 6);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Map source UV to CSS pixels exactly as the landscape shader does. */
function landscapePoint({ width, height }: RectilinearCamera, painting: Painting, uv: readonly [number, number]) {
  const { w: paintW, h: paintH } = painting;
  const x = painting.x + uv[0] * paintW;
  const y = painting.y + uv[1] * paintH;
  return { x, y, paintW, paintH, visible: x >= -32 && x <= width + 32 && y >= -32 && y <= height + 32 };
}

/** Crisp FAA aviation warning beacon with pinpoint hot core and misty weather bloom. */
function drawAviationBeacon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  paintW: number,
  nightStrength: number,
  animTimeSec: number,
  phaseOffset: number,
  prefersReducedMotion: boolean,
  rainIntensity = 0
) {
  if (nightStrength <= 0.02) return;
  const pulse = prefersReducedMotion
    ? 0.55
    : Math.pow(0.5 + 0.5 * Math.sin(animTimeSec * 1.65 + phaseOffset), 3.0);
  const a = (0.14 + 0.78 * pulse) * nightStrength;
  const r = Math.max(3.6, paintW * 0.0044);
  const bloomR = r * 2.8 * (1 + rainIntensity * 0.55);
  // Wide misty outer scatter
  const outer = ctx.createRadialGradient(x, y, 0.5, x, y, bloomR);
  outer.addColorStop(0, `rgba(255, 48, 36, ${Math.min(1, a * 0.28)})`);
  outer.addColorStop(0.45, `rgba(225, 36, 28, ${a * 0.12})`);
  outer.addColorStop(1, 'rgba(200, 24, 20, 0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(x, y, bloomR, 0, Math.PI * 2);
  ctx.fill();
  // Crisp pinpoint incandescent core
  const core = ctx.createRadialGradient(x, y, 0, x, y, r * 1.25);
  core.addColorStop(0, `rgba(255, 214, 194, ${Math.min(1, a * 1.05)})`);
  core.addColorStop(0.24, `rgba(255, 52, 38, ${Math.min(1, a * 0.92)})`);
  core.addColorStop(1, 'rgba(220, 32, 24, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.25, 0, Math.PI * 2);
  ctx.fill();
}

/** Deterministic pseudo-random in [0, 1). */
function fracHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** A brief crossing, with short wing beats separated by glides. */
function drawSwallow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number,
  heading: number, direction: number, bank: number, beat: number, ink: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.scale(direction, 1);
  ctx.scale(size, size);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 0.16;
  ctx.lineCap = 'round';
  const lift = -0.38 - beat * 0.52;
  // Unequal wing arcs suggest the near and far wing during a turn.
  for (const side of [-1, 1]) {
    const tip = lift + side * bank * 0.42;
    ctx.beginPath();
    ctx.moveTo(0.15, 0);
    ctx.quadraticCurveTo(-0.12, tip - 0.25, -0.92, tip * side);
    ctx.quadraticCurveTo(-0.48, -0.12, -0.15, 0.12);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(0.35, 0);
  ctx.lineTo(0.06, -0.13);
  ctx.lineTo(-0.34, 0);
  ctx.lineTo(-0.66, 0.21);
  ctx.lineTo(-0.34, 0.12);
  ctx.lineTo(-0.55, 0.32);
  ctx.lineTo(-0.13, 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Interpolate by painted distance, keeping speed even across road segments. */
function roadPoint(road: readonly (readonly [number, number])[], progress: number) {
  const lengths = road.slice(1).map((p, i) => Math.hypot((p[0] - road[i][0]) * 16 / 9, p[1] - road[i][1]));
  let distance = clamp01(progress) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (distance <= lengths[i] || i === lengths.length - 1) {
      const t = clamp01(distance / lengths[i]);
      const a = road[i], b = road[i + 1];
      return { uv: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as const,
        slope: Math.atan2(b[1] - a[1], (b[0] - a[0]) * 16 / 9) };
    }
    distance -= lengths[i];
  }
  return { uv: road[0], slope: 0 };
}

export class LivingBreckenridgeLayer {
  private lastTargets: LivingHitTarget[] = [];
  private windTime: number | null = null;
  private wheelAngle = 0.35;
  private wheelRate = 0;
  private windBearing: number | null = null;
  private gustUntil = 0;
  readonly life = new NightLife();

  /** A tap on the windmill spins it up for a few seconds. */
  gust(animTimeSec: number) { this.gustUntil = animTimeSec + 4; }

  /** Integrate velocity so a change in the weather never jumps the wheel. */
  private advanceWind(state: LivingFrameState) {
    const time = state.animTimeSec;
    const bearing = state.windDirectionDeg * Math.PI / 180;
    const dt = this.windTime === null ? 0 : Math.max(0, Math.min(0.1, time - this.windTime));
    this.windTime = time;
    if (this.windBearing === null) this.windBearing = bearing;
    if (state.prefersReducedMotion) return;
    const ease = 1 - Math.exp(-dt / 1.8);
    const delta = Math.atan2(Math.sin(bearing - this.windBearing), Math.cos(bearing - this.windBearing));
    this.windBearing += delta * ease;
    const targetRate = time < this.gustUntil ? 3.4 : Math.min(2, Math.max(0, state.windSpeedMph * 0.085));
    const oldRate = this.wheelRate;
    this.wheelRate += (targetRate - this.wheelRate) * ease;
    this.wheelAngle = (this.wheelAngle + (oldRate + this.wheelRate) * 0.5 * dt) % (Math.PI * 2);
  }

  getHitTargets(): readonly LivingHitTarget[] {
    return this.lastTargets;
  }

  render(ctx: CanvasRenderingContext2D, state: LivingFrameState): LivingHitResult {
    const { camera, sunAltDeg, animTimeSec, prefersReducedMotion, viewId } = state;
    this.advanceWind(state);
    const dpr = camera.backingWidth / Math.max(1, camera.width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, camera.width, camera.height);

    const targets: LivingHitTarget[] = [];
    const proj = (az: number, alt: number) => projectDirection(azAltToDir(az, alt), camera);

    const dayW = smooth(-2, 18, sunAltDeg);
    const goldW = smooth(-6, 2.5, sunAltDeg) * (1 - smooth(6.5, 24, sunAltDeg));
    const twiW = smooth(-12, -3, sunAltDeg) * (1 - smooth(-2.5, 6, sunAltDeg));
    const nightW = 1 - smooth(-8, 1, sunAltDeg);
    const moonVis = smooth(2, 15, state.moonAltDeg ?? -10) * (state.moonFrac ?? 0) * nightW;
    const landscapeAlpha = state.painting.opacity;
    const point = (uv: readonly [number, number]) => landscapePoint(camera, state.painting, uv);
    const addTarget = (
      id: string, kind: LivingHitTarget['kind'],
      p: { x: number; y: number; visible: boolean }, radiusPx: number,
      label: string, detail: string,
    ) => {
      if (landscapeAlpha > 0.35 && p.visible) targets.push({ id, kind, x: p.x, y: p.y, radiusPx, label, detail });
    };

    ctx.save();
    ctx.globalAlpha = landscapeAlpha;

    // Lamplight lying on the ground: a soft warm ellipse, added so dark ground warms without graying.
    const lampPool = (p: { x: number; y: number }, rx: number, strength: number, amount: number) => {
      if (amount <= 0.03 || rx <= 1) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(p.x, p.y);
      ctx.scale(1, 0.28);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(232,138,44,${(strength * amount).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(206,110,30,${(strength * amount * 0.4).toFixed(3)})`);
      g.addColorStop(1, 'rgba(180,90,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    };

    if (landscapeAlpha > 0.01 && viewId === 'ranch') {
      const { hub, baseY } = LANDSCAPE_DETAILS.windmill;
      const p = point(hub);
      const base = point([hub[0], baseY]);
      const scale = (base.y - p.y) / 145;
      if (p.visible || base.visible) {
        ctx.save();
        // Ground contact shadow angled opposite the Sun's east-west bearing (fades out at night).
        const sunVisShadow = clamp01(dayW + goldW * 0.85);
        const sunSkew = -Math.sin(((state.sunAzDeg ?? 180) * Math.PI) / 180) * (1 - dayW * 0.4) * 28 * scale * sunVisShadow;
        ctx.fillStyle = `rgba(38,27,18,${(0.04 + dayW * 0.21 + goldW * 0.08) * (1 - state.overcastFactor * 0.45)})`;
        ctx.beginPath();
        ctx.ellipse(base.x + sunSkew * 0.45, base.y + 1, 22 * scale + Math.abs(sunSkew) * 0.48, 2.8 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.translate(p.x, p.y);
        ctx.scale(scale, scale);
        drawWindmill(
          ctx,
          prefersReducedMotion ? 0.35 : this.wheelAngle,
          {
            day: dayW,
            gold: goldW,
            twilight: twiW,
            overcast: state.overcastFactor,
            moonVis,
            stormGlow: state.stormGlow ?? 0,
            rain: state.rainIntensity,
          },
          this.windBearing ?? 0
        );
        ctx.restore();
        addTarget('windmill-north', 'landmark', p, Math.max(22, scale * 34),
          'North Ranch Windmill', `${Math.round(state.windSpeedMph)} mph breeze turning the wheel`);
      }
      const barn = point(LANDSCAPE_DETAILS.ranchBarn);
      lampPool(point([896 / 1672, 0.622]), barn.paintW * 0.075, 0.2, nightW);
      addTarget(
        'ranch-barn',
        'landmark',
        barn,
        34,
        'Red Hay Barn',
        sunAltDeg < 0 ? 'Warm lantern tucked inside the hay shed after dark' : 'Round hay bales stacked under the tin roof'
      );
    }

    if (landscapeAlpha > 0.01 && viewId === 'town') {
      // One illustrative cycle runs the 4-way: Breckenridge Avenue is red while Walker Street is green or amber.
      const phase = prefersReducedMotion ? 0 : animTimeSec % 68;
      const lens = phase < 34 ? 2 : phase < 38 ? 1 : 0;
      const rgb = ['255,65,36', '255,183,34', '52,238,152'][lens];
      const crossRgb = phase < 38 ? '255,65,36' : phase < 64 ? '52,238,152' : '255,183,34';
      const coreRgb = ['255,222,208', '255,244,198', '212,255,236'][lens];
      const wetSheen = state.rainIntensity > 0.06
        ? clamp01(state.rainIntensity * (0.45 + 0.55 * nightW))
        : nightW * 0.05;
      const stageNeon = smooth(2.0, -6.5, sunAltDeg) * (state.neonPower ?? 1);

      // Subtle warm storefront air-halation + Thurber brick street bounce (additive so overlapping pools blend cleanly).
      if (nightW > 0.03) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const airBoost = 1 + state.rainIntensity * 0.45 + state.overcastFactor * 0.18;
        // Restrained warm storefront air halation softening the glass-to-awning boundary
        for (const [u, v, wF, hF, str] of [
          [0.700, 0.775, 0.045, 0.034, 0.044],
          [0.757, 0.790, 0.036, 0.038, 0.036],
          [0.815, 0.715, 0.036, 0.040, 0.046],
          [0.875, 0.812, 0.036, 0.044, 0.042],
          [0.975, 0.830, 0.040, 0.054, 0.046],
          [0.240, 0.815, 0.060, 0.046, 0.042],
          [0.060, 0.830, 0.060, 0.056, 0.042],
          [0.400, 0.775, 0.028, 0.026, 0.032],
        ] as const) {
          const sp = point([u, v]);
          if (!sp.visible) continue;
          const rx = sp.paintW * wF;
          const ry = sp.paintH * hF;
          const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, rx));
          hg.addColorStop(0, `rgba(255, 162, 54, ${(str * nightW * airBoost).toFixed(3)})`);
          hg.addColorStop(0.55, `rgba(235, 128, 34, ${(str * 0.36 * nightW * airBoost).toFixed(3)})`);
          hg.addColorStop(1, 'rgba(220, 110, 24, 0)');
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.scale(1, ry / Math.max(1, rx));
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        // Subtle warm storefront bounce across the dark Thurber brick lane (clear & rainy nights)
        for (const [u, rxF, str] of [
          [0.78, 0.090, 0.050],
          [0.68, 0.060, 0.032],
          [0.36, 0.060, 0.032],
          [0.26, 0.080, 0.046],
        ] as const) {
          const bp = point([u, 0.925]);
          if (!bp.visible) continue;
          const rx = bp.paintW * rxF;
          const ry = bp.paintH * 0.042;
          const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, rx));
          bg.addColorStop(0, `rgba(240, 148, 44, ${(str * nightW).toFixed(3)})`);
          bg.addColorStop(0.6, `rgba(215, 118, 28, ${(str * 0.35 * nightW).toFixed(3)})`);
          bg.addColorStop(1, 'rgba(190, 96, 20, 0)');
          ctx.save();
          ctx.translate(bp.x, bp.y);
          ctx.scale(1, ry / Math.max(1, rx));
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Glossy vertical wet-brick specular column during rain
          if (state.rainIntensity > 0.06) {
            const colRx = bp.paintW * 0.022;
            const colRy = bp.paintH * 0.062;
            const wg = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, colRy));
            wg.addColorStop(0, `rgba(255, 174, 68, ${(str * 2.1 * wetSheen).toFixed(3)})`);
            wg.addColorStop(0.55, `rgba(235, 134, 38, ${(str * 0.85 * wetSheen).toFixed(3)})`);
            wg.addColorStop(1, 'rgba(210, 108, 24, 0)');
            ctx.save();
            ctx.translate(bp.x, bp.y);
            ctx.scale(colRx / Math.max(1, colRy), 1);
            ctx.fillStyle = wg;
            ctx.beginPath();
            ctx.arc(0, 0, colRy, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        // Faint vertical emerald neon reflection on wet brick beneath the Burch B during rain
        if (state.rainIntensity > 0.08 && stageNeon > 0.05) {
          const np = point([1158 / 1672, 0.935]);
          if (np.visible) {
            const nrX = np.paintW * 0.018;
            const nrY = np.paintH * 0.056;
            const ng = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, nrY));
            ng.addColorStop(0, `rgba(48, 224, 128, ${(0.058 * wetSheen * stageNeon).toFixed(3)})`);
            ng.addColorStop(1, 'rgba(24, 160, 88, 0)');
            ctx.save();
            ctx.translate(np.x, np.y);
            ctx.scale(nrX / Math.max(1, nrY), 1);
            ctx.fillStyle = ng;
            ctx.beginPath();
            ctx.arc(0, 0, nrY, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        ctx.restore();
      }

      const { heads, crossHeads, lensStep, lensRadius } = LANDSCAPE_DETAILS.townSignals;
      for (const [x, y] of crossHeads) {
        const lamp = point([x / 1672, y / 940]);
        if (!lamp.visible) continue;
        const r = lamp.paintW * lensRadius * 1.5 / 1672;
        const glint = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, r);
        glint.addColorStop(0, `rgba(${crossRgb},${(0.55 + 0.35 * nightW).toFixed(3)})`);
        glint.addColorStop(0.35, `rgba(${crossRgb},${(0.20 + 0.18 * nightW).toFixed(3)})`);
        glint.addColorStop(1, `rgba(${crossRgb},0)`);
        ctx.fillStyle = glint;
        ctx.fillRect(lamp.x - r, lamp.y - r, r * 2, r * 2);
      }
      for (const [x, y] of heads) {
        const lampU = (x + lens * lensStep[0]) / 1672;
        const lamp = point([lampU, (y + lens * lensStep[1]) / 940]);
        if (!lamp.visible) continue;
        const r = lamp.paintW * lensRadius / 1672;
        // Wide visor-offset atmospheric scatter (shifted slightly downward by hood visor)
        const wideR = r * 5.2 * (1 + state.rainIntensity * 0.55 + state.overcastFactor * 0.25);
        const wide = ctx.createRadialGradient(lamp.x, lamp.y + r * 0.35, 0, lamp.x, lamp.y + r * 0.35, wideR);
        wide.addColorStop(0, `rgba(${rgb},${(0.11 * nightW).toFixed(3)})`);
        wide.addColorStop(0.5, `rgba(${rgb},${(0.04 * nightW).toFixed(3)})`);
        wide.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = wide;
        ctx.beginPath();
        ctx.arc(lamp.x, lamp.y + r * 0.35, wideR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp luminous lens disk with hot core
        const halo = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, r * 2.2);
        halo.addColorStop(0, `rgba(${coreRgb},1)`);
        halo.addColorStop(0.22, `rgba(${rgb},0.94)`);
        halo.addColorStop(0.45, `rgba(${rgb},${(0.14 + 0.28 * nightW).toFixed(3)})`);
        halo.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = halo;
        ctx.fillRect(lamp.x - r * 2.2, lamp.y - r * 2.2, r * 4.4, r * 4.4);

        // Vertically elongated specular traffic-light reflection column on wet Thurber brick courses.
        if (wetSheen > 0.03) {
          const brick = point([lampU, 0.935]);
          if (brick.visible) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const rx = lamp.paintW * 0.015;
            const ry = lamp.paintH * 0.056;
            const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, ry));
            sg.addColorStop(0, `rgba(${rgb},${(0.17 * wetSheen).toFixed(3)})`);
            sg.addColorStop(0.55, `rgba(${rgb},${(0.06 * wetSheen).toFixed(3)})`);
            sg.addColorStop(1, `rgba(${rgb},0)`);
            ctx.save();
            ctx.translate(brick.x, brick.y);
            ctx.scale(rx / Math.max(1, ry), 1);
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(0, 0, ry, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            // Subtle broken horizontal brick-course shimmer glints along the reflection column
            if (state.rainIntensity > 0.06) {
              for (let k = 0; k < 4; k++) {
                const sway = prefersReducedMotion ? 0 : Math.sin(animTimeSec * 2.1 + k * 1.9 + x * 0.01) * 2.4;
                const bandY = brick.y + (k - 1.5) * ry * 0.42;
                const bandW = rx * (1.15 - Math.abs(k - 1.5) * 0.22);
                ctx.fillStyle = `rgba(${rgb},${(0.16 * wetSheen).toFixed(3)})`;
                ctx.beginPath();
                ctx.ellipse(brick.x + sway, bandY, bandW, Math.max(1.2, ry * 0.05), 0, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
          }
        }
      }
      // Crisp slow FAA red aviation beacons on the Burch roof mast and Walker St oil derrick crown.
      const beaconOn = smooth(1.5, -5.5, sunAltDeg);
      LANDSCAPE_DETAILS.townBeacons.forEach((uv, idx) => {
        const bp = point(uv);
        if (bp.visible) drawAviationBeacon(ctx, bp.x, bp.y, bp.paintW, beaconOn, animTimeSec, idx * 2.1, prefersReducedMotion, state.rainIntensity);
      });
      addTarget('thurber-brick', 'landmark', point([.47,.94]), 45,
        'Walker Street', 'Three downtown blocks are paved with Thurber brick.');
      addTarget('walker-derrick', 'landmark', point([634/1672,500/940]), 36,
        'Walker Street derrick', 'A reminder of Breckenridge’s oil boom.');
      addTarget('neris-courtyard', 'landmark', point([1500/1672,600/940]), 60,
        "Neri's Courtyard", 'Bar and grill at 223 West Walker, with a fountain and string lights in the courtyard next door.');
      addTarget('bertie-and-olif', 'landmark', point([1250/1672,700/940]), 32,
        'Bertie & Olif', 'The boutique at 207 West Walker Street.');
      const p = point(LANDSCAPE_DETAILS.burch.center);
      const bSize = p.paintH * LANDSCAPE_DETAILS.burch.height;
      if (p.visible && stageNeon > 0.01) {
        // Two-tier saturated emerald bloom around the painted B (never washes out the dark interior loops).
        const breath = prefersReducedMotion ? 1 : 0.96 + 0.04 * Math.sin(animTimeSec * 1.15);
        const rOuter = bSize * (2.4 + state.rainIntensity * 1.1);
        const outerG = ctx.createRadialGradient(p.x, p.y, bSize * 0.15, p.x, p.y, rOuter);
        outerG.addColorStop(0, `rgba(24, 185, 98, ${(0.085 * stageNeon * breath).toFixed(3)})`);
        outerG.addColorStop(0.5, `rgba(18, 145, 76, ${(0.032 * stageNeon * breath).toFixed(3)})`);
        outerG.addColorStop(1, 'rgba(14, 110, 60, 0)');
        ctx.fillStyle = outerG;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rOuter, 0, Math.PI * 2);
        ctx.fill();

        const rInner = bSize * 1.05;
        const innerG = ctx.createRadialGradient(p.x, p.y, bSize * 0.10, p.x, p.y, rInner);
        innerG.addColorStop(0, `rgba(42, 232, 126, ${(0.16 * stageNeon * breath).toFixed(3)})`);
        innerG.addColorStop(0.55, `rgba(28, 195, 108, ${(0.08 * stageNeon * breath).toFixed(3)})`);
        innerG.addColorStop(1, 'rgba(20, 140, 82, 0)');
        ctx.fillStyle = innerG;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rInner, 0, Math.PI * 2);
        ctx.fill();

        // Emerald neon spill clipped strictly below the parapet roofline (zero left-sky wedge).
        const roofPt = point([1158 / 1672, 200 / 940]);
        const pL = point([1100 / 1672, 187 / 940]);
        const pC = point([1158 / 1672, 187 / 940]);
        const pR = point([1322 / 1672, 187 / 940]);
        if (roofPt.visible && pC.visible) {
          const rx = bSize * 1.75;
          const ry = bSize * 0.72;
          const wetMetal = 1 + state.rainIntensity * 0.45;
          const pBotY = roofPt.y + ry * 2.2;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(pL.x, pL.y);
          ctx.lineTo(pC.x, pC.y);
          ctx.lineTo(pR.x, pR.y);
          ctx.lineTo(pR.x, pBotY);
          ctx.lineTo(pL.x, pBotY);
          ctx.closePath();
          ctx.clip();
          const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, rx));
          rg.addColorStop(0, `rgba(56, 224, 134, ${(0.18 * stageNeon * breath * wetMetal).toFixed(3)})`);
          rg.addColorStop(0.55, `rgba(28, 178, 98, ${(0.07 * stageNeon * breath * wetMetal).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(18, 128, 74, 0)');
          ctx.translate(roofPt.x, roofPt.y);
          ctx.scale(1, ry / Math.max(1, rx));
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      addTarget('burch-neon-b', 'sign', p, Math.max(24, bSize),
        'Burch Hotel Neon B', sunAltDeg < -2 ? 'Emerald rooftop sign glowing for evening' : 'First National Bank on Walker Street');
    }

    if (landscapeAlpha > 0.01 && (viewId === 'ranch' || viewId === 'town') && !prefersReducedMotion &&
      dayW > 0.15 && state.rainIntensity < 0.25) {
      // Each visit has its own pause, direction, height and loosely spaced birds.
      // The upper sky keeps crossings clear of rooftops and the windmill wheel.
      const period = 42;
      const clock = animTimeSec + (viewId === 'town' ? 13 : 0);
      const visit = Math.floor(clock / period);
      const elapsed = clock - visit * period;
      const seed = visit * 19 + (viewId === 'town' ? 103 : 7);
      const start = 2 + fracHash(seed) * 10;
      const count = 1 + Math.floor(fracHash(seed + 1) * 3);
      const dir = fracHash(seed + 2) < 0.5 ? 1 : -1;
      const height = viewId === 'town' ? .089 + fracHash(seed + 3)*.019
        : .15 + fracHash(seed + 3)*.065;
      const curve = 0.018 + fracHash(seed + 4) * 0.035;
      for (let i = 0; i < count; i++) {
        const local = elapsed - start - i * (0.75 + fracHash(seed + 5) * 0.8);
        const duration = 9 + fracHash(seed + 6) * 5 + i * 0.35;
        const t = local / duration;
        if (t <= 0 || t >= 1) continue;
        const u = dir > 0 ? t : 1 - t;
        const x0 = 0.06;
        const span = 0.88;
        const phase = Math.PI * u;
        const v = height + i * 0.009 - curve * Math.sin(phase) + 0.012 * u;
        const b = point([x0 + span * u, v]);
        const slope = (-curve * Math.PI * Math.cos(phase) + 0.012) * b.paintH / (span * b.paintW);
        const beatGroup = smooth(-0.25, 0.55, Math.sin(local * 1.9 + i));
        const beat = Math.sin(local * (19 + i * 1.3)) * beatGroup;
        const fade = smooth(0, 0.09, t) * (1 - smooth(0.91, 1, t));
        drawSwallow(ctx, b.x, b.y, Math.max(2.2, b.paintW * (0.0028 + i * 0.00025)),
          Math.atan(slope), dir, Math.cos(phase) * 0.5, beat, sceneInkColor(sunAltDeg, 0.55 * dayW * fade));
      }
    }

    if (landscapeAlpha > 0.01 && viewId === 'homestead') {
      const { lantern, theo, scout, pets } = LANDSCAPE_DETAILS.homestead;
      const lan = point(lantern);
      lampPool(point([0.412, 0.705]), lan.paintW * 0.1, 0.13, nightW);
      if (lan.visible && sunAltDeg < 2.5) {
        const on = smooth(2.5, -2.5, sunAltDeg);
        const flicker = prefersReducedMotion ? 1 : 0.94 + 0.06 * Math.sin(animTimeSec * 4.3 + Math.sin(animTimeSec * 1.7));
        const r = Math.max(14, lan.paintW * 0.018) * flicker;
        const grad = ctx.createRadialGradient(lan.x, lan.y, 1, lan.x, lan.y, r);
        grad.addColorStop(0, `rgba(255, 232, 174, ${0.65 * on})`);
        grad.addColorStop(0.32, `rgba(246, 176, 86, ${0.24 * on})`);
        grad.addColorStop(1, 'rgba(240, 140, 50, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(lan.x, lan.y, r, 0, Math.PI * 2);
        ctx.fill();
        if (state.rainIntensity < 0.25 && sunAltDeg < -1.5) {
          const rest = state.mothResting || prefersReducedMotion;
          const mx = lan.x + (rest ? 6 : Math.cos(animTimeSec * 1.45) * r * 0.34);
          const my = lan.y + (rest ? 4 : Math.sin(animTimeSec * 2.1) * r * 0.16);
          ctx.fillStyle = `rgba(248, 236, 206, ${0.86 * on})`;
          ctx.beginPath();
          ctx.ellipse(mx - 2, my, 2.8, 1.4, -0.35, 0, Math.PI * 2);
          ctx.ellipse(mx + 2, my, 2.8, 1.4, 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      addTarget('oil-lantern', 'lantern', lan, 26, 'Porch lantern',
        state.mothResting ? 'A pale moth rests beside the warm glass' : 'Tap to let the moth rest quietly');
      const tp = point(theo);
      const sp = point(scout);
      addTarget('theo', 'pet', tp, 28, 'Theo', 'Resting in the warm yard beside the steps');
      addTarget('scout', 'pet', sp, 32, 'Scout',
        sunAltDeg < 0 ? 'Keeping watch by the porch light' : 'Watching the yard from the front steps');

      if (!prefersReducedMotion && dayW > 0.15 && state.rainIntensity < 0.25) {
        const t = animTimeSec;
        // Let the butterfly wander away from the porch between visits.
        const visit = Math.floor(t / 34);
        const phase = (t % 34) / (15 + 7 * fracHash(visit + 18));
        if (phase > 0 && phase < 1) {
          const side = fracHash(visit + 32) < .5 ? -1 : 1;
          const b = point([pets[0] + side * (.21 * (phase - .5) + .017 * Math.sin(t * 1.25)),
            pets[1] - .06 + Math.sin(t * .7) * .026 + Math.cos(t * 1.8) * .011]);
          const wing = .25 + Math.abs(Math.sin(t * 8)) * .75;
          ctx.save();
          ctx.globalAlpha = landscapeAlpha * smooth(0, .1, phase) * (1 - smooth(.85, 1, phase)) * dayW;
          ctx.translate(b.x, b.y);
          ctx.rotate(Math.sin(t * 1.25) * 0.3);
          const size = Math.max(2, b.paintW * 0.0025);
          ctx.fillStyle = 'rgba(226, 150, 70, 0.9)';
          ctx.strokeStyle = 'rgba(70, 46, 29, 0.8)';
          ctx.lineWidth = 0.8;
          for (const wingSide of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(wingSide * size * wing, -size * 0.4, size * wing, size * 1.25, wingSide * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = '#493527';
          ctx.fillRect(-0.7, -size, 1.4, size * 2);
          ctx.restore();
        }
      }
      // Fireflies belong to the warm months (a remembered key sequence can still call them).
      const fireflySeason = state.month1to12 >= 4 && state.month1to12 <= 9;
      if (nightW > 0.15 && state.rainIntensity < 0.22 && !prefersReducedMotion &&
        (fireflySeason || state.nowMs < state.konamiFireflyUntilMs)) {
        // Drift fireflies near the wildflower borders, stone path, fence line, and live oak shadow.
        const boost = state.nowMs < state.konamiFireflyUntilMs ? 22 : 0;
        for (let i = 0; i < 10 + boost; i++) {
          const onLeftBorder = i % 2 === 0;
          const baseU = onLeftBorder
            ? 0.07 + fracHash(i * 3.1) * 0.27
            : 0.64 + fracHash(i * 3.7) * 0.29;
          const baseV = onLeftBorder
            ? 0.66 + fracHash(i * 5.7) * 0.24
            : 0.56 + fracHash(i * 6.1) * 0.28;
          const fp = point([
            baseU + Math.sin(animTimeSec * 0.22 + i * 1.9) * 0.014,
            baseV + Math.cos(animTimeSec * 0.31 + i * 1.3) * 0.010,
          ]);
          if (!fp.visible) continue;
          const pulse = Math.max(0, Math.sin(animTimeSec * (1.2 + fracHash(i) * 1.1) + i * 4.2));
          const a = pulse * pulse * nightW * (boost ? 0.92 : 0.72);
          if (a < 0.06) continue;
          const r = Math.max(5, fp.paintW * 0.004);
          const gr = ctx.createRadialGradient(fp.x, fp.y, 0.4, fp.x, fp.y, r);
          gr.addColorStop(0, `rgba(222, 246, 134, ${a})`);
          gr.addColorStop(1, 'rgba(180, 220, 82, 0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (landscapeAlpha > 0.01 && viewId === 'bridge-study') {
      const { road, waterTowerBeacon } = LANDSCAPE_DETAILS.bridge;
      const wt = point(waterTowerBeacon);
      if (wt.visible) {
        drawAviationBeacon(ctx, wt.x, wt.y, wt.paintW, smooth(2.5, -2.5, sunAltDeg), animTimeSec, 1.1, prefersReducedMotion, state.rainIntensity);
      }
      addTarget('hubbard-creek', 'landmark', point([.79,.76]), 30, 'Hubbard Creek', 'Watch the quiet water for an occasional fish rise.');
      // One distant vehicle at a time, with a variable quiet interval between trips.
      const slot = Math.floor((animTimeSec + 9) / 37);
      const elapsed = (animTimeSec + 9) % 37 - fracHash(slot + 7) * 8;
      const trip = prefersReducedMotion ? -1 : elapsed / (19 + fracHash(slot + 19) * 7);
      if (trip >= 0 && trip <= 1) {
        const forward = fracHash(slot + 53) > .48;
        // Equal distances on the roadway occupy less and less of the picture.
        const distance = forward ? trip : 1 - trip;
        const progress = distance / (.38 + .62 * distance);
        const roadPos = roadPoint(road, progress);
        const p = point(roadPos.uv);
        const unit = p.paintW * 0.00123 * (1 - progress * 0.82);
        const tripAlpha = smooth(0, .035, trip) * (1 - smooth(.92, 1, trip));
        const glow = sunAltDeg < 2 ? smooth(2, -3, sunAltDeg) : 0;

        // Soft broken headlight & taillight reflection shimmer strictly on open water below bridge piers.
        if (glow > 0.04 && roadPos.uv[0] > 0.39 && roadPos.uv[0] < 0.80) {
          const pierDrop = p.paintH * (0.104 * (1 - progress * 0.56));
          const reflTop = p.y + pierDrop;
          const reflLen = p.paintH * (0.092 * (1 - progress * 0.55));
          const dirSign = forward ? 1 : -1;
          const headX = p.x + dirSign * unit * 9;
          const tailX = p.x - dirSign * unit * 8;
          const shoreClear = smooth(0.39, 0.46, roadPos.uv[0]);
          ctx.save();
          ctx.globalAlpha = landscapeAlpha * tripAlpha * glow * shoreClear;
          for (let s = 0; s < 5; s++) {
            const frac = s / 4;
            const sy = reflTop + frac * reflLen;
            const wobble = Math.sin(animTimeSec * 4.2 + s * 1.9 + progress * 14) * (1.8 + frac * 3.0);
            const fade = (1 - frac * 0.72);
            const rx = Math.max(2.4, unit * (3.2 + frac * 2.8));
            const ry = Math.max(1.0, unit * 0.75);
            const drawStreak = (cx: number, cy: number, rgbStr: string, alpha: number) => {
              const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, rx));
              g.addColorStop(0, `rgba(${rgbStr},${alpha.toFixed(3)})`);
              g.addColorStop(1, `rgba(${rgbStr},0)`);
              ctx.save();
              ctx.translate(cx, cy);
              ctx.scale(1, ry / Math.max(1, rx));
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(0, 0, rx, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            };
            drawStreak(headX + wobble, sy, '255,224,152', 0.34 * fade);
            drawStreak(tailX - wobble * 0.7, sy + 1.5, '232,74,54', 0.26 * fade);
          }
          ctx.restore();
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.globalAlpha = landscapeAlpha * tripAlpha;
        ctx.rotate(roadPos.slope);
        if (!forward) ctx.scale(-1, 1);
        ctx.scale(unit, unit);
        // Soft warm headlight cone cast ahead along the bridge roadway at dusk/night.
        if (glow > 0.04) {
          const beam = ctx.createLinearGradient(7, -2, 34, -1);
          beam.addColorStop(0, `rgba(255, 232, 168, ${(0.42 * glow).toFixed(3)})`);
          beam.addColorStop(1, 'rgba(255, 220, 140, 0)');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(7, -2.5);
          ctx.lineTo(34, -4.5);
          ctx.lineTo(34, 1.5);
          ctx.lineTo(7, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = sceneInkColor(sunAltDeg, 0.9);
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(-8, -3);
        ctx.lineTo(-5, -3.5);
        ctx.lineTo(-3, -6);
        ctx.lineTo(2, -6);
        ctx.lineTo(5, -3);
        ctx.lineTo(8, -2);
        ctx.lineTo(8, 0);
        ctx.closePath();
        ctx.fill();
        // Dim cabin glass at night so it never glows like a bright cream rectangle.
        const glassVis = clamp01(dayW + goldW * 0.65);
        ctx.fillStyle = `rgba(242,215,165,${(0.08 + 0.45 * glassVis).toFixed(2)})`;
        ctx.fillRect(-2.5, -5, 4.5, 1.8);
        if (glow > 0.01) {
          ctx.fillStyle = `rgba(255, 225, 155, ${0.86 * glow})`;
          ctx.fillRect(7, -2, 1.9, 1.5);
          ctx.fillStyle = `rgba(230, 76, 56, ${0.86 * glow})`;
          ctx.fillRect(-8, -2, 1.6, 1.5);
        }
        ctx.restore();
      }
      // Fish rise sporadically in the open water. Each rise has its own position,
      // delay and size, with a long still interval before the next one.
      if (!prefersReducedMotion && state.rainIntensity < 0.35 && dayW > 0.08) {
        const interval = 18;
        const riseSlot = Math.floor((animTimeSec + 4) / interval);
        const elapsed = (animTimeSec + 4) % interval - 2 - fracHash(riseSlot + 43) * 9;
        const duration = 2.1 + fracHash(riseSlot + 72) * 1.2;
        if (elapsed >= 0 && elapsed < duration) {
          // Keep the source coordinates inside the open water below the road.
          const u = .58 + fracHash(riseSlot + 101) * .31;
          const v = .72 + fracHash(riseSlot + 137) * .12;
          const p = point([u, v]);
          if (p.visible) {
            const phase = elapsed / duration;
            const strength = dayW * (1 - state.rainIntensity / .35);
            const size = p.paintW * (.006 + fracHash(riseSlot + 169) * .005);
            ctx.save();
            // The outer ripple travels faster, while a weaker inner ripple follows.
            for (let ring = 0; ring < 2; ring++) {
              const t = (phase - ring * .18) / (1 - ring * .18);
              if (t <= 0 || t >= 1) continue;
              const radius = size * (.12 + t * .95) * (1 - ring * .19);
              const alpha = Math.sin(t * Math.PI) * .23 * strength * (1 - ring * .3);
              ctx.lineWidth = Math.max(.55, p.paintW * .00055);
              ctx.strokeStyle = `rgba(231, 218, 177, ${alpha})`;
              ctx.beginPath();
              ctx.ellipse(p.x, p.y, radius, radius * .24, 0, .12, Math.PI * 1.72);
              ctx.stroke();
              ctx.strokeStyle = `rgba(252, 231, 178, ${alpha * .7})`;
              ctx.beginPath();
              ctx.ellipse(p.x, p.y, radius, radius * .24, 0, Math.PI * .26, Math.PI * .59);
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      }
    }

    ctx.restore();

    const busy = landscapeAlpha > 0.01 && this.life.render(ctx, state);

    // 10. Single quiet shooting star (*Make a wish* on open dark-sky tap!)
    if (state.meteor) {
      const m = state.meteor;
      const rawP = (state.nowMs - m.startedAtMs) / m.durationMs;
      const p = state.prefersReducedMotion
        ? (rawP >= 0 && rawP <= 1 ? 0.55 : -1)
        : rawP;
      if (p >= 0 && p <= 1) {
        const curAz = m.startAz + (m.endAz - m.startAz) * p;
        const curAlt = m.startAlt + (m.endAlt - m.startAlt) * p;
        const tailP = Math.max(0, p - 0.55);
        const tailAz = m.startAz + (m.endAz - m.startAz) * tailP;
        const tailAlt = m.startAlt + (m.endAlt - m.startAlt) * tailP;
        const head = proj(curAz, curAlt);
        const tail = proj(tailAz, tailAlt);
        if (head.inFront && tail.inFront) {
          const fade = Math.sin(p * Math.PI);
          const mg = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
          mg.addColorStop(0, 'rgba(255, 244, 210, 0)');
          mg.addColorStop(1, `rgba(255, 248, 224, ${0.92 * fade})`);
          ctx.save();
          ctx.strokeStyle = mg;
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tail.x, tail.y);
          ctx.lineTo(head.x, head.y);
          ctx.stroke();
          ctx.fillStyle = `rgba(255, 252, 238, ${fade})`;
          ctx.beginPath();
          ctx.arc(head.x, head.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 11. Subtle pet/landmark speech bubble
    if (state.speechBubble && state.speechBubble.alpha > 0.02) {
      const speech = state.speechBubble;
      const bp = speech.uv
        ? point(speech.uv)
        : speech.azDeg !== undefined && speech.altDeg !== undefined
          ? proj(speech.azDeg, speech.altDeg)
          : { x: camera.width * 0.5, y: camera.height * 0.34, visible: true };
      const isVisible = 'visible' in bp ? bp.visible : bp.inFront;
      if (isVisible) {
        ctx.save();
        ctx.globalAlpha = state.speechBubble.alpha;
        ctx.font = '650 14px "Overpass Variable", sans-serif';
        const tw = ctx.measureText(state.speechBubble.text).width;
        const pw = Math.min(camera.width - 32, tw + 24);
        const ph = 30;
        const bx = Math.max(12, Math.min(camera.width - pw - 12, bp.x - pw * 0.5));
        const by = Math.max(14, bp.y - ph - 22);
        ctx.fillStyle = 'rgba(250, 246, 238, 0.95)';
        ctx.strokeStyle = 'rgba(34, 26, 18, 0.36)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(bx, by, pw, ph, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#221a12';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(state.speechBubble.text, bx + pw * 0.5, by + ph * 0.5 + 0.5, pw - 16);
        ctx.restore();
      }
    }

    this.lastTargets = targets;
    return { targets, busy };
  }
}
