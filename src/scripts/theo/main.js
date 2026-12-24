/** Theo's room: puts the light, the furniture, the cat and your hand together. */
import * as T from './three.js';
import { lightAt, moonPhase, townHour, townTime } from './light.js';
import { FLOOR, buildRoom, softRamp } from './room.js';
import { makeTheo } from './theo-rig.js';
import { makeMind } from './theo-mind.js';
import { boxModel, jarModel, makeBox, makeMug, makeString, makeTreats, makeYarn, wandModel } from './toys.js';
import { makeNook } from './nook.js';
import { makeTrinkets } from './trinkets.js';
import { makeMusic } from './music.js';
import { makeSound } from './sound.js';
import { makePost } from './post.js';
import { think } from './words.js';
import { makeBrain } from './brain.js';
import { SIZE } from './brain-file.js';
import { makeInside } from './inside.js';
import { makeTaste } from './taste.js';
import { around, parse } from './theo-plan.js';
import { clamp, ease, lerp, rnd, pick } from './util.js';

const $ = (id) => document.getElementById(id), V = (...a) => new T.Vector3(...a);
const phone = matchMedia('(pointer: coarse)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('room'), stage = $('stage');
let gl;
try { gl = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' }); } catch { $('sorry').hidden = false; throw new Error('no WebGL'); }
gl.shadowMap.enabled = true; gl.toneMapping = T.NoToneMapping;

const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 120), ramp = softRamp(), sound = makeSound();
scene.background = new T.Color(0x0b1230);
const room = buildRoom(ramp, new Date()); scene.add(room.group, cam);
const cat = makeTheo({ ramp, detail: phone ? 0.8 : 1, shells: phone ? 12 : 18 }); room.group.add(cat.root);
const mug = makeMug(room, sound), box = makeBox(room, sound), string = makeString(room, sound), yarn = makeYarn(room, sound), treats = makeTreats(room, sound), nook = makeNook(room), shelf = makeTrinkets(room, sound), music = makeMusic(sound), post = makePost(gl);
const shade = room.contact(0, 0, 1.1, 1.5, 0.5, 0.052);
const fill = new T.PointLight(0xfff0dc, 0, 3.4, 1.2); fill.position.set(0.7, 0.8, -0.6); cam.add(fill);
const env = { music, beam: null, night: 0, bird: null, pointer: null, close: 0, focus: 0, still, purr: 0, grabbed: 0, idle: 0, rustle: room.rustle, glow: V().copy(room.glow.position).add(V(0, 0.15, 0)), lamp: () => pullLamp(), hop: () => { hop = 1; sound.play('squeak'); } };

// ---- his thoughts, on a slip of paper by his head
const slip = $('say'); let slipT = 0;
const say = (line, dream) => { slip.textContent = line; slip.classList.toggle('dream', !!dream); slip.classList.add('on'); slipT = 2.4 + line.length * 0.05; };
const taste = makeTaste(), inside = makeInside({ taste }), brain = makeBrain({ dull: taste.dull, tell: inside.tell }), hours = () => { const h = townTime(shown()).hour; return h < 5 || h > 20 ? 'night' : h < 11 ? 'morning' : h < 14 ? 'midday' : h < 17 ? 'afternoon' : 'evening'; };
const can = () => around({ box: box.here && box.landed, bird: !!env.bird, glowLow: room.glow.position.y < 1.2 });
const now_ = () => ({ time: hours(), mood: mind.mood }), met = {}, THING = { mugAgain: 'mug', box: 'box', bird: 'bird', glow: 'glow' };
/** What he thinks, in his own words if he has a brain and it is quick enough, or else in mine. */
async function speak(kind, line) {
  if (line) { say(line); inside.tell('said', { text: line, own: true }); return; }
  const thing = THING[kind]; if (thing && !brain.names[thing] && (met[thing] = (met[thing] ?? 0) + 1) > (thing === 'mug' ? 0 : 1)) { const named = await brain.name(thing); if (named) { say(named); return; } }
  const own = await brain.think(kind, now_()), words = own ?? think(kind); if (words && (kind !== 'dream' || mind.asleep)) { say(words, kind === 'dream'); inside.tell('said', { text: words, own: !!own }); }
}
const mind = makeMind({ cat, mug, box, string, yarn, treats, shelf, sound, cam, env, speak, brain: { remember: brain.remember, prepare: (k) => brain.prepare(k, now_()), ponder: () => { brain.ponder(now_(), can()); }, takeWish: () => (brain.state === 'on' && Math.random() < 0.1 && taste.encore(can())) || brain.takeWish() }, show: (plan) => write(plan, true), tell: inside.tell });

// ---- time of day
let shift = 0, shiftTo = 0, L = null, lit = -1, lampSet = null, lamp = 0;
const real = () => new Date(), shown = () => new Date(Date.now() + shift);
function beamSpot() {
  if (L.day < 0.35 || L.moon) return null;
  const tries = []; const [dx, dy, dz] = L.dir, b = room.windows.back, l = room.windows.left;
  for (let y = 1.4; y < 3.6; y += 0.2) { const s = y / dy; if (dz < -0.08) tries.push([(b.x0 + b.x1) / 2 - dx * s, -2.7 - dz * s]); if (dx < -0.08) tries.push([-3.9 - dx * s, (l.z0 + l.z1) / 2 - dz * s]); }
  const ok = tries.filter(([x, z]) => x > FLOOR.x[0] + 0.3 && x < 1.7 && z > -0.5 && z < 2.4); if (!ok.length) return null;
  ok.sort((p, q) => Math.hypot(p[0], p[1] - 1.1) - Math.hypot(q[0], q[1] - 1.1)); return { x: ok[0][0], z: ok[0][1] };
}
function relight() {
  const d = shown(); L = lightAt(d); L.phase = moonPhase(d);
  const auto = L.lamp; L.lamp = lamp; if (lampSet !== null && lampSet > auto) L.lamp = lamp;
  env.beam = beamSpot(); env.night = L.night; room.relight(L, env.beam);
  cat.light = clamp(Math.max(L.day, lamp * 0.62), 0.22); cat.dark = clamp(1 - Math.max(L.day, lamp * 0.9)); cat.skin.uRim.value.setRGB(...L.rim).lerp(new T.Color(1, 0.62, 0.32), lamp * 0.45); cat.skin.uRimAmt.value = lerp(0.62, 0.7, L.night); cat.skin.uSun.value.set(...L.dir); if (lamp > 0.5) cat.skin.uSun.value.lerp(V(0.75, 0.5, -0.45), 0.6).normalize();
  post.last.uniforms.night.value = L.night;
}
const clockText = (d) => d.toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
const HOURS = [7.9, 10, 13, 17.1, 18.1, 21.5]; let peek = -1;
function turnClock() {
  sound.play('click'); const now = real(); const t = townTime(now), h = t.hour + t.minute / 60;
  if (peek < 0) peek = HOURS.findIndex((x) => x > h + 0.7), peek = peek < 0 ? 0 : peek, turnClock.first = peek;
  else { peek = (peek + 1) % HOURS.length; if (peek === turnClock.first) peek = -1; }
  if (peek < 0) { shiftTo = 0; note(`${clockText(now)}. That’s really now.`); } else { shiftTo = townHour(now, HOURS[peek]) - now; if (shiftTo < shift - 3600000) shift = shiftTo - 1; note(`Pretend it’s ${clockText(new Date(now.valueOf() + shiftTo))}`); }
}
const tip = $('note'); let tipT = 0; const note = (s) => { tip.textContent = s; tip.classList.add('on'); tipT = 3; };

// ---- the camera
let W = 1, H = 1, aspect = 1, scale = 1; const look = V(0, 1.3, 0), eye = V(0.35, 2.2, 8.6), drift = { x: 0, y: 0 };
let zoomed = 0, quality = 1;
function size() {
  W = stage.clientWidth || 1; H = stage.clientHeight || 1; aspect = W / H; const pr = Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.75) * quality;
  gl.setPixelRatio(pr); gl.setSize(W, H, false); post.size(Math.round(W * pr), Math.round(H * pr)); room.dustU.px.value = pr;
  cam.aspect = aspect; cam.fov = aspect > 1.45 ? 30 : aspect > 1 ? lerp(35, 30, (aspect - 1) / 0.45) : lerp(41, 35, clamp((aspect - 0.45) / 0.55)); cam.updateProjectionMatrix(); dock();
}
function camera(dt, snap) {
  const follow = lerp(0.95, 0.16, clamp((aspect - 0.5) / 1.1)), k = snap ? 1 : ease(1.5, dt), near = env.close ? 1 : 0;
  zoomed += ((cat.pos.z > 3.5 ? 0 : 1) * clamp(Math.max(mind.engaged * 0.55, env.purr, env.focus) - (string.on ? 0.3 : 0)) - zoomed) * (snap ? 1 : ease(0.7, dt));
  const z = 8.3 - zoomed * 2.5 * (aspect > 1 ? 1 : 0.6), cx = clamp(cat.pos.x, -2.6, 2.1) * lerp(follow, Math.min(1, follow + 0.84), zoomed);
  eye.lerp(V(0.35 * (aspect > 1 ? 1 : 0.2) + cx * 0.75 + drift.x * 0.22, lerp(2.2, 1.75 + cat.pos.y * 0.4, zoomed) + drift.y * 0.12, z), k);
  const tx = lerp(cx, cat.head.x, near * 0.85), ty = lerp(lerp(1.3, 0.42 + cat.head.y * 0.55, zoomed * 0.9) + (aspect < 1 ? 0.05 : 0), cat.head.y, near * 0.8); look.lerp(V(tx, ty, near ? 1.5 : 0), snap ? 1 : ease(near ? 2.6 : 1.5, dt));
  cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld();
}

