---
version: 1
name: Tomfoolery — Hearthwood
description: The standing visual spec for tommuncie.com. A warm editorial personal hub — a living West Texas almanac on paper. Every future page, component, and project piece follows this file. Tokens live in src/styles/global.css (@theme); if this spec and the CSS ever disagree, fix one in the same change so they agree again.
status: standing spec (replaces the v1–v11 changelog that previously lived in this file; that history is preserved in git)
reference: structure follows the Stitch DESIGN.md format as used by VoltAgent/awesome-design-md; the Claude file (warm terracotta, clean editorial layout, cream canvas) is the closest reference and the structural template for this one.
colors:
  canvas:    "#FAF6EE"   # warm paper — the page itself
  surface:   "#FFFFFF"   # cards and panels
  surface-2: "#F4ECDD"   # raised / hover paper
  ink:       "#221A12"   # warm near-black, primary text
  muted:     "#6F604A"   # the only secondary text color — AA on every paper surface
  faint:     "#8A7B65"   # decoration and rules only — NEVER text (fails AA)
  line:      "#E7DCC8"   # ruled-paper borders and hairlines
  accent:    "#C2673A"   # terracotta — graphics, borders, focus rings
  accent-mid: "#B8862E"  # old gold — graphics
  accent-2:  "#5F7A45"   # moss — graphics
  signal:    "#7C9A2E"   # olive — live/active states ONLY
  accent-ink:  "#A64E28" # terracotta dark enough to be text
  gold-ink:    "#886018" # gold dark enough to be text
  moss-ink:    "#56703D" # moss dark enough to be text
  signal-ink:  "#556A20" # olive dark enough to be text
  mat-paper:   "#FAF5EC" # photo mats and frames
  gradient:    "linear-gradient(135deg, #A64E28 0%, #886018 50%, #56703D 100%)"  # fixed 135deg, never animated
typography:
  display:
    fontFamily: "Space Grotesk Variable"
    fontWeight: 560–600
    letterSpacing: "-0.05em to -0.065em at display sizes, -0.02em for headings"
    lineHeight: 0.91–1.0
  body:
    fontFamily: "Inter Variable"
    fontWeight: 400
    lineHeight: 1.65        # 1.75–1.8 in long-form prose
  mono:
    fontFamily: "JetBrains Mono Variable"   # kickers, labels, timestamps, nav, live data
    note: "uppercase kickers at 0.75rem / 0.11em tracking / weight 650; functional mono labels never below 12px"
  scale:                    # fluid clamps, as implemented
    hero:    "clamp(3rem, 6.8vw, 6.8rem)"
    page-h1: "clamp(3rem, 6vw, 6rem)"
    h2:      "clamp(2rem, 4vw, 3.6rem)"
    card:    "clamp(1.2rem, 1.9vw, 1.5rem)"
    lead:    "clamp(1.05rem, 1.7vw, 1.25rem)"
    body:    "1rem"
    label:   "0.75rem mono, uppercase"
spacing:
  base: 4px        # scale: 4, 8, 12, 16, 24, 32, 48, 64
  tile-padding: 24px
  section-rhythm: "clamp(3.5rem, 7–9vw, 7rem) between major sections"
layout:
  max-width: "72rem (80rem ≥1600px, 88rem ≥2048px, 112rem ≥3000px; root font steps to 18px then 21px at the two widest tiers)"
  gutter: "clamp(1rem, 2.4vw, 2rem)"
rounded:
  sm: 0px          # buttons, small controls — sharp
  md: 2px
  lg: 4px
  card: 10px       # tiles and large panels only
  pill: 999px      # tool buttons and small badges only
---

## Overview

Tomfoolery is a personal hub that reads like a living almanac laid out on a
warm studio table: paper, field notes, tended collections, and the West Texas
weather moving outside. Editorial bones first — clear hierarchy, generous
spacing, ruled hairlines, restrained motion — so the site feels considered,
never cluttered or effect-driven. One warm identity, "Hearthwood," carries
every section: home, now, coffee, pokémon, art, projects, archive, café,
about, the Outside almanac, and the Moon Lander game.

This file is the spec future builds follow. It describes what the site
already does, tightened into one language. It is not a redesign brief:
changing a token here means changing `src/styles/global.css` in the same
commit, and vice versa.

## Colors

The palette is permanent and warm: cream paper, white cards, walnut ink.
Terracotta, old gold, moss, and olive carry the golden-hour identity.

