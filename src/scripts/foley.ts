/**
 * Opt-in Procedural Web Audio "Studio Foley" Engine.
 *
 * Zero external audio assets — synthesizes subtle tactile sounds (brass click,
 * rubber stamp thump, espresso pour + ceramic clink, card-sleeve rustle,
 * starlight chime) using Web Audio API. Persisted in localStorage and strictly
 * OFF by default until the visitor opts in.
 */

export const FOLEY_STORAGE_KEY = 'tomfoolery:foley';

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let listenersBound = false;
let enabledCache: boolean | null = null;

export function isFoleyEnabled(): boolean {
  if (enabledCache !== null) return enabledCache;
  try {
    enabledCache = localStorage.getItem(FOLEY_STORAGE_KEY) === 'on';
  } catch {
    enabledCache = false;
  }
  return enabledCache;
}

export function setFoleyEnabled(enabled: boolean): void {
  enabledCache = enabled;
  try {
    localStorage.setItem(FOLEY_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore
  }
  syncToggleButtons(enabled);
  if (enabled) {
    const ac = getOrCreateContext();
    if (ac) {
      if (ac.state === 'running') playChime();
      else ac.resume().then(() => {
        if (isFoleyEnabled() && ac.state === 'running') playChime();
      }).catch(() => {});
    }
  } else {
    ctx?.suspend?.()?.catch(() => {});
  }
}

function getOrCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) {
    try {
      ctx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return ctx;
}

function ensureContext(): AudioContext | null {
  const ac = getOrCreateContext();
  if (!ac) return null;
  if (ac.state !== 'running') {
    ac.resume().catch(() => {});
    return null;
  }
  return ac;
}

function getNoiseBuffer(ac: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer;
  const length = Math.floor(ac.sampleRate * 0.4);
  const buf = ac.createBuffer(1, length, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

export function playClick(): void {
  if (!isFoleyEnabled()) return;
  const ac = ensureContext();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(920, now);
  osc.frequency.exponentialRampToValueAtTime(340, now + 0.032);
  gain.gain.setValueAtTime(0.055, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}

export function playStamp(): void {
  if (!isFoleyEnabled()) return;
  const ac = ensureContext();
  if (!ac) return;
  const now = ac.currentTime;

  // Low thump
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(135, now);
  osc.frequency.exponentialRampToValueAtTime(44, now + 0.085);
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.1);

  // Paper slap noise
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 650;
  filter.Q.value = 1.2;
  const nGain = ac.createGain();
  nGain.gain.setValueAtTime(0.06, now);
  nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
  src.connect(filter).connect(nGain).connect(ac.destination);
  src.start(now);
  src.stop(now + 0.055);
}

export function playPour(): void {
  if (!isFoleyEnabled()) return;
  const ac = ensureContext();
  if (!ac) return;
  const now = ac.currentTime;

  // Ceramic clink
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1680, now);
  osc.frequency.exponentialRampToValueAtTime(1590, now + 0.11);
  gain.gain.setValueAtTime(0.045, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.13);

  // Velvety milk hiss
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1100, now);
  filter.frequency.linearRampToValueAtTime(1950, now + 0.18);
  filter.Q.value = 2.0;
  const nGain = ac.createGain();
  nGain.gain.setValueAtTime(0.001, now);
  nGain.gain.linearRampToValueAtTime(0.04, now + 0.04);
  nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  src.connect(filter).connect(nGain).connect(ac.destination);
  src.start(now);
  src.stop(now + 0.24);
}

export function playCardRustle(): void {
  if (!isFoleyEnabled()) return;
  const ac = ensureContext();
  if (!ac) return;
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const filter = ac.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 2800;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.028, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(now);
  src.stop(now + 0.065);
}

let lastPaperFlickTime = 0;
let lastDialTickTime = 0;
let lastSwirlToneTime = 0;

export function __resetFoleyThrottlesForTest(): void {
  lastPaperFlickTime = 0;
  lastDialTickTime = 0;
  lastSwirlToneTime = 0;
  enabledCache = null;
  ctx = null;
  noiseBuffer = null;
}

export function playPaperFlick(velocity = 1): void {
  if (!isFoleyEnabled()) return;
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (now - lastPaperFlickTime < 55) return; // ~18 triggers/sec max
  lastPaperFlickTime = now;

  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime;
  const clampedVel = Math.max(0.2, Math.min(3.0, velocity));

  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const filter = ac.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 2200 * Math.sqrt(clampedVel);
  const gain = ac.createGain();
  const peakGain = 0.022 * clampedVel;
  gain.gain.setValueAtTime(peakGain, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t);
  src.stop(t + 0.05);
}

export function playDialTick(velocity = 1): void {
  if (!isFoleyEnabled()) return;
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (now - lastDialTickTime < 42) return; // ~24 triggers/sec max
  lastDialTickTime = now;

  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime;
  const clampedVel = Math.max(0.2, Math.min(3.0, velocity));

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'triangle';
  const baseFreq = 1450 * clampedVel;
  osc.frequency.setValueAtTime(baseFreq, t);
  osc.frequency.exponentialRampToValueAtTime(520, t + 0.025);

  gain.gain.setValueAtTime(0.04 * clampedVel, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);

  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.03);
}

