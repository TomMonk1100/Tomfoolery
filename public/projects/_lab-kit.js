/* Lab kit: the small drawing helpers Pip's pieces share.
   Load it with a plain <script src="/projects/_lab-kit.js"></script> before
   the piece's own script. Nothing here knows about any one experiment.

     Lab.stage(canvas, ratio, draw)  crisp canvas that fills its card.
                                     draw(ctx, W, H) is in CSS pixels, and is
                                     called again whenever the size changes.
                                     Returns { redraw, refit }; refit when
                                     the ratio itself has changed.
     Lab.sheet(canvas, redraw)       the same for a chart that draws itself.
     Lab.loop(step)                  step(dt, now) each frame, skipped while the
                                     tab is hidden. Returns { stop }.
     Lab.reduced                     true when the visitor asked for less motion.
     Lab.c                           the lab palette.
     Lab.seg(container, onPick)      one-of-many buttons (data-v on each).
     Lab.wide(w)                     the usual stage ratio, taller on a phone.
     Lab.ramp(t, a)                  the lab's one color scale, 0 to 1: indigo,
                                     violet, rose, orange, gold, cream. Use it for
                                     anything that runs low to high or old to new.
     Lab.rampRGB(t)                  the same as [r, g, b], for pixel work.
     Lab.ink(ctx, W, H)              the plain backdrop, softly lit from above.
     Lab.meadow(ctx, W, H)           the night meadow backdrop.
     Lab.glow(ctx, x, y, r, rgb, a)  a soft point of light; rgb is '255,200,90'.
     Lab.label(ctx, text, x, y, o)   words on the picture, with a dark halo.
     Lab.domino(ctx, x, y, w, h, a, b, tint)  a domino with a and b pips. */
