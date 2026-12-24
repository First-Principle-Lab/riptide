// Can every region be reached by riding there? One lap of the map with ordinary controls, no teleports. Usage: node tools/test/travel.test.ts [seed]
// WHY=1 also prints what happened before each wipeout.
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { REGIONS, type RegionId } from '../../src/sim/worlddef.ts';
import { noInput } from '../../src/sim/craft.ts';
// @ts-expect-error plain JS, shared with the browser
import { makeRider } from './rider.mjs';
const W = new World(loadMap(), +(process.argv[2] ?? 7)),
  order: RegionId[] = ['mangrove', 'storm', 'sky', 'neon', 'cinder', 'frost', 'storm', 'mangrove', 'cove', 'neon', 'cove'],
  s = W.player,
  trail: string[] = [];
let bad = 0,
  all = 0;
for (const r of REGIONS) {
  if (!W.progress.unlocked.includes(r.id)) W.progress.unlocked.push(r.id);
  W.opening[r.id] = -60;
}
W.teleport(-40, 0.3, 1600, 0, 0);
for (let i = 0; i < 240; i++) W.step(noInput());
const R = makeRider(
  W,
  (x: number, z: number) => W.col.solidAt(x, z),
  Object.fromEntries(REGIONS.map(r => [r.id, { x: r.spawn[0], z: r.spawn[1] }])),
);
R.recover = () => {
  console.log(`   stuck at ${s.pos[0].toFixed(0)}, ${s.pos[2].toFixed(0)} aiming ${R.input.aim.map((v: number) => v.toFixed(0))}`);
  W.recover();
};
for (const g of order) {
  const q = REGIONS.find(r => r.id === g)!,
    a = W.t,
    h = R.helped,
    from = [s.pos[0], s.pos[2]];
  let top = 0,
    wipes = 0,
    near = 1e9;
  while (W.t - a < 200 && near >= 70) {
    const n = R.steer(g, W.t);
    for (let i = 0; i < 6; i++) {
      W.step(n);
      for (const e of s.events) {
        if (process.env.WHY && e.type !== 'booster') {
          trail.push(
            `${W.t.toFixed(2)} ${e.type} v${e.v.toFixed(1)}${e.air ? ` air ${e.air.toFixed(2)}` : ''}${e.angle ? ` tilt ${e.angle.toFixed(2)}` : ''} at ${e.pos.map((v: number) => v.toFixed(0))} ${(s.speed * 3.6).toFixed(0)} km/h`,
          );
          if (trail.length > 7) trail.shift();
        }
        if (e.type === 'wipeout') {
          wipes++;
          if (process.env.WHY) console.log('  ', trail.splice(0).join('\n      '));
        }
      }
    }
    top = Math.max(top, s.speed);
    near = Math.hypot(q.spawn[0] - s.pos[0], q.spawn[1] - s.pos[2]);
  }
  const ok = near < 70;
  if (!ok) bad++;
  all += wipes;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${g.padEnd(9)} ${Math.hypot(q.spawn[0] - from[0], q.spawn[1] - from[1]).toFixed(0)} m apart, ${(W.t - a).toFixed(0)} s, top ${(top * 3.6).toFixed(0)} km/h, wipeouts ${wipes}, recovered ${R.helped - h}, now in ${W.region}`,
  );
}
console.log(`${W.t.toFixed(0)} s, ${all} wipeouts\n${bad ? 'FAIL' : 'PASS'}`);
