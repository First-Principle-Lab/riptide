// What stands where. Solid things come from sim/placement.ts; this adds everything soft: plants, reefs, crowds, lamps, and what
// drifts, flies or opens. Meshes arrive in packs, and whatever waits for a mesh is placed when it lands.
import type { Packs } from '../gfx/assets.ts';
import type { Store, MeshDef } from '../gfx/store.ts';
import type { World } from '../sim/world.ts';
import type { Renderer } from '../gfx/renderer.ts';
import type { Placed } from '../sim/placement.ts';
import { Rng, clamp, qaxis, qlook, qmul, qrot, qyaw, sat, smooth, vnoise, type NumArr, type Q4, type V3 } from '../core/math.ts';
import { ISLETS, QUAYS, SLIP } from '../sim/worlddef.ts';
import { VENTS } from './effects.ts';
/** The slipway where riders are chosen. */
export const STAGE = { x: SLIP.x, y: 1.01, z: 1757.6, yaw: Math.PI, ski: [-2.0, 0, 1.5] as V3, turn: 0.95 };
interface Bit {
  m: string;
  p: V3;
  q: Q4;
  s: number;
  tint: number;
  x: number;
  wind: number;
}
const SHIRTS = [0xff2f7aff, 0xff31c5ff, 0xffb4a512, 0xffdcf1fd, 0xff7054ff, 0xff4a8f3a, 0xffd9d2c4, 0xff8a4a2a, 0xff3a3ae0];
/** What people really wear to a quay: mostly whites, greys and washed-out colour. */
const CLOTHES = [
  0xffe0e6e8, 0xffa39e9a, 0xff4d3626, 0xff3c3734, 0xff3e48a8, 0xffc8b08f, 0xff4a6c6b, 0xff459ac7, 0xff3a70d9, 0xff80742f, 0xff989ad7,
  0xff94b8cd, 0xffe8eef0, 0xff8f6f4f, 0xff343b7d, 0xffd0d9dc,
];
const V = 1.9;
type Light = [number, number, number, number, number, number, number]; // position, colour, reach
const WARM: V3 = [1, 0.66, 0.34],
  CY: V3 = [0.15, 0.85, 1],
  MG: V3 = [1, 0.2, 0.55],
  AM: V3 = [1, 0.62, 0.15],
  LM: V3 = [0.65, 1, 0.2],
  VI: V3 = [0.5, 0.32, 1],
  WH: V3 = [1, 0.92, 0.78],
  LV: V3 = [1, 0.28, 0.05];
/** Lamps carried by a mesh: offset in its own axes, colour, strength, reach. */
const LAMPS: Record<string, [V3, V3, number, number][]> = {
  streetlamp: [[[0, 5.6, -2], WH, 1.5, 19]],
  lamp: [[[0, 3.4, 0.6], WARM, 1.3, 14]],
  'cottage-0': [[[0, 1.8, 6.5], WARM, 0.7, 11]],
  'cottage-1': [[[0, 1.8, 6.5], WARM, 0.7, 11]],
  'cottage-2': [[[0, 1.8, 6], WARM, 0.7, 11]],
  'cottage-3': [[[0, 1.8, 6.5], WARM, 0.7, 11]],
  boathouse: [[[0, 3, 8], WARM, 0.9, 14]],
  'stilt-0': [[[0, 4, 6], WARM, 1.1, 14]],
  'stilt-1': [[[0, 4, 6], WARM, 1.1, 14]],
  'rope-bridge': [
    [[-12, 5.8, 1], WARM, 0.8, 12],
    [[12, 5.8, 1], WARM, 0.8, 12],
  ],
  'tower-0': [
    [[0, 4, 16], CY, 1.5, 30],
    [[0, 4, -16], CY, 1.5, 30],
    [[17, 4, 0], CY, 1.2, 26],
    [[-17, 4, 0], CY, 1.2, 26],
  ],
  'tower-1': [
    [[0, 4, 16], MG, 1.5, 30],
    [[0, 4, -16], MG, 1.5, 30],
    [[16, 4, 0], VI, 1.3, 28],
    [[-16, 4, 0], VI, 1.3, 28],
  ],
  'tower-2': [
    [[0, 4, 16], LM, 1.2, 28],
    [[0, 4, -16], CY, 1.4, 28],
    [[16, 4, 0], LM, 1.1, 26],
    [[-16, 4, 0], CY, 1.3, 26],
  ],
  'tower-3': [
    [[0, 4, 13], AM, 1.5, 32],
    [[0, 4, -13], AM, 1.5, 32],
  ],
  'tower-4': [
    [[0, 4, 14], VI, 1.6, 30],
    [[0, 4, -14], VI, 1.6, 30],
    [[16, 4, 0], VI, 1.2, 26],
  ],
  'tower-5': [
    [[0, 3, 11], WARM, 1.3, 22],
    [[0, 3, -11], WARM, 0.8, 18],
  ],
  'neon-sign-0': [[[0, 0, 4], MG, 2, 34]],
  'neon-sign-1': [[[0, 0, 4], AM, 1.8, 30]],
  'neon-sign-2': [[[0, 0, 4], CY, 1.9, 32]],
  'neon-sign-3': [[[0, 0, 4], MG, 1.8, 30]],
  'neon-sign-4': [[[0, 0, 4], LM, 1.6, 26]],
  'neon-sign-5': [[[0, 0, 4], VI, 1.9, 28]],
  'neon-fish': [[[0, 0, 4], MG, 1.8, 28]],
  billboard: [[[0, 7, 5], AM, 1.5, 26]],
  'ferry-terminal': [[[0, 3, 10], CY, 1.6, 28]],
  crane: [
    [[1, 22, 9], WH, 1.6, 30],
    [[1, 22, -9], WH, 1.6, 30],
    [[1, 6, 0], WH, 0.8, 22],
  ],
  warehouse: [[[0, 5, 12], WH, 1.1, 20]],
  gatehouse: [
    [[0, 9, 6], CY, 1.4, 24],
    [[0, 9, -6], CY, 1.4, 24],
  ],
  'wave-wall-0': [
    [[0, 0.8, 3], CY, 1.0, 17],
    [[0, 0.8, -3], CY, 1.0, 17],
  ],
  'wave-wall-1': [
    [[0, 0.8, 3], MG, 1.1, 17],
    [[0, 0.8, -3], MG, 1.1, 17],
  ],
  'harbour-mast': [
    [[0, 9, 4], AM, 1.7, 26],
    [[0, 9, -4], AM, 1.7, 26],
  ],
  'storm-light': [[[0, 34, 0], WH, 1.6, 34]],
  lighthouse: [[[0, 17, 0], WH, 1.4, 26]],
  station: [
    [[0, 4, 6], WARM, 1.4, 22],
    [[0, 4, -6], WARM, 1.4, 22],
  ],
  'lava-bomb': [[[0, 1, 0], LV, 0.8, 8]],
  observatory: [[[0, 5, 9], WARM, 1.2, 20]],
  stand: [[[0, 6, 0], WH, 1.0, 16]],
  trap: [[[0, 7, 0], AM, 1.2, 20]],
  spire: [[[0, 62, 0], CY, 2, 40]],
};
const NX = 144,
  NY = 14,
  NZ = 144,
  CELL = 5.5;
