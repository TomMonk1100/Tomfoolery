/**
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
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TILE_DIR, { recursive: true });

const debugArg = process.argv.find((a) => a.startsWith('--debug-out='));
const DEBUG_DIR = debugArg ? debugArg.split('=')[1] : null;
if (DEBUG_DIR) fs.mkdirSync(DEBUG_DIR, { recursive: true });

const INK = '#3b2b20';
const TILE_COUNT = 6;
const TILE_SPAN_DEG = 60;
const TILE_GUTTER_DEG = 0.5; // 0.5° real wrapped neighbor pixels on each side (zero seam filtering!)
const TILE_W = 4096;
const TILE_H = 2048;
const TILE_MASK_W = 2048;
const TILE_MASK_H = 1024;

async function loadKeyedTrimmed(filename, opts = {}) {
  const { data, info } = await sharp(path.join(RAW_DIR, filename))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const keyed = keyWhiteBackground(data, info.width, info.height, opts);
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

function buildDerrickSvg(targetW, targetH) {
  const cx = targetW * 0.5;
  const topW = targetW * 0.14;
  const botW = targetW * 0.68;
  const yTop = targetH * 0.08;
  const yBot = targetH * 0.945;
  const tiers = 9;
  const steel = '#5a6357';
  const lines = [];
  const xL = (t) => cx - (topW + (botW - topW) * Math.pow(t, 1.08)) * 0.5;
  const xR = (t) => cx + (topW + (botW - topW) * Math.pow(t, 1.08)) * 0.5;
  const yAt = (t) => yTop + (yBot - yTop) * t;

  // Compact weathered limestone-concrete footings grounded gently into dust tufts (Phase 3B polish!)
  const fH = targetH * 0.032;
  const fW = targetW * 0.105;
  lines.push(
    `<rect x="${xL(1) - fW * 0.45}" y="${yBot - 2}" width="${fW}" height="${fH}" rx="2" fill="#c7bba6" stroke="${INK}" stroke-width="1.8" stroke-opacity="0.72"/>`,
    `<rect x="${xR(1) - fW * 0.55}" y="${yBot - 2}" width="${fW}" height="${fH}" rx="2" fill="#c7bba6" stroke="${INK}" stroke-width="1.8" stroke-opacity="0.72"/>`,
    `<rect x="${cx - fW * 0.48}" y="${yBot - 1}" width="${fW * 0.96}" height="${fH * 0.85}" rx="2" fill="#b8ac98" stroke="${INK}" stroke-width="1.6" stroke-opacity="0.68"/>`
  );
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers, t1 = (i + 1) / tiers;
    const xl0 = xL(t0), xr0 = xR(t0), y0 = yAt(t0);
    const xl1 = xL(t1), xr1 = xR(t1), y1 = yAt(t1);
    const sw = (2.4 + t1 * 1.9) * (targetW / 123);
    lines.push(
      `<line x1="${xl0}" y1="${y0}" x2="${xr0}" y2="${y0}" stroke="${steel}" stroke-width="${sw + 1.2}"/>`,
      `<line x1="${xl0}" y1="${y0}" x2="${xr0}" y2="${y0}" stroke="${INK}" stroke-width="${sw * 0.62}"/>`,
      `<line x1="${xl0}" y1="${y0}" x2="${xr1}" y2="${y1}" stroke="${steel}" stroke-width="${sw * 0.78}"/>`,
      `<line x1="${xr0}" y1="${y0}" x2="${xl1}" y2="${y1}" stroke="${steel}" stroke-width="${sw * 0.78}"/>`,
      `<line x1="${xl0}" y1="${y0}" x2="${xr1}" y2="${y1}" stroke="${INK}" stroke-width="${sw * 0.46}"/>`,
      `<line x1="${xr0}" y1="${y0}" x2="${xl1}" y2="${y1}" stroke="${INK}" stroke-width="${sw * 0.46}"/>`
    );
  }
  const s = targetW / 123;
  lines.push(
    `<line x1="${cx - topW * 0.25}" y1="${yTop}" x2="${cx - botW * 0.22}" y2="${yBot}" stroke="#6f7568" stroke-width="${2.0 * s}" opacity="0.72"/>`,
    `<line x1="${cx + topW * 0.25}" y1="${yTop}" x2="${cx + botW * 0.22}" y2="${yBot}" stroke="#6f7568" stroke-width="${2.0 * s}" opacity="0.72"/>`,
    `<line x1="${xL(0)}" y1="${yTop}" x2="${xL(1)}" y2="${yBot}" stroke="${steel}" stroke-width="${6.5 * s}" stroke-linecap="round"/>`,
    `<line x1="${xR(0)}" y1="${yTop}" x2="${xR(1)}" y2="${yBot}" stroke="${steel}" stroke-width="${6.5 * s}" stroke-linecap="round"/>`,
    `<line x1="${xL(0)}" y1="${yTop}" x2="${xL(1)}" y2="${yBot}" stroke="${INK}" stroke-width="${2.2 * s}" stroke-linecap="round"/>`,
    `<line x1="${xR(0)}" y1="${yTop}" x2="${xR(1)}" y2="${yBot}" stroke="${INK}" stroke-width="${2.2 * s}" stroke-linecap="round"/>`
  );
  const py = yAt(0.32), pL = xL(0.32) - 12 * s, pR = xR(0.32) + 12 * s;
  lines.push(
    `<rect x="${pL}" y="${py - 6 * s}" width="${pR - pL}" height="${9 * s}" fill="#6f6659" stroke="${INK}" stroke-width="${1.9 * s}"/>`,
    `<line x1="${pL}" y1="${py - 18 * s}" x2="${pR}" y2="${py - 18 * s}" stroke="${INK}" stroke-width="${1.6 * s}"/>`,
    `<line x1="${pL}" y1="${py - 18 * s}" x2="${pL}" y2="${py - 6 * s}" stroke="${INK}" stroke-width="${1.6 * s}"/>`,
    `<line x1="${pR}" y1="${py - 18 * s}" x2="${pR}" y2="${py - 6 * s}" stroke="${INK}" stroke-width="${1.6 * s}"/>`
  );
  const cw = topW * 1.45;
  lines.push(
    `<rect x="${cx - cw * 0.5}" y="${yTop - 10 * s}" width="${cw}" height="${18 * s}" rx="1" fill="#4f564c" stroke="${INK}" stroke-width="${2.0 * s}"/>`,
    `<path d="M${cx - cw * 0.35},${yTop - 10 * s} L${cx},${yTop - 30 * s} L${cx + cw * 0.35},${yTop - 10 * s}" fill="none" stroke="${INK}" stroke-width="${2.0 * s}"/>`,
    `<circle cx="${cx}" cy="${yTop - 34 * s}" r="${5.2 * s}" fill="#9c3f32" stroke="${INK}" stroke-width="${1.8 * s}"/>`,
    `<rect x="${xL(1) + 16 * s}" y="${yBot - 28 * s}" width="${botW * 0.42}" height="${30 * s}" fill="#8b7d6b" stroke="${INK}" stroke-width="${1.9 * s}"/>`,
    `<line x1="${xL(1) + 12 * s}" y1="${yBot - 28 * s}" x2="${xL(1) + 16 * s + botW * 0.42 + 4 * s}" y2="${yBot - 35 * s}" stroke="${INK}" stroke-width="${2.1 * s}"/>`
  );
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">${lines.join('')}</svg>`,
    beaconRel: { x: cx / targetW, y: (yTop - 34 * s) / targetH },
  };
}

function buildWaterTowerSvg(targetW, targetH) {
  const s = targetW / 141;
  const cx = targetW * 0.5;
  const tankRx = targetW * 0.39;
  const tankRy = targetH * 0.165;
  const tankCy = targetH * 0.255;
  const bowlBotY = tankCy + tankRy * 1.16;
  const groundY = targetH * 0.945;
  const legTop = [-0.82, -0.45, -0.14, 0.14, 0.45, 0.82].map((f) => cx + f * tankRx * 0.92);
  const legBot = [-1.02, -0.58, -0.19, 0.19, 0.58, 1.02].map((f) => cx + f * tankRx * 0.96);

  const legs = [];
  for (let i = 0; i < 3; i++) {
    const t0 = i / 3, t1 = (i + 1) / 3;
    const y0 = bowlBotY + (groundY - bowlBotY) * t0;
    const y1 = bowlBotY + (groundY - bowlBotY) * t1;
    const xl0 = legTop[0] + (legBot[0] - legTop[0]) * t0;
    const xr0 = legTop[5] + (legBot[5] - legTop[5]) * t0;
    const xl1 = legTop[0] + (legBot[0] - legTop[0]) * t1;
    const xr1 = legTop[5] + (legBot[5] - legTop[5]) * t1;
    legs.push(
      `<line x1="${xl0}" y1="${y0}" x2="${xr0}" y2="${y0}" stroke="#9aa6af" stroke-width="${2.4 * s}"/>`,
      `<line x1="${xl0}" y1="${y0}" x2="${xr0}" y2="${y0}" stroke="${INK}" stroke-width="${1.1 * s}"/>`,
      `<line x1="${xl0}" y1="${y0}" x2="${xr1}" y2="${y1}" stroke="#7e8b95" stroke-width="${1.2 * s}" opacity="0.72"/>`,
      `<line x1="${xr0}" y1="${y0}" x2="${xl1}" y2="${y1}" stroke="#7e8b95" stroke-width="${1.2 * s}" opacity="0.72"/>`
    );
  }
  legs.push(`<rect x="${cx - 10 * s}" y="${bowlBotY - 12 * s}" width="${20 * s}" height="${groundY - bowlBotY + 12 * s}" fill="url(#riserGrad)" stroke="${INK}" stroke-width="${1.8 * s}"/>`);
  for (let i = 0; i < 6; i++) {
    const outer = i === 0 || i === 5;
    legs.push(
      `<line x1="${legTop[i]}" y1="${tankCy + tankRy * 0.45}" x2="${legBot[i]}" y2="${groundY}" stroke="#c2cbd1" stroke-width="${(outer ? 8 : 6) * s}" stroke-linecap="round"/>`,
      `<line x1="${legTop[i]}" y1="${tankCy + tankRy * 0.45}" x2="${legBot[i]}" y2="${groundY}" stroke="${INK}" stroke-width="${(outer ? 2.0 : 1.4) * s}" stroke-linecap="round"/>`,
      `<rect x="${legBot[i] - 7 * s}" y="${groundY - 3 * s}" width="${14 * s}" height="${10 * s}" rx="1.5" fill="#c7bba6" stroke="${INK}" stroke-width="${1.6 * s}" stroke-opacity="0.78"/>`
    );
  }

  const word = 'BRECKENRIDGE';
  const weights = word.split('').map((c) => (c === 'I' ? 0.56 : c === 'E' || c === 'R' || c === 'K' ? 0.96 : 1.0));
  const totalW = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  const glyphEls = word.split('').map((ch, idx) => {
    const center = acc + weights[idx] * 0.5;
    acc += weights[idx];
    const u = (center / totalW) * 2 - 1;
    const gx = cx + u * tankRx * 0.78;
    const gy = tankCy + 4 * s + (1 - u * u) * tankRy * 0.09;
    const rot = -u * 5.0;
    return `<text x="${gx.toFixed(1)}" y="${gy.toFixed(1)}" text-anchor="middle" font-family="Space Grotesk, Helvetica Neue, Arial, sans-serif" font-weight="600" font-size="${Math.round(targetW * 0.068)}" fill="#3a332b" transform="rotate(${rot.toFixed(2)} ${gx.toFixed(1)} ${gy.toFixed(1)})">${ch}</text>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">
    <defs>
      <linearGradient id="tankGrad" x1="0" y1="0" x2="1" y2="0.18">
        <stop offset="0%" stop-color="#f2ecdf"/><stop offset="46%" stop-color="#e3e4df"/>
        <stop offset="80%" stop-color="#c4cac9"/><stop offset="100%" stop-color="#a5afb2"/>
      </linearGradient>
      <linearGradient id="riserGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#e4dfd4"/><stop offset="65%" stop-color="#bfc5c4"/><stop offset="100%" stop-color="#96a0a2"/>
      </linearGradient>
      <filter id="paperGrain" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="${(0.065 / s).toFixed(4)}" numOctaves="3" seed="11" result="n"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.44 0 0 0 0 0.36 0 0 0 0 0.27 0 0 0 0.16 0" in="n" result="grain"/>
        <feComposite in="grain" in2="SourceAlpha" operator="in" result="clippedGrain"/>
        <feBlend in="SourceGraphic" in2="clippedGrain" mode="multiply"/>
      </filter>
    </defs>
    ${legs.join('')}
    <line x1="${cx}" y1="${tankCy - tankRy - 22 * s}" x2="${cx}" y2="${tankCy - tankRy + 2 * s}" stroke="${INK}" stroke-width="${2.0 * s}"/>
    <circle cx="${cx}" cy="${tankCy - tankRy - 24 * s}" r="${3.8 * s}" fill="#c2c8c5" stroke="${INK}" stroke-width="${1.5 * s}"/>
    <g filter="url(#paperGrain)">
      <ellipse cx="${cx}" cy="${tankCy}" rx="${tankRx}" ry="${tankRy}" fill="url(#tankGrad)" stroke="${INK}" stroke-width="${2.1 * s}"/>
      <path d="M${cx - tankRx * 1.07},${tankCy + tankRy * 0.25} Q${cx},${tankCy + tankRy * 0.44} ${cx + tankRx * 1.07},${tankCy + tankRy * 0.25}" fill="none" stroke="#96a0a3" stroke-width="${5.6 * s}"/>
      <path d="M${cx - tankRx * 1.07},${tankCy + tankRy * 0.25} Q${cx},${tankCy + tankRy * 0.44} ${cx + tankRx * 1.07},${tankCy + tankRy * 0.25}" fill="none" stroke="${INK}" stroke-width="${1.7 * s}"/>
      <path d="M${cx - tankRx * 1.06},${tankCy + tankRy * 0.14} Q${cx},${tankCy + tankRy * 0.33} ${cx + tankRx * 1.06},${tankCy + tankRy * 0.14}" fill="none" stroke="${INK}" stroke-width="${1.15 * s}"/>
      <path d="M${cx - tankRx * 0.94},${tankCy - tankRy * 0.32} Q${cx},${tankCy - tankRy * 0.18} ${cx + tankRx * 0.94},${tankCy - tankRy * 0.32}" fill="none" stroke="#7d8688" stroke-width="${1.0 * s}" opacity="0.52"/>
      ${glyphEls}
    </g>
  </svg>`;
}

/** Static North Ranch Aermotor-style windmill tower (rotor & tail vane spin live in Phase 5!). */
function buildWindmillTowerSvg(targetW, targetH) {
  const s = targetW / 105;
  const cx = targetW * 0.5;
  const topY = targetH * 0.12;
  const botY = targetH * 0.95;
  const topW = targetW * 0.11;
  const botW = targetW * 0.58;
  const xL = (t) => cx - (topW + (botW - topW) * t) * 0.5;
  const xR = (t) => cx + (topW + (botW - topW) * t) * 0.5;
  const yAt = (t) => topY + (botY - topY) * t;
  const p = [];
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 1) / 6;
    p.push(
      `<line x1="${xL(t0)}" y1="${yAt(t0)}" x2="${xR(t0)}" y2="${yAt(t0)}" stroke="${INK}" stroke-width="${1.5 * s}"/>`,
      `<line x1="${xL(t0)}" y1="${yAt(t0)}" x2="${xR(t1)}" y2="${yAt(t1)}" stroke="#6c736b" stroke-width="${1.2 * s}"/>`,
      `<line x1="${xR(t0)}" y1="${yAt(t0)}" x2="${xL(t1)}" y2="${yAt(t1)}" stroke="#6c736b" stroke-width="${1.2 * s}"/>`
    );
  }
  p.push(
    `<line x1="${xL(0)}" y1="${topY}" x2="${xL(1)}" y2="${botY}" stroke="#87908c" stroke-width="${4.6 * s}" stroke-linecap="round"/>`,
    `<line x1="${xR(0)}" y1="${topY}" x2="${xR(1)}" y2="${botY}" stroke="#87908c" stroke-width="${4.6 * s}" stroke-linecap="round"/>`,
    `<line x1="${xL(0)}" y1="${topY}" x2="${xL(1)}" y2="${botY}" stroke="${INK}" stroke-width="${1.8 * s}" stroke-linecap="round"/>`,
    `<line x1="${xR(0)}" y1="${topY}" x2="${xR(1)}" y2="${botY}" stroke="${INK}" stroke-width="${1.8 * s}" stroke-linecap="round"/>`,
    `<rect x="${cx - 4 * s}" y="${topY - 2 * s}" width="${8 * s}" height="${botY - topY + 2 * s}" fill="#6e685e" stroke="${INK}" stroke-width="${1.1 * s}"/>`,
    `<rect x="${cx - 11 * s}" y="${topY - 8 * s}" width="${22 * s}" height="${10 * s}" rx="${1.5 * s}" fill="#777f7d" stroke="${INK}" stroke-width="${1.6 * s}"/>`
  );
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">${p.join('')}</svg>`,
    hubRelY: (topY - 4 * s) / targetH,
  };
}

