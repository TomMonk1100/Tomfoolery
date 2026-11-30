import { playPour, playSwirlTone } from '../foley';

export type LattePreset = 'rosetta' | 'heart' | 'snoopy';

const GRID = 128;
const SIZE = GRID * GRID;
const CUP_CENTER = 63.5;
const CUP_RADIUS = 60.5;
const ENERGY_EPSILON = 0.06;
const SLEEP_FRAMES_THRESHOLD = 10;

// Precomputed cup geometry, crema base, rim shadow, and glossy surface highlight.
const insideMask = new Uint8Array(SIZE);
const cupAlpha = new Uint8Array(SIZE);
const cremaBase = new Float32Array(SIZE);
const rimShadow = new Float32Array(SIZE);
const glossHighlight = new Float32Array(SIZE);

function initCupGeometry(): void {
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const i = y * GRID + x;
      const dx = x - CUP_CENTER;
      const dy = y - CUP_CENTER;
      const dist = Math.hypot(dx, dy);
      const rNorm = dist / CUP_RADIUS;

      if (dist <= CUP_RADIUS) {
        insideMask[i] = 1;
        const edge = Math.max(0, Math.min(1, (CUP_RADIUS - dist) / 1.5));
        cupAlpha[i] = Math.round(edge * 255);

        // Warm radial crema base: rich espresso rim transitioning to golden caramel center
        const radial = Math.max(0, 1 - Math.pow(rNorm, 1.85));
        const mottle =
          Math.sin(x * 0.27 + y * 0.19) * 0.04 +
          Math.cos(x * 0.43 - y * 0.37) * 0.03;
        cremaBase[i] = Math.max(0, Math.min(1, 0.22 + radial * 0.68 + mottle));

        // Subtle recessed inner rim shadow (stronger near top-left wall & outer rim)
        const ao = rNorm > 0.8 ? Math.pow((rNorm - 0.8) / 0.2, 1.6) * 0.34 : 0;
        const topRim =
          rNorm > 0.72
            ? Math.max(0, (-dx * 0.55 - dy * 0.83) / (dist + 1e-4)) *
              ((rNorm - 0.72) / 0.28) *
              0.14
            : 0;
        rimShadow[i] = Math.min(0.45, ao + topRim);

        // Soft glossy liquid highlight crescent in upper-left quadrant
        const hx = (x - (CUP_CENTER - 20)) / 22;
        const hy = (y - (CUP_CENTER - 22)) / 14;
        const angle = -0.58;
        const rx = hx * Math.cos(angle) - hy * Math.sin(angle);
        const ry = hx * Math.sin(angle) + hy * Math.cos(angle);
        const hDist = rx * rx + ry * ry;
        glossHighlight[i] = hDist < 1 ? Math.pow(1 - hDist, 2.2) * 0.11 : 0;
      } else {
        insideMask[i] = 0;
        cupAlpha[i] = 0;
      }
    }
  }
}

initCupGeometry();

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

class LatteSimulation {
  readonly u = new Float32Array(SIZE);
  readonly v = new Float32Array(SIZE);
  readonly uPrev = new Float32Array(SIZE);
  readonly vPrev = new Float32Array(SIZE);
  readonly dye = new Float32Array(SIZE);
  readonly dyePrev = new Float32Array(SIZE);
  readonly dark = new Float32Array(SIZE);
  readonly darkPrev = new Float32Array(SIZE);
  readonly div = new Float32Array(SIZE);
  readonly p = new Float32Array(SIZE);
  readonly curl = new Float32Array(SIZE);
  readonly rgba = new Uint8ClampedArray(SIZE * 4);

  resetToCrema(): void {
    this.u.fill(0);
    this.v.fill(0);
    this.uPrev.fill(0);
    this.vPrev.fill(0);
    this.dye.fill(0);
    this.dyePrev.fill(0);
    this.dark.fill(0);
    this.darkPrev.fill(0);
    this.div.fill(0);
    this.p.fill(0);
    this.curl.fill(0);
  }

