// ---------------------------------------------------------------------------
// lander-v10 commit 5 (§8.1): static layer cache.
//
// draw() used to rebuild the sky gradient, iterate every star, and re-stroke
// the entire terrain polyline + surface texture from scratch every single
// frame — none of that changes frame-to-frame except the star twinkle
// phase, so it's pure repeated work. This module prerenders three offscreen
// canvases once per loadLevel/resize:
//
//   (a) sky   — sky gradient + planet + background ridge silhouette
//   (b) stars — the star field at full brightness, split into two
//               non-overlapping subsets (see splitStars) so twinkle can be
//               faked with two globalAlpha blits instead of a per-star loop
//   (c) terrain — terrain fill + stroke + surface texture strokes
//
// Per frame, main.ts's draw() now blits (a), then blits (b) twice (each
// subset canvas at its own phase-offset sine alpha — zero per-star work),
// then blits (c). Noodle piles and terraform() edits (both already mutate
// `terrain.points` in place) call markTerrainDirty(); the throttle re-uses
// entities.ts's shouldRebuild/REBUILD_INTERVAL_S (the 4a placeholder this
// was always meant to plug into) so a rebuild only actually happens at most
// once every 0.5s even if terraform() fires every tick while the ship
// hovers over the same spot.
// ---------------------------------------------------------------------------

import { mulberry32 } from '../rng';
import { shouldRebuild, REBUILD_INTERVAL_S } from '../entities';
import { terrainYAt } from '../levels';
import { depthTint, environmentPreset, LIGHT } from './palette';
import type { LevelConfig, SkyDef, Star, Terrain } from '../types';

export { REBUILD_INTERVAL_S };

