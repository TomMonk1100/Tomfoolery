/**
 * Deterministic, linear-light alpha matting, edge-bleed despill, tiny-island
 * cleanup, and diagnostic matte-sheet helpers for Sky Window v2 art plates.
 *
 * Alpha convention (single project-wide contract):
 * - Runtime PNG/WebP color atlases store **straight sRGB** with wide RGB
 *   edge-bleed (22 px) baked into transparent pixels prior to export, and WebGL
 *   uploads them with `UNPACK_PREMULTIPLY_ALPHA_WEBGL = 0` so hardware bilinear
 *   filtering and mipmaps never bleed white/black background RGB into silhouettes.
 * - Shaders sample straight RGB (`tex.rgb`), convert sRGB->Linear safely, apply
 *   lighting, and premultiply by `tex.a` for Porter-Duff `ONE, ONE_MINUS_SRC_ALPHA`.
 */

import sharp from 'sharp';

/**
 * Flood-fills bright near-white background connected to image borders, plus
 * optional interior near-white holes (useful for Live Oak branch openings).
 *
 * Preserves cream limestone building walls because interior-hole keying only
 * triggers when pixels are *very* close to pure paper white (`lum >= holeLum`
 * and low chroma saturation) — NEVER on warm cream/sand stone!
 */
export function keyWhiteBackground(rgba, width, height, options = {}) {
  const {
    borderLumMin = 236,
    borderChromaMax = 26,
    softFeatherBand = 22,
    keyInteriorHoles = false,
    holeLumMin = 246,
    holeChromaMax = 12,
    minHoleArea = 2,
    stripTinyIslands = 24,
    floodFromBottom = true,
  } = options;

  const total = width * height;
  const out = new Uint8Array(rgba);
  const bg = new Uint8Array(total); // 1 = definitely background
  const visited = new Uint8Array(total);

  const lum = (i) => 0.2126 * out[i] + 0.7152 * out[i + 1] + 0.0722 * out[i + 2];
  const chroma = (i) =>
    Math.max(out[i], out[i + 1], out[i + 2]) - Math.min(out[i], out[i + 1], out[i + 2]);

  const isBorderWhite = (p) => {
    const i = p * 4;
    return out[i + 3] < 20 || (lum(i) >= borderLumMin && chroma(i) <= borderChromaMax);
  };

  // 1. Border flood-fill (BFS using Int32Array queue)
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const p = y * width + x;
    if (visited[p]) return;
    if (isBorderWhite(p)) {
      visited[p] = 1;
      bg[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    if (floodFromBottom) pushIfBg(x, height - 1);
  }
  const sideMaxY = floodFromBottom ? height : Math.round(height * 0.62);
  for (let y = 0; y < sideMaxY; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;
    pushIfBg(x - 1, y);
    pushIfBg(x + 1, y);
    pushIfBg(x, y - 1);
    pushIfBg(x, y + 1);
  }

  // 2. Optional interior pure-white holes (live-oak branch sky openings)
  if (keyInteriorHoles) {
    const hVis = new Uint8Array(total);
    const comp = [];
    const stack = [];
    for (let p = 0; p < total; p++) {
      if (bg[p] || hVis[p]) continue;
      const i = p * 4;
      if (lum(i) < holeLumMin || chroma(i) > holeChromaMax) continue;

      comp.length = 0;
      stack.length = 0;
      stack.push(p);
      hVis[p] = 1;
      while (stack.length > 0) {
        const cur = stack.pop();
        comp.push(cur);
        const cx = cur % width;
        const cy = (cur - cx) / width;
        const neigh = [
          cx > 0 ? cur - 1 : -1,
          cx < width - 1 ? cur + 1 : -1,
          cy > 0 ? cur - width : -1,
          cy < height - 1 ? cur + width : -1,
        ];
        for (const np of neigh) {
          if (np < 0 || bg[np] || hVis[np]) continue;
          const ni = np * 4;
          if (lum(ni) >= holeLumMin && chroma(ni) <= holeChromaMax) {
            hVis[np] = 1;
            stack.push(np);
          }
        }
      }
      if (comp.length >= minHoleArea) {
        for (const cp of comp) bg[cp] = 1;
      }
    }
  }

  // 3. Apply soft alpha feather on 1-2px silhouette transition band + erase background
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    if (bg[p]) {
      out[i + 3] = 0;
      continue;
    }
    const x = p % width;
    const y = (p - x) / width;
    const touchesBg =
      (x > 0 && bg[p - 1]) ||
      (x < width - 1 && bg[p + 1]) ||
      (y > 0 && bg[p - width]) ||
      (y < height - 1 && bg[p + width]);

    if (touchesBg) {
      const l = lum(i);
      const ch = chroma(i);
      // Smoothly deflate bright low-chroma edge fringe mixed with white background
      if (l > borderLumMin - softFeatherBand && ch < borderChromaMax + 18) {
        const t = Math.min(1, Math.max(0, (borderLumMin - l) / softFeatherBand));
        out[i + 3] = Math.round(out[i + 3] * t);
        // Decontaminate white mix using straight alpha estimate
        if (out[i + 3] > 8) {
          const invA = 255 / out[i + 3];
          for (let c = 0; c < 3; c++) {
            const est = (out[i + c] - 255 * (1 - out[i + 3] / 255)) * invA;
            out[i + c] = Math.max(0, Math.min(255, Math.round(est)));
          }
        }
      }
    }
  }

  // Second feather pass for 2px anti-aliased fringe (removes bright white halo ring on black/magenta!)
  const alphaCopy = new Uint8Array(total);
  for (let p = 0; p < total; p++) alphaCopy[p] = out[p * 4 + 3];
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    if (alphaCopy[p] === 0) continue;
    const x = p % width;
    const y = (p - x) / width;
    const nearSemi =
      (x > 0 && alphaCopy[p - 1] < 160) ||
      (x < width - 1 && alphaCopy[p + 1] < 160) ||
      (y > 0 && alphaCopy[p - width] < 160) ||
      (y < height - 1 && alphaCopy[p + width] < 160);
    if (nearSemi && lum(i) > 218 && chroma(i) < 32) {
      const t = Math.max(0, Math.min(1, (242 - lum(i)) / 28));
      out[i + 3] = Math.round(alphaCopy[p] * t);
      if (out[i + 3] > 16) {
        const a = out[i + 3] / 255;
        for (let c = 0; c < 3; c++) {
          const est = (out[i + c] - 248 * (1 - a)) / a;
          out[i + c] = Math.max(0, Math.min(255, Math.round(est)));
        }
      }
    }
  }

  // 4. Remove tiny stray disconnected dust islands (keeping real features!)
  if (stripTinyIslands > 0) {
    const vis = new Uint8Array(total);
    const comp = [];
    const stack = [];
    for (let p = 0; p < total; p++) {
      if (vis[p] || out[p * 4 + 3] < 48) continue;
      comp.length = 0;
      stack.length = 0;
      stack.push(p);
      vis[p] = 1;
      while (stack.length > 0) {
        const cur = stack.pop();
        comp.push(cur);
        const cx = cur % width;
        const cy = (cur - cx) / width;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= width) continue;
            const np = ny * width + nx;
            if (!vis[np] && out[np * 4 + 3] >= 48) {
              vis[np] = 1;
              stack.push(np);
            }
          }
        }
      }
      if (comp.length < stripTinyIslands) {
        for (const cp of comp) out[cp * 4 + 3] = 0;
      }
    }
  }

  // 5. Iterative RGB edge-bleed into transparent pixels (eliminates white/dark filter halos!)
  bleedRgbIntoTransparent(out, width, height, 6);
  return out;
}

