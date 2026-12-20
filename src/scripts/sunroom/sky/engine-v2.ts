/**
 * Unified Breckenridge Sky Window Engine (v2) — Phases 4, 5, 6, 7 & 8.
 *
 * Orchestrates:
 * - WebGL2 atmosphere and a single bounded panorama and mask for the active view
 * - Preloaded view transitions and field-of-view-aware camera limits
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
import { WINDOW_CENTERS, clampWindowYaw, scheduledWindow, windowForAzimuth, type TravelMode } from './windows';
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
  travelMode: TravelMode;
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
  mask: string;
  poster: string;
  anchors?: TownAnchorSet;
  bridgeSpline?: BridgeSplineSpec;
}

const SAVED_CHAIR_KEY = 'tomfoolery:sky-chair-windows';
const TRAVEL_MODE_KEY = 'tomfoolery:sky-travel-mode';
const VIEW_IDS: readonly SceneViewId[] = ['ranch', 'homestead', 'town', 'bridge-study'];

function isSceneViewId(value: unknown): value is SceneViewId {
  return VIEW_IDS.includes(value as SceneViewId);
}

function readTravelMode(): TravelMode {
  try {
    const mode = localStorage.getItem(TRAVEL_MODE_KEY);
    return mode === 'wander' || mode === 'day' ? mode : 'stay';
  } catch {
    return 'stay';
  }
}

const DEFAULT_TOWN_ANCHORS: TownAnchorSet = {
  northWindmill: { azDeg: 337, hubAltDeg: 10, radiusDeg: 3.6 },
  northPumpjack: { azDeg: 21, pivotAltDeg: 0.4, spanDeg: 10 },
  burchSign: { azDeg: 208.0, altDeg: 20.02, heightDeg: 2.8 },
};
const DEFAULT_BRIDGE_SPLINE: BridgeSplineSpec = {
  startAzDeg: 242,
  startAltDeg: -3.6,
  endAzDeg: 343,
  endAltDeg: -1.3,
};

function readSavedChair(): SavedChairView | null {
  try {
    const raw = localStorage.getItem(SAVED_CHAIR_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<SavedChairView>;
    if (!isSceneViewId(p.viewId) || typeof p.yawDeg !== 'number' || typeof p.pitchDeg !== 'number') {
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
  if (hour24 >= 11 && hour24 <= 13) return 'West Texas noon';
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
  private pendingSwitchTimer: number | null = null;
  private surfaceMode: InteractionSurfaceMode;

  private viewId: SceneViewId = 'town';
  private travelMode: TravelMode = readTravelMode();
  private yawDeg = 212;
  private pitchDeg = 4;
  private zoom = 1.0;
  private velYaw = 0;
  private velPitch = 0;
  private lastMotionFrameMs: number | null = null;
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

  private activeManifest: TownManifestJson | null = null;
  private activeImage: HTMLImageElement | null = null;
  private fallbackSource: ImageData | null = null;
  private fallbackPixels: ImageData | null = null;
  private fallbackSurface: HTMLCanvasElement | null = null;
  private fallbackKey = '';
  private switchGeneration = 0;
  private requestedView: SceneViewId | null = null;
  private wanderStartedMs = Date.now();
  private travelPausedAtMs: number | null = null;
  private activePointers = new Set<number>();
  private travelRetryAfterMs = 0;
  private travelTimer: number | null = null;
  private initialLoadRetryTimer: number | null = null;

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
  private cachedArcsKey = '';
  private cachedSunArc: Array<{ az: number; alt: number }> = [];
  private cachedMoonArc: Array<{ az: number; alt: number }> = [];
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
      this.yawDeg = WINDOW_CENTERS[this.viewId];
    } else if (saved) {
      this.viewId = saved.viewId;
      this.yawDeg = saved.yawDeg;
      this.pitchDeg = saved.pitchDeg;
      this.zoom = saved.zoom;
    }

    this.width = Math.max(1, Math.round(opts.host.clientWidth || 800));
    this.height = Math.max(1, Math.round(opts.host.clientHeight || 420));
    this.dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    this.yawDeg = this.clampYawForView(this.yawDeg);
    this.currentCam = this.buildCamera();

    this.guides = new CelestialGuideOverlay(opts.host);

    // Initialize single-context WebGL2 renderer (or clean separate Canvas 2D fallback)
    this.renderer = createSkyWorldRenderer(this.glCanvas, this.ac.signal, (lost) => {
      this.contextLost = lost;
      if (this.posterImg) this.posterImg.hidden = !lost;
      if (!lost) {
        this.scheduler.invalidate(250);
      }
      this.emitUi(true);
    });
    if (!this.renderer) {
      this.mountFallback2d();
    }

    this.scheduler = new SkyFrameScheduler({
      prefersReducedMotion: this.prefersReducedMotion,
      qualityTier: 'auto',
      settledFps: 12,
      activeFps: 60,
      onFrame: (nowMs, _active) => this.renderFrame(nowMs),
      onQualityChange: (q) => {
        this.clock.setQualityTier(this.mapQualityToClock(q));
        // Automatic frame pacing should never swap out the painted scene
        // for its loading preview. Adjust the drawing buffer and cadence.
        this.syncSize();
        this.emitUi(true);
      },
    });

    // Keep automatic transitions out of an active gesture, including while
    // an asynchronously loaded panorama is waiting to be committed.
    this.livingCanvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button === 0) this.activePointers.add(e.pointerId);
    }, { capture: true, signal: this.ac.signal });
    const releasePointer = (e: PointerEvent) => this.activePointers.delete(e.pointerId);
    window.addEventListener('pointerup', releasePointer, { capture: true, signal: this.ac.signal });
    window.addEventListener('pointercancel', releasePointer, { capture: true, signal: this.ac.signal });
    this.livingCanvas.addEventListener('lostpointercapture', releasePointer, { signal: this.ac.signal });
    window.addEventListener('blur', () => this.activePointers.clear(), { signal: this.ac.signal });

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
          this.lastMotionFrameMs = performance.now();
          if (Math.abs(vy) > 0.2 || Math.abs(vp) > 0.2) this.scheduler.invalidate(900);
        },
        onCancelAnimation: () => {
          this.animPose = null;
          this.velYaw = 0;
          this.velPitch = 0;
        },
        onZoomStep: (mult) => {
          this.zoom = Math.max(this.currentCam.minZoom, Math.min(this.currentCam.maxZoom, this.zoom * mult));
          this.yawDeg = this.clampYawForView(this.yawDeg);
          this.scheduler.invalidate(250);
        },
        onResetZoom: () => {
          this.zoom = 1.0;
          this.yawDeg = this.clampYawForView(this.yawDeg);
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
        if (vis) {
          this.clock.resetFrameAnchor();
          this.scheduler.invalidate(0);
        }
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
    void this.loadInitialView();
    void this.loadSatellites();
    this.syncTravelTimer();
  }

  private mapQualityToClock(q: ResolvedQuality): ClockQualityTier {
    if (q === 'low') return 'low-power';
    if (q === 'high') return 'high-detail';
    return 'auto';
  }

  private clampYawForView(yaw: number): number {
    const cam = createRectilinearCamera(this.width, this.height, this.dpr, yaw, this.pitchDeg, this.zoom);
    return clampWindowYaw(this.viewId, yaw, cam.hFovDeg);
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
    this.yawDeg = this.clampYawForView(this.yawDeg);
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

  /** Load a complete matching pair before publishing either image or its view. */
  private async loadViewAssets(viewId: SceneViewId): Promise<{
    manifest: TownManifestJson;
    image: HTMLImageElement;
    mask: HTMLImageElement;
  }> {
    const res = await fetch(`/images/sunroom/windows/${viewId}.json`, { signal: this.ac.signal });
    if (!res.ok) throw new Error(`Panorama manifest failed: ${viewId}`);
    const manifest = (await res.json()) as TownManifestJson;
    if (manifest.viewId !== viewId) throw new Error(`Panorama view mismatch: ${viewId}`);
    const [image, mask] = await Promise.all([loadImg(manifest.albedo), loadImg(manifest.mask)]);
    return { manifest, image, mask };
  }

  private bindViewAssets(assets: { manifest: TownManifestJson; image: HTMLImageElement; mask: HTMLImageElement }): void {
    const { manifest, image, mask } = assets;
    const spec: PanoramaAtlasSpec = {
      azMinDeg: manifest.azMinDeg,
      azSpanDeg: manifest.azSpanDeg,
      wraps360: false,
      topAltDeg: manifest.topAltDeg,
      bottomAltDeg: manifest.bottomAltDeg,
      widthPx: manifest.widthPx,
      heightPx: manifest.heightPx,
    };
    this.renderer?.clearActiveTiles();
    this.renderer?.setAtlasImages(image, mask, spec);
    this.activeManifest = manifest;
    this.activeImage = image;
    this.fallbackSource = null;
    this.fallbackKey = '';
    if (this.posterImg) {
      this.posterImg.src = manifest.poster;
      this.posterImg.hidden = !this.contextLost;
    }
    this.clock.setObserver(this.viewId === 'bridge-study' ? HUBBARD_BRIDGE_OBSERVER : BRECKENRIDGE_TOWN_OBSERVER);
  }

  private async loadInitialView(): Promise<void> {
    const initialView = this.viewId;
    try {
      const assets = await this.loadViewAssets(initialView);
      if (this.disposed || this.viewId !== initialView || this.activeManifest) return;
      this.bindViewAssets(assets);
      if (this.travelMode === 'wander') {
        this.wanderStartedMs = Date.now();
        if (this.travelPausedAtMs !== null) this.travelPausedAtMs = this.wanderStartedMs;
      }
      this.scheduler.invalidate(250);
    } catch {
      if (this.disposed || this.viewId !== initialView || this.activeManifest) return;
      if (this.posterImg) this.posterImg.hidden = false;
      this.initialLoadRetryTimer = window.setTimeout(() => {
        this.initialLoadRetryTimer = null;
        if (!this.disposed && this.viewId === initialView && !this.activeManifest) void this.loadInitialView();
      }, 30_000);
    }
  }

  private async loadSatellites(): Promise<void> {
    try {
      const cat = await loadSatelliteCatalog();
      if (this.disposed) return;
      this.satellites = cat.satellites;
      this.issSource = cat.source;
      const iss = this.satellites.find((s) => s.category === 'iss') ?? FALLBACK_SATELLITES[0];
      void iss;
      this.issPasses = findUpcomingVisiblePasses(this.satellites, new Date(), BRECKENRIDGE_LAT, BRECKENRIDGE_LON, {
        hoursAhead: 48,
        issOnly: true,
        includeDaylightIss: true,
      });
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

  setTravelMode(mode: TravelMode): void {
    if (mode !== this.travelMode) {
      this.cancelPendingSwitch();
      this.wanderStartedMs = Date.now();
      if (this.travelPausedAtMs !== null) this.travelPausedAtMs = this.wanderStartedMs;
      this.travelRetryAfterMs = 0;
    }
    this.travelMode = mode;
    try { localStorage.setItem(TRAVEL_MODE_KEY, mode); } catch { /* Storage may be unavailable. */ }
    if (mode === 'stay') this.cancelPendingSwitch();
    this.syncTravelTimer();
    this.scheduler.invalidate(250);
    this.emitUi(true);
  }

  private syncTravelTimer(): void {
    if (this.travelTimer !== null) window.clearInterval(this.travelTimer);
    this.travelTimer = null;
    if (this.travelMode !== 'stay') {
      // Reduced-motion scenes have no ambient frames. Reevaluate travel
      // periodically without starting a continuous animation loop.
      this.travelTimer = window.setInterval(() => {
        if (!document.hidden && !this.scheduler.getStats().paused) this.scheduler.invalidate(0);
      }, 60_000);
    }
  }

  private cancelPendingSwitch(): void {
    this.switchGeneration++;
    this.requestedView = null;
    if (this.pendingSwitchTimer !== null) window.clearTimeout(this.pendingSwitchTimer);
    this.pendingSwitchTimer = null;
    this.host.classList.remove('is-view-dissolving');
  }

  /** Public navigation is a manual selection and leaves automatic travel. */
  switchView(next: SceneViewId, pose?: { yawDeg: number; pitchDeg: number; zoom?: number }): void {
    if (!isSceneViewId(next)) return;
    this.setTravelMode('stay');
    this.requestView(next, pose);
  }

  private requestView(next: SceneViewId, pose?: { yawDeg: number; pitchDeg: number; zoom?: number }, onCommit?: () => void, automatic = false): void {
    this.cancelPendingSwitch();
    const generation = this.switchGeneration;
    if (this.viewId === next) {
      this.animateTo(
        pose?.yawDeg ?? WINDOW_CENTERS[next],
        pose?.pitchDeg ?? ({ ranch: 3, homestead: 1, town: 4, 'bridge-study': 1 }[next]),
        pose?.zoom ?? 1
      );
      onCommit?.();
      return;
    }
    this.requestedView = next;
    void this.loadViewAssets(next).then((assets) => {
      if (this.disposed || generation !== this.switchGeneration) return;
      const blocked = () => this.activePointers.size > 0 || (automatic && this.scheduler.getStats().paused);
      const beginTransition = () => {
        this.pendingSwitchTimer = null;
        if (this.disposed || generation !== this.switchGeneration) return;
        if (blocked()) {
          this.pendingSwitchTimer = window.setTimeout(beginTransition, 100);
          return;
        }
        if (!this.prefersReducedMotion) this.host.classList.add('is-view-dissolving');
        this.pendingSwitchTimer = window.setTimeout(commit, this.prefersReducedMotion ? 0 : 180);
      };
      const commit = () => {
        this.pendingSwitchTimer = null;
        if (this.disposed || generation !== this.switchGeneration) return;
        if (blocked()) {
          this.host.classList.remove('is-view-dissolving');
          this.pendingSwitchTimer = window.setTimeout(beginTransition, 100);
          return;
        }
        this.viewId = next;
        this.zoom = pose?.zoom ?? 1;
        this.pitchDeg = pose?.pitchDeg ?? ({ ranch: 3, homestead: 1, town: 4, 'bridge-study': 1 }[next]);
        this.yawDeg = this.clampYawForView(pose?.yawDeg ?? WINDOW_CENTERS[next]);
        this.currentCam = this.buildCamera();
        this.animPose = null;
        this.velYaw = 0;
        this.velPitch = 0;
        this.events.clearActive();
        this.lastActiveEventId = null;
        this.speechBubble = null;
        this.bindViewAssets(assets);
        if (automatic && this.travelMode === 'wander') this.wanderStartedMs = Date.now();
        onCommit?.();
        // Draw the new atlas before revealing the stage.
        this.renderFrame(performance.now());
        this.requestedView = null;
        this.host.classList.remove('is-view-dissolving');
        this.scheduler.invalidate(350);
        this.emitUi(true);
      };
      beginTransition();
    }).catch(() => {
      if (generation !== this.switchGeneration || this.disposed) return;
      this.requestedView = null;
      this.travelRetryAfterMs = Date.now() + 30_000;
      this.host.classList.remove('is-view-dissolving');
    });
  }

  private updateTravel(utcMs: number, sunAltDeg: number, hour24: number): void {
    if (this.travelMode === 'stay' || this.requestedView || !this.activeManifest ||
      this.activePointers.size || this.scheduler.getStats().paused || Date.now() < this.travelRetryAfterMs) return;
    const time = this.travelMode === 'wander' ? Date.now() - this.wanderStartedMs : utcMs;
    const next = scheduledWindow(this.travelMode, time, sunAltDeg, hour24, this.viewId);
    if (next !== this.viewId) this.requestView(next, undefined, undefined, true);
  }

  goToPreset(presetId: string): void {
    const p = CAMERA_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    this.setTravelMode('stay');
    if (p.viewId !== this.viewId) {
      this.switchView(p.viewId, p);
      return;
    }
    this.animateTo(p.yawDeg, p.pitchDeg, 1.0);
  }

  aimAtAzAlt(azDeg: number, altDeg: number, zoom = 1.15): void {
    const targetView = windowForAzimuth(azDeg);
    const pitchDeg = Math.max(this.currentCam.minPitchDeg, Math.min(90, altDeg));
    if (targetView !== this.viewId && Math.abs((((this.clampYawForView(azDeg) - azDeg) % 360) + 540) % 360 - 180) > 1) {
      this.switchView(targetView, { yawDeg: azDeg, pitchDeg, zoom });
      return;
    }
    this.animateTo(azDeg, pitchDeg, zoom);
  }

  lookUp(): void {
    this.animateTo(this.yawDeg, 90, 1.0);
  }

  faceSun(): void {
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const sun = sunPosition(new Date(snap.utcMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    this.aimAtAzAlt(sun.azimuth, Math.max(2, sun.altitude), 1.0);
  }

  setZoom(nextZoom: number): void {
    this.animPose = null;
    this.zoom = Math.max(this.currentCam.minZoom, Math.min(this.currentCam.maxZoom, nextZoom));
    this.yawDeg = this.clampYawForView(this.yawDeg);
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
      this.aimAtAzAlt(focusAzDeg, Math.max(0, focusAltDeg), 1.15);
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

  /** Bounded "Watch the last light" time-lapse centered around today's real sunset (~12s). */
  watchLastLight(): void {
    const now = new Date();
    const parts = getZoneWallParts(now, BRECKENRIDGE_TZ);
    // Find today's real solar sunset crossing (`alt` crosses 0° descending) so July & December both work!
    const dayStartUtc = resolveLocalWallTimeToUtcMs(parts.year, parts.month, parts.day, 12, 0, 0, BRECKENRIDGE_TZ);
    let sunsetUtc = resolveLocalWallTimeToUtcMs(parts.year, parts.month, parts.day, 18, 0, 0, BRECKENRIDGE_TZ);
    let prevAlt = sunPosition(new Date(dayStartUtc), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
    for (let m = 5; m <= 660; m += 5) {
      const t = dayStartUtc + m * 60_000;
      const alt = sunPosition(new Date(t), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
      if (prevAlt >= -0.83 && alt < -0.83) {
        sunsetUtc = t;
        break;
      }
      prevAlt = alt;
    }
    this.timelapseFromUtcMs = sunsetUtc - 50 * 60_000;
    this.timelapseToUtcMs = sunsetUtc + 45 * 60_000;
    this.timelapseStartMs = performance.now();
    this.timelapseActive = true;
    const sunset = sunPosition(new Date(sunsetUtc), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    this.switchView('bridge-study', { yawDeg: sunset.azimuth, pitchDeg: 6, zoom: 1 });
    this.scheduler.invalidate(13_000);
    this.emitUi(true);
  }

  setPaused(paused: boolean): void {
    if (paused) {
      if (this.travelPausedAtMs === null) this.travelPausedAtMs = Date.now();
      this.clock.pause();
    } else {
      if (this.travelPausedAtMs !== null) {
        this.wanderStartedMs += Date.now() - this.travelPausedAtMs;
        this.travelPausedAtMs = null;
      }
      this.clock.resume();
    }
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
      if (this.viewId !== 'ranch') this.switchView('ranch', { yawDeg: 0, pitchDeg: 32 });
      else this.animateTo(0, 32, 1.0);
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
    const poses: Record<string, { view: SceneViewId; yawDeg: number; pitchDeg: number; zoom: number }> = {
      'b-comes-on': { view: 'town', yawDeg: 208, pitchDeg: 12, zoom: 1.15 },
      'last-warm-patch': { view: 'homestead', yawDeg: 90.7, pitchDeg: -8.5, zoom: 1.05 },
      'moth-duty': { view: 'homestead', yawDeg: 82.7, pitchDeg: -9.2, zoom: 1.05 },
      'wildlife-patrol': { view: 'homestead', yawDeg: 90.7, pitchDeg: -8.5, zoom: 1.05 },
      'scout-knows-road': { view: 'homestead', yawDeg: 90.7, pitchDeg: -8.5, zoom: 1.05 },
      'late-pickup': { view: 'town', yawDeg: 237, pitchDeg: 2, zoom: 1 },
      'light-still-on': { view: 'town', yawDeg: 234, pitchDeg: 4, zoom: 1.18 },
      'crossing-guard': { view: 'bridge-study', yawDeg: 290, pitchDeg: 1, zoom: 1 },
      'north-star-lesson': { view: 'ranch', yawDeg: 0, pitchDeg: 32.8, zoom: 1 },
    };
    const finish = () => {
      if (note.id === 'north-star-lesson') {
        this.polarisCheck = true;
        this.showSpeech(note.caption, 0, 32.8, 5500);
      } else if (note.id === 'make-a-wish') {
        this.spawnMeteor(this.yawDeg - 14, 34);
      }
      this.events.trigger(noteId, Date.now(), 9500);
      this.onDiscoveryNote?.(note);
      this.scheduler.invalidate(800);
    };
    const pose = poses[noteId];
    if (pose) {
      this.setTravelMode('stay');
      this.requestView(pose.view, pose, finish);
    } else {
      finish();
    }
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
    } else if (this.fallback2dCanvas && !this.renderer) {
      ctx.drawImage(this.fallback2dCanvas, 0, 0, out.width, out.height);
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
          this.showSpeech(this.mothResting ? 'Moth settled beside the warm glass.' : 'Moth lifted quietly into the breeze.', 82.7, -9.2);
          this.audio.playChime(523);
          this.scheduler.invalidate(400);
          return;
        }
        if (t.id === 'scout') {
          this.showSpeech('Scout gives one quiet tail thump.', 90.7, -8.5);
          this.audio.playChime(392);
          return;
        }
        if (t.id === 'theo') {
          this.showSpeech('Theo refuses to surrender the warm stone.', 87.9, -9.5);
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
    const motionDt = this.lastMotionFrameMs === null ? 1 / 60 :
      Math.max(0, Math.min(0.1, (nowPerfMs - this.lastMotionFrameMs) / 1000));
    this.lastMotionFrameMs = nowPerfMs;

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
      const dt = motionDt;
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

    this.yawDeg = this.clampYawForView(this.yawDeg);
    this.currentCam = this.buildCamera();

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
    this.updateTravel(snap.utcMs, sun.altitude, wallParts.hour);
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
    } else if (this.fallback2dCanvas) {
      this.renderFallback2d(sun.altitude);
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
        anchors: this.activeManifest?.anchors ?? DEFAULT_TOWN_ANCHORS,
        bridgeSpline: this.activeManifest?.bridgeSpline ?? DEFAULT_BRIDGE_SPLINE,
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
      const arcKey = `${Math.floor(snap.utcMs / 600_000)}`;
      if (arcKey !== this.cachedArcsKey) {
        this.cachedArcsKey = arcKey;
        const saList: Array<{ az: number; alt: number }> = [];
        const maList: Array<{ az: number; alt: number }> = [];
        for (let h = 0; h < 24; h += 0.5) {
          const dt = new Date(date.valueOf() + (h - 12) * 3600_000);
          const sa = sunPosition(dt, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
          const ma = moonPosition(dt, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
          if (sa.altitude > -1) saList.push({ az: sa.azimuth, alt: sa.altitude });
          if (ma.altitude > -1) maList.push({ az: ma.azimuth, alt: ma.altitude });
        }
        this.cachedSunArc = saList;
        this.cachedMoonArc = maList;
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
        sunArc: this.cachedSunArc,
        moonArc: this.cachedMoonArc,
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
      travelMode: this.travelMode,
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
            ? `${Math.round(this.weatherSnapshot.temperatureF)}°F · ${formatWmoLabel(this.weatherSnapshot.weatherCode)} · ${Math.round(this.weatherSnapshot.windSpeedMph)}\u00A0mph`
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

  private renderFallback2d(sunAltDeg: number): void {
    const c = this.fallback2dCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    const day = Math.max(0, Math.min(1, (sunAltDeg + 6) / 24));
    const gold = Math.max(0, Math.min(1, (sunAltDeg + 5) / 8)) * (1 - Math.max(0, Math.min(1, (sunAltDeg - 6) / 14)));
    const topR = Math.round(14 + day * 116 + gold * 56);
    const topG = Math.round(20 + day * 150 + gold * 16);
    const topB = Math.round(44 + day * 182 - gold * 24);
    const botR = Math.round(32 + day * 204 + gold * 48);
    const botG = Math.round(38 + day * 168 + gold * 14);
    const botB = Math.round(68 + day * 102 - gold * 18);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgb(${topR},${topG},${topB})`);
    grad.addColorStop(1, `rgb(${botR},${botG},${botB})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const img = this.activeImage;
    const manifest = this.activeManifest;
    if (!img || !manifest) return;
    if (this.posterImg) this.posterImg.hidden = true;

    // Reproject the bounded equirectangular image through the same camera rays
    // used by the WebGL renderer. A modest buffer keeps the fallback responsive.
    if (!this.fallbackSource) {
      const source = document.createElement('canvas');
      source.width = Math.min(1536, img.naturalWidth);
      source.height = Math.max(1, Math.round(source.width * img.naturalHeight / img.naturalWidth));
      const srcCtx = source.getContext('2d', { willReadFrequently: true });
      if (!srcCtx) return;
      srcCtx.drawImage(img, 0, 0, source.width, source.height);
      this.fallbackSource = srcCtx.getImageData(0, 0, source.width, source.height);
    }
    const rw = Math.max(1, Math.min(560, Math.round(w)));
    const rh = Math.max(1, Math.round(rw * h / w));
    if (!this.fallbackSurface || this.fallbackSurface.width !== rw || this.fallbackSurface.height !== rh) {
      this.fallbackSurface = document.createElement('canvas');
      this.fallbackSurface.width = rw;
      this.fallbackSurface.height = rh;
      this.fallbackPixels = new ImageData(rw, rh);
      this.fallbackKey = '';
    }
    const out = this.fallbackPixels;
    const surfaceCtx = this.fallbackSurface.getContext('2d');
    if (!out || !surfaceCtx) return;
    const cam = this.currentCam;
    const key = [this.viewId, cam.yawDeg, cam.pitchDeg, cam.zoom, rw, rh, Math.round(day * 100)].join(':');
    if (key !== this.fallbackKey) {
      this.fallbackKey = key;
      const src = this.fallbackSource;
      const d = out.data;
      d.fill(0);
      const rad = Math.PI / 180;
      for (let y = 0; y < rh; y++) {
        const cy = (0.5 - (y + 0.5) / rh) * cam.height / cam.focalPx;
        for (let x = 0; x < rw; x++) {
          const cx = ((x + 0.5) / rw - 0.5) * cam.width / cam.focalPx;
          const dx = cam.forward.x + cx * cam.right.x + cy * cam.up.x;
          const dy = cam.forward.y + cx * cam.right.y + cy * cam.up.y;
          const dz = cam.forward.z + cx * cam.right.z + cy * cam.up.z;
          const az = Math.atan2(dx, dz) / rad;
          const alt = Math.atan2(dy, Math.hypot(dx, dz)) / rad;
          const offset = ((az - manifest.azMinDeg) % 360 + 360) % 360;
          const v = (manifest.topAltDeg - alt) / (manifest.topAltDeg - manifest.bottomAltDeg);
          if (offset > manifest.azSpanDeg || v < 0) continue;
          const sx = Math.min(src.width - 1, Math.floor(offset / manifest.azSpanDeg * src.width));
          const sy = Math.min(src.height - 1, Math.floor(v * src.height));
          const si = (sy * src.width + sx) * 4;
          const di = (y * rw + x) * 4;
          const shade = 0.46 + day * 0.54;
          d[di] = src.data[si] * shade;
          d[di + 1] = src.data[si + 1] * shade;
          d[di + 2] = src.data[si + 2] * shade;
          d[di + 3] = src.data[si + 3];
        }
      }
      surfaceCtx.putImageData(out, 0, 0);
    }
    ctx.drawImage(this.fallbackSurface, 0, 0, w, h);
  }

  destroy(): void {
    this.disposed = true;
    if (this.initialLoadRetryTimer !== null) window.clearTimeout(this.initialLoadRetryTimer);
    this.initialLoadRetryTimer = null;
    if (this.travelTimer !== null) window.clearInterval(this.travelTimer);
    this.travelTimer = null;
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
    this.fallback2dCanvas?.remove();
    this.fallback2dCanvas = null;
    this.switchGeneration++;
    this.activeManifest = null;
    this.activeImage = null;
    this.fallbackSource = null;
    this.fallbackPixels = null;
    this.fallbackSurface = null;
  }
}
