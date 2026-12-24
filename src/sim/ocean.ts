// Directional JONSWAP ocean. The CPU evaluates cascades A and B on exactly the grids the GPU uses; the GPU adds
// cascade C (ripples under 3 m) to normals and foam only, so the drawn surface and the ridden surface are one function.
import { Rng, TAU, clamp } from '../core/math.ts';
import { F32, K } from './kernels.ts';

export const G = 9.81;
export interface Cascade {
  N: number;
  L: number;
  kMin: number;
  kMax: number;
  dt: number;
}
export const CASCADES: Cascade[] = [
  { N: 256, L: 512, kMin: 0.0001, kMax: TAU / 12, dt: 1 / 10 },
  { N: 128, L: 61, kMin: TAU / 12, kMax: TAU / 3, dt: 1 / 30 },
  { N: 256, L: 13.7, kMin: TAU / 3, kMax: TAU / 0.1, dt: 0 },
];
export const CHOP = 0.9;
export const BANDS = 48,
  BAND_W0 = 0.3,
  BAND_W1 = 30,
  SPREAD = 6,
  SPREAD_NORM = 0.70548;
const LOGW0 = Math.log(BAND_W0),
  LOGSTEP = (Math.log(BAND_W1) - LOGW0) / (BANDS - 1);
export const bandOmega = (i: number) => Math.exp(LOGW0 + LOGSTEP * i);

/** Significant wave height of settled open water, metres, for wind speed U in m/s. */
export const settledHs = (U: number) => 0.045 + Math.pow(Math.max(U, 0) / 8, 1.578) * 0.955 + 0.0012 * U;

const jonswap = (w: number, U: number) => {
  const u = Math.max(U, 1.2),
    F = 60000 * Math.pow(u / 8, 1.1);
  const wp = 22 * Math.pow((G * G) / (u * F), 1 / 3),
    s = w <= wp ? 0.07 : 0.09;
  const r = Math.exp(-((w - wp) ** 2) / (2 * s * s * wp * wp));
  const alpha = 0.076 * Math.pow((u * u) / (F * G), 0.22);
  return ((alpha * G * G) / w ** 5) * Math.exp(-1.25 * (wp / w) ** 4) * Math.pow(3.3, r);
};
const tmpS = new Float64Array(BANDS);
/** Fills `out` with a spectrum normalised so cascades A+B carry exactly settledHs(U). */
export function targetSpectrum(U: number, out: Float64Array) {
  const wMax = Math.sqrt(G * CASCADES[1].kMax),
    wMin = Math.sqrt((G * TAU) / 512);
  for (let i = 0; i < BANDS; i++) tmpS[i] = jonswap(bandOmega(i), U);
  let m0 = 0;
  const n = 240,
    dl = (Math.log(wMax) - Math.log(wMin)) / n;
  for (let i = 0; i < n; i++) {
    const w = Math.exp(Math.log(wMin) + (i + 0.5) * dl);
    m0 += bandLerp(tmpS, w) * w * dl;
  }
  const hs = settledHs(U),
    k = (hs * hs) / 16 / m0;
  for (let i = 0; i < BANDS; i++) out[i] = tmpS[i] * k;
}
function bandLerp(S: Float64Array, w: number) {
  const f = clamp((Math.log(w) - LOGW0) / LOGSTEP, 0, BANDS - 1.001),
    i = f | 0,
    t = f - i;
  return S[i] + (S[i + 1] - S[i]) * t;
}

/** Spectral state: energy and travel direction per frequency band. Layout [S0..S47, dx0.., dz0..]. */
export const STATE = BANDS * 3;

