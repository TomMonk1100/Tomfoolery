/** Pip's newest picture, made small: the originals are too heavy for a paper boat. */
import path from 'node:path';
import sharp from 'sharp';
import type { APIRoute } from 'astro';
import { projectPicture } from '../../lib/whats-new';

export const GET: APIRoute = async () => {
  const file = path.join(process.cwd(), 'public', projectPicture());
  const { channels } = await sharp(file).stats();
  const colorChannels = channels.slice(0, 3);
  const dark = colorChannels.length > 0 && colorChannels.reduce((sum, ch) => sum + ch.mean, 0) / colorChannels.length < 60;
  let picture = sharp(file);
  if (dark) {
    // A dark, busy picture is mud at thumbnail size: come in close and turn the lamp up.
    const { width = 0, height = 0 } = await picture.metadata();
    picture = picture.extract({ left: 0, top: 0, width: Math.round(width * 0.46), height: Math.round(height * 0.46) }).linear(1.9, 10).modulate({ saturation: 1.15 });
  }
  const data = await picture
    .resize(560, 420, { fit: 'cover' })
    .webp({ quality: 76 })
    .toBuffer();
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/webp' } });
};
