# Agent handoff — tommuncie.com

> [!NOTE]
> **Current state note (Dec 21, 2026):** Netlify and `/family` are retired. Pushing to `main` deploys via Tom's desktop poller to the droplet (Caddy + Docker API service). Realtime Breckenridge weather & astronomy live in the four-window Sky Window (`SkyWindow.astro` on `/` and standalone `/sky/`). See §3 for how it works. The whole site was redesigned right after that: read `DESIGN.md` before touching how anything looks.

You have been asked to work on Adam's personal site. This document is
everything you need. Read all of section 1 before touching anything.

Live at **https://tommuncie.com**. Updated 2026-12-21. Run `git log --oneline -5`
for where things actually stand — this file describes the shape of the project,
not a snapshot of its history.

---

## 1. How to ship — read this first

### The one rule

**Commit to git and push to `main`. Never deploy any other way.**

```bash
git add <specific paths>
git commit -m "..."
git push origin main          # a poller on Tom's desktop builds and deploys it
```

That's it. The site lives in `github.com/TomMonk1100/Tomfoolery`. Pushing to
`main` is the deploy: a poller on Tom's desktop checks `main` about once a
minute, runs `npm ci && npm run build && npm run verify` on the desktop,
ships the built site to the server (a droplet) over a restricted SSH key, and
swaps it live atomically with a health check and automatic rollback. There is
no separate deploy step. Netlify is retired (Dec 20, 2026) — DNS points at
the droplet, which serves https://tommuncie.com itself.

### What went wrong this morning, so you don't repeat it

On 2026-07-26 another AI tool was asked to add a photo gallery. It built the
pages inside **its own copy** of the project and published that copy directly
with the Netlify CLI. Its copy was made from a pre-July-3 snapshot, so
publishing it **silently deleted from the live site**:

- the entire `/archive` section (30 blog posts + 14,684 tweets)
- all the `netlify.toml` redirects
- the `/api/scores` serverless function, which broke the game's leaderboard

Nobody noticed until Adam did. Recovery took scraping the published HTML off
the live site to rebuild what had been lost.

**The lesson is not "be careful with the CLI." It is: never publish build
output. Only ever push source to git.** A `netlify deploy` replaces the whole
site with whatever is in your working directory — anything not in your copy
ceases to exist in production.

### Droplet hosting, APIs, headers & routing (not in this repo)

- **Deploy target:** Desktop poller runs `npm ci && npm run build && npm run verify` on the exact commit, ships `dist/` over a restricted SSH key to `/srv/www/site/releases/<id>`, flips `/srv/www/site/current` atomically, verifies the live release id in `/healthz.txt` (auto-rolling back on mismatch), and retains the last 5 releases.
- **Caddy vhost (`tommuncie.com` + `www`):** Auto-renewing Let's Encrypt certs, `encode zstd gzip`, `try_files {path} {path}.html {path}/index.html =404`, and `handle_errors` → `/404.html`.
- **Caching headers (in Caddyfile):**
  - Default: `Cache-Control: no-cache, max-age=0, must-revalidate`
  - `/_astro/*` only: `public, max-age=31536000, immutable` (unhashed files like `/projects/_pips-shell.js` are never immutable)
  - `/healthz.txt`: `no-store`
- **Redirects (in Caddyfile):** `/photos*` and `/retreats*` → 301 `/now`; slash-less `/projects/<slug>` → 301 `/projects/<slug>/` (added Dec 21; `.html` embed path untouched).
- **Dynamic APIs:** Caddy reverse-proxies `@api path /api/scores /api/satellites` to the droplet's Docker Compose `api` service (internal port `8787`, file-backed JSON store). `/api/satellites` fetches CelesTrak live and can return `503` once on a cold fetch.

### Therefore, never do any of these

| Don't | Why |
|---|---|
| Publish `dist/` manually or bypass git | `dist/` is build output. The desktop poller builds and deploys strictly from `main` commits. |
| Reintroduce Netlify configs, functions, or CLI commands | Netlify was fully retired on Dec 20, 2026; nothing reads `netlify.toml` anymore. |
| `git add -A` or `git add .` | See §5 — sweeps in unrelated local files (`generated_images/`, scratch notes, `public/uploads/`). Always stage explicit paths. |
| `git push --force` | No. |
| Commit `HANDOFF.md` | Gitignored deliberately. Leave it alone entirely — do not read it, move it, or reference it. |

