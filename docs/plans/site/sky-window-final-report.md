# Breckenridge Sky Window Overhaul — Wrap-Up & Publication Report

Date: 2026-12-19
Status: **Ready to push (Phases 0–9 built & locally verified; Phase 10 final Neon audit deferred per owner usage wrap-up)**
Baseline commit: `eab3d46`

## 1. Local Preview & Production Routes

- Home inline window: `/` (`#sky-window`, compact 9-button chrome, opens full theater via **Expand**)
- Standalone second-monitor window: `/sky/` (added to `search-index.json`, suspends background `#atmosphere-canvas`)
- Local dev command: `ASTRO_TELEMETRY_DISABLED=1 ./node_modules/.bin/astro dev --background --port 4321`

## 2. Visual Summary (Baseline vs Overhaul)

- **Artwork:** Replaced the single `7200×1016` (`20 px/deg`, 89 alpha regions, north seam delta `8.72`) strip with a seamless `6 × 4096×2048` wrapped-gutter WebP tile pyramid (`68.27 px/deg`, `0.5°` neighbor gutter, `4.44 MiB` total / `~0.75 MiB` active per sector), `6 × 2048×1024` companion masks, `4096×1024` always-resident overview, `103.6 KiB` HTML LCP/no-JS poster, and a dedicated **Bridge Study** (`4096×1536`, water mask extended to `-28°`, left highway abutment). North seam delta dropped **`8.72 → 2.70`**.
- **Atmosphere:** Single WebGL2 context with physically informed atmospheric scattering, `RGBA16F` paraboloid cloud map (perceptual `sqrt()` `RGBA8` fallback), chord-length Sun & Moon disks, dynamic cloud illumination, smooth twilight/blue-hour transitions, Bortle-3 starfield, water specular sheen & bridge headlight reflections, and `webglcontextrestored` full FBO + tile recovery.
- **UI & Drawers:** Unobstructed Home view (`9` buttons, `>=44×44px` touch targets, `>=12px` mono), Astro-scoped `:global(...)` styling for dynamically populated Tonight/Field Notes cards, expandable `70vh` drawer height with `0px` clipping on `Tonight & Weather`, flex-locked theater chrome (`min-height: 0` stage / `flex: 0 0 auto` chrome), and keyboard `Escape` cascade + `Tab` focus trap with focus restore.
- **Verification captures (local artifact folder):**
  - Baseline: `scratch/captures/baseline/01..08.png`
  - Final production `dist/`: `scratch/captures/final/01..13.png` (Home inline, North Ranch, Burch blue-hour emerald `B`, Tonight & Weather drawer, Field Notes drawer, `/sky/`, Bridge Study blue hour, Settle In auto-hidden, Mobile `390×844@2x`, Polaris Check + Paths, 4K `3840×2160` `2.0×` zoom, no-JS HTML poster, post-`WEBGL_lose_context` restore).

## 3. Summary of Implemented Changes

