#!/bin/sh
# All seven stunt tracks at once, one process each. Prints the last lines of each run.
d=$(mktemp -d); n=${1:-9}
for r in flume canopy skyway caldera wreckpipe luge skycircuit; do timeout 100 node tools/test/ride.test.ts $r v $n > $d/$r 2>&1 & done; wait
for r in flume canopy skyway caldera wreckpipe luge skycircuit; do if [ "$2" = q ]; then head -1 $d/$r; else grep -q COMPLETED $d/$r && head -1 $d/$r || cat $d/$r; fi; done; rm -r $d
