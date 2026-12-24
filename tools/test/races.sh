#!/bin/sh
# Every region's race, one lap (LAPS=n for more), one process each, then a digest.
d=$(mktemp -d); for r in cove mangrove neon cinder storm frost; do LAPS=${LAPS:-1} timeout 110 node tools/test/race.test.ts $r > $d/$r 2>&1 & done; wait
for r in cove mangrove neon cinder storm frost; do cat $d/$r; done; rm -r $d
