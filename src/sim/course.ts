// Turns a Course into one dense path the AI drives, gates are placed on, and progress is measured along.
import { COURSES, type Course, type RegionId } from './worlddef.ts';
import type { TrackSet } from './track.ts';
export interface Path {
  course: Course;
  n: number;
  p: Float32Array;
  /* x,y,z per 2 m */ track: Int16Array;
  ti: Int32Array;
  curv: Float32Array;
  length: number;
  gates: number[];
  ds: number;
}
export function buildPath(id: RegionId, tracks: TrackSet): Path {
  const c = COURSES[id],
    pts: { x: number; y: number; z: number; t: number; ti: number }[] = [];
  const nodes: { x: number; y: number; z: number; t: number; ti: number }[] = [];
  for (const leg of c.legs) {
    if ('sea' in leg) for (const [x, z] of leg.sea) nodes.push({ x, y: 0, z, t: -1, ti: 0 });
    else {
      const t = tracks.byId(leg.track),
        k = tracks.tracks.indexOf(t);
      for (let i = 0; i < t.n; i += 4) nodes.push({ x: t.p[i * 3], y: t.p[i * 3 + 1], z: t.p[i * 3 + 2], t: k, ti: i });
      if (c.closed) {
        const e = (t.n - 1) * 3,
          h = Math.hypot(t.t[e], t.t[e + 2]);
        for (const d of leg.track === 'caldera' ? [30, 60] : [32, 64, 92])
          nodes.push({ x: t.p[e] + (t.t[e] / h) * d, y: 0, z: t.p[e + 2] + (t.t[e + 2] / h) * d, t: -1, ti: 0 });
      }
    }
  } // room to fly off the end and land before the line turns
  const n = nodes.length,
    at = (i: number) => (c.closed ? nodes[(i + n) % n] : nodes[Math.max(0, Math.min(n - 1, i))]);
  const segs = c.closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = at(i),
      b = at(i + 1);
    if (a.t >= 0 && b.t === a.t && b.ti > a.ti) {
      pts.push(a);
      continue;
    }
    const L = Math.hypot(b.x - a.x, b.z - a.z),
      m = Math.max(1, Math.round(L / 2)),
      p = at(i - 1),
      q = at(i + 2);
    const ta =
        a.t >= 0
          ? tan(tracks, a, L)
          : [((b.x - p.x) * L) / (Math.hypot(a.x - p.x, a.z - p.z) + L), ((b.z - p.z) * L) / (Math.hypot(a.x - p.x, a.z - p.z) + L)],
      tb =
        b.t >= 0
          ? tan(tracks, b, L)
          : [((q.x - a.x) * L) / (Math.hypot(q.x - b.x, q.z - b.z) + L), ((q.z - a.z) * L) / (Math.hypot(q.x - b.x, q.z - b.z) + L)];
    for (let k = 0; k < m; k++) {
      const s = k / m,
        s2 = s * s,
        s3 = s2 * s,
        h0 = 2 * s3 - 3 * s2 + 1,
        h1 = s3 - 2 * s2 + s,
        h2 = -2 * s3 + 3 * s2,
        h3 = s3 - s2;
      pts.push({
        x: h0 * a.x + h1 * ta[0] + h2 * b.x + h3 * tb[0],
        y: k === 0 ? a.y : 0,
        z: h0 * a.z + h1 * ta[1] + h2 * b.z + h3 * tb[1],
        t: k === 0 ? a.t : -1,
        ti: a.ti,
      });
    }
  }
  if (!c.closed) pts.push(nodes[n - 1]);
  const N = pts.length,
    out: Path = {
      course: c,
      n: N,
      p: new Float32Array(N * 3),
      track: new Int16Array(N),
      ti: new Int32Array(N),
      curv: new Float32Array(N),
      length: 0,
      gates: [],
      ds: 2,
    };
  pts.forEach((q, i) => {
    out.p.set([q.x, q.y, q.z], i * 3);
    out.track[i] = q.t;
    out.ti[i] = q.ti;
  });
  let acc = 0;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    if (j === 0 && !c.closed) break;
    out.length += Math.hypot(out.p[j * 3] - out.p[i * 3], out.p[j * 3 + 1] - out.p[i * 3 + 1], out.p[j * 3 + 2] - out.p[i * 3 + 2]);
  }
  for (let i = 0; i < N; i++) {
    const a = ((i - 4 + N) % N) * 3,
      b = i * 3,
      d = ((i + 4) % N) * 3,
      ux = out.p[b] - out.p[a],
      uz = out.p[b + 2] - out.p[a + 2],
      vx = out.p[d] - out.p[b],
      vz = out.p[d + 2] - out.p[b + 2],
      lu = Math.hypot(ux, uz) + 1e-3,
      lv = Math.hypot(vx, vz) + 1e-3;
    out.curv[i] = out.track[i] >= 0 ? 0 : Math.asin(Math.max(-1, Math.min(1, (ux * vz - uz * vx) / (lu * lv)))) / ((lu + lv) / 2);
  }
  const step = Math.max(24, Math.round(N / Math.round((N * 2) / 85)));
  for (let i = c.closed ? step >> 1 : 6; i < N - 4; i++) {
    acc--;
    if (acc <= 0) {
      if (out.track[i] < 0 || i % 3 === 0) {
        out.gates.push(i);
        acc = step;
      }
    }
  }
  if (!c.closed) out.gates.push(N - 3);
  return out;
}
function tan(tracks: TrackSet, a: { t: number; ti: number }, L: number) {
  const t = tracks.tracks[a.t],
    k = Math.min(a.ti, t.n - 1) * 3,
    h = Math.hypot(t.t[k], t.t[k + 2]) || 1;
  return [(t.t[k] / h) * L, (t.t[k + 2] / h) * L];
}
