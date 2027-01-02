# Last Light: the plan for the new Moon Lander

This file is the whole job. It is written for agents who have not seen any
earlier conversation. Do one work package at a time (section 13), and read only
the sections that package lists.

![The look to aim at](lookdev/target-flight.webp)

**Status: three plain-shapes playtests are done and a fourth version waits to be played. The whole loop was
redesigned for it: no shipyard, no fuel, new cards, three real bosses, and something to come back for.
Sections 2 to 8 describe what is built. No 3D package starts before Tom says yes.** Where this file and
the code differ, the code is right.

| Section | | Section | |
| --- | --- | --- | --- |
| 1 | How to work from this file | 9 | The look |
| 2 | The game on one page | 10 | Sound |
| 3 | What is settled | 11 | Screens, controls, accessibility |
| 4 | Flying: the exact rules | 12 | Code: folders, contracts, traps |
| 5 | Cards, and the ship they build | 13 | **Work packages** |
| 6 | The run | 14 | Testing and the three gates |
| 7 | The Hush and the bosses | 15 | Going live |
| 8 | The long game: hours, sky, people | | |

---

## 1. How to work from this file

**Before you start**

1. Read `AGENTS.md`, this section, section 3, section 12, and the sections your
   package lists. Nothing else is needed.
2. Look at the package table. Take the first package marked `todo` whose
   "Needs" are all `done`. Do that one and stop.
3. Run `npm ci`, then `npx vitest run src/scripts/last-light` if the folder
   exists. If it is red before you touch anything, fixing it is your package.

**While you work**

- Numbers, names and player-facing words in this file are decisions. Copy them
  exactly. If one is impossible, choose the smallest change that works and
  write it in the log (below).
- Touch only the files your package lists. If you need a change elsewhere, make
  it small and log it.
- Never delete, skip or loosen a test to get green. A failing test means the code is wrong.
- No placeholder art, no "TODO" and no stubbed function in finished work.
  If you can't finish a step, log it and leave the package `part`.
- If the same problem beats you twice, stop, write down what you tried, set the
  package to `stuck`, and end. A stronger model picks it up. Do not work around
  it by changing the design.

**When you finish**

1. Every "Done when" line is true and you have checked it yourself.
2. Visual package: take the pictures it asks for, **open them and look**, and
   answer its checklist honestly in the log. A picture you did not open does not count.
3. Set the package to `done` in section 13. Add three to six lines to
   `docs/last-light/LOG.md`: what you built, what you changed from the plan and
   why, what the next agent must know.
4. `npm run verify` passes. Commit as `Last Light W3: <what it does>`, staging
   files by name, and open one pull request. Everything stays on the hidden page
   until W17, so merging is safe, but every merge to `main` is a real deploy.

**Prompt for the person or agent handing out work**

```text
Repo: TomMonk1100/Tomfoolery. Read AGENTS.md, then docs/last-light/PLAN.md
section 1, and follow it. Do work package W__ only. Read only the sections it
lists. Finish with every "Done when" line checked, the log written, and one
pull request. If you are blocked twice by the same problem, stop and say so.
```

**Which model for which package.** `S` is a small, cheap model. `M` is a mid
model. `L` needs the strongest one available: these are the few packages where
taste or feel decides, and saving money there costs the whole game.

---

## 2. The game on one page

The stars are going out. Something called **the Hush** is eating them. You fly the last ship, which carries
the last star: a coal the size of a fist called **the Ember**. Carry it to the **First Engine** and light it.

It catches, and it isn't enough. The clock on the wall goes back **one hour**. There are twelve between
midnight and dawn, and each is a harder night than the one before.

```text
   a flight (30 to 75 s)            a run (about 12 stops and 3 bosses)       the long game
   fly, guns aim themselves   ->    pick a stop, and so a kind of card   ->   each win: one hour nearer dawn
   sparks fill overdrive            cards bolt themselves on                  starlight, won or lost: lights the
   camps hand you cards             bosses give two                           sky, and every star is a new thing
```

**Rules that settle arguments**