### Before every push, run

```bash
npm run verify      # contrast + content assets + sky windows + typecheck + tests + social cards/build
```

Every gate must pass. `verify` checks theme contrast, content image paths, the four Sky Window plates/masks, TypeScript types, Vitest tests, tracked social cards, and the production Astro build. If any step fails, fix it before pushing — a broken build means the deploy pipeline ships nothing and the droplet keeps serving the previous release.

### After every push, verify live

Do not assume the deploy worked. Deploys have silently failed before.

```bash
sleep 120   # the poller checks every ~60s; build + ship takes about a minute more
for u in / /sky/ /coffee /archive /archive/tweets /now /about /art /pokemon /game \
         /api/scores /robots.txt /sitemap-index.xml; do
  echo "$(curl -s -o /dev/null -w '%{http_code}' -L https://tommuncie.com$u)  $u"
done
# every one must be 200 (and /family must return 404)

# the release the droplet is currently serving — its timestamp/short SHA
# should correspond to the commit you just pushed
curl -s https://tommuncie.com/healthz.txt

# the archive is the canary — it must report exactly 30
curl -sL https://tommuncie.com/archive \
  | grep -oE 'href="/archive/blog/[a-z0-9-]+"' | sort -u | wc -l
```

If `/archive` returns anything other than 30, or `/api/scores` is not 200,
**stop and tell Adam** — that is the signature of the failure above.

---

## 2. Project shape

**Family section (retired Dec 20, 2026):** the `/family` tree, its password
gate, and the `family:check` / `family:fetch` tooling were removed from the
repo and the live site. The full section is archived outside the repo at
`~/workspace/tomfoolery-archive/family-section-2026-12-20/` on Tom's machine;
the import notes and record scans are at
`~/workspace/tomfoolery-archive/family-import-research-2026-12-20/`.
Do not rebuild or re-add any of it without Tom's explicit say-so.

Astro 7 + Tailwind 4. Static output. Node ≥ 22.23.4.

```
src/
  pages/                            one file per page; index is the drive through a day
  layouts/Layout.astro              shell: head/meta, highway-sign header, search, footer
  components/
    Place.astro GiantWord.astro     a painted place with giant words behind its skyline
    SkyWindow.astro                 four-window live Breckenridge sky  ← work area A
    home/ lab/                      parts of the homepage, and of Pip's lab
    CommandPalette.astro            search (⌘K)
    EntryTrail.astro                newer/older + contextual content navigation
  data/places.ts lib/place-style.ts where each painting's horizon is, and the maths of framing it
  scripts/home/                     the homepage: hours.ts (timetable), day.ts (driver), toys.ts
  scripts/lab/                      Pip's room, star map, shelves, the machine
  scripts/sky/                      shared astronomy, observer, clock, stars, planets,
                                    satellites, weather-client
  scripts/sunroom/sky/              WebGL2 sky & fixed-window renderer, living world,
                                    camera, guides, audio, events, solar-study, ui-controller
  scripts/lander/                   the Moon Lander game  ← work area B
    main.ts physics.ts entities.ts levels.ts upgrades.ts abilities.ts
    render/  audio/  ui/  __tests__/
  styles/                           global.css (tokens), place, signs, desk, cutouts, prose, day
  content/                          markdown collections (now, pokemon, art, pastBlog, projects)
assets/studio/                      where the site's own artwork is made (Blender, see its README)
scripts/build-sky-windows.mjs       rebuilds the 4 Sky Window WebPs, masks, posters & manifests
scripts/check-sky-windows.mjs       validates Sky Window dimensions, alpha, masks & budgets
scripts/build-social-cards.mjs      photographs each page for its link preview + size guard
scripts/check-content-assets.mjs    frontmatter image-path release guard
```

The café game was taken off the site at Adam's word on Dec 21, 2026. It is
parked as `src/pages/_cafe.astro`; the note at the top says how to bring it back.

Commands:

| Command | What |
|---|---|
| `astro dev --background` | Required background-mode local dev server |
| `npm run build` | Verify tracked social cards + production build to `dist/` |
| `npm run build:social-cards` | Retake the link preview pictures (needs the dev server and Playwright) |
| `node scripts/build-sky-windows.mjs` | Rebuild the 4 Sky Window plates, masks, posters & manifests |
| `npm run check:sky-windows` | Validate the 4 Sky Window plates, masks, alpha & budgets |
| `npm run check:content-assets` | Fail on broken content frontmatter image paths |
| `npm run check:contrast` | Verify WCAG AA theme contrast ratios |
| `npm run check:social-cards` | Verify every link preview is there, 1200×630 and small enough |
| `npm test` | Sky, homepage, game and score tests (`src/scripts`) |
| `npm run typecheck` | `astro sync && tsc --noEmit` |
| `npm run verify` | Contrast + content assets + sky windows + typecheck + tests + social cards/build |

---

## 3. Work area A — Breckenridge Sky Window (Four Fixed Windows, One Sky)

`src/components/SkyWindow.astro` (inline on `/` and standalone at `/sky/`) plus
`src/scripts/sunroom/sky/*` and `src/scripts/sky/*`. Replaces the earlier
`Outside.astro` and stitched 360° panorama with **four independent 16:9
watercolor-and-ink illustrations** of Breckenridge, Texas (`32.76° N`) under
one live WebGL2 astronomical sky, weather feed, and Breckenridge clock.
See `docs/plans/site/sky-fixed-scenes.md` for art direction and references.

### Four scenes & sky centers (`SCENE_VIEW_CENTERS` in `landmarks.ts`)

| View ID | Label | Sky center | Horizon frac | Notes |
|---|---|---|---|---|
| `ranch` | Ranch | `0°` (N) | `0.51` | Open pasture, red hay barn, animated Canvas 2D stock windmill, Polaris view |
| `homestead` | Homestead | `90°` (E) | `0.48` | Limestone ranch house, porch lantern + moth, Scout & Theo, butterfly, fireflies; frames sunrise |
| `town` | Downtown | `160°` (SSE) | `0.75` | Walker Street Thurber brick, former Burch Hotel + emerald `B`, oil derrick, 4-way signal at Breckenridge Ave |
| `bridge-study` | Hubbard Creek | `270°` (W) | `0.47` | US-180 Mile-Long Bridge over reservoir, passing car, fish rises, water tower; **shifted from 290° to 270° on Dec 21** so both winter (~242°) and summer (~298°) sunsets set inside the frame |

### Architecture & Dec 21, 2026 changes (handoff for following agents)

- **The homepage drives the window (`scripts/home/day.ts`):** on `/` a `Director` passed to the engine decides the pose of every frame (which view, what minute, where the painting sits on the stage, how far it has dropped). `null` hands the window back to its own controls. The painting's place on the stage is one `Painting` rectangle in the frame state, shared by the shader, the 2D fallback and the living layer, so the giant title behind the skyline lines up to the pixel. After repainting a scene, also run `assets/studio/build.sh places`: the other pages use cut-outs of the same paintings.

- **Shared flat framing (`windows.ts` `paintingFrame()`):** The WebGL2 shader (`renderer-v2.ts`), Canvas 2D fallback (`engine-v2.ts`), and animated overlay (`living-v2.ts`) all share `paintingFrame(width, height, viewId)` so painted scenes never stretch or bow through spherical projection.
- **Companion mask channel contract (`public/images/sunroom/windows/*-mask.png`, `836×470` RGBA):**
  - `R`: Warm amber interior / lantern emissive (`town` tower/penthouse/left-wall/shops, `homestead` porch lantern + left gable & two front windows, `ranch` open hay-barn lantern).
  - `G`: Water reflection & ripple mask (`bridge-study`, with soft shoreline feather starting at `y > 494`).
  - `B`: Directional surface normal (`normalBias = (mask.b - 0.5) * 2.0`), kept in `[32..224]` (`128` = neutral). **Strict sentinel `B = 0` is reserved ONLY on `town` (gated by `u_neonMaskEnabled == 1` in `renderer-v2.ts`) for the Burch emerald `B` neon tubes**—do not write normal values `< 32` or they will approach the neon threshold.
  - `A`: Material rain porosity (`66–72` tin roofs, `150–175` masonry/concrete, `195–215` Thurber brick, limestone & dirt).