function makeOffscreen(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Splits the star list into two disjoint subsets (alternating by index) so
// each subset can be blitted as a single globalAlpha pass — the "2
// alternating alpha masks" in §8.1. Splitting by parity keeps both subsets
// visually even (no clustering) without needing to sort/bucket by anything.
export function splitStars(stars: Star[]): [Star[], Star[]] {
  const a: Star[] = [];
  const b: Star[] = [];
  for (let i = 0; i < stars.length; i++) (i % 2 === 0 ? a : b).push(stars[i]);
  return [a, b];
}

function paintStarSubset(ctx: CanvasRenderingContext2D, subset: Star[], skyTheme: SkyDef) {
  ctx.fillStyle = skyTheme.star;
  for (const s of subset) {
    ctx.globalAlpha = Math.min(1, s.bright * 1.3);
    if (s.r > 1.3 && s.bright > 0.5) {
      // Four tapered points like a star cut from a block of lino.
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const radius = s.r * (i % 2 ? 0.6 : 2.9);
        ctx.lineTo(s.x + Math.cos(a) * radius * 0.8, s.y + Math.sin(a) * radius);
      }
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.77, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Each landscape is separated into the same five inks. The palest ink is
// reserved for the playable ground. Background peaks never use it.
function landscapeInks(level: number) {
  const preset = environmentPreset(level);
  switch (preset.name) {
    case 'Rust Basin':
      return { black: '#200F20', shadow: '#4C2436', rock: '#9D4740', sun: '#E37750', chalk: '#FFD89B' };
    case 'Blue Rift':
      return { black: '#081728', shadow: '#0B3652', rock: '#186080', sun: '#42AAA9', chalk: '#C4F2DE' };
    default:
      return { black: '#0A1427', shadow: '#142F4B', rock: '#315D78', sun: '#76A1AD', chalk: '#FFE3AB' };
  }
}

export interface LayerBuildInput {
  width: number;
  height: number;
  cfg: LevelConfig;
  terrain: Terrain;
  stars: Star[];
  planet: { x: number; y: number; r: number; hue: [string, string]; ring: boolean };
  skyTheme: SkyDef;
  levelIndex: number;
}

// Keep the planet clear of the instrument strip and the central launch
// corridor. Its disc also masks the more distant stars on the moving plane.
function skyPlanet(input: LayerBuildInput) {
  const { width, height, planet } = input;
  const r = Math.min(width * 0.10, height * 0.106);
  const side = planet.x < width / 2 ? -1 : 1;
  const offset = Math.min(0.30, Math.max(width < height ? 0.286 : 0.23, Math.abs(planet.x / width - 0.5)));
  return { ...planet, x: width * (0.5 + side * offset), y: height * 0.265, r };
}

// Sample a slanted lattice at several scales. Alternating the shear keeps
// different scales of rock from breaking on the same vertical seams.
function reliefField(w: number, h: number, scales: number[], rand: () => number, squash: number) {
  const field = new Float32Array(w * h);
  for (const [level, size] of scales.entries()) {
    const skew = level % 2 ? -0.61 : 0.43;
    const stride = Math.ceil((w + h * Math.abs(skew)) / size) + 2;
    const strength = size * (0.96 - level * 0.11);
    const noise = new Float32Array(stride * (Math.ceil(h / (size * squash)) + 2));
    for (let i = 0; i < noise.length; i++) noise[i] = (rand() - 0.5) * strength;
    for (let z = 0; z < h; z++) {
      const v = z / (size * squash);
      const row = Math.floor(v) * stride;
      const f = v % 1;
      const t = f * f * (3 - 2 * f);
      const offset = (skew < 0 ? z - h : z) * skew;
      for (let x = 0; x < w; x++) {
        const u = (x + offset) / size;
        const i = row + Math.floor(u);
        const a = u - Math.floor(u);
        const b = a * a * (3 - 2 * a);
        const top = noise[i] + b * (noise[i + 1] - noise[i]);
        const bottom = noise[i + stride] + b * (noise[i + stride + 1] - noise[i + stride]);
        field[z * w + x] += top + t * (bottom - top);
      }
    }
  }
  return field;
}

// A broken ring of ejecta surrounds each shallow bowl. Cut large basins
// first so subsequent small impacts can chip their rims.
function impact(field: Float32Array, w: number, x: number, y: number, radius: number,
  squash: number, rand: () => number) {
  const ry = radius * squash;
  const lean = (rand() - 0.5) * 0.24;
  const age = 0.55 + rand() * 0.48;
  const bound = radius * 1.68;
  const right = Math.min(w, x + bound);
  const bottom = Math.min(field.length / w, y + ry * 1.85);
  for (let py = Math.max(0, Math.floor(y - ry * 1.85)); py < bottom; py++) {
    const v = (py - y) / ry;
    for (let px = Math.max(0, Math.floor(x - bound)); px < right; px++) {
      const u = (px - x) / radius;
      const i = py * w + px;
      const d = Math.sqrt(u * u + (v + u * lean) ** 2);
      if (d > 1.65) continue;
      const r = d + Math.max(-0.055, Math.min(0.055, field[i] * 0.015));
      const bowl = Math.max(-0.22, (r * r - 1) * 0.255);
      const apron = Math.max(0, (1.65 - r) / 0.65);
      const h = r < 1 ? bowl + 0.085 : apron * apron * 0.085;
      field[i] += radius * h * age;
    }
  }
}

export class LayerCache {
  private regolith: HTMLCanvasElement | null = null;
  skyCanvas: HTMLCanvasElement | null = null;
  starCanvasA: HTMLCanvasElement | null = null;
  starCanvasB: HTMLCanvasElement | null = null;
  ridgeFarCanvas: HTMLCanvasElement | null = null;
  ridgeNearCanvas: HTMLCanvasElement | null = null;
  terrainCanvas: HTMLCanvasElement | null = null;

  private width = 0;
  private height = 0;
  private dirty = false;
  private lastRebuildTime = 0;
  private lastInput: LayerBuildInput | null = null;

  // Broad, flat color separations like a printed travel poster. Only the
  // small star layer twinkles. The halftone and orbital lines stay still.
  private buildSkyLayer(input: LayerBuildInput) {
    const { width, height, skyTheme, levelIndex } = input;
    const planet = skyPlanet(input);
    const c = makeOffscreen(width, height);
    const ctx = c.getContext('2d', { alpha: false })!;
    const twilight = skyTheme.id === 'sky_hearthwood';
    const sky = twilight ? '#0C2037' : skyTheme.top;
    const middle = twilight ? '#193E5B' : skyTheme.mid;
    const low = twilight ? '#7095A1' : skyTheme.bot;
    const paper = '#FFE7B0';
    const orange = twilight ? '#F26743' : (skyTheme.planet ?? planet.hue)[0];

    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    // The arcs share a centre well below the frame. Their horizon dips
    // underneath the planet and opens more negative space above the pad.
    const side = planet.x < width / 2 ? -1 : 1;
    const horizon = (x: number) => height * (0.385 + 0.085 * side * (x / width - 0.5)
      + 0.10 * (x / width - 0.5) ** 2);
    for (const [depth, color] of [[0, middle], [0.077, low]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x < width; x += 6) ctx.lineTo(x, horizon(x) + depth * height);
      ctx.lineTo(width, horizon(width) + depth * height);
      ctx.lineTo(width, height);
      ctx.fill();
      // A regular offset dot screen softens the edge without a digital glow.
      ctx.beginPath();
      for (let row = 0; row < 10; row++) {
        const r = (10 - row) * 0.146;
        for (let x = (row % 2) * 2; x < width; x += 4) {
          const y = horizon(x) + depth * height - row * 3;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }

    const rand = mulberry32(input.cfg.seed * 761 + 33);
    ctx.fillStyle = skyTheme.star;
    for (let i = 0; i < width * height / 4100; i++) {
      const x = rand() * width;
      const y = rand() * height * 0.43;
      const size = 0.6 + rand() * 0.8;
      ctx.globalAlpha = 0.4 + rand() * 0.48;
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;

    // Ring and cloud bands are drawn in a shared tilted plane. Splitting
    // the ring at its nodes lets the disc occlude the far side cleanly.
    const r = planet.r;
    const hasRing = planet.ring || levelIndex === 0;
    ctx.save();
    ctx.translate(planet.x, planet.y);
    ctx.rotate(-0.36);
    const ring = (front: boolean) => {
      if (!hasRing) return;
      const start = front ? 0 : Math.PI;
      for (const scale of [1.51, 1.69]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r * scale, r * scale * 0.185, 0, start, start + Math.PI);
        ctx.lineWidth = scale < 1.6 ? r * 0.079 : 1;
        ctx.strokeStyle = front ? paper : '#CD925E';
        ctx.stroke();
      }
    };
    ring(false);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = orange;
    ctx.fill();
    ctx.clip();
    const band = (y: number, width: number, color: string) => {
      ctx.beginPath();
      ctx.moveTo(-r, r * y);
      ctx.quadraticCurveTo(0, r * (y + 0.41), r, r * y);
      ctx.lineWidth = r * width;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    band(-0.94, 0.23, paper);
    band(-0.70, 0.12, '#FFB657');
    band(-0.57, 0.035, paper);
    band(-0.37, 0.17, '#FFB657');
    band(-0.27, 0.043, paper);
    band(0.22, 0.10, '#FFB657');
    // A crescent of deep shadow on the trailing limb, printed in sky ink.
    ctx.beginPath();
    ctx.arc(r * 0.48, r * 0.42, r * 0.93, 0, Math.PI * 2);
    ctx.fillStyle = twilight ? '#762F3D' : (skyTheme.planet ?? planet.hue)[1];
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = orange;
    ctx.beginPath();
    for (let y = -r; y <= r; y += 3) {
      for (let x = -r; x < r; x += 3) {
        const d = Math.hypot(x - r * 0.48, y - r * 0.42);
        const radius = Math.max(0, (d / r - 0.59) * 4);
        if (radius === 0) continue;
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    ctx.restore();
    ring(true);
    ctx.restore();

    // Depth tint — deeper runs read subtly colder/moodier, on TOP of the
    // equipped sky theme (never replaces it — I5).
    const tint = depthTint(levelIndex);
    if (tint.alpha > 0) {
      const tr = parseInt(tint.color.slice(1, 3), 16), tg = parseInt(tint.color.slice(3, 5), 16), tb = parseInt(tint.color.slice(5, 7), 16);
      ctx.fillStyle = `rgba(${tr},${tg},${tb},${tint.alpha})`;
      ctx.fillRect(0, 0, width, height);
    }

    this.skyCanvas = c;
  }

  // The sun grazes the peaks from the left. Trace one line of terrain at
  // a time, front slopes obscuring the more distant ones. A sparse second
  // pass of ink along the terminator gives the cut edges a printed texture.
  private buildRidge(input: LayerBuildInput, far: boolean) {
    const { width, height, terrain, levelIndex, cfg } = input;
    const inks = landscapeInks(levelIndex);
    const c = makeOffscreen(width, height);
    const ctx = c.getContext('2d')!;
    const points = far ? terrain.ridge : terrain.ridgeNear;
    const rand = mulberry32(cfg.seed * 907 + (far ? 1 : 2));
    const w = c.width, h = c.height;
    const image = ctx.createImageData(w, h);
    if (!image) return c;
    const pixels = image.data;
    const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const [r, g, b] = channels(far ? inks.rock : inks.shadow);
    const [lr, lg, lb] = channels(far ? inks.sun : inks.rock);
    const horizon = points.reduce((sum, p) => sum + p.y, 0) / points.length + height * 0.035;
    const spread = Math.max(14, width * 0.018);
    const crest = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      const left = terrainYAt(points, Math.max(0, x - spread));
      const right = terrainYAt(points, Math.min(width, x + spread));
      const y = (left + 2 * terrainYAt(points, x) + right) * 0.25;
      const basin = 1 - Math.abs(x / w - 0.5) * 2;
      crest[x] = (y - horizon) * (far ? 0.66 : 0.52) + (basin - 0.4) * height * 0.07;
    }

    const depth = Math.min(132, Math.ceil(height * 0.25));
    const field = reliefField(w, depth, [73, 35, 16, 7, 3], rand, 0.94);
    const last = new Float32Array(w);
    for (let z = 0; z < depth; z++) {
      const dist = z / depth;
      let shadow = h;
      let prev = 0;
      for (let x = 0; x < w; x++) {
        const y = horizon + z * 0.74 + (crest[x] + field[z * w + x] * 0.68) * (1 - dist * 0.7);
        const dx = x > 0 ? y - prev : 0;
        const dz = z > 0 ? y - last[x] : 0;
        prev = y;
        shadow = Math.min(shadow + 0.65, y);
        const sun = dx * LIGHT.x - dz * 0.11 - dist * 0.28;
        const from = Math.max(0, Math.floor(z === 0 ? y : Math.min(y, last[x])));
        const to = z === depth - 1 ? h : Math.min(h, Math.ceil(y) + 1);
        for (let py = from; py < to; py++) {
          const stipple = (x + (py & 2)) % 4 === 0 && (py & 1) === 0;
          const lit = shadow > y - 0.9 && sun > (stipple ? -0.11 : 0.078);
          const offset = (py * w + x) * 4;
          pixels[offset] = lit ? lr : r;
          pixels[offset + 1] = lit ? lg : g;
          pixels[offset + 2] = lit ? lb : b;
          pixels[offset + 3] = 255;
        }
        last[x] = y;
      }
    }
    ctx.putImageData(image, 0, 0);
    return c;
  }

  // Cast the long shadows of the crater rims across a single relief map,
  // then quantize it into the landscape inks. Keep this plate across
  // terrain edits: only its clipping edge and surface stones can change.
  private buildRegolith(input: LayerBuildInput) {
    const { width, height, cfg, levelIndex } = input;
    const ink = landscapeInks(levelIndex);
    const rand = mulberry32(cfg.seed * 919 + 47);
    const top = Math.max(0, Math.floor(cfg.terrain === 'canyon' ? height * 0.65 :
      Math.min(...input.terrain.points.map(p => p.y)) - 20));
    const c = makeOffscreen(width, height - top);
    const ctx = c.getContext('2d')!;
    const w = c.width, h = c.height;
    const image = ctx.createImageData(w, h);
    if (!image) return c;
    const field = reliefField(w, h, [94, 42, 18, 7, 3], mulberry32(cfg.seed * 919 + 41), 0.39);
    for (let i = 0; i < field.length; i++) field[i] *= 0.042;
    const span = height * 0.28;
    const count = Math.max(2, Math.round(w / 270));
    for (let i = 0; i < count; i++) {
      const depth = i % 2 ? 0.22 + rand() * 0.32 : 0.52 + rand() * 0.39;
      const x = (i + 0.22 + rand() * 0.56) * w / count;
      const y = h - span * (1 - depth);
      const r = Math.min(w / count * 0.37, (0.30 + rand() * 0.34) * span) * (0.58 + depth * 0.65);
      impact(field, w, x, y, r, 0.21 + depth * 0.14, rand);
    }
    for (let i = 0; i < w * span / 840; i++) {
      const depth = rand() * 1.5 - 0.44;
      const r = (2.5 + rand() ** 5 * 20) * (0.65 + depth * 0.52);
      impact(field, w, rand() * w, h - span * (1 - depth), r, 0.25 + depth * 0.15, rand);
    }

    // Reserve chalk for the actual collision lip, even on freshly cut rims.
    const colors = [ink.black, ink.shadow, ink.rock, ink.sun].map(hex =>
      [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
    const pixels = image.data;
    for (let z = 0; z < h; z++) {
      const depth = Math.max(0, 1 - (h - z) / span);
      let shadow = -Infinity;
      for (let x = 0; x < w; x++) {
        const i = z * w + x;
        const rise = field[i];
        const dx = x === 0 ? 0 : rise - field[i - 1];
        const dz = z === 0 ? 0 : rise - field[i - w];
        shadow = Math.max(rise, shadow - 0.163);
        const light = -dx * LIGHT.x - dz * 0.12 * LIGHT.y;
        const dot = (x + (z & 2)) % 5 === 0 && (z & 1) === 0;
        const tone = 2 - depth * 1.24 + light * 8.5 + (dot ? 0.32 : 0);
        const rgb = colors[shadow - rise > 0.16 ? 0 : Math.max(0, Math.min(3, Math.round(tone)))];
        const y = z - Math.round(rise * 0.72);
        const last = z === 0 ? 0 : z - 1 - Math.round(field[i - w] * 0.72);
        const to = z === h - 1 ? h - 1 : y;
        for (let py = Math.max(0, Math.min(y, last)); py <= to; py++) {
          const offset = (py * w + x) * 4;
          pixels[offset] = rgb[0];
          pixels[offset + 1] = rgb[1];
          pixels[offset + 2] = rgb[2];
          pixels[offset + 3] = 255;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    return c;
  }

  // (b) star field, full brightness, split into two phase-offset subsets.
  private buildStarLayers(input: LayerBuildInput) {
    const { width, height, stars, skyTheme } = input;
    const planet = skyPlanet(input);
    const clearance = planet.r + Math.max(width, height) * 0.045;
    const [subsetA, subsetB] = splitStars(stars.filter(s =>
      s.y < height * 0.445 && Math.hypot(s.x - planet.x, s.y - planet.y) > clearance
    ));
    const ca = makeOffscreen(width, height);
    const cb = makeOffscreen(width, height);
    paintStarSubset(ca.getContext('2d')!, subsetA, skyTheme);
    paintStarSubset(cb.getContext('2d')!, subsetB, skyTheme);
    this.starCanvasA = ca;
    this.starCanvasB = cb;
  }

  // The top of the lithograph follows the collision polyline exactly,
  // including any edits to the ground made while playing.
  private buildTerrainLayer(input: LayerBuildInput) {
    const { width, height, terrain, levelIndex, cfg } = input;
    const ink = landscapeInks(levelIndex);
    const c = makeOffscreen(width, height);
    const ctx = c.getContext('2d')!;
    const rand = mulberry32(cfg.seed * 919 + 37);
    const points = terrain.points;
    // One continuous plane, receding from a dark foreground towards a
    // narrow sunlit edge. All of the relief stays below the collision line.
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = ink.rock;
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (this.regolith) ctx.drawImage(this.regolith, 0, height - this.regolith.height);
    if (cfg.terrain === 'canyon') {
      // The floor is horizontal but the cliffs expose layers of basalt.
      // Break the ends of the strata into facets along the near-vertical
      // walls, keeping the side that faces the sun a shade lighter.
      const fracture = mulberry32(cfg.seed * 433 + 16);
      for (const side of [-1, 1]) {
        ctx.save();
        if (side === 1) {
          ctx.translate(width, 0);
          ctx.scale(-1, 1);
        }
        const dark = side === -1 ? ink.black : ink.shadow;
        const face = side === -1 ? ink.shadow : ink.rock;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let x = 0; x < width * 0.5 + 24; x += 5 + fracture() * 16) {
          const foot = height * (0.69 + 0.13 * x / width) + Math.sin(x * 0.039) * 5;
          ctx.lineTo(x, foot + fracture() * 8);
        }
        ctx.lineTo(width * 0.5, 0);
        ctx.clip();
        ctx.fillStyle = face;
        ctx.fill();
        for (let y = height * 0.18; y < height * 0.69; y += 13 + fracture() * 35) {
          const reach = width * (0.15 + fracture() * 0.23);
          const dip = 6 + fracture() * 19;
          const slope = (fracture() - 0.5) * 0.19;
          ctx.beginPath();
          ctx.moveTo(0, y);
          for (let x = 0; x < reach; x += 6 + fracture() * 16) {
            ctx.lineTo(x, y + x * slope + fracture() * 4);
          }
          ctx.lineTo(reach, y + reach * slope);
          ctx.lineTo(reach * 0.77, y + reach * slope * 0.77 + dip * 0.35);
          ctx.lineTo(reach * 0.82, y + reach * slope * 0.82 + dip * 0.48);
          ctx.lineTo(0, y + dip);
          ctx.fillStyle = dark;
          ctx.fill();
        }
        ctx.restore();
      }
    }
    // The narrow sunlit shelf hugs the actual collision line.
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.y);
    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i];
      ctx.lineTo(p.x, p.y + 3 + (1 + Math.sin(p.x * 0.05)) * 2 + rand() * 3);
    }
    ctx.fillStyle = ink.sun;
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
    for (let i = 0; i < width * 0.53; i++) {
      const x = rand() * width;
      const y = height * (0.64 + rand() * 0.36);
      const size = 0.6 + rand() ** 4 * 2.1;
      ctx.fillStyle = ink.black;
      ctx.fillRect(x, y, size * 2.7, size * 0.55);
      ctx.fillStyle = ink.sun;
      ctx.fillRect(x, y - size * 0.45, size, size * 0.54);
    }
    ctx.restore();

    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = ink.chalk;
    ctx.stroke();

    // Low, angular basalt clusters cast a long shadow to the right.
    // Avoid the full moving-pad corridor and any secondary deck.
    const padClearance = terrain.pad.range + cfg.padWidth / 2 + 20;
    const bonus = terrain.bonusPad;
    for (let i = 0; i < width / 39; i++) {
      const x = rand() * width;
      if (Math.abs(x - terrain.pad.baseX) < padClearance) continue;
      if (bonus && x > bonus.xStart - 20 && x < bonus.xEnd + 20) continue;
      if (Math.abs(terrainYAt(points, Math.max(0, x - 5)) -
        terrainYAt(points, Math.min(width, x + 5))) > 8) continue;
      const y = terrainYAt(points, x) + 2;
      const size = 2.5 + rand() ** 2 * 9;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.fillStyle = ink.black;
      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.lineTo(-0.52, -0.81);
      ctx.lineTo(0.18, -0.98);
      ctx.lineTo(0.88, -0.15);
      ctx.lineTo(2.55, 0.31);
      ctx.lineTo(0.15, 0.27);
      ctx.fill();
      ctx.fillStyle = ink.chalk;
      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.lineTo(-0.52, -0.81);
      ctx.lineTo(0.18, -0.98);
      ctx.lineTo(-0.3, -0.61);
      ctx.fill();
      ctx.restore();
    }
    this.terrainCanvas = c;
  }

  build(input: LayerBuildInput): void {
    this.width = input.width;
    this.height = input.height;
    this.lastInput = input;
    this.buildSkyLayer(input);
    this.buildStarLayers(input);
    this.ridgeFarCanvas = this.buildRidge(input, true);
    this.ridgeNearCanvas = this.buildRidge(input, false);
    this.regolith = this.buildRegolith(input);
    this.buildTerrainLayer(input);
    this.dirty = false;
  }

  // Terraform()/noodle-pile edits call this. The actual rebuild is deferred
  // to the throttled tryRebuildTerrain() below (§6.4/§8.1: at most once per
  // REBUILD_INTERVAL_S while dirty).
  markTerrainDirty(): void {
    this.dirty = true;
  }

  get isDirty(): boolean {
    return this.dirty;
  }

  // Call once per physics tick with the current sim time; rebuilds ONLY
  // layer (c) (sky/stars are untouched by terrain edits) when dirty and the
  // throttle window has elapsed. Returns true iff a rebuild happened.
  tryRebuildTerrain(now: number): boolean {
    if (!this.lastInput) return false;
    if (!shouldRebuild(this.dirty, now, this.lastRebuildTime)) return false;
    this.lastRebuildTime = now;
    this.dirty = false;
    this.buildTerrainLayer(this.lastInput);
    return true;
  }

  get ready(): boolean {
    return !!(
      this.skyCanvas && this.starCanvasA && this.starCanvasB &&
      this.ridgeFarCanvas && this.ridgeNearCanvas && this.terrainCanvas
    );
  }
}

// v12 Commit 2: blitLayers() split into one function per parallax plane so
// main.ts's draw() can wrap each in its own `withParallax(factor, ...)`
// transform. `blitSky` is screen-fixed (called before the camera save, at
// "infinite" distance — no factor needed). The others are called inside a
// parallax transform at their assigned factor.

export function blitSky(ctx: CanvasRenderingContext2D, cache: LayerCache): void {
  if (cache.skyCanvas) ctx.drawImage(cache.skyCanvas, 0, 0);
}

// `twinkle` false => degradation guard has disabled twinkle (§8.5): draw
// the full star layer once at flat alpha instead of two phase-offset
// blits. `t` is seconds (performance.now()/1000) driving the two
// independent sine phases (offset by PI so the subsets visibly
// counter-twinkle rather than moving in lockstep).
export function blitStars(ctx: CanvasRenderingContext2D, cache: LayerCache, t: number, twinkle: boolean): void {
  if (twinkle) {
    const alphaA = 0.6 + Math.sin(t * 1.5) * 0.4;
    const alphaB = 0.6 + Math.sin(t * 1.5 + Math.PI) * 0.4;
    ctx.globalAlpha = Math.max(0, Math.min(1, alphaA));
    if (cache.starCanvasA) ctx.drawImage(cache.starCanvasA, 0, 0);
    ctx.globalAlpha = Math.max(0, Math.min(1, alphaB));
    if (cache.starCanvasB) ctx.drawImage(cache.starCanvasB, 0, 0);
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = 1;
    if (cache.starCanvasA) ctx.drawImage(cache.starCanvasA, 0, 0);
    if (cache.starCanvasB) ctx.drawImage(cache.starCanvasB, 0, 0);
  }
}

export function blitRidge(ctx: CanvasRenderingContext2D, cache: LayerCache, which: 'far' | 'near'): void {
  const canvas = which === 'far' ? cache.ridgeFarCanvas : cache.ridgeNearCanvas;
  if (canvas) ctx.drawImage(canvas, 0, 0);
}

export function blitTerrain(ctx: CanvasRenderingContext2D, cache: LayerCache): void {
  if (cache.terrainCanvas) ctx.drawImage(cache.terrainCanvas, 0, 0);
}
