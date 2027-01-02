/**
 * Async cached loader for Jungle Bounce painted biome backdrops and
 * 8 animal guardian portraits. Never blocks the render loop.
 */
import { BOARD_BIOMES, MASTER_LIST } from '../data/masters';

const cache = new Map<string, HTMLImageElement>();
const loading = new Set<string>();

export function getImage(src: string): HTMLImageElement | null {
  if (!src || typeof Image === 'undefined') return null;
  const hit = cache.get(src);
  if (hit && hit.complete && hit.naturalWidth > 0) return hit;
  if (!loading.has(src)) {
    loading.add(src);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      cache.set(src, img);
      loading.delete(src);
    };
    img.onerror = () => {
      loading.delete(src);
    };
    img.src = src;
  }
  return null;
}

export function preloadPeggleAssets(): void {
  const urls = new Set<string>(Object.values(BOARD_BIOMES));
  for (const m of MASTER_LIST) {
    urls.add(m.portrait);
  }
  urls.add('/images/jungle/river-cheer.webp');
  urls.add('/images/jungle/river-gasp.webp');
  urls.forEach((url) => getImage(url));
}