/** Static Pumpjack base / Samson post / concrete pad (beam, horsehead & crank animate live in Phase 5!). */
function buildPumpjackBaseSvg(targetW, targetH) {
  const s = targetW / 155;
  const cx = targetW * 0.5;
  const gY = targetH * 0.92;
  const pivotY = targetH * 0.30;
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">
      <rect x="${targetW * 0.14}" y="${gY - 5 * s}" width="${targetW * 0.72}" height="${14 * s}" rx="${2 * s}" fill="#bdb19b" stroke="${INK}" stroke-width="${2.0 * s}"/>
      <rect x="${targetW * 0.22}" y="${gY - 40 * s}" width="${12 * s}" height="${36 * s}" fill="#6b6359" stroke="${INK}" stroke-width="${1.6 * s}"/>
      <rect x="${targetW * 0.65}" y="${gY - 34 * s}" width="${34 * s}" height="${30 * s}" rx="${2 * s}" fill="#6b7268" stroke="${INK}" stroke-width="${1.8 * s}"/>
      <line x1="${cx - 26 * s}" y1="${gY - 4 * s}" x2="${cx}" y2="${pivotY}" stroke="#59534c" stroke-width="${8 * s}" stroke-linecap="round"/>
      <line x1="${cx + 26 * s}" y1="${gY - 4 * s}" x2="${cx}" y2="${pivotY}" stroke="#59534c" stroke-width="${8 * s}" stroke-linecap="round"/>
      <line x1="${cx - 26 * s}" y1="${gY - 4 * s}" x2="${cx}" y2="${pivotY}" stroke="${INK}" stroke-width="${2.0 * s}"/>
      <line x1="${cx + 26 * s}" y1="${gY - 4 * s}" x2="${cx}" y2="${pivotY}" stroke="${INK}" stroke-width="${2.0 * s}"/>
      <circle cx="${cx}" cy="${pivotY}" r="${6 * s}" fill="#8b7d6b" stroke="${INK}" stroke-width="${1.8 * s}"/>
    </svg>`,
    pivotRelY: pivotY / targetH,
  };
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
      <rect x="${cx - 7 * s}" y="${h * 0.76}" width="${14 * s}" height="${h * 0.21}" rx="${2 * s}" fill="#3d3832" stroke="${INK}" stroke-width="${1.6 * s}"/>
      <rect x="${cx - 3 * s}" y="${h * 0.22}" width="${6 * s}" height="${h * 0.56}" fill="#413b35" stroke="${INK}" stroke-width="${1.4 * s}"/>
      <ellipse cx="${cx}" cy="${h * 0.17}" rx="${10 * s}" ry="${12 * s}" fill="#f0e7cf" stroke="${INK}" stroke-width="${1.8 * s}"/>
      <path d="M${cx - 11 * s},${h * 0.12} L${cx},${h * 0.05} L${cx + 11 * s},${h * 0.12} Z" fill="#3b352f" stroke="${INK}" stroke-width="${1.6 * s}"/>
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
    <rect x="${w * 0.18}" y="${h * 0.20}" width="${10 * s}" height="${h * 0.78}" rx="${1.5 * s}" fill="#7c6248" stroke="${INK}" stroke-width="${1.9 * s}"/>
    <polygon points="${w * 0.05},${h * 0.21} ${w * 0.88},${h * 0.21} ${w * 0.98},${h * 0.335} ${w * 0.88},${h * 0.46} ${w * 0.05},${h * 0.46}" fill="#ece2cd" stroke="${INK}" stroke-width="${2.0 * s}"/>
    <text x="${w * 0.46}" y="${h * 0.345}" text-anchor="middle" dominant-baseline="middle" font-family="Space Grotesk, Helvetica Neue, Arial, sans-serif" font-weight="700" font-size="${(11.2 * s).toFixed(1)}" letter-spacing="${(0.4 * s).toFixed(2)}" fill="#2e241b">HUBBARD CREEK</text>
    <rect x="${w * 0.12}" y="${h * 0.49}" width="${w * 0.62}" height="${h * 0.16}" rx="${2 * s}" fill="#d9cbb0" stroke="${INK}" stroke-width="${1.8 * s}"/>
    <text x="${w * 0.43}" y="${h * 0.575}" text-anchor="middle" dominant-baseline="middle" font-family="JetBrains Mono, Menlo, monospace" font-weight="600" font-size="${(10.0 * s).toFixed(1)}" fill="#2b2118">US-180 W · 6 MI</text>
  </svg>`;
}

