// What you fly to: pads, camps, the Gate, lanterns, dying stars and the First Engine. Gold always means safe.
import * as T from 'three';
import { Build } from './kit.js';
import { INK, beamMaterial, inkMaterial } from './look.js';
import { person } from './people.js';
import { groundAt } from '../../sim/ground';

const TAU = Math.PI * 2;
/** A group of a body and its ink line, and what to throw away after. */
export function model(build, mat, line, own) {
  const g = new T.Group(), { body, line: l } = build.done(!!line); own.push(body); g.add(new T.Mesh(body, mat));
  if (l) { own.push(l); g.add(new T.Mesh(l, line)); }
  return g;
}

function platform(b, half, color, round) {
  const w = half * 2;
  b.box(w, 0.5, 4.2, { at: [0, -0.22, 0], color: INK.iron }).box(w + 0.3, 0.18, 4.4, { at: [0, 0, 0], color: INK.brass, bevel: 0.3 });
  const n = Math.max(4, Math.round(w / 1.3));
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w; if (round) b.coin(0.2, 0.12, { at: [x, -0.02, 2.24], color, glow: 1, sides: 10 }); else b.box(0.42, 0.14, 0.1, { at: [x, -0.02, 2.24], color, glow: 1 }); }
  for (const s of [-1, 1]) b.cyl(0.14, 0.2, 1.5, { at: [s * half, 0.7, 1.2], color: INK.brass, sides: 8 }).ball(0.3, { at: [s * half, 1.55, 1.2], color, glow: 1, sides: 10, rings: 7 });
}
function tent(b, half, act) {
  const x = half + 3.2, cloth = ['#7A3352', '#1F5F74', '#5A4438'][act];
  b.cyl(1.2, 2.1, 2.9, { at: [x, 1.2, -2.8], color: cloth, sides: 9 }).cyl(0, 1.35, 1.1, { at: [x, 3.2, -2.8], color: INK.brass, sides: 9 }).box(1, 1.7, 0.2, { at: [x - 0.1, 0.7, -0.85], color: '#FFD08A', glow: 0.55 })
    .cyl(0.14, 0.14, 1.5, { at: [x + 0.9, 3.6, -3], color: INK.iron, sides: 6 }).ball(0.16, { at: [x, 3.9, -2.8], color: INK.cyan, glow: 1, sides: 8, rings: 5 }).box(1, 0.8, 0.8, { at: [x - 2.3, 0.35, -1.6], color: '#8A5A2E' }).box(0.7, 0.55, 0.6, { at: [x - 2.2, 1, -1.7], color: '#2E6F86' });
  b.pipe([[x, 3.3, -1.5], [x - 2.4, 2.1, -0.4], [half * 0.98, 1.6, 1.2]], 0.03, { color: INK.iron, sides: 3, steps: 4 }); // a string of lights, hung for whoever comes
  for (let i = 1; i < 6; i++) { const u = i / 6; b.ball(0.12, { at: [x + (half - x) * u, 3.3 - 1.9 * Math.sqrt(u) + (u > 0.6 ? 0.1 : 0), -1.5 + u * 2.6], color: [INK.ember, INK.cyan, INK.acid][i % 3], glow: 1, sides: 6, rings: 4 }); }
}
function gateArch(b, half) {
  const R = Math.min(half, 5.8) + 1.6, cy = 3.2;
  for (const s of [-1, 1]) b.box(1.3, cy + 1, 1.5, { at: [s * R, cy / 2 - 0.3, -2.6], color: INK.copper }).box(1.7, 0.4, 1.9, { at: [s * R, cy + 0.1, -2.6], color: INK.brass }).box(0.34, 1.9, 0.1, { at: [s * R, 1.5, -1.8], color: INK.ember, glow: 0.8 });
  for (const [r, t, c, g] of [[R, 0.42, INK.brass, 0], [R - 0.75, 0.16, INK.ember, 0.75], [R - 1.2, 0.2, INK.copper, 0]]) b.ring(r, t, { at: [0, cy, -2.6], color: c, glow: g, arc: Math.PI, sides: 40 });
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; b.box(0.75, 1.3, 0.9, { at: [Math.cos(a) * R, cy + Math.sin(a) * R, -2.6], turn: [0, 0, a - Math.PI / 2], color: i % 2 ? INK.copper : INK.iron }); }
  b.coin(1.2, 0.7, { at: [0, cy + R + 0.3, -2.5], color: INK.brass, sides: 18 }).coin(0.86, 0.75, { at: [0, cy + R + 0.3, -2.45], color: '#FFE2A8', glow: 0.7, sides: 18 });
  for (const a of [0.3, 2.3]) b.box(0.1, 0.7, 0.1, { at: [Math.sin(a) * 0.3, cy + R + 0.3 + Math.cos(a) * 0.3, -2.02], turn: [0, 0, -a], color: INK.ink }); // it keeps the right time
}

