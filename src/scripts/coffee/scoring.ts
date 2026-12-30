/**
 * How a served cup is judged: from the picture alone, against what was ordered.
 * Each pixel is milk or crema by its brightness, the drawing's own centre line
 * is found by folding it in half, and the shapes are measured about that line,
 * so a pour that sits off centre or leans a little still counts. Pure, so it is
 * tested without a page.
 */

import type { Order } from './guides';

export type Design = Exclude<Order, 'free'>;

export type Kind =
  /** No milk at all, or a splash. */
  | 'empty' | 'barely'
  /** More milk than coffee. */
  | 'flood'
  /** Plainly a design, but not the one ordered. */
  | 'other'
  /** Milk with none of the features asked for, some of them, or all. */
  | 'wild' | 'close' | 'nailed';

export interface Verdict {
  stars: 1 | 2 | 3;
  kind: Kind;
  quip: string;
  feedback?: string;
}

/** What can be measured of a drawing. */
export interface Features {
  /** Share of the cup that is milk. */
  milk: number;
  /** Signed distance of the milk centroid from the cup centre in cup widths. */
  offset: readonly [number, number];
  /** How much milk has a matching amount on the other side of its row. */
  balance: number;
  /** Width divided by height after removing the tilt. */
  aspect: number;
  /** Share of milk in pools large enough to be intentional strokes. */
  coherent: number;
  /** Share of the milk that is in the largest piece. */
  main: number;
  /** Depth of the dip in the top edge, as a share of the height. */
  dip: number;
  /** Width just above the bottom, as a share of the widest. */
  point: number;
  /** Most milk bands met going down beside the centre line. */
  bands: number;
  /** Crema lines met going down one side, the lesser of the two sides. */
  lines: number;
  /** Share of the lower half with a crema line between milk down the middle. */
  stem: number;
  /** Length of the milk's edge for its area. A round pool is 1. */
  detail: number;
  /** Bear ears in the foam and details drawn onto that foam. */
  ears: boolean;
  /** A ring of distinct petals and a separate central bloom. */
  petals: boolean;
  centre: boolean;
  face?: ReturnType<typeof faceMarks>;
}

/** Brighter than this is milk. */
const MILK = 190;

/** The milk in the picture, one byte a pixel, inside the wall only. */
function milkMask(data: Uint8ClampedArray, size: number) {
  const mask = new Uint8Array(size * size);
  const half = size / 2;
  let milk = 0;
  let inside = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (Math.hypot(x + 0.5 - half, y + 0.5 - half) > half * 0.97) continue;
      inside++;
      const o = (y * size + x) * 4;
      if (data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11 > MILK) {
        mask[y * size + x] = 1;
        milk++;
        sumX += x + 0.5 - half;
        sumY += y + 0.5 - half;
      }
    }
  }
  const scale = size * Math.max(milk, 1);
  return { mask, share: milk / inside, count: milk, offset: [sumX / scale, sumY / scale] as const };
}

