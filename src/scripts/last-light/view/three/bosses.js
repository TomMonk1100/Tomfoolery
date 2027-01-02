// The three that stand between you and the Engine. Each is a few big pieces that move on their own.
import * as T from 'three';
import { Build } from './kit.js';
import { INK, inkMaterial } from './look.js';
import { model } from './places.js';
import { TALL, WEDGE } from '../../sim/foes/lamplighter';
import { FACE, HANDS } from '../../sim/foes/lasthour';

const PI = Math.PI, TAU = PI * 2, COAT = '#24143C', COAT2 = '#43205E', M = INK.magenta;
const part = (o, parent, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); parent.add(o); return o; };

/** Long legs, a long coat, a tall hat, and a pole with a snuffer on the end. */
function lamplighter(mk) {
  const g = new T.Group(), leg = TALL / 10 - 9.5;
  const coat = new Build(); coat.cyl(1.3, 3.5, 11.5, { at: [0, -7, 0], color: COAT, sides: 9 }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; coat.cyl(0, 0.95, 2.4, { at: [Math.cos(a) * 3, -13.4, Math.sin(a) * 3], turn: [PI, 0, 0], color: COAT, sides: 4 }); } for (let i = 0; i < 4; i++) coat.coin(0.3, 0.3, { at: [0, -3.5 - i * 2.1, 1.75 + i * 0.4], color: M, glow: 0.9, sides: 10 });
  for (const s of [-1, 1]) coat.cyl(0, 1.3, 2.4, { at: [s * 1.7, -1.5, 0], turn: [0, 0, -s * 0.9], color: COAT2, sides: 5 }).box(0.3, 9, 0.2, { at: [s * 0.9, -7, 2.35], turn: [-0.19, 0, s * 0.1], color: COAT2 }); coat.ring(1.5, 0.35, { at: [0, -1.6, 0], turn: [PI / 2, 0, 0], color: COAT2, sides: 16 });
  const body = part(mk(coat), g), legs = [-1, 1].map((s) => part(mk(new Build().cyl(0.34, 0.26, leg, { at: [0, -leg / 2, 0], color: COAT2, sides: 7 }).box(1, 0.5, 2, { at: [0, -leg + 0.1, 0.5], color: COAT }).ball(0.5, { at: [0, -leg * 0.45, 0], color: COAT, sides: 8 })), g, s * 1.3, -9.5, 0));
  const head = new Build(); head.ball(2, { size: [0.95, 1.05, 0.95], color: COAT, sides: 16 }).cyl(3, 3, 0.4, { at: [0, 1.4, 0], turn: [0.1, 0, 0.06], color: COAT2, sides: 20 }).cyl(1.75, 1.5, 3.9, { at: [0.1, 3.3, 0], turn: [0, 0, 0.06], color: COAT, sides: 16 }).cyl(1.62, 1.6, 0.7, { at: [0, 2, 0], turn: [0, 0, 0.06], color: M, glow: 0.25, sides: 16 }).cyl(0, 0.5, 1.7, { at: [0, -0.4, 2.1], turn: [1.7, 0, 0], color: COAT2, sides: 5 }).box(0.7, 1, 0.1, { at: [1.1, 2.3, 1.45], turn: [0, 0.5, 0.2], color: INK.bone });
  const skull = part(mk(head), g), stare = part(mk(new Build().coin(0.46, 0.3, { at: [-0.8, 0.3, 1.75], color: M, glow: 1, sides: 12 }).coin(0.46, 0.3, { at: [0.8, 0.3, 1.75], color: M, glow: 1, sides: 12 })), skull), shut = new Build(); for (const s of [-1, 1]) for (const k of [-1, 1]) shut.box(1.1, 0.24, 0.2, { at: [s * 0.8, 0.3, 1.9], turn: [0, 0, k * 0.78], color: INK.gold, glow: 0.8 });
  const closed = part(mk(shut), skull), stars = new T.Group(); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; part(mk(new Build().gem(0.4, { color: INK.gold, glow: 1 })), stars, Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6); } part(stars, skull, 0, 2.4, 0);
  const rod = new Build(); rod.cyl(0.22, 0.3, 21, { at: [5, 0, 0], turn: [0, 0, -PI / 2], color: INK.brass, sides: 8 }).cyl(0.25, 1.6, 2.6, { at: [16.6, 0, 0], turn: [0, 0, PI / 2], color: COAT2, sides: 9 }).ring(1.6, 0.18, { at: [17.8, 0, 0], turn: [0, PI / 2, 0], color: M, glow: 0.8, sides: 16 }).ball(0.6, { at: [1, 0, 0], color: COAT, sides: 9 }).ball(0.6, { at: [-2.5, 0, 0], color: COAT, sides: 9 }); for (let i = 0; i < 3; i++) rod.ring(0.34, 0.1, { at: [5 + i * 3.4, 0, 0], turn: [0, PI / 2, 0], color: INK.copper, sides: 10 });
  const pole = part(mk(rod), g, 0, -1.5, 2.6);
  return { g, pose(q, t) {
    const blind = q.mode === 'blind', walk = blind || !q.vx ? 0 : 1; legs.forEach((l, i) => { l.rotation.z = Math.sin(t * 3 + i * PI) * 0.16 * walk + (i ? 0.05 : -0.05); l.rotation.x = Math.cos(t * 3 + i * PI) * 0.3 * walk; });
    body.rotation.z = Math.sin(t * 3) * 0.02 * walk; skull.rotation.set(blind ? 0.25 : 0, blind ? Math.sin(t * 2) * 0.5 : Math.sign(q.vx || 1) * 0.35, blind ? Math.sin(t * 5) * 0.12 : Math.sin(t * 1.3) * 0.04); stare.visible = !blind; closed.visible = stars.visible = blind; stars.rotation.y = t * 3;
    const to = q.mode === 'swing' ? q.a - WEDGE + (q.t / 0.3) * WEDGE * 2 : q.mode === 'tell' && q.b === 0 ? q.a - WEDGE : blind ? 1.2 : -0.9 + Math.sin(t) * 0.08; pole.rotation.z = -to;
  } };
}

