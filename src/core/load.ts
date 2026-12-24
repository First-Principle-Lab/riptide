// Static files. Everything big is gzip'd at build time with a .bin suffix so that any static host serves it untouched.
export let bytesLoaded = 0;
export async function bytes(url: string): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  bytesLoaded += b.length;
  return b;
}
export async function gunzip(b: Uint8Array): Promise<Uint8Array> {
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(
    await new Response(new Blob([b as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
  );
}
export const unpacked = async (url: string) => gunzip(await bytes(url));
