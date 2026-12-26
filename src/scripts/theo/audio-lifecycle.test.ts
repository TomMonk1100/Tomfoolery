import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeMusic } from './music.js';
import { makeSound } from './sound.js';

interface MockAudioParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
}

interface MockSourceNode {
  started: boolean;
  stopped: boolean;
  startCalls: unknown[][];
  stopCalls: unknown[][];
  onended: (() => void) | null;
  disconnectCalls: number;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

interface MockOscillatorNode extends MockSourceNode {
  type: string;
  frequency: MockAudioParam;
  detune: MockAudioParam;
}

interface MockBufferSourceNode extends MockSourceNode {
  buffer: unknown;
  loop: boolean;
}

interface MockGainNode {
  gain: MockAudioParam;
  disconnectCalls: number;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

interface MockFilterNode {
  type: string;
  frequency: MockAudioParam;
  Q: MockAudioParam;
  disconnectCalls: number;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

function createAudioParam(initial = 0): MockAudioParam {
  return {
    value: initial,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

function createMockAudioContext() {
  const oscillators: MockOscillatorNode[] = [];
  const bufferSources: MockBufferSourceNode[] = [];
  const gains: MockGainNode[] = [];
  const filters: MockFilterNode[] = [];

  const ac = {
    sampleRate: 8000,
    currentTime: 0,
    state: 'running' as 'running' | 'suspended',
    destination: {},
    oscillators,
    bufferSources,
    gains,
    filters,
    suspendCalls: 0,
    resumeCalls: 0,
    suspend: vi.fn(async () => {
      ac.suspendCalls++;
      ac.state = 'suspended';
    }),
    resume: vi.fn(async () => {
      ac.resumeCalls++;
      ac.state = 'running';
    }),
    createGain(): MockGainNode {
      const node: MockGainNode = {
        gain: createAudioParam(1),
        disconnectCalls: 0,
        connect: vi.fn(),
        disconnect: vi.fn(() => {
          node.disconnectCalls++;
        }),
      };
      gains.push(node);
      return node;
    },
    createBiquadFilter(): MockFilterNode {
      const node: MockFilterNode = {
        type: 'lowpass',
        frequency: createAudioParam(350),
        Q: createAudioParam(1),
        disconnectCalls: 0,
        connect: vi.fn(),
        disconnect: vi.fn(() => {
          node.disconnectCalls++;
        }),
      };
      filters.push(node);
      return node;
    },
    createOscillator(): MockOscillatorNode {
      const node: MockOscillatorNode = {
        type: 'sine',
        frequency: createAudioParam(440),
        detune: createAudioParam(0),
        started: false,
        stopped: false,
        startCalls: [],
        stopCalls: [],
        onended: null,
        disconnectCalls: 0,
        start: vi.fn((...args: unknown[]) => {
          node.started = true;
          node.startCalls.push(args);
        }),
        stop: vi.fn((...args: unknown[]) => {
          node.stopped = true;
          node.stopCalls.push(args);
        }),
        connect: vi.fn(),
        disconnect: vi.fn(() => {
          node.disconnectCalls++;
        }),
      };
      oscillators.push(node);
      return node;
    },
    createBufferSource(): MockBufferSourceNode {
      const node: MockBufferSourceNode = {
        buffer: null,
        loop: false,
        started: false,
        stopped: false,
        startCalls: [],
        stopCalls: [],
        onended: null,
        disconnectCalls: 0,
        start: vi.fn((...args: unknown[]) => {
          node.started = true;
          node.startCalls.push(args);
        }),
        stop: vi.fn((...args: unknown[]) => {
          node.stopped = true;
          node.stopCalls.push(args);
        }),
        connect: vi.fn(),
        disconnect: vi.fn(() => {
          node.disconnectCalls++;
        }),
      };
      bufferSources.push(node);
      return node;
    },
    createBuffer(_channels: number, length: number, _sampleRate: number) {
      const channelData = new Float32Array(length);
      return {
        getChannelData: () => channelData,
      };
    },
    createDynamicsCompressor() {
      return { connect: vi.fn(), disconnect: vi.fn() };
    },
    createStereoPanner() {
      return { pan: createAudioParam(0), connect: vi.fn(), disconnect: vi.fn() };
    },
    createWaveShaper() {
      return { curve: null as Float32Array | null, connect: vi.fn(), disconnect: vi.fn() };
    },
    createConvolver() {
      return { buffer: null as unknown, connect: vi.fn(), disconnect: vi.fn() };
    },
  };

  return ac;
}

type MockAudioContext = ReturnType<typeof createMockAudioContext>;

const origWindow = globalThis.window;
const origDocument = globalThis.document;

describe('audio lifecycle', () => {
  let mockAc: MockAudioContext;

  beforeEach(() => {
    vi.useFakeTimers();
    mockAc = createMockAudioContext();
    (globalThis as any).window = {
      AudioContext: function MockAudioContext() {
        return mockAc;
      },
    };
    (globalThis as any).document = { hidden: false };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (origWindow === undefined) delete (globalThis as any).window;
    else globalThis.window = origWindow;
    if (origDocument === undefined) delete (globalThis as any).document;
    else globalThis.document = origDocument;
  });

  it('makeMusic.stop() clears interval, stops continuous sources, and cleans up scheduled notes after 350ms', () => {
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');
    const sound = makeSound() as any;
    sound.start();
    const musicOscStart = mockAc.oscillators.length;
    const musicBufStart = mockAc.bufferSources.length;

    const music = makeMusic(sound) as any;
    music.start();

    const musicOscs = mockAc.oscillators.slice(musicOscStart);
    const musicBufs = mockAc.bufferSources.slice(musicBufStart);
    const continuousOscs = musicOscs.filter(
      (o) => o.frequency.value === 0.37 || o.frequency.value === 5.1,
    );
    const dustSources = musicBufs.filter((s) => s.loop);
    expect(continuousOscs).toHaveLength(2);
    expect(dustSources).toHaveLength(1);
    for (const s of [...continuousOscs, ...dustSources]) {
      expect(s.started).toBe(true);
      expect(s.stopped).toBe(false);
    }

    const scheduledOscs = musicOscs.filter((o) => !continuousOscs.includes(o));
    const scheduledBufs = musicBufs.filter((s) => !dustSources.includes(s));
    const initialStops = new Map<MockSourceNode, number>();
    for (const s of [...scheduledOscs, ...scheduledBufs]) {
      initialStops.set(s, s.stopCalls.length);
    }

    const oscCountAtStop = mockAc.oscillators.length;
    const bufCountAtStop = mockAc.bufferSources.length;

    music.stop();
    expect(clearIntervalSpy).toHaveBeenCalled();

    vi.advanceTimersByTime(350);

    for (const s of [...continuousOscs, ...dustSources]) {
      expect(s.stopped).toBe(true);
    }
    for (const s of [...scheduledOscs, ...scheduledBufs]) {
      const stoppedLater = s.stopCalls.length > (initialStops.get(s) ?? 0);
      expect(stoppedLater || s.disconnectCalls > 0).toBe(true);
    }

    // Interval must not fire any further scheduling ticks after stop().
    vi.advanceTimersByTime(1000);
    expect(mockAc.oscillators.length).toBe(oscCountAtStop);
    expect(mockAc.bufferSources.length).toBe(bufCountAtStop);
  });

  it('makeMusic.flip() x 20 cleans up all superseded bands after fade timeouts with zero lingering unstopped bands', () => {
    const sound = makeSound() as any;
    sound.start();
    const musicOscStart = mockAc.oscillators.length;
    const musicBufStart = mockAc.bufferSources.length;

    const music = makeMusic(sound) as any;
    music.start();
    for (let i = 0; i < 20; i++) {
      music.flip();
    }

    vi.advanceTimersByTime(4500);

    const continuousOscs = mockAc.oscillators
      .slice(musicOscStart)
      .filter((o) => o.frequency.value === 0.37 || o.frequency.value === 5.1);
    const dustSources = mockAc.bufferSources.slice(musicBufStart).filter((s) => s.loop);

    // 21 bands total: 20 superseded (stopped) + 1 active band remaining.
    expect(continuousOscs).toHaveLength(42);
    expect(dustSources).toHaveLength(21);
    expect(continuousOscs.filter((o) => !o.stopped)).toHaveLength(2);
    expect(dustSources.filter((s) => !s.stopped)).toHaveLength(1);

    music.stop();
    vi.advanceTimersByTime(350);

    expect(continuousOscs.filter((o) => !o.stopped)).toHaveLength(0);
    expect(dustSources.filter((s) => !s.stopped)).toHaveLength(0);
  });

  it('makeSound.play() disconnects temporary gain and filter nodes on onended, and crash avoids setTimeout', () => {
    const sound = makeSound() as any;
    sound.start();

    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');

    for (const name of ['clink', 'crash', 'meow', 'thunder'] as const) {
      mockAc.currentTime += 1;
      const oscBefore = mockAc.oscillators.length;
      const bufBefore = mockAc.bufferSources.length;
      const gainBefore = mockAc.gains.length;
      const filtBefore = mockAc.filters.length;
      const timeoutCallsBefore = setTimeoutSpy.mock.calls.length;

      sound.play(name);

      if (name === 'crash') {
        expect(setTimeoutSpy.mock.calls.length).toBe(timeoutCallsBefore);
      }

      const newOscs = mockAc.oscillators.slice(oscBefore);
      const newBufs = mockAc.bufferSources.slice(bufBefore);
      const newGains = mockAc.gains.slice(gainBefore);
      const newFilters = mockAc.filters.slice(filtBefore);

      const newSources: MockSourceNode[] = [...newOscs, ...newBufs];
      expect(newSources.length).toBeGreaterThan(0);
      expect(newGains.length + newFilters.length).toBeGreaterThan(0);
      expect(newSources.some((s) => typeof s.onended === 'function')).toBe(true);

      for (const s of newSources) {
        s.onended?.();
      }

      for (const g of newGains) {
        expect(g.disconnectCalls, `${name} left a gain node connected`).toBeGreaterThanOrEqual(1);
      }
      for (const f of newFilters) {
        expect(f.disconnectCalls, `${name} left a filter node connected`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('makeSound.muted = true suspends AudioContext after fade, and muted = false resumes it', async () => {
    const sound = makeSound() as any;
    sound.start();
    expect(mockAc.state).toBe('running');

    sound.muted = true;
    vi.advanceTimersByTime(1000);
    await Promise.resolve();

    expect(mockAc.suspendCalls).toBeGreaterThanOrEqual(1);
    expect(mockAc.state).toBe('suspended');

    sound.muted = false;
    await Promise.resolve();

    expect(mockAc.resumeCalls).toBeGreaterThanOrEqual(1);
    expect(mockAc.state).toBe('running');
  });

  it('makeSound.hush(true, false) suspends AudioContext, while hush(true, true) keeps it running and fades out', async () => {
    // Hidden tab, music off -> suspends AudioContext after fade.
    const soundOff = makeSound() as any;
    soundOff.start();
    expect(mockAc.state).toBe('running');

    soundOff.hush(true, false);
    vi.advanceTimersByTime(1500);
    await Promise.resolve();

    expect(mockAc.suspendCalls).toBeGreaterThanOrEqual(1);
    expect(mockAc.state).toBe('suspended');

    // Fresh context for hidden tab, music on -> stays running and fades out.
    mockAc = createMockAudioContext();
    const soundOn = makeSound() as any;
    soundOn.start();
    const outGain = mockAc.gains[0];
    outGain.gain.setTargetAtTime.mockClear();

    soundOn.hush(true, true);
    vi.advanceTimersByTime(1500);
    await Promise.resolve();

    expect(mockAc.suspendCalls).toBe(0);
    expect(mockAc.state).toBe('running');
    expect(outGain.gain.setTargetAtTime).toHaveBeenCalled();
    expect(outGain.gain.setTargetAtTime.mock.calls.at(-1)?.[0]).toBe(0);
  });

  it('ring() wakes a hidden, suspended room for the work timer, then lets it sleep again, and respects mute', async () => {
    const sound = makeSound() as any;
    sound.start();
    sound.hush(true, false);
    vi.advanceTimersByTime(1500);
    await Promise.resolve();
    expect(mockAc.state).toBe('suspended');

    const before = mockAc.oscillators.length;
    await sound.ring();
    expect(mockAc.state).toBe('running');
    expect(mockAc.oscillators.length - before).toBe(3);

    vi.advanceTimersByTime(3000);
    await Promise.resolve();
    expect(mockAc.state).toBe('suspended');

    sound.muted = true;
    const quiet = mockAc.oscillators.length;
    await sound.ring();
    expect(mockAc.oscillators.length).toBe(quiet);
  });

  it('stepWood creates a 640Hz hiss buffer source and 185Hz oscillator, while stepRug creates only a 280Hz lowpass buffer source, disconnecting all nodes on onended', () => {
    const sound = makeSound() as any;
    sound.start();

    mockAc.currentTime += 1;
    let oscBefore = mockAc.oscillators.length;
    let bufBefore = mockAc.bufferSources.length;
    let gainBefore = mockAc.gains.length;
    let filtBefore = mockAc.filters.length;

    sound.play('stepWood', 0.8);

    const woodOscs = mockAc.oscillators.slice(oscBefore);
    const woodBufs = mockAc.bufferSources.slice(bufBefore);
    const woodGains = mockAc.gains.slice(gainBefore);
    const woodFilters = mockAc.filters.slice(filtBefore);

    expect(woodBufs).toHaveLength(1);
    expect(woodOscs).toHaveLength(1);
    expect(woodFilters.some((f) => f.frequency.value === 640)).toBe(true);
    expect(
      woodOscs[0].frequency.setValueAtTime.mock.calls.some(([freq]) => freq === 185) ||
        woodOscs[0].frequency.value === 185,
    ).toBe(true);

    for (const s of [...woodOscs, ...woodBufs]) {
      s.onended?.();
    }
    for (const n of [...woodOscs, ...woodBufs, ...woodGains, ...woodFilters]) {
      expect(n.disconnectCalls).toBeGreaterThanOrEqual(1);
    }

    mockAc.currentTime += 1;
    oscBefore = mockAc.oscillators.length;
    bufBefore = mockAc.bufferSources.length;
    gainBefore = mockAc.gains.length;
    filtBefore = mockAc.filters.length;

    sound.play('stepRug', 0.8);

    const rugOscs = mockAc.oscillators.slice(oscBefore);
    const rugBufs = mockAc.bufferSources.slice(bufBefore);
    const rugGains = mockAc.gains.slice(gainBefore);
    const rugFilters = mockAc.filters.slice(filtBefore);

    expect(rugBufs).toHaveLength(1);
    expect(rugOscs).toHaveLength(0);
    expect(rugFilters.some((f) => f.type === 'lowpass' && f.frequency.value === 280)).toBe(true);

    for (const s of rugBufs) {
      s.onended?.();
    }
    for (const n of [...rugBufs, ...rugGains, ...rugFilters]) {
      expect(n.disconnectCalls).toBeGreaterThanOrEqual(1);
    }
  });

  it('jingle enforces 0.28 threshold, 0.55s cooldown, and 50% damping between 0.55s and 1.6s', () => {
    const sound = makeSound() as any;
    sound.start();

    mockAc.currentTime = 1;
    let oscBefore = mockAc.oscillators.length;
    sound.play('jingle', 0.1);
    expect(mockAc.oscillators.slice(oscBefore)).toHaveLength(0);

    mockAc.currentTime = 2;
    oscBefore = mockAc.oscillators.length;
    let gainBefore = mockAc.gains.length;
    sound.play('jingle', 0.9);
    const firstOscs = mockAc.oscillators.slice(oscBefore);
    const firstGains = mockAc.gains.slice(gainBefore);
    expect(firstOscs).toHaveLength(2);
    expect(firstGains).toHaveLength(2);

    mockAc.currentTime = 2.2;
    oscBefore = mockAc.oscillators.length;
    sound.play('jingle', 0.9);
    expect(mockAc.oscillators.slice(oscBefore)).toHaveLength(0);

    mockAc.currentTime = 3.0;
    oscBefore = mockAc.oscillators.length;
    gainBefore = mockAc.gains.length;
    sound.play('jingle', 0.9);
    const dampedOscs = mockAc.oscillators.slice(oscBefore);
    const dampedGains = mockAc.gains.slice(gainBefore);
    expect(dampedOscs).toHaveLength(2);
    expect(dampedGains).toHaveLength(2);

    for (let i = 0; i < 2; i++) {
      const firstPeak = firstGains[i].gain.exponentialRampToValueAtTime.mock.calls[0]?.[0] as number;
      const dampedPeak = dampedGains[i].gain.exponentialRampToValueAtTime.mock.calls[0]?.[0] as number;
      expect(firstPeak).toBeGreaterThan(0.0002);
      expect(dampedPeak).toBeCloseTo(firstPeak * 0.5, 6);
    }
  });

  it('routes outside sounds (tweet, patter, thunder) through the shared 2800Hz lowpass glass filter rather than directly to bus.room', () => {
    const sound = makeSound() as any;
    sound.start();

    const glassFilter = mockAc.filters.find(
      (f) => f.type === 'lowpass' && f.frequency.value === 2800,
    );
    expect(glassFilter).toBeDefined();
    const roomBus = glassFilter!.connect.mock.calls[0]?.[0];
    expect(roomBus).toBeDefined();

    for (const name of ['tweet', 'patter', 'thunder'] as const) {
      mockAc.currentTime += 1;
      const gainBefore = mockAc.gains.length;
      sound.play(name);
      const newGains = mockAc.gains.slice(gainBefore);
      expect(newGains.length).toBeGreaterThan(0);

      for (const g of newGains) {
        expect(g.connect).toHaveBeenCalledWith(glassFilter);
        expect(g.connect).not.toHaveBeenCalledWith(roomBus);
      }
    }
  });

  it('caps activeVoices at maxVoices (14) under rapid play calls and resets activeVoices to 0 when onended fires', () => {
    const sound = makeSound() as any;
    sound.start();

    expect(sound.maxVoices).toBe(14);

    const oscBefore = mockAc.oscillators.length;
    const bufBefore = mockAc.bufferSources.length;

    for (let i = 0; i < 25; i++) {
      mockAc.currentTime += 0.06;
      sound.play(i % 2 === 0 ? 'stepWood' : 'patter', 0.8);
    }

    expect(sound.activeVoices).toBeGreaterThan(0);
    expect(sound.activeVoices).toBeLessThanOrEqual(sound.maxVoices);

    for (const s of [
      ...mockAc.oscillators.slice(oscBefore),
      ...mockAc.bufferSources.slice(bufBefore),
    ]) {
      if (typeof s.onended === 'function') {
        s.onended();
      }
    }

    expect(sound.activeVoices).toBe(0);
  });
});
