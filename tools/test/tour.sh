#!/bin/sh
# tour.sh out "hour|kind x,y,z,yaw,pitch[,fov]" ... : views of the finished world through the real game, tiled into .tools/shots/<out>.jpg
O=$1; shift; n=0; F=""; set -- "$@"; A=""; for v in "$@"; do h=${v%% *}; c=${v#* }; hr=${h%%|*}; k=${h#*|}; [ "$k" = "$h" ] && k=clear; f="$O-$n"; F="$F .tools/shots/$f.jpg"; A="$A 'eval game.peek=[$c]; __bench.setWeather(\"$k\",$hr); game.W.teleport(game.peek[0]+Math.sin(game.peek[3])*14, 0.3, game.peek[2]-Math.cos(game.peek[3])*14, game.peek[3], 0); undefined' 'wait ${WAIT:-1.6}' 'shot $f'"; n=$((n+1)); done
SIZE=${SIZE:-"W=1600 H=900"}; eval "env $SIZE URL_='http://localhost:5199/?bench=1' node tools/test/play.mjs 'until 30 game.scenery.done===1 && game.scenery.packs.busy===0' 'eval document.getElementById(\"ui\").style.display=\"none\"; undefined' 'wait 1' $A" | cut -c1-500
magick montage $F -geometry ${GEO:-960x540}+4+4 -tile ${TILE:-2x} .tools/shots/$O.jpg
