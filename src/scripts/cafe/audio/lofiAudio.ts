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
  private horse = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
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

  /** Picks up the tempo once the horse arrives. */
  public setHorse(active: boolean): void {
    if (this.horse === active) return;
    this.horse = active;
    if (!this.muted && this.ambientTimer !== null) {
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

  public playCup(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Warm muffled ceramic cup on wood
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

  public playRight(): void {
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

  public playDoorChime(): void {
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

  public playWrong(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.muted || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      // Two sagging notes: oh no
      [233.08, 174.61].forEach((freq, i) => {
        if (!this.masterGain) return;
        const at = now + i * 0.16;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, at);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.86, at + 0.3);
        gain.gain.setValueAtTime(0.28, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.34);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(at);
        osc.stop(at + 0.35);
      });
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
    return this.horse ? 1500 : 3200;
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
    if (this.horse) {
      // Lively upbeat double-time groove (Fmaj7 -> G7 -> Am7 -> Cmaj9)
      chords = [
        [349.23, 440.0, 523.25, 659.25], // Fmaj7
        [392.0, 493.88, 587.33, 698.46],  // G7
        [440.0, 523.25, 659.25, 783.99],  // Am7
        [523.25, 659.25, 783.99, 987.77]  // Cmaj9
      ];
    } else {
      // Calm standard lo-fi chords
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
      const decayDuration = this.horse ? 1.4 : 2.8;
      freqs.forEach((freq) => {
        if (!ctx || !this.masterGain) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = this.horse ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(this.horse ? 1400 : 800, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(this.horse ? 0.03 : 0.035, now + 0.3);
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