- **Asset pipeline (`scripts/build-sky-windows.mjs` & `scripts/check-sky-windows.mjs`, manifest version `fixed-windows-3`):**
  - Reads `1672×941` sources from `assets/sunroom/windows/*.png` (trimmed to `1672×940` for even half-res masks) and writes `public/images/sunroom/windows/{id}.{webp,json}`, `{id}-mask.png`, and `{id}-poster.webp`.
  - Runs 2px silhouette edge decontamination + 16px RGB edge bleed so thin rooflines, wires, and windmill struts stay clean against night skies; runs morphological closing (`fillBridgeWaterHoles`) on Hubbard Creek water (`0` wet deck pixels); uses pixel-exact Scout & Theo porosity, and bounds-checked mask smoothing (`smoothMaskChannels`).
  - **Homestead specifics:** Gently tones down the baked daytime yellow porch-lantern halo (`d <= 56`) in the albedo buffer with subtle warm limestone wall/porch bounce at night, and composites Scout & Theo via `loadOwnerScoutTheoCutout(false)` (slab-free) with tailored paw/body shadows. Their source art is `assets/sunroom/scout-theo.png` (**do not delete or resize it**; the cutout polygons use its pixel coordinates).
  - `npm run check:sky-windows` is wired into `npm run verify` and enforces `strayNeon === 0`, `badPorosity === 0`, Downtown windows lit only in their glass, and water/deck separation.
- **Shader, astronomy, UX & reliability refinements (Dec 21, 3-loop committee pass):**
  - **WebGL2 Sky & Shader (`renderer-v2.ts`):** Physically calibrated 3-tier nocturnal lighting (`Tier 1` `0..0.24` linear amber architectural spill multiplying matte albedo with zero hard cutoff; `Tier 2` `0.16..0.86` true linear-light 2100K–2700K transmissive interior glass modulated by full-res `lum` with staggered dusk turn-on; `Tier 3` `0.80..1.0` hot incandescent bulb cores for Homestead/Ranch), full-res anti-aliased painted emerald neon `B` extraction (`neonRegion` gated strictly below left-wall normal `0.306`), grazing Fresnel wet-road sheen, solar-tinted midnight rain (`u_rainTint`) with `mod(u_animTime, 3600.0)` float32 wrap, additive daytime Moon blending, corrected J2000 Milky Way precession sign (`u_lstRad - u_precessRad`), sculpted billow cumulus with multi-layer sun march, horizon-reaching storm deck, wind-rotated cirrus + drift (`u_windDir`), foreground-safe `u_hazeScale`, night/overcast painterly contrast compression + golden-hour split-tone, unconditional `dFdx/dFdy` before `textureGrad`, `gl.REPEAT` sky LUT `wrapS`, WebGL context-restore extension re-query + `!ok` propagation, and `pow(max(..., 1e-5), ...)` guards covered by `glsl-guard.test.ts`.
  - **Downtown night lighting & art-handoff note (`build-sky-windows.mjs`, `living-v2.ts`):** Downtown's lit windows, street lamps and pavement spill come from its source mask. Homestead's 16px white-bulb alpha hole is healed inside the solid wall and its left-gable notch removed. `living-v2.ts` renders local-space elliptical vertical wet-brick specular columns, storefront Thurber brick street bounce, visor-offset traffic signal glow, perspective-clipped neon `B` parapet bounce, and crisp pinpoint FAA beacons. **Base artwork note:** `town.png` is a one-viewpoint street scene looking down Walker Street (vanishing point `x=872, y=705`): the bank at right, then toward the viewer Bertie & Olif (207 W. Walker), Neri's courtyard (217) and Neri's (223, the white former Bealls building); shops and the derrick at left, 1672×941 with its own sky transparency. Its light mask is a second source image, `assets/sunroom/windows/town-mask.png` (836×470, same channel contract), drawn in the same perspective; the build only adds the neon sentinel inside `burchSign`. If either is redrawn, keep the B, beacon, signal, hover-target and glow coordinates in `living-v2.ts` and the samples in `check-sky-windows.mjs` in sync.
  - **"Look up" (`U` key / Tools button):** Smoothly tilts camera pitch up to `+58°` (exact `58°` at settle so caption reads `"Overhead · Breckenridge Sky"`) while gliding and fading the flat painting downward; `Escape` or switching scenes lowers gaze back to the horizon.
  - **Sky paths, Polaris check & Celestial guides (`celestial-overlay.ts`):** Both OFF by default (`CelestialGuideOverlay` allocates zero canvas memory until toggled). Diurnal Sun/Moon paths segment across the horizon (no bogus chords); `Polaris check` renders Big Dipper + Polaris even with paths off, previews night sky if clicked during daylight, switches to `ranch`, and tilts up (`0.65`); planet discs scale by magnitude alongside ISS markers and off-screen directional edge chevrons when previewing a target.
  - **Clickable ISS passes, Tonight planets & Light studies (`engine-v2.ts`, `windows.ts`):** `Follow the day` faces `ranch` at night, `homestead` at sunrise (`-6°..18°`), `town` midday, and `bridge-study` late afternoon/sunset. `Watch sunrise / sunset` auto-faces Homestead or Hubbard Creek and cancels prior timelapses cleanly. Hover captions (`data-sky-hover-chip`) display `snap.hoveredText`; Field Notes dynamically match scene views and preview night when dark discoveries are clicked in daylight; Postcard PNG stamps Breckenridge local date/time + honest source label (even when live clock is paused).
  - **Living details (`living-v2.ts`, `ranch-machinery.ts`):** Windmill carries full twilight/moon/storm/rain `WindmillAtmosphere` tinting and a sun-angled shadow that fades at midnight; Hubbard Creek car rides a lifted road spline with dimmed night cabin glass, soft radial-gradient water reflections (`u > 0.39`), and water-tower beacon; Downtown brick traffic sheen is rain-gated; Homestead fireflies hug foliage borders and butterflies fade with `landscapeAlpha`.
  - **Controls, a11y & runtime efficiency (`SkyWindow.astro`, `sky.astro`, `ui-controller.ts`, `scheduler.ts`, `audio.ts`):** The controls are a blue service sign: standing in the painting on `/`, a bar under it when opened out and on `/sky/`. `<main>` + `<h1 class="sr-only">` on `/sky/`, quiet-mode `:focus-visible` + `Enter`/`Space` recovery + hint toast, mobile 390px dock/safe-area polish, 3s SGP4 throttle + per-minute planet cache (gated on `pathsEnabled`), zero-spin paused/reduced-motion scheduler, audio auto-suspend (`ctx.suspend()` after ramp-down) with peer-mute callback, `medium` DPR cap `1.5`, and Wake Lock teardown guards.

