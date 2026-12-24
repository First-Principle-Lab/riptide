// Everything that moves, drawn between two physics ticks: craft, riders, boats, ice, buoys, gates, tokens, wildlife.
import { clamp, damp, lerp, qaxis, qlook, qmul, qrot, qslerp, qyaw, Rng, sat, smooth, yawOf, type Q4, type V3 } from '../core/math.ts';
import type { World } from '../sim/world.ts';
import type { Store } from '../gfx/store.ts';
import type { Look, Riders } from '../gfx/riders.ts';
import { Skeleton, FITS } from './skeleton.ts';
import { SLALOM, REGION_IDS, TRAP, REGIONS, type RegionId } from '../sim/worlddef.ts';
import { SKIS } from '../sim/hull.ts';
import type { Craft } from '../sim/craft.ts';
const NB = 8,
  NF = 46,
  SZ = 28 + 33 + NB * 6 + NF * 7;
type Pose = { p: V3; q: Q4 };
export const RIVALS: { name: string; look: Look }[] = [
  {
    name: 'Juno',
    look: {
      rider: 'girl',
      outfit: 1,
      helmet: true,
      num: 11,
      hair: 0x2a1a14,
      pal: [
        0x1d1240, 0xc9f24b, 0, 0, 0xc9f24b, 0x1d1240, 0xc9f24b, 0x1d1240, 0x15122a, 0xc9f24b, 0x20262b, 0x14181b, 0xfdf3e0, 0xc9f24b,
        0x171b1f, 0x1d1240, 0x1d1240, 0, 0, 0, 0xfdf3e0, 0x1d1240, 0x1d1240,
      ],
    },
  },
  {
    name: 'Dax',
    look: {
      rider: 'boy',
      outfit: 0,
      helmet: true,
      num: 84,
      hair: 0x8a6a3a,
      pal: [
        0x3b0f1a, 0xfdf3e0, 0, 0, 0x20262b, 0xe0304a, 0xe0304a, 0x3b0f1a, 0x23181b, 0xe0304a, 0x20262b, 0x14181b, 0xfdf3e0, 0xe0304a,
        0x171b1f, 0x20262b, 0xfdf3e0, 0, 0, 0, 0xffb84a, 0xfdf3e0, 0xfdf3e0,
      ],
    },
  },
  {
    name: 'Mika',
    look: {
      rider: 'girl',
      outfit: 2,
      helmet: true,
      num: 5,
      hair: 0xb98d5a,
      pal: [
        0x0f6d7a, 0xfdf3e0, 0xfdf3e0, 0x0fb0c4, 0x1a1f24, 0x20262b, 0xfdf3e0, 0x0fb0c4, 0x23282d, 0xff8a3d, 0x20262b, 0x14181b, 0xff8a3d,
        0xfdf3e0, 0x171b1f, 0x0fb0c4, 0xff8a3d, 0, 0, 0, 0xff8a3d, 0x0f3b4c, 0xff8a3d,
      ],
    },
  },
];
export class Actors {
  W: World;
  S: Store;
  R: Riders;
  a = new Float64Array(SZ);
  b = new Float64Array(SZ);
  private skis: ({ ski: number; bar: number; kind: string } | null)[] = [];
  private sk: Skeleton[] = [];
  pose: Pose[] = [0, 1, 2, 3].map(() => ({ p: [0, 0, 0], q: [0, 0, 0, 1] }));
  look: Look = { rider: 'girl', outfit: 0, pal: [], helmet: true, num: 27 };
  private vy = [0, 0, 0, 0];
  private wasOn = [true, true, true, true];
  rag: V3 | null = null;
  cheer = 0;
  wetness = [0, 0, 0, 0];
  lookAt: V3 | null = null;
  private named = new Map<string, number[]>();
  hideRiders = false;
  ghost: { pose: Pose | null; slot: number; kind: number } = { pose: null, slot: -1, kind: 0 };
  helmetOff = false;
  constructor(W: World, S: Store, R: Riders) {
    this.W = W;
    this.S = S;
    this.R = R;
    this.capture();
    this.a.set(this.b);
  }
  setPlayer(l: Look) {
    this.look = l;
    const M = this.R.models[l.rider];
    this.sk[0] = new Skeleton(M.skel, M.meta);
  }
  /** Copy this tick's transforms; the previous ones move to `a`. */
  capture() {
    const { b, W } = this;
    this.a.set(b);
    let o = 0;
    for (const c of W.crafts) {
      const h = c.hullOrigin();
      b[o] = h[0];
      b[o + 1] = h[1];
      b[o + 2] = h[2];
      b.set(c.q, o + 3);
      o += 7;
    }
    b.set(W.rag.p, o);
    o += 33;
    for (const s of W.boats) {
      b[o] = s.x;
      b[o + 1] = s.y;
      b[o + 2] = s.z;
      b[o + 3] = s.yaw;
      b[o + 4] = s.pitch;
      b[o + 5] = s.roll;
      o += 6;
    }
    o = 28 + 33 + NB * 6;
    for (const f of W.floes) {
      b.set(f.p, o);
      b.set(f.q, o + 3);
      o += 7;
    }
  }
  sync() {
    this.capture();
    this.a.set(this.b);
  }
  private at(o: number, k: number): Pose {
    const { a, b } = this;
    const far = Math.abs(a[o] - b[o]) + Math.abs(a[o + 2] - b[o + 2]) > 6;
    if (far) k = 1;
    return {
      p: [lerp(a[o], b[o], k), lerp(a[o + 1], b[o + 1], k), lerp(a[o + 2], b[o + 2], k)],
      q: qslerp([a[o + 3], a[o + 4], a[o + 5], a[o + 6]], [b[o + 3], b[o + 4], b[o + 5], b[o + 6]], k),
    };
  }
  /** Slots of one mesh, created the first time they are needed. */
  slots(name: string, n: number): number[] | null {
    const m = this.S.byName.get(name);
    if (!m) return null;
    let l = this.named.get(name);
    if (!l) {
      l = [];
      this.named.set(name, l);
    }
    while (l.length < n) l.push(this.S.slot(m));
    return l;
  }
  one(key: string, name: string): number {
    const m = this.S.byName.get(name);
    if (!m) return -1;
    let l = this.named.get(key + '|' + name);
    if (!l) {
      l = [this.S.slot(m)];
      this.named.set(key + '|' + name, l);
    }
    return l[0];
  }
  drawSki(slot: number, kind: string, p: Pose, bar: number, tint = 0xffffffff, glow = 0) {
    let s = this.skis[slot];
    if (!s || s.kind !== kind) {
      const m = this.S.byName.get('ski-' + kind),
        k = this.S.byName.get('bar-' + kind);
      if (!m || !k) return;
      if (s) {
        this.S.drop(s.ski);
        this.S.drop(s.bar);
      }
      s = this.skis[slot] = { ski: this.S.slot(m), bar: this.S.slot(k), kind };
    }
    this.S.set(s.ski, p.p, p.q, 1, tint, glow, 0);
    const F = FITS[kind],
      o = qrot(p.q, [0, F.by - 0.01, -0.32]),
      l = Math.hypot(0.92, 0.38);
    this.S.set(s.bar, [p.p[0] + o[0], p.p[1] + o[1], p.p[2] + o[2]], qmul(p.q, qaxis([0, 0.92 / l, 0.38 / l], -bar)), 1, tint, glow, 0);
  }
  hideSki(slot: number) {
    const s = this.skis[slot];
    if (s) {
      this.S.hide(s.ski);
      this.S.hide(s.bar);
    }
  }