  splat(
    gx: number,
    gy: number,
    radius: number,
    dyeDelta: number,
    darkDelta: number,
    vx: number,
    vy: number
  ): void {
    const rCeil = Math.ceil(radius);
    const minX = Math.max(1, Math.floor(gx - rCeil));
    const maxX = Math.min(GRID - 2, Math.ceil(gx + rCeil));
    const minY = Math.max(1, Math.floor(gy - rCeil));
    const maxY = Math.min(GRID - 2, Math.ceil(gy + rCeil));
    const invR2 = 1 / Math.max(0.25, radius * radius);

    for (let y = minY; y <= maxY; y++) {
      const dy = y - gy;
      for (let x = minX; x <= maxX; x++) {
        const i = y * GRID + x;
        if (!insideMask[i]) continue;
        const dx = x - gx;
        const d2 = (dx * dx + dy * dy) * invR2;
        if (d2 >= 1) continue;

        const w = Math.pow(1 - d2, 1.75);
        if (dyeDelta !== 0) {
          this.dye[i] = clamp(this.dye[i] + dyeDelta * w, 0, 1);
        }
        if (darkDelta !== 0) {
          this.dark[i] = clamp(this.dark[i] + darkDelta * w, 0, 1);
          if (darkDelta > 0) {
            this.dye[i] = clamp(this.dye[i] - darkDelta * w * 0.55, 0, 1);
          }
        }
        if (vx !== 0 || vy !== 0) {
          this.u[i] = clamp(this.u[i] + vx * w, -110, 110);
          this.v[i] = clamp(this.v[i] + vy * w, -110, 110);
        }
      }
    }
  }

  splatEllipse(
    gx: number,
    gy: number,
    rx: number,
    ry: number,
    angle: number,
    dyeDelta: number,
    darkDelta: number,
    vx = 0,
    vy = 0
  ): void {
    const bound = Math.ceil(Math.max(rx, ry) + 1);
    const minX = Math.max(1, Math.floor(gx - bound));
    const maxX = Math.min(GRID - 2, Math.ceil(gx + bound));
    const minY = Math.max(1, Math.floor(gy - bound));
    const maxY = Math.min(GRID - 2, Math.ceil(gy + bound));
    const cosA = Math.cos(-angle);
    const sinA = Math.sin(-angle);

    for (let y = minY; y <= maxY; y++) {
      const dy = y - gy;
      for (let x = minX; x <= maxX; x++) {
        const i = y * GRID + x;
        if (!insideMask[i]) continue;
        const dx = x - gx;
        const lx = (dx * cosA - dy * sinA) / rx;
        const ly = (dx * sinA + dy * cosA) / ry;
        const d2 = lx * lx + ly * ly;
        if (d2 >= 1) continue;

        const w = Math.pow(1 - d2, 1.5);
        if (dyeDelta !== 0) {
          this.dye[i] = clamp(this.dye[i] + dyeDelta * w, 0, 1);
        }
        if (darkDelta !== 0) {
          this.dark[i] = clamp(this.dark[i] + darkDelta * w, 0, 1);
          if (darkDelta > 0) {
            this.dye[i] = clamp(this.dye[i] - darkDelta * w * 0.65, 0, 1);
          }
        }
        if (vx !== 0 || vy !== 0) {
          this.u[i] = clamp(this.u[i] + vx * w, -110, 110);
          this.v[i] = clamp(this.v[i] + vy * w, -110, 110);
        }
      }
    }
  }

  splatSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    dyeDelta: number,
    darkDelta: number,
    vx: number,
    vy: number
  ): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist / Math.max(1.2, radius * 0.45)));
    const scale = 1 / steps;
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 1 : s / steps;
      this.splat(
        x0 + (x1 - x0) * t,
        y0 + (y1 - y0) * t,
        radius,
        dyeDelta * scale,
        darkDelta * scale,
        vx * scale,
        vy * scale
      );
    }
  }

  private sampleBilinear(field: Float32Array, x: number, y: number): number {
    const cx = clamp(x, 1, GRID - 2.001);
    const cy = clamp(y, 1, GRID - 2.001);
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const sx = cx - x0;
    const sy = cy - y0;
    const i00 = y0 * GRID + x0;
    const i10 = i00 + 1;
    const i01 = i00 + GRID;
    const i11 = i01 + 1;
    const top = field[i00] + sx * (field[i10] - field[i00]);
    const bot = field[i01] + sx * (field[i11] - field[i01]);
    return top + sy * (bot - top);
  }

  private projectVelocity(): void {
    for (let y = 1; y < GRID - 1; y++) {
      const row = y * GRID;
      for (let x = 1; x < GRID - 1; x++) {
        const i = row + x;
        if (!insideMask[i]) {
          this.div[i] = 0;
          this.p[i] = 0;
          continue;
        }
        this.div[i] =
          -0.5 *
          (this.u[i + 1] - this.u[i - 1] + (this.v[i + GRID] - this.v[i - GRID]));
        this.p[i] = 0;
      }
    }

    for (let iter = 0; iter < 5; iter++) {
      for (let y = 1; y < GRID - 1; y++) {
        const row = y * GRID;
        for (let x = 1; x < GRID - 1; x++) {
          const i = row + x;
          if (!insideMask[i]) continue;
          this.p[i] =
            (this.div[i] +
              this.p[i - 1] +
              this.p[i + 1] +
              this.p[i - GRID] +
              this.p[i + GRID]) *
            0.25;
        }
      }
    }

    for (let y = 1; y < GRID - 1; y++) {
      const row = y * GRID;
      for (let x = 1; x < GRID - 1; x++) {
        const i = row + x;
        if (!insideMask[i]) {
          this.u[i] = 0;
          this.v[i] = 0;
          continue;
        }
        this.u[i] -= 0.5 * (this.p[i + 1] - this.p[i - 1]);
        this.v[i] -= 0.5 * (this.p[i + GRID] - this.p[i - GRID]);
      }
    }
  }

  step(dt: number): number {
    // 1. Vorticity confinement for organic creamy curl
    for (let y = 1; y < GRID - 1; y++) {
      const row = y * GRID;
      for (let x = 1; x < GRID - 1; x++) {
        const i = row + x;
        if (!insideMask[i]) {
          this.curl[i] = 0;
          continue;
        }
        this.curl[i] =
          0.5 *
          (this.v[i + 1] - this.v[i - 1] - (this.u[i + GRID] - this.u[i - GRID]));
      }
    }

    const vorticityStrength = 0.24;
    for (let y = 2; y < GRID - 2; y++) {
      const row = y * GRID;
      for (let x = 2; x < GRID - 2; x++) {
        const i = row + x;
        if (!insideMask[i]) continue;
        const dwDx =
          0.5 * (Math.abs(this.curl[i + 1]) - Math.abs(this.curl[i - 1]));
        const dwDy =
          0.5 * (Math.abs(this.curl[i + GRID]) - Math.abs(this.curl[i - GRID]));
        const len = Math.hypot(dwDx, dwDy) + 1e-5;
        const nx = dwDx / len;
        const ny = dwDy / len;
        const c = this.curl[i];
        this.u[i] = clamp(
          this.u[i] + ny * c * vorticityStrength * dt * 60,
          -110,
          110
        );
        this.v[i] = clamp(
          this.v[i] - nx * c * vorticityStrength * dt * 60,
          -110,
          110
        );
      }
    }

    // 2. Gentle viscosity diffusion + viscous damping
    this.uPrev.set(this.u);
    this.vPrev.set(this.v);
    const visc = 0.085;
    const damp = Math.pow(0.955, dt * 60);
    for (let y = 1; y < GRID - 1; y++) {
      const row = y * GRID;
      for (let x = 1; x < GRID - 1; x++) {
        const i = row + x;
        if (!insideMask[i]) {
          this.u[i] = 0;
          this.v[i] = 0;
          continue;
        }
        const uAvg =
          (this.uPrev[i - 1] +
            this.uPrev[i + 1] +
            this.uPrev[i - GRID] +
            this.uPrev[i + GRID]) *
          0.25;
        const vAvg =
          (this.vPrev[i - 1] +
            this.vPrev[i + 1] +
            this.vPrev[i - GRID] +
            this.vPrev[i + GRID]) *
          0.25;
        this.u[i] = (this.uPrev[i] + (uAvg - this.uPrev[i]) * visc) * damp;
        this.v[i] = (this.vPrev[i] + (vAvg - this.vPrev[i]) * visc) * damp;
      }
    }

    // 3. Incompressibility projection
    this.projectVelocity();

    // 4. Semi-Lagrangian velocity & dye advection
    this.uPrev.set(this.u);
    this.vPrev.set(this.v);
    this.dyePrev.set(this.dye);
    this.darkPrev.set(this.dark);

    let energy = 0;
    for (let y = 1; y < GRID - 1; y++) {
      const row = y * GRID;
      for (let x = 1; x < GRID - 1; x++) {
        const i = row + x;
        if (!insideMask[i]) continue;

        const velX = this.uPrev[i];
        const velY = this.vPrev[i];
        let bx = x - dt * velX;
        let by = y - dt * velY;

        // Keep backtrace sample inside the circular cup wall
        const bdx = bx - CUP_CENTER;
        const bdy = by - CUP_CENTER;
        const bDist = Math.hypot(bdx, bdy);
        if (bDist > CUP_RADIUS - 0.75) {
          const scale = (CUP_RADIUS - 0.75) / bDist;
          bx = CUP_CENTER + bdx * scale;
          by = CUP_CENTER + bdy * scale;
        }

        const nu = this.sampleBilinear(this.uPrev, bx, by);
        const nv = this.sampleBilinear(this.vPrev, bx, by);
        this.u[i] = nu;
        this.v[i] = nv;
        energy += nu * nu + nv * nv;

        this.dye[i] = this.sampleBilinear(this.dyePrev, bx, by);
        this.dark[i] = this.sampleBilinear(this.darkPrev, bx, by);
      }
    }

    // 5. Final light projection for smooth circular eddies
    this.projectVelocity();

    return energy / SIZE;
  }

  renderRgba(): void {
    // Espresso-brown #5c3018 -> Caramel crema #b87241 -> Steamed microfoam #fbf2e1
    const espR = 92;
    const espG = 48;
    const espB = 24;

    const carR = 184;
    const carG = 114;
    const carB = 65;

    const foamR = 251;
    const foamG = 242;
    const foamB = 225;

    const etchR = 54;
    const etchG = 26;
    const etchB = 12;

    for (let i = 0; i < SIZE; i++) {
      const a = cupAlpha[i];
      const off = i * 4;
      if (a === 0) {
        this.rgba[off] = 0;
        this.rgba[off + 1] = 0;
        this.rgba[off + 2] = 0;
        this.rgba[off + 3] = 0;
        continue;
      }

      // Crema base gradient between #5c3018 and #b87241
      const cMix = cremaBase[i];
      let r = espR + (carR - espR) * cMix;
      let g = espG + (carG - espG) * cMix;
      let b = espB + (carB - espB) * cMix;

      // Blend milk microfoam smoothly through caramel crema into #fbf2e1
      const foam = this.dye[i];
      if (foam > 0.001) {
        const midMix = smoothstep(0.0, 0.45, foam);
        const topMix = smoothstep(0.28, 0.94, foam);
        const rMid = r + (carR + 18 - r) * midMix;
        const gMid = g + (carG + 18 - g) * midMix;
        const bMid = b + (carB + 14 - b) * midMix;
        r = rMid + (foamR - rMid) * topMix;
        g = gMid + (foamG - gMid) * topMix;
        b = bMid + (foamB - bMid) * topMix;
      }

      // Blend espresso etching / contrast channel
      const darkAmt = this.dark[i];
      if (darkAmt > 0.001) {
        const dMix = smoothstep(0.0, 0.9, darkAmt);
        r = r + (etchR - r) * dMix;
        g = g + (etchG - g) * dMix;
        b = b + (etchB - b) * dMix;
      }

      // Apply subtle inner rim shadow and glossy micro-highlight
      const shadow = 1 - rimShadow[i];
      const gloss = glossHighlight[i];
      r = clamp(r * shadow + (255 - r) * gloss, 0, 255);
      g = clamp(g * shadow + (248 - g) * gloss, 0, 255);
      b = clamp(b * shadow + (236 - b) * gloss, 0, 255);

      this.rgba[off] = Math.round(r);
      this.rgba[off + 1] = Math.round(g);
      this.rgba[off + 2] = Math.round(b);
      this.rgba[off + 3] = a;
    }
  }
}

