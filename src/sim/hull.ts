// The hull as geometry. Physics panels and the Blender model are both generated from these lines.
export interface Panel {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  a: number;
  e: number;
  kind: 0 | 1 | 2;
} // 0 bottom, 1 side/transom, 2 deck
/** Hull lines are drawn about midships; the hull's own centre of mass sits this far aft of it (engine and pump). */
export const CG_AFT = 0.2;
export const LB = -1.62,
  LS = 1.52; // bow and stern z, about midships
export const keelY = (z: number) => {
  const t = Math.max(0, (-0.45 - z) / 1.17);
  return -0.42 + 0.62 * t * t;
};
export const beam = (z: number) => {
  const t = Math.max(0, (-0.2 - z) / 1.42);
  return 0.6 * Math.sqrt(Math.max(0.012, 1 - t * t * t)) * (z > 0.9 ? 1 - 0.06 * (z - 0.9) : 1);
};
export const chineY = (z: number) => keelY(z) + 0.2 * Math.min(1, beam(z) / 0.5) + 0.02;
export const gunwaleY = (z: number) => 0.24 + 0.07 * Math.max(0, -z - 0.4);
export function hullPanels(): Panel[] {
  const out: Panel[] = [],
    NZ = 9;
  type P = [number, number, number];
  const quad = (a: P, b: P, c: P, d: P, kind: 0 | 1 | 2) => {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    if (l < 1e-5) return;
    n = n.map(q => q / l);
    const ys = [a[1], b[1], c[1], d[1]];
    out.push({
      x: (a[0] + b[0] + c[0] + d[0]) / 4,
      y: (ys[0] + ys[1] + ys[2] + ys[3]) / 4,
      z: (a[2] + b[2] + c[2] + d[2]) / 4,
      nx: n[0],
      ny: n[1],
      nz: n[2],
      a: l / 2,
      e: Math.max(0.035, (Math.max(...ys) - Math.min(...ys)) / 2),
      kind,
    });
  };
  for (let i = 0; i < NZ; i++) {
    const z0 = LB + ((LS - LB) * i) / NZ,
      z1 = LB + ((LS - LB) * (i + 1)) / NZ;
    for (const s of [-1, 1]) {
      const K0: P = [0, keelY(z0), z0],
        K1: P = [0, keelY(z1), z1],
        C0: P = [s * beam(z0) * 0.94, chineY(z0), z0],
        C1: P = [s * beam(z1) * 0.94, chineY(z1), z1],
        G0: P = [s * beam(z0), gunwaleY(z0), z0],
        G1: P = [s * beam(z1), gunwaleY(z1), z1],
        D0: P = [0, gunwaleY(z0) + 0.1, z0],
        D1: P = [0, gunwaleY(z1) + 0.1, z1];
      const M0: P = [C0[0] / 2, (K0[1] + C0[1]) / 2, z0],
        M1: P = [C1[0] / 2, (K1[1] + C1[1]) / 2, z1];
      if (s > 0) {
        quad(K0, M0, M1, K1, 0);
        quad(M0, C0, C1, M1, 0);
        quad(C0, G0, G1, C1, 1);
        quad(G0, D0, D1, G1, 2);
      } else {
        quad(K0, K1, M1, M0, 0);
        quad(M0, M1, C1, C0, 0);
        quad(C0, C1, G1, G0, 1);
        quad(G0, G1, D1, D0, 2);
      }
    }
  }
  for (const s of [-1, 1]) {
    const b = beam(LS);
    const a: P = [0, keelY(LS), LS],
      c: P = [s * b, chineY(LS), LS],
      g: P = [s * b, gunwaleY(LS), LS],
      d: P = [0, gunwaleY(LS), LS];
    if (s > 0) quad(a, c, g, d, 1);
    else quad(a, d, g, c, 1);
  }
  // make every normal point away from the hull's interior
  for (const p of out) {
    if (p.nx * p.x + p.ny * (p.y - 0) + p.nz * p.z * 0.25 < 0 && p.kind !== 2) {
      p.nx *= -1;
      p.ny *= -1;
      p.nz *= -1;
    }
    if (p.kind === 2 && p.ny < 0) {
      p.nx *= -1;
      p.ny *= -1;
      p.nz *= -1;
    }
  }
  for (const p of out) p.z -= CG_AFT;
  return out;
}
export interface SkiSpec {
  id: string;
  name: string;
  tag: string;
  hull: number;
  thrust: number;
  boostThrust: number;
  vJet: number;
  steer: number;
  grip: number;
  assist: number;
  inertia: [number, number, number];
  friction: number;
  stats: [number, number, number, number];
}
export const SKIS: SkiSpec[] = [
  {
    id: 'marlin',
    name: 'Marlin 1100',
    tag: 'All-rounder. Honest, planted, forgiving.',
    hull: 300,
    thrust: 8370,
    boostThrust: 16250,
    vJet: 43.5,
    steer: 0.44,
    grip: 1,
    assist: 1,
    inertia: [265, 285, 62],
    friction: 1,
    stats: [0.7, 0.7, 0.7, 0.75],
  },
  {
    id: 'wasp',
    name: 'Wasp 800',
    tag: 'Light and nervous. Flips like a coin.',
    hull: 215,
    thrust: 7100,
    boostThrust: 14300,
    vJet: 42,
    steer: 0.5,
    grip: 0.88,
    assist: 1.0,
    inertia: [160, 175, 40],
    friction: 1,
    stats: [0.6, 0.9, 1, 0.45],
  },
  {
    id: 'orca',
    name: 'Orca 1800',
    tag: 'Heavy and fast. Goes through things.',
    hull: 385,
    thrust: 9220,
    boostThrust: 17150,
    vJet: 45,
    steer: 0.54,
    grip: 1.14,
    assist: 1.05,
    inertia: [385, 410, 92],
    friction: 1,
    stats: [1, 0.55, 0.5, 1],
  },
];
