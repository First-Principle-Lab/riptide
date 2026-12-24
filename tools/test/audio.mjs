// Listens to the game: node tools/test/audio.mjs. Measures loudness (dB) and brightness (Hz) of the real output in situations that must sound different.
import { launch } from './browser.mjs';
const { browser, close } = await launch({ width: 1280, height: 720, args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
let code = 1;
try {
  const page = (await browser.pages())[0],
    errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await page.goto((process.env.URL_ ?? 'http://localhost:5198/') + '?bench=1');
  await page.waitForFunction('window.__bench', { timeout: 30000 });
  await page.evaluate(() => __bench.ready);
  await page.keyboard.press('ShiftLeft');
  await page.waitForFunction('game.audio.c?.state === "running"', { timeout: 5000 });
  const r = await page.evaluate(async () => {
    const G = game,
      W = G.W,
      A = G.audio,
      c = A.c,
      wait = s => new Promise(r => setTimeout(r, s * 1000)),
      out = {};
    __bench.unlockAll();
    G.p.chosen = true;
    G.startRide();
    await wait(1.5);
    const tap = n => {
        const a = c.createAnalyser();
        a.fftSize = 4096;
        a.smoothingTimeConstant = 0;
        n.connect(a);
        return a;
      },
      T = { sfx: tap(A.sfx), mus: tap(A.mus), amb: tap(A.amb), all: tap(A.master) };
    const hear = async (bus, s) => {
      const a = T[bus],
        t = new Float32Array(4096),
        f = new Float32Array(2048);
      let e = 0,
        n = 0,
        w = 0,
        m = 0,
        pk = 0;
      for (const end = performance.now() + s * 1000; performance.now() < end;) {
        await wait(0.08);
        a.getFloatTimeDomainData(t);
        for (const v of t) {
          e += v * v;
          pk = Math.max(pk, Math.abs(v));
        }
        n += 4096;
        a.getFloatFrequencyData(f);
        for (let i = 1; i < 2048; i++) {
          const p = 10 ** (f[i] / 10);
          w += (p * i * c.sampleRate) / 4096;
          m += p;
        }
      }
      return { dB: +(10 * Math.log10(e / n + 1e-12)).toFixed(1), Hz: Math.round(w / m), peak: +pk.toFixed(2) };
    };
    const feed = o => {
      G.testFeed = { throttle: 0, brake: 0, steer: 0, leanX: 0, leanY: 0, jump: false, boost: false, grab: 0, ...o };
    };
    __bench.setWind({ speed: 3, dir: 1.2 });
    __bench.teleport({ x: 0, y: 0.3, z: 1250, yaw: 0, speed: 0 });
    feed({});
    await wait(2);
    out['engine idle'] = await hear('sfx', 1.5);
    feed({ throttle: 1 });
    await wait(4);
    out['engine flat out, 100 km/h'] = await hear('sfx', 1.5);
    out.rpm = Math.round(A.rpm[0]);
    __bench.teleport({ x: 0, y: 40, z: 1100, yaw: 0, speed: 20 });
    await wait(0.5);
    out['flat out in the air'] = await hear('sfx', 0.9);
    out['rpm in the air'] = Math.round(A.rpm[0]);
    await wait(2);
    A.eng.forEach(E => E.n.disconnect()); // the engine is out of the way from here on
    feed({});
    __bench.teleport({ x: 0, y: 0.3, z: 900, yaw: 0, speed: 0 });
    await wait(2.5);
    out['open water, engine off'] = await hear('sfx', 1.5);
    let bx = -200;
    while (W.map.ground(bx, 1470) < -1.3) bx--;
    __bench.teleport({ x: bx, y: 0.3, z: 1470, yaw: 0, speed: 0 });
    await wait(2.5);
    out['beside the beach, engine off'] = await hear('sfx', 1.5);
    for (const k of ['cove', 'mangrove', 'neon', 'cinder', 'storm', 'frost', 'sky']) {
      G.travel(k);
      await wait(1.6);
      out['ambience ' + k] = await hear('amb', 2.6);
    }
    G.travel('cove');
    await wait(4);
    out['music, no combo'] = { ...(await hear('mus', 4)), level: +A.lastLv.toFixed(2) };
    const C = W.tricks.combo;
    ['a', 'b', 'c', 'd'].forEach(id => C.add({ id, name: id, value: 100 }));
    const hold = setInterval(() => {
      C.grace = C.left = 9;
    }, 20);
    await wait(3);
    out['music, four-trick combo'] = { ...(await hear('mus', 4)), level: +A.lastLv.toFixed(2), active: C.active };
    clearInterval(hold);
    return out;
  });
  for (const k in r)
    console.log(
      k.padEnd(30),
      typeof r[k] === 'object'
        ? Object.entries(r[k])
            .map(([a, b]) => `${a} ${b}`)
            .join('  ')
        : r[k],
    );
  console.log('errors', errs.length, errs.join('\n').slice(0, 400));
  code = errs.length ? 1 : 0;
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  await close();
  setTimeout(() => process.exit(code), 400);
}