type PourStep = (sim: LatteSimulation) => void;

function buildPresetSteps(preset: LattePreset): PourStep[] {
  const steps: PourStep[] = [];

  if (preset === 'rosetta') {
    // Classic multi-leaf wiggle pour sweeping bottom -> top
    const leafSteps = 34;
    for (let s = 0; s < leafSteps; s++) {
      steps.push((sim) => {
        const t = s / (leafSteps - 1);
        const y = 94 - t * 53;
        const wiggle = Math.sin(t * Math.PI * 10.5);
        const amp = 14.5 * (1 - t * 0.42);
        const x = CUP_CENTER + wiggle * amp;
        const radius = 7.6 - t * 2.2;
        sim.splat(x, y, radius, 0.72, 0, wiggle * 16, -9);
      });
    }
    // Top cupped heart-bud
    for (let s = 0; s < 5; s++) {
      steps.push((sim) => {
        sim.splat(CUP_CENTER, 34, 6.4, 0.55, 0, 0, -4);
      });
    }
    // Crisp pull-through stem down the center
    const stemSteps = 9;
    for (let s = 0; s < stemSteps; s++) {
      steps.push((sim) => {
        const t0 = s / stemSteps;
        const t1 = (s + 1) / stemSteps;
        const y0 = 24 + t0 * 78;
        const y1 = 24 + t1 * 78;
        sim.splatSegment(CUP_CENTER, y0, CUP_CENTER, y1, 2.2, 0.85, 0, 0, 56);
      });
    }
    return steps;
  }

  if (preset === 'heart') {
    // Plump centered steamed-milk pour building twin lobes
    const pourSteps = 22;
    for (let s = 0; s < pourSteps; s++) {
      steps.push((sim) => {
        const t = s / (pourSteps - 1);
        const mainR = 11 + t * 17;
        sim.splat(CUP_CENTER, 59, mainR, 0.24, 0, 0, 2);
        sim.splat(CUP_CENTER - 12.5, 51.5, 11.5, 0.16, 0, -5, -3);
        sim.splat(CUP_CENTER + 12.5, 51.5, 11.5, 0.16, 0, 5, -3);
      });
    }
    // Pull-through carving top cleft and drawing the pointed bottom tip
    const cutSteps = 12;
    for (let s = 0; s < cutSteps; s++) {
      steps.push((sim) => {
        const t0 = s / cutSteps;
        const t1 = (s + 1) / cutSteps;
        const y0 = 24 + t0 * 78;
        const y1 = 24 + t1 * 78;
        if (y1 <= 48) {
          // Carve crisp top cleft in dark espresso crema
          sim.splatSegment(CUP_CENTER, y0, CUP_CENTER, y1, 2.8, -0.5, 0.45, 0, 58);
        } else {
          // Pull fine pointed milk tail at the bottom
          sim.splatSegment(CUP_CENTER, y0, CUP_CENTER, y1, 2.2, 0.72, 0, 0, 54);
        }
      });
    }
    return steps;
  }

  // 'snoopy' — Scout / Snoopy Doodle with floppy ear, snout, eye dot, collar, and heart accent
  const headSteps = 14;
  for (let s = 0; s < headSteps; s++) {
    steps.push((sim) => {
      // Cranium & muzzle in steamed microfoam
      sim.splatEllipse(53, 52, 16.5, 15.5, 0, 0.34, 0, 1.5, 0.5);
      sim.splatEllipse(73.5, 55.5, 15.5, 11, 0.06, 0.34, 0, 2, 0.5);
      sim.splatEllipse(53, 73, 11.5, 9.5, 0.1, 0.26, 0, 0, 1.5);
      // Floating mini foam heart accent
      sim.splat(88, 35, 3.8, 0.28, 0, 0, 0);
      sim.splat(93.5, 35, 3.8, 0.28, 0, 0, 0);
      sim.splatSegment(90.7, 36.5, 90.7, 42, 2.4, 0.28, 0, 0, 1.5);
    });
  }

  const etchSteps = 8;
  for (let s = 0; s < etchSteps; s++) {
    steps.push((sim) => {
      // Floppy espresso-etched ear
      sim.splatEllipse(44, 61.5, 6.4, 12.2, -0.22, 0, 0.48, 0, 0);
      // Nose tip
      sim.splat(88.5, 52.5, 3.7, 0, 0.52, 0, 0);
      // Little eye dot
      sim.splat(63.5, 47.5, 2.2, 0, 0.55, 0, 0);
      // Smile line
      sim.splatSegment(69, 63, 78, 61.5, 1.35, 0, 0.35, 0, 0);
      // Collar accent
      sim.splatSegment(44.5, 74.5, 61.5, 73.5, 1.9, 0, 0.34, 0, 0);
    });
  }

  return steps;
}

