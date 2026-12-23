# Porchlight (`/porchlight`)

A small, slow kitchen game: make someone, keep house, bake, decorate, or leave
it open beside your work. It is meant to be stumbled on. The only way in is the
dim lamp at the bottom right of the footer (`.downtown__lamp`), and the page is
`noindex` and left out of the sitemap and site search on purpose.

- Everything is drawn in code (`src/scripts/porchlight/art`) onto canvases and
  shown with PixiJS. There are no image files except the link preview, which is
  a capture of the game.
- The game loads only on its own page. Keep Pixi out of every other bundle.
- `sim/` holds the rules and never touches the page or the clock: time and
  randomness are passed in. `room/` is the floor plan and walking routes.
- Saves live in the visitor's browser (IndexedDB, `save/`). One tab writes and
  the others watch. Bump `SCHEMA_VERSION` and add a migration before changing a
  saved shape. Importing a home sets the old one aside so it can be swapped back.
- Nothing draws while the page is hidden, and nothing bad happens to a home
  while its owner is away.
- In development only, `?routine=read_chair&routineAfter=1500` makes the
  resident do something straight away.

Tests: `npx vitest run src/scripts/porchlight`.
