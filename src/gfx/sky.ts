// Sun, moon and their light. The sky map is marched on the GPU a tile at a time; the light colour is integrated here with the same air.
import { norm, smooth, sat, lerp, type V3 } from '../core/math.ts';
const bR = [5.802e-6, 13.558e-6, 33.1e-6],
  bO = [0.65e-6, 1.881e-6, 0.085e-6],
  RE = 6.36e6;
export function transmittance(mu: number, h0 = 30): V3 {
  const r = RE + h0;
  if (mu < 0 && r * r * (mu * mu - 1) + RE * RE > 0) return [0, 0, 0];
  const L = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + 6.42e6 ** 2));
  let a = 0,
    m = 0,
    o = 0;
  for (let i = 0; i < 48; i++) {
    const q0 = i / 48,
      q1 = (i + 1) / 48,
      t0 = L * q0 * q0,
      t1 = L * q1 * q1,
      t = (t0 + t1) / 2,
      h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RE,
      d = t1 - t0;
    a += Math.exp(-h / 8000) * d;
    m += Math.exp(-h / 1200) * d;
    o += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * d;
  }
  return [0, 1, 2].map(k => Math.exp(-(bR[k] * a + 3.6e-6 * 1.11 * m + bO[k] * o))) as V3;
}
export interface SkyLight {
  sun: V3;
  moon: V3;
  sunI: number;
  moonI: number;
  dir: V3;
  col: V3;
  isSun: boolean;
  night: number;
  elev: number;
}
export function skyLight(hour: number, cover: number, dark: number): SkyLight {
  const a = ((hour - 6) / 24) * Math.PI * 2,
    sun = norm([Math.cos(a), Math.sin(a) * 0.9 + 0.045, -(Math.sin(a) * 0.42 + 0.2)]),
    b = a + Math.PI * 0.94,
    moon = norm([Math.cos(b), Math.sin(b) * 0.8 + 0.2, 0.25 - Math.sin(b) * 0.3]);
  const elev = sun[1],
    night = smooth(0.06, -0.12, elev),
    sunI = 20,
    moonI = 0.16 * smooth(0.02, -0.16, elev);
  const isSun = elev > -0.035,
    dir = isSun ? sun : moon,
    T = transmittance(Math.max(dir[1], isSun ? 0.0 : 0.02));
  const k = isSun ? sunI * smooth(-0.035, 0.03, elev) : moonI * smooth(0.0, 0.18, moon[1]) * smooth(-0.035, -0.12, elev) * 2.3;
  const over = lerp(1, 0.07, sat(smooth(0.6, 1, cover) * 0.75 + dark * 0.5));
  const col = T.map(t => t * k * over) as V3;
  if (!isSun) {
    col[0] *= 0.62;
    col[1] *= 0.8;
    col[2] *= 1.15;
  }
  const d: V3 = [dir[0], Math.max(dir[1], 0.045), dir[2]];
  return { sun, moon, sunI, moonI, dir: norm(d), col, isSun, night, elev };
}
/** Scene exposure for the time of day, chosen rather than metered so that night stays night. */
export const exposure = (elev: number, dark: number) =>
  lerp(1.35, lerp(0.7, 0.36, smooth(0.02, 0.45, elev)), smooth(-0.16, 0.05, elev)) *
  lerp(1, 1.5, dark) *
  (1 + 0.75 * smooth(0.4, 0.8, dark) * smooth(0.02, -0.16, elev)); // the eye opens further on a storm at night
