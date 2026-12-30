import { mulberry32 } from './rng';
import { DIFF_MODS } from './stats';
import type {
  Camp, Canister, CrewKind, Critter, Difficulty, LevelConfig, Pad, Planet, Site, Star, Terrain, TerrainPoint, TerrainStyle, Ufo,
} from './types';

// --- Endless level generator -------------------------------------------------
// First ten levels keep their hand-picked names; everything about the config
// is procedural and deterministic per (level index, difficulty). Pressure
// unlocks on a schedule (wind → asteroids → canyon → moving pads → fog →
// UFOs) and then keeps creeping upward forever, with hard caps so deep runs
// stay physically possible.
const LEVEL_NAMES = [
  'First Light', 'Rolling Dust', 'Crosswind Valley', 'Narrow Shelf', 'Debris Field',
  'The Canyon', 'Shifting Pad', 'Ashen Plains', 'The Storm', 'Last Descent',
];
const NAME_ADJ = ['Silent', 'Iron', 'Hollow', 'Burning', 'Frozen', 'Crimson', 'Wandering', 'Shattered', 'Pale', 'Deep', 'Broken', 'Static'];
const NAME_NOUN = ['Reach', 'Basin', 'Divide', 'Expanse', 'Ridge', 'Verge', 'Steppe', 'Rift', 'Plateau', 'Maw', 'Hollows', 'Drift'];

// The world has one fixed scale on every screen; the camera decides how much
// of it is visible. Flights run left to right from the launch pad to base.
export const WORLD_H = 800;
export const CAMP_FUEL = 60; // a camp's tank: over half of an un-upgraded ship's
export const CEILING = 130;
const EDGE = 230;      // launch pad and base sit this far in from the ends
const HOP = 640;       // distance between neighbouring pads

export function worldWidth(cfg: Pick<LevelConfig, 'camps' | 'gravity'>): number {
  return EDGE * 2 + HOP * (cfg.camps + 1);
}

/** One camp to learn on, then a longer route every other level. */
export function campCount(idx: number): number {
  return idx < 2 ? 1 : idx < 5 ? 2 : idx < 10 ? 3 : 4;
}

const CREW: { name: string; kind: CrewKind }[] = [
  { name: 'Scout', kind: 'dog' }, { name: 'Theo', kind: 'cat' }, { name: 'Pip', kind: 'robot' },
  { name: 'Juno', kind: 'astronaut' }, { name: 'Moss', kind: 'astronaut' }, { name: 'Wren', kind: 'astronaut' },
  { name: 'Okra', kind: 'astronaut' }, { name: 'Dusty', kind: 'astronaut' },
];

