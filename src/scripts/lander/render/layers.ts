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
import { shade, depthTint, environmentPreset, LIGHT } from './palette';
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
  const tints = [skyTheme.star, '#DCEBFF', '#FFE7BA', '#FFFFFF'];
  for (let i = 0; i < subset.length; i++) {
    const s = subset[i];
    const col = tints[i % tints.length];
    ctx.fillStyle = col;
    ctx.globalAlpha = Math.min(1, s.bright * 1.15);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    // 4-point diffraction sparkle on the brightest hero stars
    if (s.r >= 1.3 && s.bright > 0.65) {
      const arm = s.r * 3.4;
      ctx.globalAlpha = s.bright * 0.52;
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(s.x - arm, s.y); ctx.lineTo(s.x + arm, s.y);
      ctx.moveTo(s.x, s.y - arm); ctx.lineTo(s.x, s.y + arm);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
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

  // (a) sky gradient + Milky Way nebula + atmospheric horizon glow + ringed planet
  private buildSkyLayer(input: LayerBuildInput) {
    const { width, height, planet, skyTheme, levelIndex } = input;
    const c = makeOffscreen(width, height);
    const ctx = c.getContext('2d', { alpha: false })!;

    // Rich 5-stop twilight cosmos gradient
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, skyTheme.top);
    grad.addColorStop(0.28, shade(skyTheme.top, 0.25));
    grad.addColorStop(0.56, skyTheme.mid);
    grad.addColorStop(0.76, skyTheme.bot);
    grad.addColorStop(1, shade(skyTheme.bot, -0.35));
    ctx.fillStyle = grad;
    ctx.fillRect(-10, -10, width + 20, height + 20);

    // Subtle diagonal Milky Way / cosmic nebula veil
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const neb1 = ctx.createRadialGradient(width * 0.26, height * 0.24, 10, width * 0.28, height * 0.28, width * 0.42);
    neb1.addColorStop(0, 'rgba(92, 132, 212, 0.16)');
    neb1.addColorStop(0.5, 'rgba(138, 86, 168, 0.08)');
    neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, width, height);

    const neb2 = ctx.createRadialGradient(width * 0.68, height * 0.42, 8, width * 0.65, height * 0.44, width * 0.36);
    neb2.addColorStop(0, 'rgba(228, 146, 98, 0.13)');
    neb2.addColorStop(0.55, 'rgba(126, 78, 128, 0.07)');
    neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // Warm lunar-twilight horizon bloom pooling seamlessly behind the distant ridges
    // (fillRect covers full 0..height so the radial gradient NEVER hard-clips!)
    const horizonY = height * 0.72;
    const hGlow = ctx.createRadialGradient(width * 0.5, horizonY, width * 0.04, width * 0.5, horizonY, Math.min(width * 0.62, height * 0.62));
    hGlow.addColorStop(0, 'rgba(244, 168, 106, 0.30)');
    hGlow.addColorStop(0.45, 'rgba(186, 102, 114, 0.14)');
    hGlow.addColorStop(0.8, 'rgba(92, 62, 110, 0.04)');
    hGlow.addColorStop(1, 'rgba(92, 62, 110, 0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = hGlow;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // Ringed gas giant / crescent planet with atmospheric limb halo & two-pass rings
    const plHue = skyTheme.planet ?? planet.hue;
    const plR = Math.max(planet.r, 26);

    // Atmospheric outer limb halo (silky 4-stop exponential falloff, zero disc edge)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const atm = ctx.createRadialGradient(planet.x - plR * 0.18, planet.y - plR * 0.18, plR * 0.82, planet.x, planet.y, plR * 2.55);
    atm.addColorStop(0, 'rgba(248, 198, 140, 0.28)');
    atm.addColorStop(0.32, 'rgba(148, 184, 232, 0.11)');
    atm.addColorStop(0.68, 'rgba(110, 146, 212, 0.025)');
    atm.addColorStop(1, 'rgba(110, 146, 212, 0)');
    ctx.fillStyle = atm;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, plR * 2.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Back half of planetary ring (drawn BEHIND planet sphere)
    if (planet.ring) {
      ctx.save();
      ctx.translate(planet.x, planet.y);
      ctx.rotate(-0.32);
      ctx.beginPath();
      ctx.ellipse(0, 0, plR * 1.85, plR * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.strokeStyle = 'rgba(244, 212, 164, 0.34)';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, plR * 1.56, plR * 0.35, 0, Math.PI, Math.PI * 2);
      ctx.strokeStyle = 'rgba(196, 224, 248, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Planet sphere + subtle horizontal cloud bands + crescent terminator
    const plGrad = ctx.createRadialGradient(
      planet.x - plR * 0.36, planet.y - plR * 0.36, plR * 0.1, planet.x, planet.y, plR
    );
    plGrad.addColorStop(0, plHue[0]);
    plGrad.addColorStop(0.7, shade(plHue[0], -0.22));
    plGrad.addColorStop(1, plHue[1]);
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, plR, 0, Math.PI * 2);
    ctx.fillStyle = plGrad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, plR, 0, Math.PI * 2);
    ctx.clip();
    // Subtle banded atmosphere stripes
    ctx.save();
    ctx.translate(planet.x, planet.y);
    ctx.rotate(-0.32);
    ctx.fillStyle = 'rgba(255, 240, 214, 0.11)';
    ctx.fillRect(-plR, -plR * 0.42, plR * 2, plR * 0.16);
    ctx.fillRect(-plR, plR * 0.08, plR * 2, plR * 0.14);
    ctx.fillStyle = 'rgba(20, 14, 34, 0.14)';
    ctx.fillRect(-plR, -plR * 0.14, plR * 2, plR * 0.12);
    ctx.restore();
    // Crescent night shadow
    ctx.beginPath();
    ctx.arc(planet.x - LIGHT.x * plR * 0.55, planet.y - LIGHT.y * plR * 0.55, plR * 1.05, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 12, 28, 0.52)';
    ctx.fill();
    // Crisp sunlit rim arc on upper-left limb
    ctx.strokeStyle = 'rgba(255, 238, 206, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(planet.x, planet.y, plR - 0.8, Math.PI * 0.9, Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();

    // Front half of planetary ring (drawn IN FRONT of planet sphere)
    if (planet.ring) {
      ctx.save();
      ctx.translate(planet.x, planet.y);
      ctx.rotate(-0.32);
      ctx.beginPath();
      ctx.ellipse(0, 0, plR * 1.85, plR * 0.42, 0, 0, Math.PI);
      ctx.strokeStyle = 'rgba(248, 220, 174, 0.52)';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, plR * 1.56, plR * 0.35, 0, 0, Math.PI);
      ctx.strokeStyle = 'rgba(216, 236, 255, 0.32)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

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

  // Far parallax mountain range — clipped atmospheric-perspective gradient
  // (NEVER an unclipped rectangle!) + sunlit peak rim highlights.
  private buildRidgeFarLayer(input: LayerBuildInput) {
    const { width, height, terrain, levelIndex } = input;
    const preset = environmentPreset(levelIndex);
    const c = makeOffscreen(width, height);
    const ctx = c.getContext('2d')!;
    const minY = Math.min(...terrain.ridge.map((p) => p.y));

    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      terrain.ridge.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(width, height);
      ctx.closePath();
    };

    const g = ctx.createLinearGradient(0, minY, 0, height);
    g.addColorStop(0, shade(preset.farRidge, 0.22));
    g.addColorStop(0.5, preset.farRidge);
    g.addColorStop(1, shade(preset.farRidge, -0.35));
    trace();
    ctx.fillStyle = g;
    ctx.fill();

    // Clipped sunlit facet highlights on left-facing slopes
    ctx.save();
    trace();
    ctx.clip();
    for (let i = 0; i < terrain.ridge.length - 1; i++) {
      const p0 = terrain.ridge[i], p1 = terrain.ridge[i + 1];
      if (p1.y < p0.y) {
        // Ascending left-facing slope catches upper-left moonlight
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p1.x + (p1.x - p0.x) * 0.35, height);
        ctx.lineTo(p0.x, height);
        ctx.closePath();
        ctx.fillStyle = 'rgba(244, 218, 178, 0.08)';
        ctx.fill();
      }
    }
    ctx.restore();

    // Crisp starlight rim along the far mountain crest (separates peaks from twilight sky)
    ctx.strokeStyle = 'rgba(248, 224, 188, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    terrain.ridge.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    this.ridgeFarCanvas = c;
  }

  // Near parallax mountain range — darker, sharper silhouette with clipped
  // vector-poster ridge facets and warm rim accents.
  private buildRidgeNearLayer(input: LayerBuildInput) {
    const { width, height, terrain, levelIndex } = input;
    const preset = environmentPreset(levelIndex);
    const c = makeOffscreen(width, height);
    const ctx = c.getContext('2d')!;
    const minY = Math.min(...terrain.ridgeNear.map((p) => p.y));

    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      terrain.ridgeNear.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(width, height);
      ctx.closePath();
    };

    const g = ctx.createLinearGradient(0, minY, 0, height);
    g.addColorStop(0, shade(preset.nearRidge, 0.16));
    g.addColorStop(0.55, preset.nearRidge);
    g.addColorStop(1, shade(preset.nearRidge, -0.4));
    trace();
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    trace();
    ctx.clip();
    for (let i = 0; i < terrain.ridgeNear.length - 1; i++) {
      const p0 = terrain.ridgeNear[i], p1 = terrain.ridgeNear[i + 1];
      if (p1.y < p0.y) {
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p1.x + (p1.x - p0.x) * 0.25, height);
        ctx.lineTo(p0.x, height);
        ctx.closePath();
        ctx.fillStyle = 'rgba(244, 212, 168, 0.09)';
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(244, 214, 168, 0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    terrain.ridgeNear.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    this.ridgeNearCanvas = c;
  }

  // (b) star field, full brightness, split into two phase-offset subsets.
  private buildStarLayers(input: LayerBuildInput) {
    const { width, height, stars, skyTheme } = input;
    const [subsetA, subsetB] = splitStars(stars);
    const ca = makeOffscreen(width, height);
    const cb = makeOffscreen(width, height);
    paintStarSubset(ca.getContext('2d')!, subsetA, skyTheme);
    paintStarSubset(cb.getContext('2d')!, subsetB, skyTheme);
    this.starCanvasA = ca;
    this.starCanvasB = cb;
  }

  // (c) terrain fill + stroke + surface texture — the layer noodle piles
  // and terraform() invalidate (terrain.points mutates in place under
  // both mechanics).
  //
  // v12 Commit 3: slope-lit terrain. Per-segment outward normals are dotted
  // against the global LIGHT direction to shade each ground quad, a
  // composited depth gradient restores the "ground gets darker with depth"
  // read on top, the top edge re-strokes per-segment lit/shadow instead of
  // one flat color, boulders (a new isolated rng) sit in the corridor gaps,
  // scratch texture gains per-stroke width/alpha variance, and canyon walls
  // get an ambient-occlusion pool at their base.
  private buildTerrainLayer(input: LayerBuildInput) {
    const { width, height, cfg, terrain, levelIndex } = input;
    const preset = environmentPreset(levelIndex);
    const c = makeOffscreen(width, height);
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, width, height);

    const segHash = (idx: number): number => {
      let h = (Math.imul(cfg.seed | 0, 374761393) + Math.imul(idx + 1, 668265263)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };

    const withAlpha = (hex: string, a: number): string => {
      const clean = hex.replace('#', '');
      const full = clean.length === 3
        ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
        : clean;
      const n = parseInt(full, 16);
      if (Number.isNaN(n)) return `rgba(244, 218, 178, ${a.toFixed(3)})`;
      return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a.toFixed(3)})`;
    };

    // Base silhouette fill — establishes the shape the slope quads tile
    // over and gives the composited passes below something to key off of.
    ctx.beginPath();
    ctx.moveTo(0, height);
    terrain.points.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = preset.rockDark;
    ctx.fill();

    // 1. Slope shading — each segment's outward (upward-facing) normal
    // dotted against LIGHT decides how bright that patch of ground reads.
    // Quads overlap 0.75px on each side to hide seams between segments.
    const lits: number[] = [];
    for (let i = 0; i < terrain.points.length - 1; i++) {
      const p0 = terrain.points[i], p1 = terrain.points[i + 1];
      let dx = p1.x - p0.x, dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      let nx = -dy, ny = dx;
      if (ny > 0) { nx = -nx; ny = -ny; } // keep the normal pointing "up" on screen
      const lit = -(nx * LIGHT.x + ny * LIGHT.y);
      lits.push(lit);
      ctx.beginPath();
      ctx.moveTo(p0.x - 0.75, p0.y);
      ctx.lineTo(p1.x + 0.75, p1.y);
      ctx.lineTo(p1.x + 0.75, height);
      ctx.lineTo(p0.x - 0.75, height);
      ctx.closePath();
      const segJitter = (segHash(i) - 0.5) * 0.056;
      ctx.fillStyle = shade(preset.rock, lit * 0.22 + segJitter);
      ctx.fill();
    }

    // 2. Depth gradient + geological strata + regolith mottling + sculpted lunar craters — all
    // composited via source-atop so they stay strictly inside the terrain silhouette.
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.62;
    const groundGrad = ctx.createLinearGradient(0, height * 0.52, 0, height);
    groundGrad.addColorStop(0, shade(preset.rock, 0.14));
    groundGrad.addColorStop(0.55, preset.rock);
    groundGrad.addColorStop(1, preset.rockDark);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, 0, width, height);

    // Subsurface geological mineral strata bands
    ctx.globalAlpha = 0.28;
    const strataRng = mulberry32(cfg.seed * 733 + 11);
    for (let s = 0; s < 3; s++) {
      const depthOff = 24 + s * 34;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let i = 0; i < terrain.points.length; i++) {
        const pt = terrain.points[i];
        const wave = Math.sin(pt.x * 0.014 + s * 2.1) * 7;
        ctx.lineTo(pt.x, pt.y + depthOff + wave);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = s % 2 === 0 ? preset.rockDark : shade(preset.rock, -0.25);
      ctx.fill();
    }

    // Large-scale regolith mottling (isolated RNG stream, balanced mid-ground + deeper foreground)
    ctx.globalAlpha = 1;
    const mottleRng = mulberry32(cfg.seed * 919 + 37);
    const mottleLight = shade(preset.rock, 0.10);
    const mottleCount = Math.max(34, Math.round(width / 30));
    for (let i = 0; i < mottleCount; i++) {
      const mx = mottleRng() * width;
      const surfY = terrainYAt(terrain.points, mx);
      const depthSpan = Math.max(24, height - surfY);
      const u = mottleRng();
      const depthBias = (i >> 1) % 2 === 0 ? Math.sqrt(u) : u;
      const my = surfY + 12 + depthBias * Math.max(12, depthSpan - 12);
      const r = 42 + mottleRng() * 88;
      const alpha = 0.08 + mottleRng() * 0.05;
      const baseHex = i % 2 === 0 ? preset.rockDark : mottleLight;

      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(1, 0.65);
      const mGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      mGrad.addColorStop(0, withAlpha(baseHex, alpha));
      mGrad.addColorStop(0.55, withAlpha(baseHex, alpha * 0.42));
      mGrad.addColorStop(1, withAlpha(baseHex, 0));
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Organic multi-scale lunar craters (wide soft mare basins + clustered micro-craters)
    // Blended subtly into the geological strata so they feel sculpted, not stamped.
    ctx.globalAlpha = 1;
    const craterCount = 12 + Math.floor(strataRng() * 6);
    for (let i = 0; i < craterCount; i++) {
      const cx = (0.04 + strataRng() * 0.92) * width;
      const surfY = terrainYAt(terrain.points, cx);
      const depthSpan = Math.max(24, height - surfY - 22);
      const cy = surfY + 14 + strataRng() * depthSpan;
      const isLarge = i < 4;
      const rx = isLarge ? (18 + strataRng() * 20) : (4 + strataRng() * 9);
      const ry = rx * (0.28 + strataRng() * 0.12);
      const tilt = (strataRng() - 0.5) * 0.16;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);

      // Subtle outer ejecta rim highlight on sunlit lower-right arc
      ctx.strokeStyle = isLarge ? 'rgba(244, 218, 178, 0.22)' : 'rgba(244, 218, 178, 0.26)';
      ctx.lineWidth = isLarge ? 1.5 : 1.0;
      ctx.beginPath();
      ctx.ellipse(0.8, 0.8, rx, ry, 0, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();

      // Soft shadowed crater bowl
      const cGrad = ctx.createLinearGradient(-rx * 0.22, -ry, rx * 0.22, ry);
      cGrad.addColorStop(0, isLarge ? 'rgba(6, 10, 22, 0.50)' : 'rgba(6, 10, 22, 0.58)');
      cGrad.addColorStop(0.65, 'rgba(12, 18, 34, 0.18)');
      cGrad.addColorStop(1, 'rgba(244, 218, 178, 0.06)');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft inner shadow crescent on upper-left wall (away from upper-left LIGHT)
      ctx.clip();
      const cresGrad = ctx.createLinearGradient(-rx * 0.65, -ry, rx * 0.15, ry * 0.25);
      cresGrad.addColorStop(0, isLarge ? 'rgba(6, 10, 22, 0.32)' : 'rgba(6, 10, 22, 0.36)');
      cresGrad.addColorStop(0.65, 'rgba(6, 10, 22, 0.10)');
      cresGrad.addColorStop(1, 'rgba(6, 10, 22, 0)');
      ctx.strokeStyle = cresGrad;
      ctx.lineWidth = Math.max(1.8, ry * 0.65);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0.92 * Math.PI, 1.82 * Math.PI);
      ctx.stroke();

      ctx.restore();
    }

    // Subtle regolith dust grain along the upper 26px of lunar crust
    ctx.fillStyle = 'rgba(248, 226, 190, 0.11)';
    for (let i = 0; i < 65; i++) {
      const gx = strataRng() * width;
      const gy = terrainYAt(terrain.points, gx) + 3 + strataRng() * 24;
      const gr = 0.6 + strataRng() * 1.1;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. Canyon AO — an ambient-occlusion pool at the base of each wall
    // (inner 60px, nearest the gap), also composited via source-atop so it
    // only darkens terrain pixels that actually exist there.
    if (cfg.terrain === 'canyon') {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      const aoTop = height * 0.15;
      const drawAo = (x0: number, x1: number) => {
        const g = ctx.createLinearGradient(0, aoTop, 0, height);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.3)');
        ctx.fillStyle = g;
        ctx.fillRect(x0, aoTop, x1 - x0, height - aoTop);
      };
      drawAo(width * 0.32 - 60, width * 0.32);
      drawAo(width * 0.68, width * 0.68 + 60);
      ctx.restore();
    }

    // 3. Surface highlight — luminous sunlit rim glow + crisp lit/shadow contour.
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < terrain.points.length - 1; i++) {
      const p0 = terrain.points[i], p1 = terrain.points[i + 1];
      const lit = lits[i];
      if (lit > -0.15) {
        const strength = Math.max(0.25, Math.min(1, (lit + 0.25) / 1.1));
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = `rgba(248, 220, 174, ${(0.22 * strength).toFixed(3)})`;
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = shade(preset.highlight, (strength - 0.5) * 0.2);
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = shade(preset.rock, -0.18);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.restore();

    // 4. Boulders — an isolated rng (never interleaved with any gameplay
    // stream, I1), rejected from the pad corridor and bonus-pad zone.
    const halfW = cfg.padWidth / 2;
    const padLo = terrain.pad.baseX - (terrain.pad.range + halfW + 20);
    const padHi = terrain.pad.baseX + (terrain.pad.range + halfW + 20);
    const bonusLo = terrain.bonusPad ? terrain.bonusPad.xStart - 20 : null;
    const bonusHi = terrain.bonusPad ? terrain.bonusPad.xEnd + 20 : null;
    const br = mulberry32(cfg.seed * 431 + 19);
    const boulderCount = 5 + Math.floor(br() * 4); // 5..8 sculptural moon monoliths
    const facingAng = Math.atan2(-LIGHT.y, -LIGHT.x);
    const angDist = (a: number, b: number) => {
      let d = Math.abs(a - b) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      return d;
    };
    let placed = 0, guard = 0;
    while (placed < boulderCount && guard < boulderCount * 8) {
      guard++;
      const x = br() * width;
      if (x > padLo && x < padHi) continue;
      if (bonusLo !== null && x > bonusLo && x < (bonusHi as number)) continue;
      const y = terrainYAt(terrain.points, x);
      const sides = 5 + Math.floor(br() * 2); // 5 or 6
      const baseR = 4.2 + br() * 4.5; // 4.2..8.7 sculptural basalt rock
      const verts: { x: number; y: number; ang: number }[] = [];
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        const jitter = 1 + (br() - 0.5) * 0.55;
        const r = baseR * jitter;
        verts.push({ x: x + Math.cos(ang) * r, y: y + Math.sin(ang) * r * 0.72, ang });
      }
      ctx.beginPath();
      verts.forEach((v, k) => (k === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
      ctx.closePath();
      ctx.fillStyle = shade(preset.rock, -0.25);
      ctx.fill();

      // Lit-side facet: the 2 vertices nearest the light-facing direction.
      const sorted = [...verts].sort((a, b) => angDist(a.ang, facingAng) - angDist(b.ang, facingAng));
      const facet = sorted.slice(0, 2);
      if (facet.length === 2) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(facet[0].x, facet[0].y);
        ctx.lineTo(facet[1].x, facet[1].y);
        ctx.closePath();
        ctx.fillStyle = shade(preset.highlight, -0.18);
        ctx.fill();
      }

      // Contact shadow.
      ctx.beginPath();
      ctx.ellipse(x, y + baseR * 0.3, baseR * 0.9, baseR * 0.35, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10,6,2,0.35)';
      ctx.fill();

      placed++;
    }

    // 5. Scratch texture — per-stroke width/alpha variance from the same
    // texRand stream (extra calls are safe: used nowhere else).
    const texRand = mulberry32(cfg.seed * 77 + 1);
    for (let i = 0; i < 26; i++) {
      const x = texRand() * width;
      const y = terrainYAt(terrain.points, x) + 6 + texRand() * 26;
      if (y > height - 4) continue;
      const lw = 0.6 + texRand() * 1.0; // 0.6..1.6
      const alpha = 0.25 + texRand() * 0.3; // 0.25..0.55
      ctx.strokeStyle = `rgba(74, 54, 32, ${alpha.toFixed(3)})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 4 + texRand() * 8, y + (texRand() - 0.5) * 3);
      ctx.stroke();
    }

    this.terrainCanvas = c;
  }
  build(input: LayerBuildInput): void {
    this.width = input.width;
    this.height = input.height;
    this.lastInput = input;
    this.buildSkyLayer(input);
    this.buildStarLayers(input);
    this.buildRidgeFarLayer(input);
    this.buildRidgeNearLayer(input);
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
