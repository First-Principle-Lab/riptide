// A player on full throttle who holds A and D at random, in open water: the craft must not roll over unless it hits something or takes a second-long jump into a spin. node upright.test.ts [first seed] [seeds] [wind]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { Rng } from '../../src/core/math.ts';
const map = loadMap(),
  [first, count, wind] = [+(process.argv[2] ?? 0), +(process.argv[3] ?? 6), +(process.argv[4] ?? 4)];
let rolls = 0,
  hits = 0;
for (let s = first; s < first + count; s++) {
  const W = new World(map, s + 1);
  W.reset(s + 1);
  (W as unknown as { parkAis(): void }).parkAis = () => {};
  for (const a of W.ais) a.craft.ghostly = true;
  W.weather.force = 'clear';
  W.weather.override = { speed: wind, dir: 1 };
  const r = new Rng(s * 77 + 5),
    P = W.player;
  W.teleport(-1200, 0.3, 500, r.range(0, 6.28), 24);
  let steer = 0,
    until = 0,
    was = true,
    air = 0;
  for (let k = 0; k < 120 * 40; k++) {
    if (k / 120 > until) {
      steer = [0, 0, 1, -1, 1, -1][Math.floor(r.range(0, 6))];
      until = k / 120 + r.range(0.2, 2.2);
    }
    const i = noInput();
    i.throttle = 1;
    i.steer = steer;
    i.boost = P.boost > 0.3 && r.range(0, 1) > 0.5;
    const v = P.speed;
    if (P.airborne) air = P.airTime;
    else if (air > 1.1) air = Math.max(1.1, air - 0.01);
    else air = 0;
    W.step(i);
    if (!P.riderOn && was) {
      // thrown by a collision: solid ground or a structure close by took the speed in one step, or the rip current of a locked region
      const o = P.hullOrigin(),
        solid = v - P.speed > 3 || Math.hypot(P.cur[0], P.cur[2]) > 3 || map.ground(o[0], o[2]) > -1.5 || air > 1.1;
      if (solid) hits++;
      else {
        rolls++;
        console.log(`seed ${s}: rolled over at ${(k / 120).toFixed(1)} s, ${(v * 3.6).toFixed(0)} km/h, at ${o.map(q => q.toFixed(0))}`);
      }
    }
    was = P.riderOn;
  }
}
console.log(`${rolls ? 'FAIL' : 'PASS'} wind ${wind}: ${count * 40} s, rolled over ${rolls}, hit something or spun ${hits}`);
process.exitCode = rolls ? 1 : 0;
