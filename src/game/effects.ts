// Spray, foam and weather particles, born from what the hull is actually doing to the water this tick.
import { clamp, qrot, sat, smooth, type V3 } from '../core/math.ts';
import type { Emitter } from '../gfx/renderer.ts';
import { LAVA_SEA, type World } from '../sim/world.ts';
import type { Craft } from '../sim/craft.ts';
import type { Actors } from './actors.ts';
export const VENTS: V3[] = [
  [1652, 2, -612],
  [1718, 5, -402],
  [1862, 6, -318],
  [1948, 4, -446],
  [1900, 3, -640],
  [1700, 4, -664],
  [1800, 120, -500],
];
export class Effects {
  em: Emitter[] = [];
  splats: number[] = [];
  lens = 0;
  private under = false;
  private acc = 0;
  private add(p: V3, r: number, v: V3, spread: number, n: number, size: number, life: number, kind: number) {
    if (n > 0.3) this.em.push({ p, r, v, spread, n: n < 1 ? (Math.random() < n ? 1 : 0) : n, size, life, kind });
  }
  /** Water drops: many and fine. `n` and `size` describe the same water as a tenth as many drops three times as wide. */
  private drops(p: V3, r: number, v: V3, spread: number, n: number, size: number, life: number) {
    this.add(p, r, v, spread, n * 10, size * 0.32, life, 0);
  }
  /** A hull hits the water at `s` m/s: a ragged crown that leaves mostly ahead and to the sides, taller jets inside it, a little mist. */
  private splash(p: V3, v: V3, s: number, k: number) {
    const hv = Math.hypot(v[0], v[2]) + 0.01,
      n = Math.min(4600, s * s * 15) * k,
      turn = Math.random() * 6.283;
    for (let i = 0; i < 22; i++) {
      const crown = i < 15,
        a = turn + (crown ? i / 15 : i / 7) * 6.283 + (Math.random() - 0.5) * 0.5,
        x = Math.cos(a),
        z = Math.sin(a),
        ahead = (x * v[0] + z * v[2]) / hv,
        q = (0.35 + 1.1 * Math.random() ** 1.6) * (hv > 6 ? 0.72 + 0.4 * ahead : 1),
        out = (crown ? 2.2 + s * 0.36 : 0.8 + s * 0.12) * (0.55 + 0.6 * q),
        up = (crown ? 1.4 + s * 0.36 : 2.4 + s * 0.66) * (0.45 + 0.7 * q);
      this.drops(
        [p[0] + x * (crown ? 0.8 : 0.3), p[1] + 0.05, p[2] + z * (crown ? 0.8 : 0.3)],
        crown ? 0.26 : 0.18,
        [x * out + v[0] * 0.4, up, z * out + v[2] * 0.4],
        0.35 + s * 0.07 * q,
        (n / 22) * q * 1.3,
        0.017,
        0.8 + 0.055 * s,
      );
      // the harder the hit, the more of the water breaks up into fine drops
      if (s > 7)
        this.drops(
          [p[0] + x * 0.6, p[1] + 0.1, p[2] + z * 0.6],
          0.4,
          [x * out * 0.8 + v[0] * 0.4, up * 0.9, z * out * 0.8 + v[2] * 0.4],
          0.9 + s * 0.11 * q,
          (Math.min(5200, (s - 6) * (s - 6) * 70) / 22) * q * 1.3 * k,
          0.0105,
          1 + 0.05 * s,
        );
      if (s > 5 && i % 3 === 0)
        this.add(
          [p[0] + x * 0.9, p[1] + 0.2, p[2] + z * 0.9],
          0.5,
          [x * out * 0.6 + v[0] * 0.35, up * 0.55, z * out * 0.6 + v[2] * 0.35],
          0.9,
          Math.min(2.4, s * 0.16) * k,
          0.42,
          1.1,
          1,
        );
    }
  }
  begin() {
    this.em.length = 0;
    this.splats.length = 0;
  }
  /** Call once per physics tick for each craft near the camera. */
  tick(c: Craft, W: World, near: number) {
    const S = c.spray,
      k = near < 30 ? 1 : near < 90 ? 0.45 : 0.18;
    if (near > 260) return;
    const o = c.hullOrigin();
    const down = c.under > 0.7;
    if (down) {
      const v = c.speed,
        r = 0.3 + 0.7 * sat(v / 9);
      if (c.pump > 0.1 && c.riderOn)
        this.add(
          [o[0] + qrot(c.q, [0, 0, 1])[0] * 1.6, o[1], o[2] + qrot(c.q, [0, 0, 1])[2] * 1.6],
          0.16,
          [-c.vel[0] * 0.25, 0.3, -c.vel[2] * 0.25],
          0.8,
          3.2 * r * k,
          0.03,
          1.6,
          8,
        );
      if (W.tick % 2 === 0)
        this.add(
          [o[0], o[1] + 0.35, o[2]],
          0.85,
          [c.vel[0] * 0.55, c.vel[1] * 0.5 + 0.6, c.vel[2] * 0.55],
          0.5,
          (c.flood > 0.9 ? 1.2 : 5) * k,
          0.024,
          1.9,
          8,
        );
      if (c.events.some(e => e.type === 'land'))
        this.add([o[0], o[1], o[2]], 1.3, [c.vel[0] * 0.4, -1, c.vel[2] * 0.4], 1.6, 260 * k, 0.04, 2.2, 8);
    }
    const rt = qrot(c.q, [1, 0, 0]); // sheets off the chines: water leaves sideways and up at a share of the hull's own speed
    if (!down)
      for (let i = 0; i < c.sprayN; i++) {
        const a = i * 6,
          s = S[a + 3],
          x = S[a],
          y = S[a + 1],
          z = S[a + 2],
          vx = S[a + 4],
          vz = S[a + 5];
        if (s < 0.12) continue;
        const sp = Math.hypot(vx, vz),
          sd = (x - o[0]) * rt[0] + (z - o[2]) * rt[2] < 0 ? -1 : 1,
          out = 0.8 + 0.2 * sp,
          burst = 0.55 + 0.75 * Math.random(), // a sheet leaves the chine in fingers, not as one smooth fan
          lift = Math.min(6.2, 0.7 + 0.125 * sp + 0.06 * s) * burst,
          ox = rt[0] * sd,
          oz = rt[2] * sd,
          px = x + ox * 0.34,
          pz = z + oz * 0.34;
        this.add(
          [px, y + 0.03, pz],
          0.12,
          [vx * 0.42 + ox * out * burst, lift, vz * 0.42 + oz * out * burst],
          0.28 + lift * 0.16,
          Math.min(40, s * 1.3) * 16 * k * (0.3 + 1.4 * Math.random()),
          0.0046,
          0.95,
          0,
        );
        if (s > 1.5)
          this.add(
            [px, y + 0.05, pz],
            0.25,
            [vx * 0.32 + ox * out * 0.6, lift * 0.55, vz * 0.32 + oz * out * 0.6],
            0.7,
            Math.min(0.6, s * 0.03) * k,
            0.3,
            0.7,
            1,
          );
        if (this.splats.length < 700 && (W.tick + i) % 7 === 0)
          this.splats.push(
            px + ox * out * 0.12 * (i % 3),
            pz + oz * out * 0.12 * (i % 3),
            0.5 + Math.min(0.8, s * 0.02),
            Math.min(0.3, 0.03 + s * 0.008),
          );
      }
    const b = qrot(c.q, [0, 0, 1]),
      st: V3 = [o[0] + b[0] * 1.6, o[1] + b[1] * 1.6 - 0.12, o[2] + b[2] * 1.6];
    const wet = c.intakeWet && !c.onTrack; // rooster tail and wake
    if (!down && c.pump > 0.15 && c.riderOn && (wet || c.onTrack)) {
      const p = c.pump * smooth(0.12, 0.45, c.pump) * (c.boosting ? 1.5 : 1) * sat(c.load * 7), // no throttle, no jet
        v = 5 + 6 * p,
        up = 2.6 + 3.8 * p;
      this.drops(
        st,
        0.1,
        [c.vel[0] * 0.55 + b[0] * v, c.vel[1] * 0.5 + up * (c.onTrack ? 0.4 : 1) + b[1] * v, c.vel[2] * 0.55 + b[2] * v],
        1.3,
        4 * p * k,
        0.017,
        1.0,
      );
      if (W.tick % 3 === 0)
        this.add(
          st,
          0.2,
          [c.vel[0] * 0.4 + b[0] * v * 0.6, up * 0.7, c.vel[2] * 0.4 + b[2] * v * 0.6],
          0.8,
          0.8 * p * k * (0.12 + 0.88 * sat(c.speed / 16)),
          0.34,
          0.9,
          1,
        );
      if (c.boosting && !c.onTrack)
        // at full pressure the jet throws a tall, solid plume
        this.drops(
          [st[0], st[1] + 0.08, st[2]],
          0.08,
          [c.vel[0] * 0.62 + b[0] * 7, c.vel[1] * 0.5 + 8.2 + 2 * Math.random(), c.vel[2] * 0.62 + b[2] * 7],
          0.75,
          9 * k,
          0.016,
          1.25,
        );
    }
    if (!down && c.wet > 0.03 && c.speed > 2.5 && W.tick % 3 === 0 && this.splats.length < 700)
      this.splats.push(st[0], st[2], 0.55 + 0.25 * sat(c.speed / 20), 0.1 + 0.2 * sat(c.speed / 22) + (c.pump > 0.2 ? 0.08 : 0));
    for (const e of c.events) {
      const p = e.pos;
      if (e.type === 'land' && !c.onTrack) {
        const s = clamp(e.v, 0, 20);
        if (s > 2) {
          this.splash([p[0], c.waterY, p[2]], c.vel, s, k);
          this.splats.push(p[0], p[2], 1.4 + s * 0.14, Math.min(1, s * 0.07));
          if (c.isPlayer && s > 6) this.lens = Math.min(1, this.lens + s * 0.018);
        }
      }
      if (e.type === 'wipeout') {
        this.splash([p[0], c.waterY, p[2]], c.vel, 9 + clamp(e.v, 0, 10) * 0.6, k);
        this.splats.push(p[0], p[2], 3, 0.9);
      }
      if (e.type === 'booster')
        this.add([p[0], p[1] + 0.3, p[2]], 0.7, [c.vel[0] * 0.6, c.vel[1] * 0.6 + 2, c.vel[2] * 0.6], 4.5, 60 * k, 0.011, 0.45, 6);
      if (e.type === 'hit' && e.v > 4) this.add([p[0], p[1] + 0.2, p[2]], 0.4, [0, 2, 0], 3, 26 * k, 0.014, 0.4, 6);
    }
  }
  /** Once per rendered frame. */
  frame(dt: number, W: World, cam: V3, camV: V3, act: Actors, under: boolean) {
    const s = W.weather.sky,
      w = W.env.wind,
      f = dt * 60;
    if (!under) {
      const c: V3 = [cam[0] + camV[0] * 0.32, cam[1] + 5, cam[2] + camV[2] * 0.32];
      if (s.rain > 0.02) this.add(c, 17, [w[0], -10.5, w[2]], 0.5, 330 * s.rain * f, 0.0095, 0.85, 2);
      if (s.snow > 0.02)
        this.add(
          [cam[0] + camV[0] * 0.8, cam[1] + 3, cam[2] + camV[2] * 0.8],
          20,
          [w[0] * 0.7, -1.4, w[2] * 0.7],
          0.5,
          42 * s.snow * f,
          0.017,
          4.5,
          3,
        );
      if (s.ash > 0.02)
        this.add(
          [cam[0] + camV[0] * 0.8, cam[1] + 3, cam[2] + camV[2] * 0.8],
          22,
          [w[0] * 0.5, -0.7, w[2] * 0.5],
          0.4,
          12 * s.ash * f,
          0.018,
          5,
          4,
        );
    }
    const hs = W.water.hs;
    if (w[0] * w[0] + w[2] * w[2] > 121 && !under) {
      const sp = Math.hypot(w[0], w[2]);
      for (let i = 0; i < 3; i++) {
        const x = cam[0] + (Math.random() - 0.5) * 90 + camV[0],
          z = cam[2] + (Math.random() - 0.5) * 90 + camV[2],
          h = W.water.height(x, z, 3);
        if (h > hs * 0.24) this.add([x, h + 0.1, z], 1.6, [w[0] * 0.75, 0.9, w[2] * 0.75], 0.8, smooth(11, 20, sp) * 9 * f, 0.55, 1.1, 1);
      }
    } // spindrift off the crests
    if (W.region === 'cinder' || Math.hypot(cam[0] - 1800, cam[2] + 500) < 700) {
      for (const v of VENTS)
        if (Math.hypot(v[0] - cam[0], v[2] - cam[2]) < 260)
          this.add([...v], 1.2, [w[0] * 0.45, 4.6, w[2] * 0.45], 0.7, 0.32 * f, 1.0, 5.5, 5);
      for (const [x, z] of LAVA_SEA)
        if (Math.hypot(x - cam[0], z - cam[2]) < 260) {
          this.add([x, 0.3, z], 7, [w[0] * 0.55, 5.4, w[2] * 0.55], 1.5, 0.9 * f, 1.5, 6.5, 5);
          this.add([x, 0.2, z], 9, [w[0] * 0.2, 1.4, w[2] * 0.2], 1.4, 0.7 * f, 0.9, 2.4, 5);
          if (Math.random() < 0.2 * f) this.drops([x, 0.3, z], 6, [0, 5, 0], 2.4, 24, 0.05, 0.9);
        }
    }
    for (const c of W.calves) {
      const t = W.t - c.t0;
      if (t > 0.4 && t < 1.8) this.add([c.x, c.y * 0.6, c.z], 5, [0, -5, 2], 2.5, 7 * f, 0.9, 1.4, 1);
      if (t > 2.05 && t < 2.5) {
        this.drops([c.x, 0.5, c.z + 4], 6, [0, 11 * c.size, 3], 4.5, 260 * f, 0.05, 2.0);
        this.add([c.x, 1, c.z + 4], 6, [0, 5, 3], 2.5, 16 * f, 1.9, 2.4, 1);
        this.splats.push(c.x, c.z + 5, 9, 0.6);
      }
    }
    if ((this.acc += dt) > 0.05) {
      this.acc = 0;
      for (const [i, b] of W.boats.entries()) {
        const P = act.boatPose[i];
        if (!P) continue;
        const d = Math.hypot(b.x - cam[0], b.z - cam[2]);
        if (d > 240) continue;
        const fx = Math.sin(b.yaw),
          fz = -Math.cos(b.yaw),
          h = b.L * 0.46;
        for (const q of [-1, 1]) {
          this.splats.push(b.x + fx * h * 0.85 - fz * q * b.B * 0.35, b.z + fz * h * 0.85 + fx * q * b.B * 0.35, 0.5 + b.B * 0.14, 0.45);
          this.drops(
            [b.x + fx * h * 0.92 - fz * q * b.B * 0.3, b.y + 0.3, b.z + fz * h * 0.92 + fx * q * b.B * 0.3],
            0.5,
            [fx * b.def.v * 0.6 - fz * q * 2.4, 1.4 + b.def.v * 0.12, fz * b.def.v * 0.6 + fx * q * 2.4],
            0.9,
            b.def.v * b.B * 0.35,
            0.03,
            0.8,
          );
        }
        this.splats.push(b.x - fx * h, b.z - fz * h, b.B * 0.45, 0.6);
      }
      if (act.podOn)
        act.podP.forEach((p, i) => {
          if (Math.abs(act.podAir[i] - 0.35) < 0.18) {
            this.drops([p[0], p[1], p[2]], 0.4, [0, 2.4, 0], 1.4, 34, 0.02, 0.7);
            this.splats.push(p[0], p[2], 1, 0.35);
          }
        });
    }
    if (under && !this.under) this.under = true;
    if (!under && this.under) {
      this.under = false;
      this.lens = 1;
    }
    if (W.weather.sky.rain > 0.2 && !under) this.lens = Math.max(this.lens, W.weather.sky.rain * 0.22);
    this.lens = Math.max(0, this.lens - dt * 0.42);
  }
  confetti(p: V3) {
    for (let i = 0; i < 4; i++)
      this.add(
        [p[0] + (i % 2 ? 4 : -4), p[1] + 1.5, p[2] + (i > 1 ? 4 : -4)],
        1,
        [(Math.random() - 0.5) * 3, 9, (Math.random() - 0.5) * 3],
        3.6,
        260,
        0.055,
        4.5,
        7,
      );
  }
}
