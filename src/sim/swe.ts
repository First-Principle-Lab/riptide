// Interactive height field: linear shallow-water equations on a staggered grid that scrolls with the rider.
// Two instances run: a fine one for hulls and wakes, a coarse one for calving ice, ferries, lava and explosions.
import { G } from './ocean.ts';
import { F32, K } from './kernels.ts';
import { clamp } from '../core/math.ts';
import type { WorldMap } from './worldmap.ts';
/** Fastest wash in m/s that a jet can build up in one patch of the fine grid. */
const WASH = 1.4;
export interface SweCfg {
  n: number;
  dx: number;
  dt: number;
  depth: number;
  damp: number;
  /** Height in metres at which adding more water starts to have less effect. */ full: number;
  /** Share of the height beyond the breaking limit that is lost each step. */ brk: number;
}
export const FINE: SweCfg = { n: 256, dx: 0.5, dt: 1 / 60, depth: 3.2, damp: 0.16, full: 0.8, brk: 0.16 };
export const COARSE: SweCfg = { n: 256, dx: 2.5, dt: 1 / 30, depth: 9, damp: 0.02, full: 4, brk: 0 };
export class Swe {
  c: SweCfg;
  private H: F32;
  private U: F32;
  private V: F32;
  private D: F32;
  private S: F32;
  private PX: F32;
  private TMP: F32;
  ox = -1e6;
  oz = -1e6; // cell index of the window's corner
  private map: WorldMap;
  solid: (x: number, z: number) => boolean;
  private dirty = false;
  /** Changes whenever the heights do, so the renderer only uploads what is new. */ rev = 0;
  get h() {
    return this.H.a;
  }
  get u() {
    return this.U.a;
  }
  get v() {
    return this.V.a;
  }
  /** Water depth used for flux; 0 is a wall. */ get d() {
    return this.D.a;
  }
  private get src() {
    return this.S.a;
  }
  constructor(c: SweCfg, map: WorldMap, solid: (x: number, z: number) => boolean) {
    this.c = c;
    const s = c.n * c.n;
    this.H = new F32(s);
    this.U = new F32(s);
    this.V = new F32(s);
    this.D = new F32(s);
    this.S = new F32(s);
    this.PX = new F32(c.n);
    this.TMP = new F32(c.n);
    this.map = map;
    this.solid = solid;
    for (let i = 0; i < c.n; i++) {
      const e = Math.min(i, c.n - 1 - i);
      this.PX.a[i] = e < 14 ? 1 - 0.14 * ((14 - e) / 14) ** 2 : 1;
    }
  }
  private fillCell(i: number, j: number) {
    this.rev++;
    const h = this.h,
      u = this.u,
      v = this.v,
      d = this.d;
    const m = this.c.n - 1,
      o = (j & m) * this.c.n + (i & m),
      x = (i + 0.5) * this.c.dx,
      z = (j + 0.5) * this.c.dx;
    h[o] = u[o] = v[o] = 0;
    const dep = -this.map.ground(x, z);
    d[o] = dep < 0.12 || this.solid(x, z) ? 0 : Math.min(dep, this.c.depth);
  }
  /** Move the window so that (x,z) is near its centre; newly exposed cells start calm. */
  center(x: number, z: number) {
    const n = this.c.n,
      nx = Math.floor(x / this.c.dx) - n / 2,
      nz = Math.floor(z / this.c.dx) - n / 2;
    let ex = nx - this.ox,
      ez = nz - this.oz;
    if (Math.abs(ex) >= n || Math.abs(ez) >= n) {
      this.ox = nx;
      this.oz = nz;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.fillCell(nx + i, nz + j);
      return;
    }
    while (ex > 0) {
      for (let j = 0; j < n; j++) this.fillCell(this.ox + n, this.oz + j);
      this.ox++;
      ex--;
    }
    while (ex < 0) {
      this.ox--;
      for (let j = 0; j < n; j++) this.fillCell(this.ox, this.oz + j);
      ex++;
    }
    while (ez > 0) {
      for (let i = 0; i < n; i++) this.fillCell(this.ox + i, this.oz + n);
      this.oz++;
      ez--;
    }
    while (ez < 0) {
      this.oz--;
      for (let i = 0; i < n; i++) this.fillCell(this.ox + i, this.oz);
      ez++;
    }
  }
  refresh(x: number, z: number, r: number) {
    const a = Math.floor((x - r) / this.c.dx),
      b = Math.floor((x + r) / this.c.dx),
      c = Math.floor((z - r) / this.c.dx),
      e = Math.floor((z + r) / this.c.dx);
    for (let j = c; j <= e; j++)
      for (let i = a; i <= b; i++)
        if (this.inside(i, j)) {
          const o = (j & (this.c.n - 1)) * this.c.n + (i & (this.c.n - 1)),
            h = this.h[o];
          this.fillCell(i, j);
          if (this.d[o] > 0) this.h[o] = h;
        }
  }
  inside(i: number, j: number) {
    return i >= this.ox + 1 && j >= this.oz + 1 && i < this.ox + this.c.n - 1 && j < this.oz + this.c.n - 1;
  }
  /** Displace `vol` m³ of water (positive raises) around (x,z) over radius r. */
  add(x: number, z: number, vol: number, r: number) {
    const dx = this.c.dx,
      n = this.c.n,
      m = n - 1,
      R = Math.max(r, dx * 1.01),
      a = Math.floor((x - R) / dx),
      b = Math.floor((x + R) / dx),
      c = Math.floor((z - R) / dx),
      e = Math.floor((z + R) / dx);
    let w = 0;
    for (let j = c; j <= e; j++)
      for (let i = a; i <= b; i++) {
        const q = 1 - (((i + 0.5) * dx - x) ** 2 + ((j + 0.5) * dx - z) ** 2) / (R * R);
        if (q > 0) w += q * q;
      }
    if (w === 0) return;
    const k = vol / (w * dx * dx);
    for (let j = c; j <= e; j++)
      for (let i = a; i <= b; i++) {
        if (!this.inside(i, j)) continue;
        const q = 1 - (((i + 0.5) * dx - x) ** 2 + ((j + 0.5) * dx - z) ** 2) / (R * R);
        if (q > 0) {
          const o = (j & m) * n + (i & m);
          if (this.d[o] > 0) {
            // water cannot be heaped up or dug out for ever: past `full` a hull only stirs what is already there
            const pile = (k > 0 ? this.h[o] : -this.h[o]) - this.c.full;
            this.src[o] += k * q * q * (pile > 0 ? Math.max(0, 1 - pile / (this.c.full * 0.6)) : 1);
          }
        }
      }
    this.dirty = true;
  }
  /** Push the water at (x,z) with a velocity change, e.g. the wash of a jet. A jet held on one spot cannot drive the water faster than `WASH`, or it would stand up as a wall. */
  push(x: number, z: number, vx: number, vz: number) {
    const s = Math.hypot(vx, vz);
    if (s < 1e-9) return;
    const i = Math.floor(x / this.c.dx),
      j = Math.floor(z / this.c.dx);
    if (!this.inside(i, j)) return;
    const n = this.c.n,
      m = n - 1;
    for (let b = 0; b < 2; b++)
      for (let a = 0; a < 2; a++) {
        const o = ((j + b) & m) * n + ((i + a) & m);
        if (this.d[o] > 0) {
          const k = 0.25 * clamp((WASH - (this.u[o] * vx + this.v[o] * vz) / s) / (WASH - 1), 0, 1);
          this.u[o] += vx * k;
          this.v[o] += vz * k;
        }
      }
  }
  step() {
    this.rev++;
    const c = this.c;
    K.swe_step(
      this.H.ptr,
      this.U.ptr,
      this.V.ptr,
      this.D.ptr,
      this.S.ptr,
      c.n,
      (G * c.dt) / c.dx,
      c.dt / c.dx,
      Math.exp(-c.damp * c.dt),
      this.PX.ptr,
      this.PX.ptr,
      this.ox,
      this.oz,
      this.dirty ? 1 : 0,
      this.TMP.ptr,
      c.brk,
    );
    this.dirty = false;
  }
  hh = 0;
  hv = 0;
  hu = 0;
  hw = 0;
  /** Height and surface velocity at (x,z); zero outside the window, faded near its edge. */
  sample(x: number, z: number) {
    const dx = this.c.dx,
      n = this.c.n,
      m = n - 1,
      fx = x / dx - 0.5,
      fz = z / dx - 0.5,
      i = Math.floor(fx),
      j = Math.floor(fz);
    if (!this.inside(i, j) || !this.inside(i + 1, j + 1)) {
      this.hh = this.hu = this.hw = 0;
      return 0;
    }
    const a = fx - i,
      b = fz - j,
      o = (j & m) * n + (i & m),
      p = (j & m) * n + ((i + 1) & m),
      q = ((j + 1) & m) * n + (i & m),
      r = ((j + 1) & m) * n + ((i + 1) & m),
      w3 = a * b,
      w1 = a - w3,
      w2 = b - w3,
      w0 = 1 - a - w2;
    this.hh = this.h[o] * w0 + this.h[p] * w1 + this.h[q] * w2 + this.h[r] * w3;
    this.hu = this.u[o] * w0 + this.u[p] * w1 + this.u[q] * w2 + this.u[r] * w3;
    this.hw = this.v[o] * w0 + this.v[p] * w1 + this.v[q] * w2 + this.v[r] * w3;
    return this.hh;
  }
  snapshot() {
    return {
      h: this.h.slice(),
      u: this.u.slice(),
      v: this.v.slice(),
      d: this.d.slice(),
      s: this.src.slice(),
      dirty: this.dirty,
      ox: this.ox,
      oz: this.oz,
    };
  }
  restore(s: ReturnType<Swe['snapshot']>) {
    this.rev++;
    this.h.set(s.h);
    this.u.set(s.u);
    this.v.set(s.v);
    this.d.set(s.d);
    this.ox = s.ox;
    this.oz = s.oz;
    this.src.set(s.s);
    this.dirty = s.dirty;
  }
  clear() {
    this.ox = this.oz = -1e6;
  }
}
