// A craft at rest on calm water must come to rest, and stay where it is.
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
const w = new World(loadMap(), 3);
w.weather.override = { speed: +(process.argv[2] ?? 0), dir: 1.2 };
w.reset(3);
w.ais.forEach(a => {
  a.craft.ghostly = true;
});
w.aiRegion = 'sea' as never;
(w as unknown as { parkAis(): void }).parkAis = () => {};
w.teleport(-34, 0.3, 1510, 0, 0);
const P = w.player;
const out: string[] = [];
for (let s = 0; s < 20; s++) {
  let lo = 9,
    hi = -9,
    wl = 9,
    wh = -9;
  for (let i = 0; i < 120; i++) {
    w.step(noInput());
    const y = P.hullOrigin()[1];
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
    const h = w.water.near(P.pos[0], P.pos[2]);
    wl = Math.min(wl, h);
    wh = Math.max(wh, h);
  }
  out.push(
    `${s + 1}s hull ${lo.toFixed(3)}..${hi.toFixed(3)} water ${wl.toFixed(3)}..${wh.toFixed(3)} at ${(P.pos[0] + 34).toFixed(2)},${(P.pos[2] - 1510).toFixed(2)} v ${P.speed.toFixed(2)}`,
  );
}
console.log(out.join('\n'));