// ---- FFT: SIMD kernel in native/kernels.c, one instance per grid size. ----
class Fft2 {
  N: number;
  tw: F32;
  re: F32;
  im: F32;
  re2: F32;
  im2: F32;
  constructor(N: number) {
    this.N = N;
    this.tw = new F32(N * 2);
    this.re = new F32(N * N);
    this.im = new F32(N * N);
    this.re2 = new F32(N * N);
    this.im2 = new F32(N * N);
    for (let i = 0; i < N; i++) {
      this.tw.a[2 * i] = Math.cos((TAU * i) / N);
      this.tw.a[2 * i + 1] = Math.sin((TAU * i) / N);
    }
  }
  /** Inverse (e^{+i}) transform along the slow axis for lanes [c0,c1), rounded out to multiples of four. */
  pass(c0: number, c1: number) {
    K.fft_pass(this.re.ptr, this.im.ptr, this.re2.ptr, this.im2.ptr, this.tw.ptr, this.N, c0 & ~3, Math.min(this.N, (c1 + 3) & ~3));
  }
  transpose() {
    K.transpose(this.re.ptr, this.N);
    K.transpose(this.im.ptr, this.N);
  }
}

interface Key {
  index: number;
  h: Float32Array;
  dx: Float32Array;
  dz: Float32Array;
}
interface Mode {
  ix: number;
  iz: number;
  kx: number;
  kz: number;
  ux: number;
  uz: number;
  w: number;
  band: number;
  bt: number;
  amp: number;
  jx: number;
}

/** CPU side of one physics cascade: keyframes on a fixed clock, interpolated linearly in time. */
class CpuCascade {
  c: Cascade;
  keys: Key[] = [];
  modes: Mode[] = [];
  fft: Fft2;
  lim: number;
  a!: Float64Array;
  b!: Float64Array;
  phase!: Float32Array;
  constructor(c: Cascade) {
    this.c = c;
    const N = c.N;
    this.fft = new Fft2(N);
    for (let i = 0; i < 3; i++)
      this.keys.push({ index: -999, h: new Float32Array(N * N), dx: new Float32Array(N * N), dz: new Float32Array(N * N) });
    this.lim = Math.min(N / 2 - 1, Math.ceil((c.kMax * c.L) / TAU));
    const dk = TAU / c.L;
    for (let iz = -this.lim; iz <= this.lim; iz++)
      for (let ix = -this.lim; ix <= this.lim; ix++) {
        const kx = ix * dk,
          kz = iz * dk,
          k = Math.hypot(kx, kz);
        if (k < c.kMin || k >= c.kMax || k === 0) continue;
        const w = Math.sqrt(G * k),
          f = clamp((Math.log(w) - LOGW0) / LOGSTEP, 0, BANDS - 1.001),
          band = f | 0;
        this.modes.push({
          ix: (ix + N) % N,
          iz: (iz + N) % N,
          kx,
          kz,
          ux: kx / k,
          uz: kz / k,
          w,
          band,
          bt: f - band,
          amp: Math.sqrt(((2 * (G / (2 * w))) / k) * dk * dk * SPREAD_NORM),
          jx: 0,
        });
      }
    // Pair every mode with its opposite so the Hermitian sum needs one lookup.
    const at = new Map<number, number>();
    this.modes.forEach((m, i) => at.set(m.iz * N + m.ix, i));
    for (const m of this.modes) m.jx = at.get(((N - m.iz) % N) * N + ((N - m.ix) % N))!;
    this.a = new Float64Array(this.modes.length);
    this.b = new Float64Array(this.modes.length);
  }
  /** Work on a keyframe is split into 6 equal-ish steps so it can be spread over ticks. */
  job: { key: Key; index: number; step: number } | null = null;
  compute(key: Key, index: number, state: Float64Array) {
    this.begin(key, index);
    while (this.job) this.advance(state);
  }
  begin(key: Key, index: number) {
    key.index = -999;
    this.job = { key, index, step: 0 };
  }
  advance(state: Float64Array) {
    const j = this.job!;
    const { fft } = this,
      N = this.c.N,
      L = this.lim,
      f = j.step >= 3 ? 1 : 0;
    switch (j.step % 3) {
      case 0:
        if (f === 0) this.evolve(j.index, state);
        this.fill(f);
        fft.pass(0, L + 1);
        break;
      case 1:
        fft.pass(N - L, N);
        fft.transpose();
        break;
      case 2:
        fft.pass(0, N);
        if (f === 0) {
          j.key.h.set(fft.re.a);
          j.key.dx.set(fft.im.a);
        } else j.key.dz.set(fft.re.a);
        break;
    }
    if (++j.step === 6) {
      j.key.index = j.index;
      this.job = null;
    }
  }
  private evolve(index: number, state: Float64Array) {
    const { modes, phase, a, b } = this,
      N = this.c.N,
      t = index * this.c.dt,
      M = modes.length;
    for (let i = 0; i < M; i++) {
      const m = modes[i],
        j = m.band,
        u = m.bt;
      const S = state[j] + (state[j + 1] - state[j]) * u;
      const dx = state[BANDS + j] + (state[BANDS + j + 1] - state[BANDS + j]) * u,
        dz = state[2 * BANDS + j] + (state[2 * BANDS + j + 1] - state[2 * BANDS + j]) * u;
      const l = 1 / Math.sqrt(dx * dx + dz * dz + 1e-12),
        c = 0.5 + 0.5 * (m.ux * dx + m.uz * dz) * l;
      const A = 0.5 * m.amp * Math.sqrt(Math.max(S, 0)) * (c * c * c); // sqrt(cos^2s(d/2)), s = 6
      const ph = phase[m.iz * N + m.ix] - ((m.w * t) % TAU);
      a[i] = A * Math.cos(ph);
      b[i] = A * Math.sin(ph);
    }
  }
  private fill(f: number) {
    // F1 = H + i*Dx and F2 = Dz, with D = i*(k/|k|)*H, so F1 = H*(1 - ux). Stored transposed: slow axis = x.
    const { modes, a, b } = this,
      re = this.fft.re.a,
      im = this.fft.im.a,
      N = this.c.N,
      M = modes.length;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < M; i++) {
      const m = modes[i],
        hr = a[i] + a[m.jx],
        hi = b[i] - b[m.jx],
        o = m.ix * N + m.iz;
      if (f === 0) {
        const g = 1 - m.ux * CHOP;
        re[o] = hr * g;
        im[o] = hi * g;
      } else {
        re[o] = -m.uz * hi * CHOP;
        im[o] = m.uz * hr * CHOP;
      }
    }
  }
}