export function levelConfigFor(idx: number, diff: Difficulty): LevelConfig {
  const m = DIFF_MODS[diff];
  const r = mulberry32(idx * 7919 + 101);

  // §Commit 5 (v11): every 10th level (10, 20, 30…) is a "surge" — a
  // harder spike level with guaranteed debris, extra UFOs, faster hostile
  // fire, and a bigger stardust payout. Pure function of idx — consumes no
  // rng calls, so it never perturbs the existing r() sequence below (I7).
  const surge = (idx + 1) % 10 === 0 && idx > 0;

  const ramp = Math.min(1, idx / 14);              // main climb over ~15 levels
  const creep = Math.max(0, idx - 14) * 0.015;     // gentle endless creep after

  const gravity = Math.min(170, (55 + idx * 2.4 + creep * 60) * m.grav);

  const windBase = idx < 2 ? 0 : (6 + 18 * ramp + creep * 20) * (0.45 + r() * 0.65) + Math.max(0, idx - 20) * 0.25;
  const wind = Math.min(40, windBase * m.wind);
  const windGust = wind * (0.5 + r() * 0.5);

  const styles: TerrainStyle[] =
    idx < 1 ? ['flat'] :
    idx < 3 ? ['flat', 'hills'] :
    idx < 5 ? ['hills', 'rough'] :
    ['hills', 'rough', 'canyon'];
  const terrain = styles[Math.floor(r() * styles.length)];

  const padWidth = Math.max(62, (136 - idx * 4 - creep * 30) * m.pad);

  const movingPad = idx >= 6 && r() < Math.min(0.65, 0.32 + idx * 0.015);
  // Fog is disabled for now — even after the v9 visibility rework it read
  // as "unviewable" in real play. All the plumbing (config flag, overlay
  // renderer, scanner counter, beacon pulses) is kept so it can return
  // later as a rarer, gentler variant.
  const fog = false;
  void r(); // burn the roll fog used to consume, keeping level seeds stable
  let asteroids = idx >= 4 && r() < 0.55 ? Math.min(8, Math.round((2 + Math.floor(idx / 5)) * m.hazard)) : 0;
  // Surge levels always have debris, even if the base roll didn't hit.
  if (surge) asteroids = Math.min(10, Math.max(3, asteroids + 3));
  let ufos = idx >= 8 && r() < 0.45 ? Math.min(5, Math.max(1, Math.round((1 + Math.floor(idx / 9)) * m.hazard))) : 0;
  // Surge UFO floor only applies once the idx >= 8 unlock has kicked in —
  // guards a hypothetical future renumbering (§5 resolution 6).
  if (surge && idx >= 8) ufos = Math.min(6, Math.max(2, ufos + 2));

  const baseName = idx < LEVEL_NAMES.length
    ? LEVEL_NAMES[idx]
    : `${NAME_ADJ[Math.floor(r() * NAME_ADJ.length)]} ${NAME_NOUN[Math.floor(r() * NAME_NOUN.length)]}`;
  const name = baseName + (surge ? ' — Surge' : '');

  // Hostile shots get faster from level 11 onward, asymptoting at +80%;
  // surge levels add a further +15% on top.
  const projSpeed = (130 * (1 + Math.min(0.8, Math.max(0, idx - 10) * 0.02))) * (surge ? 1.15 : 1);

  return {
    name,
    gravity,
    wind,
    windGust,
    terrain,
    padWidth,
    camps: campCount(idx),
    fog,
    asteroids,
    movingPad,
    padSpeed: movingPad ? Math.min(58, 24 + idx * 1.1) : 0,
    ufos,
    seed: idx * 13 + 7,
    surge,
    projSpeed,
  };
}

export function terrainYAt(points: TerrainPoint[], x: number): number {
  const n = points.length;
  if (n === 0) return 0;
  if (x <= points[0].x) return points[0].y;
  const last = points[n - 1];
  if (x >= last.x) return last.y;
  let lo = 0;
  let hi = n - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const a = points[mid];
    const b = points[mid + 1];
    if (x < a.x) {
      hi = mid - 1;
    } else if (x > b.x) {
      lo = mid + 1;
    } else {
      const t = (x - a.x) / (b.x - a.x || 1);
      return a.y + (b.y - a.y) * t;
    }
  }
  return last.y;
}

