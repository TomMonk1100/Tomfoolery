/**
 * Unified Breckenridge Sky Window Engine (v2) — Phases 4, 5, 6, 7 & 8.
 *
 * Orchestrates:
 * - Single-context WebGL2 HDR atmosphere, clouds, catalog stars, Milky Way, Moon, Sun & tiled 68 px/deg art
 * - Lazy progressive 6×4096×2048 tile streaming (<= 3 active GPU slots, overview always resident, MAX_TEXTURE_SIZE guard)
 * - Clean Bridge Study view with 450ms dissolve & safe yaw clamp [42°..138°]
 * - Fresh Canvas 2D fallback element on WebGL2 unavailable (NEVER glCanvas.getContext('2d')!)
 * - Living Breckenridge overlay (windmill, pumpjack, two-stage Burch B, lantern/moth, Scout/Theo, traffic, fireflies, wildlife, birds, meteor)
 * - Lazy on-demand Celestial Guide overlay (paths OFF by default, zero allocation when off!)
 * - Demand-driven SkyFrameScheduler (60/30 active, 12 calm settled, 0 paused/hidden/offscreen/reduced-motion)
 * - Unified pointer/touch/keyboard camera input (`camera-v2.ts` + `input.ts`)
 * - Optional Web Audio ambient soundscape (strictly OFF by default)
 * - Seeded QuietEventScheduler + Field Notes triggers + Remember this chair + Postcard PNG export
 * - Coalesced Open-Meteo weather client (`effectiveWeather` suppressed over Preview/Light Study!)
 * - Live CelesTrak/fallback satellite tracks with explicit epoch staleness (>48h) & daylight pass labels
 */

import {
  moonIllumination,
  moonPhaseName,
  moonPosition,
  sunPosition,
} from '../../sky/astro';
import {
  BRECKENRIDGE_LAT,
  BRECKENRIDGE_LON,
  BRECKENRIDGE_TOWN_OBSERVER,
  BRECKENRIDGE_TZ,
  HUBBARD_BRIDGE_OBSERVER,
  formatLocalTime,
  getZoneWallParts,
  resolveLocalWallTimeToUtcMs,
  wrap360,
} from '../../sky/observer';
import { projectPlanets, type PlanetId, type ProjectedPlanet } from '../../sky/planets';
import {
  FALLBACK_SATELLITES,
  findUpcomingVisiblePasses,
  getActiveSatelliteTracks,
  isEpochStale,
  loadSatelliteCatalog,
  type OrbitalElement,
  type SatelliteCatalogState,
  type VisiblePass,
} from '../../sky/satellites';
import { SceneClock, type QualityTier as ClockQualityTier } from '../../sky/scene-clock';
import { projectStarCatalog, type ProjectedConstellation, type ProjectedStar } from '../../sky/stars';
import {
  BreckenridgeWeatherClient,
  formatObservationAge,
  formatWmoLabel,
  type BreckenridgeWeatherSnapshot,
} from '../../sky/weather-client';
import { SkyAmbientAudio } from './audio';
import {
  azAltToDir,
  createRectilinearCamera,
  horizonPitchForRatio,
  projectDirection,
  screenToAzAlt,
  slerpDirection,
  dirToAzAlt,
  type RectilinearCamera,
} from './camera-v2';
import { CelestialGuideOverlay } from './celestial-overlay';
import { FIELD_NOTES, QuietEventScheduler, type FieldNoteEntry } from './events';
import { createSkyInputController, type InteractionSurfaceMode } from './input';
import {
  CAMERA_PRESETS,
  compassLabelFromYaw,
  resolveSceneCaption,
  type SceneViewId,
} from './landmarks';
import {
  LivingBreckenridgeLayer,
  type BridgeSplineSpec,
  type LivingMeteor,
  type TownAnchorSet,
} from './living-v2';
import {
  createSkyWorldRenderer,
  type PanoramaAtlasSpec,
  type SkyWorldRenderer,
  type TileAtlasSlot,
} from './renderer-v2';
import { SkyFrameScheduler, type QualityTier, type ResolvedQuality } from './scheduler';
import { computeSkyLighting, gmstRadians, resolveSkyWeather, type SkyWeatherState } from './types';

export interface SavedChairView {
  viewId: SceneViewId;
  yawDeg: number;
  pitchDeg: number;
  zoom: number;
}

export interface TonightEventRow {
  kind: 'iss' | 'planet' | 'twilight' | 'moon';
  title: string;
  subtitle: string;
  badge: string;
  utcMs?: number;
  azDeg?: number;
  altDeg?: number;
  planetId?: PlanetId;
  pass?: VisiblePass;
}

export interface SkyEngineUiSnapshot {
  viewId: SceneViewId;
  yawDeg: number;
  pitchDeg: number;
  zoom: number;
  compassLabel: string;
  sceneCaption: string;
  timeMode: 'live' | 'preview' | 'light-study' | 'paused';
  localTimeText: string;
  tzAbbr: string;
  phaseLabel: string;
  sunAltDeg: number;
  sunAzDeg: number;
  moonPhaseText: string;
  moonFrac: number;
  moonAltDeg: number;
  weatherSummary: string;
  weatherAgeText: string;
  weatherIsOffline: boolean;
  weatherSnapshot: BreckenridgeWeatherSnapshot | null;
  weatherEffectiveIsLive: boolean;
  nextEventText: string;
  issSource: SatelliteCatalogState['source'];
  issStale: boolean;
  issPasses: readonly VisiblePass[];
  tonightPlanets: ReadonlyArray<{ planet: ProjectedPlanet; utcMs: number; localLabel: string }>;
  hoveredText: string | null;
  activeEventNote: FieldNoteEntry | null;
  pathsEnabled: boolean;
  polarisCheck: boolean;
  audioEnabled: boolean;
  paused: boolean;
  qualityTier: QualityTier;
  resolvedQuality: ResolvedQuality;
  hasSavedChair: boolean;
  timelapseActive: boolean;
  usingFallback2d: boolean;
  contextLost: boolean;
  activeTileCount: number;
  lastDrawMs: number;
  framesRendered: number;
  rendererName: 'webgl2' | 'canvas2d-fallback';
}

export interface SkyEngineOptions {
  host: HTMLElement;
  glCanvas: HTMLCanvasElement;
  livingCanvas: HTMLCanvasElement;
  posterImg?: HTMLImageElement | null;
  surfaceMode: InteractionSurfaceMode;
  initialView?: SceneViewId;
  onUiUpdate: (snap: SkyEngineUiSnapshot) => void;
  onDiscoveryNote?: (note: FieldNoteEntry) => void;
}

interface TownManifestJson {
  version: string;
  viewId: SceneViewId;
  azMinDeg: number;
  azSpanDeg: number;
  wraps360: boolean;
  topAltDeg: number;
  bottomAltDeg: number;
  widthPx: number;
  heightPx: number;
  albedo: string;
  overview?: string;
  mask: string;
  poster: string;
  tiles?: Array<{
    id: string;
    azMinDeg: number;
    azSpanDeg: number;
    gutterDeg: number;
    albedo: string;
    mask: string;
    albedoBytes: number;
  }>;
  anchors?: TownAnchorSet;
  bridgeSpline?: BridgeSplineSpec;
}

