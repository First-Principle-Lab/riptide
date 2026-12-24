// Can each skill test be passed with ordinary controls, with only the earlier regions open? Usage: node skills.test.ts <slalom|trap|flip|trio|surf> [ski 0-2]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { REGION_IDS, SLALOM, TRAP } from '../../src/sim/worlddef.ts';
import { SKIS } from '../../src/sim/hull.ts';
import { clamp } from '../../src/core/math.ts';
import { jump as jumpRun, steer } from './pilot.ts';
const what = process.argv[2],
  ski = +(process.argv[3] ?? 0),
  map = loadMap(),
  T = { slalom: 'mangrove', trap: 'neon', flip: 'cinder', trio: 'storm', surf: 'frost' }[what] as 'neon';
const fresh = (seed: number) => {
  const W = new World(map, seed);
  W.player.spec = SKIS[ski];
  W.progress.unlocked = REGION_IDS.slice(0, REGION_IDS.indexOf(T));
  return W;
};
const jump = (W: World, id: string, flips: number, spin = 0, grab = 0) => {
  const l: string[] = [];
  for (const n of jumpRun(W, id, flips, spin, grab, l)) W.step(n);
  return l.join();
};
let pass = false;
const say = (s: string) => console.log('   ' + s);
if (what === 'flip')
  for (const id of ['cove', 'sea1', 'sea2', 'mangrove', 'neon']) {
    const W = fresh(5);
    const r = jump(W, id, 1);
    const ok = !!W.progress.tests.cinder;
    pass ||= ok;
    say((ok ? 'pass ' : 'miss ') + r);
  }
if (what === 'trio')
  for (const [id, g] of [
    ['cove', 1],
    ['mangrove', 2],
    ['neon', 3],
    ['cinder', 1],
  ] as const)
    for (const seed of [5, 6, 7]) {
      const W = fresh(seed);
      const a = jump(W, id, 1, 1, g);
      const ok = !!W.progress.tests.storm;
      pass ||= ok;
      say((ok ? 'pass ' : 'miss ') + a);
    }
