// The flight in plain 2D shapes. Kept for good, as ?plain. Reads the flight, never writes it.
import type { Juice } from './juice';
import { BOSS_SHAPES, drawEngine } from './bosses';
import { drawPowers } from './powers';
import { drawHull, HUE, silhouette } from './ship';
import { BLADE, HUB } from '../sim/foes/clockhand';
import { HEAD_GAP } from '../sim/foes/choir';
import { tooFast } from '../sim/flight';
import { groundAt } from '../sim/ground';
import { NEARBY } from '../sim/things';
import type { Flight, Foe, Pad, Point, Spark, Thing } from '../sim/types';

const C = { void: '#07040F', ink: '#120A24', dusk: '#2A1450', violet: '#5B2BA8', brass: '#C98A3A', copper: '#9A4B2C', iron: '#3A3550', bone: '#F2E3C6', ember: '#FF9A1F', cyan: '#27F5E6', magenta: '#FF2E88', acid: '#F6FF3D', gray: '#6B6678' };
const TAU = Math.PI * 2;
const AFTER = [C.magenta, C.violet, '#3B6BFF', C.cyan, C.cyan];

type Pen = CanvasRenderingContext2D;

const disc = (p: Pen, x: number, y: number, r: number, fill: string) => { p.fillStyle = fill; p.beginPath(); p.arc(x, y, r, 0, TAU); p.fill(); };
function poly(p: Pen, fill: string, ...xy: number[]) {
  p.fillStyle = fill; p.beginPath(); p.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
  p.closePath(); p.fill();
}
function line(p: Pen, stroke: string, width: number, ...xy: number[]) {
  p.strokeStyle = stroke; p.lineWidth = width; p.beginPath(); p.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
  p.stroke();
}
function spikes(p: Pen, r: number, n: number, turn: number) {
  p.fillStyle = C.ink; p.strokeStyle = C.magenta; p.lineWidth = 1.2; p.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = turn + (i * Math.PI) / n, d = i % 2 ? r * 0.55 : r;
    p.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  p.closePath(); p.fill(); p.stroke();
}
function ring(p: Pen, x: number, y: number, r: number, stroke: string, width: number, dash: number[] = []) {
  if (width <= 0) return;
  p.strokeStyle = stroke; p.lineWidth = width; p.setLineDash(dash); p.beginPath(); p.arc(x, y, r, 0, TAU); p.stroke(); p.setLineDash([]);
}
const GOLD = '#FFD23F';
const eyes = (p: Pen, gap: number, y: number) => { disc(p, -gap, y, 1.7, C.magenta); disc(p, gap, y, 1.7, C.magenta); };

