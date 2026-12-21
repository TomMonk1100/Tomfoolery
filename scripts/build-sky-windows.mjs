// Fixed illustrations. Never resample a painting through spherical coordinates.
// Use the native source resolution, trimming one row for even mask dimensions.
import fs from 'node:fs';
import sharp from 'sharp';
import { keyWhiteBackground, bleedRgbIntoTransparent } from './sky-art-utils.mjs';
import { loadOwnerScoutTheoCutout, drawContactShadow, blitOver, purgeTinyDust } from './build-sky-assets.mjs';

const base = '/images/sunroom/windows';
const out = 'public' + base;
const W = 1672, H = 940;
const MW = W / 2, MH = H / 2;
const raw = { width: W, height: H, channels: 4 };
const scenes = [
  ['town', 160, .75], ['homestead', 90, .48], ['ranch', 0, .51], ['bridge-study', 270, .47],
];

// Walker Street ground-floor shop glazing, in source pixels.
const shops = [
  [318,325,753,776], [347,352,753,779], [402,421,752,775],
  [428,448,753,774], [489,500,750,770], [511,522,750,770],
  [556,565,750,774], [570,581,750,774], [639,644,756,784],
  [749,760,755,781], [816,832,755,778], [854,868,752,780],
  [1182,1196,739,757], [1258,1268,762,797], [1299,1315,749,777],
  [1323,1333,746,771], [1373,1380,767,800], [1520,1534,751,776],
];

// Curated upper-story windows on the middle and right-hand historic Walker St / Rose Ave blocks
// (pixel-verified against town.webp dark glass panes).
const upperShops = [
  // Middle historic block (2nd story)
  [676, 688, 658, 698, 24],
  [716, 729, 655, 696, 20],
  [816, 837, 632, 675, 28],
  // Right Rose Ave brick block (2nd story, perspective-sloped upward left->right)
  [1124, 1157, 609, 656, 30],
  [1227, 1266, 597, 650, 28],
  [1285, 1326, 590, 646, 22],
  [1377, 1409, 598, 652, 24],
  [1598, 1632, 590, 639, 30],
];

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/**
 * 2px silhouette edge decontamination: strips bright white-paper contamination along foliage,
 * oil derrick lattice, and distant scrub outlines so dark twilight/night skies never show a
 * pale crust around opaque silhouette pixels.
 */
function decontaminateSilhouetteEdges(rgba, w, h) {
  for (let pass = 0; pass < 2; pass++) {
    const copy = new Uint8Array(rgba);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        const a = copy[idx + 3];
        if (a < 24) continue;
        // Check if within 2px of transparent sky
        let nearSky = false;
        for (let dy = -2; dy <= 2 && !nearSky; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            if (copy[(ny * w + nx) * 4 + 3] < 32) { nearSky = true; break; }
          }
        }
        if (!nearSky) continue;

        const r = copy[idx], g = copy[idx + 1], b = copy[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum < 176 || chroma > 54) continue;

        // Sample darkest interior neighbor in 5x5 (allow a>=200 for thin 1-3px oil derrick struts & twigs).
        let bestLum = 999, br = r, bg = g, bb = b, found = false;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = (ny * w + nx) * 4;
            if (copy[ni + 3] < 200) continue;
            const nr = copy[ni], ng = copy[ni + 1], nb = copy[ni + 2];
            const nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;
            if (nl < bestLum) {
              bestLum = nl;
              br = nr; bg = ng; bb = nb;
              found = true;
            }
          }
        }
        if (!found || lum - bestLum < 20) continue;

        const pull = clamp01((lum - bestLum - 16) / 76) * clamp01((54 - chroma) / 38);
        const blend = pull * (a < 235 ? 0.92 : 0.82);
        rgba[idx] = Math.round(r + (br - r) * blend);
        rgba[idx + 1] = Math.round(g + (bg - g) * blend);
        rgba[idx + 2] = Math.round(b + (bb - b) * blend);
        if (a < 245 && lum > 202) {
          rgba[idx + 3] = Math.max(0, Math.round(a * (1 - pull * 0.48)));
        }
      }
    }
  }
}