- **Geography & Camera (`src/scripts/sky/observer.ts`, `scene-clock.ts`, `src/scripts/sunroom/sky/landmarks.ts`, `camera-v2.ts`, `input.ts`, `glsl-camera.ts`):** Unified 3D rectilinear perspective camera with zenith-safe orthonormal basis, 360° yaw, overhead look-up, pinch/wheel zoom (canceling active glides on manual zoom), keyboard controls, DST-safe wall-clock math, and `0.152 px` max CPU↔GPU reticle parity.
- **Tiled Pipeline & Validator (`scripts/build-sky-assets.mjs`, `scripts/check-sky-assets.mjs`, `scripts/sky-art-utils.mjs`, `assets/sunroom/v2/raw/`, `public/images/sunroom/v2/`):** `12/12` validator checks pass; `west-demo-*` archived out of `public/`; total runtime `public/images/sunroom/v2/` is `6.3 MiB` on disk.
- **Renderer & Engine (`src/scripts/sunroom/sky/renderer-v2.ts`, `engine-v2.ts`, `tiles.ts`, `scheduler.ts`, `celestial-overlay.ts`):** Active 3-slot tile streaming over always-resident overview, defensive per-slot `u_tileHasMask`, lazy celestial guide overlay (`0` alloc when OFF), `pendingSwitchTimer` race-condition guard on rapid view switching, `IntersectionObserver` + `visibilitychange` pausing (`0` draws while hidden), `MAX_TEXTURE_SIZE` guard, separate Canvas 2D fallback, Bridge Study yaw clamp `[42°, 138°]`, and `capturePostcardBlob()` PNG export (no `preserveDrawingBuffer`).
- **Living Breckenridge (`src/scripts/sunroom/sky/living-v2.ts`, `audio.ts`, `events.ts`):** Articulated 12-blade Aermotor windmill + tail vane, ~7s oilfield pumpjack, two-stage Burch emerald `B` dusk warm-up, oil lantern glow + orbiting/resting moth, Scout & Theo golden-hour warm patch + Hearthwood tap bubbles, fireflies (+ Konami celebration), late pickup headlights, armadillo/opossum schedule, soaring birds, single shooting star, subtle seasonal scenery wash, US-180 bridge cars behind guardrail with water reflections, silent-by-default Web Audio soundscape.
- **Observational Data (`src/scripts/sky/weather-client.ts`, `satellites.ts`, `astro.ts`, `stars.ts`, `netlify/functions/satellites.mjs`):** Coalesced, hidden-tab-paused, exponential-backoff Open-Meteo client with `current.time` observation age and linked **"Weather by Open-Meteo"** CC BY 4.0 attribution; J2-perturbed LEO orbital propagator with `isEpochStale` (>48h), weekday/time ISS pass labels, `passVisibilityLabel()`, exact-instant previews hiding live weather, and strict upcoming evening→dawn planet scanning.
- **Second Monitor & Integration (`src/components/SkyWindow.astro`, `src/pages/sky.astro`, `src/scripts/sunroom/sky/ui-controller.ts`, `src/components/SunroomWorkbench.astro`, `src/scripts/sunroom/workbench.ts`, `src/pages/search-index.json.ts`, `src/scripts/atmosphere.ts`, `src/scripts/solar-engine.ts`):** Home/Explore/Settle In modes (`4.2s` auto-hide, first-tap reveal), Fullscreen fallback, Wake Lock, Quality tiers (`auto`/`low`/`high`), **Remember this chair** (`localStorage` try/catch, live time on reopen), bounded ~12s **Watch last light** timelapse, `suspendAtmosphereCanvas(bool)` ref-counted pause, zero `tomfoolery:sky-mode` mutation on preview/reset.

## 4. Feature Guide

- **Home (`/#sky-window`):** Drag or use arrow keys to pan 360° and look straight overhead (`U`). Use **N/E/S/W** compass buttons, **Look up**, **Pause**, **Settle in**, **Expand**, or **New tab ↗**.
- **Explore (Expanded / `/sky/`):** Adds **Burch B**, **Sun**, **Town 360° / Bridge Study**, **+/− zoom**, **Tonight & Weather** (live Open-Meteo + weekday-labeled ISS passes + upcoming dark-sky planets with one-click exact previews), **Field Notes** (quiet discovery index), **Display & Sound** (quality tier, Settle In clock mode, opt-in Window sounds, Wake Lock, Remember this chair), **Paths** (OFF by default), **Polaris Check**, 5-minute DST-aware **Texas sun** scrubber, **Watch last light**, and **Save postcard**.
- **Settle In:** Auto-hides controls after ~4.2s leaving only the optional corner clock; first tap reveals controls without triggering hidden buttons. `Escape` cascades cleanly: Drawer → Settle In → Expand.

## 5. Easter Egg Guide (Spoilers)