Rules that keep it coherent:

- **Graphics vs. text are different tokens.** The bright values (`accent`,
  `accent-mid`, `accent-2`, `signal`) are for borders, focus rings, charts,
  and graphic signals. Anything a person reads uses the matching `-ink`
  variant (`accent-ink`, `gold-ink`, `moss-ink`, `signal-ink`).
- **`muted` is the only secondary text color.** `faint` never sets text —
  it does not meet AA on the paper surfaces; it exists for decorative rules.
- **`signal` means live.** Olive appears only where something is actually
  live or active (the Outside live dot, live badges). Never as decoration.
- **One gradient per view.** The fixed 135° terracotta → gold → moss
  gradient is the site's single flourish: gradient text on the wordmark and
  hero words, the featured tile's fill, primary button fills, tile hover
  borders. If a view already has a gradient focal point, it does not get a
  second one.
- **Shadows are warm, never gray.** Elevation uses ink- or accent-tinted
  shadows at low opacity (see Elevation & Depth). No neutral black drop
  shadows, no cool tones anywhere — no blue-grays, no pure black.

### Sky themes (automatic, not a toggle)

The token set is re-skinned by time of day via `data-sky-theme` on the root:
the base theme above, `golden` at golden hour, and `night` after dark. The
night theme is a true dark variant of the same language — canvas `#11161F`,
surface `#18202D`, ink `#EFE7D8`, brightened accents (`#E2874C` terracotta,
`#E0B25A` gold, `#8FB26B` moss, `#A8C858` signal, with matching brighter
`-ink` values). Golden warms the paper (`#F5EBDC`) and deepens the accents.

- Components consume tokens only. Never hardcode a hex in a component — a
  hardcoded color is a color that breaks at night.
- There is **no manual theme toggle** and none gets added. The photographic
  almanac carries the day/night story; the chrome follows it automatically.
- Known deliberate exceptions, all on dark authored panels rather than paper:
  white text on the featured tile and ink panels, gold `#E7B568` highlights
  inside ink panels, the image viewer's dark shell (`#14181C`), and the Moon
  Lander's fixed in-canvas space palette. New exceptions need the same
  justification: an authored dark surface, not a themed component.

## Typography

Three self-hosted Latin variable fonts (Fontsource, `font-display: swap`).
The site makes **no Google Fonts request** — ever. Do not add one.

- **Space Grotesk** — display and headings. Weight 600 (560–580 on the
  largest display sizes), tight tracking that deepens with size, balanced
  wrapping. Headlines are short and wide: hero lines cap around 13ch, page
  titles around 12ch.
- **Inter** — body and prose. Line-height 1.65; long-form reading loosens to
  1.75–1.8 and caps near 42rem.
- **JetBrains Mono** — the site's labeling voice: kickers, badges, nav,
  timestamps, captions, live data, ledger labels. Uppercase, tracked out.
  Functional mono labels stay at or above 12px.

Hierarchy is carried by size, the mono/display contrast, and ruled section
heads — not by color changes or weight stacking.

## Layout & Spacing

- 4px base scale (4 / 8 / 12 / 16 / 24 / 32 / 48 / 64). No off-scale values.
- Content column: `--site-max-w` (72rem, widening on very large screens per
  the frontmatter) with fluid gutters. Sections breathe: major blocks are
  separated by the clamp rhythm in the frontmatter, tiles get 24px padding,
  note cards ~20px.
- Section heads follow one pattern: mono kicker, display H2, an optional
  muted standfirst, and a hairline rule under the whole head.
- Hairlines are 1px `line`; editorial rules use the slightly deepened
  color-mix of line and ink. Dotted leaders belong to index rows.

## Elevation & Depth

Depth comes from paper layering, not from heavy shadow:

- Resting cards sit flat on the canvas with a 1px `line` border.
- Hover lifts are small (−3 to −4px) with a warm, diffuse shadow, e.g. the
  tile's `0 8px 30px -12px rgba(accent, 0.35)`.
- Photographs sit on `mat-paper` mats with deep soft shadows
  (`0 28px 60px -35px rgba(34, 26, 18, 0.55)`) and a slight rotation
  (1–1.4°) that settles toward straight on hover.
- A fixed SVG paper-grain overlay at 2.5% opacity textures the whole site.
  It is the only full-page texture; do not add others.

## Shapes

A deliberate hybrid: **cards are soft, controls are sharp.**