/** Something very long, swimming through the air. Its coils are drawn with the rest of the Hush. */
function undertow(mk) {
  const g = new T.Group(), b = new Build(); b.ball(1.9, { at: [-0.9, 0, 0], size: [1.25, 0.85, 1], color: COAT, sides: 18 }); for (let i = 0; i < 5; i++) b.cyl(0, 0.5, 1.8, { at: [-0.4 - i * 0.55, 1.5 - i * 0.05, 0], turn: [0, 0, 0.5 + i * 0.12], color: COAT2, sides: 4 });
  for (const s of [-1, 1]) b.coin(0.56, 0.3, { at: [0.5, 0.75, s * 1.35], turn: [0, s > 0 ? 0.35 : PI, 0], color: M, glow: 1, sides: 14 }).coin(0.2, 0.34, { at: [0.55, 0.75, s * 1.38], turn: [0, s > 0 ? 0.35 : PI, 0], color: INK.void, sides: 8 }).plate([[-1.6, s * 0.9], [-4, s * 3.6], [-2.8, s * 0.8]], 0.2, { color: COAT2 }).plate([[-1.7, s * 1.1], [-3.5, s * 3], [-2.5, s * 1]], 0.3, { color: M, glow: 0.35 });
  const head = part(mk(b), g), jaws = [1, -1].map((s) => { const j = new Build(); j.plate([[-1.4, 0], [-0.9, s * 1.5], [1.6, s * 1.45], [4.4, s * 0.3], [2, 0]], 1.9, { color: s > 0 ? COAT : COAT2 }); for (let i = 0; i < 5; i++) for (const z of [-0.8, 0.8]) j.cyl(0, 0.2, 0.8, { at: [1.2 + i * 0.62, -s * 0.2, z], turn: [s > 0 ? PI : 0, 0, 0], color: INK.bone, sides: 4 }); return part(mk(j), g); });
  return { g, pose(q, t) { const a = q.mode === 'tell' ? q.a : Math.atan2(q.vy, q.vx), jaw = q.mode === 'tell' ? 0.25 + q.t * 0.5 : q.mode === 'charge' ? 0.75 : 0.2 + Math.sin(t * 2) * 0.08, left = Math.cos(a) < 0; g.rotation.z = -a; g.scale.y = left ? -1 : 1; jaws[0].rotation.z = jaw; jaws[1].rotation.z = -jaw; head.rotation.x = Math.sin(t * 2) * 0.12; } };
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
function numeral(b, text, s, o) { const w = { I: 0.34, V: 0.72, X: 0.72 }; let x = -[...text].reduce((n, c) => n + w[c], 0) * s / 2; for (const c of text) { const m = x + w[c] * s / 2, bar = (dx, t) => b.box(0.15 * s, 1.05 * s, 0.24, { ...o, at: [m + dx * s, 0, o.z], turn: [0, 0, t] }); if (c === 'I') bar(0, 0); else if (c === 'V') { bar(-0.16, 0.3); bar(0.16, -0.3); } else { bar(0, 0.55); bar(0, -0.55); } x += w[c] * s; } return b; }
/** A clock the size of a house, with an eye in it, and it is looking at you. */
function lasthour(mk) {
  const g = new T.Group(), R = FACE / 10, b = new Build(); b.coin(R, 1.6, { at: [0, 0, -1.4], color: COAT, sides: 44 }).ring(R, 0.75, { at: [0, 0, -0.9], color: '#8A6238', sides: 48, tubes: 8 }).ring(R * 0.7, 0.16, { at: [0, 0, -0.5], color: M, glow: 0.5, sides: 44 });
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; b.box(0.12, i % 5 ? 0.45 : 0.9, 0.2, { at: [Math.sin(a) * R * 0.8, Math.cos(a) * R * 0.8, -0.5], turn: [0, 0, -a], color: INK.bone, glow: i % 5 ? 0 : 0.3 }); } for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.26; b.cyl(0, 0.75, 3, { at: [Math.cos(a) * (R + 1.5), Math.sin(a) * (R + 1.5), -1.2], turn: [0, 0, a - PI / 2], color: COAT2, sides: 4 }); }
  part(mk(b), g); const gears = [[13, 6.5, 16, '#3A2A3E'], [9.5, -8.5, 14, '#6A4A34']].map(([R2, x, n, c], i) => part(mk(new Build().gear(R2, n + 8, 1.2, { hole: 0.72, color: c }).ring(R2 * 0.66, 0.2, { color: INK.ember, glow: 0.3, sides: 40 })), g, x, i ? -3 : 3, -5 - i * 2));
  const hands = HANDS.map((h, i) => { const L = h / 10, w = i ? 0.9 : 0.68; return part(mk(new Build().plate([[-w, -1.8], [-w * 0.7, L * 0.55], [-w * 1.7, L * 0.74], [0, L], [w * 1.7, L * 0.74], [w * 0.7, L * 0.55], [w, -1.8]], 0.5, { color: i ? COAT2 : COAT }).plate([[-w * 0.32, 1.5], [-w * 0.25, L * 0.6], [-w * 0.7, L * 0.75], [0, L * 0.95], [w * 0.7, L * 0.75], [w * 0.25, L * 0.6], [w * 0.32, 1.5]], 0.62, { color: M, glow: 0.65 })), g, 0, 0, i ? 0.5 : 1.1); });
  const eye = part(mk(new Build().ball(2.5, { color: COAT, sides: 24, rings: 16 }).ring(2.4, 0.26, { at: [0, 0, 1], color: '#8A6238', sides: 30 })), g, 0, 0, 1), iris = part(mk(new Build().coin(1.25, 0.3, { color: M, glow: 1, sides: 24 }).coin(0.5, 0.36, { size: [0.5, 1.7, 1], color: INK.void, sides: 14 }).coin(0.2, 0.4, { at: [0.4, 0.5, 0], color: INK.bone, glow: 1, sides: 8 })), eye, 0, 0, 2.2);
  return { g, pose(q, t, ship) { hands[0].rotation.z = -q.a; hands[1].rotation.z = -q.b; const fade = q.mode === 'wake' ? Math.min(1, q.t / 1.6) : 1; hands.forEach((h) => h.scale.set(1, 0.2 + 0.8 * fade, 1)); gears[0].rotation.z = t * 0.25; gears[1].rotation.z = -t * 0.34; const a = Math.atan2(q.y - ship.y, ship.x - q.x); iris.position.set(Math.cos(a) * 0.75, Math.sin(a) * 0.75, 2.2); iris.scale.setScalar(q.mode === 'tell' ? 1.3 + Math.sin(t * 30) * 0.08 : 1); } };
}
const MAKE = { lamplighter, undertow, lasthour };

