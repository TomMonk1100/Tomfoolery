# The Sky Window

Four painted places in Breckenridge under one live WebGL2 sky, with real
astronomy and local weather, at the hour the visitor's clock reads. `src/components/SkyWindow.astro` is on
the homepage and on `/sky/`. The engine is `src/scripts/sunroom/sky/`; the
astronomy, clock and weather are `src/scripts/sky/`.

| Id | Place | Faces | Horizon | What it shows |
| --- | --- | --- | --- | --- |
| `ranch` | Ranch | 0°, north | 0.51 | Pasture, windmill, hay barn, Polaris |
| `homestead` | Homestead | 90°, east | 0.48 | Limestone house, porch lantern, Scout and Theo, sunrise |
| `town` | Downtown | 160° | 0.75 | Down brick Walker Street: the old Burch Hotel with its neon B on the right, then Bertie & Olif and Neri's |
| `bridge-study` | Hubbard Creek | 270°, west | 0.47 | The US 180 bridge. Due west, so summer and winter sunsets both fall in frame |

The paintings are original interpretations, not surveys. Every place has a level
horizon and small discoveries. Real places follow photographs: the
[old Burch Hotel](https://breckenridgetexan.com/2023/04/17/historic-first-national-bank-building-undergoing-repairs/),
[Neri's](https://breckenridgetexan.com/2024/04/04/bedc-bringing-new-restaurant-to-downtown-breckenridge-working-on-other-plans-for-community/)
and the [bridge](https://breckenridgetexan.com/2026/03/03/routine-maintenance-scheduled-on-u-s-180-bridge-at-hubbard-creek-reservoir/).
The Bertie & Olif front, the shops on the left and the homestead are imagined.

## Night and visitors

Night light is in the shader (`renderer-v2.ts`): starlight keeps the shapes, and
moonlight, the rim on edges and the glitter on the lake follow the real Moon's
height, phase and side. The rare visitors (owl, bats, heron, Theo's eyes, the
tower windows, rings on the water) are in `night-life.ts`. Bats come March to
November and fireflies April to September. A tap on the barn, windmill, Theo,
a tower window or the water answers. The canvas fallback only brightens the
painting.

## Keep these true

- Live means the visitor's own time. `skyNow()` in `visitor-clock.ts` gives the moment
  Breckenridge clocks read the same as theirs. Use it for anything the sky shows,
  and `Date.now()` for ages, timers and real events such as weather and ISS passes.
- The homepage drives the window: a `Director` in `src/scripts/home/day.ts` sets
  the view, the minute and where the painting sits while it swings to another place. Returning
  `null` hands the window back to its own controls.
- The shader (`renderer-v2.ts`), the canvas fallback (`engine-v2.ts`) and the
  moving details (`living-v2.ts`) must place the painting identically. Use
  `paintingFrame()` and `lookedUpFrom()` from `windows.ts` in all three.
- Astronomy is computed locally. Weather and `/api/satellites` are extras the
  window must work without, and live weather stays off while previewing another
  time.
- Never call `getContext('2d')` on the WebGL canvas. The fallback has its own.
- Reduced motion applies to dissolves, beacons and Look up as well as to CSS.
- In shaders, take texture gradients (`dFdx`, `dFdy`) outside any branch, and keep
  `pow()` bases above zero, or phones show black pixels.
- `.full-bleed` needs `overflow-x: clip` on `html` and `body`. `hidden` breaks the
  sticky header.
- Keep the "Weather by Open-Meteo" credit: their license requires it.

On the homepage the window is the first stage of a longer shot (`dive.ts`). Never
put a transform or a filter on anything around its frame: Expand is
`position: fixed` and would be trapped inside.

## Changing a painting

1. Edit the source in `assets/sunroom/windows/` (1672 × 941, transparent sky).
   Downtown's lights are a second source, `town-mask.png` (836 × 470), drawn in
   the same perspective.
2. Run `node scripts/build-sky-windows.mjs`, then `npm run check:sky-windows`.
   The build also imports `build-sky-assets.mjs` and `sky-art-utils.mjs`.
3. If shapes moved, update the coordinates in `living-v2.ts`, `burchSign` in the
   build script and the samples in the check script.
4. Run `assets/studio/build.sh places`, since the other pages use cut-outs of the
   same paintings.
5. Look at all four places at noon, twilight and night.

Don't move or resize `assets/sunroom/scout-theo.png`: the cut-outs use its pixel
coordinates.

The mask (`public/images/sunroom/windows/*-mask.png`) holds one thing per channel:

| Channel | Meaning |
| --- | --- |
| R | Lamplight: up to 60 is spill on walls, 65 to 215 is window glass, 221 and up is a bare bulb |
| G | Water |
| B | Which way a surface faces, 32 to 224, with 128 neutral. 0 is reserved for Downtown's neon B |
| A | How a surface takes rain: about 70 for tin, 150 to 215 for masonry, brick and dirt |
