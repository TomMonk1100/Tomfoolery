/** /projects/thumb/<slug>-<width>.webp: see src/components/lab/preview.ts. */
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';
import { PREVIEW_WIDTHS, previewPath } from '../../../components/lab/preview';

export const getStaticPaths: GetStaticPaths = async () =>
  (await getCollection('projects')).flatMap((entry) =>
    entry.data.image
      ? PREVIEW_WIDTHS.map((width) => ({ params: { name: `${entry.id}-${width}` }, props: { image: entry.data.image, width } }))
      : []
  );

export const GET: APIRoute = async ({ props }) => {
  const webp = await sharp(previewPath(props.image)).resize(props.width).webp({ quality: 82, smartSubsample: true }).toBuffer();
  return new Response(new Uint8Array(webp), { headers: { 'Content-Type': 'image/webp' } });
};