const SAVED_CHAIR_KEY = 'tomfoolery:sky-chair-v2';
const BRIDGE_YAW_MIN = 42;
const BRIDGE_YAW_MAX = 138;
const DEFAULT_TOWN_ANCHORS: TownAnchorSet = {
  northWindmill: { azDeg: 354.5, hubAltDeg: 10.21, radiusDeg: 3.1 },
  northPumpjack: { azDeg: 12.2, pivotAltDeg: 0.7, spanDeg: 5.0 },
  burchSign: { azDeg: 208.0, altDeg: 19.99, heightDeg: 3.7 },
};
const DEFAULT_BRIDGE_SPLINE: BridgeSplineSpec = {
  startAzDeg: 18,
  startAltDeg: -4.6,
  endAzDeg: 162,
  endAltDeg: -1.8,
};

function readSavedChair(): SavedChairView | null {
  try {
    const raw = localStorage.getItem(SAVED_CHAIR_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<SavedChairView>;
    if ((p.viewId !== 'town' && p.viewId !== 'bridge-study') || typeof p.yawDeg !== 'number' || typeof p.pitchDeg !== 'number') {
      return null;
    }
    return {
      viewId: p.viewId,
      yawDeg: p.yawDeg,
      pitchDeg: p.pitchDeg,
      zoom: typeof p.zoom === 'number' ? p.zoom : 1.0,
    };
  } catch {
    return null;
  }
}

function writeSavedChair(chair: SavedChairView | null): boolean {
  try {
    if (!chair) localStorage.removeItem(SAVED_CHAIR_KEY);
    else localStorage.setItem(SAVED_CHAIR_KEY, JSON.stringify(chair));
    return true;
  } catch {
    return false;
  }
}

function phaseLabelFromSunAlt(altDeg: number, hour24: number): string {
  if (altDeg < -18) return 'Full dark sky';
  if (altDeg < -12) return 'Astronomical twilight';
  if (altDeg < -6) return 'Nautical twilight';
  if (altDeg < -0.8) return 'Blue hour';
  if (altDeg < 6) return hour24 < 12 ? 'Sunrise golden hour' : 'Texas sunset';
  if (altDeg < 18) return hour24 < 12 ? 'Morning light' : 'Golden hour';
  if (hour24 >= 11 && hour24 <= 14) return 'West Texas noon';
  return hour24 < 12 ? 'Morning sky' : 'Afternoon sky';
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Image load failed: ${url}`));
    img.src = url;
  });
}

function computeNextSunTransitionLabel(nowMs: number): string {
  const stepMs = 10 * 60_000;
  const curAlt = sunPosition(new Date(nowMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
  const rising =
    sunPosition(new Date(nowMs + 15 * 60_000), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude >= curAlt;
  for (let i = 1; i <= 144; i++) {
    const t = nowMs + i * stepMs;
    const alt = sunPosition(new Date(t), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
    if (curAlt > -0.83 && alt <= -0.83) {
      return `Sunset ${formatLocalTime(t)}`;
    }
    if (curAlt <= -0.83 && alt > -0.83) {
      return `Sunrise ${formatLocalTime(t)}`;
    }
    if (curAlt > -6 && alt <= -6 && !rising) {
      return `Dusk ends ${formatLocalTime(t)}`;
    }
  }
  return rising ? 'Daylight approaching' : 'Night settling in';
}

/**
 * Compute planets for the upcoming evening -> following dawn strictly (NEVER mixes past 5:30 AM!).
 */
function scanUpcomingNightPlanets(
  refDate: Date
): ReadonlyArray<{ planet: ProjectedPlanet; utcMs: number; localLabel: string }> {
  const startMs = refDate.valueOf();
  const best = new Map<PlanetId, { planet: ProjectedPlanet; utcMs: number; localLabel: string }>();
  const stepMs = 30 * 60_000;
  let enteredDark = false;
  for (let i = 0; i <= 36; i++) {
    const ms = startMs + i * stepMs;
    const d = new Date(ms);
    const sunAlt = sunPosition(d, BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
    if (sunAlt <= -6) {
      enteredDark = true;
      const list = projectPlanets(d, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
      for (const pl of list) {
        if (pl.altitude < 10) continue;
        const prev = best.get(pl.id);
        if (!prev || pl.altitude > prev.planet.altitude) {
          best.set(pl.id, { planet: pl, utcMs: ms, localLabel: formatLocalTime(ms) });
        }
      }
    } else if (enteredDark && sunAlt > -3) {
      break; // Reached following morning dawn — stop!
    }
  }
  return Array.from(best.values()).sort((a, b) => a.planet.magnitude - b.planet.magnitude);
}

export class SkyWindowEngine {
  private readonly host: HTMLElement;
  private readonly glCanvas: HTMLCanvasElement;
  private readonly livingCanvas: HTMLCanvasElement;
  private readonly posterImg: HTMLImageElement | null;
  private readonly onUiUpdate: SkyEngineOptions['onUiUpdate'];
  private readonly onDiscoveryNote?: SkyEngineOptions['onDiscoveryNote'];

  private readonly ac = new AbortController();
  private readonly clock = new SceneClock({ observer: BRECKENRIDGE_TOWN_OBSERVER });
  private readonly living = new LivingBreckenridgeLayer();
  private readonly guides: CelestialGuideOverlay;
  private readonly audio = new SkyAmbientAudio();
  private readonly events = new QuietEventScheduler(75_000);
  private readonly scheduler: SkyFrameScheduler;
  private readonly weatherClient: BreckenridgeWeatherClient;
  private readonly input: ReturnType<typeof createSkyInputController>;

  private renderer: SkyWorldRenderer | null = null;
  private fallback2dCanvas: HTMLCanvasElement | null = null;
  private maxTexSize = 4096;
  private pendingSwitchTimer: number | null = null;
  private surfaceMode: InteractionSurfaceMode;

  private viewId: SceneViewId = 'town';
  private yawDeg = 278; // Opens looking West across Courthouse, Walker St, Derrick, Tower & NW Reservoir!
  private pitchDeg = 5.5;
  private zoom = 1.0;
  private velYaw = 0;
  private velPitch = 0;
  private animPose: {
    startDir: { x: number; y: number; z: number };
    endDir: { x: number; y: number; z: number };
    startZoom: number;
    endZoom: number;
    startedMs: number;
    durationMs: number;
  } | null = null;

  private width = 800;
  private height = 420;
  private dpr = 1;
  private currentCam: RectilinearCamera;

  private townManifest: TownManifestJson | null = null;
  private bridgeManifest: TownManifestJson | null = null;
  private overviewImg: HTMLImageElement | null = null;
  private overviewMaskImg: HTMLImageElement | null = null;
  private bridgeImg: HTMLImageElement | null = null;
  private bridgeMaskImg: HTMLImageElement | null = null;
  private loadedTileSlots = new Map<string, TileAtlasSlot>();
  private loadingTileIds = new Set<string>();
  private lastBoundTileKey = '';

  private prefersReducedMotion = false;
  private pathsEnabled = false; // Paths strictly OFF by default per DESIGN.md & spec!
  private polarisCheck = false;
  private mothResting = false;
  private konamiFireflyUntilMs = 0;
  private meteor: LivingMeteor | null = null;
  private speechBubble: { text: string; azDeg: number; altDeg: number; untilMs: number } | null = null;
  private hoveredText: string | null = null;
  private lastActiveEventId: string | null = null;

  private weatherSnapshot: BreckenridgeWeatherSnapshot | null = null;
  private weatherIsOffline = false;
  private satellites: readonly OrbitalElement[] = FALLBACK_SATELLITES;
  private issSource: SatelliteCatalogState['source'] = 'fallback';
  private issPasses: VisiblePass[] = [];
  private cachedPlanetsKey = '';
  private cachedPlanets: ReadonlyArray<{ planet: ProjectedPlanet; utcMs: number; localLabel: string }> = [];
  private cachedStarsKey = '';
  private cachedStars: { stars: ProjectedStar[]; constellations: ProjectedConstellation[] } = {
    stars: [],
    constellations: [],
  };
  private cachedNextEventText = '';
  private cachedNextEventMinute = -1;
  private timelapseActive = false;
  private timelapseStartMs = 0;
  private timelapseFromUtcMs = 0;
  private timelapseToUtcMs = 0;
  private konamiSeq = 0;

  private readonly mountWallMs = Date.now();
  private lastUiEmitMs = 0;
  private contextLost = false;
  private disposed = false;
  private intersectionObs: IntersectionObserver | null = null;
  private resizeObs: ResizeObserver | null = null;

  constructor(opts: SkyEngineOptions) {
    this.host = opts.host;
    this.glCanvas = opts.glCanvas;
    this.livingCanvas = opts.livingCanvas;
    this.posterImg = opts.posterImg ?? null;
    this.surfaceMode = opts.surfaceMode;
    this.onUiUpdate = opts.onUiUpdate;
    this.onDiscoveryNote = opts.onDiscoveryNote;

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion = mq.matches;
      this.clock.setMotionPolicy(mq.matches ? 'reduced' : 'full');
      mq.addEventListener(
        'change',
        (e) => {
          this.prefersReducedMotion = e.matches;
          this.clock.setMotionPolicy(e.matches ? 'reduced' : 'full');
          this.scheduler.setReducedMotion(e.matches);
          this.scheduler.invalidate(0);
        },
        { signal: this.ac.signal }
      );
    }

    // Restore saved chair pose (always opens on live time, never old preview!)
    const saved = readSavedChair();
    if (opts.initialView) {
      this.viewId = opts.initialView;
    } else if (saved) {
      this.viewId = saved.viewId;
      this.yawDeg = saved.yawDeg;
      this.pitchDeg = saved.pitchDeg;
      this.zoom = saved.zoom;
    }

    this.width = Math.max(1, Math.round(opts.host.clientWidth || 800));
    this.height = Math.max(1, Math.round(opts.host.clientHeight || 420));
    this.dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    this.currentCam = this.buildCamera();

    this.guides = new CelestialGuideOverlay(opts.host);

    // Initialize single-context WebGL2 renderer (or clean separate Canvas 2D fallback)
    this.renderer = createSkyWorldRenderer(this.glCanvas, this.ac.signal, (lost) => {
      this.contextLost = lost;
      if (this.posterImg) this.posterImg.hidden = !lost;
      if (!lost) {
        this.lastBoundTileKey = '';
        this.scheduler.invalidate(250);
      }
      this.emitUi(true);
    });
    if (!this.renderer) {
      this.mountFallback2d();
    } else {
      try {
        const probeGl = this.glCanvas.getContext('webgl2');
        if (probeGl) {
          this.maxTexSize = Number(probeGl.getParameter(probeGl.MAX_TEXTURE_SIZE)) || 4096;
        }
      } catch {
        this.maxTexSize = 4096;
      }
    }

    this.scheduler = new SkyFrameScheduler({
      prefersReducedMotion: this.prefersReducedMotion,
      qualityTier: 'auto',
      settledFps: 12,
      activeFps: 60,
      onFrame: (nowMs, _active) => this.renderFrame(nowMs),
      onQualityChange: (q) => {
        this.clock.setQualityTier(this.mapQualityToClock(q));
        this.lastBoundTileKey = '';
        if (q === 'low') {
          this.renderer?.clearActiveTiles();
        } else {
          this.ensureVisibleTilesLoaded();
        }
        this.emitUi(true);
      },
    });

    this.input = createSkyInputController(
      this.livingCanvas,
      {
        getCamera: () => this.currentCam,
        getSurfaceMode: () => this.surfaceMode,
        onPanDelta: (dYaw, dPitch) => {
          this.yawDeg = this.clampYawForView(this.yawDeg + dYaw);
          this.pitchDeg = Math.max(this.currentCam.minPitchDeg, Math.min(90, this.pitchDeg + dPitch));
          this.scheduler.invalidate(350);
        },
        onSetInertia: (vy, vp) => {
          this.velYaw = vy;
          this.velPitch = vp;
          if (Math.abs(vy) > 0.2 || Math.abs(vp) > 0.2) this.scheduler.invalidate(900);
        },
        onCancelAnimation: () => {
          this.animPose = null;
          this.velYaw = 0;
          this.velPitch = 0;
        },
        onZoomStep: (mult) => {
          this.zoom = Math.max(this.currentCam.minZoom, Math.min(this.currentCam.maxZoom, this.zoom * mult));
          this.scheduler.invalidate(250);
        },
        onResetZoom: () => {
          this.zoom = 1.0;
          this.scheduler.invalidate(250);
        },
        onResetHome: () => this.goToPreset('west'),
        onLevelHorizon: () => {
          this.pitchDeg = horizonPitchForRatio(this.height, this.currentCam.baseVFovDeg, 0.62);
          this.scheduler.invalidate(300);
        },
        onLookUpStep: () => this.lookUp(),
        onHoverMove: (x, y) => this.handleHover(x, y),
        onPrimaryClick: (x, y) => this.handlePrimaryClick(x, y),
        onInteractionActivity: () => {},
      },
      this.ac.signal
    );

    this.weatherClient = new BreckenridgeWeatherClient((res) => {
      this.weatherSnapshot = res.snapshot;
      this.weatherIsOffline = res.isStaleOrOffline;
      if (res.snapshot) {
        this.clock.setWeather({
          validAtMs: res.snapshot.currentTimeIso ? Date.parse(res.snapshot.currentTimeIso) : res.snapshot.observedAtMs,
          fetchedAtMs: res.snapshot.observedAtMs,
          source: res.isStaleOrOffline ? 'cached' : 'open-meteo',
          cloudCover: res.snapshot.cloudCover,
          weatherCode: res.snapshot.weatherCode,
          windSpeedMph: res.snapshot.windSpeedMph,
          windDirectionDeg: res.snapshot.windDirectionDeg,
          temperatureF: res.snapshot.temperatureF,
          apparentTemperatureF: res.snapshot.apparentTemperatureF,
          humidityPct: res.snapshot.humidity,
          isStale: res.isStaleOrOffline,
        });
      }
      this.scheduler.invalidate(250);
      this.emitUi(true);
    });

    // Global Konami listener (subtle meadow firefly celebration — no intrusive alert!)
    window.addEventListener(
      'keydown',
      (e) => {
        const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (k === seq[this.konamiSeq]) {
          this.konamiSeq++;
          if (this.konamiSeq >= seq.length) {
            this.konamiSeq = 0;
            this.konamiFireflyUntilMs = Date.now() + 18_000;
            this.showSpeech('Extra fireflies out over the south meadow tonight.', 181.5, -6.5, 4500);
            this.scheduler.invalidate(1000);
          }
        } else {
          this.konamiSeq = 0;
        }
      },
      { signal: this.ac.signal }
    );

    // Pause animation when document hidden (0 rAF frames!)
    document.addEventListener(
      'visibilitychange',
      () => {
        const vis = !document.hidden;
        if (vis) this.clock.resetFrameAnchor();
        this.scheduler.setDocumentVisible(vis);
      },
      { signal: this.ac.signal }
    );

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObs = new IntersectionObserver(
        (entries) => {
          const hit = entries[0]?.isIntersecting ?? true;
          this.scheduler.setVisible(hit);
        },
        { threshold: 0.02 }
      );
      this.intersectionObs.observe(this.host);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.syncSize());
      this.resizeObs.observe(this.host);
    }
    this.syncSize();

    // Kick off non-blocking manifests, weather & satellites
    this.weatherClient.start();
    void this.loadViewAssets(this.viewId);
    void this.loadSatellites();
  }

  private mapQualityToClock(q: ResolvedQuality): ClockQualityTier {
    if (q === 'low') return 'low-power';
    if (q === 'high') return 'high-detail';
    return 'auto';
  }

  private clampYawForView(yaw: number): number {
    if (this.viewId === 'bridge-study') {
      return Math.max(BRIDGE_YAW_MIN, Math.min(BRIDGE_YAW_MAX, yaw));
    }
    return wrap360(yaw);
  }

  private buildCamera(): RectilinearCamera {
    return createRectilinearCamera(this.width, this.height, this.dpr, this.yawDeg, this.pitchDeg, this.zoom);
  }

  private syncSize(): void {
    const w = Math.max(1, Math.round(this.host.clientWidth || 800));
    const h = Math.max(1, Math.round(this.host.clientHeight || 420));
    const dprCap = this.scheduler.getStats().resolvedQuality === 'low' ? 1 : 2;
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, dprCap);
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.currentCam = this.buildCamera();
    const bw = this.currentCam.backingWidth;
    const bh = this.currentCam.backingHeight;
    if (this.livingCanvas.width !== bw || this.livingCanvas.height !== bh) {
      this.livingCanvas.width = bw;
      this.livingCanvas.height = bh;
    }
    if (this.fallback2dCanvas && (this.fallback2dCanvas.width !== bw || this.fallback2dCanvas.height !== bh)) {
      this.fallback2dCanvas.width = bw;
      this.fallback2dCanvas.height = bh;
    }
    this.scheduler.invalidate(100);
  }

  private mountFallback2d(): void {
    const c = document.createElement('canvas');
    c.className = 'sky-window__fallback-2d';
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;';
    this.host.insertBefore(c, this.livingCanvas);
    this.fallback2dCanvas = c;
    if (this.posterImg) this.posterImg.hidden = false;
  }

  private async loadViewAssets(viewId: SceneViewId): Promise<void> {
    if (this.disposed) return;
    if (viewId === 'town') {
      this.clock.setObserver(BRECKENRIDGE_TOWN_OBSERVER);
      if (!this.townManifest) {
        const res = await fetch('/images/sunroom/v2/town-manifest.json');
        this.townManifest = (await res.json()) as TownManifestJson;
      }
      if (!this.overviewImg && this.townManifest) {
        const [ov, ovM] = await Promise.all([
          loadImg(this.townManifest.overview ?? this.townManifest.albedo),
          loadImg(this.townManifest.mask),
        ]);
        if (this.disposed) return;
        this.overviewImg = ov;
        this.overviewMaskImg = ovM;
      }
      if (this.viewId === 'town' && this.renderer && this.overviewImg && this.townManifest) {
        const spec: PanoramaAtlasSpec = {
          azMinDeg: this.townManifest.azMinDeg,
          azSpanDeg: this.townManifest.azSpanDeg,
          wraps360: this.townManifest.wraps360,
          topAltDeg: this.townManifest.topAltDeg,
          bottomAltDeg: this.townManifest.bottomAltDeg,
          widthPx: this.townManifest.widthPx,
          heightPx: this.townManifest.heightPx,
        };
        this.renderer.setAtlasImages(this.overviewImg, this.overviewMaskImg, spec);
        if (this.posterImg) this.posterImg.hidden = true;
        this.lastBoundTileKey = '';
        this.ensureVisibleTilesLoaded();
        this.scheduler.invalidate(250);
      }
    } else {
      this.clock.setObserver(HUBBARD_BRIDGE_OBSERVER);
      this.renderer?.clearActiveTiles();
      if (!this.bridgeManifest) {
        const res = await fetch('/images/sunroom/v2/bridge-manifest.json');
        this.bridgeManifest = (await res.json()) as TownManifestJson;
      }
      if (!this.bridgeImg && this.bridgeManifest) {
        const [img, mImg] = await Promise.all([
          loadImg(this.bridgeManifest.albedo),
          loadImg(this.bridgeManifest.mask),
        ]);
        if (this.disposed) return;
        this.bridgeImg = img;
        this.bridgeMaskImg = mImg;
      }
      if (this.viewId === 'bridge-study' && this.renderer && this.bridgeImg && this.bridgeManifest) {
        const spec: PanoramaAtlasSpec = {
          azMinDeg: this.bridgeManifest.azMinDeg,
          azSpanDeg: this.bridgeManifest.azSpanDeg,
          wraps360: false,
          topAltDeg: this.bridgeManifest.topAltDeg,
          bottomAltDeg: this.bridgeManifest.bottomAltDeg,
          widthPx: this.bridgeManifest.widthPx,
          heightPx: this.bridgeManifest.heightPx,
        };
        this.renderer.setAtlasImages(this.bridgeImg, this.bridgeMaskImg, spec);
        if (this.posterImg) this.posterImg.hidden = true;
        this.scheduler.invalidate(250);
      }
    }
  }

  private ensureVisibleTilesLoaded(): void {
    if (
      this.disposed ||
      this.viewId !== 'town' ||
      !this.renderer ||
      !this.townManifest?.tiles?.length ||
      this.maxTexSize < 4096 ||
      this.scheduler.getStats().resolvedQuality === 'low'
    ) {
      return;
    }

    const half = Math.min(62, this.currentCam.hFovDeg * 0.5 + 8);
    const wanted = this.townManifest.tiles
      .map((t) => {
        const center = t.azMinDeg + t.azSpanDeg * 0.5;
        const d = Math.abs((((this.yawDeg - center) % 360) + 540) % 360 - 180);
        return { t, d, overlaps: d < t.azSpanDeg * 0.5 + half };
      })
      .filter((x) => x.overlaps)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);

    const ready: TileAtlasSlot[] = [];
    for (const { t } of wanted) {
      const hit = this.loadedTileSlots.get(t.id);
      if (hit) {
        ready.push(hit);
      } else if (!this.loadingTileIds.has(t.id)) {
        this.loadingTileIds.add(t.id);
        void Promise.all([loadImg(t.albedo), loadImg(t.mask)])
          .then(([albedo, mask]) => {
            if (this.disposed) return;
            this.loadingTileIds.delete(t.id);
            this.loadedTileSlots.set(t.id, {
              id: t.id,
              azMinDeg: t.azMinDeg,
              azSpanDeg: t.azSpanDeg,
              gutterDeg: t.gutterDeg,
              albedo,
              mask,
            });
            // Keep max 4 decoded tile pairs in JS memory
            while (this.loadedTileSlots.size > 4) {
              const oldest = this.loadedTileSlots.keys().next().value;
              if (!oldest || oldest === t.id) break;
              this.loadedTileSlots.delete(oldest);
            }
            this.lastBoundTileKey = '';
            this.ensureVisibleTilesLoaded();
            this.scheduler.invalidate(100);
          })
          .catch(() => {
            this.loadingTileIds.delete(t.id);
          });
      }
    }

    const key = ready.map((r) => r.id).join(',');
    if (key !== this.lastBoundTileKey && ready.length > 0) {
      this.lastBoundTileKey = key;
      this.renderer.setActiveTiles(ready);
    }
  }

  private async loadSatellites(): Promise<void> {
    try {
      const cat = await loadSatelliteCatalog();
      if (this.disposed) return;
      this.satellites = cat.satellites;
      this.issSource = cat.source;
      const iss = this.satellites.find((s) => s.category === 'iss') ?? FALLBACK_SATELLITES[0];
      this.issPasses = findUpcomingVisiblePasses(this.satellites, new Date(), BRECKENRIDGE_LAT, BRECKENRIDGE_LON, { hoursAhead: 24 });
      this.emitUi(true);
    } catch {
      // Keep fallback cleanly
    }
  }

  // --- Public controls ---

  setSurfaceMode(mode: InteractionSurfaceMode): void {
    this.surfaceMode = mode;
    this.input.syncTouchPolicy();
    this.scheduler.invalidate(100);
  }

  switchView(next: SceneViewId): void {
    if (this.pendingSwitchTimer !== null) {
      window.clearTimeout(this.pendingSwitchTimer);
      this.pendingSwitchTimer = null;
    }
    if (this.viewId === next) {
      this.host.classList.remove('is-view-dissolving');
      return;
    }
    this.host.classList.add('is-view-dissolving');
    const delay = this.prefersReducedMotion ? 0 : 180;
    this.pendingSwitchTimer = window.setTimeout(() => {
      this.pendingSwitchTimer = null;
      if (this.disposed) return;
      this.viewId = next;
      if (next === 'bridge-study') {
        this.yawDeg = 90;
        this.pitchDeg = 3;
        this.zoom = 1.0;
      } else {
        this.yawDeg = 278;
        this.pitchDeg = 5.5;
        this.zoom = 1.0;
      }
      this.animPose = null;
      this.velYaw = 0;
      this.velPitch = 0;
      void this.loadViewAssets(next);
      this.host.classList.remove('is-view-dissolving');
      this.scheduler.invalidate(350);
      this.emitUi(true);
    }, delay);
  }

  goToPreset(presetId: string): void {
    const p = CAMERA_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    if (p.viewId !== this.viewId) {
      this.switchView(p.viewId);
      return;
    }
    this.animateTo(p.yawDeg, p.pitchDeg, 1.0);
  }

  aimAtAzAlt(azDeg: number, altDeg: number, zoom = 1.15): void {
    this.animateTo(this.clampYawForView(azDeg), Math.max(this.currentCam.minPitchDeg, Math.min(90, altDeg)), zoom);
  }

  lookUp(): void {
    this.animateTo(this.yawDeg, 82, 1.0);
  }

  faceSun(): void {
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const sun = sunPosition(new Date(snap.utcMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    this.animateTo(this.clampYawForView(sun.azimuth), Math.max(2, sun.altitude), 1.0);
  }

  setZoom(nextZoom: number): void {
    this.animPose = null;
    this.zoom = Math.max(this.currentCam.minZoom, Math.min(this.currentCam.maxZoom, nextZoom));
    this.currentCam = this.buildCamera();
    this.scheduler.invalidate(250);
    this.emitUi(true);
  }

  setPreviewMinutes(minutesFromMidnight: number): void {
    const nowParts = getZoneWallParts(new Date(), BRECKENRIDGE_TZ);
    const hrs = Math.floor(minutesFromMidnight / 60);
    const mins = Math.floor(minutesFromMidnight % 60);
    const utcMs = resolveLocalWallTimeToUtcMs(
      nowParts.year,
      nowParts.month,
      nowParts.day,
      hrs,
      mins,
      0,
      BRECKENRIDGE_TZ
    );
    this.timelapseActive = false;
    this.clock.setPreviewInstant(utcMs, false);
    this.scheduler.invalidate(300);
    this.emitUi(true);
  }

  previewExactInstant(utcMs: number, focusAzDeg?: number, focusAltDeg?: number): void {
    this.timelapseActive = false;
    this.clock.setPreviewInstant(utcMs, false);
    if (focusAzDeg !== undefined && focusAltDeg !== undefined) {
      this.animateTo(this.clampYawForView(focusAzDeg), Math.max(0, focusAltDeg), 1.15);
    }
    this.scheduler.invalidate(350);
    this.emitUi(true);
  }

  returnToLive(): void {
    this.timelapseActive = false;
    this.clock.returnToLive();
    this.scheduler.invalidate(350);
    this.emitUi(true);
  }

  /** Bounded "Watch the last light" time-lapse from golden hour to blue hour (~12s). */
  watchLastLight(): void {
    const now = new Date();
    const parts = getZoneWallParts(now, BRECKENRIDGE_TZ);
    const startUtc = resolveLocalWallTimeToUtcMs(parts.year, parts.month, parts.day, 16, 40, 0, BRECKENRIDGE_TZ);
    const endUtc = resolveLocalWallTimeToUtcMs(parts.year, parts.month, parts.day, 18, 25, 0, BRECKENRIDGE_TZ);
    this.timelapseFromUtcMs = startUtc;
    this.timelapseToUtcMs = endUtc;
    this.timelapseStartMs = performance.now();
    this.timelapseActive = true;
    this.animateTo(this.viewId === 'bridge-study' ? 90 : 272, 6, 1.0);
    this.scheduler.invalidate(13_000);
    this.emitUi(true);
  }

  setPaused(paused: boolean): void {
    if (paused) this.clock.pause();
    else this.clock.resume();
    this.scheduler.setPaused(paused);
    this.emitUi(true);
  }

  setPathsEnabled(enabled: boolean): void {
    this.pathsEnabled = enabled;
    this.scheduler.invalidate(80);
    this.emitUi(true);
  }

  setPolarisCheck(enabled: boolean): void {
    this.polarisCheck = enabled;
    if (enabled) {
      if (this.viewId !== 'town') this.switchView('town');
      this.animateTo(0, 32, 1.0);
    }
    this.scheduler.invalidate(120);
    this.emitUi(true);
  }

  setAudioEnabled(enabled: boolean): boolean {
    const res = this.audio.setEnabled(enabled);
    this.syncAudioMix();
    this.emitUi(true);
    return res;
  }

  setQualityTier(tier: QualityTier): void {
    this.scheduler.setQualityTier(tier);
    this.syncSize();
    this.emitUi(true);
  }

  rememberChair(): boolean {
    const ok = writeSavedChair({
      viewId: this.viewId,
      yawDeg: +this.yawDeg.toFixed(1),
      pitchDeg: +this.pitchDeg.toFixed(1),
      zoom: +this.zoom.toFixed(2),
    });
    this.emitUi(true);
    return ok;
  }

  forgetChair(): void {
    writeSavedChair(null);
    this.emitUi(true);
  }

  triggerFieldNote(noteId: string): void {
    const note = FIELD_NOTES.find((n) => n.id === noteId);
    if (!note) return;
    if (note.id === 'north-star-lesson') {
      this.setPolarisCheck(true);
      this.showSpeech(note.caption, 0, 32.8, 5500);
    } else if (note.id === 'make-a-wish') {
      this.spawnMeteor(this.yawDeg - 14, 34);
    } else if (note.id === 'crossing-guard') {
      this.switchView('bridge-study');
    } else if (note.id === 'b-comes-on') {
      this.animateTo(208, 12, 1.15);
    } else if (note.id === 'last-warm-patch' || note.id === 'moth-duty' || note.id === 'wildlife-patrol') {
      this.animateTo(180, -2, 1.05);
    } else if (note.id === 'late-pickup') {
      this.animateTo(0, 4, 1.0);
    } else if (note.id === 'light-still-on') {
      this.animateTo(274.5, 4, 1.18);
    }
    this.events.trigger(noteId, Date.now(), 9500);
    this.onDiscoveryNote?.(note);
    this.scheduler.invalidate(800);
    this.emitUi(true);
  }

  async capturePostcardBlob(): Promise<Blob | null> {
    // Render one fresh synchronized frame right before readback (NO preserveDrawingBuffer!)
    this.renderFrame(performance.now());
    const out = document.createElement('canvas');
    out.width = this.currentCam.backingWidth;
    out.height = this.currentCam.backingHeight;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    if (!this.contextLost && this.renderer) {
      ctx.drawImage(this.glCanvas, 0, 0);
    } else if (this.posterImg?.complete) {
      ctx.drawImage(this.posterImg, 0, 0, out.width, out.height);
    }
    ctx.drawImage(this.livingCanvas, 0, 0);

    // Subtle postcard footer credit strip
    const barH = Math.max(36, Math.round(out.height * 0.06));
    ctx.fillStyle = 'rgba(14, 19, 29, 0.78)';
    ctx.fillRect(0, out.height - barH, out.width, barH);
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const text = `Breckenridge Sky Window · tommuncie.com · ${formatLocalTime(snap.utcMs, { includeTz: true })} · ${compassLabelFromYaw(this.yawDeg)} (${Math.round(this.yawDeg)}°) · Weather by Open-Meteo`;
    ctx.fillStyle = '#f6efe0';
    ctx.font = `500 ${Math.max(12, Math.round(barH * 0.36))}px "JetBrains Mono Variable", monospace`;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 20, out.height - barH * 0.5);

    return new Promise((resolve) => out.toBlob((blob) => resolve(blob), 'image/png'));
  }

  private animateTo(targetYaw: number, targetPitch: number, targetZoom: number): void {
    const startDir = azAltToDir(this.yawDeg, this.pitchDeg);
    const endDir = azAltToDir(this.clampYawForView(targetYaw), Math.max(-12, Math.min(90, targetPitch)));
    this.velYaw = 0;
    this.velPitch = 0;
    if (this.prefersReducedMotion) {
      this.yawDeg = this.clampYawForView(targetYaw);
      this.pitchDeg = Math.max(this.currentCam.minPitchDeg, Math.min(90, targetPitch));
      this.zoom = Math.max(this.currentCam.minZoom, Math.min(this.currentCam.maxZoom, targetZoom));
      this.animPose = null;
      this.scheduler.invalidate(80);
      return;
    }
    this.animPose = {
      startDir,
      endDir,
      startZoom: this.zoom,
      endZoom: Math.max(this.currentCam.minZoom, Math.min(this.currentCam.maxZoom, targetZoom)),
      startedMs: performance.now(),
      durationMs: 650,
    };
    this.scheduler.invalidate(750);
  }

  private showSpeech(text: string, azDeg: number, altDeg: number, durationMs = 4200): void {
    this.speechBubble = { text, azDeg, altDeg, untilMs: Date.now() + durationMs };
    this.scheduler.invalidate(durationMs + 200);
  }

  private spawnMeteor(azDeg: number, altDeg: number): void {
    this.meteor = {
      startAz: azDeg,
      startAlt: Math.min(72, Math.max(12, altDeg)),
      endAz: azDeg + 22,
      endAlt: Math.max(6, altDeg - 14),
      startedAtMs: Date.now(),
      durationMs: this.prefersReducedMotion ? 1600 : 1250,
    };
    this.scheduler.invalidate(1800);
  }

  private handleHover(x: number | null, y: number | null): void {
    if (x === null || y === null) {
      if (this.hoveredText !== null) {
        this.hoveredText = null;
        this.emitUi(true);
      }
      return;
    }
    let found: string | null = null;
    for (const t of this.living.getHitTargets()) {
      if (Math.hypot(x - t.x, y - t.y) <= t.radiusPx) {
        found = `${t.label} — ${t.detail}`;
        break;
      }
    }
    if (found !== this.hoveredText) {
      this.hoveredText = found;
      this.emitUi(true);
    }
  }

  private handlePrimaryClick(x: number, y: number): void {
    const targets = this.living.getHitTargets();
    for (const t of targets) {
      if (Math.hypot(x - t.x, y - t.y) <= t.radiusPx) {
        if (t.id === 'oil-lantern') {
          this.mothResting = !this.mothResting;
          this.showSpeech(this.mothResting ? 'Moth settled beside the warm glass.' : 'Moth lifted quietly into the breeze.', 174.2, -9.2);
          this.audio.playChime(523);
          this.scheduler.invalidate(400);
          return;
        }
        if (t.id === 'scout') {
          this.showSpeech('Scout gives one quiet tail thump.', 182.2, -8.5);
          this.audio.playChime(392);
          return;
        }
        if (t.id === 'theo') {
          this.showSpeech('Theo refuses to surrender the warm stone.', 179.4, -9.5);
          this.audio.playChime(440);
          return;
        }
        this.showSpeech(`${t.label}: ${t.detail}`, this.yawDeg, Math.max(4, this.pitchDeg), 3600);
        return;
      }
    }

    // Moon click -> One small landing (/game link in Field Notes)
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const d = new Date(snap.utcMs);
    const moon = moonPosition(d, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const mp = projectDirection(azAltToDir(moon.azimuth, moon.altitude), this.currentCam);
    if (mp.inFront && Math.hypot(x - mp.x, y - mp.y) <= 28) {
      const note = FIELD_NOTES.find((n) => n.id === 'one-small-landing');
      if (note) this.onDiscoveryNote?.(note);
      this.showSpeech('Moonlight takes 1.28s to reach West Texas · Fly /game', moon.azimuth, moon.altitude, 4600);
      return;
    }

    // Open dark sky click -> Make a wish! (1 single deliberate shooting star)
    const rayAlt = screenToAzAlt(x, y, this.currentCam);
    const sunAlt = sunPosition(d, BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
    if (sunAlt < -7 && rayAlt.altDeg > 10) {
      this.spawnMeteor(rayAlt.azDeg, rayAlt.altDeg);
      const note = FIELD_NOTES.find((n) => n.id === 'make-a-wish');
      if (note) this.onDiscoveryNote?.(note);
    }
  }

  private syncAudioMix(): void {
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const wx = resolveSkyWeather(
      snap.weather
        ? {
            cloudCover: snap.weather.cloudCover,
            weatherCode: snap.weather.weatherCode,
            windSpeedMph: snap.weather.windSpeedMph,
            windDirectionDeg: snap.weather.windDirectionDeg,
            temperatureF: snap.weather.temperatureF ?? 70,
            isOffline: snap.weather.isStale,
          }
        : null
    );
    const sunAlt = sunPosition(new Date(snap.utcMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
    const rain = wx.precipKind === 'heavy-rain' ? 1 : wx.precipKind === 'rain' ? 0.65 : wx.precipKind === 'drizzle' ? 0.3 : 0;
    this.audio.update({
      enabled: this.audio.isEnabled(),
      windSpeedMph: wx.windSpeedMph,
      rainIntensity: rain,
      nightWeight: Math.max(0, Math.min(1, (-sunAlt - 1) / 9)),
      isBridgeView: this.viewId === 'bridge-study',
    });
  }

  private renderFrame(nowPerfMs: number): void {
    if (this.disposed) return;

    // 1. Advance smooth camera animation or inertia
    if (this.animPose) {
      const t = Math.min(1, (nowPerfMs - this.animPose.startedMs) / this.animPose.durationMs);
      const ease = t * t * (3 - 2 * t);
      const dir = slerpDirection(this.animPose.startDir, this.animPose.endDir, ease);
      const azAlt = dirToAzAlt(dir, this.yawDeg);
      this.yawDeg = this.clampYawForView(azAlt.azDeg);
      this.pitchDeg = Math.max(this.currentCam.minPitchDeg, Math.min(90, azAlt.altDeg));
      this.zoom = this.animPose.startZoom + (this.animPose.endZoom - this.animPose.startZoom) * ease;
      if (t >= 1) this.animPose = null;
    } else if (Math.abs(this.velYaw) > 0.05 || Math.abs(this.velPitch) > 0.05) {
      const dt = 0.016;
      this.yawDeg = this.clampYawForView(this.yawDeg + this.velYaw * dt);
      this.pitchDeg = Math.max(this.currentCam.minPitchDeg, Math.min(90, this.pitchDeg + this.velPitch * dt));
      const damp = Math.pow(0.08, dt);
      this.velYaw *= damp;
      this.velPitch *= damp;
    }

    // 2. Bounded "Watch the last light" time-lapse
    if (this.timelapseActive) {
      const p = Math.min(1, (nowPerfMs - this.timelapseStartMs) / 12_000);
      const utc = this.timelapseFromUtcMs + (this.timelapseToUtcMs - this.timelapseFromUtcMs) * p;
      this.clock.setPreviewInstant(utc, false);
      if (p >= 1) this.timelapseActive = false;
    }

    this.currentCam = this.buildCamera();
    this.ensureVisibleTilesLoaded();

    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const wxRaw: SkyWeatherState | null = snap.weather
      ? {
          cloudCover: snap.weather.cloudCover,
          weatherCode: snap.weather.weatherCode,
          windSpeedMph: snap.weather.windSpeedMph,
          windDirectionDeg: snap.weather.windDirectionDeg,
          temperatureF: snap.weather.temperatureF ?? 70,
          isOffline: snap.weather.isStale,
        }
      : null;
    const weather = resolveSkyWeather(wxRaw);
    this.clock.tick(weather.windSpeedMph);

    const date = new Date(snap.utcMs);
    const sun = sunPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const solar = {
      altitude: sun.altitude,
      azimuth: wrap360(sun.azimuth),
      resolved: (sun.altitude < -4 ? 'night' : sun.altitude <= 10 ? 'golden' : 'paper') as 'night' | 'golden' | 'paper',
      phaseLabel: phaseLabelFromSunAlt(sun.altitude, getZoneWallParts(date, BRECKENRIDGE_TZ).hour),
      shadowX: 0,
      shadowY: 0,
      shadowBlur: 0,
      beamAngle: 0,
      beamOpacity: 0.14,
      isPreviewOverride: snap.mode !== 'live',
    };
    const lighting = computeSkyLighting(date, solar);

    // Cache stars per minute (no per-frame Hipparcos recompute!)
    const starKey = `${Math.floor(snap.utcMs / 60_000)}`;
    if (starKey !== this.cachedStarsKey) {
      this.cachedStarsKey = starKey;
      this.cachedStars = projectStarCatalog(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    }

    const wallNowMs = Date.now();
    const rainIntensity =
      weather.precipKind === 'heavy-rain'
        ? 1
        : weather.precipKind === 'rain'
          ? 0.62
          : weather.precipKind === 'drizzle'
            ? 0.28
            : 0;

    // Poll quiet autonomous event scheduler (wait 20s after mount so opening view stays calm & quiet!)
    const wallParts = getZoneWallParts(date, BRECKENRIDGE_TZ);
    const dateKey = `${wallParts.year}-${String(wallParts.month).padStart(2, '0')}-${String(wallParts.day).padStart(2, '0')}`;
    const activeEvt =
      wallNowMs - this.mountWallMs >= 20_000
        ? this.events.tick({
            texasDateKey: dateKey,
            observerId: this.clock.getObserver().id,
            sunAltDeg: sun.altitude,
            rainIntensity,
            nowMs: wallNowMs,
            viewId: this.viewId,
          })
        : this.events.getActive(wallNowMs);
    if (activeEvt && activeEvt.id !== this.lastActiveEventId) {
      this.lastActiveEventId = activeEvt.id;
      const found = FIELD_NOTES.find((n) => n.id === activeEvt.id);
      if (found) this.onDiscoveryNote?.(found);
    } else if (!activeEvt) {
      this.lastActiveEventId = null;
    }

    // 3. Render WebGL2 world pass
    if (this.renderer && !this.contextLost) {
      const lstRad = gmstRadians(date) + BRECKENRIDGE_LON * (Math.PI / 180);
      const yearsSinceJ2000 = (date.valueOf() - Date.UTC(2000, 0, 1, 12, 0)) / (365.25 * 86400_000);
      this.renderer.render({
        camera: this.currentCam,
        lighting,
        weather,
        lstRad,
        yearsSinceJ2000,
        latRad: BRECKENRIDGE_LAT * (Math.PI / 180),
        animTimeSec: snap.animTimeSec,
        cloudTimeSec: snap.cloudTimeSec,
        stormGlow: weather.stormFactor > 0.35 ? 0.14 : 0,
        stormGlowAzDeg: 295,
        townGlowAzDeg: 274.5,
        stars: this.cachedStars.stars,
        prefersReducedMotion: this.prefersReducedMotion,
      });
    }

    // 4. Render Living Breckenridge matched overlay
    const lCtx = this.livingCanvas.getContext('2d');
    if (lCtx) {
      const bubble =
        this.speechBubble && wallNowMs < this.speechBubble.untilMs
          ? {
              text: this.speechBubble.text,
              azDeg: this.speechBubble.azDeg,
              altDeg: this.speechBubble.altDeg,
              alpha: Math.min(1, (this.speechBubble.untilMs - wallNowMs) / 600),
            }
          : null;
      if (this.meteor && wallNowMs > this.meteor.startedAtMs + this.meteor.durationMs) {
        this.meteor = null;
      }
      this.living.render(lCtx, {
        viewId: this.viewId,
        camera: this.currentCam,
        sunAltDeg: sun.altitude,
        windSpeedMph: weather.windSpeedMph,
        windDirectionDeg: weather.windDirectionDeg,
        rainIntensity,
        overcastFactor: weather.overcastFactor,
        animTimeSec: snap.animTimeSec,
        nowMs: wallNowMs,
        month1to12: wallParts.month,
        prefersReducedMotion: this.prefersReducedMotion,
        anchors: this.townManifest?.anchors ?? DEFAULT_TOWN_ANCHORS,
        bridgeSpline: this.bridgeManifest?.bridgeSpline ?? DEFAULT_BRIDGE_SPLINE,
        activeEventId: activeEvt?.id ?? null,
        mothResting: this.mothResting,
        konamiFireflyUntilMs: this.konamiFireflyUntilMs,
        meteor: this.meteor,
        speechBubble: bubble,
      });
    }

    // 5. Lazy on-demand Celestial Guide overlay (0 canvas allocation when OFF!)
    if (this.pathsEnabled || this.polarisCheck) {
      const moon = moonPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
      const planets = projectPlanets(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
      const satTracks = getActiveSatelliteTracks(this.satellites, date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON, { issOnly: false });
      const sunArc = [];
      const moonArc = [];
      for (let h = 0; h < 24; h += 0.5) {
        const dt = new Date(date.valueOf() + (h - 12) * 3600_000);
        const sa = sunPosition(dt, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
        const ma = moonPosition(dt, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
        if (sa.altitude > -1) sunArc.push({ az: sa.azimuth, alt: sa.altitude });
        if (ma.altitude > -1) moonArc.push({ az: ma.azimuth, alt: ma.altitude });
      }
      this.guides.render({
        enabled: this.pathsEnabled,
        camera: this.currentCam,
        sunAltDeg: sun.altitude,
        sunAzDeg: sun.azimuth,
        moonAltDeg: moon.altitude,
        moonAzDeg: moon.azimuth,
        stars: this.cachedStars.stars,
        constellations: this.cachedStars.constellations,
        planets,
        satellites: satTracks,
        sunArc,
        moonArc,
        showPolarisCheck: this.polarisCheck,
      });
    } else {
      this.guides.render({
        enabled: false,
        camera: this.currentCam,
        sunAltDeg: sun.altitude,
        sunAzDeg: sun.azimuth,
        moonAltDeg: 0,
        moonAzDeg: 0,
        stars: [],
        constellations: [],
        planets: [],
        satellites: [],
        showPolarisCheck: false,
      });
    }

    if (this.audio.isEnabled()) this.syncAudioMix();
    if (nowPerfMs - this.lastUiEmitMs >= 160) this.emitUi(false);
  }

  private emitUi(force: boolean): void {
    const nowPerf = performance.now();
    if (!force && nowPerf - this.lastUiEmitMs < 160) return;
    this.lastUiEmitMs = nowPerf;

    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const d = new Date(snap.utcMs);
    const sun = sunPosition(d, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const moon = moonPosition(d, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const mIllum = moonIllumination(d);
    const parts = getZoneWallParts(d, BRECKENRIDGE_TZ);

    const pKey = `${Math.floor(snap.utcMs / 600_000)}`;
    if (pKey !== this.cachedPlanetsKey) {
      this.cachedPlanetsKey = pKey;
      this.cachedPlanets = scanUpcomingNightPlanets(d);
    }

    const nextMin = Math.floor(Date.now() / 60_000);
    if (nextMin !== this.cachedNextEventMinute) {
      this.cachedNextEventMinute = nextMin;
      this.cachedNextEventText = computeNextSunTransitionLabel(Date.now());
    }

    const iss = this.satellites.find((s) => s.category === 'iss') ?? FALLBACK_SATELLITES[0];
    const stats = this.scheduler.getStats();
    const diag = this.renderer?.getDiagnostics();
    const activeEvt = this.events.getActive(Date.now());

    this.onUiUpdate({
      viewId: this.viewId,
      yawDeg: this.yawDeg,
      pitchDeg: this.pitchDeg,
      zoom: this.zoom,
      compassLabel: compassLabelFromYaw(this.yawDeg),
      sceneCaption: resolveSceneCaption(this.viewId, this.yawDeg, this.pitchDeg).caption,
      timeMode: snap.mode,
      localTimeText: formatLocalTime(snap.utcMs),
      tzAbbr: formatLocalTime(snap.utcMs, { includeTz: true }).split(' ').pop() ?? 'CT',
      phaseLabel: phaseLabelFromSunAlt(sun.altitude, parts.hour),
      sunAltDeg: sun.altitude,
      sunAzDeg: wrap360(sun.azimuth),
      moonPhaseText: moonPhaseName(mIllum.fraction, mIllum.waxing),
      moonFrac: mIllum.fraction,
      moonAltDeg: moon.altitude,
      weatherSummary:
        snap.mode !== 'live'
          ? 'Light study (live weather hidden in preview)'
          : this.weatherSnapshot
            ? `${Math.round(this.weatherSnapshot.temperatureF)}°F · ${formatWmoLabel(this.weatherSnapshot.weatherCode)} · ${Math.round(this.weatherSnapshot.windSpeedMph)} mph`
            : this.weatherIsOffline
              ? 'Weather unavailable offline'
              : 'Loading weather…',
      weatherAgeText: this.weatherSnapshot
        ? formatObservationAge(this.weatherSnapshot.currentTimeIso, this.weatherSnapshot.observedAtMs, Date.now())
        : snap.weatherAgeLabel,
      weatherIsOffline: this.weatherIsOffline,
      weatherSnapshot: this.weatherSnapshot,
      weatherEffectiveIsLive: snap.isLiveDataAllowed,
      nextEventText: this.cachedNextEventText,
      issSource: this.issSource,
      issStale: isEpochStale(iss.epoch, new Date()),
      issPasses: this.issPasses,
      tonightPlanets: this.cachedPlanets,
      hoveredText: this.hoveredText,
      activeEventNote: activeEvt ? FIELD_NOTES.find((n) => n.id === activeEvt.id) ?? null : null,
      pathsEnabled: this.pathsEnabled,
      polarisCheck: this.polarisCheck,
      audioEnabled: this.audio.isEnabled(),
      paused: stats.paused,
      qualityTier: stats.qualityTier,
      resolvedQuality: stats.resolvedQuality,
      hasSavedChair: Boolean(readSavedChair()),
      timelapseActive: this.timelapseActive,
      usingFallback2d: !this.renderer,
      contextLost: this.contextLost,
      activeTileCount: diag?.activeTileCount ?? 0,
      lastDrawMs: diag?.lastDrawMs ?? 0,
      framesRendered: stats.framesRendered,
      rendererName: this.renderer ? 'webgl2' : 'canvas2d-fallback',
    });
  }

  destroy(): void {
    this.disposed = true;
    if (this.pendingSwitchTimer !== null) {
      window.clearTimeout(this.pendingSwitchTimer);
      this.pendingSwitchTimer = null;
    }
    this.ac.abort();
    this.intersectionObs?.disconnect();
    this.resizeObs?.disconnect();
    this.weatherClient.dispose();
    this.scheduler.dispose();
    this.input.destroy();
    this.audio.dispose();
    this.guides.releaseCanvas?.();
    this.renderer?.destroy();
    this.renderer = null;
    this.loadedTileSlots.clear();
    this.overviewImg = null;
    this.overviewMaskImg = null;
    this.bridgeImg = null;
    this.bridgeMaskImg = null;
  }
}