All 12 quiet entries are also indexed calmly inside **Field Notes**:
1. **The last warm patch** — Late golden hour in the south meadow: Theo claims the last sunny slab before Scout.
2. **The B comes on** — Civil dusk (`2° → -4°` sun alt): Burch Hotel emerald `B` warms up in two stages.
3. **Moth duty** — Calm evening by the oil lantern; tapping lets the moth rest while Theo tracks it.
4. **The late pickup** — Night headlights crest the farm road/bridge, pause by the gate, and dim toward town.
5. **Make a wish** — Deliberate tap on open dark sky launches one quiet shooting star.
6. **Scout knows the road** — Scout lifts her ears a beat before the scheduled truck enters view.
7. **North star lesson** — Clear night **Polaris Check** traces Big Dipper pointer stars to Polaris (~`32.8°–33.4° N`).
8. **One small landing** — Clicking/studying the Moon notes the ~1.28s light-travel time and links to `/game`.
9. **Wildlife patrol** — Quiet nocturnal armadillo/opossum appearances along the meadow edge.
10. **The light left on** — Warm Courthouse / Walker St windows holding through evening.
11. **Hubbard Creek night cars** — US-180 Bridge Study traffic behind the guardrail casting broken water reflections.
12. **Konami fireflies** — Entering the Konami code triggers a calm firefly celebration (`tomfoolery:fireflies`).

## 6. Verification & Benchmarks (Honest Local Measurements)

Environment: macOS · Node `v24.11.1` · Headless Chrome `159.0.8154.110` (ANGLE SwiftShader software WebGL2, serving production `dist/` with no dev toolbar).

| Check / Metric | Phase 0 Baseline (`eab3d46`) | Final Production `dist/` | Result |
| --- | ---: | ---: | --- |
| `npm run verify` (contrast, assets, `tsc`, Vitest, `astro build`) | 38 files / 356 tests | **43 files / 378 tests · 3767 pages built** | **PASS** |
| `node scripts/check-sky-assets.mjs` | N/A | **12/12 checks passed** | **PASS** |
| `git diff --check` | N/A | **0 whitespace issues** | **PASS** |
| North seam mean RGBA delta | `8.72` | **`2.70`** | **-69%** |
| SwiftShader `/sky/` `1280×720@2x` frame pacing | `4 frames` · p50 `316.7 ms` · p95 `1316.6 ms` | `6–12 frames` · p50 `16.7–216.7 ms` · p95 `216.6–233.3 ms` *(oscillates w/ idle scheduler cadence)* | **-32% to -95% p50, -82% p95** |
| SwiftShader `/sky/` `1280×720@1x` | — | `9–11 frames` · p50 `216.7 ms` · p95 `233.2–233.3 ms` | Verified |
| DOM audit (Home inline) | sub-12px mono, `<44px` buttons | `9` btns, `0` `<44px`, `0` `<12px`, `0` `button[role="listitem"]`, Open-Meteo link present, guide canvas OFF | **PASS** |
| Tonight drawer button heights & clipping | clipped / unstyled | `[44–50px]`, `0 px` bottom clipped | **PASS** |
| Keyboard Escape cascade & Tab focus trap | missing | Drawer → Settle In → Expand, focus restored, Tab wraps (`25` focusables) | **PASS** |
| `10×` Expand/Close & `10×` view-switch heap | — | `3.19 → 3.00 MB`, `5.91 → 3.24 MB` | **Stable** |
| Hidden-tab pause/resume | always animating | `0` draws while hidden, `5` after restore | **PASS** |
| 4K `3840×2160` zoom button (`5×` clicks) | — | **`2.0×`** crisp tiles | **PASS** |
| Live `WEBGL_lose_context` restore | fatal `getContext('2d')` null | Lost poster shown → restored poster hidden | **PASS** |
| `200%` zoom viewport (`640×360`) | — | `overflowX: false` (`640/640`) | **PASS** |
| Denied `localStorage` chair save | uncaught throw possible | Clean toast `"Storage unavailable — view not saved."` | **PASS** |
| Console / page errors | `0` | **`0`** | **PASS** |

