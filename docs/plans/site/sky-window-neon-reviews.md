# Breckenridge Sky Window — Gemini Neon Review Log

All independent reviews conducted by Gemini Neon (XHigh). No phase advances with unresolved BLOCKER or MAJOR findings.

---

## Phase 0 — Baseline & Architectural Review (`eab3d46`, 2026-12-19)

- **Reviewer:** Gemini Neon (XHigh)
- **Initial Verdict:** **REJECT** *(Fast doc/contract amendment required — no code modified yet)*
- **Baseline Weighted Score:** **46.2 / 100**

| Category | Weight | Score | Weighted |
| --- | ---: | ---: | ---: |
| Visual quality & artistic craftsmanship | 20% | 52 | 10.40 |
| Resolution & asset quality | 15% | 44 | 6.60 |
| Camera & spatial experience | 10% | 32 | 3.20 |
| Geographic & astronomical accuracy | 10% | 42 | 4.20 |
| Atmospheric realism | 10% | 55 | 5.50 |
| Performance & efficiency | 15% | 38 | 5.70 |
| User experience & accessibility | 10% | 46 | 4.60 |
| Personality & discoveries | 5% | 66 | 3.30 |
| Reliability & maintainability | 5% | 54 | 2.70 |
| **OVERALL** | **100%** | — | **46.2 / 100** |

### Major Findings Raised (Addressed in Round 2 Docs)
1. **[MAJOR]** Missing Step 0 Source & Rights Ledger + Theme/Event Integration Inventory → Created `docs/plans/site/sky-window-provenance.md`.
2. **[MAJOR]** Camera math gaps in `D2` (zoom bounds, portrait pitch floor hole, zenith drag-whip, hold-fling, drag-out-and-back click, browser zoom hijack, fractional DPR parity) → Locked all invariants in `sky-window-technical-decisions.md` `D2`.
3. **[MAJOR]** WebGL2 portability & recovery gaps in `D3` (broken `glCanvas.getContext('2d')`, missing RGBM `RGBA8` LUT fallback, underspecified cloud map, linear-light pipeline & static dither) → Locked in `D3`.
4. **[MAJOR]** Hybrid art 64 px/deg native resolution math, style cohesion (no pasted vector stickers), premultiplied linear-light edge-bleed matting, CSP (`worker-src 'self'`, no WASM), and `DESIGN.md` (`>= 12px` mono, `44×44px` targets) → Locked in `D4` & `D7`.

### Minor Findings Addressed
1. **[MINOR]** Recorded Chrome 159 / Node v24.11.1 / SwiftShader / UTC instants in `sky-window-progress.md`.
2. **[MINOR]** Explicitly logged winter solstice noon `"Morning Paper"` bug (`solar-engine.ts:208`) and live-weather-over-preview bug (`workbench.ts:886`) in `D1`/`D6`.

### Untested Baseline Items
Hardware GPU timings (`EXT_disjoint_timer_query`), physical iPhone/Safari/Firefox/Android rendering & thermals, 20-minute idle soak, native fullscreen exit, live screen reader pass, 200% zoom, simulated WebGL context loss/restore, live Netlify `/api/satellites`.

### Round 2 Re-Check Verdict (2026-12-19)
- **Verdict:** **PASS** — Cleared to begin Phase 1. All 4 MAJOR and 2 MINOR findings closed. Non-blocking reminders: keep `[42°, 78°]` `vFov` strictly on base `zoom = 1.0`, and lock one single alpha convention in Phase 2 `build-sky-assets.mjs`.

---

## Phase 1 — Geography & Camera Engine Review (2026-12-19)