  update(dt: number, k: number, cam: V3, t: number) {
    const W = this.W,
      R = this.R;
    if (!R.ready) return;
    const wind = W.env.wind;
    for (let i = 0; i < 4; i++) {
      const c = W.crafts[i],
        P = this.at(i * 7, k);
      this.pose[i] = P;
      const kind = c.spec.id;
      if (c.ghostly) {
        this.hideSki(i);
        continue;
      }
      if (!this.sk[i]) {
        const l = RIVALS[i - 1].look,
          M = R.models[l.rider];
        this.sk[i] = new Skeleton(M.skel, M.meta);
      }
      const sk = this.sk[i];
      const d = Math.hypot(P.p[0] - cam[0], P.p[2] - cam[2]);
      const up = qrot(c.q, [0, 1, 0]);
      const acc = dt > 0 ? clamp((c.vel[0] * up[0] + c.vel[1] * up[1] + c.vel[2] * up[2] - this.vy[i]) / dt, -60, 90) : 0;
      this.vy[i] = c.vel[0] * up[0] + c.vel[1] * up[1] + c.vel[2] * up[2];
      this.wetness[i] = clamp(
        this.wetness[i] + (c.slam > 2 || c.pos[1] < c.waterY - 0.2 ? 0.7 : c.speed > 8 && c.wet > 0 ? 0.05 : -0.012) * dt,
        0.12,
        1,
      );
      const look = i ? RIVALS[i - 1].look : { ...this.look, helmet: !this.helmetOff };
      const hidden = i === 0 && this.hideRiders;
      if (c.riderOn) {
        if (!this.wasOn[i]) sk.ease(0.4);
        if (d < 420) {
          const inp = i ? W.ais[i - 1].input : null;
          sk.ride(dt, {
            com: c.rider,
            steer: c.steer,
            crouch: c.crouch,
            speed: c.speed,
            airborne: c.airborne,
            airTime: c.airTime,
            grab: i ? (inp?.grab ?? 0) : W.tricks.grab,
            accUp: acc,
            q: P.q,
            w: c.w,
            boost: c.boosting,
            vel: c.vel,
            wind,
            cheer: i ? 0 : this.cheer,
            load: c.load,
            look: i ? null : this.lookAt,
            fit: FITS[kind],
            brake: c.wet > 0 ? 0 : 0,
          });
          if (!hidden)
            R.draw(sk, look, P.p, cam, this.wetness[i], smooth(8, 34, Math.hypot(c.vel[0] - wind[0], c.vel[1], c.vel[2] - wind[2])));
        }
        if (i === 0) this.rag = null;
      } else if (i === 0 && W.rag.on) {
        const q = new Float64Array(33);
        for (let j = 0; j < 33; j++) q[j] = lerp(this.a[28 + j], this.b[28 + j], k);
        const o = sk.ragdoll(dt, q, wind);
        this.wetness[0] = 1;
        this.rag = o;
        R.draw(sk, look, o, cam, 1, 0.5);
      }
      this.wasOn[i] = c.riderOn;
      this.drawSki(i, kind, P, sk?.bar ?? 0);
    }
    this.boats(k, cam);
    this.ice(k, cam);
    this.course(t, cam);
    this.gates(t);
    this.pickups(t, cam);
    this.wildlife(t, dt, cam);
    this.drawGhost();
  }
  skeleton() {
    return Skeleton;
  }
  /** The world around the slipway while a rider is being chosen. */
  update2(k: number, cam: V3, t: number, dt: number) {
    for (let i = 1; i < 4; i++) this.hideSki(i);
    this.boats(k, cam);
    this.course(t, cam);
    this.gates(t);
    this.pickups(t, cam);
    this.wildlife(t, dt, cam);
  }
  private drawGhost() {
    const g = this.ghost;
    if (!g.pose) {
      this.hideSki(5);
      return;
    }
    this.drawSki(5, SKIS[g.kind].id, g.pose, 0, 0xffffffff, -10);
  }
  boatPose: { p: V3; q: Q4 }[] = [];
  private boats(k: number, cam: V3) {
    const { a, b, W } = this;
    W.boats.forEach((s, i) => {
      const o = 61 + i * 6,
        far = Math.abs(a[o] - b[o]) > 5,
        u = far ? 1 : k;
      let dy = b[o + 3] - a[o + 3];
      if (Math.abs(dy) > 3) dy = 0;
      const p: V3 = [lerp(a[o], b[o], u), lerp(a[o + 1], b[o + 1], u), lerp(a[o + 2], b[o + 2], u)],
        q = qmul(qyaw(a[o + 3] + dy * u), qmul(qaxis([1, 0, 0], b[o + 4]), qaxis([0, 0, 1], b[o + 5])));
      this.boatPose[i] = { p, q };
      const id = this.one('boat' + i, 'boat-' + s.def.kind);
      if (id >= 0) this.S.set(id, p, q, 1, 0xffffffff, 0, 0);
    });
    void cam;
  }
  private ice(k: number, cam: V3) {
    if (Math.hypot(cam[0] - 100, cam[2] + 1720) > 1500) return;
    this.W.floes.forEach((f, i) => {
      const id = this.one('floe' + i, 'floe-' + (f.seed % 3));
      if (id < 0) return;
      const P = this.at(61 + NB * 6 + i * 7, k);
      this.S.set(id, P.p, qmul(P.q, qaxis([0, 1, 0], f.seed)), f.r / 4, 0xffffffff, 0, 0);
    });
    this.W.calves.forEach((c, i) => {
      const t = this.W.t - c.t0;
      for (let j = 0; j < 4; j++) {
        const id = this.one(`calf${i}-${j}`, 'calf-' + (j % 2));
        if (id < 0) continue;
        const y0 = c.y - 2 - j * 2.4,
          y = t < 0.55 ? y0 : Math.max(-3.2 + Math.max(0, t - 2.6) * 0.55 * Math.exp(-(t - 2.6) * 0.3), y0 - 4.9 * (t - 0.55) ** 2),
          a = Math.max(0, t - 0.55) * (0.5 + j * 0.2);
        if (t > 16) {
          this.S.hide(id);
          continue;
        }
        this.S.set(
          id,
          [c.x + (j - 1.5) * 4.2, y, c.z + Math.min(5, t * 1.6)],
          qmul(qaxis([1, 0, 0], a * 0.6), qaxis([0, 1, 0], j * 1.3)),
          c.size * (1.5 - j * 0.12) * smooth(16, 12, t),
          0xffffffff,
          0,
          0,
        );
      }
    });
  }
  private course(t: number, cam: V3) {
    const W = this.W;
    const near = Math.hypot(cam[0], cam[2] - 980) < 1300;
    SLALOM.forEach((g, i) => {
      for (const s of [-1, 1]) {
        const k = i * 2 + (s > 0 ? 1 : 0),
          id = this.one('sl' + k, s > 0 ? 'buoy-slalom-r' : 'buoy-slalom-l');
        if (id < 0) continue;
        if (!near) {
          this.S.hide(id);
          continue;
        }
        const x = g.x + s * g.w,
          y = W.water.height(x, g.z, 3),
          b = W.buoyBob[k],
          next = i === W.slalom.idx ? 1 : 0,
          done = i < W.slalom.idx;
        this.S.set(
          id,
          [x, y - 0.1 - b * 0.3, g.z],
          qmul(qaxis([1, 0, 0], Math.sin(t * 1.3 + k) * 0.08 + b * Math.sin(t * 9) * 0.6), qaxis([0, 0, 1], Math.cos(t * 1.1 + k) * 0.08)),
          1,
          done ? 0xff6fd08c : 0xffffffff,
          next ? 3 + 2 * Math.sin(t * 6) : 0,
          0,
        );
      }
    });
    // the gates of the event in progress
    const r = W.run,
      ids = this.slots('gate-ring', 5);
    if (ids) {
      const on = r && (r.kind === 'race' || r.kind === 'trial') && r.state !== 'done',
        P = on ? W.paths[r.region] : null;
      ids.forEach((id, j) => {
        if (!P || !r) {
          this.S.hide(id);
          return;
        }
        const g = P.gates[(r.gate + j) % P.gates.length],
          o = g * 3,
          q = ((g + 2) % P.n) * 3;
        const air = P.track[g] >= 0;
        const d: V3 = [P.p[q] - P.p[o], P.p[q + 1] - P.p[o + 1], P.p[q + 2] - P.p[o + 2]];
        let u: V3 = [0, 1, 0],
          p: V3 = [P.p[o], P.p[o + 1], P.p[o + 2]];
        if (air) {
          const T = W.tracks.tracks[P.track[g]],
            i3 = P.ti[g] * 3;
          u = [T.u[i3], T.u[i3 + 1], T.u[i3 + 2]];
        } else p[1] = W.water.height(p[0], p[2], 3) - 0.2;
        this.S.set(id, p, qlook(d, u), air ? 0.62 : 1, 0xffffffff, j === 0 ? 2.5 + 1.5 * Math.sin(t * 7) : 0, 0.4);
      });
    }
  }
  private gates(t: number) {
    const W = this.W;
    for (const r of REGION_IDS) {
      const g = W.gates[r];
      if (!g) continue;
      const o = W.opening[r],
        e = o === undefined ? (W.locked(r) ? 0 : 1) : sat((W.t - o - 0.8) / 4.2),
        k = e * e * (3 - 2 * e);
      this.gateK[r] = k;
      const hz = r === 'frost';
      const y0 = g.y - g.hy;
      void t;
      if (r === 'mangrove' || r === 'neon') {
        for (const s of [-1, 1]) {
          const id = this.one(r + s, `gate-${r}`);
          if (id < 0) continue;
          const w = g.hz / 2;
          this.S.set(
            id,
            r === 'neon' ? [g.x, y0 + 0, g.z + s * (w + k * (g.hz + 2))] : [g.x, y0 + 3 - k * 12, g.z + s * w],
            s > 0 ? qaxis([0, 1, 0], Math.PI) : [0, 0, 0, 1],
            1,
            0xffffffff,
            0,
            0,
          );
        }
      } else {
        const id = this.one(r, `gate-${r}`);
        if (id >= 0)
          this.S.set(
            id,
            [g.x, y0 - k * (hz ? 26 : 22), g.z],
            qmul([0, 0, 0, 1], qaxis([0, 0, 1], k * 0.12)),
            k >= 1 ? 0 : 1,
            0xffffffff,
            r === 'cinder' ? (1 - k) * 0.5 : 0,
            0,
          );
      }
    }
  }
  gateK = {} as Record<RegionId, number>;
  private pickups(t: number, cam: V3) {
    const W = this.W,
      ids = this.slots('token', 10);
    if (!ids) return;
    let n = 0;
    for (const q of W.pickups) {
      if (n >= 10) break;
      if (W.progress.found[q.region]?.includes(q.id) || Math.hypot(q.x - cam[0], q.z - cam[2]) > 320) continue;
      const y = q.under || q.y > 3 ? q.y : W.water.height(q.x, q.z, 3) + 0.95;
      this.S.set(
        ids[n++],
        [q.x, y + Math.sin(t * 2 + q.id) * 0.12, q.z],
        qaxis([0, 1, 0], t * 1.8 + q.id),
        1,
        0xffffffff,
        1 + Math.sin(t * 3),
        0,
      );
    }
    for (; n < 10; n++) this.S.hide(ids[n]);
  }
  // --- wildlife: pure decoration, driven by the clock
  private rng = new Rng(99);
  private gulls = Array.from({ length: 26 }, (_, i) => ({
    a: i * 0.7,
    r: 14 + (i % 7) * 9,
    h: 9 + (i % 5) * 5,
    s: 0.16 + (i % 4) * 0.05,
    c: i % 4,
  }));
  private pod = { on: false, t: 0, next: 9, side: 1, p: [0, 0, 0] as V3, yaw: 0, v: 9 };
  private wildlife(t: number, dt: number, cam: V3) {
    const W = this.W,
      G = this.slots('gull', 26);
    if (G) {
      const spots: V3[] = [
        [-150, 0, 1610],
        [120, 0, 1560],
        [W.boats[0].x, 0, W.boats[0].z],
        [W.boats[3].x, 0, W.boats[3].z],
      ];
      const reg = W.region,
        home = reg === 'sea' || reg === 'sky' ? null : REGIONS[REGION_IDS.indexOf(reg)];
      if (home && reg !== 'cove') {
        spots[0] = [home.x + 60, 0, home.z - 40];
        spots[1] = [home.x - 90, 0, home.z + 70];
      }
      this.gulls.forEach((g, i) => {
        const c = spots[g.c],
          a = g.a + t * g.s,
          x = c[0] + Math.cos(a) * g.r,
          z = c[2] + Math.sin(a) * g.r * 0.8,
          y = g.h + Math.sin(t * 0.5 + i) * 1.6;
        if (Math.hypot(x - cam[0], z - cam[2]) > 420) {
          this.S.hide(G[i]);
          return;
        }
        const glide = Math.sin(t * 0.37 + i * 1.7) > 0.1;
        this.S.set(
          G[i],
          [x, y, z],
          qmul(qyaw(Math.atan2(-Math.sin(a), -Math.cos(a) * 0.8)), qaxis([0, 0, 1], 0.28)),
          1,
          0xffffffff,
          glide ? 0.25 + Math.sin(t * 1.3 + i) * 0.1 : Math.sin(t * 9 + i) * 0.9,
          0,
        );
      });
    }
    // dolphins join a fast rider in open water
    const D = this.slots('dolphin', 3),
      P = this.pose[0],
      c = W.player,
      o = this.pod;
    if (D) {
      if (!o.on) {
        o.next -= dt;
        if (o.next < 0 && c.speed > 12 && c.depth > 5 && !c.onTrack && (W.region === 'sea' || W.region === 'cove' || W.region === 'sky')) {
          o.on = true;
          o.t = 0;
          o.side = this.rng.next() < 0.5 ? -1 : 1;
          o.yaw = yawOf(c.q);
          o.p = [
            P.p[0] + Math.cos(o.yaw) * 9 * o.side - Math.sin(o.yaw) * 12,
            0,
            P.p[2] + Math.sin(o.yaw) * 9 * o.side + Math.cos(o.yaw) * 12,
          ];
        }
      } else {
        o.t += dt;
        const wy = yawOf(c.q);
        o.yaw += clamp(Math.atan2(Math.sin(wy - o.yaw), Math.cos(wy - o.yaw)), -1, 1) * damp(1.2, dt);
        const ax = P.p[0] + Math.cos(wy) * 6.5 * o.side + Math.sin(wy) * 3,
          az = P.p[2] + Math.sin(wy) * 6.5 * o.side - Math.cos(wy) * 3;
        const ks = damp(1.1, dt) * (o.t < 15 ? 1 : 0);
        o.v += (Math.min(19, c.speed) - o.v) * damp(1, dt);
        o.p = [o.p[0] + Math.sin(o.yaw) * o.v * dt + (ax - o.p[0]) * ks, 0, o.p[2] - Math.cos(o.yaw) * o.v * dt + (az - o.p[2]) * ks];
        if (o.t > 22 || W.map.ground(o.p[0], o.p[2]) > -2.5) {
          o.on = false;
          o.next = 35 + this.rng.next() * 50;
        }
      }
      D.forEach((id, i) => {
        if (!o.on) {
          this.S.hide(id);
          return;
        }
        const ph = o.t * 2.1 + i * 1.9,
          x = o.p[0] + Math.cos(o.yaw) * i * 2.4 * o.side - Math.sin(o.yaw) * i * 2.2,
          z = o.p[2] + Math.sin(o.yaw) * i * 2.4 * o.side + Math.cos(o.yaw) * i * 2.2,
          fade = smooth(0, 1.5, o.t) * smooth(22, 20, o.t);
        const h = W.water.height(x, z, 3);
        this.S.set(
          id,
          [x, h - 0.9 + Math.sin(ph) * 1.7 * fade - (1 - fade) * 3, z],
          qmul(qyaw(o.yaw), qaxis([1, 0, 0], Math.cos(ph) * 0.75)),
          1,
          0xffffffff,
          o.t * 9 + i,
          0,
        );
        this.podAir[i] = Math.sin(ph);
        this.podP[i] = [x, h, z];
      });
    }
  }
  podAir = [-1, -1, -1];
  podP: V3[] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  get podOn() {
    return this.pod.on;
  }
  trapLit = 0;
  craft(i: number): Craft {
    return this.W.crafts[i];
  }
}
void TRAP;
