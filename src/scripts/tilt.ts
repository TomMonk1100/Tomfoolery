/**
 * Foil cards that lean toward the finger or the mouse. Sets `rotate` on the
 * card and --mx/--my (0 to 1) for the light on it. Needs `perspective` on the
 * card's parent. Returns a cleanup.
 */
export function tilt(el: HTMLElement, degrees = 14): () => void {
  const controller = new AbortController();
  const { signal } = controller;

  const lean = (event: PointerEvent) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = (el.parentElement ?? el).getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - box.left) / Math.max(1, box.width)));
    const y = Math.min(1, Math.max(0, (event.clientY - box.top) / Math.max(1, box.height)));
    const ax = 0.5 - y;
    const ay = x - 0.5;
    el.style.rotate = `${ax.toFixed(3)} ${ay.toFixed(3)} 0 ${(Math.hypot(ax, ay) * degrees * 2).toFixed(1)}deg`;
    el.style.setProperty('--mx', x.toFixed(3));
    el.style.setProperty('--my', y.toFixed(3));
    el.classList.add('is-lit');
  };
  const rest = () => {
    el.style.rotate = '';
    el.style.removeProperty('--mx');
    el.style.removeProperty('--my');
    el.classList.remove('is-lit');
  };

  el.addEventListener('pointerdown', lean, { signal });
  el.addEventListener('pointermove', lean, { signal });
  el.addEventListener('pointerleave', rest, { signal });
  el.addEventListener('pointercancel', rest, { signal });
  el.addEventListener('pointerup', (event) => { if (event.pointerType !== 'mouse') rest(); }, { signal });

  return () => {
    controller.abort();
    rest();
  };
}
