/**
 * Phase 2 Visual Proof-of-Quality Asset Builder
 * Assembles the West & Northwest Breckenridge sweep (248°–340° = 92° wide, +30° to -16° alt)
 * at 4096×2048 master resolution (~44.5 px/deg uniform; hero plates >= 60 px/deg native detail).
 *
 * Outputs:
 *   - public/images/sunroom/v2/west-demo-albedo.webp   (clean edge-bled RGBA color atlas)
 *   - public/images/sunroom/v2/west-demo-mask.png      (R=emissive, G=water, B=normalX, A=porosity)
 *   - public/images/sunroom/v2/west-demo-manifest.json
 *   - Diagnostic raw matte sheets under scratch dir (when --debug-out=<dir> is passed)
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

const AZ_MIN = 248;
const AZ_SPAN = 92; // 248°..340°
const TOP_ALT = 30;
const BOT_ALT = -16; // below -16° seamlessly covered by shader apron to -89°
const W = 4096;
const H = 2048;

const pxPerDegX = W / AZ_SPAN; // 44.52 px/deg
const pxPerDegY = H / (TOP_ALT - BOT_ALT); // 44.52 px/deg (exact 1:1 isotropic!)
const azToX = (az) => (az - AZ_MIN) * pxPerDegX;
const altToY = (alt) => (TOP_ALT - alt) * pxPerDegY;

const RAW_DIR = 'assets/sunroom/v2/raw';
const OUT_DIR = 'public/images/sunroom/v2';
fs.mkdirSync(OUT_DIR, { recursive: true });

const debugArg = process.argv.find((a) => a.startsWith('--debug-out='));
const DEBUG_DIR = debugArg ? debugArg.split('=')[1] : null;
if (DEBUG_DIR) fs.mkdirSync(DEBUG_DIR, { recursive: true });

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
  return {
    rgba: cropped.data,
    w: cropped.info.width,
    h: cropped.info.height,
  };
}

async function loadKeyedFull(filename, opts = {}) {
  const { data, info } = await sharp(path.join(RAW_DIR, filename))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const keyed = keyWhiteBackground(data, info.width, info.height, opts);
  return { rgba: keyed, w: info.width, h: info.height };
}

/** Simple seeded jittered ink helper for hand-drawn walnut-ink vector elements. */
function buildDerrickSvg(targetW, targetH) {
  const cx = targetW * 0.5;
  const topW = targetW * 0.14;
  const botW = targetW * 0.68;
  const yTop = targetH * 0.08;
  const yBot = targetH * 0.94;
  const tiers = 9;
  const ink = '#3b2b20';
  const steelFill = '#5a6357';
  const lines = [];

  const xLeftAt = (t) => cx - (topW + (botW - topW) * Math.pow(t, 1.08)) * 0.5;
  const xRightAt = (t) => cx + (topW + (botW - topW) * Math.pow(t, 1.08)) * 0.5;
  const yAt = (t) => yTop + (yBot - yTop) * t;

  // Concrete footing piers
  lines.push(
    `<rect x="${xLeftAt(1) - 10}" y="${yBot - 2}" width="22" height="${targetH * 0.055}" rx="1.5" fill="#c7bba6" stroke="${ink}" stroke-width="2.2"/>`,
    `<rect x="${xRightAt(1) - 12}" y="${yBot - 2}" width="22" height="${targetH * 0.055}" rx="1.5" fill="#c7bba6" stroke="${ink}" stroke-width="2.2"/>`,
    `<rect x="${cx - 12}" y="${yBot - 1}" width="24" height="${targetH * 0.045}" rx="1.5" fill="#b8ac98" stroke="${ink}" stroke-width="2"/>`
  );

  // Open steel lattice truss (NO translucent polygon wash — crisp sky shows cleanly through every bay!)

  // Cross bracing & girts
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const t1 = (i + 1) / tiers;
    const xl0 = xLeftAt(t0), xr0 = xRightAt(t0), y0 = yAt(t0);
    const xl1 = xLeftAt(t1), xr1 = xRightAt(t1), y1 = yAt(t1);
    const sw = 1.6 + t1 * 1.4;
    lines.push(`<line x1="${xl0}" y1="${y0}" x2="${xr0}" y2="${y0}" stroke="${steelFill}" stroke-width="${sw + 1.0}"/>`);
    lines.push(`<line x1="${xl0}" y1="${y0}" x2="${xr0}" y2="${y0}" stroke="${ink}" stroke-width="${sw * 0.72}"/>`);
    lines.push(`<line x1="${xl0}" y1="${y0}" x2="${xr1}" y2="${y1}" stroke="${steelFill}" stroke-width="${sw * 0.85}"/>`);
    lines.push(`<line x1="${xr0}" y1="${y0}" x2="${xl1}" y2="${y1}" stroke="${steelFill}" stroke-width="${sw * 0.85}"/>`);
    lines.push(`<line x1="${xl0}" y1="${y0}" x2="${xr1}" y2="${y1}" stroke="${ink}" stroke-width="${sw * 0.55}"/>`);
    lines.push(`<line x1="${xr0}" y1="${y0}" x2="${xl1}" y2="${y1}" stroke="${ink}" stroke-width="${sw * 0.55}"/>`);
  }

  // Slight rear back-plane legs for 3D truss feel
  lines.push(
    `<line x1="${cx - topW * 0.25}" y1="${yTop}" x2="${cx - botW * 0.22}" y2="${yBot}" stroke="#6f7568" stroke-width="2.2" opacity="0.72"/>`,
    `<line x1="${cx + topW * 0.25}" y1="${yTop}" x2="${cx + botW * 0.22}" y2="${yBot}" stroke="#6f7568" stroke-width="2.2" opacity="0.72"/>`
  );

  // Main outer lattice legs (double-stroke watercolor steel + walnut ink)
  lines.push(
    `<line x1="${xLeftAt(0)}" y1="${yTop}" x2="${xLeftAt(1)}" y2="${yBot}" stroke="${steelFill}" stroke-width="7.2" stroke-linecap="round"/>`,
    `<line x1="${xRightAt(0)}" y1="${yTop}" x2="${xRightAt(1)}" y2="${yBot}" stroke="${steelFill}" stroke-width="7.2" stroke-linecap="round"/>`,
    `<line x1="${xLeftAt(0)}" y1="${yTop}" x2="${xLeftAt(1)}" y2="${yBot}" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`,
    `<line x1="${xRightAt(0)}" y1="${yTop}" x2="${xRightAt(1)}" y2="${yBot}" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`
  );

  // Work balcony platform at ~32% height
  const platY = yAt(0.32);
  const platL = xLeftAt(0.32) - 12;
  const platR = xRightAt(0.32) + 12;
  lines.push(
    `<rect x="${platL}" y="${platY - 6}" width="${platR - platL}" height="9" fill="#6f6659" stroke="${ink}" stroke-width="2"/>`,
    `<line x1="${platL}" y1="${platY - 18}" x2="${platR}" y2="${platY - 18}" stroke="${ink}" stroke-width="1.6"/>`,
    `<line x1="${platL}" y1="${platY - 18}" x2="${platL}" y2="${platY - 6}" stroke="${ink}" stroke-width="1.6"/>`,
    `<line x1="${platR}" y1="${platY - 18}" x2="${platR}" y2="${platY - 6}" stroke="${ink}" stroke-width="1.6"/>`
  );

  // Crown block + gin pole + red aviation beacon housing
  const crownW = topW * 1.45;
  lines.push(
    `<rect x="${cx - crownW * 0.5}" y="${yTop - 10}" width="${crownW}" height="18" rx="1" fill="#4f564c" stroke="${ink}" stroke-width="2.3"/>`,
    `<path d="M${cx - crownW * 0.35},${yTop - 10} L${cx},${yTop - 30} L${cx + crownW * 0.35},${yTop - 10}" fill="none" stroke="${ink}" stroke-width="2.2"/>`,
    `<circle cx="${cx}" cy="${yTop - 34}" r="5.5" fill="#9c3f32" stroke="${ink}" stroke-width="1.8"/>`
  );

  // Small rusted engine shed at base
  lines.push(
    `<rect x="${xLeftAt(1) + 16}" y="${yBot - 28}" width="${botW * 0.42}" height="30" fill="#8b7d6b" stroke="${ink}" stroke-width="2"/>`,
    `<line x1="${xLeftAt(1) + 12}" y1="${yBot - 28}" x2="${xLeftAt(1) + 16 + botW * 0.42 + 4}" y2="${yBot - 35}" stroke="${ink}" stroke-width="2.4"/>`
  );

  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">${lines.join('')}</svg>`,
    beaconRel: { x: cx / targetW, y: (yTop - 34) / targetH },
  };
}

