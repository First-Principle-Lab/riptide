// Exports what the Blender scripts need from the game's own geometry code: track frames, pylons, hull lines.
// With --check it writes nothing and fails if the track models were built from other frames than the physics uses now.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadMap } from '../test/env.ts';
import { TrackSet, profile, THICK, LIP_W } from '../../src/sim/track.ts';
import { TRACKS, REGIONS } from '../../src/sim/worlddef.ts';
import { pylons } from '../../src/sim/world.ts';
import { buildPath } from '../../src/sim/course.ts';
import { keelY, beam, chineY, gunwaleY, LB, LS, CG_AFT } from '../../src/sim/hull.ts';
const map = loadMap(),
  set = new TrackSet(TRACKS),
  r3 = (a: ArrayLike<number>, k = 1e4) => Array.from(a, v => Math.round(v * k) / k);
const P = pylons(
  set,
  map,
  REGIONS.map(r => buildPath(r.id, set)),
);
const tracks = set.tracks.map(t => ({
  id: t.id,
  region: t.def.region,
  n: t.n,
  ds: t.ds,
  lap: t.lap,
  p: r3(t.p, 1e3),
  t: r3(t.t),
  r: r3(t.r),
  u: r3(t.u),
  w: r3(t.w),
  half: r3(t.half),
  solid: Array.from(t.solid),
  boost: r3(t.boost),
  boosters: t.boosters,
  marks: t.marks,
  ground: Array.from({ length: t.n }, (_, i) => Math.round(map.ground(t.p[i * 3], t.p[i * 3 + 2]) * 100) / 100),
}));
const xs = Array.from({ length: 41 }, (_, i) => i / 20 - 1),
  hull = [];
for (let z = LB; z <= LS + 1e-6; z += (LS - LB) / 24)
  hull.push([z - CG_AFT, keelY(z), beam(z), chineY(z), gunwaleY(z)].map(v => Math.round(v * 1e4) / 1e4));
const pyl = P.map(p => ({ ...p, ground: map.ground(p.x, p.z) })),
  stamp = createHash('sha256')
    .update(JSON.stringify([tracks, pyl]))
    .digest('hex');
if (process.argv.includes('--check')) {
  const same = readFileSync('tools/bake/tracks.stamp', 'utf8').trim() === stamp;
  console.log(same ? 'PASS: the track models match the physics' : 'FAIL: run frames.ts and tracks.py, the track models are out of date');
  process.exit(same ? 0 : 1);
}
mkdirSync('.tools/bake', { recursive: true });
writeFileSync(
  '.tools/bake/frames.json',
  JSON.stringify({
    stamp,
    tracks,
    pylons: pyl,
    hull,
    prof: { THICK, LIP_W, xs, flat5: xs.map(x => profile(x * 4.5, 4.5, 0)) },
  }),
);
console.log(tracks.length, 'tracks', P.length, 'pylons', tracks.reduce((s, t) => s + t.n * t.ds, 0) | 0, 'm');
