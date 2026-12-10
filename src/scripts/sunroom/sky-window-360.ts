/**
 * Sky Window v5 — Modular Orchestrator for the Breckenridge 360° Sky Window
 * (32.7557° N, 98.9023° W).
 *
 * Coordinates isotropic 1:1 camera framing & optical zoom (`sky/camera.ts`),
 * WebGL2 atmospheric sky dome (`sky/sky-dome.ts`), dual-tile GPU panorama
 * relighting (`sky/panorama-relight.ts`), astronomical/ISS layers
 * (`sky/celestial.ts`), and living Breckenridge world/weather layers
 * (`sky/living-world.ts`).
 */

import { moonPhaseName, sunPosition } from '../sky/astro';
import {
  projectPlanets,
  type PlanetId,
  type ProjectedPlanet,
} from '../sky/planets';
import {
  FALLBACK_SATELLITES,
  findUpcomingVisiblePasses,
  getActiveSatelliteTracks,
  loadSatelliteCatalog,
  type OrbitalElement,
  type SatelliteCatalogState,
  type SatelliteTrack,
  type VisiblePass,
} from '../sky/satellites';
import {
  projectStarCatalog,
  type ProjectedConstellation,
  type ProjectedStar,
} from '../sky/stars';
import { computeSolarState, type SolarState } from '../solar-engine';
import { buildHudOccupiedBoxes, computeSkyCamera } from './sky/camera';
import {
  buildDailyCelestialPaths,
  drawCelestialPathArcs,
  drawCelestialPathLabels,
  drawIssBackArcs,
  drawIssForegroundOverlay,
  drawMeteor,
  drawMoon,
  drawPlanetLabelsForeground,
  drawPlanets,
  drawSkyLabelsNonOverlapping,
  drawStarsAndConstellations,
  drawSunAndCrepuscularRays,
  getBreckenridgeDayInfo,
} from './sky/celestial';
import {
  drawBreckenridgeNightLights,
  drawBreckenridgeTraffic,
  drawCompassStrip,
  drawHorizonHazeRibbon,
  drawMechanicalLandmarks,
  drawSeamAtmosphereAndLivingForeground,
  drawTexasWildlife,
  drawWaterShimmer,
  drawWeatherEffects,
  drawWestTexasBirds,
} from './sky/living-world';
import { createPanoramaRelightRenderer } from './sky/panorama-relight';
import { createSkyDomeRenderer, sampleHorizonRgb } from './sky/sky-dome';
import {
  BRECKENRIDGE_LAT,
  BRECKENRIDGE_LON,
  DEFAULT_SKY_WEATHER,
  MOON_HIT_RADIUS_PX,
  PANO_IMAGE_SRC,
  PANO_UHD_IMAGE_SRC,
  PLANET_FOCUS_DURATION_MS,
  PLANET_HIT_RADIUS_PX,
  POLARIS_HIP_ID,
  SAT_HIT_RADIUS_PX,
  STAR_HIT_RADIUS_PX,
  SUN_HIT_RADIUS_PX,
  WILDLIFE_HIT_RADIUS_PX,
  capitalizeFirst,
  clamp,
  clamp01,
  compassFromAzimuth,
  computeSkyLighting,
  formatMagnitude,
  formatSignedDeg,
  gmstRadians,
  landmarkFromAzimuth,
  resolveSkyWeather,
  seededRand,
  smoothstep,
  wrap180,
  wrap360,
  type DailyCelestialPaths,
  type MeteorState,
  type ResolvedSkyWeather,
  type ScreenBeacon,
  type ScreenMoon,
  type ScreenPlanet,
  type ScreenStar,
  type ScreenSun,
  type ScreenWildlife,
  type SkyCameraMetrics,
  type SkyWeatherState,
  type SkyWindow360Controller,
  type SkyWindow360Options,
  type SkyWindow360State,
} from './sky/types';

export type {
  SkyWeatherState,
  SkyWindow360Controller,
  SkyWindow360Options,
  SkyWindow360State,
} from './sky/types';

const MIN_ZOOM = 0.85;
const MAX_ZOOM = 1.85;

// ---------------------------------------------------------------------------
// Controller Factory
// ---------------------------------------------------------------------------

