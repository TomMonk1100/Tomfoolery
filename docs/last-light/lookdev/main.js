import * as T from 'three';
import { Build } from './kit.js';
import { INK, shared, inkMaterial, outlineMaterial, skyMaterial, beamMaterial, finish } from './look.js';
import { PARTS, steamPipe } from './parts.js';

const q = new URLSearchParams(location.search), shot = q.get('shot') ?? 'flight', w = innerWidth, h = innerHeight;
const renderer = new T.WebGLRenderer({ antialias: false }); renderer.setPixelRatio(1); renderer.setSize(w, h); document.body.append(renderer.domElement);
const scene = new T.Scene(), camera = new T.PerspectiveCamera(28, w / h, 1, 900);
const ink = inkMaterial(), line = outlineMaterial(h / 360); line.uniforms.res.value.set(w, h);
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const put = (build, { outline = true, mat = ink } = {}) => { const g = new T.Group(), { body, line: l } = build.done(); g.add(new T.Mesh(body, mat)); if (outline) g.add(new T.Mesh(l, line)); scene.add(g); return g; };

// Sky: one full-screen triangle pair behind everything.
const sky = new T.Mesh(new T.PlaneGeometry(2, 2), skyMaterial()); sky.frustumCulled = false; sky.renderOrder = -10; sky.material.uniforms.aspect.value = w / h; scene.add(sky);
if (w < h) sky.material.uniforms.hole.value.set(0.64, 0.70, 0.085);

// The ship, from a build list. [part, column, row, side]
const LIST = [['core', 0, 2], ['lamp', 1, 2], ['tank', -1, 1], ['boiler', 0, 1], ['cabin', 1, 1], ['leg', -1, 0, -1], ['engine', 0, 0], ['leg', 1, 0, 1]];
function ship() {
  const b = new Build(); for (const [name, x, y, side] of LIST) PARTS[name](b, x, y, side);
  steamPipe(b, 0, 1, -1, 1.1); steamPipe(b, 0, 0.9, 1, 1.15); return put(b);
}
const hero = ship();

function flame(power = 1) {
  const g = new T.Group(); for (const r of [0, Math.PI / 2]) { const m = new T.Mesh(new T.PlaneGeometry(1.05, 3.6), beamMaterial(INK.ember, 1)); m.rotation.y = r; m.position.y = -2.15; g.add(m); }
  g.children.forEach((m) => { m.material.uniforms.power.value = power; }); return g;
}

