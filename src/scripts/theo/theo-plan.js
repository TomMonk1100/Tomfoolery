/**
 * Theo's body as a small language. His brain writes a plan out of these words,
 * such as "sneak to plant + tail puffed; half sit half rear + paw up; tap plant",
 * and this acts it out. A beat is one movement plus anything else his other
 * parts are doing at the time, so most of what he does this way nobody drew.
 */
import * as T from './three.js';
import { CRATE } from './room.js';
import { DISH } from './dish.js';
import { CAT_R, collectObstacles, resolvePoint } from './nav.js';
import { POSES } from './theo-rig.js';
import { clamp, ease, pick, rnd } from './util.js';

const V = (...a) => new T.Vector3(...a);
const BODY = { stand: 'stand', sit: 'sit', loaf: 'loaf', crouch: 'crouch', stretch: 'stretch', arch: 'arch', 'stand tall': 'rear', flop: 'flop', 'roll over': 'belly', sleep: 'sleep' };
/** Two of these can be half each. The lying-down ones would turn him inside out. */
const HALF = ['stand', 'sit', 'loaf', 'crouch', 'stretch', 'arch', 'stand tall'];
const PARTS = ['paw up', 'both paws up', 'kick', 'knead', 'wiggle', 'lick paw', 'hop', 'spin', 'shake head', 'nod', 'tilt head', 'tail up', 'tail puffed', 'tail wag', 'wink', 'eyes closed', 'eyes wide', 'squint', 'tongue out', 'yawn', 'meow', 'chirp', 'purr', 'freeze', 'slowly', 'quickly', 'for a long time'];
const PLACES = ['rug', 'plant', 'table', 'chair', 'window', 'corner', 'human', 'bowl', 'dish', 'player', 'crumb'], LOOKS = ['ceiling', 'clock', 'tail', 'human', 'window', 'plant', 'lamp', 'mug', 'chair', 'glow', 'bowl', 'dish', 'player', 'crumb'];
const THINGS = ['plant', 'mug', 'lamp', 'chair', 'human', 'glow', 'bowl', 'dish', 'player', 'crumb'], TOUCH = ['sniff', 'tap', 'push', 'headbutt', 'hug', 'lick'];
const LOW = { stand: 1, crouch: 1, stretch: 1, arch: 1, sit: 1 };

/** What there is to do things to at this moment. */
export function around({ box, bird, glowLow, yarn, crumb } = {}) {
  const b = box ? ['box'] : [], g = glowLow ? [] : ['glow'], y = yarn ? ['yarn'] : [], c = crumb !== false ? ['crumb'] : [];
  return { places: [...PLACES, ...b, ...y], things: [...THINGS.filter((x) => !g.includes(x)), ...b, ...y], looks: [...LOOKS, ...b, ...y, ...(bird ? ['bird'] : [])], perches: ['table', 'chair', 'window', ...b, ...c], round: ['rug', ...b], box: !!box };
}
/** What his body won't hear of when it is worn out, and when it is wound up. */
const NOT = { tired: ['run', 'hop', 'spin', 'kick', 'wiggle', 'quickly', 'stand tall', 'stretch'], wild: ['sleep', 'yawn', 'loaf', 'eyes closed', 'slowly', 'for a long time', 'flop'] };
/** Whether a plan leaves those out. */
export const suits = (plan, feels) => !(feels === 'tired' && plan.includes('jump over')) && !NOT[feels]?.some((x) => new RegExp(`\\b${x}\\b`).test(plan));
/**
 * The same thing as a grammar, so his brain cannot ask for a part he doesn't have (assets/theo/harvest.mjs).
 * `a.feels` leaves out what he is in no state for. `a.title` settles what the idea
 * is, for a go at his dream, and leaves the how to him.
 */
