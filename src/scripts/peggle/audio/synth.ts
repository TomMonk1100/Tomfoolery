/**
 * Synthesized Web Audio sound effects for Jungle Bounce:
 * woody marimba peg chimes, tribal drum launches, crystal sparkles, lightning
 * zaps, animal unlock chord blooms, and 4 Fever fanfares. Zero external files.
 */
import type { FanfareId, PegKind } from '../sim/types';

const SCALE_HZ = [
  261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25,
  783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
];

export interface PeggleSynth {
  unlock(): void;
  setMuted(muted: boolean): void;
  setVolume(vol: number): void;
  playPeg(kind: PegKind, comboIndex: number): void;
  playArmorCrack(): void;
  playBomb(): void;
  playPortal(): void;
  playBumper(): void;
  playBallClink(): void;
  playLightning(): void;
  playFire(heavy: boolean, fireball: boolean): void;
  playMugCatch(): void;
  playStyleShot(): void;
  playPower(): void;
  playUnlock(): void;
  playCoinFlip(won: boolean): void;
  playSlowMoPulse(): void;
  playStarBonus(): void;
  playFanfare(id: FanfareId): void;
  destroy(): void;
}

export function createSynth(initialMuted = false, initialVolume = 0.7): PeggleSynth {
  let ctx: AudioContext | null = null;
  let noiseBuf: AudioBuffer | null = null;
  let muted = initialMuted;
  let volume = initialVolume;

  const ensureCtx = (): AudioContext | null => {
    if (muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const getNoise = (ac: AudioContext): AudioBuffer => {
    if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
    const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.35), ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  };

  const tone = (
    ac: AudioContext,
    freq: number,
    dur: number,
    gainVal: number,
    type: OscillatorType = 'triangle',
    delay = 0,
    endFreq?: number,
  ) => {
    const start = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainVal * volume, start + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  };

  const noiseBurst = (ac: AudioContext, dur: number, freq: number, gainVal: number, type: BiquadFilterType = 'bandpass') => {
    const src = ac.createBufferSource();
    src.buffer = getNoise(ac);
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, ac.currentTime);
    const g = ac.createGain();
    g.gain.setValueAtTime(gainVal * volume, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(f).connect(g).connect(ac.destination);
    src.start();
    src.stop(ac.currentTime + dur + 0.02);
  };

  return {
    unlock() {
      ensureCtx();
    },
    setMuted(m: boolean) {
      muted = m;
    },
    setVolume(v: number) {
      volume = Math.max(0, Math.min(1, v));
    },
    playPeg(kind: PegKind, comboIndex: number) {
      const ac = ensureCtx();
      if (!ac) return;
      const hz = SCALE_HZ[Math.min(SCALE_HZ.length - 1, Math.max(0, comboIndex - 1))];
      // Warm woody marimba fundamental + crystalline shimmer overtone
      tone(ac, hz, 0.14, 0.11, 'sine');
      tone(ac, hz * 2, 0.06, 0.035, 'triangle');
      if (kind === 'orange') {
        tone(ac, hz * 1.5, 0.22, 0.09, 'sine', 0.012);
        tone(ac, hz * 3, 0.12, 0.03, 'sine', 0.018);
      } else if (kind === 'purple' || kind === 'star') {
        tone(ac, hz * 1.25, 0.22, 0.08, 'sine', 0.02);
        tone(ac, hz * 1.5, 0.28, 0.08, 'sine', 0.055);
        tone(ac, hz * 2, 0.34, 0.06, 'sine', 0.09);
      } else if (kind === 'green') {
        tone(ac, hz * 1.25, 0.24, 0.1, 'triangle', 0.02);
        tone(ac, hz * 1.5, 0.3, 0.09, 'sine', 0.055);
      }
    },
    playArmorCrack() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 360, 0.09, 0.12, 'triangle', 0, 160);
      noiseBurst(ac, 0.08, 1900, 0.09, 'bandpass');
    },
    playBomb() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 130, 0.34, 0.22, 'sine', 0, 36);
      tone(ac, 85, 0.28, 0.14, 'triangle', 0.02, 28);
      noiseBurst(ac, 0.32, 680, 0.18, 'lowpass');
    },
    playPortal() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 300, 0.24, 0.1, 'sine', 0, 820);
      tone(ac, 600, 0.2, 0.06, 'triangle', 0.03, 1200);
    },
    playBumper() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 165, 0.16, 0.16, 'sine', 0, 95);
      tone(ac, 290, 0.12, 0.09, 'triangle', 0.005, 420);
    },
    playBallClink() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 1480, 0.26, 0.11, 'sine', 0);
      tone(ac, 2220, 0.22, 0.07, 'sine', 0.008);
      tone(ac, 2960, 0.18, 0.045, 'triangle', 0.014);
    },
    playLightning() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 1180, 0.08, 0.09, 'sawtooth', 0, 320);
      noiseBurst(ac, 0.11, 2800, 0.1, 'highpass');
    },
    playFire(heavy: boolean, fireball: boolean) {
      const ac = ensureCtx();
      if (!ac) return;
      // Deep hollow jungle drum thump + bamboo air puff
      if (fireball) {
        tone(ac, 220, 0.24, 0.15, 'sawtooth', 0, 80);
        noiseBurst(ac, 0.18, 1200, 0.1, 'lowpass');
      } else if (heavy) {
        tone(ac, 125, 0.22, 0.18, 'sine', 0, 52);
        noiseBurst(ac, 0.09, 600, 0.07, 'lowpass');
      } else {
        tone(ac, 190, 0.12, 0.13, 'sine', 0, 88);
        tone(ac, 420, 0.07, 0.06, 'triangle', 0, 210);
      }
    },
    playMugCatch() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 523.25, 0.15, 0.11, 'sine', 0);
      tone(ac, 659.25, 0.15, 0.11, 'sine', 0.065);
      tone(ac, 783.99, 0.28, 0.13, 'triangle', 0.13);
    },
    playStyleShot() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 587.33, 0.14, 0.09, 'sine', 0);
      tone(ac, 880.0, 0.24, 0.1, 'triangle', 0.06);
    },
    playPower() {
      const ac = ensureCtx();
      if (!ac) return;
      [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => tone(ac, f, 0.24, 0.09, 'triangle', i * 0.05));
    },
    playUnlock() {
      const ac = ensureCtx();
      if (!ac) return;
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
        tone(ac, f, 0.42, 0.11, 'sine', i * 0.075);
        tone(ac, f * 1.5, 0.28, 0.04, 'triangle', i * 0.075 + 0.02);
      });
    },
    playCoinFlip(won: boolean) {
      const ac = ensureCtx();
      if (!ac) return;
      if (won) {
        tone(ac, 987.77, 0.13, 0.1, 'sine', 0);
        tone(ac, 1318.5, 0.28, 0.1, 'sine', 0.08);
      } else {
        tone(ac, 330, 0.18, 0.08, 'sine', 0, 210);
      }
    },
    playSlowMoPulse() {
      const ac = ensureCtx();
      if (!ac) return;
      tone(ac, 88, 0.26, 0.16, 'sine', 0, 48);
    },
    playStarBonus() {
      const ac = ensureCtx();
      if (!ac) return;
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(ac, f, 0.28, 0.1, 'sine', i * 0.05));
    },
    playFanfare(id: FanfareId) {
      const ac = ensureCtx();
      if (!ac) return;
      const melodies: Record<FanfareId, readonly [number, number][]> = {
        ode: [
          [659.25, 0], [659.25, 0.18], [698.46, 0.36], [783.99, 0.54],
          [783.99, 0.72], [698.46, 0.9], [659.25, 1.08], [587.33, 1.26],
          [523.25, 1.44], [523.25, 1.62], [587.33, 1.8], [659.25, 1.98],
          [659.25, 2.22], [587.33, 2.48], [587.33, 2.66],
        ],
        'william-tell': [
          [392, 0], [392, 0.11], [523.25, 0.22], [523.25, 0.33],
          [659.25, 0.44], [659.25, 0.55], [783.99, 0.66], [659.25, 0.84],
          [523.25, 0.96], [587.33, 1.1], [659.25, 1.24], [783.99, 1.42],
        ],
        'mountain-king': [
          [293.66, 0], [329.63, 0.14], [349.23, 0.28], [392, 0.42],
          [440, 0.56], [349.23, 0.7], [440, 0.86],
          [415.3, 1.06], [329.63, 1.2], [415.3, 1.36],
          [392, 1.56], [311.13, 1.7], [392, 1.88],
        ],
        waltz: [
          [523.25, 0], [659.25, 0.18], [783.99, 0.36],
          [1046.5, 0.58], [987.77, 0.76], [880, 0.94],
          [783.99, 1.16], [659.25, 1.34], [783.99, 1.54], [1046.5, 1.78],
        ],
      };
      for (const [freq, delay] of melodies[id]) {
        tone(ac, freq, 0.3, 0.1, 'sine', delay);
        tone(ac, freq * 2, 0.16, 0.035, 'triangle', delay);
      }
    },
    destroy() {
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
