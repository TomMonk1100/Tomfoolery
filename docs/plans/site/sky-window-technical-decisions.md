# Breckenridge Sky Window — Technical Decisions & Architecture

Status: Hardened post–Neon Phase 0 review (pending Phase 0 greenlight).

## 1. Core Architectural Pillars

### D1. Single-Source Observer, Clock & Geographic Manifest
- **`src/scripts/sky/observer.ts`**: Single side-effect-free source of truth for `BRECKENRIDGE_LAT = 32.7557`, `BRECKENRIDGE_LON = -98.9023`, `BRECKENRIDGE_TZ = 'America/Chicago'`, Earth mean radius `6371.0088 km`, spherical `bearingAndDistance()`, and DST-safe Chicago wall-clock helpers (handles 23/24/25-hour days on March 8 & Nov 1, 2026, returning explicit `CDT`/`CST` labels). Re-exported from existing modules (`atmosphere.ts`, `solar-engine.ts`, `sky/types.ts`) for full backward compatibility.
- **`src/scripts/sky/scene-clock.ts`**: Immutable `SceneSnapshot` per frame separating UTC instant (astronomy/time-of-day) from monotonic `animTime` (wind/motion/fades). Handles `live`, `preview`, `light-study`, and `paused` cleanly without ever mutating the site's persisted `tomfoolery:sky-mode` preference. Completely decoupled from `atmosphere.ts`'s `CANONICAL_FORCED_GEOMETRY` synthetic solar overrides.
- **`src/scripts/sunroom/sky/landmarks.ts`**: Replaces hardcoded `landmarkFromAzimuth` quadrants with separated `GeographicReference`, `IllustratedAnchor`, and `CameraPreset` records (with `sourceId`, `pointMeaning`, `bearingPolicy`, `precisionClass`, `visibility`). Preserves owner privacy strictly (public town simulation point only).
- **Geography resolution**:
  - **Town view (`town`)**: True north (0°) ranch/windmill/pumpjack/Polaris; East (90°) sunrise road toward Caddo (low horizon, pale gravel, fence, scissor-tailed flycatchers); South (165°–205°) Lake Daniel glimpse (SSE ~165°), oak meadow clearing with Scout & Theo, lantern, and clearly labeled illustrative Burch Hotel town massing; West (270°–285°) Stephens County Courthouse (~274.5°), Walker Street brick facades, oil derrick & water tower silhouette, road sign toward Hubbard Creek; Northwest (300°–335°) sweeping distant view of Hubbard Creek Reservoir waters and wooded banks (Paul Prater Landing ~325.0° NW) with room for the June solstice sunset (~298.3°).
  - **Bridge study view (`bridge-study`)**: Explicit second illustrated location at Hubbard Creek Reservoir / Mile-Long Bridge (US-180) with ~450 ms dissolve (instant under reduced motion), own observer origin / honest labeling, measured bridge deck spline, piers grounded in water, foreground guardrail occlusion mask, and dynamic headlight/moonlight water reflection.

### D2. Unified Rectilinear 3D Perspective Camera (`src/scripts/sunroom/sky/camera.ts`)
- Exact ENU basis (`x = East, y = Up, z = North`), clockwise yaw `A` from North, pitch `P` from horizon up to `+90°` zenith (analytical `right = (cos A, 0, -sin A)` stays non-singular at `P = +90°`; previous yaw retained at the pole; caption reports `Overhead`).
- Exact CPU↔GLSL inverse ray equations:
  - `f = H / (2 * tan(vFov / 2))`, `cx = W / 2`, `cy = H / 2`
  - `ray(x, y) = normalize(forward + right * (x - cx)/f + up * (cy - y)/f)`
  - `project(dir)`: clip if `z <= eps`, `x = cx + f * dot(dir, right)/z`, `y = cy - f * dot(dir, up)/z`
