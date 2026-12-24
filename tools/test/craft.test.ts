import { loadMap } from './env.ts';
import { Water } from '../../src/sim/water.ts';
import { TrackSet } from '../../src/sim/track.ts';
import { TRACKS } from '../../src/sim/worlddef.ts';
import { Colliders } from '../../src/sim/colliders.ts';
import { Craft, TUNE, noInput, type Env, type Input } from '../../src/sim/craft.ts';
import { SKIS } from '../../src/sim/hull.ts';
import { qyaw, qlook, qrot, yawOf, type V3 } from '../../src/core/math.ts';
if (process.argv[3]) Object.assign(TUNE, JSON.parse(process.argv[3]));
const map = loadMap(),
  col = new Colliders(),
  tracks = new TrackSet(TRACKS);
const only = process.argv[2];
function world(U: number, seed = 3) {
  const w = new Water(map, seed, (x, z) => col.solidAt(x, z));
  w.ocean.settle(U, 0.4);
  w.hs = 0.05 + (U / 8) ** 1.578;
  w.swell = 0.12 * w.hs;
  const env: Env = {
    water: w,
    map,
    tracks,
    col,
    wind: [0, 0, 0],
    current: (_x, _z, o) => {
      o[0] = o[2] = 0;
    },
  };
  let n = 0;
  const U0 = U;
  return {
    env,
    w,
    tick(cs: Craft[], ins: Input[]) {
      const t = n / 120;
      w.t = t;
      w.ocean.setTime(t, U0, 0.4);
      const p = cs[0].pos;
      w.fine.center(p[0], p[2]);
      if (n % 2 === 0) w.fine.step();
      w.coarse.center(p[0], p[2]);
      if (n % 4 === 0) w.coarse.step();
      cs.forEach((c, i) => c.step(1 / 120, ins[i], env));
      n++;
    },
  };
}
const pitchRoll = (c: Craft) => {
  const f = qrot(c.q, [0, 0, -1]),
    r = qrot(c.q, [1, 0, 0]);
  return `pitch ${(Math.asin(f[1]) * 57.3).toFixed(1)} roll ${(-Math.asin(r[1]) * 57.3).toFixed(1)}`;
};
const T: Record<string, () => void> = {
  float() {
    const W = world(0),
      c = new Craft(0);
    c.place([0, 0.3, 700], qyaw(0));
    for (let i = 0; i < 600; i++) W.tick([c], [noInput()]);
    console.log('float: hull y', c.hullOrigin()[1].toFixed(3), 'wet', c.wet.toFixed(2), pitchRoll(c), 'speed', c.speed.toFixed(3));
  },
  speed() {
    for (const s of SKIS) {
      const W = world(1.5),
        c = new Craft(0, s);
      c.place([260, 0.05, 900], qyaw(0));
      const i = noInput();
      i.throttle = 1;
      let t60 = 0;
      for (let k = 0; k < 120 * 14; k++) {
        W.tick([c], [i]);
        if (!t60 && c.speed > 60 / 3.6) t60 = k / 120;
      }
      const v = c.speed * 3.6,
        pr = pitchRoll(c);
      i.boost = true;
      c.boost = 99;
      for (let k = 0; k < 120 * 7; k++) W.tick([c], [i]);
      console.log(
        s.id,
        'top',
        v.toFixed(0),
        'km/h, 0-60 in',
        t60.toFixed(1),
        's;',
        pr,
        '; boost',
        (c.speed * 3.6).toFixed(0),
        pitchRoll(c),
        'wet',
        c.wet.toFixed(2),
      );
    }
  },
  diag() {
    for (const noWake of [0, 1]) {
      const W = world(noWake > 1 ? 0 : 1.5),
        c = new Craft(0);
      if (noWake) W.w.fine.add = () => {};
      c.place([260, 0.05, 900], qyaw(0), [0, 0, -15]);
      const i = noInput();
      i.throttle = 1;
      let pu = 0,
        we = 0,
        n = 0,
        pi = 0,
        pi2 = 0,
        y = 0,
        air = 0;
      for (let k = 0; k < 120 * 12; k++) {
        W.tick([c], [i]);
        if (k > 720) {
          const p = Math.asin(qrot(c.q, [0, 0, -1])[1]) * 57.3;
          pu += c.pump;
          we += c.wet;
          pi += p;
          pi2 += p * p;
          y += c.hullOrigin()[1] - c.waterY;
          air += c.wet === 0 ? 1 : 0;
          n++;
        }
      }
      console.log(
        'diag nowake',
        noWake,
        'v',
        (c.speed * 3.6).toFixed(0),
        'pump',
        (pu / n).toFixed(2),
        'wet',
        (we / n).toFixed(2),
        'pitch',
        (pi / n).toFixed(1),
        'sd',
        Math.sqrt(pi2 / n - (pi / n) ** 2).toFixed(1),
        'ride height',
        (y / n).toFixed(2),
        'air',
        (air / n).toFixed(2),
      );
    }
  },
  turn() {
    for (const [thr, kmh] of [
      [1, 40],
      [1, 75],
      [1, 105],
      [0, 75],
    ]) {
      const W = world(1.5),
        c = new Craft(0),
        v = kmh / 3.6;
      c.place([260, 0.05, 900], qyaw(0), [0, 0, -v]);
      const i = noInput();
      for (let k = 0; k < 240; k++) {
        i.throttle = c.speed < v ? 1 : 0.35;
        W.tick([c], [i]);
      }
      i.throttle = thr;
      i.steer = 1;
      let py = yawOf(c.q),
        y = 0,
        mr = 0,
        ms = 0;
      const p0 = [...c.pos],
        v0 = c.speed,
        tr: string[] = [];
      for (let k = 0; k < 240; k++) {
        W.tick([c], [i]);
        const q = yawOf(c.q);
        let d = q - py;
        if (d > 3) d -= 6.283;
        if (d < -3) d += 6.283;
        y += d;
        py = q;
        mr = Math.max(mr, Math.abs(Math.asin(qrot(c.q, [1, 0, 0])[1])) * 57.3);
        ms = Math.max(ms, Math.abs(c.slip));
        if (k % 60 === 59) tr.push((y * 57.3).toFixed(0));
      }
      console.log(
        'turn throttle',
        thr,
        'yaw at .5s steps',
        tr.join(' '),
        'deg, speed',
        (v0 * 3.6).toFixed(0),
        '->',
        (c.speed * 3.6).toFixed(0),
        'max roll',
        mr.toFixed(0),
        'max slip',
        ms.toFixed(1),
        'moved',
        Math.hypot(c.pos[0] - p0[0], c.pos[2] - p0[2]).toFixed(0),
      );
    }
  },
  air() {
    const r: number[][] = [];
    for (const thr of [0, 1]) {
      const W = world(0),
        c = new Craft(0);
      c.place([0, 60, 700], qyaw(0), [0, 6, -20]);
      const i = noInput();
      i.throttle = thr;
      for (let k = 0; k < 240; k++) W.tick([c], [i]);
      r.push([...c.pos, ...c.vel]);
    }
    console.log('air throttle diff', Math.max(...r[0].map((v, i) => Math.abs(v - r[1][i]))));
    const W = world(0),
      c = new Craft(0);
    c.place([0, 300, 700], qyaw(0), [0, 0, 0]);
    c.L = [900, 200, 40];
    const i = noInput();
    i.leanX = 0.14;
    const L0 = [...c.L];
    for (let k = 0; k < 10; k++) W.tick([c], [i]);
    void L0;
    for (const [n, inp] of [
      ['backflip', { leanY: 1 }],
      ['frontflip', { leanY: -1 }],
      ['roll', { leanX: 1 }],
      ['spin', { steer: 1 }],
    ] as const) {
      c.place([0, 300, 700], qyaw(0), [0, 0, -20]);
      let a = 0,
        k = 0;
      while (a < 6.283 && k < 600) {
        W.tick([c], [{ ...noInput(), ...inp }]);
        a += Math.hypot(...c.w) / 120;
        k++;
      }
      console.log(' ', n, 'full turn from rest in', (k / 120).toFixed(2), 's');
    }
  },
  loop() {
    const t = tracks.byId('skyway');
    for (const kmh of [40, 50, 60, 71, 80, 95, 110]) {
      const W = world(0),
        c = new Craft(0),
        i = t.marks.loop1 - 4,
        k = i * 3,
        u: V3 = [t.u[k], t.u[k + 1], t.u[k + 2]],
        f: V3 = [t.t[k], t.t[k + 1], t.t[k + 2]],
        v = kmh / 3.6;
      c.place([t.p[k] + u[0] * 0.44, t.p[k + 1] + u[1] * 0.44, t.p[k + 2] + u[2] * 0.44], qlook(f, u), [f[0] * v, f[1] * v, f[2] * v]);
      let top = 0,
        res = 'timeout',
        side = 0,
        minOff = 9;
      const end = t.marks.loop1 + 106;
      for (let n = 0; n < 120 * 9; n++) {
        W.tick([c], [noInput()]);
        top = Math.max(top, c.pos[1] - t.p[k + 1]);
        if (c.trackId >= 0)
          side = Math.max(
            side,
            Math.abs(
              (c.pos[0] - t.p[c.trackI * 3]) * t.r[c.trackI * 3] +
                (c.pos[1] - t.p[c.trackI * 3 + 1]) * t.r[c.trackI * 3 + 1] +
                (c.pos[2] - t.p[c.trackI * 3 + 2]) * t.r[c.trackI * 3 + 2],
            ),
          );
        if (!c.riderOn) {
          res = 'wipeout';
          break;
        }
        if (c.airTime > 0.25 && c.trackI > t.marks.loop1 + 8 && c.trackI < end - 8) {
          res = 'fell off';
          break;
        }
        if (c.trackI > end) {
          res = 'COMPLETED at ' + (c.speed * 3.6).toFixed(0);
          break;
        }
      }
      void minOff;
      console.log('loop', kmh, 'km/h ->', res, 'max height', top.toFixed(1), 'side', side.toFixed(1));
    }
  },
  wake() {
    const W = world(0),
      a = new Craft(0),
      b = new Craft(1);
    a.place([-60, 0.05, 700], qyaw(Math.PI / 2), [24, 0, 0]);
    b.place([0, 0.05, 707], qyaw(0));
    const i = noInput();
    i.throttle = 0.9;
    let lo = 9,
      hi = -9,
      wm = 0;
    for (let k = 0; k < 120 * 2; k++)
      W.tick(
        [b, a],
        [noInput(), noInput()].map((n, q) => (q ? { ...n, throttle: 0 } : n)),
      );
    a.place([-60, 0.05, 700], qyaw(Math.PI / 2), [24, 0, 0]);
    const y0 = b.hullOrigin()[1];
    for (let k = 0; k < 120 * 7; k++) {
      W.tick([b, a], [noInput(), i]);
      const y = b.hullOrigin()[1] - y0;
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
      wm = Math.max(wm, W.w.fine.sample(0, 707));
    }
    console.log('wake: parked craft 7 m from the pass moves', lo.toFixed(3), 'to', hi.toFixed(3), 'm; wake crest', wm.toFixed(3));
  },
  storm() {
    const W = world(18),
      c = new Craft(0);
    c.place([0, 1.5, 700], qyaw(0), [0, 0, -15]);
    const i = noInput();
    i.throttle = 1;
    let air = 0,
      mx = 0,
      w = 0;
    const t0 = performance.now();
    for (let k = 0; k < 120 * 20; k++) {
      W.tick([c], [i]);
      if (c.airborne) {
        air++;
        mx = Math.max(mx, c.airTime);
      }
      if (!c.riderOn) {
        w++;
        c.remount();
      }
    }
    console.log(
      'storm ride: airborne',
      (air / 24).toFixed(0),
      '% longest',
      mx.toFixed(2),
      's wipeouts',
      w,
      'speed',
      (c.speed * 3.6).toFixed(0),
      'ms per tick',
      ((performance.now() - t0) / 2400).toFixed(3),
    );
  },
};
for (const k of Object.keys(T)) if (!only || only.split(',').includes(k)) T[k]();
