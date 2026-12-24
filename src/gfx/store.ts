// One vertex buffer, one index buffer, one instance list for every solid object, filled by streamed packs. Drawn through culled indirect calls.
import type { Gpu } from './gpu.ts';
import type { NumArr } from '../core/math.ts';
export const DYN = 4096,
  MAX_INST = 90000,
  MAX_DRAWS = 6144,
  VIEWS = 5,
  INST_F = 12;
const VIS_CAP = 1_400_000;
export interface PartDef {
  firstIndex: number;
  indexCount: number;
  baseVertex: number;
  masked: boolean;
}
export interface MeshDef {
  name: string;
  id: number;
  c: [number, number, number];
  r: number;
  lods: (PartDef | null)[][];
  lodDist: number[];
  flags: number;
  count: number;
}
export class Store {
  g: Gpu;
  vb: GPUBuffer;
  ib: GPUBuffer;
  inst: GPUBuffer;
  prev: GPUBuffer;
  meshBuf: GPUBuffer;
  drawBuf: GPUBuffer;
  args: GPUBuffer;
  argsTpl: GPUBuffer;
  vis: GPUBuffer;
  vUsed = 0;
  iUsed = 0;
  meshes: MeshDef[] = [];
  byName = new Map<string, MeshDef>();
  data = new Float32Array(MAX_INST * INST_F);
  u32 = new Uint32Array(this.data.buffer);
  prevData = new Float32Array(DYN * INST_F);
  nInst = DYN;
  drawCount = 0;
  visBase: number[] = [];
  visTotal = 0;
  version = 0;
  private dirtyLo = 1e9;
  private dirtyHi = 0;
  private slots = 0;
  private free: number[] = [];
  private tablesDirty = true;
  readonly vCap: number;
  readonly iCap: number;
  triangles = 0;
  draws: { mesh: MeshDef; lod: number; part: number; p: PartDef; index: number; base: number; cap: number }[] = [];
  constructor(g: Gpu, vCap = 4_200_000, iCap = 14_000_000) {
    this.g = g;
    const S = GPUBufferUsage.STORAGE;
    this.vCap = vCap;
    this.iCap = iCap;
    this.vb = g.buf(vCap * 32, GPUBufferUsage.VERTEX, 'vb');
    this.ib = g.buf(iCap * 4, GPUBufferUsage.INDEX, 'ib');
    this.inst = g.buf(MAX_INST * 48, S, 'inst');
    this.prev = g.buf(DYN * 48, S, 'prevInst');
    this.meshBuf = g.buf(2048 * 48, S, 'meshes');
    this.drawBuf = g.buf(MAX_DRAWS * 16, S, 'draws');
    this.args = g.buf(MAX_DRAWS * 20 * VIEWS, S | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_SRC, 'args');
    this.argsTpl = g.buf(MAX_DRAWS * 20 * VIEWS, GPUBufferUsage.COPY_SRC, 'argsTpl');
    this.vis = g.buf(VIS_CAP * 4, S | GPUBufferUsage.VERTEX, 'vis');
  }
  /** Upload geometry in slices so that no frame pays for a whole pack. Returns the vertex and index bases. */
  alloc(nv: number, ni: number) {
    const v = this.vUsed,
      i = this.iUsed;
    if (v + nv > this.vCap || i + ni > this.iCap) throw new Error('mesh store is full');
    this.vUsed += nv;
    this.iUsed += ni;
    return { v, i };
  }
  addMesh(name: string, c: [number, number, number], r: number, lods: (PartDef | null)[][], lodDist: number[], flags = 0) {
    const m: MeshDef = { name, id: this.meshes.length, c, r, lods, lodDist, flags, count: 0 };
    this.meshes.push(m);
    this.byName.set(name, m);
    this.tablesDirty = true;
    return m;
  }
  private put(
    a: Float32Array,
    u: Uint32Array,
    i: number,
    mesh: number,
    p: NumArr,
    q: NumArr,
    s: number,
    tint: number,
    x: number,
    y: number,
  ) {
    const o = i * INST_F;
    a[o] = p[0];
    a[o + 1] = p[1];
    a[o + 2] = p[2];
    a[o + 3] = s;
    a[o + 4] = q[0];
    a[o + 5] = q[1];
    a[o + 6] = q[2];
    a[o + 7] = q[3];
    u[o + 8] = mesh;
    u[o + 9] = tint;
    a[o + 10] = x;
    a[o + 11] = y;
  }
  /** Scenery that never moves. */
  addStatic(m: MeshDef, p: NumArr, q: NumArr, s = 1, tint = 0xffffffff, x = 0, wind = 1) {
    if (this.nInst >= MAX_INST) return -1;
    const i = this.nInst++;
    this.put(this.data, this.u32, i, m.id, p, q, s, tint, x, wind);
    m.count++;
    this.dirtyLo = Math.min(this.dirtyLo, i);
    this.dirtyHi = Math.max(this.dirtyHi, i + 1);
    this.tablesDirty = true;
    return i;
  }
  /** A moving object keeps its slot, so its last position is known and it gets motion vectors. */
  slot(m: MeshDef) {
    const i = this.free.pop() ?? this.slots++;
    if (i >= DYN) throw new Error('out of dynamic slots');
    this.put(this.data, this.u32, i, m.id, [0, -999, 0], [0, 0, 0, 1], 0, 0xffffffff, 0, 1);
    m.count++;
    this.tablesDirty = true;
    return i;
  }
  drop(i: number) {
    this.data[i * INST_F + 3] = 0;
    const m = this.meshes[this.u32[i * INST_F + 8]];
    m.count--;
    this.free.push(i);
  }
  set(i: number, p: NumArr, q: NumArr, s = 1, tint = 0xffffffff, x = 0, wind = 1) {
    this.put(this.data, this.u32, i, this.u32[i * INST_F + 8], p, q, s, tint, x, wind);
  }
  hide(i: number) {
    this.data[i * INST_F + 3] = 0;
  }
  private tables() {
    this.tablesDirty = false;
    const md = new Float32Array(this.meshes.length * 12),
      mu = new Uint32Array(md.buffer),
      dd: number[] = [],
      tpl: number[] = [];
    this.draws = [];
    let base = 0;
    for (const m of this.meshes) {
      const o = m.id * 12;
      md.set([...m.c, m.r], o);
      for (let k = 0; k < 4; k++) md[o + 4 + k] = m.lodDist[k] ?? 1e9;
      mu[o + 8] = dd.length / 4;
      mu[o + 9] = m.lods.length;
      mu[o + 10] = m.flags;
      const cap = Math.max(1, m.count + 2);
      m.lods.forEach((L, l) => {
        for (let p = 0; p < 2; p++) {
          const q = L[p];
          if (q) {
            this.draws.push({ mesh: m, lod: l, part: p, p: q, index: dd.length / 4, base, cap });
            dd.push(base, cap, 1, 0);
            tpl.push(q.indexCount, 0, q.firstIndex, q.baseVertex, 0);
            base += cap;
          } else {
            dd.push(0, 0, 0, 0);
            tpl.push(0, 0, 0, 0, 0);
          }
        }
      });
    }
    this.drawCount = dd.length / 4;
    if (this.drawCount > MAX_DRAWS) throw new Error('too many draws ' + this.drawCount);
    base = (base + 63) & ~63;
    this.visTotal = base;
    if (base * VIEWS > VIS_CAP) throw new Error('visible list is full ' + base * VIEWS);
    this.visBase = Array.from({ length: VIEWS }, (_, v) => v * base);
    const q = this.g.queue;
    q.writeBuffer(this.meshBuf, 0, md);
    q.writeBuffer(this.drawBuf, 0, new Uint32Array(dd));
    const t = new Uint32Array(tpl);
    for (let v = 0; v < VIEWS; v++) q.writeBuffer(this.argsTpl, v * MAX_DRAWS * 20, t);
    this.version++;
  }
  /** Push what changed to the GPU. */
  sync() {
    const q = this.g.queue;
    if (this.tablesDirty) this.tables();
    q.writeBuffer(this.prev, 0, this.prevData, 0, this.slots * INST_F);
    q.writeBuffer(this.inst, 0, this.data, 0, this.slots * INST_F);
    this.prevData.set(this.data.subarray(0, this.slots * INST_F));
    if (this.dirtyHi > this.dirtyLo) {
      const n = Math.min(this.dirtyHi - this.dirtyLo, 20000);
      q.writeBuffer(this.inst, this.dirtyLo * 48, this.data, this.dirtyLo * INST_F, n * INST_F);
      this.dirtyLo += n;
      if (this.dirtyLo >= this.dirtyHi) {
        this.dirtyLo = 1e9;
        this.dirtyHi = 0;
      }
    }
  }
  record(
    pass: GPURenderBundleEncoder,
    view: number,
    pipes: [GPURenderPipeline, GPURenderPipeline],
    filter: (d: Store['draws'][0]) => boolean,
  ) {
    pass.setVertexBuffer(0, this.vb);
    pass.setIndexBuffer(this.ib, 'uint32');
    for (let part = 0; part < 2; part++) {
      pass.setPipeline(pipes[part]);
      for (const d of this.draws)
        if (d.part === part && filter(d)) {
          pass.setVertexBuffer(1, this.vis, (this.visBase[view] + d.base) * 4, d.cap * 4);
          pass.drawIndexedIndirect(this.args, (view * MAX_DRAWS + d.index) * 20);
        }
    }
  }
}
export const VERTEX: GPUVertexBufferLayout[] = [
  {
    arrayStride: 32,
    attributes: [
      { shaderLocation: 0, offset: 0, format: 'float32x3' },
      { shaderLocation: 1, offset: 12, format: 'snorm16x2' },
      { shaderLocation: 2, offset: 16, format: 'float16x2' },
      { shaderLocation: 3, offset: 20, format: 'unorm8x4' },
      { shaderLocation: 4, offset: 24, format: 'uint8x4' },
      { shaderLocation: 5, offset: 28, format: 'unorm8x4' },
    ],
  },
  { arrayStride: 4, stepMode: 'instance', attributes: [{ shaderLocation: 6, offset: 0, format: 'uint32' }] },
];
