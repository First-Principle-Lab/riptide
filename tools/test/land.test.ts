// Launch over open water and watch the landing. Usage: node land.test.ts <vh> <vy> <pitchDeg> <rollDeg> [wind] [v]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { qaxis, qmul, qrot } from '../../src/core/math.ts';
const map = loadMap(),
  v = process.argv.includes('v');
let bad = 0,
  n = 0;
const rows: string[] = [];
const one = (vh: number, vy: number, pit: number, roll: number, yawOff: number, log: boolean) => {
  const W = new World(map, 3);
  W.weather.override = { speed: 5, dir: 1.3 };
  W.reset(3);
  W.parkAis = () => {};
  W.crafts.slice(1).forEach(c => (c.ghostly = true));
  W.teleport(260, 9, 1000, 0, 0);
  const c = W.player,
    D = Math.PI / 180;
  let q = qmul(qaxis([0, 1, 0], -yawOff * D), qmul(qaxis([1, 0, 0], pit * D), qaxis([0, 0, 1], -roll * D)));
  c.place([260, 6, 1000], q, [0, vy, -vh]);
  const inp = noInput();
  inp.throttle = 1;
  let wiped = false,
    grade = '',
    mt = 0,
    hops = 0;
  c.invuln = 0;
  for (let k = 0; k < 120 * 6; k++) {
    W.step(inp);
    for (const e of c.events) {
      if (e.type === 'wipeout') wiped = true;
      if (e.type === 'land') {
        grade += (e as any).grade[0] + `(${e.v.toFixed(0)},${((e as any).angle * 57).toFixed(0)}°,${(e as any).air.toFixed(1)}s) `;
        hops++;
      }
    }
    if (wiped) break;
    const u = qrot(c.q, [0, 1, 0]);
    if (hops) mt = Math.max(mt, Math.acos(u[1]) / D);
    if (log && k % 6 === 0) {
      const f = qrot(c.q, [0, 0, -1]),
        r = qrot(c.q, [1, 0, 0]);
      console.log(
        (k / 120).toFixed(2),
        'y',
        c.hullOrigin()[1].toFixed(2),
        'v',
        c.fwd.toFixed(1),
        'vy',
        c.vel[1].toFixed(1),
        'pitch',
        (Math.asin(f[1]) / D).toFixed(0),
        'roll',
        (Math.asin(-r[1]) / D).toFixed(0),
        'wet',
        c.wet.toFixed(2),
        'g',
        c.gforce.toFixed(1),
        c.airborne ? 'AIR' : '',
      );
    }
  }
  n++;
  if (wiped) bad++;
  return `vh${vh} vy${vy} pitch${pit} roll${roll} yaw${yawOff} -> ${wiped ? 'WIPE' : 'ok'} ${grade} max tilt ${mt.toFixed(0)}`;
};
if (v) {
  const [a, b, p, r] = process.argv.slice(2, 6).map(Number);
  console.log(one(a, b, p, r, 0, true));
} else {
  for (const [vh, vy] of [
    [15, 5],
    [25, 8],
    [28, 11],
    [34, 12],
  ])
    for (const [p, r, y] of [
      [20, 0, 0],
      [0, 0, 0],
      [-15, 0, 0],
      [-30, 0, 0],
      [10, 20, 0],
      [10, 0, 20],
      [30, 0, 0],
    ])
      rows.push(one(vh, vy, p, r, y, false));
  console.log(rows.join('\n'));
  console.log(`${bad ? 'FAIL' : 'PASS'}: ${bad} wipeouts of ${n} reasonable landings`);
  process.exit(bad ? 1 : 0);
}
