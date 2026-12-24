// Same seed and inputs: same result, bit for bit, on a second run and after restoring a snapshot taken half way.
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { Rng } from '../../src/core/math.ts';
import { REGION_IDS } from '../../src/sim/worlddef.ts';
const map = loadMap(),
  T = 120 * 24,
  half = T / 2;
const inputs: any[] = [];
{
  const r = new Rng(9);
  let cur = noInput();
  for (let k = 0; k < T; k++) {
    if (k % 40 === 0)
      cur = {
        ...noInput(),
        throttle: r.next() < 0.85 ? 1 : 0,
        steer: r.range(-1, 1) * (r.next() < 0.5 ? 1 : 0),
        leanY: r.next() < 0.3 ? r.range(-1, 1) : 0,
        leanX: r.next() < 0.2 ? r.range(-1, 1) : 0,
        jump: r.next() < 0.2,
        boost: r.next() < 0.3,
      };
    inputs.push(cur);
  }
}
const sig = (W: World) => [
  ...W.player.pos,
  ...W.player.vel,
  ...W.player.q,
  ...W.crafts[1].pos,
  W.water.height(W.player.pos[0] + 3, W.player.pos[2] + 2),
];
let bad = 0;
const where: Record<string, [number, number, number]> = { cove: [-40, 1500, 0], storm: [-1700, -300, 1], frost: [60, -1650, 0] };
for (const id in where) {
  const run = (W: World, a: number, b: number) => {
    for (let k = a; k < b; k++) W.step(inputs[k]);
  };
  const mk = () => {
    const W = new World(map, 77);
    W.progress.unlocked = [...REGION_IDS];
    W.reset(77);
    const [x, z, y] = where[id];
    W.teleport(x, 0.2, z, y, 10);
    return W;
  };
  const A = mk();
  run(A, 0, half);
  const snap = structuredClone(A.snapshot());
  run(A, half, T);
  const a = sig(A);
  const B = mk();
  run(B, 0, T);
  const b = sig(B);
  B.restore(snap);
  run(B, half, T);
  const c = sig(B);
  const d = (p: number[], q: number[]) => Math.max(...p.map((x, i) => Math.abs(x - q[i])));
  if (d(a, b) !== 0 || d(a, c) !== 0) bad++;
  console.log(
    id,
    'second run differs by',
    d(a, b),
    '| restored snapshot differs by',
    d(a, c),
    '| end',
    a
      .slice(0, 3)
      .map(x => x.toFixed(2))
      .join(','),
  );
}
console.log(bad ? 'FAIL' : 'PASS: a second run and a restored snapshot both end bit for bit the same');
process.exit(bad ? 1 : 0);
