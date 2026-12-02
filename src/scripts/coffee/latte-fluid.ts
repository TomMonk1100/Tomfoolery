import { playCardRustle, playPour, playSwirlTone } from '../foley';

export type LattePreset = 'rosetta' | 'heart' | 'snoopy';
export type LatteTool = 'pitcher' | 'etch';

const GRID = 128;
const SIZE = GRID * GRID;
const CUP_CENTER = 63.5;
const CUP_RADIUS = 60.5;
const ENERGY_EPSILON = 0.06;
const SLEEP_FRAMES_THRESHOLD = 10;
const MAX_UNDO_HISTORY = 15;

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

interface SimSnapshot {
  u: Float32Array;
  v: Float32Array;
  dye: Float32Array;
  dark: Float32Array;
  cocoa: Float32Array;
}

interface HistoryEntry {
  sim: SimSnapshot;
  preset: LattePreset | null;
  statusText: string;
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
  readonly cocoa = new Float32Array(SIZE);
  readonly cocoaPrev = new Float32Array(SIZE);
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
    this.cocoa.fill(0);
    this.cocoaPrev.fill(0);
    this.div.fill(0);
    this.p.fill(0);
    this.curl.fill(0);
  }

  snapshot(): SimSnapshot {
    return {
      u: new Float32Array(this.u),
      v: new Float32Array(this.v),
      dye: new Float32Array(this.dye),
      dark: new Float32Array(this.dark),
      cocoa: new Float32Array(this.cocoa),
    };
  }

  restore(snap: SimSnapshot): void {
    this.u.set(snap.u);
    this.v.set(snap.v);
    this.uPrev.set(snap.u);
    this.vPrev.set(snap.v);
    this.dye.set(snap.dye);
    this.dyePrev.set(snap.dye);
    this.dark.set(snap.dark);
    this.darkPrev.set(snap.dark);
    this.cocoa.set(snap.cocoa);
    this.cocoaPrev.set(snap.cocoa);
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

  /** Fine needle drag for Toothpick Etch: keeps line density even across drag speeds. */
  etchSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
    darkDelta: number,
    vx: number,
    vy: number
  ): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.min(64, Math.max(1, Math.ceil(dist / 0.6)));
    const velScale = 1 / steps;
    const dotDark = darkDelta * (steps > 1 ? 0.65 : 1);
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 1 : s / steps;
      this.splat(
        x0 + (x1 - x0) * t,
        y0 + (y1 - y0) * t,
        radius,
        0,
        dotDark,
        vx * velScale,
        vy * velScale
      );
    }
  }

  splatCocoa(gx: number, gy: number, radius: number, cocoaDelta: number): void {
    const rCeil = Math.ceil(radius);
    const minX = Math.max(1, Math.floor(gx - rCeil));
    const maxX = Math.min(GRID - 2, Math.ceil(gx + rCeil));
    const minY = Math.max(1, Math.floor(gy - rCeil));
    const maxY = Math.min(GRID - 2, Math.ceil(gy + rCeil));
    const invR2 = 1 / Math.max(0.2, radius * radius);

    for (let y = minY; y <= maxY; y++) {
      const dy = y - gy;
      for (let x = minX; x <= maxX; x++) {
        const i = y * GRID + x;
        if (!insideMask[i]) continue;
        const dx = x - gx;
        const d2 = (dx * dx + dy * dy) * invR2;
        if (d2 >= 1) continue;
        const w = Math.pow(1 - d2, 1.5);
        this.cocoa[i] = clamp(this.cocoa[i] + cocoaDelta * w, 0, 1);
      }
    }
  }

  dustCocoa(): void {
    const count = 210;
    for (let k = 0; k < count; k++) {
      const angle = Math.random() * Math.PI * 2;
      const rNorm = Math.pow(Math.random(), 0.72);
      const dist = rNorm * (CUP_RADIUS - 3.5);
      const gx = CUP_CENTER + Math.cos(angle) * dist;
      const gy = CUP_CENTER + Math.sin(angle) * dist;
      const radius = 0.75 + Math.random() * 0.85;
      const amount = 0.28 + Math.random() * 0.48;
      this.splatCocoa(gx, gy, radius, amount);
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
    this.cocoaPrev.set(this.cocoa);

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
        this.cocoa[i] = this.sampleBilinear(this.cocoaPrev, bx, by);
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

    const cocoaR = 116;
    const cocoaG = 60;
    const cocoaB = 28;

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

      // Blend warm cocoa dust sprinkle
      const cocoaAmt = this.cocoa[i];
      if (cocoaAmt > 0.001) {
        const cPowder = smoothstep(0.0, 0.85, cocoaAmt) * 0.88;
        r = r + (cocoaR - r) * cPowder;
        g = g + (cocoaG - g) * cPowder;
        b = b + (cocoaB - b) * cPowder;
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

interface SteamWisp {
  sprite: import('pixi.js').Sprite;
  phase: number;
  speed: number;
  xBase: number;
  driftAmp: number;
  scaleX: number;
  scaleY: number;
}

interface PixiRuntime {
  app: import('pixi.js').Application;
  fluidSprite: import('pixi.js').Sprite;
  fluidTexture: import('pixi.js').Texture;
  meniscusSprite: import('pixi.js').Sprite;
  meniscusTexture: import('pixi.js').Texture;
  sheenSprite: import('pixi.js').Sprite;
  sheenTexture: import('pixi.js').Texture;
  steamLayer: import('pixi.js').Container;
  steamTexture: import('pixi.js').Texture;
  steamWisps: SteamWisp[];
}

interface LatteToyInstance {
  root: HTMLElement;
  stageEl: HTMLElement;
  canvas: HTMLCanvasElement;
  statusEl: HTMLElement | null;
  presetButtons: HTMLButtonElement[];
  toolButtons: HTMLButtonElement[];
  cocoaBtn: HTMLButtonElement | null;
  undoBtn: HTMLButtonElement | null;
  saveBtn: HTMLButtonElement | null;
  lockBtn: HTMLButtonElement | null;
  offscreen: HTMLCanvasElement;
  offCtx: CanvasRenderingContext2D;
  imageData: ImageData;
  sim: LatteSimulation;
  pourQueue: PourStep[];
  history: HistoryEntry[];
  activePreset: LattePreset | null;
  activeTool: LatteTool;
  isTouchLocked: boolean;
  activePointerId: number | null;
  pendingTouchHintId: number | null;
  pendingTouchX: number;
  pendingTouchY: number;
  abortController: AbortController;
  intersectionObserver: IntersectionObserver;
  resizeObserver: ResizeObserver | null;
  dprMediaCleanup: (() => void) | null;
  reducedMotionQuery: MediaQueryList;
  pixi: PixiRuntime | null;
  ctx2d: CanvasRenderingContext2D | null;
  mode: 'pending' | 'pixi' | 'canvas2d' | 'reduced';
  displaySize: number;
  dpr: number;
  isVisible: boolean;
  isFluidSleeping: boolean;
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

function getTargetDpr(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}

/**
 * Measure the content box inside `.latte-toy__cup` (subtracting its 10px
 * ceramic rim padding and border) so Pixi's inline canvas dimensions fit
 * inside the rim with zero overflow.
 */
function getDisplaySize(stageEl: HTMLElement, canvas: HTMLCanvasElement): number {
  const cs = getComputedStyle(stageEl);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const borderX =
    (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
  const borderY =
    (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  const rect = stageEl.getBoundingClientRect();
  const boxW = stageEl.clientWidth ? stageEl.clientWidth - padX : rect.width - padX - borderX;
  const boxH = stageEl.clientHeight ? stageEl.clientHeight - padY : rect.height - padY - borderY;
  const contentSize = Math.min(boxW || 0, boxH || 0);
  const raw = Math.floor(contentSize > 0 ? contentSize : canvas.clientWidth || 240);
  return Math.max(140, raw);
}

function createMeniscusCanvas(size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const half = size * 0.5;
  const r = size * 0.49;

  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, r, 0, Math.PI * 2);
  ctx.clip();

  // Recessed dark ceramic inner-rim meniscus shadow
  const rimGrad = ctx.createRadialGradient(half, half, r * 0.72, half, half, r);
  rimGrad.addColorStop(0, 'rgba(30, 14, 5, 0)');
  rimGrad.addColorStop(0.55, 'rgba(30, 14, 5, 0.08)');
  rimGrad.addColorStop(0.85, 'rgba(26, 12, 4, 0.24)');
  rimGrad.addColorStop(1, 'rgba(18, 7, 2, 0.46)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle top-left inner ceramic wall cast shadow
  const wallGrad = ctx.createLinearGradient(0, 0, size * 0.75, size * 0.75);
  wallGrad.addColorStop(0, 'rgba(24, 10, 3, 0.22)');
  wallGrad.addColorStop(0.35, 'rgba(24, 10, 3, 0.03)');
  wallGrad.addColorStop(1, 'rgba(24, 10, 3, 0)');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, size, size);

  // Delicate wet meniscus specular ring near lower-right ceramic contact edge
  ctx.strokeStyle = 'rgba(255, 242, 218, 0.22)';
  ctx.lineWidth = Math.max(1.5, size * 0.01);
  ctx.beginPath();
  ctx.arc(half, half, r - size * 0.012, Math.PI * 0.06, Math.PI * 0.62);
  ctx.stroke();

  ctx.restore();
  return c;
}

function createSheenCanvas(size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const half = size * 0.5;
  const r = size * 0.48;

  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, r, 0, Math.PI * 2);
  ctx.clip();

  // Primary warm glossy crema specular sheen in upper-left quadrant
  ctx.save();
  ctx.translate(size * 0.34, size * 0.3);
  ctx.rotate(-0.56);
  const sheenGrad = ctx.createRadialGradient(0, 0, size * 0.02, 0, 0, size * 0.27);
  sheenGrad.addColorStop(0, 'rgba(255, 248, 234, 0.24)');
  sheenGrad.addColorStop(0.45, 'rgba(255, 244, 224, 0.11)');
  sheenGrad.addColorStop(1, 'rgba(255, 244, 224, 0)');
  ctx.scale(1.35, 0.68);
  ctx.fillStyle = sheenGrad;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Secondary micro-highlight crescent near upper rim
  ctx.strokeStyle = 'rgba(255, 250, 240, 0.18)';
  ctx.lineWidth = Math.max(2, size * 0.015);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(half, half, r * 0.87, Math.PI * 1.12, Math.PI * 1.44);
  ctx.stroke();

  ctx.restore();
  return c;
}

function createSteamWispCanvas(size = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 249, 240, 0.42)');
  grad.addColorStop(0.42, 'rgba(255, 246, 232, 0.18)');
  grad.addColorStop(1, 'rgba(255, 246, 232, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function syncPixiLayout(instance: LatteToyInstance): void {
  const pixi = instance.pixi;
  if (!pixi) return;
  const size = instance.displaySize;
  pixi.fluidSprite.width = size;
  pixi.fluidSprite.height = size;
  pixi.meniscusSprite.width = size;
  pixi.meniscusSprite.height = size;
  pixi.sheenSprite.width = size;
  pixi.sheenSprite.height = size;
}

function updateSteamWisps(instance: LatteToyInstance, dt: number): void {
  const pixi = instance.pixi;
  if (!pixi) return;

  if (instance.reducedMotionQuery.matches) {
    pixi.steamLayer.visible = false;
    return;
  }

  pixi.steamLayer.visible = true;
  const size = instance.displaySize;
  for (const wisp of pixi.steamWisps) {
    wisp.phase = (wisp.phase + dt * wisp.speed) % 1;
    const t = wisp.phase;
    const sway = Math.sin(t * Math.PI * 2 + wisp.xBase * 9) * wisp.driftAmp * size;
    wisp.sprite.x = wisp.xBase * size + sway;
    wisp.sprite.y = (0.66 - t * 0.52) * size;
    const grow = 0.72 + t * 0.65;
    wisp.sprite.width = size * wisp.scaleX * grow;
    wisp.sprite.height = size * wisp.scaleY * grow;
    wisp.sprite.alpha = Math.sin(t * Math.PI) * 0.22;
  }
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
  const dpr = getTargetDpr();
  const target = Math.round(instance.displaySize * dpr);
  if (instance.canvas.width !== target || instance.canvas.height !== target) {
    instance.canvas.width = target;
    instance.canvas.height = target;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
}

function paintFrame(instance: LatteToyInstance, uploadSim = true): void {
  if (uploadSim) {
    instance.sim.renderRgba();
    instance.imageData.data.set(instance.sim.rgba);
    instance.offCtx.putImageData(instance.imageData, 0, 0);
  }

  if (instance.mode === 'pixi' && instance.pixi) {
    if (uploadSim) {
      instance.pixi.fluidTexture.source.update();
    }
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
  instance.isFluidSleeping = true;
  instance.quietFrames = SLEEP_FRAMES_THRESHOLD;
  if (instance.pixi) {
    instance.pixi.steamLayer.visible = false;
  }
  paintFrame(instance, true);
}

function stopLoop(instance: LatteToyInstance): void {
  if (instance.rafId) {
    cancelAnimationFrame(instance.rafId);
    instance.rafId = 0;
  }
}

function wakeAndSchedule(instance: LatteToyInstance, wakeFluid = true): void {
  if (instance.destroyed) return;
  if (wakeFluid) {
    instance.isFluidSleeping = false;
    instance.quietFrames = 0;
  }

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

    if (!instance.isFluidSleeping) {
      if (instance.pourQueue.length > 0) {
        const stepsPerFrame = instance.pourQueue.length > 20 ? 2 : 1;
        for (let i = 0; i < stepsPerFrame && instance.pourQueue.length > 0; i++) {
          const fn = instance.pourQueue.shift();
          fn?.(instance.sim);
        }
      }

      const energy = instance.sim.step(dt);

      if (instance.pourQueue.length === 0 && !instance.isDragging && energy < ENERGY_EPSILON) {
        instance.quietFrames += 1;
      } else {
        instance.quietFrames = 0;
      }

      if (instance.quietFrames >= SLEEP_FRAMES_THRESHOLD) {
        instance.isFluidSleeping = true;
      }

      if (instance.mode === 'pixi' && instance.pixi) {
        updateSteamWisps(instance, dt);
      }
      paintFrame(instance, true);
    } else if (instance.mode === 'pixi' && instance.pixi) {
      // Fluid is settled: only animate lightweight steam wisps in PixiJS
      updateSteamWisps(instance, dt);
      paintFrame(instance, false);
    } else {
      return;
    }

    if (instance.isFluidSleeping && instance.mode !== 'pixi') {
      return;
    }

    instance.rafId = requestAnimationFrame(tick);
  };

  instance.rafId = requestAnimationFrame(tick);
}

function setStatusText(instance: LatteToyInstance, text?: string): void {
  if (instance.statusEl && text) {
    instance.statusEl.textContent = text;
  }
}

function setActivePresetUI(
  instance: LatteToyInstance,
  preset: LattePreset | null,
  statusText?: string
): void {
  instance.activePreset = preset;
  for (const btn of instance.presetButtons) {
    const isMatch = preset !== null && btn.dataset.lattePreset === preset;
    btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
  }
  setStatusText(instance, statusText);
}

function setActiveTool(instance: LatteToyInstance, tool: LatteTool): void {
  instance.activeTool = tool;
  instance.stageEl.dataset.latteTool = tool;
  for (const btn of instance.toolButtons) {
    const isMatch = btn.dataset.latteTool === tool;
    btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
  }
  setStatusText(
    instance,
    tool === 'etch'
      ? 'Toothpick Etch active — draw fine espresso lines & faces'
      : 'Milk Pitcher active — drag across the crema to swirl'
  );
}

function syncUndoButton(instance: LatteToyInstance): void {
  if (!instance.undoBtn) return;
  instance.undoBtn.disabled = instance.history.length === 0;
}

function pushUndoSnapshot(instance: LatteToyInstance): void {
  const entry: HistoryEntry = {
    sim: instance.sim.snapshot(),
    preset: instance.activePreset,
    statusText: instance.statusEl?.textContent ?? PRESET_STATUS_LABELS.rosetta,
  };
  instance.history.push(entry);
  if (instance.history.length > MAX_UNDO_HISTORY) {
    instance.history.shift();
  }
  syncUndoButton(instance);
}

function undoLastAction(instance: LatteToyInstance): void {
  if (instance.destroyed || instance.history.length === 0) return;
  const entry = instance.history.pop();
  if (!entry) return;
  instance.pourQueue.length = 0;
  instance.sim.restore(entry.sim);
  setActivePresetUI(instance, entry.preset, 'Undid last pour or stroke');
  syncUndoButton(instance);
  paintFrame(instance, true);
  if (instance.mode !== 'pending') {
    wakeAndSchedule(instance, true);
  }
}

function dustCocoa(instance: LatteToyInstance): void {
  if (instance.destroyed) return;
  pushUndoSnapshot(instance);
  instance.pourQueue.length = 0;
  instance.sim.dustCocoa();
  setActivePresetUI(instance, null, 'Cocoa powder dusted over the crema');
  playCardRustle();
  paintFrame(instance, true);
  if (instance.mode !== 'pending') {
    wakeAndSchedule(instance, true);
  }
}

function saveLattePng(instance: LatteToyInstance): void {
  if (instance.destroyed) return;
  const exportSize = 512;
  const out = document.createElement('canvas');
  out.width = exportSize;
  out.height = exportSize;
  const ctx = out.getContext('2d');
  if (!ctx) return;

  // Ensure offscreen fluid canvas reflects current sim state
  instance.sim.renderRgba();
  instance.imageData.data.set(instance.sim.rgba);
  instance.offCtx.putImageData(instance.imageData, 0, 0);

  const half = exportSize * 0.5;
  const outerR = exportSize * 0.47;
  const innerR = exportSize * 0.415;

  // Soft drop shadow beneath ceramic cup rim
  ctx.save();
  ctx.shadowColor = 'rgba(34, 22, 12, 0.28)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = -4;
  ctx.shadowOffsetY = 10;
  const rimGrad = ctx.createLinearGradient(0, 0, exportSize, exportSize);
  rimGrad.addColorStop(0, '#fbf6ec');
  rimGrad.addColorStop(0.62, '#ebe0ce');
  rimGrad.addColorStop(1, '#d6c5ad');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(half, half, outerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle rim highlight border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(half, half, outerR - 1, 0, Math.PI * 2);
  ctx.stroke();

  // Clip & draw current crema + latte art inside ceramic rim
  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, innerR, 0, Math.PI * 2);
  ctx.clip();

  const innerBox = innerR * 2;
  const inset = half - innerR;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(instance.offscreen, inset, inset, innerBox, innerBox);

  // Add meniscus & glossy sheen overlays (without rising steam)
  const meniscus = createMeniscusCanvas(exportSize);
  const sheen = createSheenCanvas(exportSize);
  ctx.drawImage(meniscus, inset, inset, innerBox, innerBox);
  ctx.drawImage(sheen, inset, inset, innerBox, innerBox);
  ctx.restore();

  const triggerDownload = (url: string, revoke: boolean) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tomfoolery-latte-art.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (revoke) {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setStatusText(instance, 'Saved latte art PNG');
  };

  if (typeof out.toBlob === 'function') {
    out.toBlob((blob) => {
      if (blob) {
        triggerDownload(URL.createObjectURL(blob), true);
      } else {
        triggerDownload(out.toDataURL('image/png'), false);
      }
    }, 'image/png');
  } else {
    triggerDownload(out.toDataURL('image/png'), false);
  }
}

function triggerPreset(
  instance: LatteToyInstance,
  preset: LattePreset,
  options: { playSound?: boolean; recordUndo?: boolean } = {}
): void {
  if (instance.destroyed) return;
  if (options.recordUndo) {
    pushUndoSnapshot(instance);
  }
  instance.sim.resetToCrema();
  instance.pourQueue = buildPresetSteps(preset);
  setActivePresetUI(instance, preset, PRESET_STATUS_LABELS[preset]);
  if (options.playSound) {
    playPour();
  }
  if (instance.mode !== 'pending') {
    wakeAndSchedule(instance, true);
  }
}

function syncRendererSize(instance: LatteToyInstance): void {
  if (instance.destroyed) return;
  const nextSize = getDisplaySize(instance.stageEl, instance.canvas);
  const nextDpr = getTargetDpr();
  if (nextSize === instance.displaySize && nextDpr === instance.dpr) return;

  instance.displaySize = nextSize;
  instance.dpr = nextDpr;

  if (instance.pixi) {
    try {
      instance.pixi.app.renderer.resolution = nextDpr;
      instance.pixi.app.renderer.resize(nextSize, nextSize, nextDpr);
      syncPixiLayout(instance);
    } catch {
      // ignore resize errors if tearing down
    }
  }
  if (instance.initialized) {
    paintFrame(instance, false);
  }
}

function bindDprWatcher(instance: LatteToyInstance): void {
  const register = () => {
    instance.dprMediaCleanup?.();
    instance.dprMediaCleanup = null;
    if (instance.destroyed || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    const onDprChange = () => {
      syncRendererSize(instance);
      register();
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onDprChange, { once: true });
      instance.dprMediaCleanup = () => mq.removeEventListener('change', onDprChange);
    }
  };
  register();
}

async function initializeRenderer(instance: LatteToyInstance): Promise<void> {
  if (instance.initialized || instance.destroyed) return;
  instance.initialized = true;
  instance.displaySize = getDisplaySize(instance.stageEl, instance.canvas);
  instance.dpr = getTargetDpr();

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

    const fluidTexture = PIXI.Texture.from(instance.offscreen);
    fluidTexture.source.style.scaleMode = 'linear';
    const fluidSprite = new PIXI.Sprite(fluidTexture);

    const meniscusTexture = PIXI.Texture.from(createMeniscusCanvas(256));
    meniscusTexture.source.style.scaleMode = 'linear';
    const meniscusSprite = new PIXI.Sprite(meniscusTexture);

    const sheenTexture = PIXI.Texture.from(createSheenCanvas(256));
    sheenTexture.source.style.scaleMode = 'linear';
    const sheenSprite = new PIXI.Sprite(sheenTexture);

    const steamLayer = new PIXI.Container();
    const steamTexture = PIXI.Texture.from(createSteamWispCanvas(96));
    steamTexture.source.style.scaleMode = 'linear';

    const wispConfigs = [
      { phase: 0.08, speed: 0.17, xBase: 0.38, driftAmp: 0.03, scaleX: 0.24, scaleY: 0.34 },
      { phase: 0.32, speed: 0.14, xBase: 0.54, driftAmp: 0.036, scaleX: 0.28, scaleY: 0.4 },
      { phase: 0.58, speed: 0.19, xBase: 0.46, driftAmp: 0.025, scaleX: 0.22, scaleY: 0.32 },
      { phase: 0.81, speed: 0.15, xBase: 0.62, driftAmp: 0.028, scaleX: 0.21, scaleY: 0.3 },
    ];
    const steamWisps: SteamWisp[] = wispConfigs.map((cfg) => {
      const sp = new PIXI.Sprite(steamTexture);
      sp.anchor.set(0.5);
      sp.alpha = 0;
      steamLayer.addChild(sp);
      return { sprite: sp, ...cfg };
    });

    app.stage.addChild(fluidSprite, meniscusSprite, sheenSprite, steamLayer);

    instance.pixi = {
      app,
      fluidSprite,
      fluidTexture,
      meniscusSprite,
      meniscusTexture,
      sheenSprite,
      sheenTexture,
      steamLayer,
      steamTexture,
      steamWisps,
    };
    syncPixiLayout(instance);
    updateSteamWisps(instance, 0);
    instance.mode = 'pixi';
  } catch {
    // Seamless Canvas 2D fallback when WebGPU/WebGL2 is unavailable (e.g. headless/software)
    if (instance.destroyed) return;
    instance.pixi = null;
    instance.mode = 'canvas2d';
    setupCanvas2DContext(instance);
  }

  paintFrame(instance, true);
  wakeAndSchedule(instance, true);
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
        triggerPreset(instance, preset, {
          playSound: !handledByGlobalFoley,
          recordUndo: true,
        });
      },
      { signal }
    );
  }

  for (const btn of instance.toolButtons) {
    btn.addEventListener(
      'click',
      () => {
        const tool = btn.dataset.latteTool as LatteTool | undefined;
        if (!tool) return;
        setActiveTool(instance, tool);
      },
      { signal }
    );
  }

  instance.cocoaBtn?.addEventListener('click', () => dustCocoa(instance), { signal });
  instance.undoBtn?.addEventListener('click', () => undoLastAction(instance), { signal });
  instance.saveBtn?.addEventListener('click', () => saveLattePng(instance), { signal });

  instance.lockBtn?.addEventListener(
    'click',
    () => {
      instance.isTouchLocked = !instance.isTouchLocked;
      instance.stageEl.dataset.latteLocked = instance.isTouchLocked ? 'true' : 'false';
      if (instance.lockBtn) {
        instance.lockBtn.setAttribute('aria-pressed', instance.isTouchLocked ? 'true' : 'false');
        instance.lockBtn.textContent = instance.isTouchLocked
          ? 'Unlock scroll'
          : 'Lock cup to stir';
      }
      setStatusText(
        instance,
        instance.isTouchLocked
          ? 'Cup locked for touch drawing — tap Unlock scroll to scroll past'
          : 'Scroll unlocked — tap Lock cup to stir to draw with touch'
      );
    },
    { signal }
  );

  instance.stageEl.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      // On touch devices, keep vertical page scroll free until user locks the cup to stir
      if (e.pointerType === 'touch') {
        instance.root.dataset.hasTouch = 'true';
        if (!instance.isTouchLocked) {
          instance.pendingTouchHintId = e.pointerId;
          instance.pendingTouchX = e.clientX;
          instance.pendingTouchY = e.clientY;
          return;
        }
      }

      // Single active pointer only — prevent multi-touch velocity spikes
      if (instance.activePointerId !== null) return;

      instance.activePointerId = e.pointerId;
      instance.isDragging = true;
      instance.hasNotifiedFreehand = false;
      instance.pourQueue.length = 0;
      pushUndoSnapshot(instance);

      try {
        instance.stageEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore if pointer capture is unsupported
      }

      const pt = pointerToGrid(instance, e);
      instance.lastGridX = pt.x;
      instance.lastGridY = pt.y;

      if (instance.activeTool === 'etch') {
        instance.sim.splat(pt.x, pt.y, 1.5, 0, 0.56, 0, 0);
        playSwirlTone(1.4);
      } else {
        instance.sim.splat(pt.x, pt.y, 4.2, 0.24, 0, 0, 0);
        playSwirlTone(0.75);
      }

      if (instance.reducedMotionQuery.matches || instance.mode === 'reduced') {
        instance.sim.step(1 / 60);
        paintFrame(instance, true);
      } else {
        wakeAndSchedule(instance, true);
      }
    },
    { signal }
  );

  instance.stageEl.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      if (!instance.isDragging || e.pointerId !== instance.activePointerId) return;
      const pt = pointerToGrid(instance, e);
      const dx = pt.x - instance.lastGridX;
      const dy = pt.y - instance.lastGridY;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.25) return;

      if (instance.activeTool === 'etch') {
        const vx = clamp(dx * 3.5, -28, 28);
        const vy = clamp(dy * 3.5, -28, 28);
        instance.sim.etchSegment(
          instance.lastGridX,
          instance.lastGridY,
          pt.x,
          pt.y,
          1.45,
          0.44,
          vx,
          vy
        );
      } else {
        const vx = clamp(dx * 11, -90, 90);
        const vy = clamp(dy * 11, -90, 90);
        instance.sim.splatSegment(
          instance.lastGridX,
          instance.lastGridY,
          pt.x,
          pt.y,
          3.6,
          0.17,
          0,
          vx,
          vy
        );
      }

      if (!instance.hasNotifiedFreehand) {
        instance.hasNotifiedFreehand = true;
        setActivePresetUI(
          instance,
          null,
          instance.activeTool === 'etch'
            ? 'Toothpick etching — switch to Milk Pitcher to pour foam'
            : 'Freehand swirl — pick a preset to re-pour fresh crema'
        );
      }

      instance.lastGridX = pt.x;
      instance.lastGridY = pt.y;

      const speed = clamp(dist / 5, 0.3, 2.8);
      playSwirlTone(instance.activeTool === 'etch' ? clamp(speed * 1.4, 0.5, 3) : speed);

      if (instance.reducedMotionQuery.matches || instance.mode === 'reduced') {
        instance.sim.step(1 / 60);
        paintFrame(instance, true);
      } else {
        wakeAndSchedule(instance, true);
      }
    },
    { signal }
  );

  const endDrag = (e: PointerEvent) => {
    if (e.pointerId === instance.pendingTouchHintId) {
      instance.pendingTouchHintId = null;
      if (e.type === 'pointerup') {
        const moved = Math.hypot(
          e.clientX - instance.pendingTouchX,
          e.clientY - instance.pendingTouchY
        );
        if (moved < 10) {
          setStatusText(instance, 'Tap “Lock cup to stir” to swirl & etch without scrolling');
        }
      }
      return;
    }

    if (!instance.isDragging || e.pointerId !== instance.activePointerId) return;
    instance.activePointerId = null;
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
  instance.stageEl.addEventListener('lostpointercapture', endDrag, { signal });

  window.addEventListener('resize', () => syncRendererSize(instance), { signal });
  bindDprWatcher(instance);

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        stopLoop(instance);
      } else if (
        instance.isVisible &&
        (instance.mode === 'pixi' || !instance.isFluidSleeping || instance.pourQueue.length > 0)
      ) {
        wakeAndSchedule(instance, false);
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
      if (instance.isVisible) {
        wakeAndSchedule(instance, !instance.isFluidSleeping || instance.pourQueue.length > 0);
      }
    } else if (instance.initialized) {
      instance.mode = 'canvas2d';
      if (instance.isVisible && (!instance.isFluidSleeping || instance.pourQueue.length > 0)) {
        wakeAndSchedule(instance, true);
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
  const toolButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-latte-tool]')
  );
  const cocoaBtn = root.querySelector<HTMLButtonElement>('[data-latte-cocoa]');
  const undoBtn = root.querySelector<HTMLButtonElement>('[data-latte-undo]');
  const saveBtn = root.querySelector<HTMLButtonElement>('[data-latte-save]');
  const lockBtn = root.querySelector<HTMLButtonElement>('[data-latte-lock]');
  const abortController = new AbortController();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const instance: LatteToyInstance = {
    root,
    stageEl,
    canvas,
    statusEl,
    presetButtons,
    toolButtons,
    cocoaBtn,
    undoBtn,
    saveBtn,
    lockBtn,
    offscreen,
    offCtx,
    imageData,
    sim,
    pourQueue: [],
    history: [],
    activePreset: 'rosetta',
    activeTool: 'pitcher',
    isTouchLocked: false,
    activePointerId: null,
    pendingTouchHintId: null,
    pendingTouchX: 0,
    pendingTouchY: 0,
    abortController,
    intersectionObserver: null as unknown as IntersectionObserver,
    resizeObserver: null,
    dprMediaCleanup: null,
    reducedMotionQuery,
    pixi: null,
    ctx2d: null,
    mode: 'pending',
    displaySize: getDisplaySize(stageEl, canvas),
    dpr: getTargetDpr(),
    isVisible: false,
    isFluidSleeping: false,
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
      this.dprMediaCleanup?.();
      this.dprMediaCleanup = null;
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

  stageEl.dataset.latteTool = 'pitcher';
  stageEl.dataset.latteLocked = 'false';
  syncUndoButton(instance);

  // Queue initial Rosetta auto-pour so the cup greets the visitor immediately
  triggerPreset(instance, 'rosetta', { playSound: false, recordUndo: false });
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
            (instance.mode === 'pixi' || !instance.isFluidSleeping || instance.pourQueue.length > 0)
          ) {
            wakeAndSchedule(instance, false);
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
    const ro = new ResizeObserver(() => syncRendererSize(instance));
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