/** Draw utility poles & crisp fine catenary wires into a cropped SVG region (avoids 24576px SVG buffer!). */
function buildPolesAndWiresSvg(xOff, yOff, rw, rh, poles, wireScale) {
  const parts = [];
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    const sag = 20 + (poles.length - i) * 7;
    for (const off of [-0.4, 0.4]) {
      const x1 = a.x - xOff + off * a.armW, y1 = a.topY - yOff + a.armOff;
      const x2 = b.x - xOff + off * b.armW, y2 = b.topY - yOff + b.armOff;
      parts.push(`<path d="M${x1},${y1} Q${(x1 + x2) * 0.5},${(y1 + y2) * 0.5 + sag} ${x2},${y2}" fill="none" stroke="${INK}" stroke-width="${(1.85 * wireScale).toFixed(2)}" opacity="0.80"/>`);
    }
  }
  for (const p of poles) {
    parts.push(
      `<rect x="${p.x - xOff - p.thick * 0.5}" y="${p.topY - yOff}" width="${p.thick}" height="${p.botY - p.topY}" fill="#65503e" stroke="${INK}" stroke-width="${(1.5 * wireScale).toFixed(2)}"/>`,
      `<rect x="${p.x - xOff - p.armW * 0.5}" y="${p.topY - yOff + p.armOff - 3 * wireScale}" width="${p.armW}" height="${6 * wireScale}" fill="#65503e" stroke="${INK}" stroke-width="${(1.3 * wireScale).toFixed(2)}"/>`
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${rw}" height="${rh}" viewBox="0 0 ${rw} ${rh}">${parts.join('')}</svg>`;
}

/** Opaque road-free prairie grass wash across startY..h with smooth straight-alpha top ramp. */
async function buildPaintedLowerPrairie(w, h, startY, samplePaths) {
  const strips = [];
  for (const p of samplePaths) {
    const { data, info } = await sharp(path.join(RAW_DIR, p)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const cropW = Math.round(info.width * 0.44);
    const cropL = Math.round(info.width * 0.54);
    const bandH = Math.round(info.height * 0.24);
    const band = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .extract({ left: cropL, top: info.height - bandH - 18, width: cropW, height: bandH })
      .blur(0.55)
      .raw()
      .toBuffer({ resolveWithObject: true });
    strips.push(band);
  }

  // Generate at 4096-wide tileable loop then repeat smoothly across W (6× faster at 24576px!)
  const unitW = Math.min(w, 4096);
  const washTopY = Math.max(0, startY - 90);
  const rgbUnit = new Uint8Array(unitW * h * 4);
  for (let y = washTopY; y < h; y++) {
    const t = Math.min(1, Math.max(0, (y - washTopY) / Math.max(1, h - washTopY)));
    const r = Math.round(220 - t * 24), g = Math.round(196 - t * 24), b = Math.round(150 - t * 22);
    for (let x = 0; x < unitW; x++) {
      const i = (y * unitW + x) * 4;
      rgbUnit[i] = r; rgbUnit[i + 1] = g; rgbUnit[i + 2] = b; rgbUnit[i + 3] = 255;
    }
  }

  const tileW = 1024, tileH = 440;
  const stripH = h - startY;
  if (stripH > 0) {
    for (let row = 0; row < Math.ceil((stripH + 90) / (tileH * 0.62)); row++) {
      const dy = Math.max(0, startY - 88 + Math.round(row * tileH * 0.62));
      const count = Math.ceil(unitW / (tileW * 0.70)) + 1;
      for (let col = 0; col < count; col++) {
        const src = strips[(row * 3 + col) % strips.length];
        let pipe = sharp(src.data, { raw: { width: src.info.width, height: src.info.height, channels: 4 } })
          .resize(tileW, tileH, { fit: 'cover' });
        if ((row + col) % 2 === 1) pipe = pipe.flop();
        if ((row + col * 2) % 3 === 0) pipe = pipe.flip();
        const buf = await pipe.raw().toBuffer({ resolveWithObject: true });
        const dxBase = Math.round(col * tileW * 0.70 - (row % 2) * 340);
        for (let sy = 0; sy < tileH; sy++) {
          const y = dy + sy;
          if (y < washTopY || y >= h) continue;
          const fy = Math.min(1, sy / 90, (tileH - 1 - sy) / 90);
          for (let sx = 0; sx < tileW; sx++) {
            const x = ((dxBase + sx) % unitW + unitW) % unitW;
            const fx = Math.min(1, sx / 140, (tileW - 1 - sx) / 140);
            const alpha = fy * fx * (fy * fx) * 0.72;
            if (alpha < 0.01) continue;
            const si = (sy * tileW + sx) * 4;
            const di = (y * unitW + x) * 4;
            rgbUnit[di] = Math.round(rgbUnit[di] * (1 - alpha) + buf.data[si] * alpha);
            rgbUnit[di + 1] = Math.round(rgbUnit[di + 1] * (1 - alpha) + buf.data[si + 1] * alpha);
            rgbUnit[di + 2] = Math.round(rgbUnit[di + 2] * (1 - alpha) + buf.data[si + 2] * alpha);
          }
        }
      }
    }
  }

  const out = new Uint8Array(w * h * 4);
  for (let y = washTopY; y < h; y++) {
    const f = y < startY ? Math.min(1, (y - washTopY) / Math.max(1, startY - washTopY)) : 1;
    const smoothA = Math.round(255 * f * f * (3 - 2 * f));
    for (let x = 0; x < w; x++) {
      const si = (y * unitW + (x % unitW)) * 4;
      const di = (y * w + x) * 4;
      out[di] = rgbUnit[si];
      out[di + 1] = rgbUnit[si + 1];
      out[di + 2] = rgbUnit[si + 2];
      out[di + 3] = smoothA;
    }
  }
  return out;
}

/**
 * Extract owner's original Scout & Theo likeness using a razor-clean solid polygon matte
 * (100% opaque hind legs & paws, ZERO chartreuse belly grass, harmonized ink warmth).
 */
async function loadOwnerScoutTheoCutout() {
  const { data, info } = await sharp('public/images/sunroom/breckenridge-360-uhd.webp')
    .extract({ left: 3260, top: 690, width: 490, height: 320 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;

  const scoutPoly = [
    [214,44],[234,33],[252,36],[268,38],[284,36],[301,52],[299,66],[290,68],[293,76],
    [314,96],[352,102],[404,96],[434,94],[456,108],[472,132],[488,160],[489,179],[468,158],
    [455,142],[464,172],[478,202],[486,230],[483,252],[466,261],[456,255],[459,241],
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
      <polygon points="${toPts(slabPoly)}" fill="rgba(255,255,255,0.88)" filter="url(#slab)"/>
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
async function buildPosterWebp(masterRgba, mw, mh, centerFracX, cropFracW, outPath, skyTopRgb, skyBotRgb) {
  const cw = Math.round(mw * cropFracW);
  const ch = Math.round((cw * 9) / 16);
  const cx = Math.round(mw * centerFracX);
  const x0 = Math.floor(cx - cw * 0.5);
  const y0 = Math.max(0, Math.round(mh * 0.14));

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
    .webp({ quality: 82, effort: 5 })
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
  const oakRaw = await loadKeyedTrimmed('west-live-oak-a.png', { borderLumMin: 236, borderChromaMax: 26, softFeatherBand: 24, keyInteriorHoles: true, holeLumMin: 244, holeChromaMax: 14, minHoleArea: 3, stripTinyIslands: 18 });
  const barnRaw = await loadKeyedTrimmed('north-red-barn.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 32 });
  const burchRaw = await loadKeyedTrimmed('ssw-burch-hotel.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 32 });
  const longhornRaw = await loadKeyedTrimmed('north-longhorns.png', { borderLumMin: 240, borderChromaMax: 22, softFeatherBand: 16, keyInteriorHoles: false, stripTinyIslands: 24 });
  const scoutTheoRaw = await loadOwnerScoutTheoCutout();

  const northTerr = await loadKeyedFull('north-ranch-terrain.png', { borderLumMin: 240, borderChromaMax: 20, softFeatherBand: 18, keyInteriorHoles: false, stripTinyIslands: 40, floodFromBottom: false }, 22);
  const eastTerr = await loadKeyedFull('east-sunrise-terrain.png', { borderLumMin: 240, borderChromaMax: 20, softFeatherBand: 18, keyInteriorHoles: false, stripTinyIslands: 40, floodFromBottom: false }, 22);
  const dtTerr = await loadKeyedFull('west-downtown-terrain.png', { borderLumMin: 240, borderChromaMax: 20, softFeatherBand: 18, keyInteriorHoles: false, stripTinyIslands: 40, floodFromBottom: false }, 22);
  const nwTerr = await loadKeyedFull('west-nw-terrain-reservoir.png', { borderLumMin: 240, borderChromaMax: 20, softFeatherBand: 18, keyInteriorHoles: false, stripTinyIslands: 40, floodFromBottom: false }, 22);

  // 1. Continuous road-free lower prairie (-15°..-45°)
  const horizonBotY = Math.round(altToY(-15));
  console.log('1. Painting lower foreground prairie (-15°..-45°)...');
  const lowerPrairie = await buildPaintedLowerPrairie(W, H, horizonBotY, ['west-downtown-terrain.png', 'east-sunrise-terrain.png']);
  blitOver(canvas, W, H, lowerPrairie, W, H, 0, 0, false);

  const placeTerrain = async (plate, startAz, spanDeg, bottomAlt, fadeLeftDeg, fadeRightDeg, flop = false) => {
    const tw = Math.round(spanDeg * pxPerDegX);
    // Keep terrain height proportional to altitude span; `fit: 'fill'` prevents sharp's default 'cover' crop!
    const targetH = Math.round((plate.h / plate.w) * (spanDeg * 22.76));
    let p = sharp(plate.rgba, { raw: { width: plate.w, height: plate.h, channels: 4 } }).resize(tw, targetH, { fit: 'fill' });
    if (flop) p = p.flop();
    const buf = await p.raw().toBuffer({ resolveWithObject: true });
    const oy = Math.round(altToY(bottomAlt) - targetH);
    blitTerrainBand(canvas, W, H, buf.data, tw, targetH, Math.round(azToX(startAz)), oy, Math.round(fadeLeftDeg * pxPerDegX), Math.round(fadeRightDeg * pxPerDegX), true);
  };

/** Build 2 distinct hand-painted watercolor tree/scrub plates straight from real painted foliage (ZERO flat SVG blobs!). */
async function buildPaintedTreeVariants(oakRaw, nwRaw) {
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
      if (nwRaw && sCanvas[i + 3] > 0 && y > sh - 8) {
        sCanvas[i + 3] = Math.round(sCanvas[i + 3] * (sh - 1 - y) / 7);
      }
    }
  }
  return {
    pecan: { rgba: pCanvas, w: pw, h: ph },
    scrub: { rgba: sCanvas, w: sw, h: sh },
  };
}

  console.log('2. Assembling 360° horizon ring (zero NW double-exposure, zero floating Lake Daniel)...');
  // Consistent 92° base spans across ALL 360° so horizon ridge heights match seamlessly (ZERO step behind windmill!)
  await placeTerrain(dtTerr, 348, 92, -17.0, 10, 10, true);
  await placeTerrain(dtTerr, 60, 92, -17.1, 10, 10, false);
  await placeTerrain(dtTerr, 132, 92, -17.2, 10, 10, true);
  await placeTerrain(dtTerr, 204, 88, -17.2, 10, 12, false);
  // Single clean un-mirrored US-180 East sunrise road centered straight at 90°
  await placeTerrain(eastTerr, 34, 112, -16.8, 22, 22, false);
  // Clean NW Hubbard Creek Reservoir + Callahan Divide mesas (282°..348° — zero dtTerr road underneath!)
  await placeTerrain(nwTerr, 282, 66, -17.2, 8, 6, false);
  // North Ranch centered at 0° (340°..399°)
  await placeTerrain(northTerr, 340, 59, -17.0, 6, 18, false);

  // Hubbard Creek Reservoir calm slate-teal water mask across 292°..346° down to -22°
  for (let my = Math.floor(altToY(1.0) * 0.5); my < Math.floor(altToY(-22.0) * 0.5); my++) {
    for (let mx = Math.floor(azToX(292) * 0.5); mx < Math.floor(azToX(346) * 0.5); mx++) {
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
  const { pecan, scrub } = await buildPaintedTreeVariants(oakRaw, nwTerr);

  // --- North Ranch (338°..26°) ---
  await placePlate(oakRaw, 338.5, -5.0, 10.5, { shadowAlpha: 0.22, porosityByte: 130 });
  const barnBox = await placePlate(barnRaw, 348.5, -5.5, 13.5, { shadowAlpha: 0.30, porosityByte: 185, normalGradient: 50 });
  addWindowGlow(canvas, W, H, mask, MW, MH, barnBox, 0.52, 0.56, 0.08, 0.14, 165, true);

  const wmPhysW = Math.round(4.6 * 68.27), wmPhysH = Math.round(18.0 * 68.27);
  const wmW = Math.round(4.6 * pxPerDegX), wmH = Math.round(18.0 * pxPerDegY);
  const wmData = buildWindmillTowerSvg(wmPhysW, wmPhysH);
  const wmBuf = await renderSvgPhysical(wmData.svg, wmW, wmH);
  const wmOx = Math.round(azToX(354.5) - wmW * 0.5), wmOy = Math.round(altToY(-5.8) - wmH);
  drawContactShadow(canvas, W, H, azToX(354.5), altToY(-5.6), wmW * 0.45, 7, 0.24, true);
  blitOver(canvas, W, H, wmBuf.data, wmW, wmH, wmOx, wmOy, true);
  stampOpaqueMask(mask, MW, MH, wmBuf.data, wmW, wmH, wmOx, wmOy, 0.5, 0.5, 55, 0, true);

  const pjPhysW = Math.round(6.8 * 68.27), pjPhysH = Math.round(9.0 * 68.27);
  const pjW = Math.round(6.8 * pxPerDegX), pjH = Math.round(9.0 * pxPerDegY);
  const pjData = buildPumpjackBaseSvg(pjPhysW, pjPhysH);
  const pjBuf = await renderSvgPhysical(pjData.svg, pjW, pjH);
  const pjOx = Math.round(azToX(12.2) - pjW * 0.5), pjOy = Math.round(altToY(-5.6) - pjH);
  drawContactShadow(canvas, W, H, azToX(12.2), altToY(-5.4), pjW * 0.46, 7, 0.26, true);
  blitOver(canvas, W, H, pjBuf.data, pjW, pjH, pjOx, pjOy, true);
  stampOpaqueMask(mask, MW, MH, pjBuf.data, pjW, pjH, pjOx, pjOy, 0.5, 0.5, 55, 0, true);

  await placePlate(longhornRaw, 25.5, -5.8, 10.6, { shadowAlpha: 0.24, porosityByte: 150 });

  // --- South Meadow: Scout, Theo, Oil Lantern & DISTINCT hand-painted native flora ---
  await placePlate(oakRaw, 166.5, -4.6, 13.0, { flop: true, shadowAlpha: 0.24, porosityByte: 130 });
  await placePlate(scrub, 195.5, -4.7, 11.4, { shadowAlpha: 0.22, porosityByte: 130 });
  await placePlate(scoutTheoRaw, 181.5, -12.6, 13.8, { shadow: false, porosityByte: 145 });

  const lanW = Math.round(2.1 * pxPerDegX), lanH = Math.round(5.8 * pxPerDegY);
  const { svg: lanSvg, lampRel } = buildOilLanternPostSvg(144, 444);
  const lanBuf = await renderSvgPhysical(lanSvg, lanW, lanH);
  const lanOx = Math.round(azToX(174.2) - lanW * 0.5), lanOy = Math.round(altToY(-10.8) - lanH);
  blitOver(canvas, W, H, lanBuf.data, lanW, lanH, lanOx, lanOy, true);
  stampOpaqueMask(mask, MW, MH, lanBuf.data, lanW, lanH, lanOx, lanOy, 0.5, 0.5, 155, 0, true);
  paintMaskCircle(mask, MW, MH, Math.floor((lanOx + lampRel.x * lanW) * 0.5), Math.floor((lanOy + lampRel.y * lanH) * 0.5), 22, 255, true);

  // --- SSW Burch Hotel & Open Texas Approach (NO duplicated Walker St clone!) ---
  const burchBox = await placePlate(burchRaw, 208.0, -4.6, 15.0, { shadowAlpha: 0.34, porosityByte: 198, normalGradient: 74 });
  // Pixel-measured SINGLE glass panes from burch-trim-grid.png (lumMax=118 keeps limestone piers 100% dark!)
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
  const bSignPhysW = Math.round(4.6 * 68.27), bSignPhysH = Math.round(7.4 * 68.27);
  const bSignW = Math.round(4.6 * pxPerDegX), bSignH = Math.round(7.4 * pxPerDegY);
  const bSignData = buildBurchSignSvg(bSignPhysW, bSignPhysH);
  const bSignBuf = await renderSvgPhysical(bSignData.svg, bSignW, bSignH);
  const bSignOx = Math.round(azToX(208.0) - bSignW * 0.5);
  const bSignOy = Math.round(burchBox.oy + burchBox.h * 0.052 - bSignH);
  blitOver(canvas, W, H, bSignBuf.data, bSignW, bSignH, bSignOx, bSignOy, true);
  stampOpaqueMask(mask, MW, MH, bSignBuf.data, bSignW, bSignH, bSignOx, bSignOy, 0.5, 0.5, 55, 0, true);

  // Open SW approach with painted pecan & low scrub cluster (zero cartoon blobs, zero cloned Walker St!)
  await placePlate(pecan, 232.0, -4.7, 10.6, { shadowAlpha: 0.22, porosityByte: 130 });
  await placePlate(scrub, 250.5, -4.7, 10.0, { flop: true, shadowAlpha: 0.20, porosityByte: 125 });

  // --- West Downtown & NW Hubbard Creek (native 68.27 px/deg hero clarity!) ---
  const shopsBox = await placePlate(shopsRaw, 263.2, -4.5, 11.0, { shadowAlpha: 0.30, normalGradient: 72, porosityByte: 205 });
  const chBox = await placePlate(courthouseRaw, 274.5, -4.6, 16.5, { shadowAlpha: 0.32, normalGradient: 82, porosityByte: 195 });
  addWindowGlow(canvas, W, H, mask, MW, MH, chBox, 0.145, 0.415, 0.048, 0.12, 235, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, chBox, 0.608, 0.398, 0.052, 0.12, 225, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, chBox, 0.688, 0.592, 0.050, 0.12, 240, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, chBox, 0.375, 0.620, 0.075, 0.15, 200, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, shopsBox, 0.245, 0.315, 0.068, 0.15, 230, true, 145);
  addWindowGlow(canvas, W, H, mask, MW, MH, shopsBox, 0.712, 0.355, 0.068, 0.15, 220, true, 145);
  await placePlate(oakRaw, 283.4, -4.2, 9.2, { flop: true, shadowAlpha: 0.22, porosityByte: 130 });

  const dPhysW = Math.round(5.4 * 68.27), dPhysH = Math.round(19.5 * 68.27);
  const dW = Math.round(5.4 * pxPerDegX), dH = Math.round(19.5 * pxPerDegY);
  const { svg: dSvg, beaconRel } = buildDerrickSvg(dPhysW, dPhysH);
  const dBuf = await renderSvgPhysical(dSvg, dW, dH);
  const dOx = Math.round(azToX(288.2) - dW * 0.5), dOy = Math.round(altToY(-5.1) - dH);
  drawContactShadow(canvas, W, H, azToX(288.2), altToY(-5.0), dW * 0.48, 11, 0.30, true);
  blitOver(canvas, W, H, dBuf.data, dW, dH, dOx, dOy, true);
  stampOpaqueMask(mask, MW, MH, dBuf.data, dW, dH, dOx, dOy, 0.5, 0.5, 55, 0, true);
  paintMaskCircle(mask, MW, MH, Math.floor((dOx + beaconRel.x * dW) * 0.5), Math.floor((dOy + beaconRel.y * dH) * 0.5), 11, 255, true);

  const wtPhysW = Math.round(6.2 * 68.27), wtPhysH = Math.round(16.8 * 68.27);
  const wtW = Math.round(6.2 * pxPerDegX), wtH = Math.round(16.8 * pxPerDegY);
  const wtBuf = await renderSvgPhysical(buildWaterTowerSvg(wtPhysW, wtPhysH), wtW, wtH);
  const wtOx = Math.round(azToX(294.4) - wtW * 0.5), wtOy = Math.round(altToY(-4.2) - wtH);
  drawContactShadow(canvas, W, H, azToX(294.4), altToY(-4.0), wtW * 0.42, 7, 0.18, true);
  blitOver(canvas, W, H, wtBuf.data, wtW, wtH, wtOx, wtOy, true);
  stampOpaqueMask(mask, MW, MH, wtBuf.data, wtW, wtH, wtOx, wtOy, 0.5, 0.5, 55, 0, true);

  const slW = Math.round(2.0 * pxPerDegX), slH = Math.round(6.0 * pxPerDegY);
  const { svg: slSvg, globeRel } = buildStreetlampSvg(138, 456);
  const slBuf = await renderSvgPhysical(slSvg, slW, slH);
  const slOx = Math.round(azToX(268.3) - slW * 0.5), slOy = Math.round(altToY(-4.6) - slH);
  blitOver(canvas, W, H, slBuf.data, slW, slH, slOx, slOy, true);
  stampOpaqueMask(mask, MW, MH, slBuf.data, slW, slH, slOx, slOy, 0.5, 0.5, 55, 0, true);
  paintMaskCircle(mask, MW, MH, Math.floor((slOx + globeRel.x * slW) * 0.5), Math.floor((slOy + globeRel.y * slH) * 0.5), 18, 255, true);

  const sgW = Math.round(6.5 * pxPerDegX), sgH = Math.round(4.4 * pxPerDegY);
  const sgBuf = await renderSvgPhysical(buildRoadSignSvg(444, 336), sgW, sgH);
  const sgOx = Math.round(azToX(292.6) - sgW * 0.25), sgOy = Math.round(altToY(-5.8) - sgH);
  blitOver(canvas, W, H, sgBuf.data, sgW, sgH, sgOx, sgOy, true);
  stampOpaqueMask(mask, MW, MH, sgBuf.data, sgW, sgH, sgOx, sgOy, 0.5, 0.5, 165, 0, true);

  // NW utility poles rendered at physical proportions (1:1 crisp circular sag & balanced arms!)
  const pAz0 = 297.5, pAz1 = 312.5, pAlt0 = 7.0, pAlt1 = -6.5;
  const pPhysW = Math.round((pAz1 - pAz0) * 68.27), pPhysH = Math.round((pAlt0 - pAlt1) * 68.27);
  const pToX = (az) => (az - pAz0) * 68.27;
  const pToY = (alt) => (pAlt0 - alt) * 68.27;
  const poleSvg = buildPolesAndWiresSvg(0, 0, pPhysW, pPhysH, [
    { x: pToX(298.8), topY: pToY(5.6), botY: pToY(-5.6), armW: 108, thick: 18, armOff: 21 },
    { x: pToX(303.6), topY: pToY(4.2), botY: pToY(-5.0), armW: 84, thick: 14.4, armOff: 15 },
    { x: pToX(307.9), topY: pToY(3.1), botY: pToY(-4.5), armW: 66, thick: 11.4, armOff: 12 },
    { x: pToX(311.2), topY: pToY(2.2), botY: pToY(-4.2), armW: 48, thick: 9.0, armOff: 12 },
  ], 2.2);
  const poleDstW = Math.round((pAz1 - pAz0) * pxPerDegX);
  const poleDstH = Math.round((pAlt0 - pAlt1) * pxPerDegY);
  const polesBuf = await renderSvgPhysical(poleSvg, poleDstW, poleDstH);
  blitOver(canvas, W, H, polesBuf.data, poleDstW, poleDstH, Math.floor(azToX(pAz0)), Math.floor(altToY(pAlt0)), false);
  stampOpaqueMask(mask, MW, MH, polesBuf.data, poleDstW, poleDstH, Math.floor(azToX(pAz0)), Math.floor(altToY(pAlt0)), 0.5, 0.5, 150, 0, false);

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

  // HTML LCP / no-JS poster (1280×720 <= 180 KiB)
  const posterPath = path.join(OUT_DIR, 'town-poster-v2.webp');
  const posterBytes = await buildPosterWebp(
    ovBuf,
    4096,
    1024,
    290 / 360,
    92 / 360,
    posterPath,
    [136, 178, 224],
    [244, 214, 178]
  );

  // Compute ALL manifest anchors programmatically from exact pixel positions!
  const anchors = {
    northWindmill: {
      azDeg: 354.5,
      hubAltDeg: +yToAlt(wmOy + wmData.hubRelY * wmH).toFixed(2),
      radiusDeg: 3.1,
    },
    northPumpjack: {
      azDeg: 12.2,
      pivotAltDeg: +yToAlt(pjOy + pjData.pivotRelY * pjH).toFixed(2),
      spanDeg: 5.0,
    },
    burchSign: {
      azDeg: 208.0,
      altDeg: +yToAlt(bSignOy + bSignData.letterRelY * bSignH).toFixed(2),
      heightDeg: +(bSignData.letterHeightFrac * 7.4).toFixed(2),
    },
  };

  // Remove obsolete single-file 8192×2048 master if present so repo stays lean
  for (const oldFile of ['town-albedo-v2.webp', 'town-mask-v2.png']) {
    const p = path.join(OUT_DIR, oldFile);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const manifest = {
    version: 'v2-town-tiled-6x4k-1',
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

  const nwTerr = await loadKeyedFull('west-nw-terrain-reservoir.png', { borderLumMin: 240, borderChromaMax: 20, softFeatherBand: 18, keyInteriorHoles: false, stripTinyIslands: 40, floodFromBottom: false });
  const lowerPrairie = await buildPaintedLowerPrairie(W, H, Math.round(altToY(-11.5)), ['west-nw-terrain-reservoir.png', 'west-downtown-terrain.png']);
  blitOver(canvas, W, H, lowerPrairie, W, H, 0, 0, false);

  // Align left/right wings and center bay to a SINGLE unified horizon elevation (ZERO fuzzy sky overhang!)
  const wingW = Math.round(W * 0.34);
  const wingH = Math.round((nwTerr.h / nwTerr.w) * wingW);
  const centerCropW = Math.round(W * 0.72);
  const centerCropH = Math.round((nwTerr.h / nwTerr.w) * centerCropW);
  const baseBotY = Math.round(altToY(-17.5));
  // Align horizon crests seamlessly rather than stacking mismatched raw tops
  const cOy = Math.round(baseBotY - centerCropH * 0.78);
  const wOy = Math.round(baseBotY - wingH - 12);

  const leftWing = await sharp(nwTerr.rgba, { raw: { width: nwTerr.w, height: nwTerr.h, channels: 4 } }).resize(wingW, wingH).raw().toBuffer({ resolveWithObject: true });
  const rightWing = await sharp(nwTerr.rgba, { raw: { width: nwTerr.w, height: nwTerr.h, channels: 4 } }).resize(wingW, wingH).flop().raw().toBuffer({ resolveWithObject: true });
  const centerBuf = await sharp(nwTerr.rgba, { raw: { width: nwTerr.w, height: nwTerr.h, channels: 4 } }).resize(centerCropW, centerCropH).raw().toBuffer({ resolveWithObject: true });

  // Lay wings solidly edge-to-edge (zero fade to magenta on x=0 or x=W!), then blend center bay cleanly over the seam!
  blitTerrainBand(canvas, W, H, leftWing.data, wingW, wingH, 0, wOy, 0, 220, false, 100);
  blitTerrainBand(canvas, W, H, rightWing.data, wingW, wingH, W - wingW, wOy, 220, 0, false, 100);
  blitTerrainBand(canvas, W, H, centerBuf.data, centerCropW, centerCropH, Math.round((W - centerCropW) * 0.5), cOy, 260, 260, false, 140);

  // Remove stray outer semi-transparent sky wisps near left & right margins of Bridge Study matte
  // AND trim outer fade-in alpha so mesas meet left/right edges cleanly
  const bW = Math.round(W * 0.34);
  for (let y = 0; y < Math.round(altToY(0.5)); y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (canvas[i + 3] > 0 && canvas[i + 3] < 215 && (x < bW || x > W - bW)) {
        canvas[i + 3] = 0;
      }
    }
  }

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

  // Grounded limestone embankment abutment on the LEFT approach (0°..22°) + hand-inked US-180 Mile-Long Bridge deck!
  const bStartX = azToX(18), bStartY = altToY(-4.6);
  const bEndX = azToX(162), bEndY = altToY(-1.8);
  const deckParts = [];

  // Left highway earth-and-limestone embankment slope supporting left approach cleanly to edge of view!
  deckParts.push(
    `<path d="M0,${bStartY - 8} L${bStartX + 4},${bStartY - 7} L${bStartX + 8},${bStartY + 11} Q${bStartX * 0.55},${bStartY + 62} 0,${bStartY + 108} Z" fill="#c7b597" stroke="${INK}" stroke-width="1.8" stroke-opacity="0.72"/>`,
    `<path d="M0,${bStartY - 7} L${bStartX + 2},${bStartY - 6} L${bStartX + 2},${bStartY + 11} L0,${bStartY + 18} Z" fill="#d2c8b4" stroke="${INK}" stroke-width="1.8"/>`,
    `<line x1="0" y1="${bStartY - 16}" x2="${bStartX}" y2="${bStartY - 16}" stroke="#6c665c" stroke-width="2.0"/>`
  );

  // Also extend far right deck gracefully to right abutment edge (162°..180°)
  deckParts.push(
    `<path d="M${bEndX - 4},${bEndY - 3} L${W},${bEndY - 2} L${W},${bEndY + 6} L${bEndX - 4},${bEndY + 5} Z" fill="#d2c8b4" stroke="${INK}" stroke-width="1.6"/>`
  );

  const pierCount = 22;
  for (let i = 0; i <= pierCount; i++) {
    const t = i / pierCount;
    const x = bStartX + (bEndX - bStartX) * t;
    const topY = bStartY + (bEndY - bStartY) * t;
    const pierH = Math.max(18, 92 * (1 - t * 0.58));
    const pw = Math.max(4, 14 * (1 - t * 0.62));
    // Skip first pier hidden cleanly inside embankment abutment
    if (i === 0) continue;
    deckParts.push(
      `<rect x="${x - pw * 0.5}" y="${topY + 5}" width="${pw}" height="${pierH}" fill="#b3aa98" stroke="${INK}" stroke-width="1.3"/>`,
      `<rect x="${x - pw * 0.68}" y="${topY + 3}" width="${pw * 1.36}" height="${Math.max(4, 8 * (1 - t * 0.5))}" fill="#c6bda9" stroke="${INK}" stroke-width="1.2"/>`,
      t >= 0.44
        ? `<ellipse cx="${x}" cy="${topY + pierH + 6}" rx="${pw * 1.35}" ry="3.2" fill="#465e66" opacity="0.48"/>`
        : `<ellipse cx="${x}" cy="${topY + pierH + 6}" rx="${pw * 1.15}" ry="2.6" fill="#706149" opacity="0.32"/>`
    );
  }
  for (let i = 0; i <= 54; i++) {
    const t = i / 54;
    const x = bStartX + (bEndX - bStartX) * t;
    const y = bStartY + (bEndY - bStartY) * t;
    deckParts.push(`<line x1="${x}" y1="${y - 6}" x2="${x}" y2="${y - 16 + t * 6}" stroke="${INK}" stroke-width="${Math.max(0.9, 1.8 * (1 - t * 0.5))}"/>`);
  }
  deckParts.push(
    `<polygon points="${bStartX},${bStartY - 7} ${bEndX},${bEndY - 3} ${bEndX},${bEndY + 5} ${bStartX},${bStartY + 12}" fill="#d2c8b4" stroke="${INK}" stroke-width="2.0"/>`,
    `<line x1="${bStartX}" y1="${bStartY + 3}" x2="${bEndX}" y2="${bEndY + 1}" stroke="#9a907d" stroke-width="2.0"/>`,
    `<line x1="${bStartX}" y1="${bStartY - 16}" x2="${bEndX}" y2="${bEndY - 8}" stroke="#6c665c" stroke-width="2.0"/>`,
    `<line x1="${bStartX}" y1="${bStartY - 16}" x2="${bEndX}" y2="${bEndY - 8}" stroke="${INK}" stroke-width="1.15"/>`
  );
  const bridgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${deckParts.join('')}</svg>`;
  const bridgeBuf = await sharp(Buffer.from(bridgeSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  blitOver(canvas, W, H, bridgeBuf.data, W, H, 0, 0, false);
  stampOpaqueMask(mask, MW, MH, bridgeBuf.data, W, H, 0, 0, 0.5, 0.5, 180, 0, false);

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
    version: 'v2-bridge-2',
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
      startAzDeg: 18,
      startAltDeg: -4.6,
      endAzDeg: 162,
      endAltDeg: -1.8,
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
  await buildTown360();
  await buildBridgeStudy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