1. **Never make the player aim the engine.** Anything to light, open or hold works by being close or by landing.
2. **Five buttons:** left, right, thrust, dash, skill. No fire button, ever.
3. **No chores between flights.** One choice, then fly. Nothing to place, mend, weigh or refuel. Tom found the
   old shipyard a pain after a few stops, and it is gone.
4. **One bar.** Lights are health, sparks fill overdrive, and that is all there is to watch. A button shows its own key and its own wait.
5. **Upgrades change how a flight looks.** A card that is only a number has to be a number you can feel. Don't bring back ones from the old Moon Lander.
6. **Risk pays.** Near the Dark sparks count double. Crowned Hush and lost stars are worth starlight.
7. **Gold is safe, cyan is useful, magenta hurts.** Card families have their own colors, on cards and on the ship.

---

## 3. What is settled

Do not reopen these. If one turns out to be wrong, log it and let Tom decide.

| Decision | Why |
| --- | --- |
| The world is 3D, the flying is on a flat 2D plane | Landing needs exact depth. 3D flight makes it guesswork, above all on a phone |
| The simulation is plain TypeScript with no Three.js, page or clock in it | Tests and bots can fly thousands of runs in seconds, and looks can't break rules |
| `WebGLRenderer` and GLSL, with the `three` already in the repo | Runs on every phone, and the working prototype uses it. Don't move to WebGPU or TSL, and don't upgrade `three` here |
| No new packages, no model files, no image files for the game | All art is built in code from the kit in `lookdev/`. It is small, recolorable and testable |
| Built on a hidden page, `/game/next` | `/game` keeps working until the day of the switch |
| Sim, rules and words are in code, not in this file | `sim/cards.ts`, `data/` and `sim/run.ts` are short tables. Change them there |
| The old game stays playable at `/game/classic` | Its scores, saves and ships belong to players. Never write to, rename or clear an old `lander-*` key |
| Fog never hides the ground | Tried twice before and unplayable both times. Darkness here is color and pressure: the ground's lit edge is always fully visible |
| The page around the game stays the drive-in | `DESIGN.md` rules the page. This file rules what is inside the canvas and the game's own menus |
| Original characters only | The look borrows a *mood* from neon anime: hard shadows, acid color, color-shifted afterimages. Never copy a character, logo, name, place or frame from any show or game |
| No cars, no Christmas | Tom's taste |
| The leaderboard waits | `/api/scores` only understands the old levels. New runs are never posted to it (section 15) |

The working title is **Moon Lander: Last Light**. The page keeps the name Moon
Lander for search.

---

## 4. Flying

World units (`u`), y grows downward, the world is 800 u high. Angles are radians, 0 is upright. The step is
fixed at 120 Hz. In 3D, 1 scene unit is 10 u and y is flipped.

- **Smooth** (the default) and **Hover**: left and right push the ship, thrust lifts, letting go settles it,
  and a gentle brush with the ground is a bump. **Classic** is the old lean and push. `sim/flight.ts`.
- **Landing** in the easy styles is forgiving: it only hurts above 1.3 times the limit and crashes above 2.2.
  A crash costs a light and rewinds to the last pad, a 0.9 s scene, and always names its cause in one line.
- **Dash**: toward the held side, or at whoever is near. It cuts through everything on the way, and a kill gives it back. `sim/dash.ts`.
- **Skill**: Steam Burst on every ship until a skill card replaces it. Kills bring it back sooner. A press a moment too early still counts. `sim/skills.ts`.
- **Hits**: a shield takes one, then a light goes. Five lights, seven on a gentle night.
- **Overdrive**: sparks fill the bar. Full is 6 s of double guns. A Gnat eats the bar, and hurts when it is empty. `sim/fight.ts`.
- **The Dark** sweeps in from the left after a wait, and always reaches the Gate. Just ahead of it is the
  **edge** (300 u), where sparks count double. `sim/dark.ts`.
- **Camps** are optional: land, someone climbs in with two cards, take one, and the flight goes on.

### Making the ground

Copy `generateTerrain` and its helpers from `src/scripts/lander/levels.ts` into
`sim/ground.ts` and adapt it to `FlightSpec` and `Pad[]`. Keep `EDGE` 230, `HOP`
640 and the seeded generator. World width is `460 + 640 * (camps + 1)`.

