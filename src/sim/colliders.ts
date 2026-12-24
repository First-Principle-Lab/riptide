// Static solids (quays, hulls, pylons, rocks, gates) in a uniform grid, tested against three spheres along the hull.
import type { Craft } from './craft.ts';
import { clamp, qrot, type V3 } from '../core/math.ts';
export interface Box {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  yaw: number;
  tag?: string;
  on?: boolean;
}
const CELL = 32;
const S: { z: number; y: number; r: number }[] = [
  { z: -1.05, y: 0, r: 0.5 },
  { z: 0, y: 0.05, r: 0.62 },
  { z: 1.0, y: 0, r: 0.58 },
];
export class Colliders {
  boxes: Box[] = [];
  private grid = new Map<number, Box[]>();
  hits: { tag: string; craft: number; v: number }[] = [];
  private key(i: number, j: number) {
    return (i + 2048) * 8192 + j + 2048;
  }
  add(b: Box) {
    b.on ??= true;
    this.boxes.push(b);
    const r = Math.hypot(b.hx, b.hz) + 2;
    for (let i = Math.floor((b.x - r) / CELL); i <= Math.floor((b.x + r) / CELL); i++)
      for (let j = Math.floor((b.z - r) / CELL); j <= Math.floor((b.z + r) / CELL); j++) {
        const k = this.key(i, j);
        let a = this.grid.get(k);
        if (!a) this.grid.set(k, (a = []));
        a.push(b);
      }
    return b;
  }
  /** Is this point at the waterline inside something solid? Used as the wall mask of the interactive water. */
  solidAt(x: number, z: number) {
    const l = this.grid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (l)
      for (const b of l) {
        if (!b.on || b.y - b.hy > 0.1 || b.y + b.hy < -0.1) continue;
        const dx = x - b.x,
          dz = z - b.z,
          c = Math.cos(b.yaw),
          s = Math.sin(b.yaw);
        if (Math.abs(dx * c + dz * s) < b.hx && Math.abs(-dx * s + dz * c) < b.hz) return true;
      }
    return false;
  }
  collide(c: Craft, ox: number, oy: number, oz: number, _dt: number) {
    const l = this.grid.get(this.key(Math.floor(ox / CELL), Math.floor(oz / CELL)));
    if (!l) return;
    for (const s of S) {
      const o = qrot(c.q, [0, s.y, s.z]);
      for (const b of l) {
        if (!b.on) continue;
        const px = ox + o[0],
          py = oy + o[1],
          pz = oz + o[2];
        const co = Math.cos(b.yaw),
          si = Math.sin(b.yaw),
          dx = px - b.x,
          dy = py - b.y,
          dz = pz - b.z,
          lx = dx * co + dz * si,
          lz = -dx * si + dz * co;
        const qx = clamp(lx, -b.hx, b.hx),
          qy = clamp(dy, -b.hy, b.hy),
          qz = clamp(lz, -b.hz, b.hz);
        let ex = lx - qx,
          ey = dy - qy,
          ez = lz - qz,
          d = Math.hypot(ex, ey, ez),
          pen: number;
        if (d >= s.r) continue;
        if (d > 1e-6) {
          ex /= d;
          ey /= d;
          ez /= d;
          pen = s.r - d;
        } else {
          const ax = b.hx - Math.abs(lx),
            ay = b.hy - Math.abs(dy),
            az = b.hz - Math.abs(lz);
          if (ax < az && ax < ay) {
            ex = Math.sign(lx);
            ey = ez = 0;
            pen = ax + s.r;
          } else if (az < ay) {
            ez = Math.sign(lz);
            ex = ey = 0;
            pen = az + s.r;
          } else {
            ey = Math.sign(dy);
            ex = ez = 0;
            pen = ay + s.r;
          }
        }
        const n: V3 = [ex * co - ez * si, ey, ex * si + ez * co];
        this.respond(c, [px, py, pz], n, pen, b.tag ?? '', 0.25);
      }
    }
  }
  respond(c: Craft, p: V3, n: V3, pen: number, tag: string, rest: number) {
    const push = Math.min(pen, 0.6);
    c.pos[0] += n[0] * push;
    c.pos[1] += n[1] * push;
    c.pos[2] += n[2] * push;
    const r: V3 = [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]],
      w = c.w;
    const v: V3 = [c.vel[0] + w[1] * r[2] - w[2] * r[1], c.vel[1] + w[2] * r[0] - w[0] * r[2], c.vel[2] + w[0] * r[1] - w[1] * r[0]],
      vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
    if (vn >= 0) return;
    const rn: V3 = [r[1] * n[2] - r[2] * n[1], r[2] * n[0] - r[0] * n[2], r[0] * n[1] - r[1] * n[0]],
      I = c.spec.inertia,
      inv = 1 / c.mass + (rn[0] ** 2 + rn[1] ** 2 + rn[2] ** 2) / ((I[0] + I[1]) * 0.6),
      j = (-(1 + rest) * vn) / inv;
    const t: V3 = [v[0] - vn * n[0], v[1] - vn * n[1], v[2] - vn * n[2]],
      ts = Math.hypot(t[0], t[1], t[2]) + 1e-6,
      jf = Math.min(0.22 * j, (ts * c.mass) / 3);
    const J: V3 = [n[0] * j - (t[0] / ts) * jf, n[1] * j - (t[1] / ts) * jf, n[2] * j - (t[2] / ts) * jf];
    for (let a = 0; a < 3; a++) c.vel[a] += J[a] / c.mass;
    c.L[0] += (r[1] * J[2] - r[2] * J[1]) * 0.6;
    c.L[1] += (r[2] * J[0] - r[0] * J[2]) * 0.6;
    c.L[2] += (r[0] * J[1] - r[1] * J[0]) * 0.6;
    if (-vn > 1.2) {
      c.events.push({ type: 'hit', v: -vn, pos: p });
      this.hits.push({ tag, craft: c.id, v: -vn });
    }
    if (-vn > 13) c.crash(-vn);
  }
}
