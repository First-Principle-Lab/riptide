// Jet ski: a six-degree-of-freedom rigid body. Water loads are pressure integrated over hull panels, thrust comes from a
// steerable nozzle that needs a wet intake, the rider is a separate moving mass, and angular momentum is the integrated
// quantity, so rotation in the air is conserved exactly unless the rider moves or the (bounded) assist torque acts.
import { clamp, sat, lerp, smooth, qrot, qnorm, type Q4, type V3 } from '../core/math.ts';
import { CG_AFT, hullPanels, SKIS, type SkiSpec } from './hull.ts';
import type { Water } from './water.ts';
import type { WorldMap } from './worldmap.ts';
import { TrackSet, THICK, type Hit, type Track } from './track.ts';
import type { Colliders } from './colliders.ts';
import { G } from './ocean.ts';
export interface Input {
  throttle: number;
  brake: number;
  steer: number;
  leanX: number;
  leanY: number;
  jump: boolean;
  boost: boolean;
  grab: number;
}
export const noInput = (): Input => ({ throttle: 0, brake: 0, steer: 0, leanX: 0, leanY: 0, jump: false, boost: false, grab: 0 });
export interface Env {
  water: Water;
  map: WorldMap;
  tracks: TrackSet;
  col: Colliders;
  wind: V3;
  current: (x: number, z: number, out: V3) => void;
}
export const RIDER_M = 74,
  RHO = 1000;
const PANELS = hullPanels(),
  NP = PANELS.length,
  BOTTOM = PANELS.filter(p => p.kind === 0).reduce((s, p) => s + p.a, 0),
  VOLUME = PANELS.reduce((s, p) => s + p.y * p.ny * p.a, 0);
/**
 * Angular acceleration (rad/s²) with which a rider brings a spin `w` to rest `err` radians on, in at most `t` seconds.
 * A fast spin is carried on to the next upright instead of being reversed; while there is time to spare it coasts.
 */
function spot(err: number, w: number, t: number, max: number) {
  let e = Math.atan2(Math.sin(err), Math.cos(err));
  const sp = Math.abs(w);
  if (sp > 1.2) {
    const d = Math.sign(w),
      stop = (w * w) / (2 * max);
    e *= d;
    if (e < stop - 1.3) {
      const on = e + 2 * Math.PI; // too late to stop at this one
      if (on < stop + 1.3 || on / Math.max(sp, 3.5) < t - 0.35) e = on;
    }
    e *= d;
  }
  const a = Math.abs(e),
    top = Math.min(Math.sqrt(1.7 * max * a), 4 * a),
    need = Math.min(5, a / Math.max(0.2, t - 0.3)),
    go = Math.sign(e) * Math.min(top, Math.max(w * e > 0 ? sp : 0, a < 0.6 ? 1.2 : 0, need)),
    lim = sp < 1.2 && a < 0.6 ? max * 0.3 : go * w > 0 && Math.abs(go) > sp ? max * 0.55 : max;
  return clamp((go - w) * 9, -lim, lim);
}
/** Seconds of air in the tanks. */ export const DIVE = 4.2;
export const HULL_POINTS: V3[] = [
  [0, -0.12, -1.4],
  [-0.4, -0.27, -0.85],
  [0.4, -0.27, -0.85],
  [0, -0.42, 0.05],
  [-0.54, -0.23, 0.1],
  [0.54, -0.23, 0.1],
  [0, -0.42, 1.2],
  [-0.53, -0.22, 1.32],
  [0.53, -0.22, 1.32],
].map(p => [p[0], p[1], p[2] - CG_AFT] as V3);
const TOP_POINTS: V3[] = [
  [0, 0.72, -0.35],
  [-0.5, 0.34, -0.7],
  [0.5, 0.34, -0.7],
  [-0.5, 0.32, 1.25],
  [0.5, 0.32, 1.25],
  [0, 1.25, 0.15],
];
const NOZZLE: V3 = [0, -0.24, 1.46],
  INTAKE: V3 = [0, -0.4, 0.95],
  FIN_Z = [-0.42, 0.72];
export const TUNE = {
  lift: 0.55,
  cf: 0.0092,
  draw: 0.12,
  prime: 20,
  suck: 1600,
  sl: 4.2,
  ease: 1,
  rd: 1800,
  skip: 1,
  part: 0.8,
  bite: 420,
  yd: 120,
  carve: 9,
  cap: 3.4,
  bv: 1.3,
  wk: 2.6,
  wr: 1.25,
  wb: 1.9,
  ws: 2,
  wv: 6.5,
  wf: 25,
  aim: 0.5,
  save: 12,
  over: 1,
  nose: 12,
};
export type Landing = 'clean' | 'sloppy' | 'wipeout';
export interface CraftEvent {
  type: 'land' | 'takeoff' | 'hit' | 'slam' | 'wipeout' | 'remount' | 'jump' | 'booster' | 'gate';
  v: number;
  grade?: Landing;
  angle?: number;
  pos: V3;
  air?: number;
}

export class Craft {
  id: number;
  spec: SkiSpec;
  isPlayer = false;
  pos: V3 = [0, 0.1, 0];
  vel: V3 = [0, 0, 0];
  q: Q4 = [0, 0, 0, 1];
  L: V3 = [0, 0, 0];
  w: V3 = [0, 0, 0]; // centre of mass state, L and w in world axes
  rider: V3 = [0, 0.82, 0.18];
  riderV: V3 = [0, 0, 0];
  riderOn = true;
  crouch = 0;
  pump = 0;
  boost = 0.35;
  boosting = false;
  /** 0 to 1: how deep in the slipstream of the craft in front. */
  draft = 0;
  steer = 0;
  wet = 0;
  intakeWet = false;
  airTime = 0;
  airborne = false;
  onTrack = false;
  trackId = -1;
  trackI = 0;
  trackAbove = true;
  gforce = 1;
  load = 0;
  slam = 0;
  /** 1 from a ramp or a hop until the hull is back on the water: full air control at once. */ ramp = 0;
  jumpCd = 0;
  wipe = 0;
  flipped = 0;
  speed = 0;
  fwd = 0;
  slip = 0;
  events: CraftEvent[] = [];
  surfN: V3 = [0, 1, 0];
  waterY = 0;
  brk = 0;
  faceSlope = 0;
  depth = 9;
  wall = 0;
  ghostly = false;
  lastV: V3 = [0, 0, 0];
  peakAir = 0;
  submerged = 0;
  invuln = 0;
  downforce = 0;
  /** Seconds of dive left while the ballast tanks are flooded, then -1 on the way up; how full the tanks are; how much the water has closed round the hull; metres under. */ dive = 0;
  flood = 0;
  deep = 0;
  under = 0;
  /** Throttle as the rider holds it: sound only. */ thr = 0;
  /** Hull contact patches for spray, foam and sound: x, y, z, strength, vx, vz (6 per patch). */
  spray = new Float32Array(6 * 24);
  sprayN = 0;
  private vol = new Float32Array(9);
  private near: number[] = [];
  private hit: Hit = { track: null as unknown as Track, i: 0, f: 0, side: 0, h: 0, nx: 0, ny: 1, nz: 0, d: 0 };
  /** Water current under the hull, m/s. */ cur: V3 = [0, 0, 0];
  constructor(id: number, spec: SkiSpec = SKIS[0]) {
    this.id = id;
    this.spec = spec;
  }
  get mass() {
    return this.spec.hull + (this.riderOn ? RIDER_M : 0);
  }
  /** Rider share of the centre-of-mass offset. */
  private k() {
    return this.riderOn ? RIDER_M / (this.spec.hull + RIDER_M) : 0;
  }
  hullOrigin(): V3 {
    const k = this.k(),
      c = qrot(this.q, this.rider);
    return [this.pos[0] - c[0] * k, this.pos[1] - c[1] * k, this.pos[2] - c[2] * k];
  }
  place(p: V3, q: Q4, v: V3 = [0, 0, 0]) {
    this.q = [...q];
    const k = this.k(),
      c = qrot(q, this.rider);
    this.pos = [p[0] + c[0] * k, p[1] + c[1] * k, p[2] + c[2] * k];
    this.vel = [...v];
    this.lastV = [...v];
    this.L = [0, 0, 0];
    this.w = [0, 0, 0];
    this.airTime = 0;
    this.airborne = false;
    this.wipe = 0;
    this.riderOn = true;
    this.trackId = -1;
    this.onTrack = false;
    this.vol.fill(-1);
    this.pump = 0;
    this.flipped = 0;
    this.invuln = 0.6;
    this.dive = this.flood = this.deep = this.under = 0;
    this.events.length = 0;
  }
  fwdV(): V3 {
    return qrot(this.q, [0, 0, -1]);
  }

