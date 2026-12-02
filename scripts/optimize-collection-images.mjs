import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const targets = [
  { name: 'pikachu-binder.webp', dir: 'public/images/pokemon', widths: [640, 1200] },
  { name: 'slowpoke-binder.webp', dir: 'public/images/pokemon', widths: [640, 1200] },
  { name: 'now-bats.webp', dir: 'public/images', widths: [640] }
];

async function run() {
  for (const target of targets) {
    const inputPath = path.join(target.dir, target.name);
    if (!fs.existsSync(inputPath)) {
      console.error(`Error: Source file not found: ${inputPath}`);
      process.exit(1);
    }

    const ext = path.extname(target.name);
    const basename = path.basename(target.name, ext);

    for (const w of target.widths) {
      const outName = `${basename}-${w}${ext}`;
      const outPath = path.join(target.dir, outName);

      const image = sharp(inputPath);
      const metadata = await image.metadata();

      // Without enlargement: if original width < w, don't resize larger, or resize to metadata.width if w is larger?
      // Wait, "without enlargement" means if metadata.width < w, we should probably skip or use metadata.width. But let's check standard behavior: sharp's resize has `withoutEnlargement: true`.
      const targetWidth = metadata.width < w ? metadata.width : w;

      const info = await image
        .resize({ width: targetWidth, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(outPath);

      const stats = fs.statSync(outPath);
      const sizeKb = (stats.size / 1024).toFixed(1);

      console.log(`${outPath} | ${info.width} x ${info.height} | ${sizeKb} KB`);
    }
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
