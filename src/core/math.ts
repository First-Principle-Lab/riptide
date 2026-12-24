// Small math kit. Vectors are plain [x,y,z] arrays or typed arrays, quaternions [x,y,z,w], matrices column-major.
export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];
export type NumArr = number[] | Float32Array | Float64Array;

export const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = sat((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const wrapPi = (a: number) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};

export const v3 = (x = 0, y = 0, z = 0): V3 => [x, y, z];
export const add = (a: NumArr, b: NumArr): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: NumArr, b: NumArr): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: NumArr, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const mad = (a: NumArr, b: NumArr, s: number): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a: NumArr, b: NumArr) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: NumArr, b: NumArr): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: NumArr) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const norm = (a: NumArr): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a: NumArr, b: NumArr, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const dist = (a: NumArr, b: NumArr) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const qmul = (a: NumArr, b: NumArr): Q4 => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qconj = (q: NumArr): Q4 => [-q[0], -q[1], -q[2], q[3]];
export const qnorm = (q: NumArr): Q4 => {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};
export const qaxis = (ax: NumArr, ang: number): Q4 => {
  const s = Math.sin(ang / 2);
  return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)];
};
export const qrot = (q: NumArr, v: NumArr): V3 => {
  const x = q[0],
    y = q[1],
    z = q[2],
    w = q[3];
  const tx = 2 * (y * v[2] - z * v[1]),
    ty = 2 * (z * v[0] - x * v[2]),
    tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
export const qrotInv = (q: NumArr, v: NumArr): V3 => qrot([-q[0], -q[1], -q[2], q[3]], v);
export const qslerp = (a: NumArr, b: NumArr, t: number): Q4 => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  d *= s;
  if (d > 0.9995) return qnorm([lerp(a[0], b[0] * s, t), lerp(a[1], b[1] * s, t), lerp(a[2], b[2] * s, t), lerp(a[3], b[3] * s, t)]);
  const th = Math.acos(d),
    si = Math.sin(th),
    wa = Math.sin((1 - t) * th) / si,
    wb = (Math.sin(t * th) / si) * s;
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb, a[3] * wa + b[3] * wb];
};
/** Quaternion whose local -Z is `f` and local +Y is as close as possible to `u`. */
export const qlook = (f: NumArr, u: NumArr): Q4 => {
  const z = norm([-f[0], -f[1], -f[2]]),
    x = norm(cross(u, z)),
    y = cross(z, x);
  return qfromBasis(x, y, z);
};
export const qfromBasis = (x: NumArr, y: NumArr, z: NumArr): Q4 => {
  const t = x[0] + y[1] + z[2];
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  }
  if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
    return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  }
  if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
    return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};
/** Yaw 0 faces -Z (north); positive yaw turns right (clockwise seen from above). */
export const qyaw = (yaw: number): Q4 => qaxis([0, 1, 0], -yaw);
export const yawOf = (q: NumArr) => {
  const f = qrot(q, [0, 0, -1]);
  return Math.atan2(f[0], -f[2]);
};