const PRESET_STATUS_LABELS: Record<LattePreset, string> = {
  rosetta: 'Rosetta poured — drag across the crema to swirl',
  heart: 'Monk’s Heart poured — drag across the crema to swirl',
  snoopy: 'Scout / Snoopy Doodle poured — drag across the crema to swirl',
};

interface PixiRuntime {
  app: import('pixi.js').Application;
  sprite: import('pixi.js').Sprite;
  texture: import('pixi.js').Texture;
}

interface LatteToyInstance {
  root: HTMLElement;
  stageEl: HTMLElement;
  canvas: HTMLCanvasElement;
  statusEl: HTMLElement | null;
  presetButtons: HTMLButtonElement[];
  offscreen: HTMLCanvasElement;
  offCtx: CanvasRenderingContext2D;
  imageData: ImageData;
  sim: LatteSimulation;
  pourQueue: PourStep[];
  abortController: AbortController;
  intersectionObserver: IntersectionObserver;
  resizeObserver: ResizeObserver | null;
  reducedMotionQuery: MediaQueryList;
  pixi: PixiRuntime | null;
  ctx2d: CanvasRenderingContext2D | null;
  mode: 'pending' | 'pixi' | 'canvas2d' | 'reduced';
  displaySize: number;
  isVisible: boolean;
  isSleeping: boolean;
  quietFrames: number;
  rafId: number;
  lastTime: number;
  isDragging: boolean;
  hasNotifiedFreehand: boolean;
  lastGridX: number;
  lastGridY: number;
  initialized: boolean;
  destroyed: boolean;
  destroy: () => void;
}

