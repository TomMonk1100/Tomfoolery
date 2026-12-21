/**
 * Retired: the live site uses build-sky-windows.mjs, which imports helpers from here.
 * The generated v2 output is no longer committed; running this file recreates it.
 *
 * Phase 3B Production Sky Window Asset Builder (Tiled 68 px/deg 360° Town + Bridge Study)
 *
 * Generates:
 *   Town 360° (`town`, +36°..-45°, 68.27 px/deg native master):
 *     - public/images/sunroom/v2/town-tiles/town-tile-{0..5}.webp (4096×2048, 60° + 0.5° wrapped gutter each side)
 *     - public/images/sunroom/v2/town-tiles/town-mask-{0..5}.png  (2048×1024, R=emissive, G=water, B=normalX, A=porosity)
 *     - public/images/sunroom/v2/town-overview-v2.webp            (4096×1024 always-resident fallback)
 *     - public/images/sunroom/v2/town-overview-mask-v2.png        (2048×512)
 *     - public/images/sunroom/v2/town-poster-v2.webp              (1280×720 painted HTML LCP / no-JS poster <= 180 KiB)
 *     - public/images/sunroom/v2/town-manifest.json
 *   Bridge Study (`bridge-study`, 0°..180°, +28°..-28°):
 *     - public/images/sunroom/v2/bridge-albedo-v2.webp            (4096×1536)
 *     - public/images/sunroom/v2/bridge-mask-v2.png               (2048×768)
 *     - public/images/sunroom/v2/bridge-poster-v2.webp            (1280×720 <= 180 KiB)
 *     - public/images/sunroom/v2/bridge-manifest.json
 *
 * Optional: pass `--debug-out=<dir>` to emit full wrap/matte/mask check sheets.
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {
  auditAlphaComponents,
  bleedRgbIntoTransparent,
  getOpaqueBounds,
  keyWhiteBackground,
  saveMatteCheckSheet,
} from './sky-art-utils.mjs';

const RAW_DIR = 'assets/sunroom/v2/raw';
const OUT_DIR = 'public/images/sunroom/v2';
const TILE_DIR = path.join(OUT_DIR, 'town-tiles');

const debugArg = process.argv.find((a) => a.startsWith('--debug-out='));
const DEBUG_DIR = debugArg ? debugArg.split('=')[1] : null;
if (DEBUG_DIR) fs.mkdirSync(DEBUG_DIR, { recursive: true });

const INK = '#4a3829';
const TILE_COUNT = 6;
const TILE_SPAN_DEG = 60;
const TILE_GUTTER_DEG = 0.5; // 0.5° real wrapped neighbor pixels on each side (zero seam filtering!)
const TILE_W = 4096;
const TILE_H = 2048;
const TILE_MASK_W = 2048;
const TILE_MASK_H = 1024;

async function loadKeyedTrimmed(filename, opts = {}, upperHoleCutoffFrac = 0) {
  const { data, info } = await sharp(path.join(RAW_DIR, filename))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const keyed = keyWhiteBackground(data, info.width, info.height, opts);
  // Targeted upper-canopy hole clearing: removes pure white sky trapped between tree leaves
  // WITHOUT punching holes in cream clapboard, limestone walls, or brick facades below!
  if (upperHoleCutoffFrac > 0) {
    const maxY = Math.floor(info.height * upperHoleCutoffFrac);
    for (let y = 0; y < maxY; y++) {
      for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 4;
        if (keyed[i + 3] < 200) continue;
        const r = keyed[i], g = keyed[i + 1], b = keyed[i + 2];
        const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (lum >= 242 && maxC - minC <= 14) {
          keyed[i + 3] = 0;
        }
      }
    }
  }
  const bounds = getOpaqueBounds(keyed, info.width, info.height, 14, 6);
  const cropped = await sharp(keyed, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .extract(bounds)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { rgba: cropped.data, w: cropped.info.width, h: cropped.info.height };
}

async function loadKeyedFull(filename, opts = {}, cropBottomPx = 0) {
  let pipe = sharp(path.join(RAW_DIR, filename));
  const meta = await pipe.metadata();
  if (cropBottomPx > 0 && meta.height > cropBottomPx + 40) {
    pipe = pipe.extract({ left: 0, top: 0, width: meta.width, height: meta.height - cropBottomPx });
  }
  const { data, info } = await pipe.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const keyed = keyWhiteBackground(data, info.width, info.height, opts);
  return { rgba: keyed, w: info.width, h: info.height };
}

/** Alpha-over blit with optional horizontal 360° modulo wrapping. */
function blitOver(dst, dw, dh, src, sw, sh, ox, oy, wrapX = false, opacity = 1.0) {
  for (let sy = 0; sy < sh; sy++) {
    const dy = oy + sy;
    if (dy < 0 || dy >= dh) continue;
    const rowOff = sy * sw;
    const dRowOff = dy * dw;
    for (let sx = 0; sx < sw; sx++) {
      let dx = ox + sx;
      if (wrapX) {
        dx = ((dx % dw) + dw) % dw;
      } else if (dx < 0 || dx >= dw) {
        continue;
      }
      const si = (rowOff + sx) * 4;
      const sa = (src[si + 3] / 255) * opacity;
      if (sa <= 0.004) continue;
      const di = (dRowOff + dx) * 4;
      const da = dst[di + 3] / 255;
      const outA = sa + da * (1 - sa);
      const invA = 1 / Math.max(outA, 1e-4);
      const wDst = da * (1 - sa);
      dst[di] = Math.round((src[si] * sa + dst[di] * wDst) * invA);
      dst[di + 1] = Math.round((src[si + 1] * sa + dst[di + 1] * wDst) * invA);
      dst[di + 2] = Math.round((src[si + 2] * sa + dst[di + 2] * wDst) * invA);
      dst[di + 3] = Math.round(outA * 255);
    }
  }
}

/** Soft-feathered horizontal terrain blit. */
function blitTerrainBand(dst, dw, dh, src, sw, sh, ox, oy, fadeLeftPx, fadeRightPx, wrapX = false, fadeBotPx = 90) {
  for (let sy = 0; sy < sh; sy++) {
    const dy = oy + sy;
    if (dy < 0 || dy >= dh) continue;
    const fB = fadeBotPx > 0 ? Math.min(1, (sh - 1 - sy) / fadeBotPx) : 1;
    const smoothB = fB * fB * (3 - 2 * fB);
    const rowOff = sy * sw;
    const dRowOff = dy * dw;
    for (let sx = 0; sx < sw; sx++) {
      let dx = ox + sx;
      if (wrapX) dx = ((dx % dw) + dw) % dw;
      else if (dx < 0 || dx >= dw) continue;
      const si = (rowOff + sx) * 4;
      const saRaw = src[si + 3] / 255;
      if (saRaw <= 0.004) continue;

      const fL = fadeLeftPx > 0 ? Math.min(1, sx / fadeLeftPx) : 1;
      const fR = fadeRightPx > 0 ? Math.min(1, (sw - 1 - sx) / fadeRightPx) : 1;
      const t = Math.min(fL, fR);
      const smooth = t * t * (3 - 2 * t);
      const sa = saRaw * smooth * smoothB;
      if (sa <= 0.004) continue;

      const di = (dRowOff + dx) * 4;
      const da = dst[di + 3] / 255;
      const outA = sa + da * (1 - sa);
      const invA = 1 / Math.max(outA, 1e-4);
      const wDst = da * (1 - sa);
      dst[di] = Math.round((src[si] * sa + dst[di] * wDst) * invA);
      dst[di + 1] = Math.round((src[si + 1] * sa + dst[di + 1] * wDst) * invA);
      dst[di + 2] = Math.round((src[si + 2] * sa + dst[di + 2] * wDst) * invA);
      dst[di + 3] = Math.round(outA * 255);
    }
  }
}

function drawContactShadow(dst, dw, dh, cx, cy, rx, ry, alpha = 0.28, wrapX = false) {
  const x0 = Math.floor(cx - rx * 1.2);
  const x1 = Math.ceil(cx + rx * 1.2);
  const y0 = Math.max(0, Math.floor(cy - ry * 1.2));
  const y1 = Math.min(dh - 1, Math.ceil(cy + ry * 1.2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
      if (d >= 1.15) continue;
      const falloff = Math.max(0, 1 - d / 1.15);
      const sa = falloff * falloff * alpha;
      const dx = wrapX ? ((x % dw) + dw) % dw : x;
      if (dx < 0 || dx >= dw) continue;
      const di = (y * dw + dx) * 4;
      if (dst[di + 3] < 40) continue;
      dst[di] = Math.round(dst[di] * (1 - sa) + 42 * sa);
      dst[di + 1] = Math.round(dst[di + 1] * (1 - sa) + 33 * sa);
      dst[di + 2] = Math.round(dst[di + 2] * (1 - sa) + 25 * sa);
    }
  }
}

function paintMaskCircle(mask, mw, mh, cx, cy, radius, val, wrapX = false) {
  const r2 = radius * radius;
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(mh - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      const d2 = (x - cx) ** 2 + (y - cy) ** 2;
      if (d2 > r2) continue;
      const t = 1 - Math.sqrt(d2) / radius;
      const mx = wrapX ? ((x % mw) + mw) % mw : x;
      if (mx < 0 || mx >= mw) continue;
      const i = (y * mw + mx) * 4;
      mask[i] = Math.max(mask[i], Math.round(val * t * t));
    }
  }
}

function stampOpaqueMask(mask, mw, mh, buf, bw, bh, ox, oy, scaleX, scaleY, porosityByte, normalGrad = 0, wrapX = false) {
  for (let sy = 0; sy < bh; sy++) {
    const dy = oy + sy;
    const my = Math.floor(dy * scaleY);
    if (my < 0 || my >= mh) continue;
    for (let sx = 0; sx < bw; sx++) {
      if (buf[(sy * bw + sx) * 4 + 3] < 110) continue;
      const dx = ox + sx;
      let mx = Math.floor(dx * scaleX);
      if (wrapX) mx = ((mx % mw) + mw) % mw;
      if (mx < 0 || mx >= mw) continue;
      const di = (my * mw + mx) * 4;
      mask[di + 1] = 0; // solid land/object clears water mask beneath
      mask[di + 3] = porosityByte;
      if (normalGrad !== 0) {
        const t = sx / Math.max(1, bw);
        mask[di + 2] = Math.max(20, Math.min(235, Math.round(128 + (t - 0.5) * normalGrad)));
      }
    }
  }
}