function buildWaterTowerSvg(targetW, targetH) {
  const cx = targetW * 0.5;
  const ink = '#3b2b20';
  const tankRx = targetW * 0.39;
  const tankRy = targetH * 0.165;
  const tankCy = targetH * 0.255;
  const bowlBotY = tankCy + tankRy * 1.16;
  const groundY = targetH * 0.945;

  const legXsTop = [-0.82, -0.45, -0.14, 0.14, 0.45, 0.82].map((f) => cx + f * tankRx * 0.92);
  const legXsBot = [-1.02, -0.58, -0.19, 0.19, 0.58, 1.02].map((f) => cx + f * tankRx * 0.96);

  const legElements = [];
  // Tension tie-rods (back X bracing)
  const bracingT = [0.0, 0.33, 0.66, 1.0];
  for (let i = 0; i < bracingT.length - 1; i++) {
    const t0 = bracingT[i], t1 = bracingT[i + 1];
    const y0 = bowlBotY + (groundY - bowlBotY) * t0;
    const y1 = bowlBotY + (groundY - bowlBotY) * t1;
    const xL0 = legXsTop[0] + (legXsBot[0] - legXsTop[0]) * t0;
    const xR0 = legXsTop[5] + (legXsBot[5] - legXsTop[5]) * t0;
    const xL1 = legXsTop[0] + (legXsBot[0] - legXsTop[0]) * t1;
    const xR1 = legXsTop[5] + (legXsBot[5] - legXsTop[5]) * t1;
    legElements.push(
      `<line x1="${xL0}" y1="${y0}" x2="${xR0}" y2="${y0}" stroke="#9aa6af" stroke-width="2.6"/>`,
      `<line x1="${xL0}" y1="${y0}" x2="${xR0}" y2="${y0}" stroke="${ink}" stroke-width="1.2"/>`,
      `<line x1="${xL0}" y1="${y0}" x2="${xR1}" y2="${y1}" stroke="#7e8b95" stroke-width="1.3" opacity="0.72"/>`,
      `<line x1="${xR0}" y1="${y0}" x2="${xL1}" y2="${y1}" stroke="#7e8b95" stroke-width="1.3" opacity="0.72"/>`
    );
  }
  // Central riser pipe
  legElements.push(
    `<rect x="${cx - 11}" y="${bowlBotY - 12}" width="22" height="${groundY - bowlBotY + 12}" fill="url(#riserGrad)" stroke="${ink}" stroke-width="2"/>`
  );
  // Outer tapered steel legs
  for (let i = 0; i < 6; i++) {
    const isOuter = i === 0 || i === 5;
    legElements.push(
      `<line x1="${legXsTop[i]}" y1="${tankCy + tankRy * 0.45}" x2="${legXsBot[i]}" y2="${groundY}" stroke="#c2cbd1" stroke-width="${isOuter ? 9 : 6.5}" stroke-linecap="round"/>`,
      `<line x1="${legXsTop[i]}" y1="${tankCy + tankRy * 0.45}" x2="${legXsBot[i]}" y2="${groundY}" stroke="${ink}" stroke-width="${isOuter ? 2.1 : 1.5}" stroke-linecap="round"/>`,
      `<rect x="${legXsBot[i] - 8}" y="${groundY - 3}" width="16" height="12" rx="1.5" fill="#c7bba6" stroke="${ink}" stroke-width="1.8"/>`
    );
  }

  // Classic Breckenridge cream/pale-slate cylindrical-hemisphere water tank (with subtle watercolor grain!)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">
    <defs>
      <linearGradient id="tankGrad" x1="0" y1="0" x2="1" y2="0.18">
        <stop offset="0%" stop-color="#f2ecdf"/>
        <stop offset="46%" stop-color="#e3e4df"/>
        <stop offset="80%" stop-color="#c4cac9"/>
        <stop offset="100%" stop-color="#a5afb2"/>
      </linearGradient>
      <linearGradient id="riserGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#e4dfd4"/>
        <stop offset="65%" stop-color="#bfc5c4"/>
        <stop offset="100%" stop-color="#96a0a2"/>
      </linearGradient>
      <filter id="paperGrain" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="3" seed="11" result="n"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.44  0 0 0 0 0.36  0 0 0 0 0.27  0 0 0 0.16 0" in="n" result="grain"/>
        <feComposite in="grain" in2="SourceAlpha" operator="in" result="clippedGrain"/>
        <feBlend in="SourceGraphic" in2="clippedGrain" mode="multiply"/>
      </filter>
    </defs>
    ${legElements.join('')}
    <!-- Roof finial -->
    <line x1="${cx}" y1="${tankCy - tankRy - 26}" x2="${cx}" y2="${tankCy - tankRy + 2}" stroke="${ink}" stroke-width="2.2"/>
    <circle cx="${cx}" cy="${tankCy - tankRy - 28}" r="4.0" fill="#c2c8c5" stroke="${ink}" stroke-width="1.6"/>
    <!-- Spheroid tank body with subtle watercolor grain -->
    <g filter="url(#paperGrain)">
    <ellipse cx="${cx}" cy="${tankCy}" rx="${tankRx}" ry="${tankRy}" fill="url(#tankGrad)" stroke="${ink}" stroke-width="2.2"/>
    <!-- Balcony catwalk ring -->
    <path d="M${cx - tankRx * 1.07},${tankCy + tankRy * 0.25} Q${cx},${tankCy + tankRy * 0.44} ${cx + tankRx * 1.07},${tankCy + tankRy * 0.25}" fill="none" stroke="#96a0a3" stroke-width="6.0"/>
    <path d="M${cx - tankRx * 1.07},${tankCy + tankRy * 0.25} Q${cx},${tankCy + tankRy * 0.44} ${cx + tankRx * 1.07},${tankCy + tankRy * 0.25}" fill="none" stroke="${ink}" stroke-width="1.8"/>
    <path d="M${cx - tankRx * 1.06},${tankCy + tankRy * 0.14} Q${cx},${tankCy + tankRy * 0.33} ${cx + tankRx * 1.06},${tankCy + tankRy * 0.14}" fill="none" stroke="${ink}" stroke-width="1.2"/>
    <!-- Subtle painted tank seam ring -->
    <path d="M${cx - tankRx * 0.94},${tankCy - tankRy * 0.32} Q${cx},${tankCy - tankRy * 0.18} ${cx + tankRx * 0.94},${tankCy - tankRy * 0.32}" fill="none" stroke="#7d8688" stroke-width="1.0" opacity="0.52"/>
    <!-- Per-glyph curved civic lettering hugging tank sphere contour (librsvg-safe, walnut-slate ink!) -->
    ${'BRECKENRIDGE'
      .split('')
      .map((ch, idx, arr) => {
        const u = (idx - (arr.length - 1) * 0.5) / ((arr.length - 1) * 0.5); // -1..+1
        const gx = cx + u * tankRx * 0.72;
        const gy = tankCy + 4 + (1 - u * u) * tankRy * 0.085;
        const rotDeg = -u * 5.2;
        return `<text x="${gx.toFixed(1)}" y="${gy.toFixed(1)}" text-anchor="middle" font-family="Space Grotesk, Helvetica Neue, Arial, sans-serif" font-weight="600" font-size="${Math.round(targetW * 0.068)}" fill="#3a332b" transform="rotate(${rotDeg.toFixed(2)} ${gx.toFixed(1)} ${gy.toFixed(1)})">${ch}</text>`;
      })
      .join('')}
    </g>
  </svg>`;

  return svg;
}

function buildRoadSignSvg(targetW, targetH) {
  const ink = '#3b2b20';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">
    <!-- Cedar signpost -->
    <rect x="${targetW * 0.18}" y="${targetH * 0.20}" width="11" height="${targetH * 0.78}" rx="1.5" fill="#7c6248" stroke="${ink}" stroke-width="2.1"/>
    <!-- Directional arrow plank toward NW Hubbard Creek -->
    <polygon points="${targetW * 0.08},${targetH * 0.22} ${targetW * 0.85},${targetH * 0.22} ${targetW * 0.96},${targetH * 0.34} ${targetW * 0.85},${targetH * 0.46} ${targetW * 0.08},${targetH * 0.46}" fill="#ece2cd" stroke="${ink}" stroke-width="2.4"/>
    <text x="${targetW * 0.48}" y="${targetH * 0.355}" text-anchor="middle" dominant-baseline="middle" font-family="Space Grotesk, Helvetica Neue, Arial, sans-serif" font-weight="700" font-size="14" letter-spacing="0.8" fill="#2e241b">HUBBARD CREEK</text>
    <!-- Sub-plank US-180 W -->
    <rect x="${targetW * 0.14}" y="${targetH * 0.49}" width="${targetW * 0.56}" height="${targetH * 0.15}" rx="2" fill="#d9cbb0" stroke="${ink}" stroke-width="2"/>
    <text x="${targetW * 0.42}" y="${targetH * 0.575}" text-anchor="middle" dominant-baseline="middle" font-family="JetBrains Mono, Menlo, monospace" font-weight="600" font-size="11.5" fill="#2b2118">US-180 W · 6 MI</text>
  </svg>`;
}

