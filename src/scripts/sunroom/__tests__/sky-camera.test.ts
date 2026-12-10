import { describe, it, expect } from 'vitest';
import {
  computeSkyCamera,
  projectAltY,
  projectSkyPoint,
  skylineClearancePx,
  buildHudOccupiedBoxes,
} from '../sky/camera';
import { PANO_DEFAULT_H, PANO_DEFAULT_W } from '../sky/types';

describe('Sky Camera & Projection Module', () => {
  const VIEWPORTS = [
    [360, 270],
    [375, 560],
    [390, 844],
    [844, 390],
    [768, 480],
    [580, 362],
    [1370, 560],
    [1370, 640],
    [1440, 760],
    [1920, 960],
    [2560, 1280],
    [3840, 1920],
    [2560, 820],
    [3400, 760],
  ] as const;

  const ZOOM_LEVELS = [0.85, 1.0, 1.35, 1.75];

  it('satisfies 1:1 Isotropic Aspect Ratio & Zero Bottom Gap across all viewports and zoom levels', () => {
    for (const [w, h] of VIEWPORTS) {
      for (const zoom of ZOOM_LEVELS) {
        const cam = computeSkyCamera(w, h, 1, zoom);

        const scaleX = cam.width / cam.fovDeg / (PANO_DEFAULT_W / 360);
        const scaleY = cam.stripDrawH / PANO_DEFAULT_H;

        expect(Math.abs(scaleX / scaleY - 1)).toBeLessThan(0.001);
        expect(cam.stripTopY + cam.stripDrawH).toBeGreaterThanOrEqual(cam.height - 0.5);
      }
    }
  });

  it('satisfies Burch Hotel Headroom and Landmarks/Pets In Frame at zoom === 1.0 on qualified viewports', () => {
    for (const [w, h] of VIEWPORTS) {
      const aspect = w / h;
      if (aspect <= 3.0) {
        const cam = computeSkyCamera(w, h, 1, 1.0);
        const burchHeadroom = cam.stripTopY + 0.048 * cam.stripDrawH;
        const minAllowed = Math.min(44, cam.height * 0.14) - 1.5;
        expect(burchHeadroom).toBeGreaterThanOrEqual(minAllowed);

        // Landmarks & pets (Scout 0.815, Theo 0.848, Armadillo/Opossum 0.895) stay inside frame
        expect(cam.stripTopY + 0.815 * cam.stripDrawH).toBeLessThanOrEqual(cam.height + 0.5);
        expect(cam.stripTopY + 0.848 * cam.stripDrawH).toBeLessThanOrEqual(cam.height + 0.5);
        expect(cam.stripTopY + 0.895 * cam.stripDrawH).toBeLessThanOrEqual(cam.height + 0.5);
      }
    }
  });

  it('exhibits Monotonic Optical Zoom at 1440x760', () => {
    const zooms = [1.0, 1.25, 1.5, 1.85];
    let prevDrawH = 0;
    let prevFov = 999;

    for (const z of zooms) {
      const cam = computeSkyCamera(1440, 760, 1, z);
      expect(cam.stripDrawH).toBeGreaterThan(prevDrawH);
      expect(cam.fovDeg).toBeLessThan(prevFov);

      const scaleX = cam.width / cam.fovDeg / (PANO_DEFAULT_W / 360);
      const scaleY = cam.stripDrawH / PANO_DEFAULT_H;
      expect(Math.abs(scaleX / scaleY - 1.0)).toBeLessThan(0.001);

      prevDrawH = cam.stripDrawH;
      prevFov = cam.fovDeg;
    }
  });

  it('correctly validates Projection & Safe Zones', () => {
    const cam = computeSkyCamera(1920, 1080, 2, 1.0);

    const altZeroY = projectAltY(0, cam);
    expect(altZeroY).toBeCloseTo(cam.horizonY, 2);

    const alt90Y = projectAltY(90, cam);
    expect(alt90Y).toBeCloseTo(cam.horizonY - cam.usableSky, 2);

    const proj = projectSkyPoint(180, 45, 180, cam);
    expect(proj.x).toBe(cam.width * 0.5);
    expect(proj.deltaAz).toBe(0);

    // skylineClearancePx scales strictly with stripDrawH (4K clearance > inline desktop clearance)
    const inlineCam = computeSkyCamera(1370, 560, 1, 1.0);
    const uhdCam = computeSkyCamera(3840, 1920, 1, 1.0);

    const inlineClearance = skylineClearancePx(250, inlineCam);
    const uhdClearance = skylineClearancePx(250, uhdCam);
    expect(uhdClearance).toBeGreaterThan(inlineClearance);

    // buildHudOccupiedBoxes returns non-empty left & right boxes within viewport bounds
    const boxesExp = buildHudOccupiedBoxes(cam, true);
    const boxesCollapsed = buildHudOccupiedBoxes(cam, false);

    expect(boxesExp.length).toBeGreaterThanOrEqual(2);
    expect(boxesCollapsed.length).toBeGreaterThanOrEqual(2);

    for (const box of [...boxesExp, ...boxesCollapsed]) {
      expect(box.x1).toBeGreaterThanOrEqual(0);
      expect(box.y1).toBeGreaterThanOrEqual(0);
      expect(box.x2).toBeLessThanOrEqual(cam.width);
      expect(box.y2).toBeLessThanOrEqual(cam.height);
      expect(box.x2).toBeGreaterThan(box.x1);
      expect(box.y2).toBeGreaterThan(box.y1);
    }
  });
});
