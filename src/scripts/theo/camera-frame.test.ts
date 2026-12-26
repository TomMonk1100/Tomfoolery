import { describe, expect, it } from 'vitest';
// @ts-expect-error three has no bundled declaration file in this repo
import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, lerp } from './util.js';
import {
  CAMERA_PRESETS,
  computeSafeRegion,
  createCameraState,
  orbitCamera,
  panFreeCamera,
  projectPoint,
  resetFollowOrbit,
  stepCameraFraming,
  syncFreeFromCurrent,
  zoomCamera,
} from './camera-frame.js';

interface ViewportSpec {
  name: string;
  width: number;
  height: number;
  aspect: number;
  fovDeg: number;
  top: number;
  dock: number;
}

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

function makeViewport(name: string, width: number, height: number, top: number, dock: number): ViewportSpec {
  const aspect = width / height;
  const fovDeg =
    aspect > 1.45
      ? 30
      : aspect > 1
        ? lerp(35, 30, (aspect - 1) / 0.45)
        : lerp(41, 35, clamp((aspect - 0.45) / 0.55));
  return { name, width, height, aspect, fovDeg, top, dock };
}

const VIEWPORTS = {
  narrowPhone: makeViewport('320x568', 320, 568, 66, 568 - 82),
  phone: makeViewport('390x844', 390, 844, 66, 844 - 84),
  shortLandscape: makeViewport('844x390', 844, 390, 66, 390 - 82),
  desktop: makeViewport('1280x720', 1280, 720, 66, 720 - 90),
} as const;

function makeSafe(vp: ViewportSpec, sayHeight = 0) {
  return computeSafeRegion({
    width: vp.width,
    height: vp.height,
    topRect: { left: 0, top: 0, right: vp.width, bottom: vp.top, width: vp.width, height: vp.top },
    dockRect: { left: 0, top: vp.dock, right: vp.width, bottom: vp.height, width: vp.width, height: vp.height - vp.dock },
    sayRect:
      sayHeight > 0
        ? { left: 24, top: vp.top + 6, right: vp.width - 24, bottom: vp.top + 6 + sayHeight, width: vp.width - 48, height: sayHeight }
        : null,
  });
}

function projectWithCamera(point: any, eye: any, look: any, vp: ViewportSpec) {
  const cam = new PerspectiveCamera(vp.fovDeg, vp.aspect, 0.1, 45);
  cam.position.copy(eye);
  cam.lookAt(look);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  const ndc = point.clone().project(cam);
  return {
    x: (ndc.x * 0.5 + 0.5) * vp.width,
    y: (0.5 - ndc.y * 0.5) * vp.height,
    ndcX: ndc.x,
    ndcY: ndc.y,
    ndcZ: ndc.z,
  };
}

function makeInput(
  vp: ViewportSpec,
  safe: any,
  overrides: {
    cat?: Record<string, any>;
    action?: Record<string, any>;
    interaction?: Record<string, any>;
  } = {},
) {
  const pos = overrides.cat?.pos ?? V(0, 0, 1.2);
  const head = overrides.cat?.head ?? V(pos.x, pos.y + 0.78, pos.z + 0.15);
  return {
    viewport: { width: vp.width, height: vp.height, aspect: vp.aspect, fovDeg: vp.fovDeg },
    safe,
    cat: {
      pos,
      head,
      chest: V(pos.x, pos.y + 0.48, pos.z + 0.08),
      feet: V(pos.x, pos.y + 0.06, pos.z),
      paw: null,
      vel: { x: 0, z: 0 },
      speed: 0,
      pose: 'sit',
      asleep: false,
      inAir: false,
      ...overrides.cat,
    },
    action: {
      kind: null,
      close: false,
      engaged: 0,
      focus: 0,
      purr: 0,
      stringOn: false,
      pairPos: null,
      jumpDest: null,
      visitorPos: null,
      ...overrides.action,
    },
    interaction: {
      dragging: false,
      preset: 'default',
      reducedMotion: false,
      drift: { x: 0, y: 0 },
      ...overrides.interaction,
    },
  };
}

function runSteps(state: any, input: any, steps: number, dt = 1 / 60, snapFirst = false) {
  let res: any;
  for (let i = 0; i < steps; i++) {
    res = stepCameraFraming(state, input, dt, snapFirst && i === 0);
  }
  return res;
}

