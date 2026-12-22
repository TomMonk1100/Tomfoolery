/**
 * Photographs the Sky Window's own scenes, layer by layer, for land.py to cut out.
 *
 *   npm run dev                      (in another terminal)
 *   node plates.mjs [town …]         (all four places when none is named)
 *
 * Needs Playwright with its Chromium, like scripts/build-social-cards.mjs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const SITE = process.env.SITE ?? 'http://localhost:4321';
const OUT = path.join(process.env.LAB_WORK ?? '/tmp/lab', 'plates');

const WIDTH = 1672;
const HEIGHT = 940;
/** How much more sky than the painting a page may need above it. */
const EXTRA_SKY = 470;

const april = [2026, 4, 10];
const christmasEve = [2026, 12, 24];
/** When each picture is taken: a sun altitude in the morning or evening, or a time of day in minutes. */
const PLACES = {
  homestead: {
    view: 'homestead',
    day: { sun: [38, 'am'], date: april, clouds: 34 },
    dusk: { sun: [2.5, 'am'] },
    night: { minutes: 21.5 * 60, date: christmasEve },
  },
  ranch: {
    view: 'ranch',
    day: { sun: [38, 'am'], date: april, clouds: 38 },
    dusk: { sun: [2, 'pm'], clouds: 34 },
    night: { minutes: 21.5 * 60, date: christmasEve },
  },
  lake: {
    view: 'bridge-study',
    day: { sun: [38, 'am'], date: april, clouds: 38 },
    dusk: { sun: [0.5, 'pm'], date: [2026, 3, 20], clouds: 50 },
    night: { minutes: 19 * 60, date: christmasEve },
  },
  town: {
    view: 'town',
    day: { sun: [38, 'am'], date: april, clouds: 34 },
    dusk: { sun: [-4, 'pm'], clouds: 45 },
    night: { sun: [-12, 'pm'], date: christmasEve, clouds: 34 },
  },
};
/** The four layers: a taller sky, the sky behind the painting, the painting on it, and what moves in it. */
const LAYERS = {
  sky: { height: HEIGHT + EXTRA_SKY, painting: false },
  behind: { height: HEIGHT, painting: false },
  scene: { height: HEIGHT, painting: true },
  living: { height: HEIGHT, living: true },
};

/** Runs in the browser, where it can use the site's own engine. */
async function takePlate({ view, sun, minutes, date = [2026, 12, 21], clouds = 28, width, height, extra, painting, living }) {
  const from = (file) => import(`/src/scripts/${file}.ts`);
  const [renderer, camera, types, astro, stars, windows, life, observer] = await Promise.all([
    'sunroom/sky/renderer-v2', 'sunroom/sky/camera-v2', 'sunroom/sky/types', 'sky/astro',
    'sky/stars', 'sunroom/sky/windows', 'sunroom/sky/living-v2', 'sky/observer',
  ].map(from));
  const { BRECKENRIDGE_LAT: lat, BRECKENRIDGE_LON: lon, BRECKENRIDGE_TZ: zone } = observer;
  const picture = (src) => Object.assign(new Image(), { src });
  const at = (hour, minute = 0) => observer.resolveLocalWallTimeToUtcMs(...date, hour, minute, 0, zone);
  const altitudeAt = (ms) => astro.sunPosition(new Date(ms), lat, lon).altitude;

  let utcMs = at(Math.floor((minutes ?? 0) / 60), (minutes ?? 0) % 60);
  if (sun) {
    const [altitude, half] = sun;
    const start = at(half === 'am' ? 4 : 12);
    const everyMinute = Array.from({ length: 9 * 60 }, (_, i) => start + i * 60_000);
    const miss = (ms) => Math.abs(altitudeAt(ms) - altitude);
    utcMs = everyMinute.reduce((best, ms) => (miss(ms) < miss(best) ? ms : best));
  }

  const scene = await (await fetch(`/images/sunroom/windows/${view}.json`)).json();
  const [albedo, mask] = [picture(scene.albedo), picture(scene.mask)];
  await Promise.all([albedo.decode(), mask.decode()]);

  const when = new Date(utcMs);
  const sunAt = astro.sunPosition(when, lat, lon);
  const lighting = types.computeSkyLighting(when, sunAt);
  const weather = types.resolveSkyWeather({ cloudCover: clouds, weatherCode: 1, windSpeedMph: 8, windDirectionDeg: 180 });
  const facing = windows.WINDOW_CENTERS[view];
  const frame = windows.paintingFrame(width, height, view);
  const horizon = height > extra * 2 ? (scene.horizon * (height - extra) + extra) / height : (frame.y + scene.horizon * frame.h) / height;
  const level = camera.createRectilinearCamera(width, height, 1, facing, 0, 1);
  const cam = camera.createRectilinearCamera(width, height, 1, facing, camera.horizonPitchForRatio(height, level.baseVFovDeg, horizon), 1);

  const out = Object.assign(document.createElement('canvas'), { width: cam.backingWidth, height: cam.backingHeight });
  const paper = out.getContext('2d');
  if (living) {
    new life.LivingBreckenridgeLayer().render(paper, {
      viewId: view, camera: cam, sunAltDeg: sunAt.altitude, sunAzDeg: sunAt.azimuth,
      moonAltDeg: lighting.moonAlt, moonFrac: lighting.moonFrac, stormGlow: 0,
      windSpeedMph: 8, windDirectionDeg: 180, rainIntensity: 0, overcastFactor: weather.overcastFactor,
      animTimeSec: 40, nowMs: 0, month1to12: date[1], prefersReducedMotion: false, activeEventId: null,
      mothResting: false, konamiFireflyUntilMs: 0, meteor: null, speechBubble: null, painting: { ...frame, opacity: 1 },
    });
    return out.toDataURL('image/png');
  }
  const canvas = document.createElement('canvas');
  const stop = new AbortController();
  const window3d = renderer.createSkyWorldRenderer(canvas, stop.signal);
  const { azMinDeg, azSpanDeg, topAltDeg, bottomAltDeg, widthPx, heightPx } = scene;
  window3d.setAtlasImages(view, albedo, mask, { azMinDeg, azSpanDeg, topAltDeg, bottomAltDeg, widthPx, heightPx, wraps360: false });
  window3d.render({
    viewId: view, camera: cam, lighting, weather,
    lstRad: types.gmstRadians(when) + (lon * Math.PI) / 180,
    latRad: (lat * Math.PI) / 180,
    yearsSinceJ2000: (utcMs - Date.UTC(2000, 0, 1, 12)) / (365.25 * 864e5),
    animTimeSec: 40, cloudTimeSec: 40, stormGlow: 0, stormGlowAzDeg: 0, townGlowAzDeg: 274.5,
    stars: stars.projectStarCatalog(when, lat, lon).stars, prefersReducedMotion: false,
    painting: { ...frame, opacity: painting ? 1 : 0 },
  });
  paper.drawImage(canvas, 0, 0);
  window3d.destroy();
  stop.abort();
  return out.toDataURL('image/png');
}

const wanted = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.goto(`${SITE}/robots.txt`);
for (const [place, { view, ...lights }] of Object.entries(PLACES)) {
  if (wanted.length && !wanted.includes(place)) continue;
  for (const [light, moment] of Object.entries(lights)) {
    for (const [layer, shape] of Object.entries(LAYERS)) {
      const url = await page.evaluate(takePlate, { view, ...moment, ...shape, width: WIDTH, extra: EXTRA_SKY });
      writeFileSync(path.join(OUT, `${place}-${light}-${layer}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
    console.log(place, light);
  }
}
await browser.close();