/**
 * Box-blur selected channels of the half-res companion mask so normalBias (B) and porosity (A)
 * never produce razor-sharp rectangular shading bands (bounds-safe, strictly preserving B=0 neon sentinel).
 */
function smoothMaskChannels(mask, w, h, channels, preserveNeonB = false) {
  const src = new Uint8Array(mask);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      for (const ch of channels) {
        if (ch === 2 && preserveNeonB && src[idx + 2] < 20) continue;
        let sum = 0, count = 0;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = (ny * w + nx) * 4;
            if (ch === 2 && preserveNeonB && src[ni + 2] < 20) continue;
            sum += src[ni + ch];
            count++;
          }
        }
        if (count > 0) mask[idx + ch] = Math.round(sum / count);
      }
    }
  }
}

/**
 * Fill warm sunlit wavelet holes inside open reservoir water (morphological closing on mask.g)
 * while strictly keeping the bridge deck and concrete piers dry.
 */
function fillBridgeWaterHoles(mask, pixels) {
  const isDeckOrPier = (x, y) => {
    const deckY = 618 - 0.097 * x;
    if (x < 1398 && y > deckY - 17 && y < deckY + 41 - 0.024 * x) return true;
    // Detect warm concrete piers hanging immediately below the deck
    if (x < 1380 && y >= deckY + 20 && y < deckY + 125 - 0.068 * x) {
      const i = (y * W + x) * 4;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      // Concrete piers are warm gray/tan (r >= b - 3) and darker than sunlit wavelets
      if (r - b > -2 && r > 65 && Math.abs(r - g) < 28 && (r + g + b) < 510) return true;
    }
    return false;
  };

  // Iterative closing (3 passes) in half-res space fills small sunlit sparkles inside open water
  for (let pass = 0; pass < 3; pass++) {
    const prev = new Uint8Array(MW * MH);
    for (let i = 0; i < MW * MH; i++) prev[i] = mask[i * 4 + 1];
    for (let my = 250; my < MH - 1; my++) {
      const y = my * 2;
      for (let mx = 1; mx < MW - 1; mx++) {
        const x = mx * 2;
        const idx = my * MW + mx;
        if (prev[idx] >= 220) continue;
        if (isDeckOrPier(x, y)) continue;
        // Count strong water neighbors in a 5x5 window
        let wet = 0, total = 0, sum = 0;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = my + dy;
          if (ny < 248 || ny >= MH) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = mx + dx;
            if (nx < 0 || nx >= MW) continue;
            const v = prev[ny * MW + nx];
            total++;
            if (v >= 110) { wet++; sum += v; }
          }
        }
        // Only fill if surrounded by open water and pixel is not dark warm shore vegetation/rock
        if (wet >= Math.floor(total * 0.48)) {
          const pi = (y * W + x) * 4;
          const r = pixels[pi], g = pixels[pi + 1], b = pixels[pi + 2];
          const isWarmShoreRock = (r - b > 26 && g - b > 14 && x < 1050 && y > 620);
          const isDarkShoreShrub = (r < 95 && g < 105 && b < 85 && x < 860 && y > 610);
          if (!isWarmShoreRock && !isDarkShoreShrub) {
            mask[idx * 4 + 1] = Math.max(prev[idx], Math.round(sum / wet));
          }
        }
      }
    }
  }
}

/**
 * Companion data mask channels (half-resolution 836×470 RGBA):
 * - R: Warm amber interior / lantern emissive (0..255)
 * - G: Water surface reflection & ripple weight (0..255)
 * - B: Directional surface facing normalBias in [32..224] (128 = neutral; <128 left/west, >128 right/east);
 *      strict sentinel 0 reserved ONLY on `town` for Burch emerald neon `B` tubes (gated by u_neonMaskEnabled)
 * - A: Material rain porosity (60..220; high for brick/limestone/dirt, low for tin roofs/glass)
 */
