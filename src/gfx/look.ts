// The look of each region in one table: water optics, ground materials, light. "sky" doubles as the open sea.
import { region, type RegionId } from '../sim/worlddef.ts';
import { MAT } from './materials.ts';
export interface Look {
  x: number;
  z: number;
  r: number;
  absorb: [number, number, number];
  scatter: [number, number, number];
  layers: [number, number, number, number];
  /** Height where beach turns to ground. */ line: number;
  tint: [number, number, number];
  reef: number;
  shafts: number;
  accent: string;
  /** Film grade: warmth of the lights, saturation, contrast. */
  grade: { warm: number; sat: number; punch: number };
}
const L = (id: RegionId, r: number, o: Omit<Look, 'x' | 'z' | 'r'>): Look => ({ x: region(id).x, z: region(id).z, r, ...o });
export const LOOK: Record<RegionId, Look> = {
  cove: L('cove', 520, {
    absorb: [0.3, 0.046, 0.03],
    scatter: [0.005, 0.082, 0.118],
    layers: [MAT.sand, MAT.grass, MAT.cliff, MAT.seabed],
    line: 2.6,
    tint: [1.08, 1.0, 0.9],
    reef: 1,
    shafts: 0.35,
    accent: '#ff8a3d',
    grade: { warm: 0.9, sat: 1.02, punch: 0.3 },
  }),
  mangrove: L('mangrove', 520, {
    absorb: [0.34, 0.13, 0.3],
    scatter: [0.01, 0.04, 0.012],
    layers: [MAT.mud, MAT.moss, MAT.cliff, MAT.mud],
    line: 0.5,
    tint: [0.86, 0.95, 0.74],
    reef: 0.3,
    shafts: 1,
    accent: '#7ddc5a',
    grade: { warm: 0.35, sat: 0.92, punch: 0.34 },
  }),
  neon: L('neon', 540, {
    absorb: [0.32, 0.12, 0.085],
    scatter: [0.004, 0.026, 0.04],
    layers: [MAT.concrete, MAT.asphalt, MAT.rock, MAT.seabed],
    line: 2.8,
    tint: [0.82, 0.86, 0.95],
    reef: 0,
    shafts: 0.4,
    accent: '#ff3fa4',
    grade: { warm: -0.15, sat: 1.08, punch: 0.36 },
  }),
  cinder: L('cinder', 560, {
    absorb: [0.4, 0.11, 0.075],
    scatter: [0.004, 0.03, 0.038],
    layers: [MAT.blacksand, MAT.basalt, MAT.basalt, MAT.blacksand],
    line: 7,
    tint: [0.21, 0.195, 0.2],
    reef: 0.2,
    shafts: 0.5,
    accent: '#ff5a1f',
    grade: { warm: 0.8, sat: 0.96, punch: 0.42 },
  }),
  storm: L('storm', 600, {
    absorb: [0.36, 0.12, 0.1],
    scatter: [0.01, 0.036, 0.042],
    layers: [MAT.gravel, MAT.rock, MAT.rock, MAT.seabed],
    line: 3,
    tint: [0.72, 0.76, 0.8],
    reef: 0.2,
    shafts: 0.2,
    accent: '#9fb8c9',
    grade: { warm: -0.5, sat: 0.78, punch: 0.38 },
  }),
  frost: L('frost', 640, {
    absorb: [0.34, 0.06, 0.026],
    scatter: [0.008, 0.075, 0.11],
    layers: [MAT.snow, MAT.snow, MAT.ice, MAT.gravel],
    line: 0.6,
    tint: [0.93, 0.98, 1.05],
    reef: 0,
    shafts: 0.35,
    accent: '#8fe9ff',
    grade: { warm: -0.55, sat: 0.92, punch: 0.24 },
  }),
  sky: L('sky', 300, {
    absorb: [0.36, 0.07, 0.03],
    scatter: [0.002, 0.03, 0.062],
    layers: [MAT.sand, MAT.grass, MAT.cliff, MAT.seabed],
    line: 2.5,
    tint: [1, 1, 0.95],
    reef: 0.7,
    shafts: 0.3,
    accent: '#ffd23f',
    grade: { warm: 0.6, sat: 1.0, punch: 0.28 },
  }),
};
