// Quadtree tiles for terrain and water. A tile splits when nearer than 2 x its size; vertices slide onto the parent's grid before that (tileMorph in scene.wgsl).
export const SPLIT = 2;
export function quadtree(
  out: Float32Array,
  camX: number,
  camZ: number,
  camY: number,
  x: number,
  z: number,
  size: number,
  min: number,
  planes: Float32Array | null,
  yLo: number,
  yHi: number,
  n = 0,
): number {
  const dx = Math.max(x - camX, 0, camX - x - size),
    dz = Math.max(z - camZ, 0, camZ - z - size),
    h = camY * 0.8,
    d = Math.sqrt(dx * dx + dz * dz + h * h);
  if (planes) {
    const cx = x + size / 2 - camX,
      cz = z + size / 2 - camZ,
      ex = size / 2 + 6,
      ey = (yHi - yLo) / 2,
      cy = (yHi + yLo) / 2 - camY;
    for (let i = 0; i < 5; i++) {
      const a = planes[i * 4],
        b = planes[i * 4 + 1],
        c = planes[i * 4 + 2];
      if (a * cx + b * cy + c * cz + planes[i * 4 + 3] < -(Math.abs(a) * ex + Math.abs(b) * ey + Math.abs(c) * ex)) return n;
    }
  }
  if (size > min && d < SPLIT * size) {
    const s = size / 2;
    n = quadtree(out, camX, camZ, camY, x, z, s, min, planes, yLo, yHi, n);
    n = quadtree(out, camX, camZ, camY, x + s, z, s, min, planes, yLo, yHi, n);
    n = quadtree(out, camX, camZ, camY, x, z + s, s, min, planes, yLo, yHi, n);
    return quadtree(out, camX, camZ, camY, x + s, z + s, s, min, planes, yLo, yHi, n);
  }
  if (n * 4 + 4 > out.length) return n;
  out[n * 4] = x;
  out[n * 4 + 1] = z;
  out[n * 4 + 2] = size;
  out[n * 4 + 3] = 0;
  return n + 1;
}
/** Six inward planes of a camera-relative view-projection matrix (reversed or ordinary depth; the far plane is left open). */
export function frustum(m: ArrayLike<number>, out: Float32Array, ortho = false) {
  const r = (i: number, s: number, j: number) => [
    m[3] * 1 * (j < 0 ? 0 : 1) + s * m[i],
    m[7] * (j < 0 ? 0 : 1) + s * m[4 + i],
    m[11] * (j < 0 ? 0 : 1) + s * m[8 + i],
    m[15] * (j < 0 ? 0 : 1) + s * m[12 + i],
  ];
  const P = [
    r(0, 1, 0),
    r(0, -1, 0),
    r(1, 1, 0),
    r(1, -1, 0),
    ortho ? [m[2], m[6], m[10], m[14]] : r(3, 0, 0),
    ortho ? r(2, -1, 0) : [0, 0, 0, 1e9],
  ];
  P.forEach((p, i) => {
    const l = Math.hypot(p[0], p[1], p[2]) || 1;
    for (let k = 0; k < 4; k++) out[i * 4 + k] = p[k] / l;
  });
}
