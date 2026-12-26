# The studio: where the site's own artwork comes from

Everything on the site that is not a photo, one of Tom's drawings or a Sky
Window painting is made here: 3D scenes built in Python, rendered with Blender,
then given a painted finish so they sit in the same world as the paintings.
Nothing in this folder is published. The finished pictures are in
`public/images/`.

```sh
python3 -m venv /tmp/lab-env
/tmp/lab-env/bin/pip install -r requirements.txt
export PYTHON=/tmp/lab-env/bin/python
./build.sh lab draft     # one set, quick and grainy
./build.sh lab           # one set, for real
./build.sh               # everything, about an hour and a half, no graphics card needed
```

Set `LAB_WORK` to choose the scratch folder, and `LAB_OUT` to write the pictures
somewhere other than the site. Run `npm ci` first: the lettering comes from the
site's own fonts.

## `places`: the paintings behind the titles

| File | Makes |
| --- | --- |
| `plates.mjs` | Photographs each Sky Window scene by day, dusk and night, one layer at a time, with the site's own engine. Needs the dev server and Playwright |
| `land.py` | Cuts the land out of those layers, so a title can stand between it and the sky |
| `crown.py` | Grows the homestead tree past the top of its painting |
| `shapes.py` | The outline of each place, for the live window on the homepage |
| `bridge_out.py` | The missing span on the page-not-found page |

**After repainting a Sky Window scene, run `./build.sh places`,** or the other
pages keep showing the old one. The masks that put tree limbs in front of the
letters (`*-front.webp`), the grass that stands in front of things
(`ranch-grass.webp`) and the water (`lake-water.webp`) were made by hand. They
only need redoing if the drawing itself changes shape.

## `lab`: Pip's lab

| File | Makes |
| --- | --- |
| `textures.py` | Flat art used inside the scenes: chalkboard, eye chart, maze, rug, labels |
| `kit.py` | Shared materials, props and render settings |
| `room.py`, then `room_finish.py` | The room, one picture per light, so the page can dim and color each light alone |
| `barn.py`, then `barn_finish.py` | The barn in the pasture by day, dusk and night |
| `wall.py`, then `wall_finish.py` | The lamp-lit wall behind each experiment, and a tile that repeats below it |
| `door.py`, `extras.py` | The big door, the views through the window, the shaft of light |
| `pip_figure.py`, then `pip_finish.py` | Pip, in eight layers that move on their own |
| `pets.py` | Theo and Scout, cut out of their painting |
| `swirl.mjs` | The O in the page title, drawn by the room's own shader |

`room.py` also writes `anchors.json` to the scratch folder: where each piece of
furniture ended up in the picture. If anything in the room moves, copy the new
numbers into `src/data/lab-room.json` so the buttons follow.

## `heights`: who stands in line on `/height`

The bodies and clothes come from MakeHuman's CC0 models: `people.sh` downloads
them (data only, about 100 MB, kept in the work folder) and `people.py` shapes,
poses and dresses them. Every object shares one sun, from the viewer's right,
which is where it was in Tom's photo.

| File | Makes |
| --- | --- |
| `heights.py`, then `heights_finish.py` | Tom at 6 foot 8 (standing and waving; the head is `tom-head.webp`, cut out of the About photo), plain shop-window figures (a red shirt is you, blue and plum are friends), Goliath, and the things to stand beside, from a mug to Noah's ark (one cubit is 17.5 inches), each modelled at its true size in metres |

Tom's figure is drawn from the photo on the About page. If it changes shape, move
the marks in `src/scripts/heights/measure.ts` ("You come up to my beard"). Sizes
and pictures are listed in `src/data/heights.ts`.

## `props`, `drivein` and `home`

| File | Makes |
| --- | --- |
| `sky_rounds.py`, `rounds.py`, `rounds_finish.py` | Round things for the O's: sun, moon, tire, lizard on a stone, backwards clock |
| `car.py` | A red car, no longer used. Its wheel is the tire in the titles |
| `table.py`, `table_finish.py` | The wooden table, the pencil, marbled notebook covers |
| `frames.py`, `frames_finish.py` | Picture frames for the walls on the About page |
| `yard.py` | Scout with a tail that wags, and Theo in the grass |
| `drivein.py`, `roadwork.py`, `props_finish.py` | The drive-in around Moon Lander, and the barricade on the page-not-found page |
| `mug.py`, `moon.py`, `home_finish.py` | A giant mug (no longer used), the Moon, the ship with a cat in it |
| `earth.py` | Three faces of the Earth. Coastlines are Natural Earth's (public domain), from the `world-atlas` package (ISC) in `land-110m.json` |
| `tumbleweed.py` | High noon |

`look.py` turns a raw render into something you can look at while working.

Which subjects are allowed is in `DESIGN.md`, under "Not allowed".
