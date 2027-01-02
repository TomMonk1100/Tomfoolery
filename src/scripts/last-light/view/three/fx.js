// Flat light over the models: warnings, health, the Hush's own tricks, and the Dark itself.
import * as T from 'three';
import { HUE } from '../ship';
import { ACTS, INK, shared } from './look.js';
import { BLADE } from '../../sim/foes/clockhand';
import { REACH, WEDGE } from '../../sim/foes/lamplighter';
import { FACE, HANDS } from '../../sim/foes/lasthour';

const TAU = Math.PI * 2, M = INK.magenta;
const ring = (p, x, y, r, color, width, dash) => { if (width <= 0 || r <= 0) return; p.strokeStyle = color; p.lineWidth = width; if (dash) p.setLineDash(dash); p.beginPath(); p.arc(x, y, r, 0, TAU); p.stroke(); if (dash) p.setLineDash([]); };
const line = (p, color, width, x1, y1, x2, y2) => { p.strokeStyle = color; p.lineWidth = width; p.beginPath(); p.moveTo(x1, y1); p.lineTo(x2, y2); p.stroke(); };
const poly = (p, color, ...xy) => { p.fillStyle = color; p.beginPath(); p.moveTo(xy[0], xy[1]); for (let i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]); p.closePath(); p.fill(); };
const disc = (p, x, y, r, color) => { p.fillStyle = color; p.beginPath(); p.arc(x, y, r, 0, TAU); p.fill(); };

