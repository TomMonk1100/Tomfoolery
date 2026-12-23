import type { BeatSlot, VesselKind } from './sim/life';

export interface PorchlightAudio {
  /** Unlocks or resumes the AudioContext on an explicit user gesture. */
  unlock(): void;
  /** Mutes/unmutes master gain cleanly. Starts muted (false = muted until enabled). */
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  /** Starts/stops gentle fictional rain bed (filtered noise bursts). */
  setRain(active: boolean): void;
  /** Synthesizes a single vessel tap: mug (bright), bucket (low), saucer (soft tick). */
  playVesselTap(vessel: VesselKind): void;
  /** Plays an 8-beat phrase with gentle plucked/resonant rests. Strictly clears timers on dispose. */
  playTune(beats: readonly BeatSlot[]): void;
  /** Soft wooden screen-door latch cue. */
  playScreenDoor(): void;
  /** Gentle low-harmonic purr burst. */
  playPurr(): void;
  /** Suspends audio while hidden. */
  suspend(): void;
  /** Resumes audio when visible again (only if enabled). */
  resume(): void;
  /** Closes context & cancels all pending timers/oscillators permanently. */
  dispose(): void;
}

interface RainNodes {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

const TUNE_STEP_MS = 310;
const RAIN_TARGET_GAIN = 0.28;
const RAIN_FILTER_HZ = 900;

function resolveAudioContextConstructor(): typeof AudioContext | null {
  const win =
    typeof window !== 'undefined'
      ? (window as unknown as {
          AudioContext?: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        })
      : undefined;
  const glob =
    typeof globalThis !== 'undefined'
      ? (globalThis as unknown as {
          AudioContext?: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        })
      : undefined;
  return win?.AudioContext ?? win?.webkitAudioContext ?? glob?.AudioContext ?? glob?.webkitAudioContext ?? null;
}

function safePromiseCall(fn: (() => Promise<void> | void) | undefined): void {
  if (!fn) return;
  try {
    const res = fn();
    if (res && typeof (res as Promise<void>).catch === 'function') {
      (res as Promise<void>).catch(() => {});
    }
  } catch {
    // Ignore errors in restricted or mocked environments.
  }
}

function createSeededNoiseBuffer(ac: AudioContext, durationSec = 2.5): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * durationSec));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);

  // Deterministic Mulberry32 PRNG for repeatable soft white/brown rain texture.
  let seed = 0x5f3759df;
  const nextRand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  let brown = 0;
  for (let i = 0; i < length; i++) {
    const white = nextRand() * 2 - 1;
    brown = (brown + 0.04 * white) / 1.04;
    // Gentle rain-burst envelope modulation across the buffer loop
    const phase = (i / length) * Math.PI * 2;
    const burst = 0.78 + 0.22 * Math.sin(phase * 3) * Math.cos(phase * 5 + 0.7);
    data[i] = (white * 0.45 + brown * 1.65) * burst;
  }

  return buffer;
}

