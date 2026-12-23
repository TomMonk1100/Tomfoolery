/* Shared view for the three Minstrel pieces. Each one gets its own picture:
   'choir'   four singers who stand higher for higher notes
   'harmony' the chords the computer chose, as a loop it keeps walking
   'novelty' the 66 tied tunes, which no amount of pushing knocks off their wires
   VoicesView.mount(canvas, chords, { kind }) where chords = [{ label, notes:
   [bass, tenor, alto, soprano] as MIDI }]. Call .at(i) as each chord sounds,
   -1 to rest, and .push(0..1) for the novelty slider. */
(function () {
  'use strict';
  const C = Lab.c, COL = ['#e4a853', '#9ece6a', '#7dcfff', '#f59ac0'], WHO = ['bass', 'tenor', 'alto', 'soprano'];
  const NAMES = ['C', 'C\u266f', 'D', 'E\u266d', 'E', 'F', 'F\u266f', 'G', 'A\u266d', 'A', 'B\u266d', 'B'];
  const HUE = { I: .8, ii: .22, iii: .38, IV: .5, V: .66, vi: .12 };
  const RGB = ['228,168,83', '158,206,106', '125,207,255', '245,154,192'];
  const TAU = Math.PI * 2;

  function words(ctx, text, x, y, color, size, weight) {
    Lab.label(ctx, text, x, y, { align: 'center', color, size: size || 14, weight: weight || 700 });
  }
  function dot(ctx, x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }

  /* The chords in a row, each tinted its own colour, with four voice lines through them. */
  function strip(ctx, chords, cur, x, y, w, h, lo, hi) {
    const cw = w / chords.length, top = y + 26, ih = h - 34;
    const Y = (n) => top + ih - (n - lo) / (hi - lo) * ih;
    chords.forEach((c, i) => {
      ctx.fillStyle = Lab.ramp(HUE[c.label], i === cur ? .62 : .24);
      ctx.beginPath(); ctx.roundRect(x + i * cw + 1.5, y, cw - 3, h, 7); ctx.fill();
      words(ctx, c.label, x + (i + .5) * cw, y + 17, i === cur ? '#fff' : C.ink);
    });
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let v = 0; v < 4; v++) {
      ctx.strokeStyle = COL[v]; ctx.lineWidth = 3; ctx.beginPath();
      chords.forEach((c, i) => { const px = x + (i + .5) * cw; if (i) ctx.lineTo(px, Y(c.notes[v])); else ctx.moveTo(px, Y(c.notes[v])); });
      ctx.stroke();
      chords.forEach((c, i) => dot(ctx, x + (i + .5) * cw, Y(c.notes[v]), i === cur ? 6 : 3, i === cur ? '#fff' : COL[v]));
    }
  }

  function eighth(ctx, x, y, s, color) {
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = s * .2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(x, y, s * .46, s * .34, -.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + s * .38, y - s * .1); ctx.lineTo(x + s * .38, y - s * 1.45); ctx.quadraticCurveTo(x + s * 1.1, y - s * 1.05, x + s * .8, y - s * .55); ctx.stroke();
  }

  /* One singer: a robe, a round head, and a mouth that opens to sing. */
  function singer(ctx, x, base, u, v, note, t, open, hop) {
    const sway = Math.sin(t * 1.5 + v * 1.7) * .035;
    ctx.save(); ctx.translate(x, base - hop); ctx.rotate(sway);
    Lab.glow(ctx, 0, -u * 1.3, u * 1.5, RGB[v], .16 + open * .18);
    const g = ctx.createLinearGradient(-u * .6, -u * 1.5, u * .6, 0);
    g.addColorStop(0, COL[v]); g.addColorStop(1, 'rgba(' + RGB[v] + ',.62)');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(-u * .62, 0); ctx.quadraticCurveTo(-u * .55, -u * 1.45, 0, -u * 1.45); ctx.quadraticCurveTo(u * .55, -u * 1.45, u * .62, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff6e2'; ctx.beginPath(); ctx.moveTo(-u * .24, -u * 1.42); ctx.lineTo(0, -u * 1.12); ctx.lineTo(u * .24, -u * 1.42); ctx.fill();
    const hy = -u * 1.8;
    dot(ctx, 0, hy, u * .45, '#f3d3a8');
    ctx.fillStyle = ['#3a2a2e', '#6b3f2a', '#20242f', '#8a5a2b'][v]; ctx.beginPath(); ctx.arc(0, hy - u * .06, u * .47, Math.PI * 1.04, Math.PI * 1.96); ctx.quadraticCurveTo(0, hy - u * .26, -u * .46, hy - u * .12); ctx.fill();
    ctx.strokeStyle = '#2a1f2c'; ctx.lineWidth = Math.max(1.5, u * .06); ctx.lineCap = 'round';
    [-1, 1].forEach((s) => { ctx.beginPath(); ctx.arc(s * u * .18, hy - u * .02, u * .085, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); });
    ctx.fillStyle = '#4a1f2e'; ctx.beginPath(); ctx.ellipse(0, hy + u * .2, u * (.09 + open * .04), u * (.07 + open * .12), 0, 0, TAU); ctx.fill();
    dot(ctx, 0, -u * .62, Math.max(13, u * .3), '#141720');
    ctx.fillStyle = '#fff'; ctx.font = Lab.font(Math.max(14, u * .3), 750); ctx.textAlign = 'center'; ctx.fillText(NAMES[note % 12], 0, -u * .61);
    ctx.restore();
  }

  function mount(canvas, chords, opts) {
    const kind = (opts && opts.kind) || 'choir';
    let cur = -1, pulse = 0, t = 1.2, shove = 0, lo = 200, hi = 0;
    const lift = [0, 1, 2, 3].map(() => 0);
    chords.forEach((c) => c.notes.forEach((n) => { lo = Math.min(lo, n); hi = Math.max(hi, n); }));
    const range = [0, 1, 2, 3].map((v) => [Math.min(...chords.map((c) => c.notes[v])), Math.max(...chords.map((c) => c.notes[v]))]);
    const height = (i, v) => (chords[Math.max(0, i)].notes[v] - range[v][0]) / (range[v][1] - range[v][0] || 1);
    lift.forEach((_, v) => { lift[v] = height(0, v); });

    function choir(ctx, W, H) {
      const narrow = W < 560, sh = narrow ? 112 : H * .3;
      strip(ctx, chords, cur, 8, 8, W - 16, sh, lo, hi);
      const u = Math.min(W / (narrow ? 6.6 : 8.6), (H - sh - 40) / 3.05), floor = H - 26;
      for (let v = 0; v < 4; v++) {
        const x = W * (v + .5) / 4, riser = 4 + lift[v] * u * .55, note = chords[Math.max(0, cur)].notes[v];
        ctx.fillStyle = 'rgba(' + RGB[v] + ',.3)'; ctx.beginPath(); ctx.roundRect(x - u * .8, floor - riser, u * 1.6, riser, 4); ctx.fill();
        singer(ctx, x, floor - riser, u * (1.06 - v * .045), v, note, t, cur < 0 ? .35 + .25 * Math.sin(t * 2 + v * 2) : .65 + pulse * .35, pulse * u * .18);
        for (let k = 0; k < 2; k++) {
          const p = (t * .32 + k * .5 + v * .23) % 1;
          ctx.globalAlpha = Math.sin(p * Math.PI) * (cur < 0 ? .7 : 1);
          eighth(ctx, x + u * (.5 + .2 * Math.sin(p * 5 + v)), floor - riser - u * (1.55 + p * .95), u * .2, COL[v]);
          ctx.globalAlpha = 1;
        }
        words(ctx, WHO[v], x, H - 12, COL[v]);
      }
    }

    const uniq = chords.map((c) => c.label).filter((l, i, a) => a.indexOf(l) === i);
    const moves = {};
    chords.forEach((c, i) => { if (i) { const k = chords[i - 1].label + '>' + c.label; moves[k] = (moves[k] || 0) + 1; } });

    function harmony(ctx, W, H) {
      const narrow = W < 560, sh = narrow ? 138 : H * .34, top = H - sh - 8;
      const cx = W / 2, cy = top / 2, R = Math.min(narrow ? W * .1 : top * .16, 46);
      const rx = Math.min(W / 2 - R - 14, top * 1.15), ry = top / 2 - R - 6;
      const P = {};
      uniq.forEach((l, i) => { const a = -Math.PI / 2 + i / uniq.length * TAU; P[l] = [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
      const live = cur > 0 ? chords[cur - 1].label + '>' + chords[cur].label : '';
      Object.keys(moves).forEach((k) => {
        const [from, to] = k.split('>'), a = P[from], b = P[to], n = moves[k], on = k === live;
        const next = (uniq.indexOf(from) + 1) % uniq.length === uniq.indexOf(to), bow = next ? 1.34 : .18;
        const q = [cx + ((a[0] + b[0]) / 2 - cx) * bow, cy + ((a[1] + b[1]) / 2 - cy) * bow];
        if (!next) { q[0] = cx - rx * .85; q[1] = cy + ry * .1; }
        ctx.strokeStyle = on ? '#fff' : Lab.ramp(HUE[from], .8); ctx.lineWidth = 1.5 + n * (narrow ? 2 : 3.2); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(q[0], q[1], b[0], b[1]); ctx.stroke();
        for (let j = 0; j < n; j++) {
          const p = (t * .22 + j / n) % 1, m = 1 - p;
          const x = m * m * a[0] + 2 * m * p * q[0] + p * p * b[0], y = m * m * a[1] + 2 * m * p * q[1] + p * p * b[1];
          Lab.glow(ctx, x, y, narrow ? 10 : 16, '255,226,160', Math.min(1, Math.min(p, m) * 6));
        }
      });
      uniq.forEach((l) => {
        const [x, y] = P[l], on = cur >= 0 && chords[cur].label === l, r = R * (on ? 1 + pulse * .16 : 1);
        Lab.glow(ctx, x, y, r * 2.3, Lab.rampRGB(HUE[l]).join(','), on ? .9 : .38);
        dot(ctx, x, y, r, Lab.ramp(HUE[l]));
        if (on) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, TAU); ctx.stroke(); }
        words(ctx, l, x, y + R * .26, '#fff', Math.max(18, R * .72), 800);
      });
      if (cur > 0) {
        chords[cur].notes.forEach((n, v) => {
          const d = n - chords[cur - 1].notes[v];
          words(ctx, WHO[v] + (d ? (d > 0 ? ' up ' : ' down ') + Math.abs(d) : ' stays'), cx, cy + (1.5 - v) * 20 + 5, COL[v]);
        });
      }
      strip(ctx, chords, cur, 8, top, W - 16, sh, lo, hi);
    }

    function novelty(ctx, W, H) {
      const narrow = W < 560, sh = narrow ? 128 : H * .29, top = H - sh - 8;
      const cols = narrow ? 11 : 22, rows = Math.ceil(66 / cols), dx = (W - 20) / cols, dy = (top - 30) / rows;
      const r = Math.min(dx * .36, dy * .27);
      words(ctx, '66 tunes, all tied for best', W / 2, 19, C.ink, narrow ? 15 : 17);
      for (let k = 0; k < rows; k++) {
        const wire = 34 + k * dy;
        ctx.strokeStyle = 'rgba(235,224,204,.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(8, wire); ctx.lineTo(W - 8, wire); ctx.stroke();
      }
      for (let i = 0; i < 66; i++) {
        const k = Math.floor(i / cols), x = 10 + (i % cols + .5) * dx, wire = 34 + k * dy;
        /* 28 never loop, 17 loop in threes, 21 loop in fours; shuffled along the wires. */
        const g = (i * 29) % 66, kind3 = g < 28 ? 0 : g < 45 ? 1 : 2;
        const rgb = ['255,206,110', '240,120,150', '160,130,235'][kind3], mine = i === (narrow ? 27 : 32);
        const sway = Math.sin(t * (1.3 + shove * 4) + i * 1.9) * (.07 + shove * .5);
        ctx.save(); ctx.translate(x, wire); ctx.rotate(mine ? sway * .4 : sway);
        const len = dy * .36, rr = mine ? r * 1.35 : r;
        ctx.strokeStyle = 'rgba(235,224,204,.35)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, len); ctx.stroke();
        Lab.glow(ctx, 0, len + rr, rr * (mine ? 3.6 : 2.6), rgb, mine ? .95 : .55);
        ctx.fillStyle = 'rgb(' + rgb + ')'; ctx.beginPath(); ctx.ellipse(0, len + rr, rr * .82, rr, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(20,23,32,.7)'; ctx.fillRect(-rr * .4, len - 1, rr * .8, rr * .24);
        if (mine) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, len + rr, rr * 1.3 + pulse * 6, 0, TAU); ctx.stroke(); }
        ctx.restore();
      }
      strip(ctx, chords, cur, 8, top, W - 16, sh, lo, hi);
    }

    const draw = { choir, harmony, novelty }[kind];
    const tall = { choir: .96, harmony: 1.18, novelty: 1.16 }[kind];
    const view = Lab.stage(canvas, (w) => (w < 560 ? tall : .4764), (ctx, W, H) => {
      Lab.ink(ctx, W, H); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; draw(ctx, W, H);
    });
    if (!Lab.reduced) Lab.loop((dt) => {
      t += dt; pulse = Math.max(0, pulse - dt * 2.4);
      lift.forEach((h, v) => { lift[v] += (height(cur, v) - h) * Math.min(1, dt * 9); });
      view.redraw();
    });
    return {
      at(i) {
        cur = i; pulse = i >= 0 && !Lab.reduced ? 1 : 0;
        if (Lab.reduced) lift.forEach((_, v) => { lift[v] = height(i, v); });
        view.redraw();
      },
      push(p) { shove = Lab.reduced ? 0 : p; view.redraw(); },
    };
  }
  window.VoicesView = { mount };
})();
