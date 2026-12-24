// Computer riders. They hold the same controls as the player and get no help from the physics.
import { clamp, qrot, Rng, sat, wrapPi, yawOf, qlook, type V3 } from '../core/math.ts';
import type { Craft, Input } from './craft.ts';
import { noInput } from './craft.ts';
import type { Path } from './course.ts';
import type { TrackSet } from './track.ts';
import type { Water } from './water.ts';
export class AiRider {
  craft: Craft;
  path!: Path;
  i = 0;
  lap = 0;
  skill: number;
  lane: number;
  input: Input = noInput();
  rng: Rng;
  stuck = 0;
  off = 0;
  mistake = 0;
  mistakeKind = 0;
  nextMistake = 6;
  wipeT = 0;
  dist = 0;
  finished = -1;
  hold = false;
  trick = 0;
  resets = 0;
  /** How hard they are racing: 1 pushes and spends boost, -1 cruises. Set by the race from the gap to the player. */
  effort = 0;
  /** Metres to one side of the usual line, to get past somebody. */
  aside = 0;
  /** The autopilot on the player's craft spends boost whenever there is a straight. */
  keen = false;
  constructor(craft: Craft, skill: number, lane: number, seed: number) {
    this.craft = craft;
    this.skill = skill;
    this.lane = lane;
    this.rng = new Rng(seed);
  }
  start(path: Path, i: number) {
    this.path = path;
    this.i = clamp(i, 0, path.n - 1);
    this.lap = 0;
    this.finished = -1;
    this.stuck = this.off = this.mistake = 0;
    this.effort = this.aside = 0;
    this.nextMistake = this.rng.range(5, 14);
  }
  /** Advance the path index to the closest point ahead. Shared with the player for race order and gates. */
  static advance(path: Path, i: number, p: ArrayLike<number>, trackId: number, trackI: number) {
    const N = path.n;
    let best = 1e9,
      bi = i;
    const reach = trackId >= 0 && path.track[i] === trackId ? 160 : 26;
    for (let k = 0; k < reach; k++) {
      let j = i + k;
      if (j >= N) {
        if (!path.course.closed) break;
        j -= N;
      }
      if (path.track[j] >= 0 && path.track[j] !== trackId && p[1] < path.p[j * 3 + 1] - 9) continue; // riding along underneath does not count
      if (path.track[j] >= 0 && path.track[j] === trackId) {
        const d = Math.abs(path.ti[j] - trackI);
        if (d <= 3) return j;
        continue;
      }
      const o = j * 3,
        d = Math.hypot(path.p[o] - p[0], (path.p[o + 1] - p[1]) * (path.track[j] >= 0 ? 1 : 0.3), path.p[o + 2] - p[2]);
      if (d < best) {
        best = d;
        bi = j;
      }
    }
    return best < 40 ? bi : i;
  }
  /** Where somebody who came off is put down again: open water, or an upright stretch of track with nothing hard right after it. The same for everybody. */
  static checkpoint(P: Path, i: number, tracks: TrackSet) {
    for (let g = P.track[i] >= 0 ? 18 : 6; g < P.n; g++) {
      let j = i - g;
      if (j < 0) {
        if (!P.course.closed) break;
        j += P.n;
      }
      if (P.track[j] < 0) return { i: j, v: 14 };
      const t = tracks.tracks[P.track[j]],
        a = P.ti[j];
      let v = 17,
        ok = a > 50;
      for (let m = 0; m < 60 && ok; m += 4) {
        const q = Math.min(t.n - 1, a + m);
        ok = !!t.solid[q] && (m > 34 || t.u[q * 3 + 1] > 0.93);
        v = Math.max(v, Math.min(t.vmin[q], 20) + 4);
      }
      if (ok) return { i: j, v };
    }
    return { i: P.track[2] < 0 ? 2 : 0, v: 14 };
  }
  reset(tracks: TrackSet) {
    const c = AiRider.checkpoint(this.path, this.i, tracks);
    AiRider.placeAt(this.craft, this.path, c.i, tracks, c.v, this.path.track[c.i] >= 0 ? this.lane * 0.3 : this.lane);
    if (c.i > this.i + this.path.n / 2) this.lap--; // put back over the seam
    this.i = c.i;
    this.stuck = this.off = 0;
    this.resets++;
  }
  static placeAt(c: Craft, P: Path, i: number, tracks: TrackSet, v: number, lane = 0) {
    const j = (i + 3) % P.n,
      a = i * 3,
      b = j * 3;
    let d: V3 = [P.p[b] - P.p[a], 0, P.p[b + 2] - P.p[a + 2]];
    const l = Math.hypot(d[0], d[2]) || 1;
    d = [d[0] / l, 0, d[2] / l];
    let p: V3 = [P.p[a] - d[2] * lane, 0.15, P.p[a + 2] + d[0] * lane],
      u: V3 = [0, 1, 0];
    if (P.track[i] >= 0) {
      const t = tracks.tracks[P.track[i]],
        k = P.ti[i] * 3;
      d = [t.t[k], t.t[k + 1], t.t[k + 2]];
      u = [t.u[k], t.u[k + 1], t.u[k + 2]];
      p = [t.p[k] + u[0] * 0.46, Math.max(t.p[k + 1] + u[1] * 0.46, 0.1), t.p[k + 2] + u[2] * 0.46];
    }
    c.place(p, qlook(d, u), [d[0] * v, d[1] * v, d[2] * v]);
  }
  step(dt: number, tracks: TrackSet, water: Water): Input {
    const c = this.craft,
      inp = this.input,
      P = this.path;
    inp.throttle = inp.brake = inp.steer = inp.leanX = inp.leanY = 0;
    inp.boost = inp.jump = false;
    if (this.hold) return inp;
    if (!c.riderOn) {
      this.wipeT += dt;
      if (this.wipeT > 2.6) {
        this.wipeT = 0;
        c.remount();
        if (P.track[this.i] >= 0) this.reset(tracks);
      }
      return inp;
    }
    this.wipeT = 0;
    const o0 = this.i;
    this.i = AiRider.advance(P, this.i, c.pos, c.trackId, c.trackI);
    if (this.i < o0 - P.n / 2) this.lap++;
    if (this.i > P.n - 12 && c.trackId === P.track[this.i] && c.trackI < P.ti[this.i] - 1000) {
      // the sky lap runs back into its own start: carry on round
      while (this.i > 0 && (P.track[this.i] !== c.trackId || P.ti[this.i] > c.trackI)) this.i--;
    }
    // --- where to go
    const v = Math.max(c.speed, 4),
      onT = P.track[this.i] >= 0 && c.trackId === P.track[this.i],
      look = onT ? 7 + v * 0.42 : 9 + v * 0.62;
    let j = this.i,
      acc = 0;
    while (acc < look) {
      j++;
      acc += P.ds;
      if (j >= P.n) {
        if (P.course.closed) j = 0;
        else {
          j = P.n - 1;
          break;
        }
      }
    }
    const jn = (j + 2) % P.n;
    let dx = P.p[jn * 3] - P.p[j * 3],
      dz = P.p[jn * 3 + 2] - P.p[j * 3 + 2];
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl;
    dz /= dl;
    const ln = P.track[j] >= 0 || P.track[(j + 24) % P.n] >= 0 ? this.lane * 0.35 : clamp(this.lane + this.aside, -4.5, 4.5); // down the middle into a track
    const tx = P.p[j * 3] - dz * ln,
      tz = P.p[j * 3 + 2] + dx * ln;
    let err: number;
    if (onT) {
      const t = tracks.tracks[c.trackId],
        k = c.trackI * 3,
        f = qrot(c.q, [0, 0, -1]),
        hd = Math.atan2(f[0] * t.r[k] + f[1] * t.r[k + 1] + f[2] * t.r[k + 2], f[0] * t.t[k] + f[1] * t.t[k + 1] + f[2] * t.t[k + 2]),
        hp = c.hullOrigin(),
        side = (hp[0] - t.p[k]) * t.r[k] + (hp[1] - t.p[k + 1]) * t.r[k + 1] + (hp[2] - t.p[k + 2]) * t.r[k + 2],
        vs = c.vel[0] * t.r[k] + c.vel[1] * t.r[k + 1] + c.vel[2] * t.r[k + 2];
      err = -hd * 0.9 - (side - this.lane * 0.2) * 0.1 - vs * 0.045;
    } else err = wrapPi(Math.atan2(tx - c.pos[0], -(tz - c.pos[2])) - yawOf(c.q));
    // --- mistakes: a missed braking point, a lapse of steering, a lifted throttle
    const push = Math.max(0, this.effort),
      ease = Math.max(0, -this.effort),
      skill = this.skill + 0.1 * push - 0.06 * ease;
    this.nextMistake -= dt * (1 - 0.6 * push + 0.5 * ease);
    if (this.nextMistake < 0) {
      this.mistake = this.rng.range(0.5, 1.5) * (1.6 - this.skill);
      this.mistakeKind = this.rng.u32() % 3;
      this.nextMistake = this.rng.range(4, 9 + this.skill * 12);
    }
    this.mistake -= dt;
    const slip = this.mistake > 0;
    // --- how fast: the tightest corner within braking distance decides
    let vmax = 60;
    if (!onT)
      for (let k = 0; k < 34; k += 2) {
        const q = this.i + k;
        if (q >= P.n && !P.course.closed) break;
        const w = q % P.n,
          kc = Math.abs(P.curv[w]);
        if (P.track[w] >= 0) {
          break;
        }
        if (kc > 0.004) {
          const vc = Math.sqrt((13.5 * skill) / kc);
          vmax = Math.min(vmax, Math.sqrt(vc * vc + 2 * 7 * k * P.ds));
        }
      }
    if (slip && this.mistakeKind === 0) vmax *= 1.35;
    vmax *= 0.9 + 0.1 * skill;
    if (ease > 0.05) vmax = Math.min(vmax, 31 - 15 * ease);
    // --- read the water ahead
    if (!onT && !c.airborne) {
      const f = [Math.sin(yawOf(c.q)), -Math.cos(yawOf(c.q))],
        h0 = water.height(c.pos[0] + f[0] * 5, c.pos[2] + f[1] * 5, 3),
        h1 = water.height(c.pos[0] + f[0] * (9 + v * 0.35), c.pos[2] + f[1] * (9 + v * 0.35), 3),
        sl = (h1 - h0) / (4 + v * 0.35);
      if (sl > 0.16) {
        inp.leanY = 0.5;
        if (sl > 0.34) vmax = Math.min(vmax, 15 + 8 * this.skill);
      } else if (sl < -0.2) {
        inp.leanY = -0.25;
      }
      water.focus(c.pos[0], c.pos[2]);
    }
    inp.steer = clamp(err * (onT ? 2.4 : 2.1), -1, 1);
    if (slip && this.mistakeKind === 1) inp.steer = clamp(inp.steer + (this.lane > 0 ? 0.55 : -0.55), -1, 1);
    if (Math.abs(err) > 1.1 && !onT) vmax = Math.min(vmax, 11);
    const g = c.fwd;
    if (onT) {
      const t = tracks.tracks[c.trackId];
      vmax = 60;
      let vmin = 0;
      for (let k = 0; k < 110; k += 5) {
        const q = c.trackI + k,
          w = q >= t.n ? (t.lap >= 0 ? t.lap + q - t.n : t.n - 1) : q;
        if (!t.solid[w]) break;
        vmax = Math.min(vmax, Math.sqrt((t.vmax[w] * (0.9 + 0.08 * this.skill)) ** 2 + 2 * 4 * k * t.ds));
        if (k < 60) vmin = Math.max(vmin, t.vmin[w]);
      }
      if (ease > 0.05) vmax = Math.min(vmax, 33 - 9 * ease); // easing off counts up here too, but never below what the next loop needs
      vmax = Math.max(vmax, vmin + 3);
      if (g > vmax + 3) inp.brake = 0.7;
    }
    inp.throttle = g < vmax ? 1 : g < vmax + 3 ? 0.45 : 0.15;
    if (!onT && g > vmax + 6) inp.brake = 0.8;
    if (slip && this.mistakeKind === 2) inp.throttle *= 0.3;
    if (onT) {
      const t = tracks.tracks[c.trackId];
      let need = 0;
      for (let k = 0; k < 90; k += 6) {
        const q = Math.min(t.n - 1, c.trackI + k);
        if (t.u[q * 3 + 1] < 0) need = 1;
      }
      inp.boost = (need > 0 && g < 26) || (g < 22 && t.t[c.trackI * 3 + 1] > 0.1);
    } else inp.boost = Math.abs(err) < 0.16 && vmax > 36 && (push > 0.25 || this.keen) && c.boost > (c.boosting ? 0.02 : 0.25);
    if (c.airborne) {
      inp.throttle = 0.4;
      const f = qrot(c.q, [0, 0, -1]),
        pit = Math.asin(clamp(f[1], -1, 1)),
        want = Math.atan2(c.vel[1] * 0.5, Math.max(6, Math.hypot(c.vel[0], c.vel[2])));
      inp.steer = 0;
      inp.leanY = clamp((want - pit) * 1.6 - (c.w[0] * f[2] - c.w[2] * f[0]) * -0.5, -0.8, 0.8);
      if (Math.abs(inp.leanY) < 0.15) inp.leanY = 0;
    }
    // --- recovery: a rider who falls off a track or beaches goes back to the last approach, losing time
    const here = P.track[this.i] >= 0,
      q = this.i * 3,
      far = Math.hypot(P.p[q] - c.pos[0], P.p[q + 2] - c.pos[2]);
    this.off = here && !onT && (!c.airborne || c.airTime > 4.5) && P.ti[this.i] > 40 ? this.off + dt : far > 55 ? this.off + dt : 0;
    this.stuck = c.speed < 2.5 ? this.stuck + dt : 0;
    if (this.off > 1.6 || this.stuck > 3) this.reset(tracks);
    return inp;
  }
  /** Laps completed, counted at index `st` rather than at the seam of the path. */
  lapsFrom(st: number) {
    const p = this;
    const laps = p.lap - (p.i < st ? 1 : 0);
    return { laps, done: (path: Path, _st: number) => (path.course.closed ? laps >= path.course.laps : p.i >= path.n - 6 && laps >= 0) };
  }
  snapshot() {
    return {
      i: this.i,
      lap: this.lap,
      input: { ...this.input },
      rng: this.rng.s.slice(),
      stuck: this.stuck,
      off: this.off,
      mistake: this.mistake,
      mistakeKind: this.mistakeKind,
      nextMistake: this.nextMistake,
      wipeT: this.wipeT,
      finished: this.finished,
      hold: this.hold,
      skill: this.skill,
      lane: this.lane,
      effort: this.effort,
      aside: this.aside,
    };
  }
  restore(s: ReturnType<AiRider['snapshot']>) {
    const { rng, ...r } = s;
    Object.assign(this, { ...r, input: { ...r.input } });
    this.rng.s.set(rng);
  }
}
void sat;
