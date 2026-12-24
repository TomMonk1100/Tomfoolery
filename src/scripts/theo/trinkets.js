/** The shelves: figures you can pick up and turn over, and blind boxes to open for the rest. */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { ROOM } from './room.js';
import { FIGURES, TALL, sculpt } from './figures.js';
import { TAU, clamp, ease, lerp, pick, rnd } from './util.js';

const V = (...a) => new T.Vector3(...a), { back } = ROOM, PAD = 0.846;
/** Whose shelf is where: x, height, z and which way they face, by number. */
const SPOTS = {
  sill: (i) => [-1.12 + i * 0.262, 1.2, back + 0.21, 0.05 - i * 0.02],
  shelf: (i) => [2.2 + i * 0.235, 2.655, back + 0.22, -0.12 - i * 0.02],
  ledge: (i) => [2.62 + i * 0.36, 3.222, back + 0.17, -0.2],
  table: (i) => [[-2.86, 0.98, 0.8, 0.5], [-2.72, 0.98, -0.42, 0.55]][i],
  crate: () => [-2.05, 0.6, back + 1.46, 0.3],
  clock: () => [1.93, 3.79, back + 0.08, -0.1],
};
const PILE = [[0.44, 0, 0.66], [0.66, 0, 0.68], [0.88, 0, 0.65], [0.53, 0, 0.43], [0.76, 0, 0.44], [0.55, 1, 0.64], [0.78, 1, 0.65], [0.66, 2, 0.64]];
const WRAP = [['#f3a6b4', '#fff6e2'], ['#8cc7b5', '#fff6e2'], ['#f4c35c', '#fff6e2'], ['#a99bd6', '#fff6e2']];

