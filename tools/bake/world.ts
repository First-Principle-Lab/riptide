// Bakes height, shelter and swell fields into public/data. Run: node tools/bake/world.ts
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { carved } from './terrain.ts';
import { smooth, sat, fbm } from '../../src/core/math.ts';
import {
  AUX_CELL,
  AUX_N,
  HALF,
  SWELL_DIR,
  SWELL_W,
  TERRAIN_CELL,
  TERRAIN_MIN,
  TERRAIN_N,
  TERRAIN_RANGE,
  region,
} from '../../src/sim/worlddef.ts';
const N = TERRAIN_N;
/** Open-water fraction in every direction (wind shelter) and in the up-wave fan (swell exposure). */
function shelter(H: Float32Array, F: Float32Array, a: number, b: number) {
  const M = AUX_N,
    at = (x: number, z: number) =>
      H[
        Math.min(N - 1, Math.max(0, Math.floor((z + HALF) / TERRAIN_CELL))) * N +
          Math.min(N - 1, Math.max(0, Math.floor((x + HALF) / TERRAIN_CELL)))
      ];
  const blocked = (x: number, z: number, ux: number, uz: number, maxD: number) => {
      for (let s = 12; s < maxD; s += s < 200 ? 10 : 24) if (at(x + ux * s, z + uz * s) > 0.6) return s;
      return maxD;
    },
    ba = Math.atan2(-SWELL_DIR[1], -SWELL_DIR[0]);
  for (let j = a; j < b; j++)
    for (let i = 0; i < M; i++) {
      const x = -HALF + (i + 0.5) * AUX_CELL,
        z = -HALF + (j + 0.5) * AUX_CELL,
        o = (j * M + i) * 2;
      let e = 0,
        s = 0;
      for (let q = 0; q < 24; q++) {
        const t = (q / 24) * Math.PI * 2;
        e += blocked(x, z, Math.cos(t), Math.sin(t), 480) / 480;
      }
      for (let q = -4; q <= 4; q++) s += blocked(x, z, Math.cos(ba + q * 0.13), Math.sin(ba + q * 0.13), 1500) / 1500;
      F[o] = e / 24;
      F[o + 1] = s / 9;
    }
}
if (!isMainThread) {
  const { a, b, sab, pass, out } = workerData,
    H = new Float32Array(sab);
  if (pass === 2) shelter(H, new Float32Array(out), a, b);
  else
    for (let j = a; j < b; j++)
      for (let i = 0; i < N; i++) H[j * N + i] = carved(-HALF + (i + 0.5) * TERRAIN_CELL, -HALF + (j + 0.5) * TERRAIN_CELL);
  parentPort!.postMessage(1);
} else {
  const t0 = performance.now(),
    sab = new SharedArrayBuffer(N * N * 4),
    H = new Float32Array(sab),
    W = Math.max(2, availableParallelism() - 3),
    rows: number[] = [];
  for (let i = 0; i <= 64; i++) rows.push(Math.round((i * N) / 64));
  const par = async (n: number, wd: (k: number) => object) => {
    let next = 0;
    await Promise.all(
      Array.from({ length: W }, async () => {
        while (next < n) {
          const k = next++;
          await new Promise<void>((ok, no) =>
            new Worker(new URL(import.meta.url), { workerData: wd(k) }).on('error', no).on('exit', () => ok()),
          );
        }
      }),
    );
  };
  await par(W * 2, k => ({ a: Math.round((k * N) / (W * 2)), b: Math.round(((k + 1) * N) / (W * 2)), sab }));
  void rows;
  console.log('height', ((performance.now() - t0) / 1000).toFixed(1), 's');
  mkdirSync('public/data', { recursive: true });
  const M = AUX_N,
    d = new Float32Array(M * M),
    at = (x: number, z: number) => {
      const i = Math.min(N - 1, Math.max(0, Math.floor((x + HALF) / TERRAIN_CELL))),
        j = Math.min(N - 1, Math.max(0, Math.floor((z + HALF) / TERRAIN_CELL)));
      return H[j * N + i];
    };
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      let s = 0;
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) s += at(-HALF + (i + (a + 0.5) / 3) * AUX_CELL, -HALF + (j + (b + 0.5) / 3) * AUX_CELL);
      d[j * M + i] = s / 9;
    }
  // swell phase: |grad phi| = k(depth), solved by fast sweeping from the incoming plane wave
  const kOf = (dep: number) => {
    const h = Math.max(dep, 0.5);
    let k = (SWELL_W * SWELL_W) / 9.81;
    for (let q = 0; q < 30; q++) {
      const t = Math.tanh(k * h),
        f = 9.81 * k * t - SWELL_W * SWELL_W,
        df = 9.81 * t + 9.81 * k * h * (1 - t * t);
      k = Math.max(k - f / df, 1e-4);
    }
    return k;
  };
  const kk = new Float32Array(M * M),
    phi = new Float64Array(M * M).fill(1e9);
  for (let i = 0; i < M * M; i++) kk[i] = kOf(-d[i]);
  const k0 = kOf(60);
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) if (i < 2 || j < 2 || j > M - 3) phi[j * M + i] = k0 * AUX_CELL * (i * SWELL_DIR[0] + j * SWELL_DIR[1]);
  const fixed = (i: number, j: number) => i < 2 || j < 2 || j > M - 3;
  for (let it = 0; it < 3; it++)
    for (const [sx, sz] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ])
      for (let jj = 0; jj < M; jj++)
        for (let ii = 0; ii < M; ii++) {
          const i = sx > 0 ? ii : M - 1 - ii,
            j = sz > 0 ? jj : M - 1 - jj;
          if (fixed(i, j)) continue;
          const o = j * M + i,
            a = Math.min(i ? phi[o - 1] : 1e9, i < M - 1 ? phi[o + 1] : 1e9),
            b = Math.min(j ? phi[o - M] : 1e9, j < M - 1 ? phi[o + M] : 1e9),
            f = kk[o] * AUX_CELL;
          const u = Math.abs(a - b) >= f ? Math.min(a, b) + f : (a + b + Math.sqrt(2 * f * f - (a - b) ** 2)) / 2;
          if (u < phi[o]) phi[o] = u;
        }
  for (let s = 0; s < 2; s++) {
    const c = phi.slice();
    for (let j = 1; j < M - 1; j++)
      for (let i = 1; i < M - 1; i++) {
        const o = j * M + i;
        phi[o] =
          (c[o] * 4 + (c[o - 1] + c[o + 1] + c[o - M] + c[o + M]) * 2 + c[o - M - 1] + c[o - M + 1] + c[o + M - 1] + c[o + M + 1]) / 16;
      }
  }
  // shelter from wind waves (all directions) and from swell (up-wave fan)
  const cg = (k: number, h: number) => {
      const kh = Math.min(k * h, 20),
        c = SWELL_W / k;
      return 0.5 * c * (1 + (2 * kh) / Math.sinh(2 * kh));
    },
    cg0 = cg(k0, 60);
  let E = new Float32Array(M * M),
    A = new Float32Array(M * M),
    B = new Float32Array(M * M);
  const st = region('storm');
  const fs = new SharedArrayBuffer(M * M * 8),
    FF = new Float32Array(fs);
  await par(W * 2, k => ({ a: Math.round((k * M) / (W * 2)), b: Math.round(((k + 1) * M) / (W * 2)), sab, pass: 2, out: fs }));
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      const x = -HALF + (i + 0.5) * AUX_CELL,
        z = -HALF + (j + 0.5) * AUX_CELL,
        o = j * M + i,
        s = FF[o * 2 + 1] * 9;
      E[o] = smooth(0.12, 0.86, FF[o * 2]) * 0.96 + 0.04;
      const shoal = Math.min(1.7, Math.sqrt(cg0 / cg(kk[o], Math.max(-d[o], 0.8))));
      A[o] = smooth(0.25, 0.95, s / 9) * shoal;
      const dx = x - st.x,
        dz = z - st.z;
      B[o] = smooth(1250, 420, Math.hypot(dx * (dx < 0 ? 0.55 : 1), dz * 1.15)) * shoal * smooth(0.1, 0.8, s / 9);
    }
  const blur = (F: Float32Array, n: number) => {
    for (let s = 0; s < n; s++) {
      const c = F.slice();
      for (let j = 1; j < M - 1; j++)
        for (let i = 1; i < M - 1; i++) {
          const o = j * M + i;
          F[o] =
            (c[o] * 4 + (c[o - 1] + c[o + 1] + c[o - M] + c[o + M]) * 2 + c[o - M - 1] + c[o - M + 1] + c[o + M - 1] + c[o + M + 1]) / 16;
        }
    }
  };
  blur(E, 5);
  blur(A, 4);
  blur(B, 6);
  for (let i = 0; i < M * M; i++) if (E[i] > 0.985) E[i] = 1;
  // encode: 16-bit, row-delta, split byte planes, gzip
  const enc = (v: (i: number) => number, n: number, w: number) => {
    const lo = new Uint8Array(n * 2);
    let p = 0;
    for (let i = 0; i < n; i++) {
      const q = Math.round(sat(v(i)) * 65535);
      if (i % w === 0) p = 0;
      const e = (q - p) & 65535;
      p = q;
      lo[i] = e & 255;
      lo[n + i] = e >> 8;
    }
    return lo;
  };
  let pmax = 0;
  for (const v of phi) if (v < 1e8) pmax = Math.max(pmax, v);
  writeFileSync(
    'public/data/height.bin',
    gzipSync(
      enc(i => (H[i] - TERRAIN_MIN) / TERRAIN_RANGE, N * N, N),
      { level: 9 },
    ),
  );
  const parts = [enc(i => phi[i] / pmax, M * M, M), enc(i => E[i], M * M, M), enc(i => A[i] / 2, M * M, M), enc(i => B[i] / 2, M * M, M)];
  writeFileSync('public/data/aux.bin', gzipSync(Buffer.concat(parts), { level: 9 }));
  writeFileSync('public/data/world.json', JSON.stringify({ phaseMax: pmax }));
  void fbm;
  const dbg = process.argv[2];
  if (dbg) {
    const S = 1024,
      im = Buffer.alloc(S * S * 3 * 2);
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const h = H[j * 2 * N + i * 2],
          o = (j * S * 2 + i) * 3,
          sh = sat(0.6 + (H[j * 2 * N + i * 2] - H[Math.max(0, j * 2 - 2) * N + Math.max(0, i * 2 - 2)]) * 0.08);
        const c = h > 0 ? [90 + h, 130 + h * 0.6, 70 + h].map(v => v * sh) : [20, 150 + h * 3.4, 200 + h * 2.2].map(v => v * sh);
        im[o] = Math.min(255, Math.max(0, c[0]));
        im[o + 1] = Math.min(255, Math.max(0, c[1]));
        im[o + 2] = Math.min(255, Math.max(0, c[2]));
        const q = Math.floor((j * M) / S) * M + Math.floor((i * M) / S),
          p = o + S * 3,
          w = 0.5 + 0.5 * Math.cos(phi[q]);
        im[p] = 255 * w * Math.min(1, A[q]);
        im[p + 1] = 255 * E[q];
        im[p + 2] = 255 * w * Math.min(1, B[q]);
      }
    writeFileSync(dbg, Buffer.concat([Buffer.from(`P6 ${S * 2} ${S} 255\n`), im]));
  }
  console.log('total', ((performance.now() - t0) / 1000).toFixed(1), 's');
}