/** Keep the two smaller pools above the face distinct from the face itself. */
function pieces(mask: Uint8Array, size: number, total: number, axis: Axis) {
  const seen = new Uint8Array(mask.length);
  const stack = new Int32Array(mask.length);
  const angles: number[] = [];
  let centre = false;
  let best = 0;
  let coherent = 0;
  let left = false;
  let right = false;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let top = 0;
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const i = stack[--top];
      count++;
      const x = i % size;
      sumX += x;
      sumY += Math.floor(i / size);
      if (x > 0) {
        const n = i - 1;
        if (mask[n] && !seen[n]) { seen[n] = 1; stack[top++] = n; }
      }
      if (x < size - 1) {
        const n = i + 1;
        if (mask[n] && !seen[n]) { seen[n] = 1; stack[top++] = n; }
      }
      if (i >= size) {
        const n = i - size;
        if (mask[n] && !seen[n]) { seen[n] = 1; stack[top++] = n; }
      }
      if (i + size < mask.length) {
        const n = i + size;
        if (mask[n] && !seen[n]) { seen[n] = 1; stack[top++] = n; }
      }
    }
    best = Math.max(best, count);
    if (count >= total * 0.005) coherent += count;
    if (count < total * 0.02) continue;
    const dx = sumX / count - axis.x;
    const dy = sumY / count - axis.y;
    if (Math.hypot(dx, dy) < 0.115 * size) centre ||= count <= total * 0.23;
    else angles.push(Math.atan2(dy, dx));
    if (count > total * 0.23) continue;
    if (dy * axis.cos - dx * axis.sin < -0.09 * size) {
      const u = dx * axis.cos + dy * axis.sin;
      if (u < -0.09 * size) left = true;
      if (u > 0.09 * size) right = true;
    }
  }
  const main = best / total;
  // Separate pools should wrap around the centre, not line up along a stem.
  angles.sort((a, b) => a - b);
  const petals = angles.length >= 5 && main < 0.36 && angles.every((a, i) =>
    (angles[i + 1] ?? angles[0] + Math.PI * 2) - a < 2.1);
  return { main, coherent: coherent / total, ears: main > 0.5 && left && right, petals, centre };
}

/**
 * Compare the two renders so natural crema lines never become cocoa. Count
 * only marks on milk in the drawing's own coordinates. A stripe across the
 * face does not count as two eyes, nor does a muzzle arch count as a nose.
 */
function faceMarks(mask: Uint8Array, size: number, axis: Axis, plain: Uint8ClampedArray, drawn: Uint8ClampedArray) {
  const ears = [0, 0];
  const eyes = [0, 0];
  const muzzle = [0, 0];
  const smile = [0, 0];
  let bridge = 0;
  let nose = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || plain[4 * i + 1] - drawn[4 * i + 1] < 50) continue;
    const dx = i % size - axis.x;
    const dy = Math.floor(i / size) - axis.y;
    const u = (dx * axis.cos + dy * axis.sin) / size;
    const v = (dy * axis.cos - dx * axis.sin) / size;
    const x = Math.abs(u);
    const side = u > 0 ? 1 : 0;
    if (v < -0.105 && x > 0.12) ears[side]++;
    if (v > -0.085 && v < 0.035) {
      if (x > 0.045 && x < 0.17) eyes[side]++;
      if (x < 0.035) bridge++;
    }
    if (x > 0.108 && x < 0.215 && v > 0.075 && v < 0.255) muzzle[side]++;
    if (x > 0.03 && x < 0.095 && v > 0.116 && v < 0.22) smile[side]++;
    if (x < 0.036 && v > 0.08 && v < 0.133) nose++;
  }
  const dot = size * size * 0.00032;
  return {
    earMarks: Math.min(...ears) >= dot,
    eyes: Math.min(...eyes) >= dot && bridge < dot,
    muzzle: Math.min(...muzzle) >= dot,
    nose: nose >= dot,
    smile: Math.min(...smile) >= dot * 0.5,
  };
}

interface Axis {
  /** A point on the centre line, and the way it leans. */
  x: number;
  y: number;
  cos: number;
  sin: number;
}

