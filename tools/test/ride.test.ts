// One craft, one track, one pass. Usage: node ride.test.ts <track> [v]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { REGION_IDS } from '../../src/sim/worlddef.ts';
import type { Track } from '../../src/sim/track.ts';
import { qrot } from '../../src/core/math.ts';
const W = new World(loadMap(), +(process.env.SEED ?? 5));
W.progress.unlocked = [...REGION_IDS];
const t = W.tracks.byId(process.argv[2]) as Track,
  v = process.argv[3] === 'v',
  r = t.def.region as 'cove';
W.region = r;
const P = W.paths[r],
  tid = W.tracks.tracks.indexOf(t);
let i = P.track.indexOf(tid) as number;
i = (i - 14 + P.n) % P.n;
W.crafts.slice(1).forEach(c => (c.ghostly = true));
W.aiRegion = r;
const k3 = i * 3,
  j3 = ((i + 3) % P.n) * 3,
  yaw = Math.atan2(P.p[j3] - P.p[k3], -(P.p[j3 + 2] - P.p[k3 + 2]));
W.teleport(P.p[k3], 0.2, P.p[k3 + 2], yaw, 12);
W.startAuto(r, i);
const log: string[] = [];
let res = 'timeout',
  max = 0;
const f = (x: number, d = 1) => x.toFixed(d);
for (let k = 0; k < 120 * 170; k++) {
  W.step(noInput());
  W.crafts.slice(1).forEach(c => (c.ghostly = true));
  const c = W.player;
  if (c.trackId === tid) max = Math.max(max, c.trackI);
  if (k % 6 === 0) {
    const q = c.trackI * 3,
      o = c.hullOrigin(),
      d = [o[0] - t.p[q], o[1] - t.p[q + 1], o[2] - t.p[q + 2]],
      dt = (a: Float64Array, b: number[]) => a[q] * b[0] + a[q + 1] * b[1] + a[q + 2] * b[2],
      up = qrot(c.q, [0, 1, 0]),
      fw = qrot(c.q, [0, 0, -1]);
    log.push(
      `${f(k / 120)} i${c.trackI} v${f(c.speed)} side ${f(dt(t.r, d))} h ${f(dt(t.u, d), 2)} upN ${f(dt(t.u, up), 2)} hd ${f(Math.atan2(dt(t.r, fw), dt(t.t, fw)) * 57.3, 0)} ${c.onTrack ? 'on' : c.airborne ? 'AIR' : 'wet' + f(c.wet, 2)} thr ${f(W.ais.length ? (W as any).autoAi.input.throttle : 0, 2)}/${f((W as any).autoAi.input.brake)} st ${f((W as any).autoAi.input.steer)} g ${f(c.gforce)}`,
    );
  }
  for (const e of c.events)
    if (v && e.type !== 'booster') log.push('   ## ' + e.type + ' ' + f(e.v) + ' ' + (e.grade ?? '') + ' ' + f((e.angle ?? 0) * 57.3));
  if (!c.riderOn) {
    res = 'WIPE';
    break;
  }
  if ((W as any).autoAi.resets) {
    res = 'RESET';
    break;
  }
  if (max >= t.n - 6 && !c.onTrack && !c.airborne) {
    res = 'COMPLETED';
    break;
  }
}
console.log(t.id.padEnd(11), res, 'reached', max, '/', t.n, 'at t', f(W.t), 'speed', f(W.player.speed));
if (v) console.log(log.slice(-+(process.argv[4] ?? 26)).join('\n'));