if (shot === 'flight') {
  // Ground: a slab with a lit lip. Height is the sim's own line, drawn in 3D.
  const X0 = -70, X1 = 90, pad = { x: 16, y: -9, half: 6.5 }, camp = { x: -19, y: -7, half: 5 };
  const hill = (x) => -9.5 + 4.6 * Math.sin(x * 0.13 + 1.2) + 2.2 * Math.sin(x * 0.31) + (rnd() - 0.5) * 1.5, pts = [];
  for (let x = X0; x <= X1; x += 2) { let y = hill(x); for (const p of [pad, camp]) { const d = Math.abs(x - p.x) - p.half; y = d <= 0 ? p.y : d < 6 ? p.y + (y - p.y) * (d / 6) : y; } pts.push([x, y]); }
  const b = new Build(); const tri = [], lip = new Build();
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], jag = (k) => -3.2 - ((k * 7919) % 13) * 0.16;
    const A = [ax, ay, 2], Bq = [bx, by, 2], C = [ax, ay, -16], D = [bx, by, -16], e = [ax, ay + jag(i), 2.9], f = [bx, by + jag(i + 1), 2.9], g = [ax, -40, 3.6], k = [bx, -40, 3.6];
    for (const t of [[A, Bq, D], [A, D, C], [e, f, Bq], [e, Bq, A], [g, k, f], [g, f, e]]) tri.push(...t.flat());
    const len = Math.hypot(bx - ax, by - ay); lip.box(len + 0.05, 0.16, 0.16, { at: [(ax + bx) / 2, (ay + by) / 2 + 0.02, 2.05], turn: [0, 0, Math.atan2(by - ay, bx - ax)], color: INK.cyan, glow: 0.55, bevel: 0.01 });
  }
  const rock = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(tri, 3)); rock.computeVertexNormals(); b.add(rock, { color: '#1E1440' });
  // Buried machinery: pipes, glowing seams and portholes in the cut face.
  for (let i = 0; i < 60; i++) { const x = X0 + rnd() * 150, y = -13.5 - rnd() * 12, L = 4 + rnd() * 9; b.cyl(0.35, 0.35, L, { at: [x, y, 3.5], turn: [0, 0, Math.PI / 2], color: rnd() > 0.5 ? INK.copper : '#4A3A78', sides: 8 }); if (rnd() > 0.5) b.ring(0.9, 0.2, { at: [x + L / 2, y, 3.6], color: INK.brass }).cyl(0.7, 0.7, 0.2, { at: [x + L / 2, y, 3.6], turn: [Math.PI / 2, 0, 0], color: rnd() > 0.4 ? INK.ember : INK.magenta, glow: 0.25 }); }
  put(b, { outline: false }); put(lip, { outline: false });

  // The Gate: where the flight ends. Gold always means safe.
  const p = new Build(); p.box(13, 0.5, 5, { at: [pad.x, pad.y + 0.1, 0], color: INK.iron }).box(13.3, 0.22, 5.2, { at: [pad.x, pad.y + 0.42, 0], color: INK.brass });
  for (let i = -5; i <= 5; i++) p.box(0.7, 0.12, 0.1, { at: [pad.x + i * 1.15, pad.y + 0.42, 2.66], color: INK.ember, glow: 1 });
  for (const s of [-1, 1]) { p.cyl(0.16, 0.22, 3.4, { at: [pad.x + s * 6.8, pad.y + 1.9, 0], color: INK.brass }).ball(0.42, { at: [pad.x + s * 6.8, pad.y + 3.8, 0], color: INK.ember, glow: 1 }).ring(0.58, 0.06, { at: [pad.x + s * 6.8, pad.y + 3.8, 0], color: INK.brass }); }
  for (let i = 0; i < 3; i++) p.ring(9 - i * 1.0, 0.34 - i * 0.07, { at: [pad.x, pad.y + 1.5, -6 - i * 0.5], color: i === 1 ? INK.ember : INK.brass, glow: i === 1 ? 0.7 : 0, sides: 48, arc: Math.PI });
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; p.box(0.9, 1.5, 0.9, { at: [pad.x + Math.cos(a) * 9, pad.y + 1.5 + Math.sin(a) * 9, -6], turn: [0, 0, a - Math.PI / 2], color: i % 3 ? INK.copper : INK.iron }); }
  put(p);
  const col = new T.Mesh(new T.PlaneGeometry(12.4, 30), beamMaterial(INK.ember)); col.position.set(pad.x, pad.y + 15.5, -1); scene.add(col);

  // A camp: a bell tent of a building and someone waving, face lit by their own visor.
  const c = new Build(); c.box(10, 0.4, 4, { at: [camp.x, camp.y + 0.1, 0], color: INK.iron }); for (let i = -4; i <= 4; i++) c.box(0.5, 0.1, 0.1, { at: [camp.x + i * 1.1, camp.y + 0.2, 2.05], color: INK.cyan, glow: 1 });
  c.cyl(1.5, 2.1, 3.2, { at: [camp.x - 5.4, camp.y + 1.7, -2.5], color: '#7A3352', sides: 9 }).ball(1.5, { at: [camp.x - 5.4, camp.y + 3.3, -2.5], color: INK.brass, arc: Math.PI / 2 }).box(1.1, 1.3, 0.2, { at: [camp.x - 5.3, camp.y + 1.4, -0.5], color: '#FFD08A', glow: 0.4 })
    .cyl(0.28, 0.36, 0.7, { at: [camp.x + 2, camp.y + 0.95, 0.5], color: '#E86A3A' }).ball(0.42, { at: [camp.x + 2, camp.y + 1.6, 0.5], color: INK.bone }).box(0.5, 0.26, 0.2, { at: [camp.x + 2.08, camp.y + 1.62, 0.84], color: '#101028' })
    .box(0.07, 0.15, 0.06, { at: [camp.x + 1.97, camp.y + 1.63, 0.97], color: INK.cyan, glow: 1 }).box(0.07, 0.15, 0.06, { at: [camp.x + 2.2, camp.y + 1.63, 0.97], color: INK.cyan, glow: 1 }).box(0.13, 0.7, 0.13, { at: [camp.x + 2.5, camp.y + 1.55, 0.5], turn: [0, 0, -0.6], color: '#E86A3A' });
  put(c);

  // The dead city: three planes of towers, each one flatter and closer to the haze.
  [[-26, 0.30, 26, 1], [-60, 0.58, 30, 1.9], [-120, 0.82, 30, 3.6]].forEach(([z, fade, n, k]) => {
    const t = new Build();
    for (let i = 0; i < n; i++) {
      const x = (i / n - 0.5) * 120 * k + rnd() * 4 * k, H = (5 + rnd() ** 2.2 * 19) * k, W = (2 + rnd() * 2.6) * k, y = -13 * k ** 0.55, neon = [INK.cyan, INK.magenta, INK.acid, INK.ember][Math.floor(rnd() * 4)];
      const lean = rnd() > 0.82 ? (rnd() - 0.5) * 0.5 : 0; t.box(W, H, W, { at: [x, y + H / 2, z], turn: [0, 0, lean], color: '#2C1A55', bevel: 0.06 }); if (lean) continue;
      if (rnd() > 0.45) t.cyl(W * 0.3, W * 0.42, H * 0.22, { at: [x, y + H * 1.1, z], color: '#4A2A60', sides: 8 }).cyl(0.06 * k, 0.06 * k, H * 0.3, { at: [x, y + H * 1.3, z], color: '#4A2A60', sides: 4 });
      else if (rnd() > 0.8) t.ring(W * 0.5, W * 0.07, { at: [x, y + H * 0.8, z + W * 0.52], color: INK.brass, glow: 0.12, sides: 20 }); // a dead clock
      if (rnd() > 0.52) t.box(W * 0.12, H * (0.25 + rnd() * 0.4), 0.2, { at: [x + W * (rnd() - 0.5) * 0.7, y + H * 0.58, z + W * 0.52], color: neon, glow: 0.55, bevel: 0.01 });
      for (let j = 0; j < 14; j++) if (rnd() > 0.45) t.box(W * 0.09, W * 0.06, 0.2, { at: [x + (Math.floor(rnd() * 4) - 1.5) * W * 0.2, y + H * (0.2 + rnd() * 0.7), z + W * 0.52], color: '#FFC36B', glow: 0.2, bevel: 0.01 });
    }
    put(t, { outline: false, mat: inkMaterial({ fade }) });
  });

  // The Hush: what eats the light. Nothing in it glows except the eyes.
  const m = new Build(); m.ball(1.05, { color: '#0B0714', size: [1, 0.72, 1] }); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; m.cyl(0, 0.24, 2.0 + (i % 3) * 0.7, { at: [Math.cos(a) * 1.3, Math.sin(a) * 0.95, 0], turn: [0, 0, a - Math.PI / 2], color: '#160C26', sides: 4 }); }
  m.box(0.42, 0.12, 0.1, { at: [-0.36, 0.08, 1.02], turn: [0, 0, -0.35], color: INK.magenta, glow: 1 }).box(0.42, 0.12, 0.1, { at: [0.36, 0.08, 1.02], turn: [0, 0, 0.35], color: INK.magenta, glow: 1 }).ring(1.25, 0.07, { color: INK.magenta, glow: 0.7, sides: 3, turn: [0, 0, 0.5] });
  const moth = put(m); moth.position.set(w < h ? -5 : 7.5, w < h ? 15 : 9.5, 0); const moth2 = moth.clone(); moth2.scale.setScalar(0.72); moth2.position.set(w < h ? 2 : 12.6, w < h ? 19 : 12, -2); moth2.rotation.z = 0.5; scene.add(moth2);

  hero.scale.setScalar(1.25); hero.position.set(w < h ? -2 : -3.5, w < h ? 0 : 2.2, 0); hero.rotation.z = -0.24; const f = flame(); hero.add(f);
  // Bullet time: the last few moments stay on screen, each one a different colour.
  if (q.has('dash')) ['#FF2E88', '#B03BFF', '#3F6BFF', '#27F5E6'].forEach((col, i) => { const g = new T.Mesh(hero.children[0].geometry, new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(0.85), transparent: true, opacity: 0.62 - i * 0.11, depthWrite: false })); g.position.copy(hero.position).add(new T.Vector3(-(i + 1) * 2.5, -(i + 1) * 0.55 - i * i * 0.12, -1.2 - i * 0.5)); g.rotation.z = hero.rotation.z + (i + 1) * 0.06; scene.add(g); });
  shared.ember.value.set(hero.position.x - 0.7, hero.position.y - 2.3, 2.6); shared.emberPower.value = 1.1;
  // Steam, in flat puffs.
  const s = new Build(); for (let i = 0; i < 13; i++) s.ball(0.22 + i * 0.075, { at: [hero.position.x - 1.3 - i * 0.55 + rnd() * 0.5, hero.position.y - 4.4 - i * 0.42 + rnd() * 0.9, -0.9 - rnd()], color: i < 4 ? '#F2B7A0' : '#8E6FC0', sides: 9, rings: 6 }); put(s);
  const back = w < h ? 92 : 70; camera.position.set(w < h ? -1.5 : 2, 3.5, back); camera.lookAt(w < h ? -1.5 : 2, 1.2, 0);
} else {
  // The shipyard: the same ship, close, on a turntable, with its grid.
  shared.haze.value.set('#2A1450'); const b = new Build(); b.cyl(4.6, 4.9, 0.5, { at: [0, -0.95, 0], color: INK.iron, sides: 40 }).ring(4.65, 0.12, { at: [0, -0.7, 0], turn: [Math.PI / 2, 0, 0], color: INK.brass, sides: 48 }).ring(3.9, 0.05, { at: [0, -0.69, 0], turn: [Math.PI / 2, 0, 0], color: INK.ember, glow: 0.9, sides: 48 });
  put(b); const grid = new Build(); for (let x = -2; x <= 2; x++) for (let y = 0; y < 6; y++) if (!LIST.some((l) => l[1] === x && l[2] === y)) for (const [dx, dy, a, c] of [[-0.44, 0, 1, 0], [0.44, 0, 1, 0], [0, -0.44, 0, 1], [0, 0.44, 0, 1]]) grid.box(c ? 0.9 : 0.025, a ? 0.9 : 0.025, 0.02, { at: [x + dx, y + dy, -0.1], color: INK.cyan, glow: 0.01, bevel: 0.01 }); put(grid, { outline: false });
  const back = new Build(); for (let i = 0; i < 16; i++) back.box(1.4, 7 + rnd() * 9, 1, { at: [-17 + i * 2.25, 3, -13 - rnd() * 4], color: '#20123F' }).cyl(0.16, 0.16, 12, { at: [-17 + i * 2.25 + 1, 3, -11.5], color: INK.copper, sides: 7 }); put(back, { outline: false, mat: inkMaterial({ fade: 0.35 }) });
  hero.rotation.y = -0.42; shared.ember.value.set(0.5, 1, 4); shared.emberPower.value = 0.5; camera.position.set(1.6, 4.2, w < h ? 28 : 17); camera.lookAt(0, 2, 0);
}

const { composer, grade } = finish(renderer, scene, camera, w, h); if (q.has('dash')) grade.uniforms.split.value = 0.006;
shared.time.value = 3.2; composer.render();
const gl = renderer.info; composer.passes.length; renderer.info.autoReset = false; gl.reset(); renderer.setRenderTarget(null); renderer.render(scene, camera); window.stats = { calls: gl.render.calls, triangles: gl.render.triangles };
composer.render(); document.title = 'ready';
