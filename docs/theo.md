# Theo's room

A hidden page, `/theo`: one small real-time 3D room, one black cat, lit by the
sun over Breckenridge at the visitor's own hour (`sky/visitor-clock.ts`), with a language model small enough to run on the
visitor's own computer. You get there by clicking Theo in the yard, in the Sky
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
| `theo-mind.js` | What he does, as small scripts that can interrupt each other |
| `brain.js`, `brain-file.js` | Asking the model and judging its answers; fetching it |
| `theo-plan.js` | His body as a small language: the words, the grammar, and what acts a plan out |
| `inside.js` | "See him think": his thoughts, needs and dream |
| `taste.js` | Your yes or no to his ideas, and what he does about it |
| `words.js` | Lines written by hand, for when the brain is off or too slow |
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
| `toys.js`, `room.js`, `paint.js`, `light.js` | Mug, boxes, string, yarn, treats; the room, its painted surfaces, the real sun |
| `public/theo/brain-2/` | The trained model, in four parts, with its license |
| `public/theo/figures/` | The figures, a light and a detailed model of each, and their portraits |
| `assets/theo/` | What he was taught and the scripts that taught him |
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

## What he needs

Tom asked for hidden values that shape what he does, brain or no brain. Nothing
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
- With the brain on, they set his mood word, put one line about his body in what he is
  told, narrow what he may pick to what would help (`fit`), and take the tiring moves
  out of the grammar when he is worn out (`feels`). His body can still overrule him.
- They are kept in the browser (`theo-needs`) and drift back to normal while he is alone.

## What he wants to be

A dream a day (`DREAMS`), by the date in Breckenridge, so everybody gets the same one
until some have come true. Each has four clues. He finds them in his own lessons, by accident
while doing something else, in a plan his brain made up, or because of a tap in
the room. All four, and he gets the hat and its trick for the day. If he is
interrupted before that, or the page is closed, he does it as soon as he is free. A tap on his bell goes
through the hats he has earned (`theo-dreams`). Nothing tells visitors that.

With the brain on, about a third of his ideas are lessons: the title is given to the
model and the plan is its own. A new dream is an entry in `DREAMS`, a hat in
`MAKE` and a trick in `TRICKS`, all under one name. The creature trainer and Pom are
our own, not anybody's franchise (see "Not allowed" in `DESIGN.md`).

`needs.test.ts` checks the arithmetic of both.

## Keeping it fast and alive

