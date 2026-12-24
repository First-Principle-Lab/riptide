// The whole map as data: regions, courses, tracks, gates and skill tests. Metres; x east, z south, y up.
import type { TrackDef } from './track.ts';
import type { V3 } from '../core/math.ts';
export const MAP = 5120,
  HALF = MAP / 2;
export type RegionId = 'cove' | 'mangrove' | 'neon' | 'cinder' | 'storm' | 'frost' | 'sky';
export const REGION_IDS: RegionId[] = ['cove', 'mangrove', 'neon', 'cinder', 'storm', 'frost', 'sky'];
export interface Region {
  id: RegionId;
  name: string;
  x: number;
  z: number;
  r: number;
  score: number;
  test: string;
  blurb: string;
  gateYaw: number;
  barrier: string;
  spawn: [number, number, number];
}
export const REGIONS: Region[] = [
  {
    id: 'cove',
    name: 'Home Cove',
    x: 0,
    z: 1500,
    r: 420,
    score: 0,
    test: '',
    blurb: 'Warm water, bright boats, and room to fall off.',
    gateYaw: 0,
    barrier: 'none',
    spawn: [-40, 1600, 0],
  },
  {
    id: 'mangrove',
    name: 'Mangrove Maze',
    x: -1450,
    z: 1250,
    r: 440,
    score: 5000,
    test: 'Slalom: 12 gates, no touches',
    blurb: 'Still green water. The channels punish wide lines.',
    gateYaw: Math.PI / 2,
    barrier: 'seagate',
    spawn: [-1095, 1250, -Math.PI / 2],
  },
  {
    id: 'neon',
    name: 'Neon Harbour',
    x: 1450,
    z: 1150,
    r: 470,
    score: 15000,
    test: 'Speed trap: 130 km/h',
    blurb: 'A working port that wakes at night. Bring speed.',
    gateYaw: -Math.PI / 2,
    barrier: 'lockgate',
    spawn: [1062, 1150, Math.PI / 2],
  },
  {
    id: 'cinder',
    name: 'Cinder Island',
    x: 1800,
    z: -500,
    r: 470,
    score: 35000,
    test: 'Clean backflip with 2.0 s of air',
    blurb: 'Black sand, boiling sea, and a road inside the volcano.',
    gateYaw: -Math.PI / 2,
    barrier: 'lavadam',
    spawn: [1425, -500, Math.PI / 2],
  },
  {
    id: 'storm',
    name: 'Storm Shelf',
    x: -1800,
    z: -450,
    r: 500,
    score: 60000,
    test: 'Three different tricks in one combo',
    blurb: 'The swell stands up here. So should you.',
    gateYaw: Math.PI / 2,
    barrier: 'stormwall',
    spawn: [-1440, -450, -Math.PI / 2],
  },
  {
    id: 'frost',
    name: 'Frostbreak',
    x: 100,
    z: -1800,
    r: 500,
    score: 90000,
    test: 'Surf one breaking wave for 8 s',
    blurb: 'Ice that tips, and glaciers that throw waves.',
    gateYaw: Math.PI,
    barrier: 'icewall',
    spawn: [100, -1440, 0],
  },
  {
    id: 'sky',
    name: 'Sky Circuit',
    x: 0,
    z: 0,
    r: 430,
    score: 0,
    test: 'A gold medal in all six other regions',
    blurb: 'Everything you know, a hundred metres up.',
    gateYaw: Math.PI,
    barrier: 'liftramp',
    spawn: [0, 330, 0],
  },
];
export const region = (id: RegionId) => REGIONS[REGION_IDS.indexOf(id)];

const N = 0,
  E = Math.PI / 2,
  S = Math.PI,
  W = -Math.PI / 2;
