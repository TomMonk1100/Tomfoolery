import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  FOLEY_STORAGE_KEY,
  isFoleyEnabled,
  setFoleyEnabled,
  playPaperFlick,
  playDialTick,
  playSwirlTone,
  __resetFoleyThrottlesForTest,
} from '../foley';

// Mock Web Audio API
class MockAudioContext {
  state = 'running';
  sampleRate = 44100;
  currentTime = 0;

  createBuffer(_channels: number, length: number, _sampleRate: number) {
    return {
      getChannelData: () => new Float32Array(length),
    };
  }

  createOscillator() {
    return {
      type: 'sine',
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn().mockReturnThis(),
      start: vi.fn(),
      stop: vi.fn(),
    };
  }

  createGain() {
    return {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn().mockReturnThis(),
    };
  }

  createBufferSource() {
    return {
      buffer: null,
      connect: vi.fn().mockReturnThis(),
      start: vi.fn(),
      stop: vi.fn(),
    };
  }

  createBiquadFilter() {
    return {
      type: 'bandpass',
      frequency: {
        value: 1000,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
      },
      Q: { value: 1 },
      connect: vi.fn().mockReturnThis(),
    };
  }

  resume() {
    return Promise.resolve();
  }
}

describe('Foley 2.0 Engine', () => {
  let localStorageMock: { [key: string]: string } = {};

  beforeEach(() => {
    localStorageMock = {};
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => localStorageMock[key] || null,
      setItem: (key: string, val: string) => {
        localStorageMock[key] = val;
      },
      removeItem: (key: string) => {
        delete localStorageMock[key];
      },
      clear: () => {
        localStorageMock = {};
      },
    });

    vi.stubGlobal('window', {
      AudioContext: MockAudioContext,
    });
    vi.stubGlobal('document', {
      querySelectorAll: () => [],
    });

    __resetFoleyThrottlesForTest();
  });

  it('defaults to disabled when storage is empty', () => {
    expect(isFoleyEnabled()).toBe(false);
  });

  it('enables and disables correctly via setFoleyEnabled', () => {
    setFoleyEnabled(true);
    expect(isFoleyEnabled()).toBe(true);
    expect(localStorageMock[FOLEY_STORAGE_KEY]).toBe('on');

    setFoleyEnabled(false);
    expect(isFoleyEnabled()).toBe(false);
    expect(localStorageMock[FOLEY_STORAGE_KEY]).toBe('off');
  });

  it('does not create AudioContext or play audio when foley is disabled', () => {
    expect(isFoleyEnabled()).toBe(false);
    // Should be strict no-ops
    expect(() => {
      playPaperFlick(1);
      playDialTick(1);
      playSwirlTone(1);
    }).not.toThrow();
  });

  it('triggers audio and respects rate-limit throttling when foley is enabled', () => {
    setFoleyEnabled(true);
    expect(isFoleyEnabled()).toBe(true);

    let perfNow = 1000;
    vi.stubGlobal('performance', {
      now: () => perfNow,
    });

    const createOscSpy = vi.spyOn(MockAudioContext.prototype, 'createOscillator');
    const createBufSpy = vi.spyOn(MockAudioContext.prototype, 'createBufferSource');

    // Rapid burst of 10 calls to playPaperFlick (min interval 55ms)
    for (let i = 0; i < 10; i++) {
      playPaperFlick(1);
    }
    // Only the first should trigger due to throttling
    const initialPaperCount = createBufSpy.mock.calls.length;
    expect(initialPaperCount).toBe(1);

    // Advance time past 55ms window
    perfNow += 60;
    playPaperFlick(2);
    expect(createBufSpy.mock.calls.length).toBe(2);

    // Test dial tick throttling (min interval 42ms)
    for (let i = 0; i < 5; i++) {
      playDialTick(1);
    }
    const initialDialCount = createOscSpy.mock.calls.length;
    expect(initialDialCount).toBe(1);

    perfNow += 50;
    playDialTick(1.5);
    expect(createOscSpy.mock.calls.length).toBe(2);

    // Test swirl tone throttling (min interval 120ms)
    for (let i = 0; i < 5; i++) {
      playSwirlTone(1);
    }
    const initialSwirlCount = createBufSpy.mock.calls.length; // buffer source used for swirl
    expect(initialSwirlCount).toBe(3); // 2 paper + 1 swirl

    perfNow += 130;
    playSwirlTone(1.2);
    expect(createBufSpy.mock.calls.length).toBe(4);
  });

  it('gates playback when AudioContext is suspended and resumes safely on enable/suspend on disable', async () => {
    const createOsc = vi.fn();
    const createBuf = vi.fn();
    const suspend = vi.fn(() => Promise.resolve());
    const resumeResolvers: Array<() => void> = [];
    const instances: SuspendedAudioContext[] = [];

    class SuspendedAudioContext extends MockAudioContext {
      state = 'suspended';
      suspend = suspend;
      constructor() {
        super();
        instances.push(this);
      }
      override createOscillator() {
        createOsc();
        return super.createOscillator();
      }
      override createBufferSource() {
        createBuf();
        return super.createBufferSource();
      }
      override resume() {
        return new Promise<void>((resolve) => {
          resumeResolvers.push(() => {
            this.state = 'running';
            resolve();
          });
        });
      }
    }

    vi.stubGlobal('window', { AudioContext: SuspendedAudioContext });

    let perfNow = 2000;
    vi.stubGlobal('performance', { now: () => perfNow });

    setFoleyEnabled(true);
    expect(instances).toHaveLength(1);
    // Chime must not queue nodes while suspended.
    expect(createOsc).not.toHaveBeenCalled();

    playPaperFlick(1);
    playDialTick(1);
    playSwirlTone(1);
    expect(createOsc).not.toHaveBeenCalled();
    expect(createBuf).not.toHaveBeenCalled();

    // Once resumed to running, opt-in chime plays.
    resumeResolvers.splice(0).forEach((fn) => fn());
    await Promise.resolve();
    await Promise.resolve();
    expect(createOsc).toHaveBeenCalledTimes(2);

    // Subsequent calls now play normally.
    perfNow += 200;
    playPaperFlick(1);
    expect(createBuf).toHaveBeenCalledTimes(1);

    // Disabling calls suspend() when supported.
    setFoleyEnabled(false);
    expect(suspend).toHaveBeenCalledTimes(1);
  });

  it('caches foley enabled state in memory until __resetFoleyThrottlesForTest clears it', () => {
    setFoleyEnabled(true);
    expect(isFoleyEnabled()).toBe(true);

    // External storage mutation without storage event stays cached until reset.
    localStorageMock[FOLEY_STORAGE_KEY] = 'off';
    expect(isFoleyEnabled()).toBe(true);

    __resetFoleyThrottlesForTest();
    expect(isFoleyEnabled()).toBe(false);
  });
});
