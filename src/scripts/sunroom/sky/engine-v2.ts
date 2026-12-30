import { nextSunTransition, solarStudyRange } from './solar-study';
/**
 * Unified Breckenridge Sky Window Engine (v2) — Phases 4, 5, 6, 7 & 8.
 *
 * Orchestrates:
 * - WebGL2 atmosphere and a single flat landscape and mask for the active view
 * - Preloaded view transitions with fixed compositions
 * - Fresh Canvas 2D fallback element on WebGL2 unavailable (NEVER glCanvas.getContext('2d')!)
 * - Living Breckenridge overlay (windmill, Burch B, lantern/moth, Scout/Theo, traffic, fireflies, birds, meteor)
 * - Lazy on-demand Celestial Guide overlay (paths OFF by default, zero allocation when off!)
 * - Demand-driven SkyFrameScheduler (60/30 active, 12 calm settled, 0 paused/hidden/offscreen/reduced-motion)
 * - Pointer hit testing for scene discoveries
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
import { skyDate, skyNow } from '../../sky/visitor-clock';
import { projectPlanets, type PlanetId, type ProjectedPlanet } from '../../sky/planets';
import {
  FALLBACK_SATELLITES,
  findUpcomingVisiblePasses,
  getActiveSatelliteTracks,
  isEpochStale,
  loadSatelliteCatalog,
  type OrbitalElement,
  type SatelliteCatalogState,
  type SatelliteTrack,
  type VisiblePass,
} from '../../sky/satellites';
import { SceneClock, type QualityTier as ClockQualityTier, type SceneSnapshot } from '../../sky/scene-clock';
import { projectStarCatalog, type ProjectedConstellation, type ProjectedStar } from '../../sky/stars';
import {
  BreckenridgeWeatherClient,
  formatObservationAge,
  formatWmoLabel,
  type BreckenridgeWeatherSnapshot,
} from '../../sky/weather-client';
import { followTheo } from '../../theo/door';
import { SkyAmbientAudio } from './audio';
import { lookedUpFrom, paintingFrame, WINDOW_CENTERS, scheduledWindow, windowForAzimuth, type Painting, type TravelMode } from './windows';
import {
  azAltToDir,
  createRectilinearCamera,
  horizonPitchForRatio,
  projectDirection,
  screenToAzAlt,
  type RectilinearCamera,
} from './camera-v2';
import { CelestialGuideOverlay, type GuideFocusTarget } from './celestial-overlay';
import { FIELD_NOTES, QuietEventScheduler, type FieldNoteEntry } from './events';
import type { InteractionSurfaceMode } from './input';
import {
  anchorsForView,
  CAMERA_PRESETS,
  compassLabelFromYaw,
  resolveSceneCaption,
  type SceneViewId,
} from './landmarks';
import {
  LANDSCAPE_DETAILS,
  LivingBreckenridgeLayer,
  type LivingMeteor,
} from './living-v2';
import {
  createSkyWorldRenderer,
  type PanoramaAtlasSpec,
  type SkyWorldRenderer,
} from './renderer-v2';
import { SkyFrameScheduler, type QualityTier, type ResolvedQuality } from './scheduler';
import { computeSkyLighting, gmstRadians, resolveSkyWeather, type ResolvedSkyWeather } from './types';

export interface SavedChairView {
  viewId: SceneViewId;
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
  pendingView: SceneViewId | null;
  minutesLocal: number;
  travelMode: TravelMode;
  yawDeg: number;
  pitchDeg: number;
  zoom: number;
  compassLabel: string;
  sceneCaption: string;
  timeMode: 'live' | 'preview' | 'light-study' | 'paused';
  localTimeText: string;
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
  isLookingUp: boolean;
  audioEnabled: boolean;
  paused: boolean;
  qualityTier: QualityTier;
  resolvedQuality: ResolvedQuality;
  hasSavedChair: boolean;
  timelapseActive: boolean;
  timelapseKind: 'sunrise' | 'sunset' | null;
  usingFallback2d: boolean;
  contextLost: boolean;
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
  /** Shown when there is no `initialView` and no saved chair. */
  defaultView?: SceneViewId;
  onViewError?: (view: SceneViewId) => void;
  onUiUpdate: (snap: SkyEngineUiSnapshot) => void;
  onDiscoveryNote?: (note: FieldNoteEntry) => void;
}

interface TownManifestJson {
  version: string;
  horizon: number;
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
}

interface ViewAssets {
  readonly manifest: TownManifestJson;
  readonly image: HTMLImageElement;
  readonly mask: HTMLImageElement;
}

type Rect = Omit<Painting, 'opacity'>;

/** One exact frame of the homepage's day. */
export interface DayPose {
  readonly view: SceneViewId;
  readonly utcMs: number;
  /** 0 looks at the horizon, 1 looks 58 degrees up. */
  readonly lookUp: number;
  /** Compass heading, for turning from one place to the next. */
  readonly yawDeg: number;
  /** The painting at rest, in stage pixels, and how far it has dropped. */
  readonly frame: Rect;
  readonly drop: number;
  readonly weather: ResolvedSkyWeather;
  /** How far the clouds have blown, so they race when the hours do. */
  readonly cloudShift: number;
}

/** Lets a page built around the window decide where its paintings go, and take it over while scrolling. */
export interface Director {
  /** Where the painting sits when nobody is looking up. */
  frame(view: SceneViewId, width: number, height: number): Rect;
  /** Asked before every frame. A pose is shown as is; null leaves the window to its own controls. */
  pose(nowMs: number): DayPose | null;
  /** Where the controls have put the painting, on frames without a pose. */
  onPainting(painting: Painting, view: SceneViewId): void;
  /** The controls picked another place. Call `swap` once the old one is out of sight. */
  change(swap: () => void, to: SceneViewId): void;
  /** Cancels any in-flight switch swing started by `change`. */
  cancel?(): void;
}

const SAVED_CHAIR_KEY = 'tomfoolery:sky-chair-windows';
const TRAVEL_MODE_KEY = 'tomfoolery:sky-travel-mode';
const VIEW_IDS: readonly SceneViewId[] = ['ranch', 'homestead', 'town', 'bridge-study'];
const VIEW_DISPLAY_NAMES: Readonly<Record<SceneViewId, string>> = {
  ranch: 'Ranch',
  homestead: 'Homestead',
  town: 'Downtown',
  'bridge-study': 'Hubbard Creek',
};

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