const activeInstances = new Map<HTMLElement, LatteToyInstance>();
let swapHookBound = false;

function getDisplaySize(stageEl: HTMLElement, canvas: HTMLCanvasElement): number {
  const rect = stageEl.getBoundingClientRect();
  const raw = Math.round(rect.width || canvas.clientWidth || 260);
  return Math.max(200, raw);
}

function replaceCanvasFor2DFallback(instance: LatteToyInstance): HTMLCanvasElement {
  const old = instance.canvas;
  const fresh = old.cloneNode(false) as HTMLCanvasElement;
  old.replaceWith(fresh);
  instance.canvas = fresh;
  return fresh;
}

function setupCanvas2DContext(instance: LatteToyInstance): CanvasRenderingContext2D | null {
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
  instance: LatteToyInstance,
  ctx: CanvasRenderingContext2D
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const target = Math.round(instance.displaySize * dpr);
  if (instance.canvas.width !== target || instance.canvas.height !== target) {
    instance.canvas.width = target;
    instance.canvas.height = target;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
}

function paintFrame(instance: LatteToyInstance): void {
  instance.sim.renderRgba();
  instance.imageData.data.set(instance.sim.rgba);
  instance.offCtx.putImageData(instance.imageData, 0, 0);

  if (instance.mode === 'pixi' && instance.pixi) {
    instance.pixi.texture.source.update();
    instance.pixi.app.renderer.render(instance.pixi.app.stage);
    return;
  }

  const ctx = instance.ctx2d ?? setupCanvas2DContext(instance);
  if (!ctx) return;
  syncCanvas2DBackingSize(instance, ctx);
  const size = instance.displaySize;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(instance.offscreen, 0, 0, size, size);
}

function runPourSynchronously(instance: LatteToyInstance): void {
  while (instance.pourQueue.length > 0) {
    const stepFn = instance.pourQueue.shift();
    stepFn?.(instance.sim);
    instance.sim.step(1 / 60);
  }
  for (let i = 0; i < 4; i++) {
    instance.sim.step(1 / 60);
  }
  instance.isSleeping = true;
  instance.quietFrames = SLEEP_FRAMES_THRESHOLD;
  paintFrame(instance);
}

function stopLoop(instance: LatteToyInstance): void {
  if (instance.rafId) {
    cancelAnimationFrame(instance.rafId);
    instance.rafId = 0;
  }
}

function wakeAndSchedule(instance: LatteToyInstance): void {
  if (instance.destroyed) return;
  instance.isSleeping = false;
  instance.quietFrames = 0;

  if (instance.reducedMotionQuery.matches || instance.mode === 'reduced') {
    runPourSynchronously(instance);
    return;
  }

  if (!instance.isVisible || document.hidden || instance.mode === 'pending') {
    return;
  }

  if (instance.rafId) return;
  instance.lastTime = performance.now();

  const tick = (now: number) => {
    instance.rafId = 0;
    if (instance.destroyed || !instance.isVisible || document.hidden) return;
    if (instance.reducedMotionQuery.matches) {
      instance.mode = 'reduced';
      runPourSynchronously(instance);
      return;
    }

    const dt = Math.min(0.032, Math.max(0.008, (now - instance.lastTime) / 1000));
    instance.lastTime = now;

    if (instance.pourQueue.length > 0) {
      const stepsPerFrame = instance.pourQueue.length > 20 ? 2 : 1;
      for (let i = 0; i < stepsPerFrame && instance.pourQueue.length > 0; i++) {
        const fn = instance.pourQueue.shift();
        fn?.(instance.sim);
      }
    }

    const energy = instance.sim.step(dt);
    paintFrame(instance);

    if (instance.pourQueue.length === 0 && !instance.isDragging && energy < ENERGY_EPSILON) {
      instance.quietFrames += 1;
    } else {
      instance.quietFrames = 0;
    }

    if (instance.quietFrames >= SLEEP_FRAMES_THRESHOLD) {
      instance.isSleeping = true;
      return;
    }

    instance.rafId = requestAnimationFrame(tick);
  };

  instance.rafId = requestAnimationFrame(tick);
}

function setActivePresetUI(
  instance: LatteToyInstance,
  preset: LattePreset | null,
  statusText?: string
): void {
  for (const btn of instance.presetButtons) {
    const isMatch = preset !== null && btn.dataset.lattePreset === preset;
    btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
  }
  if (instance.statusEl && statusText) {
    instance.statusEl.textContent = statusText;
  }
}

function triggerPreset(
  instance: LatteToyInstance,
  preset: LattePreset,
  options: { playSound?: boolean } = {}
): void {
  if (instance.destroyed) return;
  instance.sim.resetToCrema();
  instance.pourQueue = buildPresetSteps(preset);
  setActivePresetUI(instance, preset, PRESET_STATUS_LABELS[preset]);
  if (options.playSound) {
    playPour();
  }
  if (instance.mode !== 'pending') {
    wakeAndSchedule(instance);
  }
}

async function initializeRenderer(instance: LatteToyInstance): Promise<void> {
  if (instance.initialized || instance.destroyed) return;
  instance.initialized = true;
  instance.displaySize = getDisplaySize(instance.stageEl, instance.canvas);

  if (instance.reducedMotionQuery.matches) {
    instance.mode = 'reduced';
    setupCanvas2DContext(instance);
    runPourSynchronously(instance);
    return;
  }

  try {
    const PIXI = await import('pixi.js');
    if (instance.destroyed) return;

    const app = new PIXI.Application();
    await app.init({
      canvas: instance.canvas,
      width: instance.displaySize,
      height: instance.displaySize,
      backgroundAlpha: 0,
      preference: 'webgpu',
      antialias: true,
      autoDensity: true,
      autoStart: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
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

    const texture = PIXI.Texture.from(instance.offscreen);
    texture.source.style.scaleMode = 'linear';

    const sprite = new PIXI.Sprite(texture);
    sprite.width = instance.displaySize;
    sprite.height = instance.displaySize;
    app.stage.addChild(sprite);

    instance.pixi = { app, sprite, texture };
    instance.mode = 'pixi';
  } catch {
    // Seamless Canvas 2D fallback when WebGPU/WebGL2 is unavailable (e.g. headless/software)
    if (instance.destroyed) return;
    instance.pixi = null;
    instance.mode = 'canvas2d';
    setupCanvas2DContext(instance);
  }

  paintFrame(instance);
  wakeAndSchedule(instance);
}

function pointerToGrid(
  instance: LatteToyInstance,
  e: PointerEvent
): { x: number; y: number } {
  const rect = instance.canvas.getBoundingClientRect();
  const w = rect.width || instance.displaySize;
  const h = rect.height || instance.displaySize;
  const nx = clamp((e.clientX - rect.left) / w, 0, 1);
  const ny = clamp((e.clientY - rect.top) / h, 0, 1);
  return {
    x: nx * (GRID - 1),
    y: ny * (GRID - 1),
  };
}

function bindInteractions(instance: LatteToyInstance): void {
  const { signal } = instance.abortController;

  for (const btn of instance.presetButtons) {
    btn.addEventListener(
      'click',
      () => {
        const preset = btn.dataset.lattePreset as LattePreset | undefined;
        if (!preset) return;
        // Avoid double-triggering when foley.ts handles [data-latte-pour] on document click
        const handledByGlobalFoley = btn.hasAttribute('data-latte-pour');
        triggerPreset(instance, preset, { playSound: !handledByGlobalFoley });
      },
      { signal }
    );
  }

  instance.stageEl.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      instance.isDragging = true;
      instance.hasNotifiedFreehand = false;
      instance.pourQueue.length = 0;

      try {
        instance.stageEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore if pointer capture is unsupported
      }

      const pt = pointerToGrid(instance, e);
      instance.lastGridX = pt.x;
      instance.lastGridY = pt.y;

      instance.sim.splat(pt.x, pt.y, 4.2, 0.22, 0, 0, 0);
      playSwirlTone(0.75);
      wakeAndSchedule(instance);
    },
    { signal }
  );

  instance.stageEl.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      if (!instance.isDragging) return;
      const pt = pointerToGrid(instance, e);
      const dx = pt.x - instance.lastGridX;
      const dy = pt.y - instance.lastGridY;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.25) return;

      const vx = clamp(dx * 12, -95, 95);
      const vy = clamp(dy * 12, -95, 95);
      instance.sim.splatSegment(
        instance.lastGridX,
        instance.lastGridY,
        pt.x,
        pt.y,
        3.6,
        0.16,
        0,
        vx,
        vy
      );

      if (!instance.hasNotifiedFreehand) {
        instance.hasNotifiedFreehand = true;
        setActivePresetUI(
          instance,
          null,
          'Freehand swirl — pick a preset to re-pour fresh crema'
        );
      }

      instance.lastGridX = pt.x;
      instance.lastGridY = pt.y;

      const speed = clamp(dist / 5, 0.3, 2.8);
      playSwirlTone(speed);

      if (instance.reducedMotionQuery.matches || instance.mode === 'reduced') {
        instance.sim.step(1 / 60);
        paintFrame(instance);
      } else {
        wakeAndSchedule(instance);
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
  };

  instance.stageEl.addEventListener('pointerup', endDrag, { signal });
  instance.stageEl.addEventListener('pointercancel', endDrag, { signal });

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        stopLoop(instance);
      } else if (
        instance.isVisible &&
        (!instance.isSleeping || instance.pourQueue.length > 0)
      ) {
        wakeAndSchedule(instance);
      }
    },
    { signal }
  );

  const onMotionChange = () => {
    if (instance.reducedMotionQuery.matches) {
      stopLoop(instance);
      instance.mode = 'reduced';
      runPourSynchronously(instance);
    } else if (instance.pixi) {
      instance.mode = 'pixi';
      if (instance.isVisible && (!instance.isSleeping || instance.pourQueue.length > 0)) {
        wakeAndSchedule(instance);
      }
    } else if (instance.initialized) {
      instance.mode = 'canvas2d';
      if (instance.isVisible && (!instance.isSleeping || instance.pourQueue.length > 0)) {
        wakeAndSchedule(instance);
      }
    }
  };

  if (typeof instance.reducedMotionQuery.addEventListener === 'function') {
    instance.reducedMotionQuery.addEventListener('change', onMotionChange, { signal });
  }
}

