/** /projects/thumb/<slug>-<width>.webp: see src/components/lab/preview.ts. */
import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';
import { PREVIEW_WIDTHS, previewPath } from '../../../components/lab/preview';

/* In a build every copy is started at once, which lets sharp use all the cores
   instead of making them one at a time as the pages are written. */
const made = new Map<string, Promise<Buffer>>();
function copy(image: string, width: number): Promise<Buffer> {
  const key = `${width} ${image}`;
  let webp = made.get(key);
  if (!webp) {
    webp = sharp(previewPath(image)).resize(width).webp({ quality: 80, effort: 5, smartSubsample: true }).toBuffer();
    webp.catch(() => {}); // the request that wants it reports the failure
    if (import.meta.env.PROD) made.set(key, webp);
  }
  return webp;
}

export const getStaticPaths: GetStaticPaths = async () =>
  (await getCollection('projects')).flatMap((entry) =>
    entry.data.image
      ? PREVIEW_WIDTHS.map((width) => {
          if (import.meta.env.PROD) void copy(entry.data.image!, width);
          return { params: { name: `${entry.id}-${width}` }, props: { image: entry.data.image, width } };
        })
      : []
  );

export const GET: APIRoute = async ({ props }) =>
  new Response(new Uint8Array(await copy(props.image, props.width)), { headers: { 'Content-Type': 'image/webp' } });