export function generateTerrain(cfg: LevelConfig, width: number, height: number): Terrain {
  const rand = mulberry32(cfg.seed * 9973 + 17);
  const halfW = cfg.padWidth / 2;
  const campHalf = Math.max(40, halfW * 0.88);

  // Pads first: evenly spaced, each at its own height. The ground between is
  // then raised into something that has to be flown over.
  const count = cfg.camps + 2;
  const edge = Math.min(EDGE, width * 0.16);
  const gap = (width - edge * 2) / (count - 1);
  const relief = cfg.terrain === 'flat' ? 0.05 : 0.11;
  const sites = Array.from({ length: count }, (_, i) => ({
    x: edge + gap * i + (i > 0 && i < count - 1 ? (rand() - 0.5) * gap * 0.16 : 0),
    y: height * (0.72 + (rand() - 0.5) * relief),
  }));
  const peaks = sites.slice(1).map(() => {
    const top = cfg.terrain === 'flat' ? 0.09 : cfg.terrain === 'hills' ? 0.2 : 0.29;
    return { h: height * top * (0.7 + rand() * 0.6), lean: 0.38 + rand() * 0.24, phase: rand() * 6 };
  });

  // Moving base: the ground is flat across the whole travel corridor, so the
  // pad can never slide below the surface.
  const range = cfg.movingPad ? Math.max(0, Math.min(90, edge - halfW - 30)) : 0;
  const flats = sites.map((site, i) => ({
    ...site, half: (i === count - 1 ? halfW + range : i === 0 ? 62 : campHalf) + 18,
  }));

  const points: TerrainPoint[] = [];
  const segments = Math.max(40, Math.round(width / 20));
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * width;
    const g = Math.max(0, Math.min(sites.length - 2, sites.findIndex((q) => q.x > x) - 1));
    const left = sites[g], right = sites[g + 1], peak = peaks[g];
    const past = x > sites[sites.length - 1].x;
    const u = past ? 1 : Math.max(0, Math.min(1, (x - left.x) / (right.x - left.x)));
    const base = past ? sites[sites.length - 1].y : left.y + (right.y - left.y) * u * u * (3 - 2 * u);
    let shape: number;
    if (cfg.terrain === 'canyon') {
      // Mesas: steep walls, broad tops, with the pads down in the slots.
      const wall = Math.min(u, 1 - u);
      shape = Math.max(0, Math.min(1, (wall - 0.2) / 0.07)) * (0.93 + 0.07 * Math.sin(i * 0.9 + peak.phase));
    } else {
      const skew = u < peak.lean ? u / peak.lean : (1 - u) / (1 - peak.lean);
      shape = cfg.terrain === 'rough' ? Math.max(0, skew) ** 1.25 : Math.sin(Math.max(0, skew) * Math.PI / 2) ** 2;
    }
    const grain = cfg.terrain === 'rough' ? 30 : cfg.terrain === 'canyon' ? 8 : 12;
    const noise = (rand() - 0.5) * grain + Math.sin(i * 0.55 + peak.phase) * 7;
    // Rising ground at both ends reads as the edge of the map.
    const rim = Math.max(0, 1 - Math.min(x, width - x) / (edge * 0.45));
    const y = base - peak.h * shape - noise - rim * rim * height * 0.2;
    points.push({ x, y: Math.max(height * 0.33, Math.min(height * 0.8, y)) });
  }

  // Exact vertices at each pad's lips, then ease the surrounding ground in.
  for (const f of flats) {
    for (const p of points) {
      const d = Math.abs(p.x - f.x) - f.half;
      if (d <= 0) p.y = f.y;
      else if (d < 56) p.y = f.y + (p.y - f.y) * (d / 56);
    }
    points.push({ x: f.x - f.half, y: f.y }, { x: f.x + f.half, y: f.y });
  }
  points.sort((a, b) => a.x - b.x);

  const crewFrom = Math.floor(mulberry32(cfg.seed * 57 + 5)() * CREW.length);
  const camps: Camp[] = sites.slice(1, -1).map((site, i) => ({
    xStart: site.x - campHalf, xEnd: site.x + campHalf, y: site.y,
    // The first two flights always collect the household.
    crew: CREW[cfg.seed === 7 ? 0 : cfg.seed === 20 ? 1 : (crewFrom + i) % CREW.length],
    status: 'waiting', board: 0, fuel: CAMP_FUEL, visited: false,
  }));
  const start: Site = { xStart: sites[0].x - 50, xEnd: sites[0].x + 50, y: sites[0].y };
  const padCenter = sites[count - 1].x;
  const padY = sites[count - 1].y;

  // Distant background ridge — pure decoration, sits behind the playfield.
  const wide = Math.max(1, Math.round(width / 1600));
  const ridge: TerrainPoint[] = [];
  const rr = mulberry32(cfg.seed * 401 + 3);
  const ridgeBase = height * (cfg.terrain === 'canyon' ? 0.42 : 0.52);
  for (let i = 0; i <= 24 * wide; i++) {
    const x = (i / (24 * wide)) * width;
    ridge.push({ x, y: ridgeBase - Math.sin(i * 0.7 + rr() * 3) * 26 - Math.sin(i * 0.23 + rr()) * 34 });
  }

  // v12 Commit 2: a closer, taller ridge plane — own rng, appended after
  // every existing consumer of `rand`/`rr` so no existing seeded sequence
  // is perturbed (I1).
  const ridgeNear: TerrainPoint[] = [];
  const rn = mulberry32(cfg.seed * 613 + 29);
  const ridgeNearBase = height * (cfg.terrain === 'canyon' ? 0.55 : 0.62);
  for (let i = 0; i <= 28 * wide; i++) {
    const x = (i / (28 * wide)) * width;
    ridgeNear.push({ x, y: ridgeNearBase - Math.sin(i * 0.6 + rn() * 3) * 40 - Math.sin(i * 0.21 + rn()) * 22 });
  }

  const pad: Pad = {
    xStart: padCenter - halfW,
    xEnd: padCenter + halfW,
    y: padY,
    vx: cfg.movingPad ? (rand() > 0.5 ? 1 : -1) * cfg.padSpeed : 0,
    baseX: padCenter, // fixed travel origin — never mutated after this
    range,
  };

  return { points, ridge, pad, width, height, start, camps, ridgeNear };
}

