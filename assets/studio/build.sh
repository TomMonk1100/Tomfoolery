#!/bin/bash
# Makes the site's own artwork. See README.md.
#   ./build.sh               everything, about an hour and a half on four cores
#   ./build.sh lab           one set: places, lab, props, drivein, home or heights
#   ./build.sh lab draft     small and grainy, to check a change
set -euo pipefail
cd "$(dirname "$0")"
export LAB_WORK="${LAB_WORK:-/tmp/lab}"
py="${PYTHON:-python3}"
sets="${1:-places lab props drivein home heights}"
[ "${2:-}" = draft ] && draft=1 || draft=
f="$LAB_WORK/final"

# render <script> <what> <width> <samples>
render() {
  local w=$3 spp=$4
  [ -z "$draft" ] || { w=$((w / 5)); spp=4; }
  "$py" "$1.py" -- what="$2" w="$w" spp="$spp"
}

places() { # the painted places behind every title; needs the dev server running
  node plates.mjs
  "$py" land.py
  "$py" crown.py
  "$py" shapes.py
  "$py" bridge_out.py
}

lab() {
  local room=2304 barn=1500 wall=1920 pip=520 door=900 q=44
  [ -z "$draft" ] || { room=480 barn=300 wall=320 pip=160 door=200 q=4; }
  "$py" textures.py
  for part in body eyes leafL leafR arm armL foot footL; do "$py" pip_figure.py -- part=$part w=$pip spp=$q; done
  for light in warm window machine jars; do "$py" room.py -- group=$light w=$room spp=$q out="$f/$light.exr"; done
  for time in day dusk night; do "$py" barn.py -- time=$time w=$barn spp=$q out="$f/barn-$time.exr"; done
  "$py" wall.py -- w=$wall spp=$q out="$f/wall.exr"
  "$py" door.py -- w=$door spp=$q
  local out="${LAB_OUT:-../../public/images/lab}"
  "$py" pip_finish.py
  "$py" room_finish.py "$f" "$out"
  "$py" barn_finish.py "$f" "$out" barn-
  "$py" wall_finish.py
  "$py" extras.py
  "$py" pets.py
}

props() { # round letters, the red car, the wooden table, picture frames, the pets in the yard
  "$py" sky_rounds.py
  for what in tire stone clock; do "$py" rounds.py -- what=$what; done
  "$py" car.py -- w=720
  "$py" rounds_finish.py
  render table table 1920 14
  render table pencil 1300 24
  "$py" table_finish.py
  for what in gold walnut black; do render frames $what 720 20; done
  "$py" frames_finish.py
  "$py" pets.py
  "$py" yard.py
}

drivein() { # Moon Lander's page, and the road works on the 404
  render drivein truck 760 40
  render drivein wagon 700 40
  render drivein coupe 640 40
  render drivein speaker 220 40
  render drivein frame-a 720 40
  render drivein frame-b 720 40
  render drivein legs 1200 40
  render roadwork barricade 960 40
  render roadwork cone 260 40
  "$py" props_finish.py
}

home() { # the giant mug, the Moon and its ship, the Earths, the tumbleweed
  render mug mug 1100 44
  render mug coffee 1100 24
  render moon ground 1920 36
  render moon ship 760 56
  "$py" home_finish.py
  "$py" earth.py
  "$py" tumbleweed.py
}

heights() { # everybody and everything on the height page
  ./people.sh
  for what in tom wave you you-blue you-plum mug penguin fridge door stop hoop giraffe windmill saturn goliath cart letter watchtower covenant boaz image; do
    render heights $what 1200 48
  done
  render heights ark 2400 32
  "$py" heights_finish.py
}

for set in $sets; do "$set"; done
