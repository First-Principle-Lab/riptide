// The one water surface: wind sea + refracted swell and surf + interactive grids. shaders/water.wgsl mirrors `surface` line by line.
import { TAU, sat, smooth, clamp } from '../core/math.ts';
import { Ocean } from './ocean.ts';
import { Swe, FINE, COARSE } from './swe.ts';
import type { WorldMap } from './worldmap.ts';
import { SWELL_W } from './worlddef.ts';
export const BREAK_K = 0.42; // breaker amplitude limit as a fraction of depth (H/d = 0.84)
export class Water {
  ocean: Ocean;
  fine: Swe;
  coarse: Swe;
  map: WorldMap;
  t = 0;
  hs = 1;
  swell = 0.12;
  surf = 1.3;
  set = 1; // spectral wave height, open swell amplitude, storm-shelf surf amplitude, set modulation
  constructor(map: WorldMap, seed: number, solid: (x: number, z: number) => boolean) {
    this.map = map;
    this.ocean = new Ocean(seed);
    this.fine = new Swe(FINE, map, solid);
    this.coarse = new Swe(COARSE, map, solid);
  }
  // result of the last query
  h = 0;
  vy = 0;
  vx = 0;
  vz = 0;
  nx = 0;
  ny = 1;
  nz = 0;
  brk = 0;
  depth = 0;
  att = 1;
  private sx = 0;
  private sz = 0;
  private sh = 0;
  private sv = 0;
  /** Swell at an undisplaced position. Trochoid offshore; peaks, leans forward and breaks as depth runs out. */
  private swellAt(x: number, z: number, dep: number) {
    const m = this.map;
    this.sx = this.sz = this.sh = this.sv = 0;
    this.brk = 0;
    const group = 0.72 + 0.28 * Math.sin(m.phase * 0.17 - SWELL_W * 0.17 * this.t);
    let a = (m.swellA * this.swell + m.swellB * this.surf) * group;
    if (a < 0.004 || dep < 0.02) return;
    const cap = BREAK_K * dep,
      r = a / cap;
    a = cap * (1 - Math.exp(-r * (1 + 0.35 * r)));
    const k = Math.max(Math.hypot(m.gx, m.gz), 1e-4),
      sharp = sat(a / dep / BREAK_K),
      pw = 1 + 7 * sharp * sharp,
      b = smooth(0.7, 1.5, r);
    this.brk = b;
    let th = (SWELL_W * this.t - m.phase) % TAU;
    const c = 0.5 + 0.5 * Math.cos(th),
      f = Math.pow(c, pw),
      mean = 1 / Math.sqrt(1 + Math.PI * pw * 0.955),
      H = 2 * a,
      ux = m.gx / k,
      uz = m.gz / k;
    const lean = Math.min(b * H * 1.25, 0.86 / (k * Math.sqrt(pw * 0.5) * 0.62)) * f - a * 0.55 * (1 - sharp) * Math.sin(th);
    this.sh = H * (f - mean);
    this.sx = ux * lean;
    this.sz = uz * lean;
    const s = Math.sin(th);
    this.sv = c > 1e-4 ? -H * pw * Math.pow(c, pw - 1) * 0.5 * s * SWELL_W : 0;
  }
  private field(x: number, z: number) {
    // displaced surface at grid position
    const m = this.map;
    m.sampleAux(x, z);
    const dep = Math.max(0, -m.ground(x, z));
    this.depth = dep;
    const att = m.shelter * smooth(0, 1.25 * this.hs + 0.5, dep);
    this.att = att;
    this.ocean.raw(x, z);
    this.swellAt(x, z, dep);
  }
  /** Water height at world (x,z). `it` fixed-point steps invert the horizontal displacement. */
  height(x: number, z: number, it = 7) {
    let gx = x,
      gz = z;
    for (let i = 0; i < it; i++) {
      this.field(gx, gz);
      const ex = gx + this.ocean.ox * this.att + this.sx - x,
        ez = gz + this.ocean.oz * this.att + this.sz - z;
      if (ex * ex + ez * ez < 1e-6) break;
      const w = this.brk > 0.01 ? 0.7 : 1;
      gx -= ex * w;
      gz -= ez * w;
    }
    return (this.h = this.ocean.oh * this.att + this.sh + this.fine.sample(x, z) + this.coarse.sample(x, z));
  }
  // Fast path for hulls: solve the inversion once per craft and reuse the offset field for nearby points.
  private cx = 0;
  private cz = 0;
  private catt = 1;
  private cdep = 0;
  private cph = 0;
  private cgx = 0;
  private cgz = 0;
  private cA = 0;
  private cB = 0;
  gox = 0;
  goz = 0;
  focus(x: number, z: number) {
    this.height(x, z, 6);
    const o = this.ocean;
    this.gox = o.ox * this.att + this.sx;
    this.goz = o.oz * this.att + this.sz;
    this.cx = x;
    this.cz = z;
    this.catt = this.att;
    this.cdep = this.depth;
    const m = this.map;
    this.cph = m.phase;
    this.cgx = m.gx;
    this.cgz = m.gz;
    this.cA = m.swellA;
    this.cB = m.swellB;
  }
  /** Height and velocity near the last focus point (within a few metres). */
  near(x: number, z: number) {
    const o = this.ocean,
      m = this.map;
    let gx = x - this.gox,
      gz = z - this.goz;
    const bx = this.cx - this.gox,
      bz = this.cz - this.goz;
    this.att = this.catt;
    m.swellA = this.cA;
    m.swellB = this.cB;
    m.gx = this.cgx;
    m.gz = this.cgz;
    for (let i = 0; i < 2; i++) {
      o.raw(gx, gz);
      m.phase = this.cph + (gx - bx) * this.cgx + (gz - bz) * this.cgz;
      this.swellAt(gx, gz, this.cdep);
      if (i === 0) {
        gx = x - o.ox * this.catt - this.sx;
        gz = z - o.oz * this.catt - this.sz;
      }
    }
    this.fine.sample(x, z);
    this.coarse.sample(x, z);
    this.h = o.oh * this.catt + this.sh + this.fine.hh + this.coarse.hh;
    this.vy = o.vh * this.catt + this.sv;
    const orb = this.brk * 5.2 * sat(this.sh / 1.2);
    this.vx = o.vx * this.catt + this.fine.hu + this.coarse.hu + orb * m.gx * 9;
    this.vz = o.vz * this.catt + this.fine.hw + this.coarse.hw + orb * m.gz * 9;
    return this.h;
  }
  normalAt(x: number, z: number, e = 0.6) {
    const a = this.height(x - e, z, 5) - this.height(x + e, z, 5),
      b = this.height(x, z - e, 5) - this.height(x, z + e, 5),
      l = Math.hypot(a, 2 * e, b);
    this.nx = a / l;
    this.ny = (2 * e) / l;
    this.nz = b / l;
  }
}
void clamp;
