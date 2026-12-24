// Replay a race and print what each craft did in the seconds before a wipeout. Usage: node wipe.test.ts <region> <craft> <skip>
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { REGION_IDS, type RegionId } from '../../src/sim/worlddef.ts';
import { qrot } from '../../src/core/math.ts';
const id = process.argv[2] as RegionId,
  ci = +process.argv[3],
  skip = +(process.argv[4] ?? 0),
  W = new World(loadMap(), 5);
W.progress.unlocked = [...REGION_IDS];
W.startRun('race', id);
W.startAuto(id, W.run!.idx);
const D = 180 / Math.PI;
let log: string[] = [],
  n = 0;
for (let k = 0; k < 120 * 130; k++) {
  W.step(noInput());
  const c = W.crafts[ci],
    f = qrot(c.q, [0, 0, -1]),
    r = qrot(c.q, [1, 0, 0]),
    u = qrot(c.q, [0, 1, 0]),
    a = ci ? W.ais[ci - 1] : (W as any).autoAi;
  if (k % 9 === 0)
    log.push(
      `${(k / 120).toFixed(2)} y${c.hullOrigin()[1].toFixed(2)} v${c.fwd.toFixed(1)} vy${c.vel[1].toFixed(1)} pitch${(Math.asin(f[1]) * D).toFixed(0)} roll${(Math.atan2(-r[1], u[1]) * D).toFixed(0)} wet${c.wet.toFixed(2)} wh${c.waterY.toFixed(2)} g${c.gforce.toFixed(1)} st${a.input.steer.toFixed(1)} ly${a.input.leanY.toFixed(1)} ${c.airborne ? 'AIR' : c.onTrack ? 'DECK' : ''} trk${c.trackId}:${c.trackI}`,
    );
  if (log.length > 46) log.shift();
  for (const e of c.events) {
    if (e.type !== 'takeoff') log.push('  ## ' + e.type + ' ' + e.v.toFixed(1));
    if (e.type === 'wipeout' && n++ >= skip) {
      console.log(log.join('\n'));
      process.exit(0);
    }
  }
}
