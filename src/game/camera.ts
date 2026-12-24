// Cameras: chase, helmet, free, trackside, and the ones that fly to an opening gate.
import {
  clamp,
  damp,
  lerp,
  qaxis,
  qfromBasis,
  qmul,
  qrot,
  qslerp,
  qyaw,
  sat,
  smooth,
  wrapPi,
  yawOf,
  type Q4,
  type V3,
} from '../core/math.ts';
import type { World } from '../sim/world.ts';
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  len = (a: V3) => Math.hypot(...a),
  nrm = (a: V3): V3 => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  crs = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const lookAt = (from: V3, to: V3, up: V3 = [0, 1, 0]): Q4 => {
  const z = nrm(sub(from, to));
  let x = crs(up, z);
  if (len(x) < 1e-3) x = [1, 0, 0];
  x = nrm(x);
  return qfromBasis(x, crs(z, x), z);
};
/** The middle of machine and rider, whichever way up they are. */
export const middle = (s: Subject): V3 => {
  const m = qrot(s.q, [0, 0.62, 0.1]);
  return [s.p[0] + m[0], s.p[1] + m[1], s.p[2] + m[2]];
};
export interface Subject {
  p: V3;
  q: Q4;
  v: V3;
  steer: number;
  airborne: boolean;
  air: number;
  track: boolean;
  up: V3;
  boost: boolean;
  on: boolean;
  rag: V3 | null;
}
export class Cameras {
  p: V3 = [0, 4, 10];
  q: Q4 = [0, 0, 0, 1];
  fov = 1.05;
  /** What the lens shows this frame: the field of view with punches on it. */
  view = 0;
  mode = 0;
  cut = true;
  private yaw = 0;
  private pitch = 0.16;
  private up: V3 = [0, 1, 0];
  private dist = 6;
  private hgt = 0;
  private shakeT = 0;
  private shakeA = 0;
  private oy = 0;
  private op = 0;
  private idle = 0;
  /** 1 while the player is looking around: automatic moves wait. */ private mine = 0;
  private look: V3 = [0, 0, 0];
  private focus: V3 = [0, 0, 0];
  private roll = 0;
  t = 0;
  free = { p: [0, 5, 0] as V3, yaw: 0, pitch: 0, roll: 0, fov: 0.9, on: false };
  cine: { from: V3; to: V3; look: V3; look2?: V3; t: number; dur: number; fov: number } | null = null;
  shake(a: number) {
    this.shakeA = Math.min(1.4, this.shakeA + a);
  }
  // the camera has weight: springs that landings, launches and boosts push on
  private dip = 0;
  private dipV = 0;
  private lens = 0;
  private pushed = 0;
  private spWas = 0;
  private acc = 0;
  private tremble = 0;
  private hang = 0;
  private side0 = 1;
  /** A landing at `v` m/s pushes the camera down; it swings back over half a second. */
  thud(v: number) {
    this.dipV -= Math.min(5.5, v * 0.42);
  }
  /** A short opening (+) or closing (-) of the lens. */
  punch(k: number) {
    this.lens = clamp(this.lens + k, -0.2, 0.22);
  }
  snap(s: Subject) {
    this.cut = true;
    const f = qrot(s.q, [0, 0, -1]);
    this.yaw = Math.atan2(f[0], -f[2]);
    this.focus = [...s.p];
    this.up = [0, 1, 0];
    this.dist = 6;
    this.oy = this.op = 0;
  }
  update(dt: number, s: Subject, W: World, o: { fov: number; shake: number; back: boolean; ox: number; oy: number; hang: boolean; rest: number }) {
    this.t += dt;
    this.dipV += (-this.dip * 120 - this.dipV * 11) * dt;
    this.dip = clamp(this.dip + this.dipV * dt, -0.75, 0.4);
    this.lens *= Math.exp(-dt * 3.2);
    const sp = len(s.v),
      hv = Math.hypot(s.v[0], s.v[2]);
    const tgt: V3 = s.rag ?? s.p;
    const kf = damp(s.rag ? 5 : 30, dt);
    for (let i = 0; i < 3; i++) this.focus[i] += (tgt[i] - this.focus[i]) * kf;
    if (len(sub(this.focus, tgt)) > 14) {
      this.focus = [...tgt];
      this.cut = true;
    }
    // looking around: to the right is to the right, all the way round, and up as far as the sky
    const turned = Math.abs(o.ox) + Math.abs(o.oy) > 1e-4;
    if (turned) {
      this.oy = wrapPi(this.oy + o.ox);
      this.op = clamp(this.op + o.oy, -0.55 - this.pitch, 1.25 - this.pitch);
      this.idle = 0;
      // the picture turns in this very frame; the springs below only see to the rest
      if (this.mode !== 2 && !this.cut) {
        const t = qaxis(this.up, -o.ox),
          a = qrot(t, sub(this.p, this.focus)),
          b = qrot(t, sub(this.look, this.focus));
        for (let i = 0; i < 3; i++) {
          this.p[i] = this.focus[i] + a[i];
          this.look[i] = this.focus[i] + b[i];
        }
      }
    } else if ((this.idle += dt) > o.rest && sp > 3) {
      const k = 1 - damp(3 * smooth(0, 0.6, this.idle - o.rest), dt);
      this.oy *= k;
      this.op *= k;
    }
    this.mine += (+(this.idle < 0.9 && Math.abs(this.oy) + Math.abs(this.op) > 0.02) - this.mine) * damp(5, dt);
    const f = qrot(s.q, [0, 0, -1]),
      fh = Math.hypot(f[0], f[2]);
    const face = Math.atan2(f[0], -f[2]),
      head = Math.atan2(s.v[0], -s.v[2]);
    const w = s.airborne ? 0 : sat((hv - 3) / 10) * 0.55; // on the water follow the hull and drift angle; in the air follow the flight path so that spins read
    let want = this.yaw;
    if (s.airborne && hv > 5) want = head;
    else if (fh > 0.35) want = face + wrapPi(head - face) * w * (Math.abs(wrapPi(head - face)) < 1.4 ? 1 : 0);
    this.yaw += wrapPi(want - this.yaw) * damp(s.airborne ? 2.2 : s.track ? 7.5 : 4.2, dt);
    this.yaw = wrapPi(this.yaw);
    const upT: V3 = s.track && !s.airborne ? nrm([s.up[0] * 0.8, s.up[1] * 0.8 + 0.2, s.up[2] * 0.8]) : [0, 1, 0];
    const ku = damp(s.track ? 6 : 3.4, dt);
    this.up = nrm([lerp(this.up[0], upT[0], ku), lerp(this.up[1], upT[1], ku), lerp(this.up[2], upT[2], ku)]);
    const spd = smooth(6, 42, sp);
    if (s.boost && !this.pushed) this.punch(0.07);
    this.pushed = +s.boost;
    const raw = clamp((sp - this.spWas) / Math.max(dt, 1e-3), -30, 30);
    this.spWas = sp;
    this.acc += ((s.airborne || s.rag ? 0 : raw) - this.acc) * damp(3.2, dt);
    this.tremble += (((s.airborne ? 0.25 : 1) * smooth(24, 42, sp) * (s.boost ? 1.7 : 1) - this.tremble) * damp(5, dt)) as number;
    if (this.mode === 2 && s.on) {
      // helmet
      const hp = qrot(s.q, [0, 1.42, 0.12]);
      this.p = [s.p[0] + hp[0], s.p[1] + hp[1], s.p[2] + hp[2]];
      const lk = qmul(
        s.q,
        qmul(qaxis([0, 1, 0], -(s.steer * 0.12 + this.oy + (o.back ? Math.PI : 0))), qaxis([1, 0, 0], -0.1 + this.op * -1)),
      );
      this.q = qslerp(this.q, lk, damp(28, dt));
      this.fov += (1.22 * o.fov + spd * 0.22 - this.fov) * damp(4, dt);
      this.finish(dt, o.shake);
      return;
    }
    // time stretches at the top of a jump: the camera swings out to the side and comes closer
    if (o.hang && this.hang < 0.02) this.side0 = s.steer > 0.05 ? -1 : s.steer < -0.05 ? 1 : -this.side0;
    this.hang += (+o.hang - this.hang) * damp(o.hang ? 9 : 2.6, dt);
    const far = this.mode === 1 ? 1.65 : 1;
    const dT =
      (lerp(4.5, 5.3, spd) +
        (s.airborne ? Math.min(2.6, s.air * 1.5) : 0) +
        clamp(this.acc * 0.09, -0.7, 0.9) -
        this.hang * 3.3 +
        (s.boost ? 0.5 : 0) +
        (s.rag ? 2 : 0)) *
      far;
    this.dist += (dT - this.dist) * damp(3, dt);
    const slope = s.track ? 0 : clamp(s.v[1] * 0.012, -0.22, 0.22);
    this.pitch += (0.155 - slope * (s.airborne ? 1.6 : 0.6) + (s.airborne ? 0.07 : 0) - this.pitch) * damp(3, dt);
    const all = this.pitch + this.op - this.hang * 0.1,
      y = this.yaw + this.oy + this.hang * 0.95 * this.side0 * (1 - this.mine) + (o.back ? Math.PI : 0),
      pi = clamp(all, -0.12, 1.3),
      rise = this.op < 0 ? Math.tan(clamp(pi - all, 0, 0.6)) : 0; // lower than this the camera would be in the sea, so it looks up instead
    let dir: V3 = [-Math.sin(y) * Math.cos(pi), Math.sin(pi), Math.cos(y) * Math.cos(pi)];
    if (s.track && !s.airborne) {
      // hold the camera behind the hull along the deck, so that loops turn with you
      const u = this.up,
        b = qrot(qaxis(u, -this.oy - (o.back ? Math.PI : 0)), qrot(s.q, [0, 0, 1])),
        d2 = nrm([
          b[0] * Math.cos(pi) + u[0] * Math.sin(pi),
          b[1] * Math.cos(pi) + u[1] * Math.sin(pi),
          b[2] * Math.cos(pi) + u[2] * Math.sin(pi),
        ]);
      const steep = smooth(0.92, 0.6, s.up[1]);
      dir = nrm([lerp(dir[0], d2[0], steep), lerp(dir[1], d2[1], steep), lerp(dir[2], d2[2], steep)]);
    }
    const hi = 1.02 + this.dip * 0.55 * Math.min(1, o.shake);
    const c: V3 = [this.focus[0] + this.up[0] * hi, this.focus[1] + this.up[1] * hi, this.focus[2] + this.up[2] * hi];
    let want2: V3 = [c[0] + dir[0] * this.dist, c[1] + dir[1] * this.dist, c[2] + dir[2] * this.dist];
    want2 = this.clear(c, want2, W);
    const kp = this.cut ? 1 : damp(26, dt);
    this.p = this.cut ? want2 : [lerp(this.p[0], want2[0], kp), lerp(this.p[1], want2[1], kp), lerp(this.p[2], want2[2], kp)];
    if (!this.cut) {
      const v = s.v,
        e = 1 - kp;
      for (let i = 0; i < 3; i++) this.p[i] += v[i] * dt * e;
    }
    const ah = lerp(1.2, 4.5, spd) * (1 - this.hang * 0.8) * (o.back ? -1 : 1) * smooth(0.6, 0.15, Math.abs(this.oy)),
      up = rise * this.dist;
    const l: V3 = [
      c[0] - dir[0] * ah + this.up[0] * up,
      c[1] - dir[1] * ah * 0.2 + 0.25 + this.up[1] * up,
      c[2] - dir[2] * ah + this.up[2] * up,
    ];
    this.look = this.cut
      ? l
      : [
          lerp(this.look[0] + s.v[0] * dt, l[0], damp(18, dt)),
          lerp(this.look[1] + s.v[1] * dt, l[1], damp(18, dt)),
          lerp(this.look[2] + s.v[2] * dt, l[2], damp(18, dt)),
        ];
    this.roll += ((s.track ? 0 : -s.steer * 0.085 * spd) - this.roll) * damp(3.6, dt);
    this.q = qmul(lookAt(this.p, this.look, this.up), qaxis([0, 0, 1], this.roll));
    this.fov += ((0.96 + spd * 0.24 + (s.boost ? 0.13 : 0)) * o.fov - this.fov) * damp(3.5, dt);
    this.finish(dt, o.shake);
  }
  /** Keep out of the sea, the ground and the scenery. */
  private clear(c: V3, w: V3, W: World): V3 {
    let k = 1;
    for (let i = 1; i <= 6; i++) {
      const t = i / 6,
        x = lerp(c[0], w[0], t),
        y = lerp(c[1], w[1], t),
        z = lerp(c[2], w[2], t);
      if (W.map.ground(x, z) > y - 0.5 || (y < 5 && W.col.solidAt(x, z))) {
        k = Math.max(0.28, t - 1 / 6);
        break;
      }
    }
    const p: V3 = [lerp(c[0], w[0], k), lerp(c[1], w[1], k), lerp(c[2], w[2], k)];
    if (p[1] < 9 && c[1] > -0.6) {
      const h = Math.max(W.water.height(p[0], p[2], 5) + 0.55, W.map.ground(p[0], p[2]) + 0.6);
      this.hgt += (h - this.hgt) * 0.5;
      p[1] = Math.max(p[1], h, this.hgt);
    }
    return p;
  }
  private finish(dt: number, k: number) {
    this.shakeT += dt * 31;
    this.shakeA *= Math.exp(-dt * 5.5);
    const a = this.shakeA * this.shakeA * 0.05 * k,
      n = (s: number) => Math.sin(this.shakeT * s) + Math.sin(this.shakeT * s * 1.73 + 2);
    this.view = this.fov * (1 + this.lens);
    const b = a + this.tremble * 0.0011 * k;
    if (b > 1e-5) this.q = qmul(this.q, qmul(qaxis([1, 0, 0], n(1) * b), qaxis([0, 0, 1], n(0.83) * b * 0.8)));
  }
  /** Fly a short path; returns false when it is over. */
  film(dt: number) {
    const c = this.cine;
    if (!c) return false;
    const first = c.t === 0;
    c.t += dt;
    const t = sat(c.t / c.dur),
      e = t * t * (3 - 2 * t);
    this.p = [lerp(c.from[0], c.to[0], e), lerp(c.from[1], c.to[1], e), lerp(c.from[2], c.to[2], e)];
    const l = c.look2 ?? c.look;
    this.q = lookAt(this.p, [lerp(c.look[0], l[0], e), lerp(c.look[1], l[1], e), lerp(c.look[2], l[2], e)]);
    this.fov = c.fov;
    this.cut = first;
    if (t >= 1) {
      this.cine = null;
      this.cut = true;
      return false;
    }
    return true;
  }
  fly(dt: number, mv: V3, dx: number, dy: number, roll: number, W: World) {
    const F = this.free;
    F.yaw = wrapPi(F.yaw + dx);
    F.pitch = clamp(F.pitch - dy, -1.5, 1.5);
    F.roll = clamp(F.roll + roll * dt, -1.2, 1.2);
    const q = qmul(qyaw(F.yaw), qaxis([1, 0, 0], F.pitch)),
      d = qrot(q, mv);
    F.p = [F.p[0] + d[0] * dt, F.p[1] + d[1] * dt, F.p[2] + d[2] * dt];
    F.p[1] = Math.max(F.p[1], W.map.ground(F.p[0], F.p[2]) + 0.4);
    this.p = [...F.p];
    this.q = qmul(q, qaxis([0, 0, 1], F.roll));
    this.fov = F.fov;
  }
  /** Where a photographer would hang for this picture, seen from the middle of the subject: ahead of the bow, a little above, on the sunny side if nothing is in the way. */
  portrait(s: Subject, W: World, sun: V3): V3 {
    const h = Math.hypot(s.v[0], s.v[2]) > 2 ? Math.atan2(s.v[0], -s.v[2]) : yawOf(s.q),
      f = [Math.sin(h), -Math.cos(h)],
      r = [Math.cos(h), Math.sin(h)],
      lit = r[0] * sun[0] + r[1] * sun[2] > 0 ? 1 : -1,
      c = middle(s);
    if (s.track && !s.airborne) {
      // on a deck the photographer stands on it too, ahead and to one side
      return qrot(s.q, [1.9, 0.75, -5.2]);
    }
    let best: V3 = [0, 2, 5],
      room = -1;
    for (const [sd, ah, up] of [
      [lit, 4.6, 1.3],
      [-lit, 4.6, 1.3],
      [lit, -4, 1.6],
      [-lit, -4, 1.6],
    ]) {
      const w: V3 = [c[0] + f[0] * ah + r[0] * sd * 4.4, c[1] + up, c[2] + f[1] * ah + r[1] * sd * 4.4];
      w[1] = Math.max(w[1], W.water.height(w[0], w[2], 5) + 0.7, W.map.ground(w[0], w[2]) + 0.8);
      let k = 1;
      for (let i = 1; i <= 6 && k === 1; i++) {
        const t = i / 6,
          x = lerp(c[0], w[0], t),
          y = lerp(c[1], w[1], t),
          z = lerp(c[2], w[2], t);
        if (W.map.ground(x, z) > y - 0.4 || (y < 8 && W.col.solidAt(x, z))) k = t - 1 / 6;
      }
      if (k > room + 0.01) {
        room = k;
        best = sub(w, c);
      }
      if (k === 1) break;
    }
    const k = Math.max(0.45, room);
    return [best[0] * k, best[1] * k, best[2] * k];
  }
  /** On the way round the subject from one place to another, the short way, slow at both ends. */
  swing(a: V3, b: V3, t: number): V3 {
    const e = t * t * (3 - 2 * t),
      ya = Math.atan2(a[0], a[2]),
      y = ya + wrapPi(Math.atan2(b[0], b[2]) - ya) * e,
      r = lerp(Math.hypot(a[0], a[2]), Math.hypot(b[0], b[2]), e);
    this.fov += (0.74 - this.fov) * e;
    return [Math.sin(y) * r, lerp(a[1], b[1], e), Math.cos(y) * r];
  }
  /** Points the lens so that the subject stands in the right third and the caption has the left; `k` is how far it has got there. */
  compose(c: V3, k: number) {
    const e = k * k * (3 - 2 * k),
      t = sub(c, this.p);
    this.q = qmul(lookAt(this.p, [c[0] + t[2] * 0.19 * e, c[1] + 0.1, c[2] - t[0] * 0.19 * e]), qaxis([0, 0, 1], 0.05 * e));
  }
  /** Trackside operator: stands ahead of the subject and pans, then runs to the next spot. */
  private op1: { p: V3; t: number; k: number } | null = null;
  side(dt: number, s: Subject, W: World, kind: number, off = 0) {
    const sp = len(s.v);
    this.t += dt;
    const aim = (y: number): V3 => {
      const T: V3 = [s.p[0], s.p[1] + y, s.p[2]],
        d = sub(T, this.p),
        k = off * Math.tan(this.fov / 2) * 1.6;
      return [T[0] + d[2] * k, T[1], T[2] - d[0] * k];
    };
    if (kind === 1) {
      const a = this.t * 0.35;
      const w: V3 = [s.p[0] + Math.cos(a) * 7.5, s.p[1] + 2.6 + Math.sin(a * 0.7) * 1.2, s.p[2] + Math.sin(a) * 7.5];
      w[1] = Math.max(w[1], W.water.height(w[0], w[2], 5) + 0.7);
      this.p = this.cut
        ? w
        : [
            lerp(this.p[0] + s.v[0] * dt, w[0], damp(6, dt)),
            lerp(this.p[1] + s.v[1] * dt, w[1], damp(6, dt)),
            lerp(this.p[2] + s.v[2] * dt, w[2], damp(6, dt)),
          ];
      this.fov = 0.8;
      this.q = lookAt(this.p, aim(0.8));
      return;
    }
    const o = this.op1;
    if (!o || (o.t += dt) > 5 || len(sub(s.p, o.p)) > 70) {
      const d = nrm([s.v[0], 0, s.v[2]] as V3),
        sd = Math.random() < 0.5 ? -1 : 1,
        a = 12 + sp * 1.1;
      const p: V3 = [
        s.p[0] + d[0] * a - d[2] * sd * 8,
        Math.max(1.4, s.p[1] + Math.max(0, s.v[1]) * 0.5 + 1.2 + Math.random() * 2.5),
        s.p[2] + d[2] * a + d[0] * sd * 8,
      ];
      p[1] = Math.max(p[1], W.map.ground(p[0], p[2]) + 1.5, W.water.height(p[0], p[2], 5) + 1.0);
      this.op1 = { p, t: 0, k: 0 };
      this.p = p;
      this.cut = true;
    }
    this.fov = clamp(1.7 / Math.sqrt(Math.max(4, len(sub(s.p, this.p)))), 0.16, 1.0);
    const q = lookAt(this.p, aim(0.7));
    this.q = this.cut ? q : qslerp(this.q, q, damp(14, dt));
  }
  private esc = 0;
  /** A camera boat: runs beside the rider at a set offset (right, up, ahead) and drifts slowly along. */
  escort(dt: number, s: Subject, W: World, o: V3, drift: V3, fov: number, off: number) {
    this.t += dt;
    const h = Math.hypot(s.v[0], s.v[2]) > 2 ? Math.atan2(s.v[0], -s.v[2]) : yawOf(s.q);
    this.esc = this.cut ? h : this.esc + wrapPi(h - this.esc) * damp(1.6, dt);
    const c = Math.cos(this.esc),
      n = Math.sin(this.esc),
      x = o[0] + drift[0] * this.t,
      y = o[1] + drift[1] * this.t,
      z = o[2] + drift[2] * this.t;
    const w: V3 = [s.p[0] + c * x + n * z, s.p[1] + y, s.p[2] + n * x - c * z];
    w[1] = Math.max(w[1], W.water.height(w[0], w[2], 5) + 0.45, W.map.ground(w[0], w[2]) + 0.6);
    const k = damp(5, dt);
    this.p = this.cut ? w : [w[0], lerp(this.p[1], w[1], k), w[2]];
    this.fov = fov;
    const d: V3 = [s.p[0] - this.p[0], 0, s.p[2] - this.p[2]],
      f = off * Math.tan(fov / 2) * 1.6,
      q = lookAt(this.p, [s.p[0] + d[2] * f, lerp(s.p[1] + 0.75, this.p[1], 0.35), s.p[2] - d[0] * f]);
    this.q = this.cut ? q : qslerp(this.q, q, damp(9, dt));
  }
}
