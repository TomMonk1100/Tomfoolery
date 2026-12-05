/**
 * Warm Stone Café - Lo-Fi Web Audio Synthesizer
 * Zero-dependency procedural audio engine using Web Audio API.
 * Safe in SSR / Node environments.
 */

export class CafeAudio {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private masterGain: GainNode | null = null;
  private ambientTimer: number | null = null;
  private ambientNode: { stop(): void } | null = null;
  private chordIndex = 0;
  private chaosLevel = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.08, this.ctx.currentTime, 0.05);
    }
    if (muted) {
      this.stopAmbient();
    } else if (this.ctx && this.ctx.state === 'running') {
      this.startAmbient();
    }
  }

  public setChaosLevel(stage: number): void {
    const oldChaos = this.chaosLevel;
    this.chaosLevel = stage;
    const wasStage4 = oldChaos === 4;
    const isStage4 = stage === 4;
    const cadenceChanged = (oldChaos <= 1 && stage >= 2) || (oldChaos >= 2 && stage <= 1) || wasStage4 !== isStage4;

    if (cadenceChanged && !this.muted && this.ambientTimer !== null) {
      this.stopAmbient();
      this.startAmbient();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.08, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      if (!this.muted) {
        this.startAmbient();
      }
    } catch {
      // Ignore autoplay / browser restrictions
    }
  }

  public destroy(): void {
    this.stopAmbient();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.masterGain = null;
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      this.unlock();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  // --- Sound Effects ---

  public playCraft(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Warm muffled ceramic cup thud + panini tap (low triangle + filtered noise)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(50, now + 0.08);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, now);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // Safe fallback
    }
  }

  public playBuy(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Soft vintage brass bell / register tap (sine pair)
      [880, 1320].forEach((freq, i) => {
        if (!ctx || !this.masterGain) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.02);

        gain.gain.setValueAtTime(0.15, now + i * 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.02 + 0.4);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now + i * 0.02);
        osc.stop(now + i * 0.02 + 0.4);
      });
    } catch {}
  }

  public playUpgrade(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Warm two-note chord sparkle
      [523.25, 659.25].forEach((freq, i) => {
        if (!ctx || !this.masterGain) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);

        gain.gain.setValueAtTime(0.12, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.35);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.35);
      });
    } catch {}
  }

  public playGolden(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Cozy 4-note Rhodes arpeggio shimmer (Fmaj7 chord tones: F4, A4, C5, E5)
      const freqs = [349.23, 440.0, 523.25, 659.25];
      freqs.forEach((freq, i) => {
        if (!ctx || !this.masterGain) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.06);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1200, now + i * 0.06);

        gain.gain.setValueAtTime(0.1, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.5);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.5);
      });
    } catch {}
  }

  public playTellCaught(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Playful quick woodblock + high harmonic blink
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1200, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.08);
    } catch {}
  }

  public playShiftBell(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Warm brass shop door chime (triple chime)
      [587.33, 739.99, 880.0].forEach((freq, i) => {
        if (!ctx || !this.masterGain) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.1);

        gain.gain.setValueAtTime(0.12, now + i * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.6);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now + i * 0.1);
        osc.stop(now + i * 0.1 + 0.6);
      });
    } catch {}
  }

  public playDraftPick(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Tactile cardstock snap (short filtered noise burst)
      const bufferSize = ctx.sampleRate * 0.03;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1500, now);
      filter.Q.setValueAtTime(3, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      noise.start(now);
    } catch {}
  }

  public playSubtleFlick(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2400, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 0.02);

      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1000, now);

      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.03);
    } catch {}
  }

  public playHorseNeigh(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;

      // Sawtooth/triangle descending pitch sweep with vibrato LFO for whinny
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(850, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.25);
      osc.frequency.exponentialRampToValueAtTime(550, now + 0.4);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.65);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(22, now);
      lfoGain.gain.setValueAtTime(45, now);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.Q.setValueAtTime(3, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      lfo.start(now);
      osc.start(now);
      lfo.stop(now + 0.7);
      osc.stop(now + 0.7);

      // Cheerful warm brass chime layered in
      [587.33, 880.0, 1174.66].forEach((freq, i) => {
        if (!ctx || !this.masterGain) return;
        const chimeOsc = ctx.createOscillator();
        const chimeGain = ctx.createGain();

        chimeOsc.type = 'sine';
        chimeOsc.frequency.setValueAtTime(freq, now + i * 0.05 + 0.1);

        chimeGain.gain.setValueAtTime(0.08, now + i * 0.05 + 0.1);
        chimeGain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.5);

        chimeOsc.connect(chimeGain);
        chimeGain.connect(this.masterGain);

        chimeOsc.start(now + i * 0.05 + 0.1);
        chimeOsc.stop(now + i * 0.05 + 0.5);
      });
    } catch {}
  }

  // --- Ambient Lo-Fi Loop ---

  private getCadenceMs(): number {
    if (this.chaosLevel >= 4) return 1500;
    if (this.chaosLevel >= 2) return 2400;
    return 3200;
  }

  private startAmbient(): void {
    if (this.ambientTimer || typeof window === 'undefined') return;
    
    const intervalMs = this.getCadenceMs();
    this.playAmbientChord();
    this.ambientTimer = window.setInterval(() => {
      this.playAmbientChord();
    }, intervalMs);

    // Start gentle pink/brown rain hiss
    try {
      if (this.ctx && !this.ambientNode) {
        const bufferSize = this.ctx.sampleRate * 2;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          data[i] = (b0 + b1 + b2) * 0.05;
        }

        const noiseSource = this.ctx.createBufferSource();
        noiseSource.buffer = buffer;
        noiseSource.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(350, this.ctx.currentTime);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.012, this.ctx.currentTime);

        if (this.masterGain) {
          noiseSource.connect(filter);
          filter.connect(gain);
          gain.connect(this.masterGain);
          noiseSource.start();
          this.ambientNode = noiseSource;
        }
      }
    } catch {}
  }

  private stopAmbient(): void {
    if (this.ambientTimer !== null) {
      clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.ambientNode) {
      try {
        (this.ambientNode as AudioBufferSourceNode).stop();
      } catch {}
      this.ambientNode = null;
    }
  }

  private playAmbientChord(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;

    let chords: number[][];
    if (this.chaosLevel >= 4) {
      // Stage 4: Lively upbeat double-time groove (Fmaj7 -> G7 -> Am7 -> Cmaj9)
      chords = [
        [349.23, 440.0, 523.25, 659.25], // Fmaj7
        [392.0, 493.88, 587.33, 698.46],  // G7
        [440.0, 523.25, 659.25, 783.99],  // Am7
        [523.25, 659.25, 783.99, 987.77]  // Cmaj9
      ];
    } else if (this.chaosLevel >= 2) {
      // Stage 2-3: Richer/warmer voicing with subtle 9th/11th shimmer
      chords = [
        [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
        [164.81, 196.0, 246.94, 293.66, 440.0],  // Em11
        [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
        [130.81, 164.81, 196.0, 246.94, 293.66]  // Cmaj9
      ];
    } else {
      // Stage 0-1: Calm standard lo-fi chords
      chords = [
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [146.83, 174.61, 220.0, 261.63], // Dm7
        [130.81, 164.81, 196.0, 246.94]  // Cmaj9
      ];
    }

    const freqs = chords[this.chordIndex % chords.length];
    this.chordIndex = (this.chordIndex + 1) % chords.length;

    try {
      const now = ctx.currentTime;
      const decayDuration = this.chaosLevel >= 4 ? 1.4 : (this.chaosLevel >= 2 ? 2.2 : 2.8);
      freqs.forEach((freq) => {
        if (!ctx || !this.masterGain) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = this.chaosLevel >= 4 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(this.chaosLevel >= 4 ? 1400 : 800, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(this.chaosLevel >= 4 ? 0.03 : 0.035, now + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.001, now + decayDuration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + decayDuration + 0.2);
      });
    } catch {}
  }
}