/** One shape per kind of foe, drawn around (0, 0). Add a kind by adding a row. */
export const foeShapes: Record<string, (p: Pen, foe: Foe, time: number) => void> = {
  any: (p, _f, t) => { spikes(p, 14, 8, t); eyes(p, 4, -1); },
  moth: (p, f, t) => {
    const cling = f.mode === 'cling', w = 12 + 4 * Math.sin(f.t * (f.mode === 'tell' || cling ? 40 : 14));
    if (cling) { // the pull: a cord to the ship, with beads running down it
      line(p, C.magenta, 1.5, 0, 0, f.vx, f.vy);
      for (let i = 0; i < 3; i++) { const u = 1 - ((t * 2 + i / 3) % 1); disc(p, f.vx * u, f.vy * u, 2, C.magenta); }
    }
    for (const side of [-1, 1]) { poly(p, C.ink, 0, 0, side * w, -9, side * w * 0.8, 7); line(p, C.magenta, 1.2, 0, 0, side * w, -9, side * w * 0.8, 7, 0, 0); }
    line(p, C.magenta, 1, -2, -3, -5, -9); line(p, C.magenta, 1, 2, -3, 5, -9);
    eyes(p, 3, -2);
  },
  mine: (p, f, t) => {
    if (f.mode === 'tell') ring(p, 0, 0, 60, C.magenta, 1.5, [6, 6]); // how far it will reach
    spikes(p, f.mode === 'tell' && Math.sin(t * 30) > 0 ? 13 : 10, 10, 0);
    disc(p, 0, 0, 3 + (f.mode === 'tell' ? f.t * 5 : Math.sin(t * 3 + f.id) * 0.8), C.magenta);
  },
  snuffer: (p, f) => {
    const dome = [-14, 9, -11, -2, -12, -10, -6, -5, 0, -9, 6, -5, 12, -10, 11, -2, 14, 9];
    poly(p, C.ink, ...dome); line(p, C.magenta, 1.2, ...dome);
    const a = Math.max(-1.2, Math.min(1.2, f.b ?? 0));
    disc(p, Math.sin(a) * 4, 1 - Math.cos(a) * 2, 3, C.magenta);
    if (f.mode === 'tell') { disc(p, 0, -13, 2 + f.t * 7, C.magenta); disc(p, 0, -13, f.t * 4, C.ink); }
  },
  leech: (p, f) => {
    const up = f.mode === 'jump' ? 13 : f.mode === 'tell' ? 4 + f.t * 12 : 0;
    const body = [-13, 6, -9, -1 - up / 2, 0, -4 - up, 9, -1 - up / 2, 13, 6];
    poly(p, C.ink, ...body); line(p, C.magenta, 1.2, ...body, -13, 6);
    if (f.mode === 'idle') { line(p, C.magenta, 1.2, -6, 1, -2, 1); line(p, C.magenta, 1.2, 2, 1, 6, 1); }
    else eyes(p, 4, -up / 2);
  },
  ray: (p, f, t) => {
    for (const d of f.ink ?? []) {
      if (d.life <= 0) continue;
      p.globalAlpha = Math.min(1, d.life) * 0.9;
      disc(p, d.x - f.x, d.y - f.y, 7, C.ink); ring(p, d.x - f.x, d.y - f.y, 7, C.magenta, 1);
    }
    p.globalAlpha = 1;
    const back = f.vx > 0 ? -1 : 1, flap = Math.sin(t * 4 + f.id) * 5;
    const wings = [-22, flap, 0, -9, 22, flap, 0, 7];
    line(p, C.magenta, 1.5, 0, 4, back * 30, 2 + flap / 2);
    poly(p, C.ink, ...wings); line(p, C.magenta, 1.4, ...wings, -22, flap);
    if (f.mode !== 'idle') disc(p, back * 12, 3, f.mode === 'tell' ? 2 + f.t * 7 : 5, C.magenta);
    eyes(p, 4, -2);
  },
  choir: (p, f, t) => {
    if (f.mode === 'sing') ring(p, 0, 0, 140, C.magenta, 1, [3, 9]); // the ward
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * HEAD_GAP, open = i === f.a && f.mode === 'sing', next = i === f.a && f.mode === 'tell';
      p.save(); p.translate(x, open ? -4 : Math.sin(t * 3 + i * 2) * 2);
      spikes(p, open ? 13 : 11, 6, i);
      eyes(p, 3, -2);
      if (open) { disc(p, 0, 3, 4.5, C.magenta); disc(p, 0, 3, 2, C.bone); ring(p, 0, 0, 14 + ((t * 2) % 1) * 12, C.magenta, 1); }
      else line(p, C.magenta, 1.2, -3, 3, 3, 3);
      if (next) ring(p, 0, 0, 10 + f.t * 12, C.magenta, 2);
      p.restore();
    }
  },
  echo: (p, f) => {
    const hull = [0, -15, 8, -7, 8, 6, 14, 14, 8, 12, 4, 9, -4, 9, -8, 12, -14, 14, -8, 6, -8, -7];
    const hot = f.mode === 'hot';
    for (let i = 2; i >= 0; i--) { // afterimages behind it
      p.save(); p.translate(-f.vx * i * 0.13, -f.vy * i * 0.13);
      p.globalAlpha = i ? 0.35 - i * 0.1 : f.mode === 'idle' ? 0.8 : 1;
      poly(p, C.ink, ...hull); line(p, i === 2 ? C.violet : C.magenta, hot && !i ? 2.4 : 1.2, ...hull, 0, -15);
      p.restore();
    }
    p.globalAlpha = 1;
    poly(p, C.magenta, -3, 10, 3, 10, 0, hot ? 24 : 17);
    eyes(p, 3, -4);
  },
  gnat: (p, f, t) => {
    p.rotate(Math.atan2(f.vy, f.vx || 1e-6));
    const wing = 3.5 + Math.sin(t * 45 + f.id) * 2;
    line(p, C.violet, 1.2, -1, 0, -6, -wing - 2); line(p, C.violet, 1.2, -1, 0, -6, wing + 2);
    poly(p, C.ink, 9, 0, -6, -5.5, -3, 0, -6, 5.5); line(p, C.magenta, 1.6, 9, 0, -6, -5.5, -3, 0, -6, 5.5, 9, 0);
    disc(p, 2, 0, 1.5, C.magenta);
  },
  needle: (p, f, t) => {
    const tell = f.mode === 'tell', dash = f.mode === 'dash';
    p.rotate(tell ? (f.a ?? 0) : Math.hypot(f.vx, f.vy) > 1 ? Math.atan2(f.vy, f.vx) : (f.a ?? Math.PI / 2));
    if (tell) { // where it will fly, before it does
      p.setLineDash([9, 7]); p.lineDashOffset = -t * 40;
      line(p, C.magenta, 1.4, 20, 0, 420, 0);
      p.setLineDash([]); p.lineDashOffset = 0;
    }
    if (dash) {
      p.globalAlpha = 0.5; poly(p, C.magenta, -8, -3.5, -62, 0, -8, 3.5); p.globalAlpha = 1;
      line(p, C.magenta, 1.2, -14, -6, -40, -6); line(p, C.magenta, 1.2, -18, 6, -50, 6);
    }
    poly(p, C.ink, 20, 0, -2, -4, -15, 0, -2, 4); line(p, C.magenta, 1.4, 20, 0, -2, -4, -15, 0, -2, 4, 20, 0);
    line(p, C.magenta, 1.4, -9, -2, -16, -7); line(p, C.magenta, 1.4, -9, 2, -16, 7);
    disc(p, 2, 0, tell ? 2 + Math.min(1, f.t / 0.7) * 2 : 1.8, tell ? C.bone : C.magenta);
  },
  clockhand: (p, f) => {
    const a = f.a ?? Math.PI, live = f.mode === 'sweep';
    if (f.mode === 'dead') return;
    ring(p, 0, 0, BLADE, C.magenta, 0.6, [2, 10]);
    p.save(); p.rotate(a);
    if (f.mode === 'tell') { p.globalAlpha = 0.4; poly(p, C.magenta, -5 - f.t * 10, 0, 0, -BLADE - 5, 5 + f.t * 10, 0); p.globalAlpha = 1; line(p, C.magenta, 2, 8, -BLADE + 8, 24, -BLADE + 12, 16, -BLADE + 4); }
    poly(p, C.ink, -6, 0, 0, -BLADE, 6, 0); line(p, C.magenta, live ? 2.5 : 1, -6, 0, 0, -BLADE, 6, 0);
    p.restore();
    disc(p, 0, 0, 10, C.ink); ring(p, 0, 0, 10, C.magenta, 1.2); eyes(p, 3, 1);
    line(p, GOLD, 3, -14, -HUB, 14, -HUB); // land here
  },
};

