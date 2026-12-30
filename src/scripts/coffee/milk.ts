/**
 * Milk on crema, seen from above, as a real surface flow. Pure arithmetic on
 * typed arrays: no page and no canvas, so it runs the same in a test.
 *
 * The flow is solved on a coarse grid and carries the picture on a fine one.
 * Milk falling in is a source that pushes what is there out of the way, and the
 * cut and the needle drag the surface directly. What the toothpick draws is a
 * layer of its own: it rides on the milk and is no part of it. Coordinates run 0..1 across the
 * cup with y downwards.
 */

/** Size of the picture: `paint` fills CUP_PX * CUP_PX * 4 bytes. */
export const CUP_PX = 384;

/** Cells across the flow grid. */
const N = 96;
const DT = 1 / 60;
const W = CUP_PX;
const AREA = W * W;
/** Picture pixels per flow cell. */
const PER = W / N;
/** The crema's swirl is smooth, so it is kept at quarter size. */
const Q = W / 4;
/**
 * The picture is watched in small tiles, so only what is changing is carried
 * and only what would look different is painted again.
 */
const TILE = 8;
const T = W / TILE;
/* A tile's state: a bit for each layer it holds, and one of these two. */
const MIXED = 8;
const SOLID = 16;
/**
 * How far the surface may move, in pixels, before a tile is painted again.
 * Bare crema is soft mottle, so it can go further unseen.
 */
const DRIFT = 0.4;
const DRIFT_BARE = 0.38;

/* The pour. Lengths are in cup widths and times in seconds. */
/** Surface the jug adds each second. */
const FLOW = 0.115;
/** Where fresh milk shows, and the spread of the push around it. */
const SPOUT = 0.028;
const SOURCE = 0.045;
/** Crema cleared round a new pour that lands on milk, to part the two. */
const MOAT = 0.084;
/**
 * How fast the falling milk carries the surface down the picture, and how
 * widely. A first pour sits and spreads. A wiggle, or a pour into milk that is
 * already there, is driven forward so the older milk curls round it.
 */
const PUSH = 0.15;
const DRIVE = 0.56;
const PUSH_REACH = 0.155;
/** A pour ending this soon after a wiggle turns, and how far round it to tidy. */
const FLICK = 0.2;
const FLICK_REACH = 0.075;
/** Share of the jug's own movement the surface picks up. */
const CARRY = 0.3;
/** How quickly the spout follows the hand, per step. Takes out shakes. */
const FOLLOW = 0.3;

/* The flow. */
/** Time for motion to fall to about a third once nothing drives it. */
const DRAG = 0.13;
const VISCOSITY = 0.12;
const SWEEPS = 9;
const OMEGA = 1.85;
/** Speed below which the cup counts as still. */
const STILL = 0.004;

/* The picture. */
const SHARPEN = 0.11;
const UNMIX = 0.12;
/** Half the width of the crema line between two pours, in pixels. */
const SEAM = 3;

/* The cut and the needle: width across, length along, and share carried. */
interface Tool {
  wide: number;
  long: number;
  grip: number;
  hair: number;
}
const CUT: Tool = { wide: 0.112, long: 0.069, grip: 0.7, hair: 0.0038 };
/** The hair thins as it goes, to this much at the least, so the stem tapers. */
const HAIR_END = 0.0031;
const HAIR_TAPER = 0.0016;
const ETCH: Tool = { wide: 0.03, long: 0.028, grip: 0.9, hair: 0 };
const TIP: Tool = { wide: 0.02, long: 0.024, grip: 0.95, hair: 0 };

const MILK = [252, 247, 238];
const GOLD = [218, 166, 98];
const LINE = [176, 112, 56];
/* The toothpick's crema: dark down its middle, warmer where it thins. */
const INK = [76, 35, 13];
const INK_EDGE = [178, 114, 54];
/** How hard a drawn line is pulled back together as it is carried. */
const INK_SHARPEN = 0.16;

export interface CupSnapshot {
  readonly fields: readonly Float32Array[];
  readonly hand: readonly number[];
  readonly ink: InkSnapshot;
}

/** Read-only live view of simulation fields for synchronous zero-copy packing. */
export interface CupSnapshotView {
  readonly fields: readonly (Float32Array | Uint8Array)[];
  readonly hand: readonly number[];
  readonly ink: InkSnapshot;
}

const CREMA_AROUND_OFFSETS: readonly (readonly [number, number])[] = [
  [-0.085, 0],
  [-0.064, -0.056],
  [0, -0.085],
  [0.064, -0.056],
  [0.085, 0],
  [-0.125, -0.015],
  [0.125, -0.015],
];

/** The drawing alone, kept as only the tiles that hold any of it. */
export interface InkSnapshot {
  readonly tiles: Int16Array;
  readonly values: Float32Array;
}

export interface CupSurface {
  readonly size: number;
  readonly coarse: number;
  readonly a: Float32Array;
  readonly b: Float32Array;
  readonly c: Float32Array;
  readonly ink: Float32Array;
  readonly ox: Float32Array;
  readonly oy: Float32Array;
  readonly blend: Float32Array;
  readonly veil: Float32Array;
  readonly fold: Float32Array;
  readonly wave: Float32Array;
  readonly cu: Float32Array;
  readonly cv: Float32Array;
  readonly version: number;
}

export interface Cup {
  /** Flow and distance above the surface, both normalized. These are hand settings, separate from undo. */
  setPitcher(flow: number, height: number): void;
  /** A new pour begins: it lands as the next layer. */
  press(x: number, y: number): void;
  /** The spout moves from its last spot to here over this time, pouring all the way. */
  pourTo(x: number, y: number, seconds: number): void;
  cutTo(x0: number, y0: number, x1: number, y1: number, seconds: number): void;
  etchTo(x0: number, y0: number, x1: number, y1: number): void;
  /** The toothpick's tip drags the surface along, finely. Touch is 0..1. */
  nudgeTo(x0: number, y0: number, x1: number, y1: number, touch: number): void;
  /**
   * The toothpick leaves dark crema along this stretch, going from one radius to
   * the other. It sticks only to foam.
   */
  inkTo(x0: number, y0: number, x1: number, y1: number, radius0: number, radius1: number, strength: number): void;
  inkSnapshot(): InkSnapshot;
  /** Put the drawing back as it was, leaving the milk alone. */
  inkRestore(s: InkSnapshot): void;
  /** Share of the cup that is drawn on. */
  inkShare(): number;
  /** Inject a smooth tangential swirl into the cup. */
  swirl(direction?: 1 | -1): void;
  /** Add a tiny smooth capillary dimple at (x, y). */
  dimple(x: number, y: number, strength?: number): void;
  /** Zero-copy view of the underlying simulation fields for GPU rendering. */
  surface(): CupSurface;
  /** Whether the surface is still on the move. */
  flowing(): boolean;
  /** The hand is off: run the flow on. False once it is still. */
  settle(seconds: number): boolean;
  snapshot(): CupSnapshot;
  /** Zero-copy view of live fields for synchronous packing (must not be retained across mutations). */
  snapshotView(): CupSnapshotView;
  restore(s: CupSnapshot): void;
  reset(): void;
  foamAt(x: number, y: number): number;
  /** Share of the cup that is milk. */
  coverage(): number;
  /** Without the drawing, it paints the milk as if nothing were drawn on it. */
  paint(out: Uint8ClampedArray, withInk?: boolean): void;
}

/** exp(-d) from a table, faded to nothing at FAR. */
const FAR = 3.6;
const FALL = Float32Array.from({ length: 514 }, (_, i) => Math.max(0, (Math.exp((-i / 512) * FAR) - Math.exp(-FAR)) / (1 - Math.exp(-FAR))));

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (lo: number, hi: number, v: number) => {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

/** The flow cell a coordinate falls in. */
const cellAt = (at: number) => clamp(Math.floor(at * N), 0, N - 1);

/* Things that never change, worked out once for every cup. */
interface Fixed {
  /** First and one past last picture pixel inside the wall, per row. */
  lo: Int16Array;
  hi: Int16Array;
  /** For each column, the coarse cell to its left and how far past it. */
  colAt: Uint8Array;
  colPart: Float32Array;
  /** Crema colour before the rim darkens it, and how close each pixel is to the rim. */
  crema: Uint8ClampedArray;
  rim: Float32Array;
  grain: Int8Array;
}
let fixed: Fixed | null = null;

/** Fast deterministic lattice hash in 0..1 without trigonometry. */
function hash01(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) * (1 / 4294967296);
}

function makeFixed(): Fixed {
  const values = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) {
    const off = y << 8;
    for (let x = 0; x < 256; x++) {
      values[off + x] = hash01(x - 128, y - 128);
    }
  }
  const lo = new Int16Array(W);
  const hi = new Int16Array(W);
  const crema = new Uint8ClampedArray(AREA * 3);
  const rim = new Float32Array(AREA);
  const grain = new Int8Array(AREA);
  const half = W / 2;
  const invHalf = 1 / half;
  const colAt = new Uint8Array(W);
  const colPart = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const g = clamp((x + 0.5) / 4 - 0.5, 0, W / 4 - 1.001);
    colAt[x] = g | 0;
    colPart[x] = g - (g | 0);
  }
  // Inline lattice lookup for positive-shifted coordinates (avoids Math.floor & closures).
  const noise = (x: number, y: number) => {
    const sx = x + 1024;
    const sy = y + 1024;
    const xi = sx | 0;
    const yi = sy | 0;
    const dx = sx - xi;
    const dy = sy - yi;
    const fx = dx * dx * (3 - 2 * dx);
    const fy = dy * dy * (3 - 2 * dy);
    const x0 = xi & 255;
    const x1 = (xi + 1) & 255;
    const y0 = (yi & 255) << 8;
    const y1 = ((yi + 1) & 255) << 8;
    const top = values[y0 + x0] + (values[y0 + x1] - values[y0 + x0]) * fx;
    const low = values[y1 + x0] + (values[y1 + x1] - values[y1 + x0]) * fx;
    return top + (low - top) * fy;
  };
  for (let y = 0; y < W; y++) {
    const dy = (y + 0.5 - half) * invHalf;
    const dy2 = dy * dy;
    const span = Math.sqrt(Math.max(0, 1 - dy2)) * half;
    const rowLo = Math.max(0, Math.ceil(half - span - 0.5));
    const rowHi = Math.min(W, Math.floor(half + span - 0.5) + 1);
    lo[y] = rowLo;
    hi[y] = rowHi;
    const xStart = Math.max(0, rowLo - 4);
    const xEnd = Math.min(W, rowHi + 4);
    for (let x = xStart; x < xEnd; x++) {
      const dx = (x + 0.5 - half) * invHalf;
      const i = y * W + x;
      const r = Math.sqrt(dx * dx + dy2);
      const invR = r > 1e-6 ? 1 / r : 0;
      const ca = dx * invR;
      const sa = dy * invR;
      // Warm toasted hazelnut/amber with tiger-striping and silky micro-grain.
      const stripe = (noise(dx * 3.5 + 4, dy * 3.5 + 4) - 0.5) * 1.4 + (noise(dx * 7.2 + dy * 2.1 + 19, dy * 7.2 - dx * 2.1 + 19) - 0.5) * 0.85;
      const mottle = (noise(dx * 14 + 3, dy * 14 + 7) - 0.5) * 1.6;
      // Long thin streaks: fine across the swirl, slow along it.
      const swirlAng = r * 2.6 + (noise(dx * 7, dy * 7) - 0.5) * 0.48;
      const cs = Math.cos(swirlAng);
      const sn = Math.sin(swirlAng);
      const tx = (ca * cs - sa * sn) * 3.8 + dx * 2.2 + (noise(dx * 5 + 12, dy * 5 + 3) - 0.5) * 1.8;
      const ty = (sa * cs + ca * sn) * 3.8 + r * 4.5 + dy * 2.2 + (noise(dx * 6 + 8, dy * 6) - 0.5) * 3.2;
      const tiger = noise(tx * 1.6, ty) * 0.7 + noise(tx * 4.1 + 31, ty * 2.1) * 0.3;
      let dark = 0;
      if (tiger > 0.55 && r > 0.08) {
        const dt = clamp((tiger - 0.55) * (1 / 0.21), 0, 1);
        const dr = clamp((r - 0.08) * (1 / 0.27), 0, 1);
        dark = dt * dt * (3 - 2 * dt) * dr * dr * (3 - 2 * dr);
      }
      let light = 0;
      if (tiger < 0.45) {
        const lt = clamp((0.45 - tiger) * (1 / 0.21), 0, 1);
        light = lt * lt * (3 - 2 * lt);
      }
      const speck = (hash01(x, y) - 0.5) * 3;
      const fleck = noise(dx * 58 + 10, dy * 58) - 0.5;
      grain[i] = speck * 0.7 + fleck * 3;
      const glint = -5 * dx - 7 * dy + fleck * 5 + speck;
      const o = i * 3;
      crema[o] = 184 + stripe * 13 + mottle * 6 - dark * 42 + light * 22 + glint;
      crema[o + 1] = 112 + stripe * 9 + mottle * 4 - dark * 32 + light * 18 + glint * 0.88;
      crema[o + 2] = 50 + stripe * 5 + mottle * 2 - dark * 18 + light * 14 + glint * 0.65;
      if (r > 0.58) {
        const t = (r - 0.58) / 0.42;
        rim[i] = t >= 1 ? 1 : t * Math.sqrt(t);
      }
    }
  }
  // Microbubbles collect at the wall in little groups. Bake a dark cavity
  // and a window reflection into the advected texture once per page.
  for (let k = 0; k < 174; k++) {
    const angle = hash01(k, 574) * 2 * Math.PI;
    const distance = half - 3 - 42 * hash01(k, 814) ** 3;
    for (let n = 0; n < 3; n++) {
      const cx = half + distance * Math.cos(angle) + (hash01(k, 40 + n) - 0.5) * 8;
      const cy = half + distance * Math.sin(angle) + (hash01(k, 90 + n) - 0.5) * 8;
      const radius = 0.65 + (n ? 0.58 : 1.5) * hash01(k, 65 + n) ** 2;
      for (let y = Math.max(0, Math.floor(cy - 3)); y <= Math.min(W - 1, cy + 3); y++) {
        for (let x = Math.max(lo[y], Math.floor(cx - 3)); x < Math.min(hi[y], cx + 3); x++) {
          const dx = (x - cx) / radius;
          const dy = (y - cy) / radius;
          const mask = clamp(1.35 - Math.hypot(dx, dy), 0, 1);
          if (!mask) continue;
          const glint = Math.max(0, 1 - (dx + 0.37) ** 2 - (dy + 0.42) ** 2);
          const change = mask * (152 * glint ** 4 - 47 + 28 * (dx + dy));
          const offset = (y * W + x) * 3;
          crema[offset] += change;
          crema[offset + 1] += change * 0.86;
          crema[offset + 2] += change * 0.72;
        }
      }
    }
  }
  return { lo, hi, colAt, colPart, crema, rim, grain };
}