### Load-bearing constraints — do not "simplify" these

- **Keep astronomy local.** Weather (Open-Meteo) and `/api/satellites` are progressive enhancement only. Live weather must stay suppressed during Preview / Light Study times.
- **Keep `paintingFrame()` synchronized** across `renderer-v2.ts`, `living-v2.ts`, and `engine-v2.ts`'s `renderFallback2d()`, and keep `lookUpMix` vertical shift (`0.48 * height`) + fade identical between `renderer-v2.ts` and `living-v2.ts` (`lookedUpFrom()` in `windows.ts` is the one place that works it out).
- **Never call `getContext('2d')` on the WebGL2 canvas.** The Canvas 2D fallback uses a separate lazily mounted canvas (`fallback2dCanvas`).
- **Motion rule (site-wide):** Animate only `transform` and `opacity` in CSS, and respect `prefers-reduced-motion` across animations, dissolves, beacons, and `"Look up"` transitions.
- **`.full-bleed` requires `overflow-x: clip` on `html, body`** (in `global.css`). `hidden` breaks the sticky nav.
- **Legacy assets note:** The retired `public/images/sunroom/v2/` artwork and `breckenridge-360*.webp` panoramas have been removed; recover them from Git history if needed. The old 360° engine (`sky-window-360.ts`, its helper modules, controls and styles) was removed on Dec 21, 2026. Keep `scripts/build-sky-assets.mjs` and `scripts/sky-art-utils.mjs`: `build-sky-windows.mjs` imports from both.

---

## 4. Work area B — Moon Lander

`src/pages/game.astro` (shell) + `src/scripts/lander/` (logic).
Endless procedural canvas-2D roguelite. ~130 tests. Leaderboard at
`/api/scores`, served by a small Node service in the droplet's Docker stack
(code on the droplet at `/opt/livesync/api/`) with the scores in a
file-backed store on a Docker volume; the satellite catalog at
`/api/satellites` runs in the same service. The retired Netlify function
sources were removed from this repo on Dec 20, 2026 and are archived at
`~/workspace/tomfoolery-archive/netlify-leftovers-2026-12-20/` on Tom's
machine, as reference only — the live code is the droplet service.

### Decisions to preserve unless Adam says otherwise

- **Fog is disabled.** Reworked twice; Adam still found it unplayable and said
  "take it out for now." Plumbing is dormant (`cfg.fog`, overlay renderer,
  beacon pulses). **Do not re-enable without asking.**
