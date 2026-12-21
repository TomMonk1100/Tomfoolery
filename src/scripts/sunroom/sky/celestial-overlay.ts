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

export interface GuideFocusTarget {
  readonly label: string;
  readonly azDeg: number;
  readonly altDeg: number;
}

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
  readonly sunArcs?: ReadonlyArray<ReadonlyArray<{ az: number; alt: number }>>;
  readonly moonArcs?: ReadonlyArray<ReadonlyArray<{ az: number; alt: number }>>;
  readonly showPolarisCheck?: boolean;
  readonly focusTarget?: GuideFocusTarget | null;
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
      ctx.roundRect(px, py, pw, ph, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y + 0.5);
      ctx.restore();
    };

    // 1. Segmented Sun & Moon diurnal paths (never draws a bogus horizon chord across night!)
    if (state.enabled && state.sunArcs) {
      for (const arc of state.sunArcs) {
        if (arc.length > 1) drawSphericalPolyline(arc, 'rgba(246, 200, 118, 0.62)', [5, 5], 1.4);
      }
    }
    if (state.enabled && state.moonArcs) {
      for (const arc of state.moonArcs) {
        if (arc.length > 1) drawSphericalPolyline(arc, 'rgba(196, 214, 240, 0.48)', [3, 6], 1.15);
      }
    }

    // 2. Constellations at night (Big Dipper also draws when Polaris Check is enabled alone!)
    const isDark = state.sunAltDeg < -4;
    if ((state.enabled || state.showPolarisCheck) && isDark) {
      for (const c of state.constellations) {
        const isBigDipper = c.id === 'ursa-major';
        if (state.showPolarisCheck && !state.enabled && !isBigDipper) continue;
        ctx.save();
        ctx.strokeStyle = isBigDipper && state.showPolarisCheck
          ? 'rgba(246, 204, 126, 0.88)'
          : 'rgba(195, 212, 238, 0.36)';
        ctx.lineWidth = isBigDipper && state.showPolarisCheck ? 1.7 : 1.0;
        ctx.beginPath();
        for (const segDef of c.segments) {
          if (segDef.from.altitude <= 0 && segDef.to.altitude <= 0) continue;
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

    // 3. Polaris North Check pointer line (above-horizon Merak -> Dubhe -> Polaris)
    if (state.showPolarisCheck) {
      const merak = state.stars.find((s) => s.id === 53910);
      const dubhe = state.stars.find((s) => s.id === 54061);
      const polaris = state.stars.find((s) => s.id === 11767);
      const ptrPts: Array<{ az: number; alt: number }> = [];
      if (merak && merak.altitude > 0) ptrPts.push({ az: merak.azimuth, alt: merak.altitude });
      if (dubhe && dubhe.altitude > 0) ptrPts.push({ az: dubhe.azimuth, alt: dubhe.altitude });
      if (polaris && polaris.altitude > 0) ptrPts.push({ az: polaris.azimuth, alt: polaris.altitude });
      if (ptrPts.length >= 2) {
        drawSphericalPolyline(ptrPts, 'rgba(246, 204, 126, 0.88)', [6, 4], 1.75);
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

    // 4. Sun, Moon, bright planets & ISS discs + labels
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
          if (!p.inFront || p.x < 10 || p.x > camera.width - 10 || p.y < 10 || p.y > camera.height - 10) continue;
          // Draw magnitude-scaled planet disc + subtle halo so labels point to a real celestial body!
          const radius = Math.max(2.4, Math.min(5.2, 4.0 - pl.magnitude * 0.45));
          const glow = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, radius * 3.2);
          glow.addColorStop(0, pl.color);
          glow.addColorStop(0.4, `${pl.color}88`);
          glow.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.save();
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fffaf0';
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 0.65, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          drawPill(p.x, p.y - 20, `${pl.name} · ${Math.round(pl.altitude)}°`, '#f3dfb6');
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
            const isIss = sat.category === 'iss';
            const r = isIss ? 4.2 : 2.6;
            const halo = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, r * 3.0);
            halo.addColorStop(0, isIss ? 'rgba(140, 245, 206, 0.95)' : 'rgba(215, 232, 250, 0.8)');
            halo.addColorStop(1, 'rgba(140, 245, 206, 0)');
            ctx.save();
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 3.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            drawPill(
              p.x,
              p.y - 22,
              `${sat.label} · ${Math.round(sat.current.alt)}°`,
              isIss ? '#86ebc6' : '#d5e4f5'
            );
          }
        }
      }
    }

    // 5. Off-screen preview directional indicator (when a previewed planet/ISS lies outside the fixed window frustum)
    if (state.focusTarget && state.enabled) {
      const ft = state.focusTarget;
      const p = projectDirection(azAltToDir(ft.azDeg, ft.altDeg), camera);
      const onScreen = p.inFront && p.x >= 28 && p.x <= camera.width - 28 && p.y >= 24 && p.y <= camera.height - 28;
      if (!onScreen) {
        const diff = ((((ft.azDeg - camera.yawDeg) % 360) + 540) % 360) - 180;
        const goRight = diff >= 0;
        const edgeX = goRight ? camera.width - 108 : 108;
        const edgeY = Math.max(36, Math.min(camera.height - 56, p.inFront ? p.y : camera.height * 0.28));
        const arrow = goRight ? `${ft.label} (${Math.round(ft.altDeg)}°) →` : `← ${ft.label} (${Math.round(ft.altDeg)}°)`;
        drawPill(edgeX, edgeY, arrow, '#f6cc7e');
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