  step(dt: number, inp: Input, env: Env) {
    const { spec } = this,
      ev = this.events;
    ev.length = 0;
    const on = this.riderOn,
      M = this.mass,
      k = this.k(),
      mu = on ? (spec.hull * RIDER_M) / M : 0;
    const thr = on ? clamp(inp.throttle, 0, 1) : 0,
      brk = on ? clamp(inp.brake, 0, 1) : 0;
    this.thr = thr;
    this.jumpCd -= dt;
    this.invuln -= dt;
    // --- rider: a mass on legs. Leaning moves the centre of gravity; its motion exchanges angular momentum with the hull.
    let st = on ? clamp(inp.steer, -1, 1) : 0; // the rider catches a slide: past a few m/s of sideways slip the bars ease off, so a full-lock turn does not end in a spin. Leaning in, or a touch of brake, holds the slide longer: a drift
    if (st !== 0 && !this.airborne && !this.onTrack) {
      const sv = -this.slip * Math.sign(st);
      st *= 1 - TUNE.ease * (1 - 0.6 * sat(Math.max(brk * 1.6, inp.leanX * Math.sign(st) * 1.2))) * sat((sv - TUNE.sl) / 2.6);
    }
    this.steer += clamp(st - this.steer, -dt * 5.5, dt * 5.5);
    const lx = on ? clamp(inp.leanX, -1, 1) : 0,
      ly = on ? clamp(inp.leanY, -1, 1) : 0,
      tuck = this.airborne && (Math.abs(ly) > 0.4 || Math.abs(lx) > 0.4) ? 1 : 0;
    const spd = Math.hypot(this.vel[0], this.vel[2]),
      carve = this.airborne ? 0 : this.steer * sat(spd / 9) * 0.85;
    const tx = 0.34 * clamp(lx + carve, -1, 1),
      tz = 0.18 + 0.4 * ly * -1 * -1,
      ty = 0.86 - 0.2 * tuck - 0.16 * this.crouch,
      R = this.rider,
      RV = this.riderV; // leanY +1 = back
    const gain = 110,
      dampR = 19;
    for (let a = 0; a < 3; a++) {
      const tgt = a === 0 ? tx : a === 1 ? ty : tz;
      RV[a] += (gain * (tgt - R[a]) - dampR * RV[a]) * dt;
      RV[a] = clamp(RV[a], -2.4, 2.4);
      R[a] += RV[a] * dt;
    }
    // --- basis
    const [qx, qy, qz, qw] = this.q,
      r00 = 1 - 2 * (qy * qy + qz * qz),
      r01 = 2 * (qx * qy - qz * qw),
      r02 = 2 * (qx * qz + qy * qw),
      r10 = 2 * (qx * qy + qz * qw),
      r11 = 1 - 2 * (qx * qx + qz * qz),
      r12 = 2 * (qy * qz - qx * qw),
      r20 = 2 * (qx * qz - qy * qw),
      r21 = 2 * (qy * qz + qx * qw),
      r22 = 1 - 2 * (qx * qx + qy * qy);
    const cbx = R[0] * k,
      cby = R[1] * k,
      cbz = R[2] * k,
      ox = this.pos[0] - (r00 * cbx + r01 * cby + r02 * cbz),
      oy = this.pos[1] - (r10 * cbx + r11 * cby + r12 * cbz),
      oz = this.pos[2] - (r20 * cbx + r21 * cby + r22 * cbz);
    const Ixx = spec.inertia[0] + mu * (R[1] * R[1] + R[2] * R[2]),
      Iyy = spec.inertia[1] + mu * (R[0] * R[0] + R[2] * R[2]),
      Izz = spec.inertia[2] + mu * (R[0] * R[0] + R[1] * R[1]);
    const lix = mu * (R[1] * RV[2] - R[2] * RV[1]),
      liy = mu * (R[2] * RV[0] - R[0] * RV[2]),
      liz = mu * (R[0] * RV[1] - R[1] * RV[0]); // rider's internal angular momentum
    const L = this.L;
    const bodyW = () => {
      const a = (r00 * L[0] + r10 * L[1] + r20 * L[2] - lix) / Ixx,
        b = (r01 * L[0] + r11 * L[1] + r21 * L[2] - liy) / Iyy,
        c = (r02 * L[0] + r12 * L[1] + r22 * L[2] - liz) / Izz;
      wbx = a;
      wby = b;
      wbz = c;
    };
    let wbx = 0,
      wby = 0,
      wbz = 0;
    bodyW();
    const wx = r00 * wbx + r01 * wby + r02 * wbz,
      wy = r10 * wbx + r11 * wby + r12 * wbz,
      wz = r20 * wbx + r21 * wby + r22 * wbz,
      vx = this.vel[0],
      vy = this.vel[1],
      vz = this.vel[2];
    let fx = 0,
      fy = -M * G,
      fz = 0,
      tqx = 0,
      tqy = 0,
      tqz = 0; // force and torque about the centre of mass, world axes
    const apply = (px: number, py: number, pz: number, ax: number, ay: number, az: number) => {
      fx += ax;
      fy += ay;
      fz += az;
      const rx = px - this.pos[0],
        ry = py - this.pos[1],
        rz = pz - this.pos[2];
      tqx += ry * az - rz * ay;
      tqy += rz * ax - rx * az;
      tqz += rx * ay - ry * ax;
    };
    const fdx = -r02,
      fdy = -r12,
      fdz = -r22,
      upx = r01,
      upy = r11,
      upz = r21,
      rtx = r00,
      rty = r10,
      rtz = r20;
    this.fwd = vx * fdx + vy * fdy + vz * fdz;
    this.speed = Math.hypot(vx, vy, vz);

    // --- diving: go in nose first with the weight forward and the ballast tanks flood, which leaves the hull a little heavier than the water it displaces
    if (this.dive > 0) {
      this.dive -= dt;
      if (!on || ly > -0.3 || this.dive <= 0) this.dive = -1;
    } else if (this.dive < 0 && (this.under < 0.2 || !on)) this.dive = 0;
    this.flood += clamp((this.dive > 0 ? 1 : 0) - this.flood, -dt * 0.8, dt * 18);
    this.deep += clamp((this.dive !== 0 ? 1 : 0) - this.deep, -dt * 5, dt * 18);
    const float = 1 - this.flood * (1 - (1.04 * M) / (RHO * VOLUME));

    // --- water
    const wtr = env.water;
    wtr.focus(ox, oz);
    this.under = wtr.h - oy;
    const top = sat(1.7 - this.under),
      smooth0 = 1 - 0.93 * this.deep;
    this.waterY = wtr.h;
    this.depth = wtr.depth;
    this.brk = wtr.brk;
    env.current(ox, oz, this.cur);
    let wetA = 0,
      impact = 0;
    this.sprayN = 0;
    const vol = this.vol;
    let hydro = 0,
      vi = 0,
      colV = 0,
      colX = 0,
      colZ = 0,
      colN = 0;
    const reach = oy - 1.9 < wtr.h + 1.5 || this.depth < 0.5;
    if (reach) {
      // Displaced volume pushes the interactive grid, 1/8 of the hull at a time. It is measured against the sea without the grid's own bump, or the hull would keep pumping itself up.
      const flush = () => {
        if (vi < 9) {
          const nv = colV;
          if (vol[vi] >= 0 && colN) {
            const dv = nv - vol[vi];
            if (Math.abs(dv) > 1e-6) wtr.fine.add(colX / colN, colZ / colN, clamp(dv, -0.12, 0.12) * 1.6 * top, 0.95);
          }
          vol[vi] = nv;
        }
        vi++;
        colV = colX = colZ = colN = 0;
      };
      for (let i = 0; i < NP; i++) {
        const p = PANELS[i],
          rx = r00 * p.x + r01 * p.y + r02 * p.z,
          ry = r10 * p.x + r11 * p.y + r12 * p.z,
          rz = r20 * p.x + r21 * p.y + r22 * p.z,
          px = ox + rx,
          py = oy + ry,
          pz = oz + rz;
        const h = wtr.near(px, pz),
          d = h - py,
          e = p.e + 0.03,
          da = d - wtr.fine.hh;
        if (p.kind < 2) {
          if (da > 0) colV += Math.min(da, 0.9) * Math.abs(p.ny) * p.a;
          colX += px;
          colZ += pz;
          colN++;
        }
        if (d < -e) {
          if (i % 9 === 8) flush();
          continue;
        }
        const wf = d > e ? 1 : (d + e) / (2 * e),
          A = p.a * wf;
        if (p.kind === 0) wetA += A;
        else if (p.kind === 2) this.submerged += 0;
        const nx = r00 * p.nx + r01 * p.ny + r02 * p.nz,
          ny = r10 * p.nx + r11 * p.ny + r12 * p.nz,
          nz = r20 * p.nx + r21 * p.ny + r22 * p.nz,
          lx2 = px - this.pos[0],
          ly2 = py - this.pos[1],
          lz2 = pz - this.pos[2];
        const ux = vx + wy * lz2 - wz * ly2 - wtr.vx - this.cur[0],
          uy = vy + wz * lx2 - wx * lz2 - wtr.vy,
          uz = vz + wx * ly2 - wy * lx2 - wtr.vz - this.cur[2],
          un = ux * nx + uy * ny + uz * nz,
          sp = Math.sqrt(ux * ux + uy * uy + uz * uz) + 1e-6;
        const hy = RHO * G * (d > 0 ? d : 0) * A * float,
          up = -hy * ny;
        hydro += up;
        fy += up;
        tqx += -lz2 * up;
        tqz += lx2 * up;
        let pr = 0; // hydrostatic: vertical part here, horizontal part from the surface slope below
        if (un > 0) {
          const q = 0.5 * RHO * (1.3 * un * un + TUNE.lift * un * Math.max(0, sp - un));
          pr += Math.min(q, 90000) + 380 * un;
          if (p.kind === 0 && q > impact) impact = q;
        } // planing lift and slamming
        else
          pr += Math.max(
            0.5 * RHO * 0.45 * un * sp + 380 * un,
            -Math.min((hy / A) * 0.65 + (p.kind === 0 ? TUNE.suck * sat((sp - 9) / 12) : 0), 4500),
          ); // suction, limited by ventilation
        const cf = 0.5 * RHO * TUNE.cf * spec.friction * sp * A,
          F = -pr * A * smooth0;
        const ax = F * nx - cf * (ux - un * nx),
          ay = F * ny - cf * (uy - un * ny),
          az = F * nz - cf * (uz - un * nz);
        fx += ax;
        fy += ay;
        fz += az;
        tqx += ly2 * az - lz2 * ay;
        tqy += lz2 * ax - lx2 * az;
        tqz += lx2 * ay - ly2 * ax;
        if (un > 0.45 && un * sp > 6 && d < 0.3 && this.sprayN < 24 && p.kind < 2) {
          const o = this.sprayN++ * 6;
          const S = this.spray;
          S[o] = px;
          S[o + 1] = h;
          S[o + 2] = pz;
          S[o + 3] = un * A * (1 + sp * 0.25) * 4;
          S[o + 4] = ux;
          S[o + 5] = uz;
        } // where the hull parts the surface, and how much water that throws
        if (i % 9 === 8) flush();
      }
      if (hydro > 0) {
        const e = 0.9,
          sx = (wtr.near(ox - e, oz) - wtr.near(ox + e, oz)) / (2 * e),
          sz = (wtr.near(ox, oz - e) - wtr.near(ox, oz + e)) / (2 * e),
          hb = Math.min(hydro, M * G * 1.6);
        fx += hb * clamp(sx, -1.2, 1.2);
        fz += hb * clamp(sz, -1.2, 1.2);
      } // buoyancy pushes down-slope: this is what surfs a wave
      // Flooded and under, the water closes round the hull instead of slamming into it: little drag along the keel, a lot across it, so it flies where it points.
      if (this.deep > 0.01) {
        const ur = vx * rtx + vy * rty + vz * rtz,
          uu = vx * upx + vy * upy + vz * upz,
          ua = this.fwd,
          sp = this.speed,
          c = 0.5 * RHO * this.deep * sat(this.wet * 1.5) * (M / 374),
          a = -c * 0.075 * sp * ua,
          b = -c * 0.9 * sp * ur,
          e = -c * 1.1 * sp * uu;
        fx += a * fdx + b * rtx + e * upx;
        fy += a * fdy + b * rty + e * upy;
        fz += a * fdz + b * rtz + e * upz;
      }
      // moving through the water carves a trough and throws the water aside: this is what makes the wake
      const planing = sat(wetA / (BOTTOM * 0.2)),
        us = Math.hypot(vx, vz);
      if (wetA > 0.02 && us > 1.5 && top > 0) {
        // Deepest near the hump speed. Beyond it the hull rides on top, and the same weight presses on ever more metres of water each second.
        const m = ((top * planing * us * (0.5 + Math.min(us, 20) / TUNE.wv)) / (1 + Math.max(0, us - 15) / TUNE.wf)) * dt,
          sx = r00,
          sz = r20,
          bx = ox + r02 * TUNE.wb,
          bz = oz + r22 * TUNE.wb,
          q = 0.17 * TUNE.wk * m,
          sw = TUNE.ws,
          wr = TUNE.wr;
        wtr.fine.add(bx, bz, -q, wr);
        wtr.fine.add(bx + sx * sw, bz + sz * sw, q * 0.5, wr);
        wtr.fine.add(bx - sx * sw, bz - sz * sw, q * 0.5, wr);
      }
      // sponsons and keel: thin lifting plates that let the hull carve instead of skidding
      const wetS = sat(wetA / (BOTTOM * 0.3));
      if (wetS > 0) {
        const gw = wetS * spec.grip;
        for (const zf of FIN_Z) {
          const rx = r02 * zf,
            rz = r22 * zf,
            ux = vx + wy * rz - wz * r12 * zf - wtr.vx - this.cur[0],
            uz = vz + wx * r12 * zf - wy * rx - wtr.vz - this.cur[2],
            lat = ux * rtx + uz * rtz,
            fo = Math.abs(ux * fdx + uz * fdz);
          const fr = zf < 0,
            cap = (fr ? 5600 : 3700) * TUNE.cap * gw * (M / 374),
            f = -clamp((300 + (fr ? 170 + TUNE.bite * Math.abs(this.steer) : 235) * fo) * lat * gw, -cap, cap);
          apply(ox + rx, this.pos[1] - 0.1, oz + rz, f * rtx, 0, f * rtz);
          if (zf > 0) this.slip = lat;
        }
      }
    } else vol.fill(0);
    {
      const m = env.map,
        k = Math.hypot(m.gx, m.gz) || 1;
      this.surfing = wtr.brk > 0.35 && (vx * m.gx + vz * m.gz) / k > 3.5 && oy > -0.6;
    }
    this.wet = wetA / BOTTOM;
    this.slam = impact;
    if (this.wet === 0) this.slip = 0;

    // --- land
    let grounded = 0;
    if (this.depth < 1.6 || (this.under > 0.8 && env.map.ground(ox, oz) > oy - 2.4))
      for (const p of HULL_POINTS) {
        const rx = r00 * p[0] + r01 * p[1] + r02 * p[2],
          ry = r10 * p[0] + r11 * p[1] + r12 * p[2],
          rz = r20 * p[0] + r21 * p[1] + r22 * p[2],
          px = ox + rx,
          py = oy + ry,
          pz = oz + rz,
          g = env.map.ground(px, pz) - py;
        if (g > 0) {
          const n = env.map.normal(px, pz),
            lx2 = px - this.pos[0],
            ly2 = py - this.pos[1],
            lz2 = pz - this.pos[2],
            ux = vx + wy * lz2 - wz * ly2,
            uy = vy + wz * lx2 - wx * lz2,
            uz = vz + wx * ly2 - wy * lx2,
            un = ux * n[0] + uy * n[1] + uz * n[2],
            N = Math.max(0, Math.min(g * n[1], 0.5) * 42000 - un * 2600),
            tx2 = ux - un * n[0],
            ty2 = uy - un * n[1],
            tz2 = uz - un * n[2],
            ts = Math.hypot(tx2, ty2, tz2) + 0.4,
            mf = (0.42 * N) / ts;
          apply(px, py, pz, N * n[0] - mf * tx2, N * n[1] - mf * ty2, N * n[2] - mf * tz2);
          grounded++;
          if (un < -9) this.crash(Math.abs(un));
        }
      }

    // --- tracks: continuous contact against the swept deck
    let film = 0,
      contacts = 0;
    this.wall = 0;
    const set = env.tracks;
    let nearT = this.trackId >= 0;
    let cn: V3 | null = null;
    if (!nearT) {
      set.near(ox, oy, oz, this.near);
    } else {
      // keep following the pass we are on; look around only if we leave it
      const t = set.tracks[this.trackId],
        fi = set.locate(t, this.trackI, ox, oy, oz);
      this.trackI = Math.round(fi);
      const ok = set.probe(t, fi, ox, oy, oz, this.hit, 1.2);
      if (!ok || this.hit.h > 7 || this.hit.h < -4) {
        this.trackId = -1;
        set.near(ox, oy, oz, this.near);
        nearT = false;
      } else this.near.length = 0;
    }
    if (!nearT)
      for (const c of this.near) {
        const t = set.tracks[(c / 65536) | 0],
          fi = set.locate(t, c & 65535, ox, oy, oz);
        if (!set.probe(t, fi, ox, oy, oz, this.hit, 1)) continue;
        if (this.hit.h > 4 || this.hit.h < -3.5) continue;
        this.trackId = (c / 65536) | 0;
        this.trackI = Math.round(fi);
        this.trackAbove = this.hit.h > -THICK * 0.5;
        break;
      }
    if (this.trackId >= 0) {
      const t = set.tracks[this.trackId],
        h = this.hit;
      const fi0 = set.locate(t, this.trackI, ox, oy, oz);
      set.probe(t, fi0, ox, oy, oz, h, 2);
      if (this.trackAbove) {
        const tt: V3 = [t.t[h.i * 3], t.t[h.i * 3 + 1], t.t[h.i * 3 + 2]];
        let deep = 0,
          dn: V3 = [0, 1, 0];
        const nP = HULL_POINTS.length;
        for (let j = 0; j < nP + TOP_POINTS.length; j++) {
          const top = j >= nP,
            p = top ? TOP_POINTS[j - nP] : HULL_POINTS[j],
            rx = r00 * p[0] + r01 * p[1] + r02 * p[2],
            ry = r10 * p[0] + r11 * p[1] + r12 * p[2],
            rz = r20 * p[0] + r21 * p[1] + r22 * p[2],
            px = ox + rx,
            py = oy + ry,
            pz = oz + rz;
          const fi = set.locate(t, h.i, px, py, pz);
          if (!set.probe(t, fi, px, py, pz, h) || h.d > 0.05 || h.d < -3) continue;
          const lx2 = px - this.pos[0],
            ly2 = py - this.pos[1],
            lz2 = pz - this.pos[2],
            ux = vx + wy * lz2 - wz * ly2,
            uy = vy + wz * lx2 - wx * lz2,
            uz = vz + wx * ly2 - wy * lx2,
            un = ux * h.nx + uy * h.ny + uz * h.nz,
            pen = Math.max(0, 0.03 - h.d);
          if (-h.d > deep) {
            deep = -h.d;
            dn = [h.nx, h.ny, h.nz];
          }
          const N = Math.max(0, Math.min(pen, 0.3) * 58000 * (M / 374) - un * 2700 * (M / 374));
          if (top) {
            const s = Math.hypot(ux, uy, uz) + 0.3;
            apply(px, py, pz, N * h.nx - (0.35 * N * ux) / s, N * h.ny - (0.35 * N * uy) / s, N * h.nz - (0.35 * N * uz) / s);
            if (j === nP + 5 || un < -5) this.crash(Math.abs(un) + 6);
            continue;
          }
          contacts++;
          cn = [h.nx, h.ny, h.nz];
          if (Math.abs(h.side) > t.w[h.i] - 1.0 && t.half[h.i] < 0.5) this.wall = Math.max(this.wall, sat(N / 3000));
          // film friction: slick along the hull, sponson bite across it
          let sx = rtx - h.nx * (rtx * h.nx + rty * h.ny + rtz * h.nz),
            sy = rty - h.ny * (rtx * h.nx + rty * h.ny + rtz * h.nz),
            sz = rtz - h.nz * (rtx * h.nx + rty * h.ny + rtz * h.nz);
          const sl = Math.hypot(sx, sy, sz) || 1;
          sx /= sl;
          sy /= sl;
          sz /= sl;
          const gx = sy * h.nz - sz * h.ny,
            gy = sz * h.nx - sx * h.nz,
            gz = sx * h.ny - sy * h.nx,
            lon = ux * gx + uy * gy + uz * gz,
            lat = ux * sx + uy * sy + uz * sz + (p[2] < -0.3 ? this.steer * 0.13 * lon : p[2] > 0.5 ? -this.steer * 0.035 * lon : 0); // leaning sets the front edge of the hull into the turn
          const cap = (p[2] > 0.5 ? 1.45 : p[2] < -0.3 ? 0.92 : 1) * N * spec.grip + 60,
            fl = -clamp(lat * 760, -cap, cap),
            fo = -(0.012 * N * Math.sign(lon) + 0.9 * lon);
          apply(px, py, pz, N * h.nx + fl * sx + fo * gx, N * h.ny + fl * sy + fo * gy, N * h.nz + fl * sz + fo * gz);
        }
        set.probe(t, fi0, ox, oy, oz, h, 2);
        film = contacts > 0 || (h.h < 0.75 && h.h > -0.5) ? 1 : 0;
        if (on && h.h < 3.2 && h.h > -0.6 && (contacts > 0 || h.h < 0.8 || Math.abs(ly) + Math.abs(lx) < 0.3)) {
          // the rider balances the hull on the deck: attitude only, bounded, gone as soon as contact is lost
          const a = h.i * 3,
            b = Math.min(t.n - 1, h.i + 4) * 3,
            Ux = t.u[a],
            Uy = t.u[a + 1],
            Uz = t.u[a + 2],
            dl = ((b - a) / 3) * t.ds || 1,
            al = vx * tt[0] + vy * tt[1] + vz * tt[2],
            dx = (t.u[b] - Ux) / dl,
            dy = (t.u[b + 1] - Uy) / dl,
            dz = (t.u[b + 2] - Uz) / dl;
          const hf = h.h > 0.8 ? 0 : t.half[h.i],
            qx2 = lerp(Ux, h.nx, hf),
            qy2 = lerp(Uy, h.ny, hf),
            qz2 = lerp(Uz, h.nz, hf);
          let ex = upy * qz2 - upz * qy2,
            ey = upz * qx2 - upx * qz2,
            ez = upx * qy2 - upy * qx2;
          ex = ex * 7000 - (wx - (Uy * dz - Uz * dy) * al) * 720;
          ey = ey * 7000 - (wy - (Uz * dx - Ux * dz) * al) * 720;
          ez = ez * 7000 - (wz - (Ux * dy - Uy * dx) * al) * 720;
          const s = ex * Ux + ey * Uy + ez * Uz;
          ex -= s * Ux;
          ey -= s * Uy;
          ez -= s * Uz;
          const m = Math.hypot(ex, ey, ez),
            cap = (contacts > 0 || h.h < 0.8 ? 4200 : 900) * (M / 374),
            q = m > cap ? cap / m : 1;
          tqx += ex * q;
          tqy += ey * q;
          tqz += ez * q;
        }
        if (deep > 0.16) {
          const c = deep - 0.14;
          this.pos[0] += dn[0] * c;
          this.pos[1] += dn[1] * c;
          this.pos[2] += dn[2] * c;
          const un = this.vel[0] * dn[0] + this.vel[1] * dn[1] + this.vel[2] * dn[2];
          if (un < 0) {
            this.vel[0] -= dn[0] * un;
            this.vel[1] -= dn[1] * un;
            this.vel[2] -= dn[2] * un;
          }
        } // hard stop: nothing passes through the deck
        const bv = t.boost[h.i];
        if (bv > 0 && h.h < 1.6 && film) {
          const al = vx * tt[0] + vy * tt[1] + vz * tt[2];
          if (al < bv) {
            const a = Math.min((bv - al) * 7, 46) * M;
            fx += a * tt[0];
            fy += a * tt[1];
            fz += a * tt[2];
          }
          if (!this.inBooster) {
            ev.push({ type: 'booster', v: bv, pos: [ox, oy, oz] });
            this.inBooster = true;
          }
        } else this.inBooster = false;
      } else if (h.h > -THICK - 0.75 && Math.abs(h.side) < t.w[h.i]) {
        const pen = h.h + THICK + 0.75,
          un = vx * h.nx + vy * h.ny + vz * h.nz,
          N = Math.max(0, pen * 40000 + un * 3000);
        fx -= N * t.u[h.i * 3];
        fy -= N * t.u[h.i * 3 + 1];
        fz -= N * t.u[h.i * 3 + 2];
        if (un > 8) this.crash(un);
      } else if (h.h < -3 || Math.abs(h.side) > t.w[h.i] + 1) this.trackId = -1;
    }
    this.onTrack = film > 0 && contacts > 0;
    this.trackWall = this.onTrack && !!cn && Math.abs(cn[1]) < 0.45;

    // --- jet pump
    const ix = ox + r00 * INTAKE[0] + r01 * INTAKE[1] + r02 * INTAKE[2],
      iy = oy + r10 * INTAKE[0] + r11 * INTAKE[1] + r12 * INTAKE[2],
      iz = oz + r20 * INTAKE[0] + r21 * INTAKE[1] + r22 * INTAKE[2];
    const wetI = film ? 1 : reach ? sat((wtr.near(ix, iz) - iy + TUNE.draw) / 0.1) : 0;
    this.intakeWet = wetI > 0.05;
    this.pump = wetI === 0 ? 0 : this.pump + (wetI - this.pump) * Math.min(1, dt * TUNE.prime);
    this.boosting = on && inp.boost && this.boost > 0 && thr > 0.1;
    if (this.boosting) this.boost = Math.max(0, this.boost - dt * (this.pump > 0.1 ? 0.2 : 0.06));
    const T0 = this.boosting ? spec.boostThrust : spec.thrust,
      vj = this.boosting ? spec.vJet * TUNE.bv : spec.vJet;
    let T =
      T0 *
      Math.pow(thr, 1.15) *
      (film ? Math.max(0, 1 - Math.max(0, this.fwd) / (this.boosting ? 43 : 31)) * 1.25 : Math.max(0.12, 1 - Math.max(0, this.fwd) / vj));
    if (brk > 0.05) T = thr > 0.2 && brk < 0.5 ? T * 0.4 : -spec.thrust * 0.62 * brk * (this.fwd > 0 ? 1 : Math.max(0, 1 + this.fwd / 6.5));
    T *= this.pump * (film ? 0.92 : 1);
    this.load = on ? (this.pump > 0.1 ? Math.min(1, Math.abs(T) / (spec.boostThrust * 0.77)) : 0) : 0;
    if (T !== 0) {
      const de = this.steer * spec.steer * (T < 0 ? -0.8 : 1 + TUNE.part * (1 - thr)),
        cs = Math.cos(de),
        sn = Math.sin(de),
        sideK = film ? 0.7 : 1;
      const jx = (fdx * cs - rtx * sn * sideK) * T,
        jy = (fdy * cs - rty * sn * sideK) * T,
        jz = (fdz * cs - rtz * sn * sideK) * T;
      const nzx = ox + r01 * NOZZLE[1] + r02 * NOZZLE[2],
        nzy = oy + r11 * NOZZLE[1] + r12 * NOZZLE[2],
        nzz = oz + r21 * NOZZLE[1] + r22 * NOZZLE[2];
      // thrust acts at the nozzle; its pitch lever is reduced because the intake duct carries part of the reaction
      fx += jx;
      fy += jy;
      fz += jz;
      const rx = nzx - this.pos[0],
        ry = (nzy - this.pos[1]) * 0.35,
        rz = nzz - this.pos[2];
      tqx += ry * jz - rz * jy * 0.35;
      tqy += rz * jx - rx * jz;
      tqz += (rx * jy - ry * jx) * 0.35;
      if (!film && this.pump > 0.2 && top > 0) wtr.fine.push(nzx + r02 * 0.8, nzz + r22 * 0.8, -jx * 0.00016, -jz * 0.00016);
    }
    // --- honest help: roll into turns on the water, and a bounded body-english torque in the air
    const wet = this.wet > 0.02 || film > 0;
    if (wet && on && !film) {
      const tgt = (this.steer * sat(spd / 8) * 0.42 + lx * 0.2) * this.settle,
        roll = Math.asin(clamp(-r10, -1, 1)),
        // heeled well past any turn: the rider throws their weight across before the edge trips the hull
        over = upy > 0 ? TUNE.over * smooth(0.5, 0.75, Math.abs(roll)) : 0,
        cap = 3400 + 3600 * over;
      const t =
        clamp((tgt - roll) * (5200 + 4000 * over) + wbz * TUNE.rd * (1 + over), -cap, cap) * sat(this.wet * (14 + 36 * over)) * (M / 374);
      tqx += fdx * t;
      tqy += fdy * t;
      tqz += fdz * t;
      const yw =
        -(wby * TUNE.yd * Math.max(4, Math.abs(this.fwd)) + roll * TUNE.carve * this.fwd * Math.abs(this.fwd)) *
        sat(this.wet * 14) *
        (M / 374);
      tqx += upx * yw;
      tqy += upy * yw;
      tqz += upz * yw;
      // a crest has kicked the stern up and the nose is about to dig in: weight back, unless the player is leaning forward
      const dip = Math.atan2(vy * 0.55, Math.max(spd, 6)) - 0.25 - (Math.atan2(fdy, upy) + wbx * 0.15),
        pt =
          clamp(ly * 520, -520, 520) +
          (ly > -0.15 && upy > 0 && this.dive === 0 ? sat(dip / 0.4) * TUNE.nose * Ixx * sat(this.wet * 20) : 0);
      tqx += rtx * pt;
      tqy += rty * pt;
      tqz += rtz * pt;
    }
    if (this.deep > 0.01 && on && !film) {
      // under water the rider flies the hull: nose down while the lean is held, level above the seabed, nose up once the tanks blow
      const room = oy - env.map.ground(ox, oz),
        aim = this.dive > 0 ? lerp(0.12, -0.6, sat(Math.min(room - 1.6, 6 - this.under) / 2.4)) : 0.5,
        p0 = Math.asin(clamp(fdy, -1, 1)),
        pit = upy < 0 ? (fdy < 0 ? -Math.PI : Math.PI) - p0 : p0,
        t =
          clamp((aim - pit) * 7500 - wbx * 3400, -6500, 6500) *
          this.deep *
          Math.max(sat(this.under + 0.4), this.dive > 0 ? sat(this.wet * 5) : 0) *
          (M / 374);
      tqx += rtx * t;
      tqy += rty * t;
      tqz += rtz * t;
    }
    if (this.airborne && on) {
      const vh = Math.hypot(vx, vz),
        left = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * Math.max(0, oy - wtr.h - 0.4)))) / G, // seconds until the water
        long = this.airTime + left;
      // bars still turned from before the take-off are not a wish to spin, unless there is time to get all the way round
      if (this.airTime < 0.12) this.carry = Math.abs(inp.steer) > 0.15 ? Math.sign(inp.steer) : 0;
      else if (inp.steer * this.carry < 0.15) this.carry = 0;
      const jump = Math.max(this.ramp, sat((this.airTime - 0.22) / 0.25)),
        short = (1 - this.ramp) * sat((1.75 - long) / 0.2),
        turn = this.carry ? short : 0,
        cs = this.steer * (1 - turn),
        sk = (1 - jump) * TUNE.skip * (M / 374),
        A = spec.assist * jump,
        cap = (w: number, cmd: number, max: number, t: number) => (cmd * w > 0 && Math.abs(w) >= max * Math.abs(cmd) ? 0 : cmd * t);
      /* a skip across the chop is not a jump: air control fades in after 0.2 s */ let px = cap(wbx, ly, 5.6, 1650 * A * (Ixx / 330)),
        pz = cap(-wbz, lx, 6.4, 520 * A * (Izz / 75)) * -1,
        py = cap(-wby, cs, 5.4, 1250 * A * (Iyy / 300)) * -1;
      const idle = (c: number) => Math.abs(c) < 0.15;
      // With the stick centred the rider spots the landing: they open up to stop the spin the right way round, with about the torque that leaning back against it would give.
      if (idle(ly))
        px += spot(Math.atan2(vy * 0.55, Math.max(vh, 6)) - Math.atan2(fdy, upy), wbx, left, 7.5) * (1 - r10 * r10) ** 2 * Ixx * A;
      // in a flip they keep the machine from falling off its axis: the bars stay level all the way round
      const flip = idle(lx) && idle(cs) ? sat(Math.abs(wbx) - 1) * sat(3.5 - Math.abs(wbz)) * sat(3.5 - Math.abs(wby)) * A : 0,
        tip = clamp(-9 * r10 - 4.5 * (wbz * upy + wby * fdy), -5, 5) * flip;
      if (idle(lx)) pz += (spot(-Math.atan2(r10, upy), wbz, left, 9) * (1 - fdy * fdy) ** 2 * A * (1 - flip) + tip * upy) * Izz;
      py += tip * fdy * Iyy;
      if (idle(cs) || jump < 0.5) {
        const up2 = sat((upy - 0.2) * 2) * sat(vh / 8 - 0.4) * jump;
        py += lerp(
          -clamp(wby * 200, -260, 260),
          spot(Math.atan2(vx * fdz - vz * fdx, vx * fdx + vz * fdz) - TUNE.aim * turn * this.steer, wby, left, 5) * Iyy,
          up2,
        );
      }
      // Thrown off a wave in the middle of a carve: if the hull is going to come down on its side or broadside on, the rider heaves it back, just enough.
      if (short > 0 && upy > 0) {
        const save = (a: number, w: number, lo = -0.7, most = TUNE.save) => {
          const end = a + w * left;
          return clamp((-2 * (end - clamp(end, lo, 0.7))) / (left * left + 0.03), -most, most) * short;
        };
        if (idle(cs) && vh > 5) py += save(Math.atan2(vz * fdx - vx * fdz, vx * fdx + vz * fdz), wby) * Iyy;
        if (idle(lx)) pz += save(Math.atan2(r10, upy), wbz) * Izz;
        if (idle(ly)) px += save(Math.atan2(fdy, upy) - Math.atan2(vy * 0.55, Math.max(vh, 6)), wbx, -0.22, TUNE.nose) * Ixx;
      }
      px -= clamp(wbx * 520, -700, 700) * sk;
      pz -= clamp(wbz * 420, -700, 700) * sk; // legs and arms soak up a skip; a real jump keeps every bit of its spin
      tqx += rtx * px + upx * py - fdx * pz;
      tqy += rty * px + upy * py - fdy * pz;
      tqz += rtz * px + upz * py - fdz * pz;
    }
    if (inp.jump && on && this.jumpCd <= 0 && (this.wet > 0.03 || film > 0)) {
      const J = 3.1 * M;
      const n: V3 = cn ?? [upx * 0.5, 0.5 + upy * 0.5, upz * 0.5];
      this.vel[0] += (n[0] * J) / M;
      this.vel[1] += (n[1] * J) / M;
      this.vel[2] += (n[2] * J) / M;
      const pt = 190 * (0.25 + ly * 1.1);
      L[0] += rtx * pt;
      L[1] += rty * pt;
      L[2] += rtz * pt;
      this.jumpCd = 0.75;
      this.ramp = 1;
      ev.push({ type: 'jump', v: 3.1, pos: [ox, oy, oz] });
      wtr.fine.add(ox, oz, -0.35, 1.4);
    }
    // --- air
    const ax = vx - env.wind[0],
      ay = vy - env.wind[1],
      az = vz - env.wind[2],
      as = Math.hypot(ax, ay, az),
      fr = Math.abs(ax * fdx + ay * fdy + az * fdz) / (as + 1e-6),
      cda = lerp(1.75, 0.62, fr * fr) * (this.wet > 0.02 ? 0.8 : 1) * (1 - 0.5 * this.draft),
      dr = 0.5 * 1.2 * cda * as;
    fx -= dr * ax;
    fy -= dr * ay;
    fz -= dr * az;
    // --- solid objects
    env.col.collide(this, ox, oy, oz, dt);
    // --- integrate; the water carried along with the hull adds inertia
    const am = this.wet * 0.55,
      mh = M * (1 + am * 0.35),
      mv = M * (1 + am);
    this.vel[0] += (fx / mh) * dt;
    this.vel[1] += (fy / mv) * dt;
    this.vel[2] += (fz / mh) * dt;
    const ai = 1 / (1 + am * 0.7);
    L[0] += tqx * dt * ai;
    L[1] += tqy * dt * ai;
    L[2] += tqz * dt * ai;
    if (this.wet > 0.02) {
      const d = Math.exp(-dt * 1.1 * sat(this.wet * 3));
      L[0] *= d;
      L[1] *= d;
      L[2] *= d;
    }
    if (film && contacts) {
      const d = Math.exp(-dt * 1.4);
      L[0] *= d;
      L[1] *= d;
      L[2] *= d;
    }
    const lm = Math.hypot(L[0], L[1], L[2]);
    if (lm > 5200) {
      const s = 5200 / lm;
      L[0] *= s;
      L[1] *= s;
      L[2] *= s;
    }
    bodyW();
    const Wx = r00 * wbx + r01 * wby + r02 * wbz,
      Wy = r10 * wbx + r11 * wby + r12 * wbz,
      Wz = r20 * wbx + r21 * wby + r22 * wbz;
    this.w = [Wx, Wy, Wz];
    const h2 = dt * 0.5;
    this.q = qnorm([
      qx + h2 * (Wx * qw + Wy * qz - Wz * qy),
      qy + h2 * (Wy * qw + Wz * qx - Wx * qz),
      qz + h2 * (Wz * qw + Wx * qy - Wy * qx),
      qw - h2 * (Wx * qx + Wy * qy + Wz * qz),
    ]);
    this.pos[0] += this.vel[0] * dt;
    this.pos[1] += this.vel[1] * dt;
    this.pos[2] += this.vel[2] * dt;
    const gA =
      ((this.vel[0] - this.lastV[0]) * upx + (this.vel[1] - this.lastV[1]) * upy + (this.vel[2] - this.lastV[2]) * upz) / dt / G + upy;
    this.gforce += (clamp(gA, -4, 14) - this.gforce) * Math.min(1, dt * 16);
    this.crouch += (sat((this.gforce - 1.3) / 3.5) - this.crouch) * Math.min(1, dt * 12);
    this.lastV = [...this.vel];

    // --- take-off, landing and capsize
    const leapt = this.ramp > 0 || this.airTime > 1;
    if (film) this.ramp = 1;
    else if (this.wet > 0.05 && this.jumpCd < 0.45) this.ramp = 0;
    const touching = this.wet > 0.015 || contacts > 0 || grounded > 0 || hydro > M * G * 0.25;
    this.settle = touching ? Math.min(1, this.settle + dt * 2.6) : Math.max(0, this.settle - dt * 6);
    if (!touching) {
      this.airTime += dt;
      if (!this.airborne && this.airTime > 0.1) {
        this.airborne = true;
        ev.push({ type: 'takeoff', v: this.speed, pos: [ox, oy, oz] });
      }
      if (this.airborne) this.preV = [vx, vy, vz];
    } else {
      if (this.airborne) {
        let n: V3;
        if (cn) n = cn;
        else if (grounded) n = env.map.normal(ox, oz);
        else {
          wtr.normalAt(ox, oz, 0.9);
          n = [wtr.nx, wtr.ny, wtr.nz];
          wtr.focus(ox, oz);
        }
        this.surfN = n;
        const sv: V3 = cn ? [0, 0, 0] : [wtr.vx, wtr.vy, wtr.vz],
          vn = -((this.preV[0] - sv[0]) * n[0] + (this.preV[1] - sv[1]) * n[1] + (this.preV[2] - sv[2]) * n[2]),
          tilt = Math.acos(clamp(upx * n[0] + upy * n[1] + upz * n[2], -1, 1)),
          air = this.airTime;
        const vh = Math.hypot(this.preV[0], this.preV[2]),
          yawOff =
            vh > 7 ? Math.acos(clamp((this.preV[0] * fdx + this.preV[2] * fdz) / (vh * Math.max(0.2, Math.hypot(fdx, fdz))), -1, 1)) : 0;
        const dive =
          on && leapt && !cn && !grounded && ly < -0.55 && fdy < -0.2 && fdy > -0.97 && Math.abs(rty) < 0.5 && vn < 25 && this.depth > 2.4; // nose first with the weight held forward: a dive, however steep
        const grade: Landing =
          air < 0.45
            ? 'clean'
            : dive
              ? tilt > 1.13
                ? 'sloppy'
                : 'clean'
              : tilt > 1.13 || vn > 25 || (yawOff > 1.75 && yawOff < 2.6 && vh > 14)
                ? 'wipeout'
                : tilt > 0.5 || vn > 15 + 7 * (1 - tilt * 2) || yawOff > 0.8
                  ? 'sloppy'
                  : 'clean';
        if (dive) this.dive = DIVE;
        ev.push({ type: 'land', v: vn, grade, angle: tilt, pos: [ox, oy, oz], air });
        if (!cn) wtr.fine.add(ox, oz, -clamp(vn, 0, 20) * 0.085, 1.7);
        if (grade === 'wipeout') this.crash(20);
      }
      this.airTime = 0;
      this.airborne = false;
    }
    if (on && upy < (this.dive > 0 ? -0.8 : -0.2) && !film && reach && oy + upy * 1.25 < this.waterY - 0.1) this.crash(20); // head under
    if (wet && upy < 0.1 && !film) {
      this.flipped += dt;
      if (this.flipped > 0.9) this.crash(20);
    } else this.flipped = Math.max(0, this.flipped - dt * 2);
    if (!on && !film && this.wet > 0) {
      const s = upy < 0 ? 1100 : 600;
      L[0] += (-upz + (upy < -0.98 ? rtx : 0)) * s * dt;
      L[2] += (upx + (upy < -0.98 ? rtz : 0)) * s * dt;
    } // the empty hull rights itself, as real ones are ballasted to
    if (!Number.isFinite(this.pos[0] + this.vel[0] + this.q[0])) throw new Error('craft state diverged');
  }
  /** 0 just after a landing, 1 once the hull has settled: the rider does not throw weight into a turn mid-impact. */ settle = 1;
  inBooster = false;
  /** The way the bars were already turned at take-off, 0 once they have been let go. */ carry = 0;
  preV: V3 = [0, 0, 0];
  /** Riding along with a breaking wave, on its face. */ surfing = false;
  /** The deck under us is close to vertical. */ trackWall = false;
  crash(v: number) {
    if (!this.riderOn || this.invuln > 0 || v < 8) return;
    this.throwRider(v);
  }
  /** Separate the rider's mass from the hull, conserving momentum. */
  throwRider(v: number) {
    const o = this.hullOrigin();
    this.riderOn = false;
    this.pos = o;
    this.wipe = 0;
    this.boosting = false;
    this.events.push({ type: 'wipeout', v, pos: [...o] });
  }
  remount() {
    const o = this.hullOrigin();
    this.riderOn = true;
    this.rider = [0, 0.82, 0.18];
    this.riderV = [0, 0, 0];
    const c = qrot(this.q, this.rider),
      k = this.k();
    this.pos = [o[0] + c[0] * k, o[1] + c[1] * k, o[2] + c[2] * k];
    this.invuln = 1.6;
    this.wipe = 0;
    this.flipped = 0;
    this.events.push({ type: 'remount', v: 0, pos: o });
  }
  snapshot() {
    return structuredClone({
      pos: this.pos,
      vel: this.vel,
      q: this.q,
      L: this.L,
      w: this.w,
      rider: this.rider,
      riderV: this.riderV,
      riderOn: this.riderOn,
      crouch: this.crouch,
      pump: this.pump,
      boost: this.boost,
      boosting: this.boosting,
      draft: this.draft,
      steer: this.steer,
      wet: this.wet,
      intakeWet: this.intakeWet,
      airTime: this.airTime,
      airborne: this.airborne,
      onTrack: this.onTrack,
      trackId: this.trackId,
      trackI: this.trackI,
      trackAbove: this.trackAbove,
      gforce: this.gforce,
      ramp: this.ramp,
      carry: this.carry,
      jumpCd: this.jumpCd,
      wipe: this.wipe,
      flipped: this.flipped,
      lastV: this.lastV,
      preV: this.preV,
      invuln: this.invuln,
      dive: this.dive,
      flood: this.flood,
      deep: this.deep,
      under: this.under,
      inBooster: this.inBooster,
      settle: this.settle,
      surfing: this.surfing,
      trackWall: this.trackWall,
      slam: this.slam,
      slip: this.slip,
      load: this.load,
      surfN: this.surfN,
      submerged: this.submerged,
      vol: this.vol,
      speed: this.speed,
      fwd: this.fwd,
      waterY: this.waterY,
      brk: this.brk,
      depth: this.depth,
    });
  }
  restore(s: ReturnType<Craft['snapshot']>) {
    Object.assign(this, structuredClone(s));
  }
}
