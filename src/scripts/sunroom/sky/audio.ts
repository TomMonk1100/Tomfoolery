/**
 * Optional calm ambient soundscape for the Breckenridge Sky Window (Phase 6).
 *
 * Principles:
 * - Completely OFF by default — requires explicit visitor interaction ("Window sounds").
 * - Single shared AudioContext created lazily on first enable.
 * - Cross-tab mute coordination via BroadcastChannel / localStorage fallback so
 *   two open tabs never double-play rain or wind.
 * - Strictly procedural Web Audio (zero external audio files, zero CDN cost, CSP-safe).
 * - Responds smoothly to wind speed, rain intensity, time-of-day (evening insects),
 *   and gentle view distance (distant bridge tire hum in Bridge Study view).
 */

export interface AmbientAudioState {
  readonly enabled: boolean;
  readonly windSpeedMph: number;
  readonly rainIntensity: number; // 0..1
  readonly nightWeight: number; // 0..1
  readonly isBridgeView: boolean;
  readonly masterGain?: number; // 0..1
}

const CHANNEL_NAME = 'tomfoolery-sky-audio';

export class SkyAmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private insectGain: GainNode | null = null;
  private insectOsc: OscillatorNode | null = null;
  private bridgeGain: GainNode | null = null;
  private enabled = false;
  private mutedByPeer = false;
  private tabId = Math.random().toString(36).slice(2);
  private channel: BroadcastChannel | null = null;
  private suspendTimer: number | null = null;
  private readonly onStateChange?: () => void;
  private disposed = false;

  constructor(onStateChange?: () => void) {
    this.onStateChange = onStateChange;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
        this.channel.onmessage = (ev) => {
          const data = ev.data as { type?: string; tabId?: string } | null;
          if (data?.type === 'active' && data.tabId && data.tabId !== this.tabId) {
            this.mutedByPeer = true;
            this.applyMuted();
            this.onStateChange?.();
          }
        };
      }
    } catch {
      this.channel = null;
    }
  }

  isEnabled(): boolean {
    return this.enabled && !this.mutedByPeer;
  }

  setEnabled(enabled: boolean): boolean {
    if (this.disposed) return false;
    this.enabled = enabled;
    if (enabled) {
      this.mutedByPeer = false;
      this.ensureGraph();
      if (!this.ctx) {
        this.enabled = false;
        return false;
      }
      void this.ctx.resume?.();
      this.channel?.postMessage({ type: 'active', tabId: this.tabId });
      this.applyMuted();
      return true;
    }
    this.applyMuted();
    return false;
  }

  /** Smoothly update environmental mix levels without clicking or popping. */
  update(state: AmbientAudioState): void {
    if (!this.ctx || !this.master || !this.windGain || !this.windFilter || !this.rainGain || !this.insectGain || !this.bridgeGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const active = state.enabled && this.enabled && !this.mutedByPeer && !this.disposed;
    const masterLevel = active ? Math.max(0, Math.min(1, state.masterGain ?? 0.35)) : 0;
    this.master.gain.setTargetAtTime(masterLevel, now, 0.35);
    if (!active) return;

    const windNorm = Math.max(0, Math.min(1, state.windSpeedMph / 28));
    this.windGain.gain.setTargetAtTime(0.08 + windNorm * 0.24, now, 0.8);
    this.windFilter.frequency.setTargetAtTime(220 + windNorm * 460, now, 0.9);

    const rain = Math.max(0, Math.min(1, state.rainIntensity));
    this.rainGain.gain.setTargetAtTime(rain * 0.22, now, 0.6);

    const crickets = Math.max(0, Math.min(1, state.nightWeight * (1 - rain * 0.75)));
    this.insectGain.gain.setTargetAtTime(crickets * 0.028, now, 1.1);

    const bridge = state.isBridgeView ? 0.045 : 0;
    this.bridgeGain.gain.setTargetAtTime(bridge, now, 1.0);
  }

  /** Subtle soft wooden click when clicking the gate/lantern (only when sounds are already on). */
  playChime(pitchHz = 440): void {
    if (!this.ctx || !this.master || !this.isEnabled()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitchHz, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  dispose(): void {
    this.disposed = true;
    this.enabled = false;
    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    this.channel?.close();
    this.channel = null;
    try {
      this.insectOsc?.stop();
    } catch {
      // ignore
    }
    if (this.ctx) {
      void this.ctx.close?.();
      this.ctx = null;
    }
  }

  private applyMuted(): void {
    if (!this.ctx || !this.master) return;
    const active = this.enabled && !this.mutedByPeer;
    const target = active ? 0.35 : 0;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.2);
    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
    if (active) {
      if (this.ctx.state === 'suspended') void this.ctx.resume?.().catch(() => {});
    } else {
      // Suspend AudioContext once gain ramps down so muted soundscape burns zero background DSP/battery.
      this.suspendTimer = window.setTimeout(() => {
        this.suspendTimer = null;
        if (!this.disposed && !(this.enabled && !this.mutedByPeer) && this.ctx?.state === 'running') {
          void this.ctx.suspend?.().catch(() => {});
        }
      }, 480);
    }
  }

  private ensureGraph(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // 4-second looping soft pink-ish noise buffer shared by wind, rain & distant tires
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.05) * 0.9));
    }

    // Wind: low-mid resonant band sweeping softly
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 280;
    windFilter.Q.value = 0.7;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.1;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    // Rain: gentle high-shelf hiss
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1800;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();

    // Evening prairie insects: delicate high harmonic pulse
    const insectOsc = ctx.createOscillator();
    insectOsc.type = 'sine';
    insectOsc.frequency.value = 4150;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 2.6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.5;
    const insectMod = ctx.createGain();
    insectMod.gain.value = 0.5;
    lfo.connect(lfoGain);
    lfoGain.connect(insectMod.gain);
    const insectGain = ctx.createGain();
    insectGain.gain.value = 0;
    insectOsc.connect(insectMod);
    insectMod.connect(insectGain);
    insectGain.connect(master);
    insectOsc.start();
    lfo.start();

    // Distant bridge tire wash
    const bridgeSrc = ctx.createBufferSource();
    bridgeSrc.buffer = buf;
    bridgeSrc.loop = true;
    const bridgeFilter = ctx.createBiquadFilter();
    bridgeFilter.type = 'lowpass';
    bridgeFilter.frequency.value = 140;
    const bridgeGain = ctx.createGain();
    bridgeGain.gain.value = 0;
    bridgeSrc.connect(bridgeFilter);
    bridgeFilter.connect(bridgeGain);
    bridgeGain.connect(master);
    bridgeSrc.start();

    this.ctx = ctx;
    this.master = master;
    this.windGain = windGain;
    this.windFilter = windFilter;
    this.rainGain = rainGain;
    this.insectGain = insectGain;
    this.insectOsc = insectOsc;
    this.bridgeGain = bridgeGain;
  }
}
