/**
 * Deterministic Sky Window v2 asset validator.
 * Checks manifest integrity, referenced file existence, dimensions, north wrap
 * seam continuity (for 360° town master), companion masks, poster size ceiling,
 * and alpha connected-component budgets.
 *
 * Run: `node scripts/check-sky-assets.mjs`
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { auditAlphaComponents } from './sky-art-utils.mjs';

const PUBLIC_ROOT = path.resolve('public');
const V2_DIR = path.join(PUBLIC_ROOT, 'images/sunroom/v2');

let errors = 0;
let checks = 0;

function ok(msg) {
  checks += 1;
  console.log(`  PASS  ${msg}`);
}

function fail(msg) {
  checks += 1;
  errors += 1;
  console.error(`  FAIL  ${msg}`);
}

function resolvePublic(urlPath) {
  return path.join(PUBLIC_ROOT, urlPath.replace(/^\//, ''));
}

async function checkSeamDelta(filePath) {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  let sum = 0;
  let count = 0;
  // Measure opaque land/horizon rows only (avoid transparent sky trivially scoring 0)
  for (let y = 0; y < h; y++) {
    const i0 = (y * w + 0) * 4;
    const i1 = (y * w + (w - 1)) * 4;
    if (data[i0 + 3] < 128 && data[i1 + 3] < 128) continue;
    for (let c = 0; c < 4; c++) {
      sum += Math.abs(data[i0 + c] - data[i1 + c]);
    }
    count += 4;
  }
  return count > 0 ? sum / count : 0;
}

async function validateManifest(manifestName, options = {}) {
  const manifestPath = path.join(V2_DIR, manifestName);
  if (!fs.existsSync(manifestPath)) {
    fail(`Missing manifest: ${manifestPath}`);
    return;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  ok(`Loaded ${manifestName} (version ${manifest.version})`);

  const albedoPath = resolvePublic(manifest.albedo);
  if (!fs.existsSync(albedoPath)) {
    fail(`Missing albedo file: ${manifest.albedo}`);
    return;
  }
  const meta = await sharp(albedoPath).metadata();
  if (meta.width !== manifest.widthPx || meta.height !== manifest.heightPx) {
    fail(`Albedo size mismatch: got ${meta.width}×${meta.height}, expected ${manifest.widthPx}×${manifest.heightPx}`);
  } else {
    ok(`Albedo dimensions verified: ${meta.width}×${meta.height}`);
  }

  if (manifest.mask) {
    const maskPath = resolvePublic(manifest.mask);
    if (!fs.existsSync(maskPath)) {
      fail(`Missing companion mask: ${manifest.mask}`);
    } else {
      const mMeta = await sharp(maskPath).metadata();
      const expMw = manifest.maskWidthPx ?? manifest.widthPx;
      const expMh = manifest.maskHeightPx ?? manifest.heightPx;
      const isValidExact = mMeta.width === expMw && mMeta.height === expMh;
      const isValidHalf = mMeta.width === Math.floor(manifest.widthPx / 2) && mMeta.height === Math.floor(manifest.heightPx / 2);
      if (!isValidExact && !isValidHalf) {
        fail(`Mask size mismatch: got ${mMeta.width}×${mMeta.height}, expected ${expMw}×${expMh} (or half-res)`);
      } else {
        ok(`Companion mask verified: ${mMeta.width}×${mMeta.height}`);
      }
    }
  }

  if (manifest.poster) {
    const posterPath = resolvePublic(manifest.poster);
    if (!fs.existsSync(posterPath)) {
      fail(`Missing HTML poster: ${manifest.poster}`);
    } else {
      const bytes = fs.statSync(posterPath).size;
      const limit = options.maxPosterBytes ?? 180 * 1024;
      if (bytes > limit) {
        fail(`Poster exceeds budget: ${(bytes / 1024).toFixed(1)} KiB > ${(limit / 1024).toFixed(1)} KiB`);
      } else {
        ok(`HTML poster budget OK: ${(bytes / 1024).toFixed(1)} KiB`);
      }
    }
  }

  if (Array.isArray(manifest.tiles)) {
    let missing = 0;
    for (const tile of manifest.tiles) {
      const tileAlbedoUrl = tile.albedo ?? tile.url;
      if (!tileAlbedoUrl || !fs.existsSync(resolvePublic(tileAlbedoUrl))) {
        fail(`Missing tile albedo: ${tileAlbedoUrl}`);
        missing++;
      } else if (tile.widthPx && tile.heightPx) {
        const tm = await sharp(resolvePublic(tileAlbedoUrl)).metadata();
        if (tm.width !== tile.widthPx || tm.height !== tile.heightPx) {
          fail(`Tile ${tile.id} size mismatch: ${tm.width}×${tm.height} != ${tile.widthPx}×${tile.heightPx}`);
          missing++;
        }
      }
      if (tile.mask) {
        if (!fs.existsSync(resolvePublic(tile.mask))) {
          fail(`Missing tile mask: ${tile.mask}`);
          missing++;
        } else if (tile.maskWidthPx && tile.maskHeightPx) {
          const mm = await sharp(resolvePublic(tile.mask)).metadata();
          if (mm.width !== tile.maskWidthPx || mm.height !== tile.maskHeightPx) {
            fail(`Tile mask ${tile.id} size mismatch: ${mm.width}×${mm.height} != ${tile.maskWidthPx}×${tile.maskHeightPx}`);
            missing++;
          }
        }
      }
    }
    if (missing === 0) {
      ok(`Verified ${manifest.tiles.length} progressive tiles & companion masks`);
    }
  }

  if (manifest.wraps360) {
    const seamDelta = await checkSeamDelta(albedoPath);
    if (seamDelta > 4.0) {
      fail(`North wrap seam RGBA delta too high: ${seamDelta.toFixed(2)} (max 4.00)`);
    } else {
      ok(`North wrap seam continuity OK: mean RGBA delta ${seamDelta.toFixed(2)}`);
    }
  }

  const raw = await sharp(albedoPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // A valid texture can still have a missing lake. Sample the central span
  // in both projections and require a pale deck over a cool band of water.
  if (manifest.viewId === 'town' || manifest.viewId === 'bridge-study') {
    const town = manifest.viewId === 'town';
    const { width, height } = raw.info;
    let hits = 0;
    for (let i = 0; i < 60; i++) {
      const t = 0.15 + 0.7 * i / 59;
      const rad = Math.PI / 180;
      const az = town ? 285 + 62 * (42 + 101 * t) / 180 : 42 + 101 * t;
      const alt = town ? -2.3 + 1.15 * t : Math.atan((Math.tan(-3.6 * rad) * Math.sin(101 * rad * (1 - t))
        + Math.tan(-1.3 * rad) * Math.sin(101 * rad * t)) / Math.sin(101 * rad)) / rad;
      const x = Math.round(az / manifest.azSpanDeg * width);
      const y = Math.round((manifest.topAltDeg - alt) / (manifest.topAltDeg - manifest.bottomAltDeg) * height);
      const cool = row => {
        const k = (row * width + x) * 4;
        return raw.data[k + 2] - raw.data[k];
      };
      const red = row => raw.data[(row * width + x) * 4];
      const water = y + (town ? 32 : 110);
      const radius = town ? 3 : 9;
      let deck = 0;
      for (let row = y - radius; row <= y + radius; row++) deck = Math.max(deck, red(row));
      if (deck > red(water) + 28 && cool(water) > 15) hits++;
    }
    if (hits < 48) fail(`Bridge over reservoir missing or misaligned (${hits}/60 samples)`);
    else ok(`Bridge over reservoir present (${hits}/60 samples)`);
  }
  const audit = auditAlphaComponents(raw.data, raw.info.width, raw.info.height);
  const maxTiny = options.maxTinyComponents ?? 350;
  if (audit.tiny > maxTiny) {
    fail(`Too many tiny alpha islands: ${audit.tiny} (max ${maxTiny})`);
  } else {
    ok(`Alpha audit OK: ${audit.components} regions (${audit.tiny} tiny <50px)`);
  }
}

async function main() {
  console.log('Checking Sky Window v2 assets...');
  const townManifest = path.join(V2_DIR, 'town-manifest.json');
  const bridgeManifest = path.join(V2_DIR, 'bridge-manifest.json');
  if (fs.existsSync(townManifest)) {
    await validateManifest('town-manifest.json', { maxPosterBytes: 180 * 1024, maxTinyComponents: 450 });
  } else {
    await validateManifest('west-demo-manifest.json', { maxTinyComponents: 250 });
  }
  if (fs.existsSync(bridgeManifest)) {
    await validateManifest('bridge-manifest.json', { maxPosterBytes: 180 * 1024, maxTinyComponents: 200 });
  }

  console.log(`\nSummary: ${checks - errors}/${checks} checks passed.`);
  if (errors > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
