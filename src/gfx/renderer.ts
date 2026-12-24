// Frame graph. The simulation is read, never written: water state, craft, weather and events come in through `View`.
import { Gpu } from './gpu.ts';
import { Store, VERTEX, DYN, MAX_DRAWS } from './store.ts';
import { quadtree, frustum } from './lod.ts';
import { exposure, skyLight, type SkyLight } from './sky.ts';
import {
  m4,
  m4inv,
  m4mul,
  m4persp,
  m4viewRot,
  m4ortho,
  qrot,
  cross,
  norm,
  sat,
  smooth,
  lerp,
  Rng,
  type M4,
  type Q4,
  type V3,
} from '../core/math.ts';
import type { World } from '../sim/world.ts';
import { BANDS, CASCADES, STATE, bandOmega } from '../sim/ocean.ts';
import { AUX_N, HALF, MAP, TERRAIN_N } from '../sim/worlddef.ts';
import { LOOK } from './look.ts';
const C = GPUShaderStage.COMPUTE,
  VF = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
  V = GPUShaderStage.VERTEX,
  FR = GPUShaderStage.FRAGMENT;
const T = GPUTextureUsage,
  B = GPUBufferUsage;
const HDR: GPUTextureFormat = 'rg11b10ufloat',
  VEL: GPUTextureFormat = 'rg16float',
  DEP: GPUTextureFormat = 'depth32float';
export const SHADOW = 2048,
  CASC = [22, 80, 340];
const FOAM = 1024,
  MAXP = 262144,
  EMAX = 640,
  SKYN = 2048,
  TILE = 128,
  QUICK = 384;
const UBO = 4 * (16 * 4 + 48 + 16 * 4 + 7 * 20) + 64;
export interface Emitter {
  p: V3;
  r: number;
  v: V3;
  spread: number;
  n: number;
  size: number;
  life: number;
  kind: number;
}
const RIG = 0.55;
export interface View {
  cam: V3;
  q: Q4;
  fov: number;
  world: World;
  dt: number;
  lens: number;
  blur: number;
  vignette: number;
  sat: number;
  /** Lens focus: distance in metres and blur strength (0 = everything sharp). */
  focus?: [number, number];
  /** Black bars top and bottom, 0..1, and fade to black. */
  bars?: number;
  fade?: number;
  emitters: Emitter[];
  splats: number[];
  cut: boolean;
  simTime: number;
}
export interface SkinDraw {
  pipe: number;
  vb: GPUBuffer;
  ib: GPUBuffer;
  first: number;
  count: number;
  base: number;
  bg: GPUBindGroup;
  off: number;
  shadow: boolean;
}
interface Targets {
  w: number;
  h: number;
  scale: number;
  col: GPUTexture;
  vel: GPUTexture;
  dep: GPUTexture;
  depC: GPUTexture;
  scene: GPUTexture;
  med: GPUTexture;
  gMed: GPUBindGroup;
  gTaa: GPUBindGroup[];
  gHz: GPUBindGroup;
  gCopy: GPUBindGroup;
  gPart: GPUBindGroup;
  gAo: GPUBindGroup[];
  gDof: GPUBindGroup[];
  gFin: GPUBindGroup[];
}
export class Renderer {
  g: Gpu;
  store: Store;
  light!: SkyLight;
  W = 0;
  H = 0;
  scaleIdx = 0;
  frame = 0;
  scales = [1, 0.9, 0.8];
  drawn = { calls: 0, tris: 0 };
  gpuMs = 0;
  ready = false;
  private sweRev = { F: -1, C: -1 };
  /** Frames handed to the GPU and not finished yet, and what to do when one is. */
  inFlight = 0;
  onDone: (() => void) | null = null;
  private tg: Targets[] = [];
  private f32 = new Float32Array(UBO / 4);
  private i32 = new Int32Array(this.f32.buffer);
  private ubo!: GPUBuffer;
  private sv!: GPUBuffer;
  private pipes: Record<string, GPURenderPipeline> = {};
  private cp: Record<string, GPUComputePipeline> = {};
  lay: Record<string, GPUBindGroupLayout> = {};
  private tex: Record<string, GPUTexture> = {};
  private smp!: { lin: GPUSampler; clamp: GPUSampler; cmp: GPUSampler };
  private g0: GPUBindGroup[] = [];
  private g0s: GPUBindGroup[] = [];
  private gFft: { st: GPUBindGroup[]; n: number; mips: GPUBindGroup[] }[] = [];
  private bufs: Record<string, GPUBuffer> = {};
  private gWater: GPUBindGroup[][] = [];
  private gFoam: GPUBindGroup[] = [];
  private gWs!: GPUBindGroup;
  private gTile: Record<string, GPUBindGroup> = {};
  private gSV!: GPUBindGroup;
  private gInst!: GPUBindGroup;
  private gCull: GPUBindGroup[] = [];
  private gPc!: GPUBindGroup;
  private gEmpty!: GPUBindGroup;
  private bundles: { v: number; b: GPURenderBundle[] }[] = [];
  private hist: GPUTexture[] = [];
  private bloom: GPUTexture[] = [];
  private gDown: GPUBindGroup[][] = [];
  private gUp: GPUBindGroup[] = [];
  private gSky!: GPUBindGroup;
  private hz!: GPUTexture;
  private gHzN: GPUBindGroup[] = [];
  private refl!: GPUTexture;
  private gReflM: GPUBindGroup[] = [];
  private skyIdx = 0;
  private skyTile = 0;
  private skyMips: GPUBindGroup[][] = [];
  /** 2: march the whole sky now (loading), 1: a quick one (after a jump). */
  private skyFull = 2;
  private skyRaw = false;
  private foamFlip = 0;
  private foamOrg: [number, number] = [1e7, 1e7];
  private sprayHead = [0, 0];
  private emF = new Float32Array(4 + EMAX * 16);
  private emN = new Uint32Array(this.emF.buffer);
  private histOk = false;
  private prevVP = m4();
  private prevCam: V3 = [0, 0, 0];
  private state = new Float32Array(STATE);
  private oceanSeed = -1;
  private patchData = new Float32Array(4 * 1200);
  private tileData = new Float32Array(4 * 1400);
  private postU!: GPUBuffer;
  private queryBusy = false;
  private q?: { set: GPUQuerySet; res: GPUBuffer; rd: GPUBuffer };
  private lvU!: GPUBuffer;
  private jit: V3 = [0, 0, 0];
  private pj = [0, 0];
  skin: SkinDraw[] = [];
  skinPipes: { main: GPURenderPipeline; shadow: GPURenderPipeline; refl: GPURenderPipeline }[] = [];
  vp = m4();
  vpNJ = m4();
  quality = { shadows: true, reflections: true, particles: 1 };
  underDepth = -1;
  prevWater = 0;
  probeBusy = false;
  constructor(g: Gpu) {
    this.g = g;
    this.store = new Store(g);
  }
  get frameLayout() {
    return this.lay.frame;
  }
  get svLayout() {
    return this.lay.sv;
  }
  get formats() {
    return { HDR, VEL, DEP };
  }
  get frameGroup() {
    return this.g0[this.skyIdx];
  }