- **Exact CPU↔GPU parity at fractional DPR**: GLSL computes `u = gl_FragCoord.x / u_backingSize.x`, `v = 1.0 - gl_FragCoord.y / u_backingSize.y`, `x = u * u_cssSize.x`, `y = v * u_cssSize.y` so `Math.round(w * dpr)` introduces zero sub-pixel offset between CPU `project()` and GLSL `ray()`.
- **Dynamic pitch floor (zero bottom holes on any aspect)**: `minPitchDeg = Math.max(desiredMinPitch, lowestCoveredAltDeg + vFovDeg / 2)`. Terrain art extends to `-45°`, and the world shader fills `-45°` to `-89°` nadir with a seamless painted/procedural warm ground apron so even portrait `vFov = 78°` never exposes an empty hole or clamps zenith (`+90°` always reachable).
- **Dynamic zoom bounds (zero `hFov > 105°` stretch or excessive magnification)**: `vFov = 2 * atan(tan(baseVFov / 2) / zoom)`. Constrain `minZoom` so `hFov <= 105°` AND `vFov <= 78°` AND `vFov >= 42°` at base zoom (`1.0`). Constrain `maxZoom` per viewport/tile tier so center texel magnification stays modest (≈ `1.85×` baseline ceiling at 4K with 64 px/deg tiles, up to `2.4×` on focused landmark plates authored at 96–128 px/deg where justified). Never hardcode blind `0.85×–2.2×`.
- **Pole-safe drag & input contract**:
  - Focal-length angular drag scaled by `1 / f`, with smooth zenith damping above `+70°` so dragging at `+85°` never whips/explodes by `1 / cos(P)`.
  - Track `maxDragExcursionPx` during the entire gesture; click actions (pets, landmarks, meteor wish) require `maxDragExcursionPx < 6`, preventing drag-out-and-back false clicks.
  - Cancel inertia if pointer held stationary `> 90 ms` before lift, on new input, blur, cancel, or lost capture.
  - **Never `preventDefault()` browser `Ctrl/Meta + wheel`**; preserve browser zoom shortcuts everywhere. Inline touch uses `touch-action: pan-y` (normal page scroll); active theater / `/sky/` uses `touch-action: pinch-zoom` with explicit `+`/`−`/direction/pitch buttons.
- **Horizon & framing**: Default horizon ~60–64% height (`pitch = atan((desiredHorizonY - cy) / f)`). Preset fitting solver ensures primary subject (e.g. Burch Hotel or Courthouse) sits cleanly between real HUD rects on desktop AND portrait phones.
- **Spherical path subdivision**: Project Sun/Moon/ISS/constellation arcs as short spherical segments subdivided until projected curvature error `< 0.5 CSS px`, clipped cleanly to near plane (`z > eps`) with zero wrap chord across the viewport.
- **Skyline occlusion profile**: Derived offline from opaque alpha silhouettes (+ open truss transparency flag) so stars/planets hidden behind solid roofs never draw or receive hovers.
- **Migration safety**: Legacy `camera.ts` invariants remain preserved during transition; keep legacy controller behind an isolated dev switch until v2 completes Phase 3–4.

### D3. Single-Context WebGL2 World Renderer (`src/scripts/sunroom/sky/renderer.ts`)
- **Single WebGL2 context** renders the entire world in **linear light**, with **one** filmic/ACES-inspired tone-map + linear→sRGB conversion + **static** screen-space triangular dither (NO `u_cloudTime` inside dither hash!).
- **HTML poster + safe Canvas 2D fallback (zero `getContext('2d')` trap!)**:
  - Always render a static `<img class="sky-window__poster">` underneath for instant LCP, zero CLS, no-JS completeness, and instant cover on `webglcontextlost`.
  - If WebGL2 is unavailable or suffers repeated context losses (≥ 2 in session), **lazily mount a fresh `<canvas>` element** for the Canvas 2D fallback—NEVER call `getContext('2d')` on a `<canvas>` that already acquired `webgl2`!
  - Optional **on-demand 2D guide overlay `<canvas>`** created/cleared ONLY when celestial paths or constellation guides are explicitly toggled ON (zero backing allocation in default Home or Settle In modes, saving ~31.6 MiB at 4K!).
