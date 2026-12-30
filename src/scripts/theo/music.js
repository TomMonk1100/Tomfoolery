/**
 * Three records nobody pressed. Every note is made on the spot, so it never quite
 * repeats and belongs to the room: soft electric piano, a sleepy bass, drums that
 * drag a little, a tune that keeps coming back, and dust on the needle.
 */
import { seeded } from './util.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);
/** Chords are the left hand, `root` is the bass. Tunes only use `scale`. Numbers are piano keys: 60 is middle C. */
export const RECORDS = [
  { name: 'Porch light', bpm: 74, seed: 5, scale: [63, 65, 67, 70, 72, 75, 77, 79], bars: [[41, [56, 60, 63, 67]], [46, [56, 60, 62, 67]], [39, [55, 58, 62, 65]], [36, [55, 58, 60, 63]]] },
  { name: 'Slow pour', bpm: 66, seed: 12, scale: [60, 62, 64, 67, 69, 72, 74, 76], bars: [[38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [45, [55, 59, 60, 64]]] },
  { name: 'Water tower', bpm: 80, seed: 31, scale: [64, 67, 69, 71, 74, 76, 79, 81], bars: [[45, [55, 59, 60, 64]], [41, [52, 55, 57, 60]], [38, [53, 57, 60, 64]], [40, [54, 57, 59, 62]]] },
];

function makeBandBuffers(ac) {
  const n = ac.sampleRate;
  const noise = ac.createBuffer(1, n * 2, n), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const verbLen = Math.floor(n * 1.7), verbBuf = ac.createBuffer(2, verbLen, n); for (let c = 0; c < 2; c++) { const d = verbBuf.getChannelData(c); let y = 0; for (let i = 0; i < verbLen; i++) { y += ((Math.random() * 2 - 1) - y) * 0.3; d[i] = y * Math.exp((-i / n) * 3.6); } }
  const dustLen = n * 6, dustBuf = ac.createBuffer(1, dustLen, n), dd = dustBuf.getChannelData(0); let y = 0; for (let i = 0; i < dustLen; i++) { y += ((Math.random() * 2 - 1) - y) * 0.5; dd[i] = y * 0.018; } for (let k = 0; k < 46; k++) { const at = Math.floor(Math.random() * (dustLen - 90)), a = 0.05 + Math.random() ** 4 * 0.42; for (let i = 0; i < 70; i++) dd[at + i] += a * Math.exp(-i / 7) * (Math.random() * 2 - 1); }
  return { noise, verbBuf, dustBuf };
}

/** Plays into `out`. `ac` can be a real one or, for listening tests, an offline one. */
export function makeBand(ac, out, shared = null) {
  const { noise, verbBuf, dustBuf } = shared ?? makeBandBuffers(ac);
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, filt = (type, f, q, to) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; if (to) x.connect(to); return x; };
  const safe = (fn) => { try { fn(); } catch {} }, disc = (...nodes) => { for (const x of nodes) if (x) safe(() => x.disconnect()); };
  const live = new Set(); let stopped = false;
  const track = (srcs, nodes, fn) => {
    for (const s of srcs) live.add(s);
    let left = srcs.length, done = false;
    for (const s of srcs) {
      s.onended = () => {
        live.delete(s);
        if (done) return;
        if (--left === 0 || s === srcs[0]) {
          done = true;
          for (const x of srcs) live.delete(x);
          disc(...nodes, ...srcs);
          fn?.();
        }
      };
    }
  };
  // Everything goes through an old speaker, and ducks a little under the kick.
  const master = gain(1), tone = filt('lowpass', 6800, 0.3), low = filt('highpass', 38, 0.5), warm = ac.createWaveShaper(); { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * 1.5; c[i] = Math.tanh(x) / 1.5; } warm.curve = c; }
  master.connect(warm); warm.connect(tone); tone.connect(low); low.connect(out);
  const duck = gain(1, master);
  // A small room made of fading noise.
  const verb = ac.createConvolver(); verb.buffer = verbBuf; const wet = gain(0.5, duck); verb.connect(wet); const send = gain(0.3, verb);
  // Keys drift in pitch like a tape that has been left in a car.
  const keys = gain(1, duck), keysLow = filt('lowpass', 2600, 0.4, keys), wow = ac.createOscillator(), wowG = gain(5); wow.frequency.value = 0.37; wow.connect(wowG); wow.start(); const flut = ac.createOscillator(), flutG = gain(1.6); flut.frequency.value = 5.1; flut.connect(flutG); flut.start(); keysLow.connect(send);
  const tune = gain(1.45, duck), tuneSend = gain(0.55, verb); tune.connect(tuneSend);
  // Dust: a quiet hiss, and a pop now and then.
  let dust;
  { const s = ac.createBufferSource(); s.buffer = dustBuf; s.loop = true; const g = gain(0.3, master); s.connect(filt('bandpass', 2600, 0.3, g)); s.start(); dust = s; }

  const ramp = (p, t, a, peak, len) => { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); p.setTargetAtTime(0.0001, t + a, len / 3.2); };
  /** One electric piano note: a sine with a second one leaning on it, and a tiny bell at the front. */
  function key(note, t, len, vel, to = keysLow) {
    if (stopped) return;
    const f = hz(note), o = ac.createOscillator(), m = ac.createOscillator(), b = ac.createOscillator(), mg = ac.createGain(), bg = ac.createGain(), g = ac.createGain(), stop = t + len + 1.4;
    o.frequency.value = f; m.frequency.value = f; b.frequency.value = f * 7.02; mg.gain.setValueAtTime(f * (0.5 + vel * 1.1), t); mg.gain.setTargetAtTime(f * 0.42, t, 0.4); bg.gain.setValueAtTime(f * vel * 0.5, t); bg.gain.setTargetAtTime(0, t, 0.05);
    m.connect(mg); mg.connect(o.frequency); b.connect(bg); bg.connect(o.frequency); for (const x of [o, m]) { wowG.connect(x.detune); flutG.connect(x.detune); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel * 0.23, t + 0.008); g.gain.setTargetAtTime(vel * 0.12, t + 0.01, 0.5); g.gain.setTargetAtTime(0.0001, t + len, 0.16); o.connect(g); g.connect(to);
    track([o, m, b], [mg, bg, g], () => { safe(() => wowG.disconnect(o.detune)); safe(() => flutG.disconnect(o.detune)); safe(() => wowG.disconnect(m.detune)); safe(() => flutG.disconnect(m.detune)); });
    for (const x of [o, m, b]) { x.start(t); x.stop(stop); }
  }
  function bass(note, t, len, vel) {
    if (stopped) return;
    const o = ac.createOscillator(), h = ac.createOscillator(), g = ac.createGain(), hg = gain(0.34);
    o.frequency.value = hz(note); h.type = 'triangle'; h.frequency.value = hz(note) * 2;
    o.connect(g); h.connect(hg); hg.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel * 0.17, t + 0.02); g.gain.setTargetAtTime(vel * 0.105, t + 0.03, 0.3); g.gain.setTargetAtTime(0.0001, t + len, 0.07); g.connect(duck);
    track([o, h], [hg, g]);
    o.start(t); h.start(t); o.stop(t + len + 0.6); h.stop(t + len + 0.6);
  }
  function hiss(t, type, f, q, vel, len, to = master) {
    if (stopped) return;
    const s = ac.createBufferSource(), g = ac.createGain(), x = filt(type, f, q, g);
    s.buffer = noise; ramp(g.gain, t, 0.002, vel, len); s.connect(x); g.connect(to);
    track([s], [x, g]);
    s.start(t, Math.random() * 1.5, len * 2 + 0.05);
  }
  function kick(t, vel) {
    if (stopped) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(47, t + 0.09); ramp(g.gain, t, 0.004, vel * 0.5, 0.26);
    o.connect(g); g.connect(master); track([o], [g]);
    o.start(t); o.stop(t + 0.6); hiss(t, 'lowpass', 900, 0.4, vel * 0.09, 0.02); duck.gain.setTargetAtTime(0.7, t, 0.012); duck.gain.setTargetAtTime(1, t + 0.07, 0.12);
  }
  function snare(t, vel) {
    if (stopped) return;
    hiss(t, 'bandpass', 1750, 0.6, vel * 0.5, 0.15); hiss(t, 'highpass', 4200, 0.4, vel * 0.13, 0.1);
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(215, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08); ramp(g.gain, t, 0.002, vel * 0.16, 0.09);
    o.connect(g); g.connect(master); track([o], [g]);
    o.start(t); o.stop(t + 0.3);
  }
  const hat = (t, vel, open) => hiss(t, 'highpass', 7600, 0.5, vel * 0.17, open ? 0.13 : 0.035);

  // ---- the tune: a short phrase, said again, changed, then said again
  const phrase = (rec, seed) => { const r = seeded(seed * 7919 + 13), out = []; let at = Math.floor(r() * 3) + 2; for (let s = r() < 0.5 ? 0 : 2; s < 14; s += [2, 2, 3, 4, 6][Math.floor(r() * 5)]) { at = Math.max(0, Math.min(rec.scale.length - 1, at + [-2, -1, -1, 1, 1, 2][Math.floor(r() * 6)])); out.push([s, at, 1 + Math.floor(r() * 4)]); if (r() < 0.2) s += 2; } return out; };

  /** Write one bar down, `bar` bars into the record. Returns how long it lasts. */
  function play(rec, bar, t0) {
    if (stopped) return 0;
    const beat = 60 / rec.bpm, six = beat / 4, r = seeded(rec.seed * 131 + bar * 977 + 7), at = (s) => t0 + s * six + (s % 2 ? six * 0.24 : 0) + (r() - 0.3) * 0.009, part = Math.floor(bar / 8) % 6, k = bar % 8, [root, chord] = rec.bars[bar % 4];
    // How full it is changes every eight bars, and it breathes out now and then.
    const drums = bar >= 4 && part !== 3, deep = bar >= 4, sing = [1, 2, 4].includes(part), last = k === 7;
    chord.forEach((n, i) => key(n, at(0) + i * 0.018, beat * 2.3, 0.5 + r() * 0.12)); const push = r() < 0.6 ? 10 : 8; chord.forEach((n, i) => { if (i || r() < 0.4) key(n, at(push) + i * 0.012, beat * (r() < 0.5 ? 0.8 : 1.3), 0.34 + r() * 0.1); });
    if (r() < 0.35) key(chord[3] + 12, at(14), beat * 0.5, 0.2);
    if (deep) { bass(root, at(0), beat * 1.4, 0.95); if (r() < 0.75) bass(root + (r() < 0.5 ? 7 : 12), at(7), beat * 0.4, 0.6); bass(r() < 0.6 ? root : root + 7, at(10), beat * 0.9, 0.8); if (last) bass(root + 5, at(14), beat * 0.4, 0.6); }
    if (drums) {
      kick(at(0), 1); if (r() < 0.55) kick(at(7), 0.55); kick(at(10), 0.85); if (last && r() < 0.6) kick(at(13), 0.5); snare(at(4) + 0.012, 0.9); snare(at(12) + 0.014, 1); if (r() < 0.3) snare(at(15), 0.25);
      for (let s = 0; s < 16; s += 2) hat(at(s), s % 4 ? 0.8 : 0.5, s === 14 && k === 3); if (r() < 0.5) hat(at(5 + 2 * Math.floor(r() * 5)), 0.4);
    } else if (deep) for (let s = 0; s < 16; s += 4) hat(at(s), 0.5);
    if (sing && k !== 3 && k !== 7) { const v = phrase(rec, rec.seed + (k === 5 || k === 6 ? 40 + part : k % 2)); for (const [s, i, len] of v) if (!(k > 3 && r() < 0.14)) key(rec.scale[i], at(s) + 0.012, six * len * 1.2, 0.34 + r() * 0.14, tune); }
    return beat * 4;
  }
  /** Off for good. Whatever is left running keeps the whole record in memory. */
  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const s of [wow, flut, dust]) { safe(() => s.stop()); safe(() => s.disconnect()); }
    for (const s of live) { s.onended = null; safe(() => s.stop()); safe(() => s.disconnect()); }
    live.clear();
    disc(wowG, flutG, keys, keysLow, tune, tuneSend, send, wet, verb, duck, tone, low, warm, master);
  };
  return { play, master, stop };
}