  async init(world: World, onStep: (f: number) => void) {
    const g = this.g,
      d = g.device,
      { tex, bufs, lay } = this;
    const TX = T.TEXTURE_BINDING,
      CD = T.COPY_DST,
      ST = T.STORAGE_BINDING,
      RA = T.RENDER_ATTACHMENT;
    this.smp = {
      lin: d.createSampler({
        addressModeU: 'repeat',
        addressModeV: 'repeat',
        addressModeW: 'repeat',
        magFilter: 'linear',
        minFilter: 'linear',
        mipmapFilter: 'linear',
        maxAnisotropy: 8,
      }),
      clamp: d.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }),
      cmp: d.createSampler({ magFilter: 'linear', minFilter: 'linear', compare: 'greater-equal' }),
    };
    this.ubo = g.buf(UBO, B.UNIFORM, 'frame');
    this.sv = g.buf(256 * 8, B.UNIFORM, 'views');
    this.lvU = g.buf(64, B.UNIFORM, 'lights');
    bufs.spec = g.buf(STATE * 4, B.STORAGE);
    bufs.tiles = g.buf(this.tileData.byteLength, B.STORAGE);
    bufs.patches = g.buf(this.patchData.byteLength, B.STORAGE);
    bufs.splats = g.buf(4096, B.UNIFORM);
    bufs.pts = g.buf(MAXP * 32, B.STORAGE, 'particles');
    bufs.alive = g.buf(MAXP * 4, B.STORAGE);
    bufs.pargs = g.buf(20, B.STORAGE | B.INDIRECT);
    bufs.emU = g.buf(16 + EMAX * 64, B.UNIFORM);
    bufs.sky = g.buf(112, B.UNIFORM);
    bufs.skyB = g.buf(112, B.UNIFORM);
    bufs.skyC = g.buf(112, B.UNIFORM);
    this.postU = g.buf(256 * 16, B.UNIFORM);
    {
      const mk = (n: number) => {
        const o: number[] = [];
        for (let z = 0; z < n; z++)
          for (let x = 0; x < n; x++) {
            const a = z * (n + 1) + x,
              b = a + 1,
              c = a + n + 1,
              e = c + 1;
            if ((x + z) & 1) o.push(a, c, b, b, c, e);
            else o.push(a, c, e, a, e, b);
          }
        return new Uint16Array(o);
      };
      const w = mk(32),
        t = mk(16);
      bufs.iw = g.buf(w.byteLength, B.INDEX, '', w);
      bufs.it = g.buf(t.byteLength, B.INDEX, '', t);
    }
    // --- fields shared with the simulation
    const map = world.map;
    tex.height = g.tex(TERRAIN_N, TERRAIN_N, 'r32float', TX | CD);
    g.queue.writeTexture({ texture: tex.height }, map.height as Float32Array<ArrayBuffer>, { bytesPerRow: TERRAIN_N * 4 }, [
      TERRAIN_N,
      TERRAIN_N,
    ]);
    tex.aux = g.tex(AUX_N, AUX_N, 'rgba32float', TX | CD);
    g.queue.writeTexture({ texture: tex.aux }, map.aux as Float32Array<ArrayBuffer>, { bytesPerRow: AUX_N * 16 }, [AUX_N, AUX_N]);
    tex.dispA = g.tex(256, 256, 'rgba32float', TX | ST);
    tex.dispB = g.tex(128, 128, 'rgba32float', TX | ST);
    tex.dispC = g.tex(256, 256, 'rgba32float', TX | ST);
    tex.slopeA = g.tex(256, 256, 'rgba16float', TX | ST, { mips: 9 });
    tex.slopeB = g.tex(128, 128, 'rgba16float', TX | ST, { mips: 8 });
    tex.slopeC = g.tex(256, 256, 'rgba16float', TX | ST, { mips: 9 });
    for (const k of ['Fh', 'Fu', 'Fv', 'Ch', 'Cu', 'Cv']) tex['swe' + k] = g.tex(256, 256, 'r32float', TX | CD);
    tex.nF = g.tex(256, 256, 'rgba16float', TX | ST);
    tex.nC = g.tex(256, 256, 'rgba16float', TX | ST);
    tex.foam0 = g.tex(FOAM, FOAM, 'rgba16float', TX | RA);
    tex.foam1 = g.tex(FOAM, FOAM, 'rgba16float', TX | RA);
    tex.shadow = g.tex(SHADOW, SHADOW, DEP, TX | RA, { layers: 3 });
    tex.trans = g.tex(256, 64, 'rgba16float', TX | ST);
    tex.n3 = g.tex(128, 128, 'rgba8unorm', TX | ST, { layers: 128, dim: '3d' });
    for (let i = 0; i < 3; i++) tex['sky' + i] = g.tex(SKYN, SKYN, 'rgba16float', TX | ST, { mips: 11 });
    tex.noise = noiseTex(g);
    tex.albedo = g.device.createTexture({ size: [4, 4, 2], format: 'rgba8unorm', viewFormats: ['rgba8unorm-srgb'], usage: TX | CD });
    tex.normal = g.tex(4, 4, 'rgba8unorm', TX | CD, { layers: 2 });
    tex.lights = g.tex(2, 2, 'rgba8unorm', TX | CD, { layers: 2, dim: '3d' });
    for (let l = 0; l < 2; l++) {
      g.queue.writeTexture({ texture: tex.albedo, origin: [0, 0, l] }, new Uint8Array(64).fill(255), { bytesPerRow: 16 }, [4, 4]);
      g.queue.writeTexture(
        { texture: tex.normal, origin: [0, 0, l] },
        new Uint8Array(64).map((_, i) => [128, 128, 160, 255][i & 3]),
        { bytesPerRow: 16 },
        [4, 4],
      );
    }
    onStep(0.1);
    // --- layouts
    lay.frame = g.layout(['u', 'S', 'S', 'C', 'da', 't', 't', 'f', 't', 'ta', 'ta', 't3', 'u', 't', 't'], VF | C, 'frame');
    lay.ao = g.layout(['d', 't', 'rgba16float'], C);
    lay.water = g.layout(['f', 'f', 'f', 'f', 'f', 't', 't', 't', 't', 't', 't', 't', 'd'], VF, 'water');
    lay.waterP = lay.water;
    lay.s1 = g.layout(['s'], V, 's1');
    lay.sv = g.layout(['du'], V | FR, 'sv');
    lay.inst = g.layout(['s', 's'], V, 'inst');
    lay.empty = g.layout([], VF, 'empty');
    lay.fft = g.layout(['u', 's', 's', 'w', 'rgba32float', 'rgba16float'], C);
    lay.mip = g.layout(['t', 'rgba16float'], C);
    lay.swe = g.layout(['u', 'f', 'f', 'f', 'rgba16float'], C);
    lay.waterMin = g.layout(['f', 'f', 'f', 'f', 'f'], VF);
    lay.foam = g.layout(['t', 'u', 't', 't', 't', 't'], VF);
    lay.sky = g.layout(['u', 't', 'S', 't3', 't', 'rgba16float', 't'], C);
    lay.sky1 = g.layout(['rgba16float', 'rgba8unorm/3d'], C);
    lay.cull = g.layout(['u', 's', 's', 's', 'w', 'w', 'f'], C);
    lay.hz0 = g.layout(['d', 'r32float'], C);
    lay.hz1 = g.layout(['f', 'r32float'], C);
    lay.post = g.layout(['t', 't', 't', 'd', 't', 'du'], VF);
    lay.pc = g.layout(['w', 'u', 'w', 'w'], C);
    lay.pd = g.layout(['s', 's', 'd'], VF);
    this.gEmpty = g.bg(lay.empty, []);
    this.gSV = d.createBindGroup({ layout: lay.sv, entries: [{ binding: 0, resource: { buffer: this.sv, size: 64 } }] });
    // --- pipelines, all compiled up front so nothing stalls later
    const wf = g.mod('common', 'scene', 'waterfn', 'water'),
      tm = g.mod('common', 'scene', 'terrain'),
      mm = g.mod('common', 'scene', 'mesh'),
      pm = g.mod('common', 'scene', 'post'),
      fm = g.mod('common', 'scene', 'waterfn', 'foam'),
      dm = g.mod('common', 'scene', 'particles_draw');
    let done = 0;
    const total = 37;
    const tick = <X>(p: Promise<X>) =>
      p.then(x => {
        onStep(0.1 + 0.8 * (++done / total));
        return x;
      });
    const R = async (
      name: string,
      o: {
        l: GPUBindGroupLayout[];
        m: GPUShaderModule;
        vs: string;
        fs?: string;
        buffers?: GPUVertexBufferLayout[];
        targets?: GPUColorTargetState[];
        depth?: GPUDepthStencilState | null;
        cull?: GPUCullMode;
        topology?: GPUPrimitiveTopology;
        fm?: GPUShaderModule;
      },
    ) => {
      this.pipes[name] = await tick(
        d.createRenderPipelineAsync({
          label: name,
          layout: g.pl(...o.l),
          vertex: { module: o.m, entryPoint: o.vs, buffers: o.buffers ?? [] },
          fragment: o.fs ? { module: o.fm ?? o.m, entryPoint: o.fs, targets: o.targets ?? [] } : undefined,
          primitive: { topology: o.topology ?? 'triangle-list', cullMode: o.cull ?? 'none' },
          depthStencil: o.depth ?? undefined,
        }),
      );
    };
    const D = (write = true, compare: GPUCompareFunction = 'greater'): GPUDepthStencilState => ({
        format: DEP,
        depthWriteEnabled: write,
        depthCompare: compare,
      }),
      SD: GPUDepthStencilState = {
        format: DEP,
        depthWriteEnabled: true,
        depthCompare: 'greater',
        depthBias: -2,
        depthBiasSlopeScale: -2.2,
      },
      MT: GPUColorTargetState[] = [{ format: HDR }, { format: VEL }],
      RT: GPUColorTargetState[] = [{ format: 'rgba16float' }];
    const L4 = [lay.frame, lay.inst, lay.empty, lay.sv],
      TL = [lay.frame, lay.empty, lay.s1, lay.sv];
    const add: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } },
      over: GPUBlendState = {
        color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
        alpha: { srcFactor: 'zero', dstFactor: 'one' },
      },
      medB: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
    const P1 = [lay.frame, lay.post];
    const CP = async (name: string, l: GPUBindGroupLayout[], m: GPUShaderModule, e: string) => {
      this.cp[name] = await tick(g.compute(g.pl(...l), m, e));
    };
    const ff = g.mod('fft'),
      sk = g.mod('common', 'sky'),
      hz = g.mod('hiz'),
      pc = g.mod('common', 'scene', 'particles'),
      ao = g.mod('common', 'scene', 'ao');
    await Promise.all([
      R('water', { l: [lay.frame, lay.water, lay.s1, lay.sv], m: wf, vs: 'vs', fs: 'fs', targets: MT, depth: D() }),
      R('probe', {
        l: [lay.frame, lay.water, lay.s1, lay.sv],
        m: wf,
        vs: 'vsProbe',
        fs: 'fsProbe',
        targets: [{ format: 'rgba32float' }],
        depth: D(),
      }),
      R('terrain', { l: TL, m: tm, vs: 'vs', fs: 'fs', targets: MT, depth: D(), cull: 'back' }),
      R('terrainShadow', { l: TL, m: tm, vs: 'vsShadow', depth: SD }),
      R('terrainRefl', { l: TL, m: tm, vs: 'vsRefl', fs: 'fsRefl', targets: RT, depth: D() }),
      R('mesh', { l: L4, m: mm, vs: 'vs', fs: 'fs', buffers: VERTEX, targets: MT, depth: D(), cull: 'back' }),
      R('meshMask', { l: L4, m: mm, vs: 'vs', fs: 'fsMask', buffers: VERTEX, targets: MT, depth: D() }),
      R('meshShadow', { l: L4, m: mm, vs: 'vsShadow', buffers: VERTEX, depth: SD }),
      R('meshShadowMask', { l: L4, m: mm, vs: 'vsShadow', fs: 'fsShadowMask', buffers: VERTEX, targets: [], depth: SD }),
      R('meshRefl', { l: L4, m: mm, vs: 'vsRefl', fs: 'fsRefl', buffers: VERTEX, targets: RT, depth: D(), cull: 'front' }),
      R('meshReflMask', { l: L4, m: mm, vs: 'vsRefl', fs: 'fsRefl', buffers: VERTEX, targets: RT, depth: D() }),
      R('foam', { l: [lay.frame, lay.waterMin, lay.foam], m: fm, vs: 'vs', fs: 'fs', targets: RT }),
      R('splat', {
        l: [lay.frame, lay.waterMin, lay.foam],
        m: fm,
        vs: 'vsSplat',
        fs: 'fsSplat',
        targets: [{ format: 'rgba16float', blend: add }],
        topology: 'triangle-strip',
      }),
      R('sky', {
        l: P1,
        m: pm,
        vs: 'vs',
        fs: 'fsSky',
        targets: [{ format: HDR }, { format: VEL, writeMask: 0 }],
        depth: { format: DEP, depthWriteEnabled: false, depthCompare: 'equal' },
      }),
      R('medium', { l: P1, m: pm, vs: 'vs', fs: 'fsMedium', targets: RT }),
      R('mediumUp', { l: P1, m: pm, vs: 'vs', fs: 'fsCopy', targets: [{ format: HDR, blend: medB }] }),
      R('taa', { l: P1, m: pm, vs: 'vs', fs: 'fsTaa', targets: RT }),
      R('down', { l: P1, m: pm, vs: 'vs', fs: 'fsDown', targets: [{ format: HDR }] }),
      R('up', { l: P1, m: pm, vs: 'vs', fs: 'fsUp', targets: [{ format: HDR, blend: add }] }),
      R('final', { l: P1, m: pm, vs: 'vs', fs: 'fsFinal', targets: [{ format: g.format }] }),
      R('particles', {
        l: [lay.frame, lay.pd],
        m: dm,
        vs: 'vs',
        fs: 'fs',
        targets: [
          { format: HDR, blend: over },
          { format: VEL, writeMask: 0 },
        ],
        depth: D(false),
        topology: 'triangle-strip',
      }),
      CP('evolve', [lay.fft], ff, 'evolve'),
      CP('fft', [lay.fft], ff, 'fft'),
      CP('merge', [lay.fft], ff, 'merge'),
      CP('mip', [lay.mip], g.mod('mip'), 'main'),
      CP('swe', [lay.swe], g.mod('swenorm'), 'main'),
      CP('trans', [lay.empty, lay.sky1], sk, 'trans'),
      CP('noise3', [lay.empty, lay.sky1], sk, 'noise3'),
      CP('skyc', [lay.sky], sk, 'sky'),
      CP('cull', [lay.cull], g.mod('cull'), 'main'),
      CP('hz0', [lay.hz0], hz, 'first'),
      CP('hz1', [lay.empty, lay.hz1], hz, 'next'),
      CP('pEmit', [lay.frame, lay.pc], pc, 'emit'),
      CP('pUpdate', [lay.frame, lay.pc], pc, 'update'),
      CP('aoTrace', [lay.frame, lay.ao], ao, 'trace'),
      CP('aoBlur', [lay.frame, lay.ao], ao, 'blur'),
      R('dof', { l: P1, m: pm, vs: 'vs', fs: 'fsDof', targets: RT }),
    ]);
    // --- fixed bind groups
    this.group0();
    CASCADES.forEach((c, i) => {
      const n = c.N,
        k = 'ABC'[i],
        ph = g.buf(n * n * 4, B.STORAGE),
        data = g.buf(n * n * 16, B.STORAGE),
        us = [0, 1].map(s => {
          const b = g.buf(32, B.UNIFORM);
          g.queue.writeBuffer(b, 0, new Uint32Array([n, s, i === 2 ? 1 : 0, 0]));
          g.queue.writeBuffer(b, 16, new Float32Array([c.L, c.kMin, c.kMax, 0]));
          return b;
        });
      bufs['ph' + i] = ph;
      bufs['fu' + i] = us[0];
      bufs['fv' + i] = us[1];
      const sl = tex['slope' + k];
      this.gFft.push({
        n,
        st: us.map(u => g.bg(lay.fft, [u, ph, bufs.spec, data, tex['disp' + k], sl.createView({ baseMipLevel: 0, mipLevelCount: 1 })])),
        mips: this.mipGroups(sl),
      });
    });
    for (const k of ['F', 'C']) {
      const u = g.buf(48, B.UNIFORM);
      bufs['su' + k] = u;
      this.gTile['swe' + k] = g.bg(lay.swe, [u, tex['swe' + k + 'h'], tex['swe' + k + 'u'], tex['swe' + k + 'v'], tex['n' + k]]);
    }
    this.gWs = g.bg(lay.waterMin, [tex.dispA, tex.dispB, tex.aux, tex.sweFh, tex.sweCh]);
    for (let i = 0; i < 2; i++) this.gFoam.push(g.bg(lay.foam, [tex['foam' + i], bufs.splats, tex.slopeA, tex.slopeB, tex.nF, tex.nC]));
    this.gTile.water = g.bg(lay.s1, [bufs.tiles]);
    this.gTile.terrain = g.bg(lay.s1, [bufs.patches]);
    this.gInst = g.bg(lay.inst, [this.store.inst, this.store.prev]);
    this.gPc = g.bg(lay.pc, [bufs.pts, bufs.emU, bufs.alive, bufs.pargs]);
    this.gTile.t1 = g.bg(lay.sky1, [tex.trans, tex.n3]);
    for (let i = 0; i < 3; i++) {
      for (const [k, b] of [
        ['sky', bufs.sky],
        ['skyCopy', bufs.skyB],
        ['skyUp', bufs.skyC],
      ] as const)
        this.gTile[k + i] = g.bg(lay.sky, [
          b,
          tex.trans,
          this.smp.lin,
          tex.n3,
          tex.noise,
          tex['sky' + i].createView({ baseMipLevel: 0, mipLevelCount: 1 }),
          tex['sky' + ((i + 2) % 3)].createView({ baseMipLevel: 0, mipLevelCount: 1 }),
        ]);
      this.skyMips.push(this.mipGroups(tex['sky' + i]));
    }
    {
      const e = d.createCommandEncoder(),
        p = e.beginComputePass();
      p.setBindGroup(0, this.gEmpty);
      p.setBindGroup(1, this.gTile.t1);
      p.setPipeline(this.cp.trans);
      p.dispatchWorkgroups(32, 8);
      p.setPipeline(this.cp.noise3);
      p.dispatchWorkgroups(32, 32, 32);
      p.end();
      g.queue.submit([e.finish()]);
    }
    if (g.timestamps)
      this.q = {
        set: d.createQuerySet({ type: 'timestamp', count: 32 }),
        res: g.buf(256, B.QUERY_RESOLVE | B.COPY_SRC),
        rd: d.createBuffer({ size: 256, usage: B.MAP_READ | B.COPY_DST }),
      };
    this.ready = true;
    onStep(0.95);
  }
  private mipGroups(t: GPUTexture) {
    const o: GPUBindGroup[] = [];
    for (let m = 1; m < t.mipLevelCount; m++)
      o.push(
        this.g.bg(this.lay.mip, [
          t.createView({ baseMipLevel: m - 1, mipLevelCount: 1 }),
          t.createView({ baseMipLevel: m, mipLevelCount: 1 }),
        ]),
      );
    return o;
  }
  private group0() {
    const { tex } = this;
    tex.noShadow ??= this.g.tex(1, 1, DEP, T.TEXTURE_BINDING, { layers: 3 });
    tex.noAO ??= this.g.tex(1, 1, 'rgba16float', T.TEXTURE_BINDING);
    const mk = (sh: GPUTexture, ao: GPUTexture) =>
      [0, 1, 2].map(i =>
        this.g.bg(this.lay.frame, [
          this.ubo,
          this.smp.lin,
          this.smp.clamp,
          this.smp.cmp,
          sh.createView({ dimension: '2d-array' }),
          tex['sky' + ((i + 1) % 3)],
          tex['sky' + ((i + 2) % 3)],
          tex.height,
          tex.noise,
          tex.albedo.createView({ dimension: '2d-array', format: 'rgba8unorm-srgb', usage: T.TEXTURE_BINDING }),
          tex.normal.createView({ dimension: '2d-array' }),
          tex.lights,
          this.lvU,
          tex.slopeC,
          ao,
        ]),
      );
    this.g0 = mk(tex.shadow, tex.ao ?? tex.noAO);
    this.g0s = mk(tex.noShadow, tex.noAO);
    this.bundles = [];
  }
  /** Swap in the real material arrays once they have streamed. */
  setMaterials(albedo: GPUTexture, normal: GPUTexture) {
    this.tex.albedo = albedo;
    this.tex.normal = normal;
    this.group0();
  }
  setLights(t: GPUTexture, org: V3, size: V3) {
    this.tex.lights = t;
    this.lvBox = [...org, 0, 1 / size[0], 1 / size[1], 1 / size[2], 0];
    this.group0();
  }
  moveLights(org: V3) {
    this.lvBox[0] = org[0];
    this.lvBox[1] = org[1];
    this.lvBox[2] = org[2];
  }
  private lvBox = [0, 0, 0, 0, 1, 1, 1, 0];
  lampLevel = 0;
  resetHistory() {
    this.histOk = false;
    this.skyFull = Math.max(this.skyFull, 1);
    this.foamOrg = [1e7, 1e7];
  }

  resize(w: number, h: number) {
    w = Math.max(320, w | 0);
    h = Math.max(200, h | 0);
    if (w === this.W && h === this.H) return;
    this.W = w;
    this.H = h;
    const { g, lay, tex, bufs } = this;
    const TX = T.TEXTURE_BINDING,
      RA = T.RENDER_ATTACHMENT,
      ST = T.STORAGE_BINDING;
    g.canvas.width = w;
    g.canvas.height = h;
    for (const t of this.tg) for (const k of ['col', 'vel', 'dep', 'depC', 'scene', 'med'] as const) t[k].destroy();
    for (const t of [...this.hist, ...this.bloom]) t.destroy();
    this.hz?.destroy();
    this.refl?.destroy();
    const du = { buffer: this.postU, size: 64 };
    this.hist = [0, 1].map(() => g.tex(w, h, 'rgba16float', TX | RA));
    this.bloom = [];
    for (let i = 0; i < 6; i++) this.bloom.push(g.tex(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)), HDR, TX | RA));
    this.hz = g.tex(512, 256, 'r32float', TX | ST, { mips: 8 });
    this.refl = g.tex(w >> 1, h >> 1, 'rgba16float', TX | RA | ST, { mips: 5 });
    tex.reflD?.destroy();
    tex.reflD = g.tex(w >> 1, h >> 1, DEP, RA);
    this.gHzN = [];
    for (let m = 1; m < 8; m++)
      this.gHzN.push(
        g.bg(lay.hz1, [
          this.hz.createView({ baseMipLevel: m - 1, mipLevelCount: 1 }),
          this.hz.createView({ baseMipLevel: m, mipLevelCount: 1 }),
        ]),
      );
    this.gReflM = this.mipGroups(this.refl);
    const n = tex.noise;
    for (const k of ['ao', 'aoRaw', 'dof']) tex[k]?.destroy();
    tex.aoRaw = g.tex(w >> 1, h >> 1, 'rgba16float', TX | ST);
    tex.ao = g.tex(w >> 1, h >> 1, 'rgba16float', TX | ST);
    tex.dof = g.tex(w >> 1, h >> 1, 'rgba16float', TX | RA);
    this.group0();
    this.tg = this.scales.map(s => {
      const rw = Math.round(w * s) & ~1,
        rh = Math.round(h * s) & ~1,
        col = g.tex(rw, rh, HDR, TX | RA | T.COPY_SRC),
        vel = g.tex(rw, rh, VEL, TX | RA),
        dep = g.tex(rw, rh, DEP, TX | RA | T.COPY_SRC),
        depC = g.tex(rw, rh, DEP, TX | RA | T.COPY_DST),
        scene = g.tex(rw, rh, HDR, TX | T.COPY_DST),
        med = g.tex(rw >> 1, rh >> 1, 'rgba16float', TX | RA);
      return {
        w: rw,
        h: rh,
        scale: s,
        col,
        vel,
        dep,
        depC,
        scene,
        med,
        gMed: g.bg(lay.post, [n, n, n, dep, n, du]),
        gCopy: g.bg(lay.post, [med, n, n, depC, n, du]),
        gTaa: [0, 1].map(i => g.bg(lay.post, [col, this.hist[i], vel, dep, n, du])),
        gHz: g.bg(lay.hz0, [dep, this.hz.createView({ baseMipLevel: 0, mipLevelCount: 1 })]),
        gPart: g.bg(lay.pd, [bufs.pts, bufs.alive, depC]),
        gAo: [g.bg(lay.ao, [depC, n, tex.aoRaw]), g.bg(lay.ao, [depC, tex.aoRaw, tex.ao])],
        gDof: [0, 1].map(i => g.bg(lay.post, [n, this.hist[i], n, dep, n, du])),
        gFin: [0, 1].map(i => g.bg(lay.post, [tex.dof, this.hist[i], n, dep, this.bloom[0], du])), // the depth of this scale: another scale's is from whenever it was last used
      };
    });
    this.gWater = this.tg.map(t =>
      [0, 1].map(i =>
        g.bg(lay.water, [
          tex.dispA,
          tex.dispB,
          tex.aux,
          tex.sweFh,
          tex.sweCh,
          tex.slopeA,
          tex.slopeB,
          tex['foam' + i],
          tex.nF,
          tex.nC,
          this.refl,
          t.scene,
          t.depC,
        ]),
      ),
    );
    const dd = this.tg[0].depC;
    this.gDown = [0, 1].map(i => this.bloom.map((_, k) => g.bg(lay.post, [k ? this.bloom[k - 1] : this.hist[i], n, n, dd, n, du])));
    this.gUp = this.bloom.slice(1).map(b => g.bg(lay.post, [b, n, n, dd, n, du]));
    this.gSky = g.bg(lay.post, [n, n, n, dd, n, du]);
    this.gCull = [];
    this.histOk = false;
    const s = this.store;
    for (let v = 0; v < 5; v++) {
      bufs['cv' + v] ??= g.buf(256, B.UNIFORM);
      this.gCull.push(g.bg(lay.cull, [bufs['cv' + v], s.inst, s.meshBuf, s.drawBuf, s.args, s.vis, this.hz]));
    }
  }

  /** Everything the shaders need to know about this instant. */
  private uniforms(v: View, t: Targets) {
    const f = this.f32,
      I = this.i32,
      W = v.world,
      w = W.weather,
      cam = v.cam,
      L = (this.light = skyLight(w.hour, w.sky.cloud, w.sky.dark));
    let o = 0;
    const put = (...a: number[]) => {
        for (const x of a) f[o++] = x;
      },
      mat = (m: M4) => {
        f.set(m, o);
        o += 16;
      };
    const view = m4viewRot(m4(), v.q),
      proj = m4persp(m4(), v.fov, t.w / t.h, 0.1);
    m4mul(this.vpNJ, proj, view);
    const h = (i: number, b: number) => {
      let r = 0,
        x = 1 / b;
      for (let k = i; k > 0; k = Math.floor(k / b), x /= b) r += x * (k % b);
      return r;
    };
    const ji = (this.frame % 16) + 1,
      jx = h(ji, 2) - 0.5,
      jy = h(ji, 3) - 0.5;
    const pj = this.pj;
    proj[8] = (-jx * 2) / t.w;
    proj[9] = (jy * 2) / t.h;
    m4mul(this.vp, proj, view);
    const dc: V3 = [cam[0] - this.prevCam[0], cam[1] - this.prevCam[1], cam[2] - this.prevCam[2]],
      pv = m4(),
      tr = m4();
    tr[12] = dc[0];
    tr[13] = dc[1];
    tr[14] = dc[2];
    m4mul(pv, this.prevVP, tr);
    mat(this.vp);
    mat(this.vpNJ);
    mat(pv);
    mat(m4inv(m4(), this.vp));
    // shadow cascades: spheres ahead of the eye, snapped to whole texels
    const z = L.dir,
      x = norm(cross([0, 1, 0.01], z)),
      y = cross(z, x),
      fw = qrot(v.q, [0, 0, -1]);
    const sm: M4[] = [];
    CASC.forEach((r, i) => {
      const k = i === 2 ? 0.75 : 0.62,
        c: V3 = [cam[0] + fw[0] * r * k, cam[1] + fw[1] * r * k, cam[2] + fw[2] * r * k],
        tx = (2 * r) / SHADOW,
        lx = Math.round((c[0] * x[0] + c[1] * x[1] + c[2] * x[2]) / tx) * tx - (cam[0] * x[0] + cam[1] * x[1] + cam[2] * x[2]),
        ly = Math.round((c[0] * y[0] + c[1] * y[1] + c[2] * y[2]) / tx) * tx - (cam[0] * y[0] + cam[1] * y[1] + cam[2] * y[2]),
        lz = (c[0] - cam[0]) * z[0] + (c[1] - cam[1]) * z[1] + (c[2] - cam[2]) * z[2];
      const vm = m4();
      vm.set([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -lx, -ly, -lz, 1]);
      const pr = m4ortho(m4(), -r, r, -r, r, -420, r + 60);
      let c2 = m4mul(m4(), pr, vm);
      const old = this.shOld[i],
        due = !old || !this.histOk || i === 0 || (i === 1 ? this.frame % 2 === 0 : this.frame % 4 === 1);
      this.shDue[i] = due;
      // The two far cascades take turns. In between, the older map is read through the matrix it was drawn with, moved by the camera's own travel.
      if (due) this.shOld[i] = { m: c2, cam: [...cam] };
      else {
        const t = m4();
        t[12] = cam[0] - old.cam[0];
        t[13] = cam[1] - old.cam[1];
        t[14] = cam[2] - old.cam[2];
        c2 = m4mul(m4(), old.m, t);
      }
      sm.push(c2);
      const b = m4();
      b[0] = 0.5;
      b[5] = -0.5;
      b[12] = b[13] = 0.5;
      mat(m4mul(m4(), b, c2));
    });
    this.shadowM = sm;
    const S = W.water,
      sky = w.sky,
      time = v.simTime,
      cs = this.waterY(v);
    this.underDepth = cs - cam[1];
    const under = this.underDepth > 0 ? Math.max(0.01, this.underDepth) : 0;
    // the eye opens up where the land shuts out the sky: craters, canyons, the foot of a glacier
    if (this.frame % 6 === 0 || v.cut) {
      let shut = 0;
      for (let i = 0; i < 8; i++) {
        const a = i * 0.7854;
        let hi = 0;
        for (const r of [28, 60, 110, 180])
          hi = Math.max(hi, (W.map.ground(cam[0] + Math.sin(a) * r, cam[2] - Math.cos(a) * r) - cam[1]) / r);
        shut += sat(hi / 0.9) / 8;
      }
      this.shut = shut;
    }
    this.pupil += (this.shut - this.pupil) * (v.cut ? 1 : Math.min(1, v.dt * 1.3));
    // Clear nights are shot like a film's: blue and readable. Neon Harbour and the lava light themselves.
    const lamps = { neon: 0, cinder: 0.45, mangrove: 1.6 }[W.region as string] ?? 1;
    this.moonlit += (lamps - this.moonlit) * (v.cut ? 1 : Math.min(1, v.dt * 0.8));
    const expo =
      exposure(L.elev, sky.dark) *
      (1 + 0.8 * this.moonlit * smooth(0.0, -0.17, L.elev) * (1 - smooth(0.3, 0.7, sky.dark))) *
      (1 + 1.9 * smooth(0.15, 0.7, this.pupil) * smooth(-0.05, 0.2, L.elev) * (1 - 0.8 * sat(Math.max(sky.cloud, sky.fog * 2)))) *
      (under ? lerp(1.15, 2.2, sat(under / 14)) : 1);
    put(...cam, time % 7200, ...dc, v.dt, ...L.dir, L.isSun ? 1 : 0, ...L.col, Math.tan(v.fov / 2), t.w, t.h, 1 / t.w, 1 / t.h);
    const reg = LOOK[W.region === 'sea' ? 'sky' : W.region],
      dens = 0.00015 + sky.fog * 0.0062 + sky.rain * 0.0009 + sky.snow * 0.0011 + sky.ash * 0.0006,
      shafts = reg.shafts * (1 - sky.cloud * 0.7) + 0.05;
    put(
      dens,
      lerp(130, 60, sat(sky.fog)),
      0.0016 + 0.03 * sky.fog + 0.002 * sky.rain,
      shafts * smooth(0.0, 0.12, Math.abs(L.dir[1])),
      1,
      1,
      1,
      this.skyBlend,
    );
    put(Math.sin(w.dir) * w.speed, -Math.cos(w.dir) * w.speed, w.speed, w.gust, time, S.hs, S.swell, S.surf);
    I[o++] = S.fine.ox;
    I[o++] = S.fine.oz;
    I[o++] = S.coarse.ox;
    I[o++] = S.coarse.oz;
    const fx = Math.floor(cam[0] / 0.25) - FOAM / 2,
      fz = Math.floor(cam[2] / 0.25) - FOAM / 2;
    I[o++] = fx;
    I[o++] = fz;
    I[o++] = this.foamOrg[0];
    I[o++] = this.foamOrg[1];
    this.foamOrg = [fx, fz];
    this.wetness += (Math.min(1, sky.rain * 1.3) - this.wetness) * Math.min(1, v.dt * 0.12);
    put(sky.rain, this.wetness, L.night, under, expo, sky.cloud, this.frame % 1024, sky.snow);
    const mss = [0, 0, 0],
      st = this.state;
    for (let i = 0; i < BANDS; i++) {
      const om = bandOmega(i),
        k = (om * om) / 9.81,
        c = k < CASCADES[0].kMax ? 0 : k < CASCADES[1].kMax ? 1 : 2;
      mss[c] += st[i] * k * k * om * 0.09798;
    }
    put(...mss.map(q => Math.min(q, 0.09)), L.isSun ? 0.75 * smooth(1.0, 0.55, sky.cloud) : 0.4);
    put(jx, jy, pj[0], pj[1], ...CASC, 1 / SHADOW);
    this.pj = [jx, jy];
    const wr = this.regionWater(cam[0], cam[2]);
    put(...wr.scatter, (wr.absorb[0] * 0.25 + wr.absorb[1] * 0.4 + wr.absorb[2] * 0.35) * 0.9 + 0.012);
    const fl = w.flash * 1.4;
    put(fl * 0.8, fl * 0.9, fl, fl);
    for (const k of ['cove', 'mangrove', 'neon', 'cinder', 'storm', 'frost', 'sky'] as const) {
      const q = LOOK[k];
      put(q.x, q.z, q.r, q.line, ...q.absorb, k === 'storm' ? this.squall : 0, ...q.scatter, 0, ...q.layers, ...q.tint, q.reef);
    }
    this.g.queue.writeBuffer(this.ubo, 0, f, 0, o);
    this.prevVP.set(this.vpNJ);
    this.prevCam = [...cam];
    this.g.queue.writeBuffer(
      this.lvU,
      0,
      new Float32Array([
        ...this.lvBox.slice(0, 7),
        this.lampLevel * (0.03 + 0.97 * L.night),
        ...this.rig.p.map((q, i) => q - cam[i]),
        this.rig.on ? RIG * L.night : 0,
        ...this.rig.f,
        this.flash * L.night,
      ]),
    );
  }
  /** The player's craft, for its headlamp. */
  /** The flash of a photograph, 0 to 1. It only shows at night. */
  flash = 0;
  rig: { p: V3; f: V3; on: boolean } = { p: [0, 0, 0], f: [0, 0, -1], on: false };
  occlude = true;
  private grade = { warm: 0.6, sat: 1, punch: 0.25 };
  private shadowM: M4[] = [];
  private shOld: { m: M4; cam: V3 }[] = [];
  private shDue = [true, true, true];
  skyBlend = 0;
  /** The storm that shuts Storm Shelf: 1 stands, 0 gone. */
  squall = 0;
  private shut = 0;
  private pupil = 0;
  private moonlit = 1;
  private wetness = 0;
  private waterY(v: View) {
    if (v.cam[1] > 8) return -99;
    return v.world.water.height(v.cam[0], v.cam[2], 5);
  }
  regionWater(x: number, z: number) {
    let s = 0.22;
    const a = LOOK.sky.absorb.map(q => q * s),
      c = LOOK.sky.scatter.map(q => q * s);
    for (const k of ['cove', 'mangrove', 'neon', 'cinder', 'storm', 'frost'] as const) {
      const q = LOOK[k],
        w = smooth(q.r * 1.35, q.r * 0.75, Math.hypot(x - q.x, z - q.z)) * 3;
      s += w;
      for (let i = 0; i < 3; i++) {
        a[i] += q.absorb[i] * w;
        c[i] += q.scatter[i] * w;
      }
    }
    return { absorb: a.map(q => q / s), scatter: c.map(q => q / s) as V3 };
  }

  private ocean(e: GPUCommandEncoder, W: World, time: number, ts?: GPUComputePassTimestampWrites) {
    const q = this.g.queue,
      oc = W.water.ocean,
      { bufs, tex } = this;
    if (this.oceanSeed !== oc.seedVersion) {
      this.oceanSeed = oc.seedVersion;
      oc.phases.forEach((p, i) => q.writeBuffer(bufs['ph' + i], 0, p as Float32Array<ArrayBuffer>));
    }
    oc.gpuState(this.state);
    q.writeBuffer(bufs.spec, 0, this.state);
    const t = new Float32Array([time]);
    for (let i = 0; i < 3; i++) {
      q.writeBuffer(bufs['fu' + i], 28, t);
      q.writeBuffer(bufs['fv' + i], 28, t);
    }
    const fresh: string[] = [],
      up = (k: 'F' | 'C', s: World['water']['fine']) => {
        if (this.sweRev[k] === s.rev) return;
        this.sweRev[k] = s.rev;
        fresh.push(k);
        const L = { bytesPerRow: 1024 },
          z = [256, 256];
        q.writeTexture({ texture: tex['swe' + k + 'h'] }, s.h as Float32Array<ArrayBuffer>, L, z);
        q.writeTexture({ texture: tex['swe' + k + 'u'] }, s.u as Float32Array<ArrayBuffer>, L, z);
        q.writeTexture({ texture: tex['swe' + k + 'v'] }, s.v as Float32Array<ArrayBuffer>, L, z);
        const u = new ArrayBuffer(48);
        new Int32Array(u).set([s.ox, s.oz]);
        new Float32Array(u)[4] = s.c.dx;
        q.writeBuffer(bufs['su' + k], 0, u);
      };
    up('F', W.water.fine);
    up('C', W.water.coarse);
    const p = e.beginComputePass(ts ? { timestampWrites: ts } : undefined);
    p.setPipeline(this.cp.evolve);
    for (const c of this.gFft) {
      p.setBindGroup(0, c.st[0]);
      p.dispatchWorkgroups(c.n / 8, c.n / 8);
    }
    p.setPipeline(this.cp.fft);
    for (const s of [0, 1])
      for (const c of this.gFft) {
        p.setBindGroup(0, c.st[s]);
        p.dispatchWorkgroups(c.n);
      }
    p.setPipeline(this.cp.merge);
    for (const c of this.gFft) {
      p.setBindGroup(0, c.st[0]);
      p.dispatchWorkgroups(c.n / 8, c.n / 8);
    }
    p.setPipeline(this.cp.mip);
    for (const c of this.gFft)
      c.mips.forEach((b, i) => {
        const s = Math.max(1, c.n >> (i + 1));
        p.setBindGroup(0, b);
        p.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8));
      });
    p.setPipeline(this.cp.swe);
    for (const k of fresh) {
      p.setBindGroup(0, this.gTile['swe' + k]);
      p.dispatchWorkgroups(32, 32);
    }
    return p;
  }
  private skyStep(p: GPUComputePassEncoder, v: View) {
    const w = v.world.weather,
      L = this.light,
      u = new Float32Array(28),
      U = new Uint32Array(u.buffer),
      side = SKYN / TILE,
      N = side * side;
    const t = v.simTime;
    u.set([
      ...L.sun,
      L.sunI,
      ...L.moon,
      L.moonI,
      v.cam[0],
      Math.max(v.cam[1], 0) * 0.5,
      v.cam[2],
      0,
      w.sky.cloud,
      w.sky.dark,
      1 + w.sky.dark * 0.5,
      t,
      Math.sin(w.dir) * 0 + t * 7.5,
      t * 3.1,
      w.flash,
      (this.skySeed = (this.skySeed + (this.skyTile === 0 ? 1 : 0)) % 64),
    ]);
    u.set([-1800, -450, 0.42, 0], 24);
    const run = (tile: number, n: number) => {
      const x = tile % side,
        y = Math.floor(tile / side);
      U[20] = x * TILE;
      U[21] = y * TILE;
      return n;
    };
    // a jump in time, weather or place (a cut, fast travel) redraws the sky at once instead of tile by tile
    const at = this.skyAt,
      dh = Math.abs(((w.hour - at[0] + 36) % 24) - 12);
    if (dh > 0.2 || Math.abs(w.sky.cloud - at[1]) > 0.12 || Math.hypot(v.cam[0] - at[2], v.cam[2] - at[3]) > 700)
      this.skyFull = Math.max(this.skyFull, 1);
    at[0] = w.hour;
    at[1] = w.sky.cloud;
    at[2] = v.cam[0];
    at[3] = v.cam[2];
    p.setPipeline(this.cp.skyc);
    if (this.skyFull > 0) {
      // While loading the whole map is marched. After a jump there is no time for that (0.7 s of GPU in a storm): one ray in 28 stands in, blown up, and the tiles sharpen them.
      const quick = this.skyFull === 1,
        put = (b: GPUBuffer, mode: number) => {
          U[20] = U[21] = U[22] = 0;
          U[23] = mode;
          this.g.queue.writeBuffer(b, 0, u);
        },
        draw = (group: string, n: number) => {
          p.setPipeline(this.cp.skyc);
          p.setBindGroup(0, this.gTile[group]);
          p.dispatchWorkgroups(n / 8, n / 8);
        };
      this.skyFull = 0;
      put(this.bufs.sky, quick ? 2 : 0);
      put(this.bufs.skyB, 1);
      put(this.bufs.skyC, 3);
      if (quick) {
        draw('sky1', QUICK);
        draw('skyUp2', SKYN);
        draw('skyCopy0', SKYN);
        draw('skyCopy1', SKYN);
      } else for (const n of ['sky0', 'skyCopy1', 'skyCopy2']) draw(n, SKYN);
      p.setPipeline(this.cp.mip);
      for (const q of this.skyMips)
        q.forEach((b, m) => {
          const s = SKYN >> (m + 1);
          p.setBindGroup(0, b);
          p.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8));
        });
      this.skyRaw = quick;
      this.skyTile = 0;
      this.skyBlend = 0;
      return;
    }
    U[22] = this.skyRaw ? 0 : 1; // nothing of the blown-up sky is worth keeping
    if (this.skyTile < N) {
      const n = this.skyRaw ? 2 : 1;
      run(this.skyTile, 1);
      this.skyTile += n;
      this.g.queue.writeBuffer(this.bufs.sky, 0, u);
      p.setBindGroup(0, this.gTile['sky' + this.skyIdx]);
      p.dispatchWorkgroups((n * TILE) / 8, TILE / 8);
    } else {
      this.skyRaw = false;
      p.setPipeline(this.cp.mip);
      this.skyMips[this.skyIdx].forEach((b, m) => {
        const s = SKYN >> (m + 1);
        p.setBindGroup(0, b);
        p.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8));
      });
      this.skyTile = 0;
      this.skySwap = true;
    }
    this.skyBlend = this.skyTile / N;
  }
  private skySwap = false;
  private skyAt = [99, 0, 0, 0];
  private skySeed = 0;

  render(v: View) {
    const { g, bufs, pipes, lay, tex } = this,
      d = g.device,
      q = g.queue;
    void lay;
    if (!this.tg.length) return;
    if (this.skySwap) {
      this.skySwap = false;
      this.skyIdx = (this.skyIdx + 1) % 3;
      this.skyBlend = 0;
    }
    const t = this.tg[this.scaleIdx],
      st = this.store,
      G = this.grade;
    {
      const want = LOOK[v.world.region === 'sea' ? 'sky' : v.world.region].grade,
        k = v.cut ? 1 : Math.min(1, v.dt * 0.8);
      for (const q of ['warm', 'sat', 'punch'] as const) G[q] += (want[q] - G[q]) * k;
    }
    if (v.cut) this.histOk = false;
    this.frame++;
    this.uniforms(v, t);
    st.sync();
    const G0 = this.g0[this.skyIdx],
      cam = v.cam,
      W = v.world;
    // --- views
    const mir = m4();
    mir[5] = -1;
    mir[13] = -2 * cam[1];
    const rvp = m4mul(m4(), this.vpNJ, mir),
      views: M4[] = [this.vp, ...this.shadowM, rvp];
    views.slice(1).forEach((m, i) => q.writeBuffer(this.sv, i * 256, m as Float32Array<ArrayBuffer>));
    const planes = views.map((m, i) => {
      const p = new Float32Array(24);
      frustum(m, p, i > 0 && i < 4);
      return p;
    });
    const under = this.underDepth > 0,
      doRefl = this.quality.reflections && !under;
    const lodK = Math.tan(v.fov / 2) / Math.tan(0.52);
    views.forEach((m, i) => {
      const a = new Float32Array(56),
        u = new Uint32Array(a.buffer);
      a.set(planes[i], 0);
      a.set([...cam, 0], 24);
      a.set(
        i === 0
          ? [lodK, 6000, 0.0022, this.histOk && this.occlude ? 1 : 0]
          : i === 4
            ? [2.6, 1500, 0.012, 0]
            : [i === 3 ? 2.4 : 1.25, [90, 240, 900][i - 1], [0.004, 0.01, 0.018][i - 1], i === 3 ? 2 : 2],
        28,
      );
      if (i === 4) a[31] = 3;
      a.set(this.vpNJ, 32);
      a.set([512, 256, 0.5 / (Math.tan(v.fov / 2) * (t.w / t.h)), 8], 48);
      a[27] = t.w / t.h;
      u.set([st.nInst, i * MAX_DRAWS, st.visBase[i] ?? 0, 0], 52);
      q.writeBuffer(bufs['cv' + i], 0, a);
    });
    let nW = 0;
    {
      const S = 16384,
        bx = Math.floor(cam[0] / S - 0.5) * S,
        bz = Math.floor(cam[2] / S - 0.5) * S;
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++)
          nW = quadtree(this.tileData, cam[0], cam[2], cam[1], bx + a * S, bz + b * S, S, 8, planes[0], -9, 11, nW);
    }
    q.writeBuffer(bufs.tiles, 0, this.tileData, 0, nW * 4);
    const o0 = -HALF + 1.25;
    let nP = quadtree(this.patchData, cam[0], cam[2], cam[1], o0, o0, MAP, 40, planes[0], -62, 260, 0);
    const nMain = nP;
    const shR: [number, number][] = [];
    for (let i = 0; i < 3; i++) {
      const a = nP;
      nP = quadtree(this.patchData, cam[0], cam[2], cam[1], o0, o0, MAP, 40, planes[i + 1], -12, 260, nP);
      shR.push([a, nP - a]);
    }
    const rA = nP;
    nP = quadtree(this.patchData, cam[0], cam[2], cam[1], o0, o0, MAP, 40, planes[4], -4, 260, nP);
    q.writeBuffer(bufs.patches, 0, this.patchData, 0, nP * 4);
    {
      const n = Math.min(256, v.splats.length / 4),
        a = new Float32Array(1024);
      a.set(v.splats.slice(0, n * 4));
      q.writeBuffer(bufs.splats, 0, a, 0, Math.max(4, n * 4));
    }
    // --- particles to birth
    let born = 0;
    {
      const a = this.emF,
        u = this.emN;
      let n = 0;
      for (const e of v.emitters) {
        const c = Math.min(Math.round(e.n * this.quality.particles), 24000);
        if (c < 1 || n >= EMAX) continue;
        const slow = e.kind === 3 || e.kind === 4 || e.kind === 5 || e.kind === 7 ? 1 : 0;
        const o = 4 + n * 16;
        a.set([...e.p, e.r, ...e.v, e.spread, e.size, e.life, 0, e.kind], o);
        u[o + 12] = born;
        u[o + 13] = c;
        u[o + 14] = this.sprayHead[slow];
        u[o + 15] = slow;
        this.sprayHead[slow] = (this.sprayHead[slow] + c) % (slow ? 32768 : 229376);
        born += c;
        n++;
      }
      u[1] = born;
      u[2] = n;
      q.writeBuffer(bufs.emU, 0, a, 0, 4 + n * 16);
      q.writeBuffer(bufs.pargs, 0, new Uint32Array([4, 0, 0, 0, 0]));
      this.born = born;
    }
    const e = d.createCommandEncoder(),
      Q = this.q,
      ts = (a: number, b: number) => (Q ? { querySet: Q.set, beginningOfPassWriteIndex: a, endOfPassWriteIndex: b } : undefined);
    e.copyBufferToBuffer(st.argsTpl, 0, st.args, 0, MAX_DRAWS * 20 * 5);
    const cp = this.ocean(e, W, v.simTime, ts(0, 1));
    this.skyStep(cp, v);
    if (this.histOk) {
      cp.setPipeline(this.cp.hz0);
      cp.setBindGroup(0, this.tg[this.lastScale].gHz);
      cp.dispatchWorkgroups(64, 32);
      cp.setPipeline(this.cp.hz1);
      cp.setBindGroup(0, this.gEmpty);
      this.gHzN.forEach((b, i) => {
        cp.setBindGroup(1, b);
        cp.dispatchWorkgroups(Math.max(1, 64 >> (i + 1)), Math.max(1, 32 >> (i + 1)));
      });
    }
    cp.setPipeline(this.cp.cull);
    for (let i = 0; i < 5; i++) {
      if ((i === 4 && !doRefl) || (i > 0 && i < 4 && !this.shDue[i - 1])) continue;
      cp.setBindGroup(0, this.gCull[i]);
      cp.dispatchWorkgroups(Math.ceil(st.nInst / 64));
    }
    cp.setBindGroup(0, G0);
    cp.setBindGroup(1, this.gPc);
    if (born) {
      cp.setPipeline(this.cp.pEmit);
      cp.dispatchWorkgroups(Math.ceil(born / 64));
    }
    cp.setPipeline(this.cp.pUpdate);
    cp.dispatchWorkgroups(MAXP / 64);
    cp.end();
    this.lastScale = this.scaleIdx;
    const B0 = this.bundle();
    const terr = (p: GPURenderPassEncoder, name: string, off: number, a: number, n: number) => {
      if (!n) return;
      p.setPipeline(pipes[name]);
      p.setBindGroup(0, name === 'terrainShadow' ? this.g0s[this.skyIdx] : G0);
      p.setBindGroup(1, this.gEmpty);
      p.setBindGroup(2, this.gTile.terrain);
      p.setBindGroup(3, this.gSV, [off]);
      p.setIndexBuffer(bufs.it, 'uint16');
      p.drawIndexed(1536, n, 0, 0, a);
    };
    {
      const n = v.splats.length / 4,
        p = e.beginRenderPass({
          colorAttachments: [
            { view: tex['foam' + (1 - this.foamFlip)].createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] },
          ],
          timestampWrites: ts(2, 3),
        });
      p.setBindGroup(0, G0);
      p.setBindGroup(1, this.gWs);
      p.setBindGroup(2, this.gFoam[this.foamFlip]);
      p.setPipeline(pipes.foam);
      p.draw(3);
      if (n) {
        p.setPipeline(pipes.splat);
        p.draw(4, Math.min(n, 256) * 4);
      }
      p.end();
      this.foamFlip = 1 - this.foamFlip;
    }
    for (let i = 0; i < 3; i++) {
      if (!this.shDue[i]) continue;
      const p = e.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: tex.shadow.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }),
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
          depthClearValue: 0,
        },
        timestampWrites: i === 0 ? ts(4, 5) : i === 1 ? ts(6, 7) : ts(8, 9),
      });
      if (this.quality.shadows) {
        terr(p, 'terrainShadow', i * 256, ...shR[i]);
        p.executeBundles([B0[1 + i]]);
        if (i < 2) this.drawSkin(p, 'shadow', i * 256, this.g0s[this.skyIdx]);
      }
      p.end();
    }
    if (doRefl) {
      const p = e.beginRenderPass({
        colorAttachments: [
          {
            view: this.refl.createView({ baseMipLevel: 0, mipLevelCount: 1 }),
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: [0, 0, 0, 0],
          },
        ],
        depthStencilAttachment: { view: tex.reflD.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 },
        timestampWrites: ts(10, 11),
      });
      terr(p, 'terrainRefl', 768, rA, nP - rA);
      p.executeBundles([B0[4]]);
      this.drawSkin(p, 'refl', 768, G0);
      p.end();
      const c = e.beginComputePass();
      c.setPipeline(this.cp.mip);
      this.gReflM.forEach((b, i) => {
        c.setBindGroup(0, b);
        c.dispatchWorkgroups(Math.ceil((this.W >> (i + 2)) / 8), Math.ceil((this.H >> (i + 2)) / 8));
      });
      c.end();
    }
    // --- the scene
    {
      const p = e.beginRenderPass({
        colorAttachments: [
          { view: t.col.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] },
          { view: t.vel.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] },
        ],
        depthStencilAttachment: { view: t.dep.createView(), depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 0 },
        timestampWrites: ts(12, 13),
      });
      this.drawSkin(p, 'main', 0, G0);
      p.executeBundles([B0[0]]);
      terr(p, 'terrain', 0, 0, nMain);
      p.setPipeline(pipes.sky);
      p.setBindGroup(0, G0);
      p.setBindGroup(1, this.gSky, [0]);
      p.draw(3);
      p.end();
    }
    e.copyTextureToTexture({ texture: t.dep }, { texture: t.depC }, [t.w, t.h]);
    {
      const c = e.beginComputePass({ timestampWrites: ts(22, 23) });
      c.setBindGroup(0, this.g0s[this.skyIdx]);
      ['aoTrace', 'aoBlur'].forEach((k, i) => {
        c.setPipeline(this.cp[k]);
        c.setBindGroup(1, t.gAo[i]);
        c.dispatchWorkgroups(Math.ceil((this.W >> 1) / 8), Math.ceil((this.H >> 1) / 8));
      });
      c.end();
    }
    e.copyTextureToTexture({ texture: t.col }, { texture: t.scene }, [t.w, t.h]);
    this.post(
      0,
      [this.histOk ? 1 : 0, v.lens, v.blur, v.vignette],
      [v.focus?.[0] ?? 1, v.focus?.[1] ?? 0, this.W, this.H],
      [G.warm, 0, v.sat * G.sat, G.punch],
      [v.bars ?? 0, v.fade ?? 0, 0, 0.011],
    );
    {
      const p = e.beginRenderPass({
        colorAttachments: [
          { view: t.col.createView(), loadOp: 'load', storeOp: 'store' },
          { view: t.vel.createView(), loadOp: 'load', storeOp: 'store' },
        ],
        depthStencilAttachment: { view: t.dep.createView(), depthLoadOp: 'load', depthStoreOp: 'store' },
        timestampWrites: ts(14, 15),
      });
      p.setPipeline(pipes.water);
      p.setBindGroup(0, G0);
      p.setBindGroup(1, this.gWater[this.scaleIdx][this.foamFlip]);
      p.setBindGroup(2, this.gTile.water);
      p.setBindGroup(3, this.gSV, [0]);
      p.setIndexBuffer(bufs.iw, 'uint16');
      p.drawIndexed(6144, nW);
      p.setPipeline(pipes.particles);
      p.setBindGroup(1, t.gPart);
      p.drawIndirect(bufs.pargs, 0);
      p.end();
    }
    if (this.f32[156 + 3 - 0] > -1) {
      const full = (
        view: GPUTextureView,
        pipe: string,
        bg: GPUBindGroup,
        off: number,
        load: GPULoadOp,
        w?: GPURenderPassTimestampWrites,
      ) => {
        const p = e.beginRenderPass({
          colorAttachments: [{ view, loadOp: load, storeOp: 'store', clearValue: [0, 0, 0, 0] }],
          timestampWrites: w,
        });
        p.setPipeline(pipes[pipe]);
        p.setBindGroup(0, G0);
        p.setBindGroup(1, bg, [off]);
        p.draw(3);
        p.end();
      };
      full(t.med.createView(), 'medium', t.gMed, 0, 'clear', ts(16, 17));
      full(t.col.createView(), 'mediumUp', t.gCopy, 0, 'load');
      const A = this.frame & 1;
      full(this.hist[A].createView(), 'taa', t.gTaa[1 - A], 0, 'clear', ts(18, 19));
      this.histOk = true;
      if ((v.focus?.[1] ?? 0) > 0.01) full(tex.dof.createView(), 'dof', t.gDof[A], 0, 'clear');
      for (let i = 0; i < 6; i++) {
        const s = i ? this.bloom[i - 1] : this.hist[A];
        this.post(1 + i, [0, 0, 0, 0], [0, 0, 1 / s.width, 1 / s.height], [i ? 0 : 1, 1, 1, 0]);
        full(this.bloom[i].createView(), 'down', this.gDown[A][i], (1 + i) * 256, 'clear');
      }
      for (let i = 4; i >= 0; i--) {
        const s = this.bloom[i + 1];
        this.post(8 + i, [0, 0, 0, 0], [0, 0, 1 / s.width, 1 / s.height], [0, 0.85, 1, 0]);
        full(this.bloom[i].createView(), 'up', this.gUp[i], (8 + i) * 256, 'load');
      }
      full(g.ctx.getCurrentTexture().createView(), 'final', t.gFin[A], 0, 'clear', ts(20, 21));
    }
    if (Q && !this.queryBusy && this.frame % 4 === 0) {
      e.resolveQuerySet(Q.set, 0, 24, Q.res, 0);
      e.copyBufferToBuffer(Q.res, 0, Q.rd, 0, 192);
      this.queryBusy = true;
      q.submit([e.finish()]);
      void Q.rd
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          const b = new BigUint64Array(Q.rd.getMappedRange().slice(0, 192));
          Q.rd.unmap();
          this.queryBusy = false;
          const n = ['compute', 'foam', 'shadow0', 'shadow1', 'shadow2', 'reflect', 'opaque', 'water', 'medium', 'taa', 'final', 'ao'];
          let lo = b[0],
            hi = b[0];
          n.forEach((k, i) => {
            const ms = Number(b[i * 2 + 1] - b[i * 2]) / 1e6;
            if (ms >= 0 && ms < 200) this.passMs[k] = ms;
            if (b[i * 2 + 1] > hi) hi = b[i * 2 + 1];
            if (b[i * 2] < lo && b[i * 2] > 0n) lo = b[i * 2];
          });
          const tot = Number(b[21] - b[0]) / 1e6;
          if (tot > 0 && tot < 500) this.gpuMs = tot;
        })
        .catch(() => {
          this.queryBusy = false;
        });
    } else q.submit([e.finish()]);
    this.inFlight++;
    const done = () => {
      this.inFlight--;
      this.onDone?.();
    };
    q.onSubmittedWorkDone().then(done, done);
    this.drawn.calls = this.store.draws.length * (doRefl ? 5 : 4) + 20 + this.skin.length * 3;
    this.waterTiles = nW;
    this.patches = nP;
    this.drawn.tris = nW * 2048 + nP * 512 + st.triangles;
  }
  born = 0;
  passMs: Record<string, number> = {};
  private lastScale = 0;
  waterTiles = 0;
  patches = 0;
  private post(i: number, a: number[], b: number[], c: number[], z: number[] = [0, 0, 0, 0]) {
    this.g.queue.writeBuffer(this.postU, i * 256, new Float32Array([...a, ...b, ...c, ...z]));
  }
  private drawSkin(p: GPURenderPassEncoder, k: 'main' | 'shadow' | 'refl', off: number, G0: GPUBindGroup) {
    if (!this.skin.length || !this.skinPipes.length) return;
    p.setBindGroup(0, G0);
    p.setBindGroup(2, this.gEmpty);
    p.setBindGroup(3, this.gSV, [off]);
    for (const s of this.skin) {
      if (k !== 'main' && !s.shadow) continue;
      p.setPipeline(this.skinPipes[s.pipe][k]);
      p.setBindGroup(1, s.bg, [s.off]);
      p.setVertexBuffer(0, s.vb);
      p.setIndexBuffer(s.ib, 'uint32');
      p.drawIndexed(s.count, 1, s.first, s.base);
    }
  }
  private bundle() {
    let c = this.bundles[this.skyIdx];
    if (c && c.v === this.store.version) return c.b;
    const P = this.pipes,
      views: [GPURenderPipeline, GPURenderPipeline][] = [
        [P.mesh, P.meshMask],
        [P.meshShadow, P.meshShadowMask],
        [P.meshShadow, P.meshShadowMask],
        [P.meshShadow, P.meshShadowMask],
        [P.meshRefl, P.meshReflMask],
      ];
    const b = views.map((pp, i) => {
      const e = this.g.device.createRenderBundleEncoder({
        colorFormats: i === 0 ? [HDR, VEL] : i === 4 ? ['rgba16float'] : [],
        depthStencilFormat: DEP,
      });
      e.setBindGroup(0, (i > 0 && i < 4 ? this.g0s : this.g0)[this.skyIdx]);
      e.setBindGroup(1, this.gInst);
      e.setBindGroup(2, this.gEmpty);
      e.setBindGroup(3, this.gSV, [i === 0 ? 0 : (i - 1) * 256]);
      this.store.record(
        e,
        i,
        pp,
        d =>
          i === 0 ||
          (i === 4
            ? (d.lod > 0 || d.mesh.lods.length === 1) && !(d.mesh.flags & 2)
            : !(d.mesh.flags & 1) && (i < 3 || d.lod > 0 || d.mesh.lods.length === 1)),
      );
      return e.finish();
    });
    this.bundles[this.skyIdx] = { v: this.store.version, b };
    return b;
  }

  /** Heights of the drawn water mesh: the real vertex stage, seen from straight above, read back from a float target. */
  async probe(world: World, pts: [number, number][], time: number): Promise<number[]> {
    const { g } = this,
      d = g.device,
      N = 33,
      out: number[] = [];
    const target = g.tex(N, N, 'rgba32float', T.RENDER_ATTACHMENT | T.COPY_SRC),
      dep = g.tex(N, N, DEP, T.RENDER_ATTACHMENT),
      pb = g.buf(256, B.UNIFORM),
      rbs: GPUBuffer[] = [],
      gp = d.createBindGroup({ layout: this.lay.sv, entries: [{ binding: 0, resource: { buffer: pb, size: 64 } }] }),
      tiles = new Float32Array(4 * 1400),
      save = this.f32.slice();
    for (const [x, z] of pts) {
      const R = 0.4;
      this.g.queue.writeBuffer(pb, 0, new Float32Array([x, z, R, 0]));
      let n = 0;
      const S = 1024,
        E = 24;
      for (let i = Math.floor((x - E) / S); i <= Math.floor((x + E) / S); i++)
        for (let j = Math.floor((z - E) / S); j <= Math.floor((z + E) / S); j++)
          n = quadtree(tiles, x, z, 0, i * S, j * S, S, 8, null, 0, 0, n); // the neighbour too: its water may lean across the edge
      g.queue.writeBuffer(this.bufs.tiles, 0, tiles, 0, n * 4);
      this.f32.set([x, 1.5, z, time % 7200], 64 + 48);
      const wo = 64 + 48 + 32;
      void wo;
      const f = this.f32,
        I = this.i32,
        k = this.off;
      f.set([time, world.water.hs, world.water.swell, world.water.surf], k.water);
      I.set([world.water.fine.ox, world.water.fine.oz, world.water.coarse.ox, world.water.coarse.oz], k.water + 4);
      g.queue.writeBuffer(this.ubo, 0, f);
      const e = d.createCommandEncoder();
      if (!rbs.length) this.ocean(e, world, time).end();
      const p = e.beginRenderPass({
        colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [-999, 0, 0, 0] }],
        depthStencilAttachment: { view: dep.createView(), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 },
      });
      p.setPipeline(this.pipes.probe);
      p.setBindGroup(0, this.g0[this.skyIdx]);
      p.setBindGroup(1, this.gWater[this.scaleIdx][this.foamFlip]);
      p.setBindGroup(2, this.gTile.water);
      p.setBindGroup(3, gp, [0]);
      p.setIndexBuffer(this.bufs.iw, 'uint16');
      p.drawIndexed(6144, n);
      p.end();
      const rb = d.createBuffer({ size: 256, usage: B.MAP_READ | B.COPY_DST });
      rbs.push(rb);
      e.copyTextureToBuffer({ texture: target, origin: [16, 16] }, { buffer: rb, bytesPerRow: 256 }, [1, 1]);
      g.queue.submit([e.finish()]);
    }
    this.f32.set(save);
    await Promise.all(rbs.map(b => b.mapAsync(GPUMapMode.READ)));
    for (const b of rbs) {
      out.push(new Float32Array(b.getMappedRange())[0]);
      b.destroy();
    }
    target.destroy();
    dep.destroy();
    pb.destroy();
    return out;
  }
  private off = { water: 64 + 48 + 4 * 8 };
}
/** Tiling value-noise texture: r soft fbm, g finer fbm, b cells, a wispy lace for foam. */
function noiseTex(g: Gpu) {
  const N = 256,
    R = new Rng(4242),
    mk = (cells: number) => {
      const a = new Float32Array(cells * cells).map(() => R.next());
      return (x: number, y: number) => {
        const fx = x * cells,
          fy = y * cells,
          i = Math.floor(fx),
          j = Math.floor(fy);
        let u = fx - i,
          v = fy - j;
        u = u * u * (3 - 2 * u);
        v = v * v * (3 - 2 * v);
        const at = (p: number, q: number) => a[(((q % cells) + cells) % cells) * cells + (((p % cells) + cells) % cells)];
        return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
      };
    };
  const oct = [4, 8, 16, 32, 64, 128].map(mk),
    oc2 = [8, 16, 32, 64, 128].map(mk),
    pts = Array.from({ length: 20 * 20 }, () => [R.next(), R.next()]),
    p2 = Array.from({ length: 11 * 11 }, () => [R.next(), R.next()]);
  const cell = (P: number[][], n: number, x: number, y: number) => {
    const fx = x * n,
      fy = y * n,
      i = Math.floor(fx),
      j = Math.floor(fy);
    let a = 9,
      b = 9;
    for (let p = -1; p <= 1; p++)
      for (let q = -1; q <= 1; q++) {
        const c = P[((((j + q) % n) + n) % n) * n + ((((i + p) % n) + n) % n)],
          dd = Math.hypot(i + p + c[0] - fx, j + q + c[1] - fy);
        if (dd < a) {
          b = a;
          a = dd;
        } else if (dd < b) b = dd;
      }
    return [a, b];
  };
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N;
      let s = 0,
        w = 0,
        a = 1;
      for (const f of oct) {
        s += f(u, v) * a;
        w += a;
        a *= 0.55;
      }
      let s2 = 0,
        w2 = 0;
      a = 1;
      for (const f of oc2) {
        s2 += f(u, v) * a;
        w2 += a;
        a *= 0.65;
      }
      const wx = u + (oct[2](u, v) - 0.5) * 0.05,
        wy = v + (oct[3](u, v) - 0.5) * 0.05,
        c = cell(pts, 20, wx, wy),
        c2 = cell(p2, 11, wx, wy),
        lace = 1 - Math.min(1, Math.min(c[1] - c[0], (c2[1] - c2[0]) * 0.8) * 2.6);
      const o = (y * N + x) * 4;
      const nrm = (q: number) => sat((q - 0.5) * 1.9 + 0.5) * 255;
      d[o] = nrm(s / w);
      d[o + 1] = nrm(s2 / w2);
      d[o + 2] = sat(c[0]) * 255;
      d[o + 3] = sat(lace * 0.8 + (s2 / w2 - 0.5) * 0.8) * 255;
    }
  let lv = d,
    n = N;
  const t = g.tex(N, N, 'rgba8unorm', T.TEXTURE_BINDING | T.COPY_DST, { mips: 9 });
  for (let m = 0; m < 9; m++) {
    g.queue.writeTexture({ texture: t, mipLevel: m }, lv as Uint8Array<ArrayBuffer>, { bytesPerRow: n * 4 }, [n, n]);
    const h = Math.max(1, n >> 1),
      e = new Uint8Array(h * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < h; x++)
        for (let c = 0; c < 4; c++)
          e[(y * h + x) * 4 + c] =
            (lv[(y * 2 * n + x * 2) * 4 + c] +
              lv[(y * 2 * n + ((x * 2 + 1) % n)) * 4 + c] +
              lv[(((y * 2 + 1) % n) * n + x * 2) * 4 + c] +
              lv[(((y * 2 + 1) % n) * n + ((x * 2 + 1) % n)) * 4 + c]) /
            4;
    lv = e;
    n = h;
  }
  return t;
}
void DYN;
