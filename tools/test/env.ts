import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { WorldMap } from '../../src/sim/worldmap.ts';
export const loadMap = () =>
  new WorldMap(
    gunzipSync(readFileSync('public/data/height.bin')),
    gunzipSync(readFileSync('public/data/aux.bin')),
    JSON.parse(readFileSync('public/data/world.json', 'utf8')).phaseMax,
  );
