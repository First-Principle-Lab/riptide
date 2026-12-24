// Thrown rider: a small Verlet figure that tumbles, floats, and swims back to the seat.
import { qrot, type NumArr, type V3 } from '../core/math.ts';
import type { Craft } from './craft.ts';
import type { Water } from './water.ts';
import type { Rng } from '../core/math.ts';
export const JOINTS: V3[] = [
  [0, 1.55, 0.05],
  [0, 1.2, 0.12],
  [0, 0.72, 0.22],
  [-0.3, 1.0, -0.05],
  [-0.34, 0.86, -0.4],
  [0.3, 1.0, -0.05],
  [0.34, 0.86, -0.4],
  [-0.25, 0.6, -0.12],
  [-0.28, 0.15, 0.1],
  [0.25, 0.6, -0.12],
  [0.28, 0.15, 0.1],
]; // head, chest, pelvis, elbows/hands, knees/feet (hull space)
const BONES: [number, number, number][] = [
  [0, 1, 0.36],
  [1, 2, 0.5],
  [1, 3, 0.36],
  [3, 4, 0.34],
  [1, 5, 0.36],
  [5, 6, 0.34],
  [2, 7, 0.46],
  [7, 8, 0.46],
  [2, 9, 0.46],
  [9, 10, 0.46],
  [0, 2, 0.8],
  [7, 9, 0.34],
  [3, 5, 0.46],
];
export class Ragdoll {
  on = false;
  t = 0;
  p = new Float64Array(33);
  o = new Float64Array(33);
  launch(c: Craft, v: NumArr, rng: Rng) {
    this.on = true;
    this.t = 0;
    const h = c.hullOrigin();
    JOINTS.forEach((j, i) => {
      const r = qrot(c.q, j);
      for (let a = 0; a < 3; a++) {
        this.p[i * 3 + a] = h[a] + r[a];
      }
      const s = [v[0] + rng.range(-1.6, 1.6), v[1] + rng.range(1, 3.4), v[2] + rng.range(-1.6, 1.6)];
      const w = c.w,
        k = [w[1] * r[2] - w[2] * r[1], w[2] * r[0] - w[0] * r[2], w[0] * r[1] - w[1] * r[0]];
      for (let a = 0; a < 3; a++) this.o[i * 3 + a] = this.p[i * 3 + a] - (s[a] + k[a] * 0.6) / 120;
    });
  }
  step(w: Water, ground: (x: number, z: number) => number, seat: V3) {
    this.t += 1 / 120;
    const { p, o } = this;
    w.focus(p[6], p[8]);
    const home = this.t > 1.35 ? Math.min(1, (this.t - 1.35) * 0.9) : 0;
    for (let i = 0; i < 11; i++) {
      const a = i * 3,
        d = w.near(p[a], p[a + 2]) - p[a + 1],
        wet = d > 0,
        dr = wet ? 0.955 : 0.9995;
      for (let k = 0; k < 3; k++) {
        const v = (p[a + k] - o[a + k]) * dr;
        o[a + k] = p[a + k];
        p[a + k] += v + (k === 1 ? (wet ? Math.min(d, 0.5) * 34 - 9.81 : -9.81) / 14400 : 0) + home * (seat[k] - p[6 + k]) * 0.0016 * home;
      }
      const g = ground(p[a], p[a + 2]) + 0.08;
      if (p[a + 1] < g) p[a + 1] = g;
    }
    for (let n = 0; n < 4; n++)
      for (const [a, b, L] of BONES) {
        const i = a * 3,
          j = b * 3,
          dx = p[j] - p[i],
          dy = p[j + 1] - p[i + 1],
          dz = p[j + 2] - p[i + 2],
          l = Math.hypot(dx, dy, dz) + 1e-9,
          e = ((l - L) / l) * 0.5;
        p[i] += dx * e;
        p[i + 1] += dy * e;
        p[i + 2] += dz * e;
        p[j] -= dx * e;
        p[j + 1] -= dy * e;
        p[j + 2] -= dz * e;
      }
  }
}
