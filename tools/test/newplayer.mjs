// A new player with a keyboard: node tools/test/newplayer.mjs — empty save, real key events only, from the title screen to Mangrove Maze open, then a reload.
// The script reads the game's state to know where the craft is (a player would look at the screen) but touches nothing except keys.
import { launch } from './browser.mjs';
import { decide, newBot } from './newplayer-bot.mjs';
const url = process.env.URL_ ?? 'http://localhost:5198/?debug=1',
  W = 1280,
  H = 720;
const { browser, close } = await launch({ width: W, height: H, args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const wait = s => new Promise(r => setTimeout(r, s * 1000));
let code = 1;
try {
  const page = (await browser.pages())[0],
    errs = [];
  page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)));
  const T0 = Date.now(),
    at = () => ((Date.now() - T0) / 1000).toFixed(0) + ' s',
    say = s => console.log(at().padStart(6), s);
  await page.goto(url);
  await page.waitForFunction('!document.getElementById("load")', { timeout: 60000 });
  say('title screen');
  const shot = n => page.screenshot({ path: `.tools/shots/np-${n}.jpg`, type: 'jpeg', quality: 88 });
  await wait(1.5);
  await page.evaluate(() => {
    const C = (window.__slow = { n: 0, on: 0, slow: 0, was: false }),
      G = game;
    let last = performance.now();
    G.onFrame = () => {
      const now = performance.now(),
        d = Math.min(0.1, (now - last) / 1000),
        s = G.pace < 0.8;
      last = now;
      if (G.mode !== 'ride' || G.film) return;
      C.on += d;
      if (s) C.slow += d;
      if (s && !C.was) C.n++;
      C.was = s;
    };
  });
  const S = () =>
    page.evaluate(() => {
      const G = game,
        W = G.W,
        P = W.player;
      return {
        p: [...P.pos],
        q: [...P.q],
        w: [...P.w],
        v: [...P.vel],
        air: P.airborne,
        wet: P.wet,
        airT: P.airTime,
        trk: P.onTrack,
        on: P.riderOn,
        rx: W.tricks.rx,
        score: G.p.score,
        open: G.p.unlocked.slice(),
        test: !!G.p.tests.mangrove,
        idx: W.slalom.idx,
        mode: G.mode,
        film: G.film,
        title: G.objective?.title ?? '',
        t: W.t,
      };
    });
  for (const [k, d] of [
    ['Enter', 1.2],
    ['ArrowDown', 0.8],
    ['Enter', 1],
    ['Enter', 1],
    ['Enter', 1.6],
  ]) {
    await page.keyboard.press(k, { delay: 60 });
    await wait(d);
  }
  let s = await S();
  say(`riding (${s.mode}), score ${s.score}, hint: ${s.title}`);
  await shot('ride');
  const held = new Set(),
    keys = async want => {
      for (const k of [...held])
        if (!want.has(k)) {
          held.delete(k);
          await page.keyboard.up(k);
        }
      for (const k of want)
        if (!held.has(k)) {
          held.add(k);
          await page.keyboard.down(k);
        }
    };
  const seen = new Set(),
    bot = newBot();
  bot.say = t => {
    last = Date.now();
    say(t);
  };
  bot.shot = n => {
    if (!seen.has(n)) {
      seen.add(n);
      void shot(n);
    }
  };
  let tick = 0,
    last = Date.now(),
    hint = '';
  while (Date.now() - T0 < 540e3) {
    s = await S();
    if (Date.now() - last > 75e3) {
      say('stuck');
      break;
    }
    if (s.title !== hint) {
      last = Date.now();
      hint = s.title;
      say(`hint: ${hint}  (score ${s.score})`);
    }
    if (s.open.includes('mangrove')) break;
    if (s.mode === 'result') {
      await page.keyboard.press('Enter');
      continue;
    }
    const k = s.film || !s.on ? new Set() : decide(s, bot);
    if (process.env.LOG && Date.now() - tick > 1000) {
      tick = Date.now();
      console.log(
        bot.stage,
        bot.leg,
        s.p.map(v => v.toFixed(0)).join(),
        'v',
        Math.hypot(s.v[0], s.v[2]).toFixed(0),
        [...k].join('+'),
        s.on ? '' : 'OFF',
      );
    }
    await keys(k);
    await wait(0.012);
  }
  await keys(new Set());
  s = await S();
  say(`open regions: ${s.open.join(', ')}; score ${s.score}`);
  await wait(2.2);
  await shot('opening');
  await page.waitForFunction('!game.film', { timeout: 15000 }).catch(() => {});
  await wait(7);
  const before = await S(),
    slow = await page.evaluate(() => window.__slow);
  say(
    `slow motion: ${slow.n} times, ${slow.slow.toFixed(1)} s of ${slow.on.toFixed(0)} s ridden (${((100 * slow.slow) / slow.on).toFixed(1)}%)`,
  );
  await page.reload();
  await page.waitForFunction('!document.getElementById("load")', { timeout: 60000 });
  await wait(1);
  await page.keyboard.press('Enter', { delay: 60 });
  await wait(1.5);
  const after = await S();
  say(`after a reload: ${after.open.join(', ')}; score ${after.score} (was ${before.score}), mode ${after.mode}`);
  await shot('reload');
  const ok = before.open.includes('mangrove') && after.open.includes('mangrove') && after.score === before.score;
  code = ok && !errs.length ? 0 : 1;
  console.log(`console errors: ${errs.length}${errs.length ? '\n' + [...new Set(errs)].join('\n') : ''}\n${ok ? 'PASS' : 'FAIL'}`);
} catch (e) {
  const left = await (await browser.pages())[0].evaluate(() => document.getElementById('load')?.innerText).catch(() => null);
  console.log('FAIL', e.message, left ? `the loading screen says: ${left}` : '');
} finally {
  await close();
  setTimeout(() => process.exit(code), 400);
}