export const TRACKS: TrackDef[] = [
  {
    id: 'flume',
    region: 'cove',
    name: 'The Training Flume',
    start: [150, -1.7, 1655],
    yaw: N,
    width: 9,
    segs: [
      { k: 's', len: 26, p: 9 },
      { k: 's', len: 22, p: 9, boost: 22 },
      { k: 's', len: 34, p: 0 },
      { k: 's', len: 12, b: -46 },
      { k: 's', len: 74, h: -90, boost: 24 },
      { k: 's', len: 16, b: 0, p: -5 },
      { k: 's', len: 18, p: 0, boost: 25 },
      { k: 's', len: 13, p: 23 },
    ],
  },
  {
    id: 'canopy',
    region: 'mangrove',
    name: 'Canopy Corkscrew',
    start: [-1450, -1.7, 1452],
    yaw: N,
    width: 8.5,
    segs: [
      { k: 's', len: 26, p: 10 },
      { k: 's', len: 36, p: 12, boost: 26 },
      { k: 's', len: 38, p: 0 },
      { k: 's', len: 14, w: 7.5, boost: 28 },
      { k: 'helix', r: 7.5, beta: 52, turns: 1 },
      { k: 's', len: 20, w: 8.5 },
      { k: 's', len: 12, b: 48 },
      { k: 's', len: 84, h: 96, boost: 27 },
      { k: 's', len: 44, b: -48 },
      { k: 's', len: 84, h: -96 },
      { k: 's', len: 14, b: 0, boost: 27 },
      { k: 's', len: 26, p: -9 },
      { k: 's', len: 24, p: 0 },
      { k: 's', len: 12, p: 20 },
    ],
  },
  {
    id: 'skyway',
    region: 'neon',
    name: 'Twin Loop Skyway',
    start: [1180, -1.7, 1290],
    yaw: E,
    width: 9,
    segs: [
      { k: 's', len: 26, p: 10 },
      { k: 's', len: 42, p: 11, boost: 27 },
      { k: 's', len: 38, p: 0, boost: 28 },
      { k: 's', len: 14, boost: 31 },
      { k: 'helix', r: 8, beta: 11, turns: 1 },
      { k: 's', len: 26, boost: 30 },
      { k: 'helix', r: 8, beta: 11, turns: 1 },
      { k: 's', len: 24 },
      { k: 's', len: 12, b: -48 },
      { k: 's', len: 82, h: -90, boost: 28 },
      { k: 's', len: 14, b: 0 },
      { k: 's', len: 46, p: 0 },
      { k: 's', len: 14, b: -48 },
      { k: 's', len: 82, h: -90, boost: 28 },
      { k: 's', len: 14, b: 0 },
      { k: 's', len: 34, p: -7 },
      { k: 's', len: 30, p: 0, boost: 33 },
      { k: 's', len: 15, p: 25 },
    ],
  },
  {
    id: 'caldera',
    region: 'cinder',
    name: 'Caldera Helix',
    start: [1744, -1.7, -546],
    yaw: E,
    width: 9.5,
    segs: [
      { k: 's', len: 26, p: 8 },
      { k: 's', len: 16, p: 4.6, boost: 26 },
      { k: 's', len: 14, b: 44 },
      { k: 's', len: 300, h: 360, boost: 28 },
      { k: 's', len: 300, h: 360, boost: 28 },
      { k: 's', len: 290, h: 348, boost: 28, p: 4.5 },
      { k: 's', len: 34, b: 0, p: 4, boost: 31 },
      { k: 's', len: 26 },
      { k: 's', len: 26, p: 24, boost: 40 },
      { k: 'gap', dist: 80, drop: 2, p: -28, w: 28 },
      { k: 's', len: 52, p: -34, w: 23 },
      { k: 's', len: 56, p: -34, w: 21 },
      { k: 's', len: 74, p: 0, w: 12 },
      { k: 's', len: 24, p: -3 },
    ],
  },
  {
    id: 'wreckpipe',
    region: 'storm',
    name: "Wreckers' Half-Pipe",
    start: [-1610, -1.8, -690],
    yaw: S,
    width: 9,
    segs: [
      { k: 's', len: 26, p: 8 },
      { k: 's', len: 22, p: 6, boost: 24 },
      { k: 's', len: 30, p: -2, w: 13, prof: 'half' },
      { k: 's', len: 52, p: 0 },
      { k: 's', len: 74, h: 28 },
      { k: 's', len: 74, h: -56, boost: 26 },
      { k: 's', len: 60, h: 28 },
      { k: 's', len: 40, p: -2 },
      { k: 's', len: 24, p: 1, w: 9, prof: 'flat' },
      { k: 's', len: 18, p: 3, boost: 28 },
      { k: 's', len: 13, p: 24 },
    ],
  },
  {
    id: 'luge',
    region: 'frost',
    name: 'The Calving Luge',
    start: [330, -1.8, -1540],
    yaw: N,
    width: 9,
    segs: [
      { k: 's', len: 26, p: 10 },
      { k: 's', len: 60, p: 16, boost: 27 },
      { k: 's', len: 60, p: 16, boost: 27 },
      { k: 's', len: 50, p: 15, boost: 27 },
      { k: 's', len: 44, p: 0 },
      { k: 's', len: 18, b: -40, w: 10, prof: 'half' },
      { k: 's', len: 100, h: -120, p: -7 },
      { k: 's', len: 60, p: -8, b: 0 },
      { k: 's', len: 76, h: 70, b: 24, p: -8 },
      { k: 's', len: 90, h: -110, b: -28, p: -7 },
      { k: 's', len: 64, h: 40, b: 0, p: -7 },
      { k: 's', len: 50, h: 30, p: -4 },
      { k: 's', len: 24, p: -2, w: 9, prof: 'flat' },
      { k: 's', len: 26, p: 0, boost: 30 },
      { k: 's', len: 14, p: 24 },
    ],
  },
  {
    id: 'skycircuit',
    region: 'sky',
    name: 'The Sky Circuit',
    start: [-330, -1.7, 330],
    yaw: N,
    width: 10,
    lapAt: 9,
    segs: [
      { k: 's', len: 26, p: 9 },
      { k: 's', len: 40, p: 9, boost: 27 },
      { k: 's', len: 20, b: -46, boost: 28 },
      { k: 's', len: 330, h: -360, boost: 28 },
      { k: 's', len: 330, h: -360, boost: 28 },
      { k: 's', len: 20, b: 0, p: 8, boost: 28 },
      { k: 's', len: 50, p: 0 },
      { k: 's', len: 20 },
      { k: 's', len: 20 },
      // --- the lap: north, then clockwise round a 660 m square, back to this point ---
      { k: 's', len: 40, boost: 32 },
      { k: 'helix', r: 9, beta: 11, turns: 1 },
      { k: 's', len: 30, boost: 32 },
      { k: 'helix', r: 9, beta: -11, turns: 1 },
      { k: 's', len: 120, boost: 29 },
      { k: 's', len: 14, b: 48 },
      { k: 's', len: 150, h: 90, boost: 30 },
      { k: 's', len: 14, b: 0 },
      { k: 's', len: 96 },
      { k: 's', len: 16, b: 34 },
      { k: 's', len: 54, h: 36 },
      { k: 's', len: 16, b: 0, boost: 30 },
      { k: 'helix', r: 8, beta: 54, turns: 2 },
      { k: 's', len: 16, b: -34, boost: 29 },
      { k: 's', len: 54, h: -36 },
      { k: 's', len: 16, b: 0 },
      { k: 's', len: 46, boost: 31 },
      { k: 's', len: 44, h: 25, b: 76, boost: 33 },
      { k: 's', len: 50, h: 40, boost: 34 },
      { k: 's', len: 44, h: 25, b: 0 },
      { k: 's', len: 108, p: -5 },
      { k: 's', len: 80, p: 0, boost: 33 },
      { k: 's', len: 24, p: 22, boost: 35 },
      { k: 'gap', dist: 74, drop: 5, p: -20, w: 21 },
      { k: 's', len: 36, w: 17, p: -16 },
      { k: 's', len: 54, p: 2, w: 10 },
      { k: 's', len: 30, boost: 29 },
      { k: 's', len: 14, b: 48 },
      { k: 's', len: 150, h: 90, boost: 29 },
      { k: 's', len: 14, b: 0 },
      { k: 's', len: 193, p: 3.35, boost: 30 },
      { k: 'helix', r: 9, beta: 11, turns: 1, boost: 32 },
      { k: 's', len: 40, boost: 32 },
      { k: 'helix', r: 9, beta: -11, turns: 1 },
      { k: 's', len: 120, p: 2, boost: 29 },
      { k: 's', len: 60, p: 0 },
      { k: 's', len: 14, b: 48 },
      { k: 's', len: 150, h: 90, boost: 29 },
      { k: 's', len: 14, b: 0 },
      { k: 's', len: 80 },
      { k: 's', len: 158, w: 10, boost: 30 },
    ],
  },
];

