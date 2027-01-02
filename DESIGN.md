# Tomfoolery: how the site looks, and why

If this file and the code disagree, fix one of them in the same change.

## The idea

**Every page is a real place in painted Breckenridge, Texas, at the wrong
scale.** Giant words stand behind the skyline like buildings. The O's in them
are round things from Tom's life: a latte, a record, a tire, the Moon. Texas
road signs tell you where you are and where you can go. Tom's own drawings and
photos are cut out with scissors and stood up in the paintings. Anything
personal and written down lies as paper on a wooden table.

Three kinds of surface, and nothing else:

| Surface | For | Where it lives |
| --- | --- | --- |
| **Paintings** | The top of a page, and what stands in it | `Place.astro`, `place.css` |
| **Signs** | Buttons, links, filters, labels, controls | `signs.css` |
| **Paper and wood** | Tom's writing, prints, notebooks, sticky notes | `desk.css`, `prose.css` |

Anything new is one of the three. A filter is a sign, a quote is a sticky note.
There are no cards, panels or pills.

- A post (`[collection]/[slug].astro`) lies on a wooden table: a sheet of
  notebook paper, its photos as prints beside it, and a mug or a sleeved card.
- Old tweets and search results are slips of paper (`.tweet` in `desk.css`).
- Tom's cards sit in clear sleeves. A card picture that is missing or late
  shows its face-down back (`CardFace.astro`).
- A page that ends in wood or something dark passes `endsIn` to `Layout.astro`,
  so the footer's torn edge is cut from the same stuff.

The exception is the Classic height chart at `/height`. Its white graph paper, teal and violet silhouettes, Overpass labels and quiet controls keep heights readable at every hour. The photo stays in the margin. The notes below still sit on wood.

Tom's Bench at `/bench` is the other exception, at Tom's request: it is for people who came for the data. Plain white (or near black at night), Overpass only, charts and one sortable table. No painting, paper, wood, giant letters or handwriting.

## Places

Each page keeps its place, so you learn your way around.

