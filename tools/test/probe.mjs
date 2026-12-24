// Rendered water height against physics water height at random points, in the browser.
import { launch } from './browser.mjs';
const { browser, close } = await launch({ width: 1280, height: 720, args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const page = (await browser.pages())[0];
page.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 600)));
page.on('pageerror', e => console.log(String(e.stack).slice(0, 600)));
try {
  await page.goto('http://localhost:5199/?dev=1');
  await page.waitForFunction('window.dev && dev.frames > 5', { timeout: 25000 });
  console.log(
    await page.evaluate(async () => {
      const { dev } = window,
        w = dev.world,
        out = [];
      dev.run = false;
      for (const [name, x, z, U] of [
        ['cove calm', -40, 1560, 3],
        ['storm shelf', -1700, -450, 19],
        ['open sea', 300, 500, 19],
        ['frost', 100, -1500, 12],
      ]) {
        w.weather.override = { speed: U, dir: 1.2 };
        w.reset(5);
        w.teleport(x, 0.3, z, 0.4, 12);
        const inp = { throttle: 1, brake: 0, steer: 0.4, leanX: 0, leanY: 0, jump: false, boost: false };
        for (let i = 0; i < 700; i++) w.step(inp);
        let s = 77;
        const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
        const P = w.player.pos,
          pts = Array.from({ length: 100 }, (_, i) => {
            const r = i < 50 ? 12 + rnd() * 50 : rnd() * 380,
              a = rnd() * 6.283;
            return [P[0] + Math.sin(a) * r, P[2] + Math.cos(a) * r];
          });
        const t0 = performance.now();
        const got = await dev.R.probe(w, pts, w.t);
        const ms = performance.now() - t0;
        let max = 0,
          sum = 0,
          lo = 9,
          hi = -9,
          bad = 0,
          wp = null;
        pts.forEach((p, i) => {
          const h = w.water.height(p[0], p[1]);
          const g = w.map.ground(p[0], p[1]);
          const e = Math.abs(got[i] - h);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
          sum += e;
          if (e > max) {
            max = e;
            wp = [p, h, got[i], g];
          }
          if (e > 0.05) bad++;
        });
        out.push(
          `${name}: Hs ${w.water.hs.toFixed(2)} range ${lo.toFixed(2)}..${hi.toFixed(2)} mean ${((sum / 100) * 100).toFixed(2)} cm max ${(max * 100).toFixed(2)} cm bad ${bad} (${ms.toFixed(0)} ms) worst ${JSON.stringify(wp)}`,
        );
      }
      return out.join('\n');
    }),
  );
} catch (e) {
  console.log('FAIL', e.message);
}
await close();
setTimeout(() => process.exit(0), 400);
