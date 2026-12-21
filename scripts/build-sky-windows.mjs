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

// Pixel-verified Burch Hotel front facade columns (inner glass bounds inside brick recesses).
const burchFrontCols = [
  [415, 428], [467, 479], [499, 510], [531, 542], [562, 572], [607, 619],
];
// Exact top-of-glass y at Col 0 (x=421) and gentle right-hand perspective drop per row.
const burchFrontRows = [
  [319, 336, 0.042], [365, 382, 0.037], [410, 428, 0.032],
  [454, 472, 0.026], [498, 517, 0.021], [543, 561, 0.016],
  [587, 605, 0.011], [631, 650, 0.008], [676, 694, 0.005],
];
// Curated lit offices on the Burch front facade [row, col, baseLevel, blindFrac, lampSide].
// Balanced golden-amber office hierarchy (82..130) with varied quiet and active desks.
const burchLitFront = [
  [0, 0, 108, 0.22, -1], [0, 5, 92, 0.35, 1],
  [1, 0, 128, 0.14, 1],  [1, 4, 112, 0.28, -1],
  [2, 1, 124, 0.18, -1], [2, 2, 100, 0.30, 1],
  [3, 4, 118, 0.24, 1],  [3, 5, 94, 0.12, -1],
  [5, 1, 130, 0.16, 1],  [5, 2, 108, 0.25, -1], [5, 3, 90, 0.34, 1],
  [6, 0, 120, 0.20, -1], [6, 5, 104, 0.26, 1],
  [7, 3, 116, 0.18, -1],
  [8, 2, 86, 0.28, 1],
];

// Burch Hotel penthouse glass panes (5 individual panes strictly between verified mullions 480, 506, 530, 554).
const burchPenthousePanes = [
  [462, 478, 278, 302, 76],
  [485, 503, 279, 303, 98],
  [510, 528, 280, 304, 106],
  [533, 551, 281, 305, 88],
  [557, 573, 282, 305, 62],
];

// Perspective-calibrated Burch left-facade column centers & smooth half-widths [cx, hw, topRow0Y, botRow8Y]
// (avoids half-res x+=2 parity aliasing across narrow foreshortened columns).
const burchLeftCols = [
  [326.5, 1.75, 357, 686], [336.0, 1.85, 350, 684], [345.0, 1.95, 344, 682],
  [354.5, 2.05, 338, 680], [364.0, 2.15, 331, 678], [374.5, 2.30, 324, 676],
];
// Curated quiet lit offices on the left perspective facade [row, col, level].
const burchLitLeft = [
  [0, 3, 84], [0, 4, 96],
  [2, 1, 80], [2, 5, 100],
  [4, 3, 98], [4, 4, 88],
  [5, 0, 78],
  [6, 5, 104],
  [7, 1, 84], [7, 2, 92],
];

// Curated 2nd-story windows across the middle & Rose Ave historic blocks.
// [x0, x1, y0, y1, level, midMullionX, sashRailY, lampSide, shadeFrac]
const upperShops = [
  // Middle pale-stone building (2nd story double-hung sashes — varied cozy brightness)
  [679, 688, 661, 697, 98, 0, 679, -0.15, 0.14],
  [719, 728, 657, 694, 74, 0, 675, 0.18, 0.30],
  // Middle cream-brick building (2nd story wide window)
  [816, 836, 633, 674, 108, 827, 654, -0.18, 0.18],
  // Rose Ave tan-brick block (Window 2 dark; varied lamp offset & shades so panes feel lived-in)
  [1130, 1156, 613, 656, 104, 1142, 635, -0.22, 0.24],
  [1233, 1265, 600, 649, 116, 1249, 624, 0.16, 0.12],
  [1290, 1326, 594, 645, 92, 1308, 619, -0.14, 0.34],
  // Rose Ave orange-brick block (Windows 2 & 3 boarded; Window 4 cleanly spans behind green pole x=1583..1600)
  [1379, 1403, 599, 651, 102, 1391, 625, 0.14, 0.22],
  [1572, 1581, 583, 637, 104, 0, 608, 0.20, 0.16],
  [1602, 1631, 581, 637, 108, 0, 607, -0.16, 0.16],
];

