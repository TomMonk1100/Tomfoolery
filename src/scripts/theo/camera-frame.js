import * as T from './three.js';
import { clamp, ease, lerp } from './util.js';

export const CAMERA_PRESETS = ['default', 'follow', 'free', 'room', 'floor', 'chair'];

// Room framing bounds (camera never backs behind unseen wall at z = 10.5).
const EYE_X_MIN = -2.9;
const EYE_X_MAX = 2.65;
const EYE_Y_MIN = 1.15;
const EYE_Y_MAX = 3.2;
const EYE_Z_MIN = 4.2;
const EYE_Z_MAX = 9.95;

// Expanded interior bounds for Free Look and Follow Theo so visitors can inspect shelves, table, and floor without clipping outside the room.
const FREE_EYE_X_MIN = -3.35;
const FREE_EYE_X_MAX = 3.55;
const FREE_EYE_Y_MIN = 0.35;
const FREE_EYE_Y_MAX = 3.75;
const FREE_EYE_Z_MIN = -1.5;
const FREE_EYE_Z_MAX = 9.85;

const FREE_LOOK_X_MIN = -3.45;
const FREE_LOOK_X_MAX = 3.65;
const FREE_LOOK_Y_MIN = 0.15;
const FREE_LOOK_Y_MAX = 3.55;
const FREE_LOOK_Z_MIN = -2.48;
const FREE_LOOK_Z_MAX = 2.6;

const FREE_DIST_MIN = 1.1;
const FREE_DIST_MAX = 9.8;
const FOLLOW_DIST_MIN = 1.8;
const FOLLOW_DIST_MAX = 7.2;
const FOLLOW_DEFAULT_DIST = 3.6;
const FOLLOW_DEFAULT_PITCH = 0.18;

const LOOK_X_MIN = -3.05;
const LOOK_X_MAX = 2.55;
const LOOK_Y_MIN = 0.35;
const LOOK_Y_MAX = 2.35;

const SOLVER_PASSES = 4;

// Module-level scratch objects to avoid per-frame allocations and keep projection pure.
const _projCam = new T.PerspectiveCamera(45, 1, 0.1, 100);
const _projVec = new T.Vector3();
const _projEye = new T.Vector3();
const _projLook = new T.Vector3();
const _candEye = new T.Vector3();
const _candLook = new T.Vector3();
const _fwd = new T.Vector3();
const _right = new T.Vector3();
const _up = new T.Vector3();
const _worldUp = new T.Vector3(0, 1, 0);

/**
 * Compute the usable viewport rectangle and NDC bounds inside top chrome and bottom dock.
 * @param {{ width: number, height: number, topRect?: { bottom: number, [k: string]: any } | null, dockRect?: { top: number, [k: string]: any } | null, sayRect?: { height: number, [k: string]: any } | null }} params
 */
export function computeSafeRegion({ width, height, topRect = null, dockRect = null, sayRect = null }) {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const left = clamp(12, 0, w * 0.15);
  const right = w - left;
  const top = clamp((topRect ? topRect.bottom : 0) + 10, 0, h * 0.42);
  const bottom = clamp((dockRect ? dockRect.top : h) - 10, top + Math.min(80, h * 0.35), h);
  const safeWidth = Math.max(1, right - left);
  const safeHeight = Math.max(1, bottom - top);
  const centerX = (left + right) * 0.5;
  const centerY = (top + bottom) * 0.5;
  const ndcLeft = (left / w) * 2 - 1;
  const ndcRight = (right / w) * 2 - 1;
  const ndcTop = 1 - (top / h) * 2;
  const ndcBottom = 1 - (bottom / h) * 2;
  const sayHeight = sayRect ? sayRect.height : 0;

  return {
    width,
    height,
    left,
    right,
    top,
    bottom,
    safeWidth,
    safeHeight,
    centerX,
    centerY,
    ndcLeft,
    ndcRight,
    ndcTop,
    ndcBottom,
    sayHeight,
  };
}

/**
 * Project a 3D world point into viewport pixels and NDC using a scratch PerspectiveCamera.
 */