| | Act 1 | Act 2 | Act 3 |
| --- | --- | --- | --- |
| Gravity (by layer, in between) | 58 to 80 | 85 to 110 | 112 to 130 |
| Wind, and gust as a share of it | 0 to 10, 0.5 | 8 to 20, 0.7 | 10 to 26, 1.0 |
| Camps | 1, then 2 | 2 | 2 or 3 |
| Shape | flat, hills | hills, rough | rough, canyon |
| Gate moves | never | 30%, 25 u/s | 50%, 40 u/s |

Times difficulty: gravity 0.85 / 1 / 1.1, wind 0.7 / 1 / 1.25.

---

## 5. Cards, and the ship they build

`sim/cards.ts` is the list: 47 cards. A card bolts itself on when taken. The same card again makes it better, up to level 3.

| Family | Its idea |
| --- | --- |
| Ember | Fire that spreads |
| Volt | Lightning that jumps |
| Clock | Time, on your side |
| Hollow | The Dark's own tricks |
| Home | People and shelter |

Each family has guns (four fit a ship), a dash and a skill (one of each fits), and charms. Ten **fusions** need two
levels in each of two families. What a card does is in `powers.ts`, `dash.ts`, `skills.ts`, `fight.ts` or
`damage.ts`: search for its id. The ship shows what it carries (`view/ship.ts`): each gun, faces at the windows, and a light for every level.

## 6. The run

Three acts of four stops and a boss, then the First Engine. `sim/map.ts` and `sim/run.ts`, as pure functions.

| Stop | Asks |
| --- | --- |
| Rescue | Nothing but the Gate. Two or three camps |
| Hunt | Bring down the marked Hush |
| Beacon | Fly close to three lanterns |
| Starfall | Catch six falling stars, and keep the starlight |
| Vigil | Stay in a dying star's ring for 18 s while everything comes |
| Signal | A voice, and a choice. No flying |
| Night Market | Cards, levels and lights for scrap. No flying |
| Boss | Two cards of four |
| The First Engine | One quiet landing, with everyone you saved on the radio |

Each flying stop names the family its cards mostly come from, so the route is how you build. One card is always a wild one.

## 7. The Hush and the bosses

One file each in `sim/foes/`: Gnat, Needle, Moth, Snuffer, Mine, Leech, Ray, Choir, Clockhand. Each shows what it
is about to do for at least 0.6 s. A **crown** makes one four times as tough and worth starlight.

| Boss | How it goes |
| --- | --- |
| The Lamplighter | Its coat turns most shots. Fly by its three lamps to light them, and it goes blind: triple damage until it snuffs one |
| The Undertow | A long thing with nine coils that guard the head. It shows its line before it charges |
| The Last Hour | A clock with two turning hands. Twelve numerals guard the face. On the hour, a ring of shots with one gap |

## 8. The long game: hours, sky, people

- **Hours** (`data/hours.ts`): each win at the newest hour turns the clock back one, adds one rule to the night,
  and has its own ending. Twelve wins is morning. Any earlier hour can be flown again.
- **The sky** (`data/sky.ts`): 26 stars in eight constellations, lit with starlight, which is kept win or lose.
  They add cards, fusions, three ships, and a few boosts. A full run brings about 70.
- **People** (`data/people.ts`): those brought home can ride along, each with one gift, and each has a line for the last landing.
- **Save**: `last-light-v2`. The first playtests' `last-light-v1` is read once and never written.

---

## 9. The look

**The target is real.** `docs/last-light/lookdev/` is a working Three.js scene,
and the four `target-*.webp` pictures came straight out of it. The flight scene
is 21 draw calls and 92,000 triangles. Start from that code, not from a blank file.

```sh
node docs/last-light/lookdev/shoot.cjs /tmp/out              # all four, a few seconds
node docs/last-light/lookdev/shoot.cjs /tmp/out flight,phone # some
```

| | |
| --- | --- |
| ![](lookdev/target-dash.webp) | ![](lookdev/target-phone.webp) |

**In one line:** an ink drawing lit by neon, full of old brass, in front of the end of everything.

### Color

