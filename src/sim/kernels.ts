import { WASM } from './kernels.gen.ts';
interface Exports {
  memory: WebAssembly.Memory;
  alloc(n: number): number;
  swe_step(...a: number[]): void;
  fft_pass(...a: number[]): void;
  transpose(a: number, n: number): void;
}
const bytes = Uint8Array.from(atob(WASM), c => c.charCodeAt(0));
export const K = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports as unknown as Exports;
/** Everything the kernels touch is allocated up front in one growable memory; views are re-made if it grows. */
export class F32 {
  ptr: number;
  n: number;
  private v!: Float32Array;
  constructor(n: number) {
    this.n = n;
    this.ptr = K.alloc(n * 4);
    this.a.fill(0);
  }
  get a() {
    if (!this.v || this.v.buffer !== K.memory.buffer) this.v = new Float32Array(K.memory.buffer, this.ptr, this.n);
    return this.v;
  }
}