## 7. Gemini Neon Independent Review Log & Scorecard

Detailed findings are recorded in `docs/plans/site/sky-window-neon-reviews.md`.
- **Phase 0 Baseline:** `46.2 / 100` (Round 2 doc gate **PASS**)
- **Phase 1 Geography & Camera:** **PASS** (`0.152 px` reticle parity)
- **Phase 2B West–NW Proof:** **PASS** — **`84.1 / 100`** (0 BLOCKER / 0 MAJOR)
- **Phase 3B Full 360° Tiled Town & Bridge Study:** **PASS** — **`87.6 / 100`** (+41.4 pts vs baseline; 0 BLOCKER / 0 MAJOR; Visual `90`, Resolution `93`, Camera `94`, Geo/Astro `92`, Atmosphere `89`, Perf `86`, UX/A11y `66` prior to UI integration, Personality `83`, Reliability `90`)
- **Phase 10 Final Independent Audit:** **Deferred** (per owner's usage wrap-up directive — NOT claimed as passed or scored at 95+).

## 8. Known Limitations & Untested Scenarios

- **Untested real hardware/browsers:** Physical iPhone, iOS Safari, Android devices, Firefox, real hardware GPU frame timings (`EXT_disjoint_timer_query`), live VoiceOver/NVDA screen-reader pass, 2-hour thermal/memory soak, and live Netlify `/api/satellites` edge function after deploy.
- **Asset HTTP 429 disclosure:** `image-generator` returned HTTP 429 (`RESOURCE_EXHAUSTED`) after 10 bespoke plates. Scout & Theo were preserved from the owner's existing `public/images/sunroom/breckenridge-360-uhd.webp` via solid polygon matting & fringe cleanup; `pecan`/`scrub` mott variants were composited from `west-live-oak-a.png`.
- **Orbital propagator:** `src/scripts/sky/satellites.ts` is a pure-TS J2-perturbed Keplerian LEO propagator (not full `satellite.js` SGP4).
- **Offline fresh-storage test:** Headless offline test ran with warm `localStorage` cache from step 1 (`glReady: true`, cached weather/CelesTrak retained cleanly); cold empty-storage offline fallback relies on code path `"Weather unavailable offline"`.

## 9. Recommended Future Improvements

1. Run a fresh **Phase 10 Gemini Neon independent audit** on the live deployed URL when usage resets.
2. Optionally regenerate bespoke Scout, Theo, pecan, and mesquite plates after image quota resets.
3. Optionally upgrade `src/scripts/sky/satellites.ts` from J2 Keplerian to full `satellite.js` SGP4.
4. Spot-check live `/sky/`, fullscreen, audio, wake lock, and `/api/satellites` on a physical iPhone (iOS Safari) and desktop Firefox.

## 10. Publication & Rollback Plan

- **Push scope:** Single batched commit containing ONLY Sky Window overhaul files (leaving unrelated untracked files untouched: `GEMINI-MOON-LANDER.md`, `docs/family-import/*`, `docs/plans/site/sunroom-overhaul-orchestrator.md`, `scripts/clean-pano-alpha.mjs`).
- **Legacy assets preserved:** `public/images/sunroom/breckenridge-360*.webp`, `src/scripts/sunroom/sky/camera.ts`, `src/scripts/sunroom/sky-window-360.ts`, and `sky-camera.test.ts` remain untouched for safe rollback.
- **Post-push check:** Verify the single Netlify deploy succeeds, check `/`, `/#sky-window`, `/sky/`, and `/api/satellites`.
- **Instant rollback:** `git revert <commit-sha> && git push` (or restore previous Netlify deploy from the Netlify dashboard).