/** Behind the models: reaches, aims and light. */
export function marksUnder(p, f, t) {
  for (const q of f.foes) {
    if (q.mode === 'dead') continue;
    const warn = q.mode === 'tell';
    if (q.kind !== 'gnat') p.soft(q.x, q.y, q.marked ? 62 : 36, M, warn ? 0.55 : 0.28, 0.7);
    if (q.kind === 'mine' && warn) { p.globalAlpha = 0.14 + q.t * 0.12; disc(p, q.x, q.y, 60, M); p.globalAlpha = 1; ring(p, q.x, q.y, 60, M, 2, [7, 6]); }
    else if (q.kind === 'needle' && warn) { const c = Math.cos(q.a ?? 0), s = Math.sin(q.a ?? 0); p.lineDashOffset = -t * 60; p.setLineDash([12, 8]); line(p, M, 2, q.x + c * 22, q.y + s * 22, q.x + c * 430, q.y + s * 430); p.setLineDash([]); p.lineDashOffset = 0; }
    else if (q.kind === 'needle' && q.mode === 'dash') { const d = Math.hypot(q.vx, q.vy) || 1, c = q.vx / d, s = q.vy / d; p.globalAlpha = 0.6; poly(p, M, q.x - s * 4, q.y + c * 4, q.x - c * 80, q.y - s * 80, q.x + s * 4, q.y - c * 4); p.globalAlpha = 1; }
    else if (q.kind === 'choir' && q.mode === 'sing') { p.globalAlpha = 0.07; disc(p, q.x, q.y, 140, M); p.globalAlpha = 0.9; ring(p, q.x, q.y, 140, M, 1.6, [5, 11]); for (let i = 0; i < 3; i++) { const u = (t * 0.8 + i / 3) % 1; p.globalAlpha = (1 - u) * 0.6; ring(p, q.x, q.y, 20 + u * 120, M, 2); } p.globalAlpha = 1; }
    else if (q.kind === 'clockhand') { ring(p, q.x, q.y, BLADE, M, 1, [3, 9]); if (warn) { p.save(); p.translate(q.x, q.y); p.rotate(q.a ?? Math.PI); p.globalAlpha = 0.35; poly(p, M, -5 - q.t * 14, 0, 0, -BLADE - 6, 5 + q.t * 14, 0); p.restore(); } }
    else if (q.kind === 'ray') for (const d of q.ink ?? []) if (d.life > 0) { p.globalAlpha = Math.min(1, d.life); disc(p, d.x, d.y, 8, '#1A0E2C'); ring(p, d.x, d.y, 7.5, M, 1.4); p.globalAlpha = 1; }
    if (q.kind === 'lamplighter') {
      if ((warn && q.b === 0) || q.mode === 'swing') { const on = q.mode === 'swing'; p.globalAlpha = on ? 0.6 : 0.1 + 0.18 * Math.min(1, q.t); p.fillStyle = M; p.beginPath(); p.moveTo(q.x, q.y); p.arc(q.x, q.y, REACH, q.a - WEDGE, q.a + WEDGE); p.closePath(); p.fill(); p.globalAlpha = 1; p.strokeStyle = M; p.lineWidth = 2.4; if (!on) p.setLineDash([9, 7]); p.stroke(); p.setLineDash([]); }
      else if (warn) ring(p, q.x, q.y, 38 + 10 * Math.sin(t * 16), M, 4);
      p.soft(q.x, q.y + 40, 170, M, 0.22, 0.6);
    } else if (q.kind === 'undertow' && warn) { const c = Math.cos(q.a), s = Math.sin(q.a); p.lineDashOffset = -t * 90; p.setLineDash([16, 11]); line(p, M, 3, q.x + c * 40, q.y + s * 40, q.x + c * 460, q.y + s * 460); p.setLineDash([]); p.lineDashOffset = 0; }
    else if (q.kind === 'lasthour') { p.soft(q.x, q.y, 240, M, 0.25, 0.6); p.globalAlpha = 0.5; for (const h of HANDS) ring(p, q.x, q.y, h, INK.violet, 1.4, [3, 12]); p.globalAlpha = 1; if (warn) ring(p, q.x, q.y, FACE + 10 + ((q.t * 3) % 1) * 46, M, 5 * (1 - ((q.t * 3) % 1))); }
  }
}
/** Over the models: what you have to read at a glance. */
export function marksOver(p, f, t) {
  for (const q of f.foes) {
    if (q.mode === 'dead' || q.of !== undefined && q.kind !== 'numeral') { if (q.mode === 'dead' && q.kind === 'mine' && q.b) { const u = Math.min(1, q.t / 0.5); p.globalAlpha = (1 - u) * 0.7; disc(p, q.x, q.y, q.b * Math.min(1, u * 2), M); p.globalAlpha = 1 - u; ring(p, q.x, q.y, q.b, INK.bone, 3); p.globalAlpha = 1; } if (q.mode === 'dead' && q.t < 0.4) paper(p, q, t); if (q.mode === 'dead' || !q.burn) continue; }
    const big = q.crown ? 1.5 : 1, boss = ['lamplighter', 'undertow', 'lasthour'].includes(q.kind);
    if (q.kind === 'moth' && q.mode === 'cling') { line(p, M, 2.4, q.x, q.y, q.x + q.vx, q.y + q.vy); for (let i = 0; i < 3; i++) { const u = 1 - ((t * 2 + i / 3) % 1); disc(p, q.x + q.vx * u, q.y + q.vy * u, 2.8, INK.ember); } }
    if (q.burn) for (let i = 0; i < (boss ? 9 : 6); i++) { const u = (t * 1.9 + i / 6 + q.id * 0.3) % 1, r = boss ? 24 : 10; p.globalAlpha = 1 - u * u; p.hot = 1.7; const x = q.x + Math.sin(i * 2.4 + q.id) * r, y = q.y + 7 - u * 34, s = 5.4 * (1 - u) + 1; poly(p, i % 2 ? INK.ember : INK.gold, x, y - s * 1.9, x + s * 0.8, y, x, y + s * 0.8, x - s * 0.8, y); p.hot = 1.5; p.globalAlpha = 1; }
    if (boss) continue;
    if (q.mode === 'tell' && !['choir', 'needle', 'numeral'].includes(q.kind)) { const u = Math.min(1, q.t / 0.6), beat = (q.t * 3) % 1; ring(p, q.x, q.y, 15 + u * 9, M, 2 + u); ring(p, q.x, q.y, 17 + beat * 24, M, 2.6 * (1 - beat)); }
    if (q.slowed || q.stun) ring(p, q.x, q.y, 17 * big, q.stun ? HUE.volt : HUE.clock, 2, [5, 5]);
    if (q.max && q.hp < q.max && q.kind !== 'gnat') { const w = q.kind === 'numeral' ? 22 : 30, y = q.y + 20 * big, hot = p.hot; p.hot = 1; p.fillStyle = INK.void; p.fillRect(q.x - w / 2 - 1, y - 1, w + 2, 5.5); p.fillStyle = M; p.fillRect(q.x - w / 2, y, w * Math.max(0, q.hp / q.max), 3.5); p.hot = hot; }
    if (q.marked && !q.crown) { const y = q.y - 30 + Math.sin(t * 4 + q.id) * 2; poly(p, INK.void, q.x - 11, y - 12, q.x + 11, y - 12, q.x, y + 3); poly(p, INK.gold, q.x - 8, y - 10, q.x + 8, y - 10, q.x, y); }
  }
}
/** It tears like paper, and a small white star gets out. */
function paper(p, q, t) {
  const u = q.t / 0.4, big = Math.min(2.4, Math.sqrt((q.max ?? 12) / 22)), hot = p.hot; p.hot = 1;
  for (let i = 0; i < 9; i++) { const a = q.id * 1.7 + i * 0.7, d = (5 + u * (i % 2 ? 40 : 25)) * big, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d + u * u * 16, s = (7 - u * 5) * big, c = Math.cos(a * 3 + u * 9), k = Math.sin(a * 3 + u * 9); poly(p, i % 3 ? '#2E1648' : M, x + c * s, y + k * s, x - k * s * 0.6, y + c * s * 0.6, x - c * s * 0.7, y - k * s * 0.7); }
  p.hot = 2; const y = q.y - u * 46, r = 7 * (1 - u) + 1; poly(p, INK.bone, q.x, y - r * 1.8, q.x + r * 0.35, y, q.x, y + r * 1.8, q.x - r * 0.35, y); poly(p, INK.bone, q.x - r * 1.2, y, q.x, y + r * 0.3, q.x + r * 1.2, y, q.x, y - r * 0.3); p.hot = hot;
}
/** Embers the dead leave. */
export function sparks(p, f, t) {
  for (const s of f.sparks ?? []) {
    if (s.life < 1.5 && Math.floor(s.life * 6) % 2) continue;
    const r = 4 + Math.sin(t * 9 + s.x) * 0.8; if (s.pulled) line(p, INK.ember, 2.4, s.x - s.vx * 0.05, s.y - s.vy * 0.05, s.x, s.y);
    p.soft(s.x, s.y, 15, INK.ember, 0.7, 1); poly(p, INK.gold, s.x, s.y - r * 1.3, s.x + r * 0.85, s.y, s.x, s.y + r * 1.3, s.x - r * 0.85, s.y);
  }
}