function createLatteToyInstance(root: HTMLElement): LatteToyInstance | null {
  const stageEl = root.querySelector<HTMLElement>('[data-latte-cup]');
  const canvas = root.querySelector<HTMLCanvasElement>('[data-latte-canvas]');
  if (!stageEl || !canvas) return null;

  const offscreen = document.createElement('canvas');
  offscreen.width = GRID;
  offscreen.height = GRID;
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) return null;

  const imageData = offCtx.createImageData(GRID, GRID);
  const sim = new LatteSimulation();
  const statusEl = root.querySelector<HTMLElement>('[data-latte-status]');
  const presetButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-latte-preset]')
  );
  const abortController = new AbortController();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const instance: LatteToyInstance = {
    root,
    stageEl,
    canvas,
    statusEl,
    presetButtons,
    offscreen,
    offCtx,
    imageData,
    sim,
    pourQueue: [],
    abortController,
    intersectionObserver: null as unknown as IntersectionObserver,
    resizeObserver: null,
    reducedMotionQuery,
    pixi: null,
    ctx2d: null,
    mode: 'pending',
    displaySize: getDisplaySize(stageEl, canvas),
    isVisible: false,
    isSleeping: false,
    quietFrames: 0,
    rafId: 0,
    lastTime: 0,
    isDragging: false,
    hasNotifiedFreehand: false,
    lastGridX: CUP_CENTER,
    lastGridY: CUP_CENTER,
    initialized: false,
    destroyed: false,
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      stopLoop(this);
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

  // Queue initial Rosetta auto-pour so the cup greets the visitor immediately
  triggerPreset(instance, 'rosetta', { playSound: false });
  bindInteractions(instance);

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.target !== root) continue;
        instance.isVisible = entry.isIntersecting;
        if (entry.isIntersecting) {
          if (!instance.initialized) {
            void initializeRenderer(instance);
          } else if (
            !document.hidden &&
            (!instance.isSleeping || instance.pourQueue.length > 0)
          ) {
            wakeAndSchedule(instance);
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
      const nextSize = getDisplaySize(instance.stageEl, instance.canvas);
      if (nextSize === instance.displaySize) return;
      instance.displaySize = nextSize;
      if (instance.pixi) {
        try {
          instance.pixi.app.renderer.resize(nextSize, nextSize);
          instance.pixi.sprite.width = nextSize;
          instance.pixi.sprite.height = nextSize;
        } catch {
          // ignore resize errors if tearing down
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

export function initLattePourToys(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // Prune any detached instances first
  for (const [el, inst] of activeInstances.entries()) {
    if (!el.isConnected) {
      inst.destroy();
      activeInstances.delete(el);
    }
  }

  if (!swapHookBound) {
    swapHookBound = true;
    document.addEventListener('astro:before-swap', destroyLattePourToys);
  }

  document.querySelectorAll<HTMLElement>('[data-latte-toy]').forEach((root) => {
    if (activeInstances.has(root)) return;
    const inst = createLatteToyInstance(root);
    if (inst) {
      activeInstances.set(root, inst);
    }
  });
}

export function destroyLattePourToys(): void {
  for (const inst of activeInstances.values()) {
    inst.destroy();
  }
  activeInstances.clear();
}