// ---- the string and the box, leaning on the edge of the screen
const edge = new T.Group(); cam.add(edge);
const wandProp = new T.Group(), boxProp = new T.Group(), jarProp = new T.Group(); edge.add(wandProp, boxProp, jarProp);
{ const w = wandModel(room, wandProp); w.group.position.set(-0.28, 0.62, 0); const stick = room.cyl(0.018, 0.03, 1.25, room.M.oak, 0.1, 0.1, 0, { to: wandProp }); stick.rotation.z = 0.35; const c = new T.CatmullRomCurve3([V(-0.11, 0.68, 0), V(-0.24, 0.8, 0.02), V(-0.28, 0.63, 0)]); room.add(new T.TubeGeometry(c, 14, 0.006, 5), room.M.white, 0, 0, 0, { to: wandProp }); boxModel(room, { w: 0.62, d: 0.5, h: 0.4, says: 'BOX' }, boxProp); jarModel(room, jarProp); edge.traverse((o) => { if (o.isMesh) o.material = [].concat(o.material).map((m) => { const c = m.clone(); c.emissive.copy(m.color).multiplyScalar(0.3); c.emissiveMap = m.map; return c; }); if (o.material?.length === 1) o.material = o.material[0]; o.castShadow = o.receiveShadow = false; o.renderOrder = 20; }); }
const wandB = $('string'), boxB = $('box'), jarB = $('treat'), spots = {};
function dock() {
  const d = 3, hh = Math.tan((cam.fov * Math.PI) / 360) * d, hw = hh * aspect, s = Math.min(hw * 0.62, hh) * (aspect < 1 ? 0.62 : 0.5);
  for (const [n, g, b, x] of [['wand', wandProp, wandB, -1], ['box', boxProp, boxB, 1], ['jar', jarProp, jarB, 0]]) { const px = x ? x * (hw - s * (aspect < 1 ? 0.7 : 0.62)) : aspect < 1 ? 0 : -hw + s * 1.62, py = -hh + s * (x ? 0.16 : 0.12); g.position.set(px, py, -d); g.scale.setScalar(s * (x ? 0.92 : 0.8)); spots[n] = { y: py, g }; const w = (s / hw) * W * 0.52, sx = clamp(((px / hw) * 0.5 + 0.5) * W, 66, W - 66); b.style.width = `${Math.max(88, w)}px`; b.style.height = `${Math.max(88, w * 0.95)}px`; b.style.left = `${sx}px`; }
  boxProp.rotation.set(0.32, -0.42, 0);
}
const hover = { wand: 0, box: 0, jar: 0 };
function toggleString() { hear(); if (string.on) { string.drop(); } else { string.target.set(cat.pos.x + 0.8, 0.5, clamp(cat.pos.z + 0.7, 0.8, 2.6)); string.pick(string.target); sound.play('jingle'); } used('string'); }
function giveBox() { hear(); sound.play('scuff'); if (box.here) { mind.noBox(); box.take(); } else { let x = cat.pos.y > 0.3 ? rnd(-0.6, 0.9) : cat.pos.x + (cat.pos.x > 0.3 ? -1.35 : 1.35); if (cat.pos.z > 4) x = 0; box.give(clamp(x, -1.4, 1.7), clamp(cat.pos.y > 0.3 ? 1.1 : cat.pos.z, 0.5, 1.8)); mind.newBox(); } used('box'); }
function used(n) { document.body.classList.toggle('stringing', string.on); (n === 'string' ? wandB : boxB).classList.add('known'); wandB.setAttribute('aria-pressed', string.on); wandB.querySelector('span').textContent = string.on ? 'put it back' : 'string'; boxB.querySelector('span').textContent = box.here ? 'take it back' : box.spec ? 'another box' : 'box'; }
/** One biscuit, thrown more or less at him. */
function giveTreat() {
  hear(); const from = jarProp.getWorldPosition(V()).add(V(0, 0.4, 0)), a = rnd(-1.2, 1.2) + Math.atan2(cam.position.x - cat.pos.x, 3), high = cat.pos.y > 0.3, d = rnd(0.7, 1.4);
  if (!treats.toss(from, clamp((high ? 0.3 : cat.pos.x) + Math.sin(a) * d, -1.9, 2.6), clamp((high ? 0.6 : Math.min(cat.pos.z, 3)) + Math.cos(a) * d, 0.2, 2.9))) { note('That’s plenty for now.'); return; } jarB.classList.add('known'); mind.treat();
}
jarB.addEventListener('click', giveTreat);
wandB.addEventListener('click', toggleString); boxB.addEventListener('click', giveBox);
for (const [b, n] of [[wandB, 'wand'], [boxB, 'box'], [jarB, 'jar']]) { b.addEventListener('pointerenter', () => { hover[n] = 1; }); b.addEventListener('pointerleave', () => { hover[n] = 0; }); }
const soundB = $('sound'); let quiet = false; try { quiet = localStorage.getItem('theo-quiet') === '1'; } catch { /* private window */ }
// Records: on from the first touch, unless you have turned them off before.
const musicB = $('music'); let wantMusic = true; try { wantMusic = localStorage.getItem('theo-music') !== '0'; } catch { /* private window */ }
/** Browsers only allow sound after a touch, so every touch asks. */
function hear() { sound.start(); if (wantMusic && !music.on && sound.ac) music.start(); }
const showMusic = () => { musicB.setAttribute('aria-pressed', wantMusic); musicB.querySelector('span').textContent = wantMusic ? 'music on' : 'music off'; }; showMusic();
function setMusic(v) { wantMusic = v; sound.start(); if (v) { music.start(); sound.play('needle'); note(`Now playing: ${music.name}`); } else { music.stop(); sound.play('needle', 0.6); } showMusic(); try { localStorage.setItem('theo-music', v ? '1' : '0'); } catch { /* fine */ } }
function touchPlayer() { if (!wantMusic) return setMusic(true); sound.play('needle'); const name = music.flip(); nook.show(music.side); note(`Now playing: ${name}`); }
musicB.addEventListener('click', () => setMusic(!wantMusic));
const showSound = () => { sound.muted = quiet; soundB.setAttribute('aria-pressed', !quiet); soundB.querySelector('span').textContent = quiet ? 'sound off' : 'sound on'; }; showSound();
soundB.addEventListener('click', () => { quiet = !quiet; hear(); showSound(); try { localStorage.setItem('theo-quiet', quiet ? '1' : '0'); } catch { /* fine */ } });

