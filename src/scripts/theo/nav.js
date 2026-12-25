/**
 * Floor collision and obstacle steering for Theo and his toys.
 * Keeps grounded movement, leaps, boxes, yarn and treats clear of furniture and walls.
 */
import { BLOCKS, BOX_BLOCKS } from './room.js';
import { clamp } from './util.js';

/** Theo's solid body radius on the floor. */
export const CAT_R = 0.28;
/** Walkable room walls (leaving room for his body inside left, right and back walls). */
export const ROOM_WALK = { x0: -3.52, x1: 4.45, z0: -2.25, z1: 5.2 };

/**
 * Gather active floor circles and axis-aligned boxes for the current room state.
 * @param {{ box?: any, vacuum?: any, ignoreBox?: boolean, ignoreCrumb?: boolean, extra?: number[][] | null }} [opts]
 */
export function collectObstacles({ box = null, vacuum = null, ignoreBox = false, ignoreCrumb = false, extra = null } = {}) {
  const circles = BLOCKS.slice();
  if (box?.here && !ignoreBox && box.spec) circles.push([box.pos.x, box.pos.z, Math.max(box.spec.w, box.spec.d) * 0.56]);
  if (vacuum && !ignoreCrumb) circles.push([vacuum.x, vacuum.z, 0.37]);
  if (extra) for (const c of extra) circles.push(c);
  return { circles, boxes: BOX_BLOCKS };
}

/**
 * Hard-project a floor point out of every solid obstacle and room wall.
 * @param {number} x
 * @param {number} z
 * @param {number} [radius]
 * @param {{ circles: number[][], boxes: number[][] }} [obstacles]
 * @param {{ x: number, z: number } | null} [goal]
 */
export function resolvePoint(x, z, radius = CAT_R, obstacles = { circles: BLOCKS, boxes: BOX_BLOCKS }, goal = null) {
  let px = clamp(x, ROOM_WALK.x0, ROOM_WALK.x1), pz = clamp(z, ROOM_WALK.z0, ROOM_WALK.z1), hit = px !== x || pz !== z;
  for (let pass = 0; pass < 3; pass++) {
    for (const [bx, bz, r] of obstacles.circles) {
      let R = r + radius;
      if (goal) {
        const gd = Math.hypot(goal.x - bx, goal.z - bz);
        if (gd < R) R = Math.max(r + 0.05, gd - 0.02);
      }
      const ex = px - bx, ez = pz - bz, e = Math.hypot(ex, ez);
      if (e < R) {
        hit = true;
        if (e < 1e-5) {
          const cx = -bx, cz = 0.8 - bz, cl = Math.hypot(cx, cz) || 1;
          px = bx + (cx / cl) * R; pz = bz + (cz / cl) * R;
        } else {
          px = bx + (ex / e) * R; pz = bz + (ez / e) * R;
        }
      }
    }
    for (const [x0, x1, z0, z1] of obstacles.boxes) {
      const cx = clamp(px, x0, x1), cz = clamp(pz, z0, z1);
      const ex = px - cx, ez = pz - cz, e = Math.hypot(ex, ez);
      if (e === 0) {
        hit = true;
        const dL = x0 - radius >= ROOM_WALK.x0 ? px - x0 : Infinity;
        const dR = x1 + radius <= ROOM_WALK.x1 ? x1 - px : Infinity;
        const dB = z0 - radius >= ROOM_WALK.z0 ? pz - z0 : Infinity;
        const dF = z1 + radius <= ROOM_WALK.z1 ? z1 - pz : Infinity;
        const m = Math.min(dL, dR, dB, dF);
        if (m === dR) px = x1 + radius;
        else if (m === dL) px = x0 - radius;
        else if (m === dF) pz = z1 + radius;
        else pz = z0 - radius;
      } else if (e < radius) {
        hit = true;
        px = cx + (ex / e) * radius;
        pz = cz + (ez / e) * radius;
      }
    }
    const nx = clamp(px, ROOM_WALK.x0, ROOM_WALK.x1), nz = clamp(pz, ROOM_WALK.z0, ROOM_WALK.z1);
    if (nx !== px || nz !== pz) { hit = true; px = nx; pz = nz; }
  }
  return { x: px, z: pz, hit };
}

/**
 * Compute a unit steering direction from (px, pz) toward (gx, gz) that curves smoothly
 * around obstacles ahead instead of walking straight into them.
 */
export function steerDirection(px, pz, gx, gz, radius = CAT_R, obstacles = { circles: BLOCKS, boxes: BOX_BLOCKS }) {
  const toX = gx - px, toZ = gz - pz, goalDist = Math.hypot(toX, toZ);
  if (goalDist < 1e-4) return { x: 0, z: 0 };
  const ux = toX / goalDist, uz = toZ / goalDist;
  let sx = 0, sz = 0;

  const avoid = (bx, bz, r) => {
    const R = r + radius + 0.16;
    const ox = bx - px, oz = bz - pz;
    const proj = ox * ux + oz * uz;
    if (proj < -0.25 || proj > Math.min(goalDist, 2.4)) return;
    const t = clamp(proj, 0, goalDist);
    const perpX = ox - ux * t, perpZ = oz - uz * t, perp = Math.hypot(perpX, perpZ);
    if (perp >= R) return;
    // Choose the tangent away from the obstacle center (or toward room center if dead-on).
    let tx, tz;
    if (perp > 0.04) {
      tx = -perpX / perp; tz = -perpZ / perp;
    } else {
      const lx = -uz, lz = ux;
      const toMid = lx * (0 - bx) + lz * (0.9 - bz);
      const s = toMid >= 0 ? 1 : -1;
      tx = lx * s; tz = lz * s;
    }
    // Keep forward progress while curving around.
    const w = ((R - perp) / R) * (1 - clamp(proj / 2.4, 0, 0.6)) * 2.2;
    sx += tx * w; sz += tz * w;
  };

  for (const [bx, bz, r] of obstacles.circles) {
    if (Math.hypot(gx - bx, gz - bz) < r + radius) continue;
    avoid(bx, bz, r);
  }
  for (const [x0, x1, z0, z1] of obstacles.boxes) {
    // Check both the closest point to Theo and the closest point to the midpoint of the step ahead.
    const ahead = Math.min(goalDist, 0.9);
    const mx = px + ux * ahead, mz = pz + uz * ahead;
    const cx1 = clamp(px, x0, x1), cz1 = clamp(pz, z0, z1);
    const cx2 = clamp(mx, x0, x1), cz2 = clamp(mz, z0, z1);
    avoid(cx1, cz1, 0);
    if (Math.hypot(cx2 - cx1, cz2 - cz1) > 0.08) avoid(cx2, cz2, 0);
  }

  const dx = ux + sx, dz = uz + sz, len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, z: dz / len };
}
