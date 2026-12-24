// Riders on the GPU: skinned meshes, their textures, outfits, and the draw lists for each view.
import type { Gpu } from './gpu.ts';
import type { Renderer, SkinDraw } from './renderer.ts';
import { gunzip } from '../core/load.ts';
import { addBytes } from './assets.ts';
import type { NumArr, V3 } from '../core/math.ts';
import { BONES, type Skeleton } from '../game/skeleton.ts';
const T = GPUTextureUsage;
const UB = 256 * Math.ceil((64 + 24 * 16 + BONES * 48 * 2) / 256);
const MAXR = 24;
interface Piece {
  n: string;
  masked: boolean;
  lods: [number, number][];
}
export interface Look {
  rider: 'girl' | 'boy';
  outfit: number;
  ski?: number;
  pal: number[];
  hair?: number;
  helmet: boolean;
  num: number;
}
/** Colours are sRGB hex. Order: suit A B, shorts A B, gloves A B, vest A B, boots A B, webbing, buckle, inner buckle, shell, lining, peak, disc, spare, spare, spare, accent, second accent, shell stripe. */
export const OUTFITS: { name: string; pieces: string[]; pattern: number; pal: Record<'girl' | 'boy', number[]> }[] = [
  {
    name: 'Spring Suit',
    pattern: 0,
    pieces: ['shorty', 'arms', 'legs', 'hands', 'gloves', 'vest', 'strap', 'boots'],
    pal: {
      girl: [
        0x1c2329, 0x2d5f6b, 0, 0, 0x1a1f24, 0x2b3238, 0xe2502f, 0x1b2126, 0x1b2228, 0xd9d6cc, 0x20262b, 0x14181b, 0xb9bdbf, 0xf0eee8,
        0x171b1f, 0x1b2126, 0xe2502f, 0, 0, 0, 0xc9ccc9, 0x2a3036, 0xe2502f,
      ],
      boy: [
        0x181d24, 0x3a4650, 0, 0, 0x1a1f24, 0x2b3238, 0x1d6f86, 0x191e25, 0x1b2228, 0xd9d6cc, 0x20262b, 0x14181b, 0xb9bdbf, 0xf0eee8,
        0x171b1f, 0x191e25, 0xe07a2c, 0, 0, 0, 0xe07a2c, 0x262c33, 0x1d6f86,
      ],
    },
  },
  {
    name: 'Race Suit',
    pattern: 1,
    pieces: ['race', 'hands', 'gloves', 'vest', 'strap', 'boots'],
    pal: {
      girl: [
        0x15191e, 0xd8d6cf, 0, 0, 0xb5302a, 0x15191e, 0xb5302a, 0x15191e, 0x15191e, 0xe9e6dd, 0x20262b, 0x14181b, 0xb9bdbf, 0xb5302a,
        0x171b1f, 0x15191e, 0xe9e6dd, 0, 0, 0, 0xb5302a, 0xe9e6dd, 0xe9e6dd,
      ],
      boy: [
        0x15191e, 0xd9a520, 0, 0, 0x15191e, 0xd9a520, 0xd9a520, 0x15191e, 0x15191e, 0xe2e0d8, 0x20262b, 0x14181b, 0xb9bdbf, 0xd9a520,
        0x171b1f, 0x15191e, 0x15191e, 0, 0, 0, 0xe2e0d8, 0x15191e, 0x15191e,
      ],
    },
  },
  {
    name: 'Island Session',
    pattern: 2,
    pieces: ['rash', 'shorts', 'legs', 'hands', 'vest', 'strap', 'boots'],
    pal: {
      girl: [
        0xe9e3d4, 0x3f7f86, 0x24566b, 0xd9a24e, 0x1a1f24, 0x20262b, 0x2f7d78, 0x20272c, 0x23282d, 0x2f7d78, 0x20262b, 0x14181b, 0xb9bdbf,
        0xe9e6dd, 0x171b1f, 0x20272c, 0x2f7d78, 0, 0, 0, 0xd98a3c, 0x1b3946, 0xe9e3d4,
      ],
      boy: [
        0xe9e3d4, 0x2f5f93, 0xc2603c, 0xd9b060, 0x1a1f24, 0x20262b, 0x2a4566, 0x20272c, 0x23282d, 0xc2603c, 0x20262b, 0x14181b, 0xb9bdbf,
        0xe9e6dd, 0x171b1f, 0x20272c, 0xc2603c, 0, 0, 0, 0xd98a3c, 0x1c2c40, 0xe9e3d4,
      ],
    },
  },
];
const lin = (c: number) => Math.pow(c / 255, 2.2);
const ROUGH: Record<number, number> = { 13: 0.16, 11: 0.4, 12: 0.35, 15: 0.3, 16: 0.35, 14: 0.85, 10: 0.8 };
const MIP = /* wgsl */ `@group(0) @binding(0) var a: texture_2d<f32>; @group(0) @binding(1) var o: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn down(@builtin(global_invocation_id) g: vec3u) { let i = vec2i(g.xy) * 2; var s = vec4f(0); var w = 0.0; var m = 0.0; for (var k = 0; k < 4; k++) { let c = textureLoad(a, i + vec2i(k & 1, k >> 1), 0); let q = max(c.a, 0.004); s += vec4f(c.rgb * q, c.a); w += q; m = max(m, c.a); } textureStore(o, vec2i(g.xy), vec4f(s.rgb / w, mix(s.a * 0.25, m, 0.4))); }
@compute @workgroup_size(8, 8) fn quad(@builtin(global_invocation_id) g: vec3u) { let i = vec2i(g.xy); let s = vec2i(textureDimensions(a)) / 2; textureStore(o, i, vec4f(textureLoad(a, i, 0).r, textureLoad(a, i + vec2i(s.x, 0), 0).r, textureLoad(a, i + vec2i(0, s.y), 0).r, 1.0)); }`;
class Model {
  name: string;
  skel!: { n: string; p: number; h: V3 }[];
  meta!: { height: number; eye: V3; tip: Record<string, V3>; ball: Record<string, V3>; ground: number };
  pieces = new Map<string, Piece>();
  vb!: GPUBuffer;
  ib!: GPUBuffer;
  tex: GPUTexture[] = [];
  bg!: GPUBindGroup;
  constructor(n: string) {
    this.name = n;
  }
}
export class Riders {
  g: Gpu;
  R: Renderer;
  models: Record<string, Model> = {};
  private u!: GPUBuffer;
  private data = new Float32Array((UB / 4) * MAXR);
  private layout!: GPUBindGroupLayout;
  private used = 0;
  ready = false;
  private hist = new Map<Skeleton, { m: Float32Array; o: V3; f: number }>();
  private frame = 0;
  constructor(g: Gpu, R: Renderer) {
    this.g = g;
    this.R = R;
  }
  async init() {
    const { g, R } = this,
      d = g.device;
    this.u = g.buf(UB * MAXR, GPUBufferUsage.UNIFORM, 'riders');
    this.layout = g.layout(['du', 't', 't', 't', 't'], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, 'rider');
    const m = g.mod('common', 'scene', 'skin'),
      lay = R.lay,
      layout = g.pl(lay.frame, this.layout, lay.empty, lay.sv);
    const buffers: GPUVertexBufferLayout[] = [
      {
        arrayStride: 36,
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x3' },
          { shaderLocation: 1, offset: 12, format: 'snorm16x2' },
          { shaderLocation: 2, offset: 16, format: 'float16x2' },
          { shaderLocation: 3, offset: 20, format: 'uint8x4' },
          { shaderLocation: 4, offset: 24, format: 'unorm8x4' },
          { shaderLocation: 5, offset: 28, format: 'unorm8x4' },
          { shaderLocation: 6, offset: 32, format: 'uint8x4' },
        ],
      },
    ];
    const P = (label: string, vs: string, fs: string | null, targets: GPUTextureFormat[], bias: boolean) =>
      d.createRenderPipelineAsync({
        label,
        layout,
        vertex: { module: m, entryPoint: vs, buffers },
        fragment: fs ? { module: m, entryPoint: fs, targets: targets.map(format => ({ format })) } : undefined,
        primitive: { topology: 'triangle-list', cullMode: 'none' },
        depthStencil: {
          format: 'depth32float',
          depthWriteEnabled: true,
          depthCompare: 'greater',
          ...(bias ? { depthBias: -2, depthBiasSlopeScale: -2.2 } : {}),
        },
      });
    const M: GPUTextureFormat[] = ['rg11b10ufloat', 'rg16float'],
      [a, b, c, e, f, h] = await Promise.all([
        P('skin', 'vs', 'fs', M, false),
        P('skinShadow', 'vsView', null, [], true),
        P('skinRefl', 'vsView', 'fsRefl', ['rgba16float'], false),
        P('hair', 'vs', 'fsMask', M, false),
        P('hairShadow', 'vsView', 'fsShadowMask', [], true),
        P('hairRefl', 'vsView', 'fsReflMask', ['rgba16float'], false),
      ]);
    R.skinPipes = [
      { main: a, shadow: b, refl: c },
      { main: e, shadow: f, refl: h },
    ];
    await Promise.all(['girl', 'boy'].map(n => this.load(n)));
    this.ready = true;
  }
  private async load(n: string) {
    const M = new Model(n),
      { g } = this,
      r = await fetch(`packs/rider-${n}.bin`);
    if (!r.ok) throw new Error('rider ' + r.status);
    const z = new Uint8Array(await r.arrayBuffer());
    addBytes(z.length);
    const raw = await gunzip(z),
      hl = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true),
      H = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl))) as Model['meta'] & {
        nv: number;
        ni: number;
        bones: Model['skel'];
        pieces: Piece[];
      };
    const o = 4 + hl,
      S = 36,
      v = new Uint8Array(H.nv * S);
    for (let b = 0; b < S; b++) {
      const s = o + b * H.nv;
      for (let k = 0, q = b; k < H.nv; k++, q += S) v[q] = raw[s + k];
    }
    const io = o + S * H.nv,
      ix = new Uint32Array(H.ni),
      ni = H.ni;
    let p = 0;
    for (let k = 0; k < ni; k++) {
      const zz = (raw[io + k] | (raw[io + k + ni] << 8) | (raw[io + k + ni * 2] << 16) | (raw[io + k + ni * 3] << 24)) >>> 0;
      p += (zz >>> 1) ^ -(zz & 1);
      ix[k] = p;
    }
    M.vb = g.buf(v.length, GPUBufferUsage.VERTEX, 'rider', v);
    M.ib = g.buf(ix.byteLength, GPUBufferUsage.INDEX, 'rider', ix);
    M.skel = H.bones;
    M.meta = H;
    for (const q of H.pieces) M.pieces.set(q.n, q);
    M.tex = await Promise.all([
      this.image(`tex/rider-${n}-skin.webp`, false, true),
      this.image(`tex/rider-${n}-detail.webp`, true, false),
      this.image(`tex/rider-${n}-face.webp`, false, false),
      this.image(`tex/rider-${n}-hair.webp`, false, false),
    ]);
    M.bg = g.device.createBindGroup({
      layout: this.layout,
      entries: [
        { binding: 0, resource: { buffer: this.u, size: UB } },
        ...M.tex.map((t, i) => ({
          binding: i + 1,
          resource: t.createView(i === 0 ? { format: 'rgba8unorm-srgb', usage: T.TEXTURE_BINDING } : {}),
        })),
      ],
    });
    this.models[n] = M;
  }
  private mip: { p: GPUComputePipeline; q: GPUComputePipeline; l: GPUBindGroupLayout } | null = null;
  private async image(url: string, quad: boolean, srgb: boolean) {
    const { g } = this,
      d = g.device;
    if (!this.mip) {
      const m = d.createShaderModule({ code: MIP }),
        l = g.layout(['t', 'rgba8unorm'], GPUShaderStage.COMPUTE),
        pl = g.pl(l);
      this.mip = {
        l,
        p: d.createComputePipeline({ layout: pl, compute: { module: m, entryPoint: 'down' } }),
        q: d.createComputePipeline({ layout: pl, compute: { module: m, entryPoint: 'quad' } }),
      };
    }
    const r = await fetch(url);
    if (!r.ok) throw new Error(url);
    const b = await r.blob();
    addBytes(b.size);
    const bm = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
      W = bm.width,
      N = quad ? W / 2 : W,
      mips = Math.log2(N) + 1;
    const src = g.tex(W, W, 'rgba8unorm', T.TEXTURE_BINDING | T.COPY_DST | T.RENDER_ATTACHMENT | T.COPY_SRC);
    d.queue.copyExternalImageToTexture({ source: bm }, { texture: src, premultipliedAlpha: false }, [W, W]);
    bm.close();
    const t = d.createTexture({
        size: [N, N],
        format: 'rgba8unorm',
        viewFormats: srgb ? ['rgba8unorm-srgb'] : [],
        mipLevelCount: mips,
        usage: T.TEXTURE_BINDING | T.STORAGE_BINDING | T.COPY_DST,
      }),
      e = d.createCommandEncoder();
    const view = (m: number) => t.createView({ baseMipLevel: m, mipLevelCount: 1 });
    if (!quad) e.copyTextureToTexture({ texture: src }, { texture: t }, [N, N]);
    const c = e.beginComputePass();
    if (quad) {
      c.setPipeline(this.mip.q);
      c.setBindGroup(0, g.bg(this.mip.l, [src, view(0)]));
      c.dispatchWorkgroups(N / 8, N / 8);
    }
    c.setPipeline(this.mip.p);
    for (let m = 1; m < mips; m++) {
      c.setBindGroup(0, g.bg(this.mip.l, [view(m - 1), view(m)]));
      const k = Math.ceil((N >> m) / 8) || 1;
      c.dispatchWorkgroups(k, k);
    }
    c.end();
    d.queue.submit([e.finish()]);
    src.destroy();
    return t;
  }
  begin() {
    this.used = 0;
    this.R.skin.length = 0;
    this.frame++;
    if (this.hist.size > 40) this.hist.clear();
  }
  /** Queue one rider for this frame. `sk` has been posed relative to `org`. */
  draw(sk: Skeleton, look: Look, org: V3, cam: V3, wet: number, flutter: number, portrait = 0) {
    if (!this.ready || this.used >= MAXR) return;
    const M = this.models[look.rider],
      O = OUTFITS[look.outfit % OUTFITS.length],
      i = this.used++,
      D = this.data,
      b = (i * UB) / 4;
    let h = this.hist.get(sk);
    if (!h) {
      h = { m: new Float32Array(BONES * 12), o: [...org], f: -9 };
      this.hist.set(sk, h);
    }
    const fresh = h.f !== this.frame - 1;
    if (fresh) {
      h.m.set(sk.mat);
      h.o = [...org];
    }
    D.set([...org, portrait, ...h.o, flutter, O.pattern, wet, look.num, M.meta.height], b);
    const hc = look.hair ?? (look.rider === 'girl' ? 0x4e3426 : 0x33271f);
    D.set([lin(hc >> 16), lin((hc >> 8) & 255), lin(hc & 255), look.rider === 'girl' ? 1.5 : 1.45], b + 12);
    const pal = look.pal.length ? look.pal : O.pal[look.rider];
    for (let k = 0; k < 24; k++) {
      const c = pal[k] ?? 0;
      D.set([lin(c >> 16), lin((c >> 8) & 255), lin(c & 255), ROUGH[k] ?? 0.6], b + 16 + k * 4);
    }
    D.set([...M.meta.eye, look.rider === 'boy' ? 1 : 0], b + 16 + 92);
    D.set(sk.mat, b + 16 + 96);
    D.set(h.m, b + 16 + 96 + BONES * 12);
    h.m.set(sk.mat);
    h.o = [...org];
    h.f = this.frame;
    const d = Math.hypot(org[0] - cam[0], org[1] + 1 - cam[1], org[2] - cam[2]);
    if (d > 420) return;
    const lod = d < 5.5 ? 0 : d < 22 ? 1 : 2;
    const list = [
      'head',
      'eyes',
      'brow',
      'lash',
      ...O.pieces,
      look.helmet ? 'hairhelmet' : 'hair',
      'tie',
      ...(look.helmet ? ['helmet'] : []),
      ...(lod < 1 ? ['teeth'] : []),
    ];
    for (const n of list) {
      const p = M.pieces.get(n);
      if (!p || (lod === 2 && (n === 'lash' || n === 'brow' || n === 'strap'))) continue;
      const [first, count] = p.lods[lod];
      if (!count) continue;
      const s: SkinDraw = {
        pipe: p.masked ? 1 : 0,
        vb: M.vb,
        ib: M.ib,
        first,
        count,
        base: 0,
        bg: M.bg,
        off: i * UB,
        shadow: !['eyes', 'teeth', 'lash', 'brow', 'strap'].includes(n) && d < 120,
      };
      this.R.skin.push(s);
    }
  }
  end() {
    if (this.used) this.g.queue.writeBuffer(this.u, 0, this.data, 0, (this.used * UB) / 4);
  }
}
export const palOf = (l: Look): NumArr => (l.pal.length ? l.pal : OUTFITS[l.outfit].pal[l.rider]);
