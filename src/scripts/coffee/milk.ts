/**
 * Milk on crema, seen from above, as a real surface flow. Pure arithmetic on
 * typed arrays: no page and no canvas, so it runs the same in a test.
 *
 * The flow is solved on a coarse grid and carries the picture on a fine one.
 * Milk falling in is a source that pushes what is there out of the way, and the
 * cut and the needle drag the surface directly. Coordinates run 0..1 across the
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
/** The picture is watched in tiles, so bare crema costs next to nothing. */
const TILE = 16;
const T = W / TILE;

/* The pour. Lengths are in cup widths and times in seconds. */
/** Surface the jug adds each second. */
const FLOW = 0.115;
/** Where fresh milk shows, and the spread of the push around it. */
const SPOUT = 0.028;
const SOURCE = 0.045;
/** Crema cleared round a new pour that lands on milk, to part the two. */
const MOAT = 0.062;
/**
 * How fast the falling milk carries the surface down the picture, and how
 * widely. A first pour sits and spreads. A wiggle, or a pour into milk that is
 * already there, is driven forward so the older milk curls round it.
 */
const PUSH = 0.23;
const DRIVE = 0.56;
const PUSH_REACH = 0.155;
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
const CUT: Tool = { wide: 0.075, long: 0.055, grip: 0.7, hair: 0.0042 };
const ETCH: Tool = { wide: 0.03, long: 0.028, grip: 0.9, hair: 0 };

const MILK = [251, 245, 233];
const GOLD = [211, 155, 86];
const LINE = [136, 78, 34];

export interface CupSnapshot {
  readonly fields: readonly Float32Array[];
  readonly hand: readonly number[];
}

export interface Cup {
  /** A new pour begins: it lands as the next layer. */
  press(x: number, y: number): void;
  /** The spout moves from its last spot to here over this time, pouring all the way. */
  pourTo(x: number, y: number, seconds: number): void;
  cutTo(x0: number, y0: number, x1: number, y1: number, seconds: number): void;
  etchTo(x0: number, y0: number, x1: number, y1: number): void;
  /** The hand is off: run the flow on. False once it is still. */
  settle(seconds: number): boolean;
  snapshot(): CupSnapshot;
  restore(s: CupSnapshot): void;
  reset(): void;
  foamAt(x: number, y: number): number;
  /** Share of the cup that is milk. */
  coverage(): number;
  paint(out: Uint8ClampedArray): void;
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
}
let fixed: Fixed | null = null;

function makeFixed(): Fixed {
  const lo = new Int16Array(W);
  const hi = new Int16Array(W);
  const crema = new Uint8ClampedArray(AREA * 3);
  const rim = new Float32Array(AREA);
  const half = W / 2;
  const colAt = new Uint8Array(W);
  const colPart = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const g = clamp((x + 0.5) / 4 - 0.5, 0, W / 4 - 1.001);
    colAt[x] = g | 0;
    colPart[x] = g - (g | 0);
  }
  for (let y = 0; y < W; y++) {
    const dy = (y + 0.5 - half) / half;
    const span = Math.sqrt(Math.max(0, 1 - dy * dy)) * half;
    lo[y] = Math.max(0, Math.ceil(half - span - 0.5));
    hi[y] = Math.min(W, Math.floor(half + span - 0.5) + 1);
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - half) / half;
      const i = y * W + x;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // Hazelnut with slow tiger mottling and a scatter of tiny bubbles.
      const stripe =
        Math.sin(dx * 11 + Math.cos(dy * 9) * 1.4) * 0.5 +
        Math.sin(dx * 7 - dy * 8 + Math.sin(ang * 3) * 0.8) * 0.5;
      const mottle = Math.sin(dx * 23 + Math.sin(dy * 17) * 2) * Math.sin(dy * 21 + Math.sin(dx * 13) * 2);
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = n - Math.floor(n);
      const speck = grain > 0.993 ? 30 : (grain - 0.5) * 7;
      crema[i * 3] = 162 + stripe * 17 + mottle * 11 + speck;
      crema[i * 3 + 1] = 90 + stripe * 12 + mottle * 7 + speck * 0.8;
      crema[i * 3 + 2] = 38 + stripe * 6 + mottle * 3 + speck * 0.5;
      rim[i] = clamp((r - 0.52) / 0.48, 0, 1) ** 1.3;
    }
  }
  return { lo, hi, colAt, colPart, crema, rim };
}

