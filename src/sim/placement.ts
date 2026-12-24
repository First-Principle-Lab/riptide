// Where the solid things stand. Physics and drawing read the same list, so what you see is what you hit.
import { Rng } from '../core/math.ts';
import type { WorldMap } from './worldmap.ts';
import type { Box } from './colliders.ts';
import type { Path } from './course.ts';
import type { TrackSet } from './track.ts';
import { ISLETS, SLIP, TRAP } from './worlddef.ts';
export interface Placed {
  m: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
  tint: number;
  pitch: number;
  roll: number;
  ex: number;
  float: boolean;
}
type B6 = [number, number, number, number, number, number]; // centre and half size, in the mesh's own axes
export const BOX: Record<string, B6[]> = {
  'cottage-0': [[0, 2, 0, 4, 4, 3.6]],
  'cottage-1': [[0, 2, 0, 3.7, 4, 3.8]],
  'cottage-2': [[0, 2, 0, 4.3, 4, 3.5]],
  'cottage-3': [[0, 2, 0, 3.5, 4, 4]],
  boathouse: [[0, 2, 0, 6.4, 4, 7.1]],
  hut: [[0, 1, 0, 2.4, 2.4, 2.2]],
  pier: [[0, -1.8, 0, 1.6, 3.2, 4]],
  slipway: [
    [-4.7, -1.4, 0, 0.25, 2.2, 11.5],
    [4.7, -1.4, 0, 0.25, 2.2, 11.5],
  ],
  lighthouse: [[0, 5, 0, 3, 8, 3]],
  seawall: [[0, 0.2, 0, 4, 1.8, 0.8]],
  stand: [[0, 1.5, 0, 8.6, 3, 4.6]],
  trap: [
    [-11.7, 3, 0, 0.7, 5, 1.6],
    [11.7, 3, 0, 0.7, 5, 1.6],
  ],
  'stilt-0': [[0, 1.6, 0, 3.4, 5, 3.2]],
  'stilt-1': [[0, 1.6, 0, 4, 5, 3.4]],
  'rope-bridge': [
    [-12, 2, 0, 0.3, 5.5, 1],
    [12, 2, 0, 0.3, 5.5, 1],
  ],
  'ruin-arch': [
    [-3.6, 2, 0, 0.85, 5, 0.85],
    [3.6, 2, 0, 0.85, 5, 0.85],
    [0, 7.2, 0, 4.8, 1.2, 0.9],
  ],
  'ruin-col': [[0, 1, 0, 0.85, 3.2, 0.85]],
  'ruin-head': [[0, 0.6, 0, 1.8, 3, 1.8]],
  totem: [[0, 1, 0, 0.42, 4, 0.42]],
  jetty: [[0, -0.9, 0, 0.95, 2.4, 3]],
  'tower-0': [[0, 40, 0, 13, 44, 11]],
  'tower-1': [[0, 28, 0, 12, 32, 12]],
  'tower-2': [[0, 48, 0, 12, 52, 12]],
  'tower-3': [[0, 26, 0, 18, 30, 9]],
  'tower-4': [[0, 40, 0, 12, 44, 10]],
  'tower-5': [[0, 12, 0, 10.3, 15, 7.4]],
  container: [[0, 1.3, 0, 6.1, 1.3, 1.22]],
  crane: [
    [-7, 15, -8, 0.8, 16, 0.8],
    [9, 15, -8, 0.8, 16, 0.8],
    [-7, 15, 8, 0.8, 16, 0.8],
    [9, 15, 8, 0.8, 16, 0.8],
  ],
  warehouse: [[0, 4, 0, 15, 5.5, 9]],
  'ferry-terminal': [[0, 4, -1, 16, 5, 9]],
  gatehouse: [[0, 4, 0, 4.6, 12, 4.6]],
  'wave-wall-0': [[0, 0.2, 0, 6, 1.75, 0.8]],
  'wave-wall-1': [[0, 0.2, 0, 6, 1.75, 0.8]],
  'harbour-mast': [[0, 5, 0, 0.6, 7, 0.6]],
  'columns-0': [[0, 3, 0, 6, 8, 6]],
  'columns-1': [[0, 1.5, 0, 4.5, 5, 4.5]],
  'columns-2': [[0, 5, 0, 8.5, 10, 8.5]],
  'basalt-arch': [
    [-19, 2, 0, 5, 8, 5.4],
    [19, 2, 0, 5, 8, 5.4],
  ],
  observatory: [[0, 5, 0, 7.6, 9, 7.6]],
  'lava-bomb': [[0, 0, 0, 1, 1, 1]],
  'rock-1': [[0, 0.3, 0, 1.9, 1.1, 1.3]],
  'rock-3': [[0.3, 0.2, 0, 2.8, 1, 1.9]],
  'basalt-1': [[0, 1, 0, 1.2, 2.4, 1]],
  'basalt-2': [[0, 0.3, 0, 2.7, 1.1, 2]],
  'wreck-bow': [
    [0, 1.2, 10, 8.4, 7.4, 21],
    [0, 1.6, -17, 5.2, 7.4, 7],
    [0, 5, -27, 2, 4.4, 4],
  ],
  'wreck-stern': [
    [0, 1.2, 3, 8.4, 7.4, 20],
    [0, 10, -10, 6.6, 10, 6],
  ],
  galleon: [
    [0, 0.5, 2, 4.6, 4.5, 14],
    [0, 1, -15, 1.6, 4, 4.5],
    [0, 7, 1, 0.5, 11, 0.5],
  ],
  mast: [[0.6, 3, 0, 0.8, 9, 0.8]],
  'wreck-trawler': [[0, 1.2, 0.8, 2.2, 2.4, 6]],
  'seastack-0': [[0, 3, 0, 4.2, 9, 3.6]],
  'seastack-1': [[0, 2, 0, 6.6, 6, 5.2]],
  'seastack-2': [[0, 5, 0, 3.2, 12, 3.4]],
  'seastack-3': [[0, 1.4, 0, 8.8, 4, 6]],
  'storm-light': [
    [0, 1.5, 0, 9.6, 5, 9],
    [0, 16, 0, 3.6, 18, 3.6],
  ],
  'berg-0': [[0, 1.6, 0, 6.6, 5, 5.8]],
  'berg-1': [[0, 3, 0, 11, 9, 8.6]],
  'berg-2': [[0, 2.4, 0, 15, 7, 12]],
  'berg-3': [[0, 4, 0, 8, 13, 7]],
  'ice-arch': [
    [-17, 2, 0, 6, 8, 6.4],
    [17, 2, 0, 6, 8, 6.4],
  ],
  station: [[0, 2.6, 0, 12.4, 5.2, 4]],
  'boat-trawler': [[0, 0.6, -1.2, 2.5, 2.2, 9]],
  'boat-dinghy': [[0, 0.2, -0.4, 0.95, 0.8, 3]],
  'boat-freighter': [[0, 3, -4, 8, 7, 44]],
  'boat-ferry': [[0, 2.5, -2, 5, 4.8, 20]],
  canoe: [[0, 0.1, 0, 0.5, 0.5, 2.6]],
  'bell-buoy': [[0, 0.3, 0, 1.4, 1.6, 1.4]],
  spire: [[0, 40, 0, 7, 60, 7]],
};
export function boxesOf(p: Placed): Box[] {
  const B = BOX[p.m];
  if (!B) return [];
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return B.map(b => ({
    x: p.x + (b[0] * c - b[2] * s) * p.s,
    y: p.y + b[1] * p.s,
    z: p.z + (b[0] * s + b[2] * c) * p.s,
    hx: b[3] * p.s,
    hy: b[4] * p.s,
    hz: b[5] * p.s,
    yaw: p.yaw,
    tag: p.m,
  }));
}
/** Distance from the racing lines and tracks, for anything that must not stand in the way. */
export class Lanes {
  private cells = new Map<number, number[]>();
  private C = 40;
  constructor(paths: Path[], tracks: TrackSet) {
    const add = (x: number, y: number, z: number, w: number) => {
      const k = Math.floor(x / this.C) * 4096 + Math.floor(z / this.C);
      let a = this.cells.get(k);
      if (!a) this.cells.set(k, (a = []));
      a.push(x, y, z, w);
    };
    for (const p of paths) for (let i = 0; i < p.n; i += 2) if (p.track[i] < 0) add(p.p[i * 3], 0, p.p[i * 3 + 2], 5);
    for (const t of tracks.tracks) {
      for (let i = 0; i < t.n; i += 4) add(t.p[i * 3], t.p[i * 3 + 1], t.p[i * 3 + 2], t.w[i]);
      const e = (t.n - 1) * 3;
      for (let s = 6; s < 100; s += 8) {
        add(t.p[0] - t.t[0] * s, 0, t.p[2] - t.t[2] * s, 7);
        if (t.lap < 0) add(t.p[e] + t.t[e] * s, 0, t.p[e + 2] + t.t[e + 2] * s, 8);
      }
    }
  }
  /** Free distance from (x,z) to the nearest lane whose height lies below `top`. Capped at 40 m. */
  free(x: number, z: number, top = 6) {
    let d = 40;
    const cx = Math.floor(x / this.C),
      cz = Math.floor(z / this.C);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const l = this.cells.get((cx + a) * 4096 + cz + b);
        if (l) for (let i = 0; i < l.length; i += 4) if (l[i + 1] - 4 < top) d = Math.min(d, Math.hypot(l[i] - x, l[i + 2] - z) - l[i + 3]);
      }
    return d;
  }
}
const E = Math.PI / 2,
  W = -E,
  S = Math.PI; // facing: which way the front (+z) of a building points is yaw + 180
