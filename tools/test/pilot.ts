// A scripted player: only ordinary controls (throttle, steer, lean, boost, grab), one Input per 120 Hz tick. Used by the skill tests and the campaign, in Node and in the browser.
import type { World } from '../../src/sim/world.ts';
import { noInput, type Craft, type Input } from '../../src/sim/craft.ts';
import { KICKERS, REGION_IDS, REGIONS, SLALOM, TRAP, type RegionId } from '../../src/sim/worlddef.ts';
import { clamp, qrot } from '../../src/core/math.ts';
import { goldRegions } from '../../src/sim/progress.ts';
export type Run = Generator<Input, void, void>;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  head = (c: Craft) => {
    const f = qrot(c.q, [0, 0, -1]);
    return Math.atan2(f[0], -f[2]);
  };
export const steer = (c: Craft, x: number, z: number, k = 2.2) =>
  clamp(wrap(Math.atan2(x - c.pos[0], -(z - c.pos[2])) - head(c)) * k + c.w[1] * 0.35, -1, 1); // w[1] > 0 is a left turn
/** Approach a kicker, throw `flips` backflips and an optional grab, then come out level: only leanX, leanY, steer, throttle, boost, grab. */
export function* jump(W: World, id: string, flips: number, spin = 0, grab = 0, log?: string[]): Run {
  const k = KICKERS.find(q => q.id === id)!,
    s = Math.sin(k.yaw),
    c = -Math.cos(k.yaw),
    P = W.player;
  W.teleport(k.x - s * 70, 0.3, k.z - c * 70, k.yaw, 24);
  P.boost = 1;
  let was = false;
  const names: string[] = [];
  let line = '';
  for (let i = 0; i < 120 * 14; i++) {
    const n = noInput();
    n.throttle = P.pos[1] < 3 && was ? 0.5 : 1;
    const al = (P.pos[0] - k.x) * s + (P.pos[2] - k.z) * c;
    if (!was) {
      n.boost = true;
      n.steer = steer(P, k.x + s * (al + 26), k.z + c * (al + 26));
    }
    if (P.onTrack) was = true;
    else if (was && !P.airborne) n.steer = 0;
    const T = W.tricks;
    if (was && P.airborne) {
      const left = flips * 6.283 - 0.12 - T.rx,
        vy = P.vel[1],
        y = Math.max(0, P.pos[1] - 0.5),
        tl = (vy + Math.sqrt(vy * vy + 19.62 * y)) / 9.81,
        rate = qrot([-P.q[0], -P.q[1], -P.q[2], P.q[3]], P.w)[0];
      const f = qrot(P.q, [0, 0, -1]),
        pitch = Math.asin(clamp(f[1], -1, 1));
      if (left > 1.3) n.leanY = clamp((left / Math.max(0.3, tl - 0.7) - rate) * 1.6, -0.2, 1);
      else {
        const want = Math.atan2(P.vel[1] * 0.45, 24),
          u = (want - pitch) * 1.6 - rate * 0.75;
        n.leanY = Math.abs(u) < 0.12 ? 0 : clamp(u, -1, 1);
      }
      if (spin && Math.abs(T.ry) < spin * 6.283 - 0.9) n.steer = Math.sign(spin);
      if (grab && P.airTime > 0.3 && P.airTime < 1.4) n.grab = grab;
    }
    yield n;
    for (const e of W.tricks.out) {
      if (e.kind === 'trick') names.push(e.trick!.name + ' ' + e.trick!.gained);
      if (e.kind === 'landing' && was) line += ` [${e.grade} ${e.air?.toFixed(2)}s]`;
      if (e.kind === 'bank') line += ' bank ' + e.total;
      if (e.kind === 'lost') line += ' LOST';
    }
  }
  log?.push(`${id} ${flips} flip${line} ${names.join(', ')}`);
}
/** Twelve gates on a tight line. */
export function* slalom(W: World, speed = 11, keys = false): Run {
  const P = W.player;
  W.teleport(0, 0.3, 1225, 0, 8);
  let held = 0;
  for (let i = 0; i < 120 * 60 && !W.progress.tests.mangrove; i++) {
    const n = noInput(),
      k = W.slalom.idx,
      g = SLALOM[Math.min(k, 11)],
      e = steer(P, g.x - Math.sign(g.x) * 2.2, g.z - 1, 6);
    if (keys) {
      if (i % 12 === 0) held = Math.abs(e) < 0.3 ? 0 : Math.sign(e);
      n.steer = held;
    } else n.steer = e;
    n.throttle = P.speed < speed ? 0.85 : 0.25;
    yield n;
    for (const q of W.events) if (q.type === 'slalomFail') return;
  }
}
/** Flat out past the harbour front. */
export function* trap(W: World, d: 1 | -1): Run {
  const P = W.player,
    yaw = TRAP.yaw * d,
    s = Math.sin(yaw),
    c = -Math.cos(yaw);
  W.teleport(TRAP.x - s * 130, 0.3, TRAP.z - c * 130, yaw, 8);
  P.boost = 1;
  for (let i = 0; i < 120 * 14; i++) {
    const n = noInput(),
      al = (P.pos[0] - TRAP.x) * s + (P.pos[2] - TRAP.z) * c;
    n.throttle = 1;
    n.boost = true;
    n.steer = steer(P, TRAP.x + s * (al + 40), TRAP.z + c * (al + 40));
    yield n;
    for (const e of W.events) if (e.type === 'trap') return;
  }
}
/** Find where the swell stands up, then hold its face: faster when the break is ahead, slower when it is behind. */
export function* surf(W: World, log?: string[]): Run {
  const P = W.player,
    w = W.water;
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
  W.map.ground(bx, bz);
  w.focus(bx, bz);
  W.teleport(bx, 0.8, bz, Math.atan2(W.map.gx, -W.map.gz), 8.5);
  let best = 0;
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
    const v = P.vel[0] * dx + P.vel[2] * dz;
    n.steer = steer(P, P.pos[0] + dx * 30, P.pos[2] + dz * 30, 1.8);
    const want = 8 + clamp(off * 0.55, -5, 6);
    n.throttle = clamp((want - v) * 0.45 + 0.2, 0, 1);
    if (v > want + 1.5) n.brake = clamp((v - want) * 0.25, 0, 0.8);
    yield n;
    best = Math.max(best, W.tricks.surfT);
    if (i > 600 && top < 0.15) break;
  }
  log?.push(`wave at ${bx},${bz}: held ${best.toFixed(1)} s`);
}
/** From an empty save to a finished lap of the Sky Circuit, by the game's own rules: nothing is unlocked by hand. `race` starts a race the way the menu does. */
export function* campaign(
  W: World,
  say: (s: string) => void,
  race = (r: RegionId) => {
    W.startRun('race', r);
  },
): Run {
  const p = W.progress,
    t0 = W.t,
    at = () => `${((W.t - t0) / 60).toFixed(1)} min`,
    open = (r: RegionId) => p.unlocked.includes(r),
    GR = [1, 2, 3, 4, 5];
  let j = 0;
  function* score(n: number): Run {
    const start = j;
    while (p.score < n && j - start < 60) {
      const ks = KICKERS.filter(k => (k.region as string) === 'sea' || open(k.region)),
        k = ks[j % ks.length];
      yield* jump(W, k.id, 1, 1, GR[j % 5]);
      j++;
    }
  }
  function* until(r: RegionId, go: (i: number) => Run, tries = 24): Run {
    for (let i = 0; i < tries && !p.tests[r]; i++) yield* go(i);
    say(`${at()} test for ${r}: ${p.tests[r] ? 'passed' : 'NOT PASSED'}, score ${p.score}`);
  }
  const steps: [RegionId, (i: number) => Run][] = [
    ['mangrove', i => slalom(W, 11, i % 2 === 1)],
    ['neon', i => trap(W, i % 2 ? -1 : 1)],
    ['cinder', i => jump(W, ['cove', 'sea1', 'mangrove', 'neon'][i % 4], 1)],
    ['storm', i => jump(W, ['cove', 'mangrove', 'neon', 'cinder'][i % 4], 1, 1, 1 + (i % 5))],
    ['frost', () => surf(W)],
  ];
  for (const [r, go] of steps) {
    yield* until(r, go);
    const need = REGIONS[REGION_IDS.indexOf(r)].score;
    yield* score(need);
    for (let i = 0; i < 240; i++) yield noInput();
    say(`${at()} ${r} ${open(r) ? 'OPEN' : 'STILL LOCKED'} at ${p.score} points, ${j} scoring jumps so far`);
    if (!open(r)) return;
  }
  for (const r of [...REGION_IDS.slice(0, 6), 'sky'] as RegionId[]) {
    if (r === 'sky') {
      for (let i = 0; i < 240; i++) yield noInput();
      say(`${at()} gold in ${goldRegions(p).length} of 6, sky ${open('sky') ? 'OPEN' : 'STILL LOCKED'}`);
      if (!open('sky')) return;
    }
    for (let go = 0; go < 6 && (p.medals[`${r}:race`] ?? 0) < 3; go++) {
      race(r);
      W.startAuto(r, W.run!.idx);
      for (let i = 0; i < 120 * 420 && W.run && W.run.state !== 'done'; i++) yield noInput();
      say(`${at()} ${r} race: ${W.run?.state === 'done' ? `finished in ${W.run.t.toFixed(1)} s, place ${W.run.place}` : 'not finished'}`);
      W.stopAuto();
      W.quitRun();
    }
  }
  say(`${at()} done: ${p.unlocked.length} regions open, score ${p.score}, medals ${JSON.stringify(p.medals)}`);
}