- Tiles, panels, and large features: 10px radius.
- Buttons, inputs, small elements: 0–4px. Primary editorial buttons are
  fully sharp-cornered.
- Pills (999px) are reserved for the small tool buttons in the header and
  for tiny badges. Nothing else goes pill-shaped.

## Components

States are part of the component. A component without its hover, focus, and
current states defined is unfinished.

- **Tile (bento card):** white surface, 1px `line` border, 10px radius,
  24px padding. Hover: −3px lift, `surface-2` fill, gradient border glow
  fades in, warm shadow. Transition 250–300ms with a gentle spring ease
  (`cubic-bezier(0.34, 1.2, 0.64, 1)`).
- **Featured tile:** the one gradient-filled tile in a grid; white text,
  white-at-85% badges. Exactly one per view (see Colors).
- **Note cards (sleeves):** translucent white sleeve surface, dashed 3px
  accent left border, asymmetric radius (2px left, 10px right), mono meta
  row top and bottom. Hover: −4px lift to solid surface.
- **Buttons:** primary = ink fill, canvas text, mono 0.78rem, min-height
  2.9rem, sharp corners; hover lifts −2px and the fill becomes
  `accent-ink`. On dark panels use the light variant (paper fill, ink text;
  hover fills `accent`). Gradient fill is an acceptable primary variant
  where the view has no other gradient focal point.
- **Text links:** ink text with a 1px accent underline (offset, animated
  scaleX in nav). Prose links use `accent-ink` with a 1px underline.
- **Badges/tags:** mono, uppercase, 0.75rem, `muted`. Live/active badges use
  `signal-ink`. Nothing else gets the signal color.
- **Kickers:** mono, uppercase, 0.11em tracking, weight 650, `accent-ink`.
  Every section head and feature opens with one.
- **Nav (glass header):** sticky, paper-glass (blur 14px, saturate 140%)
  over a hairline bottom border. Desktop shows all destinations in mono;
  phones keep `now` and `play` direct and fold the rest into a native
  `index` disclosure. Current page: ink text plus the accent underline.
- **Index rows:** number in `accent-ink` mono, display title, dotted leader,
  italic muted note, accent arrow. Hover: +4px slide and a `surface-2` wash;
  the arrow nudges up-right.
- **Photo features & galleries:** images on `mat-paper` mats or thick mat
  borders; art-gallery pieces get a small tape strip and a ±0.4° alternating
  tilt; captions are mono, uppercase, muted, set under or over the image —
  never in Inter, never centered on the photo itself except on the dark
  photo-feature card, whose copy sits bottom-left over a bottom shade.
- **Dark panels:** ink-filled blocks (rediscovery band, archive feature,
  exhibit placard, game feature) invert the language: paper-colored text,
  gold `#E7B568` kickers, light-variant buttons. Under the night theme they
  become bordered surfaces instead of ink blocks.
- **Focus (all interactive elements):** 2px solid `accent` outline, 2–4px
  offset. Always visible, never removed, never replaced with a color change
  alone.
- **Skip link:** mono, ink block on canvas text, slides in on focus.

## Motion

Warm and alive, but disciplined. The governing principle: **composite,
never repaint.**

- Animate `transform` and `opacity` only. Never animate layout properties,
  gradient angles, or `border-radius` under blur — each has caused visible
  flicker here before and was removed for it.
- Scroll reveal: rise 28px with a slight settle from scale 0.97, 700ms
  `cubic-bezier(0.16, 1, 0.3, 1)`. No rotation, no skew, no blur.
- Hero type is kinetic: words stagger in at 45ms intervals. Blocks do not
  fade in as slabs.
- Page transitions (Astro View Transitions): clean cross-fade plus an 8px
  rise — 260ms out, 380ms in. No filter/distortion transitions.
- Ambient life is contained: three small ember motes in the hero, a slowly
  rotating sun mark (42s), a candlelight flicker on the wordmark's "Tom"
  on hover only, and a 2.4s pulse on genuinely live indicators. No
  full-page particle fields, no magnetic cursor effects, nothing that
  moves the reading surface.
- `prefers-reduced-motion` collapses everything to near-instant and stops
  ambient animation. Every new animation ships with that behavior intact.

## The Outside almanac

The home page's living field report for Breckenridge, Texas, and the site's
signature piece. Its rules are invariants, not style preferences:

- **Photographic, not synthetic.** The background is an authored raster
  atlas (weather family × solar moment). No CSS/SVG landscapes, procedural
  clouds, or projected celestial bodies in the plate.
