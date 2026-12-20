/**
 * Phase 5: Living Breckenridge Layer (light-matched, rectilinear-projected WebGL-paired 2D overlay).
 *
 * Every animated element projects through the exact same `camera-v2.ts` basis vectors as the
 * WebGL2 world pass and adapts its ink/fill luminance to the live solar altitude & weather tint
 * so nothing ever looks like a pasted sticker!
 *
 * Independent ranch, homestead, town and bridge illustrations share the
 * camera projection and live solar/weather lighting.
 */

import type { SceneViewId } from './landmarks';
import { drawPumpjack, drawWindmill } from './ranch-machinery';
import { azAltToDir, projectDirection, type RectilinearCamera } from './camera-v2';

export interface TownAnchorSet {
  northWindmill: { azDeg: number; hubAltDeg: number; radiusDeg: number };
  northPumpjack: { azDeg: number; pivotAltDeg: number; spanDeg: number };
  burchSign: { azDeg: number; altDeg: number; heightDeg?: number };
}

export interface BridgeSplineSpec {
  startAzDeg: number;
  startAltDeg: number;
  endAzDeg: number;
  endAltDeg: number;
}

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
  readonly windSpeedMph: number;
  readonly windDirectionDeg: number;
  readonly rainIntensity: number; // 0..1
  readonly overcastFactor: number; // 0..1
  readonly animTimeSec: number;
  readonly nowMs: number;
  readonly month1to12: number; // Breckenridge local calendar month for subtle seasonal scenery wash
  readonly prefersReducedMotion: boolean;
  readonly anchors: TownAnchorSet;
  readonly bridgeSpline: BridgeSplineSpec;
  readonly activeEventId: string | null;
  readonly mothResting: boolean;
  readonly konamiFireflyUntilMs: number;
  readonly meteor: LivingMeteor | null;
  readonly speechBubble?: { text: string; azDeg: number; altDeg: number; alpha: number } | null;
}