| Name | Hex | Means |
| --- | --- | --- |
| void, ink | `#07040F` `#120A24` | Outlines, the Hush, empty space |
| dusk, violet | `#2A1450` `#5B2BA8` | Far things, shadow. **Shadows are violet, never black or gray** |
| brass, copper, iron | `#C98A3A` `#9A4B2C` `#3A3550` | Anything people made |
| bone | `#F2E3C6` | Paint on ships, helmets, words |
| ember | `#FF9A1F` | **Safe:** pads you need, home, your own flame |
| cyan | `#27F5E6` | **Useful:** ground edge, fuel, camps, things to pick up |
| magenta | `#FF2E88` | **Hurts.** Nothing friendly is ever magenta |
| acid | `#F6FF3D` | Shop, buttons, signs. A tenth of the picture at most |

Color never works alone. Safe things are round, useful things are square,
harmful things have points.

Each act moves the same palette: Rust Harbor is violet and orange. The Drowned
City is deep teal and pink, with rain going up. The Edge drains to black, bone
and ember, and all the neon is gone except yours.

### Rules for every model

1. Build it with `Build` in `kit.js`: shaved boxes, cylinders, balls, rings,
   pipes. One `Build` is one mesh plus one outline.
2. Three sizes of shape: one big, two or three middle, a few small. If it reads
   as a gray blob at 40 pixels, it is wrong.
3. One thing on it glows, and that thing says what it does: a tank's gauge, a
   boiler's grate, a leg's foot.
4. Something old on everything: a rivet row, a pipe, a pressure dial, a dent.
5. Never textures, never glossy, never realistic. Three hard tones from `inkMaterial`.
6. Outlines are about 2.5 pixels at 900 high, thicker on the ship and foes, none
   on the far city.

### Motion is half of it

| Moment | What happens |
| --- | --- |
| Flicker | 5 afterimages, each a step along magenta, violet, blue, cyan. Color split jumps to 0.006 and eases back in 0.3 s. World slows to 0.35 for 0.12 s |
| S landing | 0.08 s freeze, a ring of light across the pad, dust in a flat crown, the legs squash and settle |
| Crash | 2 frames of inverted ink picture, parts fly off as real pieces, then the rewind |
| Foe dies | It tears into flat paper shards and a small white star escapes upward |
| Part goes hot | A pipe draws itself in, and a puff of steam |
| Rewind | The picture runs backward with every color split, sound reversed |
| Act card | The ship holds still, the background becomes three flat colors with speed lines, and giant letters slam in. 1.4 s, any key skips |
| A star lights | The camera tilts up, all sound stops, one clear note |

The ship is never a stiff toy: legs spring, the antenna whips, the boiler
breathes, hot parts tremble. Use springs (`x += v; v += -k*x - d*v`), not fades.

### Camera

Perspective, 28 degree field of view, straight on. Show 460 u of height on a wide
screen and 560 u upright, easing out to 1.3 times at full speed and in to 0.8
times within 150 u of a pad. Look ahead by 0.35 s of velocity. Shake is at most 6 u and dies in 0.3 s.

### What the prototype gets wrong, so fix it

- Pipes under the ground float. Set them into cut panels in the rock.
- The dot pattern shimmers on a phone. Turn it off below 700 CSS pixels wide.
- Windows are random squares. Put them on a grid, and let some flicker.
- Towers are plain. Each act needs five silhouettes of its own (W9).
- The Dark, rain, people walking and the ship's moving pieces aren't there yet.

### Quality levels

| | High | Medium | Low |
| --- | --- | --- | --- |
| Pixel ratio, at most | 2 | 1.5 | 1 |
| Bloom | Half size | Third size | Off: glowing things get a soft sprite instead |
| Smoothing | 4 samples | 2 | None |
| Dots, color split | Yes | Split only | No |
| Far city layers | 3 | 3 | 2 |

Start phones on medium. Drop a level when the average frame is over 20 ms for 2 s.
Never go back up during a flight. The choice is also in settings.

---

## 10. Sound

All made in code with Web Audio, like the old game. Read
`src/scripts/lander/audio/` for how it starts on a tap and keeps volumes, then
write new modules. Never start sound before the player touches something.

