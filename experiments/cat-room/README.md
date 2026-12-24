# Theo's room

A test, not part of the site: one small real-time 3D room, one black cat, a
string and a box, lit by the real sun over Breckenridge. Nothing in `src/` loads
it, and it should not be merged into `main` until Tom says it is staying.

Plain ES modules, no build step. Three.js is not committed. To run it:

```sh
mkdir -p vendor && npm pack three@0.184.0 --silent && tar xzf three-0.184.0.tgz
cp package/build/three.{module,core}.min.js vendor/ && rm -r package three-0.184.0.tgz
mkdir -p vendor/wllama
npm pack @wllama/wllama@4.1.0 --silent && tar xzf wllama-wllama-4.1.0.tgz
cp package/esm/index.min.js vendor/wllama/index.js
cp package/esm/wasm/wllama.wasm vendor/wllama/ && cp package/LICENCE vendor/wllama/LICENCE.txt && rm -r package wllama-wllama-4.1.0.tgz
npm pack @wllama/wllama-compat@4.1.0 --silent && tar xzf wllama-wllama-compat-4.1.0.tgz
cp package/wasm/wllama.wasm vendor/wllama/wllama-compat.wasm && rm -r package wllama-wllama-compat-4.1.0.tgz
python3 -m http.server 4500
```

| File | What it holds |
| --- | --- |
| `js/theo-shape.js` | His body, melted together from soft shapes at load, and which bone moves what |
| `js/theo-fur.js` | The coat: shells of hair that bend where a hand goes |
| `js/theo-rig.js` | Poses as lists of numbers on springs, then walking, breathing and looking on top |
| `js/theo-mind.js` | What he does, as small scripts that can interrupt each other |
| `js/brain.js` | His little brain: thoughts, dreams, names for things, and what to do next |
| `js/theo-plan.js` | His body as a small language: the words, the grammar, and what acts a plan out |
| `js/taste.js` | Your yes or no to his ideas, and what he does about it |
| `js/words.js` | Lines written by hand, for when the brain is off or too slow |
| `js/toys.js` | Mug, boxes, string |
| `js/room.js`, `paint.js`, `light.js` | The room, its painted surfaces, the real sun |
| `js/main.js`, `post.js`, `sound.js` | Hand, camera and clock; colour and glow; every noise |

To watch it by hand, set `window.__byHand = true` before it loads and drive it
with `__room.tick(dt)`, `__room.draw()`, `__room.setHour(18)` and
`__room.mind.do('mug')`. Everything is judged by looking at it.

## His brain

`brain/` holds what he was taught (`lines.txt`, `lines-2.txt`, `plans.txt`,
`plans-2.txt`), how (`train.py`) and how it is
packed for the page (`pack.py`). It is SmolLM2-135M-Instruct (Apache 2.0),
trained on those lines until it makes up its own, and run by wllama in a worker
on the visitor's own computer. The seven parts (190 MB) go in `model/v2/` and are
not committed. Without them the page works, and the button says so.

The trained weights before packing are kept in the project files, in
`cat-room/brain-2` (the first one, which mostly quoted his lessons, is in
`cat-room/brain`). A new brain gets a new folder, here and in `js/brain.js`, so
nobody downloads half of each. To teach him something new, add lines, then train and pack again:

```sh
pip install torch transformers safetensors gguf
python brain/train.py SmolLM2-135M-Instruct theo 3
python brain/pack.py theo SmolLM2-135M-Instruct-Q8_0.gguf model/v2
```

About two times in three he does something of his own. He writes an idea and a
plan ("sneak to plant + tail puffed; hug plant; half sit half stand tall + wink")
and `js/theo-plan.js` acts it out: one movement a beat, with his paws, face, head
and tail free to do other things meanwhile. The grammar there is handed to the
model while it writes, so it cannot ask for a part he lacks or a box that isn't
there. A new word needs adding in three places: the lists at the top, the code
that performs it, and a few examples in `brain/plans.txt`, then training again.
To try a plan by hand: `__room.act('jump on chair; tap lamp', 'my idea')`.

What just happened is described to him in the same words in `lines.txt` and in
`HAPPENED` in `js/brain.js`. Change both together. `fit()` there throws away
anything rambling, rude, repeated or unsure, and a hand-written line steps in.

To watch him learn, `brain/watch.py` trains from scratch, asks him the same six
things along the way and marks him on lines he never studied.
`brain/watch/story.py` boils its log down for the page in `brain/watch/`. In the
first recorded run that mark peaked at lesson 55 of 345 and then fell while his
voice kept improving: he is short of lines to study, not of training time.

Each idea can be marked good or bad. The answers go in the artifact's own
database (`ratings`, one document per idea, owner only) and in the browser when
there is no database. A bad idea is never done again, a good one may get an
encore, and all of them are meant for training him on his human's taste.