export function createBosses(kit) {
  const group = new T.Group(), own = [], all = new Map();
  const make = (q) => { const mat = inkMaterial(); own.push(mat); const mk = (b) => model(b, mat, kit.foe, own), m = q.kind === 'numeral' ? { g: mk(numeral(new Build().coin(1.35, 0.6, { color: COAT, sides: 20 }).ring(1.35, 0.17, { at: [0, 0, 0.3], color: M, glow: 0.8, sides: 24 }), ROMAN[q.n], 1.25, { z: 0.42, color: INK.bone, glow: 0.45 })), pose() {} } : MAKE[q.kind](mk); m.mat = mat; group.add(m.g); all.set(q.id, m); return m; };
  return {
    group,
    update(f, t, juice, ship) {
      for (const m of all.values()) m.g.visible = false;
      for (const q of f.foes) {
        if (!(q.kind === 'numeral' || Object.hasOwn(MAKE, q.kind)) || (q.mode === 'dead' && q.kind === 'numeral')) continue;
        const m = all.get(q.id) ?? make(q); m.g.visible = true; m.g.position.set(q.x / 10, -q.y / 10, q.kind === 'numeral' ? 1.6 : q.kind === 'undertow' ? 0.4 : -0.6); m.mat.uniforms.flash.value = juice?.flashed(q.id) ? (q.kind === 'numeral' ? 0.5 : 0.09) : 0;
        if (q.mode === 'dead') { const u = Math.min(1, q.t / 1.6); m.g.scale.setScalar(1 - u * 0.4); m.g.rotation.z += 0.01; m.g.position.y -= u * u * 14; m.mat.uniforms.flash.value = Math.max(0, 1 - u * 2); if (u >= 1) m.g.visible = false; continue; }
        m.pose(q, t, ship);
      }
    },
    dispose() { for (const o of own) o.dispose(); },
  };
}