/** The line the milk folds over on to itself best, leaning no more than 16 degrees. */
function centreLine(mask: Uint8Array, size: number): Axis {
  const points: number[] = [];
  const step = 4;
  let cx = 0;
  let cy = 0;
  for (let y = 1; y < size; y += step) {
    for (let x = 1; x < size; x += step) {
      if (!mask[y * size + x]) continue;
      points.push(x, y);
      cx += x;
      cy += y;
    }
  }
  const n = points.length / 2 || 1;
  cx /= n;
  cy /= n;

  let best: Axis = { x: cx, y: cy, cos: 1, sin: 0 };
  let score = -Infinity;
  for (let degrees = -16; degrees <= 16; degrees += 4) {
    const cos = Math.cos((degrees * Math.PI) / 180);
    const sin = Math.sin((degrees * Math.PI) / 180);
    for (let shift = -0.05; shift <= 0.0501; shift += 0.0125) {
      const off = shift * size;
      let hit = 0;
      for (let i = 0; i < points.length; i += 2) {
        const dx = points[i] - cx;
        const dy = points[i + 1] - cy;
        const u = dx * cos + dy * sin;
        const v = dy * cos - dx * sin;
        const m = 2 * off - u;
        const x = Math.round(cx + m * cos - v * sin);
        const y = Math.round(cy + m * sin + v * cos);
        if (x >= 0 && y >= 0 && x < size && y < size && mask[y * size + x]) hit++;
      }
      // Upright and on the middle of the milk, unless leaning is clearly better.
      const value = hit / n - Math.abs(degrees) * 0.0012 - Math.abs(shift) * 0.1;
      if (value > score) {
        score = value;
        best = { x: cx + off * cos, y: cy + off * sin, cos, sin };
      }
    }
  }
  return best;
}

/** The drawing turned upright, with its centre line down the middle column. */
function upright(mask: Uint8Array, size: number, axis: Axis) {
  let reach = 1;
  let top = Infinity;
  let bottom = -Infinity;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!mask[y * size + x]) continue;
      const u = (x - axis.x) * axis.cos + (y - axis.y) * axis.sin;
      const v = (y - axis.y) * axis.cos - (x - axis.x) * axis.sin;
      reach = Math.max(reach, Math.abs(u));
      top = Math.min(top, v);
      bottom = Math.max(bottom, v);
    }
  }
  const half = Math.ceil(reach);
  const wide = half * 2 + 1;
  const tall = Math.max(1, Math.round(bottom - top) + 1);
  const grid = new Uint8Array(wide * tall);
  for (let row = 0; row < tall; row++) {
    for (let col = 0; col < wide; col++) {
      const u = col - half;
      const v = top + row;
      const x = Math.round(axis.x + u * axis.cos - v * axis.sin);
      const y = Math.round(axis.y + u * axis.sin + v * axis.cos);
      if (x >= 0 && y >= 0 && x < size && y < size) grid[row * wide + col] = mask[y * size + x];
    }
  }
  return { grid, half, wide, tall };
}

