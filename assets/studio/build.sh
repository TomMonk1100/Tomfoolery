#!/bin/bash
# Renders every picture used in Pip's lab. See README.md.
#   ./build.sh          the real thing, about 45 minutes on four cores
#   ./build.sh draft    small and grainy, about two minutes, to check a change
set -euo pipefail
cd "$(dirname "$0")"
export LAB_WORK="${LAB_WORK:-/tmp/lab}"
py="${PYTHON:-python3}"
if [ "${1:-}" = draft ]; then room=480; barn=300; wall=320; pip=160; door=200; q=4; else room=2304; barn=1500; wall=1920; pip=520; door=900; q=44; fi
f="$LAB_WORK/final"

"$py" textures.py
for part in body eyes leafL leafR arm armL foot footL; do "$py" pip_figure.py -- part=$part w=$pip spp=$q; done
for light in warm window machine jars; do "$py" room.py -- group=$light w=$room spp=$q out="$f/$light.exr"; done
for time in day dusk night; do "$py" barn.py -- time=$time w=$barn spp=$q out="$f/barn-$time.exr"; done
"$py" wall.py -- w=$wall spp=$q out="$f/wall.exr"
"$py" door.py -- w=$door spp=$q

out="${LAB_OUT:-../../public/images/lab}"
"$py" pip_finish.py
"$py" room_finish.py "$f" "$out"
"$py" barn_finish.py "$f" "$out" barn-
"$py" wall_finish.py
"$py" extras.py
"$py" pets.py
