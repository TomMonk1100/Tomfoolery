# Breckenridge Sky Window Overhaul — Progress Tracker

Started: 2026-12-19 (baseline commit `eab3d46`)
Lead Orchestrator: Gemini Helium (XHigh)
Independent Reviewer: Gemini Neon (XHigh)

## Current Status

- **Current Phase:** Wrap-up complete — ready for single batched push (Phase 10 final Neon pass deferred per owner usage directive)
- **Local Dev Server:** `ASTRO_TELEMETRY_DISABLED=1 ./node_modules/.bin/astro dev --background --port 4321`
- **Production Push:** Owner explicitly authorized wrap-up & push on 2026-12-19.

## Phase Checklist

- [x] **Phase 0** — Baseline capture, audit, asset diagnostics, architectural plan & Neon review *(PASS, baseline 46.2/100)*
- [x] **Phase 1** — Geography manifest, shared observer/clock, unified 3D rectilinear camera engine & CPU/GPU reticle parity *(PASS — 41 test files, 372/372 tests, max DPR parity error 0.152 px)*
- [x] **Phase 2** — West & Northwest visual proof-of-quality *(PASS in Phase 2B — Neon **84.1 / 100**, 0 BLOCKER / 0 MAJOR)*
- [x] **Phase 3** — Complete 360° environmental artwork + Bridge Study + `6 × 4096×2048` (`68.27 px/deg`) tiled pipeline + validator *(PASS in Phase 3B — Neon **87.6 / 100**, `12/12` checks pass, north seam delta `2.70`, `1` overview alpha comp / `0` tiny; tiles `0–4`: `1 (0 tiny)`, `tile-5`: `3 (2 tiny)`)*
- [x] **Phase 4** — Single-context WebGL2 atmospheric & celestial engine (`engine-v2.ts`, `renderer-v2.ts` w/ per-slot `u_tileHasMask`, `celestial-overlay.ts` lazy allocation, `MAX_TEXTURE_SIZE` guard, fresh Canvas 2D fallback)
- [x] **Phase 5** — Living Breckenridge (`living-v2.ts`: articulated windmill & pumpjack, two-stage Burch emerald `B`, oil lantern & moth, Scout & Theo warm patch/bubbles, US-180 bridge cars behind guardrail, late pickup, fireflies, wildlife, birds, meteor, seasonal tint)
- [x] **Phase 6** — Second monitor experience (`SkyWindow.astro`, standalone `/sky/`, compact Home vs Explore vs Settle In auto-hide, Fullscreen, Wake Lock, Window sounds off by default, Quality tiers, HTML poster LCP fallback, `suspendAtmosphereCanvas`)
- [x] **Phase 7** — Useful observational features (`weather-client.ts` coalescing/backoff/`current.time`/Open-Meteo attribution, integer-min DST scrubber, upcoming evening→dawn planets, `isEpochStale` + `passVisibilityLabel` ISS labels, exact-instant pass preview, Watch the last light, Remember this chair, Postcard PNG export)
- [x] **Phase 8** — Easter eggs & Field Notes drawer (`QuietEventScheduler`, 12 entries incl. `/game` link & still reduced-motion descriptions, delayed initial quiet tick, Konami firefly celebration)
- [x] **Phase 9** — Performance, memory & reliability benchmark + `west-demo-*` cleanup *(verified on production `dist/`, 0 errors, `0` hidden-tab draws, `2.0×` 4K zoom, `WEBGL_lose_context` recovery)*
- [ ] **Phase 10** — Final independent Neon audit *(deferred per owner usage wrap-up; full wrap-up & publication report written in `sky-window-final-report.md`)*

## Baseline Measurements (`eab3d46`, 2026-12-19T23:35Z)

Environment: macOS · Node `v24.11.1` · Google Chrome `159.0.8154.110` headless (ANGLE SwiftShader software WebGL2, emulated viewport/DPR — real GPU/iPhone/Safari/Firefox remain untested) · `http://localhost:4321` (local dev server). Live clock during capture: ~`2026-12-19T23:35Z` (`5:35 PM CST`, sun alt `-1°`); scrubbed preview shots captured at `17.2` (`5:12 PM`), `22.0` (`10:00 PM`), and `12.5` (`12:30 PM`).

| Metric | Value | Notes |
| --- | ---: | --- |
| Unit tests (`npm test`) | 38 files / 356 tests passed | 2.90s |
| `breckenridge-360.webp` | 3600 × 508, 325,380 B | 10 px/deg, ~6.98 MiB decoded RGBA8 |
| `breckenridge-360-uhd.webp` | 7200 × 1016, 803,134 B | 20 px/deg, ~27.91 MiB decoded RGBA8 |
| Alpha connected regions (≥128) | 89 (84 tiny < 50 px) | Matches spec audit |
| North seam mean RGBA delta (x=0 vs 7199) | 8.72 | Visible discontinuity at north wrap |
| Inline viewport (1280×720@2x) | 549 × 343 CSS (1098 × 686 px) | Weather pill overlaps Burch `B`; controls below fold |
| Expanded theater (1280×720@2x) | 1206 × 577 CSS (2412 × 1154 px) | Vertical drag of 200 px leaves skyline unchanged |
| Mobile theater (390×844@2x) | Burch sliced off left edge | Top badge truncates; buttons stack heavily |
| Settled frame pacing (SwiftShader headless) | 4 frames / 1.5s; p50 316.7 ms, p95 1316.6 ms (~2.7 fps) | Software WebGL2 baseline (full-res 5-oct fBM + dual WebGL2 context copy) |
| Runtime console errors | 0 | Clean baseline |
| Baseline screenshots | `scratch/captures/baseline/01..08.png` + `scratch/baseline/orig-*.png` | Artifact dir |
| Neon baseline score | **46.2 / 100** | Detailed breakdown in `sky-window-neon-reviews.md` |

