// The new-player bot without a browser: same decisions, 40 looks a second, digital keys eased like the game eases them. Usage: node newplayer.sim.ts [seed] [v]
import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import { clamp } from '../../src/core/math.ts';
// @ts-expect-error plain JavaScript, shared with the browser run
import { decide, newBot } from './newplayer-bot.mjs';
const W = new World(loadMap(), +(process.argv[2] ?? 3)),
  v = process.argv[3] === 'v';
W.reset(+(process.argv[2] ?? 3));
W.spawn('cove');
const P = W.player,
  bot: any = newBot();
let keys = new Set<string>(),
  st = 0,
  lx = 0,
  ly = 0;
bot.say = (t: string) => console.log(W.t.toFixed(0).padStart(4), t);
const ease = (c: number, t: number, up: number, dn: number) =>
    c +
    clamp(t - c, -(Math.sign(t) !== Math.sign(c) || t === 0 ? dn : up) / 120, (Math.sign(t) !== Math.sign(c) || t === 0 ? dn : up) / 120),
  d = (a: string, b: string) => +keys.has(a) - +keys.has(b);
for (let i = 0; i < 120 * 420 && !W.progress.unlocked.includes('mangrove'); i++) {
  if (i % 3 === 0)
    keys = P.riderOn
      ? decide(
          {
            p: P.pos,
            q: P.q,
            w: P.w,
            v: P.vel,
            air: P.airborne,
            wet: P.wet,
            airT: P.airTime,
            trk: P.onTrack,
            on: P.riderOn,
            rx: W.tricks.rx,
            score: W.progress.score,
            test: !!W.progress.tests.mangrove,
            idx: W.slalom.idx,
            t: W.t,
          },
          bot,
        )
      : new Set();
  const n = noInput();
  st = ease(st, d('KeyD', 'KeyA'), 4.2, 8);
  ly = ease(ly, d('ArrowDown', 'ArrowUp'), 9, 11);
  lx = 0;
  n.steer = st;
  n.leanY = ly;
  n.leanX = lx;
  n.throttle = +keys.has('KeyW');
  n.brake = +keys.has('KeyS');
  n.boost = keys.has('ShiftLeft');
  ['KeyQ', 'KeyE', 'KeyZ'].forEach((q, j) => {
    if (keys.has(q)) n.grab = j + 1;
  });
  W.step(n);
  for (const e of W.tricks.out)
    if (e.kind === 'bank') bot.say(`banked ${e.total}`);
    else if (e.kind === 'lost') bot.say('chain lost');
    else if (e.kind === 'landing' && (e.air ?? 0) > 1) bot.say(`landing ${e.grade} after ${e.air?.toFixed(1)} s`);
  for (const e of W.events) if (e.type === 'slalomFail') bot.say('slalom: ' + e.why);
  for (const e of P.events)
    if (e.type === 'wipeout')
      bot.say('wipeout ' + JSON.stringify(e) + ` v ${P.speed.toFixed(0)} at ${P.pos.map(q => q.toFixed(0))} air ${P.airTime.toFixed(1)}`);
  if (v && i % 120 === 0)
    console.log(bot.stage, bot.leg, P.pos.map(q => q.toFixed(0)).join(), 'v', P.speed.toFixed(0), [...keys].join('+'));
}
console.log(W.progress.unlocked.includes('mangrove') ? 'PASS' : 'FAIL', W.t.toFixed(0) + ' s', 'score', W.progress.score);