function burning(p: Pen, foe: Foe, time: number, r: number) {
  for (let i = 0; i < 4; i++) { const u = (time * 1.8 + i / 4 + foe.id * 0.3) % 1; p.globalAlpha = 1 - u; disc(p, Math.sin(i * 2.4 + foe.id) * r, 6 - u * 30, 4.2 * (1 - u) + 0.6, i % 2 ? C.ember : C.acid); }
  p.globalAlpha = 1;
}
/** What every foe gets: the warning pulse, the burst, its health once hurt and a hunt's gold mark. */
function drawFoe(p: Pen, foe: Foe, time: number, juice?: Juice) {
  const shape = foeShapes[foe.kind] ?? foeShapes.any, boss = Object.hasOwn(BOSS_SHAPES, foe.kind) ? BOSS_SHAPES[foe.kind] : undefined;
  p.save(); p.translate(foe.x, foe.y);
  if (foe.mode === 'dead') {
    const u = Math.min(1, foe.t / 0.5);
    p.globalAlpha = 1 - u;
    if (foe.kind === 'gnat') p.scale(0.5, 0.5);
    if (foe.kind === 'mine' && foe.b) { disc(p, 0, 0, foe.b * Math.min(1, u * 2), C.magenta); ring(p, 0, 0, foe.b, C.bone, 2); }
    for (let i = 0; i < 8; i++) {
      const a = foe.id + i * (TAU / 8), d = 6 + u * (i % 2 ? 34 : 22);
      p.save(); p.translate(Math.cos(a) * d, Math.sin(a) * d); p.rotate(a + u * 5);
      poly(p, C.ink, -3, -3, 6, 0, -3, 3); line(p, C.magenta, 1, -3, -3, 6, 0, -3, 3);
      p.restore();
    }
    p.restore();
    return;
  }
  if (boss) {
    p.save(); boss(p, foe, time, !!juice?.flashed(foe.id) && foe.of !== undefined); p.restore();
    if (foe.burn) burning(p, foe, time, 18);
    p.restore();
    return;
  }
  if (foe.mode === 'tell' && foe.kind !== 'choir' && foe.kind !== 'needle') {
    const u = Math.min(1, foe.t / 0.6), beat = (foe.t * 3) % 1;
    ring(p, 0, 0, 14 + u * 10, C.magenta, 2 + u);
    ring(p, 0, 0, 16 + beat * 22, C.magenta, 2 * (1 - beat));
  }
  // A fresh hit: the same shape, all in bone.
  const { ink, magenta } = C;
  if (juice?.flashed(foe.id)) C.ink = C.magenta = C.bone;
  p.save(); if (foe.crown) p.scale(1.5, 1.5); shape(p, foe, time); p.restore();
  C.ink = ink; C.magenta = magenta;
  if (foe.burn) burning(p, foe, time, 10);
  if (foe.slowed || foe.stun) ring(p, 0, 0, 15, foe.stun ? HUE.volt : HUE.clock, 1.6, [4, 4]);
  if (foe.crown) { const y = -24 + Math.sin(time * 3) * 2; poly(p, GOLD, -11, y, -11, y - 11, -5, y - 5, 0, y - 13, 5, y - 5, 11, y - 11, 11, y); line(p, C.void, 1, -11, y, 11, y); }
  if (foe.max && foe.hp < foe.max && foe.kind !== 'gnat') { // a swarm of bars would be noise
    p.fillStyle = C.ink; p.fillRect(-14, 17, 28, 5);
    p.fillStyle = C.magenta; p.fillRect(-13, 18, 26 * Math.max(0, foe.hp / foe.max), 3);
  }
  if (foe.marked && !foe.crown) {
    const y = -30 + Math.sin(time * 4 + foe.id) * 2;
    poly(p, GOLD, -8, y - 10, 8, y - 10, 0, y);
    line(p, C.void, 1.2, -8, y - 10, 8, y - 10, 0, y, -8, y - 10);
  }
  p.restore();
}

