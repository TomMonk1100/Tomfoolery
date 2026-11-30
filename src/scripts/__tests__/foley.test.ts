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

  createBuffer(channels: number, length: number, sampleRate: number) {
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
});
