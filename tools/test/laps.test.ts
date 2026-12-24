// Nobody gains or loses a lap by being put back over the line. node laps.test.ts <region>
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { REGION_IDS } from '../../src/sim/worlddef.ts';
const id = (process.argv[2] ?? 'cove') as (typeof REGION_IDS)[number];
const W = new World(loadMap(), 5) as any;
W.progress.unlocked = [...REGION_IDS];
W.startRun('race', id);
W.startAuto(id, W.run.idx);
const P = W.paths[id],
  st = W.startIndex(P),
  inp = noInput(),
  at = (i: number, laps: number) => laps * P.n + ((i - st + P.n) % P.n),
  who = () => [at(W.run.idx, W.run.lap), ...W.ais.map((a: any) => at(a.i, a.lapsFrom(st).laps))];
let last = who(),
  bad = 0,
  backs = 0,
  player = 0;
const thrown = new Set<number>();
for (
  let k = 0;
  k < 120 * 130 &&
  W.run.state !== 'done' &&
  !(W.run.lap >= 1 && player && thrown.size === 3 && W.run.t > 4 && at(W.run.idx, W.run.lap) > P.n * 1.1);
  k++
) {
  W.step(inp);
  if (W.run.state !== 'go') continue;
  const past = (W.run.idx - st + P.n) % P.n;
  if (!player && W.run.lap === 1 && past > 1 && past < 9) {
    const lap = W.run.lap;
    W.recover();
    player = 1;
    W.autoAi.i = W.run.idx; // the pilot starts again from there as well
    if ((W.run.idx - st + P.n) % P.n > P.n / 2 && W.run.lap !== lap - 1) bad++;
  }
  W.ais.forEach((a: any, n: number) => {
    if (!thrown.has(n) && a.lap === 1 && a.i > 0 && a.i < 6) {
      a.reset(W.tracks);
      thrown.add(n);
      backs++;
    }
  });
  const now = who();
  now.forEach((v, i) => {
    if (Math.abs(v - last[i]) > P.n * 0.4) {
      bad++;
      console.log(`rider ${i - 1} jumped from ${last[i]} to ${v} of ${P.n} at ${W.run.t.toFixed(1)} s`);
    }
  });
  last = now;
}
console.log(
  `${bad || (!player && P.course.laps > 1) || backs < 3 ? 'FAIL' : 'PASS'} ${id}: put back over the line, player ${player} and rivals ${backs}, ${bad} wrong lap counts`,
);