export function playSwirlTone(speed = 1): void {
  if (!isFoleyEnabled()) return;
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (now - lastSwirlToneTime < 120) return;
  lastSwirlToneTime = now;

  const ac = ensureContext();
  if (!ac) return;
  const t = ac.currentTime;
  const clampedSpeed = Math.max(0.2, Math.min(3.0, speed));

  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(800 * clampedSpeed, t);
  filter.frequency.linearRampToValueAtTime(1400 * clampedSpeed, t + 0.1);
  filter.Q.value = 1.8;

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.linearRampToValueAtTime(0.035 * clampedSpeed, t + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t);
  src.stop(t + 0.15);
}

export function playChime(): void {
  if (!isFoleyEnabled()) return;
  const ac = ensureContext();
  if (!ac) return;
  const now = ac.currentTime;
  [587.33, 880].forEach((freq, i) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + i * 0.055);
    gain.gain.setValueAtTime(0.04, now + i * 0.055);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.28);
    osc.connect(gain).connect(ac.destination);
    osc.start(now + i * 0.055);
    osc.stop(now + i * 0.055 + 0.3);
  });
}

function syncToggleButtons(enabled: boolean) {
  document.querySelectorAll<HTMLButtonElement>('[data-foley-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.textContent = enabled ? 'Sound: on' : 'Sound: off';
    btn.title = enabled ? 'Turn off the small sounds things make' : 'Let things on the site make small sounds';
  });
}

export function initFoley(): void {
  syncToggleButtons(isFoleyEnabled());

  document.querySelectorAll<HTMLButtonElement>('[data-foley-toggle]').forEach((btn) => {
    if (btn.dataset.foleyBound) return;
    btn.dataset.foleyBound = 'true';
    btn.addEventListener('click', () => {
      setFoleyEnabled(!isFoleyEnabled());
    });
  });

  if (listenersBound) return;
  listenersBound = true;

  document.addEventListener('click', (e) => {
    if (!isFoleyEnabled() || !(e.target instanceof Element)) return;
    if (e.target.closest('[data-latte-pour]')) playPour();
    else if (e.target.closest('[data-colophon-egg]')) playChime();
    else if (e.target.closest('[data-sky-toggle], [data-cmd-open]')) playClick();
  });

  window.addEventListener?.('storage', (e) => {
    if (e.key === FOLEY_STORAGE_KEY || e.key === null) {
      enabledCache = e.newValue === 'on';
      syncToggleButtons(enabledCache);
    }
  });
}