/** Amber motes the dead leave. They blink before they go out. */
function drawSpark(p: Pen, s: Spark, time: number) {
  if (s.life < 1.5 && Math.floor(s.life * 6) % 2) return;
  const r = 3 + Math.sin(time * 9 + s.x) * 0.6;
  if (s.pulled) line(p, C.ember, 2, s.x - s.vx * 0.04, s.y - s.vy * 0.04, s.x, s.y);
  p.globalAlpha = 0.2; disc(p, s.x, s.y, r * 2.4, C.ember);
  p.globalAlpha = 1; disc(p, s.x, s.y, r, C.ember); disc(p, s.x, s.y, r * 0.45, C.bone);
}

/** The flame under the bell. For show. */
function flame(p: Pen, f: Flight) {
  const len = 34 + Math.sin(f.time * 47) * 4 + (f.boil > 0 ? 14 : 0);
  p.globalAlpha = 0.38; poly(p, C.ember, -8, 19, 8, 19, 13, 19 + len, -13, 19 + len);
  p.globalAlpha = 0.7; poly(p, C.ember, -6, 19, 6, 19, 0, 19 + len * 0.95);
  p.globalAlpha = 1; poly(p, f.boil > 0 ? C.acid : C.bone, -3.5, 19, 3.5, 19, 0, 19 + len * 0.55);
}

const star = (p: Pen, x: number, y: number, r: number, fill: string) => poly(p, fill, x, y - r, x + r * 0.25, y - r * 0.25, x + r, y, x + r * 0.25, y + r * 0.25, x, y + r, x - r * 0.25, y + r * 0.25, x - r, y, x - r * 0.25, y - r * 0.25);
function drawThing(p: Pen, f: Flight, t: Thing) {
  const heat = Math.min(1, t.heat), beat = Math.sin(f.time * 4 + t.id);
  if (t.kind === 'star') {
    if (t.done) return;
    if (t.vy) { p.globalAlpha = 0.5; poly(p, C.acid, t.x - 4, t.y, t.x + 4, t.y, t.x, t.y - 46); }
    p.globalAlpha = 0.16; disc(p, t.x, t.y, 22 + beat * 3, C.acid); p.globalAlpha = 1;
    if (!(t.life !== undefined && t.life < 1.5 && Math.floor(t.life * 6) % 2)) { star(p, t.x, t.y, 13 + beat, C.acid); star(p, t.x, t.y, 6, C.bone); }
    return;
  }
  const r = NEARBY[t.kind];
  if (!t.done) {
    // Come this close and it does the rest. The ring fills as it works.
    p.globalAlpha = 0.08; disc(p, t.x, t.y, r, C.ember);
    p.globalAlpha = 0.75; ring(p, t.x, t.y, r, C.ember, 1.8, [7, 9]); p.globalAlpha = 1;
    if (heat > 0) { p.strokeStyle = C.bone; p.lineWidth = 5; p.beginPath(); p.arc(t.x, t.y, r, -Math.PI / 2, -Math.PI / 2 + heat * TAU); p.stroke(); }
  }
  if (t.kind === 'vigil') {
    const size = 16 + heat * 26 + beat * (t.done ? 3 : 1.5);
    p.globalAlpha = 0.14 + heat * 0.15; disc(p, t.x, t.y, size * 2.2, C.ember); p.globalAlpha = 1;
    star(p, t.x, t.y, size * 1.25, heat > 0.5 ? C.ember : C.copper); disc(p, t.x, t.y, size * 0.5, t.done ? C.acid : C.ember);
    return;
  }
  line(p, C.iron, 3, t.x, t.y, t.x, groundAt(f.ground, t.x));
  if (t.done) { p.globalAlpha = 0.18; disc(p, t.x, t.y, 30 + beat * 2, C.ember); p.globalAlpha = 0.35; disc(p, t.x, t.y, 17, C.ember); p.globalAlpha = 1; }
  disc(p, t.x, t.y, 9, t.done ? C.ember : C.ink);
  if (t.done) disc(p, t.x, t.y, 4, C.bone); else if (heat > 0) disc(p, t.x, t.y, 8 * heat, C.copper);
  ring(p, t.x, t.y, 9, C.brass, 2); line(p, C.brass, 2.5, t.x - 6, t.y - 10, t.x + 6, t.y - 10);
}