- **Engine:** filtered noise plus a low saw, pitch from push. It must feel good
  alone, because it is heard for 25 minutes.
- **Steam:** short filtered noise. Different lengths for hiss, puff, blow-off.
- **Landing:** a low thud, then brass: a fifth for B, a major chord for A, chord
  and a bell for S.
- **The Hush:** backward sounds, nothing above 400 Hz except the tell, a dry double click.
- **Music:** one clock at 128 beats a minute, seven layers: bass, kick, hat,
  arpeggio, pad, lead, choir. Act 1 is square-wave bass and brass stabs. Act 2
  halves the drums and adds echo. Act 3 is a music box, heartbeat kick and the choir.
  Layers follow danger: calm is bass and pad; a foe near adds drums; the Dark near
  adds the choir and filters everything else down.
- **The best sound is silence.** Cut everything for the last landing and for each star.

Sliders for music and effects. Save under `last-light-v1`, with the old
`lander-music-vol` and `lander-sfx-vol` as first values.

---

## 11. Screens, controls, accessibility

| Screen | What is on it |
| --- | --- |
| **Start** | The clock and its hours, Fly, the sky, ship, co-pilot, settings, the old game |
| **Star chart** | The act's map. Tap a stop to read it, tap again to go |
| **Flight** | Lights top left. Minimap and what the stop asks top middle. Starlight, scrap and the chain top right. Dash, overdrive and skill along the bottom, each with its key |
| **Take a card** | Two to four cards. 1 to 4, arrows, tap. What the ship carries is underneath |
| **Night Market, Signal, sky, pause, end of run** | As they sound. The end shows the clock turning |

**Flight controls**

| | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Turn | Left and right, or A and D | Two buttons, left thumb | Left stick or d-pad |
| Thrust | Space, up or W | Big button, right thumb | A |
| Dash | Shift, down or S | Above thrust | X |
| Skill | E, Q or F | Beside the dash | Y or B |
| Pause | Esc or P | Corner | Start |

Menus are HTML over the canvas, in Overpass and Gasoek One like the site, in this
game's colors. Cut corners, thick ink edges, brass rules, one acid button per
screen. Copy the sizing method from `docs/moon-lander.md` (container queries,
`visualViewport`, `margin: auto`): it took many tries to get right.

**Must be true on every screen**

- Nothing scrolls sideways, and no menu is cut off, at 375x553, 390x844, 568x320,
  768x1024, 1440x900 and 1920x1080.
- Touch targets are at least 44 px. Words are at least 14 px and 4.5:1.
- Everything works from the keyboard, with a visible focus ring.
- Leaving the tab pauses. Turning the phone pauses and lays out again.
- **Flashing:** never more than 3 flashes in a second, anywhere.
- **Reduced motion:** no shake, split, inverted frames, speed lines or camera
  lean. Act cards fade. The game plays exactly the same.
- Settings: music, effects, quality, shake, touch layout (`corner` or `classic`,
  first value from `lander-touch-layout`), and **slower game** (0.8 speed, no penalty, no badge of shame).
- No WebGL: say so in one sentence and link to the old game.

**Teaching.** No tutorial screen. One line at a time during the first flights, only until done, with the
button or bar it is about lit up. `ui/hud.ts`, `TEACH`.

---

## 12. Code: folders, contracts, traps

```text
src/pages/game/next.astro        the hidden page
src/styles/last-light.css        menus and instruments
src/scripts/last-light/
  sim/      rules. No three, no DOM, no Date, no Math.random, no import from view, ui or audio
  data/     hours.ts sky.ts people.ts signals.ts
  view/     reads Flight, never writes it. plain.ts ship.ts bosses.ts powers.ts juice.ts are today's plain shapes
  ui/       one file per screen, plain DOM
  audio/    effects.ts voices.ts
  app.ts    the loop and the screen switcher     save.ts     main.ts
  __tests__/   pilot.ts flies whole runs the way a clumsy person would
```

**The loop**

```ts
acc += Math.min(0.05, frame);
while (acc >= DT) { remember(flight); step(flight, input); acc -= DT; }
view.draw(flight, previous, acc / DT);        // blend the last two steps
for (const e of flight.events.splice(0)) { view.on(e); audio.on(e); ui.on(e); }
```

