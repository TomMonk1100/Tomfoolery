/**
 * Real-time procedural Web Audio pouring milk & ceramic swirl foley.
 * Strictly opt-in via `isFoleyEnabled()` from `../foley`.
 */
import { isFoleyEnabled } from '../foley';

export interface PourAudio {
  update(pouring: boolean, flow: number, height: number): void;
  playSwirl(): void;
  stop(): void;
  dispose(): void;
}

interface PourGraph {
  ctx: AudioContext;
  source: AudioBufferSourceNode;
  lowFilter: BiquadFilterNode;
  lowGain: GainNode;
  highFilter: BiquadFilterNode;
  highGain: GainNode;
  masterGain: GainNode;
}

let sharedCtx: AudioContext | null = null;
let sharedNoise: AudioBuffer | null = null;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function getContext(): AudioContext | null {
  if (!isFoleyEnabled() || typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedNoise = null;
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state !== 'running') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function getNoiseBuffer(ac: AudioContext): AudioBuffer {
  if (sharedNoise && sharedNoise.sampleRate === ac.sampleRate) return sharedNoise;
  const length = Math.max(1, Math.floor(ac.sampleRate * 2));
  const buf = ac.createBuffer(1, length, ac.sampleRate);
  const data = buf.getChannelData(0);

  // Soft warm noise (gentle 1-pole roll-off) with a crossfaded loop seam.
  let lp = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    lp = lp * 0.62 + white * 0.38;
    data[i] = lp * 1.35;
  }

  const fade = Math.min(1024, Math.floor(length / 8));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    const head = data[i];
    const tail = data[length - fade + i];
    data[i] = head * t + tail * (1 - t);
  }

  sharedNoise = buf;
  return buf;
}

export function createPourAudio(): PourAudio {
  let graph: PourGraph | null = null;
  let disposed = false;
  let active = false;
  let teardownTimer = 0;

  const teardownGraph = () => {
    if (teardownTimer) {
      window.clearTimeout(teardownTimer);
      teardownTimer = 0;
    }
    if (!graph) return;
    try {
      graph.source.stop();
    } catch {
      // ignore if already stopped
    }
    graph.source.disconnect();
    graph.lowFilter.disconnect();
    graph.lowGain.disconnect();
    graph.highFilter.disconnect();
    graph.highGain.disconnect();
    graph.masterGain.disconnect();
    graph = null;
  };

  const ensureGraph = (ac: AudioContext): PourGraph => {
    if (teardownTimer) {
      window.clearTimeout(teardownTimer);
      teardownTimer = 0;
    }
    if (graph && graph.ctx === ac) return graph;
    if (graph) teardownGraph();
    const source = ac.createBufferSource();
    source.buffer = getNoiseBuffer(ac);
    source.loop = true;

    const lowFilter = ac.createBiquadFilter();
    lowFilter.type = 'bandpass';
    lowFilter.frequency.value = 560;
    lowFilter.Q.value = 1.4;

    const lowGain = ac.createGain();
    lowGain.gain.value = 0.8;

    const highFilter = ac.createBiquadFilter();
    highFilter.type = 'bandpass';
    highFilter.frequency.value = 1850;
    highFilter.Q.value = 2.2;

    const highGain = ac.createGain();
    highGain.gain.value = 0.3;

    const masterGain = ac.createGain();
    masterGain.gain.value = 0;

    source.connect(lowFilter).connect(lowGain).connect(masterGain);
    source.connect(highFilter).connect(highGain).connect(masterGain);
    masterGain.connect(ac.destination);
    source.start(ac.currentTime);

    graph = { ctx: ac, source, lowFilter, lowGain, highFilter, highGain, masterGain };
    return graph;
  };

  const stop = () => {
    if (!active) return;
    active = false;
    if (!graph) return;
    const now = graph.ctx.currentTime;
    graph.masterGain.gain.cancelScheduledValues(now);
    graph.masterGain.gain.setTargetAtTime(0, now, 0.045);
    if (teardownTimer) window.clearTimeout(teardownTimer);
    if (typeof window !== 'undefined') {
      // Disconnect idle noise loop once exponential fade-out reaches silence.
      teardownTimer = window.setTimeout(() => {
        teardownTimer = 0;
        if (!active) teardownGraph();
      }, 280);
    }
  };

  const update = (pouring: boolean, flow: number, height: number) => {
    if (disposed) return;
    if (!pouring && !active) return;
    if (!isFoleyEnabled()) {
      stop();
      return;
    }
    if (!pouring) {
      stop();
      return;
    }

    const ac = getContext();
    if (!ac) return;
    const g = ensureGraph(ac);
    active = true;
    const now = ac.currentTime;

    const f = clamp(Number.isFinite(flow) ? flow : 0.5, 0, 1);
    const h = clamp(Number.isFinite(height) ? height : 0.5, 0, 1);

    // Low velvety body (350-900 Hz): warmer and fuller when the jug is held low.
    const lowFreq = 350 + (1 - h) * 320 + f * 230;
    const lowLevel = (0.68 + (1 - h) * 0.52) * (0.55 + 0.45 * f);

    // High glossy stream shimmer (1400-3200 Hz): brighter when pouring high & fast.
    const highFreq = 1400 + h * 1150 + f * 650;
    const highLevel = (0.14 + h * 0.66) * (0.35 + 0.65 * f);

    const masterLevel = 0.026 + 0.044 * Math.pow(f, 0.85);

    g.lowFilter.frequency.setTargetAtTime(lowFreq, now, 0.045);
    g.lowGain.gain.setTargetAtTime(lowLevel, now, 0.045);
    g.highFilter.frequency.setTargetAtTime(highFreq, now, 0.045);
    g.highGain.gain.setTargetAtTime(highLevel, now, 0.045);
    g.masterGain.gain.setTargetAtTime(masterLevel, now, 0.04);
  };

  const playSwirl = () => {
    if (disposed || !isFoleyEnabled()) return;
    const ac = getContext();
    if (!ac) return;
    const now = ac.currentTime;

    // Soft bandpass-swept ceramic swirl whoosh.
    const src = ac.createBufferSource();
    src.buffer = getNoiseBuffer(ac);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.7;
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(1220, now + 0.12);
    filter.frequency.exponentialRampToValueAtTime(640, now + 0.28);

    const nGain = ac.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.036, now + 0.07);
    nGain.gain.setTargetAtTime(0, now + 0.14, 0.045);

    src.connect(filter).connect(nGain).connect(ac.destination);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      nGain.disconnect();
    };
    src.start(now);
    src.stop(now + 0.34);

    // Subtle low ceramic vessel resonance hum.
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(295, now);
    osc.frequency.exponentialRampToValueAtTime(258, now + 0.28);

    const hGain = ac.createGain();
    hGain.gain.setValueAtTime(0.0001, now);
    hGain.gain.linearRampToValueAtTime(0.016, now + 0.045);
    hGain.gain.setTargetAtTime(0, now + 0.11, 0.055);

    osc.connect(hGain).connect(ac.destination);
    osc.onended = () => {
      osc.disconnect();
      hGain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.35);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    active = false;
    teardownGraph();
  };

  return { update, playSwirl, stop, dispose };
}