/** A wall of ink with eyes in it, everything left of `f.darkX`. Fog never hides the ground. */
function drawDark(p: Pen, f: Flight, left: number, top: number, high: number, k: number) {
  const x = f.darkX, t = f.time;
  if (x <= left) return;
  p.globalAlpha = 0.9;
  p.fillStyle = C.void; p.beginPath(); p.moveTo(left - 10, top - 10);
  for (let y = top - 10; y <= top + high + 30; y += 22) p.lineTo(x + Math.sin(y * 0.11 + t * 3) * 7 + Math.sin(y * 0.031 - t * 1.7) * 9, y);
  p.lineTo(left - 10, top + high + 20); p.closePath(); p.fill();
  p.globalAlpha = 1; p.strokeStyle = C.violet; p.lineWidth = 4; p.stroke();
  p.beginPath();
  for (const g of f.ground) if (g.x <= x + 20) p.lineTo(g.x, g.y);
  p.strokeStyle = C.cyan; p.lineWidth = Math.max(2.5, 2 / k); p.stroke();
  for (let i = 0; i < 9; i++) {
    const ex = x - 26 - ((i * 47) % 90), ey = top + ((i * 113 + 40) % high) + Math.sin(t + i) * 6;
    if (Math.sin(t * 0.9 + i * 2.4) > -0.9) { disc(p, ex - 4, ey, 2.2, C.magenta); disc(p, ex + 4, ey, 2.2, C.magenta); }
  }
}

function drawShip(p: Pen, f: Flight, x: number, y: number, angle: number) {
  let aim: Foe | null = null, near = GUN_SIGHT;
  for (const q of f.foes) { const d = Math.hypot(q.x - x, q.y - y); if (q.mode !== 'dead' && d < near) { near = d; aim = q; } }
  p.save(); p.translate(x, y); p.rotate(angle);
  if (f.ship.thrusting && f.rewind <= 0) flame(p, f);
  drawHull(p, f, aim ? Math.atan2(aim.y - y, aim.x - x) - angle : null);
  p.restore();
  // Shields, one ring each.
  for (let i = 0; i < f.ship.armor; i++) { p.globalAlpha = 0.75; ring(p, x, y, 29 + i * 4, C.cyan, 1.8); }
  p.globalAlpha = 1;
}

function person(p: Pen, x: number, y: number, suit: string) {
  p.fillStyle = suit; p.fillRect(x - 3, y - 8, 6, 8);
  disc(p, x, y - 12, 5, C.bone); disc(p, x, y - 12, 3.5, C.ink);
  disc(p, x - 1.4, y - 12.5, 0.9, C.cyan); disc(p, x + 1.4, y - 12.5, 0.9, C.cyan);
}