**Contracts**

- `step()` is the only thing that changes a `Flight`. Same spec, gear and inputs
  always give the same flight. All chance comes from `rng.ts`, seeded from `spec.seed`,
  with a separate stream per system so that adding a foe never moves a hill.
- Each foe is one file in `sim/foes/`, bosses too.
- The view matches things by id, makes them when they appear and frees them when
  they go. It may be late or wrong without hurting the game.
- Save: one key. Anything unreadable becomes a fresh save, never a crash. Every read and write is wrapped.
- In development only, `window.__light` offers `start(spec, gear)`, `tick(n, input)`, `choose(i)`,
  `bot(on)`, `draw()` and `flight`, so that browser tests can set up any moment.

**Budgets.** 60 frames a second on a three-year-old mid-range phone at medium.
At most 120 draw calls and 180,000 triangles. At most 230 KB of script after gzip,
Three.js included (the prototype is 147 KB). No new objects made in `step()` or
`draw()` in steady flight: use pools. First picture within 2.5 s on 4G.

**Traps that have already caught someone**

- `three` colors: the prototype does its own film curve and gamma in the last pass.
  Don't also turn on tone mapping or add `OutputPass`. It washes out.
- Bloom only takes what is brighter than 1.0. To make something glow, use the
  `glow` number in `Build`. Don't lower the threshold.
- Outlines crack at hard edges unless they use the smoothed normals from `done()`.
- `f.gift` stops the flight until `choose(f, i)` is called. Bots and tests must call it too.
- The dev server's page is `/game/next/`, and Astro swaps pages without a reload:
  on `astro:before-swap`, stop the loop, close audio and dispose the renderer.
- Chrome without a graphics card draws this slowly. Use `__light.tick()` in tests,
  not real time, and give screenshots up to 45 s.
- Tailwind is on the page. Don't use class names it owns, such as `ring`, `grid` or `hidden`.

---

## 13. Work packages

Done, and now only in git: W0 to W6 (rules, run and plain screens), W11 and W13 to W15 in plain shapes.
What is left is looks, sound and the switch.

| # | Package | Needs | Model | State |
| --- | --- | --- | --- | --- |
| **Gate 1** | **Tom plays it ugly. Is the loop right?** | | | three tries, a fourth waits |
| W7 | The stage: kit, look, camera | Gate 1 | L | todo |
| W8 | Three ships and everything a card bolts on | W7 | L | todo |
| W9 | Three worlds and the First Engine | W7 | L | todo |
| W10 | Hush, bosses, people and effects | W7 | L | todo |
| **Gate 2** | **One act, finished, on Tom's phone** | W8, W9, W10 | | |
| W12 | Music | Gate 1 | M | todo |
| W16 | Phones, speed, access | W10 | M | todo |
| **Gate 3** | **A whole run, start to ending** | all above | | |
| W17 | The switch | Gate 3 | M | todo |

### W7. The stage
*Read: 9, 12. Look at all four target pictures first.*
1. Type `kit.js` and `look.js` into `view/`, unchanged in effect.
2. `stage.ts`: renderer, sky, finishing pass, quality levels, resize, dispose.
3. The ground from `flight.ground`, with the cut face and lit lip, in pieces about 400 u wide. Fix the floating pipes.
4. `camera.ts` to section 9. `ship.ts` with the Kettle, and today's plain shapes as a guide for what bolts on where.
5. Flame, pads, the Gate, camps, the Dark as a wall of ink. `view/plain.ts` stays, as `?plain`.

*Done when:* a picture of a real flight next to `target-flight.webp` is as good, and
one on a phone size too. Checklist for the log: Are shadows violet? Is the ground edge
visible everywhere? Can you find the ship in half a second? Does only the right stuff glow?
Are blacks deep? Draw calls and triangles inside budget?

### W8. The ships, and what bolts on
*Read: 5, 9 (rules for every model).*
Four hulls (`sim/ship.ts`), one model for each gun, dash and skill card, and a small mark for each charm, in the
style of `lookdev/parts.js`. Level 3 must look like more than level 1. Merge the ship into at most 6 draws.

