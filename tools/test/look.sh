#!/bin/sh
# look.sh name "cam" ["js"]...: several views in one browser, tiled into .tools/shots/look.jpg
J="["; n=0; F=""; while [ $# -gt 0 ]; do [ $n -gt 0 ] && J="$J,"; J="$J{\"js\":\"$1\",\"wait\":${WAIT:-1400},\"out\":\"\$S/l$n.jpg\"}"; F="$F .tools/shots/l$n.jpg"; n=$((n+1)); shift; done; J="$J]"
READY=${READY:-'window.dev && dev.packs.busy===0 && dev.frames>90'} "$(dirname "$0")/s.sh" "$J" | grep -v "^shot\|^ \[" | cut -c1-600
magick montage $F -geometry ${GEO:-960x540}+4+4 -tile ${TILE:-2x} .tools/shots/look.jpg
