# Tomfoolery: how the site looks, and why

The standing visual spec for tommuncie.com. If this file and the code disagree,
fix one of them in the same change.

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

If something new is wanted, first ask which of the three it would really be out
there. A filter is a sign. A quote is a sticky note. There are no cards, panels
or pills.

## Places

Each page keeps its place, so you learn your way around.

| Place | Pages |
| --- | --- |
| Homestead | Coffee, About |
| Ranch | Pokémon, Projects (at night, with Pip's barn) |
| Town, Walker Street | Art, Archive, the footer |
| Lake, Hubbard Creek | Now, Tweets, page not found |
| Drive-in | Moon Lander |
| The Moon | The last stop on the homepage |

`src/data/places.ts` holds the measurements of each painting and
`src/lib/place-style.ts` turns a title and a framing into CSS. A title is placed
by numbers (`x`, `w`, `y`, `rise`), with its own numbers for phones, because a
phone sees a tall slice of the painting.

- Letters go **behind** the skyline, and tree limbs come in front of them. That
  is the whole trick. Never lay a title on top of a painting.
- What stands in a painting is standing: it has a shadow on the ground and gets
  the light of the hour. Hanging things don't.
- The paintings are the Sky Window's own. Don't add a second style of picture
  next to them. `assets/studio/README.md` says how new art is made to match.

## The homepage

One day, from right now to a 3 a.m. Moon landing. Scrolling moves a red car
along the road at the bottom, and the car decides everything else: the hour, the
painting, the title, the sign. The Sky Window paints it live, with the real sun,
moon and stars for that minute. `src/scripts/home/hours.ts` is the timetable and
`day.ts` does the driving. With reduced motion, or without scripts, the same
stops are laid out down the page as still pictures.

## Light

The page is painted in the colour of the sky over Breckenridge: `paper` by day,
`golden` around sunrise and sunset, `night` after dark. `solar-engine.ts` blends
between the three from the real position of the sun, and the visitor can pick one
with the blue sign in the header. Any scene can also keep an hour of its own with
`data-light="day | dusk | night"`.

Use the tokens in `global.css`, never a fixed colour, for anything that sits on
the page itself. Signs and paper are the exception: a stop sign is the same red
at midnight.

## Colour

| Token | Day | What it is |
| --- | --- | --- |
| `--color-canvas` | `#D5EDFB` | Open sky, the page |
| `--color-surface` | `#F9FDFF` | Cut paper on it |
| `--color-ink`, `--color-muted` | `#191F4F`, `#41517C` | Text. Nothing lighter is ever text |
| `--color-accent` | `#C53227` | Barn red |
| `--color-accent-mid` | `#F1B12B` | Lamplight |
| `--color-signal` | `#1FA864` | The neon B: live things only |
| `--color-*-ink` | | The same colours, dark enough to read |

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
| **Overpass** (`--font-sign`) | Everything you read. It is drawn from Highway Gothic, the lettering on American road signs |
| **Shantell Sans** (`--font-hand`) | Tom's hand: notes, captions, labels on tape |

All three are self-hosted. Body text is 17px, and nothing a visitor has to read
goes under 14px. Sentence case everywhere. No small spaced-out capitals and no monospace.

## Things you can touch

Every place has something that answers: a mug that pours, cards that tilt, a dog
that wags, a binder that turns. Movement is physical and short, and it comes from
the thing itself (it turns, tips, opens), not from fading in on scroll.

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
