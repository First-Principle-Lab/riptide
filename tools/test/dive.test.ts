// Diving with ordinary controls: hop, hold the lean forward, throttle on. Every seabed token must be reachable that way, every
// surface token by riding over it, and every dive must end back on the surface with the rider still aboard.
//   node tools/test/dive.test.ts [region]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { SKIS } from '../../src/sim/hull.ts';
const only = process.argv[2],
  W = new World(loadMap(), 5);
W.weather.override = { speed: 4, dir: 1 };
for (const r of ['mangrove', 'neon', 'cinder', 'storm', 'frost', 'sky'] as const) W.open(r);
let fail = 0;
const say = (ok: boolean, s: string) => {
  if (!ok) fail++;
  console.log((ok ? 'ok   ' : 'FAIL ') + s);
};
/** One run at a token from `far` metres away on bearing `a`. */
function attempt(x: number, z: number, under: boolean, a: number, ski: number, id: () => boolean, far = under ? 27 : 45) {
  const sx = x - Math.sin(a) * far,
    sz = z + Math.cos(a) * far;
  for (let d = 0; d < far + 14; d += 2) {
    const px = sx + Math.sin(a) * d,
      pz = sz - Math.cos(a) * d;
    if (W.map.ground(px, pz) > (under ? -2.8 : -0.8) || W.col.solidAt(px, pz)) return null;
  }
  W.player.spec = SKIS[ski];
  W.teleport(sx, 0.3, sz, a, under ? 9 : 14);
  const P = W.player;
  let deep = 0,
    out = -1,
    wiped = false,
    dove = false;
  for (let i = 0; i < 120 * 9; i++) {
    const n = noInput();
    n.throttle = under ? 0.8 : 0.7;
    const f = P.fwdV(),
      want = Math.atan2(x - P.pos[0], -(z - P.pos[2])),
      yaw = Math.atan2(f[0], -f[2]);
    let e = want - yaw;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    if (!id()) n.steer = Math.max(-1, Math.min(1, e * 2.5));
    if (under) {
      if (i >= 40 && i < 46) n.jump = true;
      if (i > 40 && P.dive >= 0 && !(out > 0)) n.leanY = -1;
    }
    W.step(n);
    deep = Math.max(deep, P.under);
    if (P.dive > 0) dove = true;
    if (dove && P.dive === 0 && out < 0) out = i;
    if (P.events.some(ev => ev.type === 'wipeout')) wiped = true;
    if (id() && (!under || (out > 0 && i > out + 90))) break;
    if (!under && i > 700) break;
  }
  return { got: id(), deep, wiped, up: out > 0 };
}
for (const r of [...new Set(W.pickups.map(p => p.region))]) {
  if (only && r !== only) continue;
  let got = 0,
    n = 0,
    dives = 0,
    wipes = 0,
    stuck = 0,
    deepest = 0;
  const miss: string[] = [];
  for (const q of W.pickups) {
    if (q.region !== r || (!q.under && q.y > 3)) continue;
    n++;
    let ok = false;
    for (let k = 0; k < 16 && !ok; k++) {
      W.progress.found[r] = [];
      const res = attempt(q.x, q.z, q.under, k * 2.399, k % 3, () => !!W.progress.found[r]?.includes(q.id));
      if (!res) continue;
      if (q.under && res.up) {
        dives++;
        if (res.wiped) wipes++;
      }
      if (q.under && res.deep > 1.5 && !res.up) stuck++;
      deepest = Math.max(deepest, res.deep);
      if (res.got) ok = true;
    }
    if (ok) got++;
    else
      miss.push(
        `#${q.id} ${q.under ? 'seabed' : 'surface'} (${q.x.toFixed(0)}, ${q.z.toFixed(0)}) depth ${(-W.map.ground(q.x, q.z)).toFixed(1)}`,
      );
  }
  say(
    got === n && stuck === 0,
    `${r}: ${got} of ${n} tokens in the sea collected, ${dives} dives to ${deepest.toFixed(1)} m, ${wipes} ended in a wipeout, ${stuck} never surfaced${miss.length ? '; missed ' + miss.join(', ') : ''}`,
  );
}
console.log(fail ? `${fail} FAILED` : 'PASS');
process.exit(fail ? 1 : 0);
