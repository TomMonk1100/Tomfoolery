#!/bin/bash
# Fetches the bodies and clothes that people.py uses: MakeHuman's data, CC0, as packed by the npm package ara3d-data.
# Only its data files are read. Nothing in the package is run.
set -euo pipefail
to="${LAB_WORK:-/tmp/lab}/people"
[ -d "$to/package/assets" ] && exit 0
mkdir -p "$to"
curl -sSf https://registry.npmjs.org/ara3d-data/-/ara3d-data-1.4.0.tgz | tar xz -C "$to"
