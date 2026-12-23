# Porchlight (`/porchlight`)

A small, silly house game: a big-headed little person, a cat who is mostly
memes, and a kitchen to fill up. Tap a button and somebody does it. It is meant to be stumbled on. The only way in is the
dim lamp at the bottom right of the footer (`.downtown__lamp`), and the page is
`noindex` and left out of the sitemap and site search on purpose.

- Everything is drawn in code (`src/scripts/porchlight/art`) onto canvases and
  shown with PixiJS. There are no image files except the link preview, which is
  a capture of the game.
- The game loads only on its own page. Keep Pixi out of every other bundle.
- `sim/` holds the rules and never touches the page or the clock: time and
  randomness are passed in. `room/` is the floor plan and walking routes.
- `cast.ts` is what people and the cat do: short scenes of beats, one for every
  button. A new action needs a scene, so that something always visibly happens.
  `overlay.ts` floats the words, hearts and coins on top.
- Every control sits on the room (`ui.ts`, `panels/`), and nothing needs
  scrolling at 1280 × 720 or 390 × 844. Check both after any change.
- The people, the cat and the memes are our own drawings (`art/villager.ts`,
  `art/kitty.ts`). Keep them that way: cozy, never a copy of someone’s game.
- `sim/wishes.ts` is the thread through it all. The first six wishes are the
  tutorial, and wishes turn up the memes in `sim/drawer.ts`.
- Saves live in the visitor's browser (IndexedDB, `save/`). One tab writes and
  the others watch. Bump `SCHEMA_VERSION` and add a migration before changing a
  saved shape. Importing a home sets the old one aside so it can be swapped back.
- Nothing draws while the page is hidden, and nothing bad happens to a home
  while its owner is away.

Tests: `npx vitest run src/scripts/porchlight`.