function makeMask(id, pixels, petsOverlay = null) {
  const mask = Buffer.alloc(W * H, Buffer.from([0, 0, 128, 155]));
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4;
    const m = y * W + x * 2;
    const [r, g, b] = pixels.subarray(i, i + 3);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    if (id === 'bridge-study') {
      // Smooth diagonal shoreline porosity matching the rocky foreground bank (no L-shaped corner).
      const bankY = 580 + 0.34 * x;
      const shoreT = smoothstep(bankY - 40, bankY + 45, y);
      mask[m + 3] = Math.round(145 + shoreT * 65);
      if (y > 494) {
        const deckY = 618 - .097 * x;
        if (x < 1398 && y > deckY - 17 && y < deckY + 41 - .024 * x) continue;
        const shoreFeather = smoothstep(494, 502, y);
        const cool = Math.max(0, Math.min(255, (Math.min(g, b) - r + 2) * 16));
        mask[m + 1] = Math.round(cool * shoreFeather);
      }
    }

    if (id === 'ranch') {
      // Tin barn roof strictly inside the sloped barn roofline (never distant blue hills above y=488).
      const roofTop = 486 + Math.abs(x - 940) * 0.14;
      const onBarnRoof = x >= 838 && x <= 1044 && y >= roofTop && y <= 522 && pixels[i + 3] > 200 && lum > 105 && r - b < 45;
      const grassT = smoothstep(525, 620, y);
      mask[m + 3] = onBarnRoof ? 72 : Math.round(145 + grassT * 52);
      // Directional facing strictly on the red barn's right side wall (below roof, above ground).
      if (x >= 956 && x <= 1042 && y >= 516 && y <= 576 && r > b + 16) mask[m + 2] = 158;
      // Warm hanging barn lantern glow tucked inside the open hay bay at night.
      if (x >= 842 && x <= 952 && y >= 500 && y <= 576) {
        const dLan = Math.hypot((x - 896) * 0.72, y - 518);
        if (dLan < 44) {
          const interior = lum < 135 ? 1 : 0.48;
          mask[m] = Math.round((64 * Math.exp(-dLan * dLan / 220) + 26 * Math.exp(-dLan * dLan / 950)) * interior);
        }
      }
    }

    if (id === 'town') {
      // Perspective-sloped Thurber brick street curb (higher on the left vanishing street, lower on the right).
      const curbY = 800 + (x - 320) * 0.025;
      const streetT = smoothstep(curbY - 18, curbY + 24, y);
      mask[m + 3] = Math.round(152 + streetT * 64);

      // Perspective-fitted Burch tower wall normals (tapered left wall x:318..384, main facade x:384..622, y:190..795).
      const leftWallMinX = 316 + (795 - Math.min(795, y)) * 0.02;
      if (x >= leftWallMinX && x < 384 && y >= 195 && y <= 798 && pixels[i + 3] > 220) mask[m + 2] = 78;
      else if (x >= 384 && x <= 622 && y >= 195 && y <= 798 && pixels[i + 3] > 220) mask[m + 2] = 162;

      // Top-floor penthouse / mezzanine windows right below the brown crown (skip shadow strip above y=282).
      if (x >= 458 && x <= 584 && y >= 282 && y <= 304 && lum < 88) {
        const paneGlow = 26 + ((Math.floor((x - 458) / 18) * 17) % 24);
        mask[m] = Math.max(mask[m], paneGlow);
      }
      // Left perspective wall windows on the Burch tower (quiet selected offices).
      if (x >= 318 && x <= 376 && y >= 332 && y <= 695 && lum < 82) {
        const row = Math.round((y - 340) / 44);
        if ((row * 11 + Math.floor((x - 318) / 16) * 5) % 9 < 2) {
          mask[m] = Math.max(mask[m], 24 + (row * 13) % 20);
        }
      }
      // The upper windows converge toward the west edge of the tower.
      if (x >= 410 && x <= 624 && y >= 315 && y <= 699) {
        const xs = [422,474,506,537,568,614];
        const col = xs.findIndex(cx => Math.abs(cx - x) < 7);
        const row = Math.round((y - 328) / 45);
        const cy = 328 + row * 44.8 + (x - 422) * .045 * (1 - row / 8);
        if (col >= 0 && row <= 8 && Math.abs(y - cy) < 10 && (row * 13 + col * 7 + row * col) % 11 < 3) {
          const dx = x - xs[col], dy = y - cy;
          const lamp = Math.exp(-(((dx + (col % 2 ? 3 : -3)) / 6) ** 2 + ((dy - 4) / 8) ** 2));
          const blind = dy < ((row * 3 + col) % 7 - 9) ? .26 : 1;
          mask[m] = Math.round((18 + (row * 27 + col * 19) % 28 + 43 * lamp) * blind);
        }
      }
      // Second-story windows across middle & right Walker St / Rose Ave blocks.
      if (y >= 588 && y <= 706) {
        for (const [l, ri, t, bt, baseGlow] of upperShops) {
          if (x >= l && x <= ri && y >= t && y <= bt && lum < 148) {
            const inset = Math.min(1, (ri - x + 1) / 3, (x - l + 1) / 3, (bt - y + 1) / 3, (y - t + 1) / 3);
            const warm = Math.exp(-(((y - t) / Math.max(1, bt - t) - 0.62) ** 2) * 3.5);
            mask[m] = Math.max(mask[m], Math.round((baseGlow + 24 * warm) * inset));
          }
        }
      }
      if (y >= 738 && y <= 800) {
        for (const [l, ri, t, bt] of shops) {
          if (x >= l && x <= ri && y >= t && y <= bt) {
            const glass = Math.min(1, (ri - x + 1) / 4, (x - l + 1) / 4);
            const lamp = Math.exp(-(((y - t) / (bt - t) - .28) ** 2) * 5);
            mask[m] = Math.round((14 + l % 18 + 30 * lamp) * glass * (.55 + Math.min(.45, g / 210)));
          }
        }
      }
      // A little spill on the recessed bank entrance and sidewalk.
      if (x >= 355 && x < 636 && y >= 776 && y < 829) {
        const spill = 19 * Math.exp(-(((x - 506) / 50) ** 2 + ((y - 806) / 9) ** 2))
          + 11 * Math.exp(-(((x - 426) / 37) ** 2 + ((y - 804) / 7) ** 2));
        mask[m] = Math.max(mask[m], Math.round(spill));
      }
      // Reserve strict B=0 sentinel for the green glass tubing of the bank sign (town only).
      if (x >= 388 && x <= 424 && y >= 128 && y <= 172 && pixels[i + 3] > 100 && g > r + 18) mask[m + 2] = 0;
    }

    if (id === 'homestead') {
      // Sloped tin roof trapezoid (excludes oak canopy above the right eaves).
      const roofTopY = x < 340 ? 316 + (340 - x) * 0.52 : 316 + (x - 340) * 0.14;
      const roofBotY = x < 410 ? 404 : 404 + (x - 410) * 0.045;
      const onRoof = x >= 198 && x <= 1075 && y >= roofTopY && y <= roofBotY && pixels[i + 3] > 200;
      const yardT = smoothstep(585, 650, y);
      // Pixel-exact pet silhouette porosity so rain never glazes Scout & Theo's coats or bleeds onto dirt.
      let onPets = false;
      if (petsOverlay) {
        const px = x - petsOverlay.ox;
        const py = y - petsOverlay.oy;
        if (px >= 0 && px < petsOverlay.w && py >= 0 && py < petsOverlay.h) {
          onPets = petsOverlay.data[(py * petsOverlay.w + px) * 4 + 3] > 64;
        }
      }
      mask[m + 3] = onRoof ? 68 : onPets ? 110 : Math.round(168 + yardT * 36);

      // Left stone gable vs front porch stone wall (stops strictly at the porch foundation y=598).
      if (x >= 218 && x < 392 && y >= 375 && y <= 596) mask[m + 2] = 88;
      else if (x >= 392 && x <= 1020 && y >= 430 && y <= 598) mask[m + 2] = 152;

      const lamp = Math.hypot(x - 677, y - 458);
      if (lamp < 36) mask[m] = Math.round(205 * Math.exp(-lamp * lamp / 42) + 46 * Math.exp(-lamp * lamp / 430));
      // Warm architectural lantern bounce across the adjacent limestone wall, porch ceiling & steps.
      if (x >= 592 && x <= 764 && y >= 426 && y <= 638) {
        const bounceD = Math.hypot((x - 677) * 0.9, (y - 488) * 0.65);
        const bounce = 34 * Math.exp(-(bounceD * bounceD) / 2800) * smoothstep(426, 444, y);
        mask[m] = Math.max(mask[m], Math.round(bounce));
      }
      // Left gable window (two-by-two sash, subtle warm evening room glow).
      const gable = x >= 288 && x <= 320 && Math.abs(x - 304) > 2 && y >= 462 && y <= 526 && Math.abs(y - 494) > 2;
      if (gable && lum < 145) {
        const pool = Math.exp(-(((x - 304) / 16) ** 2 + ((y - 504) / 28) ** 2));
        mask[m] = Math.max(mask[m], Math.round(28 * (0.7 + 0.65 * pool)));
      }
      // Each front sash is two by two. Preserve the chair, muntins and tree reflections.
      const left = x >= 522 && x <= 575 && Math.abs(x - 549) > 2 && y >= 442 && y <= 530;
      const right = x >= 885 && x <= 928 && Math.abs(x - 906) > 2 && y >= 450 && y <= 529;
      if ((left || right) && Math.abs(y - (left ? 486 : 490)) > 2 && !(left && y > 518 && x > 560)) {
        const reflection = Math.max(0, Math.min(1, (r - 60) / 106));
        const pool = Math.exp(-(((x - (left ? 536 : 918)) / 23) ** 2 + ((y - 508) / 32) ** 2));
        mask[m] = Math.round((left ? 47 : 31) * (1 - .55 * reflection) * (.75 + pool));
      }
    }
  }

  if (id === 'bridge-study') fillBridgeWaterHoles(mask, pixels);
  // Feather B (normalBias) & A (porosity) to eliminate any sharp shading seams across surfaces.
  smoothMaskChannels(mask, MW, MH, [2, 3], id === 'town');
  return mask;
}

