// A long session in real time: node tools/test/soak.mjs [minutes]. Races the AI riders on each region's course for 45 s, then rides across open water at full speed
// to the next region, round the whole map. Prints frame times and memory for every minute. Run it alone: it is a performance test.
import { launch } from './browser.mjs';
import { makeRider } from './rider.mjs';
import { execSync } from 'node:child_process';
const mins = +(process.argv[2] ?? 20),
  url = process.env.URL_ ?? 'http://localhost:5198/',
  wait = s => new Promise(r => setTimeout(r, s * 1000));
let code = 1;
const { browser, close } = await launch({
  width: 1920,
  height: 1080,
  timing: process.env.OZONE !== 'x11',
  args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'],
});
/** Resident memory of the test browser's renderer and GPU processes, in MB. */
const rss = () => {
  const l = execSync('ps -eo rss,args', { maxBuffer: 1e8 })
    .toString()
    .split('\n')
    .filter(q => q.includes('rt-chromium'));
  return ['--type=renderer', '--type=gpu-process'].map(t => l.filter(q => q.includes(t)).reduce((s, q) => s + parseInt(q), 0) / 1024);
};

/** Runs in the page: races a course against the AI riders, then rides on to the next region, and so on round the map. */
function tour() {
  const G = game,
    W = G.W,
    P = __bench.places(),
    order = ['cove', 'mangrove', 'storm', 'sky', 'neon', 'cinder', 'frost'],
    log = (window.__log = { crossings: 0, arrivals: 0, helped: 0, races: 0, trips: [] });
  let racing = false;
  /** A real race from the start line. The autopilot takes the bars once the countdown is over. */
  const race = r => {
    G.event('race', r);
    racing = true;
    log.races++;
  };
  G.p.chosen = true;
  if (G.mode !== 'ride') G.startRide();
  const R = makeRider(W, (x, z) => W.col.solidAt(x, z), Object.fromEntries(order.map(r => [r, P[r]])));
  R.recover = () => {
    log.helped++;
    G.recover();
  };
  let k = 0,
    until = performance.now() + 45e3,
    start = 0,
    prev = W.region;
  race('cove');
  setInterval(() => {
    const now = performance.now(),
      c = W.player,
      r = order[k];
    if (W.region !== prev) {
      log.crossings++;
      prev = W.region;
    }
    if (racing) {
      if (W.run && W.run.state === 'count') return;
      racing = false;
      W.startAuto(r, W.run?.idx ?? W.startIndex(W.paths[r]));
    }
    if (G.mode === 'result') G.quitRun();
    if (W.autopilot) {
      if (now > until && !c.onTrack && !c.airborne) {
        W.stopAuto();
        if (W.run) G.quitRun();
        k = (k + 1) % order.length;
        start = now;
      }
      return;
    }
    const there = Math.hypot(P[r].x - c.pos[0], P[r].z - c.pos[2]) < 70,
      late = now - start > 200e3;
    if (there) log.arrivals++;
    else if (late) {
      log.helped++;
      G.travel(r);
    }
    if (there || late) {
      log.trips.push(`${r} ${((now - start) / 1000).toFixed(0)}s`);
      G.testFeed = null;
      race(r);
      until = now + 45e3;
    } else G.testFeed = R.steer(r, now / 1000);
  }, 50);
}
try {
  const page = (await browser.pages())[0],
    errs = [],
    rows = [];
  page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)));
  await page.goto(url + '?bench=1');
  await page.waitForFunction('window.__bench', { timeout: 30000 });
  await page.evaluate(() => __bench.ready);
  const cdp = await page.createCDPSession();
  await page.evaluate(`window.makeRider = ${makeRider}`);
  await page.evaluate(() => __bench.unlockAll());
  await wait(2);
  await page.evaluate(tour); // the gates have to be out of the way before the rider plans its routes
  await wait(3);
  for (let m = 1; m <= mins; m++) {
    await page.evaluate(() => __bench.clearStats());
    await wait(56);
    const s = await page.evaluate(() => ({
      ...__bench.stats(),
      region: __bench.state().region,
      hour: game.W.weather.hour,
      kind: game.W.weather.kind,
      log: __log,
      pauses: { ...game.pauses },
    }));
    await cdp.send('HeapProfiler.collectGarbage');
    const heap = (await page.metrics()).JSHeapUsedSize / 1e6,
      [r, g] = rss();
    rows.push({ ...s, heap, mem: r + g });
    console.log(
      `min ${String(m).padStart(2)}: ${s.avgFps.toFixed(0)} fps, p99 ${s.p99FrameMs.toFixed(1)}, max ${s.maxFrameMs.toFixed(1)} ms, scale ${s.renderScale} | heap ${heap.toFixed(1)}, renderer ${r.toFixed(0)}, gpu process ${g.toFixed(0)} MB | ${s.region} ${s.hour.toFixed(1)}h ${s.kind}, ${s.log.crossings} region changes, ${s.log.arrivals} arrivals, ${s.log.races} races, ${s.log.helped} helped, ${s.pauses.n} pauses of ${(s.pauses.s / (s.pauses.n || 1)).toFixed(1)} s, errors ${errs.length}`,
    );
    await wait(3);
  }
  const mean = (a, k) => a.reduce((t, q) => t + q[k], 0) / a.length,
    head = rows.length > 6 ? rows.slice(1, 4) : rows,
    tail = rows.slice(-3),
    top = k => Math.max(...rows.map(q => q[k]));
  console.log(
    `trips: ${rows.at(-1).log.trips.join(', ')}\nheap ${mean(head, 'heap').toFixed(1)} -> ${mean(tail, 'heap').toFixed(1)} MB; processes ${mean(head, 'mem').toFixed(0)} -> ${mean(tail, 'mem').toFixed(0)} MB; worst minute p99 ${top('p99FrameMs').toFixed(1)} ms; longest frame ${top('maxFrameMs').toFixed(1)} ms; console errors ${errs.length} ${[...new Set(errs)].join('\n')}`,
  );
  code =
    errs.length ||
    top('p99FrameMs') > 16.7 ||
    top('maxFrameMs') > 50 ||
    mean(tail, 'heap') > mean(head, 'heap') * 1.15 ||
    mean(tail, 'mem') > mean(head, 'mem') * 1.1
      ? 1
      : 0;
  console.log(code ? 'FAIL' : 'PASS');
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  await close();
  setTimeout(() => process.exit(code), 400);
}