// ---- your hand
const ray = new T.Raycaster(), ndc = new T.Vector2(), P = { x: 0, y: 0, down: false, seen: false, grab: null, world: V(), throw: V(), moved: 0 }, hitP = V(), a1 = V(), a2 = V();
const things = [['player', nook.crate], ['lava', nook.lava], ['mug', mug.group], ['clock', room.clock], ['glow', room.glow], ['lamp', room.group.children.find((o) => o.type === 'Group' && Math.abs(o.position.x - 3.72) < 0.01)]];
const aim = (e) => { ndc.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2); ray.setFromCamera(ndc, cam); };
/** Where the hand meets the fur, and which part of him that is. */
function onCat() {
  let best = null; for (const [c, r, zone] of [[cat.head, 0.37, 'head'], [cat.chest, 0.31, 'back'], [cat.hips, 0.33, 'hips']]) { const o = a1.copy(ray.ray.origin).sub(c), b = o.dot(ray.ray.direction), q = o.lengthSq() - r * r, d = b * b - q; if (d < 0) continue; const s = -b - Math.sqrt(d); if (s > 0 && (!best || s < best.s)) best = { s, zone }; }
  if (best) best.p = ray.ray.at(best.s, hitP).clone(); return best;
}
const near = (obj) => obj ? ray.intersectObject(obj, true).find((h) => h.object.visible) : null;
function onFloor(y = 0) { const s = (y - ray.ray.origin.y) / ray.ray.direction.y; return s > 0 ? ray.ray.at(s, V()) : null; }
function under() {
  if (shelf.onHeld(ray.ray, cam)) return { n: 'held' };
  const c = onCat(), b = box.here ? near(box.group) : null; if (b && (!c || b.distance < c.s)) return { n: 'box', p: b.point };
  const y = a1.copy(yarn.pos).distanceTo(ray.ray.origin); if (!yarn.carried && ray.ray.distanceSqToPoint(yarn.pos) < 0.032 && (!c || y < c.s)) return { n: 'yarn' };
  const f = shelf.hit(ray.ray); if (f && (!c || f.d < c.s)) return f; if (c) return { n: 'cat', c };
  for (const [n, o] of things) if (near(o)) return { n }; return null;
}
/** The feathers hang on a sheet of air in front of him, and slide along the floor below it. */
function aimString() { const z = clamp(cat.pos.z + 0.35, 0.6, 2.4), s = (z - ray.ray.origin.z) / ray.ray.direction.z, p = ray.ray.at(s, V()); if (p.y < 0.1) { const f = onFloor(0.08); if (f) p.copy(f); } string.target.set(clamp(p.x, -3, 3.4), clamp(p.y, 0.08, 2.6), clamp(p.z, -0.6, 3.6)); }
let lastPt = null, lastMove = 0;
function move(e) {
  P.seen = true; env.idle = 0; const dx = e.clientX - P.x, dy = e.clientY - P.y; P.x = e.clientX; P.y = e.clientY; P.moved += Math.hypot(dx, dy); aim(e); drift.tx = ndc.x; drift.ty = ndc.y;
  env.pointer = ray.ray.at(6, P.world); if (string.on) { aimString(); canvas.style.cursor = 'none'; return; }
  if (P.grab === 'box') { const f = onFloor(0.2); if (f && box.here) { const gap = Math.max(8, performance.now() - lastMove) / 1000, nx = clamp(f.x - P.off.x, -1.95, 2.35), nz = clamp(f.z - P.off.z, -0.85, 2.7); box.vel.lerp(a1.set((nx - box.pos.x) / gap, 0, (nz - box.pos.z) / gap).clampLength(0, 6), 0.4); box.pos.x = nx; box.pos.z = nz; box.held = true; if (Math.hypot(dx, dy) > 5) sound.play('scuff', 1, 0.16); } lastMove = performance.now(); return; }
  if (P.grab === 'held') { shelf.turn(dx * 0.011, dy * 0.006); return; }
  if (P.grab === 'yarn') { const f = onFloor(0.2); if (f) { const gap = Math.max(8, performance.now() - lastMove) / 1000, nx = clamp(f.x, -2.1, 3), nz = clamp(f.z, -1.3, 3.6); P.throw.lerp(a1.set((nx - yarn.pos.x) / gap, 0, (nz - yarn.pos.z) / gap).clampLength(0, 7), 0.45); yarn.pos.x = nx; yarn.pos.z = nz; yarn.held = true; } lastMove = performance.now(); return; }
  const u = P.grab === 'cat' ? { n: 'cat', c: onCat() } : under(); canvas.style.cursor = u?.n === 'cat' ? HAND : ['box', 'yarn', 'held'].includes(u?.n) ? 'grab' : u ? 'pointer' : 'default';
  if (u?.n === 'cat' && u.c && (P.down || e.pointerType === 'mouse')) { const p = u.c.p; if (lastPt) { a2.copy(p).sub(lastPt); const len = a2.length(); if (len > 0.004 && len < 0.8) mind.pet(p, a2.normalize(), u.c.zone, clamp((Math.hypot(dx, dy) / H) * (P.down ? 3.4 : 2.2), 0, 0.2)); } lastPt = p; } else lastPt = null;
}
const HAND = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><path d="M13 39c-3-4-6-9-8-14-1-3 3-5 5-2l3 5V9c0-4 5-4 5.500 0l.8 11L20 5.500c.2-4 5.500-4 5.700 0L26 20l2-12c.7-3.500 5.500-3 5.200.8L32 22l2.600-7c1.300-3 5.400-1.600 4.700 1.600C37.500 25 37 33 32 39z" fill="#ffe9cf" stroke="#4a3040" stroke-width="2.400" stroke-linejoin="round"/></svg>')}") 20 18, grab`;
canvas.addEventListener('pointermove', move);
canvas.addEventListener('pointerdown', (e) => {
  hear(); try { canvas.setPointerCapture(e.pointerId); } catch { /* gone already */ } P.down = true; P.moved = 0; P.x = e.clientX; P.y = e.clientY; aim(e); lastPt = null; if (string.on) { aimString(); return; }
  const u = under(); P.grab = u?.n ?? null; P.fig = u?.f; if (u?.n === 'cat') { lastPt = u.c.p; mind.pet(u.c.p, V(0, -1, 0), u.c.zone, 0.12); mind.poke(); }
  if (u?.n === 'yarn') { P.throw.set(0, 0, 0); canvas.style.cursor = 'grabbing'; lastMove = performance.now(); }
  if (u?.n === 'box') { const f = onFloor(0.2); P.off = f ? V(f.x - box.pos.x, 0, f.z - box.pos.z) : V(); canvas.style.cursor = 'grabbing'; lastMove = performance.now(); }
});
function pullLamp() { sound.play('click'); const on = lamp > 0.4; lampSet = on ? 0 : 1; return on; }
function up() {
  if (P.grab === 'box') { box.held = false; if (P.moved < 8) { box.bump(1); sound.play('card', 0.6); } }
  if (P.grab === 'yarn') { const tap = P.moved < 8, a = rnd(Math.PI * 2); yarn.held = false; if (performance.now() - lastMove > 120) P.throw.multiplyScalar(0.2); if (tap) yarn.push(Math.sin(a) * 2.4, Math.cos(a) * 1.8, 1.4); else yarn.push(P.throw.x * 0.7, P.throw.z * 0.7, clamp(P.throw.length() * 0.25, 0.2, 1.8)); mind.yarn(); }
  // Tap a figure to pick it up, and anywhere else to put it back.
  if (P.moved < 10) { if (P.grab === 'figure') lookAt(P.fig); else if (P.grab === 'blind') unbox(); else if (P.grab === 'held') shelf.turn(0.9, 0); else if (shelf.held) putBack(); if (P.grab === 'player') touchPlayer(); if (P.grab === 'lava') { nook.toggleLava(); sound.play('click'); } if (P.grab === 'mug' && mug.state === 'floor') { mug.home(); mind.mugBack(); if (brain.names.mug) note(`This is ${brain.names.mug}.`); } else if (P.grab === 'mug') sound.play('clink', 0.6); if (P.grab === 'clock') turnClock(); if (P.grab === 'lamp') { if (pullLamp()) mind.lampOff(); } if (P.grab === 'glow') { hop = 1; sound.play('squeak'); if (Math.random() < 0.6) speak('glow'); } }
  P.down = false; P.grab = null; if (string.on && phone) string.target.y = Math.min(string.target.y, 0.1);
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { lastPt = null; drift.tx = drift.ty = 0; env.pointer = null; });
// ---- something from the shelf, in your hand
const tag = $('tag'), nextB = $('next-one'), backB = $('put-back');
function label(f, left) { $('tag-name').textContent = f.name; $('tag-note').textContent = f.note; tag.classList.add('on'); nextB.hidden = left === 0; nextB.textContent = left === undefined ? 'next one' : `open another (${left} left)`; tag.dataset.boxes = left === undefined ? '' : '1'; }
function lookAt(f) { hear(); shelf.take(f); label(f); mind.peek(); }
function putBack() { shelf.back(); tag.classList.remove('on'); }
function unbox() { hear(); if (!shelf.open()) return; tag.classList.remove('on'); mind.peek(); }
shelf.onOpen = (f, left) => { label(f, left); if (Math.random() < 0.75 || f.secret) speak(f.secret ? 'gold' : 'unbox'); };
backB.addEventListener('click', putBack); nextB.addEventListener('click', () => { if (tag.dataset.boxes) unbox(); else lookAt(shelf.next()); });
// The same for anybody without a pointer.
$('look').addEventListener('click', () => { lookAt(shelf.next()); nextB.focus(); }); $('open').addEventListener('click', () => { if (shelf.left) unbox(); else note('Every box is open.'); });
let hop = 0, petKey = 0;
$('pet').addEventListener('click', () => { hear(); petKey = 3; });
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (shelf.held) putBack(); else if (string.on) toggleString(); });
new ResizeObserver(size).observe(stage);
// ---- his brain: a download, so it is offered once and remembered
const brainB = $('brain'), brainS = brainB.querySelector('span'); let wise = false; try { wise = localStorage.getItem('theo-brain') === '1'; } catch { /* private window */ }
const showBrain = (s) => { brainS.textContent = s ?? (brain.state === 'on' ? 'brain on' : `give him a tiny brain (${SIZE})`); brainB.setAttribute('aria-pressed', brain.state === 'on'); };
async function wakeBrain() {
  showBrain('looking for it…'); const ok = await brain.wake((k) => showBrain(k < 1 ? `growing a brain… ${Math.round(k * 100)}%` : 'waking up…')); showBrain(ok ? null : 'no brain today. try again?');
  ideaB.hidden = !ok; inside.offer(ok); if (ok) { say('oh. I have thoughts now.'); for (const k of ['pet', 'mugAfter']) brain.prepare(k, now_()); }
  try { localStorage.setItem('theo-brain', ok ? '1' : '0'); } catch { /* fine */ }
}
brainB.addEventListener('click', () => { if (brain.state === 'waking') return; if (brain.state === 'on') { brain.sleep(); ideaB.hidden = true; inside.offer(false); showBrain(); try { localStorage.setItem('theo-brain', '0'); } catch { /* fine */ } } else wakeBrain(); });
// Ask him for an idea, and his plan turns up on a scrap of paper, crossed off as he goes.
// Either way he wants to know what you thought of it.
const ideaB = $('idea'), scrap = $('scrap'), planL = $('plan'), rateB = [$('yes'), $('no')]; let planT = 0, shownPlan = null;
function write(plan, quiet) {
  if (quiet && plan.rated) return; shownPlan = plan; scrap.classList.toggle('quiet', !!quiet); $('rate').hidden = !plan.idea; for (const b of rateB) { b.disabled = false; b.classList.remove('picked'); }
  planL.replaceChildren(...plan.beats.map((b) => { const li = document.createElement('li'); li.textContent = b.text.replaceAll(' + ', ', '); return li; })); scrap.classList.add('on'); planT = 60;
  plan.on = (i) => { inside.beat(plan.beats[i]?.text); [...planL.children].forEach((li, k) => { li.className = k < i ? 'done' : k === i ? 'now' : ''; }); };
}
async function rate(yes) {
  const plan = shownPlan; if (!plan || plan.rated) return; plan.rated = true; hear(); for (const b of rateB) b.disabled = true; $(yes ? 'yes' : 'no').classList.add('picked');
  say(pick(yes ? ['I know.', 'finally, someone with taste.', 'I’ll remember you said that.', 'there’s more where that came from.'] : ['wow. okay.', 'you’ll come around.', 'fine. never again.', 'art is hard.']));
  if (!await taste.rate(plan, yes)) note('That answer didn’t save.');
}
rateB.forEach((b, i) => b.addEventListener('click', () => rate(!i)));
async function haveIdea() {
  hear(); if (ideaB.disabled) return; ideaB.disabled = true; ideaB.firstChild.textContent = 'hmm…';
  const plan = await brain.scheme(now_(), can(), true); ideaB.disabled = false; ideaB.firstChild.textContent = 'any ideas?';
  if (!plan) { say('no. nothing. it’s empty in here.'); return; } write(plan); if (!mind.invent(plan)) { scrap.classList.remove('on'); say('hold on. I’m busy.'); }
}
ideaB.addEventListener('click', haveIdea);
showBrain(); if (wise && !window.__byHand) wakeBrain();
let gone = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { gone = performance.now(); sound.hush(true); } else { sound.hush(false); last = performance.now(); if (gone && performance.now() - gone > 40000 && !string.on && !mind.inBox) mind.do('back'); } });