function buildStreetlampSvg(targetW, targetH) {
  const cx = targetW * 0.5;
  const ink = '#241c15';
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${targetW}" height="${targetH}" viewBox="0 0 ${targetW} ${targetH}">
      <rect x="${cx - 6}" y="${targetH * 0.88}" width="12" height="${targetH * 0.11}" rx="1.5" fill="#3b3630" stroke="${ink}" stroke-width="1.8"/>
      <rect x="${cx - 3}" y="${targetH * 0.22}" width="6" height="${targetH * 0.67}" fill="#332f2a" stroke="${ink}" stroke-width="1.6"/>
      <path d="M${cx - 9},${targetH * 0.24} Q${cx},${targetH * 0.18} ${cx + 9},${targetH * 0.24}" fill="#2b2622" stroke="${ink}" stroke-width="1.6"/>
      <ellipse cx="${cx}" cy="${targetH * 0.15}" rx="9" ry="12" fill="#e8e2d0" stroke="${ink}" stroke-width="1.8"/>
      <path d="M${cx - 10},${targetH * 0.08} Q${cx},${targetH * 0.02} ${cx + 10},${targetH * 0.08} Z" fill="#2e2924" stroke="${ink}" stroke-width="1.6"/>
    </svg>`,
    globeRel: { x: cx / targetW, y: 0.15 },
  };
}

function buildPolesAndWiresSvg(w, h, poleSpecs) {
  const ink = '#2f241b';
  const els = [];
  for (let i = 0; i < poleSpecs.length; i++) {
    const p = poleSpecs[i];
    const x = p.x;
    const topY = p.topY;
    const botY = p.botY;
    const armW = p.armW;
    els.push(
      `<line x1="${x}" y1="${topY}" x2="${x}" y2="${botY}" stroke="#6c5640" stroke-width="${p.thick}" stroke-linecap="round"/>`,
      `<line x1="${x}" y1="${topY}" x2="${x}" y2="${botY}" stroke="${ink}" stroke-width="${Math.max(1.2, p.thick * 0.28)}"/>`,
      `<rect x="${x - armW * 0.5}" y="${topY + p.armOff}" width="${armW}" height="${Math.max(3, p.thick * 0.65)}" rx="1" fill="#634f3b" stroke="${ink}" stroke-width="1.4"/>`
    );
    // Ceramic insulators
    for (const f of [-0.42, 0.42]) {
      els.push(`<circle cx="${x + armW * f}" cy="${topY + p.armOff - 1.5}" r="${Math.max(1.6, p.thick * 0.25)}" fill="#d4cfc4" stroke="${ink}" stroke-width="1"/>`);
    }
    if (i > 0) {
      const prev = poleSpecs[i - 1];
      for (const f of [-0.42, 0.42]) {
        const x0 = prev.x + prev.armW * f;
        const y0 = prev.topY + prev.armOff - 1.5;
        const x1 = x + armW * f;
        const y1 = topY + p.armOff - 1.5;
        const sag = 18 + Math.abs(x1 - x0) * 0.055;
        els.push(
          `<path d="M${x0},${y0} Q${(x0 + x1) * 0.5},${(y0 + y1) * 0.5 + sag} ${x1},${y1}" fill="none" stroke="${ink}" stroke-width="1.35" opacity="0.62"/>`
        );
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${els.join('')}</svg>`;
}

