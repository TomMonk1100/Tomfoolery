# The Breckenridge Sky Window

**Research, design brief and implementation plan for Tomfoolery**

Reviewed December 19, 2026 · [Public homepage](https://tommuncie.com/#sky-window) · Local baseline `main` at `eab3d46`

**Status** Research only. This document is the deliverable. No proposed site work has been performed.

## Start here

Build a window people leave open through sunset. It should feel like someone who knows Breckenridge drew it, then stayed up late enough to notice which lights came on first.

Keep the warmth of Tom’s illustrated journal. Give the sky real depth and direction, give the town clean silhouettes and deliberate details, and let the visitor put everything except the view away. The most important test is an ordinary Tuesday with nothing special happening. A still frame should be worth keeping. Twenty minutes later, the visitor should notice the light has moved.

**The first milestone is a single extraordinary view.** Build the west and northwest sweep from the courthouse toward Hubbard Creek, with a true overhead camera, one stretch of clean original art, changing light, a working quiet mode and a measured power budget. Prove this at desktop, phone and 4K sizes before commissioning or rendering the entire horizon. Keep the full existing window available while building. Do not ship a partially converted compass.

### Jump to a section

| Topic | Sections |
| --- | --- |
| Experience | [First minute](#1-what-it-should-feel-like) · [Live site audit](#2-audit-of-the-running-site-and-repository) · [Resolution measurements](#3-how-much-resolution-is-actually-available) |
| Geography and visuals | [Map and bearings](#4-make-the-compass-trustworthy) · [Camera math](#5-build-a-camera-that-can-look-straight-up) · [Art production](#6-art-direction-and-production) · [Rendering](#7-light-stars-weather-and-the-rendering-path) |
| Daily use | [Astronomy and weather](#8-a-useful-sky-through-an-entire-evening) · [Second screen](#9-a-second-screen-people-actually-leave-on) · [Easter eggs](#10-little-things-worth-finding) |
| Engineering | [Performance and access](#11-performance-accessibility-and-failure-behavior) · [Implementation order](#12-implementation-sequence-for-the-next-agent) · [Testing](#13-verification-and-definition-of-done) |
| Handoff | [Research library](#14-technical-reading-list-and-how-it-affects-this-design) · **[Copy the agent assignment](#15-copy-this-assignment-to-the-implementation-agent)** |

### Decisions to carry into implementation

| Decision | Reason | Evidence needed to change it |
| --- | --- | --- |
| Keep Astro, TypeScript and WebGL2 as the main path. Keep a useful fallback. | The project already owns these pieces. The visible problems start in the source art and projection. | A measured prototype with comparable fallback, visual quality and total download cost. |
| Use a true perspective sky and a layered illustrated horizon. | Visitors can look straight up. Detail can be added where it matters without redoing the whole sky. | A competing capture or illustration that passes the same pole, zoom, seam and lighting tests. |
| Keep true bearings separate from illustrated scale. | The landmarks come from different distances. The current compass implies a geography that cannot exist. | A surveyed, public, approved viewpoint with cleared references and a recalculated manifest. |
| Offer an unobstructed **Settle in** view in an ordinary resizable browser tab. | Works on a spare display without special APIs or permissions. | A new presentation mode may supplement this, never replace it. |
| Spend the first art budget on silhouette, sign, windows, bridge and pets. | A large texture cannot reconstruct a crooked roof, blue fringe or repeated grass pattern. | Full size comparisons that pass the art review in section 13. |
| Default to a still camera, sparse motion, silent audio and hidden annotations. | Passive viewing is the signature use case. | Explicit visitor choice. |

The proposed budgets, names, event frequency and art direction are design choices. Treat them as starting targets for measurement. There is no measured percentage improvement yet.

## 1. What it should feel like

### The first minute

**Arrival.** The homepage still feels like Tom’s desk. The introduction, portrait, warm paper and paths to the other rooms stay. The window gets the clearest opening silhouette and a generous view of the sky. The first image is a carefully composed poster derived from the same art as the interactive scene. Fade into the moving version when ready. No blank canvas, generic spinner, sudden change of scale or fake loading numbers.

**Discovery.** At the lower edge, one quiet line reads something like “Breckenridge · 5:07 PM · Sunset in 21 min”. These are example values. Use actual Texas time and verified event logic. A small compass, **Look up**, **Expand** and a pause control carry most of the interaction. Leave the writing in the page’s existing fonts. Give glass overlays the contrast they need against both noon clouds and a black sky.

**Looking up.** Pull the horizon down. The top of the tower slips below the frame, thin cloud passes over the Moon, and the sky continues all the way to overhead. Tap **Horizon** and the same street comes back at the same heading. A visitor who never drags can do all of this with buttons.

**Settling in.** Expand, choose **Settle in**, and move the tab to the second monitor. Controls fade after a few seconds. The camera stays where it was left. One can choose a small local clock or just the scene. No rotating camera, unsolicited audio, changing tips, popups or permanent score.

**A small reward.** As the gold comes off the courthouse stone, a room goes warm, then a second. In the south view, the green B takes a moment to light. Theo watches a moth near the lantern. If nobody touches anything, the scene continues quietly.

### Three modes, one scene

| Mode | Always available | What stays out of the way |
| --- | --- | --- |
| Home | Local time, one useful next event, orientation, Look up, Expand, Pause | Full forecast, pass lists, paths, zoom rack and multiple telemetry badges |
| Explore | Compass, named views, aiming, zoom, Now or Preview, optional **Tonight** drawer, Settle in | Only the selected label and requested guides appear over the sky |
| Settle in | Reveal controls by pointer movement, tap, first key or focus. Optional clock, pause and obvious exit when revealed | All labels, paths, pet bubbles, prompts and toolbars by default |

Keep **Expand** a direct path into Explore. Let the visitor enter Settle in from the home window too, with at most two intentional actions. **Open sky in a new tab** should be a normal link with a meaningful URL such as `/sky/`. Let the user put it on their chosen display. Reuse one scene host and renderer per document. Do not use an automatic popup or ask for screen enumeration.

### How it fits the rest of the site

The homepage introduces rooms for coffee, cards, drawings and the archive. The sky can be their common setting. Keep the journal typography, cream, walnut and terracotta from `DESIGN.md`. Use the narrow monospaced labels for readings, the existing display face for headings, and the existing body face for explanations. Keep Pip in the surrounding page. On the standalone sky page, move credits and optional links into a small accessible drawer. The primary destination is the view itself.

On wide screens test the current split against a slightly wider window column and shorter controls. The real win is removing the stack below the canvas so the heading, portrait and scene read together. At small widths, show the actual window before a long inventory of controls. Keep ordinary site navigation, featured work, search, skip links and page transitions intact. Expose **Sky Window** in the command palette and a simple deep link near the window. Avoid redesigning the other rooms.

## 2. Audit of the running site and repository

### What I actually checked

I opened the public homepage, expanded the theater, dragged vertically, changed direction, scrubbed to night and daytime, returned to live, and inspected a 390 × 844 responsive viewport. I examined the shipped WebPs separately over contrasting backgrounds, measured their alpha components and evaluated the existing camera and solar functions in memory. I traced the home component, shared atmospheric theme, input, shaders, artwork, moving overlays, forecast, satellite function, tests and deployment settings.

The public site matched the relevant interactions in the local source. Its deployed commit was not independently established. The phone check was viewport emulation. Native fullscreen, actual mobile thermal behavior, GPU timings, network traces, accessibility with assistive technology and sustained 4K use remain implementation tests. No production changes, browser benchmarks or fresh build were made.

### Observations that should shape the work

| Where | Finding | Consequence |
| --- | --- | --- |
| Homepage at 1280 × 720 | Roughly 550 × 344 CSS pixels for the window. The dusk palette is attractive. The weather pill sits right over the top of the hotel sign in the observed composition. The lower controls run below the fold. | Preserve the lighting. Reserve real space for art and simplify the controls. |
| Expanded view at that size | Each visible scene canvas measured 1206 × 577 CSS pixels and 2412 × 1154 backing pixels. A straight vertical drag of about 224 pixels left the skyline fixed. | The missing camera movement is reproducible. |
| Night preview toward 90° | The lake is labeled east. Small stars become conspicuous horizontal dashes near the top. Arcs, rise/set boxes and names compete with the scene. | Correct the art placement, replace the projection and offer an uncluttered baseline. |
| Daytime north | The rotor and pumpjack parts reappear when the scene draws. Fine tower structure, nearby poles and some vegetation have a different edge quality from the animated pieces. | Review still art and final composite separately. Intentionally removed parts can look like damage when viewed alone. |
| Portrait theater at 390 × 844 | The scene measured 356 × 565. The phase text truncates, controls stack at the top, and the town preset crops almost all of the Burch. | Presets must fit their actual subject. Portrait needs its own composition. |
| Long viewing | Path annotations start on. Expanded and fullscreen CSS hide the weather detail row and sky strip. There is no clean, persistent viewing mode. | Move function into a drawer that stays available while the view gets larger. |

### Code map for the implementer

Paths are relative to the TomSite repository. Search by symbol if line numbers move.

| File | What exists and what needs attention |
| --- | --- |
| `src/pages/index.astro`, `src/components/SunroomWorkbench.astro` | Home data, hero, two visible canvases, controls, weather, scrubber, ISS and planet lists, desk artifacts and Pip. Extract a reusable sky host with a scoped root. Keep existing IDs for deep links where practical. |
| `src/styles/sunroom-workbench.css`, `src/styles/sunroom-solar.css`, `src/styles/global.css` | Theater and fullscreen sizing, mobile wrapping, hidden rows, touch policy and shared theme. Inspect actual control rectangles after fonts and orientation settle. |
| `src/layouts/Layout.astro`, `src/scripts/atmosphere.ts`, `src/scripts/solar-engine.ts`, `src/scripts/foley.ts` | ClientRouter, site particles, stored theme, synthetic forced Sun positions, preview clock and optional sound. Preserve public exports and events. Avoid a second animated backdrop behind an opaque window. |
| `src/scripts/sunroom/workbench.ts` | Weather cache and fetch, direction buttons, tonight calculations, preview, import, expanded dialog, focus and teardown. Current starting heading is 270°. Split sky UI from unrelated desk logic. |
| `src/scripts/sunroom/sky-window-360.ts` | Controller, two image levels, input, clock, animation, hit tests, focus, observers and cleanup. Drag uses horizontal delta. Sun, planet and pass focus only change azimuth. |
| `src/scripts/sunroom/sky/types.ts` and `sky/camera.ts` in the same directory | Fixed 3600 × 508 reference, horizon at 296/508, hardcoded quadrants, zoom, building clearance, linear horizontal mapping and nonlinear altitude. Replace the implicit mapping as a unit. |
| `src/scripts/sunroom/sky/sky-dome.ts` | WebGL2 procedural sky, procedural faint stars, clouds, glow, horizon sampler and Canvas fallback. The shader reconstructs its own direction. |
| `src/scripts/sunroom/sky/panorama-relight.ts` | Offscreen WebGL2, two half textures padded at their joins, linear sampling at explicit level zero, region masks, night effects, 2D copy and fallback. |
| `src/scripts/sunroom/sky/living-world.ts` | Birds, water, bridge traffic, road splines, lantern, lights, machinery, wildlife, weather, join haze and compass. Many coordinates encode today’s picture. |
| `src/scripts/sunroom/sky/celestial.ts` | Paths, real named stars, Moon, planets, ISS, clipping and label placement. Existing safe boxes assume a fixed horizon. |
| `src/scripts/sky/{astro,stars,planets,satellites,forecast}.ts` | Keep the useful local calculations and absolute forecast samples. Validate against independent references. |
| `netlify/functions/satellites.mjs`, `netlify.toml` | Cached catalog, stale responses, permissions and CSP. Keep the existing server endpoint and restrictive policy. |
| `src/scripts/sunroom/__tests__/sky-camera.test.ts`, `src/scripts/sky/__tests__/`, `netlify/tests/` | Existing regression coverage. Add new projection, data and lifecycle tests before retiring assumptions tied only to the old strip. |

The seven sky and controller files plus the workbench total roughly **10,900 lines** in this checkout. Start by defining shared contracts. Adding a pitch value independently to every drawing function would leave a collection of screens that disagree about where an object is.

## 3. How much resolution is actually available

The current panorama is one horizontal illustrated band with transparency. The filename “UHD” describes the whole strip.

| Source in `public/images/sunroom/` | Measured size | File bytes | Horizontal detail | Approximate decoded RGBA8 |
| --- | ---: | ---: | ---: | ---: |
| `breckenridge-360.webp` | 3600 × 508 | 325,380 | 10 pixels per degree | 6.98 MiB |
| `breckenridge-360-uhd.webp` | 7200 × 1016 | 803,134 | 20 pixels per degree | 27.91 MiB |

For the current linear camera, visible source columns equal the horizontal field of view times source pixels per degree. Divide backing width by visible columns to estimate magnification. A value above one means source pixels are being stretched. This only measures sampling density. It cannot measure the original drawing’s sharpness.

| Scene size in CSS pixels | DPR | Zoom | Current horizontal FOV | Approx. visible source columns | Output columns | Magnification |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 550 × 344 fresh inline | 2 | 1 | 92.86° | 929 SD | 1100 | 1.18× |
| 1206 × 577 theater | 2 | 1 | 118.26° | 2365 | 2412 | 1.02× |
| 1206 × 577 theater | 2 | 1.85 | 63.93° | 1279 | 2412 | 1.89× |
| 1920 × 1080 | 1 | 1 | 103.25° | 2065 | 1920 | 0.93× |
| 2560 × 1440 | 1 | 1 | 103.25° | 2065 | 2560 | 1.24× |
| 3840 × 2160 | 1 | 1 | 103.25° | 2065 | 3840 | 1.86× |
| 3840 × 2160 | 1 | 1.85 | 55.81° | 1116 | 3840 | 3.44× |

The first two sizes are based on the browser review. The other combinations are calculated examples using `computeSkyCamera`. The last rows represent a canvas occupying that size, regardless of how much room today’s controls consume. A 1920 × 1080 CSS pane at DPR 2 makes the same horizontal demand as the unzoomed 4K example. The controller caps DPR at 2. Fresh panes below 1200 backing pixels wide, below 540 CSS pixels tall and at zoom ≤ 1.15 can remain on the smaller asset. An already upgraded pane can retain the larger one.

**Implication.** At ordinary theater size the source is already near one column per output pixel. If that looks rough, improve the drawing, matting, contrast and projection. At 4K and zoom, there is also a real sampling deficit. A blanket DPR increase or sharpening filter would make some defects more obvious.

### Specific work for the art review

I inspected a reduced full strip and individual visual regions against a contrasting matte. In the 7200 pixel source, horizontal position divided by 20 gives the current approximate azimuth.

| Area to inspect | Visible issue or risk | Best treatment |
| --- | --- | --- |
| South oaks, approximately 185° to 225° | Cyan flecks and pale or dark outlines in holes between leaves. Some soft, square looking patches above the crown. | Rebuild branch openings and leaf masses against multiple backgrounds. Keep purposeful sky gaps. |
| Approach to hotel, roughly 230° to 253° | Soft disappearing roof edge left of the tower, uneven window geometry and tiny irregularities around the marquee and crown. | Draw planes, trim and window grid from a consistent perspective. Author the B separately with a visible bracket and matching light mask. |
| Downtown foreground, roughly 245° to 315° | A band of very similar brown grass marks repeats under otherwise distinctive architecture. | Replace the patch with varied brush clusters, negative space, a convincing roadside edge and fewer repeated shapes. |
| Derrick, tower and poles, roughly 290° to 330° | Thin structural parts and faint halos against the sky. The water tower base reads softly against distant ground. | Use intentional linework with connected joints, proper footings and artist controlled edge coverage. |
| Reservoir and long bridge, roughly 55° to 135° today | Strong white highlights are baked into the water. Check pier spacing, shoreline continuity, the far abutment and traffic scale. | Separate still water color from directional glints. Give the bridge a measured deck spline and a foreground guardrail mask. |
| Windmill, pumpjack and north wrap | Static art contains deliberate gaps for animated assemblies. The vane can look detached before compositing. | Export fixed and moving pieces from the same master with common pivots and a complete still pose for fallback. |

A simple diagnostic on the larger alpha channel found **89 connected regions** using alpha ≥ 128, eight neighbors and horizontal wrap. Some are intentional, including the sign and mechanical pieces. Tiny regions cluster around the supports. Use their areas and bounding boxes as review leads. Erasing all detached pixels would damage the drawing. The untracked `scripts/clean-pano-alpha.mjs` references machine specific inputs and writes over both public assets. Do not run it as a build task. Preserve the existing files while commissioning a reproducible source pipeline.

## 4. Make the compass trustworthy

### Use one public reference point

Use the project’s existing Breckenridge calculation point **32.7557° N, 98.9023° W** as the provisional town origin. Longitude is negative in code. This is an existing public simulation constant, not a claim about someone’s house or a physical camera. Do not infer, publish or request a residence. Store the origin, timezone `America/Chicago`, bearing convention and art version once in a side effect free module. Reexport existing constants for compatibility. They are currently repeated across atmosphere, solar engine, workbench, sky types and satellites.

The [TxDOT district map, Breckenridge sheet](https://ftp.txdot.gov/pub/txdot-info/tpp/countymapbook/brownwood.pdf#page=17) and [Texas Water Development Board map of Lake Daniel](https://www.twdb.texas.gov/surfacewater/rivers/reservoirs/plates/brazos/existing/lake_daniel.pdf) show the road grid and the two different bodies of water. [Texas Parks and Wildlife places the Mile Long Bridge access west of town](https://tpwd.texas.gov/fishboat/fish/recreational/lakes/hubbard_creek/access.phtml). The [reservoir extends northwest](https://www.twdb.texas.gov/surfacewater/rivers/reservoirs/hubbard_creek/index.asp). The live **E · Lake** control is wrong.

### Calculated directional checks

The following numbers are reproducible initial true bearings from the town origin to specific published points. Precision here helps test an algorithm. Use plain language or rounded bearings in the interface. A coordinate in a historic survey, photo record or ramp inventory has a different meaning from the center of a roof or bridge.

| Target and source | Latitude, longitude | Bearing | Distance | Use and confidence |
| --- | --- | ---: | ---: | --- |
| [Stephens County Courthouse, UNT historical photo record](https://texashistory.unt.edu/ark:/67531/metapth940721/) | 32.755849, −98.904559 | 274.5° | 212 m | West. Good neighborhood check. Verify roof center before a tight reticle. |
| [Former Burch Hotel, Texas Historical Commission inventory, entry SE-1122, PDF around p. 151](https://www.thc.texas.gov/public/upload/preserve/survey/highway/Appendix%20C%20Inventory%20All%20Resources.pdf#page=151) | 32.7552223, −98.9022827 | 178.3° | 53 m | Provisional south. Extremely sensitive to origin and geocoding. Verify before any exact placement claim. |
| [US 180 / Bob Clark Landing, TPWD Table 2, printed p. 12](https://tpwd.texas.gov/publications/pwdpubs/media/lake_survey/pwd_rp_t3200_1311_2015.pdf#page=14) | 32.767802, −99.014456 | 277.3° | 10.57 km | West. Proxy for the bridge approach, not a surveyed bridge midpoint. |
| [Paul Prater Landing near the dam, same TPWD table](https://tpwd.texas.gov/publications/pwdpubs/media/lake_survey/pwd_rp_t3200_1311_2015.pdf#page=14) | 32.817885, −98.954127 | 325.0° | 8.44 km | Northwest. A second point shows why one lake can span several bearings. |
| [Lake Daniel, TWDB inventory, Daniel row](https://www.twdb.texas.gov/publications/reports/contracted_reports/doc/0704830752_R126update_damsandreservoirsinTexas.pdf#page=454) | 32.6483, −98.8683 | 165.1° | 12.36 km | South with an easterly component. Use “toward Lake Daniel”. [TPWD overview](https://tpwd.texas.gov/fishboat/fish/recreational/lakes/daniel/) corroborates south. |

Do not average conflicting source records. For example the 2019 TPWD survey’s ramp table differs from the earlier US 180 entry. Use the cited 2015 point as a reference and verify the actual bridge endpoints against a current map before setting a pin. The [west end ramp listing](https://hubbardcreek.lakesonline.com/POI/Boat-Ramps/Mile-Long-Bridge/1720600/) independently places it near 32.76778, −99.01467. Record which feature the coordinate actually represents.

For each target, convert all angles to radians, use east positive longitude, and compute the following. The distance uses a mean Earth radius of 6371.0088 km. A geodesic library is optional for refinement.

```text
deltaLon = targetLon − originLon
east = sin(deltaLon) × cos(targetLat)
north = cos(originLat) × sin(targetLat)
        − sin(originLat) × cos(targetLat) × cos(deltaLon)
dot = sin(originLat) × sin(targetLat)
      + cos(originLat) × cos(targetLat) × cos(deltaLon)
bearing = wrap360(degrees(atan2(east, north)))
distanceKm = 6371.0088 × atan2(hypot(east, north), dot)
```

An identical target and origin have no bearing. Flag that case. At 53 m, a lateral error of just 10 m changes a sightline by about 11°. Avoid false precision. Check the former Burch against [the building’s documented street address](https://www.clearfork.bank/location/breckenridge/) and local references. The water tower, derrick, exact bridge center, ranch, and visible skyline heights remain unverified. Keep them illustrative unless supported by separate evidence.

### Design the landscape around that finding

The courthouse and the US 180 ramp differ by approximately **2.9°**. The current composition spreads the lake and town 180° apart. Rotating the whole image cannot fix that. The current hotel sign sits near 248°, roughly 70° from the provisional inventory bearing. Simply mirroring the image also reverses lettering and breaks eastward Sun movement.

**Recommended solution.** Use one continuous town panorama with a second, explicitly illustrated **At the bridge** view. Both use the same clock and true north. Keep the town view as home. Treat the landmarks as a drawn regional interpretation. Say “Illustrated Breckenridge · sky calculated for local time” in the information drawer. Do not promise a street level sightline through buildings, trees or hills.

| Heading from town | Proposed composition | Visitor action |
| --- | --- | --- |
| North, 0° | Open ranch, mesquite, pumpjack, working windmill, spare sky around Polaris. Ranch is a scene motif. | **North** or **Find Polaris** |
| East, 90° | Morning sun on an open stretch of US 180 toward Caddo, pale gravel, a fence corner, wire and a few scissor tailed silhouettes. Keep the eastern horizon low. | **Sunrise road** |
| South, 165° to 205° | Southern hills toward Lake Daniel. Give the Burch its own verified or clearly illustrative town layer. Offset the pet foreground into a meadow clearing so the B, live oak, Scout and Theo each have space. | **Burch** and **Scout & Theo** aim at their own anchors. |
| West, 270° to 280° | Courthouse and Walker Street in the middle distance. A small road or sign leads toward the reservoir. Preserve honest occlusion. | **Town** and a separate **At the bridge** link |
| Northwest, 300° to 330° | A westward sweep into distant water, layered banks, low hills and room for the June sunset. | **Hubbard Creek** faces a documented point or a labeled scenic composition. |

**The bridge visit.** Select the link and dissolve over about 450 ms to a local lakeside study, with instant change for reduced motion. Put a small “Hubbard Creek · Back to town” control in Explore. No automatic travel. Preserve the prior town pose. Keep the first lakeside scene a bounded view if necessary. If using the west ramp as the new observer, the bridge runs away toward the opposite shore. Measure the opposite endpoint from that new observer. Do not copy the 277° town bearing into an eastward view from the west bank. Recalculate celestial positions for the active origin or explicitly label the shared sky as a Breckenridge approximation. Never draw an invented heading as a verified point.

**Lower cost alternative.** Keep one panorama and use a distant reservoir band in the west and northwest, with a labeled small bridge vignette in the field guide. Keep bridge traffic in that vignette. This is an acceptable interim scope if a second full view would dilute the first. Never move it back east to fill space.

### Data contract

Replace `landmarkFromAzimuth` quadrants with a feature manifest. A geographic target, an illustration and a camera preset are separate records. Example values below are proposals.

```yaml
observerId: breckenridge-town
featureId: us180-west-access
kind: geographic-reference
lat: 32.767802
lon: -99.014456
sourceId: tpwd-2015-table-2
pointMeaning: boat-ramp
bearingPolicy: derived
visibility: direction-only
label: Toward the Mile Long Bridge
relatedView: bridge-study
```

Each illustrated feature needs an ID, view ID, layer, bounds in the chosen projection, localized pivot, light masks, occlusion outline, hit region, accessible action, reference provenance and precision class. Each preset needs a subject ID, desired fit, padding and allowed zoom. Compute cardinal state from camera yaw alone. Compute the scene caption by visible subject and angular overlap, with hysteresis around boundaries. When looking overhead, replace the ground caption with **Overhead**. Keep the last yaw as orientation for the return trip.

## 5. Build a camera that can look straight up

### Why moving the strip will fail

Today `projectSkyPoint` makes X proportional to azimuth difference. `projectAltY` compresses 90° of elevation into a power curve of exponent 0.78. At 1×, every azimuth at 90° projects to a different X on a line 26 CSS pixels below the top. Physically they are one point. The shader also allows its reconstructed altitude above that line to exceed 90°. The observed streaks are consistent with this distortion. At the measured theater size and 1.85×, the existing projection places 90° about 261 pixels above the viewport. There is no way to aim there.

Adding vertical offset to this mapping would preserve stretching. Use a single rectilinear view, with per pixel view rays in GLSL and the exact inverse on the CPU. Preserve existing shader axes to limit risk. The local ordered components below are **east, up, north**. Angles are true clockwise from north. Positive elevation looks up. Use radians inside trig functions and degrees only at boundaries. See [ESA on local horizontal coordinates](https://gssc.esa.int/navipedia/index.php/Transformations_between_ECEF_and_ENU_coordinates).

```text
A = yaw, P = pitch
forward = (cos(P) sin(A),  sin(P), cos(P) cos(A))
right   = (cos(A),         0,     −sin(A))
up      = (−sin(P) sin(A), cos(P), −sin(P) cos(A))

f = viewportHeight / (2 tan(verticalFov / 2))
cx = viewportWidth / 2
cy = viewportHeight / 2
ray(x,y) = normalize(forward + right × (x − cx)/f + up × (cy − y)/f)

z = dot(direction, forward)
if z <= epsilon, clip before division
x = cx + f × dot(direction, right) / z
y = cy − f × dot(direction, up) / z
azimuth = wrap360(degrees(atan2(ray.x, ray.z)))
altitude = degrees(asin(clamp(ray.y, −1, 1)))
```

Use CSS pixel coordinates for input and overlay layout. Map framebuffer samples to the same normalized image, including the WebGL Y inversion exactly once. At the pole, guard `atan2(0,0)`, preserve the last yaw and report **Overhead**. The analytical right vector stays well defined at +90°. A cross product against world up alone will become singular there.

### Framing and interaction contract

* Use a 360° continuous yaw with shortest angular travel through north. Full pitch to +90°. Author the new lower scene to at least −45° where required, with an intentional procedural or painted foreground apron to fill any remaining rays. Compute the minimum permitted pitch from the actual lowest visible ray and the asset coverage. Aim for approximately −8° to −12° of downward inspection where supported. Never expose a hole or clamp the top of the sky.
* Begin with about 90° horizontal FOV at 16:9, equivalent to 58.7° vertical. At other aspects use a subject fitting solver, initially constrain vertical FOV to 42° through 78° and horizontal FOV to at most 105°. If an extreme aspect cannot satisfy both, use a composed matte or deliberately crop peripheral art. Do not stretch. A portrait preset may focus one subject and offer another separately.
* Place the default horizon around 60% to 65% of height. For a level roll and centered lens use `pitch = atan((desiredHorizonY − cy) / f)`. Preserve the visitor’s pose after they move. Fit the actual bounds of the primary subject between the real control rectangles on first entry or explicit preset choice. Never keep forcing the hotel into view while someone is looking for the Moon.
* Define zoom as a focal length multiplier. For example `newFov = 2 atan(tan(baseFov / 2) / zoom)`. Fit minimum zoom to art coverage and maximum zoom to available detail. Begin with the current 0.85 through 1.85 range only where it remains useful. Anchor zoom to the pointer or selected subject. Display **Zoom** without implying optical magnification.
* Drag the scenery like a globe. Drag left to look east from north, drag down to look higher. Calculate deltas via anchored rays or a tested angular sensitivity scaled by focal length. Dampen inertia over elapsed time, stop at pitch limits, cancel on new input, and suppress fling after a stationary hold. Handle lost capture, second pointer, cancel, blur, orientation change and teardown. Do not count a drag out and back as a click.
* Inline touch should preserve normal page scroll and browser pinch zoom. Use a visible **Look up** button and explicit **Explore** entry. Once actively inside the theater, give the scene surface one finger yaw and pitch with a tested `touch-action: pinch-zoom` policy. Do not capture zoom shortcuts meant for the browser. Keep controls outside the gesture target. Provide visible plus, minus and directional buttons.
* Focused scene only. Arrow keys move by 5°, Shift arrows by 15°, plus and minus zoom, 0 resets zoom, Home restores the opening composition, and an accessible **Horizon** action restores pitch while preserving yaw. Escape closes the active drawer, then exits the active viewing layer as appropriate. Respect native fullscreen Escape. Never bind keys over text entry, dialogs or global site shortcuts.
* **Look up** first moves to around 65° so overhead is visible with a little context. **Straight up** or another step reaches 90°. When pointed up, show a small edge compass or north marker, never a flat horizon ruler floating over the zenith. **Find the Sun**, Moon, planets and passes must aim in both axes. When a target is below ground, offer the next rise or a clearly dated preview. When blocked by a building, say so.
* For a pass across the zenith, interpolate unit directions along the shortest arc. Maintain a continuous camera basis and previous yaw near the pole. A fixed camera is the default. Stop optional tracking on any manual motion, after the event or on navigation.

### Migrate every dependent system together

Convert the sky shader, horizon sampler, atmosphere, ground UV lookup, star sprites, Moon limb, clouds, paths, labels, birds, meteor clicks, lights, glints, traffic, pets and wildlife to one camera snapshot. Search for `pxPerDeg`, `horizonY`, `usableSky`, `stripTopY`, `stripDrawH`, `yFrac`, `viewAz`, `0.78`, `panoScreenX`, `panoScreenY` and the old angle spans. A global search and replace is unsafe. A few values control art shading instead of geometry.

Project paths as short spherical segments. Clip them to the near plane and viewport, subdividing until projected curvature error is below about half a CSS pixel. Do not draw a connecting chord across the screen at the wrap. Generate an opaque skyline profile from the art plus separate alpha coverage for open trusses and branches. Use it consistently in visibility, picking and labels. A hidden star cannot still receive a hover through a solid roof.

Keep the old controller behind an isolated local comparison switch until the replacement is complete. The old strip can be a development calibration layer with its existing azimuth scale and an explicitly documented approximate elevation mapping. Never stretch that band to cover a sphere. Render a neutral lower apron during early tests. The final camera must pass the tests without relying on the original strip.

## 6. Art direction and production

### A painted field journal

Make the sky smooth and luminous. Give the ground confident ink structure and the grain of a dry brush on warm paper. Keep the horizon slightly quieter than the nearest fence, with fewer edges and less contrast as objects recede. Reserve the most precise marks for things people recognize, such as the B, courthouse columns, Theo’s eyes, Scout’s white face, a wire crossing the light and bridge railings.

Use the current image for its warmth, recognizable subjects and palette. Rebuild the finish from original, editable pieces. No stretched generative fills, hallucinated shop text, traced third party map tiles or automated sharpening as the final master. If an asset is unavailable, construct the landmark from original vector planes and simplified brushwork. An honest unlettered storefront is better than unreadable pseudo lettering. Use owned references or cleared material. Keep a source and rights ledger. Historical records are research references and do not automatically grant reuse of their images.

### Make five reference frames before filling the whole circle

| Frame | Composition | Proof of craft |
| --- | --- | --- |
| West at last light | Courthouse slightly off center, shadowed street below, bright slice of horizon between two forms | One lit window has depth, recess and reflection. An oak branch crosses a real opening without a colored halo. |
| South at blue hour | Burch crown and sign against lavender, two pets framed by dark grass and lantern | Correct proportions, clean lettering, believable paws and contact shadows, and light that actually lands on the ground. |
| East before sunrise | Fence line and road pull the eye to a low warm band, with generous sky | Quiet color, stable fine wires, smooth gradient and no repeated field stamps. |
| Overhead on a clear night | Dark negative space, uneven star brightness, subtle Milky Way, one discoverable constellation | Stars stay round and fixed to the celestial sphere during yaw and pitch. No streaked pole or giant label. |
| At the bridge with low cloud | Long, measured bridge rhythm, moving reflection broken by wind, tiny headlights briefly hidden by the rail | Piers settle into water, the road meets land and the reflection follows the light source. |

Build comparison sheets showing the full composition, native resolution crops and thin silhouette tests over white, near black, saturated magenta, clear noon and dusk. Include lower end fallback and at least one 4K frame. Review art without atmosphere, haze, color grading or motion first. Restore effects only after the base stands on its own.

### Source layers and ownership

| Layer | Authoring approach | Runtime behavior |
| --- | --- | --- |
| Distant hills and fields | Continuous cylindrical or angular band with a painted extension below the horizon | Stable bearings. Haze depends on distance and weather. |
| Architecture | Original editable vectors or simple modeled planes with measured perspective, rooflines and facade atlas | Light and shadow per plane. Separate lit windows, rooftop sign, rim and contact darkening. |
| Near ground | Wide painted shapes with a few explicit low geometry elements, graded by distance | Natural bottom coverage as pitch changes. No drifting or camera linked fake parallax during pure rotation. |
| Machinery and traffic | Rigged pivots, road splines, editable foreground railing and grass masks | Blades rotate about a real axle. Pumpjack beam, rod and crank remain attached. Vehicles follow perspective, lane and occlusion data. |
| Animals | Small original pose sheets with silhouettes, ears, eyes, tails, contact shadows and anchors | Short authored actions and long holds. Retire ellipse based warping that pulls grass or fences with an animal. |
| Water and sky | Material mask and shorelines with separately computed light, clouds and ripples | Glints follow the Sun or Moon and stop at the shore. No baked bright noon reflection after dark. |
| Interface and lettering | HTML for controls and labels. Purpose drawn sign lettering in the scene. | Remain legible on high density screens. Accessibility text is independent of image resolution. |

For landmarks use a consistent horizon, eye height and verticals. Draw independently positioned buildings on tangent planes or project from simple geometry into an angular band offline. A straight front elevation pasted into a long cylindrical picture can bow when viewed through the new camera. Inspect each landmark at center and near both edges. Reserve an exaggerated scale for a clearly illustrated subject. The compass should still point toward its anchor.

### Texture pipeline

1. Create a versioned art directory under `assets/` for editable, authorized sources and a generated directory such as `public/images/sunroom/v2/` for runtime assets. Keep oversize working files out of the deploy. Follow the project’s existing asset policy. Save the art manifest and repeatable export commands. Never depend on a personal scratch folder.
2. Author the detail that needs it at roughly **64 source pixels per degree**, with selective 96 or 128 for signs, pet faces and important facades if the maximum zoom proves it necessary. Use vectors for thin structural elements. Lower frequency hills can start at 8 or 16. These values describe actual authored detail. Upsizing the old 20 pixel source does not qualify.
3. For a perspective camera, center demand in output pixels per degree is `backingWidth × π / (360 × tan(horizontalFov / 2))`. At 3840 wide and 90° that is 33.5. Increasing focal length by 1.85 raises it to about 62. Near the horizontal edge the local derivative grows by `sec²(angleFromCenter)` along a level horizon. Evaluate demand at several points per visible tile, especially with pitch. Choose levels from projected texel footprint and a memory ceiling.
4. Generate an always available small overview, then progressively sharper **16, 32 and 64 px/degree** regions. A full 64 level is 23,040 columns around the circle. Split into 24 sectors of 15° with 960 useful columns each at the top level. For a 60° vertical band that is 3840 useful rows, or four 960 pixel rows. Crop empty sky tiles. Below the band use the ground layer. Select only the intersecting rows and columns. Compare smaller 480 pixel tiles if phones show excessive decode peaks.
5. Treat 960 as a useful interior, with a starting gutter of 4 to 8 pixels on every side. Generate neighboring texels from the actual adjoining artwork, including 359° to 0°. Filter color in linear light with correct alpha weighting. Keep one declared convention for stored straight color and premultiplied compositing. Test transparent RGB and decode behavior. Avoid double multiplying alpha. Bake mip levels from the continuous master with gutters per level, or clamp sampling to the safe levels of the padded tile and switch to its parent. A one pixel extrusion is inadequate for a deep mip chain.
6. Keep the overview underneath until replacements are decoded, uploaded and ready. Pick visible tiles before directional neighbors, prioritize the subject, limit concurrency, cancel obsolete work, and fade a child over its parent only when aligned. Crossfade in a shader with a single resulting coverage. Drawing two semitransparent versions over each other can darken edges. Never show checkerboards. On failure, retain the parent and retry with bounded backoff.
7. Start with high quality WebP for opaque painted regions and lossless WebP or PNG for coverage critical pieces. Compare AVIF on representative scenes with edge quality, encode settings, decode time and bytes recorded. Treat masks as data. Test whether lossless alpha, separate channels or a compact dedicated mask gives the most faithful result. Put content hashes in filenames so versions cannot mix.
8. Evaluate KTX2 with Basis UASTC on the complex visible sectors only after measuring a WebP baseline. Include transcoder bytes, startup, supported GPU formats, alpha quality and fallback. A browser native tile pipeline is a sound release option. Existing CSP does not expressly allow WebAssembly compilation. Do not weaken site policy for a codec experiment. Test under deployed headers or defer.
9. Make a build check for missing sources, dimensions, version skew, duplicated IDs, accidentally empty tiles, anchor bounds, edge discontinuity against the master and unexpected alpha islands. Keep an allowlist for intended disconnected shapes. Export a complete still poster for each required fallback with the windmill, sign and pumpjack assembled.

**Memory reality.** A single uncompressed 23,040 × 3840 RGBA8 image would cost 337.5 MiB before mipmaps. A 960 × 960 interior plus eight pixels on each side costs about 3.63 MiB at level zero and roughly 4.85 MiB with a full mip chain. Even 24 such tiles can consume about 116 MiB before masks, buffers or decoded copies. The cache must know byte cost. When coverage exceeds the budget, keep a lower level under the edges, prioritize the center and selected landmark, and move to a coarser level without repeatedly evicting visible tiles.

## 7. Light, stars, weather and the rendering path

### Start with a single renderer for the world

The current frame clears a 2D scene, draws a WebGL sky underneath, draws celestial and atmospheric elements on the scene, renders relit ground in another WebGL canvas and uses `drawImage` to put it on the 2D surface. More animated features and labels follow. This is a plausible cost on a large display. Which transfers stay on the GPU depends on the browser. Measure before concluding that a specific copy stalls the CPU.

The target is **one WebGL2 world context**, a small DOM interface, and a temporary transparent overlay for legacy objects during migration. Reuse the current shaders where sound. Avoid rebuilding the Astro site in a framework. Keep all camera and timing contracts independent of the renderer.

| Order | Work | Refresh strategy |
| --- | --- | --- |
| 1 | Stable atmosphere, horizon color, Sun and Moon light, sky lookup | Update on meaningful change in Sun, atmosphere or exposure. Sample with the current ray on every presented frame. |
| 2 | Catalog stars, Milky Way, Sun and Moon disks, planets, pass geometry | Use precise positions and native resolution edges. Rotate cached directions from the current clock. |
| 3 | Cloud coverage and opacity | Lower resolution directional field with slow updates. Composite over the celestial layer so dense clouds actually obscure the Moon and stars. |
| 4 | Birds, terrain, buildings and distant shore | Depth or ordered masks, silhouette occlusion and consistent aerial perspective. |
| 5 | Water, lights, mechanical details, vehicles, pets and grass | Draw only visible objects, with correct masks, pivots and light response. |
| 6 | Local haze and restrained precipitation | No repetitive screen wide flash. Respect pause, motion preference and foreground depth. |
| 7 | Optional guides, selected targets, compass and controls | Reserve actual UI bounds. Distinguish an educational path through cloud from a physically visible body. Never blur text to reduce GPU cost. |

### Immediate shader correctness work

* In `sky-dome.ts`, audit all GLSL `smoothstep` calls with descending edges. Examples include star core `smoothstep(outerR, innerR, dist)`, anti solar and night weights, and subhorizon fade. GLSL ES leaves these undefined. Use `1.0 - smoothstep(low, high, x)` with strictly ordered edges. The TypeScript helper explicitly handles a reversed denominator and must be reviewed separately.
* Several Gaussian style expressions use `pow(signedValue, 2.0)`. GLSL leaves a negative base undefined. Use `x * x` for signed squares. Check the twilight band, galactic latitude, core and rift. Validate finite normalized vectors, edge conditions and positive denominators. These are portability hazards, not a proven explanation for every visible mark.
* The current panorama sampler requests `textureLod(..., 0.0)` and linear minification. Adding mipmaps without changing that call will have no effect. Use derivative aware sampling or an explicit computed level, with gradients derived before cyclic coordinate wrapping. Validate at a 0° seam and against oblique views.
* In `living-world.ts` the mist at 45°, 135°, 225° and 315° intentionally hides joins. Temporarily disable it for seam inspection. In the final view haze should follow distance, humidity and lighting, with no dependency on a tile edge.
* Ensure tone mapping and sRGB conversion happen once. Use a subtle stable dither only if gradients visibly band. Do not add uniform moving grain to an otherwise still sky.

### What to take from current rendering research

**Atmosphere.** Compare a corrected version of the existing palette shader with a small sky view lookup texture inspired by Hillaire’s scalable atmosphere work. A practical first experiment is a 256 × 128 directional field keyed by elevation and relative Sun angle with more samples near the horizon, updated only when light or weather warrants it. Separate the bright solar disk and tight halo so they never turn into blurry blocks. Interpolate smoothly across updates. Use a compatible packed or normalized fallback if floating point render targets are unavailable. Keep the lower cost version if a blind frame review cannot identify a consistent improvement.

**Reference sky.** The Prague Sky Model and the 2026 Charles University implementation study are useful references for twilight, ground haze and color continuity. Use a small set of offline reference renders to judge the palette if rights and tooling permit. A desktop engine result is no evidence of browser frame time. The full dataset and per pixel atmospheric integration do not belong in the initial homepage download.

**Clouds.** Keep two distinguishable scales, high thin brushlike cirrus and lower formations with broad shadow and soft silver edges. Compute on world directions, with periodic coordinates that survive north wrap and zenith. Start at half linear resolution and 6 to 12 updates per second for slow evolution. Interpolate stable world samples while presenting the scene. Rebuild after large changes. A cached screen image must never stick to the glass while panning. Test quarter scale only on the softest layer. Avoid full resolution volumetric ray marching as a default. If a premium experiment produces ghosting during time scrubs, discard its history immediately.

**Stars.** Use the current named Hipparcos entries for identification. Replace stretched procedural point cores with screen round instanced quads or analytic points, weighted by magnitude, color and extinction. If more stars are needed, build a compact, documented, licensed bright star subset offline. Deduplicate IDs and keep the faint artistic field separate from selectable real objects. Handle the epoch consistently with the celestial transformation. The Milky Way should be a faint directional structure. It disappears with heavy cloud, bright moonlight and twilight. Avoid a nebula wallpaper. Test Polaris at roughly 33° altitude to the north, allowing its offset from the true pole.

**Moon.** Retain illuminated fraction, earthshine and the existing effort to orient the lit limb. Project the tangent toward the Sun through the camera basis so the crescent remains oriented after pitching. Provide a clearly labeled optional magnified Moon study for surface detail. Keep the ordinary sky disk modest. A Moon click could reveal the next rise, phase and lit percentage without covering the sky in name tags.

**Ground and water.** Use the same sky state for facade orientation, ambient fill and the light reflected by water. Keep roof and tree silhouettes crisp as late light warms the faces that can see the Sun. In the rain, darken porous ground gradually and soften the far hills. Make water roughness respond to wind. Use a horizon reflection and a directional specular path disturbed by ripples. Stop it under bridge spans and land. Reflect part of the headlight or moonlight only when the geometry permits it.

### Technology choices and exit tests

| Candidate | Decision | Experiment that would justify more work |
| --- | --- | --- |
| WebGL2 with a shared projection | Preferred production path | Must work with the current site lifecycle, measured device limits and low power fallback. |
| Pannellum style multiresolution pyramid | Adopt the loading principle | Use a standalone viewer only for a separate photographic study. Replacing this whole world would strand the custom lighting, paths, animals and weather. |
| WebGPU | Optional later comparison | Build one isolated cloud or star benchmark against the same frames. Require a meaningful sustained cost or quality improvement on target hardware, including cold startup, before paying for two renderers. Feature detect and handle adapter failure. |
| OffscreenCanvas or a worker | Start with astronomy, catalog processing and decoding only when profiling supports it | Move rendering off the main thread only if CPU work demonstrably blocks interaction. Moving the same work cannot fix an overloaded GPU. |
| KTX2 and newer Basis formats | Optional texture residency experiment | Compare the current WebGL testbed and pinned encoder/transcoder pairing. Reject fringes, incompatible assets, CSP changes, long startup or a worse fallback. |
| Gaussian splats, a complete 3D town, streamed video | Defer | A fixed viewpoint gains little from a full capture and navigation pipeline. Revisit only if the project gains authorized imagery and a real walking camera requirement. |

## 8. A useful sky through an entire evening

### One instant for the entire simulation

Give each frame an immutable snapshot containing observer ID, UTC instant, `America/Chicago` display zone, mode, weather sample and age, camera pose, quality tier, motion policy and world seed. Use a separate monotonic animation time for wind, moving parts and fades. Do not run astronomy from elapsed frame count. Waking a sleeping laptop should immediately show the correct sky, with no hour of missed animations played in fast forward.

| State | Behavior |
| --- | --- |
| Live | Use the current instant for the Sun, Moon, stars, planets, local time and event list. Display the actual age and origin of weather information. |
| Preview | Hold the selected absolute instant. Show date, time and **Preview**. Match weather to available forecast slices. If unavailable, label the sky “Light study” and suppress current conditions over the preview. |
| Theme sample | The site’s forced paper, golden and night themes currently use synthetic solar positions. Keep the page preference, but use the real sky independently or label a deliberately chosen light study. Never mix a forced Sun with a supposedly live celestial chart. |
| Paused | Freeze motion and visible updates. Keep navigation and manual controls available. Resume Live at the actual current time, or resume a held Preview at its original instant. |

**Return to now** should change scene time without resetting the view or silently persisting a new site theme. The present reset calls `applySkyMode('live', true)`. Preserve the visitor’s original site preference and make a change to that preference a separate deliberate choice. On the standalone page keep scene choices local. On the homepage let an explicit time preview tint the desk, and restore the prior theme on exit. Avoid feedback loops in `tomfoolery:sky-change`.

### Fix four time inconsistencies

1. `SunroomWorkbench.astro` uses a 0.1 hour range step while `syncScrubberUi` rounds to a quarter hour. Use one value in integer elapsed minutes, with a 5 minute keyboard step and an exact time readout. Selected event timestamps may retain seconds. A custom drag can coalesce input at one preview update per frame.
2. `getBreckenridgeDayInfo` subtracts wall time to derive midnight, and `buildDailyCelestialPaths` assumes 145 ten minute points. Compute the actual local midnight and the next local midnight independently. Handle 23, 24 and 25 hour days. Label repeated times with CDT or CST. Test March 8 and November 1, 2026. Use elapsed instants for interpolation.
3. `TONIGHT_SCAN_HOURS` includes 5:30 AM on a date derived from today. At dinner that can mean the morning that has already passed. Search from the applicable evening through the following dawn, or from now through the remaining dawn if already after midnight. Sample the entire interval and refine useful maxima. Give each result an absolute timestamp.
4. A selected ISS pass stores a full peak date but calls a solar preview by hour. Compute all layers from the same selected timestamp. Expire completed passes and rebuild the rolling list at meaningful boundaries, catalog refresh, resume and local midnight. A preview must never overwrite the live catalog’s reference time.

### Make the data worth trusting

**Tonight** should answer one small question first. “What could I see next?” Show one or two high quality opportunities, their local time, direction, altitude, visibility caveat and a focus button. More detail opens on demand. A truthful empty state is useful. No “visible now” promise when a target is below the skyline or the cloud cover is heavy.

* **Sun and Moon.** Compare the existing compact formulae to stored [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) observer fixtures for the same UTC instant, point, elevation, coordinate frame and refraction setting. Account for lunar topocentric parallax. Choose a documented definition for sunrise and sunset. The existing path crossing is center altitude zero. A published apparent upper limb sunrise is a different event. Display **Behind the buildings** separately from astronomical set.
* **Planets.** Retain the five familiar planets. Validate on fixed dates near horizon and high transit. If errors are visible, evaluate [Astronomy Engine](https://github.com/cosinekitty/astronomy) as a lazy shared adapter or offline reference. Compare total bundle and error against the current implementation first. Do not add a remote ephemeris request per session.
* **Stars.** Keep guide labels off by default. In Explore show the selected star, a short description and only nearby guides. Make a tiny **North check** that aims near Polaris and explains that over Breckenridge the north celestial pole is about 33° up. Do not label every night “Bortle 3” as if measured. Use **Clear night**, **Moonlit** or **Night study** as conditions support.
* **Weather.** Keep the current 15 minute cadence, 30 minute cache policy and existing timeout as a baseline. Coalesce concurrent requests, pause periodic requests when hidden and back off on errors. Store model valid time separately from retrieval time. Filter stale data even when the tab stays open. Interpolate cloud layers and wind over 30 to 90 seconds. Wind direction is a source direction. Validate with a northerly wind moving visible weather toward the south, accounting for the opposite sign of texture sampling. Do not treat precipitation probability as observed rain.
* **Attribution.** Open-Meteo describes modeled current conditions. Place a linked [Weather by Open-Meteo](https://open-meteo.com/) beside any displayed weather, with the [license](https://open-meteo.com/en/licence) and a note that the illustration interprets the data. If the image alone is shown, make credits reachable through the reveal controls. Review provider terms for the actual deployment. Avoid describing a model as a camera or personal station.
* **ISS.** The existing client uses a simplified J2 model, four hour catalog cache and a bundled fallback epoch of November 30, 2026. The server caches the visual catalog for six hours and may return `stale: true`. The current client can replace the upstream fetch time with now and the server can supply now for missing epochs. Preserve original epoch, fetch time, stale status and source end to end. Reject missing epochs. Normalize zone free GP epochs as UTC. Never present a bundled example as a live pass.
* **Accuracy upgrade.** For ISS only, evaluate [satellite.js](https://github.com/shashwatak/satellite-js) SGP4 with current [CelesTrak GP/OMM data](https://celestrak.org/NORAD/documentation/gp-data-formats.php). Preserve all fields the propagator requires before the existing normalization drops them. Keep other consumers compatible. Confirm 25544 exists and unit test a missing ISS. Cache upstream results centrally, respect provider limits and avoid a burst of direct retries. The auxiliary pass hint is not independent ground truth.
* **Visibility language.** Being above the horizon is different from being overhead, sunlit or visible to the eye. The current `issOverhead` tests `isAboveHorizon`. Distinguish **Pass above horizon**, **Likely visible** and **Daylight pass**. Require an illuminated spacecraft, dark enough observer sky, useful elevation and reasonable freshness before recommending a sighting. Include cloud and obstruction caveats. Start by suppressing precise recommendations beyond 48 hours of element age, or sooner if validation warrants. That threshold is a product rule to test, not an accuracy guarantee. With no reliable elements, show **Pass predictions unavailable** while the rest of the window works.

### Existing Sun sanity checks

These are existing code outputs sampled at one minute intervals for the town observer. They are useful smoke tests for flipped axes and fixed horizon mistakes. They are not independent ephemeris validation or published rise times.

| Local date in 2026 | Rising across geometric 0° | Maximum altitude | Setting across geometric 0° |
| --- | ---: | ---: | ---: |
| March 20 | 90.4° | 57.1° | 270.1° |
| June 21 | 61.8° | 80.7° | 298.3° |
| December 21 | 118.3° | 33.8° | 241.9° |

The existing solar calculation already follows a plausible seasonal pattern. Keep true north, clockwise azimuth and the Sun’s motion. Correct the illustrated landscape and projection independently. A global rotation to fix the lake would break the sky. Also correct the sky glow naming in both the GLSL and CPU paths of `sky-dome.ts`. The source calls 270° WNW. It is due west. WNW is 292.5°. Derive the glow direction from the illustrated town layer for each observer.

## 9. A second screen people actually leave on

### Setup and exit

* Offer **Settle in** with one clear next action. Start with the current pose, lighting and time mode. A preview remains visibly identified until returned to live. Default to a locked camera and silence. Give the visitor a choice of **Just the view**, **Clock** or **Clock and next event**.
* Hide inactive controls after roughly four seconds, except when focused, hovered, a drawer is open, an error needs a decision or a user has pinned controls. First tap reveals controls without also activating a hidden action. Keep an accessible reveal button. Do not auto hide a focused element. A small help sheet should list shortcuts.
* Store only a versioned set of harmless local preferences such as mode, saved angle, detail level and clock. Allow reset and handle denied storage. Do not persist a frozen preview, fullscreen state, permission request, audio playback or wake lock. Do not ask for location.
* Support normal browser fullscreen on explicit action, and a viewport filling CSS view when unsupported. Preserve focus, scrolling and the existing dialog’s inert background behavior. Release only fullscreen owned by this instance. Restore the launcher on exit. Avoid forcing document fullscreen from a scheduled action.
* **Keep screen awake** is a separate opt in and should be capability detected. Release on exit, hidden page or teardown. Reflect system releases honestly. Reacquire on a visible page only while the user’s active session still requests it. A denied request must not interrupt viewing. No silent video workaround.
* Optional later experiment with Document Picture in Picture for a compact always on top view where supported. Do not make it the main path. Moving the existing canvas between documents complicates focus, DPR and lifecycle. A normal standalone tab is the reliable first implementation.

### Sound that earns its place

The site already has an opt in Web Audio engine in `foley.ts`. A click preference is not permission for a continuous soundtrack. Keep a separate **Window sounds** switch off on entry. Use one shared audio context with separate gain buses. Offer low volume wind moving through grass, a distant loose gate sound on a gust, insects after dark, soft rain and very occasional bridge tires in the lakeside scene. Crossfade slowly with weather and time. Use original synthesis or owned recordings with provenance. No loops that restart every few seconds. No voices, autoplay, unexpected thunder or surprise chimes.

Ramp gain down on pause, hiding and exit. Dispose only the nodes owned by the window. If two tabs are open, avoid overlapping sound, using a simple same origin coordination signal where available. A room can be visible on a second monitor while its window lacks keyboard focus. Do not pause a visible scene just because another app has focus.

### Practical extras in priority order

1. **Next light.** Time to sunset or sunrise, then time to the end of twilight. Tap to aim toward the event. Offer a dated preview and a single route back to now.
2. **Tonight.** A compact list for Moon, one interesting planet and the next credible ISS opportunity. Include a no data state. No countdown occupying the center of the picture.
3. **Remember this chair.** Save one local view, including observer, heading, pitch, field of view and overlay preference. Reopen in live time. Provide **Forget view**.
4. **Postcard.** Export the chosen frame locally with an optional discreet place, date, direction and time caption. Render a fresh frame into an export target, composite authorized layers and use a bounded `toBlob` workflow. Avoid permanent drawing buffer preservation. Handle cross origin restrictions, memory limits and required credits. No automatic upload or posting.
5. **Watch the last light.** An optional short time lapse between a selected start and end. Freeze the camera. Clearly mark preview time and suppress live claims. Stop at the chosen point. Leave automatic camera tours for a later opt in experiment.

## 10. Little things worth finding

Preserve what already works. Visitors can already pet Scout and Theo, launch a meteor at night, watch an armadillo or opossum, see birds and traffic, and spot little moving machines and lights. Improve their timing, reactions, anatomy and placement. A new list of badges would make the feature feel busier.

### First set to ship

| Moment | Trigger and action | Quiet ending and accessible equivalent |
| --- | --- | --- |
| **The last warm patch** | As the evening shadow reaches the meadow, Scout takes two steps to the last small bright spot. Theo takes it just before she settles. | Scout sits beside him. One short sequence per evening. A **Meadow** entry offers a still illustrated caption. |
| **The B comes on** | At the first evening lighting threshold, the sign warms in two gentle stages. One corner takes a little longer. Selecting it reveals a brief sourced note about the old hotel. | It stays steadily lit. No repeated flickering. Same note in the landmark list. |
| **Moth duty** | When the lantern is lit and the weather is calm, a moth circles once. Theo tracks it with his head. Tap the lantern to let it settle. | The cat blinks and looks away. Reduced motion uses two static poses. |
| **The late pickup** | At the bridge, a single truck crosses at blue hour. Each pair of headlights disappears behind the rail in the correct order. A short reflection breaks into ripples. | Leave a long interval of empty road. A small field note lives in the bridge drawer. |
| **Make a wish** | A deliberate tap on empty dark sky, or a named button, sends one meteor across the selected direction. | No repeated shower, points or sound. Label as a playful effect. Offer a stationary streak and caption for reduced motion. |

### A reserve for later seasons

| Idea | Implementation detail |
| --- | --- |
| **Scout knows the road** | Her ears turn a beat before a distant pickup enters the visible road. Tie both to the same scheduled vehicle. |
| **Pip at the sill** | Select a tiny sprout near the foreground after dawn. A leaf uncurls and Pip offers one line about the morning light. |
| **First pour** | During morning light, a small puff of steam near the sill briefly curls like Tom’s latte rosetta. A deliberate selection opens the coffee room link. |
| **One small landing** | On a deliberate Moon inspection, a tiny original line drawn lander appears on the separate study card. Link to the site’s Moon Lander game. Keep fictional craft out of the live celestial layer. |
| **The crossing guard** | The armadillo pauses safely in the grass as traffic passes. The opossum appears on a different late night schedule. |
| **Field sketch** | Selecting a live oak reveals an original loose pencil study of that exact branch. Offer a link into the drawing room. |
| **Rain on the wire** | After showers, three beads gather under a fence wire. One falls only when the wind changes. Keep the detail local and silent. |
| **North star lesson** | When aimed near Polaris, the optional guide traces a short arc showing how the northern sky turns. The line fades when the guide closes. |
| **A light still on** | A single late window goes dark after a short read. Selecting it opens a curated public archive excerpt or link, never private material. |
| **Seasonal ground** | Spring flowers, straw colored summer grass and cooler winter shadows change gradually by calendar. Label authored seasonal changes as scenery. |

### Event rules

Use a seeded schedule based on the Texas date, observer ID and event ID. Author eligibility, trigger, duration, cooldown, incompatible events, focus region, foreground depth and reduced motion representation. Track already played events per session. Scrubbing back and forth should not repeatedly trigger an evening show.

Start with at most one noticeable autonomous event on screen, several minutes of quiet between meaningful moments and only a few rare encounters per hour. Small continuous wind and natural light can persist. Current automatic meteors can recur roughly every 18 to 26 seconds in a dark sky. Make spontaneous ones genuinely rare. Never call a decorative meteor an observed astronomical event. A visitor’s chosen action wins over an ambient event. Do not move their camera to show something they missed.

Keep a developer only event selector for deterministic tests. Provide a discreet **Field notes** list for keyboard and touch access. Reveal stories on request. Avoid achievement progress bars, daily streaks, pressure to return, timed popups and sound rewards. The window should be equally complete for someone who never clicks.

## 11. Performance, accessibility and failure behavior

### Fix repeated work before adding more effects

1. **Separate camera events from astronomy.** Today `emitStateIfChanged` can fire on tenths of a degree. `syncCompassUi` calls `renderPlanetChips`, which scans several times of night before checking its list key. A pan should require zero new tonight searches. Cache by observer, night, data version and appropriate time bucket. Update one heading text node only when its displayed value changes. Refresh chip titles when altitude or time changes even if the same planets remain visible.
2. **Delay nonessential work.** The controller computes fallback passes synchronously and repeats the search after catalog load. Let the poster and first sky paint first. Defer the pass solver, split heavy work or move it to a module worker with cancellation. Avoid `Date`, `Intl` formatter creation and full list reconstruction in the draw loop. Pool high frequency arrays only after profiling.
3. **Retain existing good behavior.** The controller already watches visibility, intersection, resize and reduced motion. Keep the observers and abortable cleanup. The current `keepAnimating` is true on every visible frame for ordinary motion. Replace it with a scheduler that knows why the next frame is needed. The page’s separate particle canvas in `atmosphere.ts` can still run at dusk and night. Suspend it during opaque theater and on the dedicated sky route. Restore it once on exit.
4. **One scheduler per instance.** A UI event invalidates the camera or HUD. Time updates invalidate astronomy, a weather change invalidates lighting, and tile completion invalidates the affected region. Use a monotonic deadline, a timer for long waits and one pending animation frame for presentation. Do not burn a 144 Hz loop just to count skipped frames. When stepping down to slow cadence, remove the current 80 ms animation delta cap as a source of slow motion. Use absolute phase for periodic motions or bounded fixed steps for simulations. Reset elapsed time on resume.
5. **Keep fine features sharp.** Scale the clouds and broad glow before cutting the main backing resolution. Remeasure on a move between displays with different DPR, OS scaling, browser zoom, orientation change and fullscreen. Use physical content box size where supported, otherwise CSS size times measured DPR with a pixel budget. Query GPU limits once. Track real allocated bytes. A 3840 × 2160 RGBA8 surface alone is 31.6 MiB. Two such surfaces plus another full size relight target imply about 95 MiB of raw color storage before other copies, the page canvas, textures, depth or browser overhead. This is illustrative arithmetic, not measured VRAM.
6. **Bound all resources.** Use one small fallback image and a byte limited least recently used tile cache. Account for CPU decoded pixels separately. Close discarded ImageBitmaps, delete textures and buffers, release temporary canvases, guard late promises by generation ID and dispose timers, workers, event handlers and observers. Never keep both full renderers hot for comparison.

### Initial budgets to validate

These are project targets, not published measurements. Record the device, browser, display scale, thermal state and power source with every run.

| Situation | Starting target | Degrade in this order |
| --- | --- | --- |
| Home, ordinary network | Poster ≤ 180 KiB, first useful interactive view ≤ 1.2 MiB of incremental sky transfer, including poster, sky JS, overview and initial art | Drop speculative tiles and secondary data first. No high zoom set at startup. |
| First usable scene | Show a stable still immediately through normal HTML. Interact within 2.5 s on the recorded desktop test profile and 4 s on the recorded midrange phone profile | Render controls and a simpler world before optional assets. Record cold and warm separately. |
| Active drag, resize, zoom | Aim at 60 fps on the desktop reference and 30 fps on the lower tier. P95 presented interval ≤ 20 ms or ≤ 38 ms respectively on a 60 Hz test display | Fewer cloud samples, glints, distant animals and extra overlays. Avoid a sharpness change mid gesture if possible. |
| Settled and visible | 12 to 24 presentations per second depending on activity. Calm scenes can use 6 to 12. Static mode redraws on meaningful change only | Cache the atmosphere and stop unused passes. Keep control response immediate. |
| Hidden or fully offscreen | Zero scene presentation frames after settling. No recurring sky fetches or scheduled ambient events | Resume with one fresh snapshot. A visible but unfocused window continues. |
| Fine texture residency | Start near 32 MiB on constrained devices, 80 MiB on standard desktop and 128 MiB for a capable 4K tier, separate from framebuffer and CPU budgets | Evict nonvisible detail, drop peripheral level, shrink cache, then reduce internal resolution. Record actual total peak. |
| Long session | No accumulating frames, audio nodes, worker count or retained assets across navigation. After warmup, equivalent scenes plateau within roughly 10% in tracked allocations. | Inspect retained owners and pool growth. Compare repeated cycles, not a single heap reading. |
| Home page health | Aim at LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1 at the 75th percentile when field data exists | Compare lab traces before and after on identical conditions. Never present a lab run as field data. |

**Adaptive policy.** Start in Auto. On 60 Hz hardware, sample rolling frame cost for roughly two seconds of actual work. Exclude intentional sleeping time from render cost. If consistently over budget, lower one quality lever at a time. Require at least ten seconds of headroom before raising one. Respect explicit **Low power**, **Auto** and **High detail** choices, with safety caps on every tier. Do not oscillate between levels or fetch a new tile set for each frame of zoom. Hardware clues and data saver preferences are optional hints. A successful WebGL context alone proves little about sustained speed.

**Evidence.** Measure request count, transferred bytes, first interactive frame, P50 and P95 frame interval, CPU update versus paint time, dropped frames, texture upload time and count, cache hits and evictions, in flight requests and memory high water mark. Use browser performance tools and feature detected disjoint timer queries where available. Read GPU results asynchronously, discard disjoint samples. Compare a 20 minute idle session before and after at identical size, weather, display brightness and power setup. Target at least a 40% reduction in settled renderer CPU or GPU busy time relative to the current version at matched quality. If a counter is unavailable, document the limitation. Lower frame rate alone is not proof of energy savings.

### Accessibility and recovery

* Expose a named region with a concise updated text summary and real buttons. Keep sky art out of the accessibility tree when a separate equivalent is supplied. The current focusable canvas advertises only horizontal drag. Update instructions and preserve a discoverable keyboard target. Avoid an application role for the entire page.
* Provide single click alternatives to all essential drags, including vertical aiming, zoom and time changes. Buttons should retain button semantics inside actual list items. The current planet and pass chips set the button role to `listitem`. Use a list with buttons inside. Keep focus stable when data refreshes.
* Build toward 44 × 44 CSS pixel touch targets and 4.5:1 contrast for ordinary text. Test at 200% zoom, high contrast, narrow viewport, large type and with VoiceOver and a second screen reader. Use visible focus. Reserve the actual rectangles of badges, drawers, safe areas and captions. Use no more than one selected foreground label on a narrow phone.
* Provide a persistent way to pause moving and updating content. With reduced motion, use still art, immediate navigation, no inertia, flash, gliding UI, spontaneous meteors or auto camera. Manual changes still work. Replace repeating lightning pulses with soft cloud brightening by default and include a no flashes option. No persistent flicker.
* Retain modal focus containment, return focus, background inertness and regular Escape behavior. Never announce every star hover, angle tick or countdown second. Announce deliberate selections and errors once through a polite status. The time control needs a localized `aria-valuetext` with date and preview status.
* Without JS, render a complete poster, description and working site links. Do not leave “Scanning sky” or an inert row of controls. Without WebGL2, provide Canvas 2D with the same CPU projection for guides, a simplified sky and low resolution preprojected horizon or bounded illustrated presets. Keep time, focus and direction controls truthful about supported actions.
* On context loss, pause rendering, show the most recent available poster, and rebuild GPU resources on restoration from known assets and the current pose. Fall back after repeated losses. Exercise a deliberately missing tile, corrupt image, denied storage, blocked third party network, timeout, 429, suspended audio, unavailable fullscreen and failed wake lock. No infinite retries and no error loop.

## 12. Implementation sequence for the next agent

These are work packages, not a schedule or a request to publish. Complete the evidence for each package before broadening it. Keep a feature switch local to development and ensure disabled code is excluded from the public critical path.

| Step | Deliverable | Gate before moving on |
| --- | --- | --- |
| 0. Capture baseline | Current screenshots and short pan recordings, asset inventory, profiler traces, theme and event inventory, source rights log, cleanly scoped working changes | Record commit, browser, devices, sizes and fixed instants. Confirm ability to return to the original scene. |
| 1. Establish coordinates | Shared observer and feature manifest, verified map notes, pure camera functions, clock and deterministic scene fixtures | Bearing, time, pole, clipping and inverse tests pass. One debug reticle agrees with the CPU and GPU. |
| 2. Prove the west view | A finished section of courthouse, tree, westward road and distant water. Day, dusk and night. True pitch to overhead. One window light. Settle in. | Compare native crops and P95 against the baseline. No seam, halo, streak, clipped primary subject or dead vertical drag. Review this evidence before multiplying the art work. |
| 3. Build the complete horizon | Continuous finished 360°, verified or labeled Burch placement, sunrise road, ranch, meadow, pets, tower, lantern, vehicles, weather masks, atlas and fallback | Entire sweep, every join and all anchored parts pass on multiple devices. All existing interactions have equivalents. |
| 4. Make it useful | Reusable Explore and standalone sky host, Today and Tonight data, time fixes, true two axis focus, quiet controls, data age, optional wake lock | Works for a person with a keyboard, a phone and a second monitor. No wrong day or stale prediction. |
| 5. Add life | First five discoveries, layered weather, selected bridge treatment and optional sound | Twenty minutes of ordinary time feel calming, with no repeated spectacle. Visitors can pause everything. |
| 6. Harden and hand back | Complete matrix, asset validation, memory and power tests, fallback, docs, comparison reel and rollback instructions | No failed release gate buried in a summary. Site owner receives a local review package. Publication is a separate decision. |

### Suggested file boundaries

Retain `src/scripts/sunroom/sky-window-360.ts` as the public facade during migration. Keep `workbench.ts` focused on the desk and surrounding page. Introduce only modules that own distinct state or replace duplicated logic.

| Proposed location | Responsibility |
| --- | --- |
| `src/scripts/sky/observer.ts` and `src/scripts/sky/scene-clock.ts` | Observer, timezone, UTC instant, solar events, live/preview transitions and provenance |
| `src/scripts/sunroom/sky/camera.ts` | Snapshot, basis, ray, world projection, angular wrap, fit, clipping and inverse tests |
| `src/scripts/sunroom/sky/landmarks.ts` and versioned art manifest | Bearings, view presets, visibility masks, anchor bounds, source notes |
| `src/scripts/sunroom/sky/input.ts` | Pointer and keyboard routing, gestures, focus and inertia |
| `src/scripts/sunroom/sky/renderer.ts`, `tiles.ts` and `scheduler.ts` | Resource lifetime, render order, tile visibility, quality and presentation |
| `src/scripts/sunroom/sky/events.ts` | Seeded encounters and optional audio cues with a debug clock |
| `src/components/SkyWindow.astro` and `src/pages/sky.astro` | Shared semantic UI, poster, embedded host and standalone route. Keep one root per instance. |
| `scripts/build-sky-assets.mjs` and `scripts/check-sky-assets.mjs` | Deterministic local exports and cheap validation. Heavy encodes should not occur on every Netlify build. |

Follow the current [Astro component](https://docs.astro.build/en/basics/astro-components/), [routing](https://docs.astro.build/en/guides/routing/), [styling](https://docs.astro.build/en/guides/styling/) and [view transition](https://docs.astro.build/en/guides/view-transitions/) guidance. Respect `astro:page-load` and `astro:before-swap`. Repeated navigation must never produce duplicate listeners, lost focus, orphaned timers or extra rendering contexts. Preserve `#sky-window` on home. Keep the standalone route light enough to run alone.

### Scope and rollback

Read the repository’s current `AGENTS.md` and `DESIGN.md`. Older design plans are context only. The repository already contained unrelated untracked work during review. Preserve it. Do not clean the tree, stage unrelated files, run an old image cleanup script, open ignored handoff files or access private data. The family section is outside this project. Avoid changes to its routing, security, content and assets.

Use separate local changes for camera contracts, art and renderer, UI and data. Keep the last known good asset manifest available through review. A rollback should select a complete renderer and its matching assets as a unit. Never combine a new manifest with old positions or expose a development comparison panel in production. No deployment, push, paid asset purchase, external upload or third party analytics addition is part of this handoff.

## 13. Verification and definition of done

### Repeatable fixtures

Pin time, observer, viewport, DPR, camera, weather, orbital sample, motion seed and asset version. The following UTC times are useful starting points. Determine events from the fixture rather than assuming a specific sky. Tests must not need a live weather service.

| Fixture | Expected result |
| --- | --- |
| `2026-03-20T12:45:00Z`, east | Geometric sunrise close to east. Moving right from north reaches east. |
| `2026-06-21T18:38:00Z`, south then up | Sun about 81° high. Find Sun reaches it, centered and round. No sky folding at the pole. |
| `2026-12-21T23:20:00Z`, southwest | Low winter light. West side silhouettes remain readable. Ground light and motion agree with the sky. |
| `2026-12-19T10:18:00Z`, clear night, face east then overhead | Recreate the early morning preview that exposed streaks. Round points and a quiet view. |
| `2026-03-08T07:59:00Z` through `08:01Z` and `2026-11-01T06:59:00Z` through `07:01Z` | Texas clock skips the missing hour or repeats the correct hour. Time remains monotonic in UTC. |
| Local 11:58 PM through 12:05 AM, then sleep and resume | Date, events, forecast and Tonight roll forward. No duplicate animal sequence or previous evening pass. |
| Recorded storm, stale conditions, no data, calm sky, broken tile | Distinct correct status, good fallback, no panic flash, no alert pretending to be a real warning. |

### Automated checks

- [ ] Cardinal rays, yaw 359.9° to 0.1°, ±180° travel, pitch limits, zenith and all FOV extremes. Sample thousands of seeded visible rays. Screen to ray to screen error below 0.5 CSS pixel. Compare vectors at the pole instead of undefined azimuth.
- [ ] CPU and GPU debug points agree within one backing pixel at center, corners and near the horizon. No NaN, inverted Y, doubled DPR, behind camera selection or path wrap line. Sky and ground share orientation at every zoom.
- [ ] Published test coordinates reproduce the table within 0.2° using the same spherical calculation. Verify by map as well as formula. Keep ramp and photo precision warnings. Burch precision remains provisional until independently surveyed or corroborated.
- [ ] Test Sun, Moon and planet samples against independent stored values. Suggested initial angular error goals above 10° elevation are 0.5° for the Sun and 1° for the Moon and planets. Compare directions by angular separation, use matching conventions and document exceptions near the horizon. Refine the model or qualify output if a target fails.
- [ ] Recompute the same ISS element set with a trusted SGP4 reference. Include horizon, eclipse, missing epoch, old data, daylight and a pass after midnight. Test that no unreliable data can produce a confident live sighting.
- [ ] A yaw only change never rescans tonight, refetches weather or restarts a pass search. A preview never mutates stored site theme. Verify idempotent teardown, late result cancellation, context loss, retry limits, tile eviction, offline startup from a loaded page and stale weather.
- [ ] Test pointer hit regions and native button alternatives for Scout, Theo, sign, Moon, stars and wildlife. A straight drag, a click, a canceled drag, a long hold, and a drag that returns to its start must resolve correctly.
- [ ] Retain the old camera tests while the old code exists. Replace strip specific invariants with coverage, stable framing and ray tests for the new renderer. Preserve regressions for subject visibility, bottom fill, zoom and safe boxes. Never loosen a failing assertion just to get a green build.

### Visual and sustained use checks

| Coverage | Required review |
| --- | --- |
| View sizes | Inline 550 × 344, theater 1206 × 577 at DPR 2, viewport 390 × 844, small phone 360 × 640, landscape phone, tablet, 1080p, 1440p, 4K and ultrawide. Test DPR 1, fractional and 2. Include moving between monitors. |
| Browsers | Current Safari on macOS and a real iPhone, Chrome or Edge on a mainstream integrated GPU, Firefox desktop and Android Chrome. Record physical versus emulated. List untested devices explicitly. |
| Revolutions | Sweep every 15° at base and max zoom. Inspect ±1° around every join, especially north and the previous 45° interval transitions. Tilt from ground to straight up, rotate fully and return. No repeated tower, ghost star, crease or exposed bottom. |
| Artwork | At 100% and 200% crop review, inspect sign, poles, clouds, tree holes, window grid, bridge joints, vehicle rails, animal outlines, foot contact and the road wrap. No detached debris, neon edge, repeated stamp band or disappearing rotor. |
| State | Dawn, noon, golden light, blue hour, dark sky, cloud, rain and reduced motion. Test the full day scrub at least twice. Verify no weather claiming to be current over another time. |
| UI | 200% browser zoom, keyboard only, screen reader, touch scroll, focus return, fullscreen denial and Escape. No hidden focused control, collapsed heading, obscured sign or accidental action during reveal. |
| Endurance | Record a cold visit, 10 complete rotations, 10 route transitions, 10 expand and close cycles, 20 minutes of comparable idle operation, then a two hour soak. Include hidden and visible unfocused states, resume after sleep, a disconnected network and one lost WebGL context. |

**Human review.** Compare matching before and after crops without labels. Ask whether the scene reads as Breckenridge, where the viewer expects west to be, whether looking up is discoverable, which edge first looks synthetic, and whether anything repeatedly asks for attention. Leave the scene running while doing something unrelated. If the same bird, glint, truck or flash repeatedly pulls the eye, lower its frequency before adding another detail.

### Repository checks for the future implementation

Use the project’s installed Astro binary in background mode. The commands below are for the implementing agent. The audit checked the repository and server status only. It did not start a dev server or run the verification suite.

```sh
git status --short
./node_modules/.bin/astro dev status
./node_modules/.bin/astro dev --background
./node_modules/.bin/astro dev logs
npm run verify
git diff --check
git status --short
```

Reuse an already running development server. Stop only the instance you started, with `./node_modules/.bin/astro dev stop`. Use the Node version in `package.json`. Today `npm run verify` runs contrast and content checks, typecheck, Vitest and build. Add and run the proposed sky asset checker when it exists. Existing build checks cannot replace browser or art review. A static preview alone does not prove the Netlify satellite function works. Use its tests and a local fixture or approved function environment.

**Return package.** Include full screens and native detail crops, a short recording that passes through north and overhead, a before and after performance table, an accessibility and failure matrix, source provenance, remaining uncertainties, local run instructions and rollback. Mark each item **passed**, **failed** or **untested**. Stop for owner review before any production release. If publication is separately authorized later, batch verified work into one Netlify push and inspect the resulting deployment without triggering another build.

## 14. Technical reading list and how it affects this design

Local observations and calculations are documented in sections 2 through 5. The map and point sources are linked beside their coordinates in section 4. The following references support the technical decisions. They do not establish the performance of this website.

| Topic | Primary material or relevant example | What to take from it |
| --- | --- | --- |
| Efficient atmosphere | Sébastien Hillaire, [A Scalable and Production Ready Sky and Atmosphere Rendering Technique](https://doi.org/10.1111/cgf.14050), [reference implementation](https://github.com/sebh/UnrealEngineSkyAtmosphere), Éric Bruneton’s [precomputed scattering](https://ebruneton.github.io/precomputed_atmospheric_scattering/) | Separate expensive light transport from sampling the viewing direction. Study the approximations before adopting any engine specific machinery. |
| Recent sky research | [Prague Sky Model](https://github.com/PetrVevoda/pragueskymodel), [2026 Charles University study of precomputed sky textures](https://dspace.cuni.cz/handle/20.500.11956/213493?show=full) | Interpolating selected atmospheric states is a practical experiment for a fixed observer. The study uses Godot. Validate independently in WebGL. |
| Panorama resolution | [Pannellum overview](https://pannellum.org/documentation/overview/) and [configuration reference](https://pannellum.org/documentation/reference/) | Multiresolution panorama delivery, view bounds and progressive detail. |
| Graphics correctness | Khronos [GLSL ES 3.00 specification](https://registry.khronos.org/OpenGL/specs/es/3.0/GLSL_ES_Specification_3.00.pdf), sections 8.2 and 8.3, [MDN WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) | Check signed powers, ordered smoothstep, device limits, allocation budgets, mipmaps and avoiding stalls. |
| Texture experiments | [Khronos KTX tools](https://github.com/KhronosGroup/KTX-Software), [Basis Universal](https://github.com/BinomialLLC/basis_universal), [March 2026 release notes](https://github.com/BinomialLLC/basis_universal/wiki/Release-Notes/5021a651d09064d74752d0fa78246a4a2a869097) | Compare UASTC with ordinary image tiles. The recent WebGL testbed and codec compatibility changes make pinned tooling important. |
| Web graphics alternatives | [MDN WebGPU](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API), [Chrome platform overview](https://developer.chrome.com/docs/web-platform/webgpu/overview/), [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) | Capability detection and a measured alternate path. Do not force users onto a new graphics API. |
| Assets and recovery | [createImageBitmap](https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap), [ImageBitmap.close](https://developer.mozilla.org/en-US/docs/Web/API/ImageBitmap/close), [WebGL restoration](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextrestored_event) | Explicit decode conventions, release resources, rebuild lost GPU state. |
| Celestial data | [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/), [ESA Hipparcos lookup](https://hipparcos-tools.cosmos.esa.int/HIPcatalogueSearch.html), [Astronomy Engine](https://github.com/cosinekitty/astronomy), [CelesTrak GP](https://celestrak.org/NORAD/documentation/gp-data-formats.php), [satellite.js](https://github.com/shashwatak/satellite-js) | Test against independent positions, preserve catalog IDs and epochs, distinguish observation from prediction. |
| Weather | [Forecast data definitions](https://open-meteo.com/en/docs), [terms](https://open-meteo.com/en/terms), [credit and attribution](https://open-meteo.com/en/licence) | Use valid times and appropriate credit near displayed data. |
| Long viewing | [Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API), [Screen Wake Lock](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API), [Fullscreen](https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API), [Document Picture in Picture](https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API) | Visible is different from focused. Fullscreen and wake lock are optional enhancements with explicit exit behavior. |
| Interaction | [Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events), [touch action](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action), [Web Audio best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices) | Protect page gestures, test cancellation, keep ambient sound user initiated. |
| Access | W3C [pause, stop, hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html), [drag alternatives](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [flash threshold](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html), [contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) | Design for a long running view inside an ordinary website, with keyboard and simple pointer controls. |
| Measurement | [Core Web Vitals](https://web.dev/articles/vitals), [long animation frames](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongAnimationFrameTiming), [GPU timers](https://developer.mozilla.org/en-US/docs/Web/API/EXT_disjoint_timer_query) | Separate field and lab findings. Feature detect instrumentation and measure steady state as well as first paint. |

## 15. Copy this assignment to the implementation agent

> Work locally in TomSite. Read the current project instructions, DESIGN.md and this entire plan. Recheck the working tree, source and existing live behavior for drift since the audit. Preserve unrelated work. No production publishing or pushing.
>
> Make the Breckenridge Sky Window the most memorable part of the site and a place somebody can leave open for hours. Preserve the personal illustrated style. Begin with the baseline, map manifest and unified two axis camera. Prove the west and northwest view from the courthouse toward Hubbard Creek at noon, dusk, night and straight overhead. Show actual crops at 4K and the narrow phone preset. Include a completely uncluttered viewing option and measure idle cost. Fix the artwork itself wherever it fails.
>
> Carry the accepted quality through the entire circle, each fallback, the time and data logic, the standalone view and the small local discoveries. Keep the true compass separate from illustrative scale. Preserve existing good interactions. Use the phase gates and tests above. If a point cannot be verified, label it as illustrative. If a device cannot be tested, record that explicitly. Do not manufacture a performance result or an astronomical sighting.
>
> Return a local review package with the specific evidence in section 13. Preserve an easy rollback. The best demonstration is an uninterrupted quiet sunset, one smooth move from street level to straight overhead, and one small thing someone would smile to discover on their own.