- **Reviewer:** Gemini Neon (XHigh)
- **Round 1 Verdict:** **REJECT** (5 MAJOR, 4 MINOR)
- **Findings Resolved:**
  1. `observer.ts` DST spring-forward gap returns `Math.max(cdt.ms, cst.ms)` → `3:30 AM CDT` (`08:30 UTC`).
  2. `scene-clock.ts` sleep-gap clamp raised to `5.0 s` so low-cadence settled ticks advance smoothly.
  3. `input.ts` supports inline touch taps + horizontal-only pan, cancels drag on 2nd-pointer pinch, scales wheel `deltaMode`; added `input.test.ts`.
  4. `camera-v2.ts` antipodal `180°` SLERP orthogonal-axis guard + `PATH_CLIP_Z = 0.05` bounded clipping & off-screen pruning + `fitSubjectPose` angle/pitch clamps.
  5. `landmarks.ts` Burch aligned to `208°` (`illustrative`), `walker-oaks-sw` added at `238°`, Bridge Study east framing note added.
  6. `glsl-camera.ts` clamped `pow`/ACES inputs + Interleaved Gradient Noise dither.
- **Round 2 Re-Check Verdict:** **PASS** — Cleared to begin Phase 2.
  - Verified: 41 test files / 372 tests passed; real WebGL2 CPU↔GPU reticle parity max error `0.152` backing px (0.000 px at center & zenith) across fractional DPR `1.25` / `1.5`, north wrap, and `+90°` zenith.
  - Minor carryover: update `west` preset tooltip in `landmarks.ts` (fixed in Phase 2).

---

## Phase 2 & 2B — West & Northwest Proof-of-Quality (2026-12-20)

- **Reviewer:** Gemini Neon (XHigh)
- **Round 1 Verdict:** **REJECT** (6 MAJOR findings)
  1. `[MAJOR]` 5 reversed `smoothstep` UB calls in `renderer-v2.ts` → Fixed + locked by `src/scripts/sunroom/__tests__/glsl-guard.test.ts`.
  2. `[MAJOR]` 8-bit linear `cloudTex` caused midnight zenith cyan-green streak → Upgraded to `RGBA16F` 512×512 paraboloid cloud map with perceptual `sqrt()` `RGBA8` fallback.
  3. `[MAJOR]` Divergent `dFdx`/`dFdy` + mobile prairie apron barcode smear → Moved derivatives unconditional + replaced stretched apron with isotropic 2D prairie synthesis.
  4. `[MAJOR]` Broken `webglcontextrestored` (stale FBO/dropped atlas) → Full FBO/atlas re-upload on restore + live `WEBGL_lose_context` test verified (`lostFired`, `restoredFired`, `renderedAfter`, `atlasUploadedAfter`, non-black center pixel `[230,193,174]`).
  5. `[MAJOR]` ~55+ per-frame `getUniformLocation()` lookups & unwired non-float `hdrFbo` → Cached uniform maps + smooth linear `u_hdrGain` fallback.
  6. `[MAJOR]` Washed-out sunset & muted water sheen → Tuned scattering, warm sunset tint, and specular reservoir reflection.
- **Bonus Defect Caught & Fixed:** Float32 `acos(clamp(dot(ray, dir), -1.0, 1.0))` collapsed the Moon disk inside `WORLD_SKY_FRAG` → Switched Sun & Moon angular distance to chord length `2.0 * asin(clamp(length(ray - dir) * 0.5, 0.0, 1.0))` with smooth halo fade.
- **Round 2 (Phase 2B) Verdict:** **PASS** — **84.1 / 100** (+37.9 pts over baseline `46.2/100`), **0 BLOCKER / 0 MAJOR**.
- **Phase 2B SwiftShader Bench (`1206×577@2x`):** 15–16 frames / 1.8s · p50 `149.9 ms` · p95 `166.6–300 ms` (~8.3–8.9 fps) · `0.0–0.3 ms` CPU submission with `RGBA16F` clouds.
- **Non-blocking carryovers:** Watch `8192×2048` vs `6× 4096×2048` tile resolution math at 4K max zoom in Phase 3; remove unused `u_cloudSqrtPack` uniform reference in `ATLAS_FRAG` (done).

---

