// A tour of all seven regions: 45 seconds of autopilot on each course, then a rider on the ordinary controls crosses open water to the next region.
// This is the soak test's route without a browser. It catches riders that get stuck, bad rescues and any craft state that stops being a number.
// node tools/test/tour.test.ts [seed] [control updates per second]
import { World } from '../../src/sim/world.ts';
import { REGIONS } from '../../src/sim/worlddef.ts';
import { noInput } from '../../src/sim/craft.ts';
import { loadMap } from './env.ts';
// @ts-expect-error plain JavaScript, shared with the browser tests
import { makeRider } from './rider.mjs';

const seed = +(process.argv[2] ?? 1),
  hz = +(process.argv[3] ?? 20);
const W = new World(loadMap(), seed),
  s = W.player;
for (const r of REGIONS) {
  if (!W.progress.unlocked.includes(r.id)) W.progress.unlocked.push(r.id);
  W.opening[r.id] = -60; // gates already fully open
}
W.teleport(-40, 0.3, 1600, 0, 0);
for (let i = 0; i < 240; i++) W.step(noInput());

const places = Object.fromEntries(REGIONS.map((r: any) => [r.id, { x: r.spawn[0], z: r.spawn[1] }])) as any;
const rider = makeRider(W, (x: number, z: number) => W.col.solidAt(x, z), places);
let rescues = 0,
  failed = 0;
rider.recover = () => {
  rescues++;
  W.recover();
};

const order = ['cove', 'mangrove', 'storm', 'sky', 'neon', 'cinder', 'frost'];
W.startAuto('cove', W.startIndex(W.paths.cove));
for (let k = 0; k < order.length; k++) {
  const t0 = W.t;
  while (W.t - t0 < 45 || ((s.onTrack || s.airborne) && W.t - t0 < 240)) W.step(noInput());
  W.stopAuto();
  const to = order[(k + 1) % order.length],
    start = W.t,
    trail = [`from ${s.pos.map((v: number) => v.toFixed(0))}`];
  let near = 1e9,
    wipeouts = 0,
    input = noInput(),
    next = 0;
  while (W.t - start < 200 && near >= 70) {
    if (W.t >= next) {
      input = rider.steer(to, W.t);
      next = W.t + 1 / hz;
    }
    W.step(input);
    if (W.tick % 600 === 0)
      trail.push(`${s.pos.map((v: number) => v.toFixed(0))} ${(s.speed * 3.6).toFixed(0)} km/h${s.riderOn ? '' : ' rider off'}`);
    for (const e of s.events) if (e.type === 'wipeout') wipeouts++;
    near = Math.hypot(places[to].x - s.pos[0], places[to].z - s.pos[2]);
  }
  const ok = near < 70;
  console.log(`${ok ? 'ok  ' : 'FAIL'} to ${to.padEnd(8)} ${(W.t - start).toFixed(0).padStart(3)} s, wipeouts ${wipeouts}`);
  if (!ok) {
    failed++;
    console.log('    ' + trail.join('\n    '));
    W.teleport(places[to].x, 0.3, places[to].z, 0, 0);
  }
  W.startAuto(to as any, W.startIndex(W.paths[to as 'cove']));
}
console.log(`${failed ? 'FAIL' : 'PASS'}: seed ${seed}, ${order.length - failed} of ${order.length} crossings, rescues ${rescues}`);
process.exit(failed ? 1 : 0);
