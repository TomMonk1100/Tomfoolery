// The 3D picture. Reads the flight, never writes it. Words, numbers and the arrow stay on the flat canvas on top.
import * as T from 'three';
import { arrow, camera as frame, rewound, words } from '../plain';
import { drawPowers } from '../powers';
import { HUE } from '../ship';
import { ACTS, INK, QUALITY, SAFE, finish, inkMaterial, outlineMaterial, shared, skyMaterial } from './look.js';
import { Build } from './kit.js';
import { GlPen } from './pen.js';
import { buildWorld } from './world.js';
import { buildPlaces, model } from './places.js';
import { createShip } from './ship.js';
import { createFoes } from './foes.js';
import { createBosses } from './bosses.js';
import { createDark, edgeThrough, marksOver, marksUnder, sparks } from './fx.js';

const TAN = Math.tan((14 * Math.PI) / 180), LEVELS = ['high', 'medium', 'low'], TAU = Math.PI * 2;

/**
 * Throws when the browser has no WebGL; the app then keeps the plain picture.
 * @param {HTMLCanvasElement} canvas
 * @param {{ level?: string, still?: () => boolean }} [options]
 */
export function createStage(canvas, { level = 'high', still = () => false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  renderer.autoClear = true; renderer.setClearColor(INK.void); renderer.info.autoReset = false;
  const cam = new T.PerspectiveCamera(28, 1, 2, 700), kit = { ink: inkMaterial(), line: outlineMaterial(2.3), fine: outlineMaterial(1.5), foe: outlineMaterial(1.5, '#FF3A90', 0.85), soil: inkMaterial({ rims: 0 }) };
  const sky = new T.Mesh(new T.PlaneGeometry(2, 2), skyMaterial()); sky.frustumCulled = false; sky.renderOrder = -10;
  let q = QUALITY[level], out = null, w = 0, h = 0, show = null, slow = 0, split = 0, lost = false;
  const hurt = (e) => { e.preventDefault(); lost = true; }, back = () => { lost = false; }; canvas.addEventListener('webglcontextlost', hurt); canvas.addEventListener('webglcontextrestored', back);

  function resize(width, height) {
    if (width === w && height === h && out) return;
    w = width; h = height; const dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); shared.res.value.set(w * dpr, h * dpr);
    out?.dispose(); out = null;
  }
  function paint(scene) {
    if (!out || out.scene !== scene) { const old = out; const dpr = renderer.getPixelRatio(); out = finish(renderer, scene, cam, Math.round(w * dpr), Math.round(h * dpr), { ...q, dots: w < 700 ? 0 : q.dots }); out.scene = scene; old?.dispose(); }
    out.grade.uniforms.split.value = still() ? 0 : split * 0.0005; renderer.info.reset(); out.composer.render();
  }
  function light(x, y, z, power) { shared.ember.value.set(x, y, z); shared.emberPower.value = power; }
  function heaven(act, hour = 0) {
    const u = sky.material.uniforms, a = ACTS[act]; for (const k of ['cloudA', 'cloudB', 'ringA', 'ringB']) u[k].value.set(a[k]);
    shared.airTop.value.set(a.top); shared.airMid.value.set(a.mid); shared.airLow.value.set(a.low); shared.lip.value.set(a.lip);
    const [x, y, r] = a.hole, tall = w < h; u.hole.value.set(tall ? 0.62 : x, tall ? 0.74 : y, tall ? r * 0.62 : r); u.aspect.value = w / h; u.lit.value = 0.16 + hour * 0.07; u.day.value = 0;
  }
  const clear = () => { show?.dispose(); show = null; };

  /** Everything that belongs to one flight. */
  function flightShow(f) {
    const scene = new T.Scene(), world = buildWorld(f, kit, q), places = buildPlaces(f, kit), ship = createShip(kit), foes = createFoes(kit), bosses = createBosses(kit), dark = createDark();
    const under = new GlPen(24000), over = new GlPen(36000, { depth: false }), top = new GlPen(3000, { depth: false }); under.z = -1.9; top.z = 1.57; over.mesh.renderOrder = 10; top.mesh.renderOrder = 21;
    scene.add(sky, world.group, places.group, under.mesh, ship.root, ...ship.ghosts, foes.group, bosses.group, over.mesh, dark.mesh, top.mesh);
    const bubble = new T.Mesh(new T.SphereGeometry(2.9, 24, 16), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { time: shared.time, color: { value: new T.Color(INK.cyan) } },
      vertexShader: SAFE + 'varying vec3 n, v, p; void main() { vec4 w = modelMatrix * vec4(position, 1.0); n = unit(mat3(modelMatrix) * normal); v = unit(cameraPosition - w.xyz); p = position; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec3 n, v, p; uniform vec3 color; uniform float time; void main() { float r = 1.0 - max(0.0, dot(n, v)); float cell = step(0.94, max(abs(fract(p.y * 1.1 + time * 0.3) * 2.0 - 1.0), 0.0)); gl_FragColor = vec4(color * (step(0.72, r) * 0.9 + step(0.5, r) * 0.14 + cell * 0.3 * step(0.4, r)), 1.0); }' })); scene.add(bubble);
    let was = 0, boom = 0;
    return {
      f, scene, world, ship,
      draw(prev, alpha, juice, pen) {
        const s = f.ship; let x = prev.x + (s.x - prev.x) * alpha, y = prev.y + (s.y - prev.y) * alpha, angle = prev.angle + (s.angle - prev.angle) * alpha;
        if (f.rewind > 0) { const at = rewound(f); x = at.x; y = at.y; angle = 0; }
        const c = frame(f, x, y, w, h), now = performance.now() / 1000, dt = Math.min(0.05, was ? now - was : 0.016), t = f.time; was = now; shared.time.value = f.rewind > 0 ? t - (now % 100) * 3 : t;
        const [jx, jy] = juice?.offset() ?? [0, 0], k = h / c.h, left = c.x - w / k / 2, top2 = c.y - c.h / 2;
        cam.position.set((c.x - jx / k) / 10, -(c.y - jy / k) / 10, c.h / 20 / TAN); cam.rotation.set(0, 0, 0); sky.material.uniforms.drift.value.set(c.x * 0.00016, -c.y * 0.00016);
        split = Math.max(0, split - dt * 3.4, s.flicker > 0 ? 1 : 0, f.rewind > 0 ? 1 : 0);
        out && (out.grade.uniforms.still.value += ((f.frozen > 0 ? 1 : 0) - out.grade.uniforms.still.value) * 0.2);

        let aim = null, near = 260; for (const e of f.foes) { const d = Math.hypot(e.x - x, e.y - y); if (e.mode !== 'dead' && d < near) { near = d; aim = e; } }
        const thrust = s.thrusting && f.rewind <= 0, d = Math.hypot(s.flickerX, s.flickerY) || 1, back = f.dash ? Math.hypot(x - f.dash.x, y - f.dash.y) : 0;
        ship.dress(f); ship.pose({ x, y, angle, vx: s.flicker > 0 ? s.flickerX / d : s.vx, vy: s.flicker > 0 ? s.flickerY / d : s.vy, aim: aim ? Math.atan2(aim.y - y, aim.x - x) - angle : null, thrust, boil: f.boil > 0, landed: s.landed !== null, t, dt, flash: s.safe > 1.14 && s.safe < 1.31 && s.flicker <= 0 ? 0.8 : 0, still: false, calm: still(), flicker: s.flicker > 0 && !!f.dash, back });
        light(x / 10 + Math.sin(angle) * -2.6, -y / 10 - Math.cos(angle) * 2.9, 1.9, (thrust ? 1.15 : 0.35) * (1 + 0.08 * Math.sin(t * 40)) + (f.boil > 0 ? 0.8 : 0));
        // The brightest thing that just happened lights the land.
        boom = Math.max(0, boom - dt * 3); const fx = f.fx[f.fx.length - 1]; if (fx && t - fx.born < 0.06) { boom = fx.kind === 'sun' ? 3 : 1.1; shared.boomAt.value.set(fx.x / 10, -fx.y / 10, 3); shared.boom.value.set(fx.kind === 'sun' ? '#FFB347' : fx.kind === 'zap' ? INK.cyan : fx.kind === 'pop' ? HUE.hollow : INK.bone); }
        const col = shared.boom.value; if (boom <= 0) col.setRGB(0, 0, 0); else if (!(fx && t - fx.born < 0.06)) col.multiplyScalar(1 - Math.min(1, dt * 7));
        bubble.visible = s.armor > 0 && f.rewind <= 0; bubble.position.set(x / 10, -y / 10, 0); bubble.scale.setScalar(1 + Math.min(3, s.armor) * 0.07 + Math.sin(t * 3) * 0.015);

        under.clear(); over.clear(); top.clear(); under.hot = 1.1;
        places.update(t, { x, y }, juice?.wonFor() ?? 0, under);
        under.soft(x, y, 78, '#FFD9A0', 0.22, 0.8); if (thrust) under.soft(x, y + 26, 80, INK.ember, 0.4, 1); marksUnder(under, f, t);
        foes.update(f, t, juice); bosses.update(f, t, juice, { x, y });
        for (const b of f.shots) { under.soft(b.x, b.y, 22, INK.magenta, 0.75, 1); const v = Math.hypot(b.vx, b.vy) || 1; over.globalAlpha = 0.5; over.fillStyle = INK.magenta; over.beginPath(); over.moveTo(b.x - (b.vy / v) * 3.4, b.y + (b.vx / v) * 3.4); over.lineTo(b.x - (b.vx / v) * 22, b.y - (b.vy / v) * 22); over.lineTo(b.x + (b.vy / v) * 3.4, b.y - (b.vx / v) * 3.4); over.fill(); over.globalAlpha = 1; }
        for (const b of f.bolts) under.soft(b.x, b.y, b.kind === 'sun' ? 62 : 20, b.kind === 'swallow' ? HUE.hollow : b.kind === 'friend' ? HUE.home : INK.ember, b.kind === 'sun' ? 0.7 : 0.5, 1);
        for (const z of f.zones) if (z.kind === 'fire') under.soft(z.x, z.y, z.r * 2, INK.ember, 0.5 * Math.min(1, z.life), 1);
        if (f.rewind > 0) { over.globalAlpha = 0.6; over.strokeStyle = HUE.clock; over.lineWidth = 3; over.beginPath(); for (let i = Math.max(f.leftAt ?? 0, f.track.length - 60); i < f.track.length; i++) { const at = f.track[i]; if (over.subs.length) over.lineTo(at.x, at.y); else over.moveTo(at.x, at.y); } over.stroke(); over.globalAlpha = 1; }
        if (f.spec.kind === 'engine') f.gear.friends.forEach((_, i) => { const at = f.track[f.track.length - 1 - (i + 1) * 9]; if (at) { const fy = at.y + Math.sin(t * 2 + i) * 6; over.soft(at.x, fy, 26, i % 3 ? INK.ember : HUE.home, 0.8, 1); over.soft(at.x, fy, 7, INK.bone, 1, 2); } });
        juice?.under(under, x, y, t); drawPowers(over, f); marksOver(over, f, t); sparks(over, f, t); juice?.world(over);
        if (s.safe > 0.15 && f.rewind <= 0 && s.landed === null) { over.globalAlpha = 0.35 + 0.25 * Math.sin(t * 12); over.strokeStyle = INK.bone; over.lineWidth = 2.5; over.beginPath(); over.arc(x, y, 30, 0, TAU); over.stroke(); over.globalAlpha = 1; }
        for (const z of f.pads) if (f.cards.lamps && z.lamp !== undefined) { over.soft(z.x, z.y - 28, 24, HUE.home, 0.8, 1); over.soft(z.x, z.y - 28, 6, INK.bone, 1, 2); }
        dark.update(f, c, w / k); if (dark.mesh.visible) edgeThrough(top, f);
        under.flush(); over.flush(); top.flush(); paint(scene);

        pen.clearRect(0, 0, w, h); juice?.screen(pen, left, top2, k, w, h); arrow(pen, f, left, top2, k, w, h); words(pen, f, (x - left) * k, (y - top2) * k, w, h);
      },
      dispose() { for (const o of [world, places, ship, foes, bosses, dark, under, over, top]) o.dispose(); bubble.geometry.dispose(); bubble.material.dispose(); },
    };
  }

  /** The porch: Theo on his roof at the edge of a dead harbour, looking at the last light there is. Also behind every menu. */
  function porchShow(look) {
    const scene = new T.Scene(), pts = []; for (let x = 0; x <= 1600; x += 20) pts.push({ x, y: 576 + Math.max(0, x - 940) * 0.9 + Math.max(0, 560 - x) * 0.12 + Math.sin(x * 0.02) * 4 * Number(x < 700 || x > 930) });
    const f = { spec: { act: look.act, seed: 4242, kind: 'porch' }, ground: pts, width: 1600, pads: [{ x: 830, y: 576, half: 70, kind: 'porch' }], things: [], ship: { landed: null }, gateOpen: false };
    const world = buildWorld(f, kit, q), ship = createShip(kit, { crew: false }), own = [], ride = new T.Group(); scene.add(sky, world.group, ride);
    const b = new Build(); b.box(9, 0.5, 5.4, { at: [0, -0.24, 0], color: INK.iron }).box(9.3, 0.18, 5.6, { color: INK.brass, bevel: 0.3 }); for (let i = 0; i < 7; i++) b.coin(0.2, 0.12, { at: [(i - 3) * 1.25, -0.03, 2.84], color: INK.ember, glow: 1, sides: 10 });
    b.cyl(0.1, 0.16, 4.4, { at: [-3.9, 2.2, -1], color: INK.iron, sides: 8 }).box(0.8, 0.14, 0.8, { at: [-3.9, 4.45, -1], color: INK.brass }).box(0.52, 0.72, 0.52, { at: [-3.9, 4.86, -1], color: '#FFE2A8', glow: 0.9 }).cyl(0.1, 0.62, 0.4, { at: [-3.9, 5.42, -1], color: INK.brass, sides: 4, turn: [0, 0.78, 0] }).box(1.5, 1, 1.2, { at: [3.5, 0.55, -0.9], color: '#8A5A2E' }).box(1, 0.7, 0.9, { at: [3.3, 1.4, -1], turn: [0, 0.3, 0], color: '#2E6F86' }).cyl(0.2, 0.17, 0.3, { at: [2.4, 0.24, 1.5], color: INK.bone, sides: 10 });
    const dock = model(b, kit.ink, kit.line, own); dock.position.set(83, -57.6, 0); scene.add(dock);
    const theo = ship.captain(), pen = new GlPen(3000); pen.z = -3; scene.add(pen.mesh); ride.add(ship.root); ship.root.add(theo); let was = 0, blink = 3, key = '';
    return {
      porch: true, act: look.act, scene, world,
      draw(next, time) {
        const now = performance.now() / 1000, dt = Math.min(0.05, was ? now - was : 0.016); was = now; shared.time.value = time;
        const k = next.frame + next.mode; if (k !== key) { key = k; ship.dress({ gear: { frame: next.frame, friends: [] }, cards: next.cards, ship: { aboard: [] } }); ship.root.add(theo); }
        ship.pose({ x: 0, y: 0, angle: 0, vx: 0, vy: 0, aim: null, thrust: false, boil: false, landed: true, t: time, dt, flash: 0, still: true, flicker: false, back: 0 });
        ride.position.set(83, -55.4, 0); ride.rotation.y = -0.34; const sit = ship.spot().sit, { tail, skull, look: eyes } = theo.userData; theo.position.set(ship.spot().sitX, sit - 0.05, 0.12); theo.rotation.y = 0.1; theo.scale.setScalar(1.12);
        tail.rotation.set(0, Math.sin(time * 1.1) * 0.25, Math.sin(time * 0.9) * 0.16); blink -= dt; if (blink < -0.13) blink = 2.5 + Math.random() * 4; eyes.scale.y = blink < 0 ? 0.08 : 1;
        skull.rotation.set(-0.08 + Math.sin(time * 0.4) * 0.05, 0.25 + Math.sin(time * 0.23) * 0.45, Math.sin(time * 0.31) * 0.06);
        const tall = w < h * 1.05, menu = next.mode !== 'porch', away = tall ? 50 : menu ? 52 : 34, sway = still() ? 0 : Math.sin(time * 0.17) * 0.5;
        cam.position.set(83 + (tall ? 0 : menu ? -9 : -6.4) + sway, -52 + (tall ? (menu ? -6.2 : -9) : menu ? 2 : 0.1), away); cam.rotation.set(0, 0, 0); sky.material.uniforms.drift.value.set(time * 0.002, 0);
        light(83 - 3.9, -52.4, 2.4, 0.75 + Math.sin(time * 9) * 0.02); shared.boom.value.setRGB(0, 0, 0); split = 0; pen.clear(); pen.soft(791, 526, 70, '#FFB347', 0.3, 1); pen.flush(); paint(scene);
      },
      dispose() { world.dispose(); ship.dispose(); pen.dispose(); for (const o of own) o.dispose(); },
    };
  }

  return {
    get lost() { return lost; }, get level() { return level; },
    resize,
    /** @param {string} next */
    aim(next) { if (next === level) return; level = next; q = QUALITY[level]; slow = 0; const a = w, b = h; w = 0; if (a) resize(a, b); },
    flight(f, prev, alpha, juice, pen) { if (!w || lost) return; if (show?.f !== f) { clear(); show = flightShow(f); } heaven(f.spec.act, f.spec.hour); show.draw(prev, alpha, juice, pen); },
    /** What is behind a menu. `look`: act, frame, cards, mode, hour. */
    menu(look, time) { if (!w || lost) return; if (!show?.porch || show.act !== look.act) { clear(); show = porchShow(look); } heaven(look.act, look.hour); show.draw(look, time); },
    /** Call once a frame with its real length. Steps down when it has been slow for two seconds, and never back up. */
    pace(dt) { slow = Math.max(0, slow + (dt > 0.021 ? dt : -dt * 2)); if (slow < 2.2 || level === 'low') return; slow = 0; level = LEVELS[LEVELS.indexOf(level) + 1]; q = QUALITY[level]; const a = w, b = h; w = 0; resize(a, b); },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, level, geometries: renderer.info.memory.geometries }),
    dispose() { clear(); out?.dispose(); sky.geometry.dispose(); sky.material.dispose(); for (const m of Object.values(kit)) m.dispose(); canvas.removeEventListener('webglcontextlost', hurt); canvas.removeEventListener('webglcontextrestored', back); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