export function projectPoint(worldPt, eye, look, fovDeg, aspect, width, height) {
  _projCam.fov = fovDeg;
  _projCam.aspect = aspect;
  _projEye.set(eye.x, eye.y, eye.z);
  _projLook.set(look.x, look.y, look.z);
  _projCam.position.copy(_projEye);
  _projCam.lookAt(_projLook);
  _projCam.updateProjectionMatrix();
  _projCam.updateMatrixWorld();

  _projVec.set(worldPt.x, worldPt.y, worldPt.z).project(_projCam);
  const ndcX = _projVec.x;
  const ndcY = _projVec.y;
  const ndcZ = _projVec.z;
  const x = (ndcX * 0.5 + 0.5) * width;
  const y = (-ndcY * 0.5 + 0.5) * height;

  return {
    x,
    y,
    ndcX,
    ndcY,
    ndcZ,
    inFront: ndcZ >= -1 && ndcZ <= 1,
  };
}

/**
 * Create initial camera framing state.
 */
export function createCameraState() {
  return {
    eye: new T.Vector3(0.35, 2.2, 8.6),
    look: new T.Vector3(0, 1.3, 0),
    zoomed: 0,
    leadX: 0,
    leadZ: 0,
    anchorX: 0,
    anchorY: 1.3,
    settled: false,
    free: {
      look: new T.Vector3(0, 1.3, 0),
      yaw: 0,
      pitch: 0.1,
      dist: 8.6,
      ready: false,
    },
    follow: {
      yaw: 0,
      pitch: FOLLOW_DEFAULT_PITCH,
      dist: FOLLOW_DEFAULT_DIST,
    },
  };
}

function clampEye(eye) {
  eye.x = clamp(eye.x, EYE_X_MIN, EYE_X_MAX);
  eye.y = clamp(eye.y, EYE_Y_MIN, EYE_Y_MAX);
  eye.z = clamp(eye.z, EYE_Z_MIN, EYE_Z_MAX);
}

function clampFreeEye(eye) {
  eye.x = clamp(eye.x, FREE_EYE_X_MIN, FREE_EYE_X_MAX);
  eye.y = clamp(eye.y, FREE_EYE_Y_MIN, FREE_EYE_Y_MAX);
  eye.z = clamp(eye.z, FREE_EYE_Z_MIN, FREE_EYE_Z_MAX);
}

function clampFreeLook(look) {
  look.x = clamp(look.x, FREE_LOOK_X_MIN, FREE_LOOK_X_MAX);
  look.y = clamp(look.y, FREE_LOOK_Y_MIN, FREE_LOOK_Y_MAX);
  look.z = clamp(look.z, FREE_LOOK_Z_MIN, FREE_LOOK_Z_MAX);
}

function clampLook(look) {
  look.x = clamp(look.x, LOOK_X_MIN, LOOK_X_MAX);
  look.y = clamp(look.y, LOOK_Y_MIN, LOOK_Y_MAX);
}

function sphericalEye(out, target, yaw, pitch, dist) {
  const cp = Math.cos(pitch);
  out.set(
    target.x + Math.sin(yaw) * cp * dist,
    target.y + Math.sin(pitch) * dist,
    target.z + Math.cos(yaw) * cp * dist,
  );
  clampFreeEye(out);
  return out;
}

/** Seed Free Look state from the camera's current pose so entering Free Look never jumps. */
export function syncFreeFromCurrent(state) {
  const f = state.free;
  f.look.copy(state.look);
  clampFreeLook(f.look);
  const dx = state.eye.x - f.look.x;
  const dy = state.eye.y - f.look.y;
  const dz = state.eye.z - f.look.z;
  const dist = Math.hypot(dx, dy, dz) || 8.4;
  f.dist = clamp(dist, FREE_DIST_MIN, FREE_DIST_MAX);
  f.yaw = clamp(Math.atan2(dx, Math.max(0.05, dz)), -1.15, 1.15);
  f.pitch = clamp(Math.asin(clamp(dy / dist, -0.95, 0.95)), -0.35, 0.72);
  f.ready = true;
}

/** Reset the cat-locked orbit back to a clean front view of Theo. */
export function resetFollowOrbit(state) {
  state.follow.yaw = 0;
  state.follow.pitch = FOLLOW_DEFAULT_PITCH;
  state.follow.dist = FOLLOW_DEFAULT_DIST;
}

