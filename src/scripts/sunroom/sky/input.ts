/**
 * Unified Pointer, Wheel & Keyboard Input Controller for the 3D Sky Window Camera.
 *
 * Enforces every Phase 1 interaction & accessibility contract:
 * - Pole-safe focal-length angular drag with smooth zenith damping (never whips at +85°)
 * - Tracks `maxDragExcursionPx` so drag-out-and-back NEVER fires a click
 * - Cancels inertia if pointer held stationary > 90 ms before release
 * - Handles lost capture, multi-pointer, pointercancel, blur, orientation change, teardown
 * - NEVER calls `preventDefault()` on browser `Ctrl/Meta + wheel` pinch-zoom
 * - Inline touch uses `touch-action: pan-y` (normal page scroll); theater/standalone uses `pinch-zoom`
 * - Keyboard bindings (focused scene only, never over text inputs/dialogs):
 *     Arrows 5°, Shift+Arrows 15°, +/- zoom, 0 reset zoom, Home opening pose, H horizon, U look up
 */

import { wrap360 } from '../../sky/observer';
import type { RectilinearCamera } from './camera-v2';

export type InteractionSurfaceMode = 'inline' | 'theater' | 'standalone';

export interface SkyInputCallbacks {
  getCamera(): RectilinearCamera;
  getSurfaceMode(): InteractionSurfaceMode;
  onPanDelta(dYawDeg: number, dPitchDeg: number): void;
  onSetInertia(velYawDegPerSec: number, velPitchDegPerSec: number): void;
  onCancelAnimation(): void;
  onZoomStep(multiplier: number, anchorX?: number, anchorY?: number): void;
  onResetZoom(): void;
  onResetHome(): void;
  onLevelHorizon(): void;
  onLookUpStep(): void;
  onHoverMove(x: number | null, y: number | null): void;
  onPrimaryClick(x: number, y: number): void;
  onInteractionActivity(): void;
}

const CLICK_MAX_EXCURSION_PX = 6;
const HOLD_SUPPRESS_INERTIA_MS = 90;
const RAD2DEG = 180 / Math.PI;

