// Ordinary riding at full speed along the open water of the courses, mostly in Storm Shelf's swell. The craft may be thrown by a collision or a long jump, but hardly ever for no visible reason.
//   node tools/test/cruise.test.ts [first seed] [minutes] [wind]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { SKIS } from '../../src/sim/hull.ts';
const [first, count, wind] = [+(process.argv[2] ?? 1), +(process.argv[3] ?? 14), +(process.argv[4] ?? 7)],
  map = loadMap(),
  ids = ['storm', 'cove', 'storm', 'frost'] as const;
let falls = 0,
  hits = 0,
  long = 0;
const at: string[] = [];
for (let s = first; s < first + count; s++) {
  const id = ids[s % ids.length],
    W = new World(map, s);
  W.reset(s);
  W.progress.unlocked = ['cove', 'mangrove', 'neon', 'cinder', 'storm', 'frost', 'sky'];
  (W as unknown as { parkAis(): void }).parkAis = () => {};
  for (const a of W.ais) a.craft.ghostly = true;
  W.weather.force = 'clear';
  W.weather.override = { speed: wind, dir: s * 1.3 };
  W.weather.step(0, 60, s, id);
  const P = W.player,
    p = W.paths[id];
  P.spec = SKIS[s % 3];
  let i = (W.startIndex(p) + ((s * 137) % 200)) % p.n;
  while (p.track[i] >= 0) i = (i + 1) % p.n;
  const a = i * 3,
    b = ((i + 2) % p.n) * 3;
  W.teleport(p.p[a], 0.3, p.p[a + 2], Math.atan2(p.p[b] - p.p[a], p.p[a + 2] - p.p[b + 2]), 24);
  W.startAuto(id, i);
  let was = true,
    touched = -9,
    air = 0;
  for (let k = 0; k < 120 * 60; k++) {
    W.step(noInput());
    const t = k / 120;
    if (P.onTrack || W.col.hits.some(h => h.craft === 0) || P.events.some(e => e.type === 'hit') || Math.hypot(P.cur[0], P.cur[2]) > 2)
      touched = t;
    if (P.airborne) air = P.airTime;
    if (was && !P.riderOn) {
      if (t - touched < 1.5) hits++;
      else if (air > 1.1) long++;
      else {
        falls++;
        at.push(`${id} seed ${s} at ${t.toFixed(0)} s`);
      }
    }
    was = P.riderOn;
  }
}
console.log(
  `${falls > 1 ? 'FAIL' : 'PASS'} ${falls} falls without a cause in ${count} min at ${wind} m/s (${hits} after a collision, ${long} after a long jump) ${at.join(', ')}`,
);
process.exit(falls > 1 ? 1 : 0);
