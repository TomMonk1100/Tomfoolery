/**
 * Lightweight procedural volumetric curling steam rendered over the cup.
 * Pre-bakes a soft radial vapor puff sprite so each frame only stamps ~15
 * transformed sprites (< 0.1ms/frame) with smooth edge falloff and pitcher parting.
 */

export interface SteamController {
  tick(ts: number, pitcher?: { x: number; y: number; active: boolean } | null): void;
  clear(): void;
  dispose(): void;
}

interface Puff {
  baseX: number;
  progress: number;
  speed: number;
  radiusFrac: number;
  aspect: number;
  freq1: number;
  freq2: number;
  amp1: number;
  amp2: number;
  phase1: number;
  phase2: number;
  drift: number;
  peakAlpha: number;
  repelX: number;
}

const PUFF_COUNT = 15;
const MAX_DT = 0.05;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function createRng(initial = 48271) {
  let seed = initial;
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function bakePuffSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const sprite = document.createElement('canvas');
  const size = 64;
  sprite.width = size;
  sprite.height = size;
  const g = sprite.getContext('2d');
  if (!g) return null;
  const mid = size / 2;
  const grad = g.createRadialGradient(mid, mid, 0, mid, mid, mid);
  grad.addColorStop(0, 'rgba(255, 250, 242, 0.95)');
  grad.addColorStop(0.28, 'rgba(255, 249, 240, 0.62)');
  grad.addColorStop(0.58, 'rgba(255, 248, 238, 0.22)');
  grad.addColorStop(0.82, 'rgba(255, 247, 236, 0.05)');
  grad.addColorStop(1, 'rgba(255, 246, 235, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return sprite;
}

function buildPuffs(): Puff[] {
  const rand = createRng(9173);
  const puffs: Puff[] = [];
  for (let i = 0; i < PUFF_COUNT; i++) {
    const lane = (i + 0.5) / PUFF_COUNT;
    puffs.push({
      baseX: 0.24 + lane * 0.52 + (rand() - 0.5) * 0.06,
      progress: (i / PUFF_COUNT + rand() * 0.06) % 1,
      speed: 0.075 + rand() * 0.055,
      radiusFrac: 0.145 + rand() * 0.105,
      aspect: 1.08 + rand() * 0.28,
      freq1: 0.75 + rand() * 0.7,
      freq2: 1.55 + rand() * 1.05,
      amp1: 0.045 + rand() * 0.04,
      amp2: 0.018 + rand() * 0.022,
      phase1: rand() * Math.PI * 2,
      phase2: rand() * Math.PI * 2,
      drift: (rand() - 0.5) * 0.09,
      peakAlpha: 0.075 + rand() * 0.05,
      repelX: 0,
    });
  }
  return puffs;
}

export function createSteam(canvas: HTMLCanvasElement): SteamController {
  let ctx: CanvasRenderingContext2D | null = canvas.getContext('2d');
  let sprite: HTMLCanvasElement | null = bakePuffSprite();
  const puffs = buildPuffs();
  let lastTs = 0;
  let elapsed = 0;
  let disposed = false;

  const clear = () => {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const tick = (ts: number, pitcher?: { x: number; y: number; active: boolean } | null) => {
    if (disposed || !ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    if (w <= 0 || h <= 0) return;

    const rawDt = lastTs > 0 ? (ts - lastTs) / 1000 : 1 / 60;
    lastTs = ts;
    const dt = clamp(rawDt, 0, MAX_DT);
    elapsed += dt;

    ctx.clearRect(0, 0, w, h);

    const hasPitcher = Boolean(pitcher?.active);
    const px = hasPitcher && pitcher ? (pitcher.x > 1.5 ? pitcher.x / w : pitcher.x) : 0.5;
    const py = hasPitcher && pitcher ? (pitcher.y > 1.5 ? pitcher.y / h : pitcher.y) : 0.5;
    const spoutY = clamp(py * 1.25, 0.15, 0.95);
    const minDim = Math.min(w, h);
    const relax = Math.min(1, dt * 6);

    ctx.save();
    for (let i = 0; i < puffs.length; i++) {
      const puff = puffs[i];
      puff.progress = (puff.progress + puff.speed * dt) % 1;
      const p = puff.progress;

      const y = h * (0.94 - p * 0.86);
      const ny = y / h;
      const grow = 0.74 + 0.58 * p;
      const ry = minDim * puff.radiusFrac * grow;
      const rx = ry * puff.aspect;

      const curl =
        puff.amp1 * Math.sin(elapsed * puff.freq1 + puff.phase1 + p * 4.4) +
        puff.amp2 * Math.cos(elapsed * puff.freq2 + puff.phase2 + p * 7.2) +
        puff.drift * (p - 0.5);
      const baseNx = puff.baseX + curl;

      let targetRepel = 0;
      if (hasPitcher) {
        const dx = baseNx - px;
        const dy = ny - spoutY;
        const horiz = Math.exp(-(dx * dx) / 0.048);
        const vert = 0.45 + 0.55 * Math.exp(-(dy * dy) / 0.24);
        const dir = dx >= 0 ? 1 : -1;
        targetRepel = dir * 0.145 * horiz * vert;
      }
      puff.repelX += (targetRepel - puff.repelX) * relax;

      const x = (baseNx + puff.repelX) * w;

      const lifeFade = smoothstep(0, 0.24, p) * smoothstep(1, 0.58, p);
      const edgeL = clamp((x - rx * 0.08) / (rx * 0.82), 0, 1);
      const edgeR = clamp((w - x - rx * 0.08) / (rx * 0.82), 0, 1);
      const edgeT = clamp((y - ry * 0.08) / (ry * 0.82), 0, 1);
      const edgeB = clamp((h - y - ry * 0.08) / (ry * 0.82), 0, 1);
      const alpha = puff.peakAlpha * lifeFade * edgeL * edgeR * edgeT * edgeB;
      if (alpha <= 0.002) continue;

      ctx.globalAlpha = alpha;
      if (sprite) {
        ctx.drawImage(sprite, x - rx, y - ry, rx * 2, ry * 2);
      } else {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
        grad.addColorStop(0, 'rgba(255, 250, 242, 0.95)');
        grad.addColorStop(0.55, 'rgba(255, 248, 238, 0.24)');
        grad.addColorStop(1, 'rgba(255, 246, 235, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clear();
    ctx = null;
    sprite = null;
    puffs.length = 0;
  };

  return { tick, clear, dispose };
}