- The room draws about 500 things a frame. `fuse()` keeps it there, so anything in
  `room.js` or `nook.js` that moves or gets asked for by name has to be in its `keep`
  list. A shut blind box is one shape with one picture.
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
here and rounded to 8 bits. [wllama](https://github.com/ngxson/wllama) (MIT) runs
it on the processor, in a worker. Nothing a visitor does is sent anywhere. The
145 MB download only starts when they press the button, and then stays in the
browser's cache (the server says `no-cache`, which means "check first", not "don't keep").

`theo-brain` remembers which brain they said yes to, so a new one is offered again
and never fetched unasked. While he wakes it says `waking`: a phone that runs out of
memory there doesn't try again by itself on the next visit. A thought that comes too
late for its moment is kept for the next one like it.

It does three jobs:

1. **Thoughts.** What just happened is put to him in the same words as in
   `lines.txt` (`HAPPENED` in `brain.js`; change both together), with his mood and
   the time of day. He answers in a line. `doubt()` throws away anything rambling,
   rude, repeated or unsure, and a line from `words.js` steps in.
2. **What to do next.** He picks from what he can reach.
3. **Ideas.** He writes an idea and a plan, such as "sneak to plant + tail puffed;
   hug plant; look at human + wink". `theo-plan.js` acts it out, a movement a
   beat, with his paws, face, head and tail free to do other things meanwhile. Its
   grammar is handed to the model while it writes, so he can't ask for a part he
   lacks or a box that isn't there.

The movements themselves (poses, springs, walking) are written by hand. The model
decides what to do with them.

### Not taught yet

The water, yarn, treats, figures, records, armchair, weather, vacuum, moth, food bowl, needs and dreams came after his last lessons. So:

- `HAPPENED` has phrases he was never trained on: `again`, `yarn`, `yarnwon`,
  `gift`, `treat`, `full`, `sill`, `sillafter`, `figure`, `unbox`, `gold`,
  `music`, `scratch`, `biscuits`, `sneeze`, `drink`, `empty`, `refill`,
  `rain`, `snow`, `thunder`, `boop`, `five`, `vacuum`, `rideon`, `moth`, `days`, `eat`,
  `nofood`, `dinner`, `tired`, `spent`, `high`, `try`. The hand-written lines for them in
  `words.js` show the voice. They need lines in the lessons.
- What he is told can now include one line about his body, such as "theo is very
  sleepy" (`body` in `needs.js`). It sits where "before:" goes, and he makes sense of it, but
  lessons with those lines would help. So would real lessons for each dream.
- He can't choose or plan with any of it. The words in `theo-plan.js` were left
  alone so the current model still fits, and about a third of the time
  `choose()` in `theo-mind.js` picks one of these itself. Once a brain knows
  them, that rule can go.

## See him think

"See him think" is in the brain panel, and `/theo?debug` opens it from the start. With
the brain off it is "Look inside him". It has three pages:

- **Thinking** follows one line down: he thinks, he says, he does. A thought is one of
  three jobs, named at the top right: something to say (words only), what to do next
  (one act, and why), or an idea (a title, then moves). Words he would say are
  handwritten and choices are yellow, because only choices move him. "He does" names
  who decided: his brain, his body, the room, you, his dream, habit or chance.
- **Needs** and **Dream** are what steers him when it isn't his brain.

"He thinks" is the model's real output with its real odds, slowed enough to read, so it
can run a few seconds behind him. "He says" and "He does" show at once. A model this
small has no hidden reasoning beyond that, so don't dress it up as if it had.

The events come from `tell(what, about)` in `brain.js`, `theo-mind.js` and `main.js`:
`ask`, `word` and `judge` for a thought; `said`, `choice`, `step`, `wish` and `forgot`
for what came of it. Anything new he can do needs a name in `DOING`.

## How he was taught

`assets/theo/` has the lessons: `lines.txt` and `lines-2.txt` (about 1,850 things
he might think, by situation and mood) and `plans.txt` and `plans-2.txt` (208
ideas with plans). Claude wrote them. `train.py` goes
through them three times, 555 steps in all, which took 30 minutes on a processor. All of the
model is trained, not an add-on to it.

What it changed, from asking each brain for the same 64 thoughts and 24 ideas:

| | First brain (600 lines, 83 plans) | This one |
| --- | --- | --- |
| Thoughts that repeat a lesson word for word | 55 of 64 | 0 of 64 |
| Idea titles that repeat a lesson | 9 of 24 | 9 of 24 |

So his thoughts are his own now, and about a third of his idea titles are still
borrowed. More lessons helped far more than more training.

To teach him something new, add lines, then:

```sh
pip install torch transformers safetensors gguf
# SmolLM2-135M-Instruct, and any 8-bit GGUF of it, both from Hugging Face
python assets/theo/train.py SmolLM2-135M-Instruct theo 3
python assets/theo/pack.py theo SmolLM2-135M-Instruct-Q8_0.gguf public/theo/brain-3
```

Give a new brain a new folder and change `brain-file.js` to match (folder, parts
and size), so nobody ends up with half of each. Move the
license files across and delete the old folder. GitHub refuses files over 100 MB, hence the parts, and
every brain ever committed stays in the history, so don't commit experiments.

A new movement word needs adding in three places: the lists at the top of
`theo-plan.js`, the code there that performs it, and some examples in
`plans.txt`. Then train again.

`watch.py` trains from scratch while asking him the same six things along the
way, and marks him on the lines kept back. `watch/story.py` boils its log down for
the page in `watch/`.

## Good idea, bad idea

Each idea can be marked. A bad one is never done again and a good one may get an
encore. The marks stay in the visitor's browser, because the site has nowhere to
keep them. "Copy my ratings" in the debug view copies them, to train him on his
human's taste.
