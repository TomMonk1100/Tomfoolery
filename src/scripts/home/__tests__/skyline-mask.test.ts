import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '../../../..');

describe('homepage skyline masking and compositing', () => {
  it.each(['homestead', 'ranch', 'town', 'lake'] as const)(
    '%s-sky-mask.webp is a fail-safe sky mask (opaque sky, transparent ground)',
    async (place) => {
      const file = path.join(ROOT, `public/images/places/${place}-sky-mask.webp`);
      const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect(info.width).toBe(1254);
      expect(info.height).toBe(705);

      // Top-center sky must be opaque (letters show through).
      let skyOpaque = 0;
      let skySamples = 0;
      for (let y = 0; y < 40; y += 4) {
        for (let x = Math.floor(info.width * 0.35); x < Math.floor(info.width * 0.65); x += 4) {
          skySamples++;
          if (data[(y * info.width + x) * 4 + 3] >= 240) skyOpaque++;
        }
      }
      expect(skyOpaque / skySamples).toBeGreaterThan(0.95);

      // Bottom ground must be transparent (letters stay hidden behind foreground).
      let groundClear = 0;
      let groundSamples = 0;
      for (let y = info.height - 20; y < info.height; y += 4) {
        for (let x = 0; x < info.width; x += 8) {
          groundSamples++;
          if (data[(y * info.width + x) * 4 + 3] <= 16) groundClear++;
        }
      }
      expect(groundClear / groundSamples).toBeGreaterThan(0.95);
    },
  );

  it('keeps the live logo mask fail-safe and avoids child layer escape or stage stacking traps', async () => {
    const dayCss = await fs.readFile(path.join(ROOT, 'src/styles/day.css'), 'utf8');
    const diveCss = await fs.readFile(path.join(ROOT, 'src/styles/home/dive.css'), 'utf8');
    const dayTs = await fs.readFile(path.join(ROOT, 'src/scripts/home/day.ts'), 'utf8');

    expect(dayCss).not.toMatch(/mask-composite:\s*(exclude|xor)/);
    expect(dayCss).toContain('-sky-mask.webp');
    expect(dayCss).toContain('.skyline__still { transition: opacity 700ms ease, visibility 0s; }');

    // Promoting individual letters inside a masked ancestor causes mask-escape flickering in Safari/Chrome.
    expect(diveCss).not.toMatch(/\.skyline__words[^{]*\{[^}]*will-change/);
    // Scaling .sky-v2__stage directly creates a stacking context trapping .sky-v2__living behind .skyline__words.
    expect(diveCss).not.toMatch(/\.sky-v2__stage\s*\{[^}]*transform:/);

    // Avoid firing dive.ts's MutationObserver on every Sky Window render frame.
    expect(dayTs).toContain('if (now.dataset.view !== id) now.dataset.view = id;');
  });
});