export const FRONT = { north: S, south: 0, east: W, west: E };
export function placements(map: WorldMap, L: Lanes): Placed[] {
  const out: Placed[] = [],
    R = new Rng(4242),
    g = (x: number, z: number) => map.ground(x, z),
    pick = <T>(a: T[]) => a[Math.min(a.length - 1, Math.floor(R.next() * a.length))];
  const put = (m: string, x: number, y: number, z: number, yaw = 0, s = 1, o: Partial<Placed> = {}) => {
    const p: Placed = { m, x, y, z, yaw, s, tint: 0xffffffff, pitch: 0, roll: 0, ex: 0, float: false, ...o };
    out.push(p);
    return p;
  };
  const land = (m: string, x: number, z: number, yaw = 0, s = 1, dy = 0, o: Partial<Placed> = {}) => put(m, x, g(x, z) + dy, z, yaw, s, o);
  cove();
  mangrove();
  neon();
  cinder();
  storm();
  frost();
  sea();
  return out;

  function cove() {
    const near = (x: number, a: number, b: number) => x > a && x < b;
    put('slipway', SLIP.x, 0, SLIP.z, 0);
    land('boathouse', -16, 1764, S, 1, -0.1);
    land('sign-cove', -52, 1757, S + 0.25);
    for (let i = 0; i < 18; i++) {
      const x = -156 + i * 14;
      if (near(x, -54, -4) || g(x, 1773) > 7 || x > 96) continue;
      land('cottage-' + ((i * 3 + 1) % 4), x + R.range(-1.5, 1.5), 1774 + R.range(-1.5, 1.5), S + R.range(-0.14, 0.14));
    }
    for (let i = 0; i < 18; i++) {
      const x = -150 + i * 14.5;
      if (x > 104) continue;
      land('cottage-' + ((i * 5 + 2) % 4), x, 1796 + R.range(-2, 2), S + R.range(-0.2, 0.2));
    }
    for (let i = 0; i < 9; i++) land('cottage-' + ((i + 1) % 4), -66 + i * 16, 1817 + R.range(-2, 2), S + R.range(-0.25, 0.25));
    for (const [x, z] of [
      [-262, 1520],
      [-258, 1544],
      [-254, 1570],
      [-243, 1600],
      [-228, 1626],
      [262, 1470],
      [263, 1496],
      [260, 1524],
      [256, 1552],
    ])
      land('cottage-' + (z % 4), x, z, x < 0 ? W : E, 1, 0.2);
    for (const [x, n] of [
      [-74, 4],
      [10, 5],
      [-122, 3],
    ])
      for (let i = 0; i < n; i++) put('pier', x, 0, 1745 - i * 8 + (x < -100 ? -16 : 0));
    for (const [x, z] of [
      [-250, 1500],
      [252, 1580],
    ])
      for (let i = 0; i < 3; i++) put('pier', x + (x < 0 ? 1 : -1) * (i * 8 - 6), 0, z, E);
    for (let i = 0; i < 30; i++) {
      const x = -148 + i * 8;
      if (near(x, -59, -3) || x > 88 || g(x, 1760) > 5) continue;
      put('seawall', x, 2.1, 1760.4);
    }
    for (const [x, z, a] of [
      [34, 1752, S],
      [50, 1755, S],
      [-96, 1752, S + 0.2],
      [-140, 1744, S - 0.3],
    ])
      land('hut', x, z, a);
    land('lighthouse', -402, 1302, 0.6, 1.25, -0.4);
    land('lighthouse', 344, 1250, -0.4, 1.1, -0.4);
    put('stand', -14, 0.4, 1546);
    put('stand', -126, 0.4, 1543, -0.75);
    for (const [x, z, a, m] of [
      [-69.8, 1724, 0.05, 'boat-dinghy'],
      [-78.4, 1732, 3.1, 'boat-dinghy'],
      [14.6, 1716, 0, 'boat-dinghy'],
      [5.4, 1728, 3.2, 'boat-dinghy'],
      [-128.5, 1702, 0.1, 'boat-trawler'],
      [2.6, 1698, 0.0, 'boat-trawler'],
      [-236, 1492, 1.4, 'boat-trawler'],
      [-58, 1712, 0.7, 'boat-dinghy'],
      [28, 1735, -0.6, 'boat-dinghy'],
    ] as [number, number, number, string][])
      put(m, x, 0, z, a, 1, { float: true });
    for (let i = 0; i < 90; i++) {
      const a = R.range(0, 6.28),
        d = R.range(236, 262),
        x = Math.sin(a) * d,
        z = 1500 + Math.cos(a) * d,
        h = g(x, z);
      if (h > 0.8 || h < -4 || z > 1725 || L.free(x, z) < 16) continue;
      put(pick(['rock-1', 'rock-3']), x, h * 0.4 - 0.1, z, a * 3, R.range(0.7, 1.6));
    }
  }
  function mangrove() {
    const cx = -1450,
      cz = 1250;
    for (const s of [-1, 1]) {
      put('totem', -1034, Math.max(-0.4, g(-1034, cz + s * 20)), cz + s * 20, E);
      put('totem', -1086, Math.max(-0.4, g(-1086, cz + s * 21)), cz + s * 21, E);
    }
    put('rope-bridge', -1150, 0.4, 1250, E, 1.35);
    put('rope-bridge', -1236, 0.2, 1256, E, 1.3);
    let n = 0;
    for (let i = 0; i < 6000 && n < 22; i++) {
      const a = R.range(0, 6.28),
        d = Math.sqrt(R.next()) * 330,
        x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d,
        h = g(x, z);
      if (
        h > -0.2 ||
        h < -1.9 ||
        L.free(x, z, 14) < 15 ||
        out.some(o => (o.m.startsWith('stilt') || o.m.startsWith('rope')) && Math.hypot(o.x - x, o.z - z) < 26)
      )
        continue;
      const e = 5,
        gx = g(x + e, z) - g(x - e, z),
        gz = g(x, z + e) - g(x, z - e);
      if (Math.hypot(gx, gz) < 0.5) continue;
      const yaw = Math.atan2(gx, -gz);
      put('stilt-' + (n & 1), x, 0, z, yaw);
      const c = Math.cos(yaw),
        s = Math.sin(yaw),
        at = (lx: number, lz: number): [number, number] => [x + lx * c - lz * s, z + lx * s + lz * c];
      const [jx, jz] = at(-3.4, 7.6);
      if (g(jx, jz) < -0.6 && L.free(jx, jz, 10) > 9) put('jetty', jx, 0, jz, yaw);
      const [bx, bz] = at(-1.4, 7.6);
      if (g(bx, bz) < -0.7 && L.free(bx, bz, 10) > 8) put('canoe', bx, 0, bz, yaw + 0.05, 1, { float: true });
      n++;
    }
    for (const [x, z, a] of [
      [-1628, 1262, E],
      [-1390, 1318, 0.3],
      [-1500, 1120, 0.9],
      [-1280, 1158, E],
    ] as [number, number, number][])
      put('ruin-arch', x, Math.min(0.3, g(x, z) * 0.4), z, a, 1.25);
    let m = 0;
    for (let i = 0; i < 3000 && m < 26; i++) {
      const a = R.range(0, 6.28),
        d = Math.sqrt(R.next()) * 320,
        x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d,
        h = g(x, z);
      if (h < -1.1 || h > 1.2 || L.free(x, z, 10) < 13) continue;
      put(m % 6 === 0 ? 'ruin-head' : 'ruin-col', x, h + 0.2, z, R.range(0, 6), R.range(0.8, 1.25));
      m++;
    }
    put('stand', -1300, Math.max(0.3, g(-1300, 1052)), 1052, W);
  }
  function neon() {
    const Q = 3.4;
    for (const s of [-1, 1]) put('gatehouse', 1010, 0, 1150 + s * 33);
    for (const [t, x, z, a, s] of [
      [2, 1252, 1190, 0, 1],
      [4, 1328, 1190, E, 1],
      [5, 1290, 1172, S, 1],
      [5, 1290, 1210, 0, 1],
      [0, 1482, 1158, E, 1],
      [1, 1482, 1222, 0, 1.05],
      [3, 1484, 1296, E, 1],
      [1, 1240, 1016, 0, 0.9],
      [5, 1276, 1012, 0, 1.05],
      [5, 1300, 1012, S, 0.95],
      [3, 1336, 1020, 0, 1],
      [5, 1376, 1012, 0, 1],
      [4, 1414, 1018, S, 0.9],
      [2, 1316, 862, 0.4, 1.15],
      [0, 1368, 868, 0, 1.2],
      [3, 1424, 852, 0, 1.3],
      [4, 1480, 866, 0, 1.25],
      [1, 1536, 862, 0, 1.3],
      [0, 1780, 988, E, 1.2],
      [2, 1782, 1036, 0, 1.3],
      [5, 1764, 1072, E, 1.2],
      [4, 1784, 1112, E, 1.3],
      [1, 1782, 1160, 0, 1.4],
      [3, 1784, 1212, E, 1.2],
      [5, 1640, 956, S, 1.1],
      [0, 1688, 948, 0, 1.0],
      [5, 1592, 954, S, 1.1],
      [5, 1252, 1476, 0, 1.1],
      [2, 1212, 1482, 0, 0.7],
      [1, 1662, 1452, 0, 0.8],
    ] as [number, number, number, number, number][])
      put('tower-' + t, x, Q, z, a, s);
    put('crane', 1588, Q, 1160, 0);
    put('crane', 1588, Q, 1262, 0);
    put('crane', 1520, Q, 1412, E, 0.9);
    put('crane', 1580, Q, 1412, E, 0.9);
    put('crane', 1384, Q, 836, E);
    put('crane', 1458, Q, 836, E);
    put('boat-freighter', 1428, 0, 812, E, 1, { float: true });
    put('boat-ferry', 1262, 0, 1418.5, E, 1, { float: true });
    out.pop();
    for (const [x, z, a] of [
      [1222, 1350, 0],
      [1262, 1350, 0],
      [1640, 1010, S],
      [1600, 1008, S],
      [1560, 1462, 0],
      [1610, 1462, 0],
    ] as [number, number, number][])
      put('warehouse', x, Q, z, a);
    put('ferry-terminal', 1322, Q, 1344, S);
    put('billboard', 1192, Q + 0.1, 1372, E + 0.3);
    put('billboard', 1440, Q, 1340, 0.2);
    put('billboard', 1224, Q, 990, 2.4);
    put('neon-fish', 1344, Q + 5, 1230, 0);
    // The breakwater: a wall with a light line along its crest, changing colour a stretch at a time, and a mast every fourth length.
    const N = 230;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2,
        at = (d: number, r = 440): [number, number] => [1450 + Math.cos(a + d) * r, 1150 + Math.sin(a + d) * r],
        [x, z] = at(0);
      if ((x < 1450 && Math.abs(z - 1150) < 68) || L.free(x, z, 12) < 9) continue;
      const y = Math.min(...[-0.0135, 0, 0.0135].map(d => g(...at(d))));
      if (y < 3.8) continue;
      put('wave-wall-' + (Math.floor((i + 5) / 23) & 1), x, y, z, a + E);
      if (i % 4 === 0) land('harbour-mast', ...at(0, 437.4), a + E);
    }
    const col = [0xff3a5ad8, 0xff3f9ff0, 0xffb09a28, 0xff4f8a48, 0xffd9d2c4, 0xff6a3fae, 0xffc8762a];
    const yard = (x0: number, z0: number, nx: number, nz: number, along: boolean, hi: number) => {
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          const h = Math.floor(R.next() * (hi + 0.6));
          for (let k = 0; k < h; k++)
            put(
              'container',
              x0 + i * (along ? 13.2 : 3.1) + R.range(-0.1, 0.1),
              Q + k * 2.6,
              z0 + j * (along ? 3.1 : 13.2) + R.range(-0.1, 0.1),
              along ? 0 : E,
              1,
              { tint: pick(col) },
            );
        }
    };
    yard(1618, 1112, 5, 16, true, 4);
    yard(1622, 1180, 4, 12, true, 4);
    yard(1622, 1238, 4, 12, true, 3);
    yard(1618, 1290, 5, 10, true, 4);
    yard(1482, 1436, 3, 10, true, 3);
    yard(1560, 936, 2, 5, true, 2);
    yard(1360, 1366, 4, 3, true, 2);
    yard(1494, 840, 5, 1, true, 3);
    yard(1300, 834, 4, 2, true, 3);
    put('stand', 1318, Q + 0.4, 1376, S);
    put('stand', 1382, Q + 0.4, 1376, S);
    const sign = (i: number, x: number, y: number, z: number, a: number, s = 1) => put('neon-sign-' + i, x, y, z, a, s);
    sign(0, 1238.6, 14.5, 1190, E, 0.75);
    sign(1, 1341, 26, 1190, W, 1.1);
    sign(4, 1290, 20.5, 1181.3, S);
    sign(5, 1301, 17, 1218.6, 0, 0.8);
    sign(2, 1469.6, 16, 1158, E);
    sign(3, 1467.6, 34, 1222, E, 1.5);
    sign(0, 1473.6, 15.2, 1296, E, 0.85);
    sign(2, 1240, 14.6, 1028.4, 0);
    sign(5, 1287, 17, 1020.6, 0, 0.8);
    sign(4, 1300, 20.5, 1003.3, S);
    sign(1, 1336, 24, 1030.6, 0, 1.4);
    sign(3, 1388, 16, 1020.2, 0, 0.8);
    sign(2, 1376, 20.5, 1020.4, 0, 0.7);
    sign(0, 1416, 13.6, 1027.8, 0, 0.7);
    sign(3, 1316, 60, 877.6, 0, 2.4);
    sign(1, 1480, 70, 880, 0, 2.6);
    sign(5, 1766.2, 50, 1112, E, 2.4);
    sign(0, 1764.2, 40, 1212, E, 1.6);
    sign(4, 1640, 20.5, 964.8, 0, 1.4);
    sign(1, 1213, 20, 1490, 0, 1.3);
    sign(5, 1252, 18, 1467.4, S, 0.9);
  }
  function cinder() {
    put('basalt-arch', 1412, -1, -500, E, 1.12);
    put('observatory', 1512, 0, -668, 0.9);
    for (const [i, x, z, s] of [
      [2, 1560, -735, 1],
      [0, 1545, -716, 1],
      [1, 1534, -748, 1],
      [2, 2050, -560, 0.9],
      [0, 2070, -590, 1.1],
      [0, 1536, -404, 1],
      [1, 1528, -422, 1],
      [2, 1700, -196, 1],
      [0, 1722, -184, 1],
      [1, 1860, -774, 1.1],
      [0, 2060, -390, 1],
      [1, 2074, -374, 1.2],
      [2, 1404, -556, 0.8],
      [2, 1404, -444, 0.8],
    ])
      if (L.free(x, z, 25) > 14) land('columns-' + i, x, z, x, s, -1.2);
    put('stand', 1478, 0.4, -566, S + 0.35);
    let n = 0;
    for (let i = 0; i < 4000 && n < 150; i++) {
      const a = R.range(0, 6.28),
        d = R.range(255, 430),
        x = 1800 + Math.cos(a) * d,
        z = -500 + Math.sin(a) * d,
        h = g(x, z);
      if (h < -5 || h > 1.2 || L.free(x, z) < 14) continue;
      put(pick(['basalt-1', 'basalt-2', 'basalt-2', 'lava-bomb']), x, h * 0.5 - 0.1, z, a * 5, R.range(0.8, 2));
      n++;
    }
  }
  function storm() {
    put('wreck-bow', -1567, 1.6, -545, 0.24, 1, { roll: 0.13, pitch: -0.04 });
    put('wreck-stern', -1562, 0.6, -402, Math.PI + 0.35, 1, { roll: -0.17, pitch: 0.05 });
    put('galleon', -1690, -0.8, -480, 0.35, 1, { roll: 0.2 });
    put('mast', -1668, 0, -620, 0.4);
    put('mast', -1700, 0, -330, 2.2);
    put('mast', -1545, 0, -470, 1.2);
    put('wreck-trawler', -1530, -0.5, -190, 2.4, 1, { roll: 0.3, pitch: 0.08 });
    put('wreck-trawler', -1470, -0.8, -640, 0.7, 1.3, { roll: -0.35, pitch: 0.12 });
    put('storm-light', -1452, -0.5, -330, 0.5, 1.15);
    let n = 0;
    for (let i = 0; i < 6000 && n < 40; i++) {
      const a = R.range(-1.75, 1.75),
        d = R.range(260, 470),
        x = -1800 + Math.cos(a) * d,
        z = -450 + Math.sin(a) * d;
      if (
        L.free(x, z, 25) < 26 ||
        out.some(o => Math.hypot(o.x - x, o.z - z) < 24) ||
        (Math.abs(z + 450) < 60 && x > -1420) ||
        Math.hypot(x + 1440, z + 450) < 30
      )
        continue;
      put('seastack-' + (n % 4), x, -1.4, z, a * 7, R.range(0.55, 1.15));
      n++;
    }
    for (const [x, z] of [
      [-1590, -700],
      [-1700, -240],
      [-1590, -150],
      [-1360, -480],
      [-1360, -420],
      [-1880, -700],
    ])
      if (L.free(x, z) > 8) put('bell-buoy', x, 0, z, x, 1, { float: true });
  }
  function frost() {
    for (const [i, x, z, s] of [
      [1, -120, -1610, 1],
      [3, 190, -1640, 1],
      [2, 60, -1520, 0.8],
      [0, 250, -1480, 1.1],
      [0, -300, -1750, 1.2],
      [3, 440, -1760, 1.1],
      [2, 470, -1640, 0.9],
      [1, 420, -1540, 0.8],
      [0, 160, -1560, 0.9],
      [0, -20, -1650, 1],
    ])
      if (L.free(x, z, 25) > 16 * s) put('berg-' + i, x, -1, z, x + z, s);
    put('ice-arch', 90, -0.5, -1655, 0.5, 1);
    put('station', -372, g(-372, -1716) + 1.4, -1716, E - 0.2);
    put('stand', 6, 0.4, -1388);
    for (let x = -330; x < 530; x += 17) {
      let z = -1880;
      while (g(x, z) < 4 && z > -1960) z -= 2;
      put('serac-' + (Math.floor(x / 17 + 400) % 3), x, 5 + R.range(-3, 3), z + 1, R.range(-0.25, 0.25), R.range(0.85, 1.15));
    } // the front breaks up into towers
  }
  function sea() {
    for (const s of [-1, 1]) put('trap', TRAP.x + (s * TRAP.len) / 2, 0, TRAP.z, TRAP.yaw);
    put('spire', 0, g(0, 0) - 2, 0);
    put('stand', -302, 0.9, 420, W);
    put('stand', -358, 0.9, 420, E);
    for (const [x, z, r] of ISLETS)
      for (let i = 0; i < 7; i++) {
        const a = R.range(0, 6.28),
          d = r * R.range(0.9, 1.7),
          px = x + Math.cos(a) * d,
          pz = z + Math.sin(a) * d,
          h = g(px, pz);
        if (h > 1.5 || h < -4 || L.free(px, pz) < 12) continue;
        put(pick(['rock-1', 'rock-3']), px, h * 0.5 - 0.1, pz, a * 5, R.range(0.9, 2));
      }
  }
}