function addWindowGlow(canvas, cw, ch, mask, mw, mh, box, fracX, fracY, fracW, fracH, strength = 235, wrapX = false, lumMax = 158) {
  const x0 = Math.floor(box.ox + box.w * fracX);
  const y0 = Math.max(0, Math.floor(box.oy + box.h * fracY));
  const x1 = Math.ceil(box.ox + box.w * (fracX + fracW));
  const y1 = Math.min(ch - 1, Math.ceil(box.oy + box.h * (fracY + fracH)));
  const cy = (y0 + y1) * 0.5;
  const rh = Math.max(1, (y1 - y0) * 0.5);
  const sx = mw / cw;
  const sy = mh / ch;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const cx = wrapX ? ((x % cw) + cw) % cw : x;
      if (cx < 0 || cx >= cw) continue;
      const ci = (y * cw + cx) * 4;
      const lum = 0.2126 * canvas[ci] + 0.7152 * canvas[ci + 1] + 0.0722 * canvas[ci + 2];
      if (lum > lumMax) continue;
      const glassW = Math.min(1, Math.max(0, (lumMax + 4 - lum) / 48));
      const vertGrad = 1.0 - 0.30 * Math.abs((y - cy) / rh);
      const val = Math.round(strength * glassW * vertGrad);
      const mx = Math.min(mw - 1, Math.floor(cx * sx));
      const my = Math.min(mh - 1, Math.floor(y * sy));
      const mi = (my * mw + mx) * 4;
      mask[mi] = Math.max(mask[mi], val);
    }
  }
}

// ---------------------------------------------------------------------------
// Precision Hand-Inked Architectural, Mechanical & Native Texas Botanical SVGs
// ---------------------------------------------------------------------------

