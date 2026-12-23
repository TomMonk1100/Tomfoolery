/**
 * The quiet visitors: an owl at the ranch, bats at dusk, a heron on the lake,
 * Theo's eyes, and the Burch Hotel's windows going dark and lighting again.
 * All drawn on the living canvas in source-painting coordinates. Each is rare,
 * and nothing here moves on its own when motion is reduced.
 */
import type { SceneViewId } from './landmarks';
import type { Painting } from './windows';

export interface NightLifeFrame {
  readonly viewId: SceneViewId;
  readonly painting: Painting;
  readonly sunAltDeg: number;
  readonly month1to12: number;
  readonly rainIntensity: number;
  readonly nowMs: number;
  readonly prefersReducedMotion: boolean;
}

// Lit panes on the Burch tower, read from town-mask.png: left, top, width, height.
const BURCH_WINDOWS = [
  [0.7093, 0.3043, 0.0108, 0.0085], [0.6663, 0.3340, 0.0084, 0.0170], [0.7847, 0.3362, 0.0084, 0.0149],
  [0.6663, 0.3809, 0.0084, 0.0191], [0.7572, 0.3809, 0.0060, 0.0191], [0.6974, 0.4277, 0.0084, 0.0191],
  [0.7177, 0.4298, 0.0072, 0.0170], [0.7847, 0.4745, 0.0084, 0.0170], [0.6974, 0.5660, 0.0084, 0.0191],
  [0.7380, 0.5660, 0.0060, 0.0170], [0.6663, 0.6106, 0.0084, 0.0191],
] as const;

const THEO_EYES = [[801 / 1672, 731.5 / 941], [808.8 / 1672, 731.5 / 941]] as const;

interface Visit { startMs: number; ms: number; dir: number; seed: number }
type Who = 'owl' | 'bats' | 'heron';

/** First arrival and the quiet between, in seconds: [soonest, spread]. */
const PACE: Record<Who, { first: readonly [number, number]; then: readonly [number, number]; ms: number }> = {
  owl: { first: [9, 10], then: [70, 60], ms: 7500 },
  bats: { first: [4, 6], then: [45, 40], ms: 10_000 },
  heron: { first: [12, 14], then: [90, 70], ms: 17_000 },
};

const between = ([a, b]: readonly [number, number]) => (a + Math.random() * b) * 1000;
const fade = (t: number) => Math.max(0, Math.min(1, t * 8, (1 - t) * 8));

export class NightLife {
  private readonly visits = new Map<Who, Visit>();
  private readonly due = new Map<Who, number>();
  private readonly dark = new Map<number, number>(); // window -> when it last changed; negative means lit again
  private nextWindowMs = 0;
  private ripples: { u: number; v: number; startMs: number }[] = [];
  private slowBlinkMs = 0;

  callOwl(nowMs: number) {
    if (!this.visits.has('owl')) this.visits.set('owl', { startMs: nowMs, ms: PACE.owl.ms, dir: Math.random() < 0.5 ? -1 : 1, seed: Math.random() });
  }

  slowBlink(nowMs: number) { this.slowBlinkMs = nowMs; }

  /** A tap on bare scenery. True when something answered it. */
  tap(viewId: SceneViewId, u: number, v: number, sunAltDeg: number, nowMs: number): boolean {
    if (viewId === 'bridge-study' && v > 0.66 && v < 0.86 && u > 0.05 && u < 0.98) {
      this.ripples = [...this.ripples.slice(-3), { u, v, startMs: nowMs }];
      return true;
    }
    if (viewId === 'town' && sunAltDeg < -3) {
      const i = BURCH_WINDOWS.findIndex(([x, y, w, h]) => Math.abs(u - x - w / 2) < 0.012 && Math.abs(v - y - h / 2) < 0.018);
      if (i >= 0) { this.flip(i, nowMs); return true; }
    }
    return false;
  }

  private flip(i: number, nowMs: number) {
    const at = this.dark.get(i);
    this.dark.set(i, at !== undefined && at > 0 ? -nowMs : nowMs);
  }

  private visit(who: Who, allowed: boolean, nowMs: number): { t: number; v: Visit } | null {
    const v = this.visits.get(who);
    if (v) {
      const t = (nowMs - v.startMs) / v.ms;
      if (t < 1) return { t: Math.max(0, t), v };
      this.visits.delete(who);
      this.due.set(who, nowMs + between(PACE[who].then));
      return null;
    }
    if (!allowed) { this.due.delete(who); return null; }
    const due = this.due.get(who);
    if (due === undefined) this.due.set(who, nowMs + between(PACE[who].first));
    else if (nowMs >= due) this.visits.set(who, { startMs: nowMs, ms: PACE[who].ms, dir: Math.random() < 0.5 ? -1 : 1, seed: Math.random() });
    return null;
  }

