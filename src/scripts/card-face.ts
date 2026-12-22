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

export function cardFace({ name, num, src, hiRes, lazy = true }: FaceOptions): HTMLSpanElement {
  const face = document.createElement('span');
  face.className = 'cface';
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
