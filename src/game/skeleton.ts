// The rider's body: 65 bones posed every frame from what the simulation says the rider is doing. Hands are solved onto the
// grips and feet into the footwells, so nothing floats; spine, head and hair follow from the forces.
import {
  clamp,
  damp,
  lerp,
  qaxis,
  qconj,
  qfromBasis,
  qmul,
  qnorm,
  qrot,
  qslerp,
  sat,
  smooth,
  type NumArr,
  type Q4,
  type V3,
} from '../core/math.ts';
export const BONES = 65;
export interface BoneDef {
  n: string;
  p: number;
  h: V3;
}
export interface BodyMeta {
  height: number;
  eye: V3;
  tip: Record<string, V3>;
  ball: Record<string, V3>;
  ground: number;
}
const v = (a: NumArr, i: number): V3 => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
const add = (a: NumArr, b: NumArr, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  sub = (a: NumArr, b: NumArr): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a: NumArr, b: NumArr) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a: NumArr) => Math.hypot(a[0], a[1], a[2]),
  nrm = (a: NumArr): V3 => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  crs = (a: NumArr, b: NumArr): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  mix = (a: NumArr, b: NumArr, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const X: V3 = [1, 0, 0],
  Y: V3 = [0, 1, 0],
  Z: V3 = [0, 0, 1],
  I: Q4 = [0, 0, 0, 1];
/** Orientation with local Y along y and local Z as close as possible to z. */
const yz = (y: NumArr, z: NumArr): Q4 => {
  const Y1 = nrm(y),
    k = dot(z, Y1),
    Z1 = nrm([z[0] - Y1[0] * k, z[1] - Y1[1] * k, z[2] - Y1[2] * k]);
  return qfromBasis(crs(Y1, Z1), Y1, Z1);
};
const between = (a: V3, b: V3): Q4 => {
  const c = crs(a, b),
    d = dot(a, b);
  if (d < -0.9999) return [1, 0, 0, 0];
  return qnorm([c[0], c[1], c[2], 1 + d]);
};
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
/** Where the body meets each jet ski, in hull space. */
export interface Fit {
  by: number;
  seat: number;
  floor: number;
  wx: number;
}
export const FITS: Record<string, Fit> = {
  marlin: { by: 0.9, seat: 0.572, floor: 0.27, wx: 0.36 },
  wasp: { by: 0.93, seat: 0.578, floor: 0.27, wx: 0.34 },
  orca: { by: 0.91, seat: 0.572, floor: 0.27, wx: 0.38 },
};
export interface Ride {
  com: V3;
  steer: number;
  crouch: number;
  speed: number;
  airborne: boolean;
  airTime: number;
  grab: number;
  accUp: number;
  q: Q4;
  w: V3;
  boost: boolean;
  vel: V3;
  wind: V3;
  cheer: number;
  load: number;
  look?: V3 | null;
  fit: Fit;
  brake: number;
}
export class Skeleton {
  def: BoneDef[];
  meta: BodyMeta;
  id: Record<string, number> = {};
  h = new Float64Array(BONES * 3);
  par: number[];
  q: Q4[] = Array.from({ length: BONES }, () => [...I] as Q4);
  p: V3[] = Array.from({ length: BONES }, () => [0, 0, 0] as V3);
  mat = new Float32Array(BONES * 12);
  private rest: Record<string, Q4> = {};
  private armL: number;
  private lens: Record<string, [number, number]> = {};
  private across: Record<string, V3> = {};
  private g = new Float64Array(6);
  private lift = 0;
  private bob = 0;
  private bobV = 0;
  private steer = 0;
  private lookY = 0;
  private lookP = 0;
  private pitch = 0.5;
  private air = 0;
  private cheer = 0;
  t = Math.random() * 10;
  private blink = 1.5;
  private lid = 0;
  private effort = 0;
  private smile = 0.4;
  private tail = new Float64Array(9);
  private tailO = new Float64Array(9);
  private tailOn = false;
  hasTail: boolean;
  /** With a helmet on, the ponytail comes out under its rim and lies outside the shell. */ private helmet = true;
  private from: { q: Q4[]; p: V3[]; t: number } | null = null;
  private last: { q: Q4[]; p: V3[] } | null = null;
  bar = 0;
  constructor(def: BoneDef[], meta: BodyMeta) {
    this.def = def;
    this.meta = meta;
    this.par = def.map(d => d.p);
    def.forEach((d, i) => {
      this.id[d.n] = i;
      this.h.set(d.h, i * 3);
    });
    this.hasTail = Math.abs(def[this.id.tail_2].h[1] - def[this.id.tail_1].h[1]) > 0.01;
    for (const s of ['l', 'r']) {
      for (const [a, b, c, hint] of [
        ['upperarm', 'lowerarm', 'hand', null],
        ['thigh', 'calf', 'foot', [0, 0, -1]],
      ] as [string, string, string, V3 | null][]) {
        const A = this.H(a + '_' + s),
          B = this.H(b + '_' + s),
          C = this.H(c + '_' + s),
          d = nrm(sub(C, A)),
          o = sub(B, A),
          off = hint ?? nrm(add(o, d, -dot(o, d)));
        this.rest[a + s] = qconj(yz(sub(B, A), off));
        this.rest[b + s] = qconj(yz(sub(C, B), off));
        this.lens[a] = [len(sub(B, A)), len(sub(C, B))];
      }
      const f = nrm(sub(this.H('middle_01_' + s), this.H('hand_' + s))),
        ac = sub(this.H('index_01_' + s), this.H('pinky_01_' + s));
      const a = nrm(add(ac, f, -dot(ac, f)));
      this.across[s] = a;
      this.rest['hand' + s] = qconj(yz(f, a));
    }
    this.armL = this.lens.upperarm[0] + this.lens.upperarm[1];
  }
  H(n: string): V3 {
    return v(this.h, this.id[n]);
  }
  /** Place a bone from its parent and give it a rotation. */
  private set(n: string, q?: Q4) {
    const i = this.id[n],
      k = this.par[i];
    const hq = this.q[k];
    const o = qrot(hq, [this.h[i * 3] - this.h[k * 3], this.h[i * 3 + 1] - this.h[k * 3 + 1], this.h[i * 3 + 2] - this.h[k * 3 + 2]]);
    this.p[i] = add(this.p[k], o);
    this.q[i] = q ?? hq;
    return i;
  }
  private limb(a: string, b: string, c: string, s: string, target: V3, pole: V3): V3 {
    const i = this.set(`${a}_${s}`),
      A = this.p[i],
      [l1, l2] = this.lens[a],
      d = sub(target, A),
      D = clamp(len(d), Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.998),
      u = nrm(d),
      k = dot(pole, u),
      h = nrm(add(pole, u, -k)),
      x = (l1 * l1 - l2 * l2 + D * D) / (2 * D),
      y = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
      e: V3 = add(add(A, u, x), h, y),
      w = add(A, u, D);
    this.q[i] = qmul(yz(sub(e, A), h), this.rest[a + s]);
    const j = this.set(`${b}_${s}`);
    this.q[j] = qmul(yz(sub(w, e), h), this.rest[b + s]);
    this.set(`${c}_${s}`);
    return w;
  }
  private fingers(s: string, curl: number, thumb: number) {
    const a = this.across[s],
      sg = s === 'r' ? 1 : -1;
    for (const f of FINGERS) {
      const k = f === 'pinky' ? 1.08 : f === 'index' ? 0.94 : 1;
      [0.78, 1.15, 0.75].forEach((x, j) => {
        const n = `${f}_0${j + 1}_${s}`,
          i = this.id[n];
        this.set(n, qmul(this.q[this.par[i]], qaxis(a, sg * x * curl * k)));
      });
    }
    [0.35, 0.5, 0.6].forEach((x, j) => {
      const n = `thumb_0${j + 1}_${s}`,
        i = this.id[n];
      this.set(n, qmul(this.q[this.par[i]], qaxis(j ? a : nrm([a[0], a[1] + 0.8, a[2]]), sg * x * thumb)));
    });
  }
  private spine(pel: V3, pitch: number, roll: number, yaw: number) {
    const R = (k: number, r: number, y: number) => qmul(qaxis(Z, -r), qmul(qaxis(Y, -y), qaxis(X, -k)));
    const i = this.id.pelvis;
    this.p[i] = pel;
    this.q[i] = R(pitch * 0.42, roll * 0.35, yaw * 0.1);
    this.set('spine_01', R(pitch * 0.62, roll * 0.6, yaw * 0.35));
    this.set('spine_02', R(pitch * 0.86, roll * 0.85, yaw * 0.65));
    this.set('spine_03', R(pitch * 1.08, roll, yaw));
    return this.set('clavicle_r');
  }
  private shoulder(s: string): V3 {
    const i = this.id['spine_03'],
      k = this.id['upperarm_' + s];
    return add(this.p[i], qrot(this.q[i], sub(v(this.h, k), v(this.h, i))));
  }

  ride(dt: number, r: Ride) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const F = r.fit,
      G = this.g;
    for (let k = 1; k < 6; k++) G[k] += ((r.grab === k ? 1 : 0) - G[k]) * damp(r.grab === k ? 11 : 9, dt);
    const [, sup, noH, can, seatG, rock] = G;
    const E = damp(9, dt);
    this.steer += (r.steer - this.steer) * damp(12, dt);
    this.air += ((r.airborne ? 1 : 0) - this.air) * damp(7, dt);
    this.cheer += (r.cheer - this.cheer) * damp(6, dt);
    this.lift += (smooth(9, 24, r.speed) * 0.075 + this.air * 0.09 - this.lift) * E;
    // the body lags behind the hull: knees and elbows take up the difference
    this.bobV += (-this.bob * 210 - this.bobV * 17 - clamp(r.accUp, -40, 60) * 0.62) * dt;
    this.bob = clamp(this.bob + this.bobV * dt, -0.13, 0.12);
    if (Math.abs(this.bob) >= 0.12) this.bobV *= 0.5;
    const by = F.by,
      ph = this.steer * 0.4;
    this.bar = ph;
    const piv: V3 = [0, by - 0.01, -0.32],
      bq = qaxis(nrm([0, 0.92, 0.38]), -ph);
    const grip = (s: number): V3 => add(piv, qrot(bq, [s * 0.315, 0.007, 0.052]));
    let pel: V3 = [
      r.com[0] * 0.8,
      Math.max(F.seat + 0.105, F.seat + 0.1 + this.lift - r.crouch * 0.09 + this.bob + (r.com[1] - 0.82) * 0.4),
      r.com[2] + 0.235 - this.lift * 0.35,
    ];
    pel = mix(pel, [r.com[0] * 0.5, by + 0.13, 0.86], sup);
    pel = mix(pel, [r.com[0], F.seat + 0.3, 0.34], Math.max(can, seatG) * 0.9);
    pel = mix(pel, [0, F.seat + 0.1, 0.42], noH * 0.6);
    pel = mix(pel, [0, by + 0.3, 0.02], rock);
    const roll = clamp(r.com[0] * 1.15 + this.steer * 0.1, -0.6, 0.6) * (1 - sup * 0.6),
      yaw = this.steer * 0.22 + seatG * 0.45;
    const reach = lerp(lerp(0.86, 0.8, smooth(10, 30, r.speed)), 0.97, sup) * this.armL;
    const wr = (s: number): V3 => add(grip(s), qrot(bq, [0, 0.036, 0.082]));
    const wL = wr(-1),
      wR = wr(1);
    const need = (p: number) => {
      this.spine(pel, p, roll, yaw);
      return (len(sub(this.shoulder('l'), wL)) + len(sub(this.shoulder('r'), wR))) / 2;
    };
    let lo = sup > 0.5 ? 0.9 : -0.1,
      hi = 1.62;
    if (need(hi) > reach) lo = hi;
    else
      for (let i = 0; i < 9; i++) {
        const m = (lo + hi) / 2;
        if (need(m) > reach) lo = m;
        else hi = m;
      }
    let want = lerp((lo + hi) / 2, 0.12, Math.max(noH, this.cheer * 0.8));
    want = lerp(want, 0.42, rock);
    this.pitch += (want - this.pitch) * damp(22, dt);
    this.spine(pel, this.pitch, roll, yaw);
    if (noH < 0.5 && this.cheer < 0.5)
      for (let i = 0; i < 2; i++) {
        let e: V3 = [0, 0, 0];
        for (const s of ['l', 'r']) {
          const d = sub(s === 'l' ? wL : wR, this.shoulder(s)),
            l = len(d),
            x = l - this.armL * 0.985;
          if (x > 0 && !(s === 'r' && seatG > 0.5)) e = add(e, d, (x / l) * 0.7);
        }
        if (e[0] || e[1] || e[2]) {
          pel = add(pel, e);
          this.spine(pel, this.pitch, roll, yaw);
        }
      }
    // head: level with the horizon as far as the neck allows, eyes on where the craft is heading
    const up = qrot(qconj(r.q), Y),
      yawRate = -dot(r.w, qrot(r.q, Y)),
      fwdV = qrot(qconj(r.q), r.vel);
    let ly = clamp(this.steer * 0.42 + yawRate * 0.28, -0.95, 0.95),
      lp = clamp(r.airborne ? Math.atan2(fwdV[1], -fwdV[2] + 4) * 0.6 - 0.12 : -0.03, -0.7, 0.5);
    if (r.look) {
      const d = qrot(qconj(r.q), r.look);
      ly = clamp(Math.atan2(d[0], -d[2]), -1.2, 1.2);
      lp = clamp(Math.atan2(d[1], Math.hypot(d[0], d[2])), -0.6, 0.6);
    }
    this.lookY += (ly - this.lookY) * damp(7, dt);
    this.lookP += (lp - this.lookP) * damp(6, dt);
    this.head(up, this.lookY, this.lookP, roll);
    // arms
    const flail = Math.sin(this.t * 7) * 0.05 * noH;
    for (const s of ['l', 'r'] as const) {
      const g = s === 'l' ? -1 : 1,
        onBar = 1 - Math.max(noH, s === 'r' ? Math.max(seatG, this.cheer) : 0);
      let tgt = s === 'l' ? wL : wR;
      const sh = this.shoulder(s);
      if (noH > 0.01) tgt = mix(tgt, add(sh, [g * (0.4 + flail), 0.2 + flail * g, 0.02]), noH);
      if (s === 'r' && seatG > 0.01) tgt = mix(tgt, [0.17, 0.6, 1.1], seatG);
      if (s === 'r' && this.cheer > 0.01) tgt = mix(tgt, add(sh, [0.12, 0.4 + 0.05 * Math.sin(this.t * 11), -0.1]), this.cheer);
      const pole: V3 = onBar > 0.5 ? [g * (0.8 + 0.2 * this.air), 0.05 - 0.35 * (1 - smooth(8, 26, r.speed)), 0.55] : [g * 0.5, -0.8, 0.3];
      this.set('clavicle_' + s, qmul(this.q[this.id.spine_03], qaxis(Z, g * 0.1 * (noH + this.cheer * (s === 'r' ? 1 : 0)))));
      this.limb('upperarm', 'lowerarm', 'hand', s, tgt, pole);
      const out = nrm(qrot(bq, [g * 0.14, -0.006, 0.06])),
        f = nrm(qrot(bq, [0, -0.42, -1])),
        i = this.id['hand_' + s],
        qGrip = qmul(yz(f, [-out[0], -out[1], -out[2]]), this.rest['hand' + s]),
        free = this.q[this.id['lowerarm_' + s]];
      this.q[i] = onBar > 0.999 ? qGrip : qslerp(free, qGrip, onBar);
      this.fingers(s, lerp(0.35, 1, onBar) + (s === 'r' ? this.cheer : 0) * 0.65, lerp(0.2, 1, onBar));
    }
    // legs
    for (const s of ['l', 'r'] as const) {
      const g = s === 'l' ? -1 : 1,
        an = this.H('foot_' + s)[1] + 0.004;
      let ft: V3 = [g * F.wx, F.floor + an, 0.27 + (pel[2] - 0.42) * 0.35],
        toe = 0.14;
      const trail = Math.sin(this.t * 5.2 + g) * 0.04;
      ft = mix(ft, [g * 0.14 + pel[0], pel[1] - 0.1 + trail, pel[2] + 0.78], sup);
      if (s === 'r') ft = mix(ft, [-0.4, by - 0.16, -0.12], can);
      ft = mix(ft, [g * 0.11, pel[1] - this.lens.thigh[0] - this.lens.thigh[1] + 0.03, pel[2] + 0.16], rock);
      toe *= 1 - sup;
      const fq0 = qmul(qaxis(Y, -g * toe), I);
      const drop = Math.max(sup, rock * 0.8, s === 'r' ? can * 0.6 : 0);
      const pole: V3 = [g * lerp(0.42, 0.1, sup), lerp(0.55, -0.9, sup), lerp(-1, -0.4, sup)];
      this.limb('thigh', 'calf', 'foot', s, ft, pole);
      const fi = this.id['foot_' + s];
      this.q[fi] = drop > 0.001 ? qslerp(fq0, qmul(this.q[this.id['calf_' + s]], qaxis(X, 0.9 * sup)), drop) : fq0;
      this.set('ball_' + s);
    }
    this.effort += ((r.boost ? 0.7 : 0) + this.air * 0.35 + sat(r.accUp / 60) * 0.6 - this.effort) * damp(5, dt);
    this.smile += (sat(0.25 + this.air * 0.5 + this.cheer + (r.boost ? 0.3 : 0)) - this.smile) * damp(3, dt);
    this.face(dt, smooth(14, 34, r.speed) * 0.24);
    this.finish(dt, r.q, null, r.vel, r.wind);
  }
  private head(up: V3, y: number, p: number, roll: number) {
    const chest = this.q[this.id.spine_03];
    const lv = nrm(mix(mix(Y, [Math.sin(roll), Math.cos(roll), 0], 0.35), up, up[1] > 0.1 ? 0.55 : 0));
    const f: V3 = [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
    const zb: V3 = [-f[0], -f[1], -f[2]],
      x = nrm(crs(lv, zb));
    const want = qfromBasis(x, crs(zb, x), zb);
    this.set('neck_01', qslerp(chest, want, 0.5));
    this.set('head', want);
  }
  private face(dt: number, squint: number) {
    this.blink -= dt;
    if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.4;
    const b = this.blink < 0.16 ? Math.sin((this.blink / 0.16) * Math.PI) : 0;
    this.lid += (squint - this.lid) * damp(4, dt);
    const c = Math.min(1, b + this.lid * (1 - b)),
      hq = this.q[this.id.head];
    const sx = Math.sin(this.t * 0.7) * 0.05 + (Math.sin(this.t * 0.31) > 0.75 ? 0.1 : 0),
      sy = Math.sin(this.t * 0.53) * 0.03;
    for (const s of ['l', 'r']) {
      this.set('eye_' + s, qmul(hq, qmul(qaxis(Y, sx), qaxis(X, sy))));
      this.set('lidu_' + s, qmul(hq, qaxis(X, -0.62 * c + sy * 0.5)));
      this.set('lidd_' + s, qmul(hq, qaxis(X, 0.1 * c)));
      const i = this.set('mouth_' + s),
        k = this.smile * (1 - this.effort * 0.3);
      this.p[i] = add(this.p[i], qrot(hq, [(s === 'l' ? -1 : 1) * 0.0042 * k, 0.0036 * k, 0.0008 * k]));
    }
    this.set('jaw', qmul(hq, qaxis(X, -0.17 * sat(this.effort) + 0.012 + 0.03 * sat(1 - this.effort * 5))));
  }
  /** Standing on the slipway, being looked at. */
  stand(dt: number, q: Q4, look: V3 | null, wind: V3, male: boolean) {
    this.helmet = false;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const t = this.t,
      sway = Math.sin(t * 0.55),
      br = Math.sin(t * 1.55),
      H = this.H('pelvis'),
      g0 = this.meta.ground;
    const pel: V3 = [0.022 + sway * 0.008, H[1] - 0.012 + br * 0.0012, H[2]];
    const i = this.id.pelvis;
    this.p[i] = pel;
    this.q[i] = qmul(qaxis(Z, -0.045 - sway * 0.01), qaxis(Y, 0.1));
    this.set('spine_01', qmul(qaxis(Z, 0.02), qaxis(Y, 0.07)));
    this.set('spine_02', qmul(qaxis(Z, 0.04), qmul(qaxis(Y, 0.04), qaxis(X, 0.03 + br * 0.006))));
    this.set('spine_03', qmul(qaxis(Z, 0.035 + sway * 0.006), qmul(qaxis(Y, 0.0), qaxis(X, 0.02 + br * 0.012))));
    let ly = Math.sin(t * 0.37) * 0.1,
      lp = -0.01;
    if (look) {
      const d = qrot(qconj(q), look);
      ly = clamp(Math.atan2(d[0], -d[2]), -0.9, 0.9);
      lp = clamp(Math.atan2(d[1], Math.hypot(d[0], d[2])), -0.4, 0.4);
    }
    this.lookY += (ly - this.lookY) * damp(3.2, dt);
    this.lookP += (lp - this.lookP) * damp(3.2, dt);
    this.head([Math.sin(sway * 0.03), 1, 0], this.lookY * 0.92 + Math.sin(t * 0.8) * 0.015, this.lookP, 0.05);
    for (const s of ['l', 'r'] as const) {
      const g = s === 'l' ? -1 : 1,
        sh = this.shoulder(s);
      this.set('clavicle_' + s, this.q[this.id.spine_03]);
      const hip = s === 'r' && !male,
        tg: V3 = hip ? [0.205, H[1] + 0.075, 0.02] : [sh[0] + g * 0.085, sh[1] - this.armL * 0.955, sh[2] - 0.055 + sway * 0.01];
      this.limb('upperarm', 'lowerarm', 'hand', s, tg, hip ? [1, -0.1, 0.55] : [g * 0.45, -0.1, 1]);
      const fq = this.q[this.id['lowerarm_' + s]];
      this.q[this.id['hand_' + s]] = hip
        ? qmul(yz([-0.42, -0.62, -0.62], [-0.55, 0.75, -0.25]), this.rest['hand' + s])
        : qslerp(fq, qmul(yz([g * 0.05, -1, -0.12], [0, -0.1, -1]), this.rest['hand' + s]), 0.8);
      this.fingers(s, hip ? 0.25 : 0.22, 0.2);
      const rest = this.H('foot_' + s),
        ft: V3 = s === 'l' ? [rest[0] - 0.015, rest[1] - g0, rest[2] - 0.075] : [rest[0] - 0.02, rest[1] - g0, rest[2] + 0.02];
      this.limb('thigh', 'calf', 'foot', s, ft, [g * 0.22, 0, -1]);
      this.q[this.id['foot_' + s]] = qaxis(Y, -g * (s === 'l' ? 0.24 : 0.12));
      this.set('ball_' + s);
    }
    this.effort = 0;
    this.smile += (0.75 - this.smile) * damp(2, dt);
    this.face(dt, 0.17);
    this.finish(dt, q, null, [0, 0, 0], wind);
  }
  /** Thrown clear: eleven simulated joints, given limbs. Positions are world space relative to `org` (the pelvis joint). */
  ragdoll(dt: number, P: Float64Array, wind: V3) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const o: V3 = [P[6], P[7], P[8]],
      J = (i: number): V3 => [P[i * 3] - o[0], P[i * 3 + 1] - o[1], P[i * 3 + 2] - o[2]];
    const chest = J(1),
      hd = J(0),
      right = nrm(add(nrm(sub(J(5), J(3))), nrm(sub(J(9), J(7))), 0.8)),
      up = nrm(chest),
      back = crs(right, up);
    const B = (u: V3, r: V3): Q4 => {
      const z = nrm(crs(r, u));
      return qfromBasis(crs(u, z), u, z);
    };
    const q0 = B(up, right),
      up2 = nrm(sub(hd, chest)),
      q1 = B(nrm(mix(up, up2, 0.5)), nrm(sub(J(5), J(3))));
    void back;
    const i = this.id.pelvis;
    this.p[i] = [0, 0, 0];
    this.q[i] = q0;
    this.set('spine_01', qslerp(q0, q1, 0.3));
    this.set('spine_02', qslerp(q0, q1, 0.65));
    this.set('spine_03', q1);
    this.set('neck_01', B(up2, right));
    this.set('head', B(up2, right));
    for (const s of ['l', 'r'] as const) {
      const e = s === 'l' ? 3 : 5,
        k = s === 'l' ? 7 : 9;
      this.set('clavicle_' + s);
      const sh = this.shoulder(s);
      this.limb('upperarm', 'lowerarm', 'hand', s, J(e + 1), sub(J(e), mix(sh, J(e + 1), 0.5)));
      this.q[this.id['hand_' + s]] = this.q[this.id['lowerarm_' + s]];
      this.fingers(s, 0.25, 0.2);
      const th = add(this.p[i], qrot(q0, sub(this.H('thigh_' + s), this.H('pelvis'))));
      this.limb('thigh', 'calf', 'foot', s, J(k + 1), sub(J(k), mix(th, J(k + 1), 0.5)));
      this.set('foot_' + s, qmul(this.q[this.id['calf_' + s]], qaxis(X, -0.5)));
      this.set('ball_' + s);
    }
    this.effort += (0.9 - this.effort) * damp(9, dt);
    this.smile *= 0.9;
    this.face(dt, 0.2);
    this.finish(dt, I, null, [0, 0, 0], wind);
    return o;
  }
  /** Ease out of whatever pose was last shown, over `t` seconds. */
  ease(t: number) {
    if (this.last) this.from = { q: this.last.q, p: this.last.p, t };
  }
  private easeT = 0;
  private finish(dt: number, hull: Q4, _o: null, vel: V3, wind: V3) {
    void this.easeT;
    if (this.hasTail) this.hair(dt, hull, vel, wind);
    else for (const n of ['tail_1', 'tail_2', 'tail_3']) this.set(n);
    const M = this.mat;
    let k = 0;
    if (this.from) {
      this.from.t -= dt;
      k = clamp(this.from.t / 0.4, 0, 1);
      k = k * k * (3 - 2 * k);
      if (this.from.t <= 0) this.from = null;
    }
    this.p[0] = this.p[this.id.pelvis];
    this.q[0] = I;
    const lq: Q4[] = [],
      lp: V3[] = [];
    for (let i = 0; i < BONES; i++) {
      let q = qmul(hull, this.q[i]),
        p = qrot(hull, this.p[i]);
      if (k > 0 && this.from) {
        q = qslerp(q, this.from.q[i], k);
        p = mix(p, this.from.p[i], k);
      }
      lq.push(q);
      lp.push(p);
      const [x, y, z, w] = q,
        o = i * 12,
        hx = this.h[i * 3],
        hy = this.h[i * 3 + 1],
        hz = this.h[i * 3 + 2];
      const a = 1 - 2 * (y * y + z * z),
        b = 2 * (x * y - z * w),
        c = 2 * (x * z + y * w),
        d = 2 * (x * y + z * w),
        e = 1 - 2 * (x * x + z * z),
        f = 2 * (y * z - x * w),
        g = 2 * (x * z - y * w),
        h = 2 * (y * z + x * w),
        m = 1 - 2 * (x * x + y * y);
      M[o] = a;
      M[o + 1] = b;
      M[o + 2] = c;
      M[o + 3] = p[0] - (a * hx + b * hy + c * hz);
      M[o + 4] = d;
      M[o + 5] = e;
      M[o + 6] = f;
      M[o + 7] = p[1] - (d * hx + e * hy + f * hz);
      M[o + 8] = g;
      M[o + 9] = h;
      M[o + 10] = m;
      M[o + 11] = p[2] - (g * hx + h * hy + m * hz);
    }
    this.last = { q: lq, p: lp };
  }
  /** The ponytail: three links with gravity and the wind of moving through the air. Solved in head space, forces in world axes. */
  private hair(dt: number, hull: Q4, vel: V3, wind: V3) {
    const hi = this.id.head,
      a = this.set('tail_1'),
      wq = hull,
      root = qrot(wq, this.p[a]),
      T = this.tail,
      O = this.tailO;
    const R1 = this.H('tail_1'),
      R2 = this.H('tail_2'),
      R3 = this.H('tail_3'),
      tipR = add(R3, sub(R3, R2), 0.9),
      L = [len(sub(R2, R1)), len(sub(R3, R2)), len(sub(tipR, R3))];
    const hq = this.q[hi],
      wh = qmul(wq, hq);
    if (!this.tailOn) {
      this.tailOn = true;
      [R2, R3, tipR].forEach((r, j) => {
        const p = add(root, qrot(wh, sub(r, R1)));
        T.set(p, j * 3);
        O.set(p, j * 3);
      });
    }
    const rel = sub(wind, vel),
      sp = len(rel),
      n = Math.max(1, Math.round(dt / 0.008)),
      h = dt / n;
    const hat = this.helmet,
      ih = qconj(wh);
    const c = add(qrot(wq, this.p[hi]), qrot(wh, hat ? [0, 0.047, 0.012] : [0, 0.07, 0.02])),
      bk = add(root, qrot(wh, [0, -0.16, 0.02]));
    for (let s = 0; s < n; s++) {
      for (let j = 0; j < 3; j++) {
        const i = j * 3;
        for (let k = 0; k < 3; k++) {
          const vv = (T[i + k] - O[i + k]) * Math.exp(-h * 5.5);
          O[i + k] = T[i + k];
          T[i + k] +=
            vv +
            ((k === 1 ? -9.81 : 0) +
              rel[k] * Math.min(6, sp * 0.18 + 0.6) * (0.55 + 0.25 * Math.sin(this.t * (13 + j * 3) + j * 2 + k)) * 0.55) *
              h *
              h;
        }
      }
      for (let it = 0; it < 3; it++) {
        let A = root;
        for (let j = 0; j < 3; j++) {
          const i = j * 3;
          let p: V3 = [T[i], T[i + 1], T[i + 2]];
          for (const [cc, r] of [
            [c, hat ? 0.152 : 0.125],
            [bk, 0.085],
          ] as [V3, number][]) {
            const d = sub(p, cc),
              l = len(d);
            if (l < r) p = add(cc, d, r / (l || 1));
          }
          let d = sub(p, A);
          const l = len(d) || 1;
          if (!j && hat) {
            const e = qrot(ih, d);
            if (e[1] > -0.72 * l || e[2] < 0.1 * l) {
              d = qrot(wh, [e[0], Math.min(e[1], -0.72 * l), Math.max(e[2], 0.1 * l)]);
            }
          }
          p = add(A, d, L[j] / (len(d) || 1));
          T.set(p, i);
          A = p;
        }
      }
    }
    let prev = root;
    const rest = [nrm(sub(R2, R1)), nrm(sub(R3, R2)), nrm(sub(tipR, R3))];
    for (let j = 0; j < 3; j++) {
      const p: V3 = [T[j * 3], T[j * 3 + 1], T[j * 3 + 2]],
        d = qrot(qconj(wh), nrm(sub(p, prev))),
        i = this.id['tail_' + (j + 1)];
      if (j) this.p[i] = qrot(qconj(wq), prev);
      this.q[i] = qmul(hq, between(rest[j], d));
      prev = p;
    }
  }
}
