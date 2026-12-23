/* Shared view for Boids and Predator: the sky, the birds, the compass that
   shows which way everyone is facing, and the agreement-over-time chart.
   It only reads the simulation; the tested cores in each page do the work. */
(function () {
  'use strict';
  const C = Lab.c;
  const hue = (b) => (Math.atan2(b.vy, b.vx) * 180 / Math.PI + 360) % 360;
  const birdColour = (b, a) => 'hsla(' + hue(b) + ',78%,70%,' + (a == null ? 1 : a) + ')';

  function bird(ctx, x, y, ang, s, flap) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.quadraticCurveTo(4, -1.7, 2.2, -1.5);
    ctx.quadraticCurveTo(0, -6 * flap, -5.5, -9.5 * flap);
    ctx.quadraticCurveTo(-2.6, -4 * flap, -2.6, -1.3);
    ctx.lineTo(-8, -2.4); ctx.lineTo(-6.4, 0); ctx.lineTo(-8, 2.4); ctx.lineTo(-2.6, 1.3);
    ctx.quadraticCurveTo(-2.6, 4 * flap, -5.5, 9.5 * flap);
    ctx.quadraticCurveTo(0, 6 * flap, 2.2, 1.5);
    ctx.quadraticCurveTo(4, 1.7, 9, 0);
    ctx.fill(); ctx.restore();
  }

  /* state(): { boids, world, hawk?, fearR?, marks? }; size: how big to draw each bird */
  function sky(canvas, state, size) {
    const z = size || 1;
    const trails = new WeakMap();
    return Lab.stage(canvas, 1, (ctx, W) => {
      const s = state(), k = W / s.world;
      const g = ctx.createLinearGradient(0, 0, 0, W);
      g.addColorStop(0, '#10162b'); g.addColorStop(.62, '#25304f'); g.addColorStop(1, '#5d4a58');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, W);
      (s.marks || []).forEach((m) => {
        ctx.strokeStyle = 'rgba(247,118,142,' + (m.life * .8) + ')'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(m.x * k, m.y * k, (1 - m.life) * 16 + 3, 0, 7); ctx.stroke();
      });
      ctx.lineWidth = Math.max(1, k * 1.1 * z); ctx.lineCap = 'round';
      s.boids.forEach((b) => {
        let t = trails.get(b); if (!t) { t = []; trails.set(b, t); }
        const last = t[t.length - 1];
        if (!last || last[0] !== b.x || last[1] !== b.y) { t.push([b.x, b.y]); if (t.length > 14) t.shift(); }
        for (let i = 1; i < t.length; i++) {
          if (Math.abs(t[i][0] - t[i - 1][0]) > s.world / 2 || Math.abs(t[i][1] - t[i - 1][1]) > s.world / 2) continue;
          ctx.strokeStyle = birdColour(b, i / t.length * .3);
          ctx.beginPath(); ctx.moveTo(t[i - 1][0] * k, t[i - 1][1] * k); ctx.lineTo(t[i][0] * k, t[i][1] * k); ctx.stroke();
        }
      });
      const now = performance.now();
      s.boids.forEach((b, i) => {
        const a = Math.atan2(b.vy, b.vx), flap = Lab.reduced ? 1 : .74 + .26 * Math.sin(now / 95 + i * 1.7);
        ctx.fillStyle = birdColour(b);
        for (const ox of [0, b.x < 10 ? s.world : b.x > s.world - 10 ? -s.world : 0])
          for (const oy of [0, b.y < 10 ? s.world : b.y > s.world - 10 ? -s.world : 0])
            bird(ctx, (b.x + ox) * k, (b.y + oy) * k, a, k * .82 * z, flap);
      });
      if (s.hawk) {
        const h = s.hawk, x = h.x * k, y = h.y * k;
        const r = ctx.createRadialGradient(x, y, 0, x, y, s.fearR * k);
        r.addColorStop(0, 'rgba(247,118,142,.26)'); r.addColorStop(1, 'rgba(247,118,142,0)');
        ctx.fillStyle = r; ctx.beginPath(); ctx.arc(x, y, s.fearR * k, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffdfe4';
        bird(ctx, x, y, Math.atan2(h.vy, h.vx), k * 2.3 * z, .85 + .15 * Math.sin(now / 70));
      }
    });
  }

  function compass(canvas, state) {
    return Lab.stage(canvas, .62, (ctx, W, H) => {
      const s = state(), cx = W / 2, cy = H / 2, R = H * .38;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
      let sx = 0, sy = 0;
      s.boids.forEach((b) => {
        const m = Math.hypot(b.vx, b.vy) || 1; sx += b.vx / m; sy += b.vy / m;
        ctx.fillStyle = birdColour(b, .8);
        ctx.beginPath(); ctx.arc(cx + b.vx / m * R, cy + b.vy / m * R, 3.4, 0, 7); ctx.fill();
      });
      const n = s.boids.length || 1, ex = cx + sx / n * R, ey = cy + sy / n * R;
      ctx.strokeStyle = C.gold; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(ex, ey, 5, 0, 7); ctx.fill();
    });
  }

  /* series: [[t, agreement]]; opts.shade: [t0, t1, label]; opts.span: fixed width in steps */
  function chart(canvas, series, opts) {
    opts = opts || {};
    return Lab.stage(canvas, .5, (ctx, W, H) => {
      const L = 38, R = 8, T = 12, B = 22, data = series();
      const last = data.length ? data[data.length - 1][0] : 0;
      const span = opts.span || 900, t0 = opts.span ? Math.max(0, last - span) : Math.max(0, last - span);
      const X = (t) => L + (t - t0) / span * (W - L - R), Y = (v) => H - B - v * (H - T - B);
      ctx.clearRect(0, 0, W, H);
      ctx.font = Lab.font(11); ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
      [0, .5, 1].forEach((v) => {
        ctx.strokeStyle = C.line; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(W - R, Y(v)); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.fillText(v * 100 + '%', L - 6, Y(v));
      });
      ctx.textAlign = 'left';
      if (opts.shade) {
        const a = Math.max(L, X(opts.shade[0])), b = Math.min(W - R, X(opts.shade[1]));
        if (b > a) {
          ctx.fillStyle = 'rgba(247,118,142,.13)'; ctx.fillRect(a, T, b - a, H - T - B);
          ctx.fillStyle = C.pink; if (b - a > 60) ctx.fillText(opts.shade[2], a + 6, H - B - 9);
        }
      }
      ctx.save(); ctx.beginPath(); ctx.rect(L, 0, W - L - R, H); ctx.clip();
      ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
      data.forEach((d, i) => { i ? ctx.lineTo(X(d[0]), Y(d[1])) : ctx.moveTo(X(d[0]), Y(d[1])); });
      ctx.stroke(); ctx.restore();
      ctx.fillStyle = C.muted; ctx.fillText('time', L, H - 8);
    });
  }
  window.FlockView = { sky, compass, chart, bird };
})();
