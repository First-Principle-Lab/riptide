// How many particles are alive at once while riding? Reads the count the GPU itself makes for its draw call. Usage: node particles.mjs [seconds per region]. Four racers on the region's own course, then one hard landing.
import { launch } from './browser.mjs';
const S = +(process.argv[2] ?? 12),
  { browser, close } = await launch({ width: 1920, height: 1080, args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
let code = 1;
try {
  const page = (await browser.pages())[0];
  page.on('pageerror', e => console.log('PAGEERROR', e.message));
  await page.evaluateOnNewDocument(() => {
    const mk = GPUDevice.prototype.createBuffer;
    GPUDevice.prototype.createBuffer = function (d) {
      const mine = d.size === 20 && d.usage & GPUBufferUsage.INDIRECT && d.usage & GPUBufferUsage.STORAGE;
      const b = mk.call(this, mine ? { ...d, usage: d.usage | GPUBufferUsage.COPY_SRC } : d);
      if (mine) window.__live = { d: this, b };
      return b;
    };
    window.__alive = async () => {
      const { d, b } = window.__live,
        r = mk.call(d, { size: 20, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
        e = d.createCommandEncoder();
      e.copyBufferToBuffer(b, 0, r, 0, 20);
      d.queue.submit([e.finish()]);
      await r.mapAsync(GPUMapMode.READ);
      const n = new Uint32Array(r.getMappedRange())[1];
      r.destroy();
      return n;
    };
  });
  await page.goto((process.env.URL_ ?? 'http://localhost:5198/') + '?bench=1');
  await page.waitForFunction('window.__bench', { timeout: 30000 });
  let top = 0;
  await page.evaluate(() => __bench.ready);
  for (const [r, sky] of [
    ['cove', 'clear'],
    ['neon', 'clear'],
    ['storm', 'storm'],
    ['frost', 'clear'],
  ]) {
    const o = await page.evaluate(
      async (r, sky, S) => {
        const B = window.__bench,
          G = game;
        B.unlockAll();
        B.setSeed(5);
        B.setWeather(sky, 13);
        G.W.stopAuto();
        G.W.startAuto(r, (G.W.startIndex(G.W.paths[r]) + G.W.paths[r].n - 14) % G.W.paths[r].n);
        G.act.sync();
        G.cam.cut = true;
        const t0 = performance.now();
        let max = 0,
          sum = 0,
          n = 0;
        while (performance.now() - t0 < S * 1000) {
          const a = await window.__alive();
          max = Math.max(max, a);
          sum += a;
          n++;
          await new Promise(q => setTimeout(q, 25));
        }
        return { peak: max, mean: Math.round(sum / n), fps: Math.round(B.stats().avgFps) };
      },
      r,
      sky,
      S,
    );
    top = Math.max(top, o.peak);
    console.log(r.padEnd(6), sky.padEnd(6), JSON.stringify(o));
  }
  {
    const o = await page.evaluate(async () => {
      const B = window.__bench;
      game.W.stopAuto();
      B.setWeather('storm', 14);
      const q = B.places().storm;
      B.teleport({ x: q.x, y: 14, z: q.z, yaw: q.yaw, speed: 32 });
      let max = 0;
      const t0 = performance.now();
      while (performance.now() - t0 < 4000) {
        B.setInput({ throttle: 1 });
        max = Math.max(max, await window.__alive());
        await new Promise(q => setTimeout(q, 12));
      }
      return max;
    });
    top = Math.max(top, o);
    console.log('a 14 m drop into a storm, peak', o);
  }
  console.log(top >= 100000 ? 'PASS' : 'BELOW 100,000', 'peak', top);
  code = top >= 100000 ? 0 : 1;
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  await close();
  setTimeout(() => process.exit(code), 400);
}