/** Pan the Free Look target across the room in screen space, scaled smoothly by zoom distance. */
export function panFreeCamera(state, dxFrac, dyFrac, viewport) {
  if (!state.free.ready) syncFreeFromCurrent(state);
  const f = state.free;
  const fovRad = ((viewport?.fovDeg ?? 32) * Math.PI) / 180;
  const spanH = 2 * Math.tan(fovRad * 0.5) * f.dist;
  const spanW = spanH * (viewport?.aspect ?? 1.5);
  sphericalEye(_candEye, f.look, f.yaw, f.pitch, f.dist);
  _fwd.copy(f.look).sub(_candEye).normalize();
  _right.crossVectors(_fwd, _worldUp).normalize();
  _up.crossVectors(_right, _fwd).normalize();
  f.look.addScaledVector(_right, -dxFrac * spanW);
  f.look.addScaledVector(_up, dyFrac * spanH);
  clampFreeLook(f.look);
  state.settled = false;
}

/** Orbit camera angle around the active target (Theo in follow mode, or look point in free mode). */
export function orbitCamera(state, preset, dYaw, dPitch) {
  if (preset === 'follow') {
    state.follow.yaw = clamp(state.follow.yaw + dYaw, -1.15, 1.15);
    state.follow.pitch = clamp(state.follow.pitch + dPitch, -0.15, 0.68);
  } else {
    if (!state.free.ready) syncFreeFromCurrent(state);
    state.free.yaw = clamp(state.free.yaw + dYaw, -1.15, 1.15);
    state.free.pitch = clamp(state.free.pitch + dPitch, -0.35, 0.72);
  }
  state.settled = false;
}

/** Zoom closer or further in free or follow mode. `factor < 1` zooms in, `factor > 1` zooms out. */
export function zoomCamera(state, preset, factor) {
  const k = clamp(factor, 0.5, 2.0);
  if (preset === 'follow') {
    state.follow.dist = clamp(state.follow.dist * k, FOLLOW_DIST_MIN, FOLLOW_DIST_MAX);
  } else {
    if (!state.free.ready) syncFreeFromCurrent(state);
    const f = state.free;
    const prev = f.dist;
    const next = prev * k;
    if (k < 1 && next < 2.2) {
      // Dolly the look point forward along the camera ray so you can zoom all the way to the back shelf or side table.
      sphericalEye(_candEye, f.look, f.yaw, f.pitch, Math.max(f.dist, 1.2));
      _fwd.copy(f.look).sub(_candEye).normalize();
      const step = Math.min(0.65, (2.2 - next) * 0.85);
      f.look.addScaledVector(_fwd, step);
      clampFreeLook(f.look);
      f.dist = clamp(next, FREE_DIST_MIN, FREE_DIST_MAX);
    } else if (k > 1 && f.look.z < -0.05) {
      // Pull the look point back toward the middle of the room as you zoom back out.
      const pull = Math.min(-f.look.z, (next - prev) * 0.9);
      f.look.z = Math.min(0, f.look.z + pull);
      f.dist = clamp(prev + (next - prev) * 0.45, FREE_DIST_MIN, FREE_DIST_MAX);
    } else {
      f.dist = clamp(next, FREE_DIST_MIN, FREE_DIST_MAX);
    }
  }
  state.settled = false;
}

function isPointInsideSafe(pt, eye, look, viewport, safe, margin = 0) {
  _projCam.fov = viewport.fovDeg;
  _projCam.aspect = viewport.aspect;
  _projCam.position.set(eye.x, eye.y, eye.z);
  _projCam.lookAt(look.x, look.y, look.z);
  _projCam.updateProjectionMatrix();
  _projCam.updateMatrixWorld();
  _projVec.set(pt.x, pt.y, pt.z).project(_projCam);
  return (
    _projVec.z >= -1 &&
    _projVec.z <= 1 &&
    _projVec.x >= safe.ndcLeft + margin &&
    _projVec.x <= safe.ndcRight - margin &&
    _projVec.y >= safe.ndcBottom + margin &&
    _projVec.y <= safe.ndcTop - margin
  );
}

