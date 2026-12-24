// The whole game in a real browser, from an empty save: node tools/test/campaign.mjs [ticks per frame]. Needs the dev server (it imports pilot.ts into the running page).
// The scripted rider uses ordinary controls; simulated time runs faster than real time, everything else (rules, unlocks, races, menus, drawing) is the shipped game.
import { launch } from './browser.mjs';
const N = +(process.argv[2] ?? 60),
  { browser, close } = await launch({ width: 1280, height: 720, args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
let code = 1;
try {
  const page = (await browser.pages())[0],
    errs = [];
  page.on('console', m => {
    const t = m.text();
    if (t.startsWith('>>')) console.log(t.slice(3));
    else if (m.type() === 'error') errs.push(t.slice(0, 300));
  });
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)));
  await page.goto('http://localhost:5199/?debug=1');
  await page.waitForFunction('!document.getElementById("load")', { timeout: 60000 });
  const r = await page.evaluate(async N => {
    const { campaign } = await import('/tools/test/pilot.ts'),
      G = game,
      W = G.W;
    G.p.chosen = true;
    G.startRide();
    await new Promise(q => setTimeout(q, 500));
    const say = s => console.log('>> ' + s);
    let films = 0,
      was = null;
    const run = campaign(W, say, r => {
      if (G.mode !== 'ride') G.go('ride');
      G.event('race', r);
    });
    G.hold = true;
    let done = false;
    while (!done) {
      await new Promise(q => requestAnimationFrame(q));
      G.hold = true;
      if (G.film && !was) films++;
      was = G.film;
      if (G.mode === 'result' && !W.run) G.go('ride');
      for (let i = 0; i < N; i++) {
        const n = run.next();
        if (n.done) {
          done = true;
          break;
        }
        G.tick(n.value);
      }
    }
    G.hold = false;
    await new Promise(q => setTimeout(q, 1500));
    return {
      open: G.p.unlocked,
      gold: Object.entries(G.p.medals)
        .filter(q => q[1] === 3)
        .map(q => q[0]),
      score: G.p.score,
      saved: Object.keys(localStorage).length,
    };
  }, N);
  await page.screenshot({ path: '.tools/shots/campaign.jpg', type: 'jpeg', quality: 85 });
  console.log(JSON.stringify(r));
  const ok = r.open.length === 7 && r.gold.includes('sky:race');
  code = ok && !errs.length ? 0 : 1;
  console.log(`console errors: ${errs.length} ${[...new Set(errs)].join('\n')}\n${ok ? 'PASS' : 'FAIL'}`);
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  await close();
  setTimeout(() => process.exit(code), 400);
}
