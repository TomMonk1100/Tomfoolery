// The old game's terrain (lander/levels.ts), fitted to a FlightSpec.
import { stream } from './rng';
import type { FlightGear, FlightSpec, Pad, Point, ShipStats } from './types';

export const WORLD_H = 800;
const EDGE = 230, HOP = 500;
const CREW = ['marlow', 'fig', 'juno', 'moss', 'wren', 'clove', 'dusty', 'vesper', 'tansy', 'biscuit'];
type Shape = 'flat' | 'hills' | 'rough' | 'canyon';

const ACTS: { gravity: [number, number]; wind: [number, number]; gust: number; shapes: Shape[]; moves: number; speed: number }[] = [
  { gravity: [58, 80], wind: [0, 10], gust: 0.5, shapes: ['flat', 'hills'], moves: 0, speed: 0 },
  { gravity: [85, 110], wind: [8, 20], gust: 0.7, shapes: ['hills', 'rough'], moves: 0.3, speed: 25 },
  { gravity: [112, 130], wind: [10, 26], gust: 1, shapes: ['rough', 'canyon'], moves: 0.5, speed: 40 },
];
const MODS = { cadet: { grav: 0.85, wind: 0.7, pad: 1.25 }, pilot: { grav: 1, wind: 1, pad: 1 } };

export function groundAt(points: Point[], x: number): number {
  const n = points.length;
  if (x <= points[0].x) return points[0].y;
  if (x >= points[n - 1].x) return points[n - 1].y;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].x <= x) lo = mid; else hi = mid;
  }
  const a = points[lo], b = points[hi];
  return a.y + (b.y - a.y) * ((x - a.x) / (b.x - a.x || 1));
}