export function grammar(a) {
  const not = NOT[a.feels] ?? [], any = (l) => l.filter((x) => !not.includes(x)).map((x) => `"${x}"`).join(' | ');
  const f = a.focus;
  const fm = f ? [
    a.places.includes(f) && `(${any(['walk', 'sneak', 'run'])} " to ${f}")`,
    a.perches.includes(f) && `"jump on ${f}"`,
    a.things.includes(f) && `(touch " ${f}")`,
    a.looks.includes(f) && `"look at ${f}"`,
    ...(f === 'box' && a.box ? [a.feels !== 'tired' && '"jump over box"', '"hide behind box"'] : []),
  ].filter(Boolean) : [];
  const seq = fm.length ? `((focusbeat "; " beat) | (beat "; " focusbeat)) ("; " beat)? ("; " beat)? ("; " beat)? ("; " beat)?` : `beat ("; " beat) ("; " beat) ("; " beat)? ("; " beat)? ("; " beat)?`;
  const focusRules = fm.length ? `focusbeat ::= focusmove (" + " also)? (" + " also)?\nfocusmove ::= ${fm.join(' | ')}\n` : '';
  return `root ::= " " ${a.title ? `"${a.title}"` : 'idea'} " | " ${seq} "\\n"
idea ::= [A-Za-z] [A-Za-z0-9 ',.!?-]{6,62}
beat ::= move (" + " also)? (" + " also)? (" + " also)?
${focusRules}move ::= ((${any(['walk', 'sneak', 'run', 'back up'])}) " to " place) | ("jump on " perch) | ("circle " round) | body | ("half " half " half " half) | (touch " " thing) | ("look at " look) | part${a.box ? `${a.feels === 'tired' ? '' : ' | "jump over box"'} | "hide behind box"` : ''}
also ::= part | ("look at " look)
place ::= ${any(a.places)}
perch ::= ${any(a.perches)}
round ::= ${any(a.round)}
touch ::= ${any(TOUCH)}
thing ::= ${any(a.things)}
look ::= ${any(a.looks)}
body ::= ${any(Object.keys(BODY))}
half ::= ${any(HALF)}
part ::= ${any(PARTS)}
`;
}
/** Read a plan back. Null if any of it is not something he can do. */
export function parse(text, a) {
  const beats = text.trim().split(/;\s*/).map((s) => {
    const [first, ...also] = s.split(/\s*\+\s*/), b = { text: s, parts: new Set(), look: null }; let m;
    const extra = (x) => { if (PARTS.includes(x)) b.parts.add(x); else if ((m = x.match(/^look at (\w+)$/)) && a.looks.includes(m[1])) b.look = m[1]; else return false; return true; };
    if ((m = first.match(/^(walk|sneak|run|back up) to (\w+)$/)) && a.places.includes(m[2])) { b.go = m[2]; b.how = m[1]; }
    else if ((m = first.match(/^jump on (\w+)$/)) && a.perches.includes(m[1])) b.on = m[1];
    else if ((m = first.match(/^circle (\w+)$/)) && a.round.includes(m[1])) b.circle = m[1];
    else if (/^(jump over|hide behind) box$/.test(first) && a.box) b[first.startsWith('jump') ? 'over' : 'hide'] = true;
    else if ((m = first.match(/^half (.+) half (.+)$/)) && HALF.includes(m[1]) && HALF.includes(m[2])) b.mix = [m[1], m[2]];
    else if (BODY[first]) b.body = first;
    else if ((m = first.match(/^(\w+) (\w+)$/)) && TOUCH.includes(m[1]) && a.things.includes(m[2])) { b.touch = m[1]; b.thing = m[2]; }
    else if (!extra(first)) return null;
    return also.every(extra) ? b : null;
  });
  return beats.length > 1 && beats.every(Boolean) ? beats : null;
}