- **Truthful data language.** The chart is data visualization and says so:
  "above horizon," dotted continuations below it, a labelled midnight.
  Sunset quality is a heuristic verdict (Promising / Mixed / Subtle /
  Obscured / unavailable) — never stated as a promised outcome.
- **Instrument-panel order:** masthead → current conditions → countdown →
  Night Watch ledger and chart key → celestial/temperature chart → lunar
  sentence → four-chapter ledger (Exposure, Air, Water, Sunset potential)
  → ISS sentence. Supporting type never below 12px.
- **Progressive enhancement:** solar moment, countdown, lunar phase, and
  the chart work with no network; weather refreshes on a 15-minute cadence
  and cached readings are labelled as recent, never passed off as live.
- **Location scope is honest.** The atlas is Breckenridge's. Texas imagery
  is never relabelled as another place; a new location needs its own atlas.

## Moon Lander (`/game`)

Styled to Hearthwood, not to neon-arcade convention: warm terrain, a
campfire-colored flame, moss/terracotta HUD accents, and the site's gradient
on the hull. The in-canvas palette is fixed (it does not follow sky themes)
— the one sanctioned exception, because the canvas is a night sky by
subject. The game's tile is excluded from site-wide hover motion so the
viewport never drifts mid-flight. Sound is synthesized live (Web Audio, no
audio files), with separate persisted SFX and music toggles.

## Imagery & voice

- **Photographs are Tom's own.** Site imagery is photos Tom took himself —
  his latte art, his cards in his hand. No stock, no screenshots, no
  duplicates, no digital card renders.
- Project pages open with an "explain it like I'm 5" section, then a
  section in Pip's own words on why the piece exists and why it interested
  Pip. That structure is part of the design language.
- Copy voice matches the tokens: plain, warm, specific. Labels say what the
  thing is; data is stated as measured, with its limits named.

## Responsive behavior

- Breakpoints in use: 1023px (hero/feature grids stack), 900px (header
  switches to the mobile index), 760/700px (editorial grids single-column),
  440px (galleries single-column, viewer goes full-screen).
- Mobile keeps the editorial hierarchy — display type scales by clamp, it
  does not shrink into a different design. The Outside section has its own
  authored mobile composition (cinematic scene → Night Watch → full-width
  chart → ledger on paper) rather than a squeezed desktop layout.
- Touch targets: nav links and buttons hold ~2.25–2.9rem minimum heights;
  the game shows touch controls on narrow or coarse-pointer viewports.

## Accessibility

- Contrast: body text is `ink` on paper; secondary text is `muted` and
  nothing lighter sets text. Colored text uses the `-ink` variants. The
  theme contrast check (`npm run check:contrast`) must pass on any token
  change.
- Focus rings per Components. Keyboard semantics are native (`details`,
  real links and buttons) — do not rebuild them as divs.
- Reduced motion per Motion. Live regions and the skip link follow the
  patterns already in `src/styles/a11y-fallbacks.css` and the layout.

## Do's and Don'ts

**Do**
- Build from the tokens in `global.css`; add a token before adding a value.
- Use `-ink` variants for any colored text; keep `signal` for live states.
- Give every interactive element its hover, focus, and current states.
- Keep one gradient focal point per view.
- Photograph, don't synthesize, when the subject is the real world.
- Update this file in the same change as any token or component change.

**Don't**
- No dark-mode toggle, no additional themes beyond the sky system.
- No Google Fonts or any external font request.
- No cool colors, gray shadows, or pure black.
- No animated gradient angles, no layout-property animation, no full-page
  particle fields, no magnetic/tilt hover gimmicks on reading surfaces.
- No `faint` text, no sub-12px functional mono, no centered body prose.
- No stock imagery, no screenshots as site photography.
- No hardcoded hex in components — tokens or the named dark-panel
  exceptions only.

## Known gaps & exceptions

- The family section was removed from the site on Dec 20, 2026 and archived
  outside the repo; its dedicated stylesheets (`family.css`,
  `shared-family.css`) and password gate went with it.
- A few dark authored surfaces (image viewer, game feature panel, card
  type-faces) use literal hex values; they are listed under Colors as
  sanctioned exceptions, not a pattern to extend.
- The Sunroom pieces (solar/workbench styles) are experimental project
  surfaces with their own stylesheets; they borrow tokens but are not
  templates for site pages.
