/* Lab kit: the small drawing helpers Pip's pieces share.
   Load it with a plain <script src="/projects/_lab-kit.js"></script> before
   the piece's own script. Nothing here knows about any one experiment.

     Lab.stage(canvas, ratio, draw)  crisp canvas that fills its card.
                                     draw(ctx, W, H) is in CSS pixels, and is
                                     called again whenever the size changes.
                                     Returns { redraw, refit }; refit when
                                     the ratio itself has changed.
     Lab.loop(step)                  step(dt, now) each frame, skipped while the
                                     tab is hidden. Returns { stop }.
     Lab.reduced                     true when the visitor asked for less motion.
     Lab.c                           the lab palette.
     Lab.seg(container, onPick)      one-of-many buttons (data-v on each). */
(function () {
  'use strict';
  const c = {
    bg: '#0c0f16', panel: '#1a1f2c', line: 'rgba(235,224,204,.13)',
    ink: '#efe9dc', muted: '#a8b0c2',
    gold: '#e4a853', cyan: '#7dcfff', green: '#9ece6a',
    pink: '#f7768e', purple: '#bb9af7', orange: '#ff9e64',
  };
  const font = (px, weight) => (weight || 500) + ' ' + px + 'px "Inter Variable", system-ui, sans-serif';

  function stage(canvas, ratio, draw) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    function redraw() { if (W) draw(ctx, W, H); }
    function fit() {
      const w = Math.round(canvas.clientWidth);
      if (!w) return;
      const r = typeof ratio === 'function' ? ratio(w) : ratio;
      const h = Math.round(w * r);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === W && h === H) return;
      W = w; H = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.aspectRatio = w + ' / ' + h;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      redraw();
    }
    fit();
    new ResizeObserver(fit).observe(canvas);
    return { redraw, refit: () => { W = 0; fit(); }, get W() { return W; }, get H() { return H; } };
  }

  function loop(step) {
    let last = performance.now(), on = true;
    function frame(now) {
      if (!on) return;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (!document.hidden) step(dt, now);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { stop() { on = false; } };
  }

  function seg(container, onPick) {
    const btns = Array.from(container.querySelectorAll('button[data-v]'));
    function set(v) {
      btns.forEach((b) => {
        const on = b.dataset.v === String(v);
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
    btns.forEach((b) => b.addEventListener('click', () => { set(b.dataset.v); onPick(b.dataset.v); }));
    return { set };
  }

  window.Lab = {
    c, font, stage, loop, seg,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
})();