/** Turns beats into movement. `h` is what the mind lends it: walking, leaping, facing, and the room. */
export function makeActor(h) {
  const { cat, box, mug, env, sound, cam } = h;
  const boxAt = () => V(box.pos.x, 0.4, box.pos.z);
  const playerAt = () => V(CRATE.x + 0.1 * Math.cos(CRATE.ry), 0.72, CRATE.z - 0.1 * Math.sin(CRATE.ry));
  const SEE = { ceiling: () => V(cat.pos.x - 1, 6, cat.pos.z - 1), clock: () => V(1.93, 3.42, -2.6), tail: () => cat.tailTip, human: () => cam.position, window: () => V(-0.6, 3, -14), plant: () => V(-2.5, 1.15, -1.35), lamp: () => V(3.72, 2.2, -2), mug: () => mug.group.position, chair: () => V(2.7, 0.9, -1), glow: () => env.glow, box: boxAt, bird: () => env.bird ?? V(2, 3, -4), corner: () => V(3.3, 0.6, 2.6), rug: () => V(0.15, 0, 0.95), table: () => V(-3, 1.1, 0), bowl: () => V(1.0, 0.12, -1.0), dish: () => V(DISH.x, 0.12, DISH.z), player: playerAt, yarn: () => h.yarn?.pos ?? V(1.2, 0.16, 1.9), crumb: () => V(h.vacuum?.x ?? -0.86, 0.14, h.vacuum?.z ?? -1.36) };
  const beside = (p, r) => { const x = cat.pos.x - p.x, z = cat.pos.z - p.z, a = Math.atan2(x, Math.max(z, 0.2)); const q = resolvePoint(clamp(p.x + Math.sin(a) * r, -2.1, 3.2), clamp(p.z + Math.cos(a) * r, -1.2, 2.9), CAT_R, collectObstacles({ box, vacuum: h.vacuum })); return [q.x, q.z]; };
  const spots = { rug: () => [rnd(-0.6, 0.9), rnd(0.7, 1.5)], plant: () => [-2.02, -1.16], table: () => [-1.85, 0.25], chair: () => [1.55, 0.15], window: () => [-0.25, -0.92], corner: () => [2.5, 2.1], human: () => [clamp(cam.position.x * 0.8, -1.4, 1.4), 3.7], box: () => beside(box.pos, box.spec.w * 0.5 + 0.6), glow: () => beside(env.glow, 0.6), mug: () => beside(mug.group.position, 0.72), bowl: () => beside(V(1.0, 0, -1.0), 0.78), dish: () => beside(V(DISH.x, 0, DISH.z), 0.78), player: () => [2.45, 0.35], yarn: () => beside(h.yarn?.pos ?? V(1.2, 0, 1.9), 0.55), crumb: () => h.vacuum?.from ?? [-0.86, -0.41] };
  let part = new Set(), body = 'sit', clock = 0, held = null, going = false;

  /** Everything his smaller parts are doing, laid over whatever the rest of him is up to. */
  function also(dt, extra) {
    clock += dt; const s = clock, P = (x) => part.has(x), up = cat.pose === 'rear' ? 1.15 : cat.pose === 'loaf' || cat.pose === 'crouch' ? 0.42 : cat.pose === 'sit' ? 0.74 : 0.62, lying = !(cat.pose in LOW) && cat.pose !== 'rear' && cat.pose !== 'loaf' && cat.pose !== 'mix';
    const f = {}, l = { ...extra };
    if (P('eyes closed')) Object.assign(f, { ol: 0, or: 0, sm: P('purr') ? 1 : -1 }); if (P('squint')) Object.assign(f, { ol: 0.4, or: 0.4 }); if (P('eyes wide')) Object.assign(f, { ol: 1, or: 1, pu: 1 }); if (P('wink')) Object.assign(f, { ol: 1, or: s % 1.6 < 0.9 ? 0 : 1, sm: 1 });
    if (P('tongue out')) f.to = 1; if (P('yawn')) { const k = Math.sin(clamp(s / 1.5) * Math.PI); f.mo = k; if (k > 0.3) f.ol = f.or = 0; } if (P('meow') && s < 0.55) f.mo = 0.9;
    if (P('purr')) { cat.purr = env.purr = 1; if (f.ol === undefined) Object.assign(f, { ol: 0.55, or: 0.55 }); }
    if (!lying) {
      const go = cat.speed > 0.05; if ((P('paw up') || P('both paws up')) && !go) Object.assign(l, { frx: -0.14, fry: up + Math.sin(s * 5) * 0.03, frz: 0.46 }); if (P('both paws up') && !go) Object.assign(l, { flx: 0.14, fly: up + Math.cos(s * 5) * 0.03, flz: 0.46 });
      if (P('lick paw') && !go) { Object.assign(l, { frx: -0.03, fry: up + 0.06, frz: 0.44, kp: -20 }); f.ol = f.or = 0.25; cat.lick = 1; if (s % 0.29 < dt) sound.play('lick'); }
      if (P('tail up') || P('tail puffed')) Object.assign(l, { tp: 72, tw: 0, ts: 0, tc: P('tail puffed') ? 1 : 5 });
    }
    if (P('tail wag')) Object.assign(l, { wa: 34, ws: 4 }); cat.puff = P('tail puffed') ? 1 : 0; if (P('tail puffed')) f.er = 0.5;
    if (P('shake head')) l.kw = Math.sin(s * 13) * 24; if (P('nod')) l.kp = (l.kp ?? 0) + Math.sin(s * 8) * 15; cat.tilt = P('tilt head') ? Math.sign(Math.sin(s * 1.7)) * 15 : 0;
    cat.wiggle = P('wiggle') ? 1 : 0; cat.kick = P('kick') ? 1 : 0; cat.knead = P('knead') ? 1.4 : 0; cat.chatter = P('chirp') && s % 1.2 < 0.45 ? 1 : 0; if (P('chirp') && s % 1.2 < dt) sound.play('ek');
    if (P('freeze')) { cat.wiggle = cat.knead = cat.kick = 0; l.wa = 0; l.look = 0; }
    if (P('spin') && !going && !h.spot() && !h.inBox()) { cat.yaw += (P('slowly') ? 2.4 : 6.2) * dt; cat.speed = P('slowly') ? 0.4 : 1.2; }
    cat.face = f; cat.limbs = l;
  }
  /** Run another movement with the smaller parts going at the same time. */
  function* along(gen) { for (;;) { going = true; const r = gen.next(); if (r.done) { going = false; return; } if (typeof r.value === 'number') { for (let s = 0; s < r.value; s += h.dt()) { also(h.dt()); yield; } } else { also(h.dt()); yield r.value; } } }
  function* hold(s, extra) { going = false; for (let k = 0; k < s; k += h.dt()) { also(h.dt(), typeof extra === 'function' ? extra(k / s, k) : extra); yield; } }
  const pace = (s) => s * (part.has('slowly') ? 1.6 : part.has('quickly') ? 0.55 : 1) * (part.has('for a long time') ? 2.6 : 1);
  const speed = (b) => ({ run: { run: true, v: 3.2 }, sneak: { pose: 'stalk', v: 0.62 }, walk: {}, 'back up': { v: 0.8 } })[b.how ?? 'walk'];
  const wear = (name, rate = 8) => { body = name; if (Array.isArray(name)) { const [a, b] = name.map((n) => POSES[BODY[n]]); for (const k in a) POSES.mix[k] = (a[k] + b[k]) / 2; cat.set('mix', rate); } else cat.set(BODY[name] ?? name, rate); };
  POSES.mix ??= { ...POSES.sit };

  function* travel(x, z, b, near) {
    const o = { ...speed(b), near }; if (part.has('slowly') && !o.run) o.v = 0.5; if (part.has('quickly')) o.v = o.run ? 4 : 2;
    if (b.how === 'back up' && !h.spot() && !h.inBox()) { // Backwards: his face stays where it was.
      yield* along(h.face(h.facing(2 * cat.pos.x - x, 2 * cat.pos.z - z))); cat.set('stand', 11); const d = V(x - cat.pos.x, 0, z - cat.pos.z), n = clamp(d.length(), 0, 2.2) / 0.75; d.normalize(); for (let s = 0; s < n; s += h.dt()) { const q = resolvePoint(cat.pos.x + d.x * 0.75 * h.dt(), cat.pos.z + d.z * 0.75 * h.dt(), CAT_R, collectObstacles({ box, vacuum: h.vacuum })); cat.pos.x = q.x; cat.pos.z = q.z; cat.speed = 0.001; cat.phase = (cat.phase - h.dt() * 1.2 + 1) % 1; const w = Math.sin(cat.phase * 6.283) * 0.05; also(h.dt(), { flz: 0.29 + w * 2, fly: 0.07 + Math.max(0, w), frz: 0.29 - w * 2, fry: 0.07 + Math.max(0, -w), llz: -0.37 - w * 2, lrz: -0.37 + w * 2 }); yield; } cat.speed = 0; return;
    }
    yield* along(h.go(x, z, o));
  }
  /** Get within reach of something, and turn to it. */
  function* reachable(n, b) {
    if (n === 'lamp') { if (h.spot() !== 'chair') yield* along(h.up('chair')); }
    else if (n === 'mug' && mug.state === 'home') { if (h.spot() !== 'table') yield* along(h.up('table')); }
    else if (n === 'box' && h.inBox()) return;
    else if (n === 'crumb' && h.spot() === 'vacuum') return;
    else { const [x, z] = spots[n](); if (h.spot() || h.inBox() || Math.hypot(x - cat.pos.x, z - cat.pos.z) > (n === 'chair' || n === 'human' ? 0.5 : 0.35)) yield* travel(x, z, b, 0.12); }
    const p = SEE[n](); yield* along(h.face(h.facing(p.x, p.z)));
  }
  const paw = (n) => {
    const p = V().copy(SEE[n]());
    if (n === 'plant') p.set(-2.45, 1.05, -1.3);
    if (n === 'box') p.set(box.pos.x, box.spec.h * 0.8, box.pos.z);
    if (n === 'human') p.set(cat.pos.x, 1.2, cat.pos.z + 1);
    if (n === 'bowl') p.set(1.0, 0.14, -1.0);
    if (n === 'dish') p.set(DISH.x, 0.14, DISH.z);
    if (n === 'player') p.copy(playerAt());
    if (n === 'yarn') p.copy(h.yarn ? h.yarn.pos : V(1.2, 0.16, 1.9));
    if (n === 'crumb') p.set(h.vacuum?.x ?? -0.86, 0.14, h.vacuum?.z ?? -1.36);
    return p;
  };
  /** Things notice. */
  function did(touch, n) {
    if (n === 'plant') { env.rustle(); sound.play('swish', 0.7); }
    else if (n === 'mug') { if (mug.state === 'home') { sound.play('clink', 0.3); mug.shove(touch === 'push' ? 0.17 : touch === 'headbutt' ? 0.12 : 0.05); } else if (mug.state === 'floor') { sound.play('clink', 0.5); mug.roll(Math.sin(cat.yaw), Math.cos(cat.yaw), touch === 'push' ? 1.6 : 0.8); } }
    else if (n === 'box') { sound.play('scuff'); box.bump(0.8); if (!h.inBox() && (touch === 'push' || touch === 'headbutt')) box.vel.set(Math.sin(cat.yaw) * 2.6, 0, Math.cos(cat.yaw) * 2.6); }
    else if (n === 'lamp') { if (touch === 'tap' || touch === 'push') env.lamp(); else sound.play('clink', 0.2); }
    else if (n === 'glow') { env.hop(); }
    else if (n === 'human') sound.play('tok');
    else if (n === 'chair') sound.play('scuff');
    else if (n === 'bowl') { if (touch === 'lick') h.bowl?.lap(1.0, -1.0); else if (touch === 'tap' || touch === 'push') { h.bowl?.ring(1.0, -1.0, 0.35); sound.play('drip'); } else sound.play('clink', 0.35); }
    else if (n === 'dish') { if (touch === 'lick') { if (h.dish && !h.dish.low) h.dish.bite(); else sound.play('clink', 0.35); } else sound.play('clink', 0.35); }
    else if (n === 'player') { if (touch === 'tap' || touch === 'push') env.flip?.(); else sound.play('scuff'); }
    else if (n === 'yarn') { if (touch === 'tap' || touch === 'push' || touch === 'headbutt') h.yarn?.push(Math.sin(cat.yaw) * 2.1, Math.cos(cat.yaw) * 2.1, 0.6); else sound.play('soft'); }
    else if (n === 'crumb') { if (touch === 'tap' || touch === 'push') { if (h.vacuum && !h.vacuum.out) h.vacuum.start(); else sound.play('tok'); } else sound.play('tok'); }
  }
  function* touch(b) {
    const n = b.thing, k = b.touch; if (n === 'human') env.close = 1; yield* reachable(n, b); held = () => SEE[n]();
    if (n === 'glow' || n === 'box' || (n === 'mug' && mug.state === 'floor')) wear(k === 'tap' || k === 'push' ? 'sit' : 'crouch', 10); else wear('sit', 9); yield* hold(0.35);
    const toward = (p, side, lift = 0) => { const q = h.reach(p, side, lift); return { [side + 'x']: q[side + 'x'], [side + 'y']: q[side + 'y'], [side + 'z']: q[side + 'z'] }; };
    if (k === 'sniff' || k === 'lick') { const low = paw(n).y - cat.pos.y < 0.5; if (k === 'lick') { cat.lick = 1; } yield* hold(pace(1.3), (_, s) => { cat.lean.set(0, Math.sin(s * 16) * 0.007, 0.08); return low ? {} : { kz: 0.42, ky: 1.0 }; }); if (k === 'lick') { sound.play('lick'); did(k, n); } cat.lick = 0; cat.lean.set(0, 0, 0); }
    else if (k === 'headbutt') { yield* hold(0.3, { kz: 0.12 }); yield* hold(0.16, { kz: 0.62, kp: -26 }); did(k, n); yield* hold(pace(0.7), (_, s) => ({ kz: 0.5, kp: -18, kr: Math.sin(s * 6) * 14 })); }
    else if (k === 'hug') { wear('stand tall', 9); yield* hold(pace(1.9), () => { const p = paw(n); return { ...toward(p, 'fl', 0.1), ...toward(p, 'fr', -0.02), kr: 14, ky: 1.2 }; }); did(k, n); }
    else { const times = k === 'push' ? 2 : part.has('quickly') ? 5 : 3; if (n === 'lamp' || n === 'human') { wear('stand tall', 9); yield* hold(0.4); } for (let i = 0; i < times; i++) { const p = paw(n), side = i % 2 && k === 'tap' ? 'fl' : 'fr'; yield* hold(0.12, toward(p, side, 0.08)); yield* hold(k === 'push' ? 0.28 : 0.08, toward(p, side)); if (n !== 'lamp' || !i) did(k, n); yield* hold(pace(k === 'push' ? 0.35 : 0.2)); } }
    if (n === 'human') { yield* hold(0.4); env.close = 0; }
  }
  /** Act the whole thing out. `on` hears which beat he has reached. */
  return function* perform(beats, on) {
    held = null; h.attend(null); if (cat.pose === 'sleep') { wear('stretch', 6); part = new Set(['yawn']); clock = 0; yield* hold(1.4); }
    for (const [i, b] of beats.entries()) {
      on?.(i); part = b.parts; clock = 0; cat.lick = 0; cat.lean.set(0, 0, 0); held = b.look ? SEE[b.look] : b.body || b.mix ? held : null; h.attend(() => held?.() ?? null);
      if (part.has('meow')) sound.play('meow'); if (part.has('yawn')) sound.play('mrrp');
      if (b.go) { const [x, z] = spots[b.go](); if (b.go === 'human') env.close = 1; yield* travel(x, z, b); if (b.how !== 'back up') { const open = b.go === 'rug' || b.go === 'corner'; if (!b.look) held = open ? SEE.human : SEE[b.go]; const p = open ? cam.position : SEE[b.go](); yield* along(h.face(h.facing(p.x, p.z))); } if (cat.pose === 'stalk') wear('crouch', 9); yield* hold(pace(0.5)); env.close = 0; }
      else if (b.on) { if (b.on === 'box') { if (!h.inBox()) yield* along(h.into()); } else if (b.on === 'crumb') { if (h.spot() !== 'vacuum' && h.board) yield* along(h.board()); } else if (h.spot() !== (b.on === 'window' ? 'bench' : b.on)) yield* along(h.up(b.on === 'window' ? 'bench' : b.on)); wear('sit', 9); if (h.spot()) yield* along(h.face(b.look ? h.facing(SEE[b.look]().x, SEE[b.look]().z) : rnd(-0.3, 0.6))); yield* hold(pace(0.9)); }
      else if (b.circle) { const c = b.circle === 'box' ? box.pos : V(0.15, 0, 0.95), rx = b.circle === 'box' ? box.spec.w * 0.5 + 0.7 : 1.5, rz = b.circle === 'box' ? rx : 1.05, a0 = Math.atan2(cat.pos.x - c.x, cat.pos.z - c.z); for (let k = 1; k <= 7; k++) { const a = a0 + (k / 7) * 6.283; yield* along(h.go(clamp(c.x + Math.sin(a) * rx, -2.1, 2.9), clamp(c.z + Math.cos(a) * rz, -1, 3), { near: 0.35, keep: k < 7, v: part.has('quickly') ? 2.6 : part.has('slowly') ? 0.6 : 1.3, max: 3, run: part.has('quickly') })); } }
      else if (b.over && box.here) { const side = cat.pos.x < box.pos.x ? -1 : 1, r = box.spec.w * 0.5 + 0.75; yield* along(h.go(clamp(box.pos.x + side * r, -2.1, 2.9), box.pos.z)); yield* along(h.face(h.facing(box.pos.x, box.pos.z))); if (box.here) yield* along(h.leap(clamp(box.pos.x - side * r, -2.1, 2.9), 0, box.pos.z, box.spec.h + 0.45)); }
      else if (b.hide && box.here) { yield* along(h.go(box.pos.x + 0.05, clamp(box.pos.z - box.spec.d * 0.5 - 0.5, -1.1, 2))); yield* along(h.face(h.facing(cam.position.x, cam.position.z))); held = b.look ? SEE[b.look] : SEE.human; wear('crouch', 9); yield* hold(pace(1.6)); wear('sit', 10); yield* hold(0.7); wear('crouch', 13); yield* hold(pace(0.8)); }
      else if (b.touch) yield* touch(b);
      else {
        if (b.mix) wear(b.mix, 8); else if (b.body) { const flat = ['flop', 'roll over', 'sleep'].includes(b.body); if (b.body !== body && flat && !h.spot() && !h.inBox()) sound.play('thud', 0.5); if (b.body === 'roll over') { wear('flop', 8); yield* hold(0.45); } wear(b.body, b.body === 'sleep' ? 4.5 : 8); } else if (cat.pose === 'stand' || cat.pose === 'stalk') wear(part.has('hop') || part.has('spin') || part.has('tail puffed') ? 'stand' : 'sit', 8);
        if (part.has('hop')) for (let k = 0, n = part.has('quickly') ? 4 : 2; k < n; k++) { const pose = cat.pose === 'mix' || cat.pose in LOW || cat.pose === 'rear' || cat.pose === 'loaf' ? cat.pose : 'stand'; yield* along(h.leap(cat.pos.x, cat.pos.y, cat.pos.z, rnd(0.18, 0.34), { quick: true, pose, stay: true })); cat.set(pose, 12); }
        // He plays to the front of the house, unless something is worth turning round for.
        if (!b.look && !h.spot() && !h.inBox() && cat.pose !== 'sleep' && !part.has('spin')) { const to = h.facing(cam.position.x, cam.position.z), off = Math.atan2(Math.sin(to - cat.yaw), Math.cos(to - cat.yaw)); if (Math.abs(off) > 1.5) yield* along(h.face(to - Math.sign(off) * 0.6)); }
        if (b.look && b.look !== 'tail' && cat.pose !== 'sleep') { const p = SEE[b.look](), to = h.facing(p.x, p.z), off = Math.atan2(Math.sin(to - cat.yaw), Math.cos(to - cat.yaw)); if (Math.abs(off) > 1.1) yield* along(h.face(to - Math.sign(off) * 0.5)); }
        yield* hold(pace(b.look && !b.body && !b.mix ? 1.5 : 1.9));
      }
      if (!h.spot() && !h.inBox()) { const q = resolvePoint(cat.pos.x, cat.pos.z, CAT_R, collectObstacles({ box, vacuum: h.vacuum })); cat.pos.x = q.x; cat.pos.z = q.z; }
      cat.speed = 0; if (part.has('spin')) { cat.yaw = Math.atan2(Math.sin(cat.yaw), Math.cos(cat.yaw)); if (!h.spot() && !h.inBox()) { part.delete('spin'); yield* along(h.face(h.facing(cam.position.x, cam.position.z) + rnd(-0.4, 0.4))); } }
    }
    on?.(beats.length); part = new Set(); cat.kick = cat.wiggle = cat.knead = cat.puff = 0; cat.tilt = 0; h.attend(() => cam.position); yield* hold(1.1); if (body === 'stand tall' || Array.isArray(body)) wear('sit', 8); yield 0.4;
  };
}
