import type { LoafStroke, NormPoint, StrokeDepth } from './types';

export const MAX_LOAF_STROKES = 6;
export const MAX_STROKE_POINTS = 16;
export const LOAF_ELLIPSE_RADIUS = 0.94;

export type StencilId = 'three_ray_sun' | 'wheat_ear' | 'cross_slash' | 'spiral';

export interface StencilDef {
  id: StencilId;
  label: string;
  strokes: LoafStroke[];
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Clamps a normalized loaf coordinate into the usable ellipse (default radius 0.94). */
export function clampToLoafEllipse(pt: NormPoint, radius = LOAF_ELLIPSE_RADIUS): NormPoint {
  const x = Number.isFinite(pt[0]) ? pt[0] : 0;
  const y = Number.isFinite(pt[1]) ? pt[1] : 0;
  const dist = Math.hypot(x, y);
  if (dist > radius && dist > 0) {
    const scale = radius / dist;
    return [round3(x * scale), round3(y * scale)];
  }
  return [round3(x), round3(y)];
}

function perpDistance(p: NormPoint, a: NormPoint, b: NormPoint): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function rdp(points: readonly NormPoint[], epsilon: number): NormPoint[] {
  if (points.length <= 2) return points.slice();
  let maxDist = -1;
  let splitIdx = 0;
  const start = points[0];
  const end = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDistance(points[i], start, end);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdp(points.slice(0, splitIdx + 1), epsilon);
    const right = rdp(points.slice(splitIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [start, end];
}

function uniformSample(points: readonly NormPoint[], maxPoints: number): NormPoint[] {
  if (points.length <= maxPoints) return points.slice();
  const out: NormPoint[] = [];
  const last = points.length - 1;
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.round((i * last) / (maxPoints - 1));
    out.push(points[idx]);
  }
  return out;
}

/**
 * Clamps points into the loaf ellipse, drops consecutive duplicates, simplifies with
 * Ramer-Douglas-Peucker, and falls back to uniform resampling if still over `maxPoints`.
 */
export function simplifyStroke(
  points: readonly NormPoint[],
  maxPoints: number = MAX_STROKE_POINTS,
): NormPoint[] {
  const cap = Math.max(2, maxPoints);
  const deduped: NormPoint[] = [];
  for (const raw of points) {
    if (!Array.isArray(raw) || raw.length < 2) continue;
    const clamped = clampToLoafEllipse([raw[0], raw[1]]);
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(clamped[0] - prev[0], clamped[1] - prev[1]) > 0.004) {
      deduped.push(clamped);
    }
  }
  if (deduped.length === 0) return [];
  if (deduped.length === 1) {
    const [x, y] = deduped[0];
    return [
      [x, y],
      clampToLoafEllipse([x + 0.02, y]),
    ];
  }
  if (deduped.length <= cap) return deduped;

  let simplified = rdp(deduped, 0.025);
  let epsilon = 0.04;
  while (simplified.length > cap && epsilon <= 0.4) {
    simplified = rdp(deduped, epsilon);
    epsilon *= 1.5;
  }
  return simplified.length > cap ? uniformSample(simplified, cap) : simplified;
}

function isValidDepth(v: unknown): v is StrokeDepth {
  return v === 'shallow' || v === 'deep';
}

/** Caps strokes at MAX_LOAF_STROKES, points at MAX_STROKE_POINTS, and clamps to ellipse. */
export function sanitizeLoafStrokes(raw: readonly LoafStroke[]): LoafStroke[] {
  if (!Array.isArray(raw)) return [];
  const out: LoafStroke[] = [];
  for (const stroke of raw) {
    if (out.length >= MAX_LOAF_STROKES) break;
    if (!stroke || !Array.isArray(stroke.points)) continue;
    const points = simplifyStroke(stroke.points, MAX_STROKE_POINTS);
    if (points.length < 2) continue;
    const depth: StrokeDepth = isValidDepth(stroke.depth) ? stroke.depth : 'deep';
    out.push({ points, depth });
  }
  return out;
}

export const STENCILS: readonly StencilDef[] = [
  {
    id: 'three_ray_sun',
    label: 'Three-ray sun',
    strokes: [
      {
        depth: 'deep',
        points: [
          [-0.42, 0.24],
          [-0.26, -0.02],
          [-0.08, -0.26],
        ],
      },
      {
        depth: 'deep',
        points: [
          [-0.02, 0.2],
          [0.06, -0.14],
          [0.14, -0.44],
        ],
      },
      {
        depth: 'deep',
        points: [
          [0.26, 0.26],
          [0.42, 0.02],
          [0.54, -0.2],
        ],
      },
    ],
  },
  {
    id: 'wheat_ear',
    label: 'Wheat ear',
    strokes: [
      {
        depth: 'deep',
        points: [
          [-0.44, 0.36],
          [-0.1, 0.04],
          [0.22, -0.24],
          [0.44, -0.38],
        ],
      },
      {
        depth: 'shallow',
        points: [
          [-0.3, 0.14],
          [-0.32, -0.14],
        ],
      },
      {
        depth: 'shallow',
        points: [
          [-0.06, 0.02],
          [-0.08, -0.28],
        ],
      },
      {
        depth: 'shallow',
        points: [
          [0.14, -0.12],
          [0.36, -0.04],
        ],
      },
    ],
  },
  {
    id: 'cross_slash',
    label: 'Cross slash',
    strokes: [
      {
        depth: 'deep',
        points: [
          [-0.5, -0.12],
          [0.0, -0.04],
          [0.5, 0.08],
        ],
      },
      {
        depth: 'deep',
        points: [
          [-0.08, -0.52],
          [0.02, 0.0],
          [0.08, 0.52],
        ],
      },
    ],
  },
  {
    id: 'spiral',
    label: 'Spiral',
    strokes: [
      {
        depth: 'deep',
        points: [
          [0.0, 0.0],
          [0.14, -0.08],
          [0.18, 0.1],
          [0.02, 0.24],
          [-0.22, 0.18],
          [-0.32, -0.06],
          [-0.2, -0.34],
          [0.12, -0.44],
          [0.4, -0.26],
          [0.48, 0.12],
        ],
      },
    ],
  },
];

export function cloneLoafRecipe<T extends { strokes: readonly LoafStroke[] }>(recipe: T): T {
  return {
    ...recipe,
    strokes: recipe.strokes.map((s) => ({
      depth: s.depth,
      points: s.points.map((p) => [p[0], p[1]] as NormPoint),
    })),
  };
}
