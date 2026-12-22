# Pip's lab: where the pictures come from

The barn, the room, the doors, the wall behind each experiment and Pip are 3D
scenes built in Python, rendered with Blender, then given a painted finish.
Nothing in this folder is published; the finished pictures are in
`public/images/lab/`.

```sh
python3 -m venv /tmp/lab-env
/tmp/lab-env/bin/pip install -r requirements.txt
PYTHON=/tmp/lab-env/bin/python ./build.sh draft   # quick and grainy
PYTHON=/tmp/lab-env/bin/python ./build.sh         # about 45 minutes, no graphics card needed
```

Set `LAB_OUT` to write the pictures somewhere other than the site, and
`LAB_WORK` to choose the scratch folder. Run `npm ci` first: the lettering
comes from the site's own fonts.

| File | Makes |
| --- | --- |
| `textures.py` | Flat art used inside the scenes: chalkboard, eye chart, maze, rug, labels |
| `kit.py` | Shared materials, props and render settings |
| `room.py` → `room_finish.py` | The room, one picture per light, so the page can dim and color each light alone |
| `barn.py` → `barn_finish.py` | The barn in the pasture by day, dusk and night |
| `wall.py` → `wall_finish.py` | The lamp-lit wall behind each experiment, and a tile that repeats below it |
| `door.py`, `extras.py` | The big door, the views through the window, the shaft of light |
| `pip_figure.py` → `pip_finish.py` | Pip, in eight layers that move on their own |
| `pets.py` | Theo and Scout, cut out of their painting for the window |
| `swirl.mjs` | The O in the page title, drawn by the room's own shader |

`room.py` also writes `anchors.json` to the scratch folder: where each piece of
furniture ended up in the picture. If anything in the room moves, copy the new
numbers into `src/data/lab-room.json` so the buttons follow.
