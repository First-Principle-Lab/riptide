// Rides one stunt track from the water in front of it to the water behind it, with each ski, in calm air and in strong wind from
// four sides, using the same controls a player has. Prints where any run was lost.
//   node tools/test/rideall.test.ts <region> [ski] [wind,wind,...]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { SKIS } from '../../src/sim/hull.ts';
import type { RegionId } from '../../src/sim/worlddef.ts';
const r = (process.argv[2] ?? 'cove') as RegionId,
  only = process.argv[3],
  winds = (process.argv[4] ?? '1,6,11').split(',').map(Number),
  W = new World(loadMap(), 3),
  PT = W.paths[r];
let a = -1,
  b = 0;
for (let i = 0; i < PT.n; i++)
  if (PT.track[i] >= 0) {
    if (a < 0) a = i;
    b = i;
  }
let bad = 0,
  n = 0;
const times: number[] = [];
for (const ski of [0, 1, 2]) {
  if (only && +only !== ski) continue;
  for (const wind of winds)
    for (const dir of wind < 3 ? [0] : [0, 1.57, 3.14, 4.71]) {
      W.weather.override = { speed: wind, dir };
      W.reset(3 + n);
      for (const q of ['mangrove', 'neon', 'cinder', 'storm', 'frost', 'sky'] as const) W.open(q);
      W.player.spec = SKIS[ski];
      n++;
      W.startRun('trial', r);
      const A = W.startAuto(r),
        s0 = (a - 26 + PT.n) % PT.n,
        k = s0 * 3,
        p = PT.p,
        k2 = ((s0 + 1) % PT.n) * 3;
      A.start(PT, s0);
      W.run!.idx = s0; // the course is joined just before the track
      W.teleport(p[k], p[k + 1] < 2 ? 0.4 : p[k + 1] + 0.8, p[k + 2], Math.atan2(p[k2] - p[k], -(p[k2 + 2] - p[k + 2])), 24);
      let end = '',
        t = 0,
        hi = 0,
        on = false,
        deep = 0;
      for (; t < 170 && !end; t += 1 / 120) {
        W.step(noInput());
        const c = W.player;
        if (c.onTrack && c.pos[1] > 3) {
          on = true;
          hi = Math.max(hi, A.i);
        }
        if (c.events.some(e => e.type === 'wipeout')) end = `wipeout at ${A.i - a} of ${b - a}, ${c.pos.map(x => x.toFixed(0)).join(',')}`;
        else if (on && (hi - A.i > 600 || (A.i > b && !c.airborne))) end = 'ok';
        else if (on && !c.onTrack && !c.airborne && c.pos[1] < 2 && A.i > a && A.i < b - 4) {
          if ((deep += 1 / 120) > 0.4) end = `fell off at ${A.i - a} of ${b - a}, ${c.pos.map(x => x.toFixed(0)).join(',')}`;
        } else deep = 0;
      }
      if (end === 'ok') times.push(t);
      else {
        bad++;
        console.log(`  ${r} ski ${ski} wind ${wind} from ${dir}: ${end || 'timeout at ' + (A.i - a)}`);
      }
    }
}
console.log(
  `${bad ? 'FAIL' : 'ok  '} ${r}: ${n - bad} of ${n} runs completed, ${Math.min(...times).toFixed(1)} to ${Math.max(...times).toFixed(1)} s`,
);
process.exit(bad ? 1 : 0);