- **Two touch layouts**, toggled by `[data-action="toggle-controls"]` and the
  🎮 button, persisted in `localStorage` key `lander-touch-layout`: `corner`
  (default) and `classic` (added for Scott, a Discord playtester). Three
  `[data-tc-zone]` containers; `applyTouchLayout()` re-seats the same button
  nodes so listeners survive. **Don't collapse back to two zones.**
- **Portrait-first.** Landscape works but wasn't specially designed; Adam
  deprioritised it.
- **Fuel is a chip in the top HUD row, not a bottom bar.** A bottom bar
  collided with terrain, whose `groundBase` sits ~72% down and varies by level.
- **Canvas sizing:** portrait `aspect` 1.45, `maxH` 0.78 of viewport. These two
  bind against each other — raising one alone just changes which one is
  binding. Resize reads `visualViewport.height`, not `window.innerHeight`, so
  the canvas doesn't jump when the mobile address bar collapses.
- **Ship spawn is `Math.max(40, height*0.05)`** — can't go higher without
  spawning behind the ~32px top HUD row on short mobile canvases.
- **`#lander-root` is excluded from the site's tile hover effects.** Re-adding
  it makes the viewport drift toward the mouse mid-flight.
- Overlay/modal centring: use `m-auto` on the child, **not**
  `flex items-center` — the latter clips content taller than the container and
  makes it unscrollable.

### Testing the leaderboard

Hit `/api/scores` directly in a browser to see crash stacks. POST test entries
with the name `TEST PILOT` — it's filtered out of displayed results.

---

**Never `git add -A`.** It stages the whole repo regardless of your working
directory. `public/uploads/` holds ~7MB of unoptimised phone originals that are
deliberately gitignored, and running `git add -A` from a subdirectory has
previously swept in unrelated uncommitted work. Always name paths explicitly.

**`HANDOFF.md` is gitignored and stays that way.** Don't commit it, don't move
it, don't open it.

**The two places the domain is written down** are `site` in
`astro.config.mjs` and the `Sitemap:` line in `public/robots.txt`. They drive
canonical tags, the sitemap and the Open Graph image URL. Change them
together or not at all.

**Content decisions that look like omissions but aren't:**
- `/archive` deliberately excludes replies, retweets, and 6 unpublished draft
  posts. They're personal and were never published. Don't add them.
- `/photos` and `/retreats` 301 to `/now` (a deliberate July 3 restructure).
  Those redirects stay.
- **`/coffee` must never redirect.** It briefly 301'd to `/now` during that
  restructure; it is a real page again (the latte gallery). Re-adding that rule
  silently sends every visitor away from the gallery.

**If the sandbox you're in can't delete files** (`unlink` returns EPERM on the
synced folder, which breaks `astro build` and leaves stranded `.git/*.lock`
files): clone to `/tmp`, work there, commit and push from there. `/tmp` has
full permissions. Rename stray locks rather than deleting them:
`mv .git/index.lock .git/index.lock.bak`.

---

## 6. Design system

`DESIGN.md` at the repo root is the full spec: the idea behind the site, which
place each page is, what the sign colours mean, the fonts, and what not to do.
Tokens live in `src/styles/global.css` under `@theme`.

- The homepage's **On my desk** is build-time content, not a second CMS:
  `index.astro` picks the newest Now, Art, Pokémon and project entry.
- `Layout.astro` owns canonical, Open Graph, Twitter, article-date, image-alt and
  noindex metadata. Every section has a 1200×630 picture in
  `public/images/social/`; detail pages reuse their section's.
- Themes follow the real sky (`paper`, `golden`, `night`), and the visitor can
  hold one with the blue sign in the header.

Site persona is **"Tom," not Adam.** All site copy says Tom.

---

## 7. Working style Adam expects

He describes himself as not knowing much about web development, and wants
agents to build and decide autonomously rather than asking about
implementation details. He has standing permission for you to **push to
production without asking**, provided `npm run verify` passes and you
curl-verify the live site afterward.

Loop him in only for things that need his own hands: accounts, payments,
domain/DNS changes, and supplying his own photos or collection data.

Two things he values, learned from experience with agents on this repo:

- **Say what you actually did, including what didn't work.** Don't report
  success you haven't verified.
- **Verify his recollections against the repo.** He has described past fixes
  that turned out never to have been made — check `git log` before assuming
  prior work landed.
