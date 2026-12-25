import { describe, expect, it } from 'vitest';
import { BLOCKS, BOX_BLOCKS, PERCH } from './room.js';
import { DISH } from './dish.js';
import { BOWL } from './bowl.js';
import { CAT_R, collectObstacles, resolvePoint, steerDirection } from './nav.js';
import { clamp, ease, lerp, wrap } from './util.js';

function isPenetrating(x: number, z: number, obs: { circles: number[][]; boxes: number[][] }, margin = 0.02) {
  for (const [bx, bz, r] of obs.circles) {
    if (Math.hypot(x - bx, z - bz) < r + CAT_R - margin) return `circle(${bx},${bz},${r})`;
  }
  for (const [x0, x1, z0, z1] of obs.boxes) {
    const cx = clamp(x, x0, x1), cz = clamp(z, z0, z1);
    if (Math.hypot(x - cx, z - cz) < CAT_R - margin) return `box(${x0},${x1},${z0},${z1})`;
  }
  return null;
}

function simulateWalk(start: [number, number], goal: [number, number], extra: { box?: any; vacuum?: any } = {}, maxSeconds = 8) {
  const obs = collectObstacles(extra);
  let x = start[0], z = start[1], yaw = 0, speed = 0;
  const dt = 0.02;
  let worstClip: string | null = null;
  for (let t = 0; t < maxSeconds; t += dt) {
    const dx = goal[0] - x, dz = goal[1] - z, d = Math.hypot(dx, dz);
    if (d < 0.09) return { reached: true, t, x, z, worstClip };
    const dir = steerDirection(x, z, goal[0], goal[1], CAT_R, obs);
    const heading = dir.x || dir.z ? Math.atan2(dir.x, dir.z) : Math.atan2(dx, dz);
    const turn = wrap(heading - yaw);
    yaw += clamp(turn * 6.5, -5, 5) * dt;
    const targetSpeed = 1.1 * clamp(Math.cos(turn) * 1.15, 0.12, 1) * clamp(d / 0.3, 0.3, 1);
    speed = lerp(speed, targetSpeed, ease(6, dt));
    const res = resolvePoint(x + Math.sin(yaw) * speed * dt, z + Math.cos(yaw) * speed * dt, CAT_R, obs, { x: goal[0], z: goal[1] });
    x = res.x; z = res.z;
    const clip = isPenetrating(x, z, obs);
    if (clip && !worstClip) worstClip = clip;
  }
  return { reached: false, t: maxSeconds, x, z, worstClip };
}

describe('Theo floor navigation and anti-clipping', () => {
  const vacuum = { x: -0.86, z: -1.36 };
  const targets: Record<string, [number, number]> = {
    plant: [-2.02, -1.16],
    player: [2.45, 0.35],
    scratch: [1.48, -0.58],
    eat: [DISH.x - 0.79, DISH.z + 0.3],
    drink: [BOWL.x - 0.86 * 0.92, BOWL.z - 0.86 * 0.39],
    tableFrom: PERCH.table.from as [number, number],
    chairFrom: PERCH.chair.from as [number, number],
    benchFrom: PERCH.bench.from as [number, number],
  };

  it('keeps every activity target completely clear of all furniture obstacles', () => {
    const obs = collectObstacles({ vacuum });
    for (const [name, [x, z]] of Object.entries(targets)) {
      expect(isPenetrating(x, z, obs, 0), `target ${name} overlaps obstacle`).toBeNull();
    }
  });

  it('reaches the monstera plant cleanly from across the room without getting stuck on the table', () => {
    for (const start of [[0.3, 1.3], [2.45, 0.35], [-1.85, 0.25], [1.6, 0.1], [-0.25, -0.92]] as [number, number][]) {
      const res = simulateWalk(start, targets.plant, { vacuum }, 8);
      expect(res.reached, `failed to reach plant from ${start}, ended at (${res.x.toFixed(2)}, ${res.z.toFixed(2)})`).toBe(true);
      expect(res.worstClip).toBeNull();
    }
  });

  it('reaches every room activity spot from the center and opposite corners without clipping', () => {
    const starts: [number, number][] = [[0.2, 1.2], [-2.02, -1.16], [2.45, 0.35]];
    for (const [name, goal] of Object.entries(targets)) {
      for (const start of starts) {
        const res = simulateWalk(start, goal, { vacuum }, 9);
        expect(res.reached, `failed to reach ${name} from ${start}, ended at (${res.x.toFixed(2)}, ${res.z.toFixed(2)})`).toBe(true);
        expect(res.worstClip, `clipped ${res.worstClip} walking to ${name} from ${start}`).toBeNull();
      }
    }
  });

  it('steers cleanly around a cardboard box placed in the middle of the room', () => {
    const box = { here: true, pos: { x: 0, z: 0.4 }, spec: { w: 1.0, d: 1.02, h: 0.46 } };
    const res = simulateWalk([1.8, 1.4], targets.plant, { box, vacuum }, 9);
    expect(res.reached).toBe(true);
    expect(res.worstClip).toBeNull();
  });

  it('projects leap targets out of the side table, window seat, armchair, crate and bowls', () => {
    const obs = collectObstacles({ vacuum });
    const badPoints: [number, number][] = [
      [-3.12, 0.05], // inside side table
      [-0.35, -2.1], // inside window seat
      [2.75, -1.12], // inside armchair
      [3.45, 0.25],  // inside record crate
      [1.0, -1.0],   // inside water bowl
      [DISH.x, DISH.z], // inside food dish
    ];
    for (const [x, z] of badPoints) {
      const q = resolvePoint(x, z, CAT_R, obs);
      expect(q.hit).toBe(true);
      expect(isPenetrating(q.x, q.z, obs)).toBeNull();
    }
  });
});