export function makeGround(spec: FlightSpec, gear: FlightGear, stats: ShipStats) {
  const act = ACTS[spec.act], mod = MODS[spec.difficulty], arena = spec.kind === 'boss' || spec.kind === 'engine', first = arena || spec.act === 0 && spec.layer === 0;
  const rand = stream(spec.seed, 'terrain'), air = stream(spec.seed, 'wind'), crew = stream(spec.seed, 'crew');
  const plan = stream(spec.seed, 'plan');
  const more = plan() < 0.5, shape: Shape = first ? 'flat' : act.shapes[Math.floor(plan() * act.shapes.length)];
  const usual = spec.act === 0 ? (spec.layer === 0 ? 1 : 2) : spec.act === 1 ? 2 : more ? 3 : 2;
  // A rescue has more camps than the rest. A boss has none, and more sky.
  const camps = arena ? 0 : (first || spec.kind !== 'rescue' ? 1 : usual) + (gear.extraCamp ? 1 : 0) + Number(spec.kind === 'hunt' || spec.kind === 'vigil');
  const hop = spec.kind === 'engine' ? 1900 : arena ? 760 : HOP;

  const gravity = (act.gravity[0] + (act.gravity[1] - act.gravity[0]) * Math.min(1, spec.layer / 4)) * mod.grav;
  const wind = arena ? 0 : (act.wind[0] + (act.wind[1] - act.wind[0]) * air()) * mod.wind * (air() < 0.5 ? -1 : 1);
  const gust = wind * act.gust;

  const width = EDGE * 2 + hop * (camps + 1), count = camps + 2;
  const least = stats.halfWidth + 14;
  const gateHalf = Math.max(least, (68 - spec.act * 8 - spec.layer * 2) * mod.pad);
  const campHalf = Math.max(least, gateHalf * 0.88);

  // Pads first, each at its own height; the ground between is then raised into
  // something that has to be flown over.
  const relief = first ? 0 : shape === 'flat' ? 0.05 : 0.11;
  const sites = Array.from({ length: count }, (_, i) => ({
    x: EDGE + hop * i + (i > 0 && i < count - 1 ? (rand() - 0.5) * hop * 0.16 : 0),
    y: WORLD_H * (0.72 + (rand() - 0.5) * relief),
  }));
  const peaks = sites.slice(1).map(() => {
    const top = first ? 0 : shape === 'flat' ? 0.09 : shape === 'hills' ? 0.2 : 0.29;
    return { h: WORLD_H * top * (0.7 + rand() * 0.6), lean: 0.38 + rand() * 0.24, phase: rand() * 6 };
  });

  // A moving Gate: the ground is flat across its whole travel.
  const moving = !arena && rand() < act.moves, side = rand() > 0.5 ? 1 : -1;
  const range = moving ? Math.max(0, Math.min(90, EDGE - gateHalf - 30)) : 0;
  const startHalf = Math.max(50, least);

  const ground: Point[] = [], segments = Math.round(width / 20);
  const grain = first ? 4 : shape === 'rough' ? 30 : shape === 'canyon' ? 8 : 12;
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * width;
    let g = 0;
    while (g < count - 2 && sites[g + 1].x <= x) g++;
    const left = sites[g], right = sites[g + 1], peak = peaks[g], past = x > sites[count - 1].x;
    const u = past ? 1 : Math.max(0, Math.min(1, (x - left.x) / (right.x - left.x)));
    const base = past ? sites[count - 1].y : left.y + (right.y - left.y) * u * u * (3 - 2 * u);
    let h: number;
    if (shape === 'canyon') {
      // Mesas: steep walls, broad tops, the pads down in the slots.
      h = Math.max(0, Math.min(1, (Math.min(u, 1 - u) - 0.2) / 0.07)) * (0.93 + 0.07 * Math.sin(i * 0.9 + peak.phase));
    } else {
      const skew = Math.max(0, u < peak.lean ? u / peak.lean : (1 - u) / (1 - peak.lean));
      h = shape === 'rough' ? skew ** 1.25 : Math.sin((skew * Math.PI) / 2) ** 2;
    }
    const noise = (rand() - 0.5) * grain + Math.sin(i * 0.55 + peak.phase) * (first ? 2 : 7);
    const rim = Math.max(0, 1 - Math.min(x, width - x) / (EDGE * 0.45)); // rising ends read as the edge of the map
    const y = base - peak.h * h - noise - rim * rim * WORLD_H * 0.2;
    ground.push({ x, y: Math.max(WORLD_H * 0.33, Math.min(WORLD_H * 0.8, y)) });
  }

  // Exact vertices at each pad's lips, with the ground around eased in.
  sites.forEach((s, i) => {
    const half = (i === count - 1 ? gateHalf + range : i === 0 ? startHalf : campHalf) + 18;
    for (const p of ground) {
      const d = Math.abs(p.x - s.x) - half;
      if (d <= 0) p.y = s.y;
      else if (d < 56) p.y = s.y + (p.y - s.y) * (d / 56);
    }
    ground.push({ x: s.x - half, y: s.y }, { x: s.x + half, y: s.y });
  });
  ground.sort((a, b) => a.x - b.x);

  let pool = (spec.act === 2 ? [...CREW, 'cinder'] : CREW).filter((c) => c !== gear.coPilot && !gear.friends.includes(c));
  if (pool.length < camps) pool = CREW.filter((c) => c !== gear.coPilot);
  const draw = () => pool.splice(Math.floor(crew() * pool.length), 1)[0];
  const pads: Pad[] = sites.map((s, i) => {
    if (i === 0) return { x: s.x, y: s.y, half: startHalf, kind: 'start', scrap: 0, done: true, paid: true };
    if (i === count - 1) {
      const gate: Pad = { x: s.x, y: s.y, half: gateHalf, kind: spec.kind === 'engine' ? 'engine' : 'gate', scrap: 0, done: false };
      return range ? { ...gate, range, vx: side * act.speed, baseX: s.x } : gate;
    }
    return { x: s.x, y: s.y, half: campHalf, kind: 'camp', crew: first && i === 1 && pool.includes('marlow') ? pool.splice(pool.indexOf('marlow'), 1)[0] : draw(), scrap: 10 + Math.floor(crew() * 11), done: false };
  });

  return { width, ground, pads, gravity, wind, gust };
}
