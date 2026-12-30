import { drawPhoto, PHOTO_PX, type Glaze } from './photo';

/** All positions in fractions of the square frame, shared with the loop renderer. */
export type Placement = Readonly<{ x: number; y: number; scale: number }>;

export function placeCup(x: number, y: number, scale: number): Placement {
  const size = Math.min(1, Math.max(.25, Number.isFinite(scale) ? scale : 0.5));
  const fit = (v: number) => Math.min(1 - size / 2, Math.max(size / 2, Number.isFinite(v) ? v : 0.5));
  return { x: fit(x), y: fit(y), scale: size };
}

export function setupStudio(dialog: HTMLDialogElement, changed: () => void) {
  const file = dialog.querySelector<HTMLInputElement>('[data-backdrop]')!;
  const editor = dialog.querySelector<HTMLElement>('[data-studio]')!;
  const range = editor.querySelector<HTMLInputElement>('[data-scale]')!;
  const replace = editor.querySelector<HTMLButtonElement>('[data-replace]')!;
  const tip = editor.querySelector<HTMLElement>('[data-tip]')!;
  const preview = dialog.querySelector<HTMLImageElement>('[data-latte-served-img]')!;
  const note = dialog.querySelector<HTMLElement>('[data-latte-served-note]')!;
  const events = new AbortController();
  const { signal } = events;
  let background: HTMLCanvasElement | null = null;
  let position = placeCup(.5, .5, range.valueAsNumber / 100);
  let active = false;
  let revision = 0;
  let timer = 0;
  const hint = 'Tap the photo or use arrow keys to move the cup. Your photo stays on this device.';
  tip.textContent = hint;
  tip.setAttribute('aria-live', 'polite');
  file.hidden = true;
  file.accept = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif';

  function activate(enabled: boolean) {
    if (!enabled) {
      revision++;
      window.clearTimeout(timer);
    }
    active = enabled;
    editor.hidden = !active;
    preview.style.cursor = active ? 'crosshair' : '';
    if (active) {
      preview.tabIndex = 0;
      preview.setAttribute('aria-description', hint);
    } else {
      preview.removeAttribute('tabindex');
      preview.removeAttribute('aria-description');
    }
  }

  replace.addEventListener('click', () => file.click(), { signal });
  file.addEventListener('change', async () => {
    const selected = file.files?.[0];
    file.value = '';
    if (!selected) return;
    const id = ++revision;
    const label = active ? tip : note;
    let src: string | null = null;
    let bitmap: ImageBitmap | null = null;
    let image: HTMLImageElement | null = null;
    try {
      if (selected.type && !/^image\/(jpeg|jpg|png|webp|avif|heic|heif|gif|bmp)$/i.test(selected.type)) throw Error();
      let source: CanvasImageSource;
      let w: number;
      let h: number;
      if (typeof createImageBitmap === 'function') {
        try {
          bitmap = await createImageBitmap(selected);
          source = bitmap;
          w = bitmap.width;
          h = bitmap.height;
        } catch {
          bitmap?.close();
          bitmap = null;
          src = URL.createObjectURL(selected);
          image = new Image();
          image.src = src;
          await image.decode();
          source = image;
          w = image.naturalWidth;
          h = image.naturalHeight;
        }
      } else {
        src = URL.createObjectURL(selected);
        image = new Image();
        image.src = src;
        await image.decode();
        source = image;
        w = image.naturalWidth;
        h = image.naturalHeight;
      }
      if (id !== revision || !dialog.open) return;
      if (!(w > 0 && h > 0)) throw Error();
      // Keep only the square crop, never the original file or its metadata.
      const crop = document.createElement('canvas');
      crop.width = crop.height = PHOTO_PX;
      const g = crop.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      const side = Math.min(w, h);
      g.fillStyle = '#f6e9ce';
      g.fillRect(0, 0, PHOTO_PX, PHOTO_PX);
      g.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, PHOTO_PX, PHOTO_PX);
      background = crop;
      tip.textContent = hint;
    } catch {
      if (id === revision && dialog.open) label.textContent = 'Could not open that photo. Try a JPEG or PNG.';
      return;
    } finally {
      bitmap?.close();
      if (image) image.src = '';
      if (src) URL.revokeObjectURL(src);
    }
    changed();
  }, { signal });

  function move(x: number, y: number) {
    window.clearTimeout(timer);
    position = placeCup(x, y, range.valueAsNumber / 100);
    changed();
  }
  preview.addEventListener('click', e => {
    if (!active) return;
    const box = preview.getBoundingClientRect();
    if (!box.width || !box.height) return;
    move((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  }, { signal });
  preview.addEventListener('keydown', e => {
    if (!active) return;
    const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
    const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
    if (!x && !y) return;
    e.preventDefault();
    move(position.x + x * .025, position.y + y * .025);
  }, { signal });
  range.addEventListener('input', () => {
    // The editor encodes a full PNG. Coalesce slider events while dragging.
    window.clearTimeout(timer);
    timer = window.setTimeout(() => move(position.x, position.y), 90);
  }, { signal });
  range.addEventListener('change', () => {
    if (position.scale !== range.valueAsNumber / 100) move(position.x, position.y);
  }, { signal });

  function render(coffee: HTMLCanvasElement, glaze: Glaze) {
    const frame = document.createElement('canvas');
    frame.width = frame.height = PHOTO_PX;
    const g = frame.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(background!, 0, 0);
    const { x, y, scale } = position;
    const size = scale * PHOTO_PX;
    g.drawImage(drawPhoto(coffee, glaze, false), x * PHOTO_PX - size/2, y * PHOTO_PX - size/2, size, size);
    return frame;
  }

  return {
    ready: () => !!background,
    render,
    placement: () => position,
    activate,
    dispose() {
      activate(false);
      events.abort();
      background = null;
    },
  };
}