/** Alpha-over blend helper on raw RGBA Uint8Array buffers. */
function blitOver(dst, dstW, dstH, src, srcW, srcH, ox, oy) {
  for (let sy = 0; sy < srcH; sy++) {
    const dy = oy + sy;
    if (dy < 0 || dy >= dstH) continue;
    for (let sx = 0; sx < srcW; sx++) {
      const dx = ox + sx;
      if (dx < 0 || dx >= dstW) continue;
      const si = (sy * srcW + sx) * 4;
      const sa = src[si + 3] / 255;
      if (sa <= 0.004) continue;
      const di = (dy * dstW + dx) * 4;
      const da = dst[di + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0.001) continue;
      for (let c = 0; c < 3; c++) {
        dst[di + c] = Math.round((src[si + c] * sa + dst[di + c] * da * (1 - sa)) / outA);
      }
      dst[di + 3] = Math.round(outA * 255);
    }
  }
}

/** Draws soft oval contact shadow underneath a grounded structure. */
function drawContactShadow(dst, dstW, dstH, cx, cy, rx, ry, alpha = 0.24) {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(dstW - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(dstH - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 >= 1) continue;
      const a = alpha * Math.pow(1 - d2, 1.5);
      const di = (y * dstW + x) * 4;
      if (dst[di + 3] < 40) continue;
      dst[di] = Math.round(dst[di] * (1 - a) + 34 * a);
      dst[di + 1] = Math.round(dst[di + 1] * (1 - a) + 26 * a);
      dst[di + 2] = Math.round(dst[di + 2] * (1 - a) + 18 * a);
    }
  }
}

/** Helper to paint a soft rectangular emissive spot into the mask R channel. */
function paintMaskRect(mask, w, h, rx, ry, rw, rh, valR, feather = 2) {
  const x0 = Math.max(0, Math.floor(rx - feather));
  const x1 = Math.min(w - 1, Math.ceil(rx + rw + feather));
  const y0 = Math.max(0, Math.floor(ry - feather));
  const y1 = Math.min(h - 1, Math.ceil(ry + rh + feather));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = Math.max(rx - x, 0, x - (rx + rw));
      const dy = Math.max(ry - y, 0, y - (ry + rh));
      const d = Math.hypot(dx, dy);
      if (d > feather) continue;
      const t = feather > 0 ? 1 - d / feather : 1;
      const i = (y * w + x) * 4;
      mask[i] = Math.max(mask[i], Math.round(valR * t));
    }
  }
}