export interface LivingHitResult {
  readonly targets: LivingHitTarget[];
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

function angularPx(camera: RectilinearCamera, deg: number): number {
  return Math.tan((deg * Math.PI) / 180) * camera.focalPx;
}

/** Deterministic pseudo-random in [0, 1). */
function fracHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export class LivingBreckenridgeLayer {
  private lastTargets: LivingHitTarget[] = [];

  getHitTargets(): readonly LivingHitTarget[] {
    return this.lastTargets;
  }

  render(ctx: CanvasRenderingContext2D, state: LivingFrameState): LivingHitResult {
    const { camera, sunAltDeg, animTimeSec, prefersReducedMotion, viewId } = state;
    const dpr = camera.backingWidth / Math.max(1, camera.width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, camera.width, camera.height);

    const targets: LivingHitTarget[] = [];
    const proj = (az: number, alt: number) => projectDirection(azAltToDir(az, alt), camera);

    const dayW = smooth(-2, 18, sunAltDeg);
    const nightW = 1 - smooth(-8, 1, sunAltDeg);
    const goldW = smooth(-2, 2.5, sunAltDeg) * (1 - smooth(8, 22, sunAltDeg));

    // Ultra-subtle seasonal ground wash strictly below projected horizon (never tints zenith sky!)
    if (viewId !== 'bridge-study' && sunAltDeg > -6 && camera.pitchDeg < 35) {
      const hzPt = proj(camera.yawDeg, 0);
      const topY = hzPt.inFront ? Math.max(0, Math.min(camera.height, hzPt.y)) : 0;
      if (topY < camera.height - 2) {
        const m = state.month1to12;
        const seasonalTint =
          m >= 3 && m <= 5
            ? 'rgba(130, 168, 112, 0.035)' // spring sage
            : m >= 9 && m <= 11
              ? 'rgba(182, 128, 72, 0.038)' // October rust
              : m === 12 || m <= 2
                ? 'rgba(176, 194, 214, 0.032)' // pale January frost
                : 'rgba(204, 178, 118, 0.028)'; // dry July straw
        ctx.fillStyle = seasonalTint;
        ctx.fillRect(0, topY, camera.width, camera.height - topY);
      }
    }

    if (viewId === 'ranch') {
      // Project local axes independently so the feet follow the ground even
      // near the edge of a wide field of view or while looking up.
      const mount = (az: number, alt: number, halfWidth: number, units: number, floor: number, height: number) => {
        const center = proj(az, alt);
        const left = proj(az - halfWidth, alt), right = proj(az + halfWidth, alt);
        const base = proj(az, floor);
        if (![center, left, right, base].every(p => p.inFront) ||
            right.x < -camera.width * 0.2 || left.x > camera.width * 1.2) return false;
        ctx.save();
        ctx.transform((right.x - left.x) / units, (right.y - left.y) / units,
          (base.x - center.x) / height, (base.y - center.y) / height, center.x, center.y);
        return true;
      };
      const wm = state.anchors.northWindmill;
      const wmP = proj(wm.azDeg, wm.hubAltDeg);
      const wmR = angularPx(camera, wm.radiusDeg);
      if (mount(wm.azDeg, wm.hubAltDeg, wm.radiusDeg, 64, -5.8, 145)) {
        const rate = Math.min(2, Math.max(0, state.windSpeedMph * 0.085));
        drawWindmill(ctx, prefersReducedMotion ? 0.35 : animTimeSec * rate, dayW, state.windDirectionDeg * Math.PI / 180);
        ctx.restore();
        targets.push({
          id: 'windmill-north',
          kind: 'landmark',
          x: wmP.x,
          y: wmP.y,
          radiusPx: Math.max(22, wmR * 1.15),
          label: 'North Ranch Windmill',
          detail: `${Math.round(state.windSpeedMph)} mph breeze turning the wheel`,
        });
      }

      // 2. North Ranch articulated Oilfield Pumpjack (walking beam, horsehead, pitman, crank)
      const pj = state.anchors.northPumpjack;
      const pjP = proj(pj.azDeg, pj.pivotAltDeg);
      const pjSpan = angularPx(camera, pj.spanDeg);
      if (mount(pj.azDeg, pj.pivotAltDeg, pj.spanDeg / 2, 130, -6.1, 65)) {
        drawPumpjack(ctx, prefersReducedMotion ? 0.7 : animTimeSec * 2 * Math.PI / 7, dayW);
        ctx.restore();
        targets.push({
          id: 'pumpjack-north',
          kind: 'landmark',
          x: pjP.x,
          y: pjP.y,
          radiusPx: Math.max(24, pjSpan * 0.65),
          label: 'Stephens County Pumpjack',
          detail: 'Steady ~7-second stroke along the north pasture',
        });
      }

    }

    if (viewId === 'town') {
      // 3. Burch Hotel green neon `B` — two-stage dusk warm-up (2° -> -4°, 100% OFF in daylight!)
      const bSign = state.anchors.burchSign;
      const bP = proj(bSign.azDeg, bSign.altDeg);
      if (bP.inFront && sunAltDeg <= 2.2) {
        // Stage 1: cool tube catch (2° -> 0°); Stage 2: steady emerald glow (-0.5° -> -4°)
        const stage1 = smooth(2.2, -0.2, sunAltDeg);
        const stage2 = smooth(0.4, -3.8, sunAltDeg);
        const warmBreath = prefersReducedMotion ? 1 : 0.96 + 0.04 * Math.sin(animTimeSec * 1.15);
        const bSize = Math.max(18, angularPx(camera, bSign.heightDeg ?? 3.7));
        const glowR = bSize * (0.95 + stage2 * 1.55);

        ctx.save();
        ctx.translate(bP.x, bP.y);
        const grad = ctx.createRadialGradient(0, 0, bSize * 0.08, 0, 0, glowR);
        grad.addColorStop(0, `rgba(124, 246, 178, ${(0.18 * stage1 + 0.36 * stage2) * warmBreath})`);
        grad.addColorStop(0.45, `rgba(48, 206, 128, ${(0.08 * stage1 + 0.18 * stage2) * warmBreath})`);
        grad.addColorStop(1, 'rgba(32, 160, 102, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp illuminated emerald neon letter overlay aligned right on the unlit rooftop frame
        ctx.font = `700 ${Math.round(bSize * 0.96)}px "Space Grotesk Variable", "Space Grotesk", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = `rgba(166, 255, 206, ${(0.34 * stage1 + 0.62 * stage2) * warmBreath})`;
        ctx.shadowColor = `rgba(60, 232, 146, ${0.85 * stage2})`;
        ctx.shadowBlur = Math.max(4, bSize * 0.42 * stage2);
        ctx.fillText('B', 0, bSize * 0.04);
        ctx.restore();

        targets.push({
          id: 'burch-neon-b',
          kind: 'sign',
          x: bP.x,
          y: bP.y,
          radiusPx: Math.max(24, bSize * 0.85),
          label: 'Burch Hotel Neon B',
          detail: stage2 > 0.7 ? 'Emerald rooftop sign glowing for evening' : 'First stage tube warm-up at dusk',
        });
      }

    }

    if (viewId === 'homestead') {
      // Homestead lantern and pets share the foreground placement in this view.
      const lanP = proj(82.7, -10.2);
      if (lanP.inFront && sunAltDeg < 2.5) {
        const lanOn = smooth(2.5, -2.5, sunAltDeg);
        const flicker = prefersReducedMotion ? 1 : 0.94 + 0.06 * Math.sin(animTimeSec * 4.3 + Math.sin(animTimeSec * 1.7));
        const lr = Math.max(22, angularPx(camera, 4.4)) * flicker;
        ctx.save();
        const lg = ctx.createRadialGradient(lanP.x, lanP.y, 2, lanP.x, lanP.y, lr);
        lg.addColorStop(0, `rgba(255, 232, 174, ${0.65 * lanOn})`);
        lg.addColorStop(0.32, `rgba(246, 176, 86, ${0.24 * lanOn})`);
        lg.addColorStop(1, 'rgba(240, 140, 50, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lanP.x, lanP.y, lr, 0, Math.PI * 2);
        ctx.fill();

        // Moth duty: single quiet pale moth gently orbiting the lantern (or resting when tapped!)
        if (state.rainIntensity < 0.25 && sunAltDeg < -1.5) {
          const mx = state.mothResting || prefersReducedMotion
            ? lanP.x + 8
            : lanP.x + Math.cos(animTimeSec * 1.45) * (lr * 0.34);
          const my = state.mothResting || prefersReducedMotion
            ? lanP.y + 4
            : lanP.y + Math.sin(animTimeSec * 2.1) * (lr * 0.16);
          ctx.fillStyle = `rgba(248, 236, 206, ${0.86 * lanOn})`;
          ctx.beginPath();
          ctx.ellipse(mx - 2, my, 2.8, 1.4, -0.35, 0, Math.PI * 2);
          ctx.ellipse(mx + 2, my, 2.8, 1.4, 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        targets.push({
          id: 'oil-lantern',
          kind: 'lantern',
          x: lanP.x,
          y: lanP.y,
          radiusPx: 26,
          label: 'Fencepost Oil Lantern',
          detail: state.mothResting ? 'A pale moth rests beside the warm glass' : 'Tap to let the moth rest quietly',
        });
      }

      // 5. Scout & Theo warm-patch highlight + interactive targets
      const theoP = proj(86.4, -11.1);
      const scoutP = proj(91.9, -9.2);
      if (goldW > 0.1 && theoP.inFront && state.rainIntensity < 0.3) {
        const pr = Math.max(24, angularPx(camera, 4.6));
        const pg = ctx.createRadialGradient(theoP.x, theoP.y + 4, 2, theoP.x, theoP.y + 4, pr);
        pg.addColorStop(0, `rgba(255, 214, 138, ${0.18 * goldW})`);
        pg.addColorStop(1, 'rgba(255, 198, 108, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(theoP.x, theoP.y + 4, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      if (theoP.inFront) {
        targets.push({
          id: 'theo',
          kind: 'pet',
          x: theoP.x,
          y: theoP.y,
          radiusPx: 28,
          label: 'Theo',
          detail: goldW > 0.2 ? 'Claimed the last warm slab patch first' : 'Watching the lantern moth calmly',
        });
      }
      if (scoutP.inFront) {
        const roadAlert = state.activeEventId === 'late-pickup' || state.activeEventId === 'scout-knows-road';
        targets.push({
          id: 'scout',
          kind: 'pet',
          x: scoutP.x,
          y: scoutP.y,
          radiusPx: 32,
          label: 'Scout',
          detail: roadAlert ? 'Ears perked — someone coming up the lane' : 'Resting by the porch',
        });
        if (roadAlert && !prefersReducedMotion) {
          ctx.fillStyle = 'rgba(249, 239, 220, 0.85)';
          ctx.beginPath();
          ctx.arc(scoutP.x - 10, scoutP.y - 26, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Calm twilight/night fireflies (+ gentle Konami burst)
      const fireflyActive = nightW > 0.15 && state.rainIntensity < 0.22;
      if (fireflyActive && !prefersReducedMotion) {
        const konamiBoost = state.nowMs < state.konamiFireflyUntilMs ? 22 : 0;
        const count = 9 + konamiBoost;
        for (let i = 0; i < count; i++) {
          const az = 77 + fracHash(i * 3.1) * 28 + Math.sin(animTimeSec * 0.22 + i * 1.9) * 2.2;
          const alt = -12 + fracHash(i * 5.7) * 9.5 + Math.cos(animTimeSec * 0.31 + i * 1.3) * 0.9;
          const fp = proj(az, alt);
          if (!fp.inFront) continue;
          const pulse = Math.max(0, Math.sin(animTimeSec * (1.2 + fracHash(i) * 1.1) + i * 4.2));
          const a = pulse * pulse * nightW * (konamiBoost > 0 ? 0.92 : 0.72);
          if (a < 0.06) continue;
          const gr = ctx.createRadialGradient(fp.x, fp.y, 0.4, fp.x, fp.y, 8);
          gr.addColorStop(0, `rgba(222, 246, 134, ${a})`);
          gr.addColorStop(1, 'rgba(180, 220, 82, 0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

    }

    if (viewId === 'town') {
      // Follow the projected centerline of Walker Street.
      if (state.activeEventId === 'late-pickup' && sunAltDeg < -2) {
        const cycle = prefersReducedMotion ? 0.48 : (animTimeSec % 16) / 16;
        const truckAz = 178 + cycle * 68;
        const rad = Math.PI / 180;
        const truckP = proj(truckAz, Math.atan(Math.tan(-6.3 * rad) * Math.cos((truckAz - 212) * rad)) / rad);
        if (truckP.inFront) {
          const unit = angularPx(camera, 0.18);
          ctx.save();
          ctx.translate(truckP.x, truckP.y);
          ctx.scale(unit, unit);
          ctx.fillStyle = '#292632';
          ctx.fillRect(-13, -3, 14, 3.5);
          ctx.fillRect(-7, -5, 5, 2);
          ctx.fillStyle = '#bb5142';
          ctx.fillRect(-13, -2.5, 1, 1);
          ctx.restore();
          const beamR = Math.max(12, angularPx(camera, 1.6));
          const tg = ctx.createRadialGradient(truckP.x, truckP.y, 2, truckP.x, truckP.y, beamR);
          tg.addColorStop(0, 'rgba(255, 244, 206, 0.88)');
          tg.addColorStop(0.45, 'rgba(248, 214, 138, 0.25)');
          tg.addColorStop(1, 'rgba(248, 198, 108, 0)');
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.ellipse(truckP.x, truckP.y, beamR * 1.4, beamR * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

    }

    if (viewId === 'homestead' || viewId === 'ranch') {
      // 8. Quiet twilight armadillo / midnight opossum silhouettes
      if ((sunAltDeg <= 0 && sunAltDeg >= -12) || state.activeEventId === 'wildlife-patrol') {
        const isLateNight = sunAltDeg < -10;
        const wAz = prefersReducedMotion
          ? (isLateNight ? 186.5 : 171.2)
          : (isLateNight ? 184 + Math.sin(animTimeSec * 0.08) * 5.0 : 169 + Math.sin(animTimeSec * 0.09) * 4.5);
        const wp = proj(viewId === 'homestead' ? wAz - 91.5 : wAz + 175, -13.2);
        if (wp.inFront) {
          ctx.save();
          ctx.translate(wp.x, wp.y);
          ctx.fillStyle = sceneInkColor(sunAltDeg, 0.82);
          ctx.beginPath();
          ctx.ellipse(0, 0, isLateNight ? 7.5 : 8.5, isLateNight ? 4.2 : 4.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(isLateNight ? -7 : 8, 1, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          targets.push({
            id: isLateNight ? 'opossum' : 'armadillo',
            kind: 'wildlife',
            x: wp.x,
            y: wp.y,
            radiusPx: 22,
            label: isLateNight ? 'Midnight Opossum' : 'Evening Armadillo',
            detail: 'Making its quiet patrol along the limestone brush',
          });
        }
      }

    }

    if (viewId !== 'bridge-study') {
      // A few windblown strands catch low sunlight over the ranch pasture.
      if (viewId === 'ranch' && !prefersReducedMotion && goldW > 0.12 &&
          state.windSpeedMph > 2 && state.rainIntensity < 0.2) {
        ctx.save();
        ctx.lineWidth = 0.8;
        for (let i = 0; i < 7; i++) {
          const phase = (animTimeSec * Math.min(0.12, state.windSpeedMph * 0.009) + fracHash(i * 8.2)) % 1;
          const az = -19 + phase * 38;
          const alt = -9 - fracHash(i * 4.3) * 4 + Math.sin(phase * Math.PI * 2 + i) * 0.5;
          const p = proj(az, alt);
          if (!p.inFront || p.x < -8 || p.x > camera.width + 8) continue;
          ctx.strokeStyle = `rgba(231, 192, 117, ${Math.sin(phase * Math.PI) * goldW * 0.38})`;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + 4, p.y - 1.2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 9. Soaring West Texas birds (peaceful wide loops, never frantic!)
      if (dayW > 0.15 && state.rainIntensity < 0.25 && !prefersReducedMotion) {
        const birdCount = state.overcastFactor > 0.65 ? 1 : 3;
        for (let b = 0; b < birdCount; b++) {
          const sceneCenter = viewId === 'ranch' ? 0 : viewId === 'homestead' ? 90 : 212;
          const az = sceneCenter + Math.sin(animTimeSec * (0.035 + b * 0.008) + b * 2.1) * 27;
          const alt = 11 + b * 3.8 + Math.sin(animTimeSec * 0.4 + b * 2.1) * 1.4;
          const bp = proj(az, alt);
          if (!bp.inFront) continue;
          const flap = Math.sin(animTimeSec * 4.2 + b * 1.7) * 3.2;
          ctx.save();
          ctx.translate(bp.x, bp.y);
          ctx.strokeStyle = sceneInkColor(sunAltDeg, 0.65 * dayW);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-7, flap * 0.4);
          ctx.quadraticCurveTo(-3.5, -2.5 - flap * 0.5, 0, 0);
          ctx.quadraticCurveTo(3.5, -2.5 - flap * 0.5, 7, flap * 0.4);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (viewId === 'bridge-study') {
      // --- Bridge Study (`bridge-study`): US-180 traffic behind guardrail + water reflections ---
      const sp = state.bridgeSpline;
      // Short, low-contrast daylight glints below the bridge suggest ripples.
      if (dayW > 0.12 && state.rainIntensity < 0.3) {
        ctx.save();
        for (let i = 0; i < 9; i++) {
          const t = 0.12 + fracHash(i * 6.7) * 0.76;
          const az = sp.startAzDeg + (sp.endAzDeg - sp.startAzDeg) * t;
          const rad = Math.PI / 180;
          const span = (sp.endAzDeg - sp.startAzDeg) * rad;
          if (Math.abs(Math.sin(span)) < 0.00001) continue;
          const bridgeAlt = Math.atan((Math.tan(sp.startAltDeg * rad) * Math.sin(span * (1 - t))
            + Math.tan(sp.endAltDeg * rad) * Math.sin(span * t)) / Math.sin(span)) / rad;
          const p = proj(az, bridgeAlt - 3.5 - fracHash(i * 3.2) * 3);
          if (!p.inFront || p.x < -12 || p.x > camera.width + 12) continue;
          const shimmer = prefersReducedMotion ? 0.65 : 0.55 + 0.35 * Math.sin(animTimeSec * 0.8 + i * 2);
          ctx.fillStyle = `rgba(243, 224, 172, ${dayW * shimmer * 0.22})`;
          ctx.fillRect(p.x, p.y, 4 + fracHash(i * 9.1) * 8, 1);
        }
        ctx.restore();
      }
      const carCount = prefersReducedMotion ? 1 : 2;
      for (let c = 0; c < carCount; c++) {
        const dir = c === 0 ? 1 : -1;
        const speed = c === 0 ? 0.045 : 0.036;
        const tRaw = prefersReducedMotion ? 0.56 : ((animTimeSec * speed + c * 0.42) % 1);
        const t = dir === 1 ? tRaw : 1 - tRaw;
        const az = sp.startAzDeg + (sp.endAzDeg - sp.startAzDeg) * t;
        // Intersect the view sphere with the plane through the bridge and observer.
        const rad = Math.PI / 180;
        const span = (sp.endAzDeg - sp.startAzDeg) * rad;
        const alt = Math.atan((Math.tan(sp.startAltDeg * rad) * Math.sin(span * (1 - t))
          + Math.tan(sp.endAltDeg * rad) * Math.sin(span * t)) / Math.sin(span)) / rad;
        const cp = proj(az, alt);
        if (!cp.inFront) continue;

        ctx.save();
        // Low muted silhouette body tucked behind top bridge guardrail rail
        const scale = angularPx(camera, 0.074) * (1 - t * 0.45);
        ctx.save();
        ctx.translate(cp.x, cp.y);
        ctx.scale(dir * scale, scale);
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
        ctx.fill();
        ctx.fillStyle = 'rgba(242,215,165,0.55)';
        ctx.fillRect(-2.5, -5, 4.5, 1.8);
        ctx.restore();

        if (sunAltDeg < 2) {
          const glow = smooth(2, -3, sunAltDeg);
          const headX = cp.x + dir * 8 * scale;
          const tailX = cp.x - dir * 8 * scale;
          // Headlights
          const hg = ctx.createRadialGradient(headX, cp.y - 1, 1, headX, cp.y - 1, 20 * scale);
          hg.addColorStop(0, `rgba(255, 244, 202, ${0.9 * glow})`);
          hg.addColorStop(1, 'rgba(255, 224, 150, 0)');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(headX, cp.y - 1, 20 * scale, 0, Math.PI * 2);
          ctx.fill();
          // Red taillights
          ctx.fillStyle = `rgba(232, 76, 56, ${0.8 * glow})`;
          ctx.beginPath();
          ctx.arc(tailX, cp.y - 1, Math.max(1.8, 3.2 * scale), 0, Math.PI * 2);
          ctx.fill();

          // Broken horizontal shimmer reflection directly across Hubbard Creek water below
          if (t > 0.04 && t < 0.96) {
            for (let k = 0; k < 5; k++) {
              const ry = proj(az, alt - 2.6 * (1 - t * 0.58) - k * 0.32).y;
              const rx = headX + (prefersReducedMotion ? 0 : Math.sin(animTimeSec * 2.4 + k * 1.9) * 3.5);
              ctx.fillStyle = `rgba(255, 226, 158, ${(0.28 - k * 0.045) * glow})`;
              ctx.fillRect(rx - (8 - k) * scale, ry, (16 - k * 2) * scale, 2.2);
            }
          }
        }
        ctx.restore();
      }
    }

    // 10. Single quiet shooting star (*Make a wish* on open dark-sky tap!)
    if (state.meteor) {
      const m = state.meteor;
      const p = (state.nowMs - m.startedAtMs) / m.durationMs;
      if (p >= 0 && p <= 1) {
        const curAz = m.startAz + (m.endAz - m.startAz) * p;
        const curAlt = m.startAlt + (m.endAlt - m.startAlt) * p;
        const tailP = Math.max(0, p - 0.32);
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
          ctx.lineWidth = 2.0;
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

    // 11. Subtle pet/landmark speech bubble using Hearthwood tokens (zero system-ui!)
    if (state.speechBubble && state.speechBubble.alpha > 0.02) {
      const bp = proj(state.speechBubble.azDeg, state.speechBubble.altDeg);
      if (bp.inFront) {
        ctx.save();
        ctx.globalAlpha = state.speechBubble.alpha;
        ctx.font = '500 13px "Space Grotesk Variable", "Space Grotesk", "Inter Variable", sans-serif';
        const tw = ctx.measureText(state.speechBubble.text).width;
        const pw = Math.min(camera.width - 32, tw + 24);
        const ph = 30;
        const bx = Math.max(12, Math.min(camera.width - pw - 12, bp.x - pw * 0.5));
        const by = Math.max(14, bp.y - ph - 22);
        ctx.fillStyle = 'rgba(246, 239, 224, 0.94)';
        ctx.strokeStyle = 'rgba(59, 43, 32, 0.42)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(bx, by, pw, ph, 15);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2d2219';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(state.speechBubble.text, bx + pw * 0.5, by + ph * 0.5 + 0.5, pw - 16);
        ctx.restore();
      }
    }

    this.lastTargets = targets;
    return { targets };
  }
}
