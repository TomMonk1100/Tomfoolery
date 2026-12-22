/**
 * Cut the round coffee surface out of each latte photograph.
 *
 * src/data/latte-discs.json says where each cup sits in its photo. `cup` is
 * the ellipse of the coffee surface: [centre x, centre y, half width, half
 * height, tilt in degrees]. The centre is a fraction of the photo's width and
 * height; both radii are fractions of its width; the tilt is only there when
 * the cup leans. `mug` names the glaze the coffee page draws the cup in.
 *
 * Each ellipse is stretched back into a circle, so the site can show it as a
 * cup seen from above, on the coffee page and as the O's in the giant titles.
 * Each has a half-size copy for small screens, and the three cups in the nav
 * wordmark have a tiny one.
 *
 *   node scripts/build-latte-discs.mjs            build missing discs
 *   node scripts/build-latte-discs.mjs --all      rebuild every disc
 *   node scripts/build-latte-discs.mjs --check    fail if a disc is missing
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const photos = join(root, 'public/images/coffee');
const discs = join(photos, 'discs');
const SIZE = 480;
const SMALL = 240;
const TINY = 96;
const WORDMARK = new Set(['latte-rosetta-doorway', 'latte-art-bear-tulip', 'latte-heart-brown-cup']);

const table = JSON.parse(readFileSync(join(root, 'src/data/latte-discs.json'), 'utf8'));
const all = process.argv.includes('--all');
const check = process.argv.includes('--check');

const filesFor = (name) => [
  { size: SIZE, file: join(discs, `${name}.webp`) },
  { size: SMALL, file: join(discs, `${name}-${SMALL}.webp`) },
  ...(WORDMARK.has(name) ? [{ size: TINY, file: join(discs, `${name}-${TINY}.webp`) }] : []),
];

if (check) {
  const missing = Object.keys(table).filter((name) => filesFor(name).some(({ file }) => !existsSync(file)));
  if (missing.length) {
    console.error(`Missing latte discs: ${missing.join(', ')}. Run node scripts/build-latte-discs.mjs`);
    process.exit(1);
  }
  console.log(`Latte discs: all ${Object.keys(table).length} are present.`);
  process.exit(0);
}

/** Stretch the tilted ellipse into a circle that fills a SIZE square. */
async function flatten(file, [cx, cy, rx, ry, tilt = 0]) {
  const { width, height } = await sharp(file).metadata();
  const half = SIZE / 2;
  const pad = Math.ceil(rx * width * 0.5);
  const reach = Math.ceil(Math.max(rx, ry) * width * 1.25);
  const left = Math.max(0, Math.round(cx * width) - reach);
  const top = Math.max(0, Math.round(cy * height) - reach);
  const crop = {
    left,
    top,
    width: Math.min(width, Math.round(cx * width) + reach) - left,
    height: Math.min(height, Math.round(cy * height) + reach) - top,
  };
  const padded = await sharp(file)
    .extract(crop)
    .extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'copy' })
    .png({ compressionLevel: 1 })
    .toBuffer();

  const [cos, sin] = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)];
  const [along, across] = [half / (rx * width), half / (ry * width)];
  const a = along * cos * cos + across * sin * sin;
  const b = (along - across) * cos * sin;
  const d = along * sin * sin + across * cos * cos;
  const [w, h] = [crop.width + pad * 2, crop.height + pad * 2];
  const [px, py] = [cx * width - left + pad, cy * height - top + pad];
  const x = a * px + b * py - Math.min(0, a * w, b * h, a * w + b * h);
  const y = b * px + d * py - Math.min(0, b * w, d * h, b * w + d * h);

  const flat = await sharp(padded).affine([[a, b], [b, d]], { interpolator: 'bicubic' }).png({ compressionLevel: 1 }).toBuffer();
  return sharp(flat)
    .extract({ left: Math.max(0, Math.round(x - half)), top: Math.max(0, Math.round(y - half)), width: SIZE, height: SIZE })
    .png({ compressionLevel: 1 })
    .toBuffer();
}

mkdirSync(discs, { recursive: true });
let built = 0;
for (const [name, { cup }] of Object.entries(table)) {
  const targets = filesFor(name).filter(({ file }) => all || !existsSync(file));
  if (targets.length === 0) continue;
  const disc = await flatten(join(photos, `${name}.webp`), cup);
  for (const { size, file } of targets) {
    await sharp(disc).resize(size, size, { kernel: 'lanczos3' }).webp({ quality: 80, effort: 5 }).toFile(file);
    built += 1;
  }
}
console.log(`Built ${built} latte disc files.`);
