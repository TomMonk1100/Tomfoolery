/**
 * What Theo does. Each thing is a little script (a generator): it yields a
 * number to wait that long, a function to wait until it is true, or nothing to
 * wait one frame. A more important script can cut in on a less important one,
 * except while he is in the air.
 */
import * as T from './three.js';
import { BLOCKS, FLOOR, PERCH } from './room.js';
import { CAT_R, collectObstacles, resolvePoint, steerDirection } from './nav.js';
import { makeHabits } from './habits.js';
import { DREAMS } from './dreams.js';
import { NEEDS } from './needs.js';
import { around, makeActor, parse } from './theo-plan.js';
import { POSES } from './theo-rig.js';
import { ATT_PRIORITY, makeAttention } from './attention.js';
import { selectIntention } from './intentions.js';
import { makeStoryManager } from './stories.js';
import { makeTricks } from './tricks.js';
import { clamp, ease, lerp, pick, rnd, wrap } from './util.js';

const V = (...a) => new T.Vector3(...a);
const [IDLE, LOOK, PET, STRING, BOX, SCENE] = [1, 2, 3, 4, 5, 6];

export function makeMind({ cat, mug, box, string, yarn, treats, shelf, bowl, dish, needs, dream, hats, vacuum, sound, cam, env, speak, brain, memory = null, show = () => {}, tell = () => {}, onNextDream = () => {} }) {
  let dt = 0.016, t = 0, now = null, wait = null, air = false, queued = null, spot = null, inBox = false, jumpTarget = null;
  let first = false, later = false, hungry = false, nextPlan = null, wonAt = null, heat = 0, lastPet = -99, zone = 'head', lastTouch = -99, engaged = 0, purr = 0, busyEyes = 0, words = -99, attention = null;
  let calmPetTime = 0, lastSlowBlink = -99, lastPetDownAt = -99, spamCount = 0, lastCatVisitId = -1;
  let sillGlanced = false, lastMemoryRecall = -999;
  const att = makeAttention({ holdSec: 0.65 });
  const stories = makeStoryManager();
  /** The top of the robot vacuum: a place to sit that goes somewhere. */
  const RIDE = vacuum;
  const petAt = V(), did = {}, tmp = V(), tmp2 = V();
  const talk = (kind, force) => { brain.remember(kind); if (!force && t - words < (env.focusing ? 45 : 11)) return; words = t; speak(kind); };
  // What sort of day he is having. The little brain is told; so is nobody else.
  let huff = -99, smug = -99, zonked = false, lesson = 45;
  const mood = () => (t - huff < 50 ? 'offended' : t - smug < 40 ? 'smug' : needs.mood ? needs.mood : engaged > 0.45 ? 'clingy' : env.night > 0.6 && Math.floor(t / 60) % 3 === 0 ? 'wild' : ['curious', 'sleepy', 'smug', 'curious', 'clingy', 'wild'][Math.floor(t / 90) % 6]);
  /** Things he will want words for shortly, so they are ready in time. */
  const SOON = { mug: () => [mug.knocks ? 'mugAgain' : 'mug', 'mugAfter'], zoom: () => ['zoom', 'zoomed'], boxed: () => [box.spec?.kind ?? 'box'], hunt: () => ['caught', 'missed'], petted: () => ['pet', 'more', 'trap'], glass: () => ['glass'], nap: () => ['dream'], loaf: () => [seat.last ? 'sun' : 'loaf'], window: () => [env.bird ? 'bird' : 'town'], tail: () => ['tail'], plant: () => ['monstera'], wash: () => ['wash'], yarn: () => ['yarn', 'yarnwon'], gift: () => ['gift'], sill: () => ['sill', 'sillafter'], vibe: () => ['music'], treat: () => ['treat'], scratch: () => ['scratch'], biscuits: () => ['biscuits'], drink: () => [bowl.low ? 'empty' : 'drink'], eat: () => [dish.low ? 'nofood' : 'eat'], yawn: () => ['tired'], high: () => ['high'], try: () => ['try'] };
  const calm = () => { cat.limbs = {}; cat.face = {}; cat.wiggle = cat.kick = cat.lick = cat.chatter = cat.knead = cat.tip = cat.puff = 0; cat.lean.set(0, 0, 0); cat.tilt = cat.cross = 0; cat.speed = 0; cat.run = false; string.held = null; };
  /** That is that done, or as much of it as he got to. It counts for his needs, and towards today's dream. */
  const ended = (n, cut) => { if (n.name === 'won') wonAt = t; const s = t - n.at; if (cut && s < 6) return; needs.did(n.name, s); if (s > 2.5) dream.saw(n.name); };
  const start = (name, gen, level) => {
    if (now?.name === 'story' && name !== 'story') {
      if (name === 'nap') stories.suspendForNap(t);
      else stories.interrupt(name, t);
    }
    if (name === 'won') wonAt = null; if (level !== SCENE) env.close = 0; env.focus = 0; if (air) { queued = [name, gen, level]; return; } if (now?.gen) { now.gen.return?.(); ended(now, true); } jumpTarget = null; calm(); now = { name, gen: gen(), level, at: t }; wait = null; did[name] = t; for (const k of SOON[name]?.() ?? []) brain.prepare(k); if (level === IDLE) brain.ponder();
  };
  const local = (p, out = tmp) => cat.root.worldToLocal(out.copy(p));
  const facing = (x, z) => Math.atan2(x - cat.pos.x, z - cat.pos.z);
  const you = () => cam.position;

  // ---- getting about
  function step(x, z, o) {
    const obs = collectObstacles({ box, vacuum, ignoreBox: o.toBox, ignoreCrumb: o.toCrumb });
    const dx = x - cat.pos.x, dz = z - cat.pos.z, d = Math.hypot(dx, dz);
    const dir = steerDirection(cat.pos.x, cat.pos.z, x, z, CAT_R, obs);
    const heading = dir.x || dir.z ? Math.atan2(dir.x, dir.z) : Math.atan2(dx, dz);
    const turn = wrap(heading - cat.yaw), T1 = o.run ? 8.5 : 5;
    cat.yaw += clamp(turn * 6.5, -T1, T1) * dt;
    const goal = (o.v ?? (o.run ? 3.6 : 1.1)) * (1 - 0.35 * needs.tired) * clamp(Math.cos(turn) * 1.15, 0.12, 1) * clamp(d / (o.run ? 0.6 : 0.3), 0.3, 1);
    cat.speed = lerp(cat.speed, goal, ease(6, dt));
    const nx = cat.pos.x + Math.sin(cat.yaw) * cat.speed * dt, nz = cat.pos.z + Math.cos(cat.yaw) * cat.speed * dt;
    const res = resolvePoint(nx, nz, CAT_R, obs, { x, z });
    cat.pos.x = res.x; cat.pos.z = res.z;
    const f = Math.floor(cat.phase * 4); if (f !== cat.foot) { cat.foot = f; const onRug = cat.pos.x >= -2.1 && cat.pos.x <= 2.4 && cat.pos.z >= -0.43 && cat.pos.z <= 2.33; sound.play(onRug ? 'stepRug' : 'stepWood', o.run ? 1.5 : 0.55, 0.05); if (o.run && f === 0) sound.play('jingle', 0.6); }
    return Math.hypot(x - cat.pos.x, z - cat.pos.z);
  }
  function* go(x, z, o = {}) {
    if (spot || inBox) yield* down(x, z);
    cat.set(o.pose ?? 'stand', 11); cat.run = !!o.run;
    for (let s = 0; s < (o.max ?? 9); s += dt) { if (step(x, z, o) < (o.near ?? 0.09)) break; yield; }
    if (!o.keep) { cat.run = false; for (let s = 0; s < 0.18; s += dt) { cat.speed *= 1 - ease(16, dt); yield; } cat.speed = 0; }
  }
  function* face(yaw) { for (let s = 0; s < 2.4; s += dt) { const d = wrap(yaw - cat.yaw); if (Math.abs(d) < 0.05) break; cat.yaw += clamp(d * 5, -4.2, 4.2) * dt; cat.speed = 0.32; cat.run = false; yield; } cat.speed = 0; }
  /** Through the air. `h` is how far above the higher end he goes. */
  function* leap(x, y, z, h = 0.35, o = {}) {
    if (!o.stay && !inBox && y === 0 && !air) {
      const res = resolvePoint(x, z, CAT_R + 0.04, collectObstacles({ box, vacuum, ignoreBox: o.toBox, ignoreCrumb: o.toCrumb }));
      x = res.x; z = res.z;
    }
    const a = cat.pos.clone(), b = V(x, y, z);
    air = true;
    if (!o.quick) { cat.set('crouch', 15); cat.face = { ...cat.face, pu: 0.9 }; yield 0.3; }
    o.off?.(); cat.set(o.pose ?? 'air', 17); sound.play('swish');
    const top = Math.max(a.y, y) + h, up = Math.sqrt((2 * (top - a.y)) / 11), dn = Math.sqrt((2 * (top - y)) / 11), all = up + dn;
    for (let s = 0; s < all; s += dt) { const k = s / all; cat.pos.x = lerp(a.x, b.x, k); cat.pos.z = lerp(a.z, b.z, k); const u = s - up; cat.pos.y = top - 5.5 * u * u; if (!o.pose) cat.tip = clamp(-u * 1.5, -0.6, 0.7) * 0.75; if (o.each) o.each(k); yield; }
    cat.pos.copy(b); cat.tip = 0; o.then?.(); air = false; cat.set('crouch', 20); sound.play('thud', 0.6 + h * 0.5); sound.play('jingle', 0.8); yield 0.13;
  }
  function* down(x, z) {
    if (inBox) { const a = facing(x ?? 0, z ?? 1), r = box.spec.w * 0.5 + 0.62; cat.yaw = a; yield* leap(box.pos.x + Math.sin(a) * r, 0, box.pos.z + Math.cos(a) * r, 0.35, { quick: true, off: () => { inBox = false; box.squash = 0; box.bump(1); sound.play('card', 0.8); } }); return; }
    const p = spot; if (!p) return; yield* face(facing(...p.from)); yield* leap(p.from[0], 0, p.from[1], 0.12, { off: () => { spot = null; } });
  }
  function* up(name) { const p = PERCH[name]; if (spot === p) return; jumpTarget = p; try { yield* go(...p.from); yield* face(facing(p.x, p.z)); cat.gaze = V(p.x, p.y, p.z); yield* leap(p.x, p.y, p.z, 0.32, { then: () => { spot = p; } }); } finally { jumpTarget = null; } }
  /** Onto the vacuum, which waits for him, and off he goes. */
  function* board() { vacuum.wait = true; try { const f = vacuum.from; yield* go(...f, { max: 6 }); yield* face(facing(vacuum.x, vacuum.z)); cat.gaze = V(vacuum.x, 0.1, vacuum.z); yield* leap(vacuum.x, vacuum.y, vacuum.z, 0.3, { then: () => { spot = RIDE; } }); yield* face(vacuum.yaw); } finally { vacuum.wait = false; } }
  /** Hold out one paw to a point in the room. */
  const reach = (p, side = 'fr', lift = 0) => { local(p); cat.limbs = { ...cat.limbs, [side + 'x']: clamp(tmp.x, -0.5, 0.5), [side + 'y']: tmp.y + lift, [side + 'z']: clamp(tmp.z, 0.1, 0.95) }; };
  /** Between his front paws, but never in his face. */
  const grip = (out, away = 0.5) => { out.setFromMatrixPosition(cat.bones.pawFL.matrixWorld).add(tmp.setFromMatrixPosition(cat.bones.pawFR.matrixWorld)).multiplyScalar(0.5); tmp.copy(out).sub(cat.head); const l = tmp.length() || 1; if (l < away) out.addScaledVector(tmp, (away - l) / l); return out; };
  function* hold(s, each) { for (let k = 0; k < s; k += dt) { each?.(k / s, k); yield; } }

  // ---- the things he does
  function* hello() {
    if (env.days > 2) {
      // Long absence: single hurried callback, sudden nonchalant groom, "wasn't waiting."
      cat.pos.set(0.15, 0, 2.7); cat.yaw = 0.05; cat.set('stand', 11); cat.snap(); attention = you;
      yield* go(0.05, 3.6, { v: 2.0, near: 0.2, max: 3 });
      yield* face(facing(cam.position.x, cam.position.z));
      cat.set('sit', 8); attention = null; cat.face = { ol: 0.2, or: 0.2 };
      cat.limbs = { frx: -0.03, fry: 0.8, frz: 0.44, kp: -20 }; yield 0.28;
      cat.lick = 1; sound.play('lick'); yield 0.28; sound.play('lick'); yield 0.28; cat.lick = 0; cat.limbs = {};
      attention = you; cat.face = { pu: 0.85 }; yield 0.25; talk('wasntWaiting', true);
      yield* linger(2.0, { pu: 0.85 }); cat.face = {};
      yield* go(0.35, 1.55, { v: 1.2, near: 0.25, max: 4 }); yield* face(0.15); cat.set('sit', 8); attention = you; yield 1.5;
      return;
    }
    cat.pos.set(cam.position.x - 0.05, cam.position.y - 1.12, cam.position.z - (cam.aspect < 1 ? 3.6 : 2.35)); cat.yaw = 0.02; cat.set('sit'); cat.face = { to: 1, ol: 0, or: 1, sm: 1, pu: 0.75 }; attention = you; cat.snap(); cat.tilt = 9; env.close = 1;
    yield* linger(2.3, { to: 1, ol: 0, or: 1, sm: 1, pu: 0.75 }); cat.face = { to: 0, pu: 0.9 }; cat.tilt = -8; yield 0.55; sound.play('mrrp'); talk(env.days > 2 ? 'days' : env.met ? 'again' : 'hello', true); yield* linger(1.5, { pu: 0.9 });
    cat.face = { ol: 0, or: 0, sm: 1 }; yield 0.6; cat.face = {}; yield 0.35; cat.tilt = 0;
    yield* face(-2.9); env.close = 0; attention = null; cat.gaze = V(0.3, 0, 1); yield* leap(0.35, 0, 1.55, 0.25); cat.set('stand'); yield 0.25; yield* face(0.15); cat.set('sit', 8); attention = you; yield 1.7;
  }
  /** Wait, but if a hand turns up in the meantime, make the most of it. */
  function* linger(s, look) {
    for (let k = 0, most = 0; k < s;) { if (t - lastPet < 0.9 && heat > 0.08 && most < 14) { most += dt; purr = 1; cat.face = { ol: 0, or: 0, sm: 1 }; local(petAt, tmp2); cat.lean.lerp(tmp.set(clamp(tmp2.x, -0.4, 0.4) * 0.2, 0.03, 0.04), ease(6, dt)); } else { k += dt; cat.face = look; cat.lean.multiplyScalar(1 - ease(5, dt)); } yield; }
    cat.lean.set(0, 0, 0);
  }
  function* sit(kind) {
    if (!spot && !inBox) { yield* go(rnd(-1.5, 1.7), rnd(0.5, 2.1)); yield* face(facing(cam.position.x, cam.position.z) + rnd(-0.4, 0.4)); }
    cat.set('sit', 8); attention = you; yield rnd(1, 2);
    if (kind === 'blep') { cat.face = { to: 1, ol: Math.random() < 0.5 ? 0 : 1, sm: 1 }; cat.tilt = pick([-9, 9]); yield 0.7; talk('blep'); yield rnd(3, 5); cat.face = {}; cat.tilt = 0; yield 1; return; }
    if (kind === 'love') { yield* slowBlink(); talk('love'); yield 1.2; yield* slowBlink(); return; }
    if (kind === 'ghost') { attention = null; cat.gaze = V(-3.6, 3.4, 1.4); cat.face = { pu: 1, ef: 1 }; yield 4.5; cat.startle = 0.6; talk('ghost'); yield 0.7; cat.face = {}; attention = you; yield 2.4; return; }
    if (env.idle > 240 && t - (did.work ?? -999) > 600) { did.work = t; talk('work'); yield 4; }
    attention = null; for (let i = 0; i < 3; i++) { cat.gaze = pick([you(), V(rnd(-3, 3), rnd(0.3, 3), rnd(-2, 2)), env.pointer ?? you()]); yield rnd(1.4, 3); }
  }
  function* slowBlink() { yield* hold(1.5, (k) => { cat.blink = Math.sin(Math.min(1, k * 1.25) * Math.PI) ** 0.7; }); cat.blink = 0; }
  /** Silent, calm reciprocal slow blink: relax ears, close ~350ms, hold ~220ms, reopen ~520ms. */
  function* calmSlowBlink() {
    if (string.on || cat.startle > 0.15 || cat.pose === 'sleep') return;
    lastSlowBlink = t; calmPetTime = 0;
    const prevFace = { ...cat.face };
    att.set({ id: 'slowblink', kind: 'visitor', pos: you(), priority: ATT_PRIORITY.ACTIVITY, ttl: 1.6, reason: 'calm' }, t);
    attention = you;
    cat.face = { ...cat.face, er: 0.22, ef: 0, sm: 1 };
    const closeT = 0.35, holdT = 0.22, openT = 0.52, total = closeT + holdT + openT;
    let aborted = false;
    for (let s = 0; s < total; s += dt) {
      if (string.on || cat.startle > 0.2 || treats.list.length > 0) { aborted = true; break; }
      cat.blink = s < closeT ? clamp(s / closeT) : s < closeT + holdT ? 1 : clamp(1 - (s - closeT - holdT) / openT);
      yield;
    }
    cat.blink = 0;
    if (!aborted) cat.face = prevFace;
    att.release('slowblink');
  }
  function* wash() {
    if (!spot) yield* go(rnd(-1.4, 1.6), rnd(0.6, 1.9)); yield* face(rnd(-0.6, 0.6)); cat.set('sit', 8); attention = null; cat.gaze = null; yield 0.8; if (Math.random() < 0.6) talk('wash');
    for (let i = 0; i < 3; i++) {
      cat.limbs = { frx: -0.03, fry: 0.8, frz: 0.44, kp: -20 }; cat.face = { ol: 0.25, or: 0.25 }; yield 0.45; cat.lick = 1; for (let k = 0; k < 5; k++) { sound.play('lick'); yield 0.29; } cat.lick = 0; cat.face = { ol: 0, or: 0, sm: 1 };
      yield* hold(1.5, (k) => { const s = Math.sin(k * Math.PI * 4); cat.limbs = { frx: -0.22, fry: 1.08 + s * 0.16, frz: 0.34 + s * 0.03, kp: -14 - s * 5, kr: -10 }; });
    }
    cat.limbs = {}; cat.face = {}; yield 0.6; if (Math.random() < 0.5) { cat.face = { to: 0.8 }; attention = you; yield 2.6; }
  }
  const seat = () => (seat.last = env.beam && Math.random() < 0.65 ? env.beam : null);
  function* loaf() { const b = seat(); if (b) dream.saw('sun'); if (!spot) yield* go(b ? b.x : rnd(-1.3, 1.5), b ? b.z : rnd(0.6, 1.9)); if (!spot) yield* face(rnd(-0.7, 0.7)); cat.set('loaf', 6); yield 1.4; talk(b ? 'sun' : 'loaf'); attention = you; yield rnd(4, 7); attention = null; cat.gaze = null; cat.face = { ol: 0.3, or: 0.3, sm: -1 }; yield rnd(6, 14); cat.face = {}; }
  function* nap(len) {
    const b = seat(); if (b) { yield* go(b.x, b.z); talk('sun'); } else if (Math.random() < 0.75) yield* up(pick(['chair', 'bench'])); else yield* go(rnd(-1, 1.2), rnd(0.8, 1.6));
    cat.set('stand', 8); for (let i = 0; i < 1; i++) { const y0 = cat.yaw; yield* hold(1.7, () => { cat.yaw += 3.6 * dt; cat.speed = 0.6; }); cat.speed = 0; cat.yaw = wrap(cat.yaw); if (y0 > 9) return; }
    yield* face(spot ? spot.yaw + 0.25 : rnd(-0.5, 0.1)); cat.set('loaf', 5); cat.face = { ol: 0.3, or: 0.3 }; yield 1.5; cat.face = { mo: 1, ol: 0, or: 0, sm: 1 }; yield 0.9; cat.face = { ol: 0, or: 0 }; yield 0.4; attention = null; cat.gaze = null; cat.set('sleep', 4.5); cat.face = {};
    // Until he has had enough, a few minutes at the most, or less if you are being good company.
    const from = t, most = len ?? (engaged > 0.4 ? rnd(40, 80) : rnd(150, 320)), least = Math.min(most, 25);
    let vision = t + rnd(6, 10);
    while (t < from + least || (t < from + most && needs.v.rest > 0.05)) { yield rnd(3, 7); if (t > vision) { vision = t + rnd(22, 40); speak('dream'); brain.prepare('dream'); } if (Math.random() < 0.6) yield* hold(1.1, () => { cat.limbs = { flz: 0.34 + Math.sin(t * 23) * 0.03, llz: 0.2 + Math.sin(t * 19) * 0.025 }; }); cat.limbs = {}; if (Math.random() < 0.14) { cat.face = { ol: 0.25 }; yield 1.1; cat.face = {}; } }
    cat.set('loaf', 5); cat.face = { ol: 0.4, or: 0.4 }; yield 1.2; cat.face = {}; yield* stretch();
  }
  function* stretch() { if (inBox) return; cat.set('stand', 7); yield 0.5; cat.set('stretch', 6); cat.face = { mo: 0.9 }; yield 1.5; cat.face = {}; yield 0.3; cat.set('stand', 7); yield 0.6; }
  function* window_() {
    yield* up('bench'); if (env.bird) dream.saw('bird'); yield* face(env.bird ? 2.75 : pick([2.6, -2.6])); cat.set('sit', 8); attention = null;
    const end = t + rnd(12, 24); let told = false;
    while (t < end || env.bird) { if (env.bird) { cat.gaze = env.bird; cat.face = { pu: 1, ef: 1 }; yield rnd(0.7, 1.4); if (!env.bird) break; cat.chatter = 1; sound.play('ek'); if (!told) { talk('bird', true); told = true; } yield 0.5; cat.chatter = 0; } else { cat.face = {}; cat.gaze = V(rnd(-8, 5), rnd(2, 5), -24); if (!told && env.night > 0.5) { talk('town'); told = true; } yield rnd(1.5, 4); } }
    cat.chatter = 0; cat.face = {};
  }
  const canNoticeVisitor = () => now?.level === IDLE && cat.pose !== 'sleep' && !inBox && !air && !env.focusing && !['eat', 'drink', 'hunt', 'yarn', 'treat', 'orangeCat'].includes(now?.name);
  function* sillGlance() {
    if (inBox || spot || cat.pose === 'sleep') return;
    sillGlanced = true; lastMemoryRecall = t;
    cat.set('sit', 8); attention = null;
    yield* face(facing(-0.78, -2.9));
    cat.gaze = V(-0.78, 1.45, -2.9); cat.face = { pu: 0.65 }; cat.tilt = 8;
    yield 3.0;
    cat.tilt = 0; cat.face = {}; cat.gaze = null; attention = you; yield 1.0;
  }
  function* windowReflection() {
    yield* up('bench'); yield* face(Math.PI); cat.set('sit', 8); attention = null;
    cat.gaze = V(cat.pos.x, 1.45, -2.7); cat.face = { pu: 0.9, ef: 0.4 };
    cat.tilt = 14; yield 1.4; cat.tilt = -12; yield 1.3; cat.tilt = 0;
    reach(V(cat.pos.x - 0.1, 1.4, -2.62), 'fl', 0.06); yield 0.16; reach(V(cat.pos.x - 0.1, 1.4, -2.62), 'fl'); sound.play('soft', 0.28); yield 0.2; cat.limbs = {};
    cat.face = {}; yield 1.2;
  }
  function* figureInvestigate() {
    if (env.glow.y >= 1.2 || inBox) return;
    const gx = clamp(env.glow.x, -2.0, 2.8), gz = clamp(env.glow.z + 0.55, -0.9, 3.0);
    yield* go(gx, gz, { pose: 'stalk', v: 0.72, max: 6 }); yield* face(facing(env.glow.x, env.glow.z));
    cat.set('crouch', 9); cat.gaze = env.glow; cat.face = { pu: 0.95, ef: 0.4 }; yield 1.3;
    env.hop?.(); cat.startle = 0.25; yield 0.9;
    cat.set('sit', 8); cat.face = {}; yield 1.8;
  }
  function* orangeCatScene() {
    let arrived = false, sharedHold = false;
    const v = () => (env.visitor?.kind === 'cat' && env.visitor.visible ? env.visitor : null);
    try {
      const cur = v();
      if (!cur) return;
      // Sit in clear 3/4 profile right of the orange cat (x = -0.78) so both silhouettes & paws stay unobstructed.
      const benchSpot = { x: -0.06, z: -2.16, y: 0.84, from: [-0.22, -0.92], yaw: -2.45 };
      if (spot !== PERCH.bench) {
        jumpTarget = benchSpot;
        try {
          yield* go(...benchSpot.from, { v: 1.0, max: 6 });
          if (!v()) return;
          yield* face(facing(benchSpot.x, benchSpot.z));
          cat.gaze = V(benchSpot.x, benchSpot.y, benchSpot.z);
          yield* leap(benchSpot.x, benchSpot.y, benchSpot.z, 0.32, { then: () => { spot = PERCH.bench; } });
        } finally { jumpTarget = null; }
      }
      if (!v()) return;
      yield* face(facing(-0.78, -3.12));
      cat.set('sit', 8);
      arrived = true;
      let returnedBlink = false, smudgeDone = false;
      while (v()) {
        const c = v();
        attention = null;
        cat.gaze = c.focus;
        att.set({ id: 'orangeCat', kind: 'activity', pos: c.focus, priority: ATT_PRIORITY.ACTIVITY, ttl: 1.2, reason: 'orangeCat' }, t);
        if (c.age >= 12) sharedHold = true;
        if (c.blinking && !returnedBlink) {
          returnedBlink = true;
          cat.face = { er: 0.2, sm: 1 };
          yield* hold(1.1, (k) => { cat.blink = k < 0.35 ? k / 0.35 : k < 0.58 ? 1 : (1 - k) / 0.42; });
          cat.blink = 0;
          cat.face = {};
        } else if (c.phase === 'paw' && c.familiar && c.pawWorld) {
          const pane = V(c.pawWorld.x + 0.04, c.pawWorld.y, -2.62);
          reach(pane, 'fl', 0);
          cat.face = { er: 0.15, sm: 1 };
          if (!smudgeDone) { smudgeDone = true; env.smudge?.(pane); }
          yield;
        } else {
          cat.limbs = {};
          cat.face = c.familiar ? { er: 0.1 } : { pu: 0.72, ef: 0.3 };
          yield;
        }
      }
      cat.limbs = {};
      cat.face = {};
      const wasFamiliar = !!env.lastCatFamiliar;
      if (arrived && sharedHold) { env.onWitnessCat?.(); memory?.observe('visitor', 'orangeCat', { amount: 0.35 }); }
      yield 2.2;
      if (arrived && sharedHold && wasFamiliar && !env.focusing && Math.random() < 0.22) {
        attention = you;
        talk('orangeCat');
        yield 1.4;
      }
    } finally {
      cat.limbs = {};
      cat.face = {};
      cat.blink = 0;
      attention = null;
      att.release('orangeCat');
    }
  }
  function* knock() {
    env.focus = 0.75; yield* up('table'); yield* face(0.62); cat.set('sit', 9); yield 0.5;
    if (mug.state !== 'home') { cat.gaze = mug.group.position; yield 2; attention = you; yield 1.5; return; }
    attention = null; cat.gaze = mug.group.position; cat.face = { pu: 0.25 }; yield 0.9; attention = you; yield 1.1; talk(mug.knocks ? 'mugAgain' : 'mug', true); yield 0.5;
    const edge = V(), over = () => { edge.copy(mug.group.position); edge.x -= 0.17; edge.z -= 0.06; edge.y += 0.13; };
    for (let i = 0; i < 6 && mug.state === 'home'; i++) {
      attention = i % 2 ? you : null; cat.gaze = mug.group.position; over(); reach(edge, 'fr', 0.06); yield 0.3;
      const last = i > 1, d = last ? 0.16 : 0.055; mug.shove(d); sound.play('clink', 0.25); over(); reach(edge, 'fr'); yield 0.12; cat.limbs = { frx: -0.1, fry: 0.3, frz: 0.36 };
      if (mug.state !== 'home') break; attention = you; yield last ? 0.75 : 0.9 + Math.random() * 0.4;
    }
    attention = null; cat.gaze = mug.group.position; cat.face = { pu: 1, ef: 1 }; yield 0.95; cat.limbs = {}; yield 0.6; attention = you; cat.face = { pu: 0.4 }; smug = t; talk('mugAfter', true); yield 1.5; cat.face = Math.random() < 0.5 ? { to: 1, ol: 0, sm: 1 } : { ol: 0.5, or: 0.5 }; yield 2.4; cat.face = {};
  }
  function* zoom() {
    if (!spot) cat.set('crouch', 14); cat.face = { pu: 1, er: 0.5 }; attention = null; cat.gaze = V(3, 0.5, 2); cat.puff = 1; cat.wiggle = 0.8; yield 0.9; talk('zoom', true); cat.wiggle = 0; sound.play('mrrp');
    for (const [x, z] of [[2.0, 2.1], [-1.8, 1.9], [-1.5, 0.0], [1.4, 0.35], [0.4, 3.6], [-1.6, 1.0]]) { cat.gaze = null; yield* go(x, z, { run: true, near: 0.5, keep: true, max: 2.4 }); if (Math.random() < 0.35) yield* leap(cat.pos.x + Math.sin(cat.yaw) * 0.8, 0, cat.pos.z + Math.cos(cat.yaw) * 0.8, 0.4, { quick: true }); cat.set('stand', 12); }
    yield* go(rnd(-0.6, 0.9), 1.3, { run: true, near: 0.25 }); cat.puff = 0; env.focus = 0.6; cat.set('stand', 12); attention = you; yield 0.9; cat.face = {}; yield* face(-0.9); cat.set('flop', 9); sound.play('thud'); yield 0.8; talk('zoomed', true); yield 3; 
  }
  function* tail() { if (!spot) yield* go(rnd(-0.8, 1.2), rnd(0.9, 1.7)); cat.set('stand', 11); attention = null; cat.gaze = cat.tailTip; cat.face = { pu: 1 }; cat.limbs = { ts: 14, tw: 25, tp: 8, tc: 0 }; yield 0.9; talk('tail'); yield* hold(2.6, () => { cat.yaw += 6.4 * dt; cat.speed = 1.3; }); cat.speed = 0; cat.yaw = wrap(cat.yaw); cat.limbs = {}; cat.set('flop', 8); sound.play('thud', 0.7); cat.face = { pu: 0.9 }; yield* hold(1.4, (k, s) => { cat.tilt = Math.sin(s * 7) * 9 * (1 - k); }); cat.tilt = 0; attention = you; yield 2.2; }
  /** The monstera: a sniff, a wave, and one leaf that had it coming. */
  function* plant() {
    yield* go(-2.02, -1.16); yield* face(facing(-3.0, -1.85)); cat.set('sit', 8); attention = null; const leaf = V(-2.45, 1.05, -1.3); cat.gaze = leaf; cat.face = { pu: 0.9, ef: 1 }; yield 0.8; talk('monstera', true);
    cat.limbs = { kz: 0.5, ky: 0.98 }; yield* hold(1.3, (k, s) => { cat.lean.set(0, Math.sin(s * 16) * 0.007, 0); }); cat.lean.set(0, 0, 0); cat.limbs = {}; yield 0.5;
    for (let i = 0; i < 3; i++) { reach(leaf, 'fr', i % 2 ? 0.1 : -0.05); yield 0.16; env.rustle(); sound.play('swish', 0.7); cat.limbs = {}; yield rnd(0.25, 0.7); }
    cat.face = { pu: 1 }; yield 1.2; cat.face = { ol: 0, or: 0, sm: 1 }; yield 1; cat.face = {}; attention = you; yield 1.8;
  }
  /** He comes right up to the screen and knocks. */
  function* glass(quiet = false) {
    env.close = 1; yield* go(cam.position.x * 0.8 + 0.1, 5.0, { max: 10 }); yield* face(facing(cam.position.x, cam.position.z)); attention = you; cat.set('sit', 8); cat.face = { pu: 0.9 }; yield 1.4; cat.tilt = 13; yield 0.9; cat.tilt = -11; yield 0.8; cat.tilt = 0;
    cat.set('rear', 8); cat.limbs = { flx: 0.2, fly: 1.12, flz: 0.42, frx: -0.2, fry: 1.12, frz: 0.42, flp: 70, frp: 70 }; yield 0.7; sound.play('tok'); yield 0.8;
    for (let r = 0; r < 2; r++) { for (let i = 0; i < 3; i++) { cat.limbs = { ...cat.limbs, frz: 0.3, fry: 1.25 }; yield 0.12; cat.limbs = { ...cat.limbs, frz: 0.46, fry: 1.16 }; sound.play('tok'); yield 0.13; } if (!r && !quiet) talk('glass', true); yield 1.1; }
    cat.face = { to: 1, or: 0, sm: 1 }; yield 1.8; cat.limbs = {}; cat.face = {}; cat.set('sit', 8); yield 0.7; sound.play('meow'); cat.face = { mo: 0.9 }; yield 0.5; cat.face = {}; yield 1.2; env.close = 0; yield* go(rnd(-1, 1.2), 1.5);
  }

  /** In the box, whatever size it is. */
  function* boxed(arrive = true) {
    attention = null; const c = () => tmp2.set(box.pos.x, box.y + box.spec.h * 0.7, box.pos.z).clone();
    if (arrive) {
      if (!inBox && Math.hypot(cat.pos.x - box.pos.x, cat.pos.z - box.pos.z) < 1.1 && !spot) { const a = facing(box.pos.x, box.pos.z) + Math.PI; cat.startle = 1; yield* leap(cat.pos.x + Math.sin(a) * 0.7, 0, clamp(cat.pos.z + Math.cos(a) * 0.7, -0.8, 3), 0.3, { quick: true, pose: 'arch' }); }
      cat.set(spot ? 'sit' : 'stand'); cat.gaze = c(); yield () => box.landed || !box.here; cat.startle = Math.max(cat.startle, 0.7); cat.gaze = c(); cat.face = { pu: 1, ef: 1 }; yield 0.7; sound.play('mrrp');
    }
    if (!box.here) return;
    let a = Math.atan2(cat.pos.x - box.pos.x, cat.pos.z - box.pos.z), r = box.spec.w * 0.5 + 0.72; if (Math.cos(a) < 0) a = Math.sign(a) * 1.4;
    yield* go(box.pos.x + Math.sin(a) * r, box.pos.z + Math.cos(a) * r, { toBox: true, v: 1.7 }); if (!box.here) return;
    yield* face(facing(box.pos.x, box.pos.z)); cat.gaze = c(); cat.limbs = { kz: 0.68, ky: box.spec.h < 0.5 ? 0.72 : 1.0, kp: -14 }; yield* hold(0.9, (k, s) => { cat.lean.set(0, Math.sin(s * 16) * 0.008, 0); }); cat.limbs = {}; cat.lean.set(0, 0, 0); if (!box.here) return;
    yield* leap(box.pos.x, 0.05, box.pos.z, box.spec.h > 0.8 ? 1.3 : 0.65, { then: () => { inBox = box.here; } }); if (!box.here) return;
    box.bump(1.3); sound.play('card'); cat.face = {}; attention = you;
    const kind = box.spec.kind, end = t + rnd(35, 60), boxEnter = t; cat.set(kind === 'huge' ? 'loaf' : 'sit', 8); cat.pos.y = kind === 'small' ? 0.13 : 0.05; box.squash = kind === 'small' ? 1 : 0;
    for (let s = 0; s < 1.2; s += dt) { const d = wrap(facing(cam.position.x, cam.position.z) - cat.yaw); cat.yaw += clamp(d * 5, -5, 5) * dt; if (s % 0.3 < dt) { sound.play('scuff'); box.bump(0.4); } yield; }
    if (kind === 'huge') { yield 1.6; cat.set('sit', 4); cat.face = { pu: 1 }; yield 1.5; }
    talk(kind, true); yield 1.8;
    // Company is nice, but not nicer than dinner. A nap he can have right here.
    while (!(needs.urgent && needs.urgent !== 'rest' && needs.urgent !== 'safe') && (t < end || engaged > 0.55 || (needs.v.rest > 0.5 && kind !== 'huge'))) {
      if (needs.v.rest > 0.5 && kind !== 'huge') { attention = null; cat.gaze = null; cat.face = { ol: 0.3, or: 0.3 }; cat.set('loaf', 5); yield 1.6; cat.face = { mo: 1, ol: 0, or: 0, sm: 1 }; yield 0.9; cat.face = {}; cat.set('sleep', 4.5); for (const till = t + rnd(100, 240); t < till && needs.v.rest > 0.05;) yield rnd(2, 5); cat.set('loaf', 5); cat.face = { ol: 0.4, or: 0.4 }; yield 1.4; cat.face = {}; attention = you; continue; }
      if (kind === 'huge') { cat.set('loaf', 6); yield rnd(1.6, 3.6); cat.set('sit', pick([3, 11])); cat.face = { pu: 1 }; if (Math.random() < 0.4) sound.play('mew'); yield rnd(1.8, 3.6); cat.face = {}; }
      else { const w = Math.random(); if (w < 0.35) { cat.set('loaf', 6); yield rnd(4, 8); } else if (w < 0.6) { cat.set('sit', 7); cat.face = { to: 1, or: 0, sm: 1 }; yield 3; cat.face = {}; } else if (w < 0.8) { cat.set('sit', 7); yield* slowBlink(); yield 2; } else { attention = null; cat.set('loaf', 6); cat.face = { ol: 0, or: 0 }; yield rnd(8, 14); cat.face = {}; attention = you; } }
    }
    if (t - boxEnter > 6) memory?.observe('play', 'box', { amount: 0.2 });
    yield* down(0, 3); yield* stretch();
  }

  // ---- things nobody wrote: whatever his brain came up with, acted out
  const perform = makeActor({ cat, box, mug, env, sound, cam, bowl, dish, yarn, vacuum, board, go, face, up, leap, facing, dt: () => dt, spot: () => Object.keys(PERCH).find((k) => PERCH[k] === spot) ?? (spot ? 'vacuum' : null), inBox: () => inBox, attend: (f) => { attention = f; if (!f) cat.gaze = null; },
    reach: (p, side, lift) => { const was = cat.limbs; reach(p, side, lift); const l = cat.limbs; cat.limbs = was; return l; },
    *into() { if (!box.here) return; let a = Math.atan2(cat.pos.x - box.pos.x, cat.pos.z - box.pos.z); const w = box.spec.w * 0.5 + 0.72; if (Math.cos(a) < 0) a = Math.sign(a) * 1.4; yield* go(box.pos.x + Math.sin(a) * w, box.pos.z + Math.cos(a) * w, { toBox: true, v: 1.7 }); yield* face(facing(box.pos.x, box.pos.z)); if (!box.here) return; yield* leap(box.pos.x, 0.05, box.pos.z, box.spec.h > 0.8 ? 1.3 : 0.65, { then: () => { inBox = box.here; } }); if (inBox) { box.bump(1.3); sound.play('card'); cat.pos.y = box.spec.kind === 'small' ? 0.13 : 0.05; box.squash = box.spec.kind === 'small' ? 1 : 0; } } });
  let scheme = null;
  // ---- and with what is lying around
  const play = makeHabits({ cat, env, sound, cam, yarn, treats, shelf, bowl, dish, needs, vacuum, board, riding: () => spot === RIDE, go, face, up, leap, down, step, facing, reach, hold, grip, talk, slowBlink, dt: () => dt, time: () => t, grounded: () => !spot && !inBox, home: () => (spot ? spot.yaw + 0.25 : 0), attend: (f) => { attention = f; if (!f) cat.gaze = null; }, smug: () => { smug = t; }, purr: () => { purr = Math.max(purr, 0.8); }, memory, onOutcome: (kind, obj) => { memory?.observe(kind, obj, { amount: kind === 'play' ? 0.24 : 0.16 }); }, preferRecord: (side) => { env.onPreferRecord?.(side); } });
  /** `plan.lesson` is a go at today's dream, his own or one of the ones in dreams.js. */
  function inventInternal(plan) {
    scheme = plan; did.plan = t; if (plan.lesson) lesson = t + rnd(80, 140);
    start(plan.lesson ? 'try' : 'plan', function* () { yield* minded(() => perform(plan.beats, plan.on))(); const got = dream.acted(plan.beats.map((b) => b.text).join('; '), plan.clue); if (plan.lesson && !got) { cat.set('sit', 7); attention = you; cat.face = { ol: 0.5, or: 0.5 }; talk('try', true); yield 2.2; cat.face = {}; } }, IDLE);
    if (plan.idea) { words = t; speak(null, plan.idea, !plan.scripted); }
  }
  function practice() { const n = dream.next(), beats = parse(n.plan, around({ box: false, bird: false, glowLow: false })); if (beats) inventInternal({ beats, clue: n.clue, idea: `${n.title}.`, lesson: true, scripted: true, on: (i) => tell('step', { i, beats }) }); }
  const tricks = makeTricks({ cat, env, sound, cam, hats, dream, treats, yarn, vacuum, shelf, string, go, face, up, down, leap, facing, hold, board, riding: () => spot === RIDE, spot: () => Object.keys(PERCH).find((k) => PERCH[k] === spot) ?? null, grounded: () => !spot && !inBox, dt: () => dt, air: (v) => { air = v; }, attend: (f) => { attention = f; if (!f) cat.gaze = null; }, serve: () => { hungry = true; }, five: (s) => five(s), talkOf: (kind, line) => { words = t; speak(null, line ?? pick(DREAMS[dream.wear].again), false); } });

  // ---- the string
  function* hunt() {
    attention = null; cat.face = { pu: 1, ef: 1 }; cat.gaze = string.lure; if (cat.pose === 'sleep' || cat.pose === 'loaf') yield 0.35; sound.play('mrrp');
    if (inBox || spot) { cat.set(cat.pose === 'sleep' ? 'loaf' : cat.pose); yield 0.6; }
    let misses = 0; const L = string.lure, huntStart = t, far = () => Math.hypot(L.x - cat.pos.x, L.z - cat.pos.z);
    while (string.on && !zonked) {
      yield; // every way round this loop has to let a frame go by, or the page freezes
      cat.gaze = L; cat.face = { pu: 1, ef: 1 }; cat.limbs = {}; cat.wiggle = 0;
      if (spot || inBox) { cat.set('crouch', 10); cat.wiggle = 0.7; yield 0.5; cat.wiggle = 0; yield* down(L.x, L.z); continue; }
      if (far() > 1.25) {
        const quick = string.speed > 1.4 || far() > 2.6; cat.set(quick ? 'stand' : 'stalk', 11); cat.run = quick;
        while (string.on && far() > 1.1) { step(clamp(L.x, -2.2, 3), clamp(L.z, -1, 3.4), quick ? { run: true, v: 3.2 } : { v: 0.85 }); if (!quick && string.speed > 2.2) break; if (quick && string.speed < 0.5 && far() < 2) break; if (cat.pos.x < -2.1 && L.x < -2.2) break; yield; }
        cat.speed = 0; cat.run = false; if (far() > 1.3 && L.x < -2.2) yield 0.4; continue;
      }
      yield* face(facing(L.x, L.z));
      if (L.y < 0.62) {
        cat.set('crouch', 13); const len = rnd(0.35, 0.95);
        for (let s = 0; s < len; s += dt) { cat.yaw += clamp(wrap(facing(L.x, L.z) - cat.yaw) * 6, -4, 4) * dt; cat.wiggle = clamp((s - 0.12) * 3); if (far() > 1.9 || L.y > 0.95 || !string.on) break; yield; }
        cat.wiggle = 0; if (!string.on || far() > 1.9 || L.y > 0.95) continue;
        const a = facing(L.x + string.vel.x * 0.14, L.z + string.vel.z * 0.14), d = Math.max(0.15, Math.hypot(L.x + string.vel.x * 0.14 - cat.pos.x, L.z + string.vel.z * 0.14 - cat.pos.z) - 0.42); cat.yaw = a;
        yield* leap(cat.pos.x + Math.sin(a) * d, 0, clamp(cat.pos.z + Math.cos(a) * d, -1.2, 3.6), 0.3 + d * 0.12, { quick: true, each: () => { reach(L, 'fl'); reach(L, 'fr'); } }); cat.limbs = {};
        local(L); if (Math.hypot(tmp.x, tmp.z - 0.42) < 0.64 && L.y < 0.62) { yield* gotcha(); misses = 0; } else { misses++; string.hit(rnd(-2, 2), 2.2, rnd(-1, 2)); cat.set('crouch', 12); yield 0.28; if (misses === 3) { cat.set('sit', 9); attention = you; talk('missed'); yield 1; attention = null; misses = 0; } }
      } else if (L.y < 2.0) {
        // Up on his back legs, boxing.
        cat.set('rear', 11); let hit = 0;
        for (let s = 0; s < rnd(1.3, 2.4); s += dt) { if (!string.on || far() > 1.0 || L.y < 0.5) break; cat.yaw += clamp(wrap(facing(L.x, L.z) - cat.yaw) * 6, -5, 5) * dt; const side = Math.floor(s * 4.2) % 2 ? 'fl' : 'fr', swing = (s * 4.2) % 1; cat.limbs = {}; if (swing > 0.35) { reach(L, side, 0.05); if (swing > 0.6 && hit !== Math.floor(s * 4.2) + 1) { hit = Math.floor(s * 4.2) + 1; if (far() < 0.95 && L.y < 1.75) string.hit(Math.sin(cat.yaw) * 1.6 + rnd(-1.6, 1.6), rnd(0.2, 1.3), Math.cos(cat.yaw) * 1.4); } } yield; }
        cat.limbs = {}; if (string.on && far() < 1.2 && Math.random() < 0.55) { const x = lerp(cat.pos.x, L.x, 0.5), z = lerp(cat.pos.z, L.z, 0.5); cat.set('crouch', 18); yield 0.16; yield* leap(x, 0, z, clamp(L.y - 0.75, 0.3, 0.95), { quick: true, pose: 'rear', each: () => { reach(L, 'fl'); reach(L, 'fr'); } }); cat.limbs = {}; string.hit(rnd(-2, 2), 1.5, rnd(-1, 2)); if (Math.random() < 0.3) { cat.set('flop', 10); yield 0.6; } }
      } else { cat.set('sit', 9); yield 0.5; cat.chatter = 1; sound.play('ek'); yield 0.45; cat.chatter = 0; yield rnd(0.3, 0.9); }
    }
    if (t - huntStart > 4) memory?.observe('play', 'string', { amount: 0.2 });
    if (zonked) { cat.wiggle = 0; cat.limbs = {}; cat.set('sit', 6); attention = you; cat.face = { ol: 0.2, or: 0.2 }; yield 0.8; talk('spent', true); yield 1.8; cat.face = {}; return; }
    cat.face = { pu: 0.9 }; cat.gaze = V(cat.pos.x, 0.1, cat.pos.z + 1); cat.set('sit', 9); yield 0.8; attention = you; yield 0.6; cat.face = { mo: 0.9 }; sound.play('meow'); yield 0.5; cat.face = {}; yield 1.6;
  }
  function* gotcha() {
    string.held = string.lure.clone(); sound.play('jingle'); cat.set('grab', 13); cat.kick = 1; cat.gaze = null; const show = facing(cam.position.x, cam.position.z) - 0.5; let slip = 0; const len = rnd(1.8, 3);
    for (let s = 0; s < len; s += dt) { if (!string.on) break; cat.yaw += clamp(wrap(show - cat.yaw) * 3, -3, 3) * dt; string.held.lerp(grip(tmp2, 0.62), ease(14, dt)); if (s > 0.9) cat.kick = Math.sin(s * 3) > -0.2 ? 1 : 0; if (string.pull > 0.35) slip += dt; if (slip > 0.35) break; if (s % 0.3 < dt) sound.play('scuff'); yield; }
    cat.kick = 0; string.held = null; if (slip > 0.35) { string.hit(0, 3, 1); cat.set('crouch', 15); yield 0.15; } else { cat.set('flop', 9); attention = you; talk('caught'); yield 1.5; attention = null; cat.set('crouch', 11); yield 0.35; }
  }

  // ---- small moments you start
  /** One finger, on the nose. */
  function* boop() { const was = cat.pose; attention = you; cat.cross = 1; cat.face = { pu: 0.3, ol: 1, or: 1 }; cat.limbs = { kz: (POSES[was]?.kz ?? 0.3) - 0.05, kp: 6 }; sound.play('squeak'); yield 0.95; cat.cross = 0; cat.limbs = {}; if (Math.random() < 0.3) { cat.face = { ol: 0, or: 0, sm: -1 }; cat.limbs = { kp: 24 }; sound.play('sneeze'); yield 0.25; cat.limbs = {}; cat.face = { pu: 1 }; yield 0.5; } else { cat.face = { to: 1, ol: 1, or: 1, sm: 1 }; cat.tilt = 8; yield 0.5; } talk('boop'); yield 1.6; cat.tilt = 0; cat.face = {}; yield 0.6; }
  /** A high five, which he will do for free. */
  function* five(side) {
    if (inBox || cat.pose !== 'sit') { cat.set('sit', 10); yield 0.3; } yield* face(facing(cam.position.x, cam.position.z)); attention = you; cat.face = { pu: 0.8 }; const k = side === 'L' ? 1 : -1, n = side === 'L' ? 'fl' : 'fr';
    cat.limbs = { [n + 'x']: k * 0.3, [n + 'y']: 0.72, [n + 'z']: 0.34 }; yield 0.24; cat.limbs = { [n + 'x']: k * 0.33, [n + 'y']: 0.98, [n + 'z']: 0.6 }; yield 0.13; sound.play('five'); cat.face = { ol: 0, or: 0, sm: 1 }; yield 0.5; talk('five'); yield 0.35; cat.limbs = {}; cat.face = {}; yield* slowBlink(); yield 0.6;
  }
  /** Somebody has a camera out. `click` says what he was doing when it went off. */
  function* pose(click) {
    const free = !spot && !inBox, kind = pick(free ? ['blep', 'wink', 'close', 'blur', 'loaf', 'paw', 'yawn', 'tilt'] : ['blep', 'wink', 'close', 'yawn', 'tilt', 'loaf']); attention = you; if (free) yield* face(facing(cam.position.x, cam.position.z) + rnd(-0.12, 0.12)); cat.set(kind === 'loaf' ? 'loaf' : 'sit', 11); yield 0.35;
    if (kind === 'blep') cat.face = { to: 1, sm: 1 }; else if (kind === 'wink') { cat.face = { ol: 0, or: 1, sm: 1 }; cat.tilt = 7; } else if (kind === 'paw') cat.limbs = { frx: -0.16, fry: 0.98, frz: 0.52 }; else if (kind === 'yawn') cat.face = { mo: 1, ol: 0, or: 0, sm: 1 }; else if (kind === 'tilt') { cat.tilt = 17; cat.face = { pu: 1 }; } else if (kind === 'close') cat.face = { pu: 1 };
    yield 0.62; click(kind); yield 0.9; cat.limbs = {}; cat.face = {}; cat.tilt = 0; yield 1;
  }
  /** That was loud. He was not scared. You were. */
  function* thunder(near) {
    if (env.focusing) { cat.startle = Math.max(cat.startle, near * 0.35); return; }
    cat.startle = 1; cat.puff = 1; attention = null; cat.gaze = V(-0.6, 3, -14); cat.face = { pu: 1, ol: 1, or: 1, er: 1 }; if (cat.pose === 'sleep' || cat.pose === 'loaf') cat.set('crouch', 14); yield 0.7;
    if (near > 0.45 && !inBox) { if (spot) yield* down(0, 1.5); env.focus = 0.7; yield* go(clamp(cam.position.x * 0.8, -1.2, 1.2), 3.1, { run: true, near: 0.2 }); cat.puff = 0.3; yield* face(facing(cam.position.x, cam.position.z)); cat.set('crouch', 9); attention = you; yield 0.6; talk('thunder', true); yield 2.4; cat.puff = 0; cat.set('loaf', 6); cat.face = { pu: 0.8 }; yield 3.5; } else { yield 1.2; attention = you; talk('thunder'); cat.puff = 0; yield 1.6; }
    cat.face = {};
  }

  // ---- being petted
  function* petted() {
    const settled = cat.pose === 'sleep' ? 'sleep' : cat.pose === 'loaf' || inBox || spot ? cat.pose : null; let joy = 0, rolled = false, trap = 0; cat.speed = 0; attention = null; cat.gaze = null;
    if (!settled) { cat.set(zone === 'hips' ? 'stand' : 'sit', 8); if (!['sit', 'flop', 'belly'].includes(cat.pose)) yield 0.1; }
    const front = facing(cam.position.x, cam.position.z) + clamp(wrap(cat.yaw - facing(cam.position.x, cam.position.z)), -0.6, 0.6);
    while (t - lastPet < 1.0) {
      if (!settled) { const d = wrap(front - cat.yaw); cat.yaw += clamp(d * 4, -4, 4) * dt; cat.speed = Math.abs(d) > 0.15 && !rolled ? 0.32 : 0; }
      joy += dt * (0.35 + heat); purr = 1; const bliss = heat > 0.28;
      if (spamCount < 3 && cat.pose !== 'sleep') calmPetTime += dt;
      local(petAt, tmp2); const px = clamp(tmp2.x, -0.4, 0.4);
      if (settled === 'sleep') { cat.face = joy > 1.5 ? { sm: 1, ol: 0, or: 0, to: joy > 4 ? 0.6 : 0 } : { ol: 0.22, or: 0 }; if (joy > 3) { cat.limbs = { flz: 0.52, fly: 0.12, flp: -20 }; } }
      else if (rolled) {
        cat.face = bliss ? { ol: 0, or: 0, sm: 1, to: 0.7 } : { ol: 0.6, or: 0.6 }; if (zone !== 'head' && heat > 0.15) trap += dt;
        if (trap > 1.5) { cat.face = { pu: 1 }; cat.set('belly', 9); cat.limbs = {}; yield 0.35; sound.play('mrrp'); cat.set('grab', 17); cat.kick = 1; talk('trap', true); env.grabbed = 1.5; yield* hold(1.5, () => { if (Math.random() < dt * 6) { sound.play('scuff'); cat.touch(petAt, tmp.set(rnd(-1, 1), 1, rnd(-1, 1)).normalize(), 0.7); } }); cat.kick = 0; cat.set('flop', 9); cat.face = {}; attention = you; yield 1.4; attention = null; trap = -4; joy = 2; lastPet = Math.max(lastPet, t - 0.4); }
      } else {
        const chin = zone === 'head' && petAt.y < cat.head.y - 0.1; cat.face = bliss ? { ol: 0, or: 0, sm: 1 } : { ol: 0.55, or: 0.55 };
        if (zone === 'head') { if (!settled && cat.pose !== 'sit') cat.set('sit', 8); cat.lean.lerp(tmp.set(px * 0.24, chin ? 0.05 : 0.045, 0.05), ease(6, dt)); cat.tilt = lerp(cat.tilt, clamp(-px * 70, -20, 20), ease(6, dt)); cat.limbs = chin ? { kp: 24 } : { kp: -7 }; }
        else { cat.lean.lerp(tmp.set(0, 0, 0), ease(5, dt)); cat.tilt = lerp(cat.tilt, 0, ease(5, dt)); cat.limbs = { kp: 10, ...(cat.pose === 'sit' ? { my: 0.05 } : {}) }; if (!settled && zone === 'hips' && heat > 0.25) cat.set('arch', 8); }
        if (joy > 1.6 && joy - dt * 2 <= 1.6) talk('pet');
        if (joy > 5.2 && !settled) { cat.limbs = {}; cat.lean.set(0, 0, 0); cat.tilt = 0; cat.set('flop', 8); sound.play('thud', 0.6); yield 0.55; cat.set('belly', 7); yield 0.5; rolled = true; lastPet = Math.max(lastPet, t - 0.5); }
        if (settled === 'loaf' && joy > 3) cat.knead = 1;
      }
      yield;
    }
    cat.lean.set(0, 0, 0); cat.tilt = 0; cat.limbs = {}; cat.knead = 0;
    if (settled === 'sleep') { cat.face = {}; const e = t + rnd(12, 30); while (t < e) yield 1; return; }
    if (calmPetTime >= 1.6 && needs.v.safe < 0.45 && needs.v.rest < 0.88 && t - lastSlowBlink >= 22 && !string.on && cat.startle < 0.15 && spamCount < 3) {
      yield* calmSlowBlink();
      yield 0.5;
      return;
    }
    if (joy > 1.8) { memory?.observe('pet', 'pet', { amount: 0.2 }); cat.face = { ol: 1, or: 0, sm: 1 }; attention = you; yield 0.8; cat.face = {}; talk('more'); sound.play('mrrp'); if (!rolled && !settled) { cat.limbs = { frx: -0.1, fry: 0.75, frz: 0.62 }; yield 0.45; cat.limbs = { frx: -0.1, fry: 0.6, frz: 0.66 }; yield 0.35; cat.limbs = {}; } yield* slowBlink(); yield 1.6; } else { attention = you; cat.face = {}; yield 1.6; }
  }
  /** You went away and came back. */
  function* back() {
    inBox = false; box.squash = 0; if (Math.random() < 0.6 || env.night > 0.6) { mug.fallen(); spot = PERCH.table; cat.pos.set(spot.x, spot.y, spot.z); cat.yaw = 0.5; cat.set('sit'); cat.limbs = { frx: -0.08, fry: 0.42, frz: 0.42 }; cat.snap(); attention = you; cat.face = { pu: 1 }; yield 1.3; talk('back', true); yield 0.5; cat.limbs = {}; yield 1.2; attention = null; cat.gaze = V(-3.5, 2.6, -1); yield 1.8; cat.gaze = you(); yield 1.6; }
    else { spot = null; cat.pos.set(cam.position.x * 0.8, 0, 4.6); cat.yaw = 0; cat.set('sit'); cat.snap(); attention = you; env.close = 1; cat.face = { pu: 1 }; yield 1.5; sound.play('mrrp'); talk('back', true); yield 2; env.close = 0; }
  }

  /** Left to himself. Whatever he did lately, he is less likely to do again. */
  const ACTS = {
    sit: { w: 2, f: () => sit() }, blep: { w: 2, f: () => sit('blep') }, love: { w: 1.1, f: () => sit('love') }, ghost: { w: 0.7, f: () => sit('ghost') }, wash: { w: 1.8, f: wash }, loaf: { w: 2, f: loaf }, window: { w: 1.6, f: window_ }, tail: { w: 0.8, f: tail }, plant: { w: 1.1, f: plant },
    nap: { w: () => 14 * needs.v.rest ** 2 * (engaged < 0.15 ? 1 : 0.35) * (1 + env.night * 0.5), f: () => nap() }, mug: { w: () => (env.focusing ? 0 : mug.state === 'home' ? (mug.knocks ? 1.7 : 6) : 0), f: knock }, zoom: { w: () => (env.still ? 0 : 0.8 + env.night * 0.5), f: zoom }, glass: { w: 1.2, f: glass }, box: { w: () => (box.here && !box.held ? 2.2 : 0), f: () => boxed(false) },
    ...play.acts,
    sillGlance: { w: () => (!sillGlanced && !env.visitor && !env.bird && memory?.shouldGlanceAtSill?.() && t - lastMemoryRecall > 180 ? 1.8 : 0), f: sillGlance },
    windowReflection: { w: () => (env.night > 0.65 && !env.visitor && !env.bird && !env.focusing ? 0.55 : 0), f: windowReflection },
    figureInvestigate: { w: () => (env.glow.y < 1.2 && !env.focusing ? 0.5 : 0), f: figureInvestigate },
    trick: { w: () => (dream.wear ? 2 : 0), f: tricks.trick },
  };
  /** Making up his mind shows: he looks up, has the thought, and then goes. */
  const minded = (f) => function* () { if (cat.pose !== 'sleep' && !air) { const { x, y, z } = cat.pos; attention = null; cat.gaze = V(x * 0.6 - 1.2, y + 3.4, z + 2.2); cat.face = { pu: 0.6 }; yield 0.9; cat.gaze = null; cat.face = {}; yield 0.15; } yield* f(); };
  const want = (n) => { const a = ACTS[n]; return typeof a.w === 'function' ? a.w() : a.w; }, fresh = (n, s) => t - (did[n] ?? -999) > s;
  /** What he can do about a need right now, not counting what he has only just tried. */
  const ways = (k) => NEEDS[k].ways.filter((n) => (k === 'rest' || ((n === 'eat' || want(n) > 0) && fresh(n, (n === 'eat' && dish.low) || (n === 'drink' && bowl.low) ? 150 : 45))));
  const storyCtx = () => {
    const behindChair = yarn.pos.x > 1.7 && yarn.pos.z < -0.4;
    const nearEdge = yarn.pos.x < -1.9 || yarn.pos.x > 2.8 || yarn.pos.z < -0.95 || yarn.pos.z > 3.2;
    return {
      focus: !!env.focusing,
      asleep: cat.pose === 'sleep',
      inBox,
      tired: needs.tired,
      company: needs.v.company,
      idle: env.idle,
      engaged,
      acknowledged: env.idle < 2.0,
      mugHome: mug.state === 'home',
      sillReady: shelf.sill().length > 2 && !shelf.downed().length,
      yarnHeld: !!yarn.held,
      yarnHidden: !yarn.held && (behindChair || nearEdge),
      yarnReachable: !yarn.held && !yarn.carried && yarn.pos.x > -2.3 && yarn.pos.x < 3.1 && yarn.pos.z > -1.35 && yarn.pos.z < 3.6,
      yarnKey: `${Math.round(yarn.pos.x * 4)},${Math.round(yarn.pos.z * 4)}`,
    };
  };
  function* storyRun(id) {
    try {
      let res = stories.advance(t, storyCtx(), false);
      if (res.state !== 'active') return;
      if (id === 'missingYarn') {
        // Step 1: search under the armchair
        yield* go(1.45, -0.45, { v: 1.05, max: 6 });
        yield* face(facing(2.4, -1.0));
        cat.set('crouch', 10); cat.gaze = V(2.4, 0.25, -1.0); cat.face = { pu: 0.9 };
        yield 1.8;
        res = stories.advance(t, storyCtx(), true);
        if (res.state !== 'active') return;
        // Step 2: pause & think
        cat.set('sit', 8); cat.gaze = V(1.0, 2.2, 1.0); cat.tilt = 10;
        yield 1.2; cat.tilt = 0;
        res = stories.advance(t, storyCtx(), true);
        if (res.state !== 'active') return;
        // Step 3: check the box if present
        if (box.here) {
          yield* go(clamp(box.pos.x - box.spec.w * 0.5 - 0.65, -2.0, 2.8), clamp(box.pos.z, -0.9, 3.0), { v: 1.1, max: 6 });
          yield* face(facing(box.pos.x, box.pos.z));
          cat.gaze = V(box.pos.x, 0.4, box.pos.z); yield 1.4;
        }
        res = stories.advance(t, storyCtx(), true);
        if (res.state !== 'active') return;
        // Step 4: resolve yarn
        const ctx = storyCtx();
        if (ctx.yarnHeld) {
          stories.advance(t, ctx, false);
          attention = you; cat.face = { pu: 1 }; sound.play('mrrp'); yield 1.2;
          return;
        }
        if (ctx.yarnReachable) {
          yield* go(clamp(yarn.pos.x, -2.0, 2.8), clamp(yarn.pos.z, -0.9, 3.1), { v: 1.25, near: 0.65, max: 6 });
          yield* face(facing(yarn.pos.x, yarn.pos.z));
          reach(yarn.pos, 'fr', 0.12); yield 0.16; reach(yarn.pos, 'fr'); sound.play('mrrp'); yield 0.18; cat.limbs = {};
          stories.advance(t, storyCtx(), true);
          yield 1.0;
        } else {
          cat.limbs = { kw: 16 }; yield 0.6; cat.limbs = {};
          stories.advance(t, storyCtx(), false);
        }
      } else if (id === 'absurdNap') {
        yield* go(2.3, 0.72, { v: 0.95, max: 6 });
        stories.advance(t, storyCtx(), true);
        cat.set('loaf', 5); cat.face = { ol: 0.25, or: 0.25 };
        yield 4.5;
        stories.advance(t, storyCtx(), true);
        cat.face = {};
      } else if (id === 'rugInspect') {
        yield* go(0.25, 0.95, { pose: 'stalk', v: 0.75, max: 6 });
        cat.set('crouch', 9); cat.gaze = V(0.35, 0.02, 1.3); yield 1.4;
        res = stories.advance(t, storyCtx(), true);
        if (res.state !== 'active') return;
        reach(V(0.35, 0.05, 1.3), 'fr', 0.1); yield 0.18; reach(V(0.35, 0.05, 1.3), 'fr'); yield 0.18; cat.limbs = {};
        yield 1.0;
        stories.advance(t, storyCtx(), true);
      } else if (id === 'offerGift') {
        stories.advance(t, storyCtx(), true);
        yield* play.gift();
        stories.advance(t, storyCtx(), true);
      } else if (id === 'safeShelf') {
        yield* up('bench');
        res = stories.advance(t, storyCtx(), true);
        if (res.state !== 'active') return;
        cat.set('sit', 8); cat.gaze = V(-0.35, 1.2, -2.5); yield 2.5;
        stories.advance(t, storyCtx(), true);
      } else if (id === 'attentionSeek') {
        let ack = false;
        const waitAck = function* (secs) {
          for (let k = 0; k < secs; k += dt) {
            if (env.idle < 1.0) { ack = true; return; }
            yield;
          }
        };
        const ackCtx = () => ({ ...storyCtx(), acknowledged: ack || env.idle < 2.0 });
        // Step 1: sit nearby facing human
        yield* go(clamp(cam.position.x * 0.7, -1.2, 1.2), 2.8, { v: 1.0, max: 6 });
        yield* face(facing(cam.position.x, cam.position.z));
        cat.set('sit', 8); attention = you; yield* waitAck(2.0);
        res = stories.advance(t, ackCtx(), true);
        if (res.state !== 'active') return;
        // Step 2: gentle chirp / paw lift
        sound.play('mew'); cat.limbs = { frx: -0.1, fry: 0.72, frz: 0.45 }; yield* waitAck(1.6); cat.limbs = {};
        res = stories.advance(t, ackCtx(), true);
        if (res.state !== 'active') return;
        // Step 3: stare at mug without pushing, then stop (never escalates)
        if (mug.state === 'home') {
          yield* up('table'); yield* face(facing(mug.group.position.x, mug.group.position.z));
          cat.gaze = mug.group.position; attention = null; yield* waitAck(2.2);
        }
        stories.advance(t, ackCtx(), true);
      }
    } finally {
      cat.limbs = {};
      cat.face = {};
      cat.tilt = 0;
      attention = null;
      if (stories.active?.id === id) stories.interrupt('ended', t);
    }
  }

  function choose() {
    if (!first) { first = true; tell('choice', { did: 'mug', by: 'habit', why: 'He always starts with the mug.' }); return start('mug', knock, IDLE); }
    if (inBox) return start('boxout', function* () { yield* down(0, 3); }, IDLE);
    // He has just worked something out, and it can't wait.
    const news = dream.takeNews(); if (news) { tell('choice', { did: news.done ? 'won' : 'aha', by: 'dream', why: news.done ? 'That was the last piece.' : 'Something about his dream just made sense.' }); return news.done ? start('won', tricks.won, BOX) : start('aha', () => tricks.aha(news.say), IDLE); }
    // The body goes first. His brain gets a say in how, if it had the same thing in mind.
    const need = needs.urgent, can = need ? ways(need) : [];
    if (can.length && Math.random() < 0.9) {
      const wish = brain.takeWish(), agreed = wish && can.includes(wish.act), n = agreed ? wish.act : pick(can); if (wish && !agreed) brain.holdWish(wish);
      tell('choice', { did: n, by: 'body', wish: wish?.why ?? wish?.idea, why: `${NEEDS[need].why}${agreed ? ' His brain said so too.' : wish ? ' Whatever his brain had planned can wait.' : ''}` }); if (agreed && wish.why && t - words > 7) { words = t; speak(null, wish.why); } return start(n, ACTS[n].f, IDLE);
    }
    if (env.bird && t - (did.window ?? -99) > 25) { tell('choice', { did: 'window', by: 'room', why: 'There is a bird.' }); return start('window', window_, IDLE); }
    // Quiet company keeps multi-step stories off; otherwise resume after nap or check the 10–25m story window.
    if (!env.focusing) {
      const ctxS = storyCtx();
      const st = stories.tryResumeAfterNap(t, ctxS) ?? stories.maybeStart(t, ctxS);
      if (st) { tell('choice', { did: st.id, by: 'story', why: `He got an idea for a little errand (${st.id}).` }); return start('story', () => storyRun(st.id), IDLE); }
    }
    // His brain was taught before the yarn, the records and the figures came, so now and then the room decides.
    if (!dream.done && t > lesson && Math.random() < 0.5 && needs.tired < 0.5) { tell('choice', { did: 'try', by: 'dream', why: `Today he wants to ${dream.it.goal}.` }); return practice(); }
    const lure = Object.keys(play.acts).map((n) => [n, want(n) * needs.pull(n) * clamp((t - (did[n] ?? -99)) / 130, 0, 1)]).filter((x) => x[1] > 0.3);
    if (brain.on && !brain.full && lure.length && Math.random() < 0.34) { let k = Math.random() * lure.reduce((s, x) => s + x[1], 0); for (const [n, w] of lure) { k -= w; if (k <= 0) { tell('choice', { did: n, by: 'room', why: 'Something in the room caught his eye.' }); return start(n, ACTS[n].f, IDLE); } } }
    // If he has made up his own mind, that is what happens.
    const wish = brain.takeWish(); if (wish?.beats) { show(wish); tell('choice', { did: wish.lesson ? 'try' : 'plan', by: 'brain', beats: wish.beats, wish: wish.idea, why: wish.lesson ? `Today he wants to ${dream.it.goal}, and his brain thought of a way to try.` : wish.rated ? 'You liked this one before, so he is doing it again.' : 'His brain had an idea of its own.' }); return inventInternal(wish); }
    const a = wish && ACTS[wish.act], able = a && (wish.act === 'nap' || want(wish.act) > 0) && fresh(wish.act, 40) && (needs.pull(wish.act) > 0.35 || needs.tired < 0.5);
    if (able) { tell('choice', { did: wish.act, by: 'brain', wish: wish.why, why: wish.why ? `He wanted to, because “${wish.why}”` : 'He wanted to.' }); if (wish.why && t - words > 7) { words = t; speak(null, wish.why); } return start(wish.act, minded(a.f), IDLE); }
    const gone = wish ? ` He’d wanted something else${wish.why ? ` (“${wish.why}”)` : ''}, but ${!a || !fresh(wish.act, 40) ? 'he’s only just done that' : want(wish.act) > 0 ? 'he’s too worn out for it' : 'the moment passed'}.` : '';
    const present = {
      mugHome: mug.state === 'home',
      box: !!box.here,
      boxHeld: !!box.held,
      yarn: yarn.pos.x > -2.1 && yarn.pos.x < 3 && yarn.pos.z > -1.15 && yarn.pos.z < 3.6,
      yarnHeld: !!yarn.held,
      sillReady: shelf.sill().length > 2 && !shelf.downed().length,
      musicOn: !!env.music.on,
      vacuumOut: !!vacuum.out,
      vacuumRests: !!vacuum.rests,
      moth: !!env.moth,
      wetOrSnow: !!(env.weather?.wet || env.weather?.now?.snow > 0.3),
      bird: !!env.bird,
      visitor: !!env.visitor?.visible,
    };
    const candidates = Object.keys(ACTS).map((n) => ({ act: n, baseWeight: want(n), pull: needs.pull(n) }));
    const recent = Object.fromEntries(Object.keys(ACTS).map((n) => [n, t - (did[n] ?? -60)]));
    const chosen = selectIntention({
      candidates,
      present,
      focus: !!env.focusing,
      tired: needs.tired,
      still: !!env.still,
      dream,
      recent,
      memory,
      canGlanceSill: !sillGlanced && !!memory?.shouldGlanceAtSill?.() && t - lastMemoryRecall > 180,
      recallCooldown: !!(memory?.likesYarn?.() && t - lastMemoryRecall < 180),
    });
    const picked = chosen.act;
    if (picked === 'gift' && memory?.likesYarn?.()) lastMemoryRecall = t;
    tell('choice', { did: picked, by: 'chance', why: `${needs.v[needs.most] > 0.45 ? `${NEEDS[needs.most].why} That` : 'How he feels'} made some things likelier than others.${gone}`, wish: wish?.why, odds: chosen.odds });
    start(picked, ACTS[picked]?.f ?? (() => sit()), IDLE);
  }

  return {
    get name() { return now?.name; }, get inBox() { return inBox; }, get asleep() { return cat.pose === 'sleep'; }, get engaged() { return engaged; }, get mood() { return mood(); }, get jumpTarget() { return jumpTarget; }, attention: att, stories,
    stageStory(id) { if (stories.active) stories.interrupt('restage', t); const s = stories.startStory(id, t, storyCtx()); if (!s) return null; start('story', () => storyRun(id), IDLE); return s; },
    do(n) { start(n, { hello, back, won: tricks.won, lesson: function* () { yield 0; practice(); }, ...Object.fromEntries(Object.entries(ACTS).map(([k, a]) => [k, a.f])) }[n], n === 'hello' || n === 'back' ? SCENE : IDLE); }, get tired() { return needs.tired; },
    /** A hand on the fur: where, which way it moves, and which part of him. */
    pet(point, move, part, amount, opts = {}) {
      if (!opts.keyboard && t - lastPet > 0.35) {
        if (t - lastPetDownAt < 0.45) spamCount = Math.min(6, spamCount + 1);
        else spamCount = Math.max(0, spamCount - 1);
        lastPetDownAt = t;
      } else if (opts.keyboard) spamCount = 0;
      petAt.copy(point); zone = part; heat = clamp(heat + amount); engaged = clamp(engaged + amount * 0.4); lastPet = t;
      att.set({ id: 'pet', kind: 'direct', pos: point, priority: ATT_PRIORITY.DIRECT, ttl: 1.5, reason: 'pet' }, t);
      if (t - lastTouch > 0.03) { lastTouch = t; cat.touch(point, move, 0.95); }
      if (heat > 0.2 && (!now || now.level < PET) && !air && cat.pos.z < 5.8) { brain.invalidate?.(); start('pet', petted, PET); }
    },
    newBox() { brain.invalidate?.(); engaged = 1; if (now?.level === SCENE) { later = true; return; } if (inBox) { inBox = false; cat.pos.y = 0; } start('boxed', () => boxed(true), BOX); },
    noBox() { brain.invalidate?.(); huff = t; needs.scare(0.1); if (inBox || now?.name === 'boxed') { inBox = false; box.squash = 0; if (!air) cat.pos.y = 0; queued = null; if (!air) start('sit', function* () { cat.startle = 1; cat.set('stand'); attention = you; yield 1; sound.play('meow'); cat.face = { mo: 1 }; yield 0.6; cat.face = {}; cat.set('sit'); yield 2; }, IDLE); } },
    /** Somebody put the mug back on the table. He takes it personally. */
    mugBack() { brain.invalidate?.(); engaged = 1; if (now?.level === IDLE && !inBox) start('mug', knock, IDLE); else did.mug = -99; },
    /** Do this next, now if he can, or right after this. */
    invent(plan) {
      if (air || (now && now.level !== IDLE)) { nextPlan = plan; return 'later'; }
      tell('choice', { did: plan.lesson ? 'try' : 'plan', by: 'you', beats: plan.beats, why: 'You asked him for an idea. This one is all his.' });
      inventInternal(plan);
      return true;
    },
    get queuedPlan() { return !!nextPlan; },
    get busy() { return !!now && now.level !== IDLE; },
    /** The yarn was thrown, or a treat was, or you picked something up to look at. */
    yarn() { engaged = 1; if (zonked && cat.pose === 'sleep') return; if (!now || now.level < STRING) start('yarn', play.yarnplay, STRING); },
    treat() { engaged = 1; if (now?.name !== 'treat' && (now?.level ?? 0) < BOX) start('treat', play.treat, STRING); else if (now?.name !== 'treat') hungry = true; },
    /** Somebody filled a bowl. */
    dinner() { engaged = Math.max(engaged, 0.5); if (now?.name !== 'eat' && (!now || now.level === IDLE) && !inBox && !air && (cat.pose !== 'sleep' || needs.v.food > 0.5)) start('eat', play.eat, LOOK); },
    water() { engaged = Math.max(engaged, 0.5); if (now?.name !== 'drink' && (!now || now.level === IDLE) && !inBox && !air && cat.pose !== 'sleep') start('drink', play.drink, LOOK); },
    /** The vacuum has started. This needs dealing with. */
    vacuum() { needs.scare(0.12); engaged = Math.max(engaged, 0.5); if ((now?.level ?? 0) <= LOOK && now?.name !== 'crumb' && !inBox && cat.pose !== 'sleep') start('crumb', play.crumb, LOOK); }, get riding() { return spot === RIDE; },
    peek() { engaged = clamp(engaged + 0.4); if (cat.pose !== 'sleep' && (!now || now.level < LOOK) && !air) start('peek', play.peek, LOOK); },
    boop() { if (air || now?.level === SCENE || cat.pose === 'sleep') return; engaged = clamp(engaged + 0.4); if ((now?.level ?? 0) <= PET) start('boop', boop, PET); },
    five(side) { if (air || now?.level === SCENE || cat.pose === 'sleep' || spot) return false; engaged = clamp(engaged + 0.4); if ((now?.level ?? 0) <= PET) start('five', () => five(side), PET); return true; },
    trick() {
      if (air || now?.level > LOOK || cat.pose === 'sleep' || !dream.wear) return false;
      engaged = clamp(engaged + 0.4);
      start('trick', tricks.trick, LOOK);
      return true;
    },
    breaktime() {
      if (air) return;
      engaged = 1;
      start('breaktime', function* () {
        if (cat.pose === 'sleep') { cat.set('stretch', 6); yield 1.4; }
        yield* glass(true);
        talk('breaktime', true);
      }, SCENE);
    },
    /** Pose for a picture, or get caught doing whatever this is. */
    photo(click) { if (!air && (now?.level ?? 0) <= PET && cat.pose !== 'sleep' && !inBox && cat.pos.z < 4 && spot !== RIDE) start('photo', () => pose(click), PET); else click(cat.pose === 'sleep' ? 'sleep' : inBox ? 'box' : spot === RIDE ? 'ride' : now?.name === 'hunt' ? 'hunt' : 'asis'); },
    thunder(near) { needs.scare(0.1 + near * 0.5); if (air) return; if ((now?.level ?? 0) <= LOOK && t - (did.thunder ?? -99) > 30) start('thunder', () => thunder(near), LOOK); else cat.startle = Math.max(cat.startle, near * 0.7); },
    poke() { if (cat.pose === 'sleep') { cat.face = { ol: 0.35 }; } },
    /** Something over there made a noise. */
    heard(x, y, z) { const p = V(x, y, z); att.set({ id: 'heard', kind: 'curiosity', pos: p, priority: ATT_PRIORITY.CURIOSITY, ttl: 2.6, reason: 'noise' }, t); if (now?.level !== IDLE || inBox || air || cat.pose === 'sleep') return; start('heard', function* () { attention = null; cat.gaze = p; cat.face = { pu: 0.9 }; yield 1.5; cat.face = {}; attention = you; yield 1.1; }, LOOK); },
    lampOff() { huff = t; needs.scare(0.08); talk('lamp', true); if (now?.level === IDLE) { cat.startle = 0.5; } },
    update(step_, time) {
      dt = step_; t = time; heat = Math.max(0, heat - dt * 0.55); engaged = Math.max(0, engaged - dt / 90); if (string.on) engaged = 1;
      const asleep = cat.pose === 'sleep'; needs.update(dt, { asleep, doing: now?.name }); dream.update(dt); if (needs.spent) zonked = true; else if (needs.v.rest < 0.7) zonked = false; cat.tired = needs.tired;
      if (t - lastPet > 2.5) purr = Math.max(0, purr - dt * 0.25); cat.purr = purr; env.purr = purr;
      if (string.on && !zonked && now?.name !== 'hunt' && (now?.level ?? 0) < STRING + (inBox ? 2 : 0)) start('hunt', hunt, inBox ? BOX + 0.5 : STRING);
      if (queued && !air) { const q = queued; queued = null; start(...q); }
      if (!now && later) { later = false; if (box.here) start('boxed', () => boxed(true), BOX); }
      if (!now && hungry) { hungry = false; if (treats.list.length) start('treat', play.treat, STRING); }
      if (!now && !air && nextPlan) {
        const p = nextPlan;
        nextPlan = null;
        show(p);
        tell('choice', { did: p.lesson ? 'try' : 'plan', by: 'you', beats: p.beats, why: 'You asked him for an idea, and he finished what he was doing first.' });
        inventInternal(p);
      }
      if (wonAt !== null && dream.done && t - wonAt > 80 && !now && dream.won.length < Object.keys(DREAMS).length) {
        wonAt = null;
        onNextDream();
      }
      if (!now) choose();
      // Whatever happens, he is never left standing on nothing.
      if (!air && !spot && !inBox && cat.pos.y > 0 && now?.level !== SCENE) cat.pos.y = Math.max(0, cat.pos.y - dt * 4);
      if (spot === RIDE && !air) { cat.pos.set(vacuum.x, vacuum.y, vacuum.z); cat.yaw = wrap(cat.yaw + vacuum.turned); }
      if (inBox && box.here) {
        const inset = box.spec.kind === 'huge' ? -0.24 : box.spec.kind === 'box' ? -0.06 : 0; cat.pos.x = box.pos.x + Math.sin(cat.yaw) * inset; cat.pos.z = box.pos.z + Math.cos(cat.yaw) * inset; const v = Math.hypot(box.vel.x, box.vel.z);
        if (v > 0.9) { busyEyes = 0.6; engaged = 1; if (!env.rode) { env.rode = true; talk('ride', true); } } if (busyEyes > 0) { busyEyes -= dt; cat.face = { ...cat.face, pu: 1, er: 0.75, ol: 1, or: 1, to: 0 }; if (busyEyes <= 0) cat.face = {}; }
        cat.tilt = lerp(cat.tilt, clamp(box.vel.x * 5, -16, 16), ease(8, dt));
      }
      cat.bulk = null;
      if (!inBox && !air && !spot) {
        let best = 0.85;
        if (box.here) {
          const d = Math.hypot(cat.pos.x - box.pos.x, cat.pos.z - box.pos.z) - box.spec.w * 0.72;
          if (d < best) { best = d; cat.bulk = [box.pos.x, box.pos.z, box.spec.w * 0.72, box.y + box.spec.h + 0.12]; }
        }
        for (const [bx, bz, r] of BLOCKS) {
          const d = Math.hypot(cat.pos.x - bx, cat.pos.z - bz) - r;
          if (d < best) { best = d; cat.bulk = [bx, bz, r + 0.1, 0.95]; }
        }
      }
      // Arbitrate optional curiosity vs direct/activity attention; release missing targets immediately.
      if (env.bird) att.set({ id: 'bird', kind: 'curiosity', pos: env.bird, priority: ATT_PRIORITY.CURIOSITY, ttl: 1.5, reason: 'bird' }, t); else att.release('bird');
      if (env.visitor && env.visitor.visible && env.visitor.kind !== 'bird') {
        if (env.visitor.kind === 'cat') {
          if (env.visitor.phase === 'ear_cue' && canNoticeVisitor() && env.visitor.focus) {
            att.set({ id: 'orangeCat', kind: 'curiosity', pos: env.visitor.focus, priority: ATT_PRIORITY.CURIOSITY, ttl: 1.5, reason: 'orangeCat' }, t);
          } else if (env.visitor.phase === 'climb' && canNoticeVisitor() && lastCatVisitId !== env.visitor.visitId) {
            lastCatVisitId = env.visitor.visitId;
            start('orangeCat', orangeCatScene, IDLE);
          }
          att.release('visitor');
        } else {
          att.release('orangeCat');
          if (canNoticeVisitor() && env.visitor.focus) {
            att.set({ id: 'visitor', kind: 'curiosity', pos: env.visitor.focus, priority: ATT_PRIORITY.CURIOSITY, ttl: 1.2, reason: env.visitor.kind }, t);
          } else att.release('visitor');
        }
      } else {
        att.release('visitor');
        if (now?.name !== 'orangeCat') att.release('orangeCat');
      }
      if (env.moth) att.set({ id: 'moth', kind: 'curiosity', pos: env.moth, priority: ATT_PRIORITY.CURIOSITY, ttl: 1.2, reason: 'moth' }, t); else att.release('moth');
      if (vacuum.snagging && now?.level === IDLE && cat.pose !== 'sleep') att.set({ id: 'vacuumYarn', kind: 'curiosity', pos: V(vacuum.x, 0.2, vacuum.z), priority: ATT_PRIORITY.CURIOSITY, ttl: 1.2, reason: 'vacuumYarn' }, t); else att.release('vacuumYarn');
      if (env.pointer && now?.level === IDLE && cat.pose !== 'sleep') att.set({ id: 'pointer', kind: 'curiosity', pos: env.pointer, priority: ATT_PRIORITY.IDLE, ttl: 0.6, reason: 'pointer' }, t); else att.release('pointer');
      if (t - lastPet > 1.8) { spamCount = Math.max(0, spamCount - dt * 0.5); att.release('pet'); }
      const curAtt = att.update(t);
      if (attention) cat.gaze = attention();
      else if (!cat.gaze && curAtt && cat.pose !== 'sleep') cat.gaze = curAtt.pos;
      cat.attentionStage = curAtt ? att.weights(t) : null;
      if (typeof wait === 'number') { wait -= dt; if (wait > 0) return; wait = null; } else if (typeof wait === 'function') { if (!wait()) return; wait = null; }
      const r = now.gen.next(); if (r.done) { did[now.name] = t; ended(now); now = null; attention = null; } else wait = r.value ?? null;
    },
  };
}