export function measure(data: Uint8ClampedArray, size: number, withInk?: Uint8ClampedArray): Features {
  const { mask, share, count, offset } = milkMask(data, size);
  const none: Features = { milk: share, offset, coherent: 0, aspect: 0, balance: 0, main: 0, dip: 0, point: 1, bands: 0, lines: 0, stem: 0, detail: 0, ears: false, petals: false, centre: false };
  if (share < 0.01) return none;

  let edge = 0;
  for (let i = size; i < mask.length - size; i++) {
    if (mask[i] && (!mask[i - 1] || !mask[i + 1] || !mask[i - size] || !mask[i + size])) edge++;
  }
  const axis = centreLine(mask, size);
  const { grid, half, wide, tall } = upright(mask, size, axis);
  const at = (u: number, row: number) => grid[row * wide + half + u];

  /** Separate stretches of milk going down one column. */
  const runs = (u: number, least: number) => {
    let found = 0;
    let length = 0;
    let gap = 2;
    for (let row = 0; row < tall; row++) {
      if (at(u, row)) {
        if (++length === least && gap >= 2) {
          found++;
          gap = 0;
        }
        if (length >= least) gap = 0;
      } else {
        length = 0;
        gap++;
      }
    }
    return found;
  };
  /** The most stretches any column in this part of one side meets. */
  const most = (from: number, to: number, side: 1 | -1, least: number) => {
    const seen: number[] = [];
    for (let u = Math.round(from * half); u <= to * half; u += 2) seen.push(runs(u * side, least));
    seen.sort((a, b) => b - a);
    // Not the single best column, which may only be catching a ragged edge.
    return seen[Math.min(2, seen.length - 1)] ?? 0;
  };

  const band = Math.max(3, Math.round(tall * 0.035));
  const bands = Math.max(most(0.03, 0.3, 1, band), most(0.03, 0.3, -1, band));
  const lines = Math.max(0, Math.min(most(0.1, 0.7, 1, 2), most(0.1, 0.7, -1, 2)) - 1);

  // The dip: how much lower the top edge is in the middle than on the shoulders.
  const first = (u: number) => {
    let row = 0;
    while (row < tall && !at(u, row)) row++;
    return row;
  };
  let middle = 0;
  for (let u = Math.round(-0.1 * half); u <= 0.1 * half; u++) {
    const row = first(u);
    if (row < tall * 0.5) middle = Math.max(middle, row);
  }
  const shoulder = (side: 1 | -1) => {
    let high = tall;
    for (let u = Math.round(0.15 * half); u <= 0.75 * half; u++) high = Math.min(high, first(u * side));
    return high;
  };
  const dip = (middle - Math.max(shoulder(1), shoulder(-1))) / tall;

  /** From the leftmost milk in a row to the rightmost. */
  const span = (row: number) => {
    let a = -half;
    let b = half;
    while (a <= half && !at(a, row)) a++;
    while (b > a && !at(b, row)) b--;
    return a <= half ? b - a : 0;
  };
  let widest = 1;
  // Compare row masses instead of exact mirrored pixels. In a rosetta the
  // opposite leaves are staggered, even when the hand is perfectly steady.
  let matched = 0;
  let total = 0;
  for (let row = 0; row < tall; row++) {
    widest = Math.max(widest, span(row));
    let left = 0;
    let right = 0;
    for (let u = 1; u <= half; u++) {
      left += at(-u, row);
      right += at(u, row);
    }
    matched += 2 * Math.min(left, right);
    total += left + right;
  }
  const point = span(Math.floor(tall * 0.92)) / widest;

  const near = Math.min(half, Math.max(4, Math.round(half * 0.08)));
  const flank = Math.round(half * 0.35);
  let rows = 0;
  let split = 0;
  for (let row = Math.floor(tall * 0.45); row < tall * 0.9; row++) {
    rows++;
    for (let u = -near; u <= near; u++) {
      if (at(u, row)) continue;
      let left = false;
      let right = false;
      for (let d = 1; d <= flank && !(left && right); d++) {
        if (u - d >= -half && at(u - d, row)) left = true;
        if (u + d <= half && at(u + d, row)) right = true;
      }
      if (left && right) {
        split++;
        break;
      }
    }
  }

  return {
    milk: share,
    ...pieces(mask, size, count, axis),
    offset,
    aspect: widest / tall,
    balance: matched / Math.max(1, total),
    face: withInk ? faceMarks(mask, size, axis, data, withInk) : undefined,
    dip,
    point,
    bands,
    lines,
    stem: rows ? split / rows : 0,
    detail: edge / (2 * Math.sqrt(Math.PI * count)),
  };
}

/** The features each design is known by. All of them make it plain. */
const MARKS: Record<Design, (f: Features) => boolean[]> = {
  flower: (f) => [f.petals, f.centre],
  bear: (f) => [f.ears, !!f.face?.earMarks, !!f.face?.eyes, !!f.face?.muzzle, !!f.face?.nose, !!f.face?.smile],
  heart: (f) => [f.main > 0.9 && f.lines <= 1 && f.bands <= 2, f.dip > 0.025, f.point < 0.5],
  tulip: (f) => [f.bands >= 3 && f.lines < 4 && !f.petals, f.stem > 0.5],
  rosetta: (f) => [f.lines >= 4, f.stem > 0.5],
};

/** What the drawing plainly is, if anything. */
function seen(f: Features): Design | null {
  return (['bear', 'rosetta', 'flower', 'tulip', 'heart'] as const).find((design) => MARKS[design](f).every(Boolean)) ?? null;
}