describe('Theo Room camera framing', () => {
  it('computes safe regions with valid bounds, NDC ordering, extreme-rect clamping, and sayHeight', () => {
    for (const vp of Object.values(VIEWPORTS)) {
      const safe = makeSafe(vp, 54);
      expect(safe.top).toBeGreaterThanOrEqual(vp.top);
      expect(safe.bottom).toBeLessThanOrEqual(vp.dock);
      expect(safe.top).toBeLessThan(safe.bottom);
      expect(safe.left).toBeLessThan(safe.right);
      expect(safe.ndcTop).toBeGreaterThan(safe.ndcBottom);
      expect(safe.ndcLeft).toBeLessThan(safe.ndcRight);
      expect(safe.ndcLeft).toBeGreaterThanOrEqual(-1);
      expect(safe.ndcRight).toBeLessThanOrEqual(1);
      expect(safe.ndcBottom).toBeGreaterThanOrEqual(-1);
      expect(safe.ndcTop).toBeLessThanOrEqual(1);
      expect(safe.sayHeight).toBeGreaterThanOrEqual(54);
    }

    const extremeOverlap = computeSafeRegion({
      width: 390,
      height: 844,
      topRect: { left: 0, top: 0, right: 390, bottom: 600, width: 390, height: 600 },
      dockRect: { left: 0, top: 150, right: 390, bottom: 844, width: 390, height: 694 },
      sayRect: { left: 0, top: 610, right: 390, bottom: 900, width: 390, height: 290 },
    });
    for (const k of ['left', 'right', 'top', 'bottom', 'ndcLeft', 'ndcRight', 'ndcTop', 'ndcBottom', 'sayHeight'] as const) {
      expect(Number.isFinite(extremeOverlap[k])).toBe(true);
    }
    expect(extremeOverlap.top).toBeGreaterThanOrEqual(0);
    expect(extremeOverlap.bottom).toBeLessThanOrEqual(844);
    expect(extremeOverlap.top).toBeLessThan(extremeOverlap.bottom);
    expect(extremeOverlap.left).toBeLessThan(extremeOverlap.right);
    expect(extremeOverlap.ndcTop).toBeGreaterThan(extremeOverlap.ndcBottom);
    expect(extremeOverlap.ndcLeft).toBeLessThan(extremeOverlap.ndcRight);

    const extremeOutOfBounds = computeSafeRegion({
      width: 320,
      height: 568,
      topRect: { left: -40, top: -80, right: 400, bottom: -10, width: 440, height: 70 },
      dockRect: { left: 0, top: 900, right: 320, bottom: 990, width: 320, height: 90 },
      sayRect: null,
    });
    expect(extremeOutOfBounds.top).toBeGreaterThanOrEqual(0);
    expect(extremeOutOfBounds.bottom).toBeLessThanOrEqual(568);
    expect(extremeOutOfBounds.top).toBeLessThan(extremeOutOfBounds.bottom);
    expect(extremeOutOfBounds.ndcTop).toBeGreaterThan(extremeOutOfBounds.ndcBottom);
    expect(extremeOutOfBounds.ndcLeft).toBeLessThan(extremeOutOfBounds.ndcRight);
  });

  it('projects 3D points into viewport coordinates consistent with PerspectiveCamera', () => {
    const vp = VIEWPORTS.phone;
    const state = createCameraState();
    const safe = makeSafe(vp);
    runSteps(state, makeInput(vp, safe), 10, 1 / 60, true);
    const target = V(-1.2, 1.1, 0.25);
    const expected = projectWithCamera(target, state.eye, state.look, vp);
    const actual = projectPoint(target, state.eye, state.look, vp.fovDeg, vp.aspect, vp.width, vp.height);
    expect(actual.x).toBeCloseTo(expected.x, 1);
    expect(actual.y).toBeCloseTo(expected.y, 1);
    expect(actual.ndcX).toBeCloseTo(expected.ndcX, 3);
    expect(actual.ndcY).toBeCloseTo(expected.ndcY, 3);
    expect(actual.inFront).toBe(true);
  });

  it('fits Theo head, paw, and mug pairPos inside safe bounds on portrait phones without leaving the room wall', () => {
    for (const vp of [VIEWPORTS.narrowPhone, VIEWPORTS.phone]) {
      const state = createCameraState();
      const safe = makeSafe(vp);
      const pos = V(-3.0, 0.98, -0.24);
      const head = V(-2.8, 1.85, -0.1);
      const paw = V(-2.65, 1.15, 0.2);
      const pairPos = V(-2.62, 1.1, 0.34);

      const input = makeInput(vp, safe, {
        cat: { pos, head, chest: V(-2.88, 1.42, -0.16), feet: V(-3.0, 1.04, -0.24), paw },
        action: { kind: 'mug', engaged: 1, pairPos },
      });
      runSteps(state, input, 240, 1 / 60, false);

      expect(state.eye.z).toBeLessThanOrEqual(9.95);
      for (const [label, pt] of [
        ['head', head],
        ['paw', paw],
        ['pairPos', pairPos],
      ] as const) {
        const p = projectWithCamera(pt, state.eye, state.look, vp);
        expect(p.x, `${vp.name} ${label}.x`).toBeGreaterThanOrEqual(safe.left);
        expect(p.x, `${vp.name} ${label}.x`).toBeLessThanOrEqual(safe.right);
        expect(p.y, `${vp.name} ${label}.y`).toBeGreaterThanOrEqual(safe.top);
        expect(p.y, `${vp.name} ${label}.y`).toBeLessThanOrEqual(safe.bottom);
      }
    }
  });

  it('keeps Theo head inside the viewport and clear of #dock while walking from closeup to the rug edge', () => {
    const waypoints = [V(0.3, 0, 5.8), V(0, 0, 1.5), V(-1.85, 0, 0.25)];
    for (const vp of [VIEWPORTS.desktop, VIEWPORTS.phone]) {
      const state = createCameraState();
      const safe = makeSafe(vp);

      // Start at closeup position before walking back across the room
      const initPos = waypoints[0].clone();
      const initHead = V(initPos.x, 0.78, initPos.z + 0.16);
      runSteps(
        state,
        makeInput(vp, safe, {
          cat: { pos: initPos, head: initHead, pose: 'walk', speed: 0 },
          action: { close: false },
        }),
        60,
        1 / 60,
        true,
      );

      for (let w = 0; w < waypoints.length - 1; w++) {
        const from = waypoints[w];
        const to = waypoints[w + 1];
        const dist = from.distanceTo(to);
        const legSteps = 90;
        const speed = dist / (legSteps * (1 / 60));
        const vel = { x: (to.x - from.x) / (legSteps * (1 / 60)), z: (to.z - from.z) / (legSteps * (1 / 60)) };

        for (let s = 1; s <= legSteps; s++) {
          const t = s / legSteps;
          const pos = from.clone().lerp(to, t);
          const head = V(pos.x, 0.78, pos.z + 0.16);
          stepCameraFraming(
            state,
            makeInput(vp, safe, {
              cat: { pos, head, chest: V(pos.x, 0.48, pos.z + 0.08), feet: V(pos.x, 0.06, pos.z), vel, speed, pose: 'walk' },
              action: { close: false },
            }),
            1 / 60,
            false,
          );
          const p = projectWithCamera(head, state.eye, state.look, vp);
          expect(p.x, `${vp.name} leg ${w} step ${s} x`).toBeGreaterThanOrEqual(0);
          expect(p.x, `${vp.name} leg ${w} step ${s} x`).toBeLessThanOrEqual(vp.width);
          expect(p.y, `${vp.name} leg ${w} step ${s} y`).toBeGreaterThanOrEqual(0);
          expect(p.y, `${vp.name} leg ${w} step ${s} y`).toBeLessThanOrEqual(vp.dock);
        }
      }

      // Settle at final destination (-1.85, 0, 0.25)
      const endPos = waypoints[2];
      const endHead = V(endPos.x, 0.78, endPos.z + 0.16);
      runSteps(
        state,
        makeInput(vp, safe, {
          cat: { pos: endPos, head: endHead, pose: 'sit', speed: 0 },
          action: { close: false },
        }),
        90,
        1 / 60,
        false,
      );
      const endProj = projectWithCamera(endHead, state.eye, state.look, vp);
      expect(endProj.y).toBeLessThanOrEqual(vp.dock);
      expect(endProj.y).toBeGreaterThanOrEqual(safe.top);
    }
  });

  it('maintains central deadzone and stillness during subtle breathing at rest', () => {
    const vp = VIEWPORTS.desktop;
    const safe = makeSafe(vp);
    const state = createCameraState();
    const pos = V(0, 0, 1.2);

    const restInput = makeInput(vp, safe, {
      cat: { pos, head: V(0, 0.78, 1.35), speed: 0, vel: { x: 0, z: 0 }, pose: 'sit' },
      action: { kind: null, close: false, engaged: 0, focus: 0, purr: 0, stringOn: false, pairPos: null, jumpDest: null, visitorPos: null },
    });
    runSteps(state, restInput, 360, 1 / 60, false);

    const settledEye = state.eye.clone();
    const settledLook = state.look.clone();
    let totalEyeMove = 0;
    let totalLookMove = 0;
    let lastEye = state.eye.clone();
    let lastLook = state.look.clone();
    let lastRes: any;

    for (let i = 0; i < 60; i++) {
      const breath = Math.sin((i / 60) * Math.PI * 4) * 0.015;
      lastRes = stepCameraFraming(
        state,
        makeInput(vp, safe, {
          cat: { pos, head: V(0, 0.78 + breath, 1.35), speed: 0, vel: { x: 0, z: 0 }, pose: 'sit' },
        }),
        1 / 60,
        false,
      );
      totalEyeMove += state.eye.distanceTo(lastEye);
      totalLookMove += state.look.distanceTo(lastLook);
      lastEye = state.eye.clone();
      lastLook = state.look.clone();
    }

    expect(totalEyeMove).toBeLessThan(0.005);
    expect(totalLookMove).toBeLessThan(0.005);
    expect(state.eye.distanceTo(settledEye)).toBeLessThan(0.005);
    expect(state.look.distanceTo(settledLook)).toBeLessThan(0.005);
    expect(lastRes?.settled ?? state.settled).toBe(true);
  });

  it('applies 150ms look-ahead smoothly without whipping on sudden velocity reversal', () => {
    const vp = VIEWPORTS.phone;
    const safe = makeSafe(vp);
    const dt = 0.016;

    const stillState = createCameraState();
    const moveState = createCameraState();
    const startPos = V(1.0, 0, 1.0);
    runSteps(
      stillState,
      makeInput(vp, safe, { cat: { pos: startPos, head: V(1.0, 0.78, 1.15), vel: { x: 0, z: 0 }, speed: 0 } }),
      1,
      dt,
      true,
    );
    runSteps(
      moveState,
      makeInput(vp, safe, { cat: { pos: startPos, head: V(1.0, 0.78, 1.15), vel: { x: 0, z: 0 }, speed: 0 } }),
      1,
      dt,
      true,
    );

    let x = 1.0;
    for (let i = 0; i < 30; i++) {
      x += 3 * dt;
      const pos = V(x, 0, 1.0);
      const head = V(x, 0.78, 1.15);
      stepCameraFraming(
        stillState,
        makeInput(vp, safe, {
          cat: { pos, head, vel: { x: 0, z: 0 }, speed: 0, pose: 'walk' },
        }),
        dt,
        false,
      );
      stepCameraFraming(
        moveState,
        makeInput(vp, safe, {
          cat: { pos, head, vel: { x: 3, z: 0 }, speed: 3, pose: 'run' },
        }),
        dt,
        false,
      );
    }

    const beforeEyeX = moveState.eye.x;
    const beforeLookX = moveState.look.x;
    expect(moveState.leadX).toBeGreaterThan(0.25);
    expect(moveState.leadX).toBeLessThanOrEqual(0.45);
    expect(beforeLookX).toBeGreaterThan(stillState.look.x);

    // Sudden velocity reversal from +3 to -3 in a single 16ms frame
    x -= 3 * dt;
    stepCameraFraming(
      moveState,
      makeInput(vp, safe, {
        cat: { pos: V(x, 0, 1.0), head: V(x, 0.78, 1.15), vel: { x: -3, z: 0 }, speed: 3, pose: 'run' },
      }),
      dt,
      false,
    );

    expect(Math.abs(moveState.eye.x - beforeEyeX)).toBeLessThan(0.25);
    expect(Math.abs(moveState.look.x - beforeLookX)).toBeLessThan(0.25);
  });

  it('preserves eye and look completely while dragging even if Theo jumps far left', () => {
    const vp = VIEWPORTS.desktop;
    const safe = makeSafe(vp);
    const state = createCameraState();
    runSteps(state, makeInput(vp, safe), 120, 1 / 60, true);

    const frozenEye = state.eye.clone();
    const frozenLook = state.look.clone();

    runSteps(
      state,
      makeInput(vp, safe, {
        cat: { pos: V(-3.5, 0.98, -0.24), head: V(-3.5, 1.85, -0.1), speed: 4, vel: { x: -4, z: 0 } },
        interaction: { dragging: true },
      }),
      30,
      1 / 60,
      false,
    );

    expect(state.eye.x).toBe(frozenEye.x);
    expect(state.eye.y).toBe(frozenEye.y);
    expect(state.eye.z).toBe(frozenEye.z);
    expect(state.look.x).toBe(frozenLook.x);
    expect(state.look.y).toBe(frozenLook.y);
    expect(state.look.z).toBe(frozenLook.z);
  });

  it('pulls look toward jumpDest before Theo moves and blends framing toward outside visitorPos', () => {
    const vp = VIEWPORTS.desktop;
    const safe = makeSafe(vp);

    // Jump destination pull before Theo moves
    const jumpState = createCameraState();
    const jumpBasePos = V(-1.85, 0, 0.25);
    const jumpBaseInput = makeInput(vp, safe, {
      cat: { pos: jumpBasePos, head: V(-1.85, 0.78, 0.4) },
    });
    runSteps(jumpState, jumpBaseInput, 180, 1 / 60, true);
    const baseLook = jumpState.look.clone();

    const perch = V(-3.0, 0.98, -0.24);
    runSteps(
      jumpState,
      makeInput(vp, safe, {
        cat: { pos: jumpBasePos, head: V(-1.85, 0.78, 0.4) },
        action: { jumpDest: perch },
      }),
      40,
      1 / 60,
      false,
    );
    expect(jumpState.look.distanceTo(perch)).toBeLessThan(baseLook.distanceTo(perch));

    // Outside window visitor blend
    const visState = createCameraState();
    const visBaseInput = makeInput(vp, safe, {
      cat: { pos: V(0, 0, 0.8), head: V(0, 0.78, 0.95) },
    });
    runSteps(visState, visBaseInput, 180, 1 / 60, true);
    const preVisitorLook = visState.look.clone();

    const visitorPos = V(-0.35, 1.4, -3.4);
    runSteps(
      visState,
      makeInput(vp, safe, {
        cat: { pos: V(0, 0, 0.8), head: V(0, 0.78, 0.95) },
        action: { kind: 'window', visitorPos },
      }),
      60,
      1 / 60,
      false,
    );
    expect(visState.look.distanceTo(visitorPos)).toBeLessThan(preVisitorLook.distanceTo(visitorPos));
  });

  it('supports distinct stable camera presets and ignores drift when reducedMotion is true', () => {
    expect(CAMERA_PRESETS).toEqual(expect.arrayContaining(['default', 'room', 'floor', 'chair']));

    const vp = VIEWPORTS.shortLandscape;
    const safe = makeSafe(vp);

    const settlePreset = (preset: string, drift = { x: 0, y: 0 }, reducedMotion = false) => {
      const state = createCameraState();
      runSteps(
        state,
        makeInput(vp, safe, {
          interaction: { preset, drift, reducedMotion },
        }),
        240,
        1 / 60,
        false,
      );
      return state;
    };

    const roomState = settlePreset('room');
    const floorState = settlePreset('floor');
    const chairState = settlePreset('chair');

    // Distinct stable frames
    expect(roomState.eye.distanceTo(floorState.eye) + roomState.look.distanceTo(floorState.look)).toBeGreaterThan(0.5);
    expect(roomState.eye.distanceTo(chairState.eye) + roomState.look.distanceTo(chairState.look)).toBeGreaterThan(0.5);
    expect(floorState.eye.distanceTo(chairState.eye) + floorState.look.distanceTo(chairState.look)).toBeGreaterThan(0.5);

    // Floor stays above rug
    expect(floorState.eye.y).toBeGreaterThan(0.25);
    expect(floorState.look.y).toBeGreaterThan(0);

    // Chair looks right toward [2.62, 0.88, -1.02]
    const chairTarget = V(2.62, 0.88, -1.02);
    expect(chairState.look.x).toBeGreaterThan(1.0);
    expect(chairState.look.distanceTo(chairTarget)).toBeLessThan(roomState.look.distanceTo(chairTarget));

    // Reduced motion ignores drift: { x: 1, y: 1 }
    const rmNoDrift = settlePreset('room', { x: 0, y: 0 }, true);
    const rmWithDrift = settlePreset('room', { x: 1, y: 1 }, true);
    expect(rmWithDrift.eye.distanceTo(rmNoDrift.eye)).toBeLessThan(1e-6);
    expect(rmWithDrift.look.distanceTo(rmNoDrift.look)).toBeLessThan(1e-6);
  });

  it('tracks Theo tightly in follow (cat-locked) mode and allows bounded orbit and zoom', () => {
    expect(CAMERA_PRESETS).toEqual(expect.arrayContaining(['follow', 'free']));
    const vp = VIEWPORTS.desktop;
    const safe = makeSafe(vp);
    const state = createCameraState();

    // Move Theo to the armchair perch and verify camera locks tightly onto him.
    const chairCat = { pos: V(2.62, 0.88, -1.02), head: V(2.62, 1.65, -0.88), chest: V(2.62, 1.38, -0.95) };
    runSteps(state, makeInput(vp, safe, { cat: chairCat, interaction: { preset: 'follow' } }), 180, 1 / 60, false);
    const projected = projectWithCamera(chairCat.head, state.eye, state.look, vp);
    expect(Math.abs(projected.ndcX)).toBeLessThan(0.15);
    expect(Math.abs(projected.ndcY)).toBeLessThan(0.2);

    // Orbit and zoom while staying inside the room walls.
    orbitCamera(state, 'follow', 5, -5);
    zoomCamera(state, 'follow', 0.1);
    runSteps(state, makeInput(vp, safe, { cat: chairCat, interaction: { preset: 'follow' } }), 120, 1 / 60, false);
    expect(state.eye.x).toBeGreaterThanOrEqual(-3.36);
    expect(state.eye.x).toBeLessThanOrEqual(3.56);
    expect(state.eye.y).toBeGreaterThanOrEqual(0.34);
    expect(state.eye.y).toBeLessThanOrEqual(3.76);
    expect(state.eye.z).toBeGreaterThanOrEqual(-1.51);

    resetFollowOrbit(state);
    expect(state.follow.yaw).toBe(0);
  });

  it('enters free look without jumping, pans/orbits smoothly, and dollies close to the back shelf within room bounds', () => {
    const vp = VIEWPORTS.desktop;
    const safe = makeSafe(vp);
    const state = createCameraState();
    const startEye = state.eye.clone();
    const startLook = state.look.clone();

    syncFreeFromCurrent(state);
    stepCameraFraming(state, makeInput(vp, safe, { interaction: { preset: 'free' } }), 1 / 60, true);
    expect(state.eye.distanceTo(startEye)).toBeLessThan(0.05);
    expect(state.look.distanceTo(startLook)).toBeLessThan(0.05);

    // Pan up-right toward the back shelf and zoom in deeply.
    panFreeCamera(state, -0.35, 0.35, vp);
    for (let i = 0; i < 18; i++) zoomCamera(state, 'free', 0.85);
    orbitCamera(state, 'free', 0.25, -0.1);
    runSteps(state, makeInput(vp, safe, { interaction: { preset: 'free' } }), 120, 1 / 60, false);

    // Camera moved right and up and dollied deep into the room while respecting wall bounds.
    expect(state.look.x).toBeGreaterThan(1.0);
    expect(state.look.y).toBeGreaterThan(2.0);
    expect(state.look.z).toBeLessThan(-0.5);
    expect(state.eye.z).toBeLessThan(2.5);
    expect(state.eye.z).toBeGreaterThanOrEqual(-1.51);
    expect(state.eye.x).toBeGreaterThanOrEqual(-3.36);
    expect(state.eye.x).toBeLessThanOrEqual(3.56);
  });
});