export function createSkyInputController(
  target: HTMLElement,
  callbacks: SkyInputCallbacks,
  signal: AbortSignal
): { syncTouchPolicy(): void; destroy(): void } {
  let activePointerId: number | null = null;
  let isDragging = false;
  let isInlineTouchDrag = false;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let lastMoveTs = 0;
  let maxExcursionPx = 0;
  let velYaw = 0;
  let velPitch = 0;

  const syncTouchPolicy = () => {
    const mode = callbacks.getSurfaceMode();
    target.style.touchAction = mode === 'inline' ? 'pan-y' : 'pinch-zoom';
    target.style.cursor = isDragging ? 'grabbing' : 'grab';
  };
  syncTouchPolicy();

  const clearDrag = (pointerId?: number) => {
    if (pointerId !== undefined && activePointerId !== null && pointerId !== activePointerId) {
      return;
    }
    if (activePointerId !== null) {
      try {
        if (target.hasPointerCapture(activePointerId)) {
          target.releasePointerCapture(activePointerId);
        }
      } catch {
        // ignore
      }
    }
    isDragging = false;
    isInlineTouchDrag = false;
    activePointerId = null;
    target.style.cursor = 'grab';
  };

  target.addEventListener(
    'pointerdown',
    (e) => {
      callbacks.onInteractionActivity();
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      // Second pointer arrived -> cancel active drag immediately so native pinch-zoom doesn't fight!
      if (isDragging && activePointerId !== null && activePointerId !== e.pointerId) {
        clearDrag();
        callbacks.onSetInertia(0, 0);
        return;
      }

      isDragging = true;
      // On inline touch (`touch-action: pan-y`), allow clean taps + horizontal pan only
      // so vertical page scrolling stays completely natural (browser fires pointercancel on vertical scroll).
      isInlineTouchDrag = e.pointerType === 'touch' && callbacks.getSurfaceMode() === 'inline';
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      lastMoveTs = performance.now();
      maxExcursionPx = 0;
      velYaw = 0;
      velPitch = 0;

      callbacks.onCancelAnimation();
      callbacks.onSetInertia(0, 0);
      if (!isInlineTouchDrag) {
        target.style.cursor = 'grabbing';
        try {
          target.setPointerCapture(e.pointerId);
        } catch {
          // ignore if unsupported
        }
      }
    },
    { signal }
  );

  target.addEventListener(
    'pointermove',
    (e) => {
      const rect = target.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;

      if (!isDragging) {
        callbacks.onHoverMove(localX, localY);
        callbacks.onInteractionActivity();
        return;
      }
      if (activePointerId !== null && e.pointerId !== activePointerId) return;

      const now = performance.now();
      const dx = e.clientX - lastX;
      const dy = isInlineTouchDrag ? 0 : e.clientY - lastY;
      const dtSec = Math.max(0.004, (now - lastMoveTs) / 1000);
      const excursion = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (excursion > maxExcursionPx) maxExcursionPx = excursion;

      const cam = callbacks.getCamera();
      const f = Math.max(40, cam.focalPx);

      // Globe-like angular drag: drag left looks east (+yaw), drag down looks higher (+pitch).
      // Apply smooth zenith damping so dragging at +85° stays calm instead of whipping by 1/cos(P).
      const pitchAbs = Math.abs(cam.pitchDeg);
      const zenithDamp = pitchAbs > 65 ? 1 - 0.65 * Math.min(1, (pitchAbs - 65) / 25) : 1;

      const dYawDeg = -Math.atan(dx / f) * RAD2DEG * zenithDamp;
      const dPitchDeg = Math.atan(dy / f) * RAD2DEG;

      callbacks.onPanDelta(dYawDeg, dPitchDeg);

      // Low-pass filter angular velocity for smooth natural release inertia
      const instYaw = dYawDeg / dtSec;
      const instPitch = dPitchDeg / dtSec;
      velYaw = velYaw * 0.35 + instYaw * 0.65;
      velPitch = velPitch * 0.35 + instPitch * 0.65;

      lastX = e.clientX;
      lastY = e.clientY;
      lastMoveTs = now;
    },
    { signal }
  );

  const finishPointer = (e: PointerEvent) => {
    if (!isDragging) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    const now = performance.now();
    const holdIdleMs = now - lastMoveTs;
    const wasTrueClick =
      e.type === 'pointerup' && maxExcursionPx < CLICK_MAX_EXCURSION_PX;

    const endVelYaw = holdIdleMs > HOLD_SUPPRESS_INERTIA_MS ? 0 : Math.max(-220, Math.min(220, velYaw));
    const endVelPitch = holdIdleMs > HOLD_SUPPRESS_INERTIA_MS ? 0 : Math.max(-160, Math.min(160, velPitch));

    clearDrag(e.pointerId);

    if (wasTrueClick) {
      callbacks.onSetInertia(0, 0);
      const rect = target.getBoundingClientRect();
      callbacks.onPrimaryClick(e.clientX - rect.left, e.clientY - rect.top);
    } else if (Math.hypot(endVelYaw, endVelPitch) > 8) {
      callbacks.onSetInertia(endVelYaw, endVelPitch);
    } else {
      callbacks.onSetInertia(0, 0);
    }
  };

  target.addEventListener('pointerup', finishPointer, { signal });
  target.addEventListener('pointercancel', finishPointer, { signal });
  target.addEventListener(
    'lostpointercapture',
    (e) => {
      if (isDragging && e.pointerId === activePointerId) {
        clearDrag(e.pointerId);
        callbacks.onSetInertia(0, 0);
      }
    },
    { signal }
  );

  target.addEventListener(
    'pointerleave',
    () => {
      if (!isDragging) callbacks.onHoverMove(null, null);
    },
    { signal }
  );

  // Horizontal trackpad pan ONLY — NEVER hijack Ctrl/Meta+wheel browser pinch-zoom!
  target.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        return; // Preserve native browser zoom shortcut unconditionally!
      }
      const modeScale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const deltaX = e.deltaX * modeScale;
      const deltaY = e.deltaY * modeScale;
      if (Math.abs(deltaX) > Math.abs(deltaY) * 1.15 && Math.abs(deltaX) > 0.5) {
        e.preventDefault();
        callbacks.onCancelAnimation();
        callbacks.onSetInertia(0, 0);
        const cam = callbacks.getCamera();
        const dYawDeg = Math.atan(deltaX / Math.max(40, cam.focalPx)) * RAD2DEG * 0.7;
        callbacks.onPanDelta(dYawDeg, 0);
        callbacks.onInteractionActivity();
      }
    },
    { passive: false, signal }
  );

  // Cancel any stuck drag on window blur or orientation change
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'blur',
      () => {
        if (isDragging) {
          clearDrag();
          callbacks.onSetInertia(0, 0);
        }
      },
      { signal }
    );
    window.addEventListener(
      'orientationchange',
      () => {
        clearDrag();
        callbacks.onSetInertia(0, 0);
        syncTouchPolicy();
      },
      { signal }
    );
  }

  // Focused-scene keyboard navigation (never steals keys from text inputs/dialogs)
  target.addEventListener(
    'keydown',
    (e) => {
      const activeTag = (e.target as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      if ((e.target as HTMLElement | null)?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const step = e.shiftKey ? 15 : 5;
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          callbacks.onCancelAnimation();
          callbacks.onSetInertia(0, 0);
          callbacks.onPanDelta(-step, 0);
          break;
        case 'ArrowRight':
          e.preventDefault();
          callbacks.onCancelAnimation();
          callbacks.onSetInertia(0, 0);
          callbacks.onPanDelta(step, 0);
          break;
        case 'ArrowUp':
          e.preventDefault();
          callbacks.onCancelAnimation();
          callbacks.onSetInertia(0, 0);
          callbacks.onPanDelta(0, step);
          break;
        case 'ArrowDown':
          e.preventDefault();
          callbacks.onCancelAnimation();
          callbacks.onSetInertia(0, 0);
          callbacks.onPanDelta(0, -step);
          break;
        case '+':
        case '=':
          e.preventDefault();
          callbacks.onZoomStep(1.16);
          break;
        case '-':
        case '_':
          e.preventDefault();
          callbacks.onZoomStep(1 / 1.16);
          break;
        case '0':
          e.preventDefault();
          callbacks.onResetZoom();
          break;
        case 'Home':
          e.preventDefault();
          callbacks.onResetHome();
          break;
        case 'h':
        case 'H':
          e.preventDefault();
          callbacks.onLevelHorizon();
          break;
        case 'u':
        case 'U':
          e.preventDefault();
          callbacks.onLookUpStep();
          break;
        default:
          return;
      }
      callbacks.onInteractionActivity();
    },
    { signal }
  );

  return {
    syncTouchPolicy,
    destroy: () => clearDrag(),
  };
}

/** Pure helper computing wrapped yaw target delta using shortest-arc travel across north. */
export function shortestYawDeltaDeg(fromDeg: number, toDeg: number): number {
  const diff = ((((wrap360(toDeg) - wrap360(fromDeg)) % 360) + 540) % 360) - 180;
  return diff === -180 ? 180 : diff;
}