(function () {
  'use strict';
  const c = {
    bg: '#0c0f16', panel: '#1a1f2c', line: 'rgba(235,224,204,.13)',
    ink: '#efe9dc', muted: '#a8b0c2',
    gold: '#e4a853', cyan: '#7dcfff', green: '#9ece6a',
    pink: '#f7768e', purple: '#bb9af7', orange: '#ff9e64',
  };
  const font = (px, weight) => (weight || 500) + ' ' + Math.max(13, px) + 'px "Inter Variable", system-ui, sans-serif';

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

  /* A chart drawn by hand: call at the top of the drawing function. The canvas
     is re-sized to the width it is shown at, so its words stay full size on a
     phone. Returns { ctx, W, H } in CSS pixels. height(w) is optional. */
  function sheet(cv, redraw, height) {
    if (!cv.labSheet) {
      cv.labSheet = { ratio: cv.height / cv.width, w: 0 };
      new ResizeObserver(() => { const w = Math.round(cv.clientWidth); if (w && w !== cv.labSheet.w) redraw(); }).observe(cv);
    }
    const shown = Math.round(cv.clientWidth), W = shown || cv.labSheet.w || 640;
    const H = Math.round(height ? height(W) : Math.max(250, W * cv.labSheet.ratio));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.labSheet.w = shown;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = '100%'; cv.style.height = 'auto';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, W, H };
  }

  function loop(step) {
    let last = performance.now(), on = true, rafId = 0;
    function frame(now) {
      rafId = 0;
      if (!on) return;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (!document.hidden) step(dt, now);
      if (on) rafId = requestAnimationFrame(frame);
    }
    rafId = requestAnimationFrame(frame);
    return {
      stop() {
        on = false;
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      },
    };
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

  const wide = (w) => (w < 560 ? 0.72 : 0.5);

  const STOPS = [[38, 43, 96], [94, 72, 160], [184, 86, 146], [238, 130, 98], [245, 196, 104], [255, 243, 214]];
  const LUT = Array.from({ length: 256 }, (_, i) => {
    const p = (i / 255) * (STOPS.length - 1), k = Math.min(STOPS.length - 2, Math.floor(p)), f = p - k;
    return STOPS[k].map((v, j) => Math.round(v + (STOPS[k + 1][j] - v) * f));
  });
  const CSS = LUT.map((v) => 'rgb(' + v.join(',') + ')');
  const at = (t) => Math.max(0, Math.min(255, Math.round((t || 0) * 255)));
  const rampRGB = (t) => LUT[at(t)];
  const ramp = (t, a) => (a == null ? CSS[at(t)] : 'rgba(' + LUT[at(t)].join(',') + ',' + a + ')');

  /* Backdrops are painted once per size and then copied. */
  const painted = new Map();
  function backdrop(name, paint) {
    return (ctx, W, H) => {
      const key = name + W + 'x' + H;
      let cv = painted.get(key);
      if (!cv) {
        if (painted.size > 6) painted.clear();
        cv = document.createElement('canvas');
        const d = Math.min(window.devicePixelRatio || 1, 2);
        cv.width = Math.max(1, Math.round(W * d)); cv.height = Math.max(1, Math.round(H * d));
        const x = cv.getContext('2d'); x.scale(d, d); paint(x, W, H);
        painted.set(key, cv);
      }
      ctx.drawImage(cv, 0, 0, W, H);
    };
  }
  function seeded(seed) {
    return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  }

  const ink = backdrop('ink', (x, W, H) => {
    const g = x.createRadialGradient(W / 2, H * 0.36, 0, W / 2, H * 0.36, Math.hypot(W, H) * 0.62);
    g.addColorStop(0, '#171c30'); g.addColorStop(0.55, '#101422'); g.addColorStop(1, '#0a0c14');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  });

  const meadow = backdrop('meadow', (x, W, H) => {
    const r = seeded(7), g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1024'); g.addColorStop(0.55, '#1a2145'); g.addColorStop(0.8, '#3a2f52'); g.addColorStop(1, '#1a1a26');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 3200; i++) {
      x.fillStyle = 'rgba(255,243,214,' + (0.12 + r() * 0.45) + ')';
      x.beginPath(); x.arc(r() * W, r() * H * 0.6, 0.4 + r() * 0.9, 0, 7); x.fill();
    }
    [[0.7, 0.05, 2.1, '#1b1d38'], [0.79, 0.045, 3.3, '#14172b'], [0.88, 0.03, 1.4, '#0e121f']].forEach(([y, a, f, col], k) => {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, H);
      for (let i = 0; i <= W; i += 6) x.lineTo(i, H * (y + a * Math.sin(i / W * 6.3 * f / 2 + k * 2)));
      x.lineTo(W, H); x.fill();
    });
    x.lineCap = 'round';
    for (let i = 0; i < W / 4; i++) {
      const bx = r() * W, h = H * (0.03 + r() * 0.09), lean = (r() - 0.5) * h * 0.7;
      x.strokeStyle = r() < 0.5 ? '#1d2b2b' : '#17211f'; x.lineWidth = 1 + r();
      x.beginPath(); x.moveTo(bx, H + 2); x.quadraticCurveTo(bx, H - h * 0.6, bx + lean, H - h); x.stroke();
    }
  });

  const sprites = new Map();
  function glow(ctx, x, y, r, rgb, a) {
    let s = sprites.get(rgb);
    if (!s) {
      s = document.createElement('canvas'); s.width = s.height = 128;
      const c2 = s.getContext('2d'), g = c2.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(0.12, 'rgba(' + rgb + ',.95)');
      g.addColorStop(0.4, 'rgba(' + rgb + ',.28)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      c2.fillStyle = g; c2.fillRect(0, 0, 128, 128); sprites.set(rgb, s);
    }
    const was = ctx.globalAlpha; ctx.globalAlpha = was * (a == null ? 1 : Math.max(0, Math.min(1, a)));
    ctx.drawImage(s, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = was;
  }

  function label(ctx, text, x, y, o) {
    o = o || {}; ctx.save();
    ctx.font = font(o.size || 14, o.weight || 600); ctx.textAlign = o.align || 'left';
    ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,12,20,.78)';
    ctx.strokeText(text, x, y); ctx.fillStyle = o.color || c.ink; ctx.fillText(text, x, y); ctx.restore();
  }

  const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
  function domino(ctx, x, y, w, h, a, b, tint) {
    const u = Math.min(w, h), r = u * 0.16, across = w > h;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = u * 0.1; ctx.shadowOffsetY = u * 0.05;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, tint ? tint[0] : '#fff6e2'); g.addColorStop(1, tint ? tint[1] : '#e2cfa6');
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(30,24,40,.35)'; ctx.lineWidth = Math.max(1, u * 0.03); ctx.beginPath();
    if (across) { ctx.moveTo(x + w / 2, y + u * 0.16); ctx.lineTo(x + w / 2, y + h - u * 0.16); }
    else { ctx.moveTo(x + u * 0.16, y + h / 2); ctx.lineTo(x + w - u * 0.16, y + h / 2); }
    ctx.stroke(); ctx.fillStyle = '#231d33';
    [a, b].forEach((n, k) => {
      const cx = across ? x + w * (k ? 0.75 : 0.25) : x + w / 2, cy = across ? y + h / 2 : y + h * (k ? 0.75 : 0.25);
      (PIPS[n] || []).forEach(([i, j]) => {
        if (across) [i, j] = [j, i];
        ctx.beginPath(); ctx.arc(cx + i * u * 0.24, cy + j * u * 0.24, u * 0.072, 0, 7); ctx.fill();
      });
    });
  }

  window.Lab = {
    wide, ramp, rampRGB, ink, meadow, glow, label, domino, seeded,
    c, font, stage, sheet, loop, seg,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
})();