export function createCup(): Cup {
  const { lo, hi, colAt, colPart, crema, rim, grain } = (fixed ??= makeFixed());
  const h = 1 / N;

  /* Flow: u on the upright faces between cells, v on the level ones. */
  const u = new Float32Array((N + 1) * N);
  const v = new Float32Array(N * (N + 1));
  const u0 = new Float32Array(u.length);
  const v0 = new Float32Array(v.length);
  const pressure = new Float32Array(N * N);
  const source = new Float32Array(N * N);
  // A plunging jet pulls crema down at the impact point and returns mixed
  // coffee further out. The dimple still follows the jet, not the return.
  const impactLoad = new Float32Array(N * N);
  const cu = new Float32Array(N * N);
  const cv = new Float32Array(N * N);
  const rowU = new Float32Array(N);
  const rowV = new Float32Array(N);
  const fluid = new Uint8Array(N * N);
  const vortTaper = new Float32Array(N * N);
  const omega = new Float32Array(N * N);
  const vortX = new Float32Array(N * N);
  const vortY = new Float32Array(N * N);
  const openU = new Uint8Array(u.length);
  const openV = new Uint8Array(v.length);
  let wet = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      // A ring of solid cells stays all round, so neighbours never wrap.
      const r = Math.hypot((i + 0.5) * h - 0.5, (j + 0.5) * h - 0.5);
      if (r < 0.5 - h * 0.6) {
        fluid[j * N + i] = 1;
        vortTaper[j * N + i] = smooth(0, 4 * h, 0.5 - h * 0.6 - r);
        wet++;
      }
    }
  }
  for (let j = 0; j < N; j++) {
    for (let i = 1; i < N; i++) openU[j * (N + 1) + i] = fluid[j * N + i] & fluid[j * N + i - 1];
  }
  for (let j = 1; j < N; j++) {
    for (let i = 0; i < N; i++) openV[j * N + i] = fluid[j * N + i] & fluid[(j - 1) * N + i];
  }
  // Listed one chequer colour and then the other, for the pressure sweeps.
  const cells = new Int32Array(wet);
  const faces = new Int32Array(wet);
  const share = new Float32Array(wet);
  const spread = new Float32Array(wet);
  let dark = 0;
  for (let colour = 0, k = 0; colour < 2; colour++) {
    if (colour === 1) dark = k;
    for (let q = 0; q < N * N; q++) {
      const i = q % N;
      const j = (q - i) / N;
      if (!fluid[q] || ((i + j) & 1) !== colour) continue;
      const f = j * (N + 1) + i;
      cells[k] = q;
      faces[k] = f;
      share[k++] = 1 / (openU[f] + openU[f + 1] + openV[q] + openV[q + N]);
    }
  }

  /* Picture: three layers of milk, and how far each bit of crema has moved. */
  const field = () => new Float32Array(AREA);
  let a = field();
  let b = field();
  let c = field();
  let a2 = field();
  let b2 = field();
  let c2 = field();
  let ox = new Float32Array(Q * Q);
  let oy = new Float32Array(Q * Q);
  let ox2 = new Float32Array(Q * Q);
  let oy2 = new Float32Array(Q * Q);
  // Two passive tracers share the crema backtrace. Blend tracks milk mixed
  // below the surface, and veil carries smooth leading-edge crema entrainment.
  let blend = new Float32Array(Q * Q);
  let blend2 = new Float32Array(Q * Q);
  let veil = new Float32Array(Q * Q);
  let veil2 = new Float32Array(Q * Q);
  let fold = new Float32Array(Q * Q);
  let fold2 = new Float32Array(Q * Q);
  // A critically-damped meniscus dimple rides over the transported pigments.
  // The 96×96 velocity grid and the lighting grid share one sample per cell.
  let wave = new Float32Array(N * N);
  let previous = new Float32Array(N * N);
  const reflection = new Float32Array(N * N);
  const lineBlend = new Float32Array(Q);
  const lineVeil = new Float32Array(Q);
  /*
   * The state of each tile, for each of the two pictures: 0 is bare, SOLID is
   * one layer all over, and anything else is MIXED.
   */
  let has = new Uint8Array(T * T);
  let has2 = new Uint8Array(T * T);
  /** The layers in each tile and its neighbours. */
  const want = new Uint8Array(T * T);
  const about = new Uint8Array(T * T);
  /** Whether a tile and its neighbours are all alike, so none of it can change. */
  const calm = new Uint8Array(T * T);
  /** Whether a tile lies wholly inside the wall. */
  const inside = new Uint8Array(T * T);
  for (let ty = 0; ty < T; ty++) {
    for (let tx = 0; tx < T; tx++) {
      let all = 1;
      for (let y = ty * TILE; y < (ty + 1) * TILE; y++) {
        if (lo[y] > tx * TILE || hi[y] < (tx + 1) * TILE) all = 0;
      }
      inside[ty * T + tx] = all;
    }
  }
  let bits = 0;
  /** The least milk carried into any pixel of the tile row in hand. */
  let low = 1;
  const mode = new Uint8Array(T);
  const bitsOf = new Uint8Array(T);
  const lowOf = new Float32Array(T);
  /* What has happened to each tile since it was last painted. */
  const fresh = new Uint8Array(T * T);
  const stale = new Uint8Array(T * T);
  const drift = new Float32Array(T * T);
  const lined = new Uint8Array(T * T);
  /** The buffer painted last. Painting it again touches only stale tiles. */
  let painted: Uint8ClampedArray | null = null;
  let pixels: Uint32Array = new Uint32Array(0);
  const lineX = new Float32Array(Q);
  const lineY = new Float32Array(Q);
  const lineLean = new Float32Array(Q);

  /* The drawing, and which tiles hold any. Nothing is done while none do. */
  const ink = field();
  const ink2 = field();
  const inkHas = new Uint8Array(T * T);
  const inkNear = new Uint8Array(T * T);
  const inkMoved = new Int32Array(AREA);
  let inkTiles = 0;
  let showInk = true;
  let version = 0;

  /* Scratch for the crema lines (at half size) and the lighting. */
  const H = W / 2;
  const seam = new Float32Array(H * H);
  const raw = new Float32Array(H * H);
  const bulk = new Float32Array(Q * Q);
  const foam = new Float32Array(Q * Q);
  const shown = new Float32Array(Q * Q);
  const soft = new Float32Array(Q * Q);
  const slope = new Float32Array(Q * Q);

  /* The hand: where the spout is, the layer pouring, and the wiggle so far. */
  let sx = 0.5;
  let sy = 0.5;
  let tx = 0.5;
  let ty = 0.5;
  /** Where the spout was a step before. */
  let wasX = 0.5;
  let wasY = 0.5;
  let layer = 2;
  let way = 0;
  let turnAt = 0.5;
  let farthest = 0.5;
  let owed = 0;
  /** When in this pour the wiggle last turned, or nought once that has settled. */
  let turned = 0;
  let turnSpan = 0;
  let turnY = 0.5;
  let lastLayerY = 0.5;
  /** How long this pour has run. */
  let age = 0;
  /** Whether this pour is being driven into older milk. */
  let drive = false;
  /** The fastest the flow is moving. Nothing to do while it is zero. */
  let speed = 0;
  /** How far the stroke in hand has gone since it crossed milk, and where it ended. */
  let inked = -1;
  let endX = -1;
  let endY = -1;

  let rate = 1;
  let plunge = 0;
  let stream = SPOUT;
  let spreadRate = 1;
  function setPitcher(flow: number, height: number) {
    rate = clamp(Number.isFinite(flow) ? flow : 0.6, 0.1, 1) / 0.6;
    plunge = smooth(0.1, 0.88, Number.isFinite(height) ? height : 0.1);
    // A falling jet gets thinner and entrains the foam. Only part of its
    // volume spreads along the top, while the rest lightens the coffee.
    stream = SPOUT * Math.sqrt(rate) * (1 - plunge);
    spreadRate = rate * (1 - 0.82 * plunge);
  }

  function reset() {
    u.fill(0);
    v.fill(0);
    pressure.fill(0);
    cu.fill(0);
    cv.fill(0);
    a.fill(0);
    b.fill(0);
    c.fill(0);
    a2.fill(0);
    b2.fill(0);
    c2.fill(0);
    ox.fill(0);
    oy.fill(0);
    ox2.fill(0);
    oy2.fill(0);
    wave.fill(0);
    previous.fill(0);
    reflection.fill(0);
    blend.fill(0);
    blend2.fill(0);
    veil.fill(0);
    veil2.fill(0);
    fold.fill(0);
    fold2.fill(0);
    has.fill(0);
    has2.fill(0);
    ink.fill(0);
    inkHas.fill(0);
    inkTiles = 0;
    painted = null;
    sx = sy = tx = ty = wasX = wasY = turnAt = farthest = turnY = 0.5;
    lastLayerY = sy;
    layer = 2;
    age = turned = turnSpan = way = owed = speed = 0;
    drive = false;
    inked = -1;
    endX = endY = -1;
    version++;
  }
  reset();

  /** The flow carries itself, keeps subtle curl via vorticity confinement, then thins out. */
  function advectFlow() {
    u0.set(u);
    v0.set(v);
    if (speed > 0) {
      // Gentle vorticity confinement tapered to zero near the cup wall.
      const VORT_EPS = 0.26;
      const vortScale = VORT_EPS * 0.1;
      for (let j = 1; j < N - 1; j++) {
        const row = j * N;
        const fRow = j * (N + 1);
        for (let i = 1; i < N - 1; i++) {
          const q = row + i;
          if (!fluid[q]) {
            omega[q] = 0;
            continue;
          }
          const f = fRow + i;
          const ucUp = (u0[f - N - 1] + u0[f - N]) * 0.5;
          const ucDn = (u0[f + N + 1] + u0[f + N + 2]) * 0.5;
          const vcLt = (v0[q - 1] + v0[q + N - 1]) * 0.5;
          const vcRt = (v0[q + 1] + v0[q + N + 1]) * 0.5;
          omega[q] = ((vcRt - vcLt) - (ucDn - ucUp)) * 0.5;
        }
      }
      for (let j = 1; j < N - 1; j++) {
        const row = j * N;
        for (let i = 1; i < N - 1; i++) {
          const q = row + i;
          const taper = vortTaper[q];
          if (taper <= 0) {
            vortX[q] = 0;
            vortY[q] = 0;
            continue;
          }
          const gx = Math.abs(omega[q + 1]) - Math.abs(omega[q - 1]);
          const gy = Math.abs(omega[q + N]) - Math.abs(omega[q - N]);
          const len = Math.sqrt(gx * gx + gy * gy);
          if (len <= 1e-6) {
            vortX[q] = 0;
            vortY[q] = 0;
            continue;
          }
          const w = (omega[q] * taper * vortScale) / len;
          vortX[q] = gy * w;
          vortY[q] = -gx * w;
        }
      }
    } else {
      vortX.fill(0);
      vortY.fill(0);
    }
    const s = DT / h;
    const keep = Math.exp(-DT / DRAG);
    const maxU = N - 0.001;
    const maxV = N - 1.001;
    for (let j = 0; j < N; j++) {
      const fRow = j * (N + 1);
      const kRow = j * N;
      const upOff = j > 0 ? -N - 1 : 0;
      const dnOff = j < N - 1 ? N + 1 : 0;
      for (let i = 1; i < N; i++) {
        const f = fRow + i;
        if (!openU[f]) continue;
        const k = kRow + i;
        const across = (v0[k] + v0[k - 1] + v0[k + N] + v0[k + N - 1]) * 0.25;
        let sx = i - u0[f] * s;
        let sy = j - across * s;
        sx = sx < 0 ? 0 : sx > maxU ? maxU : sx;
        sy = sy < 0 ? 0 : sy > maxV ? maxV : sy;
        const si = sx | 0;
        const sj = sy | 0;
        const sp = sx - si;
        const sk = sj * (N + 1) + si;
        const top = u0[sk] + (u0[sk + 1] - u0[sk]) * sp;
        let next = top + (u0[sk + N + 1] + (u0[sk + N + 2] - u0[sk + N + 1]) * sp - top) * (sy - sj);
        next += VISCOSITY * (u0[f - 1] + u0[f + 1] + u0[f + upOff] + u0[f + dnOff] - 4 * u0[f]);
        next += (vortX[k - 1] + vortX[k]) * 0.5;
        u[f] = next * keep;
      }
    }
    for (let j = 1; j < N; j++) {
      const fRow = j * N;
      const kRow = j * (N + 1);
      for (let i = 0; i < N; i++) {
        const f = fRow + i;
        if (!openV[f]) continue;
        const k = kRow + i;
        const across = (u0[k] + u0[k + 1] + u0[k - N - 1] + u0[k - N]) * 0.25;
        let sx = i - across * s;
        let sy = j - v0[f] * s;
        sx = sx < 0 ? 0 : sx > maxV ? maxV : sx;
        sy = sy < 0 ? 0 : sy > maxU ? maxU : sy;
        const si = sx | 0;
        const sj = sy | 0;
        const sp = sx - si;
        const sk = sj * N + si;
        const top = v0[sk] + (v0[sk + 1] - v0[sk]) * sp;
        let next = top + (v0[sk + N] + (v0[sk + N + 1] - v0[sk + N]) * sp - top) * (sy - sj);
        next += VISCOSITY * ((i > 0 ? v0[f - 1] : v0[f]) + (i < N - 1 ? v0[f + 1] : v0[f]) + v0[f - N] + v0[f + N] - 4 * v0[f]);
        next += (vortY[f - N] + vortY[f]) * 0.5;
        v[f] = next * keep;
      }
    }
  }

  /** Make the flow spread exactly as much as the source asks, and no more. */
  function project() {
    // What each cell has to lose or gain, which no sweep changes.
    for (let k = 0; k < wet; k++) {
      const q = cells[k];
      const f = faces[k];
      spread[k] = u[f + 1] - u[f] + v[q + N] - v[q] - source[q] * h;
    }
    for (let sweep = 0; sweep < SWEEPS * 2; sweep++) {
      const end = sweep & 1 ? wet : dark;
      for (let k = sweep & 1 ? dark : 0; k < end; k++) {
        const q = cells[k];
        // Solid cells stay at zero, so all four can be summed.
        const sum = pressure[q - 1] + pressure[q + 1] + pressure[q - N] + pressure[q + N];
        pressure[q] += OMEGA * ((sum - spread[k]) * share[k] - pressure[q]);
      }
    }
    // The pressure found is for this step's flow; take its slope away.
    for (let j = 0; j < N; j++) {
      for (let i = 1; i < N; i++) {
        const f = j * (N + 1) + i;
        if (openU[f]) u[f] -= pressure[j * N + i] - pressure[j * N + i - 1];
      }
    }
    for (let j = 1; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const f = j * N + i;
        if (openV[f]) v[f] -= pressure[f] - pressure[f - N];
      }
    }
    speed = 0;
    for (let k = 0; k < wet; k++) {
      const q = cells[k];
      const f = faces[k];
      cu[q] = (u[f] + u[f + 1]) * 0.5;
      cv[q] = (v[q] + v[q + N]) * 0.5;
      const s = Math.abs(cu[q]) + Math.abs(cv[q]);
      if (s > speed) speed = s;
    }
  }

  /** Squared distance from a point to the stretch the spout covered. */
  function near(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = dx * dx + dy * dy;
    const t = len > 0 ? clamp(((px - x0) * dx + (py - y0) * dy) / len, 0, 1) : 0;
    const ex = px - x0 - dx * t;
    const ey = py - y0 - dy * t;
    return ex * ex + ey * ey;
  }

  /** Milk lands along the spout's path: a source, a push and the jug's own drift. */
  function fall(x0: number, y0: number, x1: number, y1: number) {
    source.fill(0);
    let total = 0;
    const r2 = SOURCE * SOURCE;
    for (let j = cellAt(Math.min(y0, y1) - SOURCE); j <= cellAt(Math.max(y0, y1) + SOURCE); j++) {
      for (let i = cellAt(Math.min(x0, x1) - SOURCE); i <= cellAt(Math.max(x0, x1) + SOURCE); i++) {
        const q = j * N + i;
        if (!fluid[q]) continue;
        const d2 = near((i + 0.5) * h, (j + 0.5) * h, x0, y0, x1, y1);
        if (d2 >= r2) continue;
        const w = (1 - d2 / r2) ** 2;
        source[q] = w;
        total += w;
      }
    }
    if (total > 0) {
      const each = FLOW * spreadRate / (h * h);
      for (let k = 0; k < wet; k++) {
        const q = cells[k];
        source[q] = (source[q] / total) * each - each / wet;
      }
    }

    impactLoad.set(source);
    if (plunge > 0 && total > 0) {
      // A zero-net-volume exchange. Normalize the return independently so
      // hitting the cup wall cannot inject extra volume into the simulation.
      const reach = SOURCE * (1.55 + 0.9 * plunge);
      const inv = 1 / (reach * reach);
      const left = cellAt(Math.min(x0, x1) - reach);
      const right = cellAt(Math.max(x0, x1) + reach);
      const top = cellAt(Math.min(y0, y1) - reach);
      const bottom = cellAt(Math.max(y0, y1) + reach);
      let returned = 0;
      for (let j = top; j <= bottom; j++) {
        for (let i = left; i <= right; i++) {
          if (!fluid[j * N + i]) continue;
          const t = near((i + 0.5) * h, (j + 0.5) * h, x0, y0, x1, y1) * inv;
          if (t < 1) returned += t * (1 - t) ** 2;
        }
      }
      if (returned > 0) {
        const exchange = FLOW * rate * plunge * plunge * 0.31 / (h * h);
        for (let j = top; j <= bottom; j++) {
          for (let i = left; i <= right; i++) {
            const q = j * N + i;
            if (!fluid[q]) continue;
            const d2 = near((i + 0.5) * h, (j + 0.5) * h, x0, y0, x1, y1);
            const t = d2 * inv;
            if (t >= 1) continue;
            const down = d2 < r2 ? (1 - d2 / r2) ** 2 / total : 0;
            source[q] += exchange * (t * (1 - t) ** 2 / returned - down);
          }
        }
      }
    }

    const drift = CARRY * Math.sqrt(rate);
    const push = drive || way !== 0 ? DRIVE : PUSH * clamp(2 - age / 1.5, 0, 1);
    const wantX = ((x1 - x0) / (DT * 2)) * drift;
    const wantY = ((y1 - y0) / (DT * 2)) * drift + plunge * 0.27 + Math.sqrt(spreadRate) * push;
    const reach = PUSH_REACH * PUSH_REACH;
    for (let j = cellAt(y1 - PUSH_REACH); j <= cellAt(y1 + PUSH_REACH); j++) {
      for (let i = cellAt(x1 - PUSH_REACH); i <= cellAt(x1 + PUSH_REACH) + 1; i++) {
        const f = j * (N + 1) + i;
        const du = (i * h - x1) ** 2 + ((j + 0.5) * h - y1) ** 2;
        if (i < N && du < reach && openU[f]) u[f] += (wantX - u[f]) * (1 - du / reach) ** 2 * 0.25;
        const q = j * N + i;
        const dv = ((i + 0.5) * h - x1) ** 2 + (j * h - y1) ** 2;
        if (i < N && dv < reach && openV[q]) v[q] += (wantY - v[q]) * (1 - dv / reach) ** 2 * 0.25;
      }
    }
  }

  /** Fresh milk under the spout, all of one layer. Layer -1 is bare crema. */
  function lay(x0: number, y0: number, x1: number, y1: number, radius: number, strength: number, into = layer) {
    const ax = x0 * W - 0.5;
    const ay = y0 * W - 0.5;
    const bx = x1 * W - 0.5;
    const by = y1 * W - 0.5;
    const r = radius * W;
    const top = Math.max(0, Math.floor(Math.min(ay, by) - r - 1));
    const bottom = Math.min(W - 1, Math.ceil(Math.max(ay, by) + r + 1));
    const left = Math.floor(Math.min(ax, bx) - r - 1);
    const right = Math.ceil(Math.max(ax, bx) + r + 1);
    for (let y = top; y <= bottom; y++) {
      for (let x = Math.max(left, lo[y]); x <= right && x < hi[y]; x++) {
        const d = Math.sqrt(near(x, y, ax, ay, bx, by));
        const t = clamp((r - d) / 1.6 + 0.5, 0, 1) * strength;
        if (t <= 0) continue;
        const i = y * W + x;
        a[i] += ((into === 0 ? 1 : 0) - a[i]) * t;
        b[i] += ((into === 1 ? 1 : 0) - b[i]) * t;
        c[i] += ((into === 2 ? 1 : 0) - c[i]) * t;
        const tile = ((y / TILE) | 0) * T + ((x / TILE) | 0);
        // Fresh milk covers what was drawn.
        if (inkHas[tile]) ink[i] *= 1 - t;
        has[tile] = (has[tile] & 7) | (into >= 0 ? 1 << into : 0) | MIXED;
        fresh[tile] = stale[tile] = 1;
      }
    }
  }

  /**
   * Write pixel i of the spare picture from the point (x, y) of the current
   * one, keeping the edges of the milk crisp as it goes. The arrays are handed
   * in, which a phone runs far faster than reaching out for them.
   */
  function carry(
    a: Float32Array, b: Float32Array, c: Float32Array,
    a2: Float32Array, b2: Float32Array, c2: Float32Array,
    i: number, x: number, y: number,
  ) {
    x = x < 0 ? 0 : x > W - 1.001 ? W - 1.001 : x;
    y = y < 0 ? 0 : y > W - 1.001 ? W - 1.001 : y;
    const px = x | 0;
    const py = y | 0;
    const p = x - px;
    const q = y - py;
    const k = (py * W + px) | 0;
    const w11 = p * q;
    const w10 = p - w11;
    const w01 = q - w11;
    const w00 = 1 - p - w01;
    let fa = a[k] * w00 + a[k + 1] * w10 + a[k + W] * w01 + a[k + W + 1] * w11;
    let fb = b[k] * w00 + b[k + 1] * w10 + b[k + W] * w01 + b[k + W + 1] * w11;
    let fc = c[k] * w00 + c[k + 1] * w10 + c[k + W] * w01 + c[k + W + 1] * w11;
    let m = fa + fb + fc;
    if (m < 0.004) {
      fa = fb = fc = m = 0;
    } else if (m < 0.999 || (fa < m && fb < m && fc < m)) {
      const crisp = m < 0.999 ? m + SHARPEN * m * (1 - m) * (m - 0.5) : 1;
      // Where two pours meet, each pixel leans to whichever has more of it.
      const squares = fa * fa + fb * fb + fc * fc;
      const own = ((1 - UNMIX) * crisp) / m;
      const lean = (UNMIX * crisp) / squares;
      fa = fa * own + fa * fa * lean;
      fb = fb * own + fb * fb * lean;
      fc = fc * own + fc * fc * lean;
      m = crisp;
    }
    a2[i] = fa;
    b2[i] = fb;
    c2[i] = fc;
    if (fa > 0) bits |= 1;
    if (fb > 0) bits |= 2;
    if (fc > 0) bits |= 4;
    if (m < low) low = m;
  }

  /** A run of one picture row, carried along the flow in rowU and rowV. */
  function carryRun(y: number, start: number, end: number) {
    const fromA = a;
    const fromB = b;
    const fromC = c;
    const toA = a2;
    const toB = b2;
    const toC = c2;
    const us = rowU;
    const vs = rowV;
    const maxW = W - 1.001;
    const rowOff = y * W;
    let bMask = bits;
    let least = low;
    for (let x = start; x < end; x++) {
      const n = colAt[x];
      const p = colPart[x];
      let sx = x - (us[n] + (us[n + 1] - us[n]) * p);
      let sy = y - (vs[n] + (vs[n + 1] - vs[n]) * p);
      sx = sx < 0 ? 0 : sx > maxW ? maxW : sx;
      sy = sy < 0 ? 0 : sy > maxW ? maxW : sy;
      const px = sx | 0;
      const py = sy | 0;
      const fx = sx - px;
      const fy = sy - py;
      const k = (py * W + px) | 0;
      const w11 = fx * fy;
      const w10 = fx - w11;
      const w01 = fy - w11;
      const w00 = 1 - fx - w01;
      let fa = fromA[k] * w00 + fromA[k + 1] * w10 + fromA[k + W] * w01 + fromA[k + W + 1] * w11;
      let fb = fromB[k] * w00 + fromB[k + 1] * w10 + fromB[k + W] * w01 + fromB[k + W + 1] * w11;
      let fc = fromC[k] * w00 + fromC[k + 1] * w10 + fromC[k + W] * w01 + fromC[k + W + 1] * w11;
      let m = fa + fb + fc;
      if (m < 0.004) {
        fa = fb = fc = m = 0;
      } else if (m < 0.999 || (fa < m && fb < m && fc < m)) {
        const crisp = m < 0.999 ? m + SHARPEN * m * (1 - m) * (m - 0.5) : 1;
        const squares = fa * fa + fb * fb + fc * fc;
        const own = ((1 - UNMIX) * crisp) / m;
        const lean = (UNMIX * crisp) / squares;
        fa = fa * own + fa * fa * lean;
        fb = fb * own + fb * fb * lean;
        fc = fc * own + fc * fc * lean;
        m = crisp;
      }
      const dst = rowOff + x;
      toA[dst] = fa;
      toB[dst] = fb;
      toC[dst] = fc;
      if (fa > 0) bMask |= 1;
      if (fb > 0) bMask |= 2;
      if (fc > 0) bMask |= 4;
      if (m < least) least = m;
    }
    bits = bMask;
    low = least;
  }

  /** The same for a place with only one layer about: a third of the work. */
  function carryOne(from: Float32Array, to: Float32Array, y: number, start: number, end: number) {
    const us = rowU;
    const vs = rowV;
    const maxW = W - 1.001;
    const rowOff = y * W;
    let least = low;
    let any = 0;
    for (let x = start; x < end; x++) {
      const n = colAt[x];
      let p = colPart[x];
      let sx = x - (us[n] + (us[n + 1] - us[n]) * p);
      let sy = y - (vs[n] + (vs[n + 1] - vs[n]) * p);
      sx = sx < 0 ? 0 : sx > maxW ? maxW : sx;
      sy = sy < 0 ? 0 : sy > maxW ? maxW : sy;
      const px = sx | 0;
      const py = sy | 0;
      p = sx - px;
      const k = (py * W + px) | 0;
      const top = from[k] + (from[k + 1] - from[k]) * p;
      let f = top + (from[k + W] + (from[k + W + 1] - from[k + W]) * p - top) * (sy - py);
      if (f < 0.004) f = 0;
      else {
        any = 1;
        if (f < 0.999) f += SHARPEN * f * (1 - f) * (f - 0.5);
      }
      to[rowOff + x] = f;
      if (f < least) least = f;
    }
    low = least;
    bits |= any;
  }

  /** How far the crema at quarter-size cell i has moved, taken from (x, y) there. */
  function traceCrema(i: number, x: number, y: number, dx: number, dy: number) {
    x = x < 0 ? 0 : x > Q - 1.001 ? Q - 1.001 : x;
    y = y < 0 ? 0 : y > Q - 1.001 ? Q - 1.001 : y;
    const px = x | 0;
    const py = y | 0;
    const p = x - px;
    const q = y - py;
    const k = py * Q + px;
    const w11 = p * q;
    const w10 = p - w11;
    const w01 = q - w11;
    const w00 = 1 - p - w01;
    blend2[i] = blend[k] * w00 + blend[k + 1] * w10 + blend[k + Q] * w01 + blend[k + Q + 1] * w11;
    veil2[i] = veil[k] * w00 + veil[k + 1] * w10 + veil[k + Q] * w01 + veil[k + Q + 1] * w11;
    fold2[i] = fold[k] * w00 + fold[k + 1] * w10 + fold[k + Q] * w01 + fold[k + Q + 1] * w11;
    ox2[i] = ox[k] * w00 + ox[k + 1] * w10 + ox[k + Q] * w01 + ox[k + Q + 1] * w11 + dx;
    oy2[i] = oy[k] * w00 + oy[k + 1] * w10 + oy[k + Q] * w01 + oy[k + Q + 1] * w11 + dy;
  }

  /** The flow across one picture row, at pixel height y, for coarse columns [from..to]. */
  function rowsRange(y: number, from: number, to: number) {
    const gy = clamp((y + 0.5) / PER - 0.5, 0, N - 1.001);
    const j = gy | 0;
    const q = gy - j;
    const s = DT * W;
    for (let i = from; i <= to; i++) {
      const k = j * N + i;
      rowU[i] = (cu[k] + (cu[k + N] - cu[k]) * q) * s;
      rowV[i] = (cv[k] + (cv[k + N] - cv[k]) * q) * s;
    }
  }

  function rows(y: number) {
    rowsRange(y, 0, N - 1);
  }

  function advectCrema() {
    const s = DT * W;
    const maxN = N - 1.001;
    const maxQ = Q - 1.001;
    for (let y = 0; y < Q; y++) {
      const j = Math.min(N - 1, y);
      const at = y * 4;
      // One cell past the wall each side, so nothing is read half carried.
      const left = Math.max(0, (Math.min(lo[at], lo[at + 3]) >> 2) - 1);
      const right = Math.min(Q, (Math.max(hi[at], hi[at + 3]) >> 2) + 2);
      const rowQ = y * Q;
      const rowN = j * N;
      for (let x = left; x < right; x++) {
        const k0 = rowN + x;
        const dx0 = cu[k0] * s;
        const dy0 = cv[k0] * s;
        // RK2 midpoint backtrace keeps circular swirls coherent without spiral drift.
        let mx = x - 0.125 * dx0;
        let my = y - 0.125 * dy0;
        mx = mx < 0 ? 0 : mx > maxN ? maxN : mx;
        my = my < 0 ? 0 : my > maxN ? maxN : my;
        const mi = mx | 0;
        const mj = my | 0;
        const mp = mx - mi;
        const mq = my - mj;
        const mk = mj * N + mi;
        const mw11 = mp * mq;
        const mw10 = mp - mw11;
        const mw01 = mq - mw11;
        const mw00 = 1 - mp - mw01;
        const dx = (cu[mk] * mw00 + cu[mk + 1] * mw10 + cu[mk + N] * mw01 + cu[mk + N + 1] * mw11) * s;
        const dy = (cv[mk] * mw00 + cv[mk + 1] * mw10 + cv[mk + N] * mw01 + cv[mk + N + 1] * mw11) * s;
        let sx = x - dx * 0.25;
        let sy = y - dy * 0.25;
        sx = sx < 0 ? 0 : sx > maxQ ? maxQ : sx;
        sy = sy < 0 ? 0 : sy > maxQ ? maxQ : sy;
        const px = sx | 0;
        const py = sy | 0;
        const p = sx - px;
        const q = sy - py;
        const k = py * Q + px;
        const w11 = p * q;
        const w10 = p - w11;
        const w01 = q - w11;
        const w00 = 1 - p - w01;
        const dst = rowQ + x;
        blend2[dst] = blend[k] * w00 + blend[k + 1] * w10 + blend[k + Q] * w01 + blend[k + Q + 1] * w11;
        veil2[dst] = veil[k] * w00 + veil[k + 1] * w10 + veil[k + Q] * w01 + veil[k + Q + 1] * w11;
        let nextFold = fold[k] * w00 + fold[k + 1] * w10 + fold[k + Q] * w01 + fold[k + Q + 1] * w11;
        if (Math.abs(dx) + Math.abs(dy) > 0.25) {
          const avg =
            (fold[py * Q + Math.max(0, px - 1)] +
              fold[py * Q + Math.min(Q - 1, px + 1)] +
              fold[Math.max(0, py - 1) * Q + px] +
              fold[Math.min(Q - 1, py + 1) * Q + px]) *
            0.25;
          nextFold += (avg - nextFold) * 0.025;
        }
        fold2[dst] = nextFold;
        ox2[dst] = ox[k] * w00 + ox[k + 1] * w10 + ox[k + Q] * w01 + ox[k + Q + 1] * w11 - dx;
        oy2[dst] = oy[k] * w00 + oy[k + 1] * w10 + oy[k + Q] * w01 + oy[k + Q + 1] * w11 - dy;
      }
    }
    let t = ox; ox = ox2; ox2 = t;
    t = oy; oy = oy2; oy2 = t;
    t = veil; veil = veil2; veil2 = t;
    t = blend; blend = blend2; blend2 = t;
    t = fold; fold = fold2; fold2 = t;
  }

  /** Which layers are in and around each tile in a box, and which tiles cannot change. */
  function markBox(tx0: number, ty0: number, tx1: number, ty1: number) {
    for (let ty = ty0; ty <= ty1; ty++) {
      const j0 = Math.max(0, ty - 1);
      const j1 = Math.min(T - 1, ty + 1);
      for (let tx = tx0; tx <= tx1; tx++) {
        const own = has[ty * T + tx];
        let found = 0;
        let alike = 1;
        const i0 = Math.max(0, tx - 1);
        const i1 = Math.min(T - 1, tx + 1);
        for (let j = j0; j <= j1; j++) {
          const row = j * T;
          for (let i = i0; i <= i1; i++) {
            const state = has[row + i];
            found |= state & 7;
            if (state !== own) alike = 0;
          }
        }
        want[ty * T + tx] = found;
        calm[ty * T + tx] = alike && !(own & MIXED) ? 1 : 0;
      }
    }
  }

  function mark() {
    markBox(0, 0, T - 1, T - 1);
  }

  /** The layers within two tiles of each in a box, from those within one. */
  function spreadOnceBox(tx0: number, ty0: number, tx1: number, ty1: number) {
    for (let ty = ty0; ty <= ty1; ty++) {
      const j0 = Math.max(0, ty - 1);
      const j1 = Math.min(T - 1, ty + 1);
      for (let tx = tx0; tx <= tx1; tx++) {
        let found = 0;
        const i0 = Math.max(0, tx - 1);
        const i1 = Math.min(T - 1, tx + 1);
        for (let j = j0; j <= j1; j++) {
          const row = j * T;
          for (let i = i0; i <= i1; i++) found |= want[row + i];
        }
        about[ty * T + tx] = found;
      }
    }
  }

  /** Every pixel of a tile in the spare picture, set to one layer or to none. */
  function flood(tx: number, ty: number, state: number) {
    for (let y = ty * TILE; y < (ty + 1) * TILE; y++) {
      const from = Math.max(lo[y], tx * TILE);
      const to = Math.min(hi[y], (tx + 1) * TILE);
      if (from >= to) continue;
      a2.fill(state & 1 ? 1 : 0, y * W + from, y * W + to);
      b2.fill(state & 2 ? 1 : 0, y * W + from, y * W + to);
      c2.fill(state & 4 ? 1 : 0, y * W + from, y * W + to);
    }
  }

  function advectPicture() {
    mark();
    // A very fast flow could cross a whole tile, so nothing is taken as read.
    const slow = speed * DT * W < TILE - 1;
    for (let ty = 0; ty < T; ty++) {
      const first = ty * T;
      let txMin = T;
      let txMax = -1;
      for (let tx = 0; tx < T; tx++) {
        const k = first + tx;
        mode[tx] = 0;
        if (slow && calm[k]) {
          if (has2[k] !== has[k]) {
            flood(tx, ty, has[k]);
            has2[k] = has[k];
            fresh[k] = stale[k] = 1;
          }
          continue;
        }
        const near = want[k] | (has2[k] & 7);
        // Which single layer to carry, or 4 for all three.
        mode[tx] = near === 1 ? 1 : near === 2 ? 2 : near === 4 ? 3 : 4;
        bitsOf[tx] = 0;
        lowOf[tx] = 1;
        fresh[k] = 1;
        if (tx < txMin) txMin = tx;
        if (tx > txMax) txMax = tx;
      }
      if (txMax < txMin) continue;
      const colFrom = Math.max(0, colAt[txMin * TILE]);
      const colTo = Math.min(N - 1, colAt[(txMax + 1) * TILE - 1] + 1);
      for (let y = ty * TILE; y < (ty + 1) * TILE; y++) {
        rowsRange(y, colFrom, colTo);
        for (let tx = txMin; tx <= txMax; tx++) {
          const how = mode[tx];
          if (!how) continue;
          bits = 0;
          low = lowOf[tx];
          const start = Math.max(lo[y], tx * TILE);
          const end = Math.min(hi[y], (tx + 1) * TILE);
          if (how === 1) carryOne(a, a2, y, start, end);
          else if (how === 2) carryOne(b, b2, y, start, end);
          else if (how === 3) carryOne(c, c2, y, start, end);
          else carryRun(y, start, end);
          lowOf[tx] = low;
          if (bits) bitsOf[tx] |= how < 4 ? 1 << (how - 1) : bits;
        }
      }
      for (let tx = 0; tx < T; tx++) {
        if (!mode[tx]) continue;
        const k = first + tx;
        const held = bitsOf[tx];
        const full = inside[k] && lowOf[tx] > 0.999 && (held & (held - 1)) === 0;
        has2[k] = held ? held | (full ? SOLID : MIXED) : 0;
      }
    }
    let t = a; a = a2; a2 = t;
    t = b; b = b2; b2 = t;
    t = c; c = c2; c2 = t;
    const flags = has; has = has2; has2 = flags;
    advectCrema();
    wander();
  }

  /** Note how far the surface has moved under each tile that can show it. */
  function wander() {
    const s = DT * W;
    const cellsPer = TILE / PER;
    for (let ty = 0; ty < T; ty++) {
      for (let tx = 0; tx < T; tx++) {
        const k = ty * T + tx;
        let most = 0;
        for (let j = ty * cellsPer; j < (ty + 1) * cellsPer; j++) {
          for (let i = tx * cellsPer; i < (tx + 1) * cellsPer; i++) {
            const q = j * N + i;
            const moving = Math.abs(cu[q]) + Math.abs(cv[q]);
            if (moving > most) most = moving;
          }
        }
        drift[k] += most * s;
        if (drift[k] > (has[k] ? DRIFT : DRIFT_BARE)) stale[k] = 1;
      }
    }
  }

  /** Deposit a ribbon, or mix it into the base as the pitcher rises. */
  function deposit(x0: number, y0: number) {
    const cremaAvail = smooth(0.14, 0.58, cremaAround(sx, sy));
    const latSpeed = Math.abs(sx - x0) / DT;
    const swing = way !== 0 ? Math.max(smooth(0.03, 0.20, latSpeed), turned > 0 && age - turned < 0.34 ? 0.72 : 0) : 0;
    const upwardNow = Math.max(0, lastLayerY - sy);
    const advGain = (turned > 0 && age - turned < 0.45) ? 1 : smooth(0.014, 0.038, upwardNow);
    const entrainTarget = cremaAvail * swing * advGain * (1 - 0.55 * plunge);
    const bvReach = SOURCE + plunge * 0.04;
    const bvReach2 = bvReach * bvReach;
    const reach = Math.max(SOURCE * 2.15, bvReach);
    const reach2 = reach * reach;
    const stream2 = stream * stream;
    for (let j = cellAt(Math.min(y0, sy) - reach); j <= cellAt(Math.max(y0, sy) + reach); j++) {
      for (let i = cellAt(Math.min(x0, sx) - reach); i <= cellAt(Math.max(x0, sx) + reach); i++) {
        const d2 = near((i + 0.5) * h, (j + 0.5) * h, x0, y0, sx, sy);
        if (d2 >= reach2) continue;
        const k = j * Q + i;
        const tile = (j >> 1) * T + (i >> 1);
        if (d2 < bvReach2) {
          const weight = 1 - d2 / bvReach2;
          blend[k] += (plunge - blend[k]) * weight * 0.28 * rate;
          // Fresh milk landing on exposed crema gently raises veil at the outer fringe;
          // pure fresh milk pouring at the core smoothly lowers veil toward 0.
          const coreFoam = total((j * PER + (PER >> 1)) * W + (i * PER + (PER >> 1)));
          const fringe = (1 - smooth(0.18, 0.78, coreFoam)) * (0.48 + 0.32 * plunge);
          const inCore = stream > 0.001 && d2 < stream2 * 0.45 && coreFoam > 0.45;
          const target = inCore ? 0 : fringe;
          const mix = target > veil[k] ? 0.65 : inCore ? 0.35 : 0.24;
          veil[k] += (target - veil[k]) * weight * mix * rate;
          stale[tile] = 1;
        }
        const d = Math.sqrt(d2);
        if (stream > 0.001 && d < stream * 1.15) {
          const next = fold[k] * (1 - (1 - d / (stream * 1.15)) * (1 - plunge * plunge) * 0.58);
          if (Math.abs(next - fold[k]) > 0.005) {
            fresh[tile] = 1;
            stale[tile] = 1;
          }
          fold[k] = next;
        }
        if (entrainTarget > 0.01 && d >= stream * 0.70) {
          const ringW = smooth(stream * 0.70, SOURCE * 1.25, d) * (1 - smooth(SOURCE * 1.25, reach, d));
          const targetFold = Math.min(1, entrainTarget * ringW * 1.35);
          if (targetFold > fold[k]) {
            const next = fold[k] + (targetFold - fold[k]) * 0.55 * rate;
            if (Math.abs(next - fold[k]) > 0.005) {
              fresh[tile] = 1;
              stale[tile] = 1;
            }
            fold[k] = next;
          }
        }
      }
    }
    if (plunge > 0) {
      const sink = Math.max(stream, SPOUT * 0.5 * Math.sqrt(rate));
      lay(x0, y0, sx, sy, sink, plunge * plunge * 0.42, -1);
    }
    if (stream > 0.001) lay(x0, y0, sx, sy, stream, 1 - plunge * plunge);
  }

  /** Critically-damped viscous capillary meniscus / impact dimple solver.
   * Overdamped viscosity and gentle spatial smoothing prevent pond-water
   * dispersion rings while keeping a living dimple under the stream. */
  function ripple(pouring = false) {
    const impact = 0.0018 + 0.009 * plunge;
    for (let k = 0; k < wet; k++) {
      const q = cells[k];
      const z = wave[q];
      const avg = (wave[q - 1] + wave[q + 1] + wave[q - N] + wave[q + N]) * 0.25;
      const curve = 4 * (avg - z);
      const smoothZ = z + 0.045 * curve;
      const next =
        smoothZ +
        0.6 * (smoothZ - previous[q]) +
        0.18 * curve -
        0.055 * smoothZ -
        (pouring ? Math.min(0.18, Math.max(0, impactLoad[q]) * impact) : 0);
      previous[q] = next < -0.25 ? -0.25 : next > 0 ? 0 : next;
    }
    const tmp = wave;
    wave = previous;
    previous = tmp;
    reflect();
  }

  /** Project the surface normal towards the window in the upper left. */
  function reflect() {
    for (let k = 0; k < wet; k++) {
      const q = cells[k];
      const tilt = wave[q + 1] - wave[q - 1] + wave[q + N] - wave[q - N];
      const shine = (0.62 * tilt) / (1 + Math.abs(tilt) * 1.4);
      if (Math.abs(shine - reflection[q]) > 0.008) {
        const row = (q / N) | 0;
        stale[(row >> 1) * T + ((q % N) >> 1)] = 1;
      }
      reflection[q] = shine;
    }
  }

  /** One tick of the flow, with milk falling or not. */
  function step(pouring: boolean) {
    const x0 = sx;
    const y0 = sy;
    const fromX = wasX;
    const fromY = wasY;
    wasX = sx;
    wasY = sy;
    if (pouring) {
      sx += (tx - sx) * FOLLOW;
      sy += (ty - sy) * FOLLOW;
      turn();
      age += DT;
    }
    if (!pouring && speed === 0) return;
    version++;
    if (pouring || speed > STILL) {
      advectFlow();
      if (pouring) fall(fromX, fromY, sx, sy);
      else source.fill(0);
      project();
    } else {
      source.fill(0);
      speed = 0;
    }
    if (!pouring && speed < STILL) {
      u.fill(0);
      v.fill(0);
      cu.fill(0);
      cv.fill(0);
      pressure.fill(0);
      ripple();
      let wavePeak = 0;
      for (let k = 0; k < wet; k++) {
        const q = cells[k];
        const a0 = Math.abs(wave[q]);
        const b0 = Math.abs(wave[q] - previous[q]);
        if (a0 > wavePeak) wavePeak = a0;
        if (b0 > wavePeak) wavePeak = b0;
      }
      if (wavePeak >= 0.001) {
        speed = STILL;
        return;
      }
      wave.fill(0);
      previous.fill(0);
      reflection.fill(0);
      // Clear fractional drift and the last traces of a moving highlight.
      stale.fill(1);
      speed = 0;
      return;
    }
    ripple(pouring);
    advectPicture();
    if (inkTiles) carryInk();
    if (pouring) deposit(x0, y0);
  }

  /** Each change of direction in a wiggle pours the next layer. */
  function turn() {
    if (way === 0) {
      if (Math.abs(sx - turnAt) > 0.035) {
        way = Math.sign(sx - turnAt);
        farthest = sx;
        turnSpan = Math.abs(sx - turnAt);
      }
    } else if ((sx - farthest) * way > 0) {
      farthest = sx;
      turnSpan = Math.max(turnSpan, Math.abs(sx - turnAt));
    } else if ((farthest - sx) * way > 0.02) {
      const upward = lastLayerY - sy;
      way = -way;
      turnAt = farthest;
      farthest = sx;
      turnY = sy;
      if (cremaAround(sx, sy) > 0.24 && upward > 0.024) {
        layer = (layer + 1) % 3;
        turned = age;
        turnSpan = 0;
        lastLayerY = sy;
      }
    }
  }

  /**
   * A pour that stops just after turning has only a dot of the new layer down,
   * which would show as a small ring. Give it to the sweep before.
   */
  function join() {
    let mutated = false;
    if (turned && (age - turned < FLICK || turnSpan < 0.055)) {
      const from = [a, b, c][layer];
      const into = [a, b, c][(layer + 2) % 3];
      const bit = 1 << (layer + 2) % 3;
      const cx = sx * W - 0.5;
      const cy = sy * W - 0.5;
      const r = Math.max(FLICK_REACH, 0.105) * W;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(W - 1, Math.ceil(cy + r)); y++) {
        for (let x = Math.max(lo[y], Math.floor(cx - r)); x <= cx + r && x < hi[y]; x++) {
          const i = y * W + x;
          if (!from[i] || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
          into[i] += from[i];
          from[i] = 0;
          const tile = ((y / TILE) | 0) * T + ((x / TILE) | 0);
          has[tile] = (has[tile] & 7) | bit | MIXED;
          fresh[tile] = stale[tile] = 1;
          mutated = true;
        }
      }
    }
    if (mutated) version++;
    turned = 0;
    turnSpan = 0;
  }

  function press(x: number, y: number) {
    join();
    sx = tx = wasX = clamp(x, 0, 1);
    sy = ty = wasY = clamp(y, 0, 1);
    turnAt = farthest = sx;
    turnY = lastLayerY = sy;
    way = 0;
    owed = 0;
    age = turned = turnSpan = 0;
    layer = (layer + 1) % 3;
    drive = holding(0.02);
    if (drive && stream > 0.001) {
      lay(sx, sy, sx, sy, MOAT * (stream / SPOUT), 1, -1);
      const reach = MOAT * 2.85 * (stream / SPOUT);
      for (let j = cellAt(sy - reach); j <= cellAt(sy + reach); j++) {
        for (let i = cellAt(sx - reach); i <= cellAt(sx + reach); i++) {
          const d = Math.hypot((i + 0.5) * h - sx, (j + 0.5) * h - sy);
          if (d < reach) {
            const w = (1 - smooth(0.25, 1, d / reach)) * (0.45 + 0.55 * smooth(0, stream, d));
            const k = j * Q + i;
            fold[k] = Math.max(fold[k], w * 0.96);
            const tile = (j >> 1) * T + (i >> 1);
            fresh[tile] = 1;
            stale[tile] = 1;
          }
        }
      }
    }
    deposit(sx, sy);
    version++;
  }

  function swirl(direction: 1 | -1 = 1) {
    const dir = direction === -1 ? -1 : 1;
    const R = 0.46;
    const invR2 = 1 / (R * R);
    const amp = 2.8 * dir;
    for (let j = 0; j < N; j++) {
      const y = (j + 0.5) * h - 0.5;
      for (let i = 1; i < N; i++) {
        const f = j * (N + 1) + i;
        if (!openU[f]) continue;
        const x = i * h - 0.5;
        const r2 = (x * x + y * y) * invR2;
        if (r2 >= 1) continue;
        const t = 1 - r2;
        u[f] += -y * amp * t * t;
      }
    }
    for (let j = 1; j < N; j++) {
      const y = j * h - 0.5;
      for (let i = 0; i < N; i++) {
        const f = j * N + i;
        if (!openV[f]) continue;
        const x = (i + 0.5) * h - 0.5;
        const r2 = (x * x + y * y) * invR2;
        if (r2 >= 1) continue;
        const t = 1 - r2;
        v[f] += x * amp * t * t;
      }
    }
    speed = 0;
    for (let k = 0; k < wet; k++) {
      const q = cells[k];
      const f = faces[k];
      cu[q] = (u[f] + u[f + 1]) * 0.5;
      cv[q] = (v[q] + v[q + N]) * 0.5;
      const s = Math.abs(cu[q]) + Math.abs(cv[q]);
      if (s > speed) speed = s;
    }
    if (speed < STILL * 2) speed = STILL * 2;
    version++;
  }

  function dimple(x: number, y: number, strength = 1) {
    const cx = clamp(x, 0, 1);
    const cy = clamp(y, 0, 1);
    const r = 0.04;
    const r2 = r * r;
    const amp = 0.07 * (Number.isFinite(strength) ? strength : 1);
    for (let j = cellAt(cy - r); j <= cellAt(cy + r); j++) {
      const dy = (j + 0.5) * h - cy;
      for (let i = cellAt(cx - r); i <= cellAt(cx + r); i++) {
        const q = j * N + i;
        if (!fluid[q]) continue;
        const dx = (i + 0.5) * h - cx;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;
        const w = 1 - d2 / r2;
        const drop = amp * w * w;
        const nextZ = wave[q] - drop;
        wave[q] = nextZ < -0.25 ? -0.25 : nextZ > 0 ? 0 : nextZ;
        const nextPrev = previous[q] - drop * 0.5;
        previous[q] = nextPrev < -0.25 ? -0.25 : nextPrev > 0 ? 0 : nextPrev;
      }
    }
    reflect();
    if (speed < STILL) speed = STILL;
    version++;
  }

  /** Whether at least this share of the cup is milk already, by a quick look. */
  function holding(share: number): boolean {
    let milk = 0;
    for (let y = 4; y < W; y += 8) {
      for (let x = 4; x < W; x += 8) if (total(y * W + x) > 0.5) milk++;
    }
    return milk > share * 1800;
  }

  function pourTo(x: number, y: number, seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const fromX = tx;
    const fromY = ty;
    const toX = clamp(x, 0, 1);
    const toY = clamp(y, 0, 1);
    const before = owed;
    owed += seconds;
    for (let n = 1; owed > DT - 1e-7; n++) {
      const t = clamp((n * DT - before) / seconds, 0, 1);
      tx = fromX + (toX - fromX) * t;
      ty = fromY + (toY - fromY) * t;
      step(true);
      owed -= DT;
    }
    tx = toX;
    ty = toY;
  }

  /**
   * The drawing at a point, read with a curve through its neighbours so a thin
   * line is not smeared away by being moved over and over.
   */
  function inkFrom(x: number, y: number, moved: number): number {
    x = x < 1 ? 1 : x > W - 2.001 ? W - 2.001 : x;
    y = y < 1 ? 1 : y > W - 2.001 ? W - 2.001 : y;
    const px = x | 0;
    const py = y | 0;
    const p = x - px;
    const q = y - py;
    const k = py * W + px;
    const across = (at: number, t: number) => {
      const before = ink[at - 1];
      const here = ink[at];
      const next = ink[at + 1];
      const after = ink[at + 2];
      return here + 0.5 * t * (next - before + t * (2 * before - 5 * here + 4 * next - after + t * (3 * (here - next) + after - before)));
    };
    const w = across(k - W, p);
    const n = across(k, p);
    const m = across(k + W, p);
    const o = across(k + W + W, p);
    let f = n + 0.5 * q * (m - w + q * (2 * w - 5 * n + 4 * m - o + q * (3 * (n - m) + o - w)));
    // Never past its four closest, which would ring.
    const a0 = ink[k];
    const a1 = ink[k + 1];
    const a2 = ink[k + W];
    const a3 = ink[k + W + 1];
    f = clamp(f, Math.min(a0, a1, a2, a3), Math.max(a0, a1, a2, a3));
    if (f < 0.01) return 0;
    // Only what has moved needs pulling together again.
    return clamp(f + INK_SHARPEN * Math.min(1, moved) * f * (1 - f) * (f - 0.4), 0, 1);
  }

  /** The tiles within this many of one with drawing in it. */
  function inkAround(reach: number) {
    inkNear.fill(0);
    for (let k = 0; k < T * T; k++) {
      if (!inkHas[k]) continue;
      const tx = k % T;
      const ty = (k - tx) / T;
      for (let j = Math.max(0, ty - reach); j <= Math.min(T - 1, ty + reach); j++) {
        inkNear.fill(1, j * T + Math.max(0, tx - reach), j * T + Math.min(T - 1, tx + reach) + 1);
      }
    }
  }

  /** The drawing goes where the surface goes. */
  function carryInk() {
    inkAround(speed * DT * W < TILE - 1 ? 1 : 2);
    for (let ty = 0; ty < T; ty++) {
      for (let y = ty * TILE; y < (ty + 1) * TILE; y++) {
        rows(y);
        for (let tx = 0; tx < T; tx++) {
          if (!inkNear[ty * T + tx]) continue;
          const end = Math.min(hi[y], (tx + 1) * TILE);
          for (let x = Math.max(lo[y], tx * TILE); x < end; x++) {
            let gx = (x + 0.5) / PER - 0.5;
            gx = gx < 0 ? 0 : gx > N - 1.001 ? N - 1.001 : gx;
            const n = gx | 0;
            const p = gx - n;
            const dx = rowU[n] + (rowU[n + 1] - rowU[n]) * p;
            const dy = rowV[n] + (rowV[n + 1] - rowV[n]) * p;
            ink2[y * W + x] = inkFrom(x - dx, y - dy, Math.abs(dx) + Math.abs(dy));
          }
        }
      }
    }
    for (let ty = 0; ty < T; ty++) {
      for (let tx = 0; tx < T; tx++) {
        const k = ty * T + tx;
        if (!inkNear[k]) continue;
        let any = 0;
        let changed = false;
        for (let y = ty * TILE; y < (ty + 1) * TILE; y++) {
          const end = Math.min(hi[y], (tx + 1) * TILE);
          for (let i = y * W + Math.max(lo[y], tx * TILE); i < y * W + end; i++) {
            const next = ink2[i];
            if (Math.abs(next - ink[i]) > 0.004) changed = true;
            ink[i] = next;
            if (next > 0) any = 1;
          }
        }
        inkTiles += any - inkHas[k];
        inkHas[k] = any;
        if (changed) stale[k] = 1;
      }
    }
  }

  /** Smooth noise, 0..1, the same every time. */
  function uneven(x: number, y: number): number {
    const at = (i: number, j: number) => {
      const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
      return n - Math.floor(n);
    };
    const i = Math.floor(x);
    const j = Math.floor(y);
    const p = smooth(0, 1, x - i);
    const q = smooth(0, 1, y - j);
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * p;
    return top + (at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * p - top) * q;
  }

  function inkTo(x0: number, y0: number, x1: number, y1: number, radius0: number, radius1: number, strength: number) {
    const ax = x0 * W - 0.5;
    const ay = y0 * W - 0.5;
    const dx = (x1 - x0) * W;
    const dy = (y1 - y0) * W;
    const len = dx * dx + dy * dy;
    const r0 = radius0 * W;
    const r1 = radius1 * W;
    const r = Math.max(r0, r1) + 1;
    const bottom = Math.min(W - 1, Math.ceil(Math.max(ay, ay + dy) + r));
    const left = Math.floor(Math.min(ax, ax + dx) - r);
    const right = Math.ceil(Math.max(ax, ax + dx) + r);
    let touched = false;
    for (let y = Math.max(0, Math.floor(Math.min(ay, ay + dy) - r)); y <= bottom; y++) {
      for (let x = Math.max(left, lo[y]); x <= right && x < hi[y]; x++) {
        const t = len > 0 ? clamp(((x - ax) * dx + (y - ay) * dy) / len, 0, 1) : 0;
        const d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
        // Foam is bubbles, so the edge of a line is never quite even.
        const ragged = uneven(x / 4.5, y / 4.5) * 0.9 - 0.45;
        const cover = clamp((r0 + (r1 - r0) * t + ragged - d) / 2.2 + 0.5, 0, 1);
        if (cover <= 0) continue;
        const i = y * W + x;
        const next = cover * strength * smooth(0.25, 0.7, total(i));
        if (next <= ink[i]) continue;
        ink[i] = next;
        const tile = ((y / TILE) | 0) * T + ((x / TILE) | 0);
        if (!inkHas[tile]) {
          inkHas[tile] = 1;
          inkTiles++;
        }
        stale[tile] = 1;
        touched = true;
      }
    }
    if (touched) version++;
  }

  function inkSnapshot(): InkSnapshot {
    const tiles = new Int16Array(inkTiles);
    const values = new Float32Array(inkTiles * TILE * TILE);
    for (let k = 0, n = 0; n < inkTiles; k++) {
      if (!inkHas[k]) continue;
      const at = (((k / T) | 0) * TILE) * W + (k % T) * TILE;
      for (let y = 0; y < TILE; y++) values.set(ink.subarray(at + y * W, at + y * W + TILE), (n * TILE + y) * TILE);
      tiles[n++] = k;
    }
    return { tiles, values };
  }

  function inkRestore(s: InkSnapshot) {
    const put = (k: number, from: Float32Array | null) => {
      const at = (((k / T) | 0) * TILE) * W + (k % T) * TILE;
      for (let y = 0; y < TILE; y++) {
        if (from) ink.set(from.subarray(y * TILE, (y + 1) * TILE), at + y * W);
        else ink.fill(0, at + y * W, at + y * W + TILE);
      }
      stale[k] = 1;
    };
    for (let k = 0; k < T * T; k++) if (inkHas[k]) put(k, null);
    inkHas.fill(0);
    s.tiles.forEach((k, n) => {
      put(k, s.values.subarray(n * TILE * TILE, (n + 1) * TILE * TILE));
      inkHas[k] = 1;
    });
    inkTiles = s.tiles.length;
    version++;
  }

  function inkShare(): number {
    if (!inkTiles) return 0;
    let drawn = 0;
    for (let i = 0; i < AREA; i++) if (ink[i] > 0.4) drawn++;
    return drawn / ((Math.PI / 4) * AREA);
  }

  /*
   * A tool tip moving through the surface. The push comes from a stream
   * function, so it goes round the tip and gathers nothing up.
   */
  const pathX = new Float64Array(6);
  const pathY = new Float64Array(6);

  /** Pixels and crema cells a tool has just moved. */
  const moved = new Int32Array(AREA + Q * Q);

  function drag(tool: Tool, x0: number, y0: number, x1: number, y1: number) {
    const ax = x0 * W - 0.5;
    const ay = y0 * W - 0.5;
    const length = Math.hypot(x1 - x0, y1 - y0) * W;
    if (length < 1e-6) return;
    version++;
    const ex = ((x1 - x0) * W) / length;
    const ey = ((y1 - y0) * W) / length;
    const wide = tool.wide * W;
    const long = tool.long * W;
    const invLong = 1 / long;
    const invWide = 1 / wide;
    const aspect = wide * invLong;
    const fallScale = 512 / FAR;
    const alongMax = long * Math.sqrt(FAR);
    const acrossMax = wide * FAR;
    const baseReachX = Math.abs(ex) * alongMax + Math.abs(ey) * acrossMax;
    const baseReachY = Math.abs(ey) * alongMax + Math.abs(ex) * acrossMax;
    // At most two pixels a step, and a few steps to each resampling of the picture.
    const steps = Math.ceil(length / 2);
    const size = length / steps;
    const strength = size * tool.grip;
    const marginPerStep = strength * (1.5 + 1.5 * aspect);
    for (let done = 0; done < steps; ) {
      const count = Math.min(6, steps - done);
      for (let n = 0; n < count; n++) {
        const along = (done + n + 0.5) * size;
        pathX[n] = ax + ex * along;
        pathY[n] = ay + ey * along;
      }
      done += count;
      const bx = pathX[count - 1];
      const by = pathY[count - 1];
      const margin = count * marginPerStep + 2;
      const reachX = baseReachX + margin;
      const reachY = baseReachY + margin;
      const top = Math.max(0, Math.floor(Math.min(pathY[0], by) - reachY));
      const bottom = Math.min(W - 1, Math.ceil(Math.max(pathY[0], by) + reachY));
      const left = Math.floor(Math.min(pathX[0], bx) - reachX);
      const right = Math.ceil(Math.max(pathX[0], bx) + reachX);
      // Where there is no milk about, only the crema needs moving. A needle
      // can carry further than one tile, so look two round — restricted to the stroke box.
      const btx0 = Math.max(0, (Math.max(0, left) / TILE) | 0);
      const btx1 = Math.min(T - 1, (Math.min(W - 1, right) / TILE) | 0);
      const bty0 = Math.max(0, (top / TILE) | 0);
      const bty1 = Math.min(T - 1, (bottom / TILE) | 0);
      markBox(Math.max(0, btx0 - 1), Math.max(0, bty0 - 1), Math.min(T - 1, btx1 + 1), Math.min(T - 1, bty1 + 1));
      spreadOnceBox(btx0, bty0, btx1, bty1);
      let held = 0;
      let drawn = 0;
      if (inkTiles) inkAround(2);
      for (let y = top; y <= bottom; y++) {
        const rowLeft = Math.max(left, lo[y]);
        const rowEnd = Math.min(hi[y], right + 1);
        if (rowLeft >= rowEnd) continue;
        const tile = (y >> 3) * T;
        const ySkip = (y & 3) !== 0;
        const yRow = y * W;
        const txStart = rowLeft >> 3;
        const txEnd = (rowEnd - 1) >> 3;
        for (let tx = txStart; tx <= txEnd; tx++) {
          const tIdx = tile + tx;
          const bare = !about[tIdx];
          const hasInk = inkTiles && inkNear[tIdx];
          if (bare && !hasInk && ySkip) continue;
          const xStart = Math.max(rowLeft, tx * TILE);
          const xEnd = Math.min(rowEnd, (tx + 1) * TILE);
          const stepX = bare && !hasInk ? 4 : 1;
          const firstX = stepX === 4 ? (xStart + 3) & ~3 : xStart;
          for (let x = firstX; x < xEnd; x += stepX) {
            const i = yRow + x;
            // Trace this pixel back through the steps, newest first.
            let px = x;
            let py = y;
            for (let n = count - 1; n >= 0; n--) {
              const rx = px - pathX[n];
              const ry = py - pathY[n];
              const along = (rx * ex + ry * ey) * invLong;
              const across = (ry * ex - rx * ey) * invWide;
              const off = across < 0 ? -across : across;
              const d = along * along + off;
              if (d >= FAR) continue;
              // Peaked along the path, so the milk comes to a point there.
              const push = strength * FALL[(d * fallScale) | 0];
              const forward = push * (1 - off);
              const side = push * 2 * along * across * aspect;
              px -= forward * ex - side * ey;
              py -= forward * ey + side * ex;
            }
            const gone = Math.abs(px - x) + Math.abs(py - y);
            if (!((x | y) & 3)) {
              const k = (y >> 2) * Q + (x >> 2);
              traceCrema(k, px * 0.25, py * 0.25, px - x, py - y);
              moved[held++] = -1 - k;
              if (gone > DRIFT) stale[tIdx] = 1;
            }
            if (hasInk && gone >= 0.02) {
              ink2[i] = inkFrom(px, py, gone);
              inkMoved[drawn++] = i;
            }
            if (bare || gone < 0.02) continue;
            carry(a, b, c, a2, b2, c2, i, px, py);
            moved[held++] = i;
          }
        }
      }
      for (let n = 0; n < held; n++) {
        const i = moved[n];
        if (i < 0) {
          const k = -1 - i;
          ox[k] = ox2[k];
          oy[k] = oy2[k];
          blend[k] = blend2[k];
          veil[k] = veil2[k];
          fold[k] = fold2[k];
          continue;
        }
        a[i] = a2[i];
        b[i] = b2[i];
        c[i] = c2[i];
        const x = i % W;
        const tile = (((i - x) / W / TILE) | 0) * T + ((x / TILE) | 0);
        const now = (a[i] > 0 ? 1 : 0) | (b[i] > 0 ? 2 : 0) | (c[i] > 0 ? 4 : 0);
        has[tile] = (has[tile] & 7) | now | MIXED;
        has2[tile] = (has2[tile] & 7) | now | MIXED;
        fresh[tile] = stale[tile] = 1;
      }
      for (let n = 0; n < drawn; n++) {
        const i = inkMoved[n];
        if (ink2[i] === ink[i]) continue;
        ink[i] = ink2[i];
        const x = i % W;
        const tile = (((i - x) / W / TILE) | 0) * T + ((x / TILE) | 0);
        if (ink[i] > 0 && !inkHas[tile]) {
          inkHas[tile] = 1;
          inkTiles++;
        }
        stale[tile] = 1;
      }
      // The thin stream leaves a hair of milk once it has crossed some.
      if (tool.hair) {
        const i = clamp(Math.round(by), 0, W - 1) * W + clamp(Math.round(bx), 0, W - 1);
        const hx = (bx + 0.5) / W;
        const hy = (by + 0.5) / W;
        if (inked >= 0) {
          const fine = Math.max(HAIR_END, tool.hair - HAIR_TAPER * inked);
          const cutX0 = (pathX[0] + 0.5) / W;
          const cutY0 = (pathY[0] + 0.5) / W;
          lay(cutX0, cutY0, hx, hy, fine, 0.85);
          const cutR = 0.035;
          const cutR2 = cutR * cutR;
          for (let j = cellAt(Math.min(cutY0, hy) - cutR); j <= cellAt(Math.max(cutY0, hy) + cutR); j++) {
            for (let ci = cellAt(Math.min(cutX0, hx) - cutR); ci <= cellAt(Math.max(cutX0, hx) + cutR); ci++) {
              const d2 = near((ci + 0.5) * h, (j + 0.5) * h, cutX0, cutY0, hx, hy);
              if (d2 >= cutR2) continue;
              const w = 1 - smooth(0, 1, Math.sqrt(d2) / cutR);
              const k = j * Q + ci;
              if (w * 0.85 > fold[k]) {
                fold[k] = w * 0.85;
                const tile = (j >> 1) * T + (ci >> 1);
                fresh[tile] = 1;
                stale[tile] = 1;
              }
            }
          }
          inked += (count * size) / W;
        } else if (a[i] + b[i] + c[i] > 0.6) inked = 0;
      }
    }
  }

  function stroke(tool: Tool, x0: number, y0: number, x1: number, y1: number) {
    // A stroke that starts where the last one ended carries it on.
    if (Math.abs(x0 - endX) + Math.abs(y0 - endY) > 1e-6) inked = -1;
    drag(tool, x0, y0, x1, y1);
    endX = x1;
    endY = y1;
  }

  function settle(seconds: number): boolean {
    join();
    owed += Math.max(0, seconds);
    while (owed > DT - 1e-7) {
      step(false);
      owed -= DT;
    }
    return speed > 0;
  }

  function cutTo(x0: number, y0: number, x1: number, y1: number, seconds: number) {
    settle(seconds);
    stroke(CUT, x0, y0, x1, y1);
  }

  const total = (i: number) => a[i] + b[i] + c[i];

  function foamAt(x: number, y: number): number {
    const i = clamp(Math.floor(y * W), 0, W - 1) * W + clamp(Math.floor(x * W), 0, W - 1);
    return clamp(total(i), 0, 1);
  }

  function cremaAround(cx: number, cy: number): number {
    let sum = 0;
    for (let n = 0; n < CREMA_AROUND_OFFSETS.length; n++) {
      const [dx, dy] = CREMA_AROUND_OFFSETS[n];
      const px = clamp(cx + dx, 0.02, 0.98);
      const py = clamp(cy + dy, 0.02, 0.98);
      const idx = clamp(Math.floor(py * W), 0, W - 1) * W + clamp(Math.floor(px * W), 0, W - 1);
      sum += 1 - clamp(total(idx), 0, 1);
    }
    return sum / CREMA_AROUND_OFFSETS.length;
  }

  function coverage(): number {
    let milk = 0;
    let all = 0;
    for (let y = 0; y < W; y++) {
      for (let x = lo[y]; x < hi[y]; x++) {
        all++;
        if (total(y * W + x) > 0.5) milk++;
      }
    }
    return milk / all;
  }

  /**
   * A soft height for the foam, and from it how each part catches the light.
   * Only the box of quarter cells from (x0, y0) to (x1, y1) has changed.
   */
  function light(x0: number, y0: number, x1: number, y1: number) {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const k = y * 4 * W + x * 4;
        bulk[y * Q + x] = (total(k + W + 1) + total(k + W + 3) + total(k + 3 * W + 1) + total(k + 3 * W + 3)) * 0.25;
      }
    }
    // Two soft passes each way spread a change 4 cells, and the slope 2 more.
    const across = (from: Float32Array, to: Float32Array, more: number, tall: number) => {
      for (let y = Math.max(0, y0 - tall); y < Math.min(Q, y1 + tall); y++) {
        for (let x = Math.max(0, x0 - more); x < Math.min(Q, x1 + more); x++) {
          const k = y * Q + x;
          to[k] = (from[x > 1 ? k - 2 : k] + from[x > 0 ? k - 1 : k] + from[k] + from[x < Q - 1 ? k + 1 : k] + from[x < Q - 2 ? k + 2 : k]) * 0.2;
        }
      }
    };
    const down = (from: Float32Array, to: Float32Array, more: number) => {
      for (let y = Math.max(0, y0 - more); y < Math.min(Q, y1 + more); y++) {
        for (let x = Math.max(0, x0 - more); x < Math.min(Q, x1 + more); x++) {
          const k = y * Q + x;
          to[k] = (from[y > 1 ? k - 2 * Q : k] + from[y > 0 ? k - Q : k] + from[k] + from[y < Q - 1 ? k + Q : k] + from[y < Q - 2 ? k + 2 * Q : k]) * 0.2;
        }
      }
    };
    // Each pass reads a little past what it writes, so the first ones reach further.
    across(bulk, soft, 8, 10);
    down(soft, foam, 8);
    across(foam, soft, 6, 8);
    down(soft, foam, 6);
    for (let y = Math.max(0, y0 - 6); y < Math.min(Q, y1 + 6); y++) {
      for (let x = Math.max(0, x0 - 6); x < Math.min(Q, x1 + 6); x++) {
        const k = y * Q + x;
        const upLeft = foam[(y > 1 ? k - 2 * Q : k) - (x > 1 ? 2 : 0)];
        const downRight = foam[(y < Q - 2 ? k + 2 * Q : k) + (x < Q - 2 ? 2 : 0)];
        // Rising towards the lower right faces the light.
        slope[k] = downRight - upLeft;
        if (Math.abs(slope[k] - shown[k]) > 0.03) stale[((y / (TILE / 4)) | 0) * T + ((x / (TILE / 4)) | 0)] = 1;
      }
    }
  }

  /** Marks where two pours come within a few pixels of each other, in one tile. */
  function crowd(tx: number, ty: number, found: number) {
    const A = a;
    const B = b;
    const C = c;
    const far = SEAM * W;
    const near = SEAM - 1;
    const nearRow = near * W;
    for (let y = ty * TILE; y < (ty + 1) * TILE; y += 2) {
      for (let x = tx * TILE; x < (tx + 1) * TILE; x += 2) {
        const h2 = (y >> 1) * H + (x >> 1);
        raw[h2] = 0;
        // One layer alone has no line to draw.
        if ((found & (found - 1)) === 0) continue;
        if (y < SEAM + 1 || y >= W - SEAM - 1 || x < Math.max(lo[y], SEAM + 1) || x >= Math.min(hi[y], W - SEAM - 1)) continue;
        const i = (y | 1) * W + (x | 1);
        if (A[i] + B[i] + C[i] <= 0.2) continue;
        const l = i - SEAM;
        const r = i + SEAM;
        const up = i - far;
        const dn = i + far;
        // Eight ways round, so the line is as wide on the slant.
        const nw = i - near - nearRow;
        const ne = i + near - nearRow;
        const sw = i - near + nearRow;
        const se = i + near + nearRow;
        // How much of each layer lies around, which changes smoothly
        // with the distance to where two of them meet.
        const na = A[i] + A[l] + A[r] + A[up] + A[dn] + A[nw] + A[ne] + A[sw] + A[se];
        const nb = B[i] + B[l] + B[r] + B[up] + B[dn] + B[nw] + B[ne] + B[sw] + B[se];
        const nc = C[i] + C[l] + C[r] + C[up] + C[dn] + C[nw] + C[ne] + C[sw] + C[se];
        const second = na + nb + nc - Math.max(na, nb, nc) - Math.min(na, nb, nc);
        if (second > 0.6) {
          const third = Math.min(na, nb, nc);
          const fVal = fold[(y >> 2) * Q + (x >> 2)];
          const foldGain = smooth(0.05, 0.30, fVal);
          const crowdKeep = 1 - 0.70 * smooth(0.25, 1.35, third);
          raw[h2] = smooth(0.6, 2.8, second) * foldGain * crowdKeep;
        }
      }
    }
  }

  /** Bring the crema lines up to date wherever the milk has changed. */
  const due: number[] = [];
  function seams() {
    due.length = 0;
    for (let ty = 0; ty < T; ty++) {
      for (let tx = 0; tx < T; tx++) {
        let changed = 0;
        for (let j = Math.max(0, ty - 1); j <= Math.min(T - 1, ty + 1); j++) {
          for (let i = Math.max(0, tx - 1); i <= Math.min(T - 1, tx + 1); i++) changed |= fresh[j * T + i];
        }
        if (!changed) continue;
        const k = ty * T + tx;
        const found = want[k];
        // Nothing to draw, and nothing drawn before to wipe.
        if (!lined[k] && ((found & (found - 1)) === 0 || has[k] === 0)) continue;
        crowd(tx, ty, found);
        due.push(k);
      }
    }
    const half = TILE / 2;
    for (const k of due) {
      const ty = (k / T) | 0;
      const tx = k - ty * T;
      let any = 0;
      for (let y = Math.max(1, ty * half); y < Math.min(H - 1, (ty + 1) * half); y++) {
        for (let x = Math.max(1, tx * half); x < Math.min(H - 1, (tx + 1) * half); x++) {
          const z = y * H + x;
          const across = raw[z - 1] + raw[z + 1] + raw[z - H] + raw[z + H];
          const corner = raw[z - H - 1] + raw[z - H + 1] + raw[z + H - 1] + raw[z + H + 1];
          const next = (raw[z] * 4 + across * 2 + corner) / 16;
          if (Math.abs(next - seam[z]) > 0.02) stale[k] = 1;
          seam[z] = next;
          if (next > 0 || raw[z] > 0) any = 1;
        }
      }
      lined[k] = any;
    }
  }

  /** Reconstruct luminosity between texels. The crema's colour varies
   * slowly, but the fine bubble highlights would pop at rounded offsets. */
  function glimmer(x: number, y: number, s: number): number {
    const fx = x - (x | 0);
    const fy = y - (y | 0);
    const k = ((y | 0) * W + (x | 0)) * 3;
    const below = k + W * 3;
    const top = crema[k] + (crema[k + 3] - crema[k]) * fx;
    const low = crema[below] + (crema[below + 3] - crema[below]) * fx;
    return top + (low - top) * fy - crema[s];
  }

  /** A row of a tile with no milk in it: only the crema and its light. */
  function bare(y: number, from: number, to: number) {
    const to32 = pixels;
    const shade = rim;
    const tone = crema;
    for (let x = from; x < to; x++) {
      const i = y * W + x;
      const edge = shade[i];
      const n = colAt[x];
      const p = colPart[x];
      const srcX = clamp(x + lineX[n] + (lineX[n + 1] - lineX[n]) * p, 0, W - 1.001);
      const srcY = clamp(y + lineY[n] + (lineY[n + 1] - lineY[n]) * p, 0, W - 1.001);
      const s = (((srcY + 0.5) | 0) * W + ((srcX + 0.5) | 0)) * 3;
      const sheen = glimmer(srcX, srcY, s);
      const lift = (lineLean[n] + (lineLean[n + 1] - lineLean[n]) * p) * 22;
      const body = lineBlend[n] + (lineBlend[n + 1] - lineBlend[n]) * p;
      const froth = (tone[3 * i] - 184) * 0.5 + grain[i];
      const r = tone[s] + sheen * (1 - body) - edge * 94 + lift + (214 + froth - tone[s]) * body + 0.5;
      const g = tone[s + 1] + sheen * 0.83 * (1 - body) - edge * 63 + lift + (154 + froth - tone[s + 1]) * body + 0.5;
      const bl = tone[s + 2] + sheen * 0.6 * (1 - body) - edge * 29 + lift * 1.1 + (94 + froth - tone[s + 2]) * body + 0.5;
      to32[i] =
        0xff000000 |
        ((bl < 0 ? 0 : bl > 255 ? 255 : bl | 0) << 16) |
        ((g < 0 ? 0 : g > 255 ? 255 : g | 0) << 8) |
        (r < 0 ? 0 : r > 255 ? 255 : r | 0);
    }
  }

  /** One stale tile's row of pixels at height y. */
  function span(y: number, from: number, to: number) {
    const to32 = pixels;
    const A = a;
    const B = b;
    const C = c;
    for (let x = from; x < to; x++) {
      const i = y * W + x;
      const edge = rim[i];
      const n = colAt[x];
      const p = colPart[x];
      const m = A[i] + B[i] + C[i];
      let s = i * 3;
      let r: number;
      let g: number;
      let bl: number;
      if (m >= 0.76) {
        const shade = 1 - edge * 0.16;
        r = MILK[0] * shade;
        g = MILK[1] * shade;
        bl = MILK[2] * shade;
      } else {
        const srcX = clamp(x + lineX[n] + (lineX[n + 1] - lineX[n]) * p, 0, W - 1.001);
        const srcY = clamp(y + lineY[n] + (lineY[n + 1] - lineY[n]) * p, 0, W - 1.001);
        s = (((srcY + 0.5) | 0) * W + ((srcX + 0.5) | 0)) * 3;
        const sheen = glimmer(srcX, srcY, s);
        const body = lineBlend[n] + (lineBlend[n + 1] - lineBlend[n]) * p;
        const froth = (crema[3 * i] - 184) * 0.5 + grain[i];
        r = crema[s] + sheen * (1 - body) - edge * 94 + (214 + froth - crema[s]) * body;
        g = crema[s + 1] + sheen * 0.83 * (1 - body) - edge * 63 + (154 + froth - crema[s + 1]) * body;
        bl = crema[s + 2] + sheen * 0.6 * (1 - body) - edge * 29 + (94 + froth - crema[s + 2]) * body;
        if (m > 0.02) {
          // A golden fringe first, then ivory.
          const gold = smooth(0.04, 0.5, m) * 0.92;
          r += (GOLD[0] - r) * gold;
          g += (GOLD[1] - g) * gold;
          bl += (GOLD[2] - bl) * gold;
          const white = smooth(0.34, 0.76, m);
          const shade = 1 - edge * 0.16;
          r += (MILK[0] * shade - r) * white;
          g += (MILK[1] * shade - g) * white;
          bl += (MILK[2] * shade - bl) * white;
        }
      }
      // Smooth monotonic golden-cream blush on foam outer fringe (zero rings).
      if (m > 0.5) {
        const v = lineVeil[n] + (lineVeil[n + 1] - lineVeil[n]) * p;
        const speck = grain[i] * 0.35;
        r += speck - v * 6;
        g += speck - v * 15;
        bl += speck - v * 22;
      }
      // The crema line between pours, softened, warm at its edges and
      // showing the grain of the crema it stands for.
      if (m > 0.2) {
        const hx = clamp(x * 0.5 - 0.5, 0, H - 1.001);
        const hy = clamp(y * 0.5 - 0.5, 0, H - 1.001);
        const ix = hx | 0;
        const iy = hy | 0;
        const fx = hx - ix;
        const fy = hy - iy;
        const z = iy * H + ix;
        const upper = seam[z] + (seam[z + 1] - seam[z]) * fx;
        const line = upper + (seam[z + H] + (seam[z + H + 1] - seam[z + H]) * fx - upper) * fy;
        if (line > 0) {
          // Near the rim the lines fade, where wide sweeps would crowd them.
          const show = smooth(0.2, 0.6, m) * (1 - 0.85 * smooth(0.25, 0.75, edge));
          const warm = Math.min(1, line * 2.5) * 0.72 * show;
          r += (GOLD[0] - r) * warm;
          g += (GOLD[1] - g) * warm;
          bl += (GOLD[2] - bl) * warm;
          const dark = smooth(0.25, 0.9, line) * 0.84 * show;
          r += (LINE[0] + (crema[s] - 184) * 0.7 - r) * dark;
          g += (LINE[1] + (crema[s + 1] - 112) * 0.7 - g) * dark;
          bl += (LINE[2] + (crema[s + 2] - 50) * 0.7 - bl) * dark;
        }
      }
      // A narrow catchlight where raised microfoam meets the coffee.
      if (m > 0.02 && m < 0.999 && x > 0 && x < W - 1 && y > 0 && y < W - 1) {
        const bevel = total(i + W + 1) - total(i - W - 1);
        const shine = bevel * (8 + 15 * Math.max(0, bevel));
        r += shine;
        g += shine;
        bl += shine;
      }
      const drawn = ink[i];
      if (drawn > 0 && showInk) {
        const cover = smooth(0.03, 0.75, drawn) * 0.96;
        const deep = smooth(0.35, 1, drawn);
        const inkGrain = (crema[i * 3] - 184) * 0.4;
        r += (INK_EDGE[0] + (INK[0] - INK_EDGE[0]) * deep + inkGrain - r) * cover;
        g += (INK_EDGE[1] + (INK[1] - INK_EDGE[1]) * deep + inkGrain * 0.7 - g) * cover;
        bl += (INK_EDGE[2] + (INK[2] - INK_EDGE[2]) * deep + inkGrain * 0.4 - bl) * cover;
      }
      const lift = (lineLean[n] + (lineLean[n + 1] - lineLean[n]) * p) * (m > 0.5 ? 26 : 22);
      r += lift + 0.5;
      g += lift + 0.5;
      bl += lift * 1.1 + 0.5;
      // One write a pixel: red in the low byte, and solid.
      to32[i] =
        0xff000000 |
        ((bl < 0 ? 0 : bl > 255 ? 255 : bl | 0) << 16) |
        ((g < 0 ? 0 : g > 255 ? 255 : g | 0) << 8) |
        (r < 0 ? 0 : r > 255 ? 255 : r | 0);
    }
  }

  function paint(out: Uint8ClampedArray, withInk = true) {
    if (out !== painted || withInk !== showInk) {
      showInk = withInk;
      painted = out;
      pixels = new Uint32Array(out.buffer, out.byteOffset, AREA);
      fresh.fill(1);
      stale.fill(1);
    }
    // The box of tiles whose milk has changed.
    let left = T;
    let top = T;
    let right = 0;
    let bottom = 0;
    for (let ty = 0; ty < T; ty++) {
      for (let tx = 0; tx < T; tx++) {
        if (!fresh[ty * T + tx]) continue;
        left = Math.min(left, tx);
        right = Math.max(right, tx + 1);
        top = Math.min(top, ty);
        bottom = Math.max(bottom, ty + 1);
      }
    }
    if (right > left) {
      mark();
      light((left * TILE) / 4, (top * TILE) / 4, (right * TILE) / 4, (bottom * TILE) / 4);
      seams();
      fresh.fill(0);
    }
    for (let ty = 0; ty < T; ty++) {
      const first = ty * T;
      // The first and last stale tiles in this row of them.
      let head = T;
      let tail = 0;
      for (let tx = 0; tx < T; tx++) {
        if (!stale[first + tx]) continue;
        head = Math.min(head, tx);
        tail = tx + 1;
      }
      if (head >= tail) continue;
      const near = (head * TILE) / 4;
      const past = Math.min(Q, (tail * TILE) / 4 + 2);
      for (let y = ty * TILE; y < (ty + 1) * TILE; y++) {
        // The swirl and the lighting are coarse, so take this row of each first.
        const gy = clamp((y + 0.5) / 4 - 0.5, 0, Q - 1.001);
        const j = gy | 0;
        const q = gy - j;
        for (let n = Math.max(0, near - 1), k = j * Q + n; n < past; n++, k++) {
          lineX[n] = ox[k] + (ox[k + Q] - ox[k]) * q;
          lineY[n] = oy[k] + (oy[k + Q] - oy[k]) * q;
          lineBlend[n] = blend[k] + (blend[k + Q] - blend[k]) * q;
          lineVeil[n] = veil[k] + (veil[k + Q] - veil[k]) * q;
          const lean = slope[k] + reflection[k];
          lineLean[n] = lean + (slope[k + Q] + reflection[k + Q] - lean) * q;
        }
        // A couple of pixels past the wall, for the edge to be trimmed smoothly.
        const from = Math.max(0, lo[y] - 2);
        const to = Math.min(W, hi[y] + 2);
        for (let tx = 0; tx < T; tx++) {
          const k = first + tx;
          if (!stale[k]) continue;
          (has[k] === 0 && !inkHas[k] ? bare : span)(y, Math.max(from, tx * TILE), Math.min(to, (tx + 1) * TILE));
        }
      }
      for (let tx = 0; tx < T; tx++) {
        const k = first + tx;
        if (!stale[k]) continue;
        stale[k] = 0;
        drift[k] = 0;
        for (let y = ty * (TILE / 4); y < (ty + 1) * (TILE / 4); y++) {
          for (let x = tx * (TILE / 4); x < (tx + 1) * (TILE / 4); x++) shown[y * Q + x] = slope[y * Q + x];
        }
      }
    }
  }

  function handState(): number[] {
    return [sx, sy, tx, ty, layer, way, turnAt, farthest, owed, speed, inked, endX, endY, drive ? 1 : 0, wasX, wasY, age, turned, turnSpan, turnY, lastLayerY];
  }

  function snapshot(): CupSnapshot {
    return {
      fields: [
        a.slice(), b.slice(), c.slice(), ox.slice(), oy.slice(), u.slice(), v.slice(),
        Float32Array.from(has),
        pressure.slice(), blend.slice(), veil.slice(), wave.slice(), previous.slice(), fold.slice(),
      ],
      hand: handState(),
      ink: inkSnapshot(),
    };
  }

  function snapshotView(): CupSnapshotView {
    return {
      fields: [a, b, c, ox, oy, u, v, has, pressure, blend, veil, wave, previous, fold],
      hand: handState(),
      ink: inkSnapshot(),
    };
  }

  function restore(s: CupSnapshot) {
    [a, b, c, ox, oy, u, v].forEach((f, i) => f.set(s.fields[i]));
    has.set(s.fields[7]);
    pressure.set(s.fields[8]);
    blend.set(s.fields[9]);
    veil.set(s.fields[10]);
    wave.set(s.fields[11]);
    previous.set(s.fields[12]);
    if (s.fields[13]) fold.set(s.fields[13]);
    else fold.fill(0);
    reflect();
    blend2.set(blend);
    veil2.set(veil);
    fold2.set(fold);
    inkRestore(s.ink);
    has2.set(has);
    painted = null;
    // The spare picture must match outside the wall, where nothing is carried.
    a2.set(a);
    b2.set(b);
    c2.set(c);
    ox2.set(ox);
    oy2.set(oy);
    for (let k = 0; k < wet; k++) {
      const q = cells[k];
      const f = faces[k];
      cu[q] = (u[f] + u[f + 1]) * 0.5;
      cv[q] = (v[q] + v[q + N]) * 0.5;
    }
    let wasDriven: number;
    [sx, sy, tx, ty, layer, way, turnAt, farthest, owed, speed, inked, endX, endY, wasDriven, wasX, wasY, age, turned] = s.hand;
    turnSpan = s.hand[18] ?? 0;
    turnY = s.hand[19] ?? sy;
    lastLayerY = s.hand[20] ?? sy;
    drive = wasDriven === 1;
    version++;
  }

  function surface(): CupSurface {
    return { size: W, coarse: N, a, b, c, ink, ox, oy, blend, veil, fold, wave, cu, cv, version };
  }

  return {
    setPitcher,
    press,
    pourTo,
    cutTo,
    etchTo: (x0, y0, x1, y1) => stroke(ETCH, x0, y0, x1, y1),
    nudgeTo: (x0, y0, x1, y1, touch) => stroke({ ...TIP, grip: TIP.grip * touch }, x0, y0, x1, y1),
    inkTo,
    inkSnapshot,
    inkRestore,
    inkShare,
    swirl,
    dimple,
    surface,
    flowing: () => speed > 0,
    settle,
    snapshot,
    snapshotView,
    restore,
    reset,
    foamAt,
    coverage,
    paint,
  };
}