- **Pass 1 — Cached Sky-View LUT (Hillaire-inspired)**: `256×128` directional lookup keyed by non-linear horizon-packed elevation and relative solar azimuth. Updated only on meaningful solar/weather/exposure change (`> 0.1°` or cloud transition). Feature-detect `EXT_color_buffer_half_float` / `EXT_color_buffer_float`; provide an explicit **RGBM `RGBA8` packed fallback** when float render targets are unavailable. Separate sharp solar disk & tight Mie halo so the Sun never blurs into LUT texels.
- **Pass 2 — Analytic Celestial Sphere**: Direct high-precision rendering of Sun, Moon (topocentric parallax corrected, tangent toward Sun projected through camera basis for pitch-invariant crescent orientation, earthshine, subtle maria), Hipparcos bright stars as **screen-round instanced quads** (zero zenith/edge streaks!) with epoch precession, subtle Bortle-3 J2000 Milky Way + Great Rift (suppressed under clouds/moonlight/twilight — NO neon ribbon wallpaper!).
- **Pass 3 — Hemispherical World-Direction Cloud Map**: Two layers (wind-aligned high cirrus + Beer-Lambert/dual-lobe HG lower cumulus + horizon bank) cached in a **zenith-centered hemispherical octahedral/paraboloid map** (zero zenith pinching, zero 0°/360° seam, 100% camera-rotation invariant!). Fixed cirrus wind-coordinate bug (drift aligned strictly to wind vector). Half-resolution, updated at 6–12 Hz or on scrub/weather change. Composited **OVER** stars/Moon/Sun so dense clouds physically obscure celestial bodies!
- **Pass 4 — Layered Illustrated Environment & Relighting**:
  - Derivative-safe mipmapped sampling (`textureGrad` using gradients computed **before** cyclic azimuth wrapping, eliminating `textureLod(..., 0.0)` aliasing and wrap-seam mip artifacts!).
  - **Premultiplied linear-light textures** (`UNPACK_PREMULTIPLY_ALPHA_WEBGL = 0` with pre-premultiplied linear assets OR `RGB` edge-bleed + explicit premultiply inside linear build pipeline) so `gl.LINEAR` never bleeds cyan/black background RGB into opaque tree/roof edges!
  - Multi-resolution WebP tiles (`overview` always resident + `16 / 32 / 64 px/deg` progressive sectors with 6 px gutters from continuous master incl. 359°↔0° wrap), LRU byte-budgeted cache (`32 MiB` constrained / `80 MiB` desktop / `128 MiB` 4K).
  - Companion data masks (`emissive` windows/lamps/B-sign, `water` shoreline mask, `facing/normal` plane orientation, `wetness/porous` darkening, `occlusion` silhouette/guardrail).
- **Pass 5 — Living World**: Same WebGL2 linear-light pipeline & aerial perspective haze for all animated rigs (windmill rotor, pumpjack beam, vehicles, Scout/Theo poses, water ripples/Fresnel reflections, rain, soft storm brightening). NO "pasted flat vector stickers" unlit over watercolor terrain!

### D4. Art Direction, Resolution Math & Cohesion Pipeline
- Preserve the **warm Texas field-journal ink-and-watercolor aesthetic** (walnut `#221A12` contours, warm gouache washes, authentic Breckenridge silhouettes).
- **Native 64 px/deg strategy (no upscaled 1K AI strips)**:
  - Distant rolling hills: 16–32 px/deg continuous seamless painted band (360° wrapped, extending to `-45°`).
  - Hero landmarks (Courthouse, Burch Hotel, Walker St storefronts, live oaks, red barn, Scout & Theo, longhorns): authored as **dedicated high-resolution individual plates** (effective 64–128 px/deg when placed into their angular span) projected cleanly from tangent planes into the master offline — **zero cylindrical bowing, zero upscaling, zero pseudo-lettering!**
  - Static precision structures (water tower legs + crisp `"BRECKENRIDGE"` typography, oil derrick truss, downtown window grids, storefront cornices, utility poles/wires, barbed-wire fences, Burch `B` steel frame + bulb sockets): rendered in **warm walnut hand-inked vector brushwork with organic nib/grain jitter** and **composited directly into the offline 64 px/deg master + matching emissive/normal/alpha masks** via `scripts/build-sky-assets.mjs` (NOT flat runtime Canvas 2D stickers!).
- **Zero-halo matting**: Every isolated sky-free plate undergoes background-color distance/luminance matting + **color despill & iterative RGB edge-bleed** into transparent pixels before premultiplied linear-light mip generation. Every hero silhouette is inspected at 100% and 200% over **white, near-black (`#0D1016`), and magenta (`#FF00FF`)** mattes before atmosphere is enabled.
- **CSP compliance (`netlify.toml`)**: Production CSP is `worker-src 'self'` (no `blob:`) and `script-src 'self' 'unsafe-inline'` (no `'wasm-unsafe-eval'`). Therefore:
  - **No WASM / KTX2 Basis transcoders** in this release; stick to native WebP + lossless WebP/PNG masks.
  - Any background worker (astronomy / pass search) MUST be shipped as a **same-origin static `.js` module** (never inline/blob `?worker`!).
- **Rollback safety**: Existing `public/images/sunroom/breckenridge-360*.webp` remain untouched. New assets live in `public/images/sunroom/v2/` with content-hashed manifest, reproducible `scripts/build-sky-assets.mjs`, and strict `scripts/check-sky-assets.mjs` validator.

### D5. Performance & Idle Power Scheduler
- Demand-driven `Scheduler` per instance:
  - Active drag / zoom / transition: 60 fps desktop / 30 fps constrained
  - Settled calm visible scene: 12 fps (clouds 6–8 Hz, gentle water/grass)
  - Paused / static / reduced-motion: 0 rAF frames (redraw strictly on invalidation)
  - Hidden / offscreen: 0 rAF frames, suspend weather polling & ambient timers; suspend `atmosphere.ts` particle canvas during opaque theater and on `/sky/`.
