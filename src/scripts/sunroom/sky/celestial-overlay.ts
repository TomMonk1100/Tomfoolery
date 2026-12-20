/**
 * Lazy on-demand 2D guide overlay for celestial arcs, constellation lines,
 * Polaris North Check, and crisp interactive sky labels (Phase 4 & 7).
 *
 * Key architecture choice (D3):
 * - Zero canvas backing-buffer allocation when guides are OFF (saving ~31.6 MiB at 4K!).
 * - Projects every arc/constellation using `clipAndSubdivideSegment()` from `camera-v2.ts`
 *   with `PATH_CLIP_Z = 0.05` so no wrap chord or near-plane singularity ever crosses screen.
 * - Uses `>= 12px` mono labels (strict DESIGN.md compliance).
 */

import {
  azAltToDir,
  clipAndSubdivideSegment,
  projectDirection,
  projectSphericalPath,
  type RectilinearCamera,
} from './camera-v2';
import type { ProjectedConstellation, ProjectedStar } from '../../sky/stars';
import type { ProjectedPlanet } from '../../sky/planets';
import type { SatelliteTrack } from '../../sky/satellites';

export interface GuideOverlayState {
  readonly enabled: boolean;
  readonly camera: RectilinearCamera;
  readonly sunAltDeg: number;
  readonly sunAzDeg: number;
  readonly moonAltDeg: number;
  readonly moonAzDeg: number;
  readonly moonLabel?: string;
  readonly stars: readonly ProjectedStar[];
  readonly constellations: readonly ProjectedConstellation[];
  readonly planets: readonly ProjectedPlanet[];
  readonly satellites: readonly SatelliteTrack[];
  readonly sunArc?: ReadonlyArray<{ az: number; alt: number }>;
  readonly moonArc?: ReadonlyArray<{ az: number; alt: number }>;
  readonly showPolarisCheck?: boolean;
}

export class CelestialGuideOverlay {
  private canvas: HTMLCanvasElement | null = null;
  private readonly host: HTMLElement;

  constructor(host: HTMLElement) {
    this.host = host;
  }

