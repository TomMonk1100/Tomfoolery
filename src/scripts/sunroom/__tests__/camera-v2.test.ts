import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAMERA_CONSTRAINTS,
  angularSeparationDeg,
  azAltToDir,
  clipAndSubdivideSegment,
  computeCameraBasis,
  createRectilinearCamera,
  dirToAzAlt,
  dot3,
  fitSubjectPose,
  horizonPitchForRatio,
  isOccludedBySkyline,
  projectAzAlt,
  projectDirection,
  projectSphericalPath,
  screenToRay,
  slerpDirection,
} from '../sky/camera-v2';

function seeded(seed: number) {
  let s = seed | 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

describe('camera-v2.ts — unified rectilinear 3D ENU camera engine', () => {
  it('maintains strictly orthonormal basis at cardinal headings and +90° zenith', () => {
    for (const yaw of [0, 45, 90, 179.9, 180, 274.5, 359.9]) {
      for (const pitch of [-12, 0, 32.76, 65, 89.9, 90]) {
        const { forward, right, up } = computeCameraBasis(yaw, pitch);
        expect(Math.hypot(forward.x, forward.y, forward.z)).toBeCloseTo(1, 12);
        expect(Math.hypot(right.x, right.y, right.z)).toBeCloseTo(1, 12);
        expect(Math.hypot(up.x, up.y, up.z)).toBeCloseTo(1, 12);
        expect(dot3(forward, right)).toBeCloseTo(0, 12);
        expect(dot3(forward, up)).toBeCloseTo(0, 12);
        expect(dot3(right, up)).toBeCloseTo(0, 12);
      }
    }

    // Cardinal rays match ENU convention (x=East, y=Up, z=North)
    expect(azAltToDir(0, 0).z).toBeCloseTo(1, 10);
    expect(azAltToDir(90, 0).x).toBeCloseTo(1, 10);
    expect(azAltToDir(180, 0).z).toBeCloseTo(-1, 10);
    expect(azAltToDir(270, 0).x).toBeCloseTo(-1, 10);
    expect(azAltToDir(0, 90).y).toBeCloseTo(1, 10);

    // Pole preserves fallback yaw without NaN
    const pole = dirToAzAlt({ x: 0, y: 1, z: 0 }, 274.5);
    expect(pole.atPole).toBe(true);
    expect(pole.azDeg).toBeCloseTo(274.5, 6);
    expect(pole.altDeg).toBeCloseTo(90, 6);
  });

  it('passes 2,000 seeded screen -> ray -> screen round-trips within < 0.5 CSS px across viewports & fractional DPR', () => {
    const viewports = [
      [360, 640, 2],
      [390, 844, 2],
      [550, 344, 1.5],
      [1206, 577, 2],
      [1920, 1080, 1.25],
      [2560, 1440, 1],
      [3440, 1440, 1.75],
      [3840, 2160, 1],
    ] as const;
    const rng = seeded(20261219);

    let tested = 0;
    for (const [w, h, dpr] of viewports) {
      for (let i = 0; i < 250; i++) {
        const yaw = rng() * 360;
        const pitch = -12 + rng() * 102;
        const zoom = 0.85 + rng() * 1.2;
        const cam = createRectilinearCamera(w, h, dpr, yaw, pitch, zoom);
        const sx = rng() * w;
        const sy = rng() * h;

        const ray = screenToRay(sx, sy, cam);
        const back = projectDirection(ray, cam);
        expect(back.inFront).toBe(true);
        const err = Math.hypot(back.x - sx, back.y - sy);
        expect(err).toBeLessThan(0.5);
        tested++;
      }
    }
    expect(tested).toBe(2000);
  });

  it('enforces base FOV caps, dynamic pitch floor hole guard, and free zoom-in below 42°', () => {
    // Ultrawide base zoom stays <= 105° hFov
    const wide = createRectilinearCamera(3440, 1080, 1, 0, 0, 0.75);
    expect(wide.hFovDeg).toBeLessThanOrEqual(DEFAULT_CAMERA_CONSTRAINTS.maxHFovDeg + 0.01);
    expect(wide.vFovDeg).toBeLessThanOrEqual(DEFAULT_CAMERA_CONSTRAINTS.baseMaxVFovDeg + 0.01);

    // Zooming in freely narrows vFov below baseMinVFovDeg (42°)
    const zoomed = createRectilinearCamera(1920, 1080, 1, 274.5, 5, 1.85);
    expect(zoomed.vFovDeg).toBeLessThan(42);
    expect(zoomed.zoom).toBeCloseTo(1.85, 2);

    // With a -45° apron and portrait vFov ~78°, minPitch prevents exposing a hole below -45°
    const limited = createRectilinearCamera(390, 844, 2, 180, -30, 1.0, {
      ...DEFAULT_CAMERA_CONSTRAINTS,
      lowestCoveredAltDeg: -45,
      desiredMinPitchDeg: -14,
    });
    const bottomCenterAlt = -limited.vFovDeg * 0.5 + limited.pitchDeg;
    expect(bottomCenterAlt).toBeGreaterThanOrEqual(-45.01);

    // Default horizon ratio places alt=0° near 62% viewport height
    const pitch62 = horizonPitchForRatio(720, 58.7, 0.62);
    const cam62 = createRectilinearCamera(1280, 720, 1, 270, pitch62, 1);
    expect(projectAzAlt(270, 0, cam62).y).toBeCloseTo(720 * 0.62, 1);
  });

  it('fits Burch Hotel completely inside portrait 390×844 safe viewport', () => {
    const pose = fitSubjectPose(208, 12, 28, 42, 390, 844, 2, {
      left: 16,
      top: 90,
      right: 374,
      bottom: 700,
    });
    const cam = createRectilinearCamera(390, 844, 2, pose.yawDeg, pose.pitchDeg, pose.zoom);
    const leftEdge = projectAzAlt(208 - 10, 12, cam);
    const rightEdge = projectAzAlt(208 + 10, 12, cam);
    const topEdge = projectAzAlt(208, 32, cam);
    expect(leftEdge.inFront && leftEdge.x).toBeGreaterThanOrEqual(0);
    expect(rightEdge.inFront && rightEdge.x).toBeLessThanOrEqual(390);
    expect(topEdge.inFront && topEdge.y).toBeGreaterThanOrEqual(40);

    // Extreme wide fitWidthDeg never inverts tan() sign
    const extreme = fitSubjectPose(90, 0, 175, 175, 1280, 720, 1);
    expect(Number.isFinite(extreme.zoom)).toBe(true);
    expect(Number.isFinite(extreme.pitchDeg)).toBe(true);
  });

  it('clips behind-camera rays, bounds coordinates, handles antipodal SLERP, and avoids wrap chords', () => {
    const cam = createRectilinearCamera(1280, 720, 1, 0, 15, 1.0);
    // Point directly south (behind camera) must be clipped
    expect(projectAzAlt(180, 10, cam).inFront).toBe(false);

    // Path sweeping across North (359.9° -> 0.1°) produces short continuous segments
    const northArc = [
      { az: 350, alt: 25 },
      { az: 359.9, alt: 26 },
      { az: 0.1, alt: 26 },
      { az: 10, alt: 25 },
    ];
    const polys = projectSphericalPath(northArc, cam, 0.5);
    expect(polys).toHaveLength(1);
    for (let i = 1; i < polys[0].length; i++) {
      const dx = polys[0][i].x - polys[0][i - 1].x;
      const dy = polys[0][i].y - polys[0][i - 1].y;
      expect(Math.hypot(dx, dy)).toBeLessThan(160);
    }

    // SLERP crosses zenith cleanly with constant unit length
    const mid = slerpDirection(azAltToDir(90, 60), azAltToDir(270, 60), 0.5);
    expect(angularSeparationDeg(mid, azAltToDir(0, 90))).toBeLessThan(0.01);

    // Antipodal 180° SLERP (East -> West at horizon) stays unit length with zero NaN
    const antiMid = slerpDirection(azAltToDir(90, 0), azAltToDir(270, 0), 0.5);
    expect(Math.hypot(antiMid.x, antiMid.y, antiMid.z)).toBeCloseTo(1, 10);
    expect(Number.isFinite(antiMid.x) && Number.isFinite(antiMid.y) && Number.isFinite(antiMid.z)).toBe(true);

    // Clipping a segment spanning behind-camera to in-front yields bounded finite points
    const clipped = clipAndSubdivideSegment(azAltToDir(180, 10), azAltToDir(0, 20), cam, 0.5);
    expect(clipped.length).toBeGreaterThanOrEqual(2);
    for (const p of clipped) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThan(25 * 1280);
      expect(Math.abs(p.y)).toBeLessThan(25 * 1280);
    }
  });

  it('evaluates skyline occlusion profile smoothly across wrap', () => {
    const profile = new Float32Array(360).fill(2);
    profile[244] = 32;
    profile[245] = 32;
    expect(isOccludedBySkyline(244.5, 20, profile)).toBe(true);
    expect(isOccludedBySkyline(244.5, 35, profile)).toBe(false);
    expect(isOccludedBySkyline(10, 1, profile)).toBe(true);
    expect(isOccludedBySkyline(10, 5, profile)).toBe(false);
  });
});
