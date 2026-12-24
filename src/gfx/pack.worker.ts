// Unpacks a mesh pack off the main thread: gunzip, undo the byte shuffle and deltas, write 32-byte vertices.
export interface PackMesh {
  n: string;
  c: [number, number, number];
  r: number;
  lo: number[];
  ext: number[];
  lods: ([number, number, number, number] | null)[][];
  d: number[];
  fl: number;
}
export interface PackData {
  url: string;
  v: ArrayBuffer;
  i: ArrayBuffer;
  nv: number;
  ni: number;
  meshes: PackMesh[];
  bytes: number;
}
async function unpack(url: string): Promise<PackData> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  const z = new Uint8Array(await r.arrayBuffer());
  const raw = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const hl = new DataView(raw.buffer).getUint32(0, true),
    H = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl))) as {
      nv: number;
      ni: number;
      styles: number[][];
      meshes: PackMesh[];
      blobs: number[];
    };
  const { nv, ni } = H;
  let o = 4 + hl;
  const B = H.blobs.map(n => {
    const s = raw.subarray(o, o + n);
    o += n;
    return s;
  });
  const v = new ArrayBuffer(nv * 32),
    f = new Float32Array(v),
    u8 = new Uint8Array(v),
    u16 = new Uint16Array(v),
    i = new Uint32Array(ni);
  const [bp, bn, bu, bs, ba, bx, bi] = B,
    pos = new Uint16Array(nv * 3),
    acc = [0, 0, 0];
  for (let k = 0; k < nv; k++)
    for (let a = 0; a < 3; a++) {
      const zz = bp[k + nv * 2 * a] | (bp[k + nv * (2 * a + 1)] << 8);
      acc[a] = (acc[a] + ((zz >> 1) ^ -(zz & 1))) & 65535;
      pos[k * 3 + a] = acc[a];
    }
  for (const m of H.meshes)
    for (const L of m.lods)
      for (const q of L) {
        if (!q) continue;
        for (let k = q[2]; k < q[2] + q[3]; k++) for (let a = 0; a < 3; a++) f[k * 8 + a] = m.lo[a] + (pos[k * 3 + a] / 65535) * m.ext[a];
        let p = 0;
        for (let k = q[0]; k < q[0] + q[1]; k++) {
          const zz = (bi[k] | (bi[k + ni] << 8) | (bi[k + ni * 2] << 16) | (bi[k + ni * 3] << 24)) >>> 0;
          p += (zz >>> 1) ^ -(zz & 1);
          i[k] = p;
        }
      }
  for (let k = 0; k < nv; k++) {
    const w = k * 16 + 6,
      b = k * 32;
    u16[w] = bn[k] | (bn[k + nv] << 8);
    u16[w + 1] = bn[k + nv * 2] | (bn[k + nv * 3] << 8);
    u16[w + 2] = bu[k] | (bu[k + nv] << 8);
    u16[w + 3] = bu[k + nv * 2] | (bu[k + nv * 3] << 8);
    const s = H.styles[bs[k] | (bs[k + nv] << 8)];
    u8[b + 20] = s[1];
    u8[b + 21] = s[2];
    u8[b + 22] = s[3];
    u8[b + 23] = ba[k];
    u8[b + 24] = s[0];
    u8[b + 25] = s[4];
    u8[b + 26] = s[5];
    u8[b + 27] = s[6];
    u8[b + 28] = bx[k];
    u8[b + 29] = bx[k + nv];
    u8[b + 30] = bx[k + nv * 2];
    u8[b + 31] = s[7];
  }
  return { url, v, i: i.buffer as ArrayBuffer, nv, ni, meshes: H.meshes, bytes: z.length };
}
self.onmessage = async (e: MessageEvent<string>) => {
  try {
    const p = await unpack(e.data);
    (self as unknown as Worker).postMessage(p, [p.v, p.i]);
  } catch (x) {
    (self as unknown as Worker).postMessage({ url: e.data, error: String(x) });
  }
};
