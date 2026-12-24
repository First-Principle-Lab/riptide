// Drifting ice: rigid discs that float on the same water, can be shoved, and tip under a jet ski.
import { G } from './ocean.ts';
import { Rng, qnorm, qrot, qrotInv, clamp, type Q4, type V3 } from '../core/math.ts';
import type { Water } from './water.ts';
import { HULL_POINTS, type Craft } from './craft.ts';
import type { WorldMap } from './worldmap.ts';
export class Floe {
  p: V3;
  q: Q4 = [0, 0, 0, 1];
  v: V3 = [0, 0, 0];
  w: V3 = [0, 0, 0];
  r: number;
  th: number;
  m: number;
  seed: number;
  home: V3;
  constructor(x: number, z: number, r: number, th: number, seed: number) {
    this.p = [x, th * 0.4 - th / 2 + 0.05, z];
    this.home = [x, 0, z];
    this.r = r;
    this.th = th;
    this.m = Math.PI * r * r * th * 917 * 0.32;
    this.seed = seed;
  }
} // mass is reduced so that a jet ski can move them
export function makeFloes(seed: number, map: WorldMap): Floe[] {
  const R = new Rng(seed ^ 0x1ce),
    out: Floe[] = [];
  for (let i = 0; i < 400 && out.length < 46; i++) {
    const a = R.range(0, 6.283),
      d = Math.sqrt(R.next()) * 400,
      x = 100 + Math.sin(a) * d,
      z = -1720 + Math.cos(a) * d * 0.7,
      r = R.range(2.2, 6.5);
    if (-map.ground(x, z) < 5 || z < -1880) continue;
    if (out.some(f => Math.hypot(f.p[0] - x, f.p[2] - z) < f.r + r + 3)) continue;
    out.push(new Floe(x, z, r, R.range(0.8, 1.5), R.u32() & 1023));
  }
  return out;
}
const RIM = 6;
export function stepFloe(f: Floe, dt: number, w: Water, wind: V3, crafts: Craft[]) {
  const A = (Math.PI * f.r * f.r) / (RIM + 1),
    rho = f.m / (Math.PI * f.r * f.r * f.th) / 0.88;
  let fx = wind[0] * 1.2 * f.r,
    fy = -f.m * G,
    fz = wind[2] * 1.2 * f.r,
    tx = 0,
    ty = 0,
    tz = 0;
  w.focus(f.p[0], f.p[2]);
  const force = (rx: number, ry: number, rz: number, ax: number, ay: number, az: number) => {
    fx += ax;
    fy += ay;
    fz += az;
    tx += ry * az - rz * ay;
    ty += rz * ax - rx * az;
    tz += rx * ay - ry * ax;
  };
  for (let i = 0; i <= RIM; i++) {
    const a = (i / RIM) * 6.28318,
      l: V3 = i === RIM ? [0, -f.th / 2, 0] : [Math.cos(a) * f.r * 0.8, -f.th / 2, Math.sin(a) * f.r * 0.8],
      r = qrot(f.q, l),
      h = w.near(f.p[0] + r[0], f.p[2] + r[2]),
      sub = clamp(h - (f.p[1] + r[1]), 0, f.th);
    if (sub <= 0) continue;
    const vx = f.v[0] + f.w[1] * r[2] - f.w[2] * r[1] - w.vx,
      vy = f.v[1] + f.w[2] * r[0] - f.w[0] * r[2] - w.vy,
      vz = f.v[2] + f.w[0] * r[1] - f.w[1] * r[0] - w.vz,
      mi = f.m / (RIM + 1);
    force(r[0], r[1], r[2], -vx * mi * 0.35, rho * G * sub * A - vy * mi * 1.5, -vz * mi * 0.35);
  }
  for (const c of crafts) {
    const dx = c.pos[0] - f.p[0],
      dz = c.pos[2] - f.p[2];
    if (dx * dx + dz * dz > (f.r + 2.5) ** 2 || Math.abs(c.pos[1] - f.p[1]) > 4) continue;
    const o = c.hullOrigin();
    let top = false;
    for (const hp of HULL_POINTS) {
      const r = qrot(c.q, hp),
        px = o[0] + r[0],
        py = o[1] + r[1],
        pz = o[2] + r[2],
        l = qrotInv(f.q, [px - f.p[0], py - f.p[1], pz - f.p[2]]),
        rad = Math.hypot(l[0], l[2]);
      if (rad > f.r || l[1] > f.th / 2 || l[1] < f.th / 2 - 0.55) continue;
      top = true;
      const n = qrot(f.q, [0, 1, 0]),
        pen = f.th / 2 - l[1],
        cr: V3 = [px - c.pos[0], py - c.pos[1], pz - c.pos[2]],
        fr: V3 = [px - f.p[0], py - f.p[1], pz - f.p[2]];
      const ux = c.vel[0] + c.w[1] * cr[2] - c.w[2] * cr[1] - (f.v[0] + f.w[1] * fr[2] - f.w[2] * fr[1]),
        uy = c.vel[1] + c.w[2] * cr[0] - c.w[0] * cr[2] - (f.v[1] + f.w[2] * fr[0] - f.w[0] * fr[2]),
        uz = c.vel[2] + c.w[0] * cr[1] - c.w[1] * cr[0] - (f.v[2] + f.w[0] * fr[1] - f.w[1] * fr[0]),
        un = ux * n[0] + uy * n[1] + uz * n[2],
        N = Math.max(0, pen * 38000 - un * 2200),
        k = (0.05 * N) / (Math.hypot(ux, uy, uz) + 0.5),
        F: V3 = [N * n[0] - k * ux, N * n[1] - k * uy, N * n[2] - k * uz];
      for (let a = 0; a < 3; a++) c.vel[a] += (F[a] / c.mass) * dt;
      c.L[0] += (cr[1] * F[2] - cr[2] * F[1]) * dt;
      c.L[1] += (cr[2] * F[0] - cr[0] * F[2]) * dt;
      c.L[2] += (cr[0] * F[1] - cr[1] * F[0]) * dt;
      force(fr[0], fr[1], fr[2], -F[0], -F[1], -F[2]);
    }
    if (!top) {
      const l = qrotInv(f.q, [o[0] - f.p[0], o[1] - f.p[1], o[2] - f.p[2]]),
        rad = Math.hypot(l[0], l[2]),
        pen = f.r + 0.75 - rad;
      if (pen > 0 && Math.abs(l[1]) < f.th / 2 + 0.25 && rad > 0.01) {
        const n = qrot(f.q, [l[0] / rad, 0.35, l[2] / rad]),
          un = (c.vel[0] - f.v[0]) * n[0] + (c.vel[1] - f.v[1]) * n[1] + (c.vel[2] - f.v[2]) * n[2];
        if (un < 0) {
          const j = (-1.15 * un) / (1 / c.mass + 1 / f.m);
          for (let a = 0; a < 3; a++) {
            c.vel[a] += (n[a] * j) / c.mass;
            f.v[a] -= (n[a] * j) / f.m;
          }
          if (un < -1.5) c.events.push({ type: 'hit', v: -un, pos: [o[0], o[1], o[2]] });
          if (un < -14) c.crash(-un);
        }
        c.pos[0] += n[0] * pen * 0.3;
        c.pos[2] += n[2] * pen * 0.3;
      }
    }
  }
  fx += (f.home[0] - f.p[0]) * f.m * 0.0016;
  fz += (f.home[2] - f.p[2]) * f.m * 0.0016;
  const I = f.m * f.r * f.r * 0.26,
    Iy = f.m * f.r * f.r * 0.5;
  f.v[0] += (fx / f.m) * dt;
  f.v[1] += (fy / f.m) * dt;
  f.v[2] += (fz / f.m) * dt;
  const d = Math.exp(-1.3 * dt);
  f.w[0] = (f.w[0] + (tx / I) * dt) * d;
  f.w[1] = (f.w[1] + (ty / Iy) * dt) * d;
  f.w[2] = (f.w[2] + (tz / I) * dt) * d;
  const [x, y, z, s] = f.q,
    h2 = dt / 2,
    [wx, wy, wz] = f.w;
  f.q = qnorm([
    x + h2 * (wx * s + wy * z - wz * y),
    y + h2 * (wy * s + wz * x - wx * z),
    z + h2 * (wz * s + wx * y - wy * x),
    s - h2 * (wx * x + wy * y + wz * z),
  ]);
  for (let a = 0; a < 3; a++) f.p[a] += f.v[a] * dt;
}
