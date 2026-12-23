# Theo's room

A test, not part of the site: one small real-time 3D room, one black cat, a
string and a box, lit by the real sun over Breckenridge. Nothing in `src/` loads
it, and it should not be merged into `main` until Tom says it is staying.

Plain ES modules, no build step. Three.js is not committed. To run it:

```sh
mkdir -p vendor && npm pack three@0.184.0 --silent && tar xzf three-0.184.0.tgz
cp package/build/three.{module,core}.min.js vendor/ && rm -r package three-0.184.0.tgz
python3 -m http.server 4500
```

| File | What it holds |
| --- | --- |
| `js/theo-shape.js` | His body, melted together from soft shapes at load, and which bone moves what |
| `js/theo-fur.js` | The coat: shells of hair that bend where a hand goes |
| `js/theo-rig.js` | Poses as lists of numbers on springs, then walking, breathing and looking on top |
| `js/theo-mind.js` | What he does, as small scripts that can interrupt each other |
| `js/words.js` | His thoughts. `think(kind)` is the one place words come from, so a small language model could take it over |
| `js/toys.js` | Mug, boxes, string |
| `js/room.js`, `paint.js`, `light.js` | The room, its painted surfaces, the real sun |
| `js/main.js`, `post.js`, `sound.js` | Hand, camera and clock; colour and glow; every noise |

To watch it by hand, set `window.__byHand = true` before it loads and drive it
with `__room.tick(dt)`, `__room.draw()`, `__room.setHour(18)` and
`__room.mind.do('mug')`. Everything is judged by looking at it.
