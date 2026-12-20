import { describe, expect, it, vi, afterEach } from 'vitest';
import { createRectilinearCamera } from '../sky/camera-v2';
import {
  createSkyInputController,
  type InteractionSurfaceMode,
  type SkyInputCallbacks,
} from '../sky/input';

type Listener = (ev: unknown) => void;

class FakeTarget {
  style: Record<string, string> = {};
  private listeners = new Map<string, Listener[]>();
  private captured = new Set<number>();

  addEventListener(type: string, fn: Listener, opts?: { signal?: AbortSignal }) {
    if (opts?.signal?.aborted) return;
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
    opts?.signal?.addEventListener('abort', () => {
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    });
  }

  dispatch(type: string, event: Record<string, unknown>) {
    for (const fn of [...(this.listeners.get(type) ?? [])]) {
      fn(event);
    }
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: 1280, height: 720 };
  }

  setPointerCapture(id: number) {
    this.captured.add(id);
  }
  hasPointerCapture(id: number) {
    return this.captured.has(id);
  }
  releasePointerCapture(id: number) {
    this.captured.delete(id);
  }
}

function makeHarness(mode: InteractionSurfaceMode = 'theater', pitchDeg = 6) {
  const target = new FakeTarget();
  const ac = new AbortController();
  let cam = createRectilinearCamera(1280, 720, 1, 274.5, pitchDeg, 1.0);
  const calls = {
    pans: [] as Array<[number, number]>,
    inertias: [] as Array<[number, number]>,
    clicks: [] as Array<[number, number]>,
    zooms: [] as number[],
    resetZoom: 0,
    resetHome: 0,
    levelHorizon: 0,
    lookUp: 0,
  };

  const callbacks: SkyInputCallbacks = {
    getCamera: () => cam,
    getSurfaceMode: () => mode,
    onPanDelta: (dy, dp) => {
      calls.pans.push([dy, dp]);
      cam = createRectilinearCamera(1280, 720, 1, cam.yawDeg + dy, cam.pitchDeg + dp, 1.0);
    },
    onSetInertia: (vy, vp) => calls.inertias.push([vy, vp]),
    onCancelAnimation: () => {},
    onZoomStep: (m) => calls.zooms.push(m),
    onResetZoom: () => calls.resetZoom++,
    onResetHome: () => calls.resetHome++,
    onLevelHorizon: () => calls.levelHorizon++,
    onLookUpStep: () => calls.lookUp++,
    onHoverMove: () => {},
    onPrimaryClick: (x, y) => calls.clicks.push([x, y]),
    onInteractionActivity: () => {},
  };

  const ctrl = createSkyInputController(target as unknown as HTMLElement, callbacks, ac.signal);
  return { target, ac, calls, ctrl, getCam: () => cam };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('input.ts — pointer, touch, wheel & keyboard contracts', () => {
  it('pans like a globe (drag left -> +yaw, drag down -> +pitch) and damps yaw near zenith', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const h = makeHarness('theater', 6);

    h.target.dispatch('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 600, clientY: 360 });
    now += 20;
    h.target.dispatch('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: 500, clientY: 460 });
    expect(h.calls.pans[0][0]).toBeGreaterThan(0); // left drag looks east (+yaw)
    expect(h.calls.pans[0][1]).toBeGreaterThan(0); // down drag looks up (+pitch)

    const lowDragYaw = h.calls.pans[0][0];

    // Near zenith (+85°), yaw drag is damped so it never whips
    const z = makeHarness('theater', 85);
    z.target.dispatch('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 600, clientY: 360 });
    now += 20;
    z.target.dispatch('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: 500, clientY: 360 });
    expect(z.calls.pans[0][0]).toBeLessThan(lowDragYaw * 0.6);
  });

  it('distinguishes clean click from drag-out-and-back and suppresses inertia after stationary hold', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const h = makeHarness('theater');

    // Clean click
    h.target.dispatch('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 200, clientY: 200 });
    now += 40;
    h.target.dispatch('pointerup', { type: 'pointerup', pointerType: 'mouse', pointerId: 1, clientX: 202, clientY: 201 });
    expect(h.calls.clicks).toHaveLength(1);

    // Drag out 80px and return to start -> MUST NOT click!
    h.target.dispatch('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 200, clientY: 200 });
    now += 20;
    h.target.dispatch('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: 280, clientY: 200 });
    now += 20;
    h.target.dispatch('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: 200, clientY: 200 });
    now += 20;
    h.target.dispatch('pointerup', { type: 'pointerup', pointerType: 'mouse', pointerId: 1, clientX: 200, clientY: 200 });
    expect(h.calls.clicks).toHaveLength(1); // still 1!

    // Long stationary hold (> 90 ms) before lift -> suppresses fling inertia!
    h.target.dispatch('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1, clientX: 400, clientY: 300 });
    now += 16;
    h.target.dispatch('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: 300, clientY: 300 });
    now += 180; // stationary hold
    h.target.dispatch('pointerup', { type: 'pointerup', pointerType: 'mouse', pointerId: 1, clientX: 300, clientY: 300 });
    const lastInertia = h.calls.inertias[h.calls.inertias.length - 1];
    expect(lastInertia).toEqual([0, 0]);
  });

  it('supports inline touch tap + horizontal-only pan and cancels drag on 2nd pointer or pointercancel', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const h = makeHarness('inline');
    expect(h.target.style.touchAction).toBe('pan-y');

    // Clean inline touch tap fires click
    h.target.dispatch('pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 150, clientY: 150 });
    now += 40;
    h.target.dispatch('pointerup', { type: 'pointerup', pointerType: 'touch', pointerId: 1, clientX: 151, clientY: 151 });
    expect(h.calls.clicks).toHaveLength(1);

    // Inline touch drag pans yaw only (dPitch === 0 so page scroll isn't fought)
    h.target.dispatch('pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 200, clientY: 200 });
    now += 16;
    h.target.dispatch('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 140, clientY: 260 });
    expect(h.calls.pans[0][0]).toBeGreaterThan(0);
    expect(h.calls.pans[0][1]).toBe(0);

    // Second pointer cancels active drag so pinch-zoom never fights
    h.target.dispatch('pointerdown', { pointerType: 'touch', pointerId: 2, clientX: 300, clientY: 200 });
    const beforeCount = h.calls.pans.length;
    h.target.dispatch('pointermove', { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 260 });
    expect(h.calls.pans.length).toBe(beforeCount);

    // pointercancel clears drag cleanly
    h.target.dispatch('pointerdown', { pointerType: 'mouse', button: 0, pointerId: 3, clientX: 100, clientY: 100 });
    h.target.dispatch('pointercancel', { type: 'pointercancel', pointerType: 'mouse', pointerId: 3, clientX: 100, clientY: 100 });
    expect(h.target.style.cursor).toBe('grab');
  });

  it('never hijacks Ctrl/Meta+wheel browser pinch-zoom and scales wheel deltaMode', () => {
    const h = makeHarness('theater');
    const prevDefZoom = vi.fn();
    h.target.dispatch('wheel', { ctrlKey: true, deltaY: -50, deltaX: 0, deltaMode: 0, preventDefault: prevDefZoom });
    expect(prevDefZoom).not.toHaveBeenCalled();

    const prevDefMeta = vi.fn();
    h.target.dispatch('wheel', { metaKey: true, deltaY: -50, deltaX: 0, deltaMode: 0, preventDefault: prevDefMeta });
    expect(prevDefMeta).not.toHaveBeenCalled();

    // Horizontal line-mode wheel (deltaMode=1) scales cleanly
    const prevDefPan = vi.fn();
    h.target.dispatch('wheel', { ctrlKey: false, metaKey: false, deltaX: 3, deltaY: 0, deltaMode: 1, preventDefault: prevDefPan });
    expect(prevDefPan).toHaveBeenCalledTimes(1);
    expect(h.calls.pans[0][0]).toBeGreaterThan(0.5);
  });

  it('routes focused keyboard arrows/Shift/H/U/Home/zoom and ignores text inputs', () => {
    const h = makeHarness('theater');
    const pd = () => vi.fn();

    h.target.dispatch('keydown', { key: 'ArrowLeft', shiftKey: false, preventDefault: pd() });
    h.target.dispatch('keydown', { key: 'ArrowUp', shiftKey: true, preventDefault: pd() });
    h.target.dispatch('keydown', { key: 'h', preventDefault: pd() });
    h.target.dispatch('keydown', { key: 'u', preventDefault: pd() });
    h.target.dispatch('keydown', { key: 'Home', preventDefault: pd() });
    h.target.dispatch('keydown', { key: '+', preventDefault: pd() });
    h.target.dispatch('keydown', { key: '-', preventDefault: pd() });
    h.target.dispatch('keydown', { key: '0', preventDefault: pd() });

    expect(h.calls.pans[0]).toEqual([-5, 0]);
    expect(h.calls.pans[1]).toEqual([0, 15]);
    expect(h.calls.levelHorizon).toBe(1);
    expect(h.calls.lookUp).toBe(1);
    expect(h.calls.resetHome).toBe(1);
    expect(h.calls.zooms).toHaveLength(2);
    expect(h.calls.resetZoom).toBe(1);

    // Input element target must be ignored
    const inputPd = vi.fn();
    h.target.dispatch('keydown', { key: 'ArrowRight', target: { tagName: 'INPUT' }, preventDefault: inputPd });
    expect(inputPd).not.toHaveBeenCalled();
  });
});
