# Tomfoolery — Master Site Review, Polish & Next-Level Swarm Plan
## Gemini 4 Neon Orchestrator + Cheap-Agent (`flash` / `flash_lite`) Execution Guide

> **Status:** PLAN ONLY — **All 6 Product Decisions Locked (2026-12-01)**. Zero site files modified.
> **Target:** Take `tommuncie.com` to the next level — fix every bug, unify Day/Dusk/Bortle-3 Night aesthetics, bring **live realtime Breckenridge weather** into the 360° Sky Window, upgrade **PixiJS 8 `/coffee`**, launch the **Full Card Vault + Chaos Rising / Destined Rivals trackers** (price-stripped!), and clean up dead code — while **minimizing token burn and quota usage**.
> **Baseline:** `npm test` = 41 files / 382 tests passing · `check:content-assets`, `check:social-cards`, `check:tweet-starfield` pass · `dist/` has 0 broken internal/search/RSS links.
> **Companion Data:** `docs/plans/site/chaos-rising-import-2026-12-01.csv` (Tom's 179 Chaos Rising rows). For the Full Vault (~560+ cards across Pokémon, MTG, One Piece, Star Wars), Tom supplies the local Collectr CSV path to `npm run import:cards` in Phase 3D.

---

## 0. Token-Saving Swarm Discipline (Read First!)

We hit a 429 burst quota earlier by fanning out 5 heavy agents at once. **Follow these rules strictly so Neon stays cheap, fast, and never exhausts quota:**

1. **Neon (Orchestrator) does ZERO grunt work.** Neon ONLY:
   - Locks shared contracts & file boundaries.
   - Dispatches **at most 2–3 cheap workers concurrently** (never 5+ at once, avoiding rate-limit spikes).
   - Reviews diffs, resolves cross-file edge cases (View Transitions, WebGL, focus traps), and signs off each Phase Gate.
2. **Default to `flash_lite` whenever possible.**
   - **`flash_lite`** (cheapest): single-file bugfixes, Node build/import scripts, `sharp` image derivatives, ARIA/copy fixes, dead-code deletion, doc updates, Vitest unit tests, and running `npm run verify`.
   - **`flash`**: multi-file interactive features, CSS token refactors, PixiJS 8 shaders, 3D binder physics, Open-Meteo weather rendering, and `browser` visual QA.
   - **Neon**: never writes boilerplate, never runs repetitive edits, never re-reads entire 2,000-line files when a `flash_lite` grep can return the 20 relevant lines.
3. **Tiny Worker Prompts (Max ~25 lines).** Never paste the whole plan into a worker. Give each worker ONLY: (a) its exact Owned Files, (b) its Finding IDs / deliverables, (c) the 1–2 source files to read, and (d) the exact self-check command.
4. **Reproduce 🔍 items before fixing.** Items marked `🔍` are source-suspected; workers must confirm reproduction first and skip if already working.
5. **Batch into ONE production push.** Work locally on `git checkout -b feat/next-level-polish`. **Never push to `main` or deploy** until Tom approves after Section 8.

### Hard Repository Guardrails (`AGENTS.md`)
- **Dev server:** `ASTRO_TELEMETRY_DISABLED=1 npx astro dev --background` (`stop` / `status` / `logs`).
- **Untouchable Zones:** `/family` (`src/pages/family*`, `src/styles/*family*.css`, `src/data/*family*`, `src/scripts/family*`), `.env.family.local`, `.family-access/`, `HANDOFF.md`, `netlify/edge-functions*`, `scripts/family-access.mjs`.
- **Design Rules (`DESIGN.md`):** Hearthwood Light/Dusk/Bortle-3 Night tokens, sharp corners (`0/2/4px` on controls, restrained card radii), animate **only** `transform`/`opacity` (never paint properties under a `filter`), `foley.ts` strictly **OFF** by default, `prefers-reduced-motion: reduce` respected everywhere, site persona is **"Tom"** (never "Adam").
- **Zero-Edit Publishing Preserved:** `coffee.astro` `newPhoto(...)`, `snoopyPhotos.json`, `src/content/*`, `projects/index.astro` wing/specimen contract, `?date=MM-DD#tID` tweet deep links, and new `npm run import:cards` 1-command CSV drop.
- **Never `git add -A`.** Stage explicit paths only.

---

## 1. Locked Product Decisions (Tom, 2026-12-01)

| # | Area | Decision | Implementation Target |
|---|---|---|---|
| **D1** | **Realtime Weather** | **YES — build live weather into the 360° Sky Window.** | Wire `src/scripts/sky/forecast.ts` + live Open-Meteo Breckenridge weather (Temp, Feels-like, Wind, Humidity, Rain, WMO codes, Sunset Potential) into `SunroomWorkbench.astro`, `workbench.ts`, and `sky-window-360.ts` (live telemetry pill + expandable almanac strip + live cloud cover, overcast wash, rain streaks, storm lightning, wind drift). Retire orphaned static `Outside.astro` photo-atlas & ~965 lines of dead `.outside-almanac*` CSS **only after** live weather is verified in the Sky Window. |
| **D2** | **Legacy Games** | **YES — delete `/game-legacy` and `/game-next`.** | Delete `src/pages/game-legacy.astro`, `src/pages/game-next.astro`, `src/scripts/lander-next/**`, and remove their exclusions in `astro.config.mjs`. Keep `/game` green. |
| **D3** | **`public/uploads/` (7.2 MB)** | **Move originals safely out of `public/`.** | Already gitignored (never deployed to Netlify), but copies 7.2 MB into local `dist/uploads/`. Move the 3 originals (`IMG_2308_VSCO.jpeg` bats portrait, `IMG_6443.jpeg` Snoopy `2/10–11/26`, `IMG_7394.jpeg` Snoopy `3/11/26`) to gitignored `assets/originals/` so originals stay safe without bloating local `dist/`. |
| **D4** | **Chaos Rising Tracker** | **Real CSV data locked.** | `docs/plans/site/chaos-rising-import-2026-12-01.csv`: **111 / 122 unique cards (91%)**, `83/86` base, `28/36` secret rares, `179` variants (`68` reverse holos). Signature pulls: `#116/086` & `#122/086 Mega Greninja ex` (SIR & MHR), `#119 Cinccino ex` SIR, `#117 Mega Floette ex` SIR, `#120 AZ's Tranquility` SIR, `#121 Roxie's Performance` SIR. Only **11 unique cards left**: `#003, #055, #065, #099, #101, #106, #108, #109, #111, #113, #118`. |
| **D5** | **Full Card Vault (All Sets)** | **YES — price-stripped searchable vault + 1-command CSV importer.** | Build `scripts/import-cards.mjs` (`npm run import:cards -- <csv>`). **Strictly strips all financial fields (`Average Cost Paid`, `Market Price`, `Price Override`)** for privacy/security. Generates `src/data/collection-vault.json` + updates `src/data/chaos-rising.json` & `src/data/destined-rivals.json`. Renders on `/pokemon` as: (1) 3D Binder Stories → (2) Active Master-Set Trackers (Chaos Rising + Destined Rivals) → (3) Searchable "Full Vault" with Set/Rarity/Slab filters + "Other Binders" tab (MTG Avatar & Final Fantasy, One Piece, Star Wars). |
| **D6** | **PixiJS 8 on `/coffee`** | **KEEP PixiJS 8 — fix bugs, refine visuals & add features.** | Fix border-box canvas overflow (A11), mobile scroll-guard + multi-touch `activePointerId` (A12). Add GPU crema specular/meniscus sheen, gentle rising steam wisps (reduced-motion safe), **Milk Pitcher vs. Toothpick Etch** tool toggle, **Cocoa / Cinnamon Dust**, **Undo**, and **Save Pour PNG**. |

---

## 2. Master Defect & Improvement Ledger

Legend: `✅` verified in source/build · `🔍` needs browser/runtime repro before fixing.

### A. Correctness & UX Bugs
| ID | P | Issue | Files |
|---|---|---|---|
| **A1** ✅ | P1 | `/art` never calls `getCollection('art')`; `first-piece.md` is linked from `/` and `⌘K` but invisible on `/art` (and CMS `art` writes there). | `src/pages/art/index.astro`, `src/pages/index.astro:42` |
| **A2** ✅ | P1 | `search-index.json.ts` links to dead `/#outside-band`. Retarget to `/#sky-window` with truthful live-weather copy once Phase 4A lands. | `src/pages/search-index.json.ts:32-39` |
| **A3** ✅ | P1 | `⌘K` Command Palette calls `window.location.assign()` instead of Astro `navigate()`, forcing full reloads and breaking transitions/audio. | `src/components/CommandPalette.astro:~241` |
| **A4** ✅ | P1 | Homepage workbench says `"4 cards"` when `pokemonEntries.length` is 4 binder *stories* (contradicting `/pokemon` and the card tracker). | `src/components/SunroomWorkbench.astro:~342,381` |
| **A5** ✅ | P2 | Homepage Pokémon sort ignores `dateAcquired` and lacks a slug tie-breaker (`pikachu-binder` & `slowpoke-binder` share `2026-09-24`). | `src/pages/index.astro:19-23,43,80-92` |
| **A6** ✅ | P2 | `[collection]/[slug].astro` has a TS cast missing `datePublished`, unlabeled second date, raw `← pokemon` back link, `description={d.title}`, and `loading="lazy"` + missing dimensions on hero image. Same `description` issue on `archive/blog/[slug].astro:35`. | `src/pages/[collection]/[slug].astro`, `src/pages/archive/blog/[slug].astro` |
| **A7** ✅ | P2 | `rss.xml.ts:26` regex strips literal hyphens in prose (`cosmic-clouds` → `cosmic clouds`), omits `art` collection, and drops undated `journey-together-take.md`. | `src/pages/rss.xml.ts:26,35-59` |
| **A8** ✅ | P2 | Homepage Snoopy stage (`z-index: 2`) blocks card link overlay (`z-index: 1`), so clicking scrubs instead of navigating to `/art`. | `src/styles/sunroom-workbench.css:~758-765,908-914` |
| **A9** ✅ | P2 | `document.startViewTransition` in `/art` & `/coffee` lightboxes collides with `<main transition:name="main-content">` & `sunroom-room-*`, making the whole page/header jump. `/art` also omits `.catch()` on `transition.finished`. | `src/pages/art/index.astro`, `src/pages/coffee.astro`, `src/styles/sunroom-solar.css` |
| **A10** ✅ | P2 | Lightbox `Escape` is swallowed mid-transition (`isTransitioning` guard). `/art` lacks touch swipe and listener teardown in `cleanupArtPage`. | `src/pages/art/index.astro`, `src/pages/coffee.astro` |
| **A11** ✅ | P2 | Latte cup canvas overflows ceramic rim: `stageEl` has 10px border-box padding (`220px` inner), but Pixi `autoDensity` writes `240px` inline. DPR resolution isn't refreshed on monitor change. | `src/scripts/coffee/latte-fluid.ts:636-640,822-832,1139`, `LattePourToy.astro` |
| **A12** ✅ | P2 | `touch-action: none` on `/coffee` cup blocks mobile vertical scroll in hero; missing `activePointerId` tracking causes multi-touch velocity spikes. | `src/scripts/coffee/latte-fluid.ts:900-988`, `LattePourToy.astro` |
| **A13** ✅ | P2 | `/pokemon` 3D page turn swings toward camera (`+Z`) unclipped; open spread resets to `0` on Back navigation (breaking return morph); global `ArrowLeft`/`ArrowRight` lacks open-dialog guard. | `src/pages/pokemon/index.astro` |
| **A14** ✅ | P3 | iOS Safari never fires `deviceorientation` without user-gesture `requestPermission()`; `color-dodge` blows out highlights on photographic binder spreads. | `src/scripts/holo-shader.ts`, `src/pages/pokemon/index.astro:575` |
| **A15** ✅ | P3 | `chaos-rising.json` has placeholder cards (`Pikachu Binder Lead`, etc.). Fixed by D4 + D5. | `src/data/chaos-rising.json`, `ChaosRisingTracker.astro` |
| **A16** ✅ | P3 | `/now` hardcodes `lastUpdated = 'Nov 29, 2026'`, downloads full 1400px `now-bats.webp` for an 80px thumb, and duplicates link text in `alt`. | `src/pages/now.astro:6,50,124` |
| **A17** ✅ | P3 | `/404` has outdated copy ("the hub — Everything, in one grid") and omits `/pokemon`, `/art`, `/about`. | `src/pages/404.astro` |
| **A18** ✅ | P3 | Sky-window theater mode lacks focus trap / `inert` on background content (`Tab` escapes behind overlay). | `src/components/SunroomWorkbench.astro`, `src/scripts/sunroom/workbench.ts` |
| **A19** ✅ | P3 | Invalid ARIA: `role="list"` containers hold `<span class="sunroom-sky-empty">` without `role="listitem"`. | `src/components/SunroomWorkbench.astro:254,264`, `workbench.ts` |
| **A20** ✅ | P3 | Lightbox counter/caption lack `aria-live="polite"`; filter pills on `/now` & `ChaosRisingTracker` are 23–25px tall (< 44px touch target). | `coffee.astro`, `art/index.astro`, `now.astro`, `ChaosRisingTracker.astro` |
| **A21** 🔍 | P3 | `.reveal` / `.kinetic-word` start at `opacity: 0`; ensure `prefers-reduced-motion` and no-JS force `opacity: 1; transform: none`. | `src/styles/global.css:538-557,1608-1613`, `Layout.astro` |
| **A22** 🔍 | P3 | `/archive/tweets` `getMonth()` caches resolved array, not in-flight Promise — rapid scrubbing can duplicate fetches or paint stale months. | `src/pages/archive/tweets.astro:85-92`, `src/scripts/archive/decade-dial.ts` |
| **A23** 🔍 | P3 | `public/admin/index.html:10` unpinned Sveltia CDN; `config.yml` missing `projects.wing/featured` and `now`/`art` `imageAlt`. | `public/admin/index.html`, `public/admin/config.yml` |
| **A24** ✅ | P1 | **First-visit Night FOUC:** `Layout.astro:125-134` inline `<head>` script checks `m === 'live'`, which is `false` when `localStorage` is `null` (first visit / incognito), even though `atmosphere.ts:48` defaults to `'live'`. First-time visitors at night flash bright paper `#FAF6EE` before JS loads. | `src/layouts/Layout.astro:122-137` |

### B. Night / Dusk Contrast & Material Unification
- Hardcoded light surfaces break Bortle-3 Night mode: `.editorial-card-record` (`rgba(255,255,255,.74)` white slabs on `/pokemon`), `#fff`/`#faf5ec` photo mats (`/coffee`, `/art`, `[slug]`), `.snoopy-compare__frame` (`#fbf6ea`), low-contrast `.editorial-index__leader`, `.pet-cameo`, `.colophon-easter-note`.
- **Fix once with semantic tokens** (`--mat-paper`, `--sleeve-surface`, `--leader-color`, `--tint-accent-bg`) defined per `[data-sky-theme]` + automated `scripts/check-theme-contrast.mjs` gate (`>= 4.5:1`).

### C. Performance, Images & Responsive Layout
- **C1**: `Layout.C5WgAIFa.css` is **108 KB** on every page (~965 lines of dead `.outside-almanac*` CSS removed in Phase 4C after live weather moves into Sky Window).
- **C2**: `SunroomWorkbench` bundle is **112 KB** (`sky-window-360.ts` = 4,705 lines) loaded eagerly on `/` — code-split behind `IntersectionObserver` dynamic import in Phase 4B.
- **C3**: Pokémon binder photos (`581 KB`, `447 KB`) lack `width`/`height`/`srcset` (CLS + `/` downloads `581 KB` for a 135px card). Generate `640w`/`1200w` WebP derivatives + `now-bats-640.webp`.
- **C4**: Snoopy flipbook & compare slider need `srcset` (`700w`/`1600w`) + `object-fit: contain` (22/36 sketches are portrait); `/coffee` lead image shouldn't force portrait pours into `4/3`; `/art` CSS `columns: 3` reads vertically instead of chronological left-to-right.
- **C5** 🔍: 43 standalone simulation HTML files in `public/projects/` (1.6 MB) — 41 lack `visibilitychange` pause, 6 use `AudioContext`. Add a Hearthwood specimen frame on `projects/[slug].astro` with Reset, Fullscreen, and off-screen pause/unload guard.

### D. Verified OK (Do NOT Waste Tokens "Fixing")
- `/game` (`lander/main.ts`) already cleans up RAF, thrust, music, camera tracks, and listeners on `astro:before-swap`.
- `workbench.ts` aborts its `AbortController` & clears timers; `sky-window-360.ts` pauses RAF when hidden/off-screen.
- Archive & blog dates already use `UTC` consistently.
- `/api/scores` and `/api/satellites` have `config.path`, bounds, and passing tests.

---

## 3. Phased Swarm Execution Plan (Max 2–3 Parallel Workers Per Wave)

### Phase 0 — Baseline & Missing Visual QA *(2 workers, read-only)*
- **0A (`flash_lite`):** Create branch `git checkout -b feat/next-level-polish`. Run `npm run verify`. Record test count, build time, and top 10 chunk sizes in `dist/_astro/`.
- **0B (`browser` / `flash`):** Start `ASTRO_TELEMETRY_DISABLED=1 npx astro dev --background`. Inspect `/`, `/coffee`, `/pokemon`, `/art`, `/projects`, `/projects/sandpile`, `/archive`, `/archive/tweets`, `/now`, `/about`, `/game`, `/404` at **1440×900** and **390×844** in **Paper, Dusk, Night, Live**. Report console errors, horizontal overflow, clipped text, z-index collisions, and Night contrast bugs. **No edits.**
- **Phase 0 Gate (Neon):** Merge any newly discovered 0B visual bugs into the relevant Phase 1–5 work order before dispatching Phase 1.

---

### Phase 1 — High-Impact Correctness Fixes *(run in 2 waves of 3 parallel workers — zero file overlap)*

**Wave 1.1:**
| Worker | Model | Owned Files (ONLY) | Task |
|---|---|---|---|
| **1A** | `flash_lite` | `src/layouts/Layout.astro` | **A24:** Fix first-visit Night FOUC in inline `<head>` script (when `sky-mode` is `null` or `'live'`, compute approximate local/cached Breckenridge night/dusk or apply saved resolved theme immediately without white flash). |
| **1B** | `flash_lite` | `src/pages/search-index.json.ts`, `src/components/CommandPalette.astro` | **A2:** Retarget `/#outside-band` → `/#sky-window` with live Breckenridge sky & weather copy. **A3:** Replace `window.location.assign()` with `navigate()` from `astro:transitions/client`. |
| **1C** | `flash_lite` | `src/pages/rss.xml.ts` | **A7:** Fix hyphen-stripping regex, include `art` collection, handle undated Pokémon entries gracefully. Add a small Vitest test for RSS text sanitization. |

**Wave 1.2:**
| Worker | Model | Owned Files (ONLY) | Task |
|---|---|---|---|
| **1D** | `flash` | `src/pages/[collection]/[slug].astro`, `src/pages/archive/blog/[slug].astro` | **A6:** Fix TS `datePublished` cast, label `"Acquired"`, use `collectionLabel` (`← Pokémon`), auto-excerpt `description` from markdown body, remove `loading="lazy"` and add dimensions on hero image, add subtle collection-specific header stamp. |
| **1E** | `flash_lite` | `src/pages/index.astro`, `src/pages/404.astro`, `src/pages/now.astro` | **A5:** Deterministic Pokémon sort (`datePublished ?? dateAcquired` + slug tie-break). **A16:** Auto-compute `lastUpdated` on `/now`, use `now-bats-640.webp` for 80px thumb, fix duplicate `alt`, raise filter pill tap targets (A20). **A17:** Upgrade `/404` into a Hearthwood wayfinder linking to all 7 rooms. |
| **1F** | `flash` | `src/pages/art/index.astro`, `src/components/SnoopyFlipbook.astro` | **A1:** Render `getCollection('art')` as *"Loose Sheets & Studio Notes"* below Book I (Daily Snoopy). **A9/A10/A20/C4:** Scope View Transitions so `<main>` doesn't jump, add `.catch()`, allow `Escape` mid-transition, add touch swipe, clean up listeners, add `aria-live="polite"`, add `srcset` (`700w`/`1600w`), `object-fit: contain` on portrait compare frames, and chronological CSS Grid order. |

- **Phase 1 Gate (Neon):** `npm run typecheck && npm test` green. Spot-check `⌘K` navigation, `/art`, `/art/first-piece`, `/rss.xml`, and `/404`.

---

### Phase 2 — Unified Material Tokens & Night Mode Perfection *(serialized on `global.css`)*
| Worker | Model | Owned Files (ONLY) | Task |
|---|---|---|---|
| **2A** | `flash` | `src/styles/global.css`, `src/styles/sunroom-solar.css` | Introduce semantic material tokens (`--mat-paper`, `--sleeve-surface`, `--leader-color`, `--tint-accent-bg`) across `paper`, `golden`, and `night`. Replace all hardcoded `#fff`/`#faf5ec`/`rgba(255,255,255,.74)` surfaces in Section B. |
| **2B** | `flash_lite` | `src/styles/a11y-fallbacks.css` *(new)* | **A21:** `prefers-reduced-motion: reduce` and `<noscript>` visibility guarantees for `.reveal` and `.kinetic-word`. (Neon adds `@import "./a11y-fallbacks.css";` to `global.css` after 2A.) |
| **2C** | `flash_lite` | `scripts/check-theme-contrast.mjs` *(new)*, `package.json` | Automated contrast guard checking text/surface token pairs `>= 4.5:1` across Paper, Dusk, and Night; wire into `npm run verify`. |

- **Phase 2 Gate (Neon):** `node scripts/check-theme-contrast.mjs` passes; quick browser check in **Night** mode on `/`, `/pokemon`, `/coffee`, `/art` confirms zero white slabs.

---

### Phase 3 — Next-Level Collection Rooms (`/coffee` PixiJS 8 + `/pokemon` Full Vault)

**Wave 3.1 (Asset Prep + CSV Importer — parallel `flash_lite`):**
| Worker | Model | Owned Files (ONLY) | Task |
|---|---|---|---|
| **3A** | `flash_lite` | `scripts/optimize-collection-images.mjs` *(new)*, `public/images/**` (new derivatives only) | Use `sharp` to generate `640w`/`1200w` WebP derivatives for `pikachu-binder.webp`, `slowpoke-binder.webp`, and `now-bats-640.webp`. Report exact paths & dimensions. |
| **3B** | `flash_lite` | `scripts/import-cards.mjs` *(new)*, `package.json`, `src/data/chaos-rising.json`, `src/data/collection-vault.json` *(new)* | Build `npm run import:cards -- <csv>` Collectr importer. **Hard security rule:** strip `Average Cost Paid`, `Market Price`, `Price Override`, `Notes` completely — emit ONLY `category, set, name, number, rarity, variant, grade, condition, qty, dateAdded`. Generate real `chaos-rising.json` (`111/122` unique, `179` variants, exact 11 missing cards) from `docs/plans/site/chaos-rising-import-2026-12-01.csv`, and support full multi-set import (Chaos Rising + Destined Rivals + Full Vault) from Tom's full Collectr CSV! Add a Vitest unit test verifying zero price fields leak into output JSON. |

**Wave 3.2 (Feature Upgrades — parallel `flash`):**
| Worker | Model | Owned Files (ONLY) | Task |
|---|---|---|---|
| **3C** | `flash` | `src/scripts/coffee/latte-fluid.ts`, `src/components/LattePourToy.astro`, `src/pages/coffee.astro` | **D6 + A9–A12 + A20 + C4:** Keep PixiJS 8! Fix content-box sizing (`clientWidth - padding`) & DPR resolution refresh. Add mobile scroll-guard (*"Tap cup to pour"* / `touch-action: pan-y` until engaged) + `activePointerId` multi-touch fix. Add **PixiJS 8 GPU crema specular/meniscus sheen + subtle rising steam wisps** (reduced-motion safe), **Milk Pitcher vs. Toothpick Etch** tool toggle, **Cocoa Dust** sprinkle, **Undo**, and **Save Pour PNG**. Fix gallery lightbox transitions/Escape/`aria-live`, natural aspect ratios, and category filter pills (*All*, *Rosettas*, *Snoopy & Dogs*, *Faces*, *With Scout*). |
| **3D** | `flash` | `src/pages/pokemon/index.astro`, `src/scripts/holo-shader.ts`, `src/components/ChaosRisingTracker.astro`, `src/components/CollectionVault.astro` *(new)* | **D4 + D5 + A13 + A14 + A20 + C3:** Fix 3D binder page-turn (single hinged leaf rotating `-180°` with `backface-visibility: hidden`), persist `?spread=` in URL/history so Back preserves spread, add open-dialog guard on Arrow keys, add opt-in iOS *"Tilt with phone"* button (`DeviceOrientationEvent.requestPermission()`), tune holo blend mode so highlights don't blow out, wire responsive `srcset` + dimensions from 3A. Upgrade `ChaosRisingTracker` with real `111/122` progress + exact 11 chasing slots, and mount `<CollectionVault />` below (instant search, Set dropdown, Rarity/Graded filters, and *"Other Binders"* tab for MTG/One Piece/Star Wars). |

- **Phase 3 Gate (Neon):** `npm run verify` green. Verify zero dollar/price strings exist anywhere in `src/data/collection-vault.json` or `dist/pokemon/`. Browser QA on `/coffee` (pitcher + toothpick etch + cocoa + PNG save + mobile scroll) and `/pokemon` (binder flip + Back state + Chaos Rising tracker + Full Vault search).

---

### Phase 4 — Realtime Breckenridge Weather in 360° Sky Window, Performance & Cleanup

**Wave 4.1 (Live Weather + Theater A11y):**
| Worker | Model | Owned Files (ONLY) | Task |
|---|---|---|---|
| **4A** | `flash` | `src/scripts/sunroom/sky-window-360.ts`, `src/scripts/sunroom/workbench.ts`, `src/components/SunroomWorkbench.astro`, `src/styles/sunroom-workbench.css` | **D1 + A4 + A8 + A18 + A19:** Add `id="sky-window"`, fix Snoopy card link z-index (A8), fix `"4 stories"` copy (A4), fix `role="listitem"` (A19), add focus trap/`inert` in expanded theater mode (A18), collapse secondary sky controls cleanly on mobile. **Wire live Open-Meteo Breckenridge weather** (reusing `src/scripts/sky/forecast.ts`, 15-min refresh + 30-min cache, offline-safe): live weather pill + expandable almanac strip (`Temp`, `Feels like`, `Wind`, `Humidity`, `Rain`, `Sunset potential`) AND live weather rendering inside the 360° panorama (real cloud cover density, overcast wash, rain/drizzle streaks, thunderstorm lightning + storm clouds, wind-driven cloud drift; all respecting `prefers-reduced-motion`). |

**Wave 4.2 (Lazy Split + Dead-Code & Legacy Game Deletion — parallel after 4A):**
| Worker | Model | Owned Files (ONLY) | Task |
|---|---|---|---|
| **4B** | `flash` | `src/scripts/sunroom/workbench.ts` (import site only) | **C2:** Dynamically `import('./sky-window-360')` via `IntersectionObserver` (with immediate mount when already in viewport) so homepage critical JS shrinks cleanly. |
| **4C** | `flash_lite` | `astro.config.mjs`, `package.json`, `DESIGN.md`, `AGENT-HANDOFF.md`, `RELIABILITY-NOTES.md`, `src/styles/global.css` (dead `.outside-almanac*` block only), plus deletions | **D2:** Delete `src/pages/game-legacy.astro`, `src/pages/game-next.astro`, `src/scripts/lander-next/**`, clean `astro.config.mjs`. **D1 cleanup (only after 4A weather is verified):** retire orphaned `Outside.astro`, `CuriosityCabinet.astro`, `outside-controller.ts`, `plates.ts`, `plate-compositor.ts`, `ribbon.ts`, dead `.outside-almanac*` CSS (~965 lines), and unused `sky-plates` scripts/assets while **keeping `astro.ts`, `forecast.ts`, `planets.ts`, `stars.ts`, `satellites.ts` + their tests**. **D3:** Move `public/uploads/*.jpeg` to gitignored `assets/originals/` (add `assets/originals/` to `.gitignore`). Update docs to reflect 382+ tests and live Sky Window weather. |

- **Phase 4 Gate (Neon):** `npm run verify` green. Report `Layout.*.css` and homepage JS size before vs. after. Browser QA verifies live Breckenridge weather & visuals on `/` (desktop + mobile) and `/game` still works cleanly.

---

### Phase 5 — Pip's Lab, Archive & CMS Hygiene *(max 2 parallel workers)*
| Worker | Model | Owned Files (ONLY) | Task |
|---|---|---|---|
| **5A** | `flash` | `src/pages/projects/[slug].astro`, `src/pages/archive/tweets.astro`, `src/scripts/archive/decade-dial.ts` | **C5:** Wrap embedded simulation `<iframe>` in a Hearthwood specimen frame (title bar, Reset button, Fullscreen toggle, off-screen/hidden pause hint). **A22:** Cache in-flight month `Promise` in `getMonth()` and guard renders with a monotonic request ID so rapid scrubbing never paints stale months. |
| **5B** | `flash_lite` | `public/admin/index.html`, `public/admin/config.yml` | **A23:** Pin Sveltia CMS version in `index.html`, sync `projects` (`wing`, `featured`) and `now`/`art` (`imageAlt`) schema fields with `src/content.config.ts`. |

- **Phase 5 Gate (Neon):** `npm run verify` green; test fast month-scrubbing on `/archive/tweets` and two simulations on `/projects/[slug]`.

---

### Phase 6 — Final Visual QA & Sign-Off *(Neon + 1 `browser`/`flash` worker)*
Run Section 5 Verification Checklist locally, stop `astro dev`, present a crisp before/after summary to Tom, and wait for explicit approval before **one single batched push to `main`**.

---

## 4. Ultra-Compact Cheap-Agent Work-Order Template

Use this exact 12-line template when spawning `flash` or `flash_lite` workers so prompt tokens stay minimal:

```markdown
**Work Order:** Phase [X] — [ID] ([short title])
**Model:** [flash_lite | flash]
**Owned Files (edit ONLY these):** [exact paths]
**Read First:** `docs/plans/site/site-review-and-polish-swarm-plan.md` (Section 0 Guardrails + your Phase [X] row ONLY) + [1–2 target files].
**Deliverables:** [paste exact bullets from Phase X table]
**Hard Rules:** Hearthwood tokens; animate transform/opacity only; foley OFF by default; respect `prefers-reduced-motion`; clean up listeners on `astro:before-swap`; NEVER touch `/family`, `.env*`, or `HANDOFF.md`; NEVER output card prices.
**Self-Check:** `ASTRO_TELEMETRY_DISABLED=1 npm run typecheck` + `npx vitest run <targeted-test>` (if applicable).
**Report (max 8 lines):** (1) files changed, (2) checks run + pass/fail, (3) any edge cases for Neon.
```

---

## 5. Final Verification Checklist (Before Asking Tom to Push)

- [ ] `ASTRO_TELEMETRY_DISABLED=1 npm run verify` exits `0` (includes `check-theme-contrast.mjs` + all unit tests + production build).
- [ ] `git status` confirms **zero edits** in `/family*`, `.env.family.local`, `.family-access/`, `HANDOFF.md`, `netlify/edge-functions*`.
- [ ] Grep confirms **zero prices/dollar values** in `src/data/collection-vault.json` and `src/data/chaos-rising.json`.
- [ ] Browser QA (`1440×900` & `390×844`) across **Paper, Dusk, Night, Live** on: `/`, `/coffee`, `/pokemon`, `/art`, `/art/first-piece`, `/projects`, `/projects/sandpile`, `/archive`, `/archive/tweets`, `/now`, `/about`, `/game`, `/404`.
- [ ] Cross-route tour `/` → `/coffee` → `/pokemon` → `/art` → `/archive/tweets` → `/projects` → `/game` → `/` with console open: **0 uncaught errors, 0 WebGL context leaks, 0 audio leaks**.
- [ ] `⌘K` navigates via ClientRouter (no full reload); first-visit Night mode has **zero white flash**.
- [ ] Live Breckenridge weather + almanac strip + sky weather visuals render cleanly (and degrade gracefully offline).
- [ ] `prefers-reduced-motion: reduce`: all content visible & operable; `foley.ts` starts OFF.
- [ ] Report before/after bundle sizes (`Layout.*.css`, homepage JS, `dist/`).
- [ ] `ASTRO_TELEMETRY_DISABLED=1 npx astro dev stop`.
- [ ] Wait for Tom's approval → **one single push to `main`** → verify live URLs per `AGENT-HANDOFF.md` §1 (`/archive` = 30 posts, `/api/scores` = 200).

---

## 6. Copy-Paste Kickoff Prompt (For Fresh Gemini 4 Neon Session — Or Just Say "Go" Here!)

```markdown
You are the **Gemini 4 Neon Orchestrator** executing the Tomfoolery Master Site Review, Polish & Next-Level Swarm Plan.

1. Read `AGENTS.md` and `docs/plans/site/site-review-and-polish-swarm-plan.md` in full before acting.
2. Follow **Section 0 (Token-Saving Swarm Discipline)** strictly:
   - Never do grunt work yourself — delegate mechanical/script/test/cleanup tasks to `flash_lite` (`Model: "flash_lite"`), feature/shader/CSS tasks to `flash` (`Model: "flash"`), and visual QA to `browser` (`Model: "flash"`).
   - Cap concurrency at **2–3 workers max** per wave and never assign overlapping files.
   - Use the compact Work-Order Template in Section 4 so worker context stays tiny.
3. All 6 product decisions in Section 1 are LOCKED. For Phase 3B (Full Vault import), ask me for the local file path to my full Collectr CSV export right before running `npm run import:cards` (Chaos Rising is already saved at `docs/plans/site/chaos-rising-import-2026-12-01.csv`).
4. Execute **Phases 0 through 6** in order. After each Phase Gate passes, give me a crisp 4-line progress update and continue.
5. Work locally on `feat/next-level-polish`. NEVER push to `main` or deploy until I approve after Section 5 passes.
```