function drawPad(p: Pen, f: Flight, pad: Pad, i: number) {
  const { x, y, half, kind } = pad, gate = kind === 'gate';
  const color = kind !== 'camp' ? C.ember : C.cyan;
  p.fillStyle = C.iron; p.fillRect(x - half, y, half * 2, 5);
  p.fillStyle = color; p.fillRect(x - half, y - 1, half * 2, 2.5);
  disc(p, x - half, y, 2.5, color); disc(p, x + half, y, 2.5, color);
  if (gate) {
    const r = Math.min(half, 58);
    p.strokeStyle = f.gateOpen ? C.ember : C.iron; p.lineWidth = 7;
    p.beginPath(); p.moveTo(x - r, y); p.lineTo(x - r, y - 40); p.arc(x, y - 40, r, Math.PI, 0); p.lineTo(x + r, y); p.stroke();
    disc(p, x, y - 40 - r, 5, f.gateOpen ? C.bone : C.gray);
  }
  if (kind === 'camp' && pad.crew && !pad.done) {
    // Walks to the ship while boarding.
    const home = x + half * 0.6, walk = f.ship.landed === i ? Math.min(1, f.ship.boarding / 1.2) : 0;
    const wave = f.ship.landed === i ? 0 : Math.sin(f.time * 5) * 4;
    const px = home + (f.ship.x - home) * walk;
    person(p, px, y, C.violet);
    if (!walk) line(p, C.bone, 1.5, px + 3, y - 6, px + 8, y - 11 - wave);
  }
  if (f.cards.lamps && pad.lamp !== undefined) { line(p, C.brass, 3, x, y, x, y - 24); disc(p, x, y - 28, 6, HUE.home); p.globalAlpha = 0.2; disc(p, x, y - 28, 15, HUE.home); p.globalAlpha = 1; }
}

const GUN_SIGHT = 260, CROWD = 4, CROWD_REACH = 350;
interface Cam { x: number; y: number; h: number; t: number; at: number; z: number }
const cams = new WeakMap<Flight, Cam>();

export function camera(f: Flight, x: number, y: number, w: number, h: number): Cam {
  const s = f.ship, boss = f.spec.kind === 'boss', base = boss ? 560 : f.spec.kind === 'engine' ? 620 : w >= h ? 470 : 570;
  const toPad = Math.min(...f.pads.map((p) => Math.hypot(p.x - x, p.y - y)));
  const fast = Math.min(1, Math.hypot(s.vx, s.vy) / 220);
  const near = Math.max(0, Math.min(1, (260 - toPad) / 110));
  let cam = cams.get(f);
  // A crowd pulls the camera back, more slowly than it follows, so it does not pump as foes die.
  let crowd = 0;
  for (const q of f.foes) if (q.mode !== 'dead' && Math.hypot(q.x - x, q.y - y) < CROWD_REACH) crowd++;
  const step = cam ? Math.max(0, f.time - cam.t) : 0, want = crowd >= CROWD ? 1.22 : 1;
  const z = cam ? cam.z + (want - cam.z) * (1 - Math.exp(-step * 2)) : 1;
  let viewH = boss ? base : base * ((1 + 0.3 * fast) * (1 - near) + 0.85 * near) * z;
  // The lowest ground in sight stays on screen.
  const reach = (viewH * w) / h / 2 + 40;
  let floor = groundAt(f.ground, x);
  for (const g of f.ground) if (g.x > x - reach && g.x < x + reach) floor = Math.max(floor, g.y);
  const clear = Math.max(80, viewH * 0.24); // the readouts are at the top
  const under = viewH * (w < h ? 0.35 : 0.13); // and the bar and the buttons at the bottom
  viewH = Math.max(viewH, floor - y + clear + under + 10);
  const viewW = (viewH * w) / h;
  // In a boss fight, look between the two of you as far as the screen allows.
  const foe = boss ? f.foes.find((q) => q.marked && q.mode !== 'dead') : undefined;
  const lead = foe ? Math.max(-viewW * 0.3, Math.min(viewW * 0.3, (foe.x - x) * 0.5)) : s.vx * 0.35;
  const cx = viewW >= f.width ? f.width / 2 : Math.max(viewW / 2, Math.min(f.width - viewW / 2, x + lead));
  let cy = y + s.vy * 0.35 - viewH * 0.07; // more sky than ground: that is where the Hush come from
  cy = Math.max(cy, floor + under - viewH / 2);
  cy = Math.min(cy, y - clear + viewH / 2);
  if (boss || f.spec.kind === 'engine') cy = Math.min(cy, floor - viewH * (w < h ? 0.2 : 0.28)); // what matters there is above you
  if (!cam) cams.set(f, (cam = { x: cx, y: cy, h: viewH, t: f.time, at: performance.now() / 1000, z }));
  cam.z = z;
  // Followed on the screen's own clock. The sim's moves in whole steps, two one frame and one the next, and that shows as a shiver.
  const now = performance.now() / 1000, sim = f.time - cam.t, dt = sim > 0.25 ? sim : Math.min(0.05, Math.max(0, now - cam.at)), follow = (rate: number) => 1 - Math.exp(-dt * (f.rewind > 0 ? 12 : rate));
  cam.x += (cx - cam.x) * follow(6.5); cam.y += (cy - cam.y) * follow(6.5); cam.h += (viewH - cam.h) * follow(viewH > cam.h ? 4 : 1.8); cam.t = f.time; cam.at = now;
  return cam;
}

