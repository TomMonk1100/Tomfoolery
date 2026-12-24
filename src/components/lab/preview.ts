/**
 * Small copies of the experiment pictures, made while the site is built.
 * Pip files one 1440 x 686 PNG (often over half a megabyte); the lab shows it
 * a few hundred pixels wide, so it gets a WebP at that size and a blur of a
 * few hundred bytes to stand in until it arrives. Nothing extra to file.
 */
import { join } from 'node:path';
import sharp from 'sharp';

export const PREVIEW_WIDTHS = [480, 640, 960] as const;

export const previewPath = (image: string) => join(process.cwd(), 'public', image);
const previewUrl = (id: string, width: number) => `/projects/thumb/${id}-${width}.webp`;

const blurs = new Map<string, Promise<string>>();
function blur(image: string): Promise<string> {
  let made = blurs.get(image);
  if (!made) {
    made = sharp(previewPath(image)).resize(24).webp({ quality: 40 }).toBuffer()
      .then((b) => `data:image/webp;base64,${b.toString('base64')}`);
    blurs.set(image, made);
  }
  return made;
}

/** What to put on an <img> for a piece's preview, `shown` being its CSS width. */
export async function preview(entry: { id: string; data: { image?: string } }, shown: string) {
  const { image } = entry.data;
  if (!image) return undefined;
  return {
    src: previewUrl(entry.id, PREVIEW_WIDTHS[0]),
    srcset: PREVIEW_WIDTHS.map((w) => `${previewUrl(entry.id, w)} ${w}w`).join(', '),
    sizes: shown,
    style: `background:#1B1538 url("${await blur(image)}") 50% 50% / cover no-repeat`,
  };
}
