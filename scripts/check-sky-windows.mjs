/**
 * Validate the four public Sky Window plates and their companion assets.
 * Run with: node scripts/check-sky-windows.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const publicRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const manifestDir = path.join(publicRoot, 'images/sunroom/windows');
const windows = [
  { id: 'ranch', center: 0, height: 940 },
  { id: 'homestead', center: 90, height: 940 },
  { id: 'town', center: 160, height: 940 },
  { id: 'bridge-study', center: 270, height: 940 },
];
const budgets = { albedo: 2 * 1024 * 1024, mask: 512 * 1024, poster: 180 * 1024 };
let failures = 0;

function check(condition, message) {
  if (!condition) {
    failures++;
    console.error(`  FAIL ${message}`);
  }
}

function publicFile(url) {
  if (typeof url !== 'string' || !url.startsWith('/images/') || url.includes('..') || url.includes('\\')) {
    throw new Error(`Invalid public asset path: ${String(url)}`);
  }
  return path.join(publicRoot, url.slice(1));
}

async function checkAsset(manifest, kind) {
  const file = publicFile(manifest[kind]);
  const stat = await fs.stat(file);
  check(stat.isFile() && stat.size > 0, `${kind} must be a nonempty file`);
  check(stat.size <= budgets[kind], `${kind} exceeds ${budgets[kind]} byte budget (${stat.size})`);
  const declaredBytes = manifest[`${kind}Bytes`];
  if (declaredBytes !== undefined) check(stat.size === declaredBytes, `${kind} byte count differs from manifest`);
  return { file, meta: await sharp(file).metadata() };
}

async function checkAlpha(file, width, height) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== width || info.height !== height || info.channels !== 4) return;
  let skyClear = 0;
  let skySamples = 0;
  let groundSolid = 0;
  let groundSamples = 0;
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (y < height * 0.1 && x > width * 0.35 && x < width * 0.65) {
        skySamples++;
        if (alpha <= 16) skyClear++;
      }
      if (y >= height * 0.95) {
        groundSamples++;
        if (alpha >= 240) groundSolid++;
      }
    }
  }
  check(skyClear / skySamples >= 0.98, `central upper sky is only ${(100 * skyClear / skySamples).toFixed(1)}% transparent`);
  check(groundSolid / groundSamples >= 0.98, `bottom ground is only ${(100 * groundSolid / groundSamples).toFixed(1)}% opaque`);

  // Find sizable transparent regions in the lower fifth on a sampled grid.
  const step = 8;
  const cols = Math.ceil(width / step);
  const firstY = Math.floor(height * 0.8);
  const rows = Math.ceil((height - firstY) / step);
  const visited = new Uint8Array(cols * rows);
  const stack = new Int32Array(cols * rows);
  let largest = 0;
  function isHole(index) {
    const x = (index % cols) * step;
    const y = firstY + Math.floor(index / cols) * step;
    return x < width && y < height && data[(y * width + x) * 4 + 3] < 128;
  }
  for (let i = 0; i < visited.length; i++) {
    if (visited[i] || !isHole(i)) continue;
    let size = 0;
    let top = 0;
    stack[top++] = i;
    visited[i] = 1;
    while (top) {
      const cur = stack[--top];
      size++;
      const x = cur % cols;
      const y = Math.floor(cur / cols);
      for (const next of [x > 0 ? cur - 1 : -1, x + 1 < cols ? cur + 1 : -1,
        y > 0 ? cur - cols : -1, y + 1 < rows ? cur + cols : -1]) {
        if (next >= 0 && !visited[next] && isHole(next)) {
          visited[next] = 1;
          stack[top++] = next;
        }
      }
    }
    largest = Math.max(largest, size);
  }
  check(largest * step * step <= width * height * 0.0015,
    `large transparent ground region detected (${largest * step * step} approximate pixels)`);
}

async function validate({ id, center, height }) {
  const manifest = JSON.parse(await fs.readFile(path.join(manifestDir, `${id}.json`), 'utf8'));
  check(manifest.viewId === id, `viewId must be ${id}`);
  check(manifest.azMinDeg === center - 90, `azMinDeg must be ${center - 90}`);
  check(manifest.azSpanDeg === 180 && manifest.wraps360 === false, 'sky reference sector must not wrap');
  check(manifest.widthPx === 1672 && manifest.heightPx === height, `manifest dimensions must be 1672×${height}`);
  check(Number.isFinite(manifest.topAltDeg) && Number.isFinite(manifest.bottomAltDeg)
    && manifest.topAltDeg > manifest.bottomAltDeg, 'altitude bounds must be ordered');

  const albedo = await checkAsset(manifest, 'albedo');
  const mask = await checkAsset(manifest, 'mask');
  const poster = await checkAsset(manifest, 'poster');
  check(albedo.meta.width === 1672 && albedo.meta.height === height && albedo.meta.hasAlpha,
    'albedo must have expected dimensions and alpha');
  check(mask.meta.width === 836 && mask.meta.height === height / 2, 'mask must be half-resolution');
  const rgba = await sharp(mask.file).ensureAlpha().raw().toBuffer();
  const sample = (x,y,c=0) => rgba[(Math.floor(y/2)*mask.meta.width + Math.floor(x/2))*4+c];
  // Guard against OOB blur corruption along mask borders (no stray B<25 neon sentinels or A<50 holes).
  let strayNeon = 0;
  let badPorosity = 0;
  for (let my = 0; my < mask.meta.height; my++) {
    for (let mx = 0; mx < mask.meta.width; mx++) {
      const idx = (my * mask.meta.width + mx) * 4;
      if (rgba[idx + 3] < 50) badPorosity++;
      if (rgba[idx + 2] < 25) {
        const inBurchSign = id === 'town' && mx >= 569 && mx <= 589 && my >= 70 && my <= 94;
        if (!inBurchSign) strayNeon++;
      }
    }
  }
  check(strayNeon === 0, `${id} mask has ${strayNeon} stray B<25 pixel(s) outside the Burch neon B`);
  check(badPorosity === 0, `${id} mask has ${badPorosity} corrupted porosity pixel(s) with A<50`);
  if (id === 'town') {
    check(sample(1190,730)>0, 'bank lobby should light at dusk');
    check(sample(1120,366)>60 && sample(1120,410)===0, 'Burch tower offices light individually');
    check(sample(1540,790)>40 && sample(1640,790)===0, "Neri's front window lights without spilling onto the white brick");
    check(sample(1400,670)>20 && sample(1400,670)<80, "Neri's courtyard sign should glow softly");
    check(sample(1062,450,2)>=32 && sample(1230,450,2)>=128, 'facade normals stay outside the neon sentinel');
    let tube = 0;
    for (let y = 140; y <= 188; y += 2) for (let x = 1138; x <= 1178; x += 2) if (sample(x, y, 2) === 0) tube++;
    check(tube > 60 && tube < 320, `neon sentinel should cover only the B tubing (${tube} samples)`);
    check(sample(834,894)===0, 'street should stay unlit');
  } else if (id === 'homestead') {
    const albRgba = await sharp(albedo.file).ensureAlpha().raw().toBuffer();
    const bulbAlpha = albRgba[(458 * 1672 + 677) * 4 + 3];
    check(bulbAlpha === 255, `homestead porch lantern bulb must stay opaque (got alpha=${bulbAlpha})`);
    check(sample(677,458)>180 && sample(677,458)>sample(690,458), 'porch light should taper');
    check(sample(536,508)>sample(890,508) && sample(548,508)===0, 'porch rooms should have distinct lighting');
    check(sample(296,478)>0 && sample(304,478)===0, 'left gable window should light inside its panes');
  } else if (id === 'ranch') {
    check(sample(896,520)>0, 'ranch hay barn should carry a quiet night lantern glow');
  } else if (id === 'bridge-study') {
    check(sample(980,720,1)>0 && sample(740,550,1)===0, 'water reflection must avoid the deck');
    check(sample(1520,560,1)>0 && sample(1540,560,1)>0, "open water must reflect across the former boat position");
  }
  check(poster.meta.width === 1280 && poster.meta.height === 720, 'poster must be 1280×720');
  check(manifest.projection === 'flat' && manifest.horizon > .4 && manifest.horizon < .8,
    'expected a flat illustration with a calibrated horizon');
  if (albedo.meta.width === 1672 && albedo.meta.height === height) await checkAlpha(albedo.file, 1672, height);
}

for (const window of windows) {
  const before = failures;
  try {
    await validate(window);
  } catch (error) {
    failures++;
    console.error(`  FAIL ${window.id}: ${error.message}`);
  }
  if (failures === before) console.log(`PASS ${window.id}`);
}
if (failures) {
  console.error(`${failures} validation check(s) failed.`);
  process.exitCode = 1;
}