/** Where the rewind has got to: back along the last 2 s of the track. */
export function rewound(f: Flight): Point {
  const end = f.track.length - 1, from = Math.max(f.leftAt ?? 0, end - 60);
  const done = Math.max(0, Math.min(1, 1 - f.rewind / 0.9));
  return f.track[Math.round(end - (end - from) * done)] ?? f.pads[f.lastPad];
}

export function drawPlain(p: CanvasRenderingContext2D, f: Flight, prev: { x: number; y: number; angle: number }, alpha: number, w: number, h: number, juice?: Juice): void {
  const s = f.ship;
  let x = prev.x + (s.x - prev.x) * alpha, y = prev.y + (s.y - prev.y) * alpha, angle = prev.angle + (s.angle - prev.angle) * alpha;
  if (f.rewind > 0) { const at = rewound(f); x = at.x; y = at.y; angle = 0; }
  const cam = camera(f, x, y, w, h), k = h / cam.h;
  const left = cam.x - w / k / 2, right = cam.x + w / k / 2, top = cam.y - cam.h / 2, bottom = cam.y + cam.h / 2;

  p.save();
  p.fillStyle = C.void; p.fillRect(0, 0, w, h);
  // Stars, in two layers that drift at a fraction of the camera.
  for (let i = 0; i < 110; i++) {
    const deep = i % 2 ? 0.08 : 0.2;
    const sx = (((i * 97.31) % 1) * w * 0.3 + i * 53.7 - cam.x * deep * k) % w, sy = (i * 131.9 - cam.y * deep * k) % h;
    p.fillStyle = i % 7 ? C.violet : C.bone;
    p.fillRect((sx + w) % w, (sy + h) % h, i % 2 ? 1.2 : 2, i % 2 ? 1.2 : 2);
  }
  const [jx, jy] = juice?.offset() ?? [0, 0];
  p.translate(jx, jy);
  p.scale(k, k); p.translate(-left, -top);

  // Ground, with its lit lip.
  p.beginPath(); p.moveTo(-400, f.ground[0].y);
  for (const g of f.ground) p.lineTo(g.x, g.y);
  p.lineTo(f.width + 400, f.ground[f.ground.length - 1].y);
  p.lineTo(f.width + 400, bottom + 50); p.lineTo(-400, bottom + 50); p.closePath();
  p.fillStyle = C.dusk; p.fill();
  p.beginPath(); p.moveTo(-400, f.ground[0].y);
  for (const g of f.ground) p.lineTo(g.x, g.y);
  p.lineTo(f.width + 400, f.ground[f.ground.length - 1].y);
  p.strokeStyle = C.cyan; p.lineWidth = Math.max(2.5, 2 / k); p.lineJoin = 'round'; p.stroke();

  f.pads.forEach((pad, i) => { if (pad.kind === 'engine') drawEngine(p, f, pad, juice?.wonFor() ?? 0); drawPad(p, f, pad, i); });

  for (const t of f.things) drawThing(p, f, t);

  for (const foe of f.foes) if (foe.mode !== 'cling') drawFoe(p, foe, f.time, juice);
  for (const spark of f.sparks ?? []) drawSpark(p, spark, f.time);
  for (const shot of f.shots) {
    p.globalAlpha = 0.25; disc(p, shot.x, shot.y, 9, C.magenta); p.globalAlpha = 1;
    disc(p, shot.x, shot.y, 5, C.magenta); disc(p, shot.x, shot.y, 2.2, C.bone);
  }

  if (f.rewind > 0) {
    p.globalAlpha = 0.5;
    const from = Math.max(f.leftAt ?? 0, f.track.length - 60);
    for (let i = from + 1; i < f.track.length; i++) line(p, C.violet, 2, f.track[i - 1].x, f.track[i - 1].y, f.track[i].x, f.track[i].y);
    p.globalAlpha = 1;
  }
  if (s.flicker > 0 && f.dash) {
    // Afterimages trail back along the dash, no further than where it began.
    const d = Math.hypot(s.flickerX, s.flickerY) || 1, gone = Math.hypot(x - f.dash.x, y - f.dash.y);
    for (let i = 5; i > 0; i--) {
      const back = Math.min(gone, i * 18);
      p.save(); p.globalAlpha = 0.65 - i * 0.09;
      p.translate(x - (s.flickerX / d) * back, y - (s.flickerY / d) * back); p.rotate(angle);
      silhouette(p, AFTER[i - 1], f);
      p.restore();
    }
  }
  if (f.spec.kind === 'engine') followers(p, f);
  juice?.under(p, x, y, f.time);
  drawShip(p, f, x, y, angle);
  if (s.safe > 0.15 && f.rewind <= 0 && s.landed === null) { p.globalAlpha = 0.35 + 0.25 * Math.sin(f.time * 12); ring(p, x, y, 27, C.bone, 2.5); p.globalAlpha = 1; } // nothing can touch it yet
  for (const foe of f.foes) if (foe.mode === 'cling') drawFoe(p, foe, f.time, juice); // over the ship, where it can be seen
  drawPowers(p, f);
  juice?.world(p);

  drawDark(p, f, left, top, cam.h, k);
  p.restore();
  if (f.frozen > 0) { p.globalAlpha = 0.18; p.fillStyle = HUE.clock; p.fillRect(0, 0, w, h); p.globalAlpha = 1; }
  juice?.screen(p, left, top, k, w, h);

  arrow(p, f, left, top, k, w, h);
  words(p, f, (x - left) * k, (y - top) * k, w, h);
}