// ---- a red bird, some of the time
const bird = { next: 32, stay: 0, k: 0 }, perch = V();
function birds(dt, t) {
  bird.next -= dt; if (bird.next < 0 && !bird.stay) { if (L.day > 0.4) { bird.stay = rnd(14, 22); bird.from = V(rnd(-1, 1) * 3 + 2, 4.4, -6); sound.play('tweet'); } else bird.next = 20; }
  perch.set(room.branch.position.x - 0.55, room.branch.position.y + 0.42 + Math.sin(t * 0.7) * 0.02, room.branch.position.z + 0.02);
  if (bird.stay) { bird.stay -= dt; const leaving = bird.stay < 0.9; bird.k = clamp(bird.k + (leaving ? -dt : dt) / 0.9); room.bird.visible = true; room.bird.position.lerpVectors(bird.from, perch, 1 - (1 - bird.k) ** 2); room.bird.position.y += Math.abs(Math.sin(t * 3)) ** 12 * 0.06; room.bird.rotation.y = 0.5 + Math.round(Math.sin(t * 0.9) * 1.4) * 0.6; if (Math.random() < dt * 0.25) sound.play('tweet', 1, 2); if (bird.stay <= 0) { bird.stay = 0; bird.next = rnd(55, 110); room.bird.visible = false; bird.k = 0; } env.bird = bird.stay > 1 && bird.k > 0.8 ? perch : null; } else env.bird = null;
}

