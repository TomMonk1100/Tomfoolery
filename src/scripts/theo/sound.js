/**
 * Every noise in the room, made on the spot. Nothing plays until the first touch.
 * Three volumes: `music` goes straight to the speakers, so records keep playing
 * when the page is out of sight. `room` and `theo` share a limiter. What comes
 * out of the cat comes from wherever he is, and grows as you get closer.
 */
import { clamp, rnd } from './util.js';

/** The noises that come out of the cat. Everything else belongs to the room. */
const HIS = new Set(['meow', 'mrrp', 'mew', 'ek', 'step', 'stepRug', 'stepWood', 'thud', 'lick', 'lap', 'jingle', 'sneeze', 'scratch', 'crunch', 'swish', 'tok', 'gulp']);
const OUTSIDE = new Set(['tweet', 'patter', 'thunder']);
const MAX_VOICES = 14;
const LOW_PRIO = new Set(['step', 'stepRug', 'stepWood', 'patter', 'tick', 'jingle']);
/** Sliders are 0 to 1, and ears are not linear. */
const loud = (v) => v * v;

export function makeSound() {
  const vol = { music: 0.8, room: 0.8, theo: 0.8 }, bus = {}; let to = null;
  let where = null, near = null, ac = null, out = null, tail = null, noise = null, purrG = null, air = null, cricket = null, rainG = null, windG = null, motorG = null, glassLP = null, activeVoices = 0, lastBell = -99, muted = false, hushed = false, keepMusic = false, suspendTimer = 0, last = {};
  const prevParam = { pan: NaN, near: NaN, rain: NaN, wind: NaN, motor: NaN, purr: NaN, cricket: NaN };
  const setTarget = (param, key, next, t, tc) => {
    if (Number.isNaN(prevParam[key]) || Math.abs(next - prevParam[key]) > 1e-4) {
      prevParam[key] = next;
      param.setTargetAtTime(next, t, tc);
    }
  };
  const cont = [], disc = (...nodes) => { for (const x of nodes) if (x) try { x.disconnect(); } catch {} };
  const now = () => ac.currentTime;
  function syncPower() {
    if (!ac) return;
    if (muted || (hushed && !keepMusic)) {
      clearTimeout(suspendTimer);
      suspendTimer = setTimeout(() => { suspendTimer = 0; if (ac && (muted || (hushed && !keepMusic))) ac.suspend?.().catch(() => {}); }, 260);
    } else {
      clearTimeout(suspendTimer); suspendTimer = 0;
      if (ac.state !== 'running' && ac.state !== 'closed') ac.resume?.().catch(() => {});
    }
  }
  function start() {
    if (ac) { syncPower(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { ac = new C(); } catch { return; }
    out = ac.createGain(); out.gain.value = muted || hushed ? 0 : 0.8; const lim = ac.createDynamicsCompressor(); if (lim.threshold) { lim.threshold.value = -10; lim.knee.value = 12; lim.ratio.value = 8; lim.attack.value = 0.005; lim.release.value = 0.12; } out.connect(lim); lim.connect(ac.destination); tail = ac.createGain(); tail.gain.value = muted ? 0 : loud(vol.music) * 1.5; tail.connect(ac.destination); for (const k of ['room', 'theo']) { bus[k] = ac.createGain(); bus[k].gain.value = loud(vol[k]) * 1.5; bus[k].connect(out); }
    glassLP = filt('lowpass', 2800, 0.45); glassLP.connect(bus.room);
    // Panning takes a little off the middle, so `place` puts it back.
    if (ac.createStereoPanner) { where = ac.createStereoPanner(); near = ac.createGain(); near.gain.value = Math.SQRT2; bus.theo.disconnect(); bus.theo.connect(where); where.connect(near); near.connect(out); } to = bus.room;
    const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; noise = b;
    // Purr: a soft rumble switched on and off 25 times a second, breathing in and out.
    const src = loop(), lp = filt('lowpass', 210, 0.8), am = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(), br = ac.createOscillator(), bg = ac.createGain(), sum = ac.createGain();
    lfo.type = 'sawtooth'; lfo.frequency.value = 25; lg.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain); br.frequency.value = 0.42; bg.gain.value = 0.28; sum.gain.value = 0.72; br.connect(bg); bg.connect(sum.gain);
    const body = ac.createOscillator(), bd = ac.createGain(); body.type = 'triangle'; body.frequency.value = 50; bd.gain.value = 0.35; body.connect(bd); bd.connect(am);
    purrG = ac.createGain(); purrG.gain.value = 0; src.connect(lp); lp.connect(am); am.connect(sum); sum.connect(purrG); purrG.connect(bus.theo); lfo.start(); br.start(); body.start(); cont.push(lfo, br, body);
    air = ac.createGain(); air.gain.value = 0.012; const a = loop(), af = filt('lowpass', 420, 0.2); a.connect(af); af.connect(air); air.connect(bus.room);
    // Rain on a roof: a wide hush with a patter in it. And wind, looking for a way in.
    rainG = ac.createGain(); rainG.gain.value = 0; rainG.connect(glassLP); for (const [type, f, q, v] of [['lowpass', 900, 0.3, 0.5], ['bandpass', 3200, 0.6, 0.16], ['bandpass', 5600, 1.6, 0.07]]) { const s = loop(), x = filt(type, f, q), k = ac.createGain(); k.gain.value = v; s.connect(x); x.connect(k); k.connect(rainG); }
    windG = ac.createGain(); windG.gain.value = 0; windG.connect(glassLP); { const s = loop(), x = filt('bandpass', 380, 3.2), l = ac.createOscillator(), k = ac.createGain(); l.frequency.value = 0.11; k.gain.value = 190; l.connect(k); k.connect(x.frequency); l.start(); cont.push(l); s.connect(x); x.connect(windG); }
    // A small motor that takes itself seriously.
    motorG = ac.createGain(); motorG.gain.value = 0; motorG.connect(bus.room); { const s = loop(), x = filt('bandpass', 620, 0.9), k = ac.createGain(); k.gain.value = 0.55; s.connect(x); x.connect(k); k.connect(motorG); for (const [f, v] of [[118, 0.2], [236.5, 0.09]]) { const o = ac.createOscillator(), q = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; q.gain.value = v; o.connect(q); q.connect(motorG); o.start(); cont.push(o); } }
    // Crickets, far off, after dark.
    cricket = ac.createGain(); cricket.gain.value = 0; for (const [f, r] of [[4250, 17], [4520, 15.2]]) { const o = ac.createOscillator(), g = ac.createGain(), p = ac.createOscillator(), pg = ac.createGain(), s = ac.createOscillator(), sg = ac.createGain(), m = ac.createGain(); o.frequency.value = f; g.gain.value = 0; p.type = 'square'; p.frequency.value = r; pg.gain.value = 0.5; p.connect(pg); pg.connect(g.gain); s.frequency.value = 0.55 + r * 0.01; sg.gain.value = 0.5; m.gain.value = 0.3; s.connect(sg); sg.connect(m.gain); o.connect(g); g.connect(m); m.connect(cricket); o.start(); p.start(); s.start(); cont.push(o, p, s); } const cf = filt('lowpass', 5200, 0.3); cricket.connect(cf); cf.connect(glassLP);
    syncPower();
  }
  function loop() { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, Math.random()); cont.push(s); return s; }
  function filt(type, f, q) { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; }
  function env(peak, a, len, t = now()) { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(to); return g; }
  function trackVoice(src, cleanup) {
    activeVoices++;
    let ended = false;
    src.onended = () => {
      if (ended) return;
      ended = true;
      activeVoices = Math.max(0, activeVoices - 1);
      cleanup();
    };
  }
  function hiss(type, f, q, peak, len, t = now()) { const s = ac.createBufferSource(); s.buffer = noise; const x = filt(type, f, q), g = env(peak, 0.004, len, t); s.connect(x); x.connect(g); trackVoice(s, () => disc(s, x, g)); s.start(t, Math.random(), len + 0.05); }
  function ping(f, peak, len, t = now(), type = 'sine', slide = 1) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(f * slide, t + len); const g = env(peak, 0.003, len, t); o.connect(g); trackVoice(o, () => disc(o, g)); o.start(t); o.stop(t + len + 0.05); }
  /** A little throat: a buzz through two moving vowels. */
  function voice({ len, pitch, open, peak = 0.16, trill = 0 }) {
    const t = now(), o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o2.type = 'triangle';
    pitch.forEach(([k, f], i) => { for (const x of [o, o2]) x.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](f, t + k * len); });
    let l = null, lg = null;
    if (trill) { l = ac.createOscillator(); lg = ac.createGain(); l.frequency.value = 27; lg.gain.value = trill; l.connect(lg); lg.connect(g.gain); l.start(t); l.stop(t + len); }
    g.gain.value = 1; const e = env(peak, len * 0.18, len, t), f1 = filt('bandpass', 700, 2.2), f2 = filt('bandpass', 1700, 3.5), g2 = ac.createGain(); g2.gain.value = 0.55;
    open.forEach(([k, a, b], i) => { f1.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](a, t + k * len); f2.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](b, t + k * len); });
    o.connect(g); o2.connect(g); g.connect(f1); g.connect(f2); f1.connect(e); f2.connect(g2); g2.connect(e);
    trackVoice(o, () => disc(o, o2, l, lg, g, f1, f2, g2, e));
    o.start(t); o2.start(t); o.stop(t + len + 0.1); o2.stop(t + len + 0.1);
  }
  const S = {
    meow: () => { const p = rnd(0.93, 1.1); voice({ len: rnd(0.55, 0.8), pitch: [[0, 520 * p], [0.25, 760 * p], [0.6, 690 * p], [1, 430 * p]], open: [[0, 420, 2300], [0.35, 1050, 1900], [0.7, 850, 1400], [1, 420, 950]] }); },
    mrrp: () => { const p = rnd(0.95, 1.12); voice({ len: 0.34, pitch: [[0, 360 * p], [0.5, 470 * p], [1, 720 * p]], open: [[0, 420, 1300], [1, 700, 2100]], trill: 0.8, peak: 0.13 }); },
    mew: () => voice({ len: 0.26, pitch: [[0, 780], [0.4, 980], [1, 700]], open: [[0, 500, 2500], [0.5, 900, 2200], [1, 500, 1800]], peak: 0.09 }),
    ek: () => { for (let i = 0; i < 4; i++) { const t = now() + i * 0.09 + Math.random() * 0.02; ping(980 + Math.random() * 120, 0.03, 0.05, t, 'sawtooth', 0.8); } },
    stepRug: (v = 1) => hiss('lowpass', 280, 0.65, 0.045 * v, 0.065),
    stepWood: (v = 1) => { hiss('lowpass', 640, 0.75, 0.042 * v, 0.045); ping(185, 0.036 * v, 0.04, now(), 'sine', 0.72); },
    step: (v = 1) => S.stepRug(v), thud: (v = 1) => { ping(105, 0.22 * v, 0.16, now(), 'sine', 0.55); hiss('lowpass', 500, 0.6, 0.1 * v, 0.09); },
    slide: () => hiss('bandpass', 1300, 2.5, 0.05, 0.16), clink: (v = 1, t = now()) => { for (const [f, l] of [[2150, 0.3], [3390, 0.22], [5120, 0.14]]) ping(f * rnd(0.97, 1.03), 0.06 * v, l, t); hiss('highpass', 3000, 0.7, 0.05 * v, 0.05, t); }, crash: () => { S.thud(0.8); for (let i = 0; i < 4; i++) S.clink(1 - i * 0.22, now() + i * 0.105); },
    card: (v = 1) => { hiss('bandpass', 900, 0.8, 0.13 * v, 0.13); ping(150, 0.12 * v, 0.1, now(), 'triangle', 0.7); }, scuff: () => hiss('bandpass', 700, 0.7, 0.045, 0.2),
    jingle: (v = 1) => {
      if (v < 0.28) return;
      const tNow = now(), dtBell = tNow - lastBell;
      if (dtBell < 0.55) return;
      const damp = dtBell < 1.6 ? 0.5 : 1;
      lastBell = tNow;
      for (let i = 0; i < 2; i++) ping(rnd(3300, 4300), 0.022 * v * damp, 0.24, tNow + i * 0.05);
    },
    tok: () => { ping(820, 0.16, 0.07, now(), 'sine', 0.8); hiss('bandpass', 2200, 2, 0.05, 0.04); }, swish: () => hiss('bandpass', 1500, 0.9, 0.035, 0.18), click: () => { hiss('highpass', 2500, 0.8, 0.09, 0.025); ping(1400, 0.05, 0.03); }, squeak: () => ping(1150, 0.05, 0.16, now(), 'sine', 1.7), tweet: () => { for (let i = 0; i < 5; i++) ping(rnd(3000, 3500), 0.02, 0.11, now() + i * 0.15, 'sine', 0.62); }, lick: () => hiss('bandpass', 2400, 1.2, 0.016, 0.07), tick: () => hiss('bandpass', 3600, 5, 0.012, 0.018),
    pick: () => ping(620, 0.05, 0.09, now(), 'sine', 1.5), clack: (v = 1) => { ping(rnd(880, 1060), 0.1 * v, 0.05, now(), 'triangle', 0.7); hiss('bandpass', 2600, 1.6, 0.09 * v, 0.03); }, tap: (v = 1) => { ping(1500, 0.05 * v, 0.04, now(), 'triangle', 0.8); hiss('bandpass', 3200, 2, 0.05 * v, 0.02); }, soft: (v = 1) => { hiss('lowpass', 420, 0.6, 0.12 * v, 0.1); ping(140, 0.06 * v, 0.09, now(), 'sine', 0.7); },
    rattle: () => { hiss('bandpass', 1100, 0.9, 0.09, 0.07); ping(rnd(500, 700), 0.05, 0.04, now(), 'triangle', 0.8); }, pop: () => { ping(300, 0.2, 0.12, now(), 'sine', 2.6); hiss('bandpass', 1800, 0.7, 0.12, 0.1); [784, 988, 1175].forEach((f, i) => ping(f, 0.04, 0.35, now() + 0.1 + i * 0.07)); }, secret: () => { S.pop(); [1319, 1568, 1976, 2637].forEach((f, i) => ping(f, 0.045, 0.7, now() + 0.35 + i * 0.1)); },
    lap: () => { const p = rnd(0.9, 1.15); hiss('bandpass', 1900 * p, 1.6, 0.05, 0.05); ping(520 * p, 0.05, 0.07, now() + 0.025, 'sine', 1.9); }, drip: (v = 1) => ping(rnd(900, 1300), 0.045 * v, 0.09, now(), 'sine', 2.1), gulp: () => ping(240, 0.05, 0.12, now(), 'sine', 0.6),
    pour: () => { hiss('bandpass', rnd(900, 1700), 0.9, 0.05, 0.2); ping(rnd(420, 900), 0.026, 0.1, now() + rnd(0, 0.06), 'sine', 1.7); },
    patter: () => { hiss('bandpass', rnd(2600, 5200), 2.4, rnd(0.004, 0.014), 0.03); }, thunder: (v = 1) => { const t = now(); if (v > 0.8) hiss('bandpass', 1500, 0.4, 0.16 * v, 0.35, t); for (let i = 0; i < 5; i++) { const s = ac.createBufferSource(), x = filt('lowpass', rnd(90, 190), 0.6), g = ac.createGain(), at = t + i * rnd(0.22, 0.5), len = rnd(1.1, 2.4); s.buffer = noise; s.loop = true; g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime((0.95 - i * 0.13) * v, at + 0.09 + i * 0.05); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(x); x.connect(g); g.connect(to); trackVoice(s, () => disc(s, x, g)); s.start(at, Math.random()); s.stop(at + len + 0.1); } },
    five: () => { hiss('bandpass', 1300, 0.8, 0.22, 0.05); ping(330, 0.1, 0.07, now(), 'triangle', 0.7); }, shutter: () => { hiss('highpass', 2600, 0.8, 0.14, 0.03); hiss('bandpass', 1500, 1.2, 0.12, 0.05, now() + 0.07); ping(240, 0.05, 0.05, now() + 0.07, 'triangle', 0.8); hiss('bandpass', 1900, 0.9, 0.035, 0.5, now() + 0.24); },
    chime: (v = 1) => [659, 880, 1047].forEach((f, i) => ping(f, 0.045 * v, 0.22, now() + i * 0.11)), bump: () => { ping(170, 0.12, 0.08, now(), 'triangle', 0.7); hiss('lowpass', 700, 0.7, 0.08, 0.05); },
    crunch: (v = 1) => { for (let i = 0; i < 3; i++) hiss('bandpass', rnd(1500, 3000), 1.4, 0.09 * v, 0.03, now() + i * 0.022); }, scratch: () => { for (let i = 0; i < 3; i++) hiss('bandpass', rnd(2200, 2900), 1.8, 0.05, 0.07, now() + i * 0.075); }, sneeze: () => { hiss('bandpass', 3400, 0.7, 0.16, 0.1); voice({ len: 0.16, pitch: [[0, 900], [1, 560]], open: [[0, 700, 2500], [1, 500, 1700]], peak: 0.08 }); }, needle: () => { hiss('lowpass', 700, 0.6, 0.1, 0.09); hiss('bandpass', 2400, 0.8, 0.05, 0.4, now() + 0.12); },
  };
  const play = (n, v, gap = 0.04) => {
    if (!ac || muted || ac.state !== 'running' || document.hidden) return;
    if (activeVoices >= MAX_VOICES && LOW_PRIO.has(n)) return;
    if (activeVoices >= MAX_VOICES + 6) return;
    const t = now();
    if (last[n] && t - last[n] < gap) return;
    last[n] = t;
    to = HIS.has(n) ? bus.theo : OUTSIDE.has(n) && glassLP ? glassLP : bus.room;
    S[n](v);
  };
  return {
    start, play, get ac() { return ac; },
    get activeVoices() { return activeVoices; },
    get maxVoices() { return MAX_VOICES; },
    /** Straight to the speakers: music goes on when the page is out of sight. */
    get tail() { return tail; },
    set muted(v) {
      muted = !!v;
      if (ac) {
        if (tail) tail.gain.setTargetAtTime(muted ? 0 : loud(vol.music) * 1.5, now(), 0.08);
        if (out) out.gain.setTargetAtTime(muted || hushed ? 0 : 0.8, now(), 0.05);
      }
      syncPower();
    },
    get muted() { return muted; },
    vol,
    /** Turn one of the three up or down, 0 to 1. */
    level(k, v) { vol[k] = clamp(v); if (!ac) return; const g = k === 'music' ? tail : bus[k]; g.gain.setTargetAtTime(k === 'music' && muted ? 0 : loud(vol[k]) * 1.5, now(), 0.03); },
    /** The work timer is up. It rings in a tab nobody is looking at too, because that is where the work is. */
    async ring() {
      if (!ac || muted) return;
      if (!hushed) { play('chime'); return; }
      clearTimeout(suspendTimer); suspendTimer = 0;
      try { await ac.resume?.(); } catch { return; }
      if (!ac || muted) return;
      const t = now(); out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0.8, t, 0.01); to = bus.room; S.chime(1.6);
      setTimeout(() => { if (!ac) return; if (hushed) out.gain.setTargetAtTime(0, now(), 0.1); syncPower(); }, 1200);
    },
    hush(hidden, musicPlaying = false) {
      hushed = !!hidden; keepMusic = !!musicPlaying;
      if (ac) {
        if (out) out.gain.setTargetAtTime(hushed || muted ? 0 : 0.8, now(), 0.2);
        if (tail) tail.gain.setTargetAtTime(muted ? 0 : loud(vol.music) * 1.5, now(), 0.08);
      }
      syncPower();
    },
    /** Where he is: -1 to 1 across the screen, and how far from you. Around seven away is as loud as it says on the slider. */
    place(x, far) { if (!where) return; const t = now(); setTarget(where.pan, 'pan', clamp(x, -1, 1) * 0.6, t, 0.08); setTarget(near.gain, 'near', Math.SQRT2 * clamp((7 / Math.max(far, 0.1)) ** 0.6, 0.75, 1.5), t, 0.15); },
    /** How hard it is raining, and blowing. */
    rain(v, wind) { if (!ac) return; const t = now(), rv = clamp(Number.isFinite(v) ? v : 0, 0, 1), wv = clamp(Number.isFinite(wind) ? wind : 0, 0, 1); setTarget(rainG.gain, 'rain', rv ** 1.4 * 0.17, t, 0.5); setTarget(windG.gain, 'wind', wv * 0.11, t, 1.2); if (Math.random() < rv * 0.35) this.play('patter', 1, 0.02); },
    motor(v) { if (ac) setTarget(motorG.gain, 'motor', clamp(Number.isFinite(v) ? v : 0, 0, 1) * 0.05, now(), 0.35); },
    ambient(purr, night) { if (!ac) return; const t = now(); setTarget(purrG.gain, 'purr', clamp(Number.isFinite(purr) ? purr : 0, 0, 1) * 0.62, t, 0.25); setTarget(cricket.gain, 'cricket', clamp(Number.isFinite(night) ? night : 0, 0, 1) * 0.012, t, 1); },
    dispose() {
      clearTimeout(suspendTimer); suspendTimer = 0;
      for (const s of cont) { try { s.stop(); } catch {} try { s.disconnect(); } catch {} }
      cont.length = 0;
      disc(out, tail, bus.room, bus.theo, where, near, purrG, air, rainG, windG, motorG, cricket, glassLP);
      out = tail = where = near = to = noise = purrG = air = rainG = windG = motorG = cricket = glassLP = null;
      activeVoices = 0; lastBell = -99;
      for (const k in prevParam) prevParam[k] = NaN;
      delete bus.room; delete bus.theo;
      const ctx = ac; ac = null; ctx?.close?.().catch(() => {});
    },
  };
}
