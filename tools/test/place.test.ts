// Nothing solid may stand on a racing line, on a track, at a spawn point, a skill test or a pickup.
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { REGIONS, SLALOM, BOATS } from '../../src/sim/worlddef.ts';
const t0 = performance.now();
const W = new World(loadMap(), 7);
console.log('world', (performance.now() - t0).toFixed(0), 'ms', W.placed.length, 'placed', W.col.boxes.length, 'boxes');
let bad = 0;
const count: Record<string, number> = {};
for (const p of W.placed) count[p.m] = (count[p.m] ?? 0) + 1;
console.log(JSON.stringify(count));
const skip = /^(quay|pylon|gate:|trap)/;
const seen = new Set<string>();
const rep = (what: string, b: { tag?: string; x: number; z: number }, d: number) => {
  const k = what.split(' ')[0] + b.tag + Math.round(b.x) + ',' + Math.round(b.z);
  if (seen.has(k)) return;
  seen.add(k);
  bad++;
  if (bad < 60) console.log('  BLOCKED', what, 'by', b.tag, b.x.toFixed(0), b.z.toFixed(0), 'gap', d.toFixed(1));
};
const test = (what: string, x: number, y: number, z: number, r: number) => {
  for (const b of W.col.boxes) {
    if (skip.test(b.tag ?? '')) continue;
    const dx = x - b.x,
      dz = z - b.z;
    if (Math.abs(dx) + Math.abs(dz) > b.hx + b.hz + r + 30) continue;
    const c = Math.cos(b.yaw),
      s = Math.sin(b.yaw),
      lx = Math.abs(dx * c + dz * s) - b.hx,
      lz = Math.abs(-dx * s + dz * c) - b.hz,
      ly = Math.abs(y - b.y) - b.hy;
    const d = Math.hypot(Math.max(0, lx), Math.max(0, ly), Math.max(0, lz));
    if (d < r) rep(what, b, d);
  }
};
for (const id in W.paths) {
  const p = W.paths[id as 'cove'];
  for (let i = 0; i < p.n; i += 2) if (p.track[i] < 0) test('race:' + id, p.p[i * 3], 0.3, p.p[i * 3 + 2], 7);
}
for (const t of W.tracks.tracks)
  for (let i = 0; i < t.n; i += 6) test('track:' + t.id, t.p[i * 3], t.p[i * 3 + 1] + 1, t.p[i * 3 + 2], t.w[i] + 2);
for (const r of REGIONS) test('spawn:' + r.id, r.spawn[0], 0.3, r.spawn[1], 8);
for (const g of SLALOM) test('slalom', g.x, 0.3, g.z, 14);
for (const p of W.pickups) test('pickup:' + p.region + ' ' + p.id, p.x, p.y, p.z, 1.6);
for (const b of W.boats) for (const q of b.pts) test('boat:' + b.def.kind, q[0], 0.3, q[1], b.B / 2 + 1);
void BOATS;
console.log(bad ? 'FAIL ' + bad : 'PASS: every lane is clear');