// ---- every frame
let t = 0, last = performance.now(), slow = 0, frames = 0, skip = false;
const head = V();
function tick(dt) {
  t += dt; env.idle += dt;
  shift += (shiftTo - shift) * ease(1.6, dt); if (Math.abs(shift - shiftTo) < 20000) shift = shiftTo;
  const want = lampSet ?? (L ? lightAt(shown()).lamp : 0), was = lamp; lamp += (want - lamp) * ease(9, dt); lit -= dt; if (lit < 0 || shift !== shiftTo || Math.abs(lamp - was) > 0.002) { lit = 1; relight(); }
  if (petKey > 0) { petKey -= dt; const s = Math.sin(t * 5), p = V(cat.head.x + s * 0.15, cat.head.y + 0.3, cat.head.z + 0.1); mind.pet(p, V(Math.cos(t * 5), 0, 0), 'head', dt * 0.9); }
  birds(dt, t); mug.update(dt, t, cam.position); if (mug.state === 'floor' && mug.away > 75) mug.home();
  string.update(dt, cam); { const x = yarn.pos.x - cat.pos.x, z = yarn.pos.z - cat.pos.z, e = Math.hypot(x, z) || 1; if (e < 0.42 && cat.pos.y < 0.3 && !yarn.held && !yarn.carried && mind.name !== 'yarn' && mind.name !== 'gift') yarn.push((x / e) * 0.5, (z / e) * 0.5, 0); } yarn.update(dt, box); treats.update(dt); mind.update(dt, t); box.update(dt, t); cat.update(dt); room.update(dt, t, shown());
  shade.position.set(cat.pos.x + Math.sin(cat.yaw) * -0.05, cat.pos.y > 0.3 && !mind.inBox && !mind.flying ? cat.pos.y + 0.004 : 0.052, cat.pos.z); shade.rotation.y = cat.yaw; shade.visible = !mind.inBox; shade.material.opacity = 0.5;
  hop = Math.max(0, hop - dt * 1.6); room.glow.children.forEach((o) => { o.userData.y ??= o.position.y; o.position.y = o.userData.y + Math.sin(hop * Math.PI) * 0.12; });
  if (!still) { drift.x += ((drift.tx ?? 0) - drift.x) * ease(2, dt); drift.y += ((drift.ty ?? 0) - drift.y) * ease(2, dt); }
  camera(dt); shelf.update(dt, t, cam, L.night); nook.update(dt, t, music.on && !sound.muted, L.night); fill.intensity += ((shelf.held || shelf.opening ? 2.6 : 0) - fill.intensity) * ease(5, dt);
  // Things on the edge of the screen: up a little when you reach for them, gone when in use.
  for (const [n, away] of [['wand', string.on], ['box', false], ['jar', false]]) { const s = spots[n], g = s.g; g.position.y += (s.y + (away ? -0.9 : hover[n] * 0.045) - g.position.y) * ease(9, dt); g.rotation.z = Math.sin(t * 1.3 + (n === 'box' ? 2 : n === 'jar' ? 4 : 0)) * 0.02 + hover[n] * Math.sin(t * 9) * 0.05; }
  slipT -= dt; if (slipT < 0) slip.classList.remove('on'); head.copy(cat.head); head.y += 0.62; head.project(cam); { const w = slip.offsetWidth / 2 + 10, x = clamp((head.x * 0.5 + 0.5) * W, w, W - w), y = clamp((0.5 - head.y * 0.5) * H, 54, shelf.held || shelf.opening ? H * 0.25 : H - 150); slip.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(-1.5deg)`; }
  // Once he is done there is time to answer, then the paper goes away.
  planT -= dt; if (mind.name !== 'plan') planT = Math.min(planT, shownPlan?.rated || !shownPlan?.idea ? 1.6 : 10); if (planT < 0) scrap.classList.remove('on');
  tipT -= dt; if (tipT < 0) tip.classList.remove('on');
  inside.now({ mood: mind.mood, time: hours(), doing: mind.name });
  sound.ambient(env.purr, L.night); if (!mind.inBox || !box.held) env.rode = env.rode && mind.inBox;
}
const draw = () => post.render(scene, cam);
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000;
  // Asleep and nobody near: half the frames, half the battery.
  if (mind.asleep && mind.engaged < 0.05 && !P.down && (skip = !skip)) return;
  last = now; tick(clamp(raw, 0.001, 0.05)); draw();
  // If this machine is struggling, draw fewer pixels.
  if (raw < 0.2 && !mind.asleep) { slow = lerp(slow, raw, 0.04); if (++frames > 90 && slow > 0.024 && quality > 0.55) { quality *= 0.84; frames = 0; slow = 0.016; size(); } }
}
let visits = 0; try { visits = +(localStorage.getItem('theo-visits') ?? 0); localStorage.setItem('theo-visits', visits + 1); } catch { /* private window */ } env.met = visits > 0;
size(); mind.do(still ? 'love' : 'hello'); eye.set(0.35 * (aspect > 1 ? 1 : 0.2), 2.2, 8.6); cam.position.copy(eye); cam.lookAt(look); L = lightAt(shown()); lamp = L.lamp; relight(); slow = 0.016;
tick(0.016); camera(0, true); tick(0.016); draw(); document.body.classList.add('ready');
if (window.__byHand) window.__room = { tick, draw, cat, mind, box, mug, string, env, cam, turnClock, under, P, get shiftTo() { return shiftTo; }, get lampSet() { return lampSet; }, setHour: (h) => { const n = real(); shift = shiftTo = townHour(n, h) - n; relight(); }, giveBox, giveTreat, toggleString, yarn, treats, shelf, nook, music, lookAt, unbox, putBack, touchPlayer, sound, bird, things, brain, speak, wakeBrain, haveIdea, can, act: (text, idea) => { const beats = parse(text, can()), plan = { idea, beats }; if (!beats) return false; write(plan); return mind.invent(plan); } };
else requestAnimationFrame(frame);