export function createPorchlightAudio(): PorchlightAudio {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let ambienceGain: GainNode | null = null;
  let activityGain: GainNode | null = null;
  let tuneGain: GainNode | null = null;

  let enabled = false;
  let disposed = false;
  let rainDesired = false;

  let noiseBuffer: AudioBuffer | null = null;
  let rainNodes: RainNodes | null = null;
  let rainStopTimer: ReturnType<typeof setTimeout> | null = null;

  const tuneTimers = new Set<ReturnType<typeof setTimeout>>();
  const activeSources = new Set<AudioScheduledSourceNode>();

  function trackSource(node: AudioScheduledSourceNode): void {
    activeSources.add(node);
    if (typeof node.onended !== 'undefined') {
      node.onended = () => {
        activeSources.delete(node);
        try {
          node.disconnect();
        } catch {
          // Ignore already disconnected nodes.
        }
      };
    }
  }

  function clearTuneTimers(): void {
    for (const timer of tuneTimers) {
      clearTimeout(timer);
    }
    tuneTimers.clear();
  }

  function clearRainStopTimer(): void {
    if (rainStopTimer !== null) {
      clearTimeout(rainStopTimer);
      rainStopTimer = null;
    }
  }

  function stopRainImmediate(): void {
    clearRainStopTimer();
    if (!rainNodes) return;
    const { source, filter, gain } = rainNodes;
    rainNodes = null;
    activeSources.delete(source);
    try {
      source.onended = null;
      source.stop();
    } catch {
      // Ignore if already stopped.
    }
    try {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    } catch {
      // Ignore disconnect failures.
    }
  }

  function ensureContext(): AudioContext | null {
    if (disposed) return null;
    if (ctx) return ctx;

    const AudioCtx = resolveAudioContextConstructor();
    if (!AudioCtx) return null;

    try {
      const ac = new AudioCtx();
      const master = ac.createGain();
      const ambience = ac.createGain();
      const activity = ac.createGain();
      const tune = ac.createGain();

      master.gain.setValueAtTime(enabled ? 1 : 0, ac.currentTime);
      ambience.gain.setValueAtTime(1, ac.currentTime);
      activity.gain.setValueAtTime(0.85, ac.currentTime);
      tune.gain.setValueAtTime(0.8, ac.currentTime);

      ambience.connect(master);
      activity.connect(master);
      tune.connect(master);
      master.connect(ac.destination);

      ctx = ac;
      masterGain = master;
      ambienceGain = ambience;
      activityGain = activity;
      tuneGain = tune;
      return ac;
    } catch {
      ctx = null;
      masterGain = null;
      ambienceGain = null;
      activityGain = null;
      tuneGain = null;
      return null;
    }
  }

  function resumeContextIfNeeded(ac: AudioContext): void {
    if (ac.state === 'suspended') {
      safePromiseCall(() => ac.resume());
    }
  }

  function getNoiseBuffer(ac: AudioContext): AudioBuffer {
    if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) {
      return noiseBuffer;
    }
    noiseBuffer = createSeededNoiseBuffer(ac);
    return noiseBuffer;
  }

  function startRain(): void {
    if (disposed || !enabled) return;
    const ac = ensureContext();
    if (!ac || !ambienceGain) return;
    resumeContextIfNeeded(ac);

    clearRainStopTimer();
    const now = ac.currentTime;

    if (rainNodes) {
      rainNodes.gain.gain.cancelScheduledValues(now);
      rainNodes.gain.gain.setTargetAtTime(RAIN_TARGET_GAIN, now, 0.35);
      return;
    }

    const source = ac.createBufferSource();
    source.buffer = getNoiseBuffer(ac);
    source.loop = true;

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(RAIN_FILTER_HZ, now);
    filter.Q.setValueAtTime(0.8, now);

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.setTargetAtTime(RAIN_TARGET_GAIN, now, 0.45);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ambienceGain);

    trackSource(source);
    source.start(now);
    rainNodes = { source, filter, gain };
  }

  function fadeOutAndStopRain(): void {
    if (!rainNodes) {
      clearRainStopTimer();
      return;
    }
    if (!ctx) {
      stopRainImmediate();
      return;
    }
    const now = ctx.currentTime;
    rainNodes.gain.gain.cancelScheduledValues(now);
    rainNodes.gain.gain.setTargetAtTime(0.0001, now, 0.18);

    clearRainStopTimer();
    rainStopTimer = setTimeout(() => {
      rainStopTimer = null;
      if (!rainDesired || !enabled || disposed) {
        stopRainImmediate();
      }
    }, 650);
  }

  function triggerVesselVoice(vessel: VesselKind, bus: GainNode, startTime: number): void {
    const ac = ctx;
    if (!ac || disposed) return;

    if (vessel === 'mug') {
      // Bright ceramic ring
      const fundamental = ac.createOscillator();
      const overtone = ac.createOscillator();
      const gain = ac.createGain();

      fundamental.type = 'sine';
      fundamental.frequency.setValueAtTime(932, startTime);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(1864, startTime);

      const overtoneGain = ac.createGain();
      overtoneGain.gain.setValueAtTime(0.28, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.11, startTime + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.17);

      fundamental.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(bus);

      trackSource(fundamental);
      trackSource(overtone);
      fundamental.start(startTime);
      overtone.start(startTime);
      fundamental.stop(startTime + 0.19);
      overtone.stop(startTime + 0.19);
      return;
    }

    if (vessel === 'bucket') {
      // Low warm bucket thump
      const body = ac.createOscillator();
      const overtone = ac.createOscillator();
      const gain = ac.createGain();

      body.type = 'sine';
      body.frequency.setValueAtTime(215, startTime);
      body.frequency.exponentialRampToValueAtTime(158, startTime + 0.16);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(325, startTime);
      const overtoneGain = ac.createGain();
      overtoneGain.gain.setValueAtTime(0.22, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.16, startTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.24);

      body.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(bus);

      trackSource(body);
      trackSource(overtone);
      body.start(startTime);
      overtone.start(startTime);
      body.stop(startTime + 0.26);
      overtone.stop(startTime + 0.26);
      return;
    }

    // Saucer: soft high tick
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1380, startTime);
    osc.frequency.exponentialRampToValueAtTime(980, startTime + 0.055);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.075, startTime + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.075);

    osc.connect(gain);
    gain.connect(bus);

    trackSource(osc);
    osc.start(startTime);
    osc.stop(startTime + 0.085);
  }

  function triggerRestPluck(bus: GainNode, startTime: number): void {
    const ac = ctx;
    if (!ac || disposed) return;

    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(330, startTime);
    osc.frequency.exponentialRampToValueAtTime(294, startTime + 0.08);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.022, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.095);

    osc.connect(gain);
    gain.connect(bus);

    trackSource(osc);
    osc.start(startTime);
    osc.stop(startTime + 0.11);
  }

  return {
    unlock(): void {
      if (disposed) return;
      const ac = ensureContext();
      if (!ac) return;
      resumeContextIfNeeded(ac);
      if (masterGain) {
        masterGain.gain.setTargetAtTime(enabled ? 1 : 0, ac.currentTime, 0.02);
      }
    },

    setEnabled(nextEnabled: boolean): void {
      if (disposed) return;
      enabled = Boolean(nextEnabled);

      if (enabled) {
        const ac = ensureContext();
        if (!ac || !masterGain) return;
        resumeContextIfNeeded(ac);
        const now = ac.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(1, now, 0.04);
        if (rainDesired) {
          startRain();
        }
      } else {
        clearTuneTimers();
        if (ctx && masterGain) {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setTargetAtTime(0, now, 0.04);
        }
        fadeOutAndStopRain();
      }
    },

    isEnabled(): boolean {
      return enabled && !disposed;
    },

    setRain(active: boolean): void {
      if (disposed) return;
      rainDesired = Boolean(active);
      if (!enabled) {
        if (!rainDesired) {
          fadeOutAndStopRain();
        }
        return;
      }
      if (rainDesired) {
        startRain();
      } else {
        fadeOutAndStopRain();
      }
    },

    playVesselTap(vessel: VesselKind): void {
      if (disposed || !enabled) return;
      const ac = ensureContext();
      if (!ac || !activityGain) return;
      resumeContextIfNeeded(ac);
      triggerVesselVoice(vessel, activityGain, ac.currentTime);
    },

    playTune(beats: readonly BeatSlot[]): void {
      if (disposed || !enabled) return;
      const ac = ensureContext();
      if (!ac || !tuneGain) return;
      resumeContextIfNeeded(ac);

      clearTuneTimers();
      const phrase = beats.slice(0, 8);
      phrase.forEach((slot, index) => {
        const timer = setTimeout(() => {
          tuneTimers.delete(timer);
          if (disposed || !enabled || !ctx || !tuneGain || ctx.state === 'suspended') {
            return;
          }
          const now = ctx.currentTime;
          if (slot !== null) {
            triggerVesselVoice(slot, tuneGain, now);
          } else {
            triggerRestPluck(tuneGain, now);
          }
        }, index * TUNE_STEP_MS);
        tuneTimers.add(timer);
      });
    },

    playScreenDoor(): void {
      if (disposed || !enabled) return;
      const ac = ensureContext();
      if (!ac || !activityGain) return;
      resumeContextIfNeeded(ac);

      const now = ac.currentTime;

      // Soft wooden frame thud
      const woodOsc = ac.createOscillator();
      const woodGain = ac.createGain();
      woodOsc.type = 'triangle';
      woodOsc.frequency.setValueAtTime(175, now);
      woodOsc.frequency.exponentialRampToValueAtTime(88, now + 0.045);

      woodGain.gain.setValueAtTime(0.0001, now);
      woodGain.gain.linearRampToValueAtTime(0.085, now + 0.004);
      woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      woodOsc.connect(woodGain);
      woodGain.connect(activityGain);
      trackSource(woodOsc);
      woodOsc.start(now);
      woodOsc.stop(now + 0.07);

      // Gentle spring latch click shortly after
      const latchAt = now + 0.042;
      const latchOsc = ac.createOscillator();
      const latchGain = ac.createGain();
      latchOsc.type = 'sine';
      latchOsc.frequency.setValueAtTime(1120, latchAt);
      latchOsc.frequency.exponentialRampToValueAtTime(680, latchAt + 0.025);

      latchGain.gain.setValueAtTime(0.0001, latchAt);
      latchGain.gain.linearRampToValueAtTime(0.045, latchAt + 0.002);
      latchGain.gain.exponentialRampToValueAtTime(0.0001, latchAt + 0.032);

      latchOsc.connect(latchGain);
      latchGain.connect(activityGain);
      trackSource(latchOsc);
      latchOsc.start(latchAt);
      latchOsc.stop(latchAt + 0.04);
    },

    playPurr(): void {
      if (disposed || !enabled) return;
      const ac = ensureContext();
      if (!ac || !activityGain) return;
      resumeContextIfNeeded(ac);

      const now = ac.currentTime;
      const duration = 0.65;

      const baseOsc = ac.createOscillator();
      const harmonicOsc = ac.createOscillator();
      const lfo = ac.createOscillator();
      const lfoDepth = ac.createGain();
      const harmonicGain = ac.createGain();
      const env = ac.createGain();

      baseOsc.type = 'sine';
      baseOsc.frequency.setValueAtTime(52, now);

      harmonicOsc.type = 'triangle';
      harmonicOsc.frequency.setValueAtTime(104, now);
      harmonicGain.gain.setValueAtTime(0.32, now);

      // Subtle ~24 Hz flutter for gentle purr texture
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(24, now);
      lfoDepth.gain.setValueAtTime(0.018, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.055, now + 0.14);
      env.gain.setValueAtTime(0.055, now + 0.36);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      baseOsc.connect(env);
      harmonicOsc.connect(harmonicGain);
      harmonicGain.connect(env);
      lfo.connect(lfoDepth);
      lfoDepth.connect(env.gain);
      env.connect(activityGain);

      trackSource(baseOsc);
      trackSource(harmonicOsc);
      trackSource(lfo);

      baseOsc.start(now);
      harmonicOsc.start(now);
      lfo.start(now);
      baseOsc.stop(now + duration + 0.02);
      harmonicOsc.stop(now + duration + 0.02);
      lfo.stop(now + duration + 0.02);
    },

    suspend(): void {
      if (disposed) return;
      clearTuneTimers();
      clearRainStopTimer();
      if (ctx && ctx.state === 'running') {
        safePromiseCall(() => ctx?.suspend());
      }
    },

    resume(): void {
      if (disposed || !enabled) return;
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        safePromiseCall(() => ctx?.resume());
      }
      if (rainDesired) {
        startRain();
      }
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      enabled = false;
      rainDesired = false;

      clearTuneTimers();
      stopRainImmediate();

      for (const node of Array.from(activeSources)) {
        try {
          node.onended = null;
          node.stop();
        } catch {
          // Ignore already stopped sources.
        }
        try {
          node.disconnect();
        } catch {
          // Ignore disconnect errors.
        }
      }
      activeSources.clear();

      for (const gainNode of [ambienceGain, activityGain, tuneGain, masterGain]) {
        if (!gainNode) continue;
        try {
          gainNode.disconnect();
        } catch {
          // Ignore disconnect errors.
        }
      }

      ambienceGain = null;
      activityGain = null;
      tuneGain = null;
      masterGain = null;
      noiseBuffer = null;

      if (ctx) {
        const closing = ctx;
        ctx = null;
        safePromiseCall(() => closing.close());
      }
    },
  };
}
