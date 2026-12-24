#!/bin/sh
# run.sh script.py [args...]: headless Blender with the pinned portable build
D=$(dirname "$0"); exec "$D/../../.tools/blender/blender" -b --factory-startup --python-exit-code 1 --python "$D/$1" -- $(shift; echo "$@") 2>&1 | grep -v "^Blender \|^$\|Read prefs\|Blender quit"
