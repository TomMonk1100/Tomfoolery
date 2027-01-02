/**
 * Async cached loader for Tom's real cutouts, Theo mood sprites, and latte discs.
 * Never blocks the render loop: returns null while loading or on error.
 */
import { BOARD_ART_DISCS, MASTER_LIST } from '../data/masters';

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
  const urls = new Set<string>([
    ...BOARD_ART_DISCS,
    '/images/cutouts/pet-scout-body.webp',
    '/images/cutouts/pet-scout-tail.webp',
    '/images/cutouts/pet-theo.webp',
    '/images/theo-mouse/o-theo.webp',
  ]);
  for (const m of MASTER_LIST) {
    urls.add(m.portrait);
    urls.add(m.icon);
    if (m.moodSprites) {
      Object.values(m.moodSprites).forEach((u) => urls.add(u));
    }
  }
  urls.forEach((url) => getImage(url));
}