function readSavedChair(): SavedChairView | null {
  try {
    const raw = localStorage.getItem(SAVED_CHAIR_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<SavedChairView>;
    if (!isSceneViewId(p.viewId)) return null;
    return { viewId: p.viewId };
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

function weatherOf({ weather }: SceneSnapshot): ResolvedSkyWeather {
  return resolveSkyWeather(weather && {
    cloudCover: weather.cloudCover,
    weatherCode: weather.weatherCode,
    windSpeedMph: weather.windSpeedMph,
    windDirectionDeg: weather.windDirectionDeg,
    temperatureF: weather.temperatureF ?? 70,
    isOffline: weather.isStale,
  });
}

function atlasSpec(manifest: TownManifestJson): PanoramaAtlasSpec {
  return {
    azMinDeg: manifest.azMinDeg,
    azSpanDeg: manifest.azSpanDeg,
    wraps360: false,
    topAltDeg: manifest.topAltDeg,
    bottomAltDeg: manifest.bottomAltDeg,
    widthPx: manifest.widthPx,
    heightPx: manifest.heightPx,
  };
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
  for (let i = 0; i <= 48; i++) {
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
  private readonly onViewError?: (view: SceneViewId) => void;
  private readonly host: HTMLElement;
  private readonly glCanvas: HTMLCanvasElement;
  private readonly livingCanvas: HTMLCanvasElement;
  private readonly posterImg: HTMLImageElement | null;
  private readonly onUiUpdate: SkyEngineOptions['onUiUpdate'];
  private readonly onDiscoveryNote?: SkyEngineOptions['onDiscoveryNote'];

  private readonly ac = new AbortController();
  private readonly clock = new SceneClock({ observer: BRECKENRIDGE_TOWN_OBSERVER, toSky: skyNow });
  private readonly living = new LivingBreckenridgeLayer();
  private readonly guides: CelestialGuideOverlay;
  private readonly audio = new SkyAmbientAudio(() => this.emitUi(true));
  private readonly events = new QuietEventScheduler(75_000);
  private readonly scheduler: SkyFrameScheduler;
  private readonly weatherClient: BreckenridgeWeatherClient;

  private renderer: SkyWorldRenderer | null = null;
  private fallback2dCanvas: HTMLCanvasElement | null = null;
  private fallbackShadeCanvas: HTMLCanvasElement | null = null;
  private fallback2dDrawn = false;
  private pendingSwitchTimer: number | null = null;
  private readonly cleanupTimers = new Set<number>();
  private surfaceMode: InteractionSurfaceMode;

  private viewId: SceneViewId = 'town';
  private travelMode: TravelMode = readTravelMode();
  private yawDeg = WINDOW_CENTERS.town;
  private pitchDeg = 4;
  private zoom = 1.0;

  private width = 800;
  private height = 420;
  private dpr = 1;
  private currentCam: RectilinearCamera;

  private activeManifest: TownManifestJson | null = null;
  private readonly loading = new Map<SceneViewId, Promise<ViewAssets>>();
  private readonly loaded = new Map<SceneViewId, ViewAssets>();
  private onStage: SceneViewId | null = null;
  private director: Director | null = null;
  private maxDpr = 2;
  private switchGeneration = 0;
  private requestedView: SceneViewId | null = null;
  private wanderStartedMs = Date.now();
  private travelPausedAtMs: number | null = null;
  private travelRetryAfterMs = 0;
  private travelTimer: number | null = null;
  private initialLoadRetryTimer: number | null = null;

  private prefersReducedMotion = false;
  private pathsEnabled = false; // Paths strictly OFF by default per DESIGN.md & spec!
  private polarisCheck = false;
  private lookUpTarget = 0; // 0 = horizon landscape, 1 = stargazing sky tilt
  private lookUpMix = 0;
  private lookUpAnimStartMs = 0;
  private lookUpAnimFrom = 0;
  private mothResting = false;
  private neonTappedAtMs = 0;
  private konamiFireflyUntilMs = 0;
  private meteor: LivingMeteor | null = null;
  /** When the sky next drops a star on its own. */
  private nextMeteorMs = 0;
  private speechBubble: { text: string; uv?: readonly [number, number]; azDeg?: number; altDeg?: number; untilMs: number; chip?: string } | null = null;
  private hoveredText: string | null = null;
  private lastActiveEventId: string | null = null;

  private weatherSnapshot: BreckenridgeWeatherSnapshot | null = null;
  private weatherIsOffline = false;
  private tonightDataRequested = false;
  private satellitesStarted = false;
  private satellites: readonly OrbitalElement[] = FALLBACK_SATELLITES;
  private issSource: SatelliteCatalogState['source'] = 'fallback';
  private issPasses: VisiblePass[] = [];
  private cachedPlanetsKey = '';
  private cachedPlanets: ReadonlyArray<{ planet: ProjectedPlanet; utcMs: number; localLabel: string }> = [];
  private cachedWallPartsMinute = -1;
  private cachedWallParts: ReturnType<typeof getZoneWallParts> | null = null;
  private lastAudioSyncMs = 0;
  private lastAudioKey = '';
  private cachedStarsKey = '';
  private cachedStars: { stars: ProjectedStar[]; constellations: ProjectedConstellation[] } = {
    stars: [],
    constellations: [],
  };
  private cachedGuidePlanetsKey = '';
  private cachedGuidePlanets: ProjectedPlanet[] = [];
  private cachedSatTracksKey = '';
  private cachedSatTracks: SatelliteTrack[] = [];
  private cachedArcsKey = '';
  private cachedSunArcs: Array<Array<{ az: number; alt: number }>> = [];
  private cachedMoonArcs: Array<Array<{ az: number; alt: number }>> = [];
  private focusTarget: GuideFocusTarget | null = null;
  private cachedNextEventText = '';
  private cachedNextEventMinute = -1;
  private timelapseActive = false;
  private timelapseKind: 'sunrise' | 'sunset' | null = null;
  private timelapseStartMs = 0;
  private timelapsePausedAtMs: number | null = null;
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
    this.onViewError = opts.onViewError;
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
          this.syncTravelTimer();
          this.scheduler.setReducedMotion(e.matches);
          this.scheduler.invalidate(0);
        },
        { signal: this.ac.signal }
      );
    }

    // Remember only the selected scene. Its composition is always fixed.
    const saved = readSavedChair();
    if (opts.initialView) this.travelMode = 'stay';
    this.viewId = opts.initialView ?? saved?.viewId ?? opts.defaultView ?? 'town';
    this.yawDeg = WINDOW_CENTERS[this.viewId];
    this.zoom = 1;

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

    // Scene interaction uses native clicks and pointer movement without camera gestures.
    const pointerPosition = (e: MouseEvent) => {
      const rect = this.livingCanvas.getBoundingClientRect();
      return { x: (e.clientX - rect.left) * this.width / rect.width, y: (e.clientY - rect.top) * this.height / rect.height };
    };
    this.livingCanvas.addEventListener('pointermove', (e) => {
      const { x, y } = pointerPosition(e);
      this.handleHover(x, y);
    }, { signal: this.ac.signal });
    this.livingCanvas.addEventListener('pointerleave', () => this.handleHover(null, null), { signal: this.ac.signal });
    this.livingCanvas.addEventListener('click', (e) => {
      const { x, y } = pointerPosition(e);
      this.handlePrimaryClick(x, y);
    }, { signal: this.ac.signal });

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
            if (this.viewId !== 'homestead') this.switchView('homestead');
            this.showSpeech('Extra fireflies out over the homestead yard tonight.', { uv: LANDSCAPE_DETAILS.homestead.pets }, 4800);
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
          void this.weatherClient.fetchNow(false);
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
          if (hit) {
            this.clock.resetFrameAnchor();
            this.scheduler.invalidate(0);
          }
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

    // Kick off non-blocking manifests & weather; tonight/satellite data loads lazily on demand.
    this.weatherClient.start();
    window.addEventListener(
      'online',
      () => {
        void this.weatherClient.fetchNow(false);
      },
      { signal: this.ac.signal }
    );
    void this.loadInitialView();
    this.syncTravelTimer();
  }

  private mapQualityToClock(q: ResolvedQuality): ClockQualityTier {
    if (q === 'low') return 'low-power';
    if (q === 'high') return 'high-detail';
    return 'auto';
  }

  private restFrame(view: SceneViewId): Rect {
    return this.director?.frame(view, this.width, this.height) ?? paintingFrame(this.width, this.height, view);
  }

  private aim(view: SceneViewId, frame: Rect, lookUp: number, yawDeg: number): RectilinearCamera {
    // The sky meets each painted skyline even when wide displays crop the foreground.
    const horizon = this.loaded.get(view)?.manifest.horizon ?? 0.53;
    const screenHorizon = (frame.y + horizon * frame.h) / this.height;
    const base = createRectilinearCamera(this.width, this.height, this.dpr, yawDeg, 0, 1);
    const horizonPitch = horizonPitchForRatio(this.height, base.baseVFovDeg, screenHorizon);
    // 58° aligns with resolveSceneCaption()'s Overhead threshold while framing constellations & Polaris cleanly.
    const pitch = lookUp >= 1 ? 58 : horizonPitch + lookUp * (58 - horizonPitch);
    return createRectilinearCamera(this.width, this.height, this.dpr, yawDeg, pitch, 1);
  }

  private buildCamera(): RectilinearCamera {
    const camera = this.aim(this.viewId, this.restFrame(this.viewId), this.lookUpMix, WINDOW_CENTERS[this.viewId]);
    this.yawDeg = WINDOW_CENTERS[this.viewId];
    this.pitchDeg = camera.pitchDeg;
    this.zoom = 1;
    return camera;
  }

  /** Hands framing, and any frame it wants, to the page around the window. */
  setDirector(director: Director | null, maxDpr = 2): void {
    this.director = director;
    this.maxDpr = maxDpr;
    this.syncSize();
  }

  get view(): SceneViewId {
    return this.viewId;
  }

  /** Whether this place can be drawn right now. Until then, or without WebGL, a page has its own pictures. */
  shows(viewId: SceneViewId): boolean {
    return this.renderer !== null && !this.contextLost && this.loaded.has(viewId);
  }

  /** What the window's own controls have it showing: the instant, now or previewed, and its weather. */
  get showing(): { utcMs: number; weather: ResolvedSkyWeather; lookUp: number } {
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    return { utcMs: snap.utcMs, weather: weatherOf(snap), lookUp: this.lookUpMix };
  }

  /** Draws again soon, and keeps drawing at full speed for a while. */
  wake(ms = 0): void {
    this.scheduler.invalidate(ms);
  }

  private syncSize(): void {
    const w = Math.max(1, Math.round(this.host.clientWidth || 800));
    const h = Math.max(1, Math.round(this.host.clientHeight || 420));
    const rq = this.scheduler.getStats().resolvedQuality;
    const dprCap = rq === 'low' ? 1 : rq === 'medium' ? 1.5 : 2;
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, dprCap, this.maxDpr);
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

  /** Load a complete matching pair before publishing either image or its view. */
  private loadViewAssets(viewId: SceneViewId): Promise<ViewAssets> {
    const started = this.loading.get(viewId);
    if (started) return started;
    const load = (async () => {
      const res = await fetch(`/images/sunroom/windows/${viewId}.json`, { signal: this.ac.signal });
      if (!res.ok) throw new Error(`Panorama manifest failed: ${viewId}`);
      const manifest = (await res.json()) as TownManifestJson;
      if (manifest.viewId !== viewId) throw new Error(`Panorama view mismatch: ${viewId}`);
      const [image, mask] = await Promise.all([loadImg(manifest.albedo), loadImg(manifest.mask)]);
      const assets = { manifest, image, mask };
      this.loaded.set(viewId, assets);
      return assets;
    })();
    this.loading.set(viewId, load);
    load.catch(() => this.loading.delete(viewId));
    return load;
  }

  /** Gets a painting onto the graphics card before it is needed. */
  async preload(viewId: SceneViewId): Promise<void> {
    try {
      const { manifest, image, mask } = await this.loadViewAssets(viewId);
      await Promise.allSettled([image.decode(), mask.decode()]);
      if (!this.disposed) this.renderer?.prepareAtlas(viewId, image, mask, atlasSpec(manifest));
      this.scheduler.invalidate(0);
    } catch {
      // Not there yet. The next look at this place asks again.
    }
  }

  /** Puts a place's painting on stage. False while it is still loading. */
  private showPainting(viewId: SceneViewId): boolean {
    if (this.onStage === viewId) return true;
    const assets = this.loaded.get(viewId);
    if (!assets) return false;
    this.renderer?.setAtlasImages(viewId, assets.image, assets.mask, atlasSpec(assets.manifest));
    this.onStage = viewId;
    return true;
  }

  private bindViewAssets({ manifest }: ViewAssets): void {
    this.showPainting(manifest.viewId);
    this.activeManifest = manifest;
    this.currentCam = this.buildCamera();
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
      this.emitUi(true);
    } catch {
      if (this.disposed || this.viewId !== initialView || this.activeManifest) return;
      if (this.posterImg) this.posterImg.hidden = false;
      if (!this.requestedView) this.onViewError?.(initialView);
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
      this.cachedSatTracksKey = '';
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
    if (this.travelMode !== 'stay' || this.prefersReducedMotion) {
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
    this.director?.cancel?.();
    this.host.classList.remove('is-view-dissolving');
  }

  /** Public navigation is a manual selection and leaves automatic travel. */
  switchView(next: SceneViewId, _pose?: { yawDeg: number; pitchDeg: number; zoom?: number }): void {
    if (!isSceneViewId(next)) return;
    this.setTravelMode('stay');
    this.requestView(next);
  }

  private requestView(next: SceneViewId, onCommit?: () => void, automatic = false): void {
    this.cancelPendingSwitch();
    const generation = this.switchGeneration;
    if (this.viewId === next && this.activeManifest) {
      onCommit?.();
      return;
    }
    this.requestedView = next;
    this.emitUi(true);
    void this.loadViewAssets(next).then((assets) => {
      if (this.disposed || generation !== this.switchGeneration) return;
      const blocked = () => automatic && this.scheduler.getStats().paused;
      const beginTransition = () => {
        this.pendingSwitchTimer = null;
        if (this.disposed || generation !== this.switchGeneration) return;
        if (blocked()) {
          this.pendingSwitchTimer = window.setTimeout(beginTransition, 100);
          return;
        }
        if (this.director && !this.prefersReducedMotion) {
          this.director.change(commit, next);
          this.scheduler.invalidate(100);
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
        if (next !== 'ranch' && this.polarisCheck) this.polarisCheck = false;
        this.lookUpTarget = 0;
        this.lookUpMix = 0;
        this.currentCam = this.buildCamera();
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
      if (next === 'ranch' && this.polarisCheck) this.polarisCheck = false;
      this.requestedView = null;
      this.travelRetryAfterMs = Date.now() + 30_000;
      this.emitUi(true);
      if (!automatic) this.onViewError?.(next);
      this.host.classList.remove('is-view-dissolving');
    });
  }

  private updateTravel(utcMs: number, sunAltDeg: number, hour24: number): void {
    if (this.travelMode === 'stay' || this.requestedView || !this.activeManifest ||
      this.scheduler.getStats().paused || Date.now() < this.travelRetryAfterMs) return;
    const time = this.travelMode === 'wander' ? Date.now() - this.wanderStartedMs : utcMs;
    const next = scheduledWindow(this.travelMode, time, sunAltDeg, hour24, this.viewId);
    if (next !== this.viewId) this.requestView(next, undefined, true);
  }

  goToPreset(presetId: string): void {
    const preset = CAMERA_PRESETS.find((x) => x.id === presetId);
    if (preset) this.switchView(preset.viewId);
  }

  // Existing navigation controls can select a scene without moving its composition.
  aimAtAzAlt(azDeg: number, altDeg: number, _zoom = 1): void {
    const targetView = windowForAzimuth(azDeg);
    const wantLookUp = altDeg > 28 ? Math.min(1, Math.max(0.55, (altDeg - 14) / 42)) : 0;
    if (this.viewId === targetView && this.activeManifest) {
      this.setTravelMode('stay');
      this.setLookUpLevel(wantLookUp);
      return;
    }
    this.setTravelMode('stay');
    this.requestView(targetView, () => {
      if (wantLookUp > 0) this.setLookUpLevel(wantLookUp);
    });
  }

  setLookUpLevel(level: number): void {
    const clamped = Math.max(0, Math.min(1, level));
    if (clamped === 0 && this.polarisCheck) this.polarisCheck = false;
    this.lookUpTarget = clamped;
    if (this.prefersReducedMotion) {
      this.lookUpMix = clamped;
      this.currentCam = this.buildCamera();
      this.scheduler.invalidate(80);
    } else {
      this.lookUpAnimFrom = this.lookUpMix;
      this.lookUpAnimStartMs = performance.now();
      this.scheduler.invalidate(750);
    }
    this.emitUi(true);
  }

  setLookUp(enabled: boolean): void {
    this.setLookUpLevel(enabled ? 1 : 0);
  }

  toggleLookUp(): void {
    this.setLookUp(this.lookUpTarget < 0.5);
  }

  lookUp(): void {
    this.toggleLookUp();
  }

  faceSun(): void {
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const sun = sunPosition(new Date(snap.utcMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    this.aimAtAzAlt(sun.azimuth, sun.altitude);
  }

  setZoom(_nextZoom: number): void {}

  setPreviewMinutes(minutesFromMidnight: number): void {
    const nowParts = getZoneWallParts(skyDate(), BRECKENRIDGE_TZ);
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
    this.timelapseKind = null;
    this.focusTarget = null;
    this.previewExactInstant(utcMs);
  }

  previewExactInstant(utcMs: number, focusAzDeg?: number, focusAltDeg?: number, focusLabel?: string): void {
    this.timelapseActive = false;
    this.timelapseKind = null;
    if (this.travelPausedAtMs !== null) this.setPaused(false);
    this.clock.setPreviewInstant(utcMs, false);
    if (focusAzDeg !== undefined && focusAltDeg !== undefined) {
      this.focusTarget = focusLabel ? { label: focusLabel, azDeg: focusAzDeg, altDeg: focusAltDeg } : null;
      this.aimAtAzAlt(focusAzDeg, Math.max(0, focusAltDeg), 1.15);
    } else {
      this.focusTarget = null;
    }
    this.scheduler.invalidate(350);
    this.emitUi(true);
  }

  returnToLive(): void {
    this.timelapseActive = false;
    this.timelapseKind = null;
    this.focusTarget = null;
    if (this.travelPausedAtMs !== null) this.setPaused(false);
    this.clock.returnToLive();
    this.scheduler.invalidate(350);
    this.emitUi(true);
  }

  watchLight(kind: 'sunrise' | 'sunset'): void {
    const { from, to } = solarStudyRange(skyNow(), kind);
    const targetView: SceneViewId = kind === 'sunrise' ? 'homestead' : 'bridge-study';
    this.cancelPendingSwitch();
    this.timelapseActive = false;
    this.timelapseKind = null;
    this.setPaused(false);
    this.focusTarget = null;
    const startStudy = () => {
      this.setLookUpLevel(0);
      if (this.prefersReducedMotion) {
        this.previewExactInstant(kind === 'sunrise' ? from + 45 * 60_000 : from + 50 * 60_000);
        return;
      }
      this.timelapseFromUtcMs = from;
      this.timelapseToUtcMs = to;
      this.timelapseStartMs = performance.now();
      this.clock.setPreviewInstant(from, false);
      this.timelapseActive = true;
      this.timelapseKind = kind;
      this.scheduler.invalidate(13_000);
      this.emitUi(true);
    };
    if (this.viewId !== targetView) {
      this.setTravelMode('stay');
      this.requestView(targetView, startStudy);
    } else {
      startStudy();
    }
  }

  setPaused(paused: boolean): void {
    if (paused) {
      if (this.timelapseActive) this.timelapsePausedAtMs ??= performance.now();
      if (this.travelPausedAtMs === null) this.travelPausedAtMs = Date.now();
      this.clock.pause();
    } else {
      if (this.travelPausedAtMs !== null) {
        this.wanderStartedMs += Date.now() - this.travelPausedAtMs;
        this.travelPausedAtMs = null;
      }
      if (this.timelapsePausedAtMs !== null) {
        if (this.timelapseActive) {
          this.timelapseStartMs += performance.now() - this.timelapsePausedAtMs;
        }
        this.timelapsePausedAtMs = null;
      }
      this.clock.resume();
    }
    this.scheduler.setPaused(paused);
    if (!paused && this.timelapseActive) this.scheduler.invalidate(13_000);
    this.emitUi(true);
  }

  private startTonightData(): boolean {
    const firstRequest = !this.tonightDataRequested;
    this.tonightDataRequested = true;
    if (!this.satellitesStarted) {
      this.satellitesStarted = true;
      void this.loadSatellites();
    }
    const pKey = String(Math.floor(Date.now() / 600_000));
    return firstRequest || pKey !== this.cachedPlanetsKey;
  }

  ensureTonightData(): void {
    if (this.startTonightData()) this.emitUi(true);
  }

  setPathsEnabled(enabled: boolean): void {
    this.pathsEnabled = enabled;
    if (enabled) this.startTonightData();
    this.scheduler.invalidate(80);
    this.emitUi(true);
  }

  setPolarisCheck(enabled: boolean): void {
    this.polarisCheck = enabled;
    if (enabled) {
      // If it's currently daylight, preview tonight's dark sky so Polaris & Big Dipper are actually visible!
      const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
      const sunAlt = sunPosition(new Date(snap.utcMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
      if (sunAlt > -6) {
        const { to } = solarStudyRange(skyNow(), 'sunset');
        this.timelapseActive = false;
        this.timelapseKind = null;
        this.clock.setPreviewInstant(to + 40 * 60_000, false);
      }
      const tiltForPolaris = () => {
        if (this.polarisCheck) this.setLookUpLevel(0.65);
      };
      if (this.viewId !== 'ranch') {
        this.setTravelMode('stay');
        this.requestView('ranch', tiltForPolaris);
      } else {
        tiltForPolaris();
      }
    } else {
      if (this.requestedView === 'ranch') this.cancelPendingSwitch();
      if (this.lookUpTarget > 0) this.setLookUpLevel(0);
    }
    this.scheduler.invalidate(180);
    this.emitUi(true);
  }

  setAudioEnabled(enabled: boolean): boolean {
    const res = this.audio.setEnabled(enabled);
    if (res) this.syncAudioMix(undefined, undefined, undefined, true);
    this.emitUi(true);
    return res;
  }

  setQualityTier(tier: QualityTier): void {
    this.scheduler.setQualityTier(tier);
    this.syncSize();
    this.emitUi(true);
  }

  rememberChair(): boolean {
    const ok = writeSavedChair({ viewId: this.viewId });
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
    // Derive target view dynamically from anchorsForView() so every location note (incl. Still water) resolves cleanly.
    const view = note.anchorId
      ? VIEW_IDS.find((id) => anchorsForView(id).some((a) => a.id === note.anchorId))
      : undefined;
    // Preview dark sky automatically when the visitor deliberately clicks a night-only discovery during daylight.
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const sunAlt = sunPosition(new Date(snap.utcMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
    const isNightNote = note.id === 'make-a-wish' || note.id === 'moth-duty' || note.id === 'b-comes-on' || note.id === 'wildlife-patrol';
    if (isNightNote && sunAlt > -3) {
      const { to } = solarStudyRange(skyNow(), 'sunset');
      this.timelapseActive = false;
      this.timelapseKind = null;
      const offsetMs = note.id === 'b-comes-on' ? 0 : 45 * 60_000;
      this.clock.setPreviewInstant(to + offsetMs, false);
    }
    const finish = () => {
      if (note.id === 'north-star-lesson') {
        this.showSpeech(note.caption, { uv: LANDSCAPE_DETAILS.windmill.hub }, 5200);
      } else if (note.id === 'make-a-wish') {
        this.setLookUpLevel(0.82);
        this.spawnMeteor(this.yawDeg - 14, 38);
      } else if (note.id === 'b-comes-on' || note.id === 'light-still-on') {
        this.showSpeech(note.caption, { uv: LANDSCAPE_DETAILS.burch.center }, 5200);
      } else if (note.id === 'late-pickup') {
        this.showSpeech(note.caption, { uv: [1003 / 1672, 440 / 940] }, 5200);
      } else if (note.id === 'last-warm-patch' || note.id === 'scout-knows-road' || note.id === 'wildlife-patrol') {
        this.showSpeech(note.caption, { uv: LANDSCAPE_DETAILS.homestead.pets }, 5200);
      } else if (note.id === 'moth-duty') {
        this.showSpeech(note.caption, { uv: LANDSCAPE_DETAILS.homestead.lantern }, 5200);
      } else if (note.id === 'crossing-guard' || note.id === 'seasonal-ground') {
        this.showSpeech(note.caption, { uv: [0.62, 0.62] }, 5200);
      }
      this.events.trigger(noteId, Date.now(), 9500);
      this.onDiscoveryNote?.(note);
      this.scheduler.invalidate(800);
    };
    if (view) {
      this.setTravelMode('stay');
      this.requestView(view, finish);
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
    if (!this.contextLost && this.renderer && this.glCanvas.width > 0 && this.glCanvas.height > 0) {
      ctx.drawImage(this.glCanvas, 0, 0);
    } else if (this.fallback2dCanvas && !this.renderer) {
      ctx.drawImage(this.fallback2dCanvas, 0, 0, out.width, out.height);
    } else if (this.posterImg?.complete && this.posterImg.naturalWidth > 0) {
      ctx.drawImage(this.posterImg, 0, 0, out.width, out.height);
    }
    ctx.drawImage(this.livingCanvas, 0, 0);
    const guideCanvas = this.host.querySelector<HTMLCanvasElement>('.sky-window__guide-canvas');
    if (guideCanvas && guideCanvas.width > 0 && guideCanvas.height > 0) {
      ctx.drawImage(guideCanvas, 0, 0, out.width, out.height);
    }

    // Subtle postcard footer credit strip with Breckenridge local date & honest source label
    const barH = Math.max(36, Math.round(out.height * 0.06));
    ctx.fillStyle = 'rgba(14, 19, 29, 0.80)';
    ctx.fillRect(0, out.height - barH, out.width, barH);
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const parts = getZoneWallParts(new Date(snap.utcMs), BRECKENRIDGE_TZ);
    const localDate = `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
    const placeLabel = this.lookUpTarget >= 0.5
      ? `${VIEW_DISPLAY_NAMES[this.viewId]} · Overhead Sky`
      : VIEW_DISPLAY_NAMES[this.viewId];
    const sourceSuffix = !snap.isLiveDataAllowed
      ? ' · Light study preview'
      : this.weatherSnapshot
        ? ' · Weather by Open-Meteo'
        : '';
    const text = `${placeLabel} · Breckenridge, TX · ${localDate} ${formatLocalTime(snap.utcMs)}${sourceSuffix} · tommuncie.com`;
    ctx.fillStyle = '#f6efe0';
    ctx.font = `500 ${Math.max(12, Math.round(barH * 0.36))}px "Overpass Variable", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 20, out.height - barH * 0.5, Math.max(80, out.width - 40));

    return new Promise((resolve) => out.toBlob((blob) => resolve(blob), 'image/png'));
  }

  private scheduleCleanupRedraw(durationMs: number): void {
    if (!this.scheduler.getStats().paused && !this.prefersReducedMotion) return;
    const id = window.setTimeout(() => {
      this.cleanupTimers.delete(id);
      if (!this.disposed) this.scheduler.invalidate(0);
    }, durationMs + 50);
    this.cleanupTimers.add(id);
  }

  private getCachedWallParts(date: Date): ReturnType<typeof getZoneWallParts> {
    const min = Math.floor(date.valueOf() / 60_000);
    if (min !== this.cachedWallPartsMinute || !this.cachedWallParts) {
      this.cachedWallPartsMinute = min;
      this.cachedWallParts = getZoneWallParts(date, BRECKENRIDGE_TZ);
    }
    return this.cachedWallParts;
  }

  private showSpeech(
    text: string,
    anchor: { uv?: readonly [number, number]; azDeg?: number; altDeg?: number },
    durationMs = 4200
  ): void {
    this.speechBubble = { text, uv: anchor.uv, azDeg: anchor.azDeg, altDeg: anchor.altDeg, untilMs: Date.now() + durationMs };
    this.scheduler.invalidate(durationMs + 200);
    this.scheduleCleanupRedraw(durationMs);
  }

  private spawnMeteor(azDeg: number, altDeg: number): void {
    const durationMs = this.prefersReducedMotion ? 1600 : 1250;
    this.meteor = {
      startAz: azDeg,
      startAlt: Math.min(72, Math.max(12, altDeg)),
      endAz: azDeg + 22,
      endAlt: Math.max(6, altDeg - 14),
      startedAtMs: Date.now(),
      durationMs,
    };
    this.scheduler.invalidate(1800);
    this.scheduleCleanupRedraw(durationMs);
  }

  private handleHover(x: number | null, y: number | null): void {
    if (x === null || y === null) {
      if (this.hoveredText !== null) {
        this.livingCanvas.classList.remove('is-over-detail');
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
      this.livingCanvas.classList.toggle('is-over-detail', !!found);
      this.hoveredText = found;
      this.emitUi(true);
    }
  }

  /** 1 while the B burns steadily; it drops out twice just after a tap. */
  private neonPower(): number {
    if (!this.neonTappedAtMs || this.prefersReducedMotion || this.scheduler.getStats().paused) {
      this.neonTappedAtMs = 0;
      return 1;
    }
    // Counted from the first frame drawn after the tap, so a slow one still shows the dark.
    if (this.neonTappedAtMs < 0) this.neonTappedAtMs = Date.now();
    const t = Date.now() - this.neonTappedAtMs;
    if (t >= 1160) {
      this.neonTappedAtMs = 0;
      return 1;
    }
    if (t < 260 || (t > 400 && t < 560)) return 0.05;
    if (t < 560) return 0.8;
    return Math.min(1, 0.45 + (t - 560) / 600);
  }

  private handlePrimaryClick(x: number, y: number): void {
    const targets = this.living.getHitTargets();
    for (const t of targets) {
      if (Math.hypot(x - t.x, y - t.y) <= t.radiusPx) {
        if (t.id === 'oil-lantern') {
          this.mothResting = !this.mothResting;
          this.showSpeech(
            this.mothResting ? 'Moth settled beside the warm glass.' : 'Moth lifted quietly into the breeze.',
            { uv: LANDSCAPE_DETAILS.homestead.lantern }
          );
          this.audio.playChime(523);
          this.scheduler.invalidate(400);
          return;
        }
        if (t.id === 'scout') {
          this.showSpeech('Scout gives one quiet tail thump.', { uv: LANDSCAPE_DETAILS.homestead.scout });
          this.audio.playChime(392);
          return;
        }
        if (t.id === 'theo') {
          const night = this.sunAltNow() < -4;
          if (night) this.living.life.slowBlink(Date.now());
          this.showSpeech(night ? 'Theo gives you a slow blink, then slips inside.' : 'Theo stretches, then trots inside.', { uv: LANDSCAPE_DETAILS.homestead.theo });
          this.scheduler.invalidate(2000);
          this.audio.playChime(440);
          followTheo();
          return;
        }
        if (t.id === 'windmill-north' && !this.prefersReducedMotion) {
          this.living.gust(this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom }).animTimeSec);
          this.scheduler.invalidate(5000);
        }
        if (t.id === 'ranch-barn' && this.sunAltNow() < -5 && !this.prefersReducedMotion) {
          this.living.life.callOwl(Date.now());
          this.scheduler.invalidate(1500);
        }
        if (t.id === 'burch-neon-b') {
          // The tube stutters and catches, as old neon does.
          if (!this.scheduler.getStats().paused && !this.prefersReducedMotion) {
            this.neonTappedAtMs = -1;
            this.scheduler.invalidate(1200);
          }
          this.audio.playChime(330);
        }
        const painting = lookedUpFrom(this.restFrame(this.viewId), this.height, this.lookUpMix);
        const uv: [number, number] = [
          (t.x - painting.x) / Math.max(1, painting.w),
          (t.y - painting.y) / Math.max(1, painting.h),
        ];
        this.showSpeech(`${t.label}: ${t.detail}`, { uv }, 3600);
        // Under a resting mouse the corner chip already says this; say it once.
        if (this.speechBubble) this.speechBubble.chip = `${t.label} — ${t.detail}`;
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
      this.showSpeech('Moonlight takes 1.28s to reach West Texas · Fly /game', { azDeg: moon.azimuth, altDeg: moon.altitude }, 4600);
      return;
    }

    // Bare scenery can answer too: a ring on the water, a window in the tower.
    const art = lookedUpFrom(this.restFrame(this.viewId), this.height, this.lookUpMix);
    if (art.opacity > 0.5 && this.living.life.tap(this.viewId, (x - art.x) / art.w, (y - art.y) / art.h, this.sunAltNow(), Date.now())) {
      this.scheduler.invalidate(2600);
      this.scheduleCleanupRedraw(2600);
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

  private sunAltNow(): number {
    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    return sunPosition(new Date(snap.utcMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
  }

  /** Now and then, on a dark dry night, a star falls somewhere in view. */
  private autoMeteor(nowMs: number, dark: boolean): void {
    if (!dark || this.prefersReducedMotion) {
      this.nextMeteorMs = 0;
    } else if (!this.nextMeteorMs) {
      this.nextMeteorMs = nowMs + 14_000 + Math.random() * 20_000;
    } else if (nowMs >= this.nextMeteorMs) {
      this.nextMeteorMs = nowMs + 70_000 + Math.random() * 80_000;
      const at = screenToAzAlt(this.width * (0.15 + Math.random() * 0.55), this.height * (0.08 + Math.random() * 0.2), this.currentCam);
      if (at.altDeg > 8) this.spawnMeteor(at.azDeg, at.altDeg);
    }
  }

  private syncAudioMix(
    wxArg?: ResolvedSkyWeather,
    sunAltArg?: number,
    rainArg?: number,
    force = false
  ): void {
    if (!this.audio.isEnabled()) return;
    let wx = wxArg;
    let sunAlt = sunAltArg;
    if (!wx || sunAlt === undefined) {
      const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
      wx = wx ?? weatherOf(snap);
      sunAlt = sunAlt ?? sunPosition(new Date(snap.utcMs), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
    }
    const rain =
      rainArg ??
      (wx.precipKind === 'heavy-rain' ? 1 : wx.precipKind === 'rain' ? 0.62 : wx.precipKind === 'drizzle' ? 0.28 : 0);
    const nightWeight = Math.max(0, Math.min(1, (-sunAlt - 1) / 9));
    const isBridgeView = this.viewId === 'bridge-study';
    const audioKey = `${Math.round(wx.windSpeedMph)}|${rain.toFixed(2)}|${nightWeight.toFixed(2)}|${isBridgeView ? 1 : 0}`;
    const nowMs = Date.now();
    if (!force && audioKey === this.lastAudioKey && nowMs - this.lastAudioSyncMs < 1000) return;
    this.lastAudioSyncMs = nowMs;
    this.lastAudioKey = audioKey;
    this.audio.update({
      enabled: true,
      windSpeedMph: wx.windSpeedMph,
      rainIntensity: rain,
      nightWeight,
      isBridgeView,
    });
  }

  private renderFrame(nowPerfMs: number): void {
    if (this.disposed) return;
    const pose = this.director?.pose(nowPerfMs) ?? null;
    // 1. Smoothly ease "Look up" stargazing tilt (clamped t>=0 avoids VSync-timestamp reversal!)
    if (!pose && Math.abs(this.lookUpMix - this.lookUpTarget) > 0.001) {
      const t = this.prefersReducedMotion ? 1 : Math.max(0, Math.min(1, (nowPerfMs - this.lookUpAnimStartMs) / 650));
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.lookUpMix = this.lookUpAnimFrom + (this.lookUpTarget - this.lookUpAnimFrom) * eased;
      const finishedLookUp = t >= 1;
      if (finishedLookUp) this.lookUpMix = this.lookUpTarget;
      else this.scheduler.invalidate(120);
      this.currentCam = this.buildCamera();
      if (finishedLookUp) this.emitUi(true);
    }

    // 2. Bounded "Watch sunrise / sunset" time-lapse (clamped p>=0 avoids negative-jump frame 1!)
    if (!pose && this.timelapseActive && this.timelapsePausedAtMs === null) {
      const p = Math.max(0, Math.min(1, (nowPerfMs - this.timelapseStartMs) / 12_000));
      const utc = this.timelapseFromUtcMs + (this.timelapseToUtcMs - this.timelapseFromUtcMs) * p;
      this.clock.setPreviewInstant(utc, false);
      if (p >= 1) {
        this.timelapseActive = false;
        this.timelapseKind = null;
        this.emitUi(true);
      } else {
        this.scheduler.invalidate(250);
      }
    }

    const snap = this.clock.snapshot({ yawDeg: this.yawDeg, pitchDeg: this.pitchDeg, zoom: this.zoom });
    const weather = pose?.weather ?? weatherOf(snap);
    this.clock.tick(weather.windSpeedMph);

    const viewId = pose?.view ?? this.viewId;
    const painted = this.showPainting(viewId);
    if (pose && !painted) void this.preload(viewId);
    const camera = pose ? this.aim(viewId, pose.frame, pose.lookUp, pose.yawDeg) : this.currentCam;
    const painting: Painting = pose
      ? { ...pose.frame, y: pose.frame.y + pose.drop, opacity: painted ? 1 : 0 }
      : lookedUpFrom(this.restFrame(viewId), this.height, this.lookUpMix);
    if (!pose && painted) this.director?.onPainting(painting, viewId);

    const date = new Date(pose?.utcMs ?? snap.utcMs);
    const wallParts = this.getCachedWallParts(date);
    const sun = sunPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const solar = {
      altitude: sun.altitude,
      azimuth: wrap360(sun.azimuth),
      resolved: (sun.altitude < -4 ? 'night' : sun.altitude <= 10 ? 'golden' : 'paper') as 'night' | 'golden' | 'paper',
      phaseLabel: phaseLabelFromSunAlt(sun.altitude, wallParts.hour),
      shadowX: 0,
      shadowY: 0,
      shadowBlur: 0,
      beamAngle: 0,
      beamOpacity: 0.14,
      isPreviewOverride: pose !== null || snap.mode !== 'live',
    };
    const lighting = computeSkyLighting(date, solar);

    // Cache stars per minute (no per-frame Hipparcos recompute!)
    const starKey = `${Math.floor(date.valueOf() / 60_000)}`;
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
    if (!pose && snap.mode === 'live') this.updateTravel(snap.utcMs, sun.altitude, wallParts.hour);
    const dateKey = `${wallParts.year}-${String(wallParts.month).padStart(2, '0')}-${String(wallParts.day).padStart(2, '0')}`;
    const activeEvt = pose
      ? null
      : wallNowMs - this.mountWallMs >= 20_000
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
    let stormGlow = 0;
    let stormGlowAzDeg = 278;
    if (weather.stormFactor > 0.35) {
      if (this.prefersReducedMotion) {
        stormGlow = 0.1;
      } else {
        const cycle = 19;
        const slot = Math.floor(snap.animTimeSec / cycle);
        const local = snap.animTimeSec - slot * cycle;
        const offset = 3 + ((Math.sin(slot * 78.233) * 43758.5453) % 1 + 1) % 1 * 11;
        const swell = Math.exp(-Math.pow((local - offset) / 0.65, 2));
        stormGlow = 0.06 + 0.32 * swell * weather.stormFactor;
        stormGlowAzDeg = wrap360(WINDOW_CENTERS[viewId] - 24 + (slot % 5) * 12);
      }
    }
    const neonPower = this.neonPower();
    if (this.renderer && !this.contextLost) {
      const lstRad = gmstRadians(date) + BRECKENRIDGE_LON * (Math.PI / 180);
      const yearsSinceJ2000 = (date.valueOf() - Date.UTC(2000, 0, 1, 12, 0)) / (365.25 * 86400_000);
      this.renderer.render({
        neonPower,
        viewId,
        camera,
        lighting,
        weather,
        lstRad,
        yearsSinceJ2000,
        latRad: BRECKENRIDGE_LAT * (Math.PI / 180),
        animTimeSec: snap.animTimeSec,
        cloudTimeSec: snap.cloudTimeSec,
        cloudShift: pose?.cloudShift ?? 0,
        stormGlow,
        stormGlowAzDeg,
        townGlowAzDeg: 274.5,
        stars: this.cachedStars.stars,
        prefersReducedMotion: this.prefersReducedMotion,
        painting,
        resolvedQuality: this.scheduler.getStats().resolvedQuality,
      });
    } else if (this.fallback2dCanvas) {
      if (this.director && !this.renderer && this.surfaceMode === 'inline') {
        if (this.fallback2dDrawn) {
          this.fallback2dCanvas.getContext('2d')?.clearRect(0, 0, this.fallback2dCanvas.width, this.fallback2dCanvas.height);
          this.fallback2dDrawn = false;
        }
      } else {
        this.renderFallback2d(sun.altitude, painting);
      }
    }

    // 4. Render Living Breckenridge matched overlay
    const lCtx = this.livingCanvas.getContext('2d');
    if (lCtx) {
      const bubble =
        !pose && this.speechBubble && this.speechBubble.chip !== this.hoveredText && wallNowMs < this.speechBubble.untilMs && !this.host.closest('.is-controls-hidden')
          ? {
              text: this.speechBubble.text,
              uv: this.speechBubble.uv,
              azDeg: this.speechBubble.azDeg,
              altDeg: this.speechBubble.altDeg,
              alpha: Math.min(1, (this.speechBubble.untilMs - wallNowMs) / 600),
            }
          : null;
      if (!pose) this.autoMeteor(wallNowMs, sun.altitude < -9 && rainIntensity === 0 && weather.overcastFactor < 0.5);
      if (this.meteor && wallNowMs > this.meteor.startedAtMs + this.meteor.durationMs) {
        this.meteor = null;
      }
      const living = this.living.render(lCtx, {
        viewId,
        camera,
        sunAltDeg: sun.altitude,
        sunAzDeg: wrap360(sun.azimuth),
        moonAltDeg: lighting.moonAlt,
        moonFrac: lighting.moonFrac,
        stormGlow,
        windSpeedMph: weather.windSpeedMph,
        windDirectionDeg: weather.windDirectionDeg,
        rainIntensity,
        overcastFactor: weather.overcastFactor,
        animTimeSec: snap.animTimeSec,
        nowMs: wallNowMs,
        month1to12: wallParts.month,
        prefersReducedMotion: this.prefersReducedMotion,
        activeEventId: activeEvt?.id ?? null,
        mothResting: this.mothResting,
        neonPower,
        konamiFireflyUntilMs: this.konamiFireflyUntilMs,
        meteor: pose ? null : this.meteor,
        speechBubble: bubble,
        painting,
      });
      if (living.busy && !pose) this.scheduler.invalidate(200);
    }

    // 5. Lazy on-demand Celestial Guide overlay (0 canvas allocation when OFF; planets/SGP4 strictly gated & cached!)
    if (!pose && (this.pathsEnabled || this.polarisCheck)) {
      let moonAlt = 0;
      let moonAz = 0;
      let moonLabel: string | undefined;
      if (this.pathsEnabled) {
        moonAlt = lighting.moonAlt;
        moonAz = lighting.moonAz;
        const mIllum = moonIllumination(date);
        moonLabel = `${moonPhaseName(lighting.moonFrac, mIllum.waxing)} · ${Math.round(moonAlt)}°`;

        const plKey = `${Math.floor(snap.utcMs / 60_000)}`;
        if (plKey !== this.cachedGuidePlanetsKey) {
          this.cachedGuidePlanetsKey = plKey;
          this.cachedGuidePlanets = projectPlanets(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
        }

        // Throttle full-catalog SGP4 propagation to every 3s of scene time instead of 60Hz per frame!
        const satKey = `${Math.floor(snap.utcMs / 3_000)}:${this.satellites.length}`;
        if (satKey !== this.cachedSatTracksKey) {
          this.cachedSatTracksKey = satKey;
          this.cachedSatTracks = getActiveSatelliteTracks(this.satellites, date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON, { issOnly: false });
        }

        const arcKey = `${Math.floor(snap.utcMs / 600_000)}`;
        if (arcKey !== this.cachedArcsKey) {
          this.cachedArcsKey = arcKey;
          // Segment contiguous above-horizon arcs so night never connects sunset straight to sunrise!
          const sunArcs: Array<Array<{ az: number; alt: number }>> = [];
          const moonArcs: Array<Array<{ az: number; alt: number }>> = [];
          let curSun: Array<{ az: number; alt: number }> = [];
          let curMoon: Array<{ az: number; alt: number }> = [];
          for (let h = 0; h <= 24; h += 0.5) {
            const dt = new Date(date.valueOf() + (h - 12) * 3600_000);
            const sa = sunPosition(dt, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
            const ma = moonPosition(dt, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
            if (sa.altitude > -1) {
              curSun.push({ az: sa.azimuth, alt: sa.altitude });
            } else if (curSun.length > 0) {
              sunArcs.push(curSun);
              curSun = [];
            }
            if (ma.altitude > -1) {
              curMoon.push({ az: ma.azimuth, alt: ma.altitude });
            } else if (curMoon.length > 0) {
              moonArcs.push(curMoon);
              curMoon = [];
            }
          }
          if (curSun.length > 0) sunArcs.push(curSun);
          if (curMoon.length > 0) moonArcs.push(curMoon);
          this.cachedSunArcs = sunArcs;
          this.cachedMoonArcs = moonArcs;
        }
      }

      this.guides.render({
        enabled: this.pathsEnabled,
        camera: this.currentCam,
        sunAltDeg: sun.altitude,
        sunAzDeg: sun.azimuth,
        moonAltDeg: moonAlt,
        moonAzDeg: moonAz,
        moonLabel,
        stars: this.cachedStars.stars,
        constellations: this.cachedStars.constellations,
        planets: this.pathsEnabled ? this.cachedGuidePlanets : [],
        satellites: this.pathsEnabled ? this.cachedSatTracks : [],
        sunArcs: this.pathsEnabled ? this.cachedSunArcs : [],
        moonArcs: this.pathsEnabled ? this.cachedMoonArcs : [],
        showPolarisCheck: this.polarisCheck,
        focusTarget: this.focusTarget,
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
        focusTarget: null,
      });
    }

    if (this.audio.isEnabled()) this.syncAudioMix(weather, sun.altitude, rainIntensity);
    // Static controls need updates at minute boundaries, not on every animation frame.
    if (pose) return;
    if (Math.floor(snap.utcMs / 60_000) !== this.cachedNextEventMinute ||
        (this.timelapseActive && nowPerfMs - this.lastUiEmitMs >= 160)) this.emitUi(false);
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
    const parts = this.getCachedWallParts(d);

    if (this.tonightDataRequested) {
      const pKey = String(Math.floor(Date.now() / 600_000));
      if (pKey !== this.cachedPlanetsKey) {
        this.cachedPlanetsKey = pKey;
        // Tonight follows the real local evening even while previewing a different hour.
        this.cachedPlanets = scanUpcomingNightPlanets(skyDate());
      }
    }

    const nextMin = Math.floor(snap.utcMs / 60_000);
    if (nextMin !== this.cachedNextEventMinute) {
      this.cachedNextEventMinute = nextMin;
      this.cachedNextEventText = nextSunTransition(snap.utcMs);
    }

    const iss = this.satellites.find((s) => s.category === 'iss') ?? FALLBACK_SATELLITES[0];
    const stats = this.scheduler.getStats();
    const diag = this.renderer?.getDiagnostics();
    const activeEvt = this.events.getActive(Date.now());

    this.onUiUpdate({
      viewId: this.viewId,
      pendingView: this.requestedView,
      minutesLocal: parts.hour * 60 + parts.minute,
      travelMode: this.travelMode,
      yawDeg: this.yawDeg,
      pitchDeg: this.pitchDeg,
      zoom: this.zoom,
      compassLabel: compassLabelFromYaw(this.yawDeg),
      sceneCaption: resolveSceneCaption(this.viewId, this.yawDeg, this.pitchDeg).caption,
      timeMode: snap.mode,
      localTimeText: formatLocalTime(snap.utcMs),
      phaseLabel: phaseLabelFromSunAlt(sun.altitude, parts.hour),
      sunAltDeg: sun.altitude,
      sunAzDeg: wrap360(sun.azimuth),
      moonPhaseText: moonPhaseName(mIllum.fraction, mIllum.waxing),
      moonFrac: mIllum.fraction,
      moonAltDeg: moon.altitude,
      weatherSummary:
        !snap.isLiveDataAllowed
          ? 'Light study (live weather hidden in preview)'
          : this.weatherSnapshot
            ? `${Math.round(this.weatherSnapshot.temperatureF)}°F · ${formatWmoLabel(this.weatherSnapshot.weatherCode)} · ${Math.round(this.weatherSnapshot.windSpeedMph)}\u00A0mph`
            : this.weatherIsOffline
              ? 'No weather just now'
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
      isLookingUp: this.lookUpTarget >= 0.5,
      audioEnabled: this.audio.isEnabled(),
      paused: stats.paused,
      qualityTier: stats.qualityTier,
      resolvedQuality: stats.resolvedQuality,
      hasSavedChair: Boolean(readSavedChair()),
      timelapseActive: this.timelapseActive,
      timelapseKind: this.timelapseKind,
      usingFallback2d: !this.renderer,
      contextLost: this.contextLost,
      lastDrawMs: diag?.lastDrawMs ?? 0,
      framesRendered: stats.framesRendered,
      rendererName: this.renderer ? 'webgl2' : 'canvas2d-fallback',
    });
  }

  private renderFallback2d(sunAltDeg: number, painting: Painting): void {
    const c = this.fallback2dCanvas;
    if (!c) return;
    if (this.director && !this.renderer && this.surfaceMode === 'inline') return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    this.fallback2dDrawn = true;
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

    const img = this.onStage ? this.loaded.get(this.onStage)?.image : null;
    if (!img || painting.opacity <= 0.005) return;
    if (this.posterImg) this.posterImg.hidden = true;

    // This canvas is measured in device pixels.
    const k = w / this.width;
    ctx.save();
    ctx.globalAlpha = painting.opacity;
    // Safari has no ctx.filter: the dark is laid over a copy of the painting.
    const shadeW = Math.max(1, Math.round(painting.w * k));
    const shadeH = Math.max(1, Math.round(painting.h * k));
    const shade = (this.fallbackShadeCanvas ??= document.createElement('canvas'));
    if (shade.width !== shadeW || shade.height !== shadeH) {
      shade.width = shadeW;
      shade.height = shadeH;
    }
    const g = shade.getContext('2d');
    if (g) {
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, shadeW, shadeH);
      g.drawImage(img, 0, 0, shadeW, shadeH);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(0,0,0,${0.38 * (1 - day)})`;
      g.fillRect(0, 0, shadeW, shadeH);
      ctx.drawImage(shade, painting.x * k, painting.y * k);
    }
    ctx.restore();
  }

  destroy(): void {
    this.disposed = true;
    for (const id of this.cleanupTimers) window.clearTimeout(id);
    this.cleanupTimers.clear();
    if (this.initialLoadRetryTimer !== null) window.clearTimeout(this.initialLoadRetryTimer);
    this.initialLoadRetryTimer = null;
    if (this.travelTimer !== null) window.clearInterval(this.travelTimer);
    this.travelTimer = null;
    if (this.pendingSwitchTimer !== null) {
      window.clearTimeout(this.pendingSwitchTimer);
      this.pendingSwitchTimer = null;
    }
    this.director?.cancel?.();
    this.ac.abort();
    this.intersectionObs?.disconnect();
    this.resizeObs?.disconnect();
    this.weatherClient.dispose();
    this.scheduler.dispose();
    this.audio.dispose();
    this.guides.releaseCanvas?.();
    this.renderer?.destroy();
    this.renderer = null;
    if (this.fallbackShadeCanvas) {
      this.fallbackShadeCanvas.width = 0;
      this.fallbackShadeCanvas.height = 0;
      this.fallbackShadeCanvas = null;
    }
    if (this.fallback2dCanvas) {
      this.fallback2dCanvas.width = 0;
      this.fallback2dCanvas.height = 0;
      this.fallback2dCanvas.remove();
      this.fallback2dCanvas = null;
    }
    this.switchGeneration++;
    this.activeManifest = null;
  }
}
