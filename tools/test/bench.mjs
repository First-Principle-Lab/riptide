// node tools/test/bench.mjs [water wake fps loop air perf:neon race:storm …] — the brief's checks, through window.__bench only
import { launch } from './browser.mjs';
const want = process.argv.slice(2),
  all = ['water', 'wake', 'loop', 'air', 'fps'],
  names = want.length ? want : all;
const base = process.env.URL_ ?? 'http://localhost:5198/';
const T = {
  async water(p) {
    return p.evaluate(async () => {
      const b = __bench,
        out = [];
      for (const [n, r, wind] of [
        ['Storm Shelf', 'storm', 18],
        ['open sea', null, 18],
        ['cove', 'cove', 4],
      ]) {
        b.setSeed(11);
        b.setWind({ speed: wind, dir: 1.2 });
        const q = r ? b.places()[r] : { x: 300, z: 420, yaw: 0 };
        b.setSeed(11);
        b.teleport({ x: q.x, z: q.z, yaw: q.yaw, speed: 10 });
        b.setInput({ throttle: 1, steer: 0.3 });
        await b.step(8);
        const P = b.state().pos;
        let s = 77;
        const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
          pts = Array.from({ length: 100 }, (_, i) => {
            const d = i < 40 ? 6 + rnd() * 50 : rnd() * 350,
              a = rnd() * 6.283;
            return [P[0] + Math.sin(a) * d, P[2] + Math.cos(a) * d];
          });
        const h = pts.map(q => b.waterHeight(q[0], q[1])),
          g = await Promise.all(pts.map(q => b.renderedWaterHeight(q[0], q[1])));
        let m = 0,
          sum = 0,
          bad = 0;
        h.forEach((v, i) => {
          const e = Math.abs(v - g[i]);
          m = Math.max(m, e);
          sum += e;
          if (e > 0.05) bad++;
        });
        out.push(
          `${n}: max ${(m * 100).toFixed(2)} cm, mean ${sum.toFixed(2)} cm, over 5 cm: ${bad}, range ${Math.min(...h).toFixed(2)}..${Math.max(...h).toFixed(2)} m`,
        );
      }
      return out.join('\n');
    });
  },
  async wake(p) {
    return p.evaluate(async () => {
      const b = __bench;
      const run = async ride => {
        b.setWind({ speed: 0, dir: 0 });
        b.setSeed(3);
        b.setWind({ speed: 0, dir: 0 });
        b.teleport({ x: -34, z: 1510, yaw: 0, speed: 0 });
        b.park({ x: -40, z: 1450 });
        await b.step(5);
        b.teleport({ x: -34, z: 1510, yaw: 0, speed: ride ? 15 : 0 });
        b.setInput(ride ? { throttle: 0.9 } : {});
        let lo = 9,
          hi = -9;
        for (let i = 0; i < 100; i++) {
          await b.step(0.1);
          const y = b.parked().y;
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
        return [lo, hi];
      };
      const a = await run(false),
        c = await run(true);
      return `parked craft hull height with you still: ${a.map(v => v.toFixed(3)).join('..')} m, as you ride past at 6 m: ${c.map(v => v.toFixed(3)).join('..')} m, lift ${((c[1] - a[1]) * 100).toFixed(1)} cm`;
    });
  },
  async loop(p) {
    return p.evaluate(async () => {
      const b = __bench,
        out = [];
      b.setSeed(3);
      b.setWind({ speed: 0, dir: 0 });
      const q = b.places()['loop:skyway:1'];
      for (const v of [50, 60, 71, 80, 95, 110]) {
        b.setSeed(3);
        b.teleport({ ...q, speed: v / 3.6 });
        b.setInput({});
        let top = -99,
          up = 1,
          fell = false,
          end = 0;
        for (let i = 0; i < 60; i++) {
          await b.step(0.1);
          const s = b.state(),
            y = s.pos[1] - q.y;
          top = Math.max(top, y);
          const [x, , z] = s.quat,
            uy = 1 - 2 * (x * x + z * z);
          up = Math.min(up, uy);
          const ahead = Math.sin(q.yaw) * (s.pos[0] - q.x) - Math.cos(q.yaw) * (s.pos[2] - q.z);
          if (y < -3) {
            fell = true;
            break;
          }
          if (up < -0.9 && uy > 0.9 && ahead > 6 && Math.abs(y) < 3) {
            end = Math.hypot(...s.vel) * 3.6;
            break;
          }
        }
        out.push(
          `${v} km/h: ${!fell && end ? `completes, leaves at ${end.toFixed(0)} km/h` : `falls off (highest point ${top.toFixed(1)} m)`}`,
        );
      }
      return out.join('\n');
    });
  },
  async air(p) {
    return p.evaluate(async () => {
      const b = __bench,
        end = [];
      for (const th of [0, 1]) {
        b.setSeed(3);
        b.teleport({ x: 300, y: 30, z: 420, yaw: 0, speed: 25 });
        b.setInput({ throttle: th });
        await b.step(1.5);
        const s = b.state();
        if (!s.airborne) return 'not airborne';
        end.push(s);
      }
      return `after 1.5 s in the air: speed difference ${Math.hypot(...end[0].vel.map((v, i) => v - end[1].vel[i])).toExponential(2)} m/s, position ${Math.hypot(...end[0].pos.map((v, i) => v - end[1].pos[i])).toExponential(2)} m`;
    });
  },
  async fps(p) {
    return p.evaluate(async () => {
      const b = __bench,
        G = game,
        res = [];
      const seq = t => ({ throttle: 1, steer: Math.sin(t * 1.7) * 0.4, leanY: Math.sin(t * 0.9) * 0.5, boost: t > 2 && t < 4 });
      for (const f of [30, 60, 144]) {
        b.setSeed(42);
        const q = b.places()['track:flume'];
        b.teleport({ x: q.x, z: q.z + 60, yaw: q.yaw, speed: 12 });
        const T0 = G.W.t,
          tick = G.tick.bind(G),
          raf = window.requestAnimationFrame;
        let frames = 0,
          pos = null,
          now = G.last ?? performance.now();
        window.requestAnimationFrame = () => 0;
        await new Promise(r => raf(r));
        await new Promise(r => raf(r));
        G.tick = i => {
          const t = G.W.t - T0;
          if (t >= 9.9999) {
            pos ??= [...G.W.player.pos];
            return;
          }
          Object.assign(i, { throttle: 0, steer: 0, leanY: 0, boost: false }, seq(t));
          tick(i);
        };
        G.hold = false;
        G.last = now;
        while (!pos) {
          while (G.R.inFlight >= G.queue) await new Promise(r => setTimeout(r, 0));
          now += 1000 / f;
          G.hold = false;
          G.frame(now);
          frames++;
        }
        delete G.tick;
        window.requestAnimationFrame = raf;
        raf(G.frame);
        res.push([f, pos, frames]);
      }
      const d = (a, c) => Math.hypot(...a.map((v, i) => v - c[i]));
      return (
        res.map(r => `${r[0]} fps, ${r[2]} frames: ${r[1].map(v => v.toFixed(5)).join(', ')}`).join('\n') +
        `\nlargest difference ${(Math.max(d(res[0][1], res[1][1]), d(res[1][1], res[2][1])) * 100).toFixed(6)} cm after 10 s of riding`
      );
    });
  },
};
for (const k of ['neon:21', 'storm:15', 'cove:10', 'mangrove:12', 'cinder:17', 'frost:9', 'sky:11']) {
  const [r, h] = k.split(':');
  // perf: alone on the course, with the three AI riders somewhere else on it. race: a real race from the start line, all four together.
  for (const race of [false, true])
    T[(race ? 'race:' : 'perf:') + r] = p =>
      p.evaluate(
        async (r, h, secs, race) => {
          const b = __bench,
            G = game;
          b.unlockAll();
          b.setSeed(5);
          b.setWeather(r === 'storm' ? 'storm' : r === 'neon' ? 'rain' : 'clear', +h);
          G.W.stopAuto();
          if (race) {
            G.event('race', r);
            while (G.W.run.state === 'count') await new Promise(q => setTimeout(q, 50));
            G.W.startAuto(r, G.W.run.idx);
          } else {
            G.W.startAuto(r, G.W.startIndex(G.W.paths[r]));
            G.act.sync();
            G.cam.cut = true;
            await new Promise(q => setTimeout(q, 2500));
          }
          b.clearStats();
          const near = () =>
            G.W.ais.filter(a => Math.hypot(a.craft.pos[0] - G.W.player.pos[0], a.craft.pos[2] - G.W.player.pos[2]) < 100).length;
          let close = 0,
            looks = 0;
          const g = [],
            c = [];
          const id = setInterval(() => {
            g.push(G.R.gpuMs);
            c.push(G.cpu);
            close += near();
            looks++;
          }, 100);
          await new Promise(q => setTimeout(q, secs * 1000));
          clearInterval(id);
          const s = b.stats();
          // when the longest frame happened
          let back = 0;
          for (let i = G.fn - 1; back < secs * 1000 && G.ftimes[i & 8191] !== s.maxFrameMs; i--) back += G.ftimes[i & 8191];
          g.sort((a, b) => a - b);
          return `${r}: ${s.avgFps.toFixed(0)} fps, p99 ${s.p99FrameMs.toFixed(1)} ms, max ${s.maxFrameMs.toFixed(1)} ms (${(secs - back / 1000).toFixed(1)} s in), gpu median ${g[g.length >> 1].toFixed(1)} p95 ${g[Math.floor(g.length * 0.95)].toFixed(1)} ms, cpu ${c[c.length - 1].toFixed(1)} ms, scale ${s.renderScale}, ${s.drawCalls} draws, ${(s.triangles / 1e6).toFixed(2)} M tris, ${(G.W.player.speed * 3.6).toFixed(0)} km/h at end, ${(close / looks).toFixed(1)} rivals within 100 m on average, region ${b.state().region}`;
        },
        r,
        h,
        +(process.env.SECS ?? 14),
        race,
      );
}
const perf = names.some(n => /^(perf|race):/.test(n));
const { browser, close } = await launch({
  timing: perf && !process.env.SHOT,
  width: perf ? 1920 : 1280,
  height: perf ? 1080 : 720,
  args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'],
});
try {
  const page = (await browser.pages())[0];
  page.on('console', m => ['error'].includes(m.type()) && console.log('ERR', m.text().slice(0, 400)));
  page.on('pageerror', e => console.log('PAGEERROR', String(e.stack).slice(0, 500)));
  await page.goto(base + '?bench=1');
  await page.waitForFunction('window.__bench', { timeout: 30000 });
  await page.evaluate(() => __bench.ready);
  for (const n of names) {
    const t = Date.now();
    try {
      console.log(`[${n}] ` + (await T[n](page)) + `  (${((Date.now() - t) / 1000).toFixed(1)}s)`);
    } catch (e) {
      console.log(`[${n}] FAIL`, e.message.slice(0, 600));
    }
    if (process.env.SHOT) await page.screenshot({ path: `.tools/shots/bench-${n.replace(':', '-')}.jpg`, type: 'jpeg', quality: 88 });
  }
} catch (e) {
  console.log('FAIL', e.message);
}
await close();
setTimeout(() => process.exit(0), 400);
