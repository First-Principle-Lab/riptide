// Stunt tracks are ribbons swept along frames integrated from curvature. The same frames drive collision,
// the AI and the Blender mesh builder, so what you see is what you hit.
import { cross, norm, dot, smooth, sat, clamp, lerp, qaxis, qrot, type V3 } from '../core/math.ts';

export type Seg =
  | { k: 's'; len: number; h?: number; p?: number; b?: number; w?: number; prof?: 'flat' | 'half'; boost?: number }
  | { k: 'helix'; r: number; beta: number; turns: number; boost?: number } // loops (small beta) and corkscrews (large beta)
  | { k: 'gap'; dist: number; drop: number; p?: number; h?: number; /** Width of the deck that catches you. */ w?: number };
export interface TrackDef {
  id: string;
  region: string;
  name: string;
  start: V3;
  yaw: number;
  width: number;
  segs: Seg[];
  /** Index of the segment where a closed lap starts; the end of the track is pulled exactly onto it. */ lapAt?: number;
}

const D = Math.PI / 180,
  DS = 0.5;
export interface Track {
  def: TrackDef;
  id: string;
  n: number;
  length: number;
  ds: number;
  p: Float64Array;
  t: Float64Array;
  r: Float64Array;
  u: Float64Array; // 3 per sample
  w: Float32Array;
  half: Float32Array;
  solid: Uint8Array; // half-width, half-pipe blend, has surface
  vmax: Float32Array;
  vmin: Float32Array; /* speed window the deck can hold, m/s */
  boost: Float32Array; // booster target speed or 0
  lap: number; /* first sample of the closed lap, or -1 */
  marks: Record<string, number>; // named sample indices (loop entries and so on)
  boosters: { i: number; len: number; v: number }[];
  min: V3;
  max: V3;
}