- Separate camera events from astronomy/UI events: **zero** `TONIGHT_SCAN_HOURS`, weather fetch, or chip DOM rebuild on yaw/pitch/zoom changes!
- Adaptive Auto quality tier (2s rolling work-time sample excluding idle sleeps; lower one lever at a time; 10s hysteresis before stepping up; user choices: `Low power`, `Auto`, `High detail`).

### D6. Astronomy, Weather & ISS Fixes
- Add **topocentric lunar parallax** to `moonPosition` (~1° horizon accuracy fix) and **J2000→date precession** to star catalog & Milky Way (~0.36° fix). Evaluate `astronomy-engine` offline fixtures (or upgrade solar/lunar/planet models where error exceeds 0.5° Sun / 1° Moon & planets).
- Fix `solar-engine.ts` `resolvePhaseLabel` so **winter solstice noon (+33.8°)** never displays `"Morning Paper"` (use hour-angle / transit proximity + solar altitude, not rigid `altitude >= 38°`!).
- Fix `workbench.ts` weather pill so **live weather never displays over Preview times** (show forecast slice if available, otherwise `"Light study"`).
- Fix `sunroom-solar-range` to integer elapsed minutes (5-min keyboard step, exact readout).
- Fix `TONIGHT_SCAN_HOURS` to search from applicable evening through following dawn (or now through remaining dawn), never a past 5:30 AM.
- Fix ISS preview so selecting a pass uses the **exact absolute `pass.peakTime` instant** for Sun, Moon, stars, and planets (never `previewSolarHour(passHour)` on today's date!).
- **Adopt `satellite.js` SGP4 for ISS (25544)**, pure JS (CSP-safe), lazy-loaded after first interactive paint.
  - Update `netlify/functions/satellites.mjs` additively to preserve `MEAN_MOTION_DOT`, `MEAN_MOTION_DDOT`, `BSTAR`, `REV_AT_EPOCH`, `ELEMENT_SET_NO`, `EPHEMERIS_TYPE`, `CLASSIFICATION_TYPE`, `OBJECT_ID`.
  - Reject missing `EPOCH` (never fabricate `now`), normalize zone-free GP epochs as UTC, preserve `fetchedAt`/`stale`/`source` end-to-end.
  - Classify `Daylight pass` vs `Pass above horizon` vs `Likely visible`; suppress precise live sighting recommendations when element age > 48h.
- **Open-Meteo weather**: Store `current.time` model valid timestamp separately from retrieval time; coalesce concurrent requests; pause when hidden; exponential error backoff; add linked **Weather by Open-Meteo** attribution + license note beside displayed weather.

### D7. UX Modes, Standalone `/sky/` & `DESIGN.md` Compliance
- Reusable `<SkyWindow />` shared by Home (`/#sky-window`) and standalone `/sky/` route (exposed in Command Palette).
- **Strict `DESIGN.md` compliance**:
  - All functional mono labels **`>= 12px` (`0.75rem`)** (fixing baseline's `9–11px` CSS & `9.5px` canvas pills!).
  - All interactive buttons/controls **`>= 44×44px` touch targets**.
  - Native `<button>` inside `<li>` (never `<button role="listitem">`).
  - Warm Hearthwood tokens/shadows on paper chrome; dark glass over-sky HUD documented as authored dark surface exception with `>= 4.5:1` contrast over both noon clouds and midnight sky.
- **Three calm modes**: **Home** (quiet single status line, compass, Look up, Expand, Settle in, Pause; NO overlapping pill over Burch `B`!; paths default OFF), **Explore** (compass, presets incl. Bridge Study, aim, zoom, Now/Preview, Tonight drawer, Field Notes, Remember this chair, Postcard export, Settle in), **Settle in** (auto-hide after 4s unless focused/hovered/pinned/drawer; first tap reveals without activating hidden action; Just view / Clock / Clock + next event; optional Wake Lock; optional calm Web Audio soundscape off by default).
- **"Return to now" & Preview isolation**: Never overwrite the visitor's persisted `tomfoolery:sky-mode` preference when scrubbing or returning to live. Preserve existing `Layout.astro` `[data-sky-toggle]` and `atmosphere.ts` exports cleanly.

## Phase 1 Dev Harness
- Add a lightweight dev/debug hook (`window.__skyDebug`, active only in dev or `?skyDebug=1` read-only inspection) to pin exact Section 13 UTC fixtures, camera pose, weather, reticle verification (`CPU project()` vs `GPU ray()`), and deterministic event checks without touching production UI.
- Keep `src/scripts/sunroom/sky-window-360.ts` cleanly delegating between legacy vs v2 via a local flag during Phases 1–3 so rollback is one atomic switch.