function stepFollowCamera(state, cat, viewport, dt, snap) {
  const o = state.follow;
  const dist = viewport.aspect < 1 ? clamp(o.dist * 1.18, FOLLOW_DIST_MIN, FOLLOW_DIST_MAX + 1.0) : o.dist;
  const headY = cat.head?.y ?? ((cat.pos?.y ?? 0) + 0.75);
  const chestY = cat.chest?.y ?? ((cat.pos?.y ?? 0) + 0.48);
  _candLook.set(
    clamp(cat.head?.x ?? cat.pos.x, FREE_LOOK_X_MIN, FREE_LOOK_X_MAX),
    clamp(lerp(chestY, headY, 0.55), FREE_LOOK_Y_MIN, FREE_LOOK_Y_MAX),
    clamp(cat.head?.z ?? cat.pos.z, FREE_LOOK_Z_MIN, FREE_LOOK_Z_MAX),
  );
  sphericalEye(_candEye, _candLook, o.yaw, o.pitch, dist);
  const tLook = snap ? 1 : ease(6.0, dt);
  const tEye = snap ? 1 : ease(4.2, dt);
  state.look.lerp(_candLook, tLook);
  state.eye.lerp(_candEye, tEye);
  state.zoomed += (0 - state.zoomed) * tEye;
  state.settled = false;
  return { eye: state.eye, look: state.look, zoomed: state.zoomed, settled: false };
}

function stepFreeCamera(state, dt, snap) {
  if (!state.free.ready) syncFreeFromCurrent(state);
  const f = state.free;
  clampFreeLook(f.look);
  sphericalEye(_candEye, f.look, f.yaw, f.pitch, f.dist);
  const t = snap ? 1 : ease(9.0, dt);
  state.look.lerp(f.look, t);
  state.eye.lerp(_candEye, t);
  state.zoomed += (0 - state.zoomed) * t;
  state.settled =
    state.eye.distanceTo(_candEye) < 0.008 &&
    state.look.distanceTo(f.look) < 0.008;
  return { eye: state.eye, look: state.look, zoomed: state.zoomed, settled: state.settled };
}

function stepPresetCamera(state, preset, cat, viewport, dx, dy, dt, snap) {
  const { height, aspect } = viewport;

  if (preset === 'room') {
    _candEye.set(0.25 + dx * 0.16, 2.15 + dy * 0.09, aspect < 1 ? 9.4 : 8.5);
    _candLook.set(0, aspect < 1 ? 1.35 : height < 520 ? 1.05 : 1.35, 0);
  } else if (preset === 'floor') {
    _candEye.set(
      clamp(cat.pos.x * 0.25, -0.9, 0.9) + dx * 0.12,
      1.85 + dy * 0.06,
      aspect < 1 ? 8.4 : 7.4,
    );
    _candLook.set(clamp(cat.pos.x * 0.35, -1.1, 1.1), 0.78, 0.9);
  } else {
    // 'chair'
    _candEye.set(0.75 + dx * 0.1, 2.05 + dy * 0.06, aspect < 1 ? 8.8 : 7.6);
    _candLook.set(1.15, 1.28, -0.95);
  }

  clampEye(_candEye);
  clampLook(_candLook);

  const t = snap ? 1 : ease(2.0, dt);
  state.eye.lerp(_candEye, t);
  state.look.lerp(_candLook, t);
  state.zoomed += (0 - state.zoomed) * t;
  state.settled =
    Math.abs(dx) < 0.001 &&
    Math.abs(dy) < 0.001 &&
    state.eye.distanceTo(_candEye) < 0.015 &&
    state.look.distanceTo(_candLook) < 0.015;

  return { eye: state.eye, look: state.look, zoomed: state.zoomed, settled: state.settled };
}

function buildFramingPoints(cat, action) {
  const points = [
    cat.head,
    { x: cat.head.x, y: cat.head.y + 0.34, z: cat.head.z },
    cat.chest,
  ];

  if (action?.pairPos) {
    points.push(action.pairPos);
    if (cat.paw) points.push(cat.paw);
  }

  if (action?.jumpDest) {
    points.push(action.jumpDest);
  }

  let visitorPt = null;
  if (action?.visitorPos) {
    visitorPt = {
      x: clamp(action.visitorPos.x, -3.2, 3.0),
      y: clamp(action.visitorPos.y, 1.1, 3.8),
      z: clamp(action.visitorPos.z, -3.2, 1.5),
    };
    points.push(visitorPt);
  }

  // Keep foreground paws/chest clear of #dock when Theo is on the floor or stepping off closeup.
  if ((cat.pos.y ?? 0) < 0.25) {
    if (cat.pos.z > 1.8) {
      points.push(cat.feet ?? { x: cat.pos.x, y: 0.05, z: cat.pos.z });
    } else {
      points.push({ x: cat.head.x, y: Math.max(0.05, cat.head.y - 0.55), z: cat.head.z });
    }
  }

  return { points, visitorPt };
}