export function createCup(): Cup {
  const { lo, hi, colAt, colPart, crema, rim } = (fixed ??= makeFixed());
  const h = 1 / N;

  /* Flow: u on the upright faces between cells, v on the level ones. */
  const u = new Float32Array((N + 1) * N);
  const v = new Float32Array(N * (N + 1));
  const u0 = new Float32Array(u.length);
  const v0 = new Float32Array(v.length);
  const pressure = new Float32Array(N * N);
  const source = new Float32Array(N * N);
  const cu = new Float32Array(N * N);
  const cv = new Float32Array(N * N);
  const rowU = new Float32Array(N);
  const rowV = new Float32Array(N);
  const fluid = new Uint8Array(N * N);
  const openU = new Uint8Array(u.length);
  const openV = new Uint8Array(v.length);
  let wet = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      // A ring of solid cells stays all round, so neighbours never wrap.
      if (Math.hypot((i + 0.5) * h - 0.5, (j + 0.5) * h - 0.5) < 0.5 - h * 0.6) {
        fluid[j * N + i] = 1;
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
  /* Which layers each tile holds, one bit apiece, for each of the two pictures. */
  let has = new Uint8Array(T * T);
  let has2 = new Uint8Array(T * T);
  const want = new Uint8Array(T * T);
  let bits = 0;
  const redo = new Uint8Array(T);
  const lineX = new Float32Array(Q);
  const lineY = new Float32Array(Q);
  const lineLean = new Float32Array(Q);

  /* Scratch for the crema lines (at half size) and the lighting. */
  const H = W / 2;
  const seam = new Float32Array(H * H);
  const raw = new Float32Array(H * H);
  const foam = new Float32Array(Q * Q);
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
  /** How long this pour has run. */
  let age = 0;
  /** Whether this pour is being driven into older milk. */
  let drive = false;
  /** The fastest the flow is moving. Nothing to do while it is zero. */
  let speed = 0;
  /** Whether the stroke in hand has crossed milk, and where it ended. */
  let inked = false;
  let endX = -1;
  let endY = -1;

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
    has.fill(0);
    has2.fill(0);
    sx = sy = tx = ty = wasX = wasY = turnAt = farthest = 0.5;
    layer = 2;
    age = way = owed = speed = 0;
    drive = inked = false;
    endX = endY = -1;
  }
  reset();

  /** Value of a face grid at a point given in its own cell units. */
  function sample(g: Float32Array, wide: number, tall: number, x: number, y: number): number {
    x = clamp(x, 0, wide - 1.001);
    y = clamp(y, 0, tall - 1.001);
    const i = x | 0;
    const j = y | 0;
    const p = x - i;
    const q = y - j;
    const k = j * wide + i;
    const top = g[k] + (g[k + 1] - g[k]) * p;
    return top + (g[k + wide] + (g[k + wide + 1] - g[k + wide]) * p - top) * q;
  }

  /** The flow carries itself, then thins out. */
  function advectFlow() {
    u0.set(u);
    v0.set(v);
    const s = DT / h;
    const keep = Math.exp(-DT / DRAG);
    for (let j = 0; j < N; j++) {
      for (let i = 1; i < N; i++) {
        const f = j * (N + 1) + i;
        if (!openU[f]) continue;
        const k = j * N + i;
        const across = (v0[k] + v0[k - 1] + v0[k + N] + v0[k + N - 1]) * 0.25;
        let next = sample(u0, N + 1, N, i - u0[f] * s, j - across * s);
        next += VISCOSITY * (u0[f - 1] + u0[f + 1] + (j > 0 ? u0[f - N - 1] : u0[f]) + (j < N - 1 ? u0[f + N + 1] : u0[f]) - 4 * u0[f]);
        u[f] = next * keep;
      }
    }
    for (let j = 1; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const f = j * N + i;
        if (!openV[f]) continue;
        const k = j * (N + 1) + i;
        const across = (u0[k] + u0[k + 1] + u0[k - N - 1] + u0[k - N]) * 0.25;
        let next = sample(v0, N, N + 1, i - across * s, j - v0[f] * s);
        next += VISCOSITY * ((i > 0 ? v0[f - 1] : v0[f]) + (i < N - 1 ? v0[f + 1] : v0[f]) + v0[f - N] + v0[f + N] - 4 * v0[f]);
        v[f] = next * keep;
      }
    }
  }

  /** Make the flow spread exactly as much as the source asks, and no more. */
  function project() {
    for (let sweep = 0; sweep < SWEEPS * 2; sweep++) {
      const end = sweep & 1 ? wet : dark;
      for (let k = sweep & 1 ? dark : 0; k < end; k++) {
        const q = cells[k];
        const f = faces[k];
        // Solid cells stay at zero, so all four can be summed.
        const sum = pressure[q - 1] + pressure[q + 1] + pressure[q - N] + pressure[q + N];
        const spread = u[f + 1] - u[f] + v[q + N] - v[q] - source[q] * h;
        pressure[q] += OMEGA * ((sum - spread) * share[k] - pressure[q]);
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
      const each = FLOW / (h * h);
      for (let k = 0; k < wet; k++) {
        const q = cells[k];
        source[q] = (source[q] / total) * each - each / wet;
      }
    }

    const wantX = ((x1 - x0) / (DT * 2)) * CARRY;
    const wantY = ((y1 - y0) / (DT * 2)) * CARRY + (drive || way !== 0 ? DRIVE : PUSH * clamp(2 - age / 1.5, 0, 1));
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
        if (into >= 0) has[((y / TILE) | 0) * T + ((x / TILE) | 0)] |= 1 << into;
      }
    }
  }

  /**
   * Write pixel i of the spare picture from the point (x, y) of the current
   * one, keeping the edges of the milk crisp as it goes.
   */
  function carry(i: number, x: number, y: number) {
    x = x < 0 ? 0 : x > W - 1.001 ? W - 1.001 : x;
    y = y < 0 ? 0 : y > W - 1.001 ? W - 1.001 : y;
    const px = x | 0;
    const py = y | 0;
    const p = x - px;
    const q = y - py;
    const k = py * W + px;
    const w11 = p * q;
    const w10 = p - w11;
    const w01 = q - w11;
    const w00 = 1 - p - w01;
    let fa = a[k] * w00 + a[k + 1] * w10 + a[k + W] * w01 + a[k + W + 1] * w11;
    let fb = b[k] * w00 + b[k + 1] * w10 + b[k + W] * w01 + b[k + W + 1] * w11;
    let fc = c[k] * w00 + c[k + 1] * w10 + c[k + W] * w01 + c[k + W + 1] * w11;
    const m = fa + fb + fc;
    if (m < 0.004) {
      fa = fb = fc = 0;
    } else if (m < 0.999) {
      const crisp = m + SHARPEN * m * (1 - m) * (m - 0.5);
      // Where two pours meet, each pixel leans to whichever has more of it.
      const squares = fa * fa + fb * fb + fc * fc;
      const own = ((1 - UNMIX) * crisp) / m;
      const lean = (UNMIX * crisp) / squares;
      fa = fa * own + fa * fa * lean;
      fb = fb * own + fb * fb * lean;
      fc = fc * own + fc * fc * lean;
    } else if (fa < m && fb < m && fc < m) {
      const squares = fa * fa + fb * fb + fc * fc;
      const own = (1 - UNMIX) / m;
      const lean = UNMIX / squares;
      fa = fa * own + fa * fa * lean;
      fb = fb * own + fb * fb * lean;
      fc = fc * own + fc * fc * lean;
    }
    a2[i] = fa;
    b2[i] = fb;
    c2[i] = fc;
    if (fa > 0) bits |= 1;
    if (fb > 0) bits |= 2;
    if (fc > 0) bits |= 4;
  }

  /** How far the crema at quarter-size cell i has moved, taken from (x, y) there. */
  function swirl(i: number, x: number, y: number, dx: number, dy: number) {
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
    ox2[i] = ox[k] * w00 + ox[k + 1] * w10 + ox[k + Q] * w01 + ox[k + Q + 1] * w11 + dx;
    oy2[i] = oy[k] * w00 + oy[k + 1] * w10 + oy[k + Q] * w01 + oy[k + Q + 1] * w11 + dy;
  }

  /** The flow across one picture row, at pixel height y. */
  function rows(y: number) {
    const gy = clamp((y + 0.5) / PER - 0.5, 0, N - 1.001);
    const j = gy | 0;
    const q = gy - j;
    const s = DT * W;
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      rowU[i] = (cu[k] + (cu[k + N] - cu[k]) * q) * s;
      rowV[i] = (cv[k] + (cv[k + N] - cv[k]) * q) * s;
    }
  }

  function advectCrema() {
    const s = DT * W;
    for (let y = 0; y < Q; y++) {
      const j = Math.min(N - 1, y);
      const at = y * 4;
      // One cell past the wall each side, so nothing is read half carried.
      const left = Math.max(0, (Math.min(lo[at], lo[at + 3]) >> 2) - 1);
      const right = Math.min(Q, (Math.max(hi[at], hi[at + 3]) >> 2) + 2);
      for (let x = left; x < right; x++) {
        const k = j * N + x;
        const dx = cu[k] * s;
        const dy = cv[k] * s;
        swirl(y * Q + x, x - dx / 4, y - dy / 4, -dx, -dy);
      }
    }
    let t = ox; ox = ox2; ox2 = t;
    t = oy; oy = oy2; oy2 = t;
  }

  /** Whether a tile or any neighbour of it holds milk. */
  function mark() {
    for (let ty = 0; ty < T; ty++) {
      for (let tx = 0; tx < T; tx++) {
        let found = 0;
        for (let j = Math.max(0, ty - 1); j <= Math.min(T - 1, ty + 1); j++) {
          for (let i = Math.max(0, tx - 1); i <= Math.min(T - 1, tx + 1); i++) found |= has[j * T + i];
        }
        want[ty * T + tx] = found;
      }
    }
  }

  function advectPicture() {
    mark();
    for (let ty = 0; ty < T; ty++) {
      const first = ty * T;
      // A tile is redone if milk could reach it, or the spare still has some.
      for (let tx = 0; tx < T; tx++) redo[tx] = want[first + tx] | has2[first + tx] ? 1 : 0;
      for (let tx = 0; tx < T; tx++) if (redo[tx]) has2[first + tx] = 0;
      for (let y = ty * TILE; y < (ty + 1) * TILE; y++) {
        rows(y);
        for (let tx = 0; tx < T; tx++) {
          if (!redo[tx]) continue;
          bits = 0;
          const end = Math.min(hi[y], (tx + 1) * TILE);
          for (let x = Math.max(lo[y], tx * TILE); x < end; x++) {
            let gx = (x + 0.5) / PER - 0.5;
            gx = gx < 0 ? 0 : gx > N - 1.001 ? N - 1.001 : gx;
            const n = gx | 0;
            const p = gx - n;
            const dx = rowU[n] + (rowU[n + 1] - rowU[n]) * p;
            const dy = rowV[n] + (rowV[n + 1] - rowV[n]) * p;
            carry(y * W + x, x - dx, y - dy);
          }
          has2[first + tx] |= bits;
        }
      }
    }
    let t = a; a = a2; a2 = t;
    t = b; b = b2; b2 = t;
    t = c; c = c2; c2 = t;
    const flags = has; has = has2; has2 = flags;
    advectCrema();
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
    advectFlow();
    if (pouring) fall(fromX, fromY, sx, sy);
    else source.fill(0);
    project();
    if (!pouring && speed < STILL) {
      u.fill(0);
      v.fill(0);
      cu.fill(0);
      cv.fill(0);
      pressure.fill(0);
      speed = 0;
      return;
    }
    advectPicture();
    if (pouring) lay(x0, y0, sx, sy, SPOUT, 1);
  }

  /** Each change of direction in a wiggle pours the next layer. */
  function turn() {
    if (way === 0) {
      if (Math.abs(sx - turnAt) > 0.035) {
        way = Math.sign(sx - turnAt);
        farthest = sx;
      }
    } else if ((sx - farthest) * way > 0) {
      farthest = sx;
    } else if ((farthest - sx) * way > 0.02) {
      way = -way;
      turnAt = farthest;
      farthest = sx;
      layer = (layer + 1) % 3;
    }
  }

  function press(x: number, y: number) {
    sx = tx = wasX = clamp(x, 0, 1);
    sy = ty = wasY = clamp(y, 0, 1);
    turnAt = farthest = sx;
    way = 0;
    owed = 0;
    age = 0;
    layer = (layer + 1) % 3;
    drive = holding(0.02);
    if (drive) lay(sx, sy, sx, sy, MOAT, 1, -1);
    lay(sx, sy, sx, sy, SPOUT, 1);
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
    const fromX = tx;
    const fromY = ty;
    const toX = clamp(x, 0, 1);
    const toY = clamp(y, 0, 1);
    const before = owed;
    owed += Math.max(0, seconds);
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

  /*
   * A tool tip moving through the surface. The push comes from a stream
   * function, so it goes round the tip and gathers nothing up.
   */
  const pathX = new Float64Array(6);
  const pathY = new Float64Array(6);

  function drag(tool: Tool, x0: number, y0: number, x1: number, y1: number) {
    const ax = x0 * W - 0.5;
    const ay = y0 * W - 0.5;
    const length = Math.hypot(x1 - x0, y1 - y0) * W;
    if (length < 1e-6) return;
    const ex = ((x1 - x0) * W) / length;
    const ey = ((y1 - y0) * W) / length;
    const wide = tool.wide * W;
    const long = tool.long * W;
    const reach = Math.max(wide * FAR, long * 1.9);
    // At most two pixels a step, and a few steps to each resampling of the picture.
    const steps = Math.ceil(length / 2);
    const size = length / steps;
    const strength = size * tool.grip;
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
      const top = Math.max(0, Math.floor(Math.min(pathY[0], by) - reach));
      const bottom = Math.min(W - 1, Math.ceil(Math.max(pathY[0], by) + reach));
      const left = Math.floor(Math.min(pathX[0], bx) - reach);
      const right = Math.ceil(Math.max(pathX[0], bx) + reach);
      for (let y = top; y <= bottom; y++) {
        const end = Math.min(hi[y], right + 1);
        for (let x = Math.max(left, lo[y]); x < end; x++) {
          const i = y * W + x;
          // Trace this pixel back through the steps, newest first.
          let px = x;
          let py = y;
          for (let n = count - 1; n >= 0; n--) {
            const rx = px - pathX[n];
            const ry = py - pathY[n];
            const along = (rx * ex + ry * ey) / long;
            const across = (ry * ex - rx * ey) / wide;
            const off = Math.abs(across);
            const d = along * along + off;
            if (d >= FAR) continue;
            // Peaked along the path, so the milk comes to a point there.
            const push = strength * FALL[(d * (512 / FAR)) | 0];
            const forward = push * (1 - off);
            const side = push * 2 * along * across * (wide / long);
            px -= forward * ex - side * ey;
            py -= forward * ey + side * ex;
          }
          if (Math.abs(px - x) + Math.abs(py - y) < 0.02) {
            a2[i] = a[i];
            b2[i] = b[i];
            c2[i] = c[i];
          } else {
            carry(i, px, py);
          }
          if (!((x | y) & 3)) swirl((y >> 2) * Q + (x >> 2), px / 4, py / 4, px - x, py - y);
        }
      }
      for (let y = top; y <= bottom; y++) {
        const end = Math.min(hi[y], right + 1);
        for (let x = Math.max(left, lo[y]); x < end; x++) {
          const i = y * W + x;
          a[i] = a2[i];
          b[i] = b2[i];
          c[i] = c2[i];
          const held = (a[i] > 0 ? 1 : 0) | (b[i] > 0 ? 2 : 0) | (c[i] > 0 ? 4 : 0);
          if (held) {
            const tile = ((y / TILE) | 0) * T + ((x / TILE) | 0);
            has[tile] |= held;
            has2[tile] |= held;
          }
          if (!((x | y) & 3)) {
            const k = (y >> 2) * Q + (x >> 2);
            ox[k] = ox2[k];
            oy[k] = oy2[k];
          }
        }
      }
      // The thin stream leaves a hair of milk once it has crossed some.
      if (tool.hair) {
        const i = clamp(Math.round(by), 0, W - 1) * W + clamp(Math.round(bx), 0, W - 1);
        const hx = (bx + 0.5) / W;
        const hy = (by + 0.5) / W;
        if (inked) lay((pathX[0] + 0.5) / W, (pathY[0] + 0.5) / W, hx, hy, tool.hair, 0.85);
        else if (a[i] + b[i] + c[i] > 0.6) inked = true;
      }
    }
  }

  function stroke(tool: Tool, x0: number, y0: number, x1: number, y1: number) {
    // A stroke that starts where the last one ended carries it on.
    if (Math.abs(x0 - endX) + Math.abs(y0 - endY) > 1e-6) inked = false;
    drag(tool, x0, y0, x1, y1);
    endX = x1;
    endY = y1;
  }

  function settle(seconds: number): boolean {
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

  /** A soft height for the foam, and from it how each part catches the light. */
  function light() {
    for (let y = 0; y < Q; y++) {
      for (let x = 0; x < Q; x++) {
        const k = y * 4 * W + x * 4;
        foam[y * Q + x] = (total(k + W + 1) + total(k + W + 3) + total(k + 3 * W + 1) + total(k + 3 * W + 3)) * 0.25;
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < Q; y++) {
        for (let x = 0; x < Q; x++) {
          const k = y * Q + x;
          soft[k] = (foam[x > 1 ? k - 2 : k] + foam[x > 0 ? k - 1 : k] + foam[k] + foam[x < Q - 1 ? k + 1 : k] + foam[x < Q - 2 ? k + 2 : k]) * 0.2;
        }
      }
      for (let y = 0; y < Q; y++) {
        for (let x = 0; x < Q; x++) {
          const k = y * Q + x;
          foam[k] = (soft[y > 1 ? k - 2 * Q : k] + soft[y > 0 ? k - Q : k] + soft[k] + soft[y < Q - 1 ? k + Q : k] + soft[y < Q - 2 ? k + 2 * Q : k]) * 0.2;
        }
      }
    }
    for (let y = 0; y < Q; y++) {
      for (let x = 0; x < Q; x++) {
        const k = y * Q + x;
        const upLeft = foam[(y > 1 ? k - 2 * Q : k) - (x > 1 ? 2 : 0)];
        const downRight = foam[(y < Q - 2 ? k + 2 * Q : k) + (x < Q - 2 ? 2 : 0)];
        // Rising towards the lower right faces the light.
        slope[k] = downRight - upLeft;
      }
    }
  }

  /** Marks where two pours come within a few pixels of each other. */
  function seams() {
    raw.fill(0);
    seam.fill(0);
    mark();
    const A = a;
    const B = b;
    const C = c;
    const far = SEAM * W;
    const near = SEAM - 1;
    const nearRow = near * W;
    for (let ty = 0; ty < T; ty++) {
      for (let tx = 0; tx < T; tx++) {
        const found = want[ty * T + tx];
        // One layer alone has no line to draw.
        if ((found & (found - 1)) === 0) continue;
        for (let y = Math.max(SEAM + 1, ty * TILE); y < Math.min(W - SEAM - 1, (ty + 1) * TILE); y += 2) {
          const end = Math.min(hi[y], W - SEAM - 1, (tx + 1) * TILE);
          for (let x = Math.max(lo[y], SEAM + 1, tx * TILE); x < end; x += 2) {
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
            if (second > 0.6) raw[(y >> 1) * H + (x >> 1)] = smooth(0.6, 2.8, second);
          }
        }
      }
    }
    for (let y = 1; y < H - 1; y++) {
      for (let k = y * H + 1, end = k + H - 2; k < end; k++) {
        const across = raw[k - 1] + raw[k + 1] + raw[k - H] + raw[k + H];
        const corner = raw[k - H - 1] + raw[k - H + 1] + raw[k + H - 1] + raw[k + H + 1];
        seam[k] = (raw[k] * 4 + across * 2 + corner) / 16;
      }
    }
  }

  function paint(out: Uint8ClampedArray) {
    light();
    seams();
    const A = a;
    const B = b;
    const C = c;
    const movedX = ox;
    const movedY = oy;
    for (let y = 0; y < W; y++) {
      // The swirl and the lighting are coarse, so take this row of each first.
      const gy = clamp((y + 0.5) / 4 - 0.5, 0, Q - 1.001);
      const j = gy | 0;
      const q = gy - j;
      for (let n = 0, k = j * Q; n < Q; n++, k++) {
        lineX[n] = movedX[k] + (movedX[k + Q] - movedX[k]) * q;
        lineY[n] = movedY[k] + (movedY[k + Q] - movedY[k]) * q;
        lineLean[n] = slope[k] + (slope[k + Q] - slope[k]) * q;
      }
      // A couple of pixels past the wall, for the edge to be trimmed smoothly.
      const end = Math.min(W, hi[y] + 2);
      for (let x = Math.max(0, lo[y] - 2); x < end; x++) {
        const i = y * W + x;
        const o = i * 4;
        out[o + 3] = 255;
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
          let srcX = (x + lineX[n] + (lineX[n + 1] - lineX[n]) * p + 0.5) | 0;
          let srcY = (y + lineY[n] + (lineY[n + 1] - lineY[n]) * p + 0.5) | 0;
          srcX = srcX < 0 ? 0 : srcX > W - 1 ? W - 1 : srcX;
          srcY = srcY < 0 ? 0 : srcY > W - 1 ? W - 1 : srcY;
          s = (srcY * W + srcX) * 3;
          r = crema[s] - edge * 94;
          g = crema[s + 1] - edge * 63;
          bl = crema[s + 2] - edge * 29;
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
        // The crema line between pours, softened, warm at its edges and
        // showing the grain of the crema it stands for.
        if (m > 0.2) {
          const hx = x * 0.5 - 0.5;
          const hy = y * 0.5 - 0.5;
          const ix = hx > 0 ? hx | 0 : 0;
          const iy = hy > 0 ? hy | 0 : 0;
          const fx = hx - ix;
          const fy = hy - iy;
          const z = iy * H + ix;
          const upper = seam[z] + (seam[z + 1] - seam[z]) * fx;
          const line = upper + (seam[z + H] + (seam[z + H + 1] - seam[z + H]) * fx - upper) * fy;
          if (line > 0) {
            const warm = Math.min(1, line * 2.2) * 0.75 * smooth(0.2, 0.6, m);
            r += (GOLD[0] - r) * warm;
            g += (GOLD[1] - g) * warm;
            bl += (GOLD[2] - bl) * warm;
            const dark = smooth(0.25, 0.9, line) * 0.9 * smooth(0.2, 0.6, m);
            r += (LINE[0] + (crema[s] - 162) * 0.8 - r) * dark;
            g += (LINE[1] + (crema[s + 1] - 90) * 0.8 - g) * dark;
            bl += (LINE[2] + (crema[s + 2] - 38) * 0.8 - bl) * dark;
          }
        }
        const lift = (lineLean[n] + (lineLean[n + 1] - lineLean[n]) * p) * (m > 0.5 ? 26 : 22);
        out[o] = r + lift;
        out[o + 1] = g + lift;
        out[o + 2] = bl + lift * 1.1;
      }
    }
  }

  function snapshot(): CupSnapshot {
    return {
      fields: [a, b, c, ox, oy, u, v, Float32Array.from(has), pressure].map((f) => f.slice()),
      hand: [sx, sy, tx, ty, layer, way, turnAt, farthest, owed, speed, inked ? 1 : 0, endX, endY, drive ? 1 : 0, wasX, wasY, age],
    };
  }

  function restore(s: CupSnapshot) {
    [a, b, c, ox, oy, u, v].forEach((f, i) => f.set(s.fields[i]));
    has.set(s.fields[7]);
    pressure.set(s.fields[8]);
    has2.set(has);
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
    let wasInked: number;
    let wasDriven: number;
    [sx, sy, tx, ty, layer, way, turnAt, farthest, owed, speed, wasInked, endX, endY, wasDriven, wasX, wasY, age] = s.hand;
    inked = wasInked === 1;
    drive = wasDriven === 1;
  }

  return {
    press,
    pourTo,
    cutTo,
    etchTo: (x0, y0, x1, y1) => stroke(ETCH, x0, y0, x1, y1),
    settle,
    snapshot,
    restore,
    reset,
    foamAt,
    coverage,
    paint,
  };
}
