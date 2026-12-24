// Baked fields shared by physics and rendering: land height, wind shelter, swell phase and amplitude.
import { AUX_CELL, AUX_N, HALF, TERRAIN_CELL, TERRAIN_MIN, TERRAIN_N, TERRAIN_RANGE } from './worlddef.ts';
export class WorldMap {
  height: Float32Array;
  /** (phase, shelter, swell factor, storm swell factor) per aux cell. */
  aux: Float32Array;
  constructor(hRaw: Uint8Array, aRaw: Uint8Array, phaseMax: number) {
    const N = TERRAIN_N,
      M = AUX_N,
      dec = (b: Uint8Array, off: number, n: number, w: number, put: (i: number, v: number) => void) => {
        let p = 0;
        for (let i = 0; i < n; i++) {
          if (i % w === 0) p = 0;
          p = (p + b[off + i] + (b[off + n + i] << 8)) & 65535;
          put(i, p / 65535);
        }
      };
    this.height = new Float32Array(N * N);
    dec(hRaw, 0, N * N, N, (i, v) => {
      this.height[i] = TERRAIN_MIN + v * TERRAIN_RANGE;
    });
    this.aux = new Float32Array(M * M * 4);
    const mul = [phaseMax, 1, 2, 2];
    for (let c = 0; c < 4; c++)
      dec(aRaw, c * M * M * 2, M * M, M, (i, v) => {
        this.aux[i * 4 + c] = v * mul[c];
      });
  }
  ground(x: number, z: number) {
    const N = TERRAIN_N,
      H = this.height;
    let fx = (x + HALF) / TERRAIN_CELL - 0.5,
      fz = (z + HALF) / TERRAIN_CELL - 0.5;
    fx = fx < 0 ? 0 : fx > N - 1.001 ? N - 1.001 : fx;
    fz = fz < 0 ? 0 : fz > N - 1.001 ? N - 1.001 : fz;
    const i = fx | 0,
      j = fz | 0,
      u = fx - i,
      v = fz - j,
      o = j * N + i;
    return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + N] * (1 - u) + H[o + N + 1] * u) * v;
  }
  normal(x: number, z: number): [number, number, number] {
    const e = 1.6,
      a = this.ground(x - e, z) - this.ground(x + e, z),
      b = this.ground(x, z - e) - this.ground(x, z + e),
      l = Math.hypot(a, 2 * e, b);
    return [a / l, (2 * e) / l, b / l];
  }
  // outputs of sampleAux
  phase = 0;
  shelter = 1;
  swellA = 0;
  swellB = 0;
  gx = 0;
  gz = 0;
  sampleAux(x: number, z: number) {
    const M = AUX_N,
      A = this.aux;
    let fx = (x + HALF) / AUX_CELL - 0.5,
      fz = (z + HALF) / AUX_CELL - 0.5;
    fx = fx < 1 ? 1 : fx > M - 3 ? M - 3 : fx;
    fz = fz < 1 ? 1 : fz > M - 3 ? M - 3 : fz;
    const i = fx | 0,
      j = fz | 0,
      u = fx - i,
      v = fz - j,
      o = (j * M + i) * 4,
      w3 = u * v,
      w1 = u - w3,
      w2 = v - w3,
      w0 = 1 - u - w2,
      a = o + 4,
      b = o + M * 4,
      c = b + 4;
    this.shelter = A[o + 1] * w0 + A[a + 1] * w1 + A[b + 1] * w2 + A[c + 1] * w3;
    this.swellA = A[o + 2] * w0 + A[a + 2] * w1 + A[b + 2] * w2 + A[c + 2] * w3;
    this.swellB = A[o + 3] * w0 + A[a + 3] * w1 + A[b + 3] * w2 + A[c + 3] * w3;
    const p0 = A[o],
      p1 = A[a],
      p2 = A[b],
      p3 = A[c];
    this.phase = p0 * w0 + p1 * w1 + p2 * w2 + p3 * w3;
    this.gx = ((p1 - p0) * (1 - v) + (p3 - p2) * v) / AUX_CELL;
    this.gz = ((p2 - p0) * (1 - u) + (p3 - p1) * u) / AUX_CELL;
  }
}