/** What to try when a design is nearly there, by the first feature missing. */
const NEXT: Record<Design, readonly string[]> = {
  flower: ['Lift between petals and work around the circle.', 'Add one small bloom in the middle.'],
  bear: [
    'Add two small ears above the big round face.',
    'Draw a cocoa curve inside each ear.',
    'Give the bear two little sleepy eyes.',
    'Draw a big arch for the muzzle.',
    'Dot a cocoa nose just above the smile.',
    'Finish with a little smile under the nose.',
  ],
  heart: [
    'Close. Keep the jug still in one spot.',
    'Close. Lift and cut straight down through the top.',
    'Close. Finish the cut past the bottom edge.',
  ],
  tulip: ['Close. Three separate pours, each a bit higher.', 'Close. Finish with one cut down the middle.'],
  rosetta: ['Close. Wiggle wider and faster on the way up.', 'Close. Finish with one cut down the middle.'],
};

const NAILED: Record<Order, string> = {
  flower: 'Freshly picked. No vase required.',
  bear: 'A sleepy little bear. Let him have the coffee.',
  heart: 'That is a heart. Somebody likes you.',
  tulip: 'A real tulip. Scout is impressed.',
  rosetta: 'A proper rosetta. Frame it, then drink it.',
  free: 'No rules, and it shows. Nicely.',
};

/** A share of the cup drawn on that is plainly a drawing and not a slip. */
const DRAWN = 0.004;
const DREW = 'You drew on it. Now nobody can drink it.';

/**
 * `data` is the milk without any drawing, so lines on a heart leave it a heart.
 * `ink` is the share of the cup drawn on. For the bear, `withInk` is
 * the same picture with drawing enabled.
 */
export function score(data: Uint8ClampedArray, size: number, order: Order, ink = 0, withInk?: Uint8ClampedArray): Verdict {
  const f = measure(data, size, withInk);
  const drawn = ink > DRAWN;
  const [x,y] = f.offset;
  const distance = Math.hypot(x,y);
  const direction = Math.abs(x) >= Math.abs(y) ? x > 0 ? 'left' : 'right' : y > 0 ? 'up' : 'down';
  const say = (stars: 1 | 2 | 3, kind: Kind, quip: string): Verdict => {
    if (f.milk < .045 || f.milk > .72) return {stars,kind,quip};
    const coverage = Math.round(f.milk * 100) + '% foam';
    const advice = distance > .105 ? `Shift the pour ${direction} a little.`
      : order !== 'free' && order !== 'flower' && f.balance < .72 ? 'Keep the left and right strokes even.'
      : 'Centered in the cup.';
    return {stars,kind,quip,feedback: coverage + ' · ' + advice};
  };

  if (drawn && order === 'free') return say(3, 'nailed', DREW);

  if (f.milk < 0.01) return say(1, 'empty', 'Straight espresso. Bold choice.');
  if (f.milk < 0.045) return say(1, 'barely', 'A whisper of milk. Hold a bit longer.');
  if (f.milk > 0.72) return say(1, 'flood', 'That is mostly a glass of milk.');

  // Fine flecks can generate many edges without forming any connected strokes.
  if (f.coherent < .55) return say(1, 'wild', 'Hold lower and let the foam join up.');
  const made = seen(f);
  if (distance > .21 && (made === order || order === 'free')) {
    return say(2, 'close', 'Leave a little more crema around the edge.');
  }
  if (order === 'free') {
    if (made || (f.milk > 0.08 && f.milk < 0.65 && f.detail > 1.5 && f.coherent > .85 && f.balance > .42)) return say(3, 'nailed', NAILED.free);
    return say(2, 'close', 'Tidy. Try a cut or some etching.');
  }
  if (made === order) return say(3, 'nailed', drawn && order !== 'bear' ? DREW : NAILED[order]);
  if (made) return say(2, 'other', `Ordered a ${order}, got a ${made}. Still drinking it.`);

  const marks = MARKS[order](f);
  if (!marks.some(Boolean)) return say(1, 'wild', NEXT[order][0]);
  return say(2, 'close', NEXT[order][marks.indexOf(false)]);
}