function fitPointsToSafeRegion(points, viewport, safe) {
  const { fovDeg, aspect, width, height } = viewport;
  const spanX = Math.max(0.02, safe.ndcRight - safe.ndcLeft);
  const spanY = Math.max(0.02, safe.ndcTop - safe.ndcBottom);
  const padX = Math.min(0.06, spanX * 0.2);
  const padY = Math.min(0.06, spanY * 0.2);
  const targetLeft = safe.ndcLeft + padX;
  const targetRight = safe.ndcRight - padX;
  const targetBottom = safe.ndcBottom + padY;
  const targetTop = safe.ndcTop - padY;
  const horizScale = clamp(aspect, 0.55, 1.8);

  _projCam.fov = fovDeg;
  _projCam.aspect = aspect;
  _projCam.updateProjectionMatrix();

  for (let pass = 0; pass < SOLVER_PASSES; pass++) {
    _projCam.position.copy(_candEye);
    _projCam.lookAt(_candLook);
    _projCam.updateMatrixWorld();

    let anyBehind = false;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      _projVec.set(pt.x, pt.y, pt.z).project(_projCam);
      if (_projVec.z < -1 || _projVec.z > 1) {
        anyBehind = true;
        continue;
      }
      if (_projVec.x < minX) minX = _projVec.x;
      if (_projVec.x > maxX) maxX = _projVec.x;
      if (_projVec.y < minY) minY = _projVec.y;
      if (_projVec.y > maxY) maxY = _projVec.y;
    }

    if (anyBehind || minX === Infinity) {
      _candEye.z = clamp(_candEye.z + 1.1, EYE_Z_MIN, EYE_Z_MAX);
      if (minX === Infinity) continue;
    }

    const overLeft = targetLeft - minX;
    const overRight = maxX - targetRight;
    const overBottom = targetBottom - minY;
    const overTop = maxY - targetTop;

    if (overLeft <= 0 && overRight <= 0 && overBottom <= 0 && overTop <= 0 && !anyBehind) {
      break;
    }

    // Horizontal fit: pull back if span exceeds safe width, otherwise pan X toward overflow.
    if (overLeft > 0 && overRight > 0) {
      _candEye.z += clamp((overLeft + overRight) * 1.4, 0.55, 1.2);
      const shiftX = (overRight - overLeft) * 0.8 * horizScale;
      _candLook.x += shiftX;
      _candEye.x += shiftX * 0.65;
    } else if (overLeft > 0) {
      const prevLookX = _candLook.x;
      _candLook.x -= overLeft * 1.1 * horizScale;
      _candEye.x -= overLeft * 0.7 * horizScale;
      if (prevLookX <= LOOK_X_MIN + 0.01) _candEye.z += 0.45;
    } else if (overRight > 0) {
      const prevLookX = _candLook.x;
      _candLook.x += overRight * 1.1 * horizScale;
      _candEye.x += overRight * 0.7 * horizScale;
      if (prevLookX >= LOOK_X_MAX - 0.01) _candEye.z += 0.45;
    }

    // Vertical fit: protect head, headTop, paw, and pairPos from falling behind #dock or top bar.
    if (overBottom > 0 && overTop > 0) {
      _candEye.z += clamp((overBottom + overTop) * 1.5, 0.45, 1.2);
      _candLook.y += (overTop - overBottom) * 0.8;
    } else if (overBottom > 0) {
      const prevLookY = _candLook.y;
      _candLook.y -= overBottom * 1.1;
      if (prevLookY <= LOOK_Y_MIN + 0.01) _candEye.z += 0.45;
    } else if (overTop > 0) {
      const prevLookY = _candLook.y;
      _candLook.y += overTop * 1.1;
      if (prevLookY >= LOOK_Y_MAX - 0.01) _candEye.z += 0.45;
    }

    clampEye(_candEye);
    clampLook(_candLook);
  }
}

/**
 * Advance camera framing one frame toward the safe, composed target. Pure & DOM-free.
 */