for (const [id, center, horizon] of scenes) {
  const source = sharp('assets/sunroom/windows/' + id + '.png');
  const meta = await source.metadata();
  if (meta.width !== W || Math.abs(meta.height - H) > 1) throw new Error('Recalibrate anchors for ' + id);
  const pixels = await source.extract({ left: 0, top: 0, width: W, height: H }).ensureAlpha().raw().toBuffer();
  const art = keyWhiteBackground(pixels, W, H, {
    borderLumMin: 234, borderChromaMax: 24, softFeatherBand: 20, keyInteriorHoles: true,
    holeLumMin: 240, holeChromaMax: 20, minHoleArea: 1, stripTinyIslands: 3, floodFromBottom: false,
  });
  // Preserve sunlit slivers in water, grasses and storefronts below the skyline.
  for (let i = Math.floor((horizon + .025) * H) * W * 4 + 3; i < art.length; i += 4) art[i] = 255;
  if (id === 'town') {
    // White lettering, awnings and headlights are paint, not sky holes.
    for (let y = 320; y < H; y++) for (let x = 0; x < W; x++) {
      const sign = x >= 1453 && x <= 1515 && y >= 498 + .12 * (x - 1453) && y <= 518 + .12 * (x - 1453);
      if (sign || (x > 1108 && y > 580) || (x >= 320 && x <= 618 && y > 320) ||
          (x >= 320 && y > 632) || y > 743) {
        const i = (y * W + x) * 4;
        art[i] = pixels[i]; art[i + 1] = pixels[i + 1]; art[i + 2] = pixels[i + 2]; art[i + 3] = 255;
      }
    }
  }
  let petsOverlay = null;
  if (id === 'homestead') {
    // Tone down the baked daytime yellow porch-lantern halo (out to d=56px) so dusk genuinely turns it on.
    for (let y = 412; y <= 520; y++) {
      for (let x = 620; x <= 734; x++) {
        const d = Math.hypot((x - 677) * 1.0, (y - 462) * 0.92);
        if (d > 56) continue;
        const i = (y * W + x) * 4;
        const r = art[i], g = art[i + 1], b = art[i + 2];
        const warmth = Math.max(0, Math.min(1, (r - b - 38) / 105));
        if (warmth <= 0) continue;
        const w = (Math.exp(-(d * d) / 260) * 0.85 + Math.exp(-(d * d) / 1450) * 0.42) * warmth;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const targetR = lum * 0.80 + 14;
        const targetG = lum * 0.78 + 13;
        const targetB = lum * 0.75 + 11;
        art[i] = Math.round(r + (targetR - r) * Math.min(0.86, w));
        art[i + 1] = Math.round(g + (targetG - g) * Math.min(0.86, w));
        art[i + 2] = Math.round(b + (targetB - b) * Math.min(0.86, w));
      }
    }
    const p = await loadOwnerScoutTheoCutout(false);
    const pets = await sharp(p.rgba, { raw: { width: p.w, height: p.h, channels: 4 } }).resize(216).raw().toBuffer({ resolveWithObject: true });
    // Soft left-angled cast shadow matching the live oak's yard shadow + tight paw/body contact shadows.
    drawContactShadow(art, W, H, 774, 756, 34, 7, .24);
    drawContactShadow(art, W, H, 848, 776, 62, 10, .20);
    drawContactShadow(art, W, H, 791, 754, 26, 6, .38);
    drawContactShadow(art, W, H, 846, 778, 18, 5, .42);
    drawContactShadow(art, W, H, 904, 775, 18, 5, .38);
    const oy = 786 - pets.info.height;
    blitOver(art, W, H, pets.data, 216, pets.info.height, 728, oy, false);
    petsOverlay = { data: pets.data, w: 216, h: pets.info.height, ox: 728, oy };
  }
  purgeTinyDust(art, W, H, 4);
  decontaminateSilhouetteEdges(art, W, H);
  // 16px RGB edge bleed keeps all WebGL mipmap levels free of white-paper fringe.
  bleedRgbIntoTransparent(art, W, H, 16);
  const mask = makeMask(id, art, petsOverlay);
  const image = await sharp(art, { raw }).webp({ quality: 96, alphaQuality: 100, effort: 6 }).toFile(out + '/' + id + '.webp');
  const companion = await sharp(mask, { raw: { width: MW, height: MH, channels: 4 } }).png().toFile(out + '/' + id + '-mask.png');
  const sky = Buffer.from('<svg width="1672" height="940" xmlns="http://www.w3.org/2000/svg"><linearGradient id="a" x2="0" y2="1"><stop stop-color="#659ad1"/><stop offset="' + horizon + '" stop-color="#fae4c4"/></linearGradient><rect width="100%" height="100%" fill="url(#a)"/></svg>');
  const poster = await sharp(sky).composite([{ input: Buffer.from(art), raw }]).png().toBuffer();
  const thumb = await sharp(poster).resize(1280, 720).webp({ quality: id === 'homestead' ? 60 : 78 }).toFile(out + '/' + id + '-poster.webp');
  const manifest = {
    version: 'fixed-windows-3', projection: 'flat', viewId: id, horizon,
    azMinDeg: center - 90, azSpanDeg: 180, wraps360: false, topAltDeg: 40, bottomAltDeg: -45,
    widthPx: W, heightPx: H, maskWidthPx: MW, maskHeightPx: MH,
    albedo: base + '/' + id + '.webp', mask: base + '/' + id + '-mask.png', poster: base + '/' + id + '-poster.webp',
    albedoBytes: image.size, maskBytes: companion.size, posterBytes: thumb.size,
  };
  fs.writeFileSync(out + '/' + id + '.json', JSON.stringify(manifest, null, 2) + '\n');
  console.log(id, image.size, thumb.size);
}
