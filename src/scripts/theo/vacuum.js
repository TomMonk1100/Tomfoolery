/** Crumb, a robot vacuum. It does the floor badly, goes home by itself, and carries passengers. */
import * as T from './three.js';
import { canvas, texture } from './paint.js';
import { BLOCKS, BOX_BLOCKS, ROOM } from './room.js';
import { TAU, clamp, ease, rnd, wrap } from './util.js';

/** Where it lives: against the window seat, facing the room. */
const DOCK = { x: -0.86, z: -1.36 }, R = 0.37, TOP = 0.148;

export function makeVacuum(room, sound, vinyl) {
  const g = new T.Group(); g.position.set(DOCK.x, 0, DOCK.z); room.group.add(g);
  const body = new T.Group(); body.scale.set(1, 1.3, 1); g.add(body);
  const gloss = (o) => new T.MeshPhysicalMaterial({ roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2, envMap: vinyl.env, envMapIntensity: 0.45, ...o }), shell = gloss({ color: 0xf4ede0 }), dark = gloss({ color: 0x2f2a3a, roughness: 0.5 }), teal = gloss({ color: 0x3f8f8c }), mats = [shell, dark, teal];
  vinyl.onEnv?.((e) => { for (const m of mats) { m.envMap = e; m.needsUpdate = true; } });
  const lathe = (pts) => new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a, b)), 56), put = (geo, m, x = 0, y = 0, z = 0, o = {}) => room.add(geo, m, x, y, z, { to: body, ...o });
  put(lathe([[0, 0.02], [R - 0.03, 0.02], [R - 0.004, 0.034], [R, 0.05], [R, 0.074], [R - 0.008, 0.088]]), dark); put(lathe([[R - 0.008, 0.088], [R - 0.018, 0.1], [R - 0.045, 0.108], [0, 0.111]]), shell);
  // The turret it looks about with, and a pair of eyes somebody stuck on.
  put(lathe([[0.066, 0.106], [0.066, 0.13], [0.058, 0.137], [0, 0.138]]), dark, 0, 0, -0.17); put(lathe([[0.03, 0.137], [0.03, 0.141], [0, 0.142]]), teal, 0, 0, -0.17, { cast: false });
  const pupils = [-1, 1].map((s) => { const a = s * 0.27, e = new T.Group(); e.position.set(Math.sin(a) * (R + 0.002), 0.071, Math.cos(a) * (R + 0.002)); e.rotation.y = a; body.add(e); put(new T.SphereGeometry(0.036, 20, 14), room.M.white, 0, 0, 0, { to: e, s: [1, 1, 0.42], cast: false }); return put(new T.SphereGeometry(0.018, 14, 10), dark, 0, -0.01, 0.0115, { to: e, s: [1, 1, 0.4], cast: false }); });
  const lamp = new T.MeshBasicMaterial({ color: 0x66e0b0 }); put(new T.TorusGeometry(0.034, 0.005, 8, 36).rotateX(Math.PI / 2), lamp, 0, 0.1125, 0.2, { cast: false }); const knob = put(lathe([[0, 0.012], [0.022, 0.011], [0.027, 0]].reverse()), teal, 0, 0.108, 0.2, { cast: false });
  { const [c, x] = canvas(512, 200); x.fillStyle = '#f7e6a8'; x.beginPath(); x.roundRect(4, 4, 504, 192, 14); x.fill(); x.fillStyle = '#3a2c44'; x.font = '700 128px "Shantell Sans Variable", "Comic Sans MS", cursive'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CRUMB', 256, 108); const t = texture(c); t.anisotropy = 8; put(new T.PlaneGeometry(0.21, 0.082).rotateX(-Math.PI / 2), room.mat(0xffffff, t, { transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), 0.02, 0.1125, 0.045, { cast: false, r: [0, 0.12, 0] }); }
  const brush = new T.Group(); brush.position.set(0.2, 0.012, 0.23); body.add(brush); for (let i = 0; i < 3; i++) put(new T.BoxGeometry(0.011, 0.006, 0.15).translate(0, 0, 0.075), dark, 0, 0, 0, { to: brush, r: [0, (i / 3) * TAU, 0], cast: false });
  const shade = room.contact(DOCK.x, DOCK.z, 0.95, 0.95, 0.55, 0.05), base = room.box(0.4, 0.17, 0.05, dark, DOCK.x, 0.085, ROOM.back + 1.0, { rad: 0.015 }); base.material = dark;

  let turnTo = 0, back = 0, stray = 0, left = 0, late = 0, tired = 0, snag = 0;
  const me = {
    group: g, x: DOCK.x, z: DOCK.z, yaw: 0, y: TOP, state: 'dock', speed: 0, turned: 0, bumps: 0, wait: false, eyes: 0, snagging: false,
    get from() { const a = me.yaw + Math.PI / 2, s = me.x + Math.sin(a) * 0.95 > 2.7 || me.x + Math.sin(a) * 0.95 < -1.9 ? -1 : 1; return [clamp(me.x + Math.sin(a) * 0.95 * s, -1.9, 2.7), clamp(me.z + Math.cos(a) * 0.95 * s, -0.9, 3)]; },
    get out() { return me.state !== 'dock'; }, get rests() { return tired; },
    start() { if (me.state !== 'dock') return; me.state = 'out'; left = 48; stray = 0; late = 0; turnTo = me.yaw + rnd(-0.5, 0.5); back = 0; sound.play('chime'); },
    home() { if (me.state === 'out') { me.state = 'home'; late = 0; sound.play('chime', 0.7); } },
    /** `rider` if somebody is on board. `cat` is where he is if not. */
    update(dt, { box, yarn, cat, rider, night }) {
      const was = me.yaw; tired = Math.max(0, tired - dt); const k = clamp(room.lightLevel ?? 1, 0.3, 1); for (const m of mats) m.envMapIntensity = 0.45 * k;
      if (me.out) {
        const wide = R + (rider ? 0.1 : 0.02), hits = (x, z) => { if (x < -2.12 + wide * 0.3 || x > 2.95 || z > 3.2 || z < -1.36) return true; if (Math.hypot(me.x - DOCK.x, me.z - DOCK.z) < 0.4) return false; for (const [a, b, r] of BLOCKS) if (Math.hypot(x - a, z - b) < r * 0.94 + wide * 0.8) return true; for (const [x0, x1, z0, z1] of BOX_BLOCKS) if (Math.hypot(x - clamp(x, x0, x1), z - clamp(z, z0, z1)) < wide * 0.85) return true; if (box.here && Math.hypot(x - box.pos.x, z - box.pos.z) < box.spec.w * 0.56 + wide) return true; return !rider && cat.y < 0.3 && Math.hypot(x - cat.x, z - cat.z) < 0.34 + wide; };
        left -= dt; if (left < 0) me.home();
        let goal = 0.46;
        // He is lying in the way. Wait a while, politely, then give up on being polite.
        const ahead = [cat.x - me.x, cat.z - me.z], stuck = !rider && cat.y < 0.3 && late < 50 && Math.hypot(...ahead) < R + 0.36 && (me.parking || ahead[0] * Math.sin(me.yaw) + ahead[1] * Math.cos(me.yaw) > 0) && me.state === 'home' && late > 6;
        if (me.state === 'home') {
          late += dt; const near = Math.hypot(me.x - DOCK.x, me.z - (DOCK.z + 0.55)); if (stray <= 0) turnTo = Math.atan2(DOCK.x - me.x, DOCK.z + 0.55 - me.z);
          if (near < 0.12 || me.parking) { me.parking = true; turnTo = 0; if (Math.abs(wrap(me.yaw)) < 0.06) { goal = 0; if (!stuck || cat.z > me.z) { me.x += (DOCK.x - me.x) * ease(3, dt); me.z -= dt * 0.22; } if (me.z <= DOCK.z) { me.z = DOCK.z; me.x = DOCK.x; me.yaw = 0; me.parking = false; me.state = 'dock'; me.speed = 0; snag = 0; me.snagging = false; tired = 40; sound.play('chime', 0.8); } } else goal = 0; }
        }
        if (me.out) {
          const off = wrap(turnTo - me.yaw); me.yaw += clamp(off * 5, -2.2, 2.2) * dt; if (Math.abs(off) > 0.5) goal *= 0.12; if (me.wait || stuck) goal = 0; if (back > 0) { back -= dt; goal = -0.22; } stray -= dt;
          me.speed += (goal - me.speed) * ease(back > 0 ? 14 : 5, dt); const x = me.x + Math.sin(me.yaw) * me.speed * dt, z = me.z + Math.cos(me.yaw) * me.speed * dt;
          if (me.speed > 0 && !me.parking && hits(x, z) && (late < 22)) { if (back <= 0) { me.bumps++; sound.play('bump'); back = 0.45; me.speed = 0; stray = rnd(0.9, 1.8); const mid = Math.atan2(0.4 - me.x, 1 - me.z); turnTo = Math.random() < 0.6 ? mid + rnd(-0.8, 0.8) : me.yaw + rnd(1.5, 3) * (Math.random() < 0.5 ? 1 : -1); } } else { me.x = clamp(x, -2.1, 3); me.z = clamp(z, DOCK.z, 3.3); }
          const yx = yarn.pos.x - me.x, yz = yarn.pos.z - me.z, e = Math.hypot(yx, yz) || 1;
          if (snag > 0) {
            snag = Math.max(0, snag - dt);
            if (yarn.held || yarn.carried || snag <= 0) { snag = 0; me.snagging = false; if (!yarn.held && !yarn.carried) yarn.push((yx / e) * 0.85, (yz / e) * 0.85, 0); }
            else { me.snagging = true; yarn.pos.x = clamp(me.x + Math.sin(me.yaw) * (R + 0.1), -2.0, 2.9); yarn.pos.z = clamp(me.z + Math.cos(me.yaw) * (R + 0.1), -1.1, 3.2); }
          } else if (e < R + 0.14 && !yarn.held && !yarn.carried) {
            if (Math.random() < 0.3) { snag = 3.2; me.snagging = true; }
            else yarn.push((yx / e) * 0.8, (yz / e) * 0.8, 0);
          } else me.snagging = false;
        }
      }
      me.turned = wrap(me.yaw - was); g.position.set(me.x, me.out ? Math.sin(left * 61) * 0.0008 : 0, me.z); g.rotation.y = me.yaw; brush.rotation.y += (me.out && !me.wait ? 13 : 0) * dt; shade.position.set(me.x, 0.05, me.z); shade.material.opacity = 0.5;
      lamp.color.setHex(me.state === 'out' ? 0x66e0b0 : me.state === 'home' ? 0xffb040 : 0x4f8f86).multiplyScalar(0.7 + night * 0.7); knob.position.y += ((me.out ? 0.103 : 0.108) - knob.position.y) * ease(10, dt);
      me.eyes += (clamp(me.turned / Math.max(dt, 0.001), -1, 1) - me.eyes) * ease(5, dt); pupils.forEach((p, i) => { p.position.x = me.eyes * 0.013; p.position.y = -0.01 + Math.abs(Math.sin(left * 9 + i)) * (me.out ? 0.004 : 0); });
      sound.motor(me.out ? (me.wait ? 0.4 : 1) : 0);
    },
  };
  return me;
}
