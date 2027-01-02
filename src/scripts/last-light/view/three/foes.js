// The Hush: ink with something burning inside. Every kind is one shape, drawn as many times as there are of it in one go.
import * as T from 'three';
import { Build } from './kit.js';
import { INK } from './look.js';
import { HEAD_GAP } from '../../sim/foes/choir';
import { BLADE } from '../../sim/foes/clockhand';

const PI = Math.PI, TAU = PI * 2, HUSH = '#1C1030', HUSH2 = '#36184E', M = INK.magenta;
const eyes = (b, gap, y, z, s = 1, lean = 0.4) => { for (const k of [-1, 1]) b.box(0.4 * s, 0.14 * s, 0.1, { at: [k * gap, y, z], turn: [0, 0, k * lean], color: M, glow: 1 }); return b; };
const spikes = (b, n, r, long, wide, color = HUSH, z = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, h = long * (1 + (i % 3) * 0.28); b.cyl(0, wide, h, { at: [Math.cos(a) * (r + h * 0.35), Math.sin(a) * (r + h * 0.35), z], turn: [0, 0, a - PI / 2], color, sides: 4 }); } return b; };

/** One shape each, in the same size as the sim's: one unit here is ten there. Facing the camera, or along +x if it flies. */
const SHAPES = {
  gnat: (b) => { b.cyl(0, 0.44, 1.5, { at: [0.22, 0, 0], turn: [0, 0, -PI / 2], color: HUSH, sides: 4 }).cyl(0, 0.3, 0.5, { at: [-0.62, 0, 0], turn: [0, 0, PI / 2], color: M, glow: 0.7, sides: 4 }); for (const s of [-1, 1]) b.plate([[0, 0], [-0.85, s * 0.95], [-0.35, s * 0.1]], 0.07, { at: [0, 0, 0.1], color: HUSH2 }).box(0.3, 0.1, 0.1, { at: [0.35, s * 0.15, 0.32], turn: [0, 0, s * -0.4], color: M, glow: 1 }); },
  moth: (b) => {
    for (const s of [-1, 1]) { const w = (p, o) => b.plate(p.map(([x, y]) => [x * s, y]), 0.09, { wag: 0.34, ...o }); w([[0.2, 0.2], [1.7, 1.25], [1.95, 0.35], [1.3, -0.1], [0.3, -0.1]], { color: HUSH2 }); w([[0.2, 0], [1.25, -0.15], [1.1, -1.1], [0.55, -0.8]], { color: HUSH }); w([[0.9, 0.42], [1.55, 0.85], [1.55, 0.4]], { at: [0, 0, 0.08], color: M, glow: 0.7 }); b.pipe([[s * 0.1, 0.5, 0], [s * 0.35, 1.05, 0.1], [s * 0.7, 1.2, 0.2]], 0.045, { color: M, glow: 0.4, sides: 4 }); }
    eyes(b.ball(0.42, { size: [0.8, 1.35, 0.8], color: HUSH, sides: 10 }), 0.16, 0.24, 0.34, 0.6);
  },
  mine: (b) => { spikes(b.ball(0.78, { color: HUSH, sides: 14 }), 10, 0.6, 0.55, 0.2).ring(0.8, 0.09, { turn: [1.2, 0.3, 0], color: HUSH2, sides: 18 }).coin(0.36, 0.1, { at: [0, 0, 0.74], color: M, glow: 1, sides: 12 }).coin(0.14, 0.12, { at: [0, 0, 0.77], color: INK.void, sides: 8 }); },
  snuffer: (b) => { b.cyl(0.35, 1.35, 1.6, { at: [0, 0, 0], color: HUSH, sides: 8 }).ring(1.34, 0.12, { at: [0, -0.8, 0], turn: [PI / 2, 0, 0], color: HUSH2, sides: 16 }).cyl(0, 0.3, 0.9, { at: [0, 1.15, 0], color: HUSH2, sides: 5 }).coin(0.38, 0.1, { at: [0, -0.05, 0.92], turn: [-0.5, 0, 0], color: M, glow: 1, sides: 12 }); for (const s of [-1, 1]) b.cyl(0, 0.24, 0.9, { at: [s * 1.1, 0.35, 0], turn: [0, 0, -s * 0.7], color: HUSH2, sides: 4 }); },
  leech: (b) => { b.ball(0.95, { at: [0, -0.1, 0], size: [1.35, 0.72, 0.9], color: HUSH, sides: 14 }); for (let i = 0; i < 4; i++) b.cyl(0, 0.2, 0.55, { at: [(i - 1.5) * 0.5, 0.62 - Math.abs(i - 1.5) * 0.13, 0], turn: [0, 0, (1.5 - i) * 0.25], color: HUSH2, sides: 4 }); eyes(b, 0.34, 0.1, 0.78, 0.9); for (let i = 0; i < 5; i++) b.cyl(0, 0.07, 0.24, { at: [(i - 2) * 0.24, -0.34, 0.76], turn: [PI, 0, 0], color: INK.bone, sides: 4 }); },
  ray: (b) => { for (const s of [-1, 1]) b.plate([[0, 0.85], [s * 2.5, 0.1], [s * 1.3, -0.3], [0, -0.75]], 0.18, { wag: 0.16, color: s < 0 ? HUSH : HUSH2 }).plate([[s * 1.1, 0.35], [s * 2.1, 0.1], [s * 1.2, 0]], 0.1, { at: [0, 0, 0.12], wag: 0.16, color: M, glow: 0.55 }); eyes(b.ball(0.62, { size: [1, 1.1, 0.6], color: HUSH, sides: 12 }), 0.26, 0.22, 0.38, 0.8).pipe([[0, -0.6, 0], [0.3, -1.3, 0], [-0.1, -2.1, 0]], 0.07, { color: HUSH2, sides: 5 }).gem(0.18, { at: [-0.1, -2.2, 0], color: M, glow: 1 }); },
  choir: (b) => { spikes(b.ball(0.82, { size: [0.85, 1.05, 0.8], color: HUSH, sides: 14 }), 6, 0.62, 0.5, 0.22, HUSH2, -0.15); eyes(b, 0.28, 0.24, 0.66, 0.75).ring(0.24, 0.07, { at: [0, -0.32, 0.64], color: M, glow: 0.6, sides: 12 }); },
  /** A Choir's head with its mouth open. */
  singer: (b) => { spikes(b.ball(0.95, { size: [0.85, 1.15, 0.8], color: HUSH, sides: 14 }), 8, 0.7, 0.7, 0.22, HUSH2, -0.15); eyes(b, 0.32, 0.42, 0.7, 0.9, 0.7).coin(0.42, 0.12, { at: [0, -0.3, 0.76], color: M, glow: 1, sides: 14 }).coin(0.2, 0.14, { at: [0, -0.3, 0.79], color: INK.bone, glow: 1, sides: 10 }); },
  /** Your own ship, the last time it didn't make it. */
  echo: (b) => { b.ball(1.3, { size: [1, 0.9, 0.9], color: HUSH, sides: 16 }).cyl(0.5, 0.8, 0.3, { at: [0, 1.15, 0], color: HUSH2, sides: 10 }).cyl(0.4, 0.85, 0.8, { at: [0, -1.35, 0], color: HUSH2, sides: 10 }).pipe([[1, -0.2, 0], [1.7, 0.3, 0], [2, 0.9, 0]], 0.2, { color: HUSH2 }); for (const s of [-1, 1]) b.pipe([[s * 0.8, -0.8, 0], [s * 1.3, -1.9, 0.1]], 0.1, { color: HUSH2 }).cyl(0, 0.18, 0.45, { at: [s * 0.3, 0.55, 0.85], color: HUSH2, sides: 4 }); eyes(b, 0.3, 0.1, 1.14, 1, 0.5).ring(0.72, 0.1, { at: [0, 0.05, 1.05], color: M, glow: 0.5, sides: 20 }); },
  needle: (b) => { b.cyl(0, 0.44, 2.5, { at: [0.85, 0, 0], turn: [0, 0, -PI / 2], color: HUSH, sides: 5 }).cyl(0, 0.44, 1.2, { at: [-1, 0, 0], turn: [0, 0, PI / 2], color: HUSH2, sides: 5 }).ring(0.42, 0.09, { at: [-0.35, 0, 0], turn: [0, PI / 2, 0], color: M, glow: 0.9, sides: 10 }).gem(0.16, { at: [2.1, 0, 0], size: [1.6, 0.7, 0.7], color: M, glow: 1 }); for (const s of [-1, 1]) b.plate([[-0.8, s * 0.2], [-1.9, s * 0.95], [-1.35, s * 0.1]], 0.1, { color: HUSH2 }).box(0.34, 0.1, 0.1, { at: [0.35, s * 0.15, 0.3], turn: [0, 0, -s * 0.3], color: M, glow: 1 }); },
  clockhand: (b) => { b.coin(1, 0.8, { color: HUSH, sides: 18 }).ring(1, 0.16, { at: [0, 0, 0.4], color: '#8A6238', sides: 20 }).gear(1.3, 10, 0.3, { at: [0, 0, -0.3], color: HUSH2 }).box(3, 0.24, 1.3, { at: [0, 1.12, 0], color: INK.gold, glow: 0.35 }); eyes(b, 0.3, -0.05, 0.5, 0.8); },
  /** All mouth. */
  spitter: (b) => { b.ball(0.95, { at: [0, 0.1, 0], size: [1, 1.15, 0.9], color: HUSH, sides: 14 }).ring(0.5, 0.16, { at: [0, -0.25, 0.72], color: HUSH2, sides: 14 }).coin(0.4, 0.1, { at: [0, -0.25, 0.74], color: M, glow: 0.9, sides: 12 }).ball(0.2, { at: [0, 0.62, 0.7], color: M, glow: 1, sides: 9, rings: 6 }); for (let i = 0; i < 5; i++) { const u = (i - 2) * 0.36; b.pipe([[u, -0.75, 0], [u * 1.5, -1.3, 0.1], [u * 1.2, -1.9 + Math.abs(i - 2) * 0.2, 0]], 0.1, { color: i % 2 ? HUSH2 : HUSH, sides: 5 }); } for (const s of [-1, 1]) b.cyl(0, 0.24, 0.85, { at: [s * 0.62, 1.1, 0], turn: [0, 0, -s * 0.5], color: HUSH2, sides: 4 }); },
  /** Pointing up, from its hub. */
  blade: (b) => { const L = BLADE / 10; b.plate([[-0.55, 0], [-0.3, L * 0.5], [-0.62, L * 0.72], [0, L], [0.62, L * 0.72], [0.3, L * 0.5], [0.55, 0]], 0.26, { color: HUSH2 }).plate([[-0.16, 0.8], [0, L * 0.94], [0.16, 0.8]], 0.34, { color: M, glow: 0.7 }); },
  any: (b) => { eyes(spikes(b.ball(0.9, { color: HUSH, sides: 14 }), 8, 0.7, 0.7, 0.24), 0.34, 0.08, 0.84); },
  /** What hits you. */
  shot: (b) => { b.gem(0.52, { color: M, glow: 1 }).gem(0.28, { at: [0, 0, 0.35], color: INK.bone, glow: 1 }); },
  coil: (b) => { b.ball(1.6, { size: [0.8, 1, 0.9], color: HUSH, sides: 18 }).ring(1.5, 0.2, { turn: [0, PI / 2, 0], color: HUSH2, sides: 22 }).cyl(0, 0.6, 1.6, { at: [0, 2, 0], turn: [0, 0, 0.25], color: HUSH2, sides: 4 }).coin(0.5, 0.2, { at: [0, 0, 1.36], color: M, glow: 0.5, sides: 14 }).coin(0.26, 0.24, { at: [0, 0, 1.38], color: HUSH, sides: 10 }); for (const s of [-1, 1]) b.cyl(0, 0.3, 1, { at: [0, -0.9, s * 1.1], turn: [s * 2.4, 0, 0], color: HUSH2, sides: 4 }); },
  crown: (b) => { b.cyl(0.95, 0.8, 0.4, { color: INK.gold, sides: 12, glow: 0.12 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.cyl(0, 0.24, 0.7, { at: [Math.cos(a) * 0.86, 0.5, Math.sin(a) * 0.86], color: INK.gold, glow: 0.12, sides: 4 }).ball(0.1, { at: [Math.cos(a) * 0.86, 0.9, Math.sin(a) * 0.86], color: INK.bone, glow: 0.6, sides: 6, rings: 4 }); } },
};
const MOST = { gnat: 90, shot: 110, coil: 12, crown: 12, blade: 10, choir: 24, singer: 8 };

class Crowd {
  constructor(geo, most, kit, group) {
    this.most = most; this.n = 0; this.state = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage); this.geo = geo;
    geo.body.setAttribute('state', this.state); this.mesh = new T.InstancedMesh(geo.body, kit.ink, most); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); group.add(this.mesh);
    if (geo.line) { geo.line.setAttribute('state', this.state); this.line = new T.InstancedMesh(geo.line, kit.foe, most); this.line.instanceMatrix.dispose?.(); this.line.instanceMatrix = this.mesh.instanceMatrix; this.line.frustumCulled = false; group.add(this.line); }
  }
  put(x, y, z, rx, ry, rz, s, flash, phase, sy = s) { if (this.n >= this.most) return; P.set(x / 10, -y / 10, z); Q.setFromEuler(E.set(rx, ry, rz)); this.mesh.setMatrixAt(this.n, X.compose(P, Q, S.set(s, sy, s))); this.state.setXYZW(this.n, flash, phase, 0, 0); this.n++; }
  flush() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.line) { this.line.count = this.n; this.line.visible = this.n > 0; } if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.state.needsUpdate = true; } this.n = 0; }
  dispose() { this.mesh.dispose(); this.line?.dispose(); this.geo.body.dispose(); this.geo.line?.dispose(); }
}
const P = new T.Vector3(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), X = new T.Matrix4();