  /** Draws whoever is about. True while something is crossing and wants smooth frames. */
  render(ctx: CanvasRenderingContext2D, f: NightLifeFrame): boolean {
    const { viewId, painting: p, sunAltDeg, nowMs, prefersReducedMotion: still } = f;
    const X = (u: number) => p.x + u * p.w;
    const Y = (v: number) => p.y + v * p.h;
    const dry = f.rainIntensity < 0.25;
    const warm = f.month1to12 >= 3 && f.month1to12 <= 11;
    let busy = false;
    ctx.save();
    ctx.globalAlpha = p.opacity;

    if (viewId === 'town' && sunAltDeg < -3) this.windows(ctx, f, X, Y);

    if (viewId === 'homestead' && sunAltDeg < -4) this.eyes(ctx, f, X, Y);

    if (viewId === 'ranch') {
      const owl = this.visit('owl', !still && dry && sunAltDeg < -7, nowMs);
      if (owl) {
        busy = true;
        const { t, v } = owl;
        // Out of the hay shed, a low turn over the pasture, and away.
        const u = 0.536 + v.dir * (t * 0.2);
        const y = 0.555 - 0.11 * Math.sin(t * Math.PI * 0.85) - t * t * 0.08;
        const flap = Math.sin(t * v.ms * 0.0085) * (t % 0.4 < 0.25 ? 1 : 0.15);
        drawOwl(ctx, X(u), Y(y), Math.max(7, p.w * 0.0085), v.dir, flap, fade(t) * p.opacity);
      }
    }

    if (viewId !== 'homestead') {
      const bats = this.visit('bats', !still && dry && warm && sunAltDeg < -0.5 && sunAltDeg > -10, nowMs);
      if (bats) {
        busy = true;
        const { t, v } = bats;
        const top = viewId === 'town' ? 0.16 : 0.30;
        ctx.fillStyle = 'rgba(12,12,22,0.82)';
        for (let i = 0; i < 9; i++) {
          const k = (i * 0.618 + v.seed) % 1;
          const local = t * 1.45 - k * 0.45;
          if (local <= 0 || local >= 1) continue;
          const u = 0.5 + v.dir * (local - 0.5) * 0.62 + Math.sin(local * 23 + i * 2) * 0.012;
          const y = top + k * 0.09 + Math.sin(local * 17 + i * 5) * 0.016 - local * 0.05;
          drawBat(ctx, X(u), Y(y), Math.max(4, p.w * 0.0038) * (0.7 + k * 0.6), Math.sin(nowMs * 0.022 + i * 2.1));
        }
      }
    }

    if (viewId === 'bridge-study') {
      const heron = this.visit('heron', !still && dry && sunAltDeg > -7 && sunAltDeg < 12, nowMs);
      if (heron) {
        busy = true;
        const { t, v } = heron;
        const u = 0.5 + v.dir * (t - 0.5) * 0.9;
        const y = 0.715 - 0.03 * Math.sin(t * Math.PI) + 0.006 * Math.sin(t * 40);
        drawHeron(ctx, X(u), Y(y), Math.max(9, p.w * 0.0125), v.dir, Math.sin(t * v.ms * 0.0052), fade(t) * p.opacity);
      }
      this.ripples = this.ripples.filter((r) => nowMs - r.startMs < 2400);
      for (const r of this.ripples) {
        busy = true;
        const age = still ? 0.45 : (nowMs - r.startMs) / 2400;
        ctx.lineWidth = 1.2;
        for (let ring = 0; ring < 3; ring++) {
          const k = age * 1.5 - ring * 0.22;
          if (k <= 0 || k >= 1) continue;
          const rad = p.w * (0.002 + k * 0.016);
          ctx.strokeStyle = sunAltDeg < -3 ? `rgba(196,214,255,${(1 - k) * 0.7})` : `rgba(255,236,196,${(1 - k) * 0.7})`;
          ctx.beginPath();
          ctx.ellipse(X(r.u), Y(r.v), rad, rad * 0.26, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
    return busy && !still;
  }

  private windows(ctx: CanvasRenderingContext2D, f: NightLifeFrame, X: (u: number) => number, Y: (v: number) => number) {
    const { nowMs, painting: p, prefersReducedMotion: still } = f;
    if (!still) {
      if (!this.nextWindowMs) this.nextWindowMs = nowMs + between([6, 6]);
      else if (nowMs >= this.nextWindowMs) {
        this.nextWindowMs = nowMs + between([14, 16]);
        this.flip(Math.floor(Math.random() * BURCH_WINDOWS.length), nowMs);
      }
    }
    for (const [i, at] of this.dark) {
      const k = still ? 1 : Math.min(1, (nowMs - Math.abs(at)) / 450);
      const a = at > 0 ? k : 1 - k;
      if (a <= 0.01) continue;
      const [x, y, w, h] = BURCH_WINDOWS[i];
      ctx.fillStyle = `rgba(24,24,38,${(0.95 * a).toFixed(3)})`;
      ctx.fillRect(X(x) - 0.6, Y(y) - 0.6, w * p.w + 1.2, h * p.h + 1.2);
    }
  }

  private eyes(ctx: CanvasRenderingContext2D, f: NightLifeFrame, X: (u: number) => number, Y: (v: number) => number) {
    const { nowMs, painting: p, prefersReducedMotion: still } = f;
    let open = 1;
    if (!still) {
      // An ordinary blink every few seconds; a long, fond one after a tap.
      const phase = nowMs % 5300;
      if (phase < 190) open = 0.1;
      const slow = nowMs - this.slowBlinkMs;
      if (slow < 1800) open = Math.min(1, Math.abs(slow - 900) / 700);
    }
    const r = Math.max(1.15, p.w * 1.7 / 1672);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [u, v] of THEO_EYES) {
      const x = X(u), y = Y(v);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
      glow.addColorStop(0, `rgba(190,220,90,${(0.42 * open).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(190,220,90,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      ctx.fillStyle = 'rgba(226,240,128,0.95)';
      ctx.beginPath();
      ctx.ellipse(x, y, r, Math.max(0.25, r * 0.8 * open), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** A barn owl from below: broad pale wings, round face. */
function drawOwl(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dir: number, flap: number, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(dir * s, s);
  const tip = -0.25 - flap * 0.95;
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? 'rgba(160,146,124,0.92)' : 'rgba(214,204,182,0.95)';
    ctx.beginPath();
    ctx.moveTo(0.25, -0.15);
    ctx.quadraticCurveTo(side * 0.7 + 0.2, tip * 1.2 - 0.3, side * 1.9 - 0.1, tip);
    ctx.quadraticCurveTo(side * 1.0 - 0.4, tip * 0.45 + 0.35, -0.3, 0.2);
    ctx.fill();
  }
  ctx.fillStyle = '#e6dcc4';
  ctx.beginPath();
  ctx.ellipse(-0.05, 0.08, 0.62, 0.32, -0.12, 0, Math.PI * 2);
  ctx.ellipse(0.52, -0.08, 0.34, 0.33, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a2018';
  ctx.beginPath();
  ctx.arc(0.62, -0.13, 0.065, 0, Math.PI * 2);
  ctx.arc(0.43, -0.14, 0.065, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBat(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, flap: number) {
  const tip = -flap * 0.8;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.25);
  ctx.quadraticCurveTo(x + s * 0.7, y + s * (tip - 0.6), x + s * 1.5, y + s * tip);
  ctx.quadraticCurveTo(x + s * 0.9, y + s * tip * 0.4, x + s * 0.7, y + s * 0.3);
  ctx.quadraticCurveTo(x + s * 0.35, y, x, y + s * 0.35);
  ctx.quadraticCurveTo(x - s * 0.35, y, x - s * 0.7, y + s * 0.3);
  ctx.quadraticCurveTo(x - s * 0.9, y + s * tip * 0.4, x - s * 1.5, y + s * tip);
  ctx.quadraticCurveTo(x - s * 0.7, y + s * (tip - 0.6), x, y - s * 0.25);
  ctx.fill();
}

/** A great blue heron in slow flight: neck folded, legs trailing. */
function drawHeron(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dir: number, beat: number, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(dir * s, s);
  const ink = 'rgba(28,36,54,0.94)';
  const tip = -beat * 1.15;
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.09;
  ctx.beginPath();
  ctx.moveTo(-0.5, 0.08);
  ctx.lineTo(-1.6, 0.26); // legs
  ctx.moveTo(1.0, -0.14);
  ctx.lineTo(1.55, -0.1); // bill
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.7, 0.2, 0, 0, Math.PI * 2);
  ctx.ellipse(0.62, -0.07, 0.3, 0.17, -0.5, 0, Math.PI * 2);
  ctx.ellipse(0.93, -0.15, 0.16, 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.35, -0.08);
  ctx.quadraticCurveTo(0.1, tip * 1.1 - 0.2, -0.75, tip);
  ctx.quadraticCurveTo(-0.55, tip * 0.45 + 0.12, -0.35, 0.05);
  ctx.fill();
  ctx.restore();
}
