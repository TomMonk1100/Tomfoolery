/**
 * The face-down sleeve under every piece of card art. The picture lies on top,
 * so while it loads, or if it never arrives, you still see which card it is.
 * The markup matches src/components/CardFace.astro, which also has the styles.
 */
interface FaceOptions {
  readonly name?: string;
  readonly num?: string;
  readonly src?: string;
  /** A sharper picture to try first; `src` is what it falls back to. */
  readonly hiRes?: string;
  readonly lazy?: boolean;
}

/** Jewel tones for sleeves whose set has no cloth colour to borrow. */
const HUES = [228, 262, 318, 352, 22, 158, 192, 212];

/** Steady per card, so the same sleeve always looks the same: its colour, how it sits, when the light catches it. */
export function sleeveStyle(seed: string): string {
  let h = 2166136261;
  for (const char of seed) h = Math.imul(h ^ char.charCodeAt(0), 16777619) >>> 0;
  const part = (shift: number) => ((h >>> shift) & 255) / 255;
  return [
    `--hue:${HUES[h % HUES.length]}`,
    `--tip:${((part(8) - 0.5) * 3.6).toFixed(2)}deg`,
    `--late:${(-part(16) * 5.5).toFixed(2)}s`,
    `--turn:${Math.round(part(24) * 360)}deg`,
  ].join(';');
}

export function cardFace({ name, num, src, hiRes, lazy = true }: FaceOptions): HTMLSpanElement {
  const face = document.createElement('span');
  face.className = 'cface';
  face.style.cssText = sleeveStyle(`${name ?? ''}|${num ?? ''}|${src ?? ''}`);
  const back = document.createElement('span');
  back.className = 'cface__back';
  back.setAttribute('aria-hidden', 'true');
  const number = document.createElement('span');
  number.className = 'cface__num';
  number.textContent = num ? `#${num.split('/')[0]}` : name ? 'Sealed' : '';
  const seal = document.createElement('span');
  seal.className = 'cface__seal';
  const label = document.createElement('span');
  label.className = 'cface__name';
  label.textContent = name ?? '';
  back.append(number, seal, label);
  face.append(back);

  if (src) {
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.dataset.managed = '';
    if (lazy) img.loading = 'lazy';
    // Unseen until it is in, then it fades up over the sleeve (CardFace.astro).
    img.className = 'is-wait';
    img.addEventListener('error', () => {
      if (hiRes && img.getAttribute('src') === hiRes && hiRes !== src) img.src = src;
      else img.remove();
    });
    img.src = hiRes || src;
    face.append(img);
  }
  return face;
}
