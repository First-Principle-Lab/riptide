// The wake's own height (both grids, without swell) at several distances from a craft that rides past, and what it does to a parked one.
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput, TUNE } from '../../src/sim/craft.ts';
import { qyaw } from '../../src/core/math.ts';
if (process.argv[2]) Object.assign(TUNE, JSON.parse(process.argv[2]));
const map = loadMap();
for (const [v, thr] of [
  [8, 0.35],
  [15, 0.9],
  [28, 1],
]) {
  const w = new World(map, 3);
  w.weather.override = { speed: 0, dir: 1.2 };
  w.reset(3);
  (w as unknown as { parkAis(): void }).parkAis = () => {};
  w.ais.forEach((a, i) => {
    a.craft.ghostly = i > 0;
    a.hold = true;
  });
  w.teleport(-34, 0.3, 1510, 0, v);
  const o = w.ais[0].craft;
  o.place([-40, 0.15, 1450], qyaw(0));
  const ds = [2, 4, 6, 10, 16, 24],
    lo = ds.map(() => 9),
    hi = ds.map(() => -9),
    inp = noInput();
  inp.throttle = thr;
  let yl = 9,
    yh = -9,
    base = 0;
  for (let i = 0; i < 120 * 12; i++) {
    w.step(inp);
    const P = w.player;
    if (Math.abs(P.pos[0] + 34) > 0.5) inp.steer = -Math.sign(P.pos[0] + 34) * 0.05;
    else inp.steer = 0;
    if (i === 30) base = o.hullOrigin()[1];
    if (i > 60) {
      const y = o.hullOrigin()[1];
      yl = Math.min(yl, y);
      yh = Math.max(yh, y);
    }
    ds.forEach((d, k) => {
      w.water.fine.sample(-34 + d, 1450);
      w.water.coarse.sample(-34 + d, 1450);
      const h = w.water.fine.hh + w.water.coarse.hh;
      lo[k] = Math.min(lo[k], h);
      hi[k] = Math.max(hi[k], h);
    });
  }
  console.log(
    `${v} m/s: ` +
      ds.map((d, k) => `${d} m ${(lo[k] * 100).toFixed(0)}..${(hi[k] * 100).toFixed(0)}`).join('  ') +
      ` cm | parked craft at 6 m ${(100 * (yl - 0.16)).toFixed(0)}..${(100 * (yh - 0.16)).toFixed(0)} cm`,
  );
  void base;
}