export function makeMusic(sound) {
  let band = null, out = null, on = false, side = 0, bar = 0, next = 0, timer = 0, began = 0, stopTimer = 0;
  let bufferAc = null, buffers = null;
  const oldBands = new Set();
  const getBuffers = (ac) => {
    if (bufferAc !== ac) {
      bufferAc = ac;
      buffers = makeBandBuffers(ac);
    }
    return buffers;
  };
  const flushOld = () => { for (const item of oldBands) { clearTimeout(item.timer); item.band.stop(); } oldBands.clear(); };
  /** Bars are written a little ahead of time: further ahead in a hidden tab, where timers run slow. */
  function write() { const ac = sound.ac, ahead = document.hidden ? 4.5 : 1.4; if (!on || !ac || !band) return; if (next < ac.currentTime) next = ac.currentTime + 0.08; while (next < ac.currentTime + ahead) { if (bar % 4 === 0) began = next; next += band.play(RECORDS[side], bar++, next); } }
  function stop(immediate = false) {
    on = false; clearInterval(timer); timer = 0;
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = 0; }
    if (out && sound.ac) { out.gain.cancelScheduledValues(0); out.gain.setTargetAtTime(0, sound.ac.currentTime, 0.18); }
    if (immediate) { if (band) { band.stop(); band = null; } flushOld(); }
    else if (band || oldBands.size) stopTimer = setTimeout(() => { stopTimer = 0; if (band) { band.stop(); band = null; } flushOld(); }, 350);
  }
  function switchTo(nextSide) {
    side = nextSide;
    if (on && band && sound.ac) {
      const ac = sound.ac; band.master.gain.cancelScheduledValues(0); band.master.gain.setTargetAtTime(0, ac.currentTime, 0.05);
      const old = band, entry = { band: old, timer: 0 }; oldBands.add(entry);
      entry.timer = setTimeout(() => { oldBands.delete(entry); old.stop(); }, 4000);
      band = makeBand(ac, out, getBuffers(ac)); bar = 0; next = ac.currentTime + 0.9; write();
    }
    return RECORDS[side].name;
  }
  return {
    get on() { return on; }, get side() { return side; }, get name() { return RECORDS[side].name; },
    start() {
      sound.start(); const ac = sound.ac; if (!ac || on) return;
      if (stopTimer) { clearTimeout(stopTimer); stopTimer = 0; }
      if (!out) { out = ac.createGain(); out.gain.value = 0; out.connect(sound.tail); }
      if (!band) band = makeBand(ac, out, getBuffers(ac));
      on = true; next = ac.currentTime + 0.5; bar = 0; out.gain.cancelScheduledValues(0); out.gain.setTargetAtTime(0.5, ac.currentTime, 0.4); clearInterval(timer); timer = setInterval(write, 250); write();
    },
    stop,
    /** Turn the record over, or put on the next one. The old one is lifted off first. */
    flip() { return switchTo((side + 1) % RECORDS.length); },
    /** Put on a specific record index with a single crossfade. */
    select(target) {
      if (!Number.isInteger(target)) return RECORDS[side].name;
      const nextSide = Math.max(0, Math.min(RECORDS.length - 1, target));
      if (nextSide === side) return RECORDS[side].name;
      return switchTo(nextSide);
    },
    dispose() { stop(true); if (out) { try { out.disconnect(); } catch {} out = null; } bufferAc = null; buffers = null; },
    /** Where in the beat we are, 0 to 1, for anybody nodding along. */
    get beat() { return on && sound.ac ? (((sound.ac.currentTime - began) * RECORDS[side].bpm) / 60 + 400) % 1 : 0; }, get tempo() { return RECORDS[side].bpm; },
  };
}