// Curated small-town evening ground-floor storefront bays (mix of warm focal shops & quiet/closed storefronts;
// exact verified mullions & transoms, zero strip-mall blowout).
// [x0, x1, y0, y1, level, mullionsX[], transomY, floorFadeY, floorMin]
const storefrontBays = [
  // Burch Bank left corner wrap bays (subtler side glow)
  [319, 374, 730, 798, 76, [331, 345, 358], 746, 786, 0.52],
  // Burch Bank front lobby left of double doors
  [400, 484, 730, 800, 98, [425, 453], 745, 788, 0.56],
  // Burch Bank front glass double entry doors + upper transom (warm focal entry; stops at x=523 before right jamb)
  [489, 523, 730, 799, 110, [506], 745, 786, 0.58],
  // Burch Bank front lobby right of double doors
  [531, 606, 730, 800, 92, [554, 582], 745, 788, 0.54],
  // (Far-left brick shop & middle green-awning shop intentionally closed/dark for authentic small-town rhythm)
  // Middle narrow red-brick shop (quiet warm nightlight)
  [745, 784, 736, 796, 68, [765], 752, 786, 0.48],
  // Middle cream-brick gallery display window (verified mullions 834, 856)
  [809, 872, 735, 796, 98, [834, 856], 751, 786, 0.54],
  // Rose Ave dark-awning shop right bay & glass door (warm focal café/shop, clear of dark pickup)
  [1258, 1339, 735, 799, 104, [1272, 1293, 1317], 750, 788, 0.56],
  // Rose Ave white-awning corner shop (dim closing-time back light; fades cleanly behind iron railing y>=778)
  [1508, 1580, 726, 792, 72, [1546], 743, 772, 0.14],
  [1602, 1637, 724, 792, 72, [], 742, 772, 0.14],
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
      // Warm hanging barn lantern: tiny incandescent bulb core + soft Tier-1 spill onto hay bay & grass apron.
      if (x >= 836 && x <= 958 && y >= 502 && y <= 594) {
        const dCore = Math.hypot(x - 896, y - 513);
        const dSpill = Math.hypot((x - 896) * 0.72, (y - 526) * 0.88);
        const interior = lum < 125 ? 1.0 : 0.62;
        const bulb = 235 * Math.exp(-(dCore * dCore) / 14);
        const spill = 56 * Math.exp(-(dSpill * dSpill) / 760) * interior;
        const roofGate = smoothstep(505, 512, y) * (1 - smoothstep(574, 594, y));
        mask[m] = Math.min(255, Math.round(Math.max(bulb, spill) * roofGate));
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

      // 1. Burch Penthouse: 5 exact calibrated glass panes strictly between mullions (no binary lum artifacts).
      if (x >= 460 && x <= 576 && y >= 276 && y <= 307) {
        for (const [l, ri, t, bt, lvl] of burchPenthousePanes) {
          if (x >= l && x <= ri && y >= t && y <= bt) {
            const u = (x - l) / Math.max(1, ri - l);
            const v = (y - t) / Math.max(1, bt - t);
            const edge = Math.min(1, (x - l + 1) / 2.5, (ri - x + 1) / 2.5, (y - t + 1) / 2.5, (bt - y + 1) / 2.5);
            const ceilGlow = 0.72 + 0.34 * Math.exp(-((v - 0.34) ** 2) * 5.2) * (0.85 + 0.15 * Math.sin(u * Math.PI));
            mask[m] = Math.max(mask[m], Math.round(lvl * ceilGlow * edge));
          }
        }
      }

      // 2. Burch Left Perspective Facade: perspective-true slanted openings with parity-free smooth width.
      if (x >= 322 && x <= 379 && y >= 320 && y <= 702) {
        for (const [row, col, lvl] of burchLitLeft) {
          const [cx, hw, top0, bot8] = burchLeftCols[col];
          const dx = Math.abs(x - cx);
          if (dx > hw) continue;
          const y0 = top0 + (row / 8) * (bot8 - top0);
          const y1 = y0 + 18;
          if (y >= y0 && y <= y1) {
            const v = (y - y0) / 18;
            const wx = clamp01(1.18 - dx / hw);
            const lamp = 0.78 + 0.28 * Math.exp(-((v - 0.52) ** 2) * 4.0);
            const edgeY = Math.min(1, (y - y0 + 1) / 2.5, (y1 - y + 1) / 2.5);
            mask[m] = Math.max(mask[m], Math.round(lvl * lamp * wx * edgeY));
          }
        }
      }

      // 3. Burch Front Facade (9x6): exact pixel-calibrated recessed offices with smooth blinds & sill bounce.
      if (x >= 410 && x <= 624 && y >= 316 && y <= 704) {
        for (const [row, col, lvl, blindFrac, lampSide] of burchLitFront) {
          const [l, ri] = burchFrontCols[col];
          if (x < l - 2 || x > ri + 2) continue;
          const [ry0, ry1, slope] = burchFrontRows[row];
          const shift = Math.round(((l + ri) * 0.5 - 421) * slope);
          const t = ry0 + shift, bt = ry1 + shift;
          if (x >= l && x <= ri && y >= t && y <= bt) {
            const u = (x - l) / Math.max(1, ri - l);
            const v = (y - t) / Math.max(1, bt - t);
            const edge = Math.min(1, (x - l + 1) / 2.2, (ri - x + 1) / 2.2, (y - t + 1) / 2.2, (bt - y + 1) / 2.2);
            const lamp = 0.72 + 0.36 * Math.exp(-(((u - (0.5 + lampSide * 0.16)) ** 2) * 3.2 + ((v - 0.58) ** 2) * 3.8));
            const blind = 0.58 + 0.42 * smoothstep(blindFrac - 0.10, blindFrac + 0.10, v);
            mask[m] = Math.max(mask[m], Math.round(lvl * lamp * blind * edge));
          } else if (y > bt && y <= bt + 5 && x >= l - 1 && x <= ri + 1) {
            // Subtle Tier-1 warm limestone sill bounce directly beneath each lit tower office.
            const sillFall = Math.exp(-(((y - bt) / 2.4) ** 2)) * (1 - Math.abs(x - (l + ri) * 0.5) / ((ri - l) * 0.72));
            if (sillFall > 0.05) mask[m] = Math.max(mask[m], Math.round(20 * sillFall));
          }
        }
      }

      // 4. Second-story historic windows (middle & Rose Ave blocks): crisp wooden sash bars & subtle sill bounce.
      if (y >= 578 && y <= 706) {
        for (const [l, ri, t, bt, lvl, midX, railY, lampSide, shadeFrac] of upperShops) {
          if (x >= l && x <= ri && y >= t && y <= bt) {
            const u = (x - l) / Math.max(1, ri - l);
            const v = (y - t) / Math.max(1, bt - t);
            const edge = Math.min(1, (x - l + 1) / 2.5, (ri - x + 1) / 2.5, (y - t + 1) / 2.5, (bt - y + 1) / 2.5);
            // Crisp dark wooden center mullion & horizontal meeting rail silhouettes.
            const mullionAtten = midX > 0 && Math.abs(x - midX) <= 2 ? 0.12 : 1.0;
            const railAtten = railY > 0 && Math.abs(y - railY) <= 1.5 ? 0.18 : 1.0;
            const interior = 0.66 + 0.42 * Math.exp(-(((u - (0.5 + lampSide)) ** 2) * 2.4 + ((v - 0.58) ** 2) * 3.0));
            const topShade = 0.68 + 0.32 * smoothstep(shadeFrac - 0.10, shadeFrac + 0.14, v);
            mask[m] = Math.max(mask[m], Math.round(lvl * interior * topShade * edge * mullionAtten * railAtten));
          } else if (y > bt && y <= bt + 6 && x >= l - 1 && x <= ri + 1) {
            const sillFall = Math.exp(-(((y - bt) / 2.8) ** 2)) * (1 - Math.abs(x - (l + ri) * 0.5) / ((ri - l) * 0.75));
            if (sillFall > 0.05) mask[m] = Math.max(mask[m], Math.round(22 * sillFall));
          }
        }
      }

      // 5. Full calibrated ground-floor storefronts (crisp metalwork, zero binary cutout jaggies — shader handles full-res lum).
      if (y >= 722 && y <= 804) {
        for (const [l, ri, t, bt, lvl, mullions, transomY, floorFadeY, floorMin] of storefrontBays) {
          if (x >= l && x <= ri && y >= t && y <= bt) {
            const u = (x - l) / Math.max(1, ri - l);
            const v = (y - t) / Math.max(1, bt - t);
            const edge = Math.min(1, (x - l + 1) / 2.8, (ri - x + 1) / 2.8, (y - t + 1) / 2.8, (bt - y + 1) / 2.8);
            let frameAtten = 1.0;
            for (const mx of mullions) {
              if (Math.abs(x - mx) <= 2) frameAtten = Math.min(frameAtten, 0.08);
            }
            if (Math.abs(y - transomY) <= 1.5) frameAtten = Math.min(frameAtten, 0.12);
            const pool = 0.66 + 0.38 * Math.exp(-(((u - 0.5) ** 2) * 1.6 + ((v - 0.36) ** 2) * 3.4));
            const lowerSilhouette = y > floorFadeY ? 1.0 - (1.0 - floorMin) * smoothstep(floorFadeY, bt, y) : 1.0;
            mask[m] = Math.max(mask[m], Math.round(lvl * pool * lowerSilhouette * edge * frameAtten));
          }
        }
      }

      // 6. Soft Tier-1 warm sidewalk & curb spill strictly in front of lit storefronts (fades cleanly to 0).
      if (y >= 792 && y <= 862) {
        const curbClip = smoothstep(792, 804, y);
        let spill = 0;
        // Burch bank entrance & sidewalk
        spill = Math.max(spill, 34 * Math.exp(-(((x - 504) / 76) ** 2 + ((y - 807) / 14) ** 2)));
        spill = Math.max(spill, 18 * Math.exp(-(((x - 348) / 36) ** 2 + ((y - 805) / 11) ** 2)));
        // Middle cream gallery shop sidewalk
        spill = Math.max(spill, 24 * Math.exp(-(((x - 840) / 42) ** 2 + ((y - 806) / 12) ** 2)));
        // Rose Ave right lit shopfront sidewalk
        spill = Math.max(spill, 28 * Math.exp(-(((x - 1300) / 54) ** 2 + ((y - 808) / 13) ** 2)));
        // Corner shop under white awning (gentle spill behind iron railing)
        spill = Math.max(spill, 12 * Math.exp(-(((x - 1565) / 52) ** 2 + ((y - 808) / 11) ** 2)));
        if (spill > 0.5) {
          mask[m] = Math.max(mask[m], Math.round(spill * curbClip));
        }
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

      // Porch lantern: bright bulb filament core (Tier 3) + wide smooth Tier-1 warm wash over stone wall, porch & steps!
      // Wide bounding box + natural Gaussian decay guarantees zero clipped egg-edge.
      const lamp = Math.hypot(x - 677, y - 458);
      if (lamp < 26) {
        mask[m] = Math.min(255, Math.round(248 * Math.exp(-(lamp * lamp) / 28) + 60 * Math.exp(-(lamp * lamp) / 240)));
      }
      if (x >= 470 && x <= 880 && y >= 416 && y <= 680) {
        const inFrontWinFrame = (x >= 518 && x <= 579 && y >= 438 && y <= 532) || (x >= 881 && x <= 932 && y >= 446 && y <= 532);
        if (!inFrontWinFrame) {
          const bounceD = Math.hypot((x - 677) * 0.68, (y - 498) * 0.62);
          const roofCut = smoothstep(420, 440, y);
          const bounce = 56 * Math.exp(-(bounceD * bounceD) / 5600) * roofCut;
          if (bounce > 0.5) mask[m] = Math.max(mask[m], Math.round(bounce));
        }
      }
      // Left gable window (two-by-two sash, smooth reflection attenuation — no binary lum notch).
      const gable = x >= 288 && x <= 320 && Math.abs(x - 304) > 2 && y >= 462 && y <= 526 && Math.abs(y - 494) > 2;
      if (gable) {
        const refl = clamp01((lum - 115) / 85);
        const pool = Math.exp(-(((x - 304) / 16) ** 2 + ((y - 504) / 28) ** 2));
        mask[m] = Math.max(mask[m], Math.round(80 * (1 - 0.50 * refl) * (0.72 + 0.58 * pool)));
      }
      // Each front sash is two by two (Tier-2 warm interior light). Preserve the chair, muntins and tree reflections.
      const left = x >= 522 && x <= 575 && Math.abs(x - 549) > 2 && y >= 442 && y <= 530;
      const right = x >= 885 && x <= 928 && Math.abs(x - 906) > 2 && y >= 450 && y <= 529;
      if ((left || right) && Math.abs(y - (left ? 486 : 490)) > 2 && !(left && y > 518 && x > 560)) {
        const reflection = Math.max(0, Math.min(1, (r - 60) / 106));
        const pool = Math.exp(-(((x - (left ? 536 : 918)) / 23) ** 2 + ((y - 508) / 32) ** 2));
        mask[m] = Math.round((left ? 104 : 88) * (1 - .42 * reflection) * (.72 + 0.68 * pool));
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
    // Heal any white-bulb interior hole keyed inside the solid house wall / porch lantern (above y=horizon+0.025).
    for (let y = 440; y < Math.floor((horizon + .025) * H); y++) {
      for (let x = 260; x <= 975; x++) {
        const i = (y * W + x) * 4;
        if (art[i + 3] < 255) {
          art[i] = pixels[i]; art[i + 1] = pixels[i + 1]; art[i + 2] = pixels[i + 2]; art[i + 3] = 255;
        }
      }
    }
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