*Done when:* a contact sheet of all of them, labeled, at 40 px and at 200 px, has been looked at, and ten random full ships each look like one ship.

### W9. Three worlds
*Read: 9. Act lines are in `ui/words.ts`.*
Each act has five tower silhouettes, one giant landmark, its own sky settings, ground
dressing and weather, in `view/world/<act>.ts`:
- **Rust Harbor:** cranes, half-built suns in cradles, chimneys, a broken crescent moon. Sparks fall.
- **The Drowned City:** towers hanging down from above as well as up from below, trams on
  bent rails, signs in an invented alphabet (never real letters or brands). Rain falls upward.
- **The Edge:** shards, clock parts, bridges ending in nothing, the hole filling half the sky.
  Color drains from layer to layer until only the ship has any.

*Done when:* three pictures side by side can't be confused even in gray, the ground edge
reads in all of them, and budgets hold.

### W10. Hush, people and effects
*Read: 7, 8 (people), 9 (motion).*
Models for the nine foes, the three bosses (each fills a third of the screen) and twelve people with visor faces (six moods: plain, glad,
worried, surprised, asleep, smug). Every row of the motion table. Pools for everything that repeats.

*Done when:* each row of the motion table has a strip of four frames in the log's folder in
`/tmp` that you have looked at; reduced motion is checked; nothing flashes more than 3 times a second.

> **Gate 2.** Act one, complete, on Tom's own phone: look, feel, speed, heat. Fix before going on.

### W12. Music
*Read: 10. Effects are built.*
*Done when:* sound starts only after a touch, stops on leaving and on a hidden tab,
20 effects at once don't crackle, and both sliders work and are kept.

### W16. Phones, speed, access
*Read: 11, 12 (budgets).*
Every "must be true" line, every size, a full run with the keyboard, one with touch,
Safari and Firefox engines if Playwright has them. Measure draw calls, script size and memory over ten flights.

*Done when:* the log has a table with a result for every line. "Not checked" is allowed, and must be said.

> **Gate 3.** Tom plays from a fresh start to an ending, or close to it, and says yes.

### W17. The switch
*Read: 15.*

---

## 14. Testing and the three gates

- **Rules:** `npx vitest run src/scripts/last-light`, under 30 s in all. Longer bot
  runs live in `scripts/` and aren't part of `verify`.
- **Pictures:** Playwright with `__light` to set up the exact moment. At 1440x900 and 390x844 at least.
- **Feel:** tests can't see it. Play it. If you can't play in real time, fly frame by
  frame with `tick()` and say in the log that you have not felt it.
- **The gates are Tom's.** An agent can't pass one for Tom. At a gate, post the link,
  two pictures and the three questions, and stop work that depends on it.

If Gate 1 fails twice, the problem is the loop, not the numbers. Look first at how
long the quiet stretches are, whether camps are ever a hard choice, and whether a new part changes how you fly.

---

## 15. Going live

1. Move the old page to `src/pages/game/classic.astro`, with its own title, and
   `noindex` so that search keeps one Moon Lander. Its code and saves don't change.
2. `/game` gets the new game, the same address and "Moon Lander" in the title, a new
   description, tickets that tell the truth, and a link: "The old game is still here".
3. `/game/next` becomes a page that sends people to `/game/`. Published addresses stay valid.
4. Fix what points at the game: `src/data/roads.ts`, `src/pages/search-index.json.ts`,
   `src/components/home/Night.astro`, `src/pages/404.astro`. Retake the link picture with `npm run build:social-cards`.
5. Rewrite `docs/moon-lander.md` for the new game, and keep the old rules under "The old game".
   Update the `/game` line in `DESIGN.md`. Delete this plan once it is carried out: git keeps it.
6. `npm run verify`, push once, wait for `/healthz.txt`, play one flight on the live
   page on a phone and a computer, and open `/game/classic` with an old save.

**Later, if Tom wants it: a shared leaderboard.** It needs a change on the server,
which isn't in this repo. Ask for `POST` and `GET /api/last-light` storing
`{ name (up to 12), seed, difficulty, deeper, act, layer, home, won, ts }`, with the same
limits as `/api/scores`. Until it exists, show this browser's best and nothing else.