| Place | Pages |
| --- | --- |
| Homestead | Coffee, Snoopy latte art, About, Roast & Bounce (`/peggle`) |
| Ranch | Pokémon, Projects (at night, with Pip's barn), Theo Mouse (always by day, because he is black) |
| Town, Walker Street | Art, Archive, the footer |
| Lake, Hubbard Creek | What's new (`/now`), Tweets, page not found |
| Drive-in | Moon Lander |
| The Moon | The last stop on the homepage |

What's new fills itself at build time (`src/lib/whats-new.ts`). Older written
posts are past notes under it and on the Archive: nothing on the site waits to
be typed.

`src/data/places.ts` holds the measurements of each painting and
`src/lib/place-style.ts` turns a title and a framing into CSS. A title is placed
by numbers (`x`, `w`, `y`, `rise`), with its own numbers for phones, because a
phone sees a tall slice of the painting.

- A title reads at a glance at every width, from a small phone to a very wide
  screen. A post's title may be any length: it wraps and the header grows.
- Letters go **behind** the skyline, and tree limbs come in front of them. Never
  lay a title on top of a painting.
- What stands in a painting is standing: it has a shadow on the ground and gets
  the light of the hour. Hanging things don't.
- The paintings are the Sky Window's own. Don't add a second style of picture
  next to them. `assets/studio/README.md` says how new art is made to match.

## The homepage

One day, from right now to a 3 a.m. Moon landing, told as a few long shots. Each
is a tall section with a sticky stage (`src/scripts/home/track.ts`), and how far
you have scrolled through it decides where everything is:

1. **Dive** (`Dive.astro`, `dive.ts`): a latte leaps out of the name over the live
   Sky Window, the camera goes into the flower in the foam, and it blooms into
   the one Tom drew.
2. **Collectibles** (`Cards.astro`): Tom's hands come up holding cards.
3. **Sunset** (`Sunset.astro`, `sunset.ts`): the gold shrinks into a sun that goes
   down behind the lake.
4. **Night** (`Night.astro`, `night.ts`): Pip's experiments fly out of the hayloft,
   and the ship goes from the barn to the Moon.

- The page always scrolls as usual. Motion follows the hand, forwards and back.
- One scene turns into the next: a flower becomes a flower, gold becomes the sun.
- Full colour, edge to edge. No wooden table here, and no car or road.
- The stylesheets show everything settled by default, one scene under the other.
  That is what reduced motion and no scripts get, so check it too.

## Light

The page is painted in the colour of the sky over Breckenridge at the hour the
visitor's own clock reads (`skyNow()` in `sky/visitor-clock.ts`): `paper` by day,
`golden` around sunrise and sunset, `night` after dark. `solar-engine.ts` blends
between the three from the real position of the sun, and the visitor can pick one
with the blue sign in the header, which is forgotten after an hour. Any scene can also keep an hour of its own with
`data-light="day | dusk | night"`.

Use the tokens in `global.css`, never a fixed colour, for anything that sits on
the page itself. Signs and paper are the exception: a stop sign is the same red
at midnight.

## Colour

| Token | What it is |
| --- | --- |
| `--color-canvas` | Open sky, the page |
| `--color-surface` | Cut paper on it |
| `--color-ink`, `--color-muted` | Text. Nothing lighter is ever text |
| `--color-accent` | Barn red |
| `--color-accent-mid` | Lamplight |
| `--color-signal` | The neon B: live things only |
| `--color-*-ink` | The same colours, dark enough to read |

Signs keep their real meanings:

| Sign | Means |
| --- | --- |
| Green | Where things are: the header, directions |
| Blue | Services: search, tools, the Sky Window |
| Brown | Places worth stopping at, and the way back |
| Yellow | The one thing to do here. One per sign |
| White | An ordinary choice |
| Orange | Starting over, work in progress |
| Red | Stop, closed |

`npm run check:contrast` holds every pairing to 4.5:1.

## Lettering

| Font | For |
| --- | --- |
| **Gasoek One** (`--font-giant`) | Giant words in a landscape, and headings. Never small |
| **Overpass** (`--font-sign`) | Everything you read. It comes from the lettering on American road signs |
| **Shantell Sans** (`--font-hand`) | Tom's hand: notes, captions, labels on tape |

All three are self-hosted. Body text is 17px, and nothing a visitor has to read
goes under 14px. Sentence case everywhere. No small spaced-out capitals and no monospace.

## Things you can touch

Every place has something that answers: a mug that pours, cards that tilt, a dog
that wags, a binder that turns. Movement is physical and short, and it comes from
the thing itself (it turns, tips, opens), not from fading in on scroll. Cutouts
may act as a page scrolls (`src/scripts/motion`, `motion-d`), and undo it on the
way back.

Four scribbled cats turn up as rare surprises: tongue out, one eye squinting,
dancing with a straight face (`src/scripts/cats/draw.ts`). Keep them few, and
draw new poses there rather than using anyone else's cat.

- Buttons are at least 44px tall and look like signs that were bolted on.
- Focus is a thick yellow outline (white on yellow).
- Everything works from the keyboard, and the page still makes sense with
  scripts off or with less motion asked for. Check both.
- Animate `translate`, `rotate`, `scale` and `opacity` only.

## Words

Plain, short and first person. Say what a thing is, then stop. Real numbers
beat adjectives: "1,954 cards live out here." No em dashes, no slogans. The site
says **Tom**.

## Pip's lab

The room, the barn and the machine that each experiment runs in belong to the
site. What is inside the machine is Pip's: indigo dark, lantern gold, one glow.
See `docs/pips-laboratory.md`.

## Not allowed

- New drawings, models or animations of Snoopy, Pokémon or anyone else's
  characters. Tom's own drawings and photos may be cut out, cropped and moved.
- Changing Tom's face or putting Tom somewhere Tom wasn't.
- Class names that are also Tailwind utilities (`sticky`, `table`, `ring`,
  `print`): the utility wins and the layout breaks quietly.