## Phase 3 — Complete 360° Town & Bridge Study Review (2026-12-20)

- **Reviewer:** Gemini Neon (XHigh)
- **Round 1 Verdict:** **REJECT** (**79.2 / 100**, 5 MAJOR, 3 MINOR)
- **Major Findings Raised & Phase 3B Fixes Applied:**
  1. `[MAJOR]` `8192×2048` (`22.76 px/deg`) single master blurred `3.5×` at 4K `1.85×` zoom → Upgraded to **`6 × 4096×2048` wrapped-gutter WebP tiles (`68.27 px/deg`, `0.5°` real neighbor gutter)** + `6 × 2048×1024` companion masks (`34.1 px/deg`) + `4096×1024` always-resident overview + multi-tile `renderer-v2.ts` binding up to 3 active tiles seamlessly over overview.
  2. `[MAJOR]` Bridge `-14°` water cutoff, fuzzy matte overhangs, floating left viaduct, NW ghosted road double-exposure, and floating Lake Daniel oval → Extended water detection to `-28°`, aligned Bridge wings + added left highway embankment abutment, cleared outer sky wisps, prevented `dtTerr` road overlap behind NW poles, and removed the pasted Lake Daniel oval.
  3. `[MAJOR]` Burch Hotel blue-hour window bleed & hardcoded `burchSign.altDeg` drift → Measured trimmed single-pane glass boxes (`lum <= 118`), strictly darkened lower lobby doorway glass, and computed `northWindmill`, `northPumpjack`, and `burchSign` (`19.99°`, `3.7°` tall) programmatically from exact pixel coordinates.
  4. `[MAJOR]` Scout & Theo fading hind legs & chartreuse belly halo → Replaced radial fade/chroma hack with a razor-clean solid polygon silhouette matte + outer-border fringe shave + subtle warmth harmony.
  5. `[MAJOR]` 4× identical oak cloning & mirrored Walker Street block at `225°` → Removed mirrored Walker Street clone and synthesized distinct hand-painted watercolor pecan & low scrub-oak variants directly from bespoke foliage (zero flat cartoon SVG blobs).
- **Minor Findings Addressed:** Shortened derrick concrete footings & softened stroke, opened Burch rooftop `B` horizontal channel rails with weathered glass tone, tightened `check-sky-assets.mjs` poster budget back to `180 KiB` + verified all 6 tile WebPs & masks, wrapped `mask` across `0°/360°`. (`west-demo-*` tracked for archival cleanup prior to Phase 10.)
- **Round 2 (Phase 3B) Verdict:** **PASS** — **87.6 / 100** (+41.4 pts over baseline `46.2/100`, +8.4 pts over R1), **0 BLOCKER / 0 MAJOR**.
  - Verified: `6 × 4096×2048` (`68.27 px/deg`, `0.5°` gutter, `34.1 px/deg` masks), `12/12` checks pass (`northSeamDelta: 2.70`), razor-sharp `10-4k-maxzoom-courthouse.png` with invisible `300°` seam, clean Bridge reflections down to `-28°`, single-pane Burch blue-hour glass glows, programmatic anchors (`northWindmill: 10.21°`, `northPumpjack: 0.7°`, `burchSign: 19.99°`), solid Scout & Theo polygon matte, zero NW ghosting, varied painted flora.
  - Category scores: Visual `90`, Resolution `93`, Camera `94`, Geo/Astro `92`, Atmosphere `89`, Perf `86`, UX/A11y `66`, Personality `83`, Reliability `90`.
  - Carryover MINORs into Phases 4–6 & 10: per-slot tile mask guard (`renderer-v2.ts`), Bridge Study yaw clamp (`~40°..140°`), Sun chord-length angular distance (`WORLD_SKY_FRAG`), `west-demo-*` cleanup before Phase 10, sync `town-manifest.json` audit numbers (`overview` 1 comp, tiles `0–4`: 1, `tile-5`: 3 / 2 tiny).
