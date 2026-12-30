/** The shelves: figures you can pick up and turn over, and blind boxes to open for the rest. */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { CRATE, ROOM } from './room.js';
import { BOX, makeCartons } from './cartons.js';
import { FIGURES, TALL } from './figures.js';
import { clamp, ease, lerp, pick, rnd } from './util.js';

const V = (...a) => new T.Vector3(...a), { back } = ROOM, PAD = 0.846;
/** Whose shelf is where: x, height, z and which way they face, by number. */
const SPOTS = {
  sill: (i) => [-1.12 + i * 0.262, 1.2, back + 0.21, 0.05 - i * 0.02],
  shelf: (i) => [2.05 + i * 0.268, 2.655, back + (i % 2 ? 0.23 : 0.19), -0.1 - i * 0.025],
  ledge: (i) => [2.5 + i * 0.345, 3.222, back + 0.17, -0.2],
  west: (i) => [-3.7, 1.32, -1.42 + i * 0.36, Math.PI / 2 - 0.35],
  table: (i) => [[-2.86, 0.98, 0.8, 0.5], [-2.72, 0.98, -0.42, 0.55]][i],
  crate: () => [CRATE.x - 0.27 * Math.cos(CRATE.ry) + 0.08 * Math.sin(CRATE.ry), 0.6, CRATE.z + 0.27 * Math.sin(CRATE.ry) + 0.08 * Math.cos(CRATE.ry), CRATE.ry + 0.12],
  chair: () => [3.3, 1.74, -1.5, -0.5],
  thread: () => [-0.98, 2.42, back + 0.3, 0.25],
  jungle: () => [-2.79, 0.462, -1.6, 0.35],
  clock: () => [1.93, 3.79, back + 0.08, -0.1],
};
/** Where the boxes sit: x, which layer, and how far from the wall. A row at the back, four on top of it, four in front, three on those, and two at the very top. */
const PILE = [...[0, 1, 2, 3, 4].map((i) => [0.2 + i * 0.178, 0, i % 2 ? 0.44 : 0.46]), ...[0, 1, 2, 3].map((i) => [0.29 + i * 0.178, 1, i % 2 ? 0.46 : 0.45]), ...[0, 1, 2, 3].map((i) => [0.28 + i * 0.182, 0, i % 2 ? 0.67 : 0.65]), ...[0, 1, 2].map((i) => [0.37 + i * 0.18, 1, i % 2 ? 0.65 : 0.66]), ...[0, 1].map((i) => [0.44 + i * 0.19, 2, 0.45])];