export function buildPlaces(f, kit) {
  const group = new T.Group(), own = [], act = f.spec.act, soft = [];
  const mat = (o) => { const m = inkMaterial(o); own.push(m); return m; };
  const beam = (color, w, h, power, kind = 0) => { const m = beamMaterial(color, kind, power), g = new T.PlaneGeometry(w, h); own.push(m, g); return new T.Mesh(g, m); };

  const pads = f.pads.map((pad) => {
    const half = pad.half / 10, b = new Build(), g = new T.Group(), at = { pad, g };
    platform(b, half, pad.kind === 'camp' ? INK.cyan : pad.kind === 'start' ? '#8E7BC8' : INK.ember, pad.kind !== 'camp');
    if (pad.kind === 'camp') tent(b, half, act);
    if (pad.kind === 'gate') gateArch(b, half);
    at.mat = pad.kind === 'gate' || pad.kind === 'camp' ? mat() : kit.ink;
    g.add(model(b, at.mat, kit.line, own));
    if (pad.kind === 'gate') { at.beam = beam(INK.ember, half * 1.9, 60, 1); at.beam.position.set(0, 30, -1.4); g.add(at.beam); }
    if (pad.kind === 'camp') { at.beam = beam(INK.cyan, half * 1.2, 22, 0.5); at.beam.position.set(0, 11, -1.6); g.add(at.beam); }
    if (pad.kind === 'camp' && pad.crew) { at.who = model(person(new Build(), pad.crew), kit.ink, kit.line, own); at.who.scale.setScalar(1.35); g.add(at.who); }
    if (pad.kind === 'engine') { at.mat = mat({ lit: 0.1 }); at.rings = engine(g, at.mat, kit, own, half); }
    group.add(g);
    return at;
  });

  const things = new Map();
  function thing(t) {
    const g = new T.Group(), m = mat({ lit: 0 }), b = new Build(), at = { g, m };
    if (t.kind === 'lantern') {
      const down = groundAt(f.ground, t.x) / 10 - t.y / 10;
      b.cyl(0.16, 0.24, down, { at: [0, -down / 2, 0], color: INK.iron, sides: 8 }).cyl(0.5, 0.75, 0.5, { at: [0, -down + 0.2, 0], color: INK.copper, sides: 8 }).cyl(0.75, 0.6, 0.3, { at: [0, -0.95, 0], color: INK.brass, sides: 8 })
        .cyl(0.34, 1, 0.7, { at: [0, 1.25, 0], color: INK.brass, sides: 8 }).ball(0.2, { at: [0, 1.75, 0], color: INK.bone, sides: 8, rings: 5 }).ring(0.34, 0.06, { at: [0, 2.1, 0], color: INK.iron, sides: 12 }).ball(0.62, { at: [0, 0.05, 0], size: [1, 1.15, 1], color: '#FFB347', glow: 0.8, sides: 12 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; b.cyl(0.05, 0.05, 1.8, { at: [Math.cos(a) * 0.72, 0.05, Math.sin(a) * 0.72], color: INK.brass, sides: 4 }); }
    } else if (t.kind === 'vigil') {
      b.gem(1.35, { more: 1, color: '#7A3A2C' }); for (let i = 0; i < 12; i++) { const y = 1 - (i / 11) * 2, a = i * 2.4, r = Math.sqrt(1 - y * y); b.gem(0.5, { at: [Math.cos(a) * r * 1.25, y * 1.25, Math.sin(a) * r * 1.25], color: INK.ember, glow: 0.8 }); }
      for (const s of [0, 1]) { const ring = model(new Build().ring(2.5 + s * 0.7, 0.13, { color: s ? INK.copper : INK.brass, sides: 36 }).ball(0.3, { at: [2.5 + s * 0.7, 0, 0], color: INK.acid, glow: 0.9, sides: 8, rings: 6 }), m, kit.line, own); g.add(ring); (at.rings ??= []).push(ring); }
    } else { for (let i = 0; i < 4; i++) b.gem(0.5, { size: i < 2 ? [0.55, 2.7, 0.55] : [1.5, 0.5, 0.5], turn: [0, 0, i % 2 ? Math.PI / 2 : 0], color: INK.acid, glow: 0.75 }); b.gem(0.6, { color: INK.bone, glow: 1 }); m.uniforms.lit.value = 1; }
    at.core = model(b, m, t.kind === 'star' ? null : kit.line, own); g.add(at.core); group.add(g); things.set(t.id, at);
    return at;
  }

  return {
    group,
    update(t, ship, lit, pen) {
      pads.forEach((at, i) => {
        const { pad, g } = at; g.position.set(pad.x / 10, -pad.y / 10, 0);
        if (pad.kind === 'gate') { at.mat.uniforms.lit.value += ((f.gateOpen ? 1 : 0.02) - at.mat.uniforms.lit.value) * 0.08; at.beam.visible = f.gateOpen; if (f.gateOpen) pen.soft(pad.x, pad.y - 100, 130, INK.ember, 0.2, 0.9); }
        if (pad.kind === 'camp') { at.mat.uniforms.lit.value = pad.done ? 0.35 : 1; at.beam.visible = !pad.done; pen.soft(pad.x + pad.half + 30, pad.y - 14, 50, '#FFB25A', 0.3, 0.8); }
        if (at.who) {
          const home = pad.half / 10 * 0.6, here = f.ship.landed === i, walk = here ? Math.min(1, f.ship.boarding / 1.2) : 0, to = (ship.x - pad.x) / 10;
          at.who.visible = !pad.done;
          at.who.position.set(home + (to - home) * walk, Math.abs(Math.sin(t * (here ? 14 : 5))) * (here ? 0.22 : 0.34), 1.3); at.who.rotation.set(0, here ? -0.9 : -0.25, here ? 0 : Math.sin(t * 5) * 0.1);
        }
        if (at.rings) {
          const warm = Math.min(1, lit / 2.5); at.mat.uniforms.lit.value = 0.06 + warm * 1.4;
          at.rings.forEach((ring, k) => { const way = k % 2 ? -1 : 1, s = 0.05 + warm * 1.5; ring.rotation.set(Math.sin(t * s * 0.7 + k) * (0.12 + warm * 0.7), (t * s + k) * way * 0.6, way * t * s); });
          pen.soft(pad.x, pad.y - 150, 220 + warm * 260, warm ? INK.ember : INK.violet, 0.2 + warm * 0.6, 0.8 + warm);
        }
      });
      for (const q of f.things) {
        const at = things.get(q.id) ?? thing(q), beat = Math.sin(t * 4 + q.id); at.g.visible = !(q.kind === 'star' && q.done) && !(q.life !== undefined && q.life < 1.5 && Math.floor(q.life * 6) % 2); at.seen = t;
        at.g.position.set(q.x / 10, -q.y / 10, 0);
        if (q.kind === 'star') { at.core.rotation.set(0, t * 2.2, 0); at.g.scale.setScalar(1 + beat * 0.07); if (at.g.visible) pen.soft(q.x, q.y, 34, INK.acid, 0.35, 0.7); continue; }
        const heat = q.done ? 1 : Math.min(1, q.heat); at.m.uniforms.lit.value = 0.04 + heat * (1 + beat * 0.06);
        if (q.kind === 'vigil') { at.core.rotation.set(t * 0.2, t * 0.5, 0); at.core.scale.setScalar(0.9 + heat * 0.9 + beat * 0.03); at.rings.forEach((ring, k) => ring.rotation.set(t * (0.5 + heat) * (k ? 1 : -1) + k, t * 0.7, 0)); pen.soft(q.x, q.y, 80 + heat * 130, INK.ember, 0.3 + heat * 0.4, 0.9); } else if (heat > 0) pen.soft(q.x, q.y, 30 + heat * 90, INK.ember, heat * 0.55, 1);
      }
      for (const [id, at] of things) if (at.seen !== t && at.g.visible) { at.g.visible = false; }
    },
    dispose() { for (const o of own) o.dispose(); },
  };
}

/** Older than light, and cold: three great rings over a cradle, with room in the middle for one star. */
function engine(g, mat, kit, own, half) {
  const rings = [15, 11.2, 7.4].map((R, n) => {
    const b = new Build(); b.ring(R, 0.75 - n * 0.12, { color: n % 2 ? INK.copper : INK.brass, sides: 56, tubes: 8 }).ring(R - 0.95, 0.14, { color: INK.ember, glow: 0.8, sides: 56, tubes: 4 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.box(1.5, 2.2, 1.9, { at: [Math.cos(a) * R, Math.sin(a) * R, 0], turn: [0, 0, a - Math.PI / 2], color: i % 3 ? INK.iron : INK.brass }).coin(0.34, 2.1, { at: [Math.cos(a) * R, Math.sin(a) * R, 0], color: INK.acid, glow: 0.9, sides: 10 }); }
    const m = model(b, mat, kit.line, own); m.position.set(0, 15, -14); g.add(m); return m;
  });
  const b = new Build(); b.ball(3.1, { at: [0, 15, -14], color: '#FFB347', glow: 0.7, sides: 22, rings: 14 });
  for (const s of [-1, 1]) { b.pipe([[s * (half + 4.5), -2, -3], [s * (half + 3.4), 4, -6], [s * 14, 9, -11], [s * 17.5, 17, -14]], 0.85, { color: INK.copper, sides: 9 }).box(3, 5.6, 3, { at: [s * (half + 3), 1.4, -2.4], color: INK.iron }).box(3.4, 0.6, 3.4, { at: [s * (half + 3), 4.3, -2.4], color: INK.brass }).ball(0.9, { at: [s * (half + 3), 5.4, -2.4], color: INK.ember, glow: 1 }); for (let i = 0; i < 3; i++) b.box(1.8, 0.3, 0.1, { at: [s * (half + 3), 0.6 + i * 1.1, -0.86], color: INK.ember, glow: 0.8 }); }
  for (let i = 0; i < 7; i++) b.box(0.9, 2 + (i % 2) * 1.4, 1.2, { at: [(i - 3) * 2.6, 0.5, -4.6], color: i % 2 ? INK.copper : INK.iron });
  g.add(model(b, mat, kit.line, own));
  return rings;
}