## Key Verified Defects in Baseline (Helium + Neon Audit)

1. **Broken projection & dead vertical drag** — linear X azimuth, `pow(norm, 0.78)` altitude, zenith streaking, shader allows `alt > 90°`; `Ctrl/Meta+wheel` hijacks browser pinch-zoom; drag-out-and-back false clicks; hold-then-fling bug.
2. **Wrong geography** — Hubbard Creek Reservoir & Mile-Long Bridge labeled `E · Lake` (90°); actual US-180 ramp is 277.3° W, Paul Prater Landing 325.0° NW, Courthouse 274.5° W, Lake Daniel 165.1° SSE.
3. **GLSL portability & visual bugs** — reversed `smoothstep(outerR, innerR, dist)`, `pow(signed, 2.0)` in `sky-dome.ts`; `textureLod(..., 0.0)` disables mipmaps & `UNPACK_PREMULTIPLY_ALPHA_WEBGL=0` + `gl.LINEAR` causes edge halos in `panorama-relight.ts`; animated dither grain on still sky; broken cirrus wind frame; clouds drawn behind stars/Moon/Sun; skyglow misnamed `270° WNW`; overly bright neon-blue Milky Way ribbon.
4. **Dual WebGL2 + 2D copy & fatal context-lost trap** — `sky-dome` GL canvas + offscreen `panorama-relight` GL canvas copied via `drawImage`; `sky-dome.ts:733` calls `getContext('2d')` on the *same* WebGL2 canvas (always `null`!).
5. **CSP & platform constraints** — `netlify.toml` sets `worker-src 'self'` (no `blob:`) and no `'wasm-unsafe-eval'`; no KTX2/WASM transcoders allowed.
6. **Artwork defects** — floating tail vane in raw north plate, smeared utility pole ghost at NW seam, baked bright noon water sparkles visible at night, baked green Burch `B` glowing in afternoon sun, garbled storefront pseudo-lettering & courthouse parapet `B`/`H`, cyan halos/fragments in oaks, soft smudges above annex/oak, repeated grass stamps under downtown, cow cut across 0°/360° seam, pasted-sticker windmill/armadillo.
7. **Time, astronomy & data bugs** — 0.1h scrubber vs 0.25h rounding, DST-unsafe midnight math (`145 × 10min`), `TONIGHT_SCAN_HOURS` mixes past 5:30 AM, winter noon mislabeled `"Morning Paper"` (`solar-engine.ts:208`), live weather shown over preview times (`workbench.ts:886`), ISS pass preview loses exact timestamp, missing topocentric lunar parallax (~1°) & J2000 precession (~0.36°), OMM fields stripped for SGP4, missing epoch substituted with `now`, unlabeled daylight passes, Open-Meteo `current.time` discarded & attribution missing, hidden-tab weather polling.
8. **UX / Accessibility / `DESIGN.md` drift** — paths start on, no Settle In mode, no `/sky/` route, no HTML still poster (blank no-JS!), weather/ISS/planets hidden when expanded, `<button role="listitem">`, sub-12px mono (`9–11px`), `<44px` touch targets, mobile badge truncation & Burch cropping, inline weather pill overlaps Burch `B`, Reset mutates persisted site theme, hardcoded `system-ui` pet reaction font.
9. **Performance waste** — `emitStateIfChanged` triggers `renderPlanetChips` & `TONIGHT_SCAN_HOURS` on tiny camera pans; `keepAnimating` stays true forever; 5-oct fBM runs at full 2412×1154 every frame; `atmosphere.ts` particles run behind opaque theater.

## Phase 2 Measurements (West–NW Proof, `2026-12-20T00:01Z`)

| Metric | Phase 0 Baseline | Phase 2 Proof | Delta |
| --- | ---: | ---: | ---: |
| SwiftShader settled frame pacing (`1206×577@2x`) | 4 frames / 1.5s · p50 `316.7 ms` · p95 `1316.6 ms` (~2.7 fps) | 16 frames / 1.8s · p50 `133.4 ms` · p95 `150.1 ms` (~8.9 fps) | **3.3× FPS, 8.8× lower p95** |
| Demo atlas (`west-demo-albedo.webp`) | 7200×1016 strip (20 px/deg, 89 components) | 4096×2048 West–NW 92° (`44.5 px/deg`, `981.3 KiB`, `141` alpha≥128 comps / `140` oak leaf tips <50 px) | Clean ligne-claire ink & watercolor, zero AI text |
| Companion mask (`west-demo-mask.png`) | None | `146.3 KiB` (`R=emissive, G=water, B=normalX, A=porosity`) | Pane-masked muntins, derrick beacon, full lake bay |
| Console / runtime errors | 0 | 0 | Clean |
| Renders captured | 8 baseline shots | 15 renders + 2× 4K 200% hero crops + raw matte sheets (`#FFFFFF`, `#0D1016`, `#FF00FF`) | `scratch/captures/phase2/` |

## Next Step

Await Gemini Neon's independent Phase 2 visual & technical gate review before starting Phase 3 full 360° artwork production.
