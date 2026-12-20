/**
 * Unified 3D Rectilinear Perspective Camera Engine (v2)
 * for the Breckenridge Sky Window.
 *
 * Coordinate frame (matches GLSL shaders identically — East, Up, North):
 *   x = East, y = Up, z = North
 *   yaw A   = clockwise from North in degrees [0, 360)
 *   pitch P = elevation above horizon in degrees [minPitch, +90]
 *
 * Analytical orthonormal basis (stays well-defined at P = +90° zenith!):
 *   forward = ( cos(P) sin(A),  sin(P),  cos(P) cos(A) )
 *   right   = ( cos(A),         0,      -sin(A)        )
 *   up      = (-sin(P) sin(A),  cos(P), -sin(P) cos(A) )
 *
 * Screen <-> Ray (CSS pixels, top-left origin):
 *   f = H / (2 * tan(vFov / 2))
 *   ray(x, y) = normalize(forward + right * (x - cx)/f + up * (cy - y)/f)
 *   z = dot(dir, forward)  [clip if z <= EPS]
 *   x = cx + f * dot(dir, right) / z
 *   y = cy - f * dot(dir, up) / z
 */

import { wrap360 } from '../../sky/observer';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
export const NEAR_CLIP_EPS = 1e-4;

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface SafeRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface CameraConstraints {
  /** Lowest altitude (degrees, negative downward) covered by painted/procedural ground. */
  readonly lowestCoveredAltDeg: number;
  /** Desired deepest downward inspection pitch when coverage permits. */
  readonly desiredMinPitchDeg: number;
  /** Max allowed pitch (zenith). */
  readonly maxPitchDeg: number;
  /** Authored horizontal detail density in pixels per degree at hero tier. */
  readonly authoredPxPerDeg: number;
  /** Maximum center magnification multiplier against authoredPxPerDeg. */
  readonly maxMagnification: number;
  /** Absolute upper zoom cap. */
  readonly hardMaxZoom: number;
  /** Vertical FOV bounds strictly applied to base framing (zoom = 1.0). */
  readonly baseMinVFovDeg: number;
  readonly baseMaxVFovDeg: number;
  /** Horizontal FOV cap strictly enforced at base zoom = 1.0 and minZoom. */
  readonly maxHFovDeg: number;
}

export const DEFAULT_CAMERA_CONSTRAINTS: CameraConstraints = {
  lowestCoveredAltDeg: -89,
  desiredMinPitchDeg: -12,
  maxPitchDeg: 90,
  authoredPxPerDeg: 64,
  maxMagnification: 1.15,
  hardMaxZoom: 2.2,
  baseMinVFovDeg: 42,
  baseMaxVFovDeg: 78,
  maxHFovDeg: 105,
};

export interface RectilinearCamera {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly backingWidth: number;
  readonly backingHeight: number;
  readonly cx: number;
  readonly cy: number;
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly zoom: number;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly minPitchDeg: number;
  readonly maxPitchDeg: number;
  readonly baseVFovDeg: number;
  readonly vFovDeg: number;
  readonly hFovDeg: number;
  readonly focalPx: number;
  readonly forward: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly isOverhead: boolean;
  readonly uiScale: number;
}

export interface CameraUniforms {
  readonly cssSize: readonly [number, number];
  readonly backingSize: readonly [number, number];
  readonly focalPx: number;
  readonly forward: readonly [number, number, number];
  readonly right: readonly [number, number, number];
  readonly up: readonly [number, number, number];
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly vFovDeg: number;
  readonly hFovDeg: number;
}

export interface ProjectedPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number; // dot(dir, forward)
  readonly inFront: boolean;
  readonly inViewport: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function wrap180(deg: number): number {
  const m = (((deg + 180) % 360) + 360) % 360 - 180;
  return m === -180 ? 180 : m;
}

