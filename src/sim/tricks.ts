// Trick detection from real motion: rotation is the integral of body angular velocity, not a scripted move.
import { clamp } from '../core/math.ts';
import type { Craft } from './craft.ts';
export const GRABS = ['', 'Superman', 'No-Hander', 'Can-Can', 'Seat Grab', 'Rocket'] as const;
export interface Trick {
  id: string;
  name: string;
  value: number;
}
export interface ChainItem extends Trick {
  gained: number;
}
export class Combo {
  items: ChainItem[] = [];
  grace = 0;
  sum = 0;
  distinct = 0;
  landed = 0;
  private seen = new Map<string, number>();
  banked = 0;
  last: { total: number; items: number; distinct: number; grade: string } | null = null;
  add(t: Trick) {
    const n = this.seen.get(t.id) ?? 0,
      gained = Math.round(t.value * Math.pow(0.6, n));
    this.seen.set(t.id, n + 1);
    this.items.push({ ...t, gained });
    this.sum += gained;
    this.distinct = this.seen.size;
    this.grace = 2.6;
    return gained;
  }
  get total() {
    return this.sum * this.distinct;
  }
  get active() {
    return this.items.length > 0;
  }
  bank() {
    const total = this.total;
    if (this.items.length) this.last = { total, items: this.items.length, distinct: this.distinct, grade: 'bank' };
    this.reset();
    return total;
  }
  lose() {
    const t = this.total;
    if (this.items.length) this.last = { total: t, items: this.items.length, distinct: this.distinct, grade: 'lost' };
    this.reset();
  }
  reset() {
    this.items = [];
    this.seen.clear();
    this.sum = 0;
    this.distinct = 0;
    this.grace = 0;
  }
  snapshot() {
    return structuredClone({
      items: this.items,
      grace: this.grace,
      sum: this.sum,
      distinct: this.distinct,
      seen: [...this.seen],
      last: this.last,
    });
  }
  restore(s: ReturnType<Combo['snapshot']>) {
    const { seen, ...r } = structuredClone(s);
    Object.assign(this, r);
    this.seen = new Map(seen);
  }
}
export interface TrickEvent {
  kind: 'trick' | 'bank' | 'lost' | 'landing' | 'pending';
  trick?: ChainItem;
  total?: number;
  grade?: string;
  air?: number;
}
export class TrickTracker {
  combo = new Combo();
  rx = 0;
  ry = 0;
  rz = 0;
  air = 0;
  grab = 0;
  grabT = 0;
  out: TrickEvent[] = [];
  surfT = 0;
  surfPaid = 0;
  surfBest = 0;
  driftT = 0;
  wallT = 0;
  wallPaid = 0;
  diveT = 0;
  loopIdx = -1;
  loopUp = false;
  lastAir = 0;
  lastTricks: string[] = [];
  cleanFlip = false;
  cleanAir = 0;
  lastCombo = 0;
  lastDistinct = 0;
  private pend: Trick[] = [];
  nearCd = 0;
  upsideOnTrack = false;
  /** What the current jump is worth so far, for the HUD: its name, whole turns, and how far round the next one is. */
  get live() {
    const a = [Math.abs(this.rx) + 1.28, Math.abs(this.ry) + 0.95, Math.abs(this.rz) + 1.28].map(q => q / (Math.PI * 2)),
      top = Math.max(...a);
    return {
      name: this.classify(this.air)[0]?.name ?? (this.grab ? (GRABS[this.grab] ?? '') : ''),
      turns: Math.floor(top),
      part: top - 0.2,
    };
  }
  /** Tricks in the last jump that was not a crash. */ landed: string[] = [];
  step(c: Craft, dt: number, grabInput: number) {
    this.out.length = 0;
    this.cleanFlip = false;
    const { combo } = this;
    this.nearCd -= dt;
    if (!c.riderOn) {
      if (combo.active) {
        combo.lose();
        this.out.push({ kind: 'lost' });
      }
      this.resetAir();
      this.surfT = this.driftT = this.wallT = this.diveT = 0;
      this.grab = 0;
      for (const e of c.events) if (e.type === 'wipeout') this.pend = [];
      return;
    }
    const q = c.q,
      w = c.w,
      rot = (vx: number, vy: number, vz: number) => {
        const x = -q[0],
          y = -q[1],
          z = -q[2],
          s = q[3],
          tx = 2 * (y * vz - z * vy),
          ty = 2 * (z * vx - x * vz),
          tz = 2 * (x * vy - y * vx);
        return [vx + s * tx + y * tz - z * ty, vy + s * ty + z * tx - x * tz, vz + s * tz + x * ty - y * tx];
      };
    if (c.airborne) {
      const b = rot(w[0], w[1], w[2]);
      this.rx += b[0] * dt;
      this.ry += b[1] * dt;
      this.rz += b[2] * dt;
      this.air = c.airTime;
      if (grabInput > 0 && c.airTime > 0.15) {
        if (this.grab !== grabInput) {
          this.grab = grabInput;
          this.grabT = 0;
        }
        this.grabT += dt;
      } else if (this.grab) {
        this.endGrab();
      }
    }
    for (const e of c.events)
      if (e.type === 'land') {
        if (this.grab) this.endGrab();
        const air = e.air ?? this.air;
        this.lastAir = air;
        const T = this.classify(air);
        if (e.grade !== 'wipeout') {
          const k = e.grade === 'clean' ? 1 : 0.5;
          this.landed = T.map(t => t.id);
          if (air > 0.7) {
            this.pay({ id: 'air', name: air > 2.5 ? 'Huge Air' : 'Big Air', value: Math.round(air * 90 * k) }, c);
            if (e.grade === 'clean') {
              this.pay({ id: 'clean', name: 'Clean Landing', value: 120 }, c, 0.1);
            }
          }
          for (const t of [...this.pend, ...T]) this.pay({ ...t, value: t.value * k }, c); // last, so that the trick is the headline
          if (e.grade === 'clean' && T.some(t => t.id === 'backflip')) {
            this.cleanFlip = true;
            this.cleanAir = air;
          }
          if (combo.active && (air > 0.45 || T.length || this.pend.length)) combo.grace = 2.6; // a skip over the chop does not keep a chain alive
        }
        this.pend = [];
        this.out.push({ kind: 'landing', grade: e.grade, air });
        this.resetAir();
      }
    const v = Math.hypot(c.vel[0], c.vel[2]);
    // surfing: riding the face of a breaking wave, along with it
    if (c.wet > 0.02 && c.brk > 0.35 && v > 4 && c.surfing) {
      this.surfT += dt;
      this.surfBest = Math.max(this.surfBest, this.surfT);
      if (this.surfT > 1.5 && this.surfT - this.surfPaid > 1) {
        this.surfPaid = this.surfT;
        combo.grace = Math.max(combo.grace, 2.6);
        if (this.surfT > 3) this.pay({ id: 'surf', name: `Wave Surf ${this.surfT.toFixed(0)} s`, value: 160 }, c, 0.03);
      }
      c.boost = Math.min(1, c.boost + dt * 0.09);
    } else if (this.surfT > 0) {
      this.surfLost += dt;
      if (this.surfLost > 0.6) {
        this.surfT = 0;
        this.surfPaid = 0;
        this.surfLost = 0;
      }
    }
    if (c.surfing) this.surfLost = 0;
    if (c.wet > 0.02 && Math.abs(c.slip) > 4.2 && v > 9) {
      this.driftT += dt;
      if (this.driftT > 1.1) {
        this.pay({ id: 'drift', name: 'Long Drift', value: 140 }, c, 0.05);
        this.driftT = 0;
      }
    } else this.driftT = Math.max(0, this.driftT - dt * 2);
    this.slipstream(c, dt);
    if (c.dive !== 0) this.diveT += dt;
    else {
      if (this.diveT > 1.5) this.pay({ id: 'dive', name: 'Deep Dive', value: 260 }, c, 0.12);
      this.diveT = 0;
    } // paid on coming back up
    if (c.onTrack) {
      const u = 1 - 2 * (q[0] * q[0] + q[2] * q[2]);
      if (u < -0.6) this.upsideOnTrack = true;
      else if (this.upsideOnTrack && u > 0.75) {
        this.upsideOnTrack = false;
        this.pay({ id: 'loop', name: 'Inversion', value: 450 }, c, 0.08);
      }
      if (c.trackWall && v + Math.abs(c.vel[1]) > 12) {
        this.wallT += dt;
        if (this.wallT - this.wallPaid > 0.8) {
          this.wallPaid = this.wallT;
          this.pay({ id: 'wall', name: 'Wall Ride', value: 170 }, c, 0.05);
        }
      } else {
        this.wallT = this.wallPaid = 0;
      }
    } else if (c.airborne) this.upsideOnTrack = false;
    if (combo.active && !c.airborne && c.dive === 0) {
      const hold = this.surfT > 1 || c.onTrack;
      combo.grace -= dt * (hold ? 0.4 : 1);
      if (combo.grace <= 0) {
        this.lastDistinct = combo.distinct;
        this.lastTricks = [...new Set(combo.items.map(i => i.id))];
        const total = combo.bank();
        this.lastCombo = total;
        this.out.push({ kind: 'bank', total });
      }
    }
  }
  surfLost = 0;
  /** Tucked in behind somebody: the hole in the air is worth boost. */
  private slipstream(c: Craft, dt: number) {
    if (c.draft > 0.25 && c.riderOn) {
      this.draftT += dt;
      c.boost = Math.min(1, c.boost + dt * 0.12 * c.draft);
      if (this.draftT > 1.4) {
        this.draftT = -2.5;
        this.pay({ id: 'draft', name: 'Slipstream', value: 90 }, c, 0.04);
      }
    } else this.draftT += clamp(-this.draftT, -dt * 2, dt);
  }
  draftT = 0;
  overtake(c: Craft) {
    this.pay({ id: 'pass', name: 'Overtake', value: 160 }, c, 0.12);
  }
  nearMiss(c: Craft) {
    if (this.nearCd > 0 || !c.riderOn) return;
    this.nearCd = 1.2;
    this.pay({ id: 'near', name: 'Near Miss', value: 110 }, c, 0.09);
  }
  private pay(t: Trick, c: Craft, boost = 0.14) {
    const g = this.combo.add(t);
    c.boost = Math.min(1, c.boost + boost);
    this.out.push({ kind: 'trick', trick: { ...t, gained: g } });
  }
  private endGrab() {
    if (this.grabT > 0.28)
      this.pend.push({
        id: 'grab' + this.grab,
        name: GRABS[this.grab] ?? 'Grab',
        value: Math.round(180 + clamp(this.grabT, 0, 2.5) * 220),
      });
    this.grab = 0;
    this.grabT = 0;
  }
  private classify(air: number): Trick[] {
    const T = Math.PI * 2,
      n = (a: number, slack = 1.28) => Math.floor((Math.abs(a) + slack) / T), // off a ramp nose up and down again nose first, a whole flip is some 5.2 rad
      fx = n(this.rx),
      fy = n(this.ry, 0.95),
      fz = n(this.rz),
      out: Trick[] = [];
    const hx = Math.abs(this.rx) > 4.2,
      hz = Math.abs(this.rz) > 4.2,
      hy = Math.abs(this.ry) > 4.2;
    void air;
    const mult = (k: number) => (k > 1 ? ['', '', 'Double ', 'Triple ', 'Quad '][Math.min(k, 4)] : '');
    if (hx && (hy || hz) && fx + fy + fz >= 1) {
      const k = Math.max(fx, fy, fz, 1);
      out.push({
        id: this.rx > 0 ? 'cork-back' : 'cork-front',
        name: mult(k) + (this.rx > 0 ? 'Cork Backflip' : 'Cork Frontflip'),
        value: 950 * k * (k > 1 ? 1.25 : 1),
      });
      if (this.rx > 0 && fx >= 1) out.push({ id: 'backflip', name: mult(fx) + 'Backflip', value: 200 });
      return out;
    }
    if (fx)
      out.push(
        this.rx > 0
          ? { id: 'backflip', name: mult(fx) + 'Backflip', value: 550 * fx * (fx > 1 ? 1.3 : 1) }
          : { id: 'frontflip', name: mult(fx) + 'Frontflip', value: 650 * fx * (fx > 1 ? 1.3 : 1) },
      );
    if (fy) out.push({ id: 'spin', name: `${fy * 360}`, value: 420 * fy * (fy > 1 ? 1.25 : 1) });
    if (fz) out.push({ id: 'roll', name: mult(fz) + 'Barrel Roll', value: 520 * fz * (fz > 1 ? 1.3 : 1) });
    return out;
  }
  private resetAir() {
    this.rx = this.ry = this.rz = 0;
    this.air = 0;
  }
  snapshot() {
    return {
      c: this.combo.snapshot(),
      s: structuredClone({
        rx: this.rx,
        ry: this.ry,
        rz: this.rz,
        air: this.air,
        grab: this.grab,
        grabT: this.grabT,
        surfT: this.surfT,
        surfPaid: this.surfPaid,
        surfLost: this.surfLost,
        driftT: this.driftT,
        wallT: this.wallT,
        wallPaid: this.wallPaid,
        diveT: this.diveT,
        draftT: this.draftT,
        nearCd: this.nearCd,
        upsideOnTrack: this.upsideOnTrack,
        pend: this.pend,
      }),
    };
  }
  restore(s: ReturnType<TrickTracker['snapshot']>) {
    this.combo.restore(s.c);
    Object.assign(this, structuredClone(s.s));
    this.out = [];
  }
}