export function buildTrack(def: TrackDef): Track {
  const P: number[] = [],
    T: number[] = [],
    R: number[] = [],
    U: number[] = [],
    W: number[] = [],
    H: number[] = [],
    S: number[] = [],
    B: number[] = [];
  let pos: V3 = [...def.start],
    h = def.yaw,
    p = 0,
    b = 0,
    w = def.width / 2,
    hf = 0;
  const marks: Record<string, number> = {},
    boosters: Track['boosters'] = [];
  const frame = (h: number, p: number, b: number): [V3, V3, V3] => {
    const t: V3 = [Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)],
      r0: V3 = [Math.cos(h), 0, Math.sin(h)],
      u0 = cross(r0, t);
    const cb = Math.cos(b),
      sb = Math.sin(b); // positive bank tips the deck down to the right, as for a right turn
    const r: V3 = [r0[0] * cb - u0[0] * sb, r0[1] * cb - u0[1] * sb, r0[2] * cb - u0[2] * sb];
    return [t, r, cross(r, t)];
  };
  const push = (f: [V3, V3, V3], solid: number, boost: number) => {
    P.push(...pos);
    T.push(...f[0]);
    R.push(...f[1]);
    U.push(...f[2]);
    W.push(w);
    H.push(hf);
    S.push(solid);
    B.push(boost);
  };
  const first = def.segs[0];
  if (first.k === 's' && first.p !== undefined) p = first.p * D * 0.999;
  push(frame(h, p, b), 1, 0);
  let nLoop = 0,
    si = 0,
    lap = -1;
  for (const s of def.segs) {
    if (si++ === def.lapAt) lap = W.length - 1;
    if (s.k === 's') {
      const n = Math.max(2, Math.round(s.len / DS)),
        ds = s.len / n,
        h0 = h,
        p0 = p,
        b0 = b,
        w0 = w,
        hf0 = hf;
      const h1 = h0 + (s.h ?? 0) * D,
        p1 = s.p === undefined ? p0 : s.p * D,
        b1 = s.b === undefined ? b0 : s.b * D,
        w1 = s.w === undefined ? w0 : s.w / 2,
        hf1 = s.prof === undefined ? hf0 : s.prof === 'half' ? 1 : 0;
      if (s.boost) boosters.push({ i: W.length, len: Math.min(s.len, 12), v: s.boost });
      // heading uses a trapezoid rate (short ease in and out); pitch, bank and width use smoothstep
      const e = Math.min(0.3, 9 / s.len),
        area = 1 - e;
      let hh = h0;
      for (let i = 1; i <= n; i++) {
        const x = (i - 0.5) / n,
          rate = (sat(x / e) * sat((1 - x) / e)) / area;
        const hm = hh + (((h1 - h0) * rate) / n) * 0.5;
        hh += ((h1 - h0) * rate) / n;
        if (i === n) hh = h1;
        const f = frame(hm, lerp(p0, p1, smooth(0, 1, x)), 0)[0];
        pos = [pos[0] + f[0] * ds, pos[1] + f[1] * ds, pos[2] + f[2] * ds];
        const y = i / n,
          q = smooth(0, 1, y);
        p = lerp(p0, p1, q);
        {
          const k = clamp((Math.abs(b1 - b0) * 26) / s.len, Math.min(1, 0.35 + 6 / s.len), 1);
          b = lerp(b0, b1, s.h && s.h * b0 > 0 && Math.abs(b1) < Math.abs(b0) ? smooth(1 - k, 1, y) : smooth(0, k, y));
        }
        w = lerp(w0, w1, q);
        hf = lerp(hf0, hf1, q);
        h = hh;
        push(frame(h, p, b), 1, s.boost && (i - 1) * ds < 12 ? s.boost : 0);
      }
    } else if (s.k === 'helix') {
      // Rotate the frame about a fixed axis A at angle beta from the deck's right vector: a geodesic of the cylinder.
      const [t0, r0, u0] = frame(h, p, b),
        be = s.beta * D,
        ax = norm([
          r0[0] * Math.cos(be) - t0[0] * Math.sin(be),
          r0[1] * Math.cos(be) - t0[1] * Math.sin(be),
          r0[2] * Math.cos(be) - t0[2] * Math.sin(be),
        ]);
      marks['loop' + ++nLoop] = W.length - 1;
      const total = Math.PI * 2 * Math.abs(s.turns),
        L = (total * s.r) / Math.cos(be),
        n = Math.round(L / DS),
        ds = L / n;
      if (s.boost) boosters.push({ i: W.length, len: 10, v: s.boost });
      for (let i = 1; i <= n; i++) {
        const f = qrot(qaxis(ax, (total * (i - 0.5)) / n), t0),
          q = qaxis(ax, (total * i) / n);
        pos = [pos[0] + f[0] * ds, pos[1] + f[1] * ds, pos[2] + f[2] * ds];
        const t1 = qrot(q, t0),
          r1 = qrot(q, r0),
          u1 = qrot(q, u0),
          x = i / n;
        // Roll the deck so that gravity and the turn, felt together at riding speed, press straight into it. Without this a corkscrew throws you off its side while you hang upside down.
        const roll = Math.atan2(9.81 * r1[1], (Math.cos(be) ** 2 / s.r) * 25 ** 2 + 9.81 * u1[1]) * smooth(0, 0.08, x) * smooth(1, 0.92, x),
          cr = Math.cos(roll),
          sr = Math.sin(roll),
          u2: V3 = [u1[0] * cr + r1[0] * sr, u1[1] * cr + r1[1] * sr, u1[2] * cr + r1[2] * sr];
        hf = (Math.abs(s.beta) > 30 ? 0.32 : 0.12) * smooth(0, 0.12, x) * smooth(1, 0.88, x); // and dish it like a flume, so that it draws the craft back to the middle
        push([t1, cross(t1, u2), u2], 1, s.boost && i * ds < 10 ? s.boost : 0);
      }
    } else {
      // Open air. The path follows a parabola so the AI and the camera have something sensible to aim along.
      const n = Math.max(4, Math.round(s.dist / 1)),
        p1 = (s.p ?? 0) * D,
        a0 = Math.tan(p),
        y0 = pos[1],
        x0 = pos[0],
        z0 = pos[2];
      h += (s.h ?? 0) * D;
      const c = -(s.drop + a0 * s.dist) / (s.dist * s.dist);
      marks.gap = W.length - 1;
      if (s.w) w = s.w / 2;
      for (let i = 1; i <= n; i++) {
        const x = (s.dist * i) / n,
          sl = a0 + 2 * c * x;
        pos = [x0 + Math.sin(h) * x, y0 + a0 * x + c * x * x, z0 - Math.cos(h) * x];
        p = i === n ? p1 : Math.atan(sl);
        b = 0;
        push(frame(h, p, b), i === n ? 1 : 0, 0);
      }
      marks.land = W.length - 1;
    }
  }
  if (lap >= 0) {
    // Pull the last stretch onto the lap start: a smooth displacement of a few metres over 400 samples.
    const e = W.length - 1,
      m = 400,
      err = [0, 1, 2].map(a => P[lap * 3 + a] - P[e * 3 + a]);
    if (Math.hypot(...err) > 25) console.warn(def.id, 'lap does not close', err, 'heading', h);
    for (let i = e - m; i <= e; i++) {
      const q = smooth(0, 1, (i - e + m) / m);
      for (let a = 0; a < 3; a++) P[i * 3 + a] += err[a] * q;
    }
    for (let i = e - m; i < e; i++) {
      const q = norm([P[i * 3 + 3] - P[i * 3 - 3], P[i * 3 + 4] - P[i * 3 - 2], P[i * 3 + 5] - P[i * 3 - 1]]);
      T.splice(i * 3, 3, ...q);
    }
    for (let a = 0; a < 3; a++) {
      T[e * 3 + a] = T[lap * 3 + a];
      R[e * 3 + a] = R[lap * 3 + a];
      U[e * 3 + a] = U[lap * 3 + a];
    }
  }
  const n = W.length,
    tr: Track = {
      lap,
      def,
      id: def.id,
      n,
      length: 0,
      ds: DS,
      p: new Float64Array(P),
      t: new Float64Array(T),
      r: new Float64Array(R),
      u: new Float64Array(U),
      w: new Float32Array(W),
      half: new Float32Array(H),
      solid: new Uint8Array(S),
      boost: new Float32Array(B),
      vmax: new Float32Array(W.length),
      vmin: new Float32Array(W.length),
      marks,
      boosters,
      min: [1e9, 1e9, 1e9],
      max: [-1e9, -1e9, -1e9],
    };
  // orthonormalise and measure
  for (let i = 0; i < n; i++) {
    const t: V3 = norm([tr.t[i * 3], tr.t[i * 3 + 1], tr.t[i * 3 + 2]]);
    let r: V3 = [tr.r[i * 3], tr.r[i * 3 + 1], tr.r[i * 3 + 2]];
    const k = dot(r, t);
    r = norm([r[0] - t[0] * k, r[1] - t[1] * k, r[2] - t[2] * k]);
    const u = cross(r, t);
    tr.t.set(t, i * 3);
    tr.r.set(r, i * 3);
    tr.u.set(u, i * 3);
    for (let a = 0; a < 3; a++) {
      tr.min[a] = Math.min(tr.min[a], tr.p[i * 3 + a]);
      tr.max[a] = Math.max(tr.max[a], tr.p[i * 3 + a]);
    }
    if (i) tr.length += Math.hypot(tr.p[i * 3] - tr.p[i * 3 - 3], tr.p[i * 3 + 1] - tr.p[i * 3 - 2], tr.p[i * 3 + 2] - tr.p[i * 3 - 1]);
  }
  for (let i = 0; i < n; i++) {
    // curvature vector split along the deck (needs grip) and into it (presses the craft down)
    const a = Math.max(0, i - 5) * 3,
      b = Math.min(n - 1, i + 5) * 3,
      L = ((b - a) / 3) * DS,
      c = [0, 1, 2].map(q => (tr.t[b + q] - tr.t[a + q]) / L),
      k = i * 3,
      kr = c[0] * tr.r[k] + c[1] * tr.r[k + 1] + c[2] * tr.r[k + 2],
      ku = c[0] * tr.u[k] + c[1] * tr.u[k + 1] + c[2] * tr.u[k + 2],
      gr = 9.81 * tr.r[k + 1],
      gu = 9.81 * tr.u[k + 1];
    let hi = 0,
      lo = 0;
    for (let v = 4; v <= 60; v += 0.5) {
      const N = v * v * ku + gu,
        l = Math.abs(v * v * kr + gr);
      if (N > 0 && l < 0.62 * N + 0.5) hi = v;
      else if (hi === 0) lo = v;
      else if (hi > 0) break;
    }
    const free = tr.half[i] > 0.5 || !tr.solid[i];
    tr.vmax[i] = free ? 60 : hi || 60;
    tr.vmin[i] = free || !hi ? 0 : lo;
  }
  return tr;
}