/** Everyone who got home comes along for the last flight, a light each, strung out behind. */
function followers(p: Pen, f: Flight) {
  f.gear.friends.forEach((id, i) => {
    const at = f.track[f.track.length - 1 - (i + 1) * 9];
    if (!at) return;
    const y = at.y + Math.sin(f.time * 2 + i) * 6;
    p.globalAlpha = 0.2; disc(p, at.x, y, 12, C.ember); p.globalAlpha = 1;
    disc(p, at.x, y, 4, C.ember); disc(p, at.x, y, 1.8, C.bone);
  });
}

/** Points at the next stop when it is off screen: what the Gate waits for, a camp, or the Gate. */
export function arrow(p: Pen, f: Flight, left: number, top: number, k: number, w: number, h: number) {
  const { ship } = f, near = <T extends Point>(list: T[]): T | undefined => list.sort((a, b) => Math.abs(a.x - ship.x) - Math.abs(b.x - ship.x))[0];
  const asked: Point | undefined = f.gateOpen ? undefined : near<Point>(f.spec.kind === 'hunt' || f.spec.kind === 'boss' ? f.foes.filter((e) => e.marked && e.mode !== 'dead') : f.things.filter((t) => !t.done && (t.kind !== 'star' || !!t.vy)));
  const camp = f.pads.find((q) => q.kind === 'camp' && !q.done), next = asked ?? camp ?? f.pads[f.pads.length - 1];
  const x = (next.x - left) * k, y = (next.y - top) * k;
  if (x >= 0 && x <= w && y >= 0 && y <= h) return;
  const ax = Math.max(22, Math.min(w - 22, x)), ay = Math.max(70, Math.min(h - 70, y));
  p.save(); p.translate(ax, ay); p.rotate(Math.atan2(y - ay, x - ax));
  poly(p, asked ? GOLD : camp ? C.cyan : C.ember, 14, 0, -8, -10, -3, 0, -8, 10);
  p.restore();
}

/** The few words that belong beside the ship, and why it crashed. */
export function words(p: Pen, f: Flight, x: number, y: number, w: number, h: number) {
  const s = f.ship, speed = Math.hypot(s.vx, s.vy);
  p.save();
  p.textAlign = 'center'; p.font = '800 15px Overpass, system-ui, sans-serif';
  p.lineWidth = 4; p.strokeStyle = C.void; p.lineJoin = 'round';
  const say = (text: string, ty: number, fill: string) => { const tx = Math.max(80, Math.min(w - 80, x)); p.strokeText(text, tx, ty); p.fillStyle = fill; p.fillText(text, tx, ty); };
  if (f.state === 'flying' && f.rewind <= 0) {
    if (f.edge) say('sparks x2', y + 62, HUE.hollow);
    if (f.style === 'classic') say(`speed ${Math.round(speed)} / ${Math.round(f.stats.speedTol)}`, Math.max(20, y - 50), speed < f.stats.speedTol ? C.cyan : C.magenta);
    else if (tooFast(f)) say('TOO FAST', Math.max(20, y - 56), '#FF5BA5');
  }
  if (f.rewind > 0) { p.font = '800 20px Overpass, system-ui, sans-serif'; p.strokeText(f.why, w / 2, h * 0.34); p.fillStyle = C.bone; p.fillText(f.why, w / 2, h * 0.34); }
  p.restore();
}
