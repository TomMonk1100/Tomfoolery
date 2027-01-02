// The synth's plumbing: one context, one master chain, short voices with a cap. No files.

export const MAX_VOICES = 24;

/** `rank`: what is dropped first when there are too many. 0 is the constant chatter, 4 must be heard. */
export interface Sound {
  rank: 0 | 1 | 2 | 3 | 4;
  vol: number; dur: number;
  from: number; to?: number;          // Hz: the pitch of a tone, or the centre of a noise's filter
  wave?: OscillatorType;              // left out: filtered noise
  filter?: BiquadFilterType; q?: number;
  attack?: number; delay?: number;
}

interface Voice { rank: number; end: number; src: AudioScheduledSourceNode; nodes: AudioNode[] }

export function createVoices() {
  let ctx: AudioContext | null = null, master: GainNode, noise: AudioBuffer;
  const voices: Voice[] = [], standing: AudioNode[] = [];

  function unlock() {
    if (!ctx) {
      const g = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const Make = g.AudioContext ?? g.webkitAudioContext;
      if (!Make) return false;
      try { ctx = new Make(); } catch { return false; }
      master = ctx.createGain();
      master.gain.value = 0;
      // Takes the edge off everything, then keeps a busy fight from clipping.
      const soft = ctx.createBiquadFilter(), press = ctx.createDynamicsCompressor();
      soft.type = 'lowpass';
      soft.frequency.value = 5200;
      press.threshold.value = -16;
      press.ratio.value = 6;
      master.connect(soft); soft.connect(press); press.connect(ctx.destination);
      standing.push(master, soft, press);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume()?.catch(() => {});
    return true;
  }

  function drop(i: number) {
    const v = voices[i];
    voices.splice(i, 1);
    v.src.onended = null;
    try { v.src.stop(); } catch { /* already stopped */ }
    for (const n of v.nodes) n.disconnect();
  }

  function play(s: Sound) {
    if (!ctx) return;
    const now = ctx.currentTime, start = now + (s.delay ?? 0), end = start + s.dur;
    for (let i = voices.length - 1; i >= 0; i--) if (voices[i].end < now) drop(i);
    if (voices.length >= MAX_VOICES) {
      let low = 0; // the oldest of the least important
      for (let i = 1; i < voices.length; i++) if (voices[i].rank < voices[low].rank) low = i;
      if (voices[low].rank > s.rank) return;
      drop(low);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(s.vol, start + Math.min(s.attack ?? 0.005, s.dur * 0.9));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    const nodes: AudioNode[] = [gain];
    let src: AudioScheduledSourceNode, pitch: AudioParam;
    if (s.wave) {
      const osc = ctx.createOscillator();
      osc.type = s.wave;
      osc.connect(gain);
      src = osc;
      pitch = osc.frequency;
    } else {
      const buf = ctx.createBufferSource(), band = ctx.createBiquadFilter();
      buf.buffer = noise;
      buf.loop = true;
      band.type = s.filter ?? 'bandpass';
      band.Q.value = s.q ?? 0.8;
      buf.connect(band); band.connect(gain);
      nodes.push(band);
      src = buf;
      pitch = band.frequency;
    }
    pitch.setValueAtTime(s.from, start);
    if (s.to) pitch.exponentialRampToValueAtTime(s.to, end);
    nodes.push(src);
    gain.connect(master);
    const voice: Voice = { rank: s.rank, end: end + 0.03, src, nodes };
    voices.push(voice);
    src.onended = () => { const i = voices.indexOf(voice); if (i >= 0) drop(i); };
    src.start(start);
    src.stop(voice.end);
  }

  /** A sound that never stops, silent until `level` raises it. */
  function loop(wave: OscillatorType | null, hz: number[], cutoff: number) {
    const c = ctx!, gain = c.createGain(), band = c.createBiquadFilter(), sources: AudioScheduledSourceNode[] = [];
    gain.gain.value = 0;
    band.type = 'lowpass';
    band.frequency.value = cutoff;
    band.connect(gain); gain.connect(master);
    for (const f of hz) {
      let src: AudioScheduledSourceNode;
      if (wave) {
        const osc = c.createOscillator();
        osc.type = wave;
        osc.frequency.value = f;
        src = osc;
      } else {
        const buf = c.createBufferSource();
        buf.buffer = noise;
        buf.loop = true;
        src = buf;
      }
      src.connect(band);
      src.start();
      sources.push(src);
    }
    standing.push(gain, band, ...sources);
    let last = -1, lastCut = cutoff;
    return {
      /** Eases there, so a loop never clicks. */
      level(to: number, cut = cutoff) {
        if (to !== last) { last = to; gain.gain.setTargetAtTime(to, c.currentTime, to > 0 ? 0.05 : 0.08); }
        if (cut !== lastCut) { lastCut = cut; band.frequency.setTargetAtTime(cut, c.currentTime, 0.15); }
      },
    };
  }

  let volume = -1;
  return {
    unlock, play, loop,
    get now() { return ctx?.currentTime ?? 0; },
    get ready() { return !!ctx; },
    get count() { return voices.length; },
    volume(v: number) {
      const to = Math.max(0, Math.min(1, v || 0)) ** 2;
      if (!ctx || to === volume) return;
      volume = to;
      master.gain.setTargetAtTime(to, ctx.currentTime, 0.02);
    },
    dispose() {
      while (voices.length) drop(0);
      for (const n of standing) { try { (n as AudioScheduledSourceNode).stop?.(); } catch { /* not started */ } n.disconnect(); }
      standing.length = 0;
      void ctx?.close()?.catch(() => {});
      ctx = null;
      volume = -1;
    },
  };
}