/**
 * Propagates nearest opaque RGB colors outward into transparent neighbors so
 * bilinear/mipmap filtering never picks up background white/cyan/black.
 */
export function bleedRgbIntoTransparent(rgba, width, height, iterations = 6) {
  const total = width * height;
  const known = new Uint8Array(total);
  for (let p = 0; p < total; p++) {
    if (rgba[p * 4 + 3] >= 24) known[p] = 1;
  }

  for (let it = 0; it < iterations; it++) {
    const nextKnown = new Uint8Array(known);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        if (known[p]) continue;
        let rs = 0, gs = 0, bs = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const np = ny * width + nx;
            if (!known[np]) continue;
            const ni = np * 4;
            rs += rgba[ni];
            gs += rgba[ni + 1];
            bs += rgba[ni + 2];
            n++;
          }
        }
        if (n > 0) {
          const i = p * 4;
          rgba[i] = Math.round(rs / n);
          rgba[i + 1] = Math.round(gs / n);
          rgba[i + 2] = Math.round(bs / n);
          nextKnown[p] = 1;
        }
      }
    }
    known.set(nextKnown);
  }
}

/**
 * Trims transparent outer padding around an RGBA buffer while retaining `padPx`.
 */
export function getOpaqueBounds(rgba, width, height, alphaMin = 12, padPx = 4) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] >= alphaMin) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return { left: 0, top: 0, width, height };
  const left = Math.max(0, minX - padPx);
  const top = Math.max(0, minY - padPx);
  const right = Math.min(width - 1, maxX + padPx);
  const bottom = Math.min(height - 1, maxY + padPx);
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/**
 * Builds a side-by-side silhouette matte check sheet (white, near-black #0D1016, magenta #FF00FF).
 */
export async function saveMatteCheckSheet(srcRgbaBuf, width, height, outPath) {
  const bgs = ['#ffffff', '#0d1016', '#ff00ff'];
  const tileW = Math.min(640, width);
  const tileH = Math.round((height / width) * tileW);
  const panels = [];
  for (let i = 0; i < bgs.length; i++) {
    const panel = await sharp(srcRgbaBuf, { raw: { width, height, channels: 4 } })
      .resize(tileW, tileH)
      .flatten({ background: bgs[i] })
      .png()
      .toBuffer();
    panels.push({ input: panel, left: i * tileW, top: 0 });
  }
  await sharp({
    create: { width: tileW * 3, height: tileH, channels: 4, background: { r: 20, g: 20, b: 20, alpha: 1 } },
  })
    .composite(panels)
    .png()
    .toFile(outPath);
}

/**
 * Counts connected opaque components (alpha >= 128) and tiny islands (< 50 px).
 */
export function auditAlphaComponents(rgba, width, height) {
  const total = width * height;
  const vis = new Uint8Array(total);
  const stack = [];
  let components = 0;
  let tiny = 0;
  for (let p = 0; p < total; p++) {
    if (vis[p] || rgba[p * 4 + 3] < 128) continue;
    components++;
    let area = 0;
    stack.length = 0;
    stack.push(p);
    vis[p] = 1;
    while (stack.length > 0) {
      const cur = stack.pop();
      area++;
      const cx = cur % width;
      const cy = (cur - cx) / width;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= width) continue;
          const np = ny * width + nx;
          if (!vis[np] && rgba[np * 4 + 3] >= 128) {
            vis[np] = 1;
            stack.push(np);
          }
        }
      }
    }
    if (area < 50) tiny++;
  }
  return { components, tiny };
}