function paintMaskCircle(mask, w, h, cx, cy, r, valR) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r) continue;
      const t = Math.pow(1 - d / r, 1.35);
      const i = (y * w + x) * 4;
      mask[i] = Math.max(mask[i], Math.round(valR * t));
    }
  }
}

async function main() {
  console.log('1. Keying & cleaning raw plates...');
  const courthouseRaw = await loadKeyedTrimmed('west-courthouse.png', {
    borderLumMin: 240,
    borderChromaMax: 22,
    softFeatherBand: 16,
    keyInteriorHoles: false, // keep cream limestone walls 100% solid!
    stripTinyIslands: 32,
  });
  const shopsRaw = await loadKeyedTrimmed('west-walker-shops.png', {
    borderLumMin: 240,
    borderChromaMax: 22,
    softFeatherBand: 16,
    keyInteriorHoles: false,
    stripTinyIslands: 32,
  });
  const oakRaw = await loadKeyedTrimmed('west-live-oak-a.png', {
    borderLumMin: 236,
    borderChromaMax: 26,
    softFeatherBand: 24,
    keyInteriorHoles: true, // open crisp real sky gaps inside live-oak canopy!
    holeLumMin: 244,
    holeChromaMax: 14,
    minHoleArea: 3,
    stripTinyIslands: 18,
  });
  const dtTerrainRaw = await loadKeyedFull('west-downtown-terrain.png', {
    borderLumMin: 240,
    borderChromaMax: 20,
    softFeatherBand: 18,
    keyInteriorHoles: false,
    stripTinyIslands: 40,
    floodFromBottom: false, // NEVER eat pale dry foreground grass at bottom edge!
  });
  const nwTerrainRaw = await loadKeyedFull('west-nw-terrain-reservoir.png', {
    borderLumMin: 240,
    borderChromaMax: 20,
    softFeatherBand: 18,
    keyInteriorHoles: false,
    stripTinyIslands: 40,
    floodFromBottom: false,
  });

  if (DEBUG_DIR) {
    await saveMatteCheckSheet(courthouseRaw.rgba, courthouseRaw.w, courthouseRaw.h, path.join(DEBUG_DIR, 'matte-courthouse.png'));
    await saveMatteCheckSheet(shopsRaw.rgba, shopsRaw.w, shopsRaw.h, path.join(DEBUG_DIR, 'matte-walker-shops.png'));
    await saveMatteCheckSheet(oakRaw.rgba, oakRaw.w, oakRaw.h, path.join(DEBUG_DIR, 'matte-live-oak.png'));
    console.log('   Saved individual cutout matte sheets to', DEBUG_DIR);
  }

  console.log('2. Assembling 4096×2048 West–NW master & companion data mask...');
  const canvas = new Uint8Array(W * H * 4);
  // Mask: R=emissive, G=water, B=normalX (128=flat), A=porosity (default 145)
  const mask = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H * 4; i += 4) {
    mask[i] = 0;
    mask[i + 1] = 0;
    mask[i + 2] = 128;
    mask[i + 3] = 155;
  }

  // Place Terrain Bands with slightly overlapping smooth blend so dirt road flows cleanly NW toward reservoir
  const dtTargetW = Math.round(azToX(302) - azToX(248));
  const dtScaledH = Math.round((dtTerrainRaw.h / dtTerrainRaw.w) * dtTargetW);
  const dtResized = await sharp(dtTerrainRaw.rgba, {
    raw: { width: dtTerrainRaw.w, height: dtTerrainRaw.h, channels: 4 },
  })
    .resize(dtTargetW, dtScaledH)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const nwTargetW = Math.round(azToX(340) - azToX(286));
  const nwScaledH = Math.round((nwTerrainRaw.h / nwTerrainRaw.w) * nwTargetW);
  const nwResized = await sharp(nwTerrainRaw.rgba, {
    raw: { width: nwTerrainRaw.w, height: nwTerrainRaw.h, channels: 4 },
  })
    .resize(nwTargetW, nwScaledH)
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Align both terrain bottom edges cleanly to H so zero gap ever appears at -16°!
  const dtTopY = H - dtResized.info.height;
  const nwTopY = H - nwResized.info.height;

  // Blit downtown terrain left side (248..302)
  blitOver(canvas, W, H, dtResized.data, dtResized.info.width, dtResized.info.height, 0, dtTopY);

  // Feathered blend NW Hubbard Creek Reservoir right side (286..340, fade 292..302)
  const nwStartX = Math.round(azToX(286));
  const fadeStartX = Math.round(azToX(292));
  const fadeEndX = Math.round(azToX(302));
  for (let sy = 0; sy < nwResized.info.height; sy++) {
    const dy = nwTopY + sy;
    if (dy < 0 || dy >= H) continue;
    for (let sx = 0; sx < nwResized.info.width; sx++) {
      const dx = nwStartX + sx;
      if (dx < 0 || dx >= W) continue;
      const si = (sy * nwResized.info.width + sx) * 4;
      const saRaw = nwResized.data[si + 3] / 255;
      if (saRaw <= 0.004) continue;
      const blendT = dx <= fadeStartX ? 0 : dx >= fadeEndX ? 1 : (dx - fadeStartX) / (fadeEndX - fadeStartX);
      const smoothT = blendT * blendT * (3 - 2 * blendT);
      const di = (dy * W + dx) * 4;
      const da = canvas[di + 3] / 255;
      // Keep distant mesa ridge 100% solid against empty sky (never translucent magenta bleed-through!)
      const sa = da < 0.12 ? (blendT >= 0.35 ? saRaw : 0) : saRaw * smoothT;
      if (sa <= 0.004) continue;
      const outA = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++) {
        canvas[di + c] = Math.round((nwResized.data[si + c] * sa + canvas[di + c] * da * (1 - sa)) / Math.max(outA, 1e-4));
      }
      canvas[di + 3] = Math.round(outA * 255);
    }
  }

  // Detect Hubbard Creek Reservoir calm slate-teal water mask across the WHOLE bay (before buildings/oaks!)
  for (let y = Math.round(altToY(0.5)); y < Math.round(altToY(-14.5)); y++) {
    for (let x = Math.round(azToX(305)); x < W; x++) {
      const i = (y * W + x) * 4;
      const r = canvas[i], g = canvas[i + 1], b = canvas[i + 2], a = canvas[i + 3];
      if (a < 200) continue;
      // Calm slate-teal watercolor signature: B exceeds R (even subtly in far pale haze!), low saturation yellow absent
      const cool = b - r;
      const notOlive = b >= g - 14;
      if (cool >= 4 && notOlive && b > 105 && g > 100 && r < 215) {
        const conf = Math.min(1, (cool - 3) / 14);
        mask[i + 1] = Math.round(conf * 255);
        mask[i + 3] = 20; // water has zero porous rain darkening
      }
    }
  }

  // 3×3 majority morphological close removes shallow left-cove stipple holes in water mask
  const waterCopy = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) waterCopy[i] = mask[i * 4 + 1];
  for (let y = Math.round(altToY(0.5)) + 1; y < Math.round(altToY(-14.5)) - 1; y++) {
    for (let x = Math.round(azToX(305)) + 1; x < W - 1; x++) {
      const idx = y * W + x;
      if (canvas[idx * 4 + 3] < 200) continue;
      let sum = 0, hits = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const wv = waterCopy[(y + dy) * W + (x + dx)];
          if (wv > 90) hits++;
          sum += wv;
        }
      }
      if (hits >= 5) {
        mask[idx * 4 + 1] = Math.max(mask[idx * 4 + 1], Math.round(sum / 9));
        mask[idx * 4 + 3] = 20;
      } else if (hits <= 2) {
        mask[idx * 4 + 1] = 0;
      }
    }
  }

  const stampOpaqueMask = (buf, bw, bh, ox, oy, porosityByte) => {
    for (let sy = 0; sy < bh; sy++) {
      const dy = oy + sy;
      if (dy < 0 || dy >= H) continue;
      for (let sx = 0; sx < bw; sx++) {
        const dx = ox + sx;
        if (dx < 0 || dx >= W) continue;
        if (buf[(sy * bw + sx) * 4 + 3] < 100) continue;
        const di = (dy * W + dx) * 4;
        mask[di + 1] = 0; // clear any water mask underneath foreground poles/steel/signs!
        mask[di + 3] = porosityByte;
      }
    }
  };

  // Helper to resize & composite a landmark cutout anchored at (centerAz, baseAlt)
  async function placePlate(plate, centerAz, baseAlt, widthDeg, options = {}) {
    const targetW = Math.round(widthDeg * pxPerDegX);
    const targetH = Math.round((plate.h / plate.w) * targetW);
    let pipeline = sharp(plate.rgba, { raw: { width: plate.w, height: plate.h, channels: 4 } })
      .resize(targetW, targetH);
    if (options.flop) pipeline = pipeline.flop();
    const buf = await pipeline.raw().toBuffer({ resolveWithObject: true });

    const ox = Math.round(azToX(centerAz) - targetW * 0.5);
    const oy = Math.round(altToY(baseAlt) - targetH);

    if (options.shadow !== false) {
      drawContactShadow(canvas, W, H, ox + targetW * 0.5, oy + targetH - 4, targetW * 0.44, Math.max(8, targetH * 0.045), options.shadowAlpha ?? 0.28);
    }
    blitOver(canvas, W, H, buf.data, targetW, targetH, ox, oy);

    // Stamp normalX bias & porosity onto data mask where plate is opaque
    if (options.normalByte !== undefined || options.porosityByte !== undefined) {
      for (let sy = 0; sy < targetH; sy++) {
        const dy = oy + sy;
        if (dy < 0 || dy >= H) continue;
        for (let sx = 0; sx < targetW; sx++) {
          const dx = ox + sx;
          if (dx < 0 || dx >= W) continue;
          const si = (sy * targetW + sx) * 4;
          if (buf.data[si + 3] < 120) continue;
          const di = (dy * W + dx) * 4;
          if (options.normalByte !== undefined) {
            // Subtle horizontal facing shift across facade (left = west-ish, right = east-ish)
            const t = sx / targetW;
            const n = options.normalGradient
              ? Math.round(128 + (t - 0.5) * options.normalGradient)
              : options.normalByte;
            mask[di + 2] = Math.max(20, Math.min(235, n));
          }
          if (options.porosityByte !== undefined) {
            mask[di + 3] = options.porosityByte;
          }
          mask[di + 1] = 0; // solid land/building clears water mask underneath
        }
      }
    }
    return { ox, oy, w: targetW, h: targetH, buf: buf.data };
  }

  // Seat Live Oaks, Storefronts, Courthouse, Derrick, Water Tower, Streetlamp solidly ON the prairie plane (alt -4.0°..-3.6°!)
  await placePlate(oakRaw, 256.4, -3.9, 12.2, { shadowAlpha: 0.24, porosityByte: 130 });
  await placePlate(oakRaw, 283.4, -3.7, 9.2, { flop: true, shadowAlpha: 0.22, porosityByte: 130 });

  // Place Walker Street Terracotta Brick Storefronts (left of Courthouse!)
  const shopsBox = await placePlate(shopsRaw, 263.2, -4.1, 10.6, {
    shadowAlpha: 0.30,
    normalGradient: 72,
    porosityByte: 205, // porous brick darkens noticeably in rain!
  });

  // Place Stephens County Courthouse at exact verified UNT bearing (274.5°!)
  const chBox = await placePlate(courthouseRaw, 274.5, -4.2, 16.5, {
    shadowAlpha: 0.32,
    normalGradient: 82,
    porosityByte: 195, // porous limestone darkens cleanly in rain!
  });

  // Paint warm interior window glow strictly onto ACTUAL dark glass panes (keeping mullions/frames dark & crisp!)
  const addWindowGlow = (box, fracX, fracY, fracW, fracH, strength = 235) => {
    const x0 = Math.max(0, Math.floor(box.ox + box.w * fracX));
    const y0 = Math.max(0, Math.floor(box.oy + box.h * fracY));
    const x1 = Math.min(W - 1, Math.ceil(box.ox + box.w * (fracX + fracW)));
    const y1 = Math.min(H - 1, Math.ceil(box.oy + box.h * (fracY + fracH)));
    const cy = (y0 + y1) * 0.5;
    const rh = Math.max(1, (y1 - y0) * 0.5);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = (y * W + x) * 4;
        const lum = 0.2126 * canvas[i] + 0.7152 * canvas[i + 1] + 0.0722 * canvas[i + 2];
        // Skip bright stone trim, sash bars & brick mullions!
        if (lum > 158) continue;
        const glassW = Math.min(1, Math.max(0, (162 - lum) / 55));
        const vertGrad = 1.0 - 0.35 * Math.abs((y - cy) / rh);
        const val = Math.round(strength * glassW * vertGrad);
        mask[i] = Math.max(mask[i], val);
      }
    }
  };
  // Measured directly against actual Courthouse plate glass panes:
  addWindowGlow(chBox, 0.145, 0.415, 0.048, 0.12, 235); // left wing upper-left
  addWindowGlow(chBox, 0.608, 0.398, 0.052, 0.12, 225); // right wing upper-left
  addWindowGlow(chBox, 0.688, 0.592, 0.050, 0.12, 240); // right wing lower-right
  addWindowGlow(chBox, 0.375, 0.620, 0.075, 0.15, 200); // recessed doorway transom warm spill
  // Walker Street upstairs warm lamps (pane-masked!)
  addWindowGlow(shopsBox, 0.245, 0.315, 0.068, 0.15, 230);
  addWindowGlow(shopsBox, 0.712, 0.355, 0.068, 0.15, 220);

  // Historic Oil Derrick (native crisp vector steel truss + walnut ink, 288.2°)
  const derrickW = Math.round(5.4 * pxPerDegX);
  const derrickH = Math.round(19.5 * pxPerDegY);
  const { svg: derrickSvg, beaconRel } = buildDerrickSvg(derrickW, derrickH);
  const derrickBuf = await sharp(Buffer.from(derrickSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const derrickOx = Math.round(azToX(288.2) - derrickW * 0.5);
  const derrickOy = Math.round(altToY(-4.15) - derrickH);
  drawContactShadow(canvas, W, H, azToX(288.2), altToY(-4.0), derrickW * 0.46, 12, 0.34);
  blitOver(canvas, W, H, derrickBuf.data, derrickW, derrickH, derrickOx, derrickOy);
  stampOpaqueMask(derrickBuf.data, derrickW, derrickH, derrickOx, derrickOy, 55);
  // Red aviation beacon glow spot
  paintMaskCircle(mask, W, H, derrickOx + beaconRel.x * derrickW, derrickOy + beaconRel.y * derrickH, 8, 255);

  // Breckenridge Spheroid Water Tower (crisp curved typography + hand-ink wobble + steel tie-rods, 294.4°)
  const wtW = Math.round(6.2 * pxPerDegX);
  const wtH = Math.round(16.8 * pxPerDegY);
  const wtSvg = buildWaterTowerSvg(wtW, wtH);
  const wtBuf = await sharp(Buffer.from(wtSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const wtOx = Math.round(azToX(294.4) - wtW * 0.5);
  const wtOy = Math.round(altToY(-3.7) - wtH);
  drawContactShadow(canvas, W, H, azToX(294.4), altToY(-3.6), wtW * 0.42, 7, 0.18);
  blitOver(canvas, W, H, wtBuf.data, wtW, wtH, wtOx, wtOy);
  stampOpaqueMask(wtBuf.data, wtW, wtH, wtOx, wtOy, 55);

  // Courthouse Wrought-Iron Streetlamp (268.3°)
  const lampW = 54, lampH = 190;
  const { svg: lampSvg, globeRel } = buildStreetlampSvg(lampW, lampH);
  const lampBuf = await sharp(Buffer.from(lampSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const lampOx = Math.round(azToX(268.3) - lampW * 0.5);
  const lampOy = Math.round(altToY(-4.3) - lampH);
  blitOver(canvas, W, H, lampBuf.data, lampW, lampH, lampOx, lampOy);
  stampOpaqueMask(lampBuf.data, lampW, lampH, lampOx, lampOy, 55);
  paintMaskCircle(mask, W, H, lampOx + globeRel.x * lampW, lampOy + globeRel.y * lampH, 20, 255);

  // Wooden Westward Directional Sign pointing toward Hubbard Creek (291.2°)
  const signW = 196, signH = 148;
  const signSvg = buildRoadSignSvg(signW, signH);
  const signBuf = await sharp(Buffer.from(signSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const signOx = Math.round(azToX(291.2) - signW * 0.25);
  const signOy = Math.round(altToY(-5.2) - signH);
  drawContactShadow(canvas, W, H, signOx + signW * 0.21, signOy + signH - 3, 22, 6, 0.22);
  blitOver(canvas, W, H, signBuf.data, signW, signH, signOx, signOy);
  stampOpaqueMask(signBuf.data, signW, signH, signOx, signOy, 165);

  // Utility poles + delicate catenary wires curving along the dry ridge (never standing in lake water!)
  const polesSvg = buildPolesAndWiresSvg(W, H, [
    { x: azToX(298.8), topY: altToY(5.6), botY: altToY(-5.1), armW: 44, thick: 7, armOff: 8 },
    { x: azToX(303.6), topY: altToY(4.2), botY: altToY(-4.6), armW: 34, thick: 5.5, armOff: 6 },
    { x: azToX(307.9), topY: altToY(3.1), botY: altToY(-4.2), armW: 25, thick: 4.4, armOff: 5 },
    { x: azToX(311.2), topY: altToY(2.2), botY: altToY(-3.9), armW: 19, thick: 3.4, armOff: 4 },
  ]);
  const polesBuf = await sharp(Buffer.from(polesSvg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  blitOver(canvas, W, H, polesBuf.data, W, H, 0, 0);
  stampOpaqueMask(polesBuf.data, W, H, 0, 0, 150);

  // Purge stray <= 6px isolated dust specks before final wide RGB edge-bleed
  console.log('3. Dust purge, 22px RGB edge-bleed & connected-component audit...');
  {
    const visited = new Uint8Array(W * H);
    const stack = new Int32Array(W * H);
    const comp = [];
    for (let i = 0; i < W * H; i++) {
      if (visited[i] || canvas[i * 4 + 3] < 128) continue;
      let sp = 0;
      stack[sp++] = i;
      visited[i] = 1;
      comp.length = 0;
      while (sp > 0) {
        const cur = stack[--sp];
        comp.push(cur);
        const cx = cur % W;
        const cy = (cur - cx) / W;
        if (cx > 0 && !visited[cur - 1] && canvas[(cur - 1) * 4 + 3] >= 128) { visited[cur - 1] = 1; stack[sp++] = cur - 1; }
        if (cx + 1 < W && !visited[cur + 1] && canvas[(cur + 1) * 4 + 3] >= 128) { visited[cur + 1] = 1; stack[sp++] = cur + 1; }
        if (cy > 0 && !visited[cur - W] && canvas[(cur - W) * 4 + 3] >= 128) { visited[cur - W] = 1; stack[sp++] = cur - W; }
        if (cy + 1 < H && !visited[cur + W] && canvas[(cur + W) * 4 + 3] >= 128) { visited[cur + W] = 1; stack[sp++] = cur + W; }
      }
      if (comp.length <= 6) {
        for (const p of comp) canvas[p * 4 + 3] = 0;
      }
    }
  }
  bleedRgbIntoTransparent(canvas, W, H, 22);
  const audit = auditAlphaComponents(canvas, W, H);
  console.log(`   Master alpha >= 128 connected components: ${audit.components} (tiny < 50px: ${audit.tiny})`);

  // Export atlas & lossless mask
  const albedoPath = path.join(OUT_DIR, 'west-demo-albedo.webp');
  const maskPath = path.join(OUT_DIR, 'west-demo-mask.png');
  await sharp(canvas, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 100, effort: 5 })
    .toFile(albedoPath);

  await sharp(mask, { raw: { width: W, height: H, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(maskPath);

  const albedoBytes = fs.statSync(albedoPath).size;
  const maskBytes = fs.statSync(maskPath).size;
  console.log(`   Saved ${albedoPath} (${(albedoBytes / 1024).toFixed(1)} KiB)`);
  console.log(`   Saved ${maskPath} (${(maskBytes / 1024).toFixed(1)} KiB)`);

  fs.writeFileSync(
    path.join(OUT_DIR, 'west-demo-manifest.json'),
    JSON.stringify({
      version: 'v2-west-demo-1',
      azMinDeg: AZ_MIN,
      azSpanDeg: AZ_SPAN,
      wraps360: false,
      topAltDeg: TOP_ALT,
      bottomAltDeg: BOT_ALT,
      widthPx: W,
      heightPx: H,
      albedo: '/images/sunroom/v2/west-demo-albedo.webp',
      mask: '/images/sunroom/v2/west-demo-mask.png',
      albedoBytes,
      maskBytes,
      alphaAudit: audit,
    }, null, 2)
  );

  if (DEBUG_DIR) {
    // Save full raw unlit matte check sheet (white / black / magenta)
    const masterCrop = await sharp(canvas, { raw: { width: W, height: H, channels: 4 } })
      .resize(1280, 640)
      .raw()
      .toBuffer({ resolveWithObject: true });
    await saveMatteCheckSheet(masterCrop.data, 1280, 640, path.join(DEBUG_DIR, 'raw-matte-sheet-full.png'));

    // Save 200%-inspected hero crops over white/black/magenta (Courthouse, Derrick/Sign/Tower, Live Oak)
    const heroRegions = [
      { name: 'crop-courthouse-200', left: Math.round(azToX(268)), top: Math.round(altToY(18)), width: 620, height: 620 },
      { name: 'crop-derrick-tower-200', left: Math.round(azToX(285.5)), top: Math.round(altToY(20)), width: 520, height: 740 },
      { name: 'crop-oak-shops-200', left: Math.round(azToX(251.5)), top: Math.round(altToY(15)), width: 680, height: 600 },
      { name: 'crop-nw-reservoir-200', left: Math.round(azToX(300)), top: Math.round(altToY(6)), width: 900, height: 640 },
    ];
    for (const r of heroRegions) {
      const ext = await sharp(canvas, { raw: { width: W, height: H, channels: 4 } })
        .extract({ left: Math.max(0, r.left), top: Math.max(0, r.top), width: Math.min(r.width, W - r.left), height: Math.min(r.height, H - r.top) })
        .raw()
        .toBuffer({ resolveWithObject: true });
      await saveMatteCheckSheet(ext.data, ext.info.width, ext.info.height, path.join(DEBUG_DIR, `${r.name}.png`));
    }

    // Visualize mask channels (R=emissive, G=water, B=normalX)
    await sharp(mask, { raw: { width: W, height: H, channels: 4 } })
      .resize(1280, 640)
      .png()
      .toFile(path.join(DEBUG_DIR, 'debug-mask-channels.png'));

    console.log('   Saved Phase 2 raw matte sheets & 200% hero crops to', DEBUG_DIR);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
