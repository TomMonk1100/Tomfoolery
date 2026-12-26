# Theo's room

A hidden page, `/theo`: one small real-time 3D room, one black cat, lit by the
sun over Breckenridge at the visitor's own hour (`sky/visitor-clock.ts`), whose thoughts
came from a small language model trained to be him. You get there by clicking Theo in the yard, in the Sky
Window's homestead view or at the top of About. It is an easter egg, so keep it
out of the sitemap, the search and the road signs.

| File | What it holds |
| --- | --- |
| `src/pages/theo.astro` | The page, its buttons and all its styles. It has no `Layout`, so leaving frees the 3D |
| `src/scripts/theo/door.ts` | Going in after him |
| `main.js`, `post.js`, `sound.js` | Hand, camera and clock; colour and glow; every noise, and its three volumes |
| `controls.js` | The panels, the sliders and the page of everything to find |
| `theo-shape.js` | His body, melted together from soft shapes at load, and which bone moves what |
| `theo-fur.js` | The coat: shells of hair that bend where a hand goes |
| `theo-rig.js` | Poses as lists of numbers on springs, then walking, breathing and looking on top |
| `sway.js` | His tail and ears lagging behind the rest of him, and swinging past |
| `theo-mind.js`, `nav.js` | What he does, as small scripts that can interrupt each other; floor steering and collision |
| `brain.js`, `thoughts.json` | Picking a thought that suits the moment; the thoughts |
| `theo-plan.js` | His body as a small language: the words, the grammar, and what acts a plan out |
| `inside.js` | "See him think": his thoughts, needs and dream |
| `taste.js` | Your yes or no to his ideas, and what he does about it |
| `words.js` | Lines written by hand, mixed in with his own |
| `habits.js` | What he does with the water, yarn, treats, figures, records and armchair |
| `needs.js` | The eight things he can be short of, and what settles each |
| `dreams.js`, `hats.js`, `tricks.js` | What he secretly wants to be today; what he wears once he is; what he can do then |
| `weather.js` | The real weather in Breckenridge, outside the glass and on it |
| `photo.js` | The camera, the prints and what is written on them |
| `vacuum.js` | Crumb, a robot vacuum. He rides it |
| `bowl.js`, `dish.js` | His water: the bowl, the ripples and the jug; his dinner, and the box it comes in |
| `figures.js`, `trinkets.js`, `cartons.js` | The little figures, picking them up and knocking them off; the blind boxes |
| `vinyl.js`, `faces.js` | What the figures are made of, the light on them, and the printed faces |
| `nook.js`, `music.js` | Record player, lava lamp and cards; the tunes, played live by code |
| `fuse.js` | Pours what stands still into a few big pieces, so there is less to draw |
| `garden.js` | The mesquite's visitors: a cardinal, a squirrel, a butterfly and an anole by day, fireflies by night. Each hour has 4 to 7 of them at least three minutes apart, and about one hour in seven the orange cat comes too. None in the rain or at dusk, and reloading starts a new hour. Only a perched cardinal gets Theo's hunting reactions |
| `toys.js`, `room.js`, `paint.js`, `light.js` | Mug, boxes, string, yarn, treats; the room, its painted surfaces, the real sun |
| `assets/theo/brain-3/` | The trained model, in four parts, with its license. The page never loads it |
| `public/theo/figures/` | The figures, a light and a detailed model of each, and their portraits |
| `assets/theo/` | What he was taught, the scripts that taught him, and `harvest.mjs` and `keep.mjs`, which fill `thoughts.json` |
| `assets/theo/figures/` | The scripts the figures are sculpted with |

His collar is cut to fit his neck at load and moves with the same bones as his skin,
and the fur lies flat under it. An eye closes by growing fur over it (`aLid` in
`theo-shape.js`, `uShut` in `theo-fur.js`). After a change to his body or poses, look
at the collar in `sit`, `flop`, `grab` and `stretch`, and at a wink from close up.

