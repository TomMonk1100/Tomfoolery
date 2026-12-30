/**
 * What comes with each hat in dreams.js, and the moment he earns it. Same rules
 * as habits.js: every loop yields, and `h` is what the mind lends him.
 */
import * as T from './three.js';
import { TAU, clamp, ease, lerp, pick, rnd, smooth } from './util.js';

const V = (...a) => new T.Vector3(...a);

export function makeTricks(h) {
  const { cat, env, sound, hats, dream, treats, yarn, vacuum, shelf, string, go, face, down, leap, facing, hold, talkOf, attend, board } = h, you = () => h.cam.position, dt = () => h.dt();
  const front = () => facing(h.cam.position.x, h.cam.position.z);
  function* stage(x = 0.2, z = 1.7) { if (!h.grounded()) yield* down(x, z); yield* go(x, z); yield* face(front()); }

  /** Up on his own, once round the room, and down again. */
  function* fly() {
    yield* stage(-0.2, 1.5); attend(null); cat.gaze = null; cat.set('crouch', 12); cat.wiggle = 1; cat.face = { pu: 1, ef: 0.6 }; hats.whirl(3); for (let i = 0; i < 4; i++) { sound.play('swish', 0.7); yield 0.24; } cat.wiggle = 0; hats.whirl(6); cat.gaze = V(0, 3, 4); yield 0.3;
    const a = cat.pos.clone(), long = 9.5; let was = cat.yaw, flap = 0; env.focus = 0.35; h.air(true);
    try {
      for (let s = 0; s < long; s += dt()) {
        const k = s / long, up = smooth(0, 0.16, k) * (1 - smooth(0.85, 1, k)), r = smooth(0.1, 0.25, k) * (1 - smooth(0.75, 0.92, k)), w = smooth(0.1, 0.92, k) * TAU, x = a.x + Math.sin(w) * 1.35 * r, z = a.z + (Math.cos(w) - 1) * 0.4 * r, dx = x - cat.pos.x, dz = z - cat.pos.z;
        cat.pos.set(x, a.y + up * (1.15 + Math.sin(s * 2.3) * 0.13), z); if (Math.hypot(dx, dz) > 0.002 && r > 0.2) { const to = lerp(0, Math.atan2(dx, dz + 0.012), 0.8); was = to; } cat.yaw += Math.atan2(Math.sin(was - cat.yaw), Math.cos(was - cat.yaw)) * ease(2.6, dt()); cat.tilt = clamp(-dx * 260, -14, 14);
        // Paddling, mostly out of nerves.
        cat.set(up > 0.08 ? 'air' : 'crouch', 9); const p = s * 5.2; cat.limbs = up > 0.2 ? { fly: 0.3 + Math.sin(p) * 0.07, flz: 0.46 + Math.cos(p) * 0.1, fry: 0.3 - Math.sin(p) * 0.07, frz: 0.46 - Math.cos(p) * 0.1, lly: 0.12 + Math.cos(p) * 0.05, llz: -0.5, lry: 0.12 - Math.cos(p) * 0.05, lrz: -0.5, wa: 14, ws: 2 } : {}; cat.face = k < 0.3 ? { pu: 1, ol: 1, or: 1 } : { sm: 1, ol: 0.75, or: 0.75, to: k > 0.55 && k < 0.7 ? 1 : 0 }; if (k > 0.35 && k < 0.7) cat.gaze = you(); else cat.gaze = null;
        flap -= dt(); if (flap < 0) { flap = 0.42; sound.play('swish', 0.5); if (Math.random() < 0.4) hats.sparkle(cat.pos, 1, 0.2); } yield;
      }
    } finally { h.air(false); cat.pos.y = 0; cat.tilt = 0; cat.limbs = {}; hats.whirl(0.6); }
    cat.set('crouch', 18); sound.play('thud', 0.7); yield 0.4; cat.set('sit', 8); attend(you); cat.face = { sm: 1, ol: 0.5, or: 0.5 }; yield 2; cat.face = {};
  }
  /** A pinch of this. Fish. */
  function* chef() {
    yield* stage(0.1, 1.5); cat.set('sit', 9); attend(null); const pot = () => V(cat.pos.x + Math.sin(cat.yaw) * 0.6, 0.25, cat.pos.z + Math.cos(cat.yaw) * 0.6); cat.gaze = pot(); cat.face = { ef: 0.7, pu: 0.4 };
    yield* hold(2.4, (k, s) => { const a = s * 5; cat.limbs = { frx: -0.05 + Math.sin(a) * 0.1, fry: 0.5, frz: 0.62 + Math.cos(a) * 0.09, wa: 10, ws: 1.5 }; if (s % 0.5 < dt()) sound.play('scuff'); }); cat.limbs = { frx: -0.1, fry: 0.95, frz: 0.42 }; cat.face = { ol: 0.3, or: 0.3, sm: 1 }; for (let i = 0; i < 3; i++) { hats.sparkle(pot(), 3, 0.5); sound.play('drip'); yield 0.22; }
    cat.limbs = { flx: 0.2, fly: 1.1, flz: 0.45, frx: -0.2, fry: 1.1, frz: 0.45 }; cat.set('rear', 12); cat.face = { pu: 1, ol: 1, or: 1 }; sound.play('chime'); hats.sparkle(pot(), 9); const p = pot(); for (let i = 0; i < 3; i++) { treats.toss(V(p.x, 0.5, p.z), clamp(p.x + rnd(-0.7, 0.7), -1.7, 2.2), clamp(p.z + rnd(0, 0.7), 0.4, 2.8)); yield 0.16; }
    yield 0.7; cat.limbs = {}; cat.face = {}; cat.set('sit', 8); attend(you); yield 0.5; h.serve();
  }
  /** Pom does the bounce. Theo takes the credit. */
  function* trainer() {
    yield* stage(-0.1, 1.4); const P = hats.pom, look = () => V(P.at.x, 0.4 + Math.sin(P.hop * Math.PI) * 0.5, P.at.z); yield 1; P.busy = true; attend(look); cat.set('sit', 8);
    try { for (let i = 0; i < 3; i++) { cat.limbs = { frx: -0.14, fry: 0.98, frz: 0.52 }; sound.play('mrrp'); yield 0.3; cat.limbs = {}; P.hop = 1; sound.play('squeak'); yield 0.5; hats.sparkle(P.at, 3, 0.6); yield 0.35; }
      cat.set('crouch', 11); cat.wiggle = 1; yield 0.5; cat.wiggle = 0; P.hop = 1; sound.play('squeak'); yield* leap(cat.pos.x, 0, cat.pos.z, 0.5, { quick: true, stay: true }); } finally { P.busy = false; }
    cat.set('sit', 8); attend(you); cat.face = { sm: 1, ol: 0.4, or: 0.4 }; yield 0.5; yield* h.five('R'); cat.face = {};
  }
  /** The whole room in about four bounces. */
  function* moon() {
    yield* stage(-1.2, 1.4); attend(null); cat.gaze = null; let first = true;
    for (const [x, z] of [[-0.2, 2.1], [1.2, 1.5], [0.4, 0.6], [-0.7, 1.4]]) {
      yield* face(facing(x, z)); cat.set('crouch', 9); yield 0.35; const a = cat.pos.clone(), long = 2.5; sound.play('swish'); h.air(true);
      try { for (let s = 0; s < long; s += dt()) { const k = s / long; cat.pos.set(lerp(a.x, x, k), 4 * 1.12 * k * (1 - k), lerp(a.z, z, k)); cat.set('air', 7); cat.tip = (0.5 - k) * -0.5; cat.tilt = Math.sin(k * Math.PI) * (first ? 10 : -10); cat.limbs = { fly: 0.34 + Math.sin(s * 2) * 0.05, fry: 0.34 - Math.sin(s * 2) * 0.05, wa: 8, ws: 0.6 }; cat.face = { ol: 1, or: 1, pu: 0.8 }; if (k > 0.3 && k < 0.7) cat.gaze = you(); else cat.gaze = null; yield; } } finally { h.air(false); cat.pos.y = 0; cat.tip = cat.tilt = 0; cat.limbs = {}; }
      first = !first; sound.play('soft', 0.8); hats.sparkle(cat.pos, 2, 0.4); cat.set('crouch', 7); yield 0.25;
    }
    yield* face(front()); cat.set('sit', 6); attend(you); cat.limbs = { frx: -0.12, fry: 0.92, frz: 0.3 }; yield 1.6; cat.limbs = {}; cat.face = {}; yield 1;
  }
  /** Polite knock, warm greeting, and a visit to the neighbors on the shelf. */
  function* pioneer() {
    yield* stage(0.1, 2.05); cat.set('sit', 9); attend(you); cat.face = { ef: 0.9, ol: 0.95, or: 0.95 }; yield 0.45;
    // Three polite knocks with his right paw, then a hopeful head tilt.
    for (let i = 0; i < 3; i++) {
      cat.limbs = { frx: -0.14, fry: 0.86, frz: 0.58 }; sound.play('tok', 0.72); yield 0.16;
      cat.limbs = { frx: -0.14, fry: 0.74, frz: 0.46 }; yield 0.15;
    }
    cat.limbs = {}; cat.tilt = 11; yield 0.65; cat.tilt = 0;
    // Somebody answered: bright smile, cheerful greeting, and a warm wave.
    cat.face = { sm: 1, ol: 0.72, or: 0.72, mo: 0.45 }; sound.play('mrrp'); hats.sparkle(cat.head, 4, 0.5);
    yield* hold(1.5, (k, s) => { cat.limbs = { frx: -0.16, fry: 0.82 + Math.sin(s * 5.2) * 0.05, frz: 0.48, kp: Math.sin(s * 6) * 10, wa: 16, ws: 1.8 }; });
    cat.face = { sm: 1, ol: 0.55, or: 0.55 }; cat.limbs = {}; yield* h.five('R');
    // Next stop: over by the shelves to greet the little neighbors.
    yield* go(1.15, -0.35); yield* face(facing(2.98, -2.5)); cat.set('sit', 9); attend(() => V(2.98, 2.65, -2.5)); cat.face = { ef: 0.8, ol: 0.9, or: 0.9 }; yield 0.35;
    for (let i = 0; i < 2; i++) { cat.limbs = { frx: -0.14, fry: 0.88, frz: 0.54 }; sound.play('tok', 0.65); yield 0.17; cat.limbs = {}; yield 0.16; }
    sound.play('mrrp'); shelf.cheer(); hats.sparkle(cat.head, 6, 0.6); sound.play('chime', 0.45);
    cat.face = { sm: 1, ol: 0.45, or: 0.45 }; yield 1.4;
    yield* face(front()); attend(you); cat.face = { sm: 1, ol: 0.4, or: 0.4 }; yield 1.5; cat.face = {};
  }
  /** With the band, or without it. */
  function* star() {
    yield* stage(0.1, 1.7); env.focus = 0.5; env.show = 1; attend(null); cat.gaze = null; let bump = -1; const bpm = env.music.on ? env.music.tempo : 96;
    try {
      yield* hold(11, (k, s) => { const b = (s * bpm) / 60 * 1.4, i = Math.floor(b), f = b % 1, side = i % 2 ? 1 : -1, bar = Math.floor(b / 4) % 4, hit = Math.exp(-f * 4); if (i !== bump) { bump = i; if (i % 4 === 0) hats.sparkle(cat.head, 2, 0.8); if (!env.music.on || !env.music.beat) sound.play(i % 2 ? 'tok' : 'soft', 0.6); }
        cat.face = { ol: 0.7, or: 0.7, sm: 1, mo: bar === 2 && f < 0.5 ? 0.5 : 0 }; cat.tilt = side * 8 * (1 - hit); cat.lean.set(side * 0.05 * (1 - hit), -0.035 * hit, 0);
        if (bar === 0) { cat.set('sit', 12); cat.limbs = { kp: hit * 13, wa: 26, ws: 2 }; } else if (bar === 3) { cat.set('stand', 12); cat.yaw += 6.283 * (bpm / 60) * 1.4 * 0.25 * dt() * 2; cat.speed = 0.8; cat.limbs = {}; } else { cat.speed = 0; cat.set('rear', 12); const up = 1.05 + 0.3 * (1 - hit); cat.limbs = side > 0 ? { flx: 0.24, fly: up + 0.12, flz: 0.32, frx: -0.16, fry: 0.86, frz: 0.42 } : { frx: -0.24, fry: up + 0.12, frz: 0.32, flx: 0.16, fly: 0.86, flz: 0.42 }; } if (bar !== 3) cat.yaw += Math.atan2(Math.sin(front() - cat.yaw), Math.cos(front() - cat.yaw)) * ease(8, dt()); });
      cat.speed = 0; cat.tilt = 0; cat.lean.set(0, 0, 0); cat.limbs = {}; yield* face(front()); cat.set('rear', 12); cat.limbs = { flx: 0.3, fly: 1.4, flz: 0.2, frx: -0.2, fry: 0.9, frz: 0.45 }; cat.face = { ol: 0, or: 0, sm: 1 }; hats.sparkle(cat.head, 12); sound.play('chime'); shelf.cheer(); yield 1.8;
    } finally { env.show = 0; cat.speed = 0; cat.limbs = {}; cat.tilt = 0; }
    cat.set('sit', 8); attend(you); cat.face = {}; yield 1.5;
  }
  /** A small wave, and then the crowd goes off. */
  function* king() {
    if (h.spot() !== 'chair') yield* h.up('chair'); yield* face(-0.55); cat.set('sit', 7); attend(you); cat.face = { ol: 0.55, or: 0.55 }; yield 1.1;
    for (let i = 0; i < 3; i++) { yield* hold(1.1, (k, s) => { cat.limbs = { frx: -0.2 + Math.sin(s * 5.7) * 0.05, fry: 0.94, frz: 0.42 }; }); shelf.cheer(); env.hop(); hats.sparkle(cat.head, 3); sound.play('squeak'); yield 0.3; }
    cat.limbs = {}; cat.face = { ol: 0.3, or: 0.3, sm: 1 }; yield 1.6; cat.face = {}; yield 2;
  }
  /** Crumb has been told he is a horse. */
  function* cowboy() {
    if (vacuum.state === 'home') { yield 1; return; } if (!h.riding()) { yield* go(vacuum.x + 0.1, Math.min(2.8, vacuum.z + 0.98)); yield* face(facing(vacuum.x, vacuum.z)); attend(null); if (!vacuum.out) { vacuum.start(); vacuum.wait = true; yield 0.6; } yield* board(); } if (!h.riding()) return;
    env.focus = 0.5; cat.set('sit', 9); attend(null); cat.gaze = null; let s = 0; cat.face = { sm: 1, ol: 0.8, or: 0.8 }; sound.play('meow');
    while (h.riding() && vacuum.out && s < 16) { s += dt(); const buck = Math.floor(s / 4) % 2 === 1; cat.tip = buck ? Math.sin(s * 7) * 0.13 : 0; cat.lean.set(0, buck ? Math.abs(Math.sin(s * 7)) * 0.05 : 0, 0); cat.limbs = { frx: -0.2 + Math.sin(s * 9) * 0.1, fry: 1.02 + Math.cos(s * 9) * 0.05, frz: 0.26, wa: 20, ws: 2 }; if (s % 4 < dt() && s > 1) { attend(you); sound.play('mrrp'); } else if (s % 4 > 2) { attend(null); cat.gaze = null; } yield; }
    cat.tip = 0; cat.lean.set(0, 0, 0); cat.limbs = {}; if (h.riding()) yield* down(vacuum.x, vacuum.z); cat.set('sit', 8); attend(you); cat.face = { ol: 0.4, or: 0.4 }; yield 2; cat.face = {};
  }
  const TRICKS = { fly, chef, trainer, moon, pioneer, star, king, cowboy };

  return {
    /** Do the thing. */
    *trick() { const id = dream.wear; if (!TRICKS[id] || (env.still && ['fly', 'moon', 'star', 'cowboy'].includes(id))) { attend(you); cat.set('sit', 8); talkOf('trick'); hats.sparkle(cat.head, 4, 0.5); yield 2; return; } if (Math.random() < 0.7) talkOf('trick'); yield* TRICKS[id](); },
    /** Something has just made sense to him. */
    *aha(say) { attend(null); cat.gaze = V(cat.head.x + 0.5, cat.head.y + 1.6, cat.head.z + 1); if (cat.pose !== 'loaf') cat.set('sit', 9); cat.face = { pu: 1, ol: 1, or: 1, ef: 1 }; cat.limbs = { tp: 70 }; yield 0.7; sound.play('chime', 0.6); hats.sparkle(cat.head, 3, 0.6); talkOf(null, say); yield 1.8; cat.limbs = {}; attend(you); cat.face = { ol: 0.6, or: 0.6, sm: 1 }; yield 1.4; cat.face = {}; },
    /** All four. This is the day. */
    *won() {
      yield* stage(0, 2.1); env.focus = 0.9; cat.set('sit', 9); attend(null); cat.gaze = V(cat.pos.x, 3, cat.pos.z + 0.6); cat.face = { pu: 1, ol: 1, or: 1 }; yield 0.9; cat.wiggle = 0.6; for (let i = 0; i < 4; i++) { hats.sparkle(V(cat.head.x, cat.head.y + 0.5, cat.head.z), 3, 0.3); sound.play('chime', 0.4 + i * 0.15); yield 0.3; } cat.wiggle = 0; dream.win(); hats.wear(dream.wear); hats.sparkle(cat.head, 16); shelf.cheer(); cat.startle = 0.7; yield 0.9; attend(you); cat.face = { sm: 1, ol: 0, or: 0 }; talkOf(null, dream.it.won); sound.play('mrrp'); yield 2.4; cat.tilt = 9; cat.face = { sm: 1, to: 1 }; yield 1.4; cat.tilt = 0; cat.face = {};
      if (TRICKS[dream.wear] && !env.still) yield* TRICKS[dream.wear]();
    },
  };
}