if (what === 'slalom') {
  let n0 = 0,
    ok = 0;
  for (const [nm, inside, speed, keys] of [
    ['stick, tight line, 11 m/s', 2.2, 11, 0],
    ['stick, tight line, 16 m/s', 2.2, 16, 0],
    ['keys, tight line, 11 m/s', 2.2, 11, 1],
    ['keys, gate middles, 11 m/s', 0.6, 11, 1],
  ] as const)
    for (const seed of [1, 2]) {
      const W = fresh(seed),
        P = W.player;
      W.reset(seed);
      P.spec = SKIS[ski];
      W.teleport(0, 0.3, 1225, 0, 8);
      const log: string[] = [];
      let held = 0;
      for (let i = 0; i < 120 * 60 && !W.progress.tests.mangrove; i++) {
        const n = noInput(),
          k = W.slalom.idx,
          g = SLALOM[Math.min(k, 11)],
          side = Math.sign(g.x);
        const e0 = steer(P, g.x - side * inside, g.z - 1, 6);
        /* keys: all or nothing, decided ten times a second */ if (keys) {
          if (i % 12 === 0) held = Math.abs(e0) < 0.3 ? 0 : Math.sign(e0);
          n.steer = held;
        } else n.steer = e0;
        n.throttle = keys ? (P.speed < speed ? 1 : 0) : P.speed < speed ? 0.85 : 0.25;
        W.step(n);
        for (const e of W.events) if (e.type === 'slalomFail') log.push(`${e.why} after ${k}`);
        if (log.length) break;
      }
      const good = !!W.progress.tests.mangrove;
      n0++;
      if (good) ok++;
      say(`${good ? 'pass' : 'miss'} ${nm} seed ${seed} t ${W.t.toFixed(0)} ${log.join()}`);
    }
  pass = ok >= n0 / 2;
}
if (what === 'trap') {
  let n0 = 0,
    ok = 0,
    o = '';
  for (const seed of [1, 2, 3, 4, 5, 6])
    for (const d of [1, -1]) {
      const W = fresh(seed),
        P = W.player;
      W.reset(seed);
      W.player.spec = SKIS[ski];
      const yaw = TRAP.yaw * d,
        s = Math.sin(yaw),
        c = -Math.cos(yaw);
      W.teleport(TRAP.x - s * 130, 0.3, TRAP.z - c * 130, yaw, 8);
      P.boost = 1;
      let k = 0;
      for (let i = 0; i < 120 * 14 && !k; i++) {
        const n = noInput(),
          al = (P.pos[0] - TRAP.x) * s + (P.pos[2] - TRAP.z) * c;
        n.throttle = 1;
        n.boost = true;
        n.steer = steer(P, TRAP.x + s * (al + 40), TRAP.z + c * (al + 40));
        W.step(n);
        for (const e of W.events) if (e.type === 'trap') k = e.kmh;
      }
      n0++;
      if (k >= 130) ok++;
      o += ` ${k.toFixed(0)}`;
    }
  pass = ok >= n0 / 2;
  say(`ski${ski} ${ok}/${n0} runs at 130+:${o}`);
}
if (what === 'surf') {
  // sit outside the bank until a wave stands up, then hold its face: faster when the break is ahead, slower when it is behind
  const W = fresh(5),
    P = W.player,
    w = W.water;
  W.weather.force = 'storm';
  W.teleport(-2180, 0.4, -420, Math.PI / 2, 0);
  for (let i = 0; i < 120 * 25; i++) W.step(noInput());
  W.weather.force = null;
  const face = () => {
    let bx = 0,
      bz = 0,
      bb = 0;
    for (let z = -640; z <= -140; z += 25)
      for (let x = -2110; x <= -1960; x += 6) {
        w.focus(x, z);
        if (w.brk > bb && w.depth > 3) {
          bb = w.brk;
          bx = x;
          bz = z;
        }
      }
    return [bx, bz, bb];
  };
  for (let go = 0; go < 4; go++) {
    const [fx, fz, fb] = face();
    W.map.ground(fx, fz);
    w.focus(fx, fz);
    W.teleport(fx, 0.8, fz, Math.atan2(W.map.gx, -W.map.gz), 8.5);
    let best = 0,
      o = '';
    for (let i = 0; i < 120 * 26 && !W.progress.tests.frost; i++) {
      const n = noInput();
      w.focus(P.pos[0], P.pos[2]);
      const gx = W.map.gx,
        gz = W.map.gz,
        g = Math.hypot(gx, gz) || 1,
        dx = gx / g,
        dz = gz / g;
      let top = -1,
        off = 0;
      for (let d = -14; d <= 14; d += 2) {
        w.focus(P.pos[0] + dx * d, P.pos[2] + dz * d);
        const q = w.brk - Math.abs(d) * 0.008;
        if (q > top) {
          top = q;
          off = d;
        }
      }
      w.focus(P.pos[0], P.pos[2]);
      const here = w.brk,
        v = P.vel[0] * dx + P.vel[2] * dz;
      n.steer = steer(P, P.pos[0] + dx * 30, P.pos[2] + dz * 30, 1.8);
      const want = 8 + clamp(off * 0.55, -5, 6);
      n.throttle = clamp((want - v) * 0.45 + 0.2, 0, 1);
      if (v > want + 1.5) n.brake = clamp((v - want) * 0.25, 0, 0.8);
      W.step(n);
      best = Math.max(best, W.tricks.surfT);
      if (i % 180 === 0) o += ` ${here.toFixed(1)}@${off}/${v.toFixed(0)}`;
      if (i > 600 && top < 0.15) break;
    }
    const ok = !!W.progress.tests.frost;
    pass ||= ok;
    say(
      `${ok ? 'pass' : 'miss'} wave at ${fx},${fz} break ${fb.toFixed(2)} hs ${w.hs.toFixed(1)}: best ${best.toFixed(1)} s, ended ${P.pos.map(q => q.toFixed(0)).join()} | ${o}`,
    );
    if (ok) break;
    for (let i = 0; i < 400; i++) W.step(noInput());
  }
}
console.log(`${what} ski${ski}: ${pass ? 'PASS' : 'FAIL'}`);
