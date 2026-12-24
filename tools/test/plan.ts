// plan.ts region|x,z,half out.ppm : top-down plan with height bands, race line (red), tracks (blue), colliders (black), 50 m grid.
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { writeFileSync } from 'node:fs';
import { REGIONS, type RegionId } from '../../src/sim/worlddef.ts';
const [, , what, out, half0] = process.argv;
const W = new World(loadMap(), 7);
let cx: number,
  cz: number,
  H = Number(half0 ?? 520);
const r = REGIONS.find(q => q.id === what);
if (r) {
  cx = r.x;
  cz = r.z;
} else [cx, cz] = what.split(',').map(Number);
const N = 1040,
  P = new Uint8Array(N * N * 3),
  set = (x: number, z: number, c: number[], w = 1) => {
    const i = Math.round(((x - cx + H) / (2 * H)) * N),
      j = Math.round(((z - cz + H) / (2 * H)) * N);
    for (let a = -w; a <= w; a++)
      for (let b = -w; b <= w; b++) if (i + a >= 0 && i + a < N && j + b >= 0 && j + b < N) P.set(c, ((j + b) * N + i + a) * 3);
  };
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    const x = cx - H + ((i + 0.5) / N) * 2 * H,
      z = cz - H + ((j + 0.5) / N) * 2 * H,
      h = W.map.ground(x, z);
    let c =
      h < -10
        ? [40, 90, 150]
        : h < -4
          ? [70, 130, 190]
          : h < -1.2
            ? [110, 180, 215]
            : h < 0
              ? [170, 220, 225]
              : h < 1.5
                ? [240, 225, 170]
                : h < 5
                  ? [200, 215, 130]
                  : h < 12
                    ? [130, 180, 90]
                    : h < 30
                      ? [100, 140, 80]
                      : [140, 130, 120];
    const g = (v: number) => {
      const m = ((v % 50) + 50) % 50;
      return m < (2 * H) / N;
    };
    if (g(x) || g(z)) c = c.map(v => v * 0.8);
    const g1 = (v: number) => {
      const m = ((v % 100) + 100) % 100;
      return m < ((2 * H) / N) * 1.2;
    };
    if (g1(x) || g1(z)) c = c.map(v => v * 0.7);
    P.set(c, (j * N + i) * 3);
  }
for (const b of W.col.boxes) {
  if (Math.abs(b.x - cx) > H + 50 || Math.abs(b.z - cz) > H + 50) continue;
  const c = Math.cos(b.yaw),
    s = Math.sin(b.yaw);
  for (let a = -1; a <= 1; a += 0.04)
    for (let d = -1; d <= 1; d += 0.04) {
      if (Math.abs(a) < 0.95 && Math.abs(d) < 0.95) continue;
      const lx = a * b.hx,
        lz = d * b.hz;
      set(b.x + lx * c - lz * s, b.z + lx * s + lz * c, [30, 30, 30], 0);
    }
}
for (const id in W.paths) {
  const p = W.paths[id as RegionId];
  for (let i = 0; i < p.n; i++) set(p.p[i * 3], p.p[i * 3 + 2], p.track[i] >= 0 ? [30, 60, 230] : [230, 30, 30], 0);
}
for (const t of W.tracks.tracks) for (let i = 0; i < t.n; i++) set(t.p[i * 3], t.p[i * 3 + 2], [60, 60, 240], 0);
writeFileSync(out, Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), P]));
console.log(what, 'x', cx - H, cx + H, 'z', cz - H, cz + H, 'px/m', N / 2 / H);
