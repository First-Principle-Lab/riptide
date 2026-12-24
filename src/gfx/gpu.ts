// Thin WebGPU layer: device, buffers, textures, shader assembly.
const RAW = import.meta.glob('./wgsl/*.wgsl', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const src = (n: string) => RAW[`./wgsl/${n}.wgsl`];
export class NoWebGpu extends Error {}
export class Gpu {
  device: GPUDevice;
  queue: GPUQueue;
  ctx: GPUCanvasContext;
  format: GPUTextureFormat;
  canvas: HTMLCanvasElement;
  timestamps: boolean;
  adapterName = '';
  lost = false;
  private mods = new Map<string, GPUShaderModule>();
  errors: string[] = [];
  bytes = 0;
  private constructor(d: GPUDevice, canvas: HTMLCanvasElement) {
    this.device = d;
    this.queue = d.queue;
    this.canvas = canvas;
    this.ctx = canvas.getContext('webgpu')!;
    this.format = navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({ device: d, format: this.format, alphaMode: 'opaque' });
    this.timestamps = d.features.has('timestamp-query');
  }
  static async create(canvas: HTMLCanvasElement) {
    if (!navigator.gpu) throw new NoWebGpu('This browser has no WebGPU.');
    const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!ad) throw new NoWebGpu('No WebGPU adapter was found.');
    if (!ad.features.has('rg11b10ufloat-renderable'))
      throw new NoWebGpu('This graphics adapter cannot render to the HDR format the game needs.');
    const want: GPUFeatureName[] = ['rg11b10ufloat-renderable'];
    if (ad.features.has('timestamp-query')) want.push('timestamp-query');
    const L = ad.limits;
    const d = await ad.requestDevice({
      requiredFeatures: want,
      requiredLimits: {
        maxBufferSize: Math.min(L.maxBufferSize, 1 << 28),
        maxStorageBufferBindingSize: Math.min(L.maxStorageBufferBindingSize, 1 << 27),
        maxSampledTexturesPerShaderStage: Math.min(L.maxSampledTexturesPerShaderStage, 32),
        maxStorageBuffersPerShaderStage: Math.min(L.maxStorageBuffersPerShaderStage, 10),
        maxColorAttachmentBytesPerSample: Math.min(L.maxColorAttachmentBytesPerSample, 32),
      },
    });
    const g = new Gpu(d, canvas);
    g.adapterName = [ad.info?.vendor, ad.info?.architecture, ad.info?.description].filter(Boolean).join(' ');
    d.lost.then(i => {
      g.lost = true;
      if (i.reason !== 'destroyed') {
        console.error('GPU device lost: ' + i.message);
        g.onfail?.('The graphics device was lost. Reload the page to carry on; your progress is saved.');
      }
    });
    // Give the memory back the moment the page is left. A browser frees it when it gets round to it, and two quick reloads would fill a 6 GB card with games nobody is playing.
    addEventListener('pagehide', () => d.destroy());
    addEventListener('pageshow', e => e.persisted && location.reload());
    d.addEventListener('uncapturederror', e => {
      const x = (e as GPUUncapturedErrorEvent).error,
        m = x.message;
      if (x instanceof GPUOutOfMemoryError)
        g.onfail?.(
          'The graphics card is out of memory. Close other games, videos or heavy tabs, then reload the page. Your progress is saved.',
        );
      if (g.errors.length < 20) {
        g.errors.push(m);
        console.error('WebGPU: ' + m.slice(0, 1500));
      }
    });
    return g;
  }
  onfail: ((say: string) => void) | null = null;
  buf(size: number, usage: number, label = '', data?: ArrayBufferView) {
    size = (size + 3) & ~3;
    const b = this.device.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST, label });
    if (data) this.queue.writeBuffer(b, 0, data.buffer as ArrayBuffer, data.byteOffset, data.byteLength);
    this.bytes += size;
    return b;
  }
  tex(
    w: number,
    h: number,
    format: GPUTextureFormat,
    usage: number,
    o: { layers?: number; mips?: number; dim?: GPUTextureDimension; label?: string } = {},
  ) {
    return this.device.createTexture({
      size: [w, h, o.layers ?? 1],
      format,
      usage,
      mipLevelCount: o.mips ?? 1,
      dimension: o.dim ?? '2d',
      label: o.label ?? '',
    });
  }
  /** Concatenate WGSL files into one module, cached by name list. */
  mod(...names: string[]) {
    const k = names.join('+');
    let m = this.mods.get(k);
    if (!m) {
      m = this.device.createShaderModule({ label: k, code: names.map(n => src(n)).join('\n') });
      this.mods.set(k, m);
      if (import.meta.env.DEV)
        void m.getCompilationInfo().then(i => {
          for (const q of i.messages) if (q.type === 'error') console.error(`WGSL ${k}:${q.lineNum}:${q.linePos} ${q.message}`);
        });
    }
    return m;
  }
  bg(layout: GPUBindGroupLayout, res: (GPUBindingResource | GPUBuffer | GPUTexture)[], label = '') {
    return this.device.createBindGroup({
      layout,
      label,
      entries: res.map((r, i) => ({
        binding: i,
        resource: r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : r,
      })),
    });
  }
  /** Compact layout description: "u" uniform, "du" dynamic uniform, "s" storage read, "w" storage write, "t" float texture, "f" unfilterable, "d" depth, "da" depth array, "ta" array, "t3" 3d, "S" sampler, "C" comparison sampler, or a storage texture format. */
  layout(kinds: string[], vis: number, label = '') {
    return this.device.createBindGroupLayout({
      label,
      entries: kinds.map((k, i) => {
        const e: GPUBindGroupLayoutEntry = { binding: i, visibility: vis };
        if (k === 'u') e.buffer = { type: 'uniform' };
        else if (k === 'du') e.buffer = { type: 'uniform', hasDynamicOffset: true };
        else if (k === 's') e.buffer = { type: 'read-only-storage' };
        else if (k === 'w') {
          e.buffer = { type: 'storage' };
          e.visibility = GPUShaderStage.COMPUTE;
        } else if (k === 't') e.texture = {};
        else if (k === 'f') e.texture = { sampleType: 'unfilterable-float' };
        else if (k === 'd') e.texture = { sampleType: 'depth' };
        else if (k === 'da') e.texture = { sampleType: 'depth', viewDimension: '2d-array' };
        else if (k === 'ta') e.texture = { viewDimension: '2d-array' };
        else if (k === 't3') e.texture = { viewDimension: '3d' };
        else if (k === 'S') e.sampler = {};
        else if (k === 'C') e.sampler = { type: 'comparison' };
        else {
          const [f, dim] = k.split('/');
          e.visibility = GPUShaderStage.COMPUTE;
          e.storageTexture = {
            format: f as GPUTextureFormat,
            access: 'write-only',
            viewDimension: (dim ?? '2d') as GPUTextureViewDimension,
          };
        }
        return e;
      }),
    });
  }
  pl(...l: GPUBindGroupLayout[]) {
    return this.device.createPipelineLayout({ bindGroupLayouts: l });
  }
  compute(layout: GPUPipelineLayout, m: GPUShaderModule, entryPoint: string) {
    return this.device.createComputePipelineAsync({ layout, compute: { module: m, entryPoint }, label: entryPoint });
  }
}
