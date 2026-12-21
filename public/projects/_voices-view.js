/* Shared view for the three Minstrel pieces: four singers as four ribbons.
   VoicesView.mount(canvas, chords) where chords = [{ label, notes: [bass,
   tenor, alto, soprano] as MIDI }]. Call .at(i) as each chord sounds, -1 to rest. */
(function () {
  'use strict';
  const C = Lab.c, COL = ['#e4a853', '#9ece6a', '#7dcfff', '#f59ac0'], WHO = ['bass', 'tenor', 'alto', 'soprano'];
  const NAMES = ['C', 'C\u266f', 'D', 'E\u266d', 'E', 'F', 'F\u266f', 'G', 'A\u266d', 'A', 'B\u266d', 'B'];
  function mount(canvas, chords, onPick) {
    let cur = -1, pulse = 0, lo = 200, hi = 0;
    chords.forEach((c) => c.notes.forEach((n) => { lo = Math.min(lo, n); hi = Math.max(hi, n); }));
    const phone = (W) => W < 560;
    const view = Lab.stage(canvas, (w) => (w < 560 ? 1 : .46), (ctx, W, H) => {
      const L = phone(W) ? 8 : 76, R = 8, T = 34, B = 14, cw = (W - L - R) / chords.length;
      const X = (i) => L + (i + .5) * cw, Y = (n) => H - B - 12 - (n - lo) / (hi - lo) * (H - T - B - 24);
      ctx.clearRect(0, 0, W, H); ctx.textBaseline = 'middle';
      chords.forEach((c, i) => {
        if (i === cur) { ctx.fillStyle = 'rgba(228,168,83,.13)'; ctx.beginPath(); ctx.roundRect(L + i * cw + 1, 4, cw - 2, H - 8, 8); ctx.fill(); }
        ctx.fillStyle = i === cur ? C.gold : C.muted; ctx.font = Lab.font(14, 650); ctx.textAlign = 'center'; ctx.fillText(c.label, X(i), 19);
      });
      for (let v = 0; v < 4; v++) {
        const half = cw * .27;
        ctx.strokeStyle = COL[v]; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        [[phone(W) ? 9 : 14, .16], [phone(W) ? 3 : 4, .9]].forEach(([lw, a]) => {
          ctx.globalAlpha = a; ctx.lineWidth = lw; ctx.beginPath();
          chords.forEach((c, i) => {
            const y = Y(c.notes[v]);
            if (!i) ctx.moveTo(X(i) - half, y); else { const py = Y(chords[i - 1].notes[v]), x0 = X(i - 1) + half, x1 = X(i) - half, m = (x0 + x1) / 2; ctx.bezierCurveTo(m, py, m, y, x1, y); }
            ctx.lineTo(X(i) + half, y);
          });
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
        if (!phone(W)) { ctx.fillStyle = COL[v]; ctx.font = Lab.font(13, 600); ctx.textAlign = 'left'; ctx.fillText(WHO[v], 6, Y(chords[0].notes[v])); }
      }
      if (cur >= 0) chords[cur].notes.forEach((n, v) => {
        const x = X(cur), y = Y(n), r = 13 + pulse * 7;
        ctx.fillStyle = COL[v]; ctx.shadowColor = COL[v]; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        ctx.fillStyle = '#141720'; ctx.font = Lab.font(12, 700); ctx.textAlign = 'center'; ctx.fillText(NAMES[n % 12], x, y + .5);
      });
    });
    Lab.loop((dt) => { if (pulse > 0) { pulse = Math.max(0, pulse - dt * 2.4); view.redraw(); } });
    if (onPick) canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect(), L = phone(r.width) ? 8 : 76, i = Math.floor((e.clientX - r.left - L) / ((r.width - L - 8) / chords.length));
      if (i >= 0 && i < chords.length) onPick(i);
    });
    return { at(i) { cur = i; pulse = i >= 0 && !Lab.reduced ? 1 : 0; view.redraw(); } };
  }
  window.VoicesView = { mount };
})();
