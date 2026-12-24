// Time of day, weather and wind. Everything is a pure function of (seed, sim time, where the rider is), so replays agree.
import { clamp, lerp, smooth, vnoise, hash2, TAU } from '../core/math.ts';
import type { RegionId } from './worlddef.ts';
export type Kind = 'clear' | 'overcast' | 'rain' | 'fog' | 'storm';
export const KINDS: Kind[] = ['clear', 'overcast', 'rain', 'fog', 'storm'];
export interface Sky {
  cloud: number;
  rain: number;
  fog: number;
  wind: number;
  dark: number;
  snow: number;
  ash: number;
}
const BASE: Record<Kind, Sky> = {
  clear: { cloud: 0.32, rain: 0, fog: 0.026, wind: 4.5, dark: 0, snow: 0, ash: 0 },
  overcast: { cloud: 0.8, rain: 0, fog: 0.16, wind: 7, dark: 0.35, snow: 0, ash: 0 },
  rain: { cloud: 0.94, rain: 0.7, fog: 0.34, wind: 9, dark: 0.55, snow: 0, ash: 0 },
  fog: { cloud: 0.6, rain: 0, fog: 1, wind: 2.2, dark: 0.3, snow: 0, ash: 0 },
  storm: { cloud: 1, rain: 1, fog: 0.42, wind: 18, dark: 0.8, snow: 0, ash: 0 },
};
const ODDS: Record<RegionId | 'sea', number[]> = {
  cove: [0.78, 0.12, 0.05, 0.05, 0],
  mangrove: [0.52, 0.12, 0.14, 0.22, 0],
  neon: [0.55, 0.15, 0.24, 0.06, 0],
  cinder: [0.6, 0.32, 0, 0.04, 0.04],
  storm: [0, 0.12, 0.2, 0, 0.68],
  frost: [0.5, 0.26, 0.14, 0.1, 0],
  sky: [0.82, 0.14, 0, 0.04, 0],
  sea: [0.58, 0.2, 0.1, 0.06, 0.06],
};
export const DAY = 1440,
  SLOT = 260;
export class Weather {
  sky: Sky = { ...BASE.clear };
  wind = 4.5;
  dir = 0.4;
  gust = 0;
  speed = 4.5;
  kind: Kind = 'clear';
  hour = 10;
  override: { speed: number; dir: number } | null = null;
  force: Kind | null = null;
  startHour = 9.6;
  hourOverride: number | null = null;
  flash = 0;
  kindAt(seed: number, slot: number, r: RegionId | 'sea'): Kind {
    if (this.force) return this.force;
    if (slot === 0 && r === 'cove') return 'clear';
    let u = hash2(slot * 7 + 3, seed & 0xffff);
    const o = ODDS[r];
    for (let i = 0; i < 5; i++) {
      u -= o[i];
      if (u <= 0) return KINDS[i];
    }
    return 'clear';
  }
  step(t: number, dt: number, seed: number, r: RegionId | 'sea') {
    this.hour = this.hourOverride ?? (this.startHour + (t / DAY) * 24) % 24;
    const slot = Math.floor(t / SLOT);
    this.kind = this.kindAt(seed, slot, r);
    const g = { ...BASE[this.kind] };
    if (r === 'frost') {
      g.snow = Math.max(g.rain, this.kind === 'clear' ? 0.12 : 0.4);
      g.rain = 0;
    }
    if (r === 'mangrove') g.wind *= 0.55;
    if (r === 'cinder') g.ash = 0.55;
    if (r === 'storm') g.wind = Math.max(g.wind, 13);
    const k = 1 - Math.exp(-dt / 9),
      s = this.sky;
    for (const q in s) s[q as keyof Sky] += (g[q as keyof Sky] - s[q as keyof Sky]) * k;
    const wantDir = 1.35 + 0.9 * vnoise(t / 420, seed & 255) + (slot % 3) * 0.25;
    if (this.override) {
      this.wind = this.override.speed;
      this.dir = this.override.dir;
    } else {
      this.wind += (g.wind - this.wind) * (1 - Math.exp(-dt / 14));
      let d = (wantDir - this.dir) % TAU;
      if (d > Math.PI) d -= TAU;
      if (d < -Math.PI) d += TAU;
      this.dir += d * (1 - Math.exp(-dt / 25));
    }
    this.gust = 0.2 * vnoise(t * 0.23, 11) + 0.13 * vnoise(t * 0.71, 5) + 0.06 * vnoise(t * 2.1, 2);
    this.speed = Math.max(0, this.wind * (1 + this.gust));
    const L = vnoise(t * 0.5, 77) > 0.55 && s.rain > 0.75 ? Math.max(0, vnoise(t * 9, 31)) : 0;
    this.flash = L * smooth(0.75, 1, s.rain);
  }
  snapshot() {
    return structuredClone({
      sky: this.sky,
      wind: this.wind,
      dir: this.dir,
      gust: this.gust,
      speed: this.speed,
      kind: this.kind,
      hour: this.hour,
      override: this.override,
      force: this.force,
      startHour: this.startHour,
      hourOverride: this.hourOverride,
    });
  }
  restore(s: ReturnType<Weather['snapshot']>) {
    Object.assign(this, structuredClone(s));
  }
}
void clamp;
void lerp;