export const TERRAIN_N = 2048,
  TERRAIN_CELL = MAP / TERRAIN_N,
  TERRAIN_MIN = -64,
  TERRAIN_RANGE = 320;
export const AUX_N = 640,
  AUX_CELL = MAP / AUX_N;
/** Swell period is fixed: its refraction is solved once for this frequency and stored as a phase field. */
export const SWELL_W = (2 * Math.PI) / 9;
export const SWELL_DIR: [number, number] = [0.98, 0.199];
/** City quays in Neon Harbour: centre x, z, half extents, deck height. */
export const QUAYS: [number, number, number, number, number][] = [
  [1300, 1350, 110, 32, 3.4],
  [1290, 1190, 66, 46, 3.4],
  [1482, 1235, 46, 108, 3.4],
  [1330, 1018, 118, 38, 3.4],
  [1628, 1215, 58, 120, 3.4],
  [1625, 975, 92, 58, 3.4],
  [1590, 1440, 120, 42, 3.4],
  [1780, 1110, 44, 150, 3.4],
  [1430, 865, 150, 40, 3.4],
  [1230, 1470, 60, 34, 3.4],
];
/** The slipway in the cove: centre, and the height of its ramp at z. The seabed is cut to fit it. */
export const SLIP = { x: -40, z: 1743, ramp: (z: number) => (z > 1754 ? 1.0 : 1.0 - (1754 - z) * 0.15) };
export const ISLETS: [number, number, number, number][] = [
  [-640, 560, 70, 7],
  [720, 560, 60, 9],
  [820, -960, 80, 14],
  [-820, -1240, 65, 10],
  [-420, -760, 45, 5],
  [560, -420, 40, 4],
  [-900, 100, 50, 6],
  [1100, 300, 55, 8],
  [640, 1900, 60, 12],
  [-760, 1980, 70, 14],
];