/** The end of everything: a wall of ink with eyes in it. It covers what it has taken, but never the ground's edge. */
export function createDark() {
  const u = { time: shared.time, x: { value: -999 }, edge: { value: new T.Color(INK.magenta) }, glow: { value: new T.Color('#8A3BFF') } };
  const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: u,
    vertexShader: 'varying vec2 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xy; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* glsl */`varying vec2 w; uniform float time, x; uniform vec3 edge, glow;
      float h(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      void main() {
        // Long licks of ink reaching ahead of the wall, all moving the same way.
        float lick = (n(vec2(w.y * 0.34 + 90.0, time * 0.9)) - 0.5) * 3.2 + (n(vec2(w.y * 1.1 + 40.0, time * 1.7)) - 0.5) * 1.4 + pow(n(vec2(w.y * 0.8 + 200.0, time * 0.6)), 4.0) * 7.0;
        float d = x + lick - w.x; if (d < -2.2) discard;
        float swirl = n(vec2(w.x * 0.22 + time * 0.35, w.y * 0.22 - time * 0.12) + n(w * 0.16 + 50.0) * 2.0 + 300.0);
        vec3 c = mix(vec3(0.006, 0.003, 0.014), vec3(0.055, 0.016, 0.10), step(0.56, swirl)); c = mix(c, vec3(0.10, 0.02, 0.15), step(0.7, swirl) * exp(-d * 0.12));
        float a = smoothstep(0.0, 0.05, d) * mix(0.93, 1.0, smoothstep(0.0, 7.0, d)), rim = smoothstep(0.34, 0.0, abs(d - 0.18));
        c += edge * rim * 1.9 + glow * exp(-max(0.0, d) * 1.1) * 0.35 * step(0.0, d);
        // Eyes. Each has its own time to open.
        vec2 g = vec2(w.x * 0.26, w.y * 0.26) + 400.0, id = floor(g), o = fract(g) - 0.5 - (vec2(h(id), h(id + 7.0)) - 0.5) * 0.4; float k = h(id + 3.0), open = step(0.52, k) * smoothstep(0.1, 0.4, sin(time * (0.35 + k * 0.5) + k * 40.0)) * smoothstep(1.2, 3.0, d);
        float e = 0.0; for (int i = -1; i < 2; i += 2) { vec2 q = o - vec2(float(i) * 0.10, 0.0); q.y += q.x * float(i) * -0.5; e = max(e, step(abs(q.x) * 1.0 + abs(q.y) * (2.2 / max(0.05, open)), 0.065)); }
        c += edge * e * open * 2.2;
        float halo = smoothstep(-2.2, 0.0, d) * (1.0 - step(0.0, d)); gl_FragColor = vec4(mix(c, glow * 0.9, halo), max(a, halo * halo * 0.32));
      }` });
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), mat); mesh.frustumCulled = false; mesh.renderOrder = 20;
  return { mesh, update(f, cam, wide) { const x = f.darkX / 10, left = cam.x / 10 - wide / 20 - 6; mesh.visible = x + 9 > left; if (!mesh.visible) return; u.x.value = x; const w = x + 9 - left, h = cam.h / 10 + 8; mesh.scale.set(w, h, 1); mesh.position.set(left + w / 2, -cam.y / 10, 0); }, dispose() { mesh.geometry.dispose(); mat.dispose(); } };
}
/** The ground's lit edge again, drawn over the Dark, so nobody ever lands on what they cannot see. */
export function edgeThrough(p, f) {
  p.hot = 0.8; p.strokeStyle = ACTS[f.spec.act].lip; p.lineWidth = 2.2; p.beginPath(); let any = false;
  for (const g of f.ground) if (g.x <= f.darkX + 20) { if (any) p.lineTo(g.x, g.y); else p.moveTo(g.x, g.y); any = true; } p.stroke(); p.hot = 1.5;
}