  /** Allocate lazily on demand; release backing store immediately when turned OFF. */
  render(state: GuideOverlayState): void {
    const anyNeeded = state.enabled || Boolean(state.showPolarisCheck);
    if (!anyNeeded) {
      this.releaseCanvas();
      return;
    }

    if (!this.canvas) {
      const el = document.createElement('canvas');
      el.className = 'sky-window__guide-canvas';
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
      this.host.appendChild(el);
      this.canvas = el;
    }

    const { camera } = state;
    if (this.canvas.width !== camera.backingWidth || this.canvas.height !== camera.backingHeight) {
      this.canvas.width = camera.backingWidth;
      this.canvas.height = camera.backingHeight;
    }

    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    const dpr = camera.backingWidth / Math.max(1, camera.width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, camera.width, camera.height);

    const drawSphericalPolyline = (
      pts: ReadonlyArray<{ az: number; alt: number }>,
      stroke: string,
      dash: number[],
      lineWidth = 1.25
    ) => {
      const polylines = projectSphericalPath(pts, camera, 0.5);
      if (polylines.length === 0) return;
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (const poly of polylines) {
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let k = 1; k < poly.length; k++) ctx.lineTo(poly[k].x, poly[k].y);
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawPill = (x: number, y: number, text: string, accent = 'rgba(249,239,220,0.92)') => {
      if (x < 24 || x > camera.width - 24 || y < 20 || y > camera.height - 24) return;
      ctx.save();
      ctx.font = '500 12px "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';
      const tw = ctx.measureText(text).width;
      const pw = tw + 16;
      const ph = 22;
      const px = x - pw * 0.5;
      const py = y - ph * 0.5;
      ctx.fillStyle = 'rgba(14, 19, 29, 0.78)';
      ctx.strokeStyle = 'rgba(249, 239, 220, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 0.5);
      ctx.restore();
    };

    // 1. Sun & Moon diurnal paths
    if (state.enabled && state.sunArc && state.sunArc.length > 1) {
      drawSphericalPolyline(state.sunArc, 'rgba(246, 200, 118, 0.62)', [5, 5], 1.4);
    }
    if (state.enabled && state.moonArc && state.moonArc.length > 1) {
      drawSphericalPolyline(state.moonArc, 'rgba(196, 214, 240, 0.48)', [3, 6], 1.15);
    }

    // 2. Constellations at night
    const isDark = state.sunAltDeg < -4;
    if (state.enabled && isDark) {
      for (const c of state.constellations) {
        const isBigDipper = c.id === 'ursa-major';
        if (state.showPolarisCheck && !isBigDipper) continue;
        ctx.save();
        ctx.strokeStyle = isBigDipper && state.showPolarisCheck
          ? 'rgba(246, 204, 126, 0.85)'
          : 'rgba(195, 212, 238, 0.36)';
        ctx.lineWidth = isBigDipper && state.showPolarisCheck ? 1.6 : 1.0;
        ctx.beginPath();
        for (const segDef of c.segments) {
          const a = azAltToDir(segDef.from.azimuth, segDef.from.altitude);
          const b = azAltToDir(segDef.to.azimuth, segDef.to.altitude);
          const seg = clipAndSubdivideSegment(a, b, camera);
          if (seg.length < 2) continue;
          ctx.moveTo(seg[0].x, seg[0].y);
          for (let k = 1; k < seg.length; k++) ctx.lineTo(seg[k].x, seg[k].y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Polaris North Check pointer line (Merak -> Dubhe -> Polaris)
    if (state.showPolarisCheck) {
      const merak = state.stars.find((s) => s.id === 53910);
      const dubhe = state.stars.find((s) => s.id === 54061);
      const polaris = state.stars.find((s) => s.id === 11767);
      if (merak && dubhe && polaris) {
        drawSphericalPolyline(
          [
            { az: merak.azimuth, alt: merak.altitude },
            { az: dubhe.azimuth, alt: dubhe.altitude },
            { az: polaris.azimuth, alt: polaris.altitude },
          ],
          'rgba(246, 204, 126, 0.88)',
          [6, 4],
          1.75
        );
      }
      if (polaris && polaris.altitude > 0) {
        const p = projectDirection(azAltToDir(polaris.azimuth, polaris.altitude), camera);
        if (p.inFront) {
          ctx.save();
          ctx.strokeStyle = 'rgba(246, 204, 126, 0.9)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          drawPill(p.x, p.y - 26, `Polaris · ${polaris.altitude.toFixed(1)}° N`, '#f6cc7e');
        }
      }
    }

    // 4. Sun, Moon, bright planets & ISS labels
    if (state.enabled) {
      if (state.sunAltDeg > -2) {
        const p = projectDirection(azAltToDir(state.sunAzDeg, state.sunAltDeg), camera);
        if (p.inFront) drawPill(p.x, p.y - 26, `Sun · ${Math.round(state.sunAltDeg)}°`, '#f6cc7e');
      }
      if (state.moonAltDeg > -1) {
        const p = projectDirection(azAltToDir(state.moonAzDeg, state.moonAltDeg), camera);
        if (p.inFront) drawPill(p.x, p.y - 26, state.moonLabel ?? `Moon · ${Math.round(state.moonAltDeg)}°`, '#dce7f7');
      }
      if (state.sunAltDeg < 0) {
        for (const pl of state.planets) {
          if (pl.altitude < 2) continue;
          const p = projectDirection(azAltToDir(pl.azimuth, pl.altitude), camera);
          if (p.inFront) drawPill(p.x, p.y - 18, `${pl.name} · ${Math.round(pl.altitude)}°`, '#f3dfb6');
        }
      }
      for (const sat of state.satellites) {
        if (sat.points.length > 1) {
          drawSphericalPolyline(
            sat.points.map((pt) => ({ az: pt.az, alt: pt.alt })),
            sat.category === 'iss' ? 'rgba(130, 234, 198, 0.78)' : 'rgba(205, 224, 246, 0.45)',
            [4, 4],
            sat.category === 'iss' ? 1.8 : 1.1
          );
        }
        if (sat.current.alt > 0) {
          const p = projectDirection(azAltToDir(sat.current.az, sat.current.alt), camera);
          if (p.inFront) {
            drawPill(
              p.x,
              p.y - 20,
              `${sat.label} · ${Math.round(sat.current.alt)}°`,
              sat.category === 'iss' ? '#86ebc6' : '#d5e4f5'
            );
          }
        }
      }
    }
  }

  releaseCanvas(): void {
    if (!this.canvas) return;
    this.canvas.width = 0;
    this.canvas.height = 0;
    this.canvas.remove();
    this.canvas = null;
  }

  dispose(): void {
    this.releaseCanvas();
  }
}
