// The shape of the land, as one function of position.
import { clamp, fbm, ridge, sat, smooth, lerp, vnoise, wrapPi } from '../../src/core/math.ts';
import { ISLETS, QUAYS, SLIP, TRACKS, region } from '../../src/sim/worlddef.ts';
import { buildTrack, TrackSet } from '../../src/sim/track.ts';
import { buildPath } from '../../src/sim/course.ts';
import { REGION_IDS } from '../../src/sim/worlddef.ts';
const tracks = TRACKS.map(buildTrack);
const smax = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1);
  return lerp(b, a, h) + k * h * (1 - h);
};
const smin = (a: number, b: number, k: number) => -smax(-a, -b, k);
const segDist = (x: number, z: number, a: number[], b: number[]) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = sat(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
const polyDist = (x: number, z: number, p: number[][]) => {
  let d = 1e9;
  for (let i = 1; i < p.length; i++) d = Math.min(d, segDist(x, z, p[i - 1], p[i]));
  return d;
};

// Mangrove channels, relative to the region centre
const MC = [
  [
    [420, 0],
    [300, 0],
    [235, -40],
    [190, -150],
    [60, -225],
    [-90, -235],
    [-215, -150],
    [-245, 0],
    [-205, 150],
    [-90, 235],
    [60, 215],
    [200, 140],
    [245, 40],
    [300, 0],
  ],
  [
    [190, -150],
    [90, -60],
    [58, -110],
    [58, -225],
  ],
  [
    [0, 330],
    [0, 200],
    [0, 60],
    [-35, -20],
    [-30, -120],
    [58, -110],
  ],
  [
    [-245, 0],
    [-120, 30],
    [0, 60],
    [90, 60],
    [235, 40],
  ],
  [
    [-215, -150],
    [-120, -80],
    [-30, -120],
  ],
];
export function heightAt(x: number, z: number): number {
  let h = -31 + 7 * fbm(x / 640, z / 640, 3) + 2.4 * fbm(x / 95 + 5, z / 95, 3) + vnoise(x / 14, z / 14) * 0.4;
  h -= 10 * smooth(2100, 2560, Math.max(Math.abs(x), Math.abs(z)));
  for (const [ix, iz, r, top] of ISLETS) {
    const d = Math.hypot(x - ix, z - iz);
    if (d < r * 4) {
      const w = d + 16 * fbm(x / 38 + ix, z / 38, 3);
      h = smax(h, lerp(top + 3 * vnoise(x / 9, z / 9), -30, smooth(0, r * 2.3, w)), 5);
    }
  }

  {
    // Home Cove: a crescent open to the north, village terrace in the south
    const c = region('cove'),
      dx = x - c.x,
      dz = z - c.z,
      d = Math.hypot(dx, dz);
    if (d < 640) {
      const phi = Math.abs(wrapPi(Math.atan2(dx, -dz) + 0.05)),
        n = fbm(x / 120, z / 120, 4),
        open = smooth(0.78, 1.15, phi + 0.12 * n),
        south = smooth(2.2, 2.7, phi);
      const floor = lerp(-7.5, lerp(-9, -1.2, open), smooth(60, 262, d + 12 * n)),
        hill = (30 + 26 * n + 12 * ridge(x / 70, z / 70, 3)) * lerp(1, 0.75, south);
      let land = lerp(floor, 4.4, smooth(236, 268, d + 9 * n));
      land = lerp(land, hill, smooth(lerp(258, 312, south), lerp(345, 372, south), d + 14 * n));
      land = lerp(land, -30, smooth(400, 560, d + 40 * n));
      if (south > 0.6 && d > 262 && d < 318) land = lerp(land, 3.6, 0.8);
      h = lerp(h, land, open * (1 - smooth(540, 640, d)));
      h = lerp(h, lerp(floor, -20, smooth(230, 480, d)), (1 - open) * (1 - smooth(300, 560, d)));
    }
  }
  {
    // Mangrove Maze
    const c = region('mangrove'),
      dx = x - c.x,
      dz = z - c.z,
      d = Math.hypot(dx, dz);
    if (d < 620) {
      const wx = dx + 16 * fbm(x / 45, z / 45, 2),
        wz = dz + 16 * fbm(x / 45 + 9, z / 45, 2);
      let ch = 1e9;
      for (const p of MC) ch = Math.min(ch, polyDist(wx, wz, p));
      const n = fbm(x / 60, z / 60, 4);
      const isl = 0.9 + 1.1 * n + 0.35 * vnoise(x / 7, z / 7),
        minor = Math.abs(fbm(x / 110 + 40, z / 110, 3));
      let m = lerp(-2.4, isl, smooth(13, 25, ch));
      m = Math.min(m, lerp(-1.7, isl, smooth(0.05, 0.12, minor)));
      const ring = smooth(330, 372, d) * (1 - smooth(415, 455, d + 14 * n));
      const gate = smooth(16, 26, Math.abs(dz)) + (dx < 0 ? 1 : 0);
      m = lerp(m, 7 + 5 * ridge(x / 40, z / 40, 3) + 5 * n, ring * sat(gate));
      m = lerp(m, -9, smooth(425, 520, d));
      if (dx > 0) m = Math.min(m, lerp(-2.6, 40, smooth(16, 26, Math.abs(dz) + (d < 300 ? 40 : 0))));
      h = lerp(m, h, smooth(440, 620, d));
    }
  }
  {
    // Neon Harbour: dredged basin, quays, circular breakwater
    const c = region('neon'),
      dx = x - c.x,
      dz = z - c.z,
      d = Math.hypot(dx, dz);
    if (d < 620) {
      let m = -11 + 1.2 * fbm(x / 40, z / 40, 2);
      for (const [qx, qz, hx, hz, top] of QUAYS) {
        const q = Math.max(Math.abs(x - qx) - hx, Math.abs(z - qz) - hz);
        m = lerp(top, m, smooth(-1.5, 1.5, q));
      }
      const ring = 1 - smooth(8, 20, Math.abs(d - 440)),
        gate = Math.abs(dz) < 24 && dx < 0 ? 0 : 1;
      m = lerp(m, 5.4 + 0.8 * vnoise(x / 3, z / 3), ring * gate);
      h = lerp(m, h, smooth(455, 620, d));
    }
  }
  {
    // Cinder Island: a breached volcano with a flooded floor, basalt reef around it
    const c = region('cinder'),
      dx = x - c.x,
      dz = z - c.z,
      d = Math.hypot(dx, dz);
    if (d < 700) {
      const a = Math.atan2(dz, dx),
        n = fbm(x / 70, z / 70, 5),
        rg = ridge(x / 55, z / 55, 4),
        east = smooth(0.95, 0.35, Math.abs(wrapPi(a + 0.2))),
        rim = lerp(124 + 14 * n, 56, east),
        base = 285 + 26 * n;
      let v = lerp(rim, -2, Math.pow(sat((d - 84) / (base - 84)), 0.62)) + (rg - 0.5) * 16 * smooth(70, 140, d) * (1 - smooth(200, 300, d));
      v = lerp(v, -14, smooth(base - 14, base + 130, d));
      const inner = 66 + 5 * vnoise(a * 4, 3) + 3 * n;
      v = lerp(-6, v, smooth(inner, inner + 13, d));
      const slot = Math.abs(dz + 46 * smooth(-330, -110, dx) + 6 * vnoise(x / 60, 2)),
        can = 17 + 0.02 * Math.max(0, -dx);
      if (dx < 0) v = Math.min(v, lerp(-6.5, 140, smooth(can, can + 15, slot)));
      const reef = 1 - smooth(12, 30, Math.abs(Math.hypot(dx - 42, dz) - 474 + 12 * n));
      if (!(dx < 0 && Math.abs(dz) < 30)) v = lerp(v, 13 + 9 * n + 5 * vnoise(x / 5, z / 5), reef);
      h = lerp(v, h, smooth(545, 700, d));
    }
  }
  {
    // Storm Shelf: the seabed ramps up from the west along a slanted line, so waves peel as they break
    const c = region('storm'),
      dx = x - c.x,
      dz = z - c.z,
      d = Math.hypot(dx * 0.92, dz);
    if (d < 760) {
      const n = fbm(x / 60, z / 60, 4),
        ramp = dx + 0.55 * dz + 300;
      let v = lerp(-27, -4.7, smooth(-150, 130, ramp)) - 0.5 * n;
      v = lerp(v, -9, smooth(150, 420, dx - 0.2 * dz));
      const rk = ridge(x / 34 + 3, z / 34, 4);
      const band = smooth(300, 340, d) * (1 - smooth(470, 520, d)) * smooth(-120, 60, dx);
      v += Math.max(0, rk - 0.76) * 95 * band;
      h = lerp(v, h, smooth(520, 760, d));
    }
  }
  {
    // Frostbreak: bay under a glacier front, ice ridge around it
    const c = region('frost'),
      dx = x - c.x,
      dz = z - c.z,
      d = Math.hypot(dx, dz);
    if (d < 860) {
      const n = fbm(x / 90, z / 90, 4);
      let v = -13 + 3 * n;
      const front = z + 1915 + 26 * fbm(x / 80, 7, 3),
        // behind the front the snowfield climbs into broken peaks: warped ridges, sharpened as they rise, with gullies down their sides
        up = smooth(30, 420, -front),
        wx = x + 34 * fbm(x / 120, z / 120 + 9, 3),
        wz = z + 34 * fbm(x / 120 + 5, z / 120, 3),
        rg = ridge(wx / 210 + 2, wz / 210, 5),
        gully = ridge(wx / 52, wz / 74 + 4, 3),
        top =
          27 +
          9 * vnoise(x / 26, z / 26) * (1 - up) +
          up * (16 + 150 * Math.pow(Math.max(0, rg - 0.28), 1.35) + 26 * (gully - 0.55) * (0.35 + rg)) +
          3 * ridge(x / 15, z / 11, 2) * smooth(-4, -40, front);
      const ring = 1 - smooth(16, 34, Math.abs(d - 474 + 14 * n));
      if (!(dz > 0 && Math.abs(dx) < 30)) v = lerp(v, 15 + 9 * n + 3 * vnoise(x / 6, z / 6), ring);
      v = lerp(v, top, smooth(4, -4, front) * (1 - smooth(480, 640, Math.abs(dx))));
      h = lerp(
        v,
        h,
        smooth(500, 700, Math.hypot(dx, Math.max(dz, 0))) * (z > -1900 ? 1 : 0) + (z <= -1900 ? smooth(500, 700, Math.abs(dx)) : 0),
      );
    }
  }
  {
    const c = region('sky'),
      d = Math.hypot(x - c.x, z - c.z);
    if (d < 200) h = smax(h, lerp(17 + 6 * vnoise(x / 8, z / 8), -26, smooth(8, 120, d + 10 * fbm(x / 20, z / 20, 3))), 4);
  }
  return h;
}
/** Keep the land clear of the tracks, of their entries and of their landing zones. */
const cells = new Map<number, number[]>();
tracks.forEach((t, ti) => {
  for (let i = 0; i < t.n; i += 3) {
    const k = Math.floor(t.p[i * 3] / 24) * 4096 + Math.floor(t.p[i * 3 + 2] / 24);
    let a = cells.get(k);
    if (!a) cells.set(k, (a = []));
    a.push(ti * 65536 + i);
  }
});
const pads: [number, number, number, number][] = []; // x, z, radius, max height
for (const t of tracks) {
  const e = t.n - 1;
  for (let s = 0; s < 80; s += 10) pads.push([t.p[0] - t.t[0] * s, t.p[2] - t.t[2] * s, 16 + s * 0.15, -3.4]);
  if (t.lap < 0)
    for (let s = 0; s < (t.id === 'caldera' ? 110 : 150); s += 12)
      pads.push([t.p[e * 3] + t.t[e * 3] * s, t.p[e * 3 + 2] + t.t[e * 3 + 2] * s, 15 + s * 0.08, -4.2]);
}
const lane = new Map<number, number[]>();
{
  const set = new TrackSet(TRACKS);
  for (const r of REGION_IDS) {
    const p = buildPath(r, set);
    for (let i = 0; i < p.n; i += 2)
      if (p.track[i] < 0) {
        const x = p.p[i * 3],
          z = p.p[i * 3 + 2],
          k = Math.floor(x / 32) * 4096 + Math.floor(z / 32);
        let a = lane.get(k);
        if (!a) lane.set(k, (a = []));
        a.push(x, z);
      }
  }
}
export function carved(x: number, z: number) {
  let h = heightAt(x, z);
  const cx = Math.floor(x / 24),
    cz = Math.floor(z / 24);
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++) {
      const l = cells.get((cx + a) * 4096 + cz + b);
      if (l)
        for (const e of l) {
          const t = tracks[(e / 65536) | 0],
            i = e & 65535,
            d = Math.hypot(x - t.p[i * 3], z - t.p[i * 3 + 2]);
          const lim = t.p[i * 3 + 1] - 3.2 + Math.max(0, d - t.w[i] - 3.5) * 2.2;
          if (h > lim) h = Math.max(lim, Math.min(h, -4));
        }
    }
  if (h > -3.4) {
    let d = 1e9;
    const lx = Math.floor(x / 32),
      lz = Math.floor(z / 32);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const l = lane.get((lx + a) * 4096 + lz + b);
        if (l) for (let i = 0; i < l.length; i += 2) d = Math.min(d, Math.hypot(l[i] - x, l[i + 1] - z));
      }
    if (d < 30) h = Math.min(h, -3.4 + Math.max(0, d - 13) * 0.9);
  }
  for (const [px, pz, r, m] of pads) {
    const d = Math.hypot(x - px, z - pz);
    if (d < r + 16) h = Math.min(h, m + Math.max(0, d - r) * 1.6);
  }
  {
    const dx = Math.abs(x - SLIP.x);
    if (dx < 16 && z > 1722 && z < 1790) {
      const r = SLIP.ramp(z) - 0.4 + smooth(1761, 1773, z) * 3.4;
      h = lerp(Math.min(h, r), h, smooth(7.4, 12, dx));
    }
  }
  return h;
}
void smin;