export function makeTrinkets(room, sound) {
  const g = room.group, vivid = { vertexColors: true }, plainM = room.mat(0xffffff, null, vivid), glowM = room.mat(0xffffff, null, { ...vivid, emissive: 0x7dff9a, emissiveIntensity: 0 }), goldM = room.mat(0xffffff, null, { ...vivid, emissive: 0xc87810, emissiveIntensity: 0.35 });
  const clear = room.mat(0xdff2f4, null, { transparent: true, opacity: 0.5 }), loader = new T.TextureLoader();
  let open = []; try { open = JSON.parse(localStorage.getItem('theo-shelf')) ?? []; } catch { /* nothing opened yet */ }
  const save = () => { try { localStorage.setItem('theo-shelf', JSON.stringify(open)); } catch { /* private window */ } };

  function build(f) {
    const o = new T.Group(), body = new T.Group(); o.add(body); f.tall ??= TALL;
    if (f.drawing) {
      // A drawing printed on clear plastic, standing in a slot.
      const map = loader.load(f.drawing, (t) => { const k = t.image.width / t.image.height; card.scale.x = k; f.wide = k; }); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
      const card = room.add(new T.PlaneGeometry(0.93, 0.93), room.mat(0xffffff, map, { side: T.DoubleSide, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.12 }), 0, 0.53, 0, { to: body });
      room.cyl(0.3, 0.32, 0.06, clear, 0, 0.03, 0, { to: body, cast: false }); room.box(0.42, 0.05, 0.08, clear, 0, 0.075, 0, { to: body, cast: false });
    } else { const p = f.make(); for (const [k, m] of [['glow', glowM], ['plain', plainM], ['gold', goldM]]) if (p[k]?.length) room.add(sculpt(p[k]), m, 0, 0, 0, { to: body }); }
    body.scale.setScalar(f.tall); g.add(o); f.home = SPOTS[f.at[0]](f.at[1]); f.o = o; f.body = body; f.hop = 0; f.state = 'home'; return f;
  }
  const figs = FIGURES.map(build), byId = Object.fromEntries(figs.map((f) => [f.id, f]));
  const settle = (f) => { f.state = 'home'; f.o.position.set(...f.home); f.o.rotation.set(0, f.home[3], 0); f.o.scale.setScalar(1); f.o.visible = true; };
  for (const f of figs) { settle(f); if (f.boxed && !open.includes(f.id)) { f.state = 'boxed'; f.o.visible = false; } }

  // ---- blind boxes, stacked on the window seat
  const wrap = (i) => { const [a, b] = WRAP[i % WRAP.length], [c, x] = canvas(256, 256); x.fillStyle = a; x.fillRect(0, 0, 256, 256); x.fillStyle = b; x.globalAlpha = 0.45; for (let k = 0; k < 25; k++) { x.beginPath(); x.arc((k % 5) * 58 + ((Math.floor(k / 5) % 2) * 29), Math.floor(k / 5) * 58 + 12, 8, 0, TAU); x.fill(); } x.globalAlpha = 1; x.beginPath(); x.arc(128, 128, 78, 0, TAU); x.fill(); x.fillStyle = '#3a2c3c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 118px "Shantell Sans Variable", "Comic Sans MS", sans-serif'; x.fillText('?', 128, 134); return texture(c); };
  const sides = WRAP.map((_, i) => room.mat(0xffffff, wrap(i))), S = 0.2;
  const pile = PILE.map(([x, y, z], i) => { const b = new T.Group(); b.position.set(x, PAD + y * (S + 0.002), back + z); b.rotation.y = Math.sin(i * 2.7) * 0.22; const m = sides[i % 4], low = room.box(S, S * 0.72, S, m, 0, S * 0.36, 0, { to: b, rad: 0.012 }), lid = room.box(S * 1.05, S * 0.3, S * 1.05, m, 0, S * 0.86, 0, { to: b, rad: 0.012 }); g.add(b); return { o: b, low, lid, at: b.position.clone(), yaw: b.rotation.y }; });
  const left = () => figs.filter((f) => f.state === 'boxed'), stack = () => { const n = left().length; pile.forEach((b, i) => { b.o.visible = i < n; }); };
  stack();

  // ---- scraps of paper that fly out
  const bits = new T.InstancedMesh(new T.PlaneGeometry(0.03, 0.018), new T.MeshBasicMaterial({ side: T.DoubleSide }), 44), bit = Array.from({ length: 44 }, () => ({ p: V(), v: V(), r: V(), life: 0 })), m4 = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), one = V(1, 1, 1);
  bits.frustumCulled = false; bits.visible = false; g.add(bits); { const c = new T.Color(); for (let i = 0; i < 44; i++) bits.setColorAt(i, c.set([0xf3a6b4, 0x8cc7b5, 0xf4c35c, 0xa99bd6, 0xfff6e2][i % 5])); }
  function burst(at) { bits.visible = true; for (const b of bit) { b.p.copy(at); b.v.set(rnd(-0.7, 0.7), rnd(0.4, 1.5), rnd(-0.4, 0.5)); b.r.set(rnd(9), rnd(9), rnd(9)); b.life = rnd(1.1, 2); } }

  // ---- in your hand
  let held = null, opening = null, turn = 0, tilt = 0, spin = 0, idle = 0; const hand = V(), face = new T.Quaternion(), off = new T.Quaternion();
  const reach = (cam) => { const h = 2 * Math.tan((cam.fov * Math.PI) / 360) * 2.1; return { size: Math.min(h * 0.4, h * cam.aspect * 0.52), at: cam.localToWorld(hand.set(0, h * (cam.aspect < 1 ? 0.075 : 0.03), -2.1)) }; };
  const me = {
    all: figs, get held() { return held; }, get opening() { return opening; }, get left() { return left().length; }, glowM,
    /** What a ray from the hand meets first. */
    hit(ray) {
      let best = null; const c = V();
      for (const f of figs) { if (!['home', 'down'].includes(f.state)) continue; c.copy(f.o.position); c.y += f.state === 'down' ? 0.08 : f.tall * 0.5; const s = ray.distanceSqToPoint(c), r = f.tall * (f.state === 'down' ? 0.5 : 0.44); if (s < r * r) { const d = c.distanceTo(ray.origin); if (!best || s / r < best.k) best = { n: 'figure', f, d, k: s / r }; } }
      if (best) return best;
      for (const b of pile) { if (!b.o.visible) continue; c.copy(b.at); c.y += S / 2; if (ray.distanceSqToPoint(c) < 0.0165) return { n: 'blind', d: c.distanceTo(ray.origin) }; } return null;
    },
    /** Held already? Then does the ray touch that. */
    onHeld(ray, cam) { if (!held && !opening) return false; const r = reach(cam); return ray.distanceSqToPoint(r.at) < (r.size * 0.62) ** 2; },
    take(f) { me.back(); held = f; f.state = 'held'; f.k = 0; f.from = f.o.position.clone(); f.fromQ = f.o.quaternion.clone(); turn = 0; tilt = 0; spin = 1.6; idle = 0; sound.play('pick'); return f; },
    back() { if (opening) finish(); if (!held) return; const f = held; held = null; f.state = 'going'; f.k = 0; f.from = f.o.position.clone(); f.fromQ = f.o.quaternion.clone(); f.fromS = f.o.scale.x; sound.play('swish', 0.7); },
    turn(dx, dy) { turn += dx; tilt = clamp(tilt + dy, -0.7, 0.7); spin = clamp(dx * 40, -6, 6); idle = 0; },
    /** Open the next box. The gold one is never first. */
    open() {
      const l = left(); if (!l.length || opening) return null; me.back(); const some = l.length > 3 ? l.filter((f) => !f.secret) : l, f = pick(some), b = pile[l.length - 1];
      opening = { f, b, k: 0, popped: false, from: b.o.position.clone(), left: l.length - 1 }; sound.play('pick'); return f;
    },
    /** Off the edge it goes. */
    knock(f, x = 0) { if (f.state !== 'home') return; f.state = 'falling'; f.v = V(x + rnd(-0.25, 0.25), 0.9, 1.1); f.w = V(rnd(5, 8), rnd(-2, 2), rnd(-5, 5)); f.bounces = 0; f.down = 0; },
    nudge(f, d) { f.o.position.z += d; f.o.rotation.y += rnd(-0.3, 0.3); f.hop = 0.5; },
    sill: () => figs.filter((f) => f.at[0] === 'sill' && f.state === 'home'), downed: () => figs.filter((f) => f.state === 'down'),
    next: (n = 1) => { const l = figs.filter((f) => f.state === 'home' || f === held), i = held ? l.indexOf(held) : -1; return l[(i + n + l.length) % l.length]; },
    onOpen: null, byId, pile,
    update,
  };
  function finish() { const { f, b } = opening; opening = null; if (!open.includes(f.id)) { open.push(f.id); save(); } b.o.position.copy(b.at); b.o.quaternion.identity(); b.o.rotation.y = b.yaw; b.o.scale.setScalar(1); b.lid.position.set(0, S * 0.86, 0); b.lid.rotation.set(0, 0, 0); b.lid.scale.setScalar(1); b.low.scale.setScalar(1); b.low.position.y = S * 0.36; f.o.visible = true; f.state = 'held'; held = f; stack(); }

  function update(dt, t, cam, night) {
    glowM.emissiveIntensity = night * 0.95; idle += dt;
    if (opening) {
      const O = opening, { b, f } = O, r = reach(cam); O.k += dt; const k = O.k, fly = 1 - (1 - clamp(k / 0.5)) ** 3, big = (r.size / S) * 0.72;
      b.o.position.lerpVectors(O.from, r.at, fly); b.o.position.y -= r.size * 0.36 * fly; b.o.quaternion.slerp(cam.quaternion, ease(10, dt)); b.o.scale.setScalar(lerp(1, big, fly));
      if (k > 0.65 && k < 1.55) { const w = Math.sin(k * 42) * 0.1 * Math.sin(((k - 0.65) / 0.9) * Math.PI); b.o.rotateZ(w); b.o.rotateY(w * 1.4); if (Math.floor(k / 0.15) !== O.rat) { O.rat = Math.floor(k / 0.15); sound.play('rattle'); } }
      if (k > 1.7) {
        if (!O.popped) { O.popped = true; sound.play(f.secret ? 'secret' : 'pop'); burst(r.at); f.o.visible = true; turn = -2.4; tilt = 0; spin = 5; idle = 0; me.onOpen?.(f, O.left); }
        const p = clamp((k - 1.7) / 0.6), s = r.size / f.tall; b.lid.position.y = S * 0.86 + p * 0.5; b.lid.position.x = p * 0.28; b.lid.rotation.z = -p * 3; b.lid.scale.setScalar(Math.max(0.001, 1 - p)); b.low.position.y = S * 0.36 - p * 0.3; b.low.scale.setScalar(Math.max(0.001, 1 - p));
        f.o.scale.setScalar(s * Math.max(0.001, 1 - 2 ** (-8 * p) * Math.cos(p * 9))); pose(f, r, cam); if (p >= 1) finish();
      }
    }
    if (held) { const f = held, r = reach(cam); f.k = Math.min(1, (f.k ?? 1) + dt * 2.6); const k = 1 - (1 - f.k) ** 3; pose(f, r, cam); if (k < 1) { const to = f.o.position.clone(), qq = f.o.quaternion.clone(); f.o.position.lerpVectors(f.from, to, k); f.o.quaternion.slerpQuaternions(f.fromQ, qq, k); } f.o.scale.setScalar(lerp(1, r.size / f.tall, k)); }
    for (const f of figs) {
      if (f.state === 'going') { f.k = Math.min(1, f.k + dt * 2.4); const k = f.k * f.k * (3 - 2 * f.k); f.o.position.lerpVectors(f.from, hand.set(...f.home), k); f.o.position.y += Math.sin(k * Math.PI) * 0.12; f.o.quaternion.slerpQuaternions(f.fromQ, q.setFromEuler(e.set(0, f.home[3], 0)), k); f.o.scale.setScalar(lerp(f.fromS, 1, k)); if (f.k >= 1) { settle(f); f.hop = 1; sound.play('clack', 0.5); } }
      else if (f.state === 'falling') {
        const p = f.o.position; f.v.y -= 9 * dt; p.addScaledVector(f.v, dt); f.o.rotation.x += f.w.x * dt; f.o.rotation.y += f.w.y * dt; f.o.rotation.z += f.w.z * dt; const low = (p.z < back + 0.98 && Math.abs(p.x + 0.35) < 1.85 ? PAD : 0.02) + 0.07;
        if (p.y < low && f.v.y < 0) { p.y = low; const v = -f.v.y; f.v.y = v * 0.42; f.v.x *= 0.7; f.v.z = low > 0.5 ? Math.max(f.v.z, 0.9) : f.v.z * 0.6; f.w.multiplyScalar(0.55); sound.play('clack', clamp(v / 3, 0.2)); if (v < 0.8 && low < 0.5) { f.state = 'down'; f.o.rotation.set(-Math.PI / 2 + 0.05, 0, f.o.rotation.z); p.y = 0.09; } }
      } else if (f.state === 'down') { f.down += dt; if (f.down > 80) { f.state = 'going'; f.k = 0; f.from = f.o.position.clone(); f.fromQ = f.o.quaternion.clone(); f.fromS = 1; } }
      if (f.hop > 0 && f.state === 'home') { f.hop = Math.max(0, f.hop - dt * 2.2); f.body.position.y = Math.sin(f.hop * Math.PI) * 0.05; f.body.rotation.z = Math.sin(f.hop * 20) * 0.08 * f.hop; } else if (f.body.position.y) { f.body.position.y = 0; f.body.rotation.z = 0; }
    }
    if (bits.visible) { let any = false; bit.forEach((b, i) => { b.life -= dt; b.v.y -= 2.4 * dt; b.v.multiplyScalar(Math.exp(-dt * 1.3)); b.p.addScaledVector(b.v, dt); const s = clamp(b.life * 2); any ||= s > 0; m4.compose(b.p, q.setFromEuler(e.set(b.r.x + t * 5, b.r.y + t * 3, b.r.z)), one.set(s, s, s)); bits.setMatrixAt(i, m4); }); bits.instanceMatrix.needsUpdate = true; bits.visible = any; }
  }
  /** Turning slowly in front of the camera until you turn it yourself. */
  function pose(f, r, cam) { spin = idle > 1.2 ? lerp(spin, 0.5, 0.05) : spin * 0.94; turn += spin * 0.016; f.o.position.copy(r.at); face.copy(cam.quaternion); off.setFromEuler(e.set(tilt + 0.1, turn, 0, 'XYZ')); f.o.quaternion.copy(face).multiply(off); f.o.position.add(hand.set(0, -r.size * 0.5, 0).applyQuaternion(f.o.quaternion)); }
  return me;
}
