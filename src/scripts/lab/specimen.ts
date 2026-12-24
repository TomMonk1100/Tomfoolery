/** One experiment in its frame: sizing it, starting it over, and full screen. */

/* Most pieces are ordinary pages that scroll. Those get a frame as tall as
   they are, so there is one scrollbar instead of two. Pieces that fill
   whatever window they are given (games, wall-sized art) keep the fixed
   height from the stylesheet. */
function fitFrame(iframe: HTMLIFrameElement, signal: AbortSignal) {
  let observer: ResizeObserver | null = null;
  const viewport = iframe.parentElement;
  if (!viewport) return;

  const contentHeight = (doc: Document) => {
    const box = doc.body.getBoundingClientRect();
    const style = getComputedStyle(doc.body);
    return Math.ceil(box.height + parseFloat(style.marginTop) + parseFloat(style.marginBottom));
  };
  const setup = () => {
    observer?.disconnect();
    const doc = iframe.contentDocument;
    if (!doc?.body || doc.URL === 'about:blank') return;
    viewport.classList.remove('is-fitted');
    /* A page that measures the same in a short and a tall window does not
       depend on the window, so it is safe to size the window to it. */
    iframe.style.height = '320px';
    const short = contentHeight(doc);
    iframe.style.height = '900px';
    const tall = contentHeight(doc);
    iframe.style.height = '';
    if (Math.abs(short - tall) > 4 || short < 330) return;
    const fit = () => viewport.style.setProperty('--fit', `${contentHeight(doc)}px`);
    fit();
    viewport.classList.add('is-fitted');
    observer = new ResizeObserver(fit);
    observer.observe(doc.body);
  };
  iframe.addEventListener('load', setup, { signal });
  signal.addEventListener('abort', () => observer?.disconnect());
  if (iframe.contentDocument?.readyState === 'complete') setup();
}

/* Pieces animate for as long as they are open, and a browser does not slow a
   frame just because you scrolled past it. Out of sight, a piece's next frame
   is held until it is back, much as a hidden tab would do. One that is
   playing music carries on, so you can listen while you read. */
function restOutOfSight(iframe: HTMLIFrameElement, signal: AbortSignal) {
  let seen = true;
  let wake = () => {};
  const setup = () => {
    const win = iframe.contentWindow as (Window & typeof globalThis) | null;
    if (!win || iframe.contentDocument?.URL === 'about:blank') return;
    const ask = win.requestAnimationFrame.bind(win);
    const cancel = win.cancelAnimationFrame.bind(win);
    /* Held frames get ids below zero, so they never clash with the browser's. */
    const held = new Map<number, FrameRequestCallback>();
    const released = new Map<number, number>();
    let lastId = 0;
    const players: AudioContext[] = [];
    if (win.AudioContext) {
      win.AudioContext = new Proxy(win.AudioContext, {
        construct(Context, options) {
          const player: AudioContext = new Context(...options);
          players.push(player);
          return player;
        },
      });
    }
    win.requestAnimationFrame = (step) => {
      if (seen || players.some((player) => player.state === 'running')) return ask(step);
      held.set(--lastId, step);
      return lastId;
    };
    win.cancelAnimationFrame = (id) => {
      if (!held.delete(id)) cancel(released.get(id) ?? id);
    };
    wake = () => {
      const steps = [...held];
      held.clear();
      for (const [id, step] of steps) {
        released.set(id, ask((now) => { released.delete(id); step(now); }));
      }
    };
  };
  iframe.addEventListener('load', setup, { signal });
  if (iframe.contentDocument?.readyState === 'complete') setup();
  const watch = new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    if (seen) wake();
  }, { rootMargin: '200px 0px' });
  watch.observe(iframe);
  signal.addEventListener('abort', () => watch.disconnect());
}

function mountFrame(frame: HTMLElement, signal: AbortSignal) {
  const iframe = frame.querySelector<HTMLIFrameElement>('iframe[data-specimen-src]')!;
  const reset = frame.querySelector<HTMLButtonElement>('[data-specimen-reset]')!;
  const full = frame.querySelector<HTMLButtonElement>('[data-specimen-fullscreen]')!;

  const sync = () => {
    const on = document.fullscreenElement === frame || frame.classList.contains('is-expanded');
    full.setAttribute('aria-pressed', String(on));
    full.textContent = on ? 'Exit full screen' : 'Full screen';
  };
  /* Phones without real full screen get the frame stretched over the page. */
  const collapse = () => {
    if (!frame.classList.contains('is-expanded')) return;
    frame.classList.remove('is-expanded');
    document.documentElement.style.removeProperty('overflow');
    sync();
  };

  /* A lit "warming up" screen covers the frame until the piece has loaded. */
  const warm = frame.querySelector<HTMLElement>('[data-specimen-warm]');
  let patience = 0;
  const ready = () => {
    window.clearTimeout(patience);
    warm?.classList.add('is-ready');
  };
  const warming = () => {
    warm?.classList.remove('is-ready');
    window.clearTimeout(patience);
    /* Never leave the piece covered: a load event can be missed. */
    patience = window.setTimeout(ready, 12000);
  };
  iframe.addEventListener('load', () => { if (iframe.contentDocument?.URL !== 'about:blank') ready(); }, { signal });
  warming();
  const doc = iframe.contentDocument;
  if (doc && doc.URL !== 'about:blank' && doc.readyState === 'complete') ready();
  signal.addEventListener('abort', () => window.clearTimeout(patience));

  fitFrame(iframe, signal);
  restOutOfSight(iframe, signal);
  sync();

  reset.addEventListener('click', () => {
    const src = new URL(iframe.dataset.specimenSrc!, location.href).href;
    warming();
    try {
      iframe.contentWindow!.location.replace(src);
    } catch {
      iframe.src = src;
    }
  }, { signal });

  full.addEventListener('click', async () => {
    if (document.fullscreenElement === frame) {
      await document.exitFullscreen().catch(() => {});
      return sync();
    }
    if (frame.classList.contains('is-expanded')) return collapse();
    if (typeof frame.requestFullscreen === 'function' && document.fullscreenEnabled !== false) {
      try {
        await frame.requestFullscreen();
        return sync();
      } catch {
        /* fall through to the stretched frame */
      }
    }
    frame.classList.add('is-expanded');
    document.documentElement.style.overflow = 'hidden';
    sync();
  }, { signal });

  document.addEventListener('fullscreenchange', sync, { signal });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') collapse(); }, { signal });
  signal.addEventListener('abort', () => {
    collapse();
    if (document.fullscreenElement === frame) void document.exitFullscreen().catch(() => {});
  });
}

export function mountSpecimen(signal: AbortSignal): void {
  document.querySelectorAll<HTMLElement>('[data-specimen-frame]').forEach((frame) => mountFrame(frame, signal));

  /* Pip waves when you arrive, and again whenever you say hello. */
  const pip = document.querySelector<HTMLElement>('[data-hello-pip]');
  if (!pip) return;
  const wave = () => {
    pip.classList.remove('is-waving');
    void pip.offsetWidth;
    pip.classList.add('is-waving');
  };
  pip.addEventListener('click', wave, { signal });
  pip.addEventListener('animationend', (e) => { if (e.animationName.includes('pip-wave')) pip.classList.remove('is-waving'); }, { signal });
  const hello = setTimeout(wave, 900);
  signal.addEventListener('abort', () => clearTimeout(hello));
}