async function transparentPlate(name) {
  const { data, info } = await sharp(path.join(RAW_DIR, name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { rgba: data, w: info.width, h: info.height };
}

/** Burch Hotel rooftop open horizontal iron channel rails + muted unlit glass B (live emerald glow in Phase 5!). */
function buildBurchSignSvg(targetW, targetH) {
  const s = targetW / 105;
  const cx = targetW * 0.5;
  const bot = targetH * 0.96;
  const frameBot = targetH * 0.66;
  const frameTop = targetH * 0.16;
  const letterMidY = (frameTop + frameBot) * 0.5;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">
      <line x1="${cx - 34 * s}" y1="${bot}" x2="${cx - 22 * s}" y2="${frameTop}" stroke="${INK}" stroke-width="${2.6 * s}"/>
      <line x1="${cx + 34 * s}" y1="${bot}" x2="${cx + 22 * s}" y2="${frameTop}" stroke="${INK}" stroke-width="${2.6 * s}"/>
      <line x1="${cx - 28 * s}" y1="${frameBot}" x2="${cx + 28 * s}" y2="${frameBot}" stroke="${INK}" stroke-width="${2.0 * s}"/>
      <line x1="${cx - 26 * s}" y1="${targetH * 0.49}" x2="${cx + 26 * s}" y2="${targetH * 0.49}" stroke="${INK}" stroke-width="${1.8 * s}"/>
      <line x1="${cx - 24 * s}" y1="${targetH * 0.31}" x2="${cx + 24 * s}" y2="${targetH * 0.31}" stroke="${INK}" stroke-width="${1.8 * s}"/>
      <line x1="${cx - 32 * s}" y1="${bot}" x2="${cx + 25 * s}" y2="${frameBot}" stroke="${INK}" stroke-width="${1.4 * s}" opacity="0.72"/>
      <line x1="${cx + 32 * s}" y1="${bot}" x2="${cx - 25 * s}" y2="${frameBot}" stroke="${INK}" stroke-width="${1.4 * s}" opacity="0.72"/>
      <!-- Open horizontal channel mounts (generous sky breathing room around B!) -->
      <line x1="${cx - 30 * s}" y1="${frameTop + 6 * s}" x2="${cx + 30 * s}" y2="${frameTop + 6 * s}" stroke="${INK}" stroke-width="${1.9 * s}" opacity="0.82"/>
      <line x1="${cx - 30 * s}" y1="${frameBot - 4 * s}" x2="${cx + 30 * s}" y2="${frameBot - 4 * s}" stroke="${INK}" stroke-width="${1.9 * s}" opacity="0.82"/>
      <text x="${cx}" y="${(frameBot - 10 * s).toFixed(1)}" text-anchor="middle" font-family="Space Grotesk, Helvetica Neue, Arial, sans-serif" font-weight="700" font-size="${Math.round(targetH * 0.48)}" fill="#5c7166" fill-opacity="0.92" stroke="${INK}" stroke-width="${1.35 * s}">B</text>
    </svg>`,
    letterRelY: letterMidY / targetH,
    letterHeightFrac: (frameBot - frameTop) / targetH,
  };
}

/** Hand-inked Texas honey mesquite with watercolor grain & open airy silhouette (breaks oak cloning!). */
function buildMesquiteTreeSvg(w, h, flip = false) {
  const s = w / 360;
  const g = flip ? `transform="translate(${w} 0) scale(-1 1)"` : '';
  const cx = w * 0.48;
  const by = h * 0.96;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <filter id="mqGrain" x="-6%" y="-6%" width="112%" height="112%">
        <feTurbulence type="fractalNoise" baseFrequency="${(0.05 / s).toFixed(4)}" numOctaves="3" seed="29" result="n"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.35 0 0 0 0 0.30 0 0 0 0 0.22 0 0 0 0.20 0" in="n" result="gr"/>
        <feComposite in="gr" in2="SourceAlpha" operator="in" result="cg"/>
        <feBlend in="SourceGraphic" in2="cg" mode="multiply"/>
      </filter>
    </defs>
    <g ${g} filter="url(#mqGrain)">
      <!-- Gnarled multi-trunk honey mesquite -->
      <path d="M${cx - 12 * s},${by} Q${cx - 16 * s},${by - 58 * s} ${cx - 58 * s},${by - 102 * s} Q${cx - 88 * s},${by - 124 * s} ${cx - 118 * s},${by - 134 * s}" fill="none" stroke="#5f4e3d" stroke-width="${11 * s}" stroke-linecap="round"/>
      <path d="M${cx - 12 * s},${by} Q${cx - 16 * s},${by - 58 * s} ${cx - 58 * s},${by - 102 * s} Q${cx - 88 * s},${by - 124 * s} ${cx - 118 * s},${by - 134 * s}" fill="none" stroke="${INK}" stroke-width="${2.0 * s}" stroke-linecap="round"/>
      <path d="M${cx + 4 * s},${by} Q${cx + 12 * s},${by - 62 * s} ${cx + 54 * s},${by - 112 * s} Q${cx + 92 * s},${by - 142 * s} ${cx + 128 * s},${by - 140 * s}" fill="none" stroke="#64513f" stroke-width="${9.5 * s}" stroke-linecap="round"/>
      <path d="M${cx + 4 * s},${by} Q${cx + 12 * s},${by - 62 * s} ${cx + 54 * s},${by - 112 * s} Q${cx + 92 * s},${by - 142 * s} ${cx + 128 * s},${by - 140 * s}" fill="none" stroke="${INK}" stroke-width="${1.8 * s}" stroke-linecap="round"/>
      <path d="M${cx - 4 * s},${by - 32 * s} Q${cx - 2 * s},${by - 95 * s} ${cx - 10 * s},${by - 152 * s}" fill="none" stroke="#6a5743" stroke-width="${7.5 * s}" stroke-linecap="round"/>
      <g stroke="${INK}" stroke-width="${1.2 * s}" stroke-opacity="0.58" stroke-linejoin="round">
        <path d="M${cx - 158 * s},${by - 134 * s} Q${cx - 146 * s},${by - 162 * s} ${cx - 114 * s},${by - 156 * s} Q${cx - 94 * s},${by - 170 * s} ${cx - 66 * s},${by - 154 * s} Q${cx - 60 * s},${by - 132 * s} ${cx - 92 * s},${by - 126 * s} Q${cx - 126 * s},${by - 120 * s} ${cx - 158 * s},${by - 134 * s} Z" fill="#8b9468"/>
        <path d="M${cx - 92 * s},${by - 156 * s} Q${cx - 72 * s},${by - 186 * s} ${cx - 32 * s},${by - 178 * s} Q${cx - 8 * s},${by - 196 * s} ${cx + 28 * s},${by - 182 * s} Q${cx + 58 * s},${by - 188 * s} ${cx + 76 * s},${by - 164 * s} Q${cx + 62 * s},${by - 146 * s} ${cx + 22 * s},${by - 148 * s} Q${cx - 24 * s},${by - 136 * s} ${cx - 64 * s},${by - 144 * s} Z" fill="#929c6e"/>
        <path d="M${cx + 38 * s},${by - 150 * s} Q${cx + 62 * s},${by - 176 * s} ${cx + 104 * s},${by - 168 * s} Q${cx + 136 * s},${by - 164 * s} ${cx + 154 * s},${by - 144 * s} Q${cx + 132 * s},${by - 126 * s} ${cx + 88 * s},${by - 130 * s} Q${cx + 54 * s},${by - 126 * s} ${cx + 38 * s},${by - 150 * s} Z" fill="#848f63"/>
        <path d="M${cx - 56 * s},${by - 134 * s} Q${cx - 32 * s},${by - 152 * s} ${cx + 4 * s},${by - 142 * s} Q${cx + 34 * s},${by - 152 * s} ${cx + 58 * s},${by - 132 * s} Q${cx + 34 * s},${by - 120 * s} ${cx - 4 * s},${by - 122 * s} Q${cx - 38 * s},${by - 118 * s} ${cx - 56 * s},${by - 134 * s} Z" fill="#778156" fill-opacity="0.72"/>
        <!-- Fine hand-inked dappled leaf hatch clusters -->
        <path d="M${cx - 120 * s},${by - 146 * s} c12,-8 22,4 34,-4 M${cx - 68 * s},${by - 168 * s} c14,-9 28,6 42,-5 M${cx + 2 * s},${by - 172 * s} c14,-8 26,6 40,-4 M${cx + 76 * s},${by - 152 * s} c14,-8 26,5 38,-4 M${cx - 28 * s},${by - 142 * s} c10,-6 22,4 34,-4 M${cx + 48 * s},${by - 140 * s} c10,-6 20,4 30,-3" fill="none" stroke="${INK}" stroke-width="${1.4 * s}" stroke-opacity="0.52" stroke-linecap="round"/>
      </g>
    </g>
  </svg>`;
}

/** Hand-inked taller Texas pecan / creek cottonwood silhouette (distinct crown & darker bark). */
function buildPecanClusterSvg(w, h) {
  const s = w / 360;
  const cx = w * 0.50;
  const by = h * 0.96;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <filter id="pcGrain" x="-6%" y="-6%" width="112%" height="112%">
        <feTurbulence type="fractalNoise" baseFrequency="${(0.048 / s).toFixed(4)}" numOctaves="3" seed="47" result="n"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.34 0 0 0 0 0.28 0 0 0 0 0.20 0 0 0 0.22 0" in="n" result="gr"/>
        <feComposite in="gr" in2="SourceAlpha" operator="in" result="cg"/>
        <feBlend in="SourceGraphic" in2="cg" mode="multiply"/>
      </filter>
    </defs>
    <g filter="url(#pcGrain)">
      <path d="M${cx - 12 * s},${by} Q${cx - 9 * s},${by - 78 * s} ${cx - 4 * s},${by - 134 * s} Q${cx + 4 * s},${by - 78 * s} ${cx + 12 * s},${by} Z" fill="#635040" stroke="${INK}" stroke-width="${2.0 * s}"/>
      <path d="M${cx - 3 * s},${by - 92 * s} L${cx - 58 * s},${by - 148 * s} M${cx + 2 * s},${by - 98 * s} L${cx + 62 * s},${by - 152 * s}" fill="none" stroke="${INK}" stroke-width="${3.6 * s}" stroke-linecap="round"/>
      <g stroke="${INK}" stroke-width="${1.35 * s}" stroke-opacity="0.60" stroke-linejoin="round">
        <path d="M${cx - 126 * s},${by - 156 * s} Q${cx - 128 * s},${by - 204 * s} ${cx - 88 * s},${by - 216 * s} Q${cx - 72 * s},${by - 252 * s} ${cx - 26 * s},${by - 256 * s} Q${cx + 8 * s},${by - 278 * s} ${cx + 50 * s},${by - 250 * s} Q${cx + 94 * s},${by - 246 * s} ${cx + 106 * s},${by - 206 * s} Q${cx + 132 * s},${by - 182 * s} ${cx + 114 * s},${by - 142 * s} Q${cx + 80 * s},${by - 126 * s} ${cx + 38 * s},${by - 136 * s} Q${cx + 4 * s},${by - 122 * s} ${cx - 38 * s},${by - 138 * s} Q${cx - 94 * s},${by - 126 * s} ${cx - 126 * s},${by - 156 * s} Z" fill="#818d5d"/>
        <path d="M${cx - 82 * s},${by - 196 * s} Q${cx - 64 * s},${by - 242 * s} ${cx - 16 * s},${by - 246 * s} Q${cx + 22 * s},${by - 264 * s} ${cx + 56 * s},${by - 232 * s} Q${cx + 82 * s},${by - 204 * s} ${cx + 42 * s},${by - 190 * s} Q${cx + 2 * s},${by - 180 * s} ${cx - 38 * s},${by - 188 * s} Z" fill="#929d6d" stroke-opacity="0.32"/>
        <path d="M${cx - 98 * s},${by - 152 * s} Q${cx - 58 * s},${by - 170 * s} ${cx - 18 * s},${by - 150 * s} Q${cx + 24 * s},${by - 166 * s} ${cx + 76 * s},${by - 146 * s} Q${cx + 48 * s},${by - 132 * s} ${cx - 4 * s},${by - 130 * s} Q${cx - 58 * s},${by - 134 * s} ${cx - 98 * s},${by - 152 * s} Z" fill="#6b764e" fill-opacity="0.58" stroke="none"/>
        <!-- Fine hand-inked pecan crown shading -->
        <path d="M${cx - 84 * s},${by - 196 * s} c16,-12 30,8 46,-6 M${cx - 30 * s},${by - 224 * s} c18,-10 32,8 50,-8 M${cx + 22 * s},${by - 198 * s} c16,-10 30,6 44,-6 M${cx - 58 * s},${by - 160 * s} c14,-8 28,6 40,-4 M${cx + 12 * s},${by - 158 * s} c14,-8 26,6 38,-4" fill="none" stroke="${INK}" stroke-width="${1.5 * s}" stroke-opacity="0.50" stroke-linecap="round"/>
      </g>
    </g>
  </svg>`;
}

function buildStreetlampSvg(w, h) {
  const s = h / 152;
  const cx = w * 0.5;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect x="${cx - 5.2 * s}" y="${h * 0.78}" width="${10.4 * s}" height="${h * 0.20}" rx="${1.5 * s}" fill="#453d34" stroke="${INK}" stroke-width="${1.2 * s}"/>
      <rect x="${cx - 2.1 * s}" y="${h * 0.22}" width="${4.2 * s}" height="${h * 0.58}" fill="#4a4239" stroke="${INK}" stroke-width="${1.0 * s}"/>
      <ellipse cx="${cx}" cy="${h * 0.17}" rx="${7.5 * s}" ry="${9.5 * s}" fill="#f0e5c8" stroke="${INK}" stroke-width="${1.35 * s}"/>
      <path d="M${cx - 8.5 * s},${h * 0.125} L${cx},${h * 0.055} L${cx + 8.5 * s},${h * 0.125} Z" fill="#413931" stroke="${INK}" stroke-width="${1.25 * s}"/>
    </svg>`,
    globeRel: { x: 0.5, y: 0.17 },
  };
}

function buildOilLanternPostSvg(w, h) {
  const s = h / 148;
  const cx = w * 0.5;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect x="${cx - 5 * s}" y="${h * 0.24}" width="${10 * s}" height="${h * 0.74}" rx="${1.5 * s}" fill="#7c6248" stroke="${INK}" stroke-width="${1.8 * s}"/>
      <line x1="${cx}" y1="${h * 0.26}" x2="${cx + 18 * s}" y2="${h * 0.20}" stroke="${INK}" stroke-width="${2.5 * s}"/>
      <rect x="${cx + 10 * s}" y="${h * 0.22}" width="${16 * s}" height="${22 * s}" rx="${3 * s}" fill="#e9dfc3" stroke="${INK}" stroke-width="${1.8 * s}"/>
      <line x1="${cx + 10 * s}" y1="${h * 0.22}" x2="${cx + 26 * s}" y2="${h * 0.22}" stroke="${INK}" stroke-width="${2.8 * s}"/>
    </svg>`,
    lampRel: { x: (cx + 18 * s) / w, y: (h * 0.33) / h },
  };
}

function buildRoadSignSvg(w, h) {
  const s = w / 148;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <filter id="sgnGrain" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="${(0.055 / s).toFixed(4)}" numOctaves="3" seed="23" result="n"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.44 0 0 0 0 0.36 0 0 0 0 0.26 0 0 0 0.20 0" in="n" result="g"/>
        <feComposite in="g" in2="SourceAlpha" operator="in" result="cg"/>
        <feBlend in="SourceGraphic" in2="cg" mode="multiply"/>
      </filter>
    </defs>
    <g filter="url(#sgnGrain)">
      <rect x="${w * 0.18}" y="${h * 0.20}" width="${10 * s}" height="${h * 0.78}" rx="${1.5 * s}" fill="#7c6248" stroke="${INK}" stroke-width="${1.7 * s}"/>
      <polygon points="${w * 0.05},${h * 0.21} ${w * 0.88},${h * 0.21} ${w * 0.98},${h * 0.335} ${w * 0.88},${h * 0.46} ${w * 0.05},${h * 0.46}" fill="#e6dac3" stroke="${INK}" stroke-width="${1.75 * s}"/>
      <text x="${w * 0.46}" y="${h * 0.345}" text-anchor="middle" dominant-baseline="middle" font-family="Space Grotesk, Helvetica Neue, Arial, sans-serif" font-weight="700" font-size="${(11.2 * s).toFixed(1)}" letter-spacing="${(0.4 * s).toFixed(2)}" fill="#3d3023">HUBBARD CREEK</text>
      <rect x="${w * 0.12}" y="${h * 0.49}" width="${w * 0.62}" height="${h * 0.16}" rx="${2 * s}" fill="#d5c6aa" stroke="${INK}" stroke-width="${1.6 * s}"/>
      <text x="${w * 0.43}" y="${h * 0.575}" text-anchor="middle" dominant-baseline="middle" font-family="JetBrains Mono, Menlo, monospace" font-weight="600" font-size="${(10.0 * s).toFixed(1)}" fill="#3b2f22">US-180 W · 6 MI</text>
    </g>
  </svg>`;
}

/** Cohesive watercolor-textured Walker Street sidewalk, curb & worn brick/asphalt main road (with joints & shoulder tufts!). */
function buildWalkerStreetApronSvg(w, h, pxPerDegX, altToY) {
  const curTop = altToY(-4.35);
  const curBot = altToY(-5.15);
  const rdBot = altToY(-7.45);
  const shBot = altToY(-8.75);
  const fadeL = Math.round(7.5 * pxPerDegX);
  const fadeR = Math.round(8.5 * pxPerDegX);

  // Subtle architectural sidewalk expansion joints + gentle foreground grass-shoulder speckles
  const joints = [];
  for (let x = fadeL * 0.6; x < w - fadeR * 0.6; x += Math.round(1.65 * pxPerDegX)) {
    joints.push(`<line x1="${x}" y1="${curTop + 1}" x2="${x - 3}" y2="${curBot}" stroke="${INK}" stroke-width="0.9" stroke-opacity="0.22"/>`);
  }
  const crosswalk = [];
  const cwX = Math.round((267.4 - 181.5) * pxPerDegX);
  if (cwX > 0 && cwX < w) {
    for (let i = 0; i < 5; i++) {
      const y = curBot + 6 + i * 10;
      if (y < rdBot - 4) {
        crosswalk.push(`<rect x="${cwX - 24}" y="${y}" width="48" height="4.5" rx="1" fill="#e6dcc5" opacity="0.34"/>`);
      }
    }
  }
  const tufts = [];
  const grit = [];
  let s = 4471;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let x = fadeL * 0.4; x < w - fadeR * 0.4; x += Math.round(1.1 * pxPerDegX + r() * 1.4 * pxPerDegX)) {
    const ty = rdBot - 4 + r() * 14;
    const hT = 7 + r() * 11;
    tufts.push(`<path d="M${x},${ty + hT} Q${x - 4},${ty + hT * 0.4} ${x - 7},${ty} M${x},${ty + hT} Q${x + 1},${ty + hT * 0.35} ${x + 3},${ty - 2} M${x},${ty + hT} Q${x + 5},${ty + hT * 0.4} ${x + 8},${ty + 2}" fill="none" stroke="#6f6a4d" stroke-width="1.35" stroke-opacity="0.48" stroke-linecap="round"/>`);
  }
  // Subtle hand-inked weathered asphalt gravel speckles & fine hairline tar cracks
  for (let i = 0; i < 420; i++) {
    const gx = Math.round(fadeL * 0.25 + r() * (w - fadeL * 0.5));
    const gy = Math.round(curBot + 4 + r() * (rdBot - curBot - 4));
    const gw = 1.4 + r() * 4.2;
    const dark = r() > 0.42;
    grit.push(`<ellipse cx="${gx}" cy="${gy}" rx="${gw.toFixed(1)}" ry="0.9" fill="${dark ? '#695d4c' : '#e6dac1'}" opacity="${(0.14 + r() * 0.14).toFixed(2)}"/>`);
  }
  for (let x = fadeL * 0.5; x < w - fadeR * 0.5; x += Math.round(3.8 * pxPerDegX + r() * 4.5 * pxPerDegX)) {
    const cy = curBot + 10 + r() * (rdBot - curBot - 22);
    const dx1 = 12 + r() * 20, dy1 = (r() - 0.5) * 14;
    const dx2 = 28 + r() * 34, dy2 = (r() - 0.5) * 18;
    grit.push(`<path d="M${x},${cy} q${(dx1 * 0.5).toFixed(0)},${dy1.toFixed(0)} ${dx1.toFixed(0)},${(dy1 * 0.4).toFixed(0)} t${dx2.toFixed(0)},${dy2.toFixed(0)}" fill="none" stroke="#5d5041" stroke-width="0.9" stroke-opacity="0.22" stroke-linecap="round"/>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <linearGradient id="wsFade" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#fff" stop-opacity="0"/>
        <stop offset="${((fadeL / w) * 100).toFixed(1)}%" stop-color="#fff" stop-opacity="1"/>
        <stop offset="${(((w - fadeR) / w) * 100).toFixed(1)}%" stop-color="#fff" stop-opacity="1"/>
        <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <mask id="wsMask"><rect x="0" y="0" width="${w}" height="${h}" fill="url(#wsFade)"/></mask>
      <linearGradient id="sidewalkGrad" x1="0" y1="${curTop}" x2="0" y2="${curBot}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#d8ccb5"/>
        <stop offset="72%" stop-color="#e0d6c2"/>
        <stop offset="100%" stop-color="#c0b49d"/>
      </linearGradient>
      <linearGradient id="roadGrad" x1="0" y1="${curBot}" x2="0" y2="${shBot}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#9e9382"/>
        <stop offset="22%" stop-color="#b2a693"/>
        <stop offset="56%" stop-color="#c0b39b"/>
        <stop offset="82%" stop-color="#cdbca0" stop-opacity="0.78"/>
        <stop offset="100%" stop-color="#d3c1a2" stop-opacity="0"/>
      </linearGradient>
      <filter id="wsGrain" x="0%" y="0%" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.018 0.095" numOctaves="4" seed="41" result="n"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.42 0 0 0 0 0.34 0 0 0 0 0.24 0 0 0 0.32 0" in="n" result="g"/>
        <feComposite in="g" in2="SourceAlpha" operator="in" result="cg"/>
        <feBlend in="SourceGraphic" in2="cg" mode="multiply"/>
      </filter>
    </defs>
    <g mask="url(#wsMask)" filter="url(#wsGrain)">
      <rect x="0" y="${curBot}" width="${w}" height="${shBot - curBot}" fill="url(#roadGrad)"/>
      <rect x="0" y="${curTop}" width="${w}" height="${curBot - curTop}" fill="url(#sidewalkGrad)"/>
      <line x1="0" y1="${curTop + 1}" x2="${w}" y2="${curTop + 1}" stroke="${INK}" stroke-width="1.2" stroke-opacity="0.30"/>
      ${joints.join('')}
      <line x1="0" y1="${curBot}" x2="${w}" y2="${curBot}" stroke="${INK}" stroke-width="1.7" stroke-opacity="0.50"/>
      <line x1="0" y1="${(curBot + rdBot) * 0.5}" x2="${w}" y2="${(curBot + rdBot) * 0.5}" stroke="#edd29a" stroke-width="3" stroke-opacity="0.8" stroke-dasharray="74 101"/>
      <line x1="0" y1="${rdBot}" x2="${w}" y2="${rdBot}" stroke="#877b69" stroke-width="1.1" stroke-opacity="0.22"/>
      ${crosswalk.join('')}
      ${grit.join('')}
      ${tufts.join('')}
    </g>
  </svg>`;
}

/**
 * Extract owner's original Scout & Theo likeness using a razor-clean solid polygon matte
 * (100% opaque hind legs & paws, ZERO chartreuse belly grass, harmonized ink warmth).
 */
async function loadOwnerScoutTheoCutout(includeSlab = true) {
  // Lossless 550×320 crop of the retired 360° panorama; the polygons below use its pixel coordinates.
  const { data, info } = await sharp('assets/sunroom/scout-theo.png')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;

  const scoutPoly = [
    [214,44],[234,33],[252,36],[268,38],[284,36],[301,52],[299,66],[290,68],[293,76],
    [314,96],[352,102],[404,96],[434,94],[456,108],[472,132],[488,160],[507,168],[535,172],[525,180],[503,182],[484,175],[468,158],
    [461,142],[462,185],[474,211],[474,256],[455,264],[452,256],[461,243],
    [451,222],[435,196],[422,175],[415,196],[420,223],[416,238],[402,244],[401,234],
    [407,223],[403,198],[391,164],[399,153],[374,169],[348,186],[324,193],[324,242],
    [321,262],[311,274],[298,273],[299,259],[307,246],[304,205],[294,204],[292,248],
    [291,263],[281,262],[277,252],[280,224],[272,190],[256,158],[245,128],[238,103],
    [219,102],[205,94],[206,70],[220,59],[211,48],
  ];
  const theoPoly = [
    [106,204],[113,182],[129,174],[156,174],[176,176],[176,153],[191,164],[203,163],
    [217,154],[218,176],[215,194],[219,211],[214,223],[198,228],[177,225],[168,233],
    [144,236],[121,231],[106,219],
  ];
  const slabPoly = [
    [36,218],[55,194],[94,185],[146,188],[204,196],[244,212],[272,232],[286,262],
    [270,278],[214,288],[144,296],[92,299],[55,274],[35,244],
  ];
  const toPts = (arr) => arr.map((p) => p.join(',')).join(' ');
  const maskSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <defs>
        <filter id="s" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="0.9"/></filter>
        <filter id="slab" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="4.5"/></filter>
      </defs>
      ${includeSlab ? `<polygon points="${toPts(slabPoly)}" fill="rgba(255,255,255,0.88)" filter="url(#slab)"/>` : ''}
      <polygon points="${toPts(scoutPoly)}" fill="#fff" filter="url(#s)"/>
      <polygon points="${toPts(theoPoly)}" fill="#fff" filter="url(#s)"/>
    </svg>`
  );
  const mRaw = await sharp(maskSvg).ensureAlpha().raw().toBuffer();

  for (let i = 0; i < w * h; i++) {
    const off = i * 4;
    const r = data[off], g = data[off + 1], b = data[off + 2];
    const ma = mRaw[off + 3];
    // Shave bright yellow-green fringe pixels strictly inside outer silhouette border (ZERO halo!)
    const isOuterFringe = ma > 0 && ma < 252 && g - b > 38 && r > 140;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    data[off] = Math.min(255, Math.round(lum + (r - lum) * 0.87));
    data[off + 1] = Math.min(255, Math.round(lum + (g - lum) * 0.85));
    data[off + 2] = Math.min(255, Math.round(lum + (b - lum) * 0.88));
    data[off + 3] = isOuterFringe ? 0 : ma;
  }
  return { rgba: data, w, h };
}

function purgeTinyDust(canvas, w, h, minArea = 6) {
  const visited = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const comp = [];
  for (let i = 0; i < w * h; i++) {
    if (visited[i] || canvas[i * 4 + 3] < 128) continue;
    let sp = 0;
    stack[sp++] = i;
    visited[i] = 1;
    comp.length = 0;
    while (sp > 0) {
      const cur = stack[--sp];
      comp.push(cur);
      const cx = cur % w, cy = (cur - cx) / w;
      if (cx > 0 && !visited[cur - 1] && canvas[(cur - 1) * 4 + 3] >= 128) { visited[cur - 1] = 1; stack[sp++] = cur - 1; }
      if (cx + 1 < w && !visited[cur + 1] && canvas[(cur + 1) * 4 + 3] >= 128) { visited[cur + 1] = 1; stack[sp++] = cur + 1; }
      if (cy > 0 && !visited[cur - w] && canvas[(cur - w) * 4 + 3] >= 128) { visited[cur - w] = 1; stack[sp++] = cur - w; }
      if (cy + 1 < h && !visited[cur + w] && canvas[(cur + w) * 4 + 3] >= 128) { visited[cur + w] = 1; stack[sp++] = cur + w; }
    }
    if (comp.length <= minArea) {
      for (const p of comp) canvas[p * 4 + 3] = 0;
    }
  }
}

function extractWrappedCrop(src, sw, sh, x0, y0, cw, ch) {
  const dst = new Uint8Array(cw * ch * 4);
  for (let sy = 0; sy < ch; sy++) {
    const my = Math.min(sh - 1, Math.max(0, y0 + sy));
    const sRow = my * sw;
    const dRow = sy * cw;
    for (let sx = 0; sx < cw; sx++) {
      const mx = ((x0 + sx) % sw + sw) % sw;
      const si = (sRow + mx) * 4;
      const di = (dRow + sx) * 4;
      dst[di] = src[si];
      dst[di + 1] = src[si + 1];
      dst[di + 2] = src[si + 2];
      dst[di + 3] = src[si + 3];
    }
  }
  return dst;
}

/** Generate a cohesive pre-lit HTML LCP / no-JS poster WebP directly from a master panorama. */
async function buildPosterWebp(masterRgba, mw, mh, centerFracX, cropFracW, outPath, skyTopRgb, skyBotRgb, quality = 82) {
  const cw = Math.round(mw * cropFracW);
  const ch = Math.round((cw * 9) / 16);
  const cx = Math.round(mw * centerFracX);
  const x0 = Math.floor(cx - cw * 0.5);
  const y0 = Math.max(0, Math.round(mh * 0.08));

  const pw = 1280, ph = 720;
  const out = new Uint8Array(pw * ph * 4);
  for (let y = 0; y < ph; y++) {
    const t = Math.pow(y / ph, 0.85);
    const r = Math.round(skyTopRgb[0] + (skyBotRgb[0] - skyTopRgb[0]) * t);
    const g = Math.round(skyTopRgb[1] + (skyBotRgb[1] - skyTopRgb[1]) * t);
    const b = Math.round(skyTopRgb[2] + (skyBotRgb[2] - skyTopRgb[2]) * t);
    for (let x = 0; x < pw; x++) {
      const i = (y * pw + x) * 4;
      out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = 255;
    }
  }

  const crop = extractWrappedCrop(masterRgba, mw, mh, x0, y0, cw, ch);
  const scaled = await sharp(crop, { raw: { width: cw, height: ch, channels: 4 } })
    .resize(pw, ph, { fit: 'fill' })
    .raw()
    .toBuffer();
  blitOver(out, pw, ph, scaled, pw, ph, 0, 0, false);

  await sharp(out, { raw: { width: pw, height: ph, channels: 4 } })
    .webp({ quality, effort: 5 })
    .toFile(outPath);
  return fs.statSync(outPath).size;
}

// ---------------------------------------------------------------------------
// WORLD A: TILED 68.27 PX/DEG 360° BRECKENRIDGE TOWN MASTER (24576×2048 -> 6 × 4096×2048)
// ---------------------------------------------------------------------------

async function buildTown360() {
  console.log('\n=== Building World A: Tiled 6×4096×2048 Breckenridge Town Master (68.27 px/deg) ===');
  const W = 24576, H = 2048;
  const MW = 12288, MH = 1024;
  const TOP_ALT = 36, BOT_ALT = -45;
  const pxPerDegX = W / 360; // 68.27 px/deg!
  const pxPerDegY = H / (TOP_ALT - BOT_ALT); // 25.28 px/deg
  const azToX = (az) => (((az % 360) + 360) % 360) * pxPerDegX;
  const altToY = (alt) => (TOP_ALT - alt) * pxPerDegY;
  const yToAlt = (yPx) => TOP_ALT - yPx / pxPerDegY;

  const canvas = new Uint8Array(W * H * 4);
  const mask = new Uint8Array(MW * MH * 4);
  for (let i = 0; i < MW * MH * 4; i += 4) {
    mask[i] = 0; mask[i + 1] = 0; mask[i + 2] = 128; mask[i + 3] = 155;
  }

  // Load museum-grade raw plates
  const courthouseRaw = await loadKeyedTrimmed('west-courthouse.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 32 });
  const shopsRaw = await loadKeyedTrimmed('west-walker-shops.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 32 });
  const burchLeftRaw = await loadKeyedTrimmed('burch-left-shops.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 32 });
  const walkerRightRaw = await loadKeyedTrimmed('walker-right-block.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 32 });
  const transitionRaw = await loadKeyedTrimmed('street-transition-block.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 26 }, 0.56);
  const cottagesRaw = await loadKeyedTrimmed('south-edge-cottages.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 26 }, 0.54);
  const oakRaw = await loadKeyedTrimmed('west-live-oak-a.png', { borderLumMin: 236, borderChromaMax: 26, softFeatherBand: 24, keyInteriorHoles: true, holeLumMin: 244, holeChromaMax: 14, minHoleArea: 3, stripTinyIslands: 18 });
  const barnRaw = await loadKeyedTrimmed('north-red-barn.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 32 });
  const burchRaw = await loadKeyedTrimmed('ssw-burch-hotel.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 32 });
  const longhornRaw = await loadKeyedTrimmed('north-longhorns.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 24 });
  const scoutTheoRaw = await loadOwnerScoutTheoCutout();

  const prairie = await loadKeyedFull('prairie.png', terrainKey, 12);
  const east = await loadKeyedFull('oak-hills.png', { ...terrainKey, keyInteriorHoles: true });

  // Register the painted horizon independently of horizontal coverage.
  async function ground(plate, start, span, heightDeg, flip = false, margin = 0.035) {
    const width = Math.round(span * pxPerDegX);
    const height = Math.round(heightDeg * pxPerDegY);
    const inset = Math.floor(plate.w * margin);
    const pixels = await sharp(plate.rgba, { raw: { width: plate.w, height: plate.h, channels: 4 } })
      .extract({ left: inset, top: 0, width: plate.w - 2 * inset, height: plate.h })
      .resize(width, height, { fit: 'fill' }).flop(flip).raw().toBuffer();
    const fade = Math.round((plate === east ? 18 : 8) * pxPerDegX);
    // Keep the oak silhouette opaque above the ridge. A broad crossfade
    // through the upper branches would make the sky visible through the trunk.
    if (plate === east) {
      for (let y = 0; y < height; y++) {
        const depth = Math.max(0, Math.min(1, (y / height - 0.31) / 0.25));
        const right = Math.round(pxPerDegX * (1.5 + depth * 11));
        for (let i = 0; i < right; i++) {
          const t = i / right;
          pixels[((y + 1) * width - 1 - i) * 4 + 3] *= t * t * (3 - 2 * t);
        }
      }
    }
    blitTerrainBand(canvas, W, H, pixels, width, height, Math.round(azToX(start)), H - height, fade, plate === east ? 0 : fade, true, 0);
  }

/** Build 2 distinct hand-painted watercolor tree/scrub plates straight from real painted foliage (ZERO flat SVG blobs!). */
async function buildPaintedTreeVariants(oakRaw) {
  // 1. Tall rounded Texas pecan/cottonwood: narrow upright crown built by layering two offset painted oak canopy boughs
  const pw = 420, ph = 390;
  const pCanvas = new Uint8Array(pw * ph * 4);
  const trunk = await sharp(oakRaw.rgba, { raw: { width: oakRaw.w, height: oakRaw.h, channels: 4 } })
    .extract({ left: Math.round(oakRaw.w * 0.36), top: Math.round(oakRaw.h * 0.56), width: Math.round(oakRaw.w * 0.28), height: Math.round(oakRaw.h * 0.44) })
    .resize(130, 175, { fit: 'fill' })
    .modulate({ brightness: 0.90, saturation: 0.85 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  blitOver(pCanvas, pw, ph, trunk.data, 130, 175, Math.round((pw - 130) * 0.5), ph - 175, false);

  const upperCrown = await sharp(oakRaw.rgba, { raw: { width: oakRaw.w, height: oakRaw.h, channels: 4 } })
    .extract({ left: Math.round(oakRaw.w * 0.14), top: 0, width: Math.round(oakRaw.w * 0.72), height: Math.round(oakRaw.h * 0.58) })
    .resize(300, 220, { fit: 'fill' })
    .modulate({ brightness: 0.93, saturation: 0.88, hue: -8 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const midCrown = await sharp(oakRaw.rgba, { raw: { width: oakRaw.w, height: oakRaw.h, channels: 4 } })
    .extract({ left: Math.round(oakRaw.w * 0.04), top: Math.round(oakRaw.h * 0.12), width: Math.round(oakRaw.w * 0.90), height: Math.round(oakRaw.h * 0.54) })
    .resize(360, 190, { fit: 'fill' })
    .flop()
    .modulate({ brightness: 0.96, saturation: 0.82 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  blitOver(pCanvas, pw, ph, midCrown.data, 360, 190, 30, 108, false);
  blitOver(pCanvas, pw, ph, upperCrown.data, 300, 220, 62, 18, false);

  // 2. Low spreading Texas oak mott / prairie shrub cluster: TWO WHOLE un-cropped painted canopies tucked low into grass (ZERO straight crop cuts!)
  const sw = 520, sh = 240;
  const sCanvas = new Uint8Array(sw * sh * 4);
  const fullSmallA = await sharp(oakRaw.rgba, { raw: { width: oakRaw.w, height: oakRaw.h, channels: 4 } })
    .resize(300, 210, { fit: 'fill' })
    .modulate({ brightness: 0.91, saturation: 0.78, hue: 9 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const fullSmallB = await sharp(oakRaw.rgba, { raw: { width: oakRaw.w, height: oakRaw.h, channels: 4 } })
    .resize(250, 175, { fit: 'fill' })
    .flop()
    .modulate({ brightness: 0.96, saturation: 0.72, hue: -6 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  blitOver(sCanvas, sw, sh, fullSmallB.data, 250, 175, 255, 65, false);
  blitOver(sCanvas, sw, sh, fullSmallA.data, 300, 210, 12, 30, false);

  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      if (sCanvas[i + 3] > 0 && y > sh - 8) {
        sCanvas[i + 3] = Math.round(sCanvas[i + 3] * (sh - 1 - y) / 7);
      }
    }
  }
  return {
    pecan: { rgba: pCanvas, w: pw, h: ph },
    scrub: { rgba: sCanvas, w: sw, h: sh },
  };
}

  // Compress the distant hills into the few degrees above the pasture.
  // Otherwise the barn and herd appear to sit on a distant ridge. Crop the
  // left border trees that would protrude above the lake and eastern oak.
  async function pasture(name, start, span, horizon, meadow) {
    const plate = await loadKeyedFull(name, terrainKey);
    const inset = Math.round(plate.w * 0.245);
    const width = plate.w - inset;
    const split = Math.round(plate.h * meadow);
    const strip = (top, height, degrees) => sharp(plate.rgba, {
      raw: { width: plate.w, height: plate.h, channels: 4 },
    }).extract({ left: inset, top, width, height })
      .resize(width, Math.round(degrees * pxPerDegY), { fit: 'fill' }).raw().toBuffer();
    const ridgeHeight = 4 * meadow / (meadow - horizon);
    const ridge = await strip(0, split, ridgeHeight);
    const field = await strip(split, plate.h - split, 41);
    const rgba = Buffer.concat([ridge, field]);
    await ground({ rgba, w: width, h: rgba.length / (4 * width) }, start, span, 41 + ridgeHeight, false, 0);
  }
  await pasture('range.png', 321, 125, 0.39, 0.61);
  await pasture('grassland.png', 115, 111, 0.45, 0.58);
  await ground(prairie, 204, 140, 83, false, 0.156);
  await ground(east, 33, 114, 67, false, 0);

  // Start the near shoulder below the painted shrub line. Keep the
  // original foreground scale at the shore and in the southern meadow.
  const shoulder = Math.round(altToY(-5));
  const grass = Math.round(altToY(-17));
  for (let y = shoulder; y < H - 1; y++) {
    const source = grass + (y - shoulder) * (H - 1 - grass) / (H - 1 - shoulder);
    const f = source % 1;
    for (let x = Math.round(azToX(186)); x < azToX(296); x++) {
      const az = x / pxPerDegX;
      const t = Math.min(1, (az - 186) / 13, (296 - az) / 12, (y - shoulder) / pxPerDegY);
      const blend = t * t * (3 - 2 * t);
      const dst = (y * W + x) * 4, src = (Math.floor(source) * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const value = canvas[src + c] * (1 - f) + canvas[src + W * 4 + c] * f;
        canvas[dst + c] += (value - canvas[dst + c]) * blend;
      }
    }
  }

  // The lake sits beyond a wooded ridge, well behind the nearer ranch.
  const bay = await loadKeyedFull('hubbard.png', terrainKey);
  const bayW = Math.round(62 * pxPerDegX), bayH = Math.round(25 * pxPerDegY);
  const bayPixels = await sharp(bay.rgba, { raw: { width: bay.w, height: bay.h, channels: 4 } })
    .resize(bayW, bayH, { fit: 'fill' }).raw().toBuffer();
  blitTerrainBand(canvas, W, H, bayPixels, bayW, bayH, Math.round(azToX(285)), Math.round(altToY(9.5)), 535, 575, false, 110);

  // Hubbard Creek Reservoir calm slate-teal water mask across 292°..346° down to -22°
  for (let my = Math.floor(altToY(1.0) * 0.5); my < Math.floor(altToY(-22.0) * 0.5); my++) {
    for (let mx = Math.floor(azToX(288) * 0.5); mx < Math.floor(azToX(346) * 0.5); mx++) {
      const ci = (my * 2 * W + mx * 2) * 4;
      const r = canvas[ci], g = canvas[ci + 1], b = canvas[ci + 2], a = canvas[ci + 3];
      if (a < 200) continue;
      const cool = b - r;
      if (cool >= 4 && b >= g - 14 && b > 105 && g > 100 && r < 215) {
        const mi = (my * MW + mx) * 4;
        mask[mi + 1] = Math.round(Math.min(1, (cool - 3) / 14) * 255);
        mask[mi + 3] = 20;
      }
    }
  }
  const wc = new Uint8Array(MW * MH);
  for (let i = 0; i < MW * MH; i++) wc[i] = mask[i * 4 + 1];
  for (let y = 1; y < MH - 1; y++) {
    for (let x = 1; x < MW - 1; x++) {
      let hits = 0, sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const v = wc[(y + dy) * MW + (x + dx)];
        if (v > 90) hits++;
        sum += v;
      }
      const mi = (y * MW + x) * 4;
      if (hits >= 5) { mask[mi + 1] = Math.max(mask[mi + 1], Math.round(sum / 9)); mask[mi + 3] = 20; }
      else if (hits <= 2 && mask[mi + 1] > 0) { mask[mi + 1] = 0; }
    }
  }

  // Helper to place hero plates at native angular height (`fit: 'fill'` preserves exact physical aspect on sky dome!)
  const placePlate = async (plate, centerAz, baseAlt, widthDeg, opts = {}) => {
    const tw = Math.round(widthDeg * pxPerDegX);
    const physHeightDeg = (plate.h / plate.w) * widthDeg;
    const th = Math.round(physHeightDeg * pxPerDegY);
    let p = sharp(plate.rgba, { raw: { width: plate.w, height: plate.h, channels: 4 } }).resize(tw, th, { fit: 'fill' });
    if (opts.flop) p = p.flop();
    const buf = await p.raw().toBuffer({ resolveWithObject: true });
    const ox = Math.round(azToX(centerAz) - tw * 0.5);
    const oy = Math.round(altToY(baseAlt) - th);
    if (opts.shadow !== false) {
      drawContactShadow(canvas, W, H, azToX(centerAz), altToY(baseAlt) - 3, tw * 0.44, Math.max(8, th * 0.048), opts.shadowAlpha ?? 0.28, true);
    }
    blitOver(canvas, W, H, buf.data, tw, th, ox, oy, true);
    stampOpaqueMask(mask, MW, MH, buf.data, tw, th, ox, oy, 0.5, 0.5, opts.porosityByte ?? 155, opts.normalGradient ?? 0, true);
    return { ox, oy, w: tw, h: th };
  };

  console.log('3. Placing heroes at native 68.27 px/deg (distinct flora, zero cloned Walker St, exact Burch panes)...');
/** Rasterize SVG at native physical proportions (perfect circles & typography!) then map cleanly to equirectangular tile space. */
async function renderSvgPhysical(svg, targetW, targetH) {
  return sharp(Buffer.from(svg))
    .ensureAlpha()
    .resize(targetW, targetH, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
}

  // Build genuinely hand-painted watercolor tree variants from real foliage (ZERO flat SVG cartoon blobs!)
  const { pecan, scrub } = await buildPaintedTreeVariants(oakRaw);

  // --- North Ranch (338°..26°) ---
  const mesquite = await transparentPlate('mesquite.png');
  await placePlate(mesquite, 342, -9, 21, { shadowAlpha: 0.19, porosityByte: 130 });
  const barnBox = await placePlate(barnRaw, 3.1, -6.8, 12.0, { shadowAlpha: 0.30, porosityByte: 185, normalGradient: 50 });
  addWindowGlow(canvas, W, H, mask, MW, MH, barnBox, 0.52, 0.56, 0.08, 0.14, 165, true);

  // Both machines are drawn as complete articulated assemblies in living-v2.
  drawContactShadow(canvas, W, H, azToX(354.5), altToY(-5.8), 2 * pxPerDegX, 9, 0.24, true);
  drawContactShadow(canvas, W, H, azToX(15.5), altToY(-6.1), 5.2 * pxPerDegX, 9, 0.26, true);

  await placePlate(longhornRaw, 25.5, -7.5, 5.4, { shadowAlpha: 0.24, porosityByte: 150 });

  // --- Unified South Edge & Historic Downtown Breckenridge (156°..296°, ONE continuous Walker Street!) ---
  await placePlate(mesquite, 152, -11, 19, { flop: true, shadowAlpha: 0.17, porosityByte: 130 });
  await placePlate(await transparentPlate('water-tower.png'), 253.7, -4.2, 13.8, { shadowAlpha: 0.18 });

  // Continuous watercolor sidewalk curb & main street starting cleanly at the shops (`181.5°..294°`)
  // so the south-edge cottages & Scout/Theo stay nestled on peaceful meadow grass!
  const wsStartAz = 181.5, wsEndAz = 294;
  const wsW = Math.round((wsEndAz - wsStartAz) * pxPerDegX);
  const wsSvg = buildWalkerStreetApronSvg(wsW, H, pxPerDegX, altToY);
  const wsBuf = await sharp(Buffer.from(wsSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  blitOver(canvas, W, H, wsBuf.data, wsW, H, Math.round(azToX(wsStartAz)), 0, true);

  // Quiet town-edge cottages tapering cleanly into south meadow (164.8°..184.4°)
  const cotBox = await placePlate(cottagesRaw, 174.6, -4.5, 19.6, { shadowAlpha: 0.26, normalGradient: 45, porosityByte: 175 });
  addWindowGlow(canvas, W, H, mask, MW, MH, cotBox, 0.155, 0.728, 0.044, 0.130, 195, true, 140);
  addWindowGlow(canvas, W, H, mask, MW, MH, cotBox, 0.340, 0.728, 0.088, 0.128, 210, true, 140);
  addWindowGlow(canvas, W, H, mask, MW, MH, cotBox, 0.555, 0.745, 0.029, 0.115, 180, true, 140);
  addWindowGlow(canvas, W, H, mask, MW, MH, cotBox, 0.695, 0.745, 0.030, 0.115, 175, true, 140);

  // Scout, Theo & porch oil lantern grounded cleanly in front of the cottage yard edge!

  const lanW = Math.round(2.1 * pxPerDegX), lanH = Math.round(5.8 * pxPerDegY);
  const { svg: lanSvg, lampRel } = buildOilLanternPostSvg(144, 444);
  const lanBuf = await renderSvgPhysical(lanSvg, lanW, lanH);
  const lanOx = Math.round(azToX(174.2) - lanW * 0.5), lanOy = Math.round(altToY(-10.8) - lanH);
  blitOver(canvas, W, H, lanBuf.data, lanW, lanH, lanOx, lanOy, true);
  stampOpaqueMask(mask, MW, MH, lanBuf.data, lanW, lanH, lanOx, lanOy, 0.5, 0.5, 155, 0, true);
  paintMaskCircle(mask, MW, MH, Math.floor((lanOx + lampRel.x * lanW) * 0.5), Math.floor((lanOy + lampRel.y * lanH) * 0.5), 22, 255, true);

  // Burch Hotel flanking left block (188°..201°, 1 -> 1.5 -> 2 story matching buff brick!)
  const bLeftBox = await placePlate(burchLeftRaw, 194.5, -4.5, 13.0, { shadowAlpha: 0.30, normalGradient: 68, porosityByte: 198 });
  for (const [fx, fy, fw, fh, str] of [
    [0.065, 0.708, 0.072, 0.180, 195],
    [0.270, 0.708, 0.072, 0.180, 175],
    [0.428, 0.446, 0.048, 0.088, 200],
    [0.402, 0.722, 0.145, 0.165, 225],
    [0.678, 0.285, 0.048, 0.200, 190],
    [0.875, 0.285, 0.048, 0.200, 215],
    [0.660, 0.708, 0.072, 0.185, 205],
  ]) {
    addWindowGlow(canvas, W, H, mask, MW, MH, bLeftBox, fx, fy, fw, fh, str, true, 140);
  }

  // Burch Hotel flanking right block placed slightly behind Burch's corner return (215°..232°)
  const wRightBox = await placePlate(walkerRightRaw, 223.5, -4.5, 17.0, { shadowAlpha: 0.30, normalGradient: 68, porosityByte: 200 });
  for (const [fx, fy, fw, fh, str] of [
    [0.118, 0.272, 0.036, 0.200, 205],
    [0.206, 0.272, 0.036, 0.200, 220],
    [0.080, 0.658, 0.052, 0.185, 215],
    [0.228, 0.658, 0.052, 0.185, 195],
    [0.326, 0.328, 0.029, 0.155, 190],
    [0.426, 0.328, 0.029, 0.155, 220],
    [0.318, 0.752, 0.072, 0.130, 205],
    [0.625, 0.398, 0.029, 0.145, 185],
    [0.556, 0.752, 0.058, 0.130, 215],
    [0.778, 0.398, 0.029, 0.145, 200],
    [0.858, 0.752, 0.058, 0.130, 190],
  ]) {
    addWindowGlow(canvas, W, H, mask, MW, MH, wRightBox, fx, fy, fw, fh, str, true, 140);
  }

  // Burch Hotel crown (200.2°..215.8°, 7-story landmark flush between matching 2-story brick shoulders!)
  const burchBox = await placePlate(burchRaw, 208.0, -4.5, 13.2, { shadowAlpha: 0.34, porosityByte: 198, normalGradient: 74 });
  const burchPanes = [
    [0.246, 0.179, 0.046, 0.045, 225],
    [0.456, 0.173, 0.044, 0.045, 210],
    [0.248, 0.283, 0.044, 0.047, 220],
    [0.548, 0.378, 0.046, 0.047, 205],
    [0.305, 0.490, 0.046, 0.048, 215],
    [0.730, 0.476, 0.048, 0.049, 200],
    [0.398, 0.590, 0.045, 0.048, 195],
    [0.606, 0.583, 0.046, 0.049, 215],
    [0.128, 0.706, 0.048, 0.048, 190],
    [0.416, 0.900, 0.025, 0.068, 165],
    [0.449, 0.912, 0.026, 0.056, 175],
    [0.481, 0.900, 0.021, 0.068, 160],
  ];
  for (const [fx, fy, fw, fh, str] of burchPanes) {
    addWindowGlow(canvas, W, H, mask, MW, MH, burchBox, fx, fy, fw, fh, str, true, 118);
  }

  // Rooftop unlit steel truss + B (exact programmatic anchor from bSignOy!)
  const bSignPhysW = Math.round(3.9 * 68.27), bSignPhysH = Math.round(6.25 * 68.27);
  const bSignW = Math.round(3.9 * pxPerDegX), bSignH = Math.round(6.25 * pxPerDegY);
  const bSignData = buildBurchSignSvg(bSignPhysW, bSignPhysH);
  const bSignBuf = await renderSvgPhysical(bSignData.svg, bSignW, bSignH);
  const bSignOx = Math.round(azToX(208.0) - bSignW * 0.5);
  const bSignOy = Math.round(burchBox.oy + burchBox.h * 0.052 - bSignH);
  blitOver(canvas, W, H, bSignBuf.data, bSignW, bSignH, bSignOx, bSignOy, true);
  stampOpaqueMask(mask, MW, MH, bSignBuf.data, bSignW, bSignH, bSignOx, bSignOy, 0.5, 0.5, 55, 0, true);

  // Street transition block bridging Walker St East → Courthouse Square (232.55°..249.05°)
  const trBox = await placePlate(transitionRaw, 240.8, -4.5, 16.5, { shadowAlpha: 0.28, normalGradient: 58, porosityByte: 190 });
  for (const [fx, fy, fw, fh, str] of [
    [0.142, 0.662, 0.072, 0.165, 215],
    [0.338, 0.662, 0.078, 0.165, 205],
    [0.745, 0.622, 0.068, 0.078, 175],
    [0.822, 0.622, 0.068, 0.078, 175],
  ]) {
    addWindowGlow(canvas, W, H, mask, MW, MH, trBox, fx, fy, fw, fh, str, true, 140);
  }

  // --- West Downtown Courthouse Square & NW Hubbard Creek (256.8°..296°) ---
  const shopsBox = await placePlate(shopsRaw, 262.1, -4.5, 9.0, { shadowAlpha: 0.30, normalGradient: 72, porosityByte: 205 });
  const chBox = await placePlate(courthouseRaw, 275.4, -4.6, 14.2, { shadowAlpha: 0.32, normalGradient: 82, porosityByte: 195 });
  addWindowGlow(canvas, W, H, mask, MW, MH, chBox, 0.145, 0.415, 0.048, 0.12, 235, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, chBox, 0.608, 0.398, 0.052, 0.12, 225, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, chBox, 0.688, 0.592, 0.050, 0.12, 240, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, chBox, 0.375, 0.620, 0.075, 0.15, 200, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, shopsBox, 0.245, 0.315, 0.068, 0.15, 230, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, shopsBox, 0.712, 0.355, 0.068, 0.15, 220, true, 145);
  await placePlate(oakRaw, 284.2, -4.3, 8.6, { flop: true, shadowAlpha: 0.22, porosityByte: 130 });

  const rig = await sharp(path.join(RAW_DIR, 'rig.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const tower = await placePlate({ rgba: rig.data, w: rig.info.width, h: rig.info.height }, 289.5, -5, 11.5,
    { shadowAlpha: 0.32, porosityByte: 60 });
  paintMaskCircle(mask, MW, MH, Math.floor((tower.ox + tower.w * 0.515) / 2), Math.floor((tower.oy + 5) / 2), 7, 235, true);

  // Authentic ~12ft cast-iron acorn streetlamp rhythm linking Walker Street sidewalk (6 warm pools!)
  const slW = Math.round(1.22 * pxPerDegX), slH = Math.round(3.85 * pxPerDegY);
  const { svg: slSvg, globeRel } = buildStreetlampSvg(138, 456);
  const slBuf = await renderSvgPhysical(slSvg, slW, slH);
  for (const lampAz of [187.5, 201.2, 214.8, 232.2, 249.5, 267.4]) {
    const slOx = Math.round(azToX(lampAz) - slW * 0.5), slOy = Math.round(altToY(-4.75) - slH);
    blitOver(canvas, W, H, slBuf.data, slW, slH, slOx, slOy, true);
    stampOpaqueMask(mask, MW, MH, slBuf.data, slW, slH, slOx, slOy, 0.5, 0.5, 55, 0, true);
    paintMaskCircle(mask, MW, MH, Math.floor((slOx + globeRel.x * slW) * 0.5), Math.floor((slOy + globeRel.y * slH) * 0.5), 18, 255, true);
  }

  // A straight line on a horizontal plane satisfies tan(alt) = k cos(az - normal).
  // Reproject both pavement and its adjoining foundations; the upper skyline
  // and distant grass remain fixed. Sample the light mask in lockstep.
  function projectStreet(pixels, width, height) {
    const ppd = height / (TOP_ALT - BOT_ALT);
    for (let x = Math.floor(width * 181.5 / 360); x < width * 294 / 360; x++) {
      const az = x * 360 / width;
      const edge = Math.max(0, Math.min(1, (az - 181.5) / 6, (294 - az) / 6));
      const scale = 1 + edge * (Math.cos((az - 237.75) * Math.PI / 180) - 1);
      // Read toward the bottom so source rows are never overwritten early.
      for (let y = Math.ceil(TOP_ALT * ppd); y < (TOP_ALT + 18) * ppd; y++) {
        const depth = y / ppd - TOP_ALT;
        const source = Math.atan(Math.tan(depth * Math.PI / 180) / scale) * 180 / Math.PI;
        const weight = Math.max(0, Math.min(1, (18 - depth) / (18 - 9 * scale)));
        const sy = y + (source - depth) * weight;
        const a = (Math.floor(sy) * width + x) * 4;
        const f = sy % 1;
        const dest = (y * width + x) * 4;
        for (let c = 0; c < 4; c++) pixels[dest + c] = Math.round(pixels[a+c] * (1-f) + pixels[a+c+4*width] * f);
      }
    }
  }
  projectStreet(canvas, W, H);
  projectStreet(mask, MW, MH);
  await placePlate(mesquite, 185.8, -6.5, 12.5, { shadowAlpha: 0.22 });
  await placePlate(scrub, 290.8, -8.9, 16.2, { shadowAlpha: 0.18 });
  // The pets are the closest subjects. Composite them last, clear of the tree line.
  drawContactShadow(canvas, W, H, azToX(184.4), altToY(-13.2), 4.6 * pxPerDegX, 0.8 * pxPerDegY, 0.46, true);
  await placePlate(scoutTheoRaw, 181.5, -15, 18.4, { shadowAlpha: 0.27, porosityByte: 145 });

  // Seal any tiny semi-transparent ground pinholes below -5.5°.
  const groundSolidY = Math.round(altToY(-5.5));
  for (let y = groundSolidY; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (canvas[i + 3] < 255) {
        const a = canvas[i + 3] / 255;
        canvas[i] = Math.round(canvas[i] * a + 206 * (1 - a));
        canvas[i + 1] = Math.round(canvas[i + 1] * a + 186 * (1 - a));
        canvas[i + 2] = Math.round(canvas[i + 2] * a + 146 * (1 - a));
        canvas[i + 3] = 255;
      }
    }
  }

  // 4. Enforce exact north wrap on BOTH canvas & mask (0° == 360°)
  const seamW = 64;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < seamW; x++) {
      const t = x / seamW;
      const iL = (y * W + x) * 4;
      const iR = (y * W + (W - 1 - x)) * 4;
      for (let c = 0; c < 4; c++) {
        const avg = (canvas[iL + c] + canvas[iR + c]) * 0.5;
        canvas[iL + c] = Math.round(avg + (canvas[iL + c] - avg) * t);
        canvas[iR + c] = Math.round(avg + (canvas[iR + c] - avg) * t);
      }
    }
  }
  const mSeamW = 32;
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < mSeamW; x++) {
      const t = x / mSeamW;
      const iL = (y * MW + x) * 4;
      const iR = (y * MW + (MW - 1 - x)) * 4;
      for (let c = 0; c < 4; c++) {
        const avg = (mask[iL + c] + mask[iR + c]) * 0.5;
        mask[iL + c] = Math.round(avg + (mask[iL + c] - avg) * t);
        mask[iR + c] = Math.round(avg + (mask[iR + c] - avg) * t);
      }
    }
  }

  console.log('4. Slicing 6 × 4096×2048 wrapped-gutter WebP tiles + masks + overview + poster...');
  const tiles = [];
  let totalTileBytes = 0;
  let totalAlphaTiny = 0;
  let totalAlphaComps = 0;

  for (let k = 0; k < TILE_COUNT; k++) {
    const azMin = k * TILE_SPAN_DEG;
    const rawStartAz = azMin - TILE_GUTTER_DEG;
    const totalSpanDeg = TILE_SPAN_DEG + TILE_GUTTER_DEG * 2;
    const x0 = Math.round(rawStartAz * pxPerDegX);
    const cropW = Math.round(totalSpanDeg * pxPerDegX);
    const tileRaw = extractWrappedCrop(canvas, W, H, x0, 0, cropW, H);
    const tileScaled = await sharp(tileRaw, { raw: { width: cropW, height: H, channels: 4 } })
      .resize(TILE_W, TILE_H, { fit: 'fill' })
      .raw()
      .toBuffer();
    const tileBuf = new Uint8Array(tileScaled);
    purgeTinyDust(tileBuf, TILE_W, TILE_H, 6);
    bleedRgbIntoTransparent(tileBuf, TILE_W, TILE_H, 16);
    const audit = auditAlphaComponents(tileBuf, TILE_W, TILE_H);
    totalAlphaComps += audit.components;
    totalAlphaTiny += audit.tiny;

    const tileUrl = `/images/sunroom/v2/town-tiles/town-tile-${k}.webp`;
    const tilePath = path.join(TILE_DIR, `town-tile-${k}.webp`);
    await sharp(tileBuf, { raw: { width: TILE_W, height: TILE_H, channels: 4 } })
      .webp({ quality: 86, alphaQuality: 100, effort: 4 })
      .toFile(tilePath);

    const mx0 = Math.round(rawStartAz * (MW / 360));
    const mCropW = Math.round(totalSpanDeg * (MW / 360));
    const maskRaw = extractWrappedCrop(mask, MW, MH, mx0, 0, mCropW, MH);
    const maskUrl = `/images/sunroom/v2/town-tiles/town-mask-${k}.png`;
    const maskPath = path.join(TILE_DIR, `town-mask-${k}.png`);
    await sharp(maskRaw, { raw: { width: mCropW, height: MH, channels: 4 } })
      .resize(TILE_MASK_W, TILE_MASK_H, { fit: 'fill' })
      .png({ compressionLevel: 9 })
      .toFile(maskPath);

    const aBytes = fs.statSync(tilePath).size;
    const mBytes = fs.statSync(maskPath).size;
    totalTileBytes += aBytes;
    tiles.push({
      id: `town-tile-${k}`,
      azMinDeg: azMin,
      azSpanDeg: TILE_SPAN_DEG,
      gutterDeg: TILE_GUTTER_DEG,
      widthPx: TILE_W,
      heightPx: TILE_H,
      maskWidthPx: TILE_MASK_W,
      maskHeightPx: TILE_MASK_H,
      albedo: tileUrl,
      mask: maskUrl,
      albedoBytes: aBytes,
      maskBytes: mBytes,
      alphaAudit: audit,
    });
    console.log(`   Tile ${k} (${azMin}..${azMin + TILE_SPAN_DEG}°): ${(aBytes / 1024).toFixed(0)} KiB, mask ${(mBytes / 1024).toFixed(0)} KiB, alpha ${audit.components} (${audit.tiny} tiny)`);
  }

  // Always-resident overview (4096×1024) + overview mask (2048×512)
  const overviewPath = path.join(OUT_DIR, 'town-overview-v2.webp');
  const overviewMaskPath = path.join(OUT_DIR, 'town-overview-mask-v2.png');
  const ovRaw = await sharp(canvas, { raw: { width: W, height: H, channels: 4 } })
    .resize(4096, 1024, { fit: 'fill' })
    .raw()
    .toBuffer();
  const ovBuf = new Uint8Array(ovRaw);
  purgeTinyDust(ovBuf, 4096, 1024, 6);
  bleedRgbIntoTransparent(ovBuf, 4096, 1024, 14);
  // Enforce exact wrapped seam on finalized `ovBuf` (Lanczos resize edges can drift slightly!)
  for (let y = 0; y < 1024; y++) {
    for (let x = 0; x < 6; x++) {
      const t = x / 6;
      const iL = (y * 4096 + x) * 4;
      const iR = (y * 4096 + (4095 - x)) * 4;
      for (let c = 0; c < 4; c++) {
        const avg = (ovBuf[iL + c] + ovBuf[iR + c]) * 0.5;
        ovBuf[iL + c] = Math.round(avg + (ovBuf[iL + c] - avg) * t);
        ovBuf[iR + c] = Math.round(avg + (ovBuf[iR + c] - avg) * t);
      }
    }
  }
  await sharp(ovBuf, { raw: { width: 4096, height: 1024, channels: 4 } })
    .webp({ quality: 84, alphaQuality: 100, effort: 4 })
    .toFile(overviewPath);

  await sharp(mask, { raw: { width: MW, height: MH, channels: 4 } })
    .resize(2048, 512, { fit: 'fill' })
    .png({ compressionLevel: 9 })
    .toFile(overviewMaskPath);

  // Measure north wrap seam delta on saved overview
  const seamRaw = await sharp(overviewPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let seamSum = 0, seamCnt = 0;
  for (let y = 0; y < seamRaw.info.height; y++) {
    const i0 = (y * seamRaw.info.width) * 4;
    const i1 = (y * seamRaw.info.width + seamRaw.info.width - 1) * 4;
    if (seamRaw.data[i0 + 3] < 128 && seamRaw.data[i1 + 3] < 128) continue;
    for (let c = 0; c < 4; c++) seamSum += Math.abs(seamRaw.data[i0 + c] - seamRaw.data[i1 + c]);
    seamCnt += 4;
  }
  const northSeamDelta = seamCnt > 0 ? +(seamSum / seamCnt).toFixed(2) : 0;

  // HTML LCP / no-JS poster (1280×720 <= 180 KiB — generous sky above Burch `B` -> Walker St -> Courthouse!)
  const posterPath = path.join(OUT_DIR, 'town-poster-v2.webp');
  const posterBytes = await buildPosterWebp(
    ovBuf,
    4096,
    1024,
    251 / 360,
    108 / 360,
    posterPath,
    [136, 178, 224],
    [244, 214, 178]
  );

  // Compute ALL manifest anchors programmatically from exact pixel positions!
  const anchors = {
    northWindmill: {
      azDeg: 354.5,
      hubAltDeg: 9.2,
      radiusDeg: 3.4,
    },
    northPumpjack: {
      azDeg: 15.5,
      pivotAltDeg: 0.4,
      spanDeg: 9.6,
    },
    burchSign: {
      azDeg: 208.0,
      altDeg: +yToAlt(bSignOy + bSignData.letterRelY * bSignH).toFixed(2),
      heightDeg: +(bSignData.letterHeightFrac * 6.25).toFixed(2),
    },
  };

  // Remove obsolete single-file 8192×2048 master if present so repo stays lean
  for (const oldFile of ['town-albedo-v2.webp', 'town-mask-v2.png']) {
    const p = path.join(OUT_DIR, oldFile);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const manifest = {
    version: 'v2-town-tiled-6x4k-8',
    viewId: 'town',
    azMinDeg: 0,
    azSpanDeg: 360,
    wraps360: true,
    topAltDeg: TOP_ALT,
    bottomAltDeg: BOT_ALT,
    widthPx: 4096,
    heightPx: 1024,
    masterPxPerDeg: +(pxPerDegX).toFixed(2),
    albedo: '/images/sunroom/v2/town-overview-v2.webp',
    overview: '/images/sunroom/v2/town-overview-v2.webp',
    mask: '/images/sunroom/v2/town-overview-mask-v2.png',
    poster: '/images/sunroom/v2/town-poster-v2.webp',
    overviewBytes: fs.statSync(overviewPath).size,
    overviewMaskBytes: fs.statSync(overviewMaskPath).size,
    posterBytes,
    totalTileBytes,
    northSeamDelta,
    alphaAudit: { components: totalAlphaComps, tiny: totalAlphaTiny },
    tiles,
    anchors,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'town-manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`   Town tiled manifest saved! Total 6 tiles ${(totalTileBytes / 1024 / 1024).toFixed(2)} MiB, overview ${(manifest.overviewBytes / 1024).toFixed(0)} KiB, poster ${(posterBytes / 1024).toFixed(1)} KiB, north seam delta ${northSeamDelta}`);
  console.log('   Programmatic anchors:', JSON.stringify(anchors));

  if (DEBUG_DIR) {
    const thumb = await sharp(ovBuf, { raw: { width: 4096, height: 1024, channels: 4 } }).resize(1600, 400, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
    await saveMatteCheckSheet(thumb.data, 1600, 400, path.join(DEBUG_DIR, 'town-360-matte-sheet.png'));
    await sharp(mask, { raw: { width: MW, height: MH, channels: 4 } }).resize(1600, 400, { fit: 'fill' }).png().toFile(path.join(DEBUG_DIR, 'town-mask-debug.png'));
  }
}

// ---------------------------------------------------------------------------
// WORLD B: BRIDGE STUDY VIEW (4096×1536, 0°..180°, +28°..-28°)
// ---------------------------------------------------------------------------

const terrainKey = { borderLumMin: 240, borderChromaMax: 20, softFeatherBand: 18,
  keyInteriorHoles: false, stripTinyIslands: 40, floodFromBottom: false };

// Project the painted crossing as a physical straight line across the bay.
// A linear combination of sin and cos is a great circle on the viewing sphere.
function bridgeAltitude(az) {
  const rad = Math.PI / 180;
  return Math.atan((Math.tan(-3.6 * rad) * Math.sin((143 - az) * rad)
    + Math.tan(-1.3 * rad) * Math.sin((az - 42) * rad)) / Math.sin(101 * rad)) / rad;
}

async function paintReservoir() {
  const lake = await loadKeyedFull('hubbard.png', terrainKey);
  const w = 4096, h = 1536;
  const src = await sharp(lake.rgba, {raw:{width:lake.w,height:lake.h,channels:4}})
    .resize(w, h, {fit:'fill'}).raw().toBuffer();
  const out = Buffer.alloc(src.length);
  for (let x = 0; x < w; x++) {
    const az = x * 180 / w;
    const position = Math.min(143, Math.max(42, az));
    const linearAlt = -3.6 + 2.3 * (position - 42) / 101;
    const correction = linearAlt - bridgeAltitude(position);
    for (let y = 0; y < h; y++) {
      const alt = 28 - y * 56 / h;
      const weight = Math.max(0, Math.min(1, (12 - Math.abs(alt + 3)) / 8));
      const sy = (20 - alt - weight * correction) * h / 50;
      if (sy < 0 || sy >= h - 1) continue;
      const a = (Math.floor(sy) * w + x) * 4;
      const f = sy % 1;
      for (let c = 0; c < 4; c++) out[(y*w+x)*4+c] = Math.round(src[a+c]*(1-f)+src[a+4*w+c]*f);
    }
  }
  return out;
}

async function buildBridgeStudy() {
  console.log('\n=== Building World B: Hubbard Creek Mile-Long Bridge Study (4096×1536) ===');
  const W = 4096, H = 1536;
  const MW = 2048, MH = 768;
  const TOP_ALT = 28, BOT_ALT = -28;
  const pxPerDegX = W / 180;
  const pxPerDegY = H / (TOP_ALT - BOT_ALT);
  const azToX = (az) => az * pxPerDegX;
  const altToY = (alt) => (TOP_ALT - alt) * pxPerDegY;

  const canvas = new Uint8Array(W * H * 4);
  const mask = new Uint8Array(MW * MH * 4);
  for (let i = 0; i < MW * MH * 4; i += 4) {
    mask[i] = 0; mask[i + 1] = 0; mask[i + 2] = 128; mask[i + 3] = 150;
  }

  canvas.set(await paintReservoir());

  // Water-mask detection extended ALL THE WAY DOWN to BOT_ALT (-28°) — ZERO -14° reflection cutoff!
  for (let my = Math.floor(altToY(0.5) * 0.5); my < MH; my++) {
    for (let mx = 0; mx < MW; mx++) {
      const ci = (my * 2 * W + mx * 2) * 4;
      const r = canvas[ci], g = canvas[ci + 1], b = canvas[ci + 2], a = canvas[ci + 3];
      if (a < 200) continue;
      const cool = b - r;
      if (cool >= 4 && b >= g - 14 && b > 105 && g > 100 && r < 215) {
        const mi = (my * MW + mx) * 4;
        mask[mi + 1] = Math.round(Math.min(1, (cool - 3) / 14) * 255);
        mask[mi + 3] = 20;
      }
    }
  }

  purgeTinyDust(canvas, W, H, 6);
  bleedRgbIntoTransparent(canvas, W, H, 20);
  const audit = auditAlphaComponents(canvas, W, H);

  const albedoPath = path.join(OUT_DIR, 'bridge-albedo-v2.webp');
  const maskPath = path.join(OUT_DIR, 'bridge-mask-v2.png');
  const posterPath = path.join(OUT_DIR, 'bridge-poster-v2.webp');

  await sharp(canvas, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 88, alphaQuality: 100, effort: 4 }).toFile(albedoPath);
  await sharp(mask, { raw: { width: MW, height: MH, channels: 4 } }).png({ compressionLevel: 9 }).toFile(maskPath);
  const posterBytes = await buildPosterWebp(canvas, W, H, 0.5, 0.52, posterPath, [120, 168, 218], [238, 208, 176]);

  const manifest = {
    version: 'v2-bridge-4',
    viewId: 'bridge-study',
    azMinDeg: 0,
    azSpanDeg: 180,
    wraps360: false,
    topAltDeg: TOP_ALT,
    bottomAltDeg: BOT_ALT,
    widthPx: W,
    heightPx: H,
    albedo: '/images/sunroom/v2/bridge-albedo-v2.webp',
    mask: '/images/sunroom/v2/bridge-mask-v2.png',
    poster: '/images/sunroom/v2/bridge-poster-v2.webp',
    albedoBytes: fs.statSync(albedoPath).size,
    maskBytes: fs.statSync(maskPath).size,
    posterBytes,
    alphaAudit: audit,
    bridgeSpline: {
      startAzDeg: 42,
      startAltDeg: -3.6,
      endAzDeg: 143,
      endAltDeg: -1.3,
    },
  };
  fs.writeFileSync(path.join(OUT_DIR, 'bridge-manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`   Bridge saved: albedo ${(manifest.albedoBytes / 1024).toFixed(0)} KiB, mask ${(manifest.maskBytes / 1024).toFixed(0)} KiB, poster ${(posterBytes / 1024).toFixed(1)} KiB`);

  if (DEBUG_DIR) {
    const thumb = await sharp(canvas, { raw: { width: W, height: H, channels: 4 } }).resize(1280, 480).raw().toBuffer({ resolveWithObject: true });
    await saveMatteCheckSheet(thumb.data, 1280, 480, path.join(DEBUG_DIR, 'bridge-matte-sheet.png'));
  }
}

async function main() {
  // Only when run directly: build-sky-windows.mjs imports helpers from this file.
  fs.mkdirSync(TILE_DIR, { recursive: true });
  await buildTown360();
  await buildBridgeStudy();
}

import { pathToFileURL } from "node:url";
export { buildBurchSignSvg, buildOilLanternPostSvg, loadOwnerScoutTheoCutout, drawContactShadow, blitOver, purgeTinyDust, paintMaskCircle, buildPosterWebp };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((err) => {
  console.error(err);
  process.exit(1);
});
