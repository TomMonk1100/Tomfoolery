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

export class LayerCache {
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

  // Project a rocky height field from the horizon towards the player. A
  // closer fold can hide a distant slope. Only the finished image moves.
  private buildRidge(input: LayerBuildInput, far: boolean) {
    const { width, height, terrain, levelIndex, cfg } = input;
    const inks = landscapeInks(levelIndex);
    const c = makeOffscreen(width, height);
    const ctx = c.getContext('2d')!;
    const points = far ? terrain.ridge : terrain.ridgeNear;
    const rand = mulberry32(cfg.seed * 907 + (far ? 1 : 2));
    const base = far ? inks.rock : inks.shadow;
    const w = c.width, h = c.height;
    const image = ctx.createImageData(w, h);
    if (!image) return c;
    const pixels = image.data;
    const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const [r, g, b] = channels(base);
    const [lr, lg, lb] = channels(far ? inks.sun : inks.rock);

    // Average the level's peaks over a short distance so that the moon's
    // rolling foothills keep the same silhouette on narrow phone screens.
    const crest = new Float32Array(w);
    const horizon = points.reduce((sum, p) => sum + p.y, 0) / points.length + height * 0.035;
    const spread = Math.max(7, width * 0.021);
    for (let x = 0; x < w; x++) {
      const left = terrainYAt(points, Math.max(0, x - spread));
      const right = terrainYAt(points, Math.min(width, x + spread));
      const y = (left + 2 * terrainYAt(points, x) + right) * 0.25;
      const basin = 1 - Math.abs(x / w - 0.5) * 2;
      crest[x] = (y - horizon) * (far ? 0.62 : 0.52) + (basin - 0.4) * height * 0.07;
    }

    // Octaves of seeded displacement give the highlands large undulations,
    // smaller outcrops and the last few pixels of broken stone at the crest.
    const depth = Math.min(164, Math.ceil(height * 0.31));
    const bands = [59, 26, 12, 5].map(size => {
      const stride = Math.ceil(w / size) + 2;
      const noise = new Float32Array(stride * (Math.ceil(depth / size) + 2));
      for (let i = 0; i < noise.length; i++) noise[i] = (rand() - 0.5) * size * 0.73;
      return { size, stride, noise };
    });
    const last = new Float32Array(w);
    const row = new Float32Array(w);
    for (let z = 0; z <= depth; z++) {
      row.fill(0);
      for (const { size, stride, noise } of bands) {
        const y = Math.floor(z / size) * stride;
        const f = (z % size) / size;
        for (let x = 0; x < w; x++) {
          const i = Math.floor(x / size) + y;
          const t = (x % size) / size;
          const a = noise[i] + t * (noise[i + 1] - noise[i]);
          const b = noise[i + stride] + t * (noise[i + stride + 1] - noise[i + stride]);
          row[x] += a + f * (b - a);
        }
      }
      const distance = z / depth;
      let shadow = h;
      for (let x = 0; x < w; x++) {
        const y = horizon + z * 0.76 + (crest[x] + row[x]) * (1 - distance * 0.55);
        const dx = x > 0 ? y - row[x - 1] : 0;
        const dz = z > 0 ? y - last[x] : 0;
        row[x] = y;
        shadow = Math.min(shadow + 0.42, y);
        const sun = Math.max(0, Math.min(1, 0.18 + dx * LIGHT.x - dz * 0.17));
        const lit = shadow > y - 0.8 && sun * (1 - distance) > 0.34;

        const from = Math.max(0, Math.floor(z === 0 ? y : Math.min(y, last[x])));
        const to = z === depth ? h : Math.min(h, Math.ceil(y) + 1);
        for (let py = from; py < to; py++) {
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
    // narrow sunlit edge. Broken shadows below the lip follow local slope.
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(width, height);
    ctx.closePath();
    const ground = ctx.createLinearGradient(0, height * 0.70, 0, height);
    ground.addColorStop(0, ink.rock);
    ground.addColorStop(0.6, ink.shadow);
    ground.addColorStop(1, ink.black);
    ctx.fillStyle = ground;
    ctx.fill();
    ctx.save();
    ctx.clip();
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

    // The shadow of a peak descends over the strata below it. Walls facing
    // away from the low sun particularly stand out in the canyon levels.
    ctx.fillStyle = ink.black;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const sun = (dy * LIGHT.x - dx * LIGHT.y) / (Math.hypot(dx, dy) || 1);
      if (sun > 0.38) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x + dx * 0.76, b.y + 8);
      ctx.lineTo(a.x + dx * 0.7, b.y + 16);
      ctx.fill();
    }

    // A hollow impact has its dark wall towards the sun and a lighter
    // floor on the opposite side. The raised outer lip casts a flat shadow.
    const count = Math.max(2, Math.round(width / 184));
    for (let i = 0; i < count * 10; i++) {
      const hero = i < count;
      const x = hero ? (i + 0.22 + rand() * 0.56) * width / count : width * rand();
      const surface = terrainYAt(points, x);
      const depth = hero ? 0.23 + rand() * 0.52 : rand() * 0.85;
      const y = surface + 16 + Math.max(0, height - surface - 26) * depth;
      const rx = hero ? Math.min(width / count * 0.23, 24 + rand() * 24) : 2 + rand() ** 2 * 12;
      const ry = rx * (0.23 + depth * 0.18);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rand() - 0.5) * 0.16);
      ctx.beginPath();
      ctx.ellipse(rx * 0.12, ry * 0.24, rx * 1.06, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = ink.black + '99';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      const bowl = ctx.createLinearGradient(-ry * 0.49, -ry, ry * 0.49, ry);
      bowl.addColorStop(0, ink.black);
      bowl.addColorStop(0.45, ink.shadow);
      bowl.addColorStop(1, ink.rock);
      ctx.fillStyle = bowl;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 0.77, Math.PI * 1.72);
      ctx.lineWidth = Math.max(1.2, ry * 0.56);
      ctx.strokeStyle = ink.black;
      ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0.04, Math.PI * 0.83);
      ctx.lineWidth = hero ? 1.3 : 0.75;
      ctx.strokeStyle = hero ? ink.chalk + 'BA' : ink.sun;
      ctx.stroke();
      ctx.restore();
    }

    // Gravel grounds the bowls and gives a sense of scale between them.
    for (let i = 0; i < width * 0.91; i++) {
      const x = rand() * width;
      const y = height * (0.64 + rand() * 0.36);
      const size = 0.6 + rand() ** 3 * 2.1;
      ctx.fillStyle = ink.black + 'BB';
      ctx.fillRect(x, y, size * 1.9, size * 0.44);
      ctx.fillStyle = ink.sun + '9A';
      ctx.fillRect(x, y - size * 0.4, size, size * 0.46);
    }

    // Break up the shadows with tapering patches of printed stipple.
    ctx.fillStyle = ink.rock;
    ctx.beginPath();
    for (let i = 0; i < width / 62; i++) {
      const x = rand() * width;
      const y = terrainYAt(points, x) + 45 + rand() * height * 0.17;
      const size = 5 + rand() * 8;
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < size - row * 1.8; col++) {
          const r = 0.82 - row * 0.13;
          const px = x + col * 3 + row * 1.5;
          const py = y + row * 2.5 - col * 0.2;
          ctx.moveTo(px + r, py);
          ctx.arc(px, py, r, 0, Math.PI * 2);
        }
      }
    }
    ctx.fill();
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
