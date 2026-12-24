// Streams material images and mesh packs. Decoding happens in a worker; uploads are sliced so no frame stalls.
import type { Gpu } from './gpu.ts';
import type { Store } from './store.ts';
import { MAT_NAMES } from './materials.ts';
import type { PackData } from './pack.worker.ts';
const T = GPUTextureUsage;
export let bytesIn = 0;
export const addBytes = (n: number) => {
  bytesIn += n;
};
export class Packs {
  g: Gpu;
  store: Store;
  private w: Worker[] = [];
  private next = 0;
  private wait = new Map<string, { ok: (p: PackData) => void; no: (e: Error) => void }>();
  private queue: { p: PackData; vo: number; io: number; v: number; i: number; ok: () => void }[] = [];
  loaded = new Set<string>();
  private pending = new Map<string, Promise<void>>();
  constructor(g: Gpu, store: Store) {
    this.g = g;
    this.store = store;
    for (let k = 0; k < 2; k++) {
      const w = new Worker(new URL('./pack.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = e => {
        const d = e.data as PackData & { error?: string },
          q = this.wait.get(d.url);
        if (!q) return;
        this.wait.delete(d.url);
        if (d.error) q.no(new Error(d.error));
        else q.ok(d);
      };
      this.w.push(w);
    }
  }
  load(name: string): Promise<void> {
    let p = this.pending.get(name);
    if (p) return p;
    const url = new URL(`packs/${name}.bin`, document.baseURI).href;
    p = new Promise<PackData>((ok, no) => {
      this.wait.set(url, { ok, no });
      this.w[this.next++ % this.w.length].postMessage(url);
    }).then(
      d =>
        new Promise<void>(ok => {
          bytesIn += d.bytes;
          const a = this.store.alloc(d.nv, d.ni);
          this.queue.push({
            p: d,
            vo: 0,
            io: 0,
            v: a.v,
            i: a.i,
            ok: () => {
              for (const m of d.meshes)
                this.store.addMesh(
                  m.n,
                  m.c,
                  m.r,
                  m.lods.map(L =>
                    L.map((q, k) => q && { firstIndex: a.i + q[0], indexCount: q[1], baseVertex: a.v + q[2], masked: k === 1 }),
                  ),
                  m.d,
                  m.fl,
                );
              this.loaded.add(name);
              ok();
            },
          });
        }),
    );
    this.pending.set(name, p);
    return p;
  }
  /** Call once per frame. Copies up to `budget` bytes to the GPU. */
  pump(budget = 1 << 20) {
    while (budget > 0 && this.queue.length) {
      const q = this.queue[0],
        vb = q.p.v.byteLength,
        ib = q.p.i.byteLength;
      if (q.vo < vb) {
        const n = Math.min(budget, vb - q.vo);
        this.g.queue.writeBuffer(this.store.vb, q.v * 32 + q.vo, q.p.v, q.vo, n);
        q.vo += n;
        budget -= n;
      } else if (q.io < ib) {
        const n = Math.min(budget, ib - q.io);
        this.g.queue.writeBuffer(this.store.ib, q.i * 4 + q.io, q.p.i, q.io, n);
        q.io += n;
        budget -= n;
      } else {
        this.queue.shift();
        q.ok();
        break;
      }
    }
    return this.queue.length;
  }
  get busy() {
    return this.queue.length + this.wait.size;
  }
}
const FILL = /* wgsl */ `
@group(0) @binding(0) var a: texture_2d<f32>; @group(0) @binding(1) var n: texture_2d<f32>; @group(0) @binding(2) var oa: texture_storage_2d<rgba8unorm, write>; @group(0) @binding(3) var on: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn fill(@builtin(global_invocation_id) g: vec3u) { let i = vec2i(g.xy); let s = 1024; textureStore(oa, i, textureLoad(a, i, 0)); textureStore(on, i, vec4f(textureLoad(n, i, 0).r, textureLoad(n, i + vec2i(s, 0), 0).r, textureLoad(n, i + vec2i(0, s), 0).r, textureLoad(n, i + vec2i(s, s), 0).r)); }
fn lin(c: vec3f) -> vec3f { return pow(c, vec3f(2.2)); }
@compute @workgroup_size(8, 8) fn down(@builtin(global_invocation_id) g: vec3u) { let i = vec2i(g.xy) * 2; var s = vec4f(0); var w = 0.0; var m = 0.0; var r = vec4f(0); for (var k = 0; k < 4; k++) { let p = i + vec2i(k & 1, k >> 1); let c = textureLoad(a, p, 0); let q = max(c.a, 0.004); s += vec4f(lin(c.rgb) * q, c.a); w += q; m = max(m, c.a); r += textureLoad(n, p, 0); }
  textureStore(oa, vec2i(g.xy), vec4f(pow(s.rgb / w, vec3f(1.0 / 2.2)), mix(s.a * 0.25, m, 0.32))); textureStore(on, vec2i(g.xy), r * 0.25); }`;
/** Fill both material arrays. Layers arrive in any order; each is usable as soon as it lands. */
export async function loadMaterials(
  g: Gpu,
  onStep: (f: number) => void,
): Promise<{ albedo: GPUTexture; normal: GPUTexture; done: Promise<void> }> {
  const d = g.device,
    N = 1024,
    L = MAT_NAMES.length,
    mips = 11,
    U = T.TEXTURE_BINDING | T.STORAGE_BINDING | T.COPY_DST;
  const albedo = d.createTexture({
      size: [N, N, L],
      format: 'rgba8unorm',
      viewFormats: ['rgba8unorm-srgb'],
      mipLevelCount: mips,
      usage: U,
    }),
    normal = d.createTexture({ size: [N, N, L], format: 'rgba8unorm', mipLevelCount: mips, usage: U });
  const mod = d.createShaderModule({ code: FILL }),
    bl = g.layout(['t', 't', 'rgba8unorm', 'rgba8unorm'], GPUShaderStage.COMPUTE),
    pl = g.pl(bl),
    [fill, down] = await Promise.all([g.compute(pl, mod, 'fill'), g.compute(pl, mod, 'down')]);
  const ta = g.tex(N, N, 'rgba8unorm', T.TEXTURE_BINDING | T.COPY_DST | T.RENDER_ATTACHMENT),
    tn = g.tex(2 * N, 2 * N, 'rgba8unorm', T.TEXTURE_BINDING | T.COPY_DST | T.RENDER_ATTACHMENT);
  const v = (t: GPUTexture, l: number, m: number) =>
    t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
  const get = async (u: string) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(u + ' ' + r.status);
    const b = await r.blob();
    bytesIn += b.size;
    return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  };
  let n = 0,
    i = 0;
  const s2 = (k: number) => String(k).padStart(2, '0');
  const work = async () => {
    while (i < L) {
      const l = i++,
        [a, b] = await Promise.all([get(`tex/a${s2(l)}.webp`), get(`tex/n${s2(l)}.webp`)]);
      g.queue.copyExternalImageToTexture({ source: a }, { texture: ta, premultipliedAlpha: false }, [N, N]);
      g.queue.copyExternalImageToTexture({ source: b }, { texture: tn, premultipliedAlpha: false }, [2 * N, 2 * N]);
      a.close();
      b.close();
      const e = d.createCommandEncoder(),
        p = e.beginComputePass();
      p.setPipeline(fill);
      p.setBindGroup(0, g.bg(bl, [ta, tn, v(albedo, l, 0), v(normal, l, 0)]));
      p.dispatchWorkgroups(N / 8, N / 8);
      p.setPipeline(down);
      for (let m = 1; m < mips; m++) {
        const z = Math.max(1, N >> m);
        p.setBindGroup(0, g.bg(bl, [v(albedo, l, m - 1), v(normal, l, m - 1), v(albedo, l, m), v(normal, l, m)]));
        p.dispatchWorkgroups(Math.ceil(z / 8), Math.ceil(z / 8));
      }
      p.end();
      g.queue.submit([e.finish()]);
      onStep(++n / L);
    }
  };
  const done = Promise.all(Array.from({ length: 6 }, work)).then(() => {
    ta.destroy();
    tn.destroy();
  });
  return { albedo, normal, done };
}