export function createFoes(kit) {
  const group = new T.Group(), crowds = {};
  const of = (kind) => { const k = Object.hasOwn(SHAPES, kind) ? kind : 'any'; if (!crowds[k]) { const b = new Build(); SHAPES[k](b); crowds[k] = new Crowd(b.done(), MOST[k] ?? 30, kit, group); } return crowds[k]; };
  const BOSS = new Set(['lamplighter', 'undertow', 'lasthour', 'numeral']);
  return {
    group,
    update(f, t, juice) {
      const { ship } = f;
      for (const q of f.foes) {
        if (q.mode === 'dead' || BOSS.has(q.kind)) continue;
        const hit = juice?.flashed(q.id) ? 0.75 : 0, size = q.crown ? 1.5 : 1, x = q.x, y = q.y, face = Math.max(-0.7, Math.min(0.7, (ship.x - x) / 260)), bob = Math.sin(t * 2.4 + q.id) * 0.08, way = Math.atan2(-q.vy, q.vx || 1e-6), warn = q.mode === 'tell' ? 1 + Math.sin(t * 34) * 0.1 : 1, s = size * warn, c = of(q.kind);
        switch (q.kind) {
          case 'gnat': c.put(x, y, 0, t * 5 + q.id, 0, way, 1.05 * s, hit, q.id); break;
          case 'needle': c.put(x, y, 0, t * (q.mode === 'dash' ? 16 : 2), 0, q.mode === 'tell' ? -(q.a ?? 0) : Math.hypot(q.vx, q.vy) > 1 ? way : -(q.a ?? PI / 2), s, hit, q.id); break;
          case 'choir': for (let i = 0; i < 3; i++) { const open = i === q.a && q.mode === 'sing'; of(open ? 'singer' : 'choir').put(x + (i - 1) * HEAD_GAP * size, y + (open ? -5 : Math.sin(t * 3 + i * 2) * 2.4), i === 1 ? 0.3 : 0, 0, face * 0.7, (i - 1) * -0.14, s, hit, q.id); } break;
          case 'clockhand': c.put(x, y, 0, 0, 0, 0, s, hit, q.id); of('blade').put(x, y, -0.3, 0, 0, -(q.a ?? PI), size, hit, q.id); break;
          case 'mine': c.put(x, y, 0, t * 0.7 + q.id, t * 0.5, 0, size * (q.mode === 'tell' ? 1.1 + q.t * 0.5 + Math.sin(t * 40) * 0.08 : 1 + Math.sin(t * 3 + q.id) * 0.04), hit, q.id); break;
          case 'leech': { const up = q.mode === 'jump' ? 0.45 : q.mode === 'tell' ? -0.25 + Math.sin(t * 40) * 0.05 : 0; c.put(x, y, 0, 0, face, 0, size * (1 - up * 0.4), hit, q.id, size * (1 + up)); break; }
          case 'ray': c.put(x, y, 0, 0.35, 0, Math.max(-0.5, Math.min(0.5, -q.vx / 200)) + Math.sin(t * 2 + q.id) * 0.08, s, hit, t * -20 + q.id); break;
          case 'echo': for (let i = 2; i >= 0; i--) c.put(x - q.vx * i * 0.13, y - q.vy * i * 0.13, -i * 0.7, 0, Math.max(-0.5, Math.min(0.5, q.vx / 260)), 0, s * (1 - i * 0.12), i ? 0 : hit, q.id); break;
          case 'moth': c.put(x, y, q.mode === 'cling' ? 1.9 : 0, 0.15, face, Math.sin(t * 3 + q.id) * 0.2, s, hit, q.id); break;
          case 'coil': c.put(x, y, 0, t * 1.2 + (q.n ?? 0) * 0.5, 0, way, 1.08 - (q.n ?? 0) * 0.045, hit, q.id); break;
          default: c.put(x, y + bob * 10, 0, 0, face, bob, s, hit, q.id);
        }
        if (q.crown) of('crown').put(x, y - 22 * size - Math.sin(t * 3) * 2, 0, 0.25, t * 1.5, 0, 1.1, 0, 0);
      }
      const shots = of('shot'); for (const q of f.shots) shots.put(q.x, q.y, 0, t * 5, t * 7, 0, 1 + Math.sin(t * 18 + q.x) * 0.1, 0, 0);
      for (const k in crowds) crowds[k].flush();
    },
    dispose() { for (const k in crowds) crowds[k].dispose(); },
  };
}