export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function normalize3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len <= 1e-12) return { x: 0, y: 0, z: 1 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

/** Converts true clockwise azimuth & elevation (degrees) to ENU unit vector. */
export function azAltToDir(azDeg: number, altDeg: number): Vec3 {
  const a = azDeg * DEG2RAD;
  const p = altDeg * DEG2RAD;
  const cp = Math.cos(p);
  return {
    x: cp * Math.sin(a),
    y: Math.sin(p),
    z: cp * Math.cos(a),
  };
}

/**
 * Converts ENU unit vector to azimuth & altitude (degrees).
 * Near the zenith/nadir pole, preserves `fallbackYawDeg` instead of returning NaN/jitter.
 */
export function dirToAzAlt(dir: Vec3, fallbackYawDeg = 0): { azDeg: number; altDeg: number; atPole: boolean } {
  const n = normalize3(dir);
  const altDeg = Math.asin(clamp(n.y, -1, 1)) * RAD2DEG;
  const horiz = Math.hypot(n.x, n.z);
  if (horiz < 1e-6) {
    return { azDeg: wrap360(fallbackYawDeg), altDeg, atPole: true };
  }
  return {
    azDeg: wrap360(Math.atan2(n.x, n.z) * RAD2DEG),
    altDeg,
    atPole: false,
  };
}

/**
 * Computes analytical orthonormal camera basis for yaw (CW from N) & pitch.
 * Remains strictly orthonormal and non-singular even at pitch = +90° (zenith).
 */
export function computeCameraBasis(yawDeg: number, pitchDeg: number): {
  forward: Vec3;
  right: Vec3;
  up: Vec3;
} {
  const a = yawDeg * DEG2RAD;
  const p = pitchDeg * DEG2RAD;
  const sinA = Math.sin(a);
  const cosA = Math.cos(a);
  const sinP = Math.sin(p);
  const cosP = Math.cos(p);

  return {
    forward: { x: cosP * sinA, y: sinP, z: cosP * cosA },
    right: { x: cosA, y: 0, z: -sinA },
    up: { x: -sinP * sinA, y: cosP, z: -sinP * cosA },
  };
}

/** Converts horizontal FOV (deg) to vertical FOV (deg) for viewport aspect. */
export function hFovToVFov(hFovDeg: number, aspect: number): number {
  const halfH = (hFovDeg * 0.5) * DEG2RAD;
  return 2 * Math.atan(Math.tan(halfH) / Math.max(0.01, aspect)) * RAD2DEG;
}

/** Converts vertical FOV (deg) to horizontal FOV (deg) for viewport aspect. */
export function vFovToHFov(vFovDeg: number, aspect: number): number {
  const halfV = (vFovDeg * 0.5) * DEG2RAD;
  return 2 * Math.atan(Math.tan(halfV) * Math.max(0.01, aspect)) * RAD2DEG;
}

/**
 * Computes base vertical FOV (at zoom = 1.0) targeting ~90° horizontal FOV at 16:9
 * (~58.7° vertical), clamped strictly to [baseMinVFovDeg, baseMaxVFovDeg] and
 * respecting maxHFovDeg at extreme ultrawide aspects.
 */
export function solveBaseVFovDeg(
  width: number,
  height: number,
  constraints: CameraConstraints = DEFAULT_CAMERA_CONSTRAINTS
): number {
  const aspect = Math.max(0.1, width / Math.max(1, height));
  // Reference 90° horizontal FOV at 16:9 => base ~58.72° vertical on landscape
  const idealFor16x9 = hFovToVFov(90, 16 / 9); // ~58.7155°
  let vFov = aspect >= 1.0 ? idealFor16x9 : clamp(hFovToVFov(68, aspect), constraints.baseMinVFovDeg, constraints.baseMaxVFovDeg);

  // Enforce maxHFovDeg cap on wide / ultrawide screens
  const maxVFromHCap = hFovToVFov(constraints.maxHFovDeg, aspect);
  if (vFov > maxVFromHCap) {
    vFov = maxVFromHCap;
  }

  return clamp(vFov, Math.min(constraints.baseMinVFovDeg, maxVFromHCap), constraints.baseMaxVFovDeg);
}

/**
 * Computes zoom bounds consistent with:
 * - minZoom: never exceed maxHFovDeg or baseMaxVFovDeg
 * - maxZoom: stay within authoredPxPerDeg * maxMagnification at screen center
 */
export function solveZoomBounds(
  backingWidth: number,
  width: number,
  height: number,
  baseVFovDeg: number,
  constraints: CameraConstraints = DEFAULT_CAMERA_CONSTRAINTS
): { minZoom: number; maxZoom: number } {
  const aspect = Math.max(0.1, width / Math.max(1, height));
  const tanBaseHalfV = Math.tan(baseVFovDeg * 0.5 * DEG2RAD);
  const tanMaxHalfV = Math.tan(constraints.baseMaxVFovDeg * 0.5 * DEG2RAD);
  const tanMaxHalfH = Math.tan(constraints.maxHFovDeg * 0.5 * DEG2RAD);

  const minZoomForV = tanBaseHalfV / Math.max(1e-6, tanMaxHalfV);
  const minZoomForH = (tanBaseHalfV * aspect) / Math.max(1e-6, tanMaxHalfH);
  const minZoom = Math.min(1.0, Math.max(0.75, minZoomForV, minZoomForH));

  // Center demand in output pixels/degree: backingWidth * PI / (360 * tan(hFov / 2))
  // Solve tan(hFov / 2) = (backingWidth * PI) / (360 * maxAllowedPxPerDeg)
  const maxAllowedPxPerDeg = Math.max(16, constraints.authoredPxPerDeg * constraints.maxMagnification);
  const minTanHalfH = (Math.max(1, backingWidth) * Math.PI) / (360 * maxAllowedPxPerDeg);
  const tanBaseHalfH = tanBaseHalfV * aspect;
  const maxZoomFromDetail = tanBaseHalfH / Math.max(1e-6, minTanHalfH);

  // Allow at least 1.85× interactive inspection on standard screens while bounding 4K by detail.
  const maxZoom = clamp(maxZoomFromDetail, 1.4, constraints.hardMaxZoom);
  return { minZoom, maxZoom };
}

/**
 * Computes default horizon pitch so the horizon sits at `desiredHorizonRatio` (0.60..0.64)
 * of the viewport height for a level roll centered lens.
 */
export function horizonPitchForRatio(
  height: number,
  vFovDeg: number,
  desiredHorizonRatio = 0.62
): number {
  const f = height / (2 * Math.tan(vFovDeg * 0.5 * DEG2RAD));
  const cy = height * 0.5;
  const desiredHorizonY = height * desiredHorizonRatio;
  return Math.atan((desiredHorizonY - cy) / Math.max(1, f)) * RAD2DEG;
}

/**
 * Creates an immutable RectilinearCamera snapshot with dynamic pitch and zoom bounds.
 */
export function createRectilinearCamera(
  width: number,
  height: number,
  dpr: number,
  yawDeg: number,
  pitchDeg: number,
  zoom = 1.0,
  constraints: CameraConstraints = DEFAULT_CAMERA_CONSTRAINTS
): RectilinearCamera {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const safeDpr = clamp(Number.isFinite(dpr) ? dpr : 1, 1, 2);
  const backingWidth = Math.max(1, Math.round(w * safeDpr));
  const backingHeight = Math.max(1, Math.round(h * safeDpr));

  const baseVFovDeg = solveBaseVFovDeg(w, h, constraints);
  const { minZoom, maxZoom } = solveZoomBounds(backingWidth, w, h, baseVFovDeg, constraints);
  const safeZoom = clamp(Number.isFinite(zoom) ? zoom : 1.0, minZoom, maxZoom);

  // Zooming IN freely narrows vFov below baseMinVFovDeg (only base zoom=1 & minZoom cap FOV!)
  const vFovDeg = 2 * Math.atan(Math.tan(baseVFovDeg * 0.5 * DEG2RAD) / safeZoom) * RAD2DEG;
  const hFovDeg = vFovToHFov(vFovDeg, w / h);
  const focalPx = h / (2 * Math.tan(vFovDeg * 0.5 * DEG2RAD));

  // Dynamic pitch floor guarantees zero bottom hole on portrait phones or wide vFov
  const minPitchDeg = clamp(
    Math.max(constraints.desiredMinPitchDeg, constraints.lowestCoveredAltDeg + vFovDeg * 0.5),
    -85,
    constraints.maxPitchDeg
  );
  const safePitch = clamp(Number.isFinite(pitchDeg) ? pitchDeg : 0, minPitchDeg, constraints.maxPitchDeg);
  const safeYaw = wrap360(Number.isFinite(yawDeg) ? yawDeg : 0);
  const basis = computeCameraBasis(safeYaw, safePitch);

  return {
    width: w,
    height: h,
    dpr: safeDpr,
    backingWidth,
    backingHeight,
    cx: w * 0.5,
    cy: h * 0.5,
    yawDeg: safeYaw,
    pitchDeg: safePitch,
    zoom: safeZoom,
    minZoom,
    maxZoom,
    minPitchDeg,
    maxPitchDeg: constraints.maxPitchDeg,
    baseVFovDeg,
    vFovDeg,
    hFovDeg,
    focalPx,
    forward: basis.forward,
    right: basis.right,
    up: basis.up,
    isOverhead: safePitch >= 58,
    uiScale: clamp(Math.min(w / 760, h / 460), 0.9, 1.8),
  };
}

/** Exports shader uniforms matching exact CSS↔backing-pixel mapping. */
export function cameraToUniforms(cam: RectilinearCamera): CameraUniforms {
  return {
    cssSize: [cam.width, cam.height],
    backingSize: [cam.backingWidth, cam.backingHeight],
    focalPx: cam.focalPx,
    forward: [cam.forward.x, cam.forward.y, cam.forward.z],
    right: [cam.right.x, cam.right.y, cam.right.z],
    up: [cam.up.x, cam.up.y, cam.up.z],
    yawDeg: cam.yawDeg,
    pitchDeg: cam.pitchDeg,
    vFovDeg: cam.vFovDeg,
    hFovDeg: cam.hFovDeg,
  };
}

/**
 * Inverse of projectDirection: returns unit ENU world ray for a CSS pixel coordinate (x, y).
 * Matches GLSL fragment ray calculation identically.
 */
export function screenToRay(x: number, y: number, cam: RectilinearCamera): Vec3 {
  const rx = (x - cam.cx) / cam.focalPx;
  const ry = (cam.cy - y) / cam.focalPx;
  return normalize3({
    x: cam.forward.x + cam.right.x * rx + cam.up.x * ry,
    y: cam.forward.y + cam.right.y * rx + cam.up.y * ry,
    z: cam.forward.z + cam.right.z * rx + cam.up.z * ry,
  });
}

/** Screen CSS pixel -> azimuth / altitude (degrees). */
export function screenToAzAlt(x: number, y: number, cam: RectilinearCamera) {
  return dirToAzAlt(screenToRay(x, y, cam), cam.yawDeg);
}

/** Projects an ENU unit direction into CSS pixels with near-plane clipping. */
export function projectDirection(dir: Vec3, cam: RectilinearCamera): ProjectedPoint {
  const z = dot3(dir, cam.forward);
  if (z <= NEAR_CLIP_EPS) {
    return { x: NaN, y: NaN, z, inFront: false, inViewport: false };
  }
  const x = cam.cx + (cam.focalPx * dot3(dir, cam.right)) / z;
  const y = cam.cy - (cam.focalPx * dot3(dir, cam.up)) / z;
  const inViewport = x >= 0 && x <= cam.width && y >= 0 && y <= cam.height;
  return { x, y, z, inFront: true, inViewport };
}

/** Projects azimuth & altitude (degrees) into CSS pixels. */
export function projectAzAlt(azDeg: number, altDeg: number, cam: RectilinearCamera): ProjectedPoint {
  return projectDirection(azAltToDir(azDeg, altDeg), cam);
}

/** Shortest-arc angular distance between two directions (degrees). */
export function angularSeparationDeg(a: Vec3, b: Vec3): number {
  return Math.acos(clamp(dot3(normalize3(a), normalize3(b)), -1, 1)) * RAD2DEG;
}

/**
 * Shortest-arc spherical linear interpolation (SLERP) between two unit vectors.
 * Handles near-identical AND antipodal (180°) directions cleanly with zero NaN.
 */
export function slerpDirection(a: Vec3, b: Vec3, t: number): Vec3 {
  const na = normalize3(a);
  const nb = normalize3(b);
  const k = clamp(t, 0, 1);
  const cosTheta = clamp(dot3(na, nb), -1, 1);
  if (cosTheta > 0.9995) {
    return normalize3({
      x: na.x + (nb.x - na.x) * k,
      y: na.y + (nb.y - na.y) * k,
      z: na.z + (nb.z - na.z) * k,
    });
  }
  if (cosTheta < -0.9995) {
    // Antipodal 180°: build a stable orthogonal rotation axis via cross product
    // (preferring world Up unless parallel to `na`) and rotate by k * PI.
    const ref = Math.abs(na.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const ortho = normalize3({
      x: na.y * ref.z - na.z * ref.y,
      y: na.z * ref.x - na.x * ref.z,
      z: na.x * ref.y - na.y * ref.x,
    });
    const angle = k * Math.PI;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return normalize3({
      x: na.x * c + ortho.x * s,
      y: na.y * c + ortho.y * s,
      z: na.z * c + ortho.z * s,
    });
  }
  const theta = Math.acos(cosTheta);
  const sinTheta = Math.sin(theta);
  const wA = Math.sin((1 - k) * theta) / sinTheta;
  const wB = Math.sin(k * theta) / sinTheta;
  return {
    x: na.x * wA + nb.x * wB,
    y: na.y * wA + nb.y * wB,
    z: na.z * wA + nb.z * wB,
  };
}

/**
 * Fits a target angular subject box cleanly within `safeRect` so landmarks
 * (e.g. Burch Hotel + spire on 390×844 portrait phones) are never sliced off.
 */
export function fitSubjectPose(
  centerAzDeg: number,
  centerAltDeg: number,
  fitWidthDeg: number,
  fitHeightDeg: number,
  width: number,
  height: number,
  dpr: number,
  safeRect?: SafeRect,
  constraints: CameraConstraints = DEFAULT_CAMERA_CONSTRAINTS
): { yawDeg: number; pitchDeg: number; zoom: number } {
  const baseVFovDeg = solveBaseVFovDeg(width, height, constraints);
  const backingWidth = Math.max(1, Math.round(width * clamp(dpr, 1, 2)));
  const { minZoom, maxZoom } = solveZoomBounds(backingWidth, width, height, baseVFovDeg, constraints);

  const safeW = safeRect ? Math.max(40, safeRect.right - safeRect.left) : width * 0.9;
  const safeH = safeRect ? Math.max(40, safeRect.bottom - safeRect.top) : height * 0.82;
  const safeCy = safeRect ? (safeRect.top + safeRect.bottom) * 0.5 : height * 0.5;

  // Clamp half-angles safely under 75° so tan() never flips sign or blows up
  const targetHalfV = clamp(fitHeightDeg * 0.55, 6, 75) * DEG2RAD;
  const targetHalfH = clamp(fitWidthDeg * 0.55, 6, 75) * DEG2RAD;

  const fNeedH = (safeH * 0.5) / Math.tan(targetHalfV);
  const fNeedW = (safeW * 0.5) / Math.tan(targetHalfH);
  const fNeed = Math.min(fNeedH, fNeedW);
  const baseF = height / (2 * Math.tan(baseVFovDeg * 0.5 * DEG2RAD));
  const rawZoom = fNeed / Math.max(1, baseF);
  const zoom = clamp(rawZoom, minZoom, maxZoom);

  // Offset pitch so subject center aligns cleanly to safeCy instead of hiding under top chrome
  const actualVFov = 2 * Math.atan(Math.tan(baseVFovDeg * 0.5 * DEG2RAD) / zoom) * RAD2DEG;
  const actualF = height / (2 * Math.tan(actualVFov * 0.5 * DEG2RAD));
  const pitchOffsetDeg = Math.atan((safeCy - height * 0.5) / Math.max(1, actualF)) * RAD2DEG;
  const minPitchDeg = clamp(
    Math.max(constraints.desiredMinPitchDeg, constraints.lowestCoveredAltDeg + actualVFov * 0.5),
    -85,
    constraints.maxPitchDeg
  );
  const pitchDeg = clamp(centerAltDeg + pitchOffsetDeg, minPitchDeg, constraints.maxPitchDeg);

  return { yawDeg: wrap360(centerAzDeg), pitchDeg, zoom };
}

/**
 * Frustum-safe near-plane Z for Canvas 2D/overlay path clipping.
 * Even at the extreme corner of a 105°×78° lens, z >= 0.54, so 0.05 is well
 * outside the viewport while bounding coordinates to <= 20 * focalPx.
 */
export const PATH_CLIP_Z = 0.05;

/**
 * Clips a great-circle spherical segment `[a, b]` to `z >= PATH_CLIP_Z`
 * and adaptively subdivides until projected curvature error < `maxErrPx` (default 0.5 px).
 * Prunes off-screen segments and guards antipodal chords with zero wrap artifact.
 */
export function clipAndSubdivideSegment(
  a: Vec3,
  b: Vec3,
  cam: RectilinearCamera,
  maxErrPx = 0.5,
  maxDepth = 7
): Array<{ x: number; y: number }> {
  let da = normalize3(a);
  let db = normalize3(b);
  const za = dot3(da, cam.forward);
  const zb = dot3(db, cam.forward);

  if (za <= PATH_CLIP_Z && zb <= PATH_CLIP_Z) {
    return [];
  }

  // Exact linear intersection against dot(p, forward) = PATH_CLIP_Z
  if (za < PATH_CLIP_Z) {
    const t = (PATH_CLIP_Z - za) / (zb - za);
    da = normalize3({
      x: da.x + (db.x - da.x) * t,
      y: da.y + (db.y - da.y) * t,
      z: da.z + (db.z - da.z) * t,
    });
  } else if (zb < PATH_CLIP_Z) {
    const t = (PATH_CLIP_Z - za) / (zb - za);
    db = normalize3({
      x: da.x + (db.x - da.x) * t,
      y: da.y + (db.y - da.y) * t,
      z: da.z + (db.z - da.z) * t,
    });
  }

  const out: Array<{ x: number; y: number }> = [];
  const pa = projectDirection(da, cam);
  const pb = projectDirection(db, cam);
  if (!pa.inFront || !pb.inFront) return [];

  const pad = 200;
  const minX = -pad;
  const maxX = cam.width + pad;
  const minY = -pad;
  const maxY = cam.height + pad;
  const trivialOut = (u: ProjectedPoint, v: ProjectedPoint) =>
    (u.x < minX && v.x < minX) ||
    (u.x > maxX && v.x > maxX) ||
    (u.y < minY && v.y < minY) ||
    (u.y > maxY && v.y > maxY);

  if (trivialOut(pa, pb)) return [];

  out.push({ x: pa.x, y: pa.y });

  const subdivide = (u: Vec3, v: Vec3, pu: ProjectedPoint, pv: ProjectedPoint, depth: number) => {
    if (depth >= maxDepth || trivialOut(pu, pv)) return;
    const midDir = dot3(u, v) < -0.999 ? slerpDirection(u, v, 0.5) : normalize3({
      x: u.x + v.x,
      y: u.y + v.y,
      z: u.z + v.z,
    });
    const pm = projectDirection(midDir, cam);
    if (!pm.inFront) return;

    const linX = (pu.x + pv.x) * 0.5;
    const linY = (pu.y + pv.y) * 0.5;
    const err = Math.hypot(pm.x - linX, pm.y - linY);
    if (err > maxErrPx) {
      subdivide(u, midDir, pu, pm, depth + 1);
      out.push({ x: pm.x, y: pm.y });
      subdivide(midDir, v, pm, pv, depth + 1);
    }
  };

  subdivide(da, db, pa, pb, 0);
  out.push({ x: pb.x, y: pb.y });
  return out;
}

/**
 * Splits an ordered array of `{ az, alt }` sky path samples into continuous,
 * near-plane-clipped screen polylines with zero wrap chords across 360°/0°.
 */
export function projectSphericalPath(
  samples: ReadonlyArray<{ az: number; alt: number }>,
  cam: RectilinearCamera,
  maxErrPx = 0.5
): Array<Array<{ x: number; y: number }>> {
  const polylines: Array<Array<{ x: number; y: number }>> = [];
  let active: Array<{ x: number; y: number }> = [];

  for (let i = 1; i < samples.length; i++) {
    const a = azAltToDir(samples[i - 1].az, samples[i - 1].alt);
    const b = azAltToDir(samples[i].az, samples[i].alt);
    const seg = clipAndSubdivideSegment(a, b, cam, maxErrPx);
    if (seg.length < 2) {
      if (active.length >= 2) polylines.push(active);
      active = [];
      continue;
    }
    if (active.length === 0) {
      active.push(...seg);
    } else {
      const prev = active[active.length - 1];
      if (Math.hypot(prev.x - seg[0].x, prev.y - seg[0].y) < 1.5) {
        active.push(...seg.slice(1));
      } else {
        polylines.push(active);
        active = [...seg];
      }
    }
  }

  if (active.length >= 2) polylines.push(active);
  return polylines;
}

/**
 * Computes whether a sky coordinate `(azDeg, altDeg)` is occluded by an opaque
 * 1-degree (360-entry) skyline elevation profile derived from the scene alpha mask.
 */
export function isOccludedBySkyline(
  azDeg: number,
  altDeg: number,
  skylineAltDeg: Float32Array | readonly number[]
): boolean {
  if (skylineAltDeg.length === 0) return altDeg < 0;
  const n = skylineAltDeg.length;
  const f = (wrap360(azDeg) / 360) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const ridgeAlt = skylineAltDeg[i0] * (1 - t) + skylineAltDeg[i1] * t;
  return altDeg <= ridgeAlt;
}