export class Scenery {
  packs: Packs;
  store: Store;
  W: World;
  R: Renderer;
  done = 0;
  private wait: Bit[] = [];
  private lights: Light[] = [];
  private lamp0: V3 = [0, 1e9, 0];
  private tex: GPUTexture;
  private vol = new Float32Array(NX * NY * NZ * 3);
  private px = new Uint8Array(NX * NY * NZ * 4);
  private jobs: Generator<void>[] = [];
  private batch: Bit[] = [];
  private floats: { b: Placed; id: number }[] = [];
  private slots: Record<string, number> = {};
  private rng = new Rng(77);
  vents: V3[] = [];
  constructor(p: Packs, s: Store, W: World, R: Renderer) {
    this.packs = p;
    this.store = s;
    this.W = W;
    this.R = R;
    for (const v of VENTS) v[1] = v[1] > 90 ? v[1] : W.map.ground(v[0], v[2]) + 1.3;
    this.tex = p.g.device.createTexture({
      size: [NX, NY, NZ],
      dimension: '3d',
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    R.setLights(this.tex, [0, -999, 0], [NX * CELL, NY * CELL, NZ * CELL]);
    for (const o of W.placed) {
      const q = qmul(qyaw(o.yaw), qmul(qaxis([1, 0, 0], o.pitch), qaxis([0, 0, 1], o.roll)));
      if (!o.float) this.wait.push({ m: o.m, p: [o.x, o.y, o.z], q, s: o.s, tint: o.tint, x: o.ex, wind: 1 });
      this.lit(o.m, [o.x, o.y, o.z], o.yaw, o.s);
    }
    for (const [i, v] of VENTS.entries())
      if (v[1] < 90) {
        this.add('vent', v[0], v[1] - 1.3, v[2], i, 1.1);
        this.lights.push([v[0], v[1] + 1, v[2], ...LV, 12]);
      }
    for (let i = 0; i < 3; i++) {
      this.add('lava-' + i, 0, 0, 0);
      this.add('lavafall-' + i, 0, 0, 0);
    }
    for (const [ax, az, bx, bz] of [
      [1862, -330, 1901, -227],
      [1925, -625, 1999, -703],
      [1685, -350, 1627, -267],
    ])
      for (let i = 0; i <= 8; i++) {
        const x = ax + ((bx - ax) * i) / 8,
          z = az + ((bz - az) * i) / 8;
        this.lights.push([x, Math.max(1, W.map.ground(x, z)) + 2, z, ...(LV.map(c => c * 1.8) as V3), 26]);
      }
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628;
      this.lights.push([1800 + Math.cos(a) * 60, 8 + (i % 3) * 14, -500 + Math.sin(a) * 60, ...(LV.map(c => c * 1.5) as V3), 34]);
    }
    this.people();
    this.lamplight();
    this.jobs.push(this.cove(), this.mangrove(), this.reefs(), this.cinder(), this.neon(), this.islets(), this.shelf());
  }
  first = ['skis', 'common', 'cove', 'flora', 'mangrove', 'track-flume', 'track-kickers'];
  rest = [
    'neon',
    'cinder',
    'storm',
    'frost',
    'skyrig',
    'track-canopy',
    'track-skyway',
    'track-caldera',
    'track-wreckpipe',
    'track-luge',
    'track-skycircuit',
  ];
  async load(names: string[], onStep?: (f: number) => void) {
    let n = 0;
    await Promise.all(
      names.map(async q => {
        try {
          await this.packs.load(q);
          this.land(q);
        } catch (e) {
          console.warn('pack', q, e);
        }
        onStep?.(++n / names.length);
      }),
    );
  }
  /** Finish the planting that can be done before the first frame. */
  settle() {
    while (this.jobs.length) this.grow(1e9);
    this.flush();
  }
  private add(m: string, x: number, y: number, z: number, yaw = 0, s = 1, tint = 0xffffffff, ex = 0, wind = 1, tilt = 0) {
    this.batch.push({ m, p: [x, y, z], q: tilt ? qmul(qyaw(yaw), qaxis([1, 0, 0], tilt)) : qyaw(yaw), s, tint, x: ex, wind });
  }
  private lit(m: string, p: V3, yaw: number, s: number) {
    const L = LAMPS[m];
    if (L)
      for (const [o, c, k, r] of L) {
        const w = qrot(qyaw(yaw), [o[0] * s, o[1] * s, o[2] * s]);
        this.lights.push([p[0] + w[0], p[1] + w[1], p[2] + w[2], c[0] * k, c[1] * k, c[2] * k, r]);
      }
  }
  private flush() {
    if (this.batch.length) {
      this.wait.push(...this.batch);
      this.batch = [];
    }
    const left: Bit[] = [];
    for (const b of this.wait) {
      const m = this.store.byName.get(b.m);
      if (m) this.store.addStatic(m, b.p, b.q, b.s, b.tint, b.x, b.wind);
      else left.push(b);
    }
    this.wait = left;
  }
  private land(q: string) {
    if (q.startsWith('track-'))
      for (const m of this.store.meshes)
        if (m.count === 0 && m.name.includes(':')) {
          if (m.name === 'skycircuit:0' || m.name === 'skycircuit:1') this.slots[m.name] = this.store.slot(m);
          else this.store.addStatic(m, [0, 0, 0], [0, 0, 0, 1]);
        }
    for (const b of this.W.placed)
      if (b.float && !this.floats.some(f => f.b === b)) {
        const m = this.store.byName.get(b.m);
        if (m) this.floats.push({ b, id: this.store.slot(m) });
      }
    this.flush();
  }
  private grow(ms: number) {
    const t = performance.now();
    while (this.jobs.length && performance.now() - t < ms)
      if (this.jobs[0].next().done) {
        this.jobs.shift();
        this.flush();
        return;
      }
  }
  private one(key: string, mesh: string) {
    let i = this.slots[key];
    if (i === undefined) {
      const m: MeshDef | undefined = this.store.byName.get(mesh);
      if (!m) return -1;
      i = this.slots[key] = this.store.slot(m);
    }
    return i;
  }

  // ---------------------------------------------------------------- planting
  private free(x: number, z: number, top: number) {
    return this.W.lanes.free(x, z, top);
  }
  private inside(x: number, z: number, r: number) {
    return this.W.placed.some(
      p => (p.m[0] === 'c' || p.m === 'boathouse' || p.m === 'hut' || p.m === 'slipway') && Math.abs(p.x - x) < r && Math.abs(p.z - z) < r,
    );
  }
  private *cove() {
    const M = this.W.map,
      R = new Rng(11);
    let n = 0;
    this.add('dolly', STAGE.x - STAGE.ski[0], STAGE.y - 0.01, STAGE.z - STAGE.ski[2], STAGE.yaw + STAGE.turn, 1);
    const near = this.W.placed.filter(p => Math.hypot(p.x, p.z - 1500) < 500 && /cottage|boathouse|hut|slip|light/.test(p.m)),
      hit = (x: number, z: number, r: number) => near.some(p => Math.abs(p.x - x) < r + 4 && Math.abs(p.z - z) < r + 4);
    for (let i = 0; i < 30000; i++) {
      if (i % 400 === 399) yield;
      const a = R.range(0, 6.283),
        d = 232 + 260 * Math.sqrt(R.next()),
        x = Math.sin(a) * d,
        z = 1500 + Math.cos(a) * d,
        h = M.ground(x, z),
        u = R.next();
      if (h < 1.3) continue;
      const up = M.normal(x, z)[1];
      if (h < 4.6) {
        if (u < 0.055 && !hit(x, z, 2.5) && this.free(x, z, h + 8) > 5)
          this.add('palm-' + Math.floor(R.next() * 3), x, h - 0.1, z, R.range(0, 6.28), R.range(0.8, 1.25));
        else if (u < 0.12 && h > 2 && !hit(x, z, 0)) this.add('grass', x, h, z, u * 99, R.range(0.8, 1.7));
        continue;
      }
      if (up < 0.72) {
        if (u < 0.03) this.add('rock-' + (i & 3), x, h, z, u * 200, R.range(0.6, 1.7));
        continue;
      }
      if (hit(x, z, 1)) continue;
      const grove = vnoise(x / 34, z / 34) + vnoise(x / 90 + 4, z / 90) * 0.7 > -0.08 ? 0.34 : 0.07;
      if (u < grove)
        this.add(
          'tree-' + ((vnoise(x / 60 + 9, z / 60) > 0.05 ? 0 : 2) + (R.next() < 0.45 ? 1 : 0)),
          x,
          h - 0.15,
          z,
          u * 400,
          R.range(0.7, 1.25),
          0xff000000 | ((0xe8 + Math.floor(R.next() * 23)) * 0x10101),
        );
      else if (u < grove + 0.13) this.add('shrub', x, h - 0.1, z, u * 300, R.range(0.6, 1.4));
      else if (u < grove + 0.15) this.add('boug', x, h - 0.1, z, u * 300, R.range(0.7, 1.2));
      else if (u < 0.7) this.add('grass', x, h, z, u * 99, R.range(0.9, 2));
      void n;
    }
    yield* this.bank(0, 1500, 430, 90000, 4.3, 17, 60, 0.0, hit, u => (u < 0.5 ? 'grass' : u < 0.8 ? 'shrub' : u < 0.86 ? 'boug' : 'fern'));
    for (const p of near)
      if (p.m.startsWith('cottage'))
        for (let k = 0; k < 3; k++) {
          const s = k & 1 ? 1 : -1,
            w = qrot(qyaw(p.yaw), [s * R.range(3.6, 4.8), 0, R.range(2, 5)]),
            x = p.x + w[0],
            z = p.z + w[2];
          this.add(['boug', 'shrub', 'fern'][k], x, M.ground(x, z) - 0.1, z, R.range(0, 6), R.range(0.45, 0.75));
        }
    const put = (m: string, x: number, z: number, yaw: number, s = 1, dy = 0) => this.add(m, x, M.ground(x, z) + dy, z, yaw, s);
    for (let i = 0; i < 14; i++) {
      const x = -108 + i * 9;
      if (Math.abs(x + 40) < 22 || (x > -80 && x < -68) || (x > 6 && x < 14)) continue;
      put('umbrella', x, 1751 + (i % 3), i);
      put('lounger', x + 1.2, 1751.5 + (i % 3), 3.1 + i * 0.1);
      put('lounger', x - 1.3, 1751.2 + (i % 3), 3.2);
    }
    for (let i = 0; i < 26; i++) {
      const x = -52 + R.range(-6, 6) + (i % 2) * 28,
        z = 1757 + R.range(-1, 3);
      put(['crate', 'barrel', 'lobster-pot'][i % 3], x, z, R.range(0, 6));
    }
    for (const x of [-92, -66, 0, 22, 60]) put('net-rack', x, 1757, 3.1 + x * 0.004);
    for (const [x, n0] of [
      [-74, 4],
      [10, 5],
    ])
      for (let i = 0; i < n0 * 2; i++) this.add(['lobster-pot', 'crate', 'barrel'][i % 3], x + (i & 1 ? 1.1 : -1.1), 1.46, 1746 - i * 4, i);
    for (const x of [-148, -100, -60, -20, 26, 74]) this.add('flag', x, M.ground(x, 1762), 1762, 1, 1, SHIRTS[(x + 160) % 7]);
    for (let i = 0; i < 6; i++) {
      const x = -48 + (i & 1) * 16,
        z = 1762 + (i >> 1) * 4;
      this.add('feather', x, M.ground(x, z), z, 1.2, 1, [0xff2f7aff, 0xff31c5ff, 0xffb4a512][i >> 1]);
    }
    yield;
  }
  private *mangrove() {
    const M = this.W.map,
      R = new Rng(12),
      solid = this.W.placed.filter(p => Math.hypot(p.x + 1450, p.z - 1250) < 480),
      hit = (x: number, z: number, r: number) => solid.some(p => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r);
    let trees = 0;
    for (let i = 0; i < 26000; i++) {
      if (i % 300 === 299) yield;
      const a = R.range(0, 6.283),
        d = 455 * Math.sqrt(R.next()),
        x = -1450 + Math.cos(a) * d,
        z = 1250 + Math.sin(a) * d,
        h = M.ground(x, z),
        u = R.next();
      if (d < 372) {
        if (h < -1.0) {
          if (u < 0.05 && h > -2.6 && this.free(x, z, 3) > 9) this.add('lily', x, 0.02, z, u * 200, R.range(0.6, 1.2), 0xffffffff, 0, 0.3);
          continue;
        }
        if (u < 0.2) {
          if (trees < 3400 && !hit(x, z, 6) && this.free(x, z, 11) > 5.5) {
            trees++;
            this.add(
              'mangrove-' + (i % 3),
              x,
              h - 0.05,
              z,
              u * 99,
              R.range(0.72, 1.3),
              0xff000000 | ((0xdc + Math.floor(R.next() * 35)) * 0x10101),
            );
          }
        } else if (h < 0.25) {
          if (u < 0.55 && this.free(x, z, 3) > 3) this.add('reeds', x, h - 0.05, z, u * 77, R.range(0.7, 1.25));
        } else if (u < 0.42) this.add('fern', x, h, z, u * 99, R.range(0.6, 1.3));
        else if (u < 0.52) this.add('shrub-m', x, h, z, u * 99, R.range(0.6, 1.2));
      } else if (h > 1.2) {
        if (u < 0.2) {
          if (this.free(x, z, h + 12) > 5 && !hit(x, z, 4))
            this.add(u < 0.12 ? 'tree-0' : 'mangrove-1', x, h - 0.2, z, u * 99, R.range(0.8, 1.35), 0xffd8ecdc);
        } else if (u < 0.4) this.add('fern', x, h, z, u * 99, R.range(0.8, 1.5));
        else if (u < 0.55) this.add('shrub', x, h, z, u * 99, R.range(0.7, 1.4));
      }
    }
    yield* this.bank(-1450, 1250, 372, 90000, 0.3, 3.6, 13, -0.12, hit, u =>
      u < 0.34 ? 'fern' : u < 0.62 ? 'shrub-m' : u < 0.8 ? 'broadleaf' : u < 0.92 ? 'shrub' : 'grass',
    );
  }
  /** Undergrowth in thickets along the water, where a rider passes close by. */
  private *bank(
    cx: number,
    cz: number,
    r: number,
    n: number,
    low: number,
    top: number,
    reach: number,
    gap: number,
    hit: (x: number, z: number, r: number) => boolean,
    pick: (u: number) => string,
  ) {
    const M = this.W.map,
      R = new Rng(112);
    for (let i = 0; i < n; i++) {
      if (i % 600 === 599) yield;
      const a = R.range(0, 6.283),
        d = r * Math.sqrt(R.next()),
        x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d,
        u = R.next(),
        s = R.range(0.7, 1.45),
        h = M.ground(x, z);
      if (h < low || h > top || vnoise(x / 9, z / 9) < gap - 0.25 * u) continue;
      let near = false;
      for (let k = 0; k < 6 && !near; k++) near = M.ground(x + Math.cos(k * 1.047) * reach, z + Math.sin(k * 1.047) * reach) < -0.2;
      if (near && !hit(x, z, 3) && this.free(x, z, h + 2) > 2.5) this.add(pick(R.next()), x, h - 0.06, z, u * 99, s);
    }
  }
  private *reefs() {
    const M = this.W.map,
      R = new Rng(13),
      C = ['coral-brain', 'coral-table', 'coral-stag', 'coral-fan', 'coral-sponge'];
    const T = [0xffffffff, 0xff9ec8ff, 0xffd8a0ff, 0xffffd8a0, 0xffa0ffe0];
    for (let c = 0; c < 130; c++) {
      yield;
      const a = R.range(0, 6.283),
        d = R.range(60, 330),
        x0 = Math.sin(a) * d,
        z0 = 1470 + Math.cos(a) * d * 0.8,
        k = R.range(0, 5);
      for (let i = 0; i < 16; i++) {
        const x = x0 + R.range(-7, 7),
          z = z0 + R.range(-7, 7),
          h = M.ground(x, z);
        if (h > -1.5 || h < -13) continue;
        if (h < -4.5 && i % 3 === 0) this.add('kelp', x, h - 0.05, z, i, R.range(0.7, Math.min(2, -h / 3.8)), 0xffffffff, 0, 0.35);
        else this.add(C[Math.floor(k + R.next() * 1.6) % 5], x, h - 0.05, z, i * 2, R.range(0.7, 1.9), T[Math.floor(R.next() * 5)]);
      }
    }
    this.add('galleon', 214, M.ground(214, 1300) + 1.2, 1300, 0.7, 0.8, 0xffb8c8c0, 0, 0.2, 0.06);
    this.add('wreck-trawler', -196, M.ground(-196, 1330) + 1.0, 1330, 2.2, 1, 0xffb8c8c0, 0, 0.2, -0.1);
    for (const [x, z, r] of ISLETS) {
      yield;
      for (let i = 0; i < 60; i++) {
        const a = R.range(0, 6.283),
          d = r * R.range(0.7, 2.2),
          px = x + Math.cos(a) * d,
          pz = z + Math.sin(a) * d,
          h = M.ground(px, pz);
        if (h > -1.2 || h < -14) continue;
        this.add(i % 3 ? C[i % 5] : 'kelp', px, h, pz, i, R.range(0.8, 1.7), T[i % 5], 0, 0.3);
      }
    }
  }
  private *cinder() {
    const M = this.W.map,
      R = new Rng(14);
    for (let i = 0; i < 5200; i++) {
      if (i % 300 === 299) yield;
      const a = R.range(0, 6.283),
        d = i & 1 ? R.range(180, 300) : R.range(440, 505),
        x = 1800 + (i & 1 ? 0 : 42) + Math.cos(a) * d,
        z = -500 + Math.sin(a) * d,
        h = M.ground(x, z),
        u = R.next();
      if (h < 0.6 || this.free(x, z, h + 5) < 5) continue;
      if (u < 0.07 && h < 60) this.add('dead', x, h - 0.1, z, u * 900, R.range(0.8, 1.5), 0xffa8a8b0);
      else if (u < 0.24) this.add('basalt-' + (i % 3), x, h - 0.2, z, u * 300, R.range(0.6, 2.4));
    }
    for (let i = 0; i < 5; i++) {
      const x = 1500 + i * 9,
        z = -640 - i * 13;
      this.add('sensor', x, Math.max(0.2, M.ground(x, z)), z, i);
    }
  }
  private *neon() {
    const R = new Rng(15);
    // armour stone at the waterline of the breakwater, inside and out
    const M = this.W.map;
    for (let i = 0; i < 1500; i++) {
      if (i % 40 === 0) yield;
      const s = i & 1 ? 1 : -1,
        a = (i / 1500) * Math.PI * 2;
      if (Math.cos(a) < 0 && Math.abs(Math.sin(a)) * 440 < 40) continue;
      const want = R.next() < 0.7 ? R.range(-0.7, 0.6) : R.range(0.8, 3.4);
      let d = 3;
      while (d < 24 && M.ground(1450 + Math.cos(a) * (440 + s * d), 1150 + Math.sin(a) * (440 + s * d)) > want) d += 0.4;
      const x = 1450 + Math.cos(a) * (440 + s * d),
        z = 1150 + Math.sin(a) * (440 + s * d),
        h = M.ground(x, z);
      if (d < 23 && h > -2.2)
        this.add(
          'rock-' + (R.next() < 0.5 ? 1 : 3),
          x,
          h - 0.25,
          z,
          R.range(0, 6.28),
          R.range(0.9, 2),
          0xffb0a89c,
          0,
          1,
          R.range(-0.3, 0.3),
        );
    }
    for (const [qi, [x, z, hx, hz, y]] of QUAYS.entries()) {
      yield;
      for (let i = -hx + 6; i < hx - 4; i += 12.2)
        for (const s of [-1, 1]) this.add('quay-edge', x + i, y, z + s * (hz - 0.45), s > 0 ? 0 : Math.PI);
      for (let i = -hz + 6; i < hz - 4; i += 12.2)
        for (const s of [-1, 1]) this.add('quay-edge', x + s * (hx - 0.45), y, z + i, s > 0 ? -Math.PI / 2 : Math.PI / 2);
      const lampAt = (lx: number, lz: number, a: number) => {
        this.add('streetlamp', lx, y, lz, a);
        this.lit('streetlamp', [lx, y, lz], a, 1);
      };
      for (let i = -hx + 10; i < hx; i += 27) for (const s of [-1, 1]) lampAt(x + i, z + s * (hz - 2.2), s > 0 ? Math.PI : 0);
      for (let i = -hz + 18; i < hz - 10; i += 27)
        for (const s of [-1, 1]) lampAt(x + s * (hx - 2.2), z + i, s > 0 ? Math.PI / 2 : -Math.PI / 2);
      if (qi < 4)
        for (let i = 0; i < 9; i++) {
          const s = i & 1 ? 1 : -1,
            px = x + R.range(-hx + 5, hx - 5),
            pz = z + s * (hz - 4.4);
          this.add('palm-' + (i % 3), px, y - 0.1, pz, R.range(0, 6), R.range(0.75, 1));
        }
      for (let i = 0; i < (qi < 4 ? 26 : 9); i++) {
        const s = i & 1 ? 1 : -1;
        this.add(
          'person-' + [1, 3, 4, 0][i & 3],
          x + R.range(-hx + 3, hx - 3),
          y,
          z + s * (hz - R.range(1.4, 3.2)),
          s > 0 ? Math.PI : 0,
          R.range(0.94, 1.06),
          CLOTHES[(i * 7) % CLOTHES.length],
          0.1,
        );
      }
    }
  }
  /** The ridges that break the surface of Storm Shelf: every summit wears a scanned crag of its own height and girth, boulders fill the saddles. */
  private *shelf() {
    const M = this.W.map,
      R = new Rng(17),
      S = [
        [4.3, 12.5],
        [6.6, 8.6],
        [3.3, 17.5],
        [8.8, 5.6],
      ];
    const near = (x: number, z: number, d: number, k: number) => M.ground(x + Math.cos(k * 0.785) * d, z + Math.sin(k * 0.785) * d);
    for (let gz = -218; gz <= 218; gz++) {
      if (gz % 3 === 0) yield;
      for (let gx = -218; gx <= 218; gx++) {
        const x = -1800 + gx * 2.5 + 1.25,
          z = -450 + gz * 2.5 + 1.25,
          h = M.ground(x, z);
        if (h < 0.2) continue;
        let top = true;
        for (let k = 0; k < 8 && top; k++) if (near(x, z, 2.5, k) > h || near(x, z, 4.6, k) > h) top = false;
        if (top) {
          let r = 0;
          for (let k = 0; k < 8; k++) {
            let q = 1;
            while (q < 14 && near(x, z, q, k) > -1) q += 0.5;
            r += q / 8;
          }
          let b = 0;
          const H = h + 2.4;
          for (let i = 1; i < 4; i++)
            if (Math.abs(Math.log(r / H / (S[i][0] / S[i][1]))) < Math.abs(Math.log(r / H / (S[b][0] / S[b][1])))) b = i;
          this.add('seastack-' + b, x, -2.2, z, R.range(0, 6.28), Math.max((H * 1.06) / S[b][1], (r * 0.98) / S[b][0]));
        } else if ((gx + gz * 3) % 5 === 0)
          this.add('rock-' + (gx & 1 ? 1 : 3), x + R.range(-1, 1), h - 0.9, z + R.range(-1, 1), R.range(0, 6.28), R.range(1.5, 2.8));
      }
    }
  }
  private *islets() {
    const M = this.W.map,
      R = new Rng(16);
    for (const [x, z, r] of ISLETS) {
      yield;
      for (let i = 0; i < 90; i++) {
        const a = R.range(0, 6.283),
          d = r * 1.7 * Math.sqrt(R.next()),
          px = x + Math.cos(a) * d,
          pz = z + Math.sin(a) * d,
          h = M.ground(px, pz),
          u = R.next();
        if (h < 1.1 || this.free(px, pz, h + 9) < 5) continue;
        if (z < -800) {
          if (u < 0.3) this.add('rock-' + (i & 3), px, h - 0.1, pz, i, R.range(0.7, 2));
          else if (u < 0.6) this.add('grass', px, h, pz, i, 1.4);
        } else
          this.add(
            u < 0.22 ? 'palm-' + (i % 3) : u < 0.45 ? 'shrub' : u < 0.55 ? 'rock-' + (i & 3) : 'grass',
            px,
            h - 0.1,
            pz,
            i,
            R.range(0.7, 1.3),
          );
      }
    }
    for (let i = 0; i < 40; i++) {
      const a = R.range(0, 6.283),
        d = R.range(16, 60),
        px = Math.cos(a) * d,
        pz = Math.sin(a) * d,
        h = M.ground(px, pz);
      if (h > 1.4) this.add(i % 3 ? 'shrub' : 'palm-0', px, h - 0.1, pz, i, R.range(0.7, 1.2));
    }
  }
  private people() {
    const R = new Rng(17),
      M = this.W.map,
      stand = (x: number, y: number, z: number, yaw: number, kind = -1) =>
        this.add(
          'person-' + (kind < 0 ? [0, 1, 3, 4][Math.floor(R.next() * 4)] : kind),
          x,
          y,
          z,
          yaw,
          R.range(0.93, 1.07),
          CLOTHES[Math.floor(R.next() * CLOTHES.length)],
          kind === 2 || kind === 5 ? 0.1 : R.next(),
        );
    for (const p of this.W.placed)
      if (p.m === 'stand') {
        for (let r = 0; r < 5; r++)
          for (let i = 0; i < 29; i++) {
            // one to a seat; those on their feet stand on the tread in front of it
            if (R.next() < 0.36) continue;
            const up = R.next() < 0.4,
              w = qrot(qyaw(p.yaw), [-7.42 + i * 0.53, 0, -2.6 + r * 1.15 + (up ? -0.34 : 0.1)]);
            stand(
              p.x + w[0],
              p.y + (up ? 1.03 : 1.0) + r * 0.55,
              p.z + w[2],
              p.yaw + R.range(-0.25, 0.25),
              up ? -1 : R.next() < 0.5 ? 2 : 5,
            );
          }
        for (const s of [-1, 1]) {
          const w = qrot(qyaw(p.yaw), [s * 8.9, 0, -4]);
          this.add('feather', p.x + w[0], p.y + 0.6, p.z + w[2], p.yaw, 1.1, s > 0 ? 0xff2f7aff : 0xffb4a512);
        }
      }
    for (let i = 0; i < 46; i++) {
      const x = R.range(-150, 84),
        z = R.range(1762.5, 1767);
      if (Math.abs(x + 40) < 12 || M.ground(x, z) > 5) continue;
      stand(x, M.ground(x, z), z, R.range(-0.5, 0.5));
    }
    for (const [x, z0, z1] of [
      [-74, 1720, 1744],
      [10, 1712, 1744],
      [-122, 1712, 1726],
    ])
      for (let i = 0; i < 6; i++) stand(x + R.range(-1.1, 1.1), 1.46, R.range(z0, z1), R.range(0, 6.28));
    for (let i = 0; i < 26; i++) {
      const x = R.range(-110, 60),
        z = R.range(1748, 1754),
        h = M.ground(x, z);
      if (h < 0.4 || Math.abs(x + 40) < 12) continue;
      stand(x, h, z, R.range(0, 6.28));
    }
    for (const p of this.W.placed)
      if (p.m.startsWith('stilt'))
        for (let i = 0; i < 2; i++) {
          const w = qrot(qyaw(p.yaw), [R.range(-2.6, 2.6), 0, p.m === 'stilt-0' ? 3.9 : 4.2]);
          stand(p.x + w[0], 2.45, p.z + w[2], p.yaw + Math.PI + R.range(-0.5, 0.5));
        }
      else if (p.m === 'storm-light')
        for (let i = 0; i < 10; i++) {
          const a = R.range(0, 6.28);
          stand(p.x + Math.sin(a) * 3.8, p.y + 32.25 * p.s, p.z - Math.cos(a) * 3.8, a);
        }
      else if (p.m === 'station')
        for (let i = 0; i < 5; i++) stand(p.x + R.range(-9, 9), M.ground(p.x, p.z + 8), p.z + R.range(6, 10), R.range(-0.5, 0.5));
      else if (p.m === 'pier' && p.x < -200) stand(p.x + R.range(-3, 3), 1.46, p.z + R.range(-1, 1), R.range(0, 6));
    for (const x of [-34, -46])
      for (let i = 0; i < 3; i++) stand(x + (x < -40 ? -1 : 1) * R.range(3.4, 6), M.ground(x, 1766), 1765 + i * 1.6, R.range(-0.4, 0.4));
    const T = this.W.tracks.byId('skycircuit'),
      o = Math.max(0, T.lap) * 3;
    const d: V3 = [T.t[o], T.t[o + 1], T.t[o + 2]],
      u: V3 = [T.u[o], T.u[o + 1], T.u[o + 2]];
    this.batch.push({ m: 'sky-arch', p: [T.p[o], T.p[o + 1], T.p[o + 2]], q: qlook(d, u), s: 1, tint: 0xffffffff, x: 0, wind: 1 });
  }
  private lamplight() {
    const M = this.W.map;
    for (let i = 0; i < 17; i++) {
      const x = -146 + i * 14;
      if (Math.abs(x + 40) < 9 || M.ground(x, 1762) > 5) continue;
      this.add('lamp', x, M.ground(x, 1762), 1762, 0);
      this.lit('lamp', [x, M.ground(x, 1762), 1762], 0, 1);
    }
    for (const x of [-45.6, -34.4]) {
      this.add('lamp', x, 1.2, 1762.5, 3.14);
      this.lit('lamp', [x, 1.2, 1762.5], 3.14, 1);
    }
  }

  // ---------------------------------------------------------------- every frame
  private fishPh = 0;
  frame(dt: number, t: number, cam: V3, under: boolean) {
    this.grow(1.2);
    const W = this.W,
      S = this.store;
    for (const f of this.floats) {
      const b = f.b,
        d = Math.hypot(b.x - cam[0], b.z - cam[2]);
      if (d > 900) continue;
      const c = Math.cos(b.yaw),
        s = Math.sin(b.yaw),
        l = b.m === 'boat-freighter' ? 30 : b.m === 'boat-ferry' ? 14 : b.m === 'boat-trawler' ? 5 : 1.6,
        k = d < 240 ? 1 : 0,
        h = (lx: number, lz: number) => (k ? W.water.height(b.x + lx * c - lz * s, b.z + lx * s + lz * c, l * 1.5) : 0);
      const a = h(0, -l),
        e = h(0, l),
        q = h(-l * 0.4, 0),
        r = h(l * 0.4, 0);
      const big = l > 10 ? 0.4 : 1;
      S.set(
        f.id,
        [b.x, b.y + (a + e + q + r) * 0.25 * big, b.z],
        qmul(
          qyaw(b.yaw),
          qmul(
            qaxis([1, 0, 0], clamp(((a - e) / (2 * l)) * big, -0.4, 0.4)),
            qaxis(
              [0, 0, 1],
              clamp(((r - q) / (0.8 * l)) * 0.5 * big, -0.35, 0.35) + (b.m === 'bell-buoy' ? Math.sin(t * 1.4 + b.x) * 0.12 : 0),
            ),
          ),
        ),
        b.s,
        b.tint,
        0,
        0,
      );
    }
    {
      const o = W.opening.storm,
        e = o === undefined ? (W.locked('storm') ? 0 : 1) : sat((W.t - o - 0.8) / 5.5);
      this.R.squall = 1 - e * e * (3 - 2 * e);
    }
    const o = W.opening.sky,
      e = o === undefined ? (W.locked('sky') ? 0 : 1) : smooth(0.6, 6.4, W.t - o);
    for (const n of ['skycircuit:0', 'skycircuit:1']) {
      const id = this.slots[n];
      if (id !== undefined) S.set(id, [0, (n.endsWith('0') ? -11 : -13.5) * (1 - e), 0], [0, 0, 0, 1], 1, 0xffffffff, 0, 0);
    }
    for (let i = 0; i < 8; i++) {
      const id = this.one('balloon' + i, 'balloon-' + (i % 3));
      if (id < 0) break;
      const a = i * 0.785 + 0.3,
        r = 210 + (i % 3) * 120;
      S.set(
        id,
        [
          Math.cos(a) * r + Math.sin(t * 0.021 + i) * 26,
          78 + (i % 4) * 26 + Math.sin(t * 0.11 + i * 2) * 4,
          Math.sin(a) * r + Math.cos(t * 0.017 + i) * 26,
        ],
        qyaw(t * 0.02 + i),
        1.25,
        0xffffffff,
        0,
        0,
      );
    }
    const as = this.one('airship', 'airship');
    if (as >= 0) {
      const a = t * 0.012 + 1,
        r = 560;
      S.set(
        as,
        [Math.cos(a) * r, 172 + Math.sin(t * 0.1) * 5, Math.sin(a) * r],
        qmul(qyaw(a + Math.PI), qaxis([0, 0, 1], 0.05)),
        1.5,
        0xffffffff,
        0,
        0,
      );
    }
    this.guests(t);
    this.fish(dt, cam, under);
  }
  /** Seals and penguins live on the drifting ice and ride it. */
  private guests(t: number) {
    this.W.floes.forEach((f, i) => {
      const n = i % 4 === 0 ? 1 : i % 4 === 2 ? 3 : 0;
      if (!n || f.r < 2.6) return;
      const m = n === 1 ? 'seal' : 'penguin';
      for (let j = 0; j < n; j++) {
        const id = this.one(`fg${i}-${j}`, m);
        if (id < 0) return;
        const a = f.seed + j * 1.9,
          r = n === 1 ? 0.6 : 1.2 + j * 0.25,
          off = qrot(f.q, [Math.cos(a) * r, (f.r / 4) * 0.52, Math.sin(a) * r]);
        this.store.set(
          id,
          [f.p[0] + off[0], f.p[1] + off[1], f.p[2] + off[2]],
          qmul(f.q, qyaw(a * 2 + Math.sin(t * 0.7 + i + j) * 0.3)),
          n === 1 ? 1.15 : 1.1,
          0xffffffff,
          0,
          0,
        );
      }
    });
  }
  private shoal: { p: V3; yaw: number; v: number; k: number }[] = [];
  private fish(dt: number, cam: V3, under: boolean) {
    const M = this.W.map,
      tropic = cam[2] > 700 && cam[0] < 900;
    this.fishPh += dt * 9;
    for (let i = 0; i < 30; i++) {
      const id = this.one('fish' + i, 'fish-' + (i % 3));
      if (id < 0) return;
      let f = this.shoal[i];
      const g0 = M.ground(cam[0], cam[2]);
      if (!tropic || g0 > -1.6 || g0 < -16 || cam[1] > 14) {
        this.store.hide(id);
        continue;
      }
      if (!f || Math.hypot(f.p[0] - cam[0], f.p[2] - cam[2]) > 34) {
        const a = this.rng.range(0, 6.28),
          d = f && !under ? 30 : this.rng.range(6, 30);
        f = this.shoal[i] = {
          p: [cam[0] + Math.cos(a) * d, 0, cam[2] + Math.sin(a) * d],
          yaw: this.rng.range(0, 6.28),
          v: this.rng.range(0.7, 2.2),
          k: this.rng.next(),
        };
      }
      const h = M.ground(f.p[0], f.p[2]);
      if (h > -1.2) {
        f.yaw += 2.4 * dt;
      }
      f.yaw += Math.sin(this.fishPh * 0.06 + i * 1.7) * dt * 0.7;
      f.p[0] += Math.sin(f.yaw) * f.v * dt;
      f.p[2] -= Math.cos(f.yaw) * f.v * dt;
      f.p[1] = Math.min(-0.6, h + 0.5 + f.k * Math.max(0.2, -h - 1.4) * 0.7);
      this.store.set(id, f.p, qyaw(f.yaw), 0.5 + f.k * 0.5, 0xffffffff, this.fishPh * (1 + f.k) + i, 0);
    }
  }
  /** Night lamps: a grid of light around the camera, rebuilt when it has moved far enough. */
  lamps(cam: V3) {
    const o = this.lamp0;
    if (Math.hypot(cam[0] - o[0], cam[2] - o[2]) > 110 || o[1] > 1e8) {
      const x0 = Math.floor((cam[0] - (NX * CELL) / 2) / CELL) * CELL,
        z0 = Math.floor((cam[2] - (NZ * CELL) / 2) / CELL) * CELL,
        y0 = -4;
      this.lamp0 = [cam[0], 0, cam[2]];
      const v = this.vol;
      v.fill(0);
      for (const [lx, ly, lz, r, g, b, R] of this.lights) {
        const cx = (lx - x0) / CELL,
          cy = (ly - y0) / CELL,
          cz = (lz - z0) / CELL,
          k = R / CELL;
        if (cx < -k || cz < -k || cx > NX + k || cz > NZ + k) continue;
        const kk = 1 / (k * k);
        for (let z = Math.max(0, Math.ceil(cz - k)); z < Math.min(NZ, cz + k); z++)
          for (let y = Math.max(0, Math.ceil(cy - k)); y < Math.min(NY, cy + k); y++)
            for (let x = Math.max(0, Math.ceil(cx - k)); x < Math.min(NX, cx + k); x++) {
              const d = 1 - ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 + (z + 0.5 - cz) ** 2) * kk;
              if (d <= 0) continue;
              const w = d * d,
                i = ((z * NY + y) * NX + x) * 3;
              v[i] += r * w;
              v[i + 1] += g * w;
              v[i + 2] += b * w;
            }
      }
      const p = this.px;
      for (let i = 0, j = 0; i < v.length; i += 3, j += 4) {
        p[j] = Math.min(255, Math.sqrt(v[i] / V) * 180);
        p[j + 1] = Math.min(255, Math.sqrt(v[i + 1] / V) * 180);
        p[j + 2] = Math.min(255, Math.sqrt(v[i + 2] / V) * 180);
      }
      this.packs.g.queue.writeTexture({ texture: this.tex }, p, { bytesPerRow: NX * 4, rowsPerImage: NY }, [NX, NY, NZ]);
      this.R.moveLights([x0, y0, z0]);
    }
    return 1;
  }
}
void (0 as unknown as NumArr);
