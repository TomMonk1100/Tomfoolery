/**
 * Things Theo does with what is lying around: yarn, biscuits, the figures on the
 * sill, the records and your armchair. Same rules as theo-mind.js, which lends
 * him his legs: yield a number to wait that long, or nothing to wait one frame.
 */
import * as T from './three.js';
import { BOWL } from './bowl.js';
import { DISH } from './dish.js';
import { clamp, pick, rnd } from './util.js';

const V = (...a) => new T.Vector3(...a);

export function makeHabits(h) {
  const { cat, env, sound, yarn, treats, shelf, bowl, dish, needs, vacuum, board, go, face, up, leap, down, step, facing, reach, hold, grip, talk, slowBlink, attend } = h, you = () => h.cam.position, dt = () => h.dt();
  const mouth = () => V(cat.head.x + Math.sin(cat.yaw) * 0.4, cat.head.y - 0.13, cat.head.z + Math.cos(cat.yaw) * 0.4);
  const far = (p) => Math.hypot(p.x - cat.pos.x, p.z - cat.pos.z), inReach = (p) => p.x > -2.1 && p.x < 3 && p.z > -1.15 && p.z < 3.6;
  let fed = 0, fedAt = -99;

  /** After something that moves, for as long as it is worth it. */
  function* after(p, near, s = 4) { cat.set('stand', 12); for (let k = 0; k < s && far(p) > near; k += dt()) { cat.gaze = p; cat.run = far(p) > 1.1; step(clamp(p.x, -2.1, 2.9), clamp(p.z, -1.1, 3.4), cat.run ? { run: true, v: 3.3 } : { v: 1.5 }); yield; } cat.speed = 0; cat.run = false; }

  function* yarnplay() {
    if (h.grounded()) yield 0; else yield* down(yarn.pos.x, yarn.pos.z);
    attend(null); cat.face = { pu: 1, ef: 1 }; cat.gaze = yarn.pos; sound.play('mrrp'); let told = false; const rounds = Math.round(rnd(3, 6));
    for (let i = 0; i < rounds; i++) {
      while (yarn.held) { cat.gaze = yarn.pos; cat.set('crouch', 10); cat.wiggle = 0.6; yield; } cat.wiggle = 0;
      yield* after(yarn.pos, 0.62); if (far(yarn.pos) > 0.9) continue; yield* face(facing(yarn.pos.x, yarn.pos.z)); cat.gaze = yarn.pos;
      if (i === rounds - 1) break;
      if (Math.random() < 0.45) { cat.set('crouch', 14); cat.wiggle = 1; yield rnd(0.4, 0.8); cat.wiggle = 0; } else yield 0.12;
      if (far(yarn.pos) > 0.95 || yarn.held) continue;
      const side = Math.random() < 0.5 ? 'fr' : 'fl'; reach(yarn.pos, side, 0.16); yield 0.1; reach(yarn.pos, side); const a = cat.yaw + rnd(-0.7, 0.7), v = rnd(1.8, 3.3); let x = Math.sin(a) * v, z = Math.cos(a) * v; if (yarn.pos.x + x * 0.6 > 2.9 || yarn.pos.x + x * 0.6 < -2) x *= -1; if (yarn.pos.z + z * 0.6 > 3.3 || yarn.pos.z + z * 0.6 < -1) z *= -1; yarn.push(x, z, 0.8); yield 0.1; cat.limbs = {}; if (!told) { told = true; talk('yarn'); }
    }
    if (far(yarn.pos) < 1 && !yarn.held) {
      // Got it. Onto his side, all four feet, no mercy.
      cat.set('grab', 13); cat.kick = 1; cat.gaze = null; const a = V(), at = yarn.pos.clone(); yarn.carried = () => at; let s = 0;
      try { yield* hold(rnd(1.8, 2.8), () => { s += dt(); at.lerp(grip(a, 0.52), 1 - Math.exp(-dt() * 14)); cat.kick = Math.sin(s * 3) > -0.3 ? 1 : 0; if (s % 0.3 < dt()) sound.play('scuff'); if (yarn.held) yarn.carried = null; }); } finally { yarn.carried = null; cat.kick = 0; }
      yarn.push(Math.sin(cat.yaw) * 0.9, Math.cos(cat.yaw) * 0.9, 0.2); cat.set('flop', 9); attend(you); talk('yarnwon'); h.onOutcome?.('play', 'yarn'); yield 2.2;
    } else { cat.set('sit', 8); attend(you); if (rounds >= 3) h.onOutcome?.('play', 'yarn'); yield 1.5; }
  }

  /** He carries it to you in his teeth. This is a very great honour. */
  function* gift() {
    if (!inReach(yarn.pos)) return; if (!h.grounded()) yield* down(yarn.pos.x, yarn.pos.z); attend(null); cat.gaze = yarn.pos; yield* go(yarn.pos.x, yarn.pos.z, { near: 0.5 }); if (far(yarn.pos) > 0.9) return; yield* face(facing(yarn.pos.x, yarn.pos.z));
    cat.limbs = { ky: 0.42, kz: 0.6, kp: -28 }; cat.face = { mo: 0.6 }; yield 0.45; if (yarn.held) return; yarn.carried = mouth; sound.play('soft', 0.5); cat.limbs = { tp: 74, tc: 6 }; cat.face = { mo: 0.35, ol: 0.8, or: 0.8 };
    try { cat.gaze = null; attend(you); yield* go(clamp(h.cam.position.x * 0.8, -1.3, 1.3), 3.5, { max: 9 }); yield* face(facing(h.cam.position.x, h.cam.position.z)); cat.set('sit', 8); yield 1; } finally { yarn.carried = null; }
    cat.face = {}; yarn.push(Math.sin(cat.yaw) * 0.5, 0.5, 0.1); cat.limbs = {}; yield 0.5; talk('gift', true); sound.play('mrrp'); cat.tilt = 9; yield 2.4; cat.tilt = 0; yield* slowBlink(); yield 2;
  }

  function* treat() {
    attend(null); cat.face = { pu: 1, ef: 1 }; if (treats.list[0]) cat.gaze = treats.list[0].o.position; if (cat.pose === 'sleep' || cat.pose === 'loaf') yield 0.25; let n = 0;
    while (treats.list.length) {
      const k = treats.list.reduce((a, b) => (far(a.o.position) < far(b.o.position) ? a : b)), p = k.o.position; cat.gaze = p; if (!h.grounded()) yield* down(p.x, p.z);
      yield* after(p, 0.58, 5); for (let s = 0; !k.down && s < 1.2; s += dt()) yield; yield* face(facing(p.x, p.z)); if (far(p) > 0.62) yield* after(p, 0.56, 1);
      cat.set('crouch', 10); cat.limbs = { ky: 0.36, kz: 0.6, kp: -40 }; yield 0.32; treats.eat(k); needs.meet('food', 0.1); n++; fed = h.time() - fedAt > 150 ? 1 : fed + 1; fedAt = h.time(); cat.gaze = null; cat.limbs = { ky: 0.5, kz: 0.56, kp: 6 };
      for (let i = 0; i < 4; i++) { cat.face = { mo: 0.55, ol: 0.15, or: 0.15, sm: 1 }; sound.play('crunch', 1 - i * 0.15); yield 0.13; cat.face = { mo: 0, ol: 0, or: 0, sm: 1 }; yield 0.13; }
      cat.limbs = {}; cat.face = { pu: 0.9 }; if (n === 1 && fed < 6) talk('treat');
    }
    if (fed >= 6) { fed = 0; attend(you); cat.set('sit', 7); cat.face = { ol: 0.3, or: 0.3, sm: 1 }; yield 0.9; talk('full', true); h.onOutcome?.('pet', 'treat'); cat.set('flop', 6); sound.play('thud', 0.8); yield 1.2; cat.set('belly', 6); yield 5; cat.face = {}; return; }
    if (n > 0) h.onOutcome?.('pet', 'treat');
    cat.set('sit', 9); attend(you); cat.lick = 1; for (let i = 0; i < 3; i++) { sound.play('lick'); yield 0.29; } cat.lick = 0;
    cat.face = { pu: 1 }; cat.limbs = { frx: -0.14, fry: 0.74, frz: 0.5 }; yield 0.9; cat.tilt = 10; sound.play('mew'); yield 1.6; cat.tilt = 0; cat.limbs = {}; cat.face = {}; yield 1.2;
  }

  /** One of the little people is too near the edge, in his opinion. */
  function* sill() {
    const all = shelf.sill().filter((f) => Math.abs(f.home[0] + 0.35) < 0.75); if (!all.length) return; env.focus = 0.6; const f = pick(all), p = f.o.position; yield* up('bench'); yield* face(facing(p.x, p.z)); cat.set('sit', 9); attend(null); cat.gaze = p; cat.face = { pu: 0.3 }; yield 1.1; attend(you); yield 1; talk('sill', true); attend(null); cat.gaze = p; yield 0.7;
    const at = V(); for (let i = 0; i < 2 && f.state === 'home'; i++) { at.copy(p); at.y += f.tall * 0.6; at.z += 0.05; reach(at, 'fr', 0.08); yield 0.2; reach(at, 'fr'); shelf.nudge(f, 0.02); sound.play('clack', 0.25); yield 0.14; cat.limbs = {}; attend(you); yield 0.9; attend(null); cat.gaze = p; yield 0.3; }
    if (f.state === 'home') { at.copy(p); at.y += f.tall * 0.6; at.z -= 0.02; reach(at, 'fr', 0.05); yield 0.16; shelf.knock(f, clamp((p.x - cat.pos.x) * 2, -0.6, 0.6) || 0.4); yield 0.2; cat.limbs = {}; }
    cat.face = { pu: 1, ef: 1 }; yield 1.1; attend(you); cat.face = { ol: 0.5, or: 0.5 }; h.smug(); talk('sillafter', true); yield 2.6; cat.face = {};
  }

  /** Nodding along by the record player, very nearly in time. */
  function* vibe() {
    if (!env.music.on) return;
    const pref = h.memory?.preferredRecord?.();
    if (pref !== null && pref !== undefined && env.music.side !== pref && Math.random() < 0.35) h.preferRecord?.(pref);
    yield* go(2.45, 0.35); yield* face(facing(h.cam.position.x, h.cam.position.z) + 0.25); cat.set('sit', 8); attend(null); cat.gaze = null; yield 0.8; talk('music'); const loafs = Math.random() < 0.4; if (loafs) cat.set('loaf', 6);
    for (let s = 0, long = rnd(14, 26); s < long && env.music.on; s += dt()) { const b = env.music.beat, bob = Math.exp(-b * 4.5) - 0.25, slow = Math.sin((s * Math.PI * env.music.tempo) / 120); cat.limbs = { kp: bob * 11, kr: slow * 7, wa: 20, ws: (env.music.tempo / 60) * Math.PI, my: bob * -0.012 }; cat.face = { ol: 0.18, or: 0.18, sm: 1 }; cat.lean.x = slow * 0.018; yield; }
    cat.lean.set(0, 0, 0); cat.limbs = {}; cat.face = {}; attend(you); yield env.music.on ? 1 : 2;
  }

  /** The armchair had it coming. */
  function* scratch() {
    yield* go(1.48, -0.58); yield* face(facing(1.86, -1.05)); attend(null); cat.gaze = V(1.86, 0.9, -1.05); cat.set('rear', 9); cat.face = { ol: 0.5, or: 0.5, ef: 0.4 }; yield 0.4; talk('scratch'); let was = -1;
    yield* hold(3, (k, s) => { const p = Math.sin(s * 11), q = Math.floor(s * 3.5); cat.limbs = { flx: 0.12, fly: 0.98 + p * 0.14, flz: 0.5, frx: -0.12, fry: 0.98 - p * 0.14, frz: 0.5 }; if (q !== was) { was = q; sound.play('scratch'); } });
    cat.limbs = {}; cat.set('stand', 10); yield 0.35; attend(you); cat.face = { pu: 1 }; yield 1.7; cat.set('sit', 8); cat.face = {}; attend(null); cat.gaze = V(-2, 3.4, 2); yield 2.4; attend(you); yield 1;
  }
  function* biscuits() { yield* up(pick(['chair', 'chair', 'bench'])); yield* face(h.home()); cat.set('loaf', 6); attend(null); cat.gaze = null; yield 0.9; talk('biscuits'); cat.knead = 1.5; cat.face = { ol: 0.1, or: 0.1, sm: 1 }; yield* hold(rnd(7, 12), () => { h.purr(); }); cat.knead = 0; cat.face = {}; attend(you); yield* slowBlink(); yield rnd(2, 5); }
  function* itch() { if (h.grounded()) yield* go(rnd(-1.2, 1.5), rnd(0.7, 1.9)); yield* face(rnd(-0.6, 0.6)); cat.set('sit', 8); attend(null); cat.gaze = null; yield 0.7; for (let i = 0; i < 2; i++) { cat.tilt = -20; cat.face = { ol: 0, or: 0.2, sm: 1, er: 0.6 }; yield* hold(1.2, (k, s) => { const w = Math.sin(s * 40); cat.limbs = { lrx: -0.27, lry: 0.72 + w * 0.05, lrz: 0.2 + w * 0.04, kp: 10, kw: -10 }; if (s % 0.14 < dt()) sound.play('scuff'); }); cat.limbs = {}; cat.tilt = 0; cat.face = { pu: 0.8 }; yield 0.7; } attend(you); cat.face = {}; yield 1.6; }
  function* sneeze() { if (h.grounded()) yield* go(rnd(-1.2, 1.4), rnd(0.8, 1.9)); yield* face(facing(h.cam.position.x, h.cam.position.z)); cat.set('sit', 8); attend(you); yield 1; attend(null); for (let i = 0; i < 2; i++) { cat.face = { ol: 0.3, or: 0.3, mo: 0.3 + i * 0.3 }; cat.limbs = { kp: -8 - i * 9 }; yield 0.42; } cat.face = { ol: 0, or: 0, sm: -1 }; cat.limbs = { kp: 30, kz: 0.3 }; cat.puff = 0.5; sound.play('sneeze'); yield 0.22; cat.limbs = {}; cat.puff = 0; cat.face = { pu: 1 }; attend(you); yield 1.2; talk('sneeze'); yield 2; cat.face = {}; }

  /** You are holding something. What is it. Can he eat it. */
  function* peek() {
    const at = () => shelf.held?.o.position ?? shelf.opening?.b.o.position ?? h.cam.position; attend(at); cat.face = { pu: 1, ef: 0.5 }; yield 0.5; if (h.grounded()) { yield* go(clamp(h.cam.position.x * 0.8 + rnd(-0.4, 0.4), -1.3, 1.3), 2.5, { v: 1.5 }); yield* face(facing(h.cam.position.x, h.cam.position.z)); } attend(at); cat.set('sit', 8); yield 0.7;
    const f = shelf.held;
    if (f?.id === 'gold') { cat.face = { ol: 0.5, or: 0.5, sm: 1 }; h.purr(); talk('gold', true); yield* slowBlink(); }
    else if (f?.id === 'ghost') { cat.puff = 0.7; cat.face = { ol: 0.4, or: 0.4 }; talk('impostor', true); }
    else if (f?.series === 'tiny' || f?.id === 'roadie') { cat.face = { pu: 1, ef: 0.6 }; cat.tilt = 14; talk('mini', true); }
    else if (f?.id === 'rocket' || f?.id === 'moon' || f?.id === 'astro') { cat.chatter = 1; sound.play('ek'); yield 0.45; cat.chatter = 0; talk('figure'); }
    else if (f?.series === 'mine') { cat.tilt = 10; h.purr(); talk('snoopy', true); }
    else talk('figure');
    let side = 1;
    while (shelf.held || shelf.opening) { cat.tilt = 12 * side; side *= -1; for (let s = 0; s < 1.7 && (shelf.held || shelf.opening); s += dt()) yield; if (Math.random() < 0.3) { cat.set('rear', 8); cat.limbs = { frx: -0.1, fry: 1.3, frz: 0.5 }; for (let s = 0; s < 1.1 && (shelf.held || shelf.opening); s += dt()) yield; cat.limbs = {}; cat.set('sit', 8); } }
    cat.tilt = 0; cat.puff = 0; cat.face = {}; attend(you); yield 1.4;
  }
  /** Dinner, which he will have you know is late. */
  function* eat() {
    if (!h.grounded()) yield* down(DISH.x - 1, DISH.z + 0.4); attend(null); cat.gaze = dish.at; yield* go(DISH.x - 0.95, DISH.z + 0.34, { v: 1.4 }); yield* go(DISH.x - 0.79, DISH.z + 0.3, { near: 0.05, max: 2 }); yield* face(facing(DISH.x, DISH.z)); env.focus = 1.2;
    for (let s = 0; dish.pouring && s < 3; s += dt()) { cat.set('sit', 9); cat.gaze = V(DISH.x, 0.5, DISH.z); cat.face = { pu: 1, ef: 0.8 }; yield; }
    if (dish.low) {
      env.emptyDish?.();
      cat.set('sit', 9); cat.gaze = dish.at; cat.face = { pu: 0.9 }; yield 1; attend(you); yield 0.8; cat.face = { mo: 0.9 }; sound.play('meow'); yield 0.5; cat.face = {}; talk('nofood', true); yield 1; attend(null); cat.gaze = dish.at;
      for (let i = 0; i < 3 && !dish.pouring; i++) { reach(V(DISH.x - 0.2, 0.13, DISH.z), 'fr', 0.1); yield 0.2; reach(V(DISH.x - 0.2, 0.13, DISH.z), 'fr'); sound.play('clink', 0.3); yield 0.16; cat.limbs = {}; yield 0.6; }
      attend(you); for (let s = 0; s < 14 && !dish.pouring; s += dt()) yield; if (!dish.pouring) { cat.face = { ol: 0.4, or: 0.4 }; yield 1; cat.face = {}; return; }
      attend(null); cat.gaze = dish.at; cat.face = { pu: 1, ef: 1 }; yield () => !dish.pouring; yield 0.3; talk('dinner', true); cat.face = {};
    }
    attend(null); cat.gaze = null; cat.set('drink', 8); cat.limbs = { ky: 0.4, kp: -40 }; yield 0.7; const bites = Math.round(rnd(9, 14)); let told = false;
    for (let i = 0; i < bites && !dish.low && needs.v.food > 0.02; i++) {
      cat.limbs = { ky: 0.37, kp: -46 }; cat.face = { mo: 0.4, ol: 0.5, or: 0.5 }; yield 0.2; dish.bite(); needs.meet('food', 0.085); cat.limbs = { ky: 0.45, kp: -30, kr: rnd(-6, 6) }; for (let k = 0; k < 3; k++) { cat.face = { mo: 0.35, ol: 0.2, or: 0.2, sm: 1 }; if (k) sound.play('crunch', 0.55); yield 0.12; cat.face = { mo: 0, ol: 0.2, or: 0.2, sm: 1 }; yield 0.12; }
      if (i === 5) { cat.limbs = { ky: 0.62, kz: 0.46, kp: 2 }; cat.face = { ol: 0.9, or: 0.9 }; attend(you); yield 0.7; if (!told) { told = true; talk('eat'); } yield 0.8; attend(null); cat.gaze = null; }
    }
    cat.limbs = {}; cat.set('sit', 7); attend(you); cat.face = { ol: 0.4, or: 0.4, sm: 1 }; cat.lick = 1; for (let i = 0; i < 4; i++) { sound.play('lick'); yield 0.29; } cat.lick = 0; yield 0.8; cat.face = {}; yield 1;
  }
  /** Up out of reach of whatever that was. */
  function* high() { yield* up(pick(['chair', 'bench'])); yield* face(h.home()); cat.set('loaf', 6); attend(you); cat.face = { pu: 0.7 }; yield 1; talk('high'); yield rnd(4, 7); cat.face = { ol: 0.5, or: 0.5 }; yield rnd(3, 6); cat.face = {}; }
  /** Can hardly stand up, and would like it noted. */
  function* yawn() { cat.set(cat.pose === 'loaf' ? 'loaf' : 'sit', 7); attend(null); cat.gaze = null; yield 0.4; sound.play('mrrp'); yield* hold(1.5, (k) => { const m = Math.sin(k * Math.PI); cat.face = { mo: m, ol: 1 - m, or: 1 - m, sm: 1 }; cat.limbs = { kp: 12 * m }; }); cat.face = {}; cat.limbs = {}; talk('tired'); attend(you); yield 1.6; cat.face = { ol: 0.15, or: 0.15 }; yield 1.1; cat.limbs = { kp: -16 }; yield 0.5; cat.limbs = {}; cat.face = { pu: 1 }; yield 1; cat.face = {}; yield 0.6; }
  /** Water. His favourite, after boxes. */
  function* drink() {
    const bx = BOWL.x, bz = BOWL.z, stay = 0.86, line = () => V(cat.pos.x + Math.sin(cat.yaw) * 0.86, bowl.y, cat.pos.z + Math.cos(cat.yaw) * 0.86);
    if (!h.grounded()) yield* down(bx - 1, bz + 0.3); const side = -1; attend(null); cat.gaze = V(bx, 0.1, bz); yield* go(bx + side * (stay + 0.2) * 0.92, bz - stay * 0.3, { v: 1.4 }); yield* go(bx + side * stay * 0.92, bz - stay * 0.39, { near: 0.05, max: 2 }); yield* face(facing(bx, bz)); env.focus = 1.5;
    for (let s = 0; bowl.pouring && s < 3.2; s += dt()) { cat.set('sit', 9); cat.gaze = bowl.at; cat.face = { pu: 1, ef: 0.6 }; yield; }
    if (bowl.low) {
      // Empty. Unbelievable.
      cat.set('sit', 9); cat.gaze = bowl.at; cat.face = { pu: 0.8 }; yield 1; attend(you); yield 0.9; cat.face = { mo: 0.9 }; sound.play('meow'); yield 0.5; cat.face = {}; talk('empty', true); yield 1.2; attend(null); cat.gaze = bowl.at;
      for (let i = 0; i < 2 && !bowl.pouring; i++) { const p = V(bx + side * 0.24, 0.15, bz); reach(p, side < 0 ? 'fr' : 'fl', 0.1); yield 0.2; reach(p, side < 0 ? 'fr' : 'fl'); sound.play('clink', 0.35); yield 0.16; cat.limbs = {}; yield 0.6; }
      attend(you); for (let s = 0; s < 14 && !bowl.pouring; s += dt()) yield; if (!bowl.pouring) { cat.face = { ol: 0.4, or: 0.4 }; yield 1; cat.face = {}; return; }
      attend(null); cat.gaze = bowl.at; cat.face = { pu: 1, ef: 1 }; yield () => !bowl.pouring; yield 0.3; talk('refill', true); cat.face = {};
    }
    bowl.busy = true;
    try {
      if (Math.random() < 0.38) {
        // Test it first. It could be anything.
        const paw = side < 0 ? 'fr' : 'fl', bone = side < 0 ? 'pawFR' : 'pawFL', p = V(bx + side * 0.07, bowl.y + 0.045, bz + 0.02), wet = V(); cat.set('sit', 8); cat.gaze = bowl.at; cat.face = { pu: 1, ef: 0.7 }; yield 0.7; reach(p, paw, 0.13); yield 0.45;
        for (let i = 0; i < 2; i++) { reach(p, paw); yield 0.2; bowl.ring(p.x, p.z, 0.42); sound.play('drip'); reach(p, paw, 0.12); yield 0.3; }
        cat.limbs = { [paw + 'x']: side * 0.1, [paw + 'y']: 0.62, [paw + 'z']: 0.46 }; cat.gaze = null; cat.limbs.kp = -14; yield 0.5; for (let i = 0; i < 6; i++) { wet.setFromMatrixPosition(cat.bones[bone].matrixWorld); bowl.drip(wet, 0.8); cat.limbs = { ...cat.limbs, [paw + 'y']: 0.62 + (i % 2) * 0.09 }; yield 0.08; } cat.lick = 1; for (let i = 0; i < 4; i++) { sound.play('lick'); yield 0.29; } cat.lick = 0; cat.limbs = {}; cat.face = {}; yield 0.4;
      }
      attend(null); cat.gaze = null; cat.set('drink', 8); yield 0.7; const rounds = Math.round(rnd(2, 4));
      for (let r = 0; r < rounds && !bowl.low; r++) {
        const n = Math.round(rnd(9, 15)); for (let i = 0; i < n && !bowl.low; i++) { const p = line(); cat.face = { to: 1, ol: r ? 0.12 : 0.5, or: r ? 0.12 : 0.5, sm: 1 }; cat.limbs = { ky: 0.405, kp: -43 }; yield 0.12; bowl.lap(p.x + rnd(-0.012, 0.012), p.z + rnd(-0.012, 0.012)); needs.meet('water', 0.026); cat.face = { ...cat.face, to: 0.1 }; cat.limbs = { ky: 0.435, kp: -37 }; yield 0.15; }
        // Up for air, with a wet chin.
        cat.limbs = { ky: 0.62, kz: 0.46, kp: 2 }; cat.face = { ol: 0.8, or: 0.8 }; sound.play('gulp'); yield 0.3; const chin = V(cat.head.x + Math.sin(cat.yaw) * 0.3, cat.head.y - 0.2, cat.head.z + Math.cos(cat.yaw) * 0.3); bowl.drip(chin); if (r === 0) talk('drink'); yield 0.35; bowl.drip(chin); cat.lick = 1; for (let i = 0; i < 2; i++) { sound.play('lick'); yield 0.29; } cat.lick = 0; cat.limbs = {}; if (r < rounds - 1 && !bowl.low) yield rnd(0.2, 0.7);
      }
    } finally { bowl.busy = false; }
    cat.limbs = {}; cat.set('sit', 7); attend(you); cat.face = { to: 0.5, ol: 0.7, or: 0.7, sm: 1 }; yield 1.2; cat.face = {}; yield* slowBlink(); if (bowl.low) { attend(null); cat.gaze = bowl.at; yield 0.8; attend(you); talk('empty'); } yield 1.4;
  }
  /** The floor beast. First he watches, then he hits it, then it belongs to him. */
  function* crumb() {
    if (!vacuum.out) return; const at = () => V(vacuum.x, 0.12, vacuum.z);
    if (!h.riding()) {
      attend(at); cat.face = { pu: 1, ef: 1 }; if (h.grounded() && far(vacuum) < 1.3) { cat.startle = 1; const a = facing(vacuum.x, vacuum.z) + Math.PI; yield* leap(clamp(cat.pos.x + Math.sin(a) * 0.6, -1.9, 2.7), 0, clamp(cat.pos.z + Math.cos(a) * 0.6, -0.8, 3), 0.25, { quick: true, pose: 'arch' }); }
      if (h.grounded()) { cat.set('arch', 9); cat.puff = 0.8; yield* face(facing(vacuum.x, vacuum.z)); } yield 1.3; cat.puff = 0; talk('vacuum'); yield 0.8;
      if (!h.grounded()) yield* down(vacuum.x, vacuum.z);
      for (let i = 0; i < 2 && vacuum.out; i++) { cat.set('stalk', 9); for (let k = 0; k < 4 && far(vacuum) > 0.82; k += dt()) { step(clamp(vacuum.x, -1.9, 2.8), clamp(vacuum.z, -0.9, 3.1), { v: 1.25 }); yield; } cat.speed = 0; if (far(vacuum) > 1.2) continue; vacuum.wait = true; try { yield* face(facing(vacuum.x, vacuum.z)); reach(at(), 'fr', 0.22); yield 0.18; reach(at(), 'fr', 0.02); sound.play('tok'); yield 0.12; cat.limbs = {}; } finally { vacuum.wait = false; } yield 0.7; }
      if (vacuum.state !== 'out') { attend(you); yield 1.5; return; }
      yield* board();
    }
    env.focus = 0.55; cat.set('sit', 8); attend(null); cat.gaze = null; cat.face = { ol: 0.55, or: 0.55, sm: 1 }; yield 1; talk('rideon', true); let n = vacuum.bumps, next = 5;
    while (h.riding() && vacuum.out) {
      if (vacuum.bumps !== n) { n = vacuum.bumps; cat.lean.set(0, 0, 0.05); cat.face = { pu: 1, ol: 1, or: 1 }; yield 0.35; cat.lean.set(0, 0, 0); cat.face = { ol: 0.55, or: 0.55, sm: 1 }; }
      next -= dt(); if (next < 0) { next = rnd(4, 8); const w = Math.random(); if (w < 0.4) { attend(you); yield 1.6; attend(null); cat.gaze = null; } else if (w < 0.65) { cat.set('loaf', 6); yield rnd(3, 6); cat.set('sit', 7); } else if (w < 0.85) { attend(you); cat.limbs = { frx: -0.16, fry: 0.86, frz: 0.46 }; yield 0.3; cat.limbs = { frx: -0.24, fry: 0.92, frz: 0.44 }; yield 0.3; cat.limbs = { frx: -0.12, fry: 0.86, frz: 0.46 }; yield 0.3; cat.limbs = {}; attend(null); cat.gaze = null; } else cat.face = { to: 1, ol: 0.6, or: 0.6, sm: 1 }; }
      yield;
    }
    cat.face = {}; attend(you); yield 1.2; if (h.riding()) { yield* slowBlink(); yield 1; yield* down(vacuum.x, vacuum.z); }
  }
  /** He knows which button it is. */
  function* press() { yield* go(vacuum.x + 0.1, vacuum.z + 0.98); yield* face(facing(vacuum.x, vacuum.z)); if (vacuum.out) return; cat.set('sit', 8); attend(null); const at = V(vacuum.x, 0.13, vacuum.z + 0.2); cat.gaze = at; yield 0.8; attend(you); yield 0.8; attend(null); cat.gaze = at; reach(at, 'fr', 0.12); yield 0.25; reach(at, 'fr'); yield 0.12; vacuum.start(); cat.limbs = {}; yield 0.5; yield* crumb(); }
  /** Something small and stupid is going round the lamp. */
  function* moth() {
    yield* up('chair'); cat.set('sit', 8); attend(() => env.moth ?? h.cam.position); cat.face = { pu: 1, ef: 1 }; yield 1; talk('moth');
    for (let i = 0; i < 3 && env.moth; i++) { yield rnd(1.2, 2.4); cat.chatter = 1; sound.play('ek'); yield 0.5; cat.chatter = 0; if (Math.random() < 0.6 && env.moth) { cat.set('rear', 9); yield 0.35; for (const s of ['fr', 'fl', 'fr']) { cat.limbs = { [s + 'x']: s === 'fr' ? -0.08 : 0.08, [s + 'y']: 1.5, [s + 'z']: 0.5 }; yield 0.15; cat.limbs = {}; sound.play('swish'); yield 0.12; } cat.set('sit', 8); } }
    attend(you); cat.face = {}; yield 1.8;
  }
  /** Rain on the window. He picks a drop and follows it all the way down. */
  function* rain() {
    yield* up('bench'); const s = Math.random() < 0.5 ? 1 : -1; yield* face(s * 2.7); cat.set('sit', 8); attend(null); const snows = env.weather.now.snow > env.weather.now.rain; let told = false; const p = V();
    for (let i = 0; i < 5 && (env.weather.wet || snows); i++) {
      const x = cat.pos.x + rnd(-0.35, 0.35), top = rnd(2.1, 2.5), low = rnd(1.35, 1.6); cat.face = { pu: 0.85, ef: 0.6 }; yield* hold(rnd(1.8, 3), (k) => { p.set(x + Math.sin(k * 9) * 0.02, top + (low - top) * k * k, -2.75); cat.gaze = p; }); if (!told) { told = true; talk(snows ? 'snow' : 'rain'); }
      if (Math.random() < 0.6) { const side = Math.random() < 0.5 ? 'fl' : 'fr', at = V(x, clamp(p.y, 1.3, 1.7), -2.62); for (let n = 0; n < 2; n++) { reach(at, side, 0.12); yield 0.14; reach(at, side); sound.play('soft', 0.35); yield 0.18; } cat.limbs = {}; cat.tilt = rnd(-10, 10); yield 0.8; cat.tilt = 0; }
    }
    cat.face = { ol: 0.4, or: 0.4 }; yield rnd(2, 6); attend(you); cat.face = {}; yield 1.4;
  }
  const calm = () => !env.still;
  return {
    yarnplay, treat, peek, drink, eat, crumb,
    acts: {
      press: { w: () => (vacuum.out || vacuum.rests || !calm() ? 0 : 1.3), f: press }, crumb: { w: () => (vacuum.state === 'out' ? 2 : 0), f: crumb }, moth: { w: () => (env.moth ? 2.6 : 0), f: moth },
      rain: { w: () => (env.weather.wet || env.weather.now.snow > 0.3 ? 5 : 0), f: rain },
      eat: { w: () => (needs.v.food < 0.25 ? 0 : 1.6), f: eat }, high: { w: () => needs.v.safe * 5, f: high }, yawn: { w: () => needs.tired * 7, f: yawn },
      // He loves to drink, and biscuits are salty.
      drink: { w: () => (h.time() - fedAt < 90 ? 5 : 2), f: drink },
      yarn: { w: () => (inReach(yarn.pos) && !yarn.held && calm() ? 1.7 : 0), f: yarnplay }, gift: { w: () => (inReach(yarn.pos) && !yarn.held ? 0.9 : 0), f: gift }, sill: { w: () => (env.focusing ? 0 : shelf.sill().length > 2 && !shelf.downed().length ? 1.5 : 0), f: sill }, vibe: { w: () => (env.music.on ? 2.4 : 0), f: vibe },
      scratch: { w: 1.1, f: scratch }, biscuits: { w: 1.1, f: biscuits }, itch: { w: 0.8, f: itch }, sneeze: { w: 0.4, f: sneeze },
    },
  };
}