export type M4 = Float32Array;
export const m4 = (): M4 => {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};
export const m4mul = (o: M4, a: M4, b: M4): M4 => {
  const r = o === a || o === b ? new Float32Array(16) : o;
  for (let c = 0; c < 4; c++)
    for (let i = 0; i < 4; i++)
      r[c * 4 + i] = a[i] * b[c * 4] + a[4 + i] * b[c * 4 + 1] + a[8 + i] * b[c * 4 + 2] + a[12 + i] * b[c * 4 + 3];
  if (r !== o) o.set(r);
  return o;
};
export const m4trs = (o: Float32Array, off: number, p: NumArr, q: NumArr, s = 1) => {
  const [x, y, z, w] = q as Q4;
  o[off] = (1 - 2 * (y * y + z * z)) * s;
  o[off + 1] = 2 * (x * y + z * w) * s;
  o[off + 2] = 2 * (x * z - y * w) * s;
  o[off + 3] = 0;
  o[off + 4] = 2 * (x * y - z * w) * s;
  o[off + 5] = (1 - 2 * (x * x + z * z)) * s;
  o[off + 6] = 2 * (y * z + x * w) * s;
  o[off + 7] = 0;
  o[off + 8] = 2 * (x * z + y * w) * s;
  o[off + 9] = 2 * (y * z - x * w) * s;
  o[off + 10] = (1 - 2 * (x * x + y * y)) * s;
  o[off + 11] = 0;
  o[off + 12] = p[0];
  o[off + 13] = p[1];
  o[off + 14] = p[2];
  o[off + 15] = 1;
};
/** Reversed-Z infinite perspective. */
export const m4persp = (o: M4, fovy: number, aspect: number, near: number): M4 => {
  const f = 1 / Math.tan(fovy / 2);
  o.fill(0);
  o[0] = f / aspect;
  o[5] = f;
  o[11] = -1;
  o[14] = near;
  return o;
};
export const m4ortho = (o: M4, l: number, r: number, b: number, t: number, n: number, f: number): M4 => {
  o.fill(0);
  o[0] = 2 / (r - l);
  o[5] = 2 / (t - b);
  o[10] = 1 / (f - n);
  o[12] = -(r + l) / (r - l);
  o[13] = -(t + b) / (t - b);
  o[14] = f / (f - n);
  o[15] = 1;
  return o;
};
/** View rotation only: the renderer is camera-relative, so translation is subtracted in double precision first. */
export const m4viewRot = (o: M4, q: NumArr): M4 => {
  const x = qrot(q, [1, 0, 0]),
    y = qrot(q, [0, 1, 0]),
    z = qrot(q, [0, 0, 1]);
  o[0] = x[0];
  o[4] = x[1];
  o[8] = x[2];
  o[12] = 0;
  o[1] = y[0];
  o[5] = y[1];
  o[9] = y[2];
  o[13] = 0;
  o[2] = z[0];
  o[6] = z[1];
  o[10] = z[2];
  o[14] = 0;
  o[3] = o[7] = o[11] = 0;
  o[15] = 1;
  return o;
};
export const m4inv = (o: M4, a: M4): M4 => {
  const m = Array.from(a),
    r = new Float32Array(16);
  for (let i = 0; i < 4; i++) r[i * 5] = 1;
  const inv = Array.from(r);
  for (let c = 0; c < 4; c++) {
    let p = c;
    for (let i = c + 1; i < 4; i++) if (Math.abs(m[c * 4 + i]) > Math.abs(m[c * 4 + p])) p = i;
    if (p !== c)
      for (let k = 0; k < 4; k++) {
        let t = m[k * 4 + c];
        m[k * 4 + c] = m[k * 4 + p];
        m[k * 4 + p] = t;
        t = inv[k * 4 + c];
        inv[k * 4 + c] = inv[k * 4 + p];
        inv[k * 4 + p] = t;
      }
    const d = 1 / m[c * 4 + c];
    for (let k = 0; k < 4; k++) {
      m[k * 4 + c] *= d;
      inv[k * 4 + c] *= d;
    }
    for (let i = 0; i < 4; i++)
      if (i !== c) {
        const f = m[c * 4 + i];
        if (f)
          for (let k = 0; k < 4; k++) {
            m[k * 4 + i] -= f * m[k * 4 + c];
            inv[k * 4 + i] -= f * inv[k * 4 + c];
          }
      }
  }
  o.set(inv);
  return o;
};

/** Deterministic random stream (sfc32). Its state is part of the simulation snapshot. */
export class Rng {
  s: Uint32Array;
  constructor(seed: number) {
    this.s = new Uint32Array([seed >>> 0, 0x9e3779b9, 0x243f6a88, 1]);
    for (let i = 0; i < 16; i++) this.u32();
  }
  u32() {
    const s = this.s;
    const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
    s[3] = s[3] + 1;
    s[0] = s[1] ^ (s[1] >>> 9);
    s[1] = (s[2] + (s[2] << 3)) | 0;
    s[2] = (s[2] << 21) | (s[2] >>> 11);
    s[2] = (s[2] + t) | 0;
    return t >>> 0;
  }
  next() {
    return this.u32() / 4294967296;
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
}
export const hash2 = (x: number, y: number) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const vnoise = (x: number, y: number) => {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    fx = x - xi,
    fy = y - yi,
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
    v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash2(xi, yi),
    b = hash2(xi + 1, yi),
    c = hash2(xi, yi + 1),
    d = hash2(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
};
export const fbm = (x: number, y: number, oct: number, gain = 0.5) => {
  let s = 0,
    a = 1,
    n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x, y);
    n += a;
    a *= gain;
    x = x * 2.03 + 17.1;
    y = y * 2.03 - 9.7;
  }
  return s / n;
};
export const ridge = (x: number, y: number, oct: number) => {
  let s = 0,
    a = 1,
    n = 0;
  for (let i = 0; i < oct; i++) {
    const v = 1 - Math.abs(vnoise(x, y));
    s += a * v * v;
    n += a;
    a *= 0.5;
    x = x * 2.03 + 31.7;
    y = y * 2.03 + 11.3;
  }
  return s / n;
};