/** True where scenery or pickups would crowd a pad (or a moving base's track). */
export function nearSite(terrain: Terrain, x: number, margin: number): boolean {
  if (Math.abs(x - terrain.pad.baseX) < terrain.pad.range + margin) return true;
  return [terrain.start, ...terrain.camps].some((p) => Math.abs(x - (p.xStart + p.xEnd) / 2) < margin);
}

// §Commit 6: fuel canisters — level idx < 3 has none (early levels stay
// simple). Own rng stream so this can be regenerated/tuned independently
// without perturbing any other level-generation sequence (I7).
export function generateCanisters(cfg: LevelConfig, terrain: Terrain, width: number, idx: number): Canister[] {
  const rand = mulberry32(cfg.seed * 277 + 13);
  if (idx < 3) return [];
  const count = Math.floor(rand() * 3) + (idx >= 10 ? 2 : 1); // 1–4
  const canisters: Canister[] = [];
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const x = width * (0.08 + rand() * 0.84);
      if (nearSite(terrain, x, 100)) continue;
      let y = terrainYAt(terrain.points, x) - (60 + rand() * 160);
      if (y < CEILING + 30) y = CEILING + 30;
      canisters.push({ x, y, phase: rand() * Math.PI * 2, alive: true });
      break;
    }
  }
  return canisters;
}

const PLANET_HUES: [string, string][] = [
  ['#8a5a30', '#3a2812'], ['#6e7c4a', '#2c3418'], ['#9c7a3a', '#463010'],
  ['#7c5a4a', '#301c14'], ['#5a6e6a', '#1e2c28'],
];

export function generateSky(cfg: LevelConfig, width: number, height: number): { stars: Star[]; planet: Planet } {
  const rand = mulberry32(cfg.seed * 733 + 11);
  const stars: Star[] = [];
  const count = Math.round((width * height) / 9000);
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rand() * width,
      y: rand() * height * 0.75,
      r: 0.5 + rand() * 1.3,
      phase: rand() * Math.PI * 2,
      bright: 0.25 + rand() * 0.55,
    });
  }
  const planet: Planet = {
    x: width * (0.12 + rand() * 0.76),
    y: height * (0.1 + rand() * 0.16),
    r: 18 + rand() * 26,
    hue: PLANET_HUES[Math.floor(rand() * PLANET_HUES.length)],
    ring: rand() > 0.6,
  };
  return { stars, planet };
}

export function generateCritters(cfg: LevelConfig, terrain: Terrain, width: number): Critter[] {
  const rand = mulberry32(cfg.seed * 31337 + 7);
  const count = Math.round((3 + Math.floor(rand() * 3)) * Math.max(1, width / 1400));
  const critters: Critter[] = [];
  let attempts = 0;
  while (critters.length < count && attempts < 50) {
    attempts++;
    const x = 20 + rand() * (width - 40);
    if (nearSite(terrain, x, 110)) continue;
    critters.push({
      x,
      baseY: terrainYAt(terrain.points, x),
      kind: rand() > 0.55 ? 'cow' : 'scurrier',
      phase: rand() * Math.PI * 2,
      facing: rand() > 0.5 ? 1 : -1,
    });
  }
  return critters;
}

export function generateUfos(cfg: LevelConfig, width: number, height: number): Ufo[] {
  const count = cfg.ufos;
  if (count === 0) return [];
  const rand = mulberry32(cfg.seed * 555 + 3);
  const list: Ufo[] = [];
  for (let i = 0; i < count; i++) {
    const baseY = height * (0.15 + rand() * 0.12);
    list.push({
      x: width * (0.2 + rand() * 0.6),
      y: baseY,
      baseY,
      vx: (rand() > 0.5 ? 1 : -1) * (18 + rand() * 14),
      phase: rand() * Math.PI * 2,
      fireCooldown: 1.5 + rand() * 2,
      telegraph: 0,
      alive: true,
    });
  }
  return list;
}
