// ---------------------------------------------------------------------------
// Shared FX helpers:
// - addGlow: centralized additive ('lighter') gate for DegradationGuard
// - ShockwaveRing & drawShockwaves: expanding impact/explosion rings
// - FloatingCallout & drawCallouts: rising world-space arcade callouts
// ---------------------------------------------------------------------------

import type { TrajectoryPreview } from '../scoring';

export function addGlow(ctx: CanvasRenderingContext2D, degraded: boolean, fn: () => void): void {
  ctx.save();
  if (degraded) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = ctx.globalAlpha * 0.6;
  } else {
    ctx.globalCompositeOperation = 'lighter';
  }
  fn();
  ctx.restore();
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  age: number;
  duration: number;
  lineWidth?: number;
}

export interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  subtext?: string;
  color: string;
  age: number;
  duration: number;
  scale?: number;
}

export function drawShockwaves(
  ctx: CanvasRenderingContext2D,
  rings: ShockwaveRing[],
  degraded: boolean
): void {
  if (!rings.length) return;
  addGlow(ctx, degraded, () => {
    for (const ring of rings) {
      const u = Math.min(1, Math.max(0, ring.age / Math.max(0.01, ring.duration)));
      const ease = u * (0.8 + u * (1.4 - 1.2 * u));
      const r = ring.radius + (ring.maxRadius - ring.radius) * ease;
      const u2 = u * u;
      const t = Math.max(0, (u - 0.75) * 4);
      const fade = (1 - u2) * (1 - t * t);
      const alpha = fade * 0.72;
      if (alpha <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = (ring.lineWidth ?? 2.4) * (0.35 + 0.65 * fade);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  });
}

/**
 * Where a touchdown banner goes, in world units: above the ship, clear of it and
 * under the instruments. On a screen too short for both, it stands beside the
 * ship, toward the middle. `below`, `above` and `hud` are screen pixels.
 */
export function calloutSpot(v: {
  shipX: number; shipTop: number; camX: number; camY: number; zoom: number; height: number;
  below: number; above: number; hud: number;
}): { x: number; y: number } {
  const y = v.shipTop - (v.below + 8) / v.zoom;
  const highest = v.camY + (v.hud + v.above - v.height / 2) / v.zoom;
  if (y >= highest) return { x: v.shipX, y };
  const toward = v.shipX > v.camX ? -1 : 1;
  return { x: v.shipX + (toward * 170) / v.zoom, y: highest };
}

export function drawCallouts(
  ctx: CanvasRenderingContext2D,
  callouts: FloatingCallout[],
  textScale = 1
): void {
  if (!callouts.length) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const c of callouts) {
    const u = Math.min(1, Math.max(0, c.age / Math.max(0.01, c.duration)));
    const pop = u < 0.14 ? 0.78 + (u / 0.14) * 0.28 : 1.0 + Math.max(0, 0.06 * (1 - (u - 0.14) / 0.86));
    const alpha = u < 0.12 ? u / 0.12 : u > 0.7 ? Math.max(0, (1 - u) / 0.3) : 1;
    const rise = u * 34;
    const scale = (c.scale ?? 1) * pop * textScale;

    ctx.save();
    ctx.translate(c.x, c.y - rise);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;

    ctx.font = '700 15px "Overpass Variable", system-ui, sans-serif';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(10, 14, 22, 0.88)';
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);

    if (c.subtext) {
      ctx.font = '600 14px "Overpass Variable", system-ui, sans-serif';
      ctx.lineWidth = 2.6;
      // Two tags to a line, so a good landing doesn't run off a phone.
      const tags = c.subtext.split(' · ');
      ctx.fillStyle = '#F4EBDA';
      for (let i = 0; i * 2 < tags.length; i++) {
        const line = tags.slice(i * 2, i * 2 + 2).join(' · ');
        ctx.strokeText(line, 0, 18 + i * 17);
        ctx.fillText(line, 0, 18 + i * 17);
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

// v13 Live Ballistic Trajectory Arc & Predicted Touchdown Reticle
export function drawTrajectoryArc(
  ctx: CanvasRenderingContext2D,
  preview: TrajectoryPreview,
  t: number
): void {
  const pts = preview.points;
  if (pts.length < 3) return;
  // The reticle predicts position only. Reserve green for a verified safe approach.
  const col = preview.onPad ? '#ffca63' : '#F4EBDA';

  ctx.save();
  for (let i = 1; i < pts.length; i++) {
    const u = i / pts.length;
    const alpha = (1 - u * 0.72) * (preview.onPad ? 0.62 : 0.34);
    ctx.fillStyle = col;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, preview.onPad ? 1.85 : 1.45, 0, Math.PI * 2);
    ctx.fill();
  }

  if (preview.hitsGround) {
    const pulse = 0.75 + 0.25 * Math.sin(t * 7);
    const r = preview.onPad ? 7.5 * pulse : 5.5;
    ctx.globalAlpha = preview.onPad ? 0.88 : 0.48;
    ctx.strokeStyle = col;
    ctx.lineWidth = preview.onPad ? 1.6 : 1.1;
    ctx.beginPath();
    ctx.arc(preview.impactX, preview.impactY, r, 0, Math.PI * 2);
    ctx.stroke();

    // Small crosshair ticks
    ctx.beginPath();
    ctx.moveTo(preview.impactX - r - 3, preview.impactY);
    ctx.lineTo(preview.impactX - r + 2, preview.impactY);
    ctx.moveTo(preview.impactX + r - 2, preview.impactY);
    ctx.lineTo(preview.impactX + r + 3, preview.impactY);
    ctx.stroke();
  }
  ctx.restore();
}

// v13 Peripheral screen-space speed lines when diving fast (speed > 130 u/s)
export function drawSpeedLines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  speed: number,
  t: number,
  degraded: boolean
): void {
  if (degraded || speed < 130) return;
  const intensity = Math.min(1, (speed - 130) / 110);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.hypot(cx, cy);

  ctx.save();
  ctx.strokeStyle = `rgba(244, 235, 218, ${(0.18 * intensity).toFixed(3)})`;
  ctx.lineWidth = 1.1;
  const count = 18;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.sin(t * 5 + i) * 0.04;
    const inner = maxR * (0.72 - intensity * 0.12 + ((i * 37 + t * 90) % 18) * 0.008);
    const outer = maxR * 1.04;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
    ctx.stroke();
  }
  ctx.restore();
}