export class Ocean {
  casc = [new CpuCascade(CASCADES[0]), new CpuCascade(CASCADES[1])];
  /** Random phase per mode for all three cascades: [A 256², B 128², C 256²]. */
  phases: Float32Array[] = [];
  state = new Float64Array(STATE);
  prevState = new Float64Array(STATE);
  target = new Float64Array(BANDS);
  stateKeys: { index: number; s: Float64Array }[] = [0, 1, 2, 3].map(() => ({ index: -999, s: new Float64Array(STATE) }));
  seedVersion = 0;
  t = 0;
  private targetU = -1;
  // per-time sampling context
  private A0!: Key;
  private A1!: Key;
  private ta = 0;
  private B0!: Key;
  private B1!: Key;
  private tb = 0;

  constructor(seed: number, U = 5, dir = 0) {
    this.reseed(seed);
    this.settle(U, dir);
  }
  reseed(seed: number) {
    const r = new Rng(seed ^ 0x0cea11);
    this.phases = CASCADES.map(c => {
      const p = new Float32Array(c.N * c.N);
      for (let i = 0; i < p.length; i++) p[i] = r.next() * TAU;
      return p;
    });
    this.casc.forEach((c, i) => {
      c.phase = this.phases[i];
    });
    this.seedVersion++;
    this.invalidate();
  }
  /** The spectrum was replaced: the fields must be computed again before the next use. */ stale = true;
  invalidate() {
    this.stale = true;
    for (const c of this.casc) {
      c.job = null;
      for (const k of c.keys) k.index = -999;
    }
    for (const k of this.stateKeys) k.index = -999;
  }
  /** Jump straight to the settled sea for this wind. `dir` is the direction the wind blows toward (radians, yaw convention). */
  settle(U: number, dir: number) {
    targetSpectrum(U, this.target);
    this.targetU = U;
    const dx = Math.sin(dir),
      dz = -Math.cos(dir);
    for (let i = 0; i < BANDS; i++) {
      this.state[i] = this.target[i];
      this.state[BANDS + i] = dx;
      this.state[2 * BANDS + i] = dz;
    }
    this.invalidate();
  }
  /** Relax the spectrum toward the wind; short waves respond in seconds, long ones in tens of seconds. Called at 10 Hz. */
  relax(U: number, dir: number, dt: number) {
    if (Math.abs(U - this.targetU) > 0.02) {
      targetSpectrum(U, this.target);
      this.targetU = U;
    }
    const s = this.state,
      dx = Math.sin(dir),
      dz = -Math.cos(dir);
    for (let i = 0; i < BANDS; i++) {
      const w = bandOmega(i),
        tau = clamp(17 / w, 0.8, 26),
        up = this.target[i] > s[i],
        f = 1 - Math.exp(-dt / (up ? tau : tau * 0.8));
      s[i] += (this.target[i] - s[i]) * f;
      const fd = 1 - Math.exp(-dt / tau);
      s[BANDS + i] += (dx - s[BANDS + i]) * fd;
      s[2 * BANDS + i] += (dz - s[2 * BANDS + i]) * fd;
    }
  }
  private stateKey(i: number) {
    let k = this.stateKeys.find(k => k.index === i);
    if (!k) {
      k = this.stateKeys.reduce((a, b) => (a.index < b.index ? a : b));
      k.s.set(this.state);
      k.index = i;
    }
    return k;
  }
  /** Prepare sampling at sim time t. All work is a pure function of (phases, state history, t). */
  setTime(t: number, U: number, dir: number) {
    this.t = t;
    this.stale = false;
    const ca = this.casc[0],
      cb = this.casc[1],
      fa = t / ca.c.dt,
      ia = Math.floor(fa + 1e-9),
      fb = t / cb.c.dt,
      ib = Math.floor(fb + 1e-9);
    const s0 = this.stateKey(ia);
    for (let i = ia + 1; i <= ia + 2; i++)
      if (!this.stateKeys.some(k => k.index === i)) {
        this.relax(U, dir, ca.c.dt);
        this.stateKey(i);
      }
    const s1 = this.stateKey(ia + 1),
      s2 = this.stateKey(ia + 2);
    this.A0 = this.need(ca, ia, s0.s);
    this.A1 = this.need(ca, ia + 1, s1.s);
    this.ta = clamp(fa - ia, 0, 1);
    this.B0 = this.need(cb, ib, this.stateFor(ib).s);
    this.B1 = this.need(cb, ib + 1, this.stateFor(ib + 1).s);
    this.tb = clamp(fb - ib, 0, 1);
    this.stateT = this.ta;
    this.sa = s0.s;
    this.sb = s1.s;
    // Work ahead: one slice of A every other tick, two of B every tick, so no tick pays for a whole FFT.
    this.work(ca, ia + 2, s2.s, (this.tickNo++ & 1) === 0 ? 1 : 0);
    this.work(cb, ib + 2, this.stateFor(ib + 2).s, 2);
  }
  private tickNo = 0;
  private stateFor(ib: number) {
    return this.stateKey(Math.floor(ib / 3));
  }
  private work(c: CpuCascade, index: number, s: Float64Array, n: number) {
    if (c.job && c.job.index !== index) {
      while (c.job) c.advance(s);
    }
    if (!c.job) {
      if (c.keys.some(k => k.index === index)) return;
      c.begin(this.oldest(c), index);
    }
    while (n-- > 0 && c.job) c.advance(s);
  }
  private oldest(c: CpuCascade) {
    let o = c.keys[0];
    for (const k of c.keys) if (k.index < o.index) o = k;
    return o;
  }
  private stateT = 0;
  private sa!: Float64Array;
  private sb!: Float64Array;
  /** Spectral state at the current time, for the GPU. */
  gpuState(out: Float32Array) {
    for (let i = 0; i < STATE; i++) out[i] = this.sa[i] + (this.sb[i] - this.sa[i]) * this.stateT;
  }
  private need(c: CpuCascade, i: number, s: Float64Array) {
    for (const k of c.keys) if (k.index === i) return k;
    if (c.job) {
      const j = c.job;
      while (c.job) c.advance(s);
      if (j.index === i) return j.key;
    }
    const o = this.oldest(c);
    c.compute(o, i, s);
    return o;
  }
  // outputs of raw(): displaced offset, height and vertical/horizontal surface velocity at a *grid* position
  oh = 0;
  ox = 0;
  oz = 0;
  vh = 0;
  vx = 0;
  vz = 0;
  /** Sample both cascades at undisplaced position (x,z). */
  raw(x: number, z: number) {
    this.oh = this.ox = this.oz = this.vh = this.vx = this.vz = 0;
    this.one(x, z, this.casc[0].c, this.A0, this.A1, this.ta);
    this.one(x, z, this.casc[1].c, this.B0, this.B1, this.tb);
  }
  private one(x: number, z: number, c: Cascade, k0: Key, k1: Key, t: number) {
    const N = c.N,
      m = N - 1,
      s = N / c.L,
      fx = x * s,
      fz = z * s,
      ix = Math.floor(fx),
      iz = Math.floor(fz),
      u = fx - ix,
      v = fz - iz;
    const x0 = ix & m,
      x1 = (ix + 1) & m,
      z0 = (iz & m) * N,
      z1 = ((iz + 1) & m) * N,
      a = z0 + x0,
      b = z0 + x1,
      d = z1 + x0,
      e = z1 + x1;
    const w3 = u * v,
      w1 = u - w3,
      w2 = v - w3,
      w0 = 1 - u - w2,
      r = 1 / c.dt;
    let p = k0.h[a] * w0 + k0.h[b] * w1 + k0.h[d] * w2 + k0.h[e] * w3,
      q = k1.h[a] * w0 + k1.h[b] * w1 + k1.h[d] * w2 + k1.h[e] * w3;
    this.oh += p + (q - p) * t;
    this.vh += (q - p) * r;
    p = k0.dx[a] * w0 + k0.dx[b] * w1 + k0.dx[d] * w2 + k0.dx[e] * w3;
    q = k1.dx[a] * w0 + k1.dx[b] * w1 + k1.dx[d] * w2 + k1.dx[e] * w3;
    this.ox += p + (q - p) * t;
    this.vx += (q - p) * r;
    p = k0.dz[a] * w0 + k0.dz[b] * w1 + k0.dz[d] * w2 + k0.dz[e] * w3;
    q = k1.dz[a] * w0 + k1.dz[b] * w1 + k1.dz[d] * w2 + k1.dz[e] * w3;
    this.oz += p + (q - p) * t;
    this.vz += (q - p) * r;
  }
  snapshot() {
    return {
      state: this.state.slice(),
      target: this.target.slice(),
      U: this.targetU,
      keys: this.stateKeys.map(k => ({ index: k.index, s: k.s.slice() })),
    };
  }
  restore(s: ReturnType<Ocean['snapshot']>) {
    this.state.set(s.state);
    this.target.set(s.target);
    this.targetU = s.U;
    s.keys.forEach((k, i) => {
      this.stateKeys[i].index = k.index;
      this.stateKeys[i].s.set(k.s);
    });
    for (const c of this.casc) {
      c.job = null;
      for (const k of c.keys) k.index = -999;
    }
  }
}
