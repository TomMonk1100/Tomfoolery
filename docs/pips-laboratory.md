# Adding to Pip's laboratory

Visitors walk into a barn, look around the room, and find each piece running
inside a brass machine. All of that is built from three files per piece.

## The three files

Nothing else needs editing. The room, shelves, star map, project page, search and
homepage all pick the piece up. Write every word a visitor sees with American
spelling ("color", "neighbor"), including words painted on a canvas.

| File | What it is |
| --- | --- |
| `src/content/projects/<slug>.md` | Title, date, kind, summary, notes |
| `public/projects/<slug>.html` | The piece itself, one self-contained page |
| `public/images/projects/<slug>.png` | The preview, 1440 × 686 |

## The guide

Optional, but it is the first thing a visitor reads, so please write one. Any
field can be left out, and without a guide the `summary` is shown.

```yaml
guide:
  question: "How does a bee give directions?"
  idea: "She dances. The tilt tells the others which way to fly compared to the sun, and how long she waggles tells them how far."
  try:
    - "Drag the flowers around the hive."
    - "Press \"right outside the hive\" and she stops giving directions."
  notice: "The gold wedge is the same angle in both pictures."
```

- **question**: one plain question a curious ten-year-old could ask, about 70
  characters or fewer. It is the headline on the card, and stands in giant letters
  on the piece's own page. No jargon.
- **idea**: the answer in one or two sentences. If a term is needed, say what it
  means instead.
- **try**: two or three steps, pinned up next to the machine. Use the exact words on the buttons and sliders,
  and check that each step does what it says.
- **notice**: the one thing worth looking for.

The long version (method, sources, checks, caveats) goes in the body of the
Markdown file, which appears under the piece as Pip's notes. Link to other
pieces as `/projects/<slug>/`, not `/projects/<slug>.html`, so readers land on
the page with the guide.

## The piece

Start from a recent one, such as `public/projects/waggle.html` or
`public/projects/perc.html`.

- Load `_pips-shell.css` and `_pips-shell.js`. The shell supplies colors, type,
  buttons, sliders and the "Try this" line, and folds long notes away. The
  brass buttons and sliders come free from `_pips-shell.css`, so use a plain
  `button` and `input type="range"` and don't style them.
- Optional: the "Try this" line is a one-line `prompt` for the slug in the
  `CONFIG` list at the top of `_pips-shell.js`.
- The picture comes first. Add `data-stage` to the main canvas (or the element
  holding it) and the shell lifts it into the shared frame at the top. Add
  `class="is-square"` to a square canvas so it doesn't fill the whole screen.
- After it: controls, one line saying what just happened, then notes. Use
  `.card` for a panel and `.grid` for panels side by side.
- The project page grows the frame to the height of the piece. Don't build on
  `100vh` unless it really is a fixed scene.
- Scrolled out of sight, a piece's `requestAnimationFrame` is held until it is
  back, unless it is playing sound (`src/scripts/lab/specimen.ts`). Clamp the time
  between frames, as `Lab.loop` does, so nothing jumps.
- It has to work at 356 px wide, the width inside the frame on a phone.
  The shell lifts any text to 14px and, on touch, any control to 44px. A piece
  without the shell has to do both itself.

### Make the picture the thing itself

Draw what the idea is about before drawing a chart of it: the bee, the water,
the cards. A chart can sit underneath. Label things in the picture, in words,
rather than in a legend. Give color one meaning and keep it.

A good example is `ising-beta.html`: a paper on measuring magnets opens on a
horseshoe magnet dropping paperclips as it heats, and the fitted curve that sets
the number of clips is charted underneath. It should be readable in five seconds,
on a phone too, from the moment it loads.

### The look

Every piece is meant to look like it was painted by the same hand: a dark indigo
backdrop, lantern light, and one color scale.

- Start with `Lab.ink` (plain) or `Lab.meadow` (night scene) as the backdrop.
- For anything that runs low to high or old to new, use `Lab.ramp`. It goes
  indigo, violet, rose, orange, gold, cream.
- The thing to watch glows, usually gold, with `Lab.glow`. Light blue is for
  water or for a second thing to compare against.

### Shared helpers

Load `/projects/_lab-kit.js` before the piece's own script.

| Helper | Does |
| --- | --- |
| `Lab.stage(canvas, ratio, draw)` | Sharp canvas that fills its card and redraws on resize |
| `Lab.loop(step)` | Animation loop that rests while the tab is hidden |
| `Lab.seg(container, onPick)` | A row of buttons where one is chosen |
| `Lab.reduced` | True if the visitor asked for less motion: draw a finished still |
| `Lab.wide` | The usual shape for a stage, taller on a phone |
| `Lab.ink`, `Lab.meadow` | The two backdrops |
| `Lab.ramp(t)` | The shared color scale, `t` from 0 to 1 |
| `Lab.glow`, `Lab.label`, `Lab.domino` | A soft light, words on the picture, a domino |
| `Lab.c`, `Lab.font` | The lab's colors and type |

`_flock-view.js` draws birds, and `_voices-view.js` draws and plays four-part
music. Both are only for pieces that need them.

## The preview

1440 × 686, picture only: no title, controls or paragraphs. It should read at
the size of a playing card. Describe what is in the picture in `imageAlt`.

## Shelving

`src/data/lab-moods.json` is optional: every piece already gets a mood from its
`kind`, so a new one works without a line there.


New pieces land in the Cabinet unless the front matter has a `wing:`. Benches,
and the older pieces assigned to them, are in `src/utils/laboratory.ts`. The
three starter pieces at the top of the browsing page are `START_HERE` in
`src/pages/projects/index.astro`.

## Before pushing

Run `npm run verify`, then open the piece at desktop and phone width and press
every button once.
