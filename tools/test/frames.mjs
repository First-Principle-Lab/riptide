// Where the slow frames go: node tools/test/frames.mjs [region] [seconds] [cross-to]. Splits the CPU time of every frame by part of the engine and lists the worst ones.
import { launch } from './browser.mjs';
import { makeRider } from './rider.mjs';
const [region = 'mangrove', secs = 30, to = ''] = process.argv.slice(2),
  { browser, close } = await launch({ timing: true, args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
try {
  const page = (await browser.pages())[0];
  await page.goto((process.env.URL_ ?? 'http://localhost:5198/') + '?bench=1');
  await page.waitForFunction('window.__bench', { timeout: 30000 });
  await page.evaluate(() => __bench.ready);
  await page.evaluate(`window.makeRider = ${makeRider}`);
  const out = await page.evaluate(
    async (region, secs, to, queue) => {
      const G = game,
        W = G.W,
        b = __bench;
      if (queue) G.queue = queue;
      b.unlockAll();
      G.p.chosen = true;
      if (G.mode !== 'ride') G.startRide();
      const P = b.places();
      let rows = [],
        cur = {};
      const wrap = (o, k, n) => {
        const f = o[k].bind(o);
        o[k] = (...a) => {
          const t = performance.now(),
            r = f(...a);
          cur[n] = (cur[n] ?? 0) + performance.now() - t;
          if (n === 'sim') cur.ticks = (cur.ticks ?? 0) + 1;
          return r;
        };
      };
      wrap(W, 'step', 'sim');
      wrap(G.act, 'update', 'actors');
      wrap(G.scenery, 'frame', 'scenery');
      wrap(G.fx, 'frame', 'fx');
      wrap(G.R, 'render', 'render');
      wrap(G.ui, 'frame', 'ui');
      if (G.audio) wrap(G.audio, 'frame', 'audio');
      const api = (p, k, n) => {
        const f = p[k];
        p[k] = function (...a) {
          const t = performance.now(),
            r = f.apply(this, a);
          cur[n] = (cur[n] ?? 0) + performance.now() - t;
          return r;
        };
      };
      api(GPUQueue.prototype, 'writeBuffer', 'write');
      api(GPUQueue.prototype, 'submit', 'submit');
      api(GPUQueue.prototype, 'writeTexture', 'writeTex');
      api(GPUQueue.prototype, 'copyExternalImageToTexture', 'copyImg');
      api(GPUCanvasContext.prototype, 'getCurrentTexture', 'canvas');
      api(GPUCommandEncoder.prototype, 'finish', 'finish');
      for (const k of ['createBindGroup', 'createBuffer', 'createTexture']) api(GPUDevice.prototype, k, 'create');
      G.travel(region);
      W.startAuto(region, W.startIndex(W.paths[region]));
      if (to) {
        const R = makeRider(W, (x, z) => W.col.solidAt(x, z), { [to]: P[to] });
        await new Promise(r => setTimeout(r, 2000));
        W.stopAuto();
        setInterval(() => {
          G.testFeed = R.steer(to, performance.now() / 1000);
        }, 50);
      }
      await new Promise(r => setTimeout(r, 2500));
      const f = G.frame;
      let last = 0,
        held = {};
      G.frame = now => {
        cur = {};
        const t = performance.now(),
          n = G.frames;
        f(now);
        if (G.frames === n) return;
        cur.cpu = performance.now() - t;
        if (last) rows.push({ ...held, dt: now - last, gpu: G.R.gpuMs });
        last = now;
        held = cur;
      };
      await new Promise(r => setTimeout(r, secs * 1000));
      return rows;
    },
    region,
    +secs,
    to,
    +(process.env.QUEUE ?? 0),
  );
  const q = (k, p) => {
    const a = out.map(r => r[k] ?? 0).sort((x, y) => x - y);
    return a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1);
  };
  console.log(
    `${region}${to && ' to ' + to}: ${out.length} frames, ${((1000 * out.length) / out.reduce((s, r) => s + r.dt, 0)).toFixed(0)} fps`,
  );
  for (const k of [
    'dt',
    'cpu',
    'sim',
    'ticks',
    'render',
    'write',
    'writeTex',
    'copyImg',
    'submit',
    'canvas',
    'finish',
    'create',
    'actors',
    'scenery',
    'fx',
    'ui',
    'audio',
    'gpu',
  ])
    console.log(k.padEnd(9), 'median', q(k, 0.5), ' p90', q(k, 0.9), ' p99', q(k, 0.99), ' max', q(k, 1));
  // A frame's interval is measured at the start of the next frame, so it belongs to the work recorded in the same row.
  console.log('slowest:');
  for (const r of [...out].sort((a, b) => b.dt - a.dt).slice(0, 14))
    console.log(
      Object.entries(r)
        .map(([k, v]) => `${k} ${(+v).toFixed(1)}`)
        .join('  '),
    );
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  await close();
  setTimeout(() => process.exit(0), 400);
}
