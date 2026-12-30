/** One experiment in its frame: sizing it, starting it over, and full screen. */

/* Most pieces are ordinary pages that scroll. Those get a frame as tall as
   they are, so there is one scrollbar instead of two. Pieces that fill
   whatever window they are given (games, wall-sized art) keep the fixed
   height from the stylesheet. */
function fitFrame(frame: HTMLElement, iframe: HTMLIFrameElement, signal: AbortSignal) {
  let observer: ResizeObserver | null = null;
  const viewport = iframe.parentElement;
  if (!viewport) return () => {};
  const isExpanded = () => frame.classList.contains('is-expanded') || document.fullscreenElement === frame;

  const contentHeight = (doc: Document) => {
    const box = doc.body.getBoundingClientRect();
    const style = getComputedStyle(doc.body);
    return Math.ceil(box.height + parseFloat(style.marginTop) + parseFloat(style.marginBottom));
  };
  const setup = () => {
    observer?.disconnect();
    if (isExpanded()) return;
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
    const fit = () => {
      if (isExpanded()) return;
      viewport.style.setProperty('--fit', `${contentHeight(doc)}px`);
    };
    fit();
    viewport.classList.add('is-fitted');
    observer = new ResizeObserver(fit);
    observer.observe(doc.body);
  };
  iframe.addEventListener('load', setup, { signal });
  signal.addEventListener('abort', () => observer?.disconnect());
  if (iframe.contentDocument?.readyState === 'complete') setup();
  return setup;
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
    interface TrackedPlayer {
      ctx: AudioContext;
      active: Set<AudioScheduledSourceNode>;
      endTimes: WeakMap<AudioScheduledSourceNode, number>;
    }
    let players: TrackedPlayer[] = [];
    const trackNode = (entry: TrackedPlayer, node: AudioScheduledSourceNode) => {
      const done = () => {
        entry.active.delete(node);
        entry.endTimes.delete(node);
      };
      node.addEventListener('ended', done, { once: true });
      const origStart = node.start;
      node.start = ((...args: [when?: number, offset?: number, duration?: number]) => {
        entry.active.add(node);
        const [when, , duration] = args;
        if (typeof duration === 'number' && Number.isFinite(duration)) {
          const startAt = Math.max(typeof when === 'number' && Number.isFinite(when) ? when : entry.ctx.currentTime, entry.ctx.currentTime);
          entry.endTimes.set(node, startAt + Math.max(0, duration));
        }
        return Reflect.apply(origStart, node, args);
      }) as typeof node.start;
      const origStop = node.stop.bind(node);
      node.stop = ((when?: number) => {
        const stopAt = typeof when === 'number' && Number.isFinite(when) ? when : entry.ctx.currentTime;
        if (stopAt <= entry.ctx.currentTime) done();
        else entry.endTimes.set(node, stopAt);
        return origStop(when);
      }) as typeof node.stop;
    };
    const hasActiveAudio = () => {
      players = players.filter((p) => p.ctx.state !== 'closed');
      for (const entry of players) {
        if (entry.ctx.state !== 'running') continue;
        const now = entry.ctx.currentTime;
        for (const node of entry.active) {
          const end = entry.endTimes.get(node);
          if (end !== undefined && now >= end) {
            entry.active.delete(node);
            entry.endTimes.delete(node);
          }
        }
        if (entry.active.size > 0) return true;
      }
      return false;
    };
    if (win.AudioContext) {
      win.AudioContext = new Proxy(win.AudioContext, {
        construct(Context, options) {
          const ctx: AudioContext = new Context(...options);
          const entry: TrackedPlayer = { ctx, active: new Set(), endTimes: new WeakMap() };
          const origOsc = ctx.createOscillator.bind(ctx);
          ctx.createOscillator = () => {
            const node = origOsc();
            trackNode(entry, node);
            return node;
          };
          const origBuf = ctx.createBufferSource.bind(ctx);
          ctx.createBufferSource = () => {
            const node = origBuf();
            trackNode(entry, node);
            return node;
          };
          players.push(entry);
          return ctx;
        },
      });
    }
    win.requestAnimationFrame = (step) => {
      if (seen || hasActiveAudio()) return ask(step);
      held.set(--lastId, step);
      return lastId;
    };
    win.cancelAnimationFrame = (id) => {
      if (!held.delete(id)) {
        const mapped = released.get(id);
        if (mapped !== undefined) {
          released.delete(id);
          cancel(mapped);
        } else {
          cancel(id);
        }
      }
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
  let wasExpanded = false;
  let refit = () => {};

  const sync = () => {
    const on = document.fullscreenElement === frame || frame.classList.contains('is-expanded');
    full.setAttribute('aria-pressed', String(on));
    full.textContent = on ? 'Exit full screen' : 'Full screen';
    if (wasExpanded && !on) refit();
    wasExpanded = on;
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

  refit = fitFrame(frame, iframe, signal);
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