export function makeTrinkets(room, sound, vinyl) {
  const g = room.group, loader = new T.ImageLoader(), clear = new T.MeshPhysicalMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.32, roughness: 0.06, clearcoat: 1, envMap: vinyl.env, envMapIntensity: 0.9, depthWrite: false }), envMats = [clear];
  vinyl.onEnv?.((e) => { for (const m of envMats) { m.envMap = e; m.needsUpdate = true; } });
  let open = []; try { const parsed = JSON.parse(localStorage.getItem('theo-shelf')); if (Array.isArray(parsed)) open = parsed.filter((x) => typeof x === 'string'); } catch { /* nothing opened yet */ }
  const sealed = (f) => f.boxed && !open.includes(f.id);
  const save = () => { try { localStorage.setItem('theo-shelf', JSON.stringify(open)); } catch { /* private window */ } };

  /** A drawing printed on a sheet of clear acrylic, cut to its outline, standing in a slot. */
  function stand(f, body) {
    room.cyl(0.27, 0.27, 0.035, clear, 0, 0.0175, 0, { to: body, cast: false, seg: 48 }); room.box(0.3, 0.04, 0.09, clear, 0, 0.052, 0, { to: body, cast: false, rad: 0.012 });
    loader.load(f.drawing, (img) => {
      const pad = 26, k = 440 / Math.max(img.width, img.height), w = img.width * k, h = img.height * k, [art, x] = canvas(w + pad * 2, h + pad * 2), [cut, y] = canvas(art.width, art.height); x.drawImage(img, pad, pad, w, h);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; y.drawImage(img, pad + Math.cos(a) * 17, pad + Math.sin(a) * 17, w, h); } y.drawImage(img, pad, pad, w, h); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#fff'; y.fillRect(0, 0, art.width, art.height);
      const tex = (c) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }, high = 0.93, wide = (high * art.width) / art.height, geo = new T.PlaneGeometry(wide, high), sheet = tex(cut), print = tex(art); f.w = wide;
      const glassy = new T.MeshPhysicalMaterial({ map: sheet, alphaTest: 0.5, transparent: true, opacity: 0.62, roughness: 0.05, clearcoat: 1, envMap: vinyl.env, envMapIntensity: 0.8, side: T.DoubleSide, color: 0xe4f3f8 }), edge = new T.MeshBasicMaterial({ map: sheet, alphaTest: 0.5, transparent: true, opacity: 0.2, color: 0xbfe3ee, side: T.DoubleSide, depthWrite: false });
      envMats.push(glassy);
      for (let i = 1; i < 6; i++) room.add(geo, edge, 0, 0.5, -0.02 + i * 0.0066, { to: body, cast: false, take: false }); room.add(geo, glassy, 0, 0.5, -0.021, { to: body, cast: false });
      room.add(geo, room.mat(0xffffff, print, { side: T.DoubleSide, alphaTest: 0.4, emissive: 0xffffff, emissiveMap: print, emissiveIntensity: 0.1 }), 0, 0.5, 0.0195, { to: body });
    });
  }
  function build(f) {
    const o = new T.Group(), body = new T.Group(); o.add(body); f.tall ??= TALL; f.h = 1; f.w = 0.8; g.add(o); f.home = SPOTS[f.at[0]](f.at[1]); f.o = o; f.body = body; f.hop = 0; f.state = 'home'; body.scale.setScalar(f.tall);
    if (f.at[0] === 'thread') { f.thread = room.cyl(0.003, 0.003, 1, room.mat(0xe9dcc0), 0, f.tall * 0.62 + 0.5, 0.0, { to: o, cast: false }); }
    if (f.drawing) stand(f, body);
    return f;
  }
  /** The one that stands on the shelf. Whoever is still in a box is fetched while it is being opened. */
  function plain(f) {
    const { body } = f; if (f.asked) return; f.asked = true;
    vinyl.load(f.id, 'lo').then((m) => { const b = new T.Box3().setFromObject(m, true); f.h = Math.min(1.12, b.max.y - b.min.y); f.w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z); f.lo = m; body.add(m); }).catch(() => { f.asked = false; /* one fewer figure */ });
  }
  /** The detailed one comes out when you pick it up. */
  function closer(f) { if (f.drawing || f.near) return; f.near = 'coming'; vinyl.load(f.id, 'hi').then((m) => { f.near = m; f.body.add(m); m.visible = false; }).catch(() => { f.near = null; }); }
  const size = (r, f) => r.size / (f.tall * Math.max(f.h, f.w * 0.92, 0.8));
  const figs = FIGURES.map(build), byId = Object.fromEntries(figs.map((f) => [f.id, f]));
  const settle = (f) => { f.state = 'home'; f.o.position.set(...f.home); f.o.rotation.set(0, f.home[3], 0); f.o.scale.setScalar(1); f.o.visible = true; };
  for (const f of figs) { settle(f); if (sealed(f)) { f.state = 'boxed'; f.o.visible = false; } }
  requestAnimationFrame(() => figs.filter((f) => !f.drawing && !sealed(f)).forEach((f, i) => setTimeout(() => plain(f), i * 18)));

  // ---- blind boxes, stacked on the window seat
  const left = () => figs.filter((f) => f.state === 'boxed'), pile = [];
  /** Take one from the bottom and the ones on top come down. */
  function stack(now) { pile.filter((b) => !b.gone).forEach((b, i) => { const [x, y, z] = PILE[i]; b.at.set(x, PAD + y * (BOX.h + 0.004), back + z); if (now) b.o.position.copy(b.at); }); }
  makeCartons(room, vinyl.env, vinyl.onEnv).then((carton) => {
    const l = left(), order = ['light', 'band', 'tiny', 'odds', 'light', 'off', 'tiny', 'light', 'off', 'tiny', 'light', 'off', 'band', 'tiny', 'odds', 'light', 'tiny', 'off']; for (const s of order) { if (pile.filter((b) => b.series === s).length >= l.filter((f) => f.series === s).length) continue; const c = carton(s), i = pile.length; c.o.rotation.y = Math.sin(i * 2.7) * 0.14 - 0.06; g.add(c.o); pile.push({ ...c, series: s, at: V(), yaw: c.o.rotation.y, v: 0 }); } stack(true);
  }).catch(() => { /* no boxes, then */ });

  // ---- scraps of paper that fly out
  const bits = new T.InstancedMesh(new T.PlaneGeometry(0.03, 0.018), new T.MeshBasicMaterial({ side: T.DoubleSide }), 44), bit = Array.from({ length: 44 }, () => ({ p: V(), v: V(), r: V(), life: 0 })), m4 = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), one = V(1, 1, 1);
  bits.frustumCulled = false; bits.visible = false; g.add(bits); { const c = new T.Color(); for (let i = 0; i < 44; i++) bits.setColorAt(i, c.set([0xf3a6b4, 0x8cc7b5, 0xf4c35c, 0xa99bd6, 0xfff6e2][i % 5])); }
  function burst(at) { bits.visible = true; for (const b of bit) { b.p.copy(at); b.v.set(rnd(-0.7, 0.7), rnd(0.4, 1.5), rnd(-0.4, 0.5)); b.r.set(rnd(9), rnd(9), rnd(9)); b.life = rnd(1.1, 2); } }

  // ---- in your hand
  let held = null, opening = null, turn = 0, tilt = 0, spin = 0, idle = 0; const hand = V(), face = new T.Quaternion(), off = new T.Quaternion();
  let arm = 2.1; // how far away you hold it: closer when he puts his face in the way
  const reach = (cam) => { const h = 2 * Math.tan((cam.fov * Math.PI) / 360) * arm; return { size: Math.min(h * 0.46, h * cam.aspect * 0.66), at: cam.localToWorld(hand.set(0, h * (cam.aspect < 1 ? 0.075 : 0.03), -arm)) }; };
  const me = {
    all: figs, get held() { return held; }, get opening() { return opening; }, get left() { return left().length; },
    /** What a ray from the hand meets first. */
    hit(ray) {
      let best = null; const c = V();
      for (const f of figs) { if (!['home', 'down'].includes(f.state)) continue; c.copy(f.o.position); c.y += f.state === 'down' ? 0.08 : f.tall * 0.5; const s = ray.distanceSqToPoint(c), r = f.tall * (f.state === 'down' ? 0.5 : 0.44); if (s < r * r) { const d = c.distanceTo(ray.origin); if (!best || s / r < best.k) best = { n: 'figure', f, d, k: s / r }; } }
      if (best) return best;
      for (const b of pile) { if (b.gone) continue; c.copy(b.at); c.y += BOX.h / 2; const s = ray.distanceSqToPoint(c); if (s < 0.0125 && (!best || s < best.s)) best = { n: 'blind', b, s, d: c.distanceTo(ray.origin) }; } return best;
    },
    /** Held already? Then does the ray touch that. */
    onHeld(ray, cam) { if (!held && !opening) return false; const r = reach(cam); return ray.distanceSqToPoint(r.at) < (r.size * 0.62) ** 2; },
    take(f) { me.back(); if (!f.lo && !f.drawing) plain(f); closer(f); held = f; if (f.state === 'down') f.wasDown = true; f.state = 'held'; f.k = 0; f.from = f.o.position.clone(); f.fromQ = f.o.quaternion.clone(); turn = 0; tilt = 0; spin = 1.6; idle = 0; sound.play('pick'); return f; },
    back() { if (opening) finish(); if (!held) return; const f = held; held = null; f.state = 'going'; f.k = 0; f.from = f.o.position.clone(); f.fromQ = f.o.quaternion.clone(); f.fromS = f.o.scale.x; sound.play('swish', 0.7); if (f.wasDown) { f.wasDown = false; me.onPutBack?.(f); } },
    turn(dx, dy) { turn += dx; tilt = clamp(tilt + dy, -0.7, 0.7); spin = clamp(dx * 40, -6, 6); idle = 0; },
    /** Open that box, or whichever is next. The gold one is never first. */
    open(b) {
      if (opening?.popped) finish(); // the last one is already out of its box
      if (typeof b !== 'object') { const s = pile.filter((x) => !x.gone); b = s.filter((x) => x.series === b).at(-1) ?? s.at(-1); }
      if (!b || b.gone || opening) return null; const l = left().filter((f) => f.series === b.series), some = l.length > 1 || left().length > 3 ? l.filter((f) => !f.secret) : l, f = pick(some.length ? some : l); if (!f) return null; me.back(); plain(f); closer(f);
      b.gone = true; opening = { f, b, k: 0, popped: false, from: b.o.position.clone(), left: left().length - 1 }; stack(); sound.play('pick'); return f;
    },
    next: (n = 1) => { const l = figs.filter((f) => f.state === 'home' || f === held), i = held ? l.indexOf(held) : n > 0 ? -1 : 0; return l[(i + n + l.length) % l.length]; },
    /** Off the edge it goes. */
    knock(f, x = 0) { if (f.state !== 'home') return; f.state = 'falling'; f.v = V(x + rnd(-0.25, 0.25), 0.9, 1.1); f.w = V(rnd(5, 8), rnd(-2, 2), rnd(-5, 5)); f.bounces = 0; f.down = 0; },
    nudge(f, d) { f.o.position.z += d; f.o.rotation.y += rnd(-0.3, 0.3); f.hop = 0.5; },
    /** Everybody jumps, not quite together. */
    cheer() { for (const f of figs) if (f.state === 'home') f.hop = 0.75 + Math.random() * 0.6; },
    sill: () => figs.filter((f) => f.at[0] === 'sill' && f.state === 'home'), downed: () => figs.filter((f) => f.state === 'down'),
    onOpen: null, onPutBack: null, byId, pile,
    update,
  };
  function finish() { const { f, b } = opening; opening = null; if (!open.includes(f.id)) { open.push(f.id); save(); } b.o.visible = false; f.o.visible = true; f.state = 'held'; held = f; }

  /** Four shakes, in seconds. He goes on shaking the box until whoever is in it has arrived. */
  const SHAKE = (Math.PI * 8) / 42;
  function update(dt, t, cam, night, cat = 9) {
    idle += dt; arm = lerp(arm, clamp(cat - 0.85, 0.7, 2.1), held || opening ? ease(9, dt) : 1); for (const f of figs) if (f.near?.isObject3D) { const on = f === held || f === opening?.f || f.o.scale.x > 1.3; f.near.visible = on; if (f.lo) f.lo.visible = !on; }
    for (const b of pile) if (!b.gone) { const p = b.o.position, d = p.distanceTo(b.at); if (d > 0.001) { b.v += 6 * dt; const s = Math.min(1, (b.v * dt) / d); p.lerp(b.at, s); if (s === 1) { b.v = 0; sound.play('card', 0.5); } } }
    if (opening) {
      // Up to your eye, a good shake, then the lid.
      const O = opening, { b, f } = O, r = reach(cam); O.k += dt; O.t = (O.t ?? 0) + dt; if (O.k > 1.58 && !O.torn && !f.lo && !f.near?.isObject3D && O.t < 8) O.k -= SHAKE; const k = O.k, fly = 1 - (1 - clamp(k / 0.6)) ** 3, big = (r.size / BOX.h) * 0.8;
      b.o.position.lerpVectors(O.from, r.at, fly); b.o.position.y -= r.size * 0.4 * fly; b.o.quaternion.slerp(q.copy(cam.quaternion).multiply(off.setFromEuler(e.set(0.24, k < 0.7 ? -0.5 + k * 3 : Math.sin((k - 0.7) * 2.2) * 0.5 + 0.3, 0))), ease(9, dt)); b.o.scale.setScalar(lerp(1, big, fly));
      if (k > 0.85 && k < 1.7) { const w = Math.sin(k * 42) * 0.07 * Math.sin(((k - 0.85) / 0.85) * Math.PI); b.o.rotateZ(w); b.o.rotateY(w * 1.4); if (Math.floor(k / 0.15) !== O.rat) { O.rat = Math.floor(k / 0.15); sound.play('rattle'); } }
      if (k > 1.8 && !O.torn) { O.torn = true; sound.play('card', 0.8); } b.set(clamp((k - 1.8) / 0.5) ** 0.7);
      if (k > 2.2) {
        if (!O.popped) { O.popped = true; sound.play(f.secret ? 'secret' : 'pop'); burst(r.at); f.o.visible = true; turn = -2.4; tilt = 0; spin = 5; idle = 0; me.onOpen?.(f, O.left); }
        const p = clamp((k - 2.2) / 0.75), s = size(r, f); b.o.position.addScaledVector(hand.set(0, -1, 0).applyQuaternion(cam.quaternion), r.size * 1.5 * p * p); b.o.scale.setScalar(big * (1 - p * 0.35));
        f.o.scale.setScalar(s * Math.max(0.001, 1 - 2 ** (-8 * p) * Math.cos(p * 9))); pose(f, r, cam, dt); if (p >= 1) finish();
      }
    }
    if (held) { const f = held, r = reach(cam); f.k = Math.min(1, (f.k ?? 1) + dt * 2.6); const k = 1 - (1 - f.k) ** 3; pose(f, r, cam, dt); if (k < 1) { const to = f.o.position.clone(), qq = f.o.quaternion.clone(); f.o.position.lerpVectors(f.from, to, k); f.o.quaternion.slerpQuaternions(f.fromQ, qq, k); } f.o.scale.setScalar(lerp(1, size(r, f), k)); }
    for (const f of figs) {
      if (f.thread) { f.thread.visible = f.state === 'home'; if (f.state === 'home') f.o.rotation.y = f.home[3] + Math.sin(t * 0.5) * 0.3; }
      if (f.state === 'going') { f.k = Math.min(1, f.k + dt * 2.4); const k = f.k * f.k * (3 - 2 * f.k); f.o.position.lerpVectors(f.from, hand.set(...f.home), k); f.o.position.y += Math.sin(k * Math.PI) * 0.12; f.o.quaternion.slerpQuaternions(f.fromQ, q.setFromEuler(e.set(0, f.home[3], 0)), k); f.o.scale.setScalar(lerp(f.fromS, 1, k)); if (f.k >= 1) { settle(f); f.hop = 1; sound.play('clack', 0.5); } }
      else if (f.state === 'falling') {
        const p = f.o.position; f.v.y -= 9 * dt; p.addScaledVector(f.v, dt); f.o.rotation.x += f.w.x * dt; f.o.rotation.y += f.w.y * dt; f.o.rotation.z += f.w.z * dt; const low = (p.z < back + 0.98 && Math.abs(p.x + 0.35) < 1.85 ? PAD : 0.02) + 0.07;
        if (p.y < low && f.v.y < 0) { p.y = low; const v = -f.v.y; f.v.y = v * 0.42; f.v.x *= 0.7; f.v.z = low > 0.5 ? Math.max(f.v.z, 0.9) : f.v.z * 0.6; f.w.multiplyScalar(0.55); sound.play('clack', clamp(v / 3, 0.2)); if (v < 0.8 && low < 0.5) { f.state = 'down'; f.o.rotation.set(-Math.PI / 2 + 0.05, 0, f.o.rotation.z); p.y = 0.09; } }
      } else if (f.state === 'down') { f.down += dt; if (f.down > 80) { f.state = 'going'; f.k = 0; f.from = f.o.position.clone(); f.fromQ = f.o.quaternion.clone(); f.fromS = 1; } }
      if (f.hop > 0 && f.state === 'home') { f.hop = Math.max(0, f.hop - dt * 2.2); f.body.position.y = Math.max(0, Math.sin(f.hop * Math.PI)) * 0.05; f.body.rotation.z = Math.sin(f.hop * 20) * 0.08 * f.hop; } else if (f.body.position.y) { f.body.position.y = 0; f.body.rotation.z = 0; }
    }
    if (bits.visible) { let any = false; bit.forEach((b, i) => { b.life -= dt; b.v.y -= 2.4 * dt; b.v.multiplyScalar(Math.exp(-dt * 1.3)); b.p.addScaledVector(b.v, dt); const s = clamp(b.life * 2); any ||= s > 0; m4.compose(b.p, q.setFromEuler(e.set(b.r.x + t * 5, b.r.y + t * 3, b.r.z)), one.set(s, s, s)); bits.setMatrixAt(i, m4); }); bits.instanceMatrix.needsUpdate = true; bits.visible = any; }
  }
  /** Turning slowly in front of the camera until you turn it yourself. */
  function pose(f, r, cam, dt) { spin = idle > 1.2 ? lerp(spin, 0.5, ease(3.1, dt)) : spin * Math.exp(-3.7 * dt); turn += spin * dt; f.o.position.copy(r.at); face.copy(cam.quaternion); off.setFromEuler(e.set(tilt + 0.1, turn, 0, 'XYZ')); f.o.quaternion.copy(face).multiply(off); f.o.position.add(hand.set(0, -f.h * f.tall * f.o.scale.x * 0.5, 0).applyQuaternion(f.o.quaternion)); }
  return me;
}
