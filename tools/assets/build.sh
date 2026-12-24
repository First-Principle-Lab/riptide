#!/bin/sh
# Rebuilds everything in public/ except the web font and the loading picture, from scripts: terrain, texture atlases, models, tracks and riders. Run tools/setup.sh first.
set -e; cd "$(dirname "$0")/../.."; B="sh tools/blender/run.sh"
node tools/bake/world.ts                     # height, shelter and swell fields -> public/data
node tools/bake/frames.ts                    # track frames and hull lines for Blender -> .tools/bake
python3 tools/assets/models.py               # downloads the photoscanned plants and rocks -> .tools/ph (about 800 MB)
$B atlas.py & $B crowd.py & wait             # leaf cards -> .tools/tex, spectators -> .tools/scan
$B scan.py                                   # scans to leaf sprays, tree shapes and light rocks -> .tools/tex, .tools/scan
.tools/blender/4.5/python/bin/python3.11 tools/assets/textures.py   # downloads the Poly Haven sources, writes public/tex
$B tracks.py & $B skis.py & $B riders.py girl & $B riders.py boy & wait
for s in "common cove flora" "mangrove neon cinder" "storm frost skyrig"; do for k in $s; do $B $k.py & done; wait; done