export function stepCameraFraming(state, input, dt, snap = false) {
  const { viewport, safe, cat, action = {}, interaction = {} } = input;

  // Preserve manual orbit/drag unless snapping explicitly.
  if (interaction?.dragging && !snap) {
    return { eye: state.eye, look: state.look, zoomed: state.zoomed, settled: state.settled };
  }

  const preset = interaction?.preset ?? 'default';
  if (preset === 'free') {
    return stepFreeCamera(state, dt, snap);
  }
  if (preset === 'follow') {
    return stepFollowCamera(state, cat, viewport, dt, snap);
  }
  const calmFocus = !!(action?.focusing && !action?.stringOn && !interaction?.dragging && preset === 'default');
  const dx = interaction?.reducedMotion || calmFocus ? 0 : clamp(interaction?.drift?.x ?? 0, -1, 1);
  const dy = interaction?.reducedMotion || calmFocus ? 0 : clamp(interaction?.drift?.y ?? 0, -1, 1);

  if (preset === 'room' || preset === 'floor' || preset === 'chair') {
    return stepPresetCamera(state, preset, cat, viewport, dx, dy, dt, snap);
  }

  const close = !!action?.close;
  if (close) {
    const ndcMidY = (safe.ndcTop + safe.ndcBottom) * 0.5;
    const shortOffset = ndcMidY * 0.28;
    _candEye.set(
      clamp(cat.head.x * 0.8 + 0.05 + dx * 0.18, EYE_X_MIN, EYE_X_MAX),
      clamp(cat.head.y + 0.15 + dy * 0.1, EYE_Y_MIN, 3.0),
      clamp(cat.pos.z + (viewport.aspect < 1 ? 3.5 : 2.35), 5.6, 8.8),
    );
    _candLook.set(
      clamp(cat.head.x, LOOK_X_MIN, LOOK_X_MAX),
      clamp(cat.head.y - shortOffset, LOOK_Y_MIN, LOOK_Y_MAX),
      clamp(cat.head.z, 0.5, 2.0),
    );
    state.anchorX = _candLook.x;
    state.settled = false;
    const t = snap ? 1 : ease(2.8, dt);
    state.eye.lerp(_candEye, t);
    state.look.lerp(_candLook, t);
    return { eye: state.eye, look: state.look, zoomed: state.zoomed, settled: state.settled };
  }

  // Velocity look-ahead (150ms, bounded, reversal-safe).
  const speed = cat.speed ?? 0;
  const rawLeadX = speed < 0.08 ? 0 : clamp((cat.vel?.x ?? 0) * 0.15, -0.45, 0.45);
  const rawLeadZ = speed < 0.08 ? 0 : clamp((cat.vel?.z ?? 0) * 0.15, -0.35, 0.35);
  const leadT = snap ? 1 : ease(4.5, dt);
  state.leadX = lerp(state.leadX, rawLeadX, leadT);
  state.leadZ = lerp(state.leadZ, rawLeadZ, leadT);

  const rawZoom =
    cat.pos.z > 3.2 || action?.pairPos || action?.jumpDest
      ? 0
      : clamp(
          Math.max((action?.engaged ?? 0) * 0.45, action?.purr ?? 0, action?.focus ?? 0) -
            (action?.stringOn ? 0.35 : 0),
          0,
          0.85,
        );
  const wantZoom = interaction?.reducedMotion ? Math.min(rawZoom, 0.45) : rawZoom;

  const resting =
    !cat.inAir &&
    speed < 0.05 &&
    !action?.pairPos &&
    !action?.jumpDest &&
    !action?.visitorPos &&
    !action?.stringOn &&
    Math.abs(dx) < 0.001 &&
    Math.abs(dy) < 0.001;

  // Hold completely still once settled at rest (unless zoom target changed or head left safe region).
  if (
    !snap &&
    resting &&
    state.settled &&
    Math.abs(wantZoom - state.zoomed) < 0.01 &&
    isPointInsideSafe(cat.head, state.eye, state.look, viewport, safe, 0.06)
  ) {
    return { eye: state.eye, look: state.look, zoomed: state.zoomed, settled: true };
  }

  // Central deadzone prevents micro-sway from creeping the camera while keeping active moves framed.
  const rawX = clamp(cat.pos.x + state.leadX, -2.95, 2.45);
  const deadX = calmFocus ? 0.65 : viewport.aspect > 1 ? 0.55 : 0.24;
  const hasActionTarget = !!(action?.pairPos || action?.jumpDest || action?.visitorPos);

  if (snap || hasActionTarget) {
    let composedX = rawX;
    if (action?.pairPos) composedX = (cat.head.x + action.pairPos.x) * 0.5;
    if (action?.jumpDest) composedX = lerp(composedX, action.jumpDest.x, 0.4);
    if (action?.visitorPos) composedX = lerp(composedX, clamp(action.visitorPos.x, -3.2, 3.0), 0.3);
    composedX = clamp(composedX, -2.95, 2.45);
    state.anchorX = lerp(state.anchorX, composedX, snap ? 1 : ease(3.0, dt));
  } else if (Math.abs(rawX - state.anchorX) > deadX) {
    const edgeTarget = rawX > state.anchorX ? rawX - deadX : rawX + deadX;
    state.anchorX = lerp(state.anchorX, edgeTarget, ease(4.0, dt));
  }

  state.zoomed += (wantZoom - state.zoomed) * (snap ? 1 : ease(0.7, dt));

  const { points, visitorPt } = buildFramingPoints(cat, action);

  const { height, aspect } = viewport;
  const lookXMin = aspect > 1.3 ? -2.35 : LOOK_X_MIN;
  const follow = lerp(0.92, 0.22, clamp((aspect - 0.5) / 1.1));
  const baseZ = 8.4 - state.zoomed * 2.1 * (aspect > 1 ? 1 : 0.55);
  const cx = clamp(state.anchorX, -2.95, 2.45) * lerp(follow, Math.min(1, follow + 0.78), state.zoomed);
  const shortBias = height < 520 ? -0.26 : 0;

  _candEye.set(
    clamp(0.35 * (aspect > 1 ? 1 : 0.15) + cx * 0.75 + dx * 0.2, EYE_X_MIN, EYE_X_MAX),
    clamp(lerp(2.2, 1.75 + (cat.pos.y ?? 0) * 0.4, state.zoomed) + dy * 0.1, EYE_Y_MIN, EYE_Y_MAX),
    clamp(baseZ, EYE_Z_MIN, EYE_Z_MAX),
  );
  _candLook.set(
    clamp(cx, lookXMin, LOOK_X_MAX),
    clamp(lerp(1.28, 0.48 + cat.head.y * 0.55, state.zoomed * 0.85) + shortBias, LOOK_Y_MIN, LOOK_Y_MAX),
    0,
  );

  if (action?.pairPos) {
    _candLook.x = clamp((cat.head.x + action.pairPos.x) * 0.5, lookXMin, LOOK_X_MAX);
    _candEye.x = clamp(_candLook.x * 0.76 + 0.28, EYE_X_MIN, EYE_X_MAX);
  }
  if (action?.jumpDest) {
    _candLook.x = clamp(lerp(_candLook.x, action.jumpDest.x, 0.4), lookXMin, LOOK_X_MAX);
    _candEye.x = clamp(lerp(_candEye.x, _candLook.x * 0.82 + 0.18, 0.4), EYE_X_MIN, EYE_X_MAX);
    _candLook.y = clamp(lerp(_candLook.y, action.jumpDest.y, 0.35), LOOK_Y_MIN, LOOK_Y_MAX);
  }
  if (visitorPt) {
    _candLook.x = clamp(lerp(_candLook.x, visitorPt.x, 0.3), lookXMin, LOOK_X_MAX);
    _candEye.x = clamp(lerp(_candEye.x, _candLook.x * 0.82 + 0.18, 0.3), EYE_X_MIN, EYE_X_MAX);
    _candLook.y = clamp(lerp(_candLook.y, visitorPt.y, 0.25), LOOK_Y_MIN, LOOK_Y_MAX);
  }

  fitPointsToSafeRegion(points, viewport, safe);

  const headInSafe = isPointInsideSafe(cat.head, state.eye, state.look, viewport, safe, 0);
  const rate = headInSafe ? 1.9 : 3.8;
  const t = snap ? 1 : ease(rate, dt);

  state.eye.lerp(_candEye, t);
  state.look.lerp(_candLook, t);
  state.settled =
    resting &&
    Math.abs(wantZoom - state.zoomed) < 0.01 &&
    state.eye.distanceTo(_candEye) < 0.015 &&
    state.look.distanceTo(_candLook) < 0.015;

  return { eye: state.eye, look: state.look, zoomed: state.zoomed, settled: state.settled };
}