/** Courses: sea waypoints and track sections, joined into one smooth path. `track` runs the whole track unless told otherwise. */
export type Leg = { sea: [number, number][] } | { track: string };
export interface Course {
  region: RegionId;
  closed: boolean;
  laps: number;
  legs: Leg[];
  start: number;
  par: [number, number, number];
  stunt: [number, number, number];
}
const rel = (cx: number, cz: number, p: [number, number][]): [number, number][] => p.map(q => [q[0] + cx, q[1] + cz]);
export const COURSES: Record<RegionId, Course> = {
  cove: {
    region: 'cove',
    closed: true,
    laps: 2,
    start: 0,
    par: [160, 138, 124],
    stunt: [2500, 6000, 12000],
    legs: [
      { track: 'flume' },
      {
        sea: [
          [-85, 1512],
          [-145, 1500],
          [-178, 1455],
          [-130, 1375],
          [-30, 1335],
          [70, 1350],
          [140, 1415],
          [160, 1500],
          [105, 1585],
          [48, 1650],
          [60, 1712],
          [118, 1738],
          [150, 1705],
        ],
      },
    ],
  },
  mangrove: {
    region: 'mangrove',
    closed: true,
    laps: 2,
    start: 0,
    par: [165, 142, 127],
    stunt: [3500, 8000, 16000],
    legs: [
      { track: 'canopy' },
      {
        sea: rel(-1450, 1250, [
          [92, -285],
          [40, -306],
          [-30, -290],
          [-105, -240],
          [-190, -172],
          [-240, -70],
          [-243, 30],
          [-205, 150],
          [-130, 222],
          [-60, 278],
          [-10, 292],
          [0, 252],
        ]),
      },
    ],
  },
  neon: {
    region: 'neon',
    closed: true,
    laps: 2,
    start: 0,
    par: [220, 190, 171],
    stunt: [5000, 12000, 24000],
    legs: [
      { track: 'skyway' },
      {
        sea: [
          [1137, 1078],
          [1112, 1035],
          [1125, 985],
          [1180, 942],
          [1300, 942],
          [1430, 942],
          [1485, 975],
          [1492, 1050],
          [1535, 1095],
          [1549, 1180],
          [1549, 1300],
          [1520, 1368],
          [1455, 1400],
          [1360, 1410],
          [1240, 1409],
          [1150, 1390],
          [1100, 1335],
          [1120, 1295],
        ],
      },
    ],
  },
  cinder: {
    region: 'cinder',
    closed: true,
    laps: 1,
    start: 0,
    par: [145, 125, 112],
    stunt: [6000, 15000, 30000],
    legs: [
      { track: 'caldera' },
      {
        sea: [
          [2240, -578],
          [2262, -500],
          [2228, -376],
          [2130, -255],
          [2010, -170],
          [1860, -122],
          [1700, -138],
          [1560, -215],
          [1470, -340],
          [1450, -440],
          [1490, -500],
          [1580, -520],
          [1680, -546],
        ],
      },
    ],
  },
  storm: {
    region: 'storm',
    closed: true,
    laps: 2,
    start: 0,
    par: [240, 205, 185],
    stunt: [8000, 18000, 36000],
    legs: [
      { track: 'wreckpipe' },
      {
        sea: [
          [-1634, -128],
          [-1700, -98],
          [-1800, -122],
          [-1905, -210],
          [-1990, -330],
          [-2000, -480],
          [-1950, -620],
          [-1850, -720],
          [-1740, -790],
          [-1650, -800],
          [-1612, -755],
        ],
      },
    ],
  },
  frost: {
    region: 'frost',
    closed: true,
    laps: 1,
    start: 0,
    par: [92, 79, 71],
    stunt: [8000, 20000, 40000],
    legs: [
      { track: 'luge' },
      {
        sea: [
          [-222, -1708],
          [-262, -1645],
          [-250, -1560],
          [-200, -1488],
          [-120, -1446],
          [20, -1420],
          [180, -1405],
          [285, -1410],
          [330, -1465],
        ],
      },
    ],
  },
  sky: {
    region: 'sky',
    closed: false,
    laps: 1,
    start: 0,
    par: [165, 143, 130],
    stunt: [12000, 28000, 55000],
    legs: [
      {
        sea: [
          [-330, 430],
          [-330, 380],
        ],
      },
      { track: 'skycircuit' },
    ],
  },
};
/** Slalom for Mangrove Maze: 12 pairs of buoys, weaving north from the cove mouth. */
export const SLALOM = Array.from({ length: 12 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (i === 0 ? 0 : 6), z: 1180 - i * 50, w: 6 }));
/** Speed trap for Neon Harbour: a 60 m measured strip off the harbour front, run east or west. */
export const TRAP = { x: 0, z: 1674, yaw: -Math.PI / 2, len: 60, w: 11 };
/** A floating kicker in the harbour mouth for the backflip test, reachable without the skyway. */
export const KICKERS: { id: string; region: RegionId; x: number; z: number; yaw: number }[] = [
  { id: 'cove', region: 'cove', x: -120, z: 1470, yaw: -0.5 },
  { id: 'neon', region: 'neon', x: 1105, z: 1245, yaw: 0 },
  { id: 'sea1', region: 'cove', x: -330, z: 1010, yaw: -1.2 },
  { id: 'sea2', region: 'cove', x: 420, z: 960, yaw: 0.9 },
  { id: 'storm', region: 'storm', x: -1500, z: -250, yaw: -2.2 },
  { id: 'cinder', region: 'cinder', x: 1530, z: -330, yaw: 2.5 },
  { id: 'frost', region: 'frost', x: -60, z: -1560, yaw: 0.4 },
  { id: 'mangrove', region: 'mangrove', x: -1572, z: 1222, yaw: 1.35 },
  { id: 'cove2', region: 'cove', x: -120, z: 1310, yaw: 1.1 }, // where the first one lands you; it lands you at the slalom
];
for (const k of KICKERS) {
  const c = Math.sin(k.yaw),
    s = -Math.cos(k.yaw);
  TRACKS.push({
    id: 'kick-' + k.id,
    region: k.region,
    name: 'Kicker',
    start: [k.x - c * 12, -0.9, k.z - s * 12],
    yaw: k.yaw,
    width: 8,
    segs: [
      { k: 's', len: 7, p: 6 },
      { k: 's', len: 12, p: 14, boost: 27 },
      { k: 's', len: 8, p: 27 },
    ],
  });
}
/** Shipping: closed routes, speed, hull. Wakes come from the hull moving through the water grid. */
export interface BoatDef {
  kind: 'ferry' | 'trawler' | 'dinghy' | 'freighter';
  v: number;
  path: [number, number][];
  phase: number;
}
export const BOATS: BoatDef[] = [
  {
    kind: 'ferry',
    v: 9,
    phase: 0,
    path: [
      [-60, 1190],
      [-300, 900],
      [-500, 300],
      [-300, -250],
      [250, -300],
      [620, 150],
      [900, 760],
      [600, 1000],
      [180, 1130],
    ],
  },
  {
    kind: 'ferry',
    v: 10,
    phase: 0.5,
    path: [
      [900, 1050],
      [380, 760],
      [330, 300],
      [560, -150],
      [980, -330],
      [1250, -250],
      [1190, 250],
      [1010, 700],
    ],
  },
  {
    kind: 'freighter',
    v: 6,
    phase: 0.2,
    path: [
      [-1100, 700],
      [-1250, 100],
      [-1150, -900],
      [-700, -1500],
      [700, -1400],
      [1250, -950],
      [1150, -100],
      [900, 450],
      [0, 560],
    ],
  },
  {
    kind: 'trawler',
    v: 5,
    phase: 0.1,
    path: [
      [240, 1160],
      [420, 1010],
      [300, 830],
      [90, 900],
    ],
  },
  {
    kind: 'trawler',
    v: 5.5,
    phase: 0.6,
    path: [
      [-820, 1450],
      [-900, 1050],
      [-650, 800],
      [-420, 1050],
      [-560, 1380],
    ],
  },
  {
    kind: 'dinghy',
    v: 3.2,
    phase: 0.3,
    path: [
      [-175, 1636],
      [-204, 1582],
      [-198, 1530],
      [-168, 1574],
    ],
  },
  {
    kind: 'dinghy',
    v: 3.5,
    phase: 0.8,
    path: [
      [1100, 1210],
      [1160, 1130],
      [1130, 1010],
      [1060, 1080],
    ],
  },
  {
    kind: 'trawler',
    v: 5,
    phase: 0.4,
    path: [
      [-300, -1200],
      [-50, -1050],
      [350, -1150],
      [100, -1280],
    ],
  },
];