/** Deck profile: height above the deck plane at lateral offset x. Flat decks have a rounded gutter lip, half-pipes a circular arc. */
export const LIP_W = 1.45,
  LIP_H = 1.4,
  THICK = 0.55,
  DISH = 0.022;
export function profile(x: number, hw: number, half: number) {
  const a = Math.abs(x),
    e = a - (hw - LIP_W);
  let y = DISH * x * x;
  if (e > 0) {
    const q = Math.min(e / LIP_W, 1);
    y += LIP_H * q * q;
  }
  if (half > 0) {
    const R = hw * 1.02,
      q = Math.min(a / R, 0.985);
    y = lerp(y, R * (1 - Math.sqrt(1 - q * q)), half);
  }
  return y;
}

export interface Hit {
  track: Track;
  i: number;
  f: number;
  side: number;
  h: number;
  nx: number;
  ny: number;
  nz: number;
  d: number;
}
const CELL = 12;
export class TrackSet {
  tracks: Track[];
  private grid = new Map<number, number[]>();
  constructor(defs: TrackDef[]) {
    this.tracks = defs.map(buildTrack);
    this.tracks.forEach((t, ti) => {
      for (let i = 0; i < t.n; i += 4) {
        const k = this.key(t.p[i * 3], t.p[i * 3 + 1], t.p[i * 3 + 2]);
        let a = this.grid.get(k);
        if (!a) this.grid.set(k, (a = []));
        a.push(ti * 65536 + i);
      }
    });
  }
  private key(x: number, y: number, z: number) {
    return (Math.floor(x / CELL) + 512) * 1048576 + (Math.floor(z / CELL) + 512) * 1024 + Math.floor(y / CELL) + 16;
  }
  byId(id: string) {
    return this.tracks.find(t => t.id === id)!;
  }
  /** Candidate (track, sample) pairs near a point, one per separate pass of the ribbon. */
  near(x: number, y: number, z: number, out: number[], radius = 11) {
    out.length = 0;
    const best = new Map<number, number>();
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++) {
          const l = this.grid.get(this.key(x + a * CELL, y + b * CELL, z + c * CELL));
          if (!l) continue;
          for (const e of l) {
            const t = this.tracks[(e / 65536) | 0],
              i = e & 65535,
              d = Math.hypot(t.p[i * 3] - x, t.p[i * 3 + 1] - y, t.p[i * 3 + 2] - z);
            if (d > radius) continue;
            // group samples into passes: indices within 50 of each other belong to one pass
            let hit = false;
            for (const [k, v] of best)
              if (((k / 65536) | 0) === ((e / 65536) | 0) && Math.abs((k & 65535) - i) < 28) {
                hit = true;
                if (d < v) {
                  best.delete(k);
                  best.set(e, d);
                }
                break;
              }
            if (!hit) best.set(e, d);
          }
        }
    for (const k of best.keys()) out.push(k);
  }
  /** Walk from sample i to the one whose plane contains p; returns the fractional index. */
  locate(t: Track, i: number, x: number, y: number, z: number) {
    for (let it = 0; it < 24; it++) {
      if (t.lap >= 0 && i >= t.n - 3) i = t.lap + (i - (t.n - 1)) + 3;
      const a = i * 3,
        d = (x - t.p[a]) * t.t[a] + (y - t.p[a + 1]) * t.t[a + 1] + (z - t.p[a + 2]) * t.t[a + 2],
        st = d / t.ds;
      if (st > 0.5 && i < t.n - 1) i = Math.min(t.n - 1, i + Math.max(1, Math.min(12, Math.floor(st * 0.8))));
      else if (st < -0.5 && i > 0) i = Math.max(0, i - Math.max(1, Math.min(12, Math.floor(-st * 0.8))));
      else {
        return i + clamp(st, -0.5, 0.5);
      }
    }
    return i;
  }
  /** Signed clearance of a point from the deck surface at fractional index fi. Returns false when beside the ribbon. */
  probe(t: Track, fi: number, x: number, y: number, z: number, h: Hit, slack = 0) {
    const i0 = clamp(Math.floor(fi), 0, t.n - 2),
      f = clamp(fi - i0, 0, 1),
      a = i0 * 3,
      b = a + 3,
      g = 1 - f;
    if (fi < -0.45 || fi > t.n - 0.55) return false;
    const ux = t.u[a] * g + t.u[b] * f,
      uy = t.u[a + 1] * g + t.u[b + 1] * f,
      uz = t.u[a + 2] * g + t.u[b + 2] * f,
      rx = t.r[a] * g + t.r[b] * f,
      ry = t.r[a + 1] * g + t.r[b + 1] * f,
      rz = t.r[a + 2] * g + t.r[b + 2] * f;
    const dx = x - (t.p[a] * g + t.p[b] * f),
      dy = y - (t.p[a + 1] * g + t.p[b + 1] * f),
      dz = z - (t.p[a + 2] * g + t.p[b + 2] * f);
    const s = dx * rx + dy * ry + dz * rz,
      n = dx * ux + dy * uy + dz * uz,
      hw = t.w[i0] * g + t.w[i0 + 1] * f,
      half = t.half[i0] * g + t.half[i0 + 1] * f;
    h.track = t;
    h.i = i0;
    h.f = f;
    h.side = s;
    h.h = n;
    if (Math.abs(s) > hw + slack) return false;
    if (!(t.solid[i0] && t.solid[i0 + 1])) return false;
    const y0 = profile(s, hw, half),
      sl = clamp((profile(s + 0.03, hw, half) - profile(s - 0.03, hw, half)) / 0.06, -4, 4),
      il = 1 / Math.sqrt(1 + sl * sl);
    h.nx = (ux - rx * sl) * il;
    h.ny = (uy - ry * sl) * il;
    h.nz = (uz - rz * sl) * il;
    h.d = (n - y0) * il;
    return true;
  }
}