There is no test for how he looks. To drive him by hand, set
`window.__byHand = true` before the page loads, then use `__room.tick(dt)`,
`__room.draw()`, `__room.setHour(18)`, `__room.mind.do('mug')` and
`__room.act('jump on chair; tap lamp', 'my idea')`.

## Taps

`TAPS` in `main.js` lists what a tap does to each thing in the room, and the
buttons in `#reach` (seen only when reached by keyboard) use the same list. A tap on
the windows turns the weather: rain, storm, snow, fog, then the real thing again.
It comes from the same Open-Meteo client as the Sky Window, and the credit in
the sound panel has to stay. The camera is in the top corner, and the last three
prints hang from the lights (`theo-photos` in the visitor's browser).

Tapping the wall clock opens `#clock-pop` with a quiet 25-minute wall-clock work
timer (`#focus-pill` in `#top`, a gold target hand `focusHand` on the clock) and
a button to turn the light. While it runs, Theo skips knocking the mug off the
table and keeps calm company, then knocks on the glass when time is up. The bell has
its own timeout (`sound.ring()`), because the room stands still in a hidden tab. Picking
up a figure triggers a reaction tailored to it (`gold`, `impostor`, `mini`,
`snoopy`), and putting a knocked-down figure back triggers `tidy`.

## What he needs

Tom asked for hidden values that shape what he does. Nothing
in the room shows them. "Look inside him", in the brain panel, does. Each of the
eight in `NEEDS` goes from 0 (content) to 1 (desperate) as time passes, and what he
does brings it down (`GIVES`). `choose()` weighs everything by `needs.pull()`, and
past 0.72 a need goes first nine times in ten.

- They come from what animals have in common: the bodily drives, plus the seeking,
  play, care and fear that
  [Panksepp](https://pmc.ncbi.nlm.nih.gov/articles/PMC6344464/) found across mammals,
  and the [Five Domains](https://pmc.ncbi.nlm.nih.gov/articles/PMC7602120/) used to judge
  animal welfare. The cat's side is from the
  [AAFP and ISFM guidelines](https://catvets.com/wp-content/uploads/2024/01/EnvironmentalNeedsGLS.pdf):
  many small meals, food away from water, something to hunt, a safe place up high.
- The rates are made up to fit an hour, since a real cat takes a day. Sleep fills in 30
  minutes awake and empties in 15 asleep, so left alone he naps 15 to 20 minutes an
  hour, in pieces. Kept up, he gets heavy lids and a slow step, yawns, and past
  0.93 he puts the string down and goes to bed.
- They set his mood word, narrow what he may want to what would help (`fit`), and rule
  out plans with tiring moves when he is worn out (`feels`). His body can still overrule him.
- They are kept in the browser (`theo-needs`) and drift back to normal while he is alone.

## What he wants to be

A dream starts from the date in Breckenridge (`skyDate()`), so everybody sees the
same first one that day. Each has four clues. He finds them in his own lessons,
by accident while doing something else, in a plan his brain made up, or because
of a tap in the room. All four, and he gets the hat and its trick. If he is
interrupted before that, or the page is closed, he does it as soon as he is free.
About 80 seconds after a win, or whenever you press "Dream of something else" in
the Dream tab, `another()` moves him on to a different dream on the same day.

A yellow note on the side table (`notePad` in `room.js`) shows today's dream and
clue progress. A tap on his bell goes through the hats he has earned
(`theo-dreams`), the Dream tab shows earned-hat chips and a trick button, and
tapping his hat directly triggers its trick.

About a third of his ideas are lessons, with plans the model made up for that dream. A new dream is an entry in `DREAMS`, a hat in
`MAKE` and a trick in `TRICKS`, all under one name. The creature trainer and Pom are
our own, not anybody's franchise (see "Not allowed" in `DESIGN.md`).

`needs.test.ts` checks the arithmetic of both.

## Keeping it fast and alive

- The room draws about 500 things a frame. `fuse()` keeps it there, so anything in
  `room.js` or `nook.js` that moves or gets asked for by name (`notePad`,
  `focusHand`, and so on) has to be in its `keep` list. A shut blind box is one
  shape with one picture, and open-box textures wait until one is opened.
- Fur shells use distance LOD with hysteresis and automatic quality recovery, the
  curtains sway in a vertex shader, glow passes are symmetric 4-pass blurs, idle
  frames drop to 30 fps after 12 seconds without a touch, his shadow is redrawn every
  other frame, and software WebGL renderers disable MSAA and shadows
  and pace to about 15 fps.
- His scripts are generators. A loop in one has to `yield` every way round, or
  the whole page freezes. That has happened.

## Little things

The figures are Tom's own Snoopy drawings as stands, plus original ones: people
who glow in the dark, a band called The Jalapeños, Theo himself in six
kinds of trouble, and odds and ends. They are
in the spirit of Smiski and Peach Riot, not copies, and should stay that way
(see "Not allowed" in `DESIGN.md`). Give a new one an entry in `FIGURES` with a
free spot from `SPOTS` in `trinkets.js`. `boxed: true` puts it in a blind box.
What a visitor has opened is kept in their browser (`theo-shelf`).

The girls have small heads and long legs, like a fashion doll. Tom hated the big
heads they had first. Their faces are printed flat (`faces.js`), not sculpted.

They are sculpted in code, like clay: `clay.py` has the tools, `parts.py` the pieces
they share, `band.py` the girls (`Girl` holds the body, so a new one is mostly hair,
clothes and a pose), `tiny.py` the Tiny Theos (`theo()` in `parts.py` is the cat) and `cast.py` everybody else. The light model (`-lo`) stands on the shelf, and the detailed one (`-hi`)
is only downloaded when somebody picks the figure up. To change one or add one:

```sh
pip install numpy numba scipy scikit-image fast-simplification
cd assets/theo/figures && python cast.py serrana     # no name does them all
FAST=1 python cast.py serrana                        # a rough one, in /tmp, to look at
NODE_PATH=$(npm root -g) node portraits.cjs          # with the dev server running
```

A new figure also needs its name in `LIST` in `portraits.cjs`, in the same order
as `order` in `PORTRAITS`. If the grid grows, change `PORTRAITS` in `figures.js` and
`background-size` on `.piece i` in `theo.astro` too. The portraits are what the box art and the shelf page are made of.

Music, the room and Theo have a volume each. A new noise belongs to the room unless
its name is in `HIS` in `sound.js`. His noises also come from where he is on the screen, a
little louder up close (`place`); the room and the records stay in the middle.

The music is original and made as it plays, so there is nothing to license or
download. A tune is an entry in `RECORDS` in `music.js`. It starts at the first
touch, because browsers allow no sound before one, and the choice is remembered.

## How he thinks

The model is SmolLM2-135M-Instruct (Hugging Face, Apache 2.0), trained further
here and rounded to 8 bits. Until December 26, 2026 it ran in every visitor's browser.
Tom found that it made computers hot, and wanted the "never know what's next" part
without the work, so it is now asked ahead of time and the page picks from what was
kept. Don't bring back a live model unless he asks. (The code that ran one is in
git, just before `thoughts.json` was added.)

`thoughts.json` is about 100 KB to download. It holds what the model came up with and,
under `taught`, the lines and plans it was taught from. Each of his own is kept with
the mood, the hour and the thing before it that brought it up. `brain.js` has three jobs:

1. **Thoughts.** `think(kind)` answers something that just happened (`HAPPENED`).
   Half the time it is his own, half the time a line written for him. A thought from the
   same mood, hour or run of events is likelier, never certain.
2. **What to do next.** `ponder()` readies a wish: an act and a reason, an idea, or a
   go at his dream. When his body is short of something, only what would help counts.
3. **Ideas.** An idea and a plan, such as "sneak to plant + tail puffed; hug plant;
   look at human + wink", which `theo-plan.js` acts out. Only plans that suit the room and
   his legs are in the draw. **Idea** opens `#idea-pop`: *Surprise me*, *Practice
   his dream*, *Do one I liked*, or a thing in the room.

What keeps it from feeling like a list:

- What he says can become what he does (`LEADS`): talk of fish may send him to the dish.
- He remembers his last 700 thoughts between visits (`theo-said`) and avoids them.
- One time in 45 (`RARE`) he says something that has nothing to do with anything.

The movements themselves (poses, springs, walking) are written by hand.

To give him new thoughts, follow the top of `assets/theo/harvest.mjs`, and read
through the sheet it makes before it goes in: the model says things nobody would
want on the site, and no filter catches them all.

## See him think

"See him think" is in the brain panel, and `/theo?debug` opens it from the start. It
has three pages:

- **Thinking** follows one line down: he thinks, he says, he does. A thought is one of
  three jobs, named at the top right: something to say (words only), what to do next
  (one act, and why), or an idea (a title, then moves). Words he would say are
  handwritten and choices are yellow, because only choices move him. "How he got
  there" says plainly that it is a saved thought, whose it is and why it was likelier.
  "He does" names who decided: his brain, his body, the room, you, his dream, habit or chance.
- **Needs** and **Dream** are what steers him when it isn't his brain.

Don't dress it up as live thinking.

The events come from `tell(what, about)` in `brain.js`, `theo-mind.js` and `main.js`:
`thought`, then `said`, `choice`, `step` and `wish` for what came of it. Anything new he
can do needs a name in `DOING`.

## How he was taught

`assets/theo/` has the lessons: `lines.txt` and `lines-2.txt` (about 1,850 things
he might think, by situation and mood) and `plans.txt` and `plans-2.txt` (208
ideas with plans) built `brain-2`. `lines-3.txt` (851 more lines)
and `plans-3.txt` (104 more plans, 312 total) then built `brain-3`.
Claude wrote them. `train.py` auto-selects CUDA, Apple Silicon MPS, or CPU and goes
through the lessons three times. All of the model is trained, not an add-on to it.

What changed with each brain, from asking each brain for the same 64 thoughts and 24 ideas:

| | First brain (600 lines, 83 plans) | `brain-2` | `brain-3` (now) |
| --- | --- | --- | --- |
| Thoughts that repeat a lesson word for word | 55 of 64 | 0 of 64 | 0 of 64 |
| Idea titles that repeat a lesson | 9 of 24 | 9 of 24 | 1 of 24 |

So his thoughts are his own now, and his idea titles nearly are too: one in
24 still repeats a lesson. More lessons helped far more than more training.

To train, select the best pass, pack `assets/theo/brain-3/` and benchmark in one step:

```sh
pip install torch transformers safetensors gguf huggingface_hub
python assets/theo/ship.py            # Q8_0 (default), or --quant Q5_K for ~102 MB
```

Or run the pieces separately:

```sh
python assets/theo/train.py SmolLM2-135M-Instruct theo 3
python assets/theo/pack.py theo SmolLM2-135M-Instruct-Q8_0.gguf assets/theo/brain-3
```

Then harvest it. Give a new brain a new folder, move the license files across and
delete the old one. GitHub refuses files over 100 MB, hence the parts, and
every brain ever committed stays in the history, so don't commit experiments.

A new movement word needs adding in three places: the lists at the top of
`theo-plan.js`, the code there that performs it, and some examples in
`plans.txt`. Then train again.

`watch.py` trains from scratch while asking him the same six things along the
way, and marks him on the lines kept back. `watch/story.py` boils its log down for
the page in `watch/`.

## Good idea, bad idea

The buttons for marking an idea were taken out at Tom's request (December 25, 2026).
Marks made before then still count: a bad one is never done again and a good one
may get an encore. They stay in the visitor's browser, because the site has nowhere to
keep them. "Copy my ratings" in the debug view copies them, to train him on his
human's taste.
