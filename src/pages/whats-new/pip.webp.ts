/** Pip's newest picture, made small: the originals are too heavy for a paper boat. */
import path from 'node:path';
import sharp from 'sharp';
import type { APIRoute } from 'astro';
import { projectPicture } from '../../lib/whats-new';

export const GET: APIRoute = async () => {
  const data = await sharp(path.join(process.cwd(), 'public', projectPicture()))
    .resize(560, 420, { fit: 'cover' })
    .webp({ quality: 76 })
    .toBuffer();
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/webp' } });
};
