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

// Bounds of the rooftop neon B in town.png.
const burchSign = { x0: 1138, x1: 1178, y0: 140, y1: 188 };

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
 * never produce razor-sharp rectangular shading bands (bounds-safe).
 */
function smoothMaskChannels(mask, w, h, channels) {
  const src = new Uint8Array(mask);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      for (const ch of channels) {
        let sum = 0, count = 0;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = (ny * w + nx) * 4;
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
  smoothMaskChannels(mask, MW, MH, [2, 3]);
  return mask;
}

/**
 * Downtown's mask is drawn in the same perspective as the painting, so it ships as a source image
 * (assets/sunroom/windows/town-mask.png, same channel contract). Only the neon sentinel is derived here.
 */
async function loadTownMask(art) {
  const file = 'assets/sunroom/windows/town-mask.png';
  const { data: mask, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== MW || info.height !== MH) throw new Error(`${file} must be ${MW}x${MH}`);
  // Keep every ordinary normal clear of the neon threshold, then reserve B=0 for the green sign tubing.
  for (let i = 2; i < mask.length; i += 4) mask[i] = Math.max(32, Math.min(224, mask[i]));
  smoothMaskChannels(mask, MW, MH, [2, 3]);
  const { x0, x1, y0, y1 } = burchSign;
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) {
    const i = (y * W + x) * 4;
    if (art[i + 3] > 100 && art[i + 1] > art[i] + 18) mask[((y / 2) * MW + x / 2) * 4 + 2] = 0;
  }
  return mask;
}

for (const [id, center, horizon] of scenes) {
  const source = sharp('assets/sunroom/windows/' + id + '.png');
  const meta = await source.metadata();
  if (meta.width !== W || Math.abs(meta.height - H) > 1) throw new Error('Recalibrate anchors for ' + id);
  const pixels = await source.extract({ left: 0, top: 0, width: W, height: H }).ensureAlpha().raw().toBuffer();
  // town.png carries its own sky transparency; the other paintings sit on white paper.
  const art = id === 'town' ? Buffer.from(pixels) : keyWhiteBackground(pixels, W, H, {
    borderLumMin: 234, borderChromaMax: 24, softFeatherBand: 20, keyInteriorHoles: true,
    holeLumMin: 240, holeChromaMax: 20, minHoleArea: 1, stripTinyIslands: 3, floodFromBottom: false,
  });
  // Preserve sunlit slivers in water, grasses and storefronts below the skyline.
  for (let i = Math.floor((horizon + .025) * H) * W * 4 + 3; i < art.length; i += 4) art[i] = 255;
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
  const mask = id === 'town' ? await loadTownMask(art) : makeMask(id, art, petsOverlay);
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
