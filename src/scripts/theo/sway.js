/**
 * What the loose ends of him do when the rest of him moves: his tail trails
 * behind and swings past, and his ears give a little bounce. Everything else
 * about how he moves is in theo-rig.js.
 */
import { clamp } from './util.js';

/** One springy thing at rest at 0. `f` is how quick it is, `z` how soon it settles. It lands in the same place at any frame rate. */
export function spring(f, z, most) {
  const w = f * Math.sqrt(1 - z * z); let v = 0;
  const s = {
    x: 0,
    /** What it hangs from moved by `by`, and it stays where it was. */
    pull(by) { s.x = clamp(s.x - by, -most, most); },
    step(dt) { const e = Math.exp(-z * f * dt), c = Math.cos(w * dt), n = Math.sin(w * dt) / w, x = s.x; s.x = e * (x * c + (v + z * f * x) * n); v = e * (v * c - (f * f * x + z * f * v) * n); },
    still() { s.x = v = 0; },
  };
  return s;
}

/** `joints` is how many the tail has. Angles are degrees. */
export function makeSway(joints) {
  // The tip is slower than the root, so a turn runs down the tail like a wave.
  const tail = Array.from({ length: joints }, (_, i) => { const f = 11 - (i / (joints - 1)) * 5; return { w: spring(f, 0.3, 12), p: spring(f, 0.34, 9) }; });
  const ears = [25, 22].map((f) => ({ p: spring(f, 0.24, 11), r: spring(f, 0.24, 9), aimY: 0, aimP: 0 }));
  const all = [...tail.flatMap((j) => [j.w, j.p]), ...ears.flatMap((e) => [e.p, e.r])];
  const KEYS = ['turn', 'x', 'z', 'up', 'nod', 'look', 'high'];
  const was = { turn: 0, x: 0, z: 0, up: 0, nod: 0, look: 0, high: 0 };
  const d = { turn: 0, x: 0, z: 0, up: 0, nod: 0, look: 0, high: 0 };
  let hasWas = false;
  return {
    tail, ears,
    still() {
      hasWas = false;
      for (const s of all) s.still();
      for (const e of ears) { e.aimY = 0; e.aimP = 0; }
    },
    /** `turn` and `side`, `up`: which way his hips face and where they are. `nod`, `look`, `high`: the same for his head. */
    update(dt, now) {
      for (let i = 0; i < KEYS.length; i++) {
        const k = KEYS[i];
        const val = now[k];
        d[k] = hasWas ? val - was[k] : 0;
        was[k] = val;
      }
      hasWas = true;
      d.turn -= Math.round(d.turn / 360) * 360; d.look -= Math.round(d.look / 360) * 360;
      // He was put somewhere else, which is not the same as moving there.
      if (Math.abs(d.turn) > 70 || Math.hypot(d.x, d.z) > 0.6 || Math.abs(d.up) > 0.6) {
        this.still();
        for (let i = 0; i < KEYS.length; i++) { const k = KEYS[i]; was[k] = now[k]; }
        hasWas = true;
        return;
      }
      const a = (now.turn * Math.PI) / 180, side = d.x * Math.cos(a) - d.z * Math.sin(a);
      for (const j of tail) { j.w.pull(side * 9 - d.turn * 0.13); j.p.pull(d.up * 11); }
      for (const e of ears) { e.p.pull(d.nod * 0.35 + d.high * 45); e.r.pull(d.look * 0.16); }
      for (const s of all) s.step(dt);

      const aim = now.earAim;
      const w = aim && aim.weight > 0 ? clamp(aim.weight, 0, 1) : 0;
      const yaw = w > 0 ? (aim.yaw ?? 0) : 0;
      const pitch = w > 0 ? (aim.pitch ?? 0) : 0;
      const baseYaw = clamp(yaw * 0.45, -26, 26);
      const targetP = clamp(pitch * 0.14, -8, 8) * w;
      const t = 1 - Math.exp(-18 * dt);
      for (let i = 0; i < ears.length; i++) {
        const bias = i === 0 ? (yaw > 0 ? 1 : 0.55) : (yaw < 0 ? 1 : 0.55);
        const targetY = baseYaw * bias * w;
        ears[i].aimY += (targetY - ears[i].aimY) * t;
        ears[i].aimP += (targetP - ears[i].aimP) * t;
      }
    },
  };
}