export function createSkyWindow360(options: SkyWindow360Options): SkyWindow360Controller {
  const {
    skyCanvas,
    sceneCanvas,
    initialAzimuth = 180,
    onStateChange,
    onIssPassesLoaded,
  } = options;

  const sceneCtx = sceneCanvas.getContext('2d');
  const abortController = new AbortController();
  const { signal } = abortController;

  const skyDome = createSkyDomeRenderer(skyCanvas, signal);
  const panoRelight = createPanoramaRelightRenderer(signal);

  let panoImg: HTMLImageElement | null = null;
  let uhdImg: HTMLImageElement | null = null;
  let panoLoaded = false;
  let panoUhdRequested = false;

  // Reduced motion preference
  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let prefersReducedMotion = motionQuery?.matches ?? false;

  // Optical zoom & isotropic camera metrics
  let zoom = 1.0;
  let targetZoom: number | null = null;
  let metricsW = Math.max(1, sceneCanvas.clientWidth || 800);
  let metricsH = Math.max(1, sceneCanvas.clientHeight || 420);
  let metricsDpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  let camera: SkyCameraMetrics = computeSkyCamera(metricsW, metricsH, metricsDpr, zoom);

  let destroyed = false;
  let rafId = 0;
  let lastFrameTs = 0;
  let animTime = 0;
  let isDocumentHidden = typeof document !== 'undefined' ? document.hidden : false;
  let isInViewport = true;
  let needsStaticRedraw = true;

  function scheduleFrame() {
    if (destroyed || isDocumentHidden || !isInViewport) return;
    if (rafId === 0) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  const maybeUpgradePanoramaToUhd = () => {
    if (panoUhdRequested || destroyed || typeof Image === 'undefined') return;
    if (camera.width * camera.dpr < 1200 && camera.height < 540 && zoom <= 1.15) {
      return;
    }
    panoUhdRequested = true;
    const uhd = new Image();
    uhd.decoding = 'async';
    uhdImg = uhd;
    uhd.onload = () => {
      if (destroyed) return;
      panoImg = uhd;
      panoLoaded = true;
      panoRelight.setImage(uhd);
      needsStaticRedraw = true;
      scheduleFrame();
    };
    uhd.onerror = () => {
      if (uhdImg === uhd) {
        uhdImg = null;
      }
    };
    uhd.src = PANO_UHD_IMAGE_SRC;
  };

  const syncCameraFromSize = () => {
    camera = computeSkyCamera(metricsW, metricsH, metricsDpr, zoom);
    maybeUpgradePanoramaToUhd();
  };

  const syncCanvasDimensions = () => {
    const paneRect = skyCanvas.parentElement?.getBoundingClientRect();
    const sceneRect = sceneCanvas.getBoundingClientRect();
    const rectW = sceneRect.width || paneRect?.width || sceneCanvas.clientWidth || 800;
    const rectH = sceneRect.height || paneRect?.height || sceneCanvas.clientHeight || 420;
    metricsW = Math.max(1, Math.round(rectW));
    metricsH = Math.max(1, Math.round(rectH));
    metricsDpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

    syncCameraFromSize();

    const backingW = Math.round(metricsW * metricsDpr);
    const backingH = Math.round(metricsH * metricsDpr);

    skyCanvas.style.width = '100%';
    skyCanvas.style.height = '100%';
    if (skyCanvas.width !== backingW || skyCanvas.height !== backingH) {
      skyCanvas.width = backingW;
      skyCanvas.height = backingH;
    }
    if (sceneCanvas.width !== backingW || sceneCanvas.height !== backingH) {
      sceneCanvas.width = backingW;
      sceneCanvas.height = backingH;
    }
  };
  syncCanvasDimensions();

  // Pan & time state
  let viewAzimuth = wrap360(initialAzimuth);
  let targetAzimuth: number | null = null;
  let velocityDegPerSec = 0;
  let isDragging = false;
  let dragLastX = 0;
  let dragLastTs = 0;

  let currentDate = new Date();
  const initSun = sunPosition(currentDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
  let currentSolar: SolarState = {
    altitude: initSun.altitude,
    azimuth: wrap360(initSun.azimuth),
    resolved: initSun.altitude < -4 ? 'night' : initSun.altitude <= 10 ? 'golden' : 'paper',
    phaseLabel: 'Breckenridge Sky',
    shadowX: 0,
    shadowY: 16,
    shadowBlur: 20,
    beamAngle: 0,
    beamOpacity: 0.14,
    isPreviewOverride: false,
  };
  let isLiveMode = true;

  // Strictly ISS-only satellite catalog & upcoming passes
  let catalog: readonly OrbitalElement[] = FALLBACK_SATELLITES;
  let focusedPass: VisiblePass | null = null;
  let passes: VisiblePass[] = findUpcomingVisiblePasses(
    catalog,
    currentDate,
    BRECKENRIDGE_LAT,
    BRECKENRIDGE_LON,
    { hoursAhead: 24, minPeakAlt: 10, maxPasses: 16, issOnly: true, includeDaylightIss: true }
  );

  // Cached astronomical & ISS data
  let lastStarDateMs = -Infinity;
  let cachedStars: ProjectedStar[] = [];
  let cachedConstellations: ProjectedConstellation[] = [];

  let lastPlanetDateMs = -Infinity;
  let cachedPlanets: ProjectedPlanet[] = [];
  let visiblePlanets: ProjectedPlanet[] = [];

  let focusedPlanetId: PlanetId | null = null;
  let focusedPlanetUntilMs = 0;

  let lastTrackDateMs = -Infinity;
  let activeTracks: SatelliteTrack[] = [];
  let screenBeacons: ScreenBeacon[] = [];
  let screenPlanets: ScreenPlanet[] = [];
  let screenSun: ScreenSun | null = null;
  let screenMoon: ScreenMoon | null = null;
  let screenStars: ScreenStar[] = [];
  let screenWildlife: ScreenWildlife | null = null;
  let lastPanoRendered = false;
  let lastSunAlt = 0;
  const petReactions: Array<{ az: number; yFrac: number; text: string; color: string; bornAt: number }> = [];

  let showCelestialPaths = true;
  let cachedPaths: DailyCelestialPaths = buildDailyCelestialPaths(currentDate);

  let activeMeteor: MeteorState | null = null;
  let meteorCooldownSec = 6.5;
  const meteorRand = seededRand(42019);

  let resolvedWeather: ResolvedSkyWeather = DEFAULT_SKY_WEATHER;
  let cloudTime = 0;
  let lightningCooldownSec = 3.2;
  let lightningAgeSec = -1;
  let lightningAz = 250;
  const lightningRand = seededRand(8191);

  // Pointer hover state
  let pointerX: number | null = null;
  let pointerY: number | null = null;
  let hoveredTarget: SkyWindow360State['hoveredTarget'] = null;
  let hoveredIss = false;
  let hoveredPlanetId: PlanetId | null = null;
  let hoveredSun = false;
  let hoveredMoon = false;
  let hoveredStarId: number | null = null;
  let hoveredWildlife = false;

  // State emission deduplication
  let lastNotifiedAz = -999;
  let lastNotifiedZoom = -999;
  let lastNotifiedCompass = '';
  let lastNotifiedLandmark = '';
  let lastNotifiedIssOverhead: boolean | null = null;
  let lastNotifiedHoverKey = '';
  let lastNotifiedPlanetsKey = '';

  const emitStateIfChanged = (force = false) => {
    if (!onStateChange) return;
    const roundedAz = wrap360(Number(viewAzimuth.toFixed(1)));
    const roundedZoom = Number(zoom.toFixed(2));
    const compassLabel = compassFromAzimuth(roundedAz);
    const landmarkLabel = landmarkFromAzimuth(roundedAz);
    const issOverhead = activeTracks.some((t) => t.isAboveHorizon);
    const hoverKey = hoveredTarget ? `${hoveredTarget.name}|${hoveredTarget.detail}` : '';
    const planetsKey = visiblePlanets
      .map((p) => `${p.id}:${Math.round(p.altitude)}:${Math.round(p.azimuth)}`)
      .join(',');

    const changed =
      force ||
      Math.abs(wrap180(roundedAz - lastNotifiedAz)) >= 0.1 ||
      Math.abs(zoom - lastNotifiedZoom) >= 0.01 ||
      compassLabel !== lastNotifiedCompass ||
      landmarkLabel !== lastNotifiedLandmark ||
      issOverhead !== lastNotifiedIssOverhead ||
      hoverKey !== lastNotifiedHoverKey ||
      planetsKey !== lastNotifiedPlanetsKey;

    if (!changed) return;

    lastNotifiedAz = roundedAz;
    lastNotifiedZoom = zoom;
    lastNotifiedCompass = compassLabel;
    lastNotifiedLandmark = landmarkLabel;
    lastNotifiedIssOverhead = issOverhead;
    lastNotifiedHoverKey = hoverKey;
    lastNotifiedPlanetsKey = planetsKey;

    onStateChange({
      viewAzimuth: roundedAz,
      compassLabel,
      landmarkLabel,
      issOverhead,
      hoveredTarget: hoveredTarget ? { ...hoveredTarget } : null,
      visiblePlanets: visiblePlanets.map((p) => ({ ...p })),
      zoom: roundedZoom,
    });
  };

  const applyZoom = (nextZoom: number, animate = true) => {
    if (!Number.isFinite(nextZoom)) return;
    const clamped = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    if (animate && !prefersReducedMotion) {
      targetZoom = clamped;
    } else {
      targetZoom = null;
      zoom = clamped;
      syncCameraFromSize();
      needsStaticRedraw = true;
      emitStateIfChanged();
    }
    scheduleFrame();
  };

  const refreshTracks = (force = false) => {
    const nowMs = currentDate.valueOf();
    if (!force && Math.abs(nowMs - lastTrackDateMs) < 500) {
      return;
    }
    lastTrackDateMs = nowMs;
    activeTracks = getActiveSatelliteTracks(
      catalog,
      currentDate,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { issOnly: true, windowMinutes: 6, stepSeconds: 15 }
    );
  };

  const refreshStars = (force = false) => {
    const nowMs = currentDate.valueOf();
    if (!force && Math.abs(nowMs - lastStarDateMs) < 10_000 && cachedStars.length > 0) {
      return;
    }
    lastStarDateMs = nowMs;
    const projected = projectStarCatalog(currentDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    cachedStars = projected.stars;
    cachedConstellations = projected.constellations;
  };

  const refreshPlanets = (force = false) => {
    const nowMs = currentDate.valueOf();
    if (!force && Math.abs(nowMs - lastPlanetDateMs) < 10_000 && cachedPlanets.length > 0) {
      return;
    }
    lastPlanetDateMs = nowMs;
    cachedPlanets = projectPlanets(currentDate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    visiblePlanets = cachedPlanets.filter((p) => p.altitude > 1 && p.elongationDeg > 7);
  };

  const refreshCelestialPaths = () => {
    const { dayKey } = getBreckenridgeDayInfo(currentDate);
    if (cachedPaths.dayKey !== dayKey) {
      cachedPaths = buildDailyCelestialPaths(currentDate);
    }
  };

  const updateHoverHitTest = () => {
    if (pointerX === null || pointerY === null || isDragging) {
      if (
        hoveredTarget !== null ||
        hoveredIss ||
        hoveredPlanetId !== null ||
        hoveredSun ||
        hoveredMoon ||
        hoveredStarId !== null ||
        hoveredWildlife
      ) {
        hoveredTarget = null;
        hoveredIss = false;
        hoveredPlanetId = null;
        hoveredSun = false;
        hoveredMoon = false;
        hoveredStarId = null;
        hoveredWildlife = false;
        sceneCanvas.style.cursor = isDragging ? 'grabbing' : 'grab';
        emitStateIfChanged();
      }
      return;
    }

    const uiHitScale = clamp(camera.uiScale, 0.9, 1.35);
    const panoHitScale = clamp(camera.panoScale, 0.85, 1.4);

    let nextTarget: SkyWindow360State['hoveredTarget'] = null;
    let nextIss = false;
    let nextPlanetId: PlanetId | null = null;
    let nextSun = false;
    let nextMoon = false;
    let nextStarId: number | null = null;
    let nextWildlife = false;

    // 1. ISS beacon (highest priority)
    let bestIssDist = SAT_HIT_RADIUS_PX * uiHitScale;
    for (const b of screenBeacons) {
      const d = Math.hypot(b.x - pointerX, b.y - pointerY);
      if (d <= bestIssDist) {
        bestIssDist = d;
        nextIss = true;
        const alt = Math.round(b.track.current.alt);
        const az = Math.round(b.track.current.az);
        const status = b.track.current.sunlit ? 'Sunlit' : 'Shadow';
        nextTarget = {
          name: b.track.label,
          detail: `Alt ${alt}° · Az ${az}° ${compassFromAzimuth(az)} · ${status} · ${Math.round(b.track.current.rangeKm)} km`,
        };
      }
    }

    // 2. Visible planets
    if (!nextTarget) {
      let bestPlanetDist = PLANET_HIT_RADIUS_PX * uiHitScale;
      for (const sp of screenPlanets) {
        const d = Math.hypot(sp.x - pointerX, sp.y - pointerY);
        if (d <= bestPlanetDist) {
          bestPlanetDist = d;
          nextPlanetId = sp.planet.id;
          const alt = Math.round(sp.planet.altitude);
          const az = Math.round(sp.planet.azimuth);
          nextTarget = {
            name: sp.planet.name,
            detail: `Alt ${alt}° · Az ${az}° ${compassFromAzimuth(az)} · Mag ${formatMagnitude(sp.planet.magnitude)}`,
          };
        }
      }
    }

    // 3. The Sun
    if (!nextTarget && screenSun) {
      const d = Math.hypot(screenSun.x - pointerX, screenSun.y - pointerY);
      if (d <= SUN_HIT_RADIUS_PX * uiHitScale) {
        nextSun = true;
        const az = Math.round(screenSun.az);
        nextTarget = {
          name: 'The Sun',
          detail: `Alt ${formatSignedDeg(screenSun.alt)} · Az ${az}° (${compassFromAzimuth(az)}) · ${currentSolar.phaseLabel}`,
        };
      }
    }

    // 4. The Moon
    if (!nextTarget && screenMoon) {
      const d = Math.hypot(screenMoon.x - pointerX, screenMoon.y - pointerY);
      if (d <= MOON_HIT_RADIUS_PX * uiHitScale) {
        nextMoon = true;
        const pct = Math.round(screenMoon.fraction * 100);
        const phase = capitalizeFirst(moonPhaseName(screenMoon.fraction, screenMoon.waxing));
        const az = Math.round(screenMoon.az);
        nextTarget = {
          name: 'The Moon',
          detail: `${phase} (${pct}% lit) · Alt ${formatSignedDeg(screenMoon.alt)} · Az ${az}°`,
        };
      }
    }

    // 5. Major named stars
    if (!nextTarget) {
      let bestStarDist = STAR_HIT_RADIUS_PX * uiHitScale;
      for (const ss of screenStars) {
        const d = Math.hypot(ss.x - pointerX, ss.y - pointerY);
        if (d <= bestStarDist && ss.star.name) {
          bestStarDist = d;
          nextStarId = ss.star.id;
          const az = Math.round(ss.star.azimuth);
          const northNote = ss.star.id === POLARIS_HIP_ID ? ' · North Star' : '';
          nextTarget = {
            name: ss.star.name,
            detail: `Mag ${formatMagnitude(ss.star.mag)} · Alt ${formatSignedDeg(ss.star.altitude)} · Az ${az}° (${compassFromAzimuth(az)})${northNote}`,
          };
        }
      }
    }

    // 6. Foreground Breckenridge Texas wildlife Easter Eggs
    if (!nextTarget && screenWildlife) {
      const d = Math.hypot(screenWildlife.x - pointerX, screenWildlife.y - pointerY);
      if (d <= WILDLIFE_HIT_RADIUS_PX * panoHitScale) {
        nextWildlife = true;
        nextTarget = {
          name: screenWildlife.name,
          detail: screenWildlife.detail,
        };
      }
    }

    // 7. Scout & Theo in the South Oak Meadow (hoverable & pettable)
    if (!nextTarget && lastPanoRendered) {
      const pets: ReadonlyArray<{
        az: number;
        yFrac: number;
        r: number;
        name: string;
        detail: string;
      }> = [
        {
          az: 179.0,
          yFrac: 0.815,
          r: 34 * panoHitScale,
          name: 'Scout',
          detail: 'Sweet 14-year-old girl on meadow patrol · click to pet 🐾',
        },
        {
          az: 171.4,
          yFrac: 0.848,
          r: 26 * panoHitScale,
          name: 'Theo',
          detail: 'Black cat curled on the warm limestone · click to pet 🐈‍⬛',
        },
      ];
      for (const pet of pets) {
        const dAz = wrap180(pet.az - viewAzimuth);
        if (Math.abs(dAz) > camera.fovDeg * 0.54) continue;
        const px = camera.width * 0.5 + dAz * camera.pxPerDeg;
        const py = camera.stripTopY + pet.yFrac * camera.stripDrawH;
        if (Math.hypot(px - pointerX, py - pointerY) <= pet.r) {
          nextTarget = { name: pet.name, detail: pet.detail };
          break;
        }
      }
    }

    const changed =
      nextIss !== hoveredIss ||
      nextPlanetId !== hoveredPlanetId ||
      nextSun !== hoveredSun ||
      nextMoon !== hoveredMoon ||
      nextStarId !== hoveredStarId ||
      nextWildlife !== hoveredWildlife ||
      nextTarget?.name !== hoveredTarget?.name ||
      nextTarget?.detail !== hoveredTarget?.detail;

    if (changed) {
      hoveredTarget = nextTarget;
      hoveredIss = nextIss;
      hoveredPlanetId = nextPlanetId;
      hoveredSun = nextSun;
      hoveredMoon = nextMoon;
      hoveredStarId = nextStarId;
      hoveredWildlife = nextWildlife;
      sceneCanvas.style.cursor = nextTarget ? 'pointer' : 'grab';
      emitStateIfChanged();
    }
  };

  // Load Breckenridge 360° illustrated panorama (1x immediate + UHD 2x auto-upgrade)
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (destroyed) return;
      if (!panoImg || panoImg === img) {
        panoImg = img;
        panoLoaded = true;
        panoRelight.setImage(img);
        needsStaticRedraw = true;
        scheduleFrame();
      }
      maybeUpgradePanoramaToUhd();
    };
    img.onerror = () => {
      if (panoImg === img) {
        panoLoaded = false;
      }
    };
    img.src = PANO_IMAGE_SRC;
    panoImg = img;
  }

  // Load live ISS orbital catalog asynchronously
  void loadSatelliteCatalog().then((catState) => {
    if (destroyed) return;
    catalog = catState.satellites;
    passes = findUpcomingVisiblePasses(
      catalog,
      currentDate,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { hoursAhead: 24, minPeakAlt: 10, maxPasses: 16, issOnly: true, includeDaylightIss: true }
    );
    refreshTracks(true);
    onIssPassesLoaded?.(passes, catState.source);
    emitStateIfChanged(true);
    scheduleFrame();
  });

  // -------------------------------------------------------------------------
  // Animation Loop
  // -------------------------------------------------------------------------

  function renderFrame(ts: number) {
    rafId = 0;
    if (destroyed || isDocumentHidden || !isInViewport) return;

    const dt = lastFrameTs > 0 ? Math.min(0.08, (ts - lastFrameTs) / 1000) : 0.016;
    lastFrameTs = ts;

    if (!prefersReducedMotion) {
      animTime += dt;
      const windDriftScale = clamp(0.35 + resolvedWeather.windSpeedMph / 12, 0.35, 3.2);
      cloudTime += dt * windDriftScale;
    }

    let lightningPulse = 0;
    if (resolvedWeather.isThunderstorm && !prefersReducedMotion) {
      if (lightningAgeSec >= 0) {
        lightningAgeSec += dt;
        const duration = 0.36;
        if (lightningAgeSec >= duration) {
          lightningAgeSec = -1;
          lightningCooldownSec = 5.5 + lightningRand() * 8.0;
        } else {
          const p1 = Math.exp(-lightningAgeSec * 14);
          const p2 = 0.78 * Math.exp(-Math.abs(lightningAgeSec - 0.14) * 26);
          lightningPulse = clamp01(p1 + p2);
        }
      } else {
        lightningCooldownSec -= dt;
        if (lightningCooldownSec <= 0) {
          lightningAgeSec = 0;
          lightningAz = wrap360(viewAzimuth + (lightningRand() - 0.5) * 70);
          lightningPulse = 1;
        }
      }
    } else {
      lightningAgeSec = -1;
    }

    // Smooth spring-damped optical zoom
    if (targetZoom !== null) {
      const zDiff = targetZoom - zoom;
      if (prefersReducedMotion || Math.abs(zDiff) < 0.002) {
        zoom = clamp(targetZoom, MIN_ZOOM, MAX_ZOOM);
        targetZoom = null;
      } else {
        zoom = clamp(zoom + zDiff * Math.min(1, dt * 14.0), MIN_ZOOM, MAX_ZOOM);
      }
      syncCameraFromSize();
      emitStateIfChanged();
    }

    // Programmatic smooth pan tween
    if (targetAzimuth !== null) {
      const diff = wrap180(targetAzimuth - viewAzimuth);
      if (prefersReducedMotion || Math.abs(diff) < 0.2) {
        viewAzimuth = wrap360(targetAzimuth);
        targetAzimuth = null;
      } else {
        viewAzimuth = wrap360(viewAzimuth + diff * Math.min(1, dt * 12.0));
      }
      emitStateIfChanged();
    } else if (!isDragging && Math.abs(velocityDegPerSec) > 0.4) {
      if (prefersReducedMotion) {
        velocityDegPerSec = 0;
      } else {
        viewAzimuth = wrap360(viewAzimuth + velocityDegPerSec * dt);
        velocityDegPerSec *= Math.exp(-5.2 * dt);
        if (Math.abs(velocityDegPerSec) <= 0.4) velocityDegPerSec = 0;
        emitStateIfChanged();
      }
    }

    // Advance live clock gently if in live mode without external ticks
    if (isLiveMode && !currentSolar.isPreviewOverride) {
      const now = Date.now();
      if (Math.abs(now - currentDate.valueOf()) > 2000) {
        currentDate = new Date(now);
        currentSolar = computeSolarState(currentDate);
      }
    }

    const lighting = computeSkyLighting(currentDate, currentSolar);
    const lstRad = gmstRadians(currentDate) + BRECKENRIDGE_LON * (Math.PI / 180);

    // Layer 2 Prep
    if (sceneCtx) {
      sceneCtx.save();
      sceneCtx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
      sceneCtx.clearRect(0, 0, camera.width, camera.height);
      sceneCtx.restore();
    }

    // Layer 1: WebGL2 / Fallback Sky Dome
    skyDome.render(
      camera,
      viewAzimuth,
      lighting,
      cloudTime,
      lstRad,
      resolvedWeather,
      lightningPulse,
      lightningAz,
      sceneCtx
    );

    // Layer 2: Astronomical Sky, Planets, ISS, GPU Relit Panorama & Living World
    if (sceneCtx) {
      sceneCtx.save();
      sceneCtx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);

      const starCloudAtten = 1 - smoothstep(35, 95, resolvedWeather.cloudCover) * 0.88;
      const starAlpha = smoothstep(2, -9.5, lighting.sunAlt) * starCloudAtten;
      const deepNightBoost = smoothstep(-5, -11, lighting.sunAlt) * starCloudAtten;
      refreshStars();
      const { majorStarCandidates, constellationCandidates, hoverableStars } =
        drawStarsAndConstellations(
          sceneCtx,
          camera,
          viewAzimuth,
          starAlpha,
          deepNightBoost,
          animTime,
          prefersReducedMotion,
          cachedStars,
          cachedConstellations,
          hoveredStarId
        );
      screenStars = hoverableStars;

      // Subtle Bortle-3 Shooting Star
      if (lighting.sunAlt < -2 && !prefersReducedMotion) {
        if (activeMeteor) {
          activeMeteor.age += dt;
          if (activeMeteor.age >= activeMeteor.duration) {
            activeMeteor = null;
          }
        } else if (lighting.sunAlt < -12) {
          meteorCooldownSec -= dt;
          if (meteorCooldownSec <= 0) {
            const dirSign = meteorRand() > 0.5 ? 1 : -1;
            const startAz = wrap360(viewAzimuth + (meteorRand() - 0.5) * 66);
            const startAlt = 34 + meteorRand() * 38;
            const spanAz = (14 + meteorRand() * 10) * dirSign;
            const dropAlt = 8 + meteorRand() * 7;
            activeMeteor = {
              startAz,
              startAlt,
              endAz: startAz + spanAz,
              endAlt: Math.max(16, startAlt - dropAlt),
              age: 0,
              duration: 0.65,
            };
            meteorCooldownSec = 18 + meteorRand() * 8;
          }
        }
        drawMeteor(sceneCtx, camera, viewAzimuth, activeMeteor);
      } else {
        activeMeteor = null;
      }

      if (showCelestialPaths) {
        refreshCelestialPaths();
        drawCelestialPathArcs(sceneCtx, camera, viewAzimuth, lighting, cachedPaths);
      }

      screenSun = drawSunAndCrepuscularRays(
        sceneCtx,
        camera,
        viewAzimuth,
        lighting,
        hoveredSun,
        resolvedWeather
      );
      screenMoon = drawMoon(
        sceneCtx,
        camera,
        viewAzimuth,
        currentDate,
        lighting,
        hoveredMoon,
        resolvedWeather
      );
      drawWestTexasBirds(
        sceneCtx,
        camera,
        viewAzimuth,
        lighting,
        animTime,
        prefersReducedMotion,
        resolvedWeather
      );

      refreshPlanets();
      const nowMs = Date.now();
      const focusRemain = focusedPlanetId ? Math.max(0, focusedPlanetUntilMs - nowMs) : 0;
      if (focusRemain === 0) focusedPlanetId = null;
      const focusRingAlpha =
        focusRemain > 0 ? (prefersReducedMotion ? 0.9 : clamp01(focusRemain / 900)) : 0;

      const { screenPlanets: nextScreenPlanets, planetLabels } = drawPlanets(
        sceneCtx,
        camera,
        viewAzimuth,
        lighting,
        cachedPlanets,
        hoveredPlanetId,
        focusedPlanetId,
        focusRingAlpha,
        animTime,
        resolvedWeather
      );
      screenPlanets = nextScreenPlanets;

      refreshTracks();
      const isExpanded = Boolean(sceneCanvas.closest('.is-expanded, :fullscreen'));
      const occupiedBoxes = buildHudOccupiedBoxes(camera, isExpanded);

      const issBackResult = drawIssBackArcs(
        sceneCtx,
        camera,
        viewAzimuth,
        activeTracks,
        focusedPass,
        hoveredIss,
        occupiedBoxes
      );

      const placedPlanetLabels = drawSkyLabelsNonOverlapping(
        sceneCtx,
        camera,
        occupiedBoxes,
        deepNightBoost,
        planetLabels,
        majorStarCandidates,
        constellationCandidates
      );

      // Seamless 360° Breckenridge Horizon Haze + Dual-Tile GPU Relit Panorama + Living World
      drawHorizonHazeRibbon(sceneCtx, camera, viewAzimuth, lighting, resolvedWeather);
      const horizonRgb = sampleHorizonRgb(viewAzimuth, lighting, resolvedWeather);
      const panoRendered =
        panoLoaded &&
        panoRelight.render(
          sceneCtx,
          camera,
          viewAzimuth,
          lighting,
          resolvedWeather,
          horizonRgb,
          lightningPulse,
          lightningAz,
          animTime,
          prefersReducedMotion
        );
      lastPanoRendered = panoRendered;
      lastSunAlt = lighting.sunAlt;

      if (panoRendered) {
        drawMechanicalLandmarks(
          sceneCtx,
          camera,
          viewAzimuth,
          lighting,
          animTime,
          resolvedWeather,
          prefersReducedMotion
        );
        drawWaterShimmer(
          sceneCtx,
          camera,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion,
          resolvedWeather
        );
        drawBreckenridgeNightLights(
          sceneCtx,
          camera,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion
        );
        drawBreckenridgeTraffic(
          sceneCtx,
          camera,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion,
          resolvedWeather
        );
        screenWildlife = drawTexasWildlife(
          sceneCtx,
          camera,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion,
          hoveredWildlife,
          resolvedWeather
        );
        drawSeamAtmosphereAndLivingForeground(
          sceneCtx,
          camera,
          viewAzimuth,
          lighting,
          animTime,
          prefersReducedMotion,
          resolvedWeather
        );
      } else {
        screenWildlife = null;
      }

      // Foreground celestial rise/set/noon observatory micro-pills
      if (showCelestialPaths) {
        drawCelestialPathLabels(
          sceneCtx,
          camera,
          viewAzimuth,
          lighting,
          cachedPaths,
          occupiedBoxes
        );
      }

      // Foreground ISS ghost trace, moving beacon & RISE/Peak/SET pills
      screenBeacons = drawIssForegroundOverlay(
        sceneCtx,
        camera,
        viewAzimuth,
        activeTracks,
        focusedPass,
        issBackResult.combinedPeakSatId,
        hoveredIss,
        animTime,
        prefersReducedMotion,
        occupiedBoxes,
        issBackResult
      );

      // Foreground planet title pills
      drawPlanetLabelsForeground(sceneCtx, camera, placedPlanetLabels);

      // Floating Scout & Theo pet reaction bubbles
      if (petReactions.length > 0 && panoRendered) {
        sceneCtx.save();
        const petFontSize = Math.round(12 * clamp(camera.panoScale, 0.9, 1.45));
        sceneCtx.font = `600 ${petFontSize}px system-ui, -apple-system, sans-serif`;
        sceneCtx.textAlign = 'center';
        sceneCtx.textBaseline = 'middle';
        for (let i = petReactions.length - 1; i >= 0; i--) {
          const r = petReactions[i];
          const age = (performance.now() - r.bornAt) / 1000;
          if (age >= 1.9) {
            petReactions.splice(i, 1);
            continue;
          }
          const dAz = wrap180(r.az - viewAzimuth);
          if (Math.abs(dAz) > camera.fovDeg * 0.56) continue;
          const rx = camera.width * 0.5 + dAz * camera.pxPerDeg;
          const ry =
            camera.stripTopY + r.yFrac * camera.stripDrawH - (18 + age * 22) * camera.panoScale;
          const alpha = clamp01(Math.min(age * 5, 1) * (1 - Math.max(0, (age - 1.1) / 0.8)));
          sceneCtx.globalAlpha = alpha;
          sceneCtx.shadowColor = 'rgba(6, 10, 18, 0.75)';
          sceneCtx.shadowBlur = 5;
          sceneCtx.fillStyle = r.color;
          sceneCtx.fillText(r.text, rx, ry);
        }
        sceneCtx.restore();
      }

      drawWeatherEffects(
        sceneCtx,
        camera,
        viewAzimuth,
        lighting,
        animTime,
        resolvedWeather,
        lightningPulse,
        lightningAz,
        prefersReducedMotion
      );

      drawCompassStrip(sceneCtx, camera, viewAzimuth);
      sceneCtx.restore();
    }

    updateHoverHitTest();
    emitStateIfChanged();
    needsStaticRedraw = false;

    const keepAnimating =
      !prefersReducedMotion ||
      targetAzimuth !== null ||
      targetZoom !== null ||
      Math.abs(velocityDegPerSec) > 0.4 ||
      isDragging ||
      petReactions.length > 0;

    if (keepAnimating) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  // Observers & Event Listeners
  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          syncCanvasDimensions();
          needsStaticRedraw = true;
          scheduleFrame();
        })
      : null;
  resizeObserver?.observe(sceneCanvas);
  if (skyCanvas.parentElement) {
    resizeObserver?.observe(skyCanvas.parentElement);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'resize',
      () => {
        syncCanvasDimensions();
        needsStaticRedraw = true;
        scheduleFrame();
      },
      { signal }
    );
  }

  const intersectionObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            const visible = entries.some((e) => e.isIntersecting);
            isInViewport = visible;
            if (visible) {
              lastFrameTs = 0;
              scheduleFrame();
            } else if (rafId !== 0) {
              cancelAnimationFrame(rafId);
              rafId = 0;
            }
          },
          { threshold: 0.02 }
        )
      : null;
  intersectionObserver?.observe(sceneCanvas);

  if (typeof document !== 'undefined') {
    document.addEventListener(
      'visibilitychange',
      () => {
        isDocumentHidden = document.hidden;
        if (!isDocumentHidden && isInViewport) {
          lastFrameTs = 0;
          scheduleFrame();
        } else if (isDocumentHidden && rafId !== 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { signal }
    );
  }

  motionQuery?.addEventListener(
    'change',
    (e) => {
      prefersReducedMotion = e.matches;
      if (prefersReducedMotion) {
        velocityDegPerSec = 0;
      }
      scheduleFrame();
    },
    { signal }
  );

  // Pointer drag + hover interaction on sceneCanvas
  sceneCanvas.style.cursor = 'grab';
  sceneCanvas.style.touchAction = 'pan-y';

  let dragStartX = 0;
  let dragStartY = 0;
  let activePointerId: number | null = null;

  sceneCanvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (isDragging && activePointerId !== null && activePointerId !== e.pointerId) return;
      isDragging = true;
      activePointerId = e.pointerId;
      targetAzimuth = null;
      velocityDegPerSec = 0;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragLastX = e.clientX;
      dragLastTs = performance.now();
      sceneCanvas.style.cursor = 'grabbing';
      try {
        sceneCanvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      scheduleFrame();
    },
    { signal }
  );

  sceneCanvas.addEventListener(
    'pointermove',
    (e) => {
      if (isDragging && activePointerId !== null && e.pointerId !== activePointerId) return;
      const rect = sceneCanvas.getBoundingClientRect();
      pointerX = e.clientX - rect.left;
      pointerY = e.clientY - rect.top;

      if (isDragging) {
        const now = performance.now();
        const dx = e.clientX - dragLastX;
        const dtSec = Math.max(0.004, (now - dragLastTs) / 1000);
        const dAz = -dx / Math.max(0.01, camera.pxPerDeg);
        viewAzimuth = wrap360(viewAzimuth + dAz);
        velocityDegPerSec = clamp(dAz / dtSec, -220, 220);
        dragLastX = e.clientX;
        dragLastTs = now;
        emitStateIfChanged();
        scheduleFrame();
      } else {
        updateHoverHitTest();
        if (needsStaticRedraw || prefersReducedMotion) {
          scheduleFrame();
        }
      }
    },
    { signal }
  );

  const endDrag = (e: PointerEvent) => {
    if (!isDragging) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    sceneCanvas.style.cursor = hoveredTarget ? 'pointer' : 'grab';
    try {
      if (sceneCanvas.hasPointerCapture(e.pointerId)) {
        sceneCanvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    if (prefersReducedMotion || Math.abs(velocityDegPerSec) < 8) {
      velocityDegPerSec = 0;
    }

    // Short click (not a pan drag): pet Scout/Theo or launch a night-sky shooting star
    if (e.type === 'pointerup' && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) < 6) {
      const rect = sceneCanvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      let petted = false;
      if (lastPanoRendered) {
        const panoHitScale = clamp(camera.panoScale, 0.85, 1.4);
        const scoutDelta = wrap180(179.0 - viewAzimuth);
        const scoutX = camera.width * 0.5 + scoutDelta * camera.pxPerDeg;
        const scoutY = camera.stripTopY + 0.815 * camera.stripDrawH;
        const theoDelta = wrap180(171.4 - viewAzimuth);
        const theoX = camera.width * 0.5 + theoDelta * camera.pxPerDeg;
        const theoY = camera.stripTopY + 0.848 * camera.stripDrawH;
        if (
          Math.abs(scoutDelta) <= camera.fovDeg * 0.54 &&
          Math.hypot(cx - scoutX, cy - scoutY) <= 36 * panoHitScale
        ) {
          petReactions.push({
            az: 179.0,
            yFrac: 0.75,
            text: '♥ good girl, Scout!',
            color: '#ffd97d',
            bornAt: performance.now(),
          });
          petted = true;
        } else if (
          Math.abs(theoDelta) <= camera.fovDeg * 0.54 &&
          Math.hypot(cx - theoX, cy - theoY) <= 28 * panoHitScale
        ) {
          petReactions.push({
            az: 171.4,
            yFrac: 0.80,
            text: '✨ purr...',
            color: '#e8f57a',
            bornAt: performance.now(),
          });
          petted = true;
        }
      }

      if (!petted && !prefersReducedMotion && lastSunAlt < -2 && cy < camera.horizonY - 14) {
        const clickAz = wrap360(
          viewAzimuth + (cx - camera.width * 0.5) / Math.max(0.01, camera.pxPerDeg)
        );
        const altNorm = clamp01((camera.horizonY - cy) / Math.max(1, camera.usableSky));
        const clickAlt = clamp(Math.pow(altNorm, 1 / 0.78) * 90, 10, 74);
        const dir = meteorRand() < 0.5 ? 1 : -1;
        activeMeteor = {
          startAz: clickAz,
          startAlt: clickAlt,
          endAz: clickAz + dir * (14 + meteorRand() * 12),
          endAlt: Math.max(4, clickAlt - (10 + meteorRand() * 10)),
          age: 0,
          duration: 0.65 + meteorRand() * 0.35,
        };
      }
    }

    scheduleFrame();
  };

  sceneCanvas.addEventListener('pointerup', endDrag, { signal });
  sceneCanvas.addEventListener('pointercancel', endDrag, { signal });
  sceneCanvas.addEventListener(
    'pointerleave',
    () => {
      pointerX = null;
      pointerY = null;
      if (!isDragging && hoveredTarget !== null) {
        hoveredTarget = null;
        hoveredIss = false;
        hoveredPlanetId = null;
        hoveredSun = false;
        hoveredMoon = false;
        hoveredStarId = null;
        hoveredWildlife = false;
        sceneCanvas.style.cursor = 'grab';
        emitStateIfChanged();
        if (prefersReducedMotion) scheduleFrame();
      }
    },
    { signal }
  );

  // Trackpad pinch-zoom (Ctrl/Meta + wheel) & horizontal pan without hijacking vertical scroll
  sceneCanvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const base = targetZoom ?? zoom;
        applyZoom(base * Math.exp(-e.deltaY * 0.0045), true);
        return;
      }
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.15 && Math.abs(e.deltaX) > 0.5) {
        e.preventDefault();
        targetAzimuth = null;
        velocityDegPerSec = 0;
        const dAz = (e.deltaX / Math.max(0.01, camera.pxPerDeg)) * 0.65;
        viewAzimuth = wrap360(viewAzimuth + dAz);
        emitStateIfChanged();
        scheduleFrame();
      }
    },
    { passive: false, signal }
  );

  // Keyboard 360° panning & optical zoom when canvas is focused
  sceneCanvas.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 22 : 8;
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        targetAzimuth = null;
        velocityDegPerSec = 0;
        viewAzimuth = wrap360(viewAzimuth + dir * step);
        emitStateIfChanged();
        scheduleFrame();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        applyZoom((targetZoom ?? zoom) + 0.15, true);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        applyZoom((targetZoom ?? zoom) - 0.15, true);
      } else if (e.key === '0') {
        e.preventDefault();
        applyZoom(1.0, true);
      }
    },
    { signal }
  );

  // Initial synchronous projection & render
  refreshStars(true);
  refreshPlanets(true);
  refreshTracks(true);
  emitStateIfChanged(true);
  scheduleFrame();

  return {
    setSolarContext(date: Date, solar: SolarState, isLiveOrPreview: boolean): void {
      currentDate = new Date(date.valueOf());
      currentSolar = solar;
      isLiveMode = isLiveOrPreview;
      refreshStars();
      refreshPlanets();
      refreshTracks();
      needsStaticRedraw = true;
      emitStateIfChanged();
      scheduleFrame();
    },

    setWeather(state: SkyWeatherState | null): void {
      resolvedWeather = resolveSkyWeather(state);
      if (!resolvedWeather.isThunderstorm) {
        lightningAgeSec = -1;
      }
      needsStaticRedraw = true;
      scheduleFrame();
    },

    setViewAzimuth(azimuthDeg: number, animate = false): void {
      const normalized = wrap360(azimuthDeg);
      velocityDegPerSec = 0;
      if (animate && !prefersReducedMotion) {
        targetAzimuth = normalized;
      } else {
        targetAzimuth = null;
        viewAzimuth = normalized;
        emitStateIfChanged();
      }
      scheduleFrame();
    },

    faceSun(animate = true): void {
      this.setViewAzimuth(currentSolar.azimuth, animate);
    },

    focusPass(pass: VisiblePass): void {
      focusedPass = pass;
      this.setViewAzimuth(pass.peakAz, true);
    },

    clearFocusedPass(): void {
      if (!focusedPass) return;
      focusedPass = null;
      needsStaticRedraw = true;
      scheduleFrame();
    },

    focusPlanet(planetId: PlanetId): ProjectedPlanet | null {
      refreshPlanets();
      const target = cachedPlanets.find((p) => p.id === planetId) ?? null;
      if (!target) return null;
      focusedPlanetId = target.id;
      focusedPlanetUntilMs = Date.now() + PLANET_FOCUS_DURATION_MS;
      this.setViewAzimuth(target.azimuth, true);
      return { ...target };
    },

    setShowCelestialPaths(show: boolean): void {
      if (showCelestialPaths === show) return;
      showCelestialPaths = show;
      needsStaticRedraw = true;
      scheduleFrame();
    },

    getShowCelestialPaths(): boolean {
      return showCelestialPaths;
    },

    getViewAzimuth(): number {
      return wrap360(viewAzimuth);
    },

    setZoom(nextZoom: number, animate = true): void {
      applyZoom(nextZoom, animate);
    },

    getZoom(): number {
      return zoom;
    },

    resetZoom(animate = true): void {
      applyZoom(1.0, animate);
    },

    getIssPasses(): VisiblePass[] {
      return passes.slice();
    },

    getVisiblePlanets(): ProjectedPlanet[] {
      refreshPlanets();
      return visiblePlanets.map((p) => ({ ...p }));
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      abortController.abort();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      skyDome.destroy();
      panoRelight.destroy();
      if (panoImg) {
        panoImg.onload = null;
        panoImg.onerror = null;
        panoImg = null;
      }
      if (uhdImg) {
        uhdImg.onload = null;
        uhdImg.onerror = null;
        uhdImg = null;
      }
      screenBeacons = [];
      screenPlanets = [];
      screenSun = null;
      screenMoon = null;
      screenStars = [];
      screenWildlife = null;
      activeTracks = [];
      cachedStars = [];
      cachedConstellations = [];
      cachedPlanets = [];
      visiblePlanets = [];
      petReactions.length = 0;
    },
  };
}
