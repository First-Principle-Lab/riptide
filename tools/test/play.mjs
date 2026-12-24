// node tools/test/play.mjs 'press Enter' 'down KeyW' 'wait 2' 'shot a' 'eval js'… — plays the real game with real key events
import { launch } from './browser.mjs';
const W = +(process.env.W ?? 1920),
  H = +(process.env.H ?? 1080),
  url = process.env.URL_ ?? 'http://localhost:5199/?debug=1';
const { browser, close } = await launch({
  width: W,
  height: H,
  args: !process.env.VSYNC ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [],
});
const t0 = Date.now(),
  shots = [];
const wait = s => new Promise(r => setTimeout(r, s * 1000));
try {
  const page = (await browser.pages())[0];
  const seen = new Set();
  page.on('console', m => {
    const k = m.text().slice(0, 160);
    if (seen.has(k) || k.includes('[vite]')) return;
    seen.add(k);
    console.log(m.type().toUpperCase(), m.text().slice(0, 700));
  });
  page.on('pageerror', e => {
    const k = String(e.stack ?? e).slice(0, 700);
    if (!seen.has(k)) {
      seen.add(k);
      console.log('PAGEERROR', k);
    }
  });
  if (process.env.SAVE)
    await page.evaluateOnNewDocument(s => {
      for (const [k, v] of Object.entries(JSON.parse(s)))
        if (!localStorage.getItem(k)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, process.env.SAVE);
  await page.goto(url);
  await page.waitForFunction('!document.getElementById("load") || document.getElementById("load").classList.contains("err")', {
    timeout: 60000,
  });
  console.log('ready', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  for (const a of process.argv.slice(2)) {
    const i = a.indexOf(' '),
      c = i < 0 ? a : a.slice(0, i),
      v = a.slice(i + 1);
    if (c === 'wait') await wait(+v);
    else if (c === 'press') {
      await page.keyboard.press(v, { delay: 60 });
      await wait(0.12);
    } else if (c === 'down') await page.keyboard.down(v);
    else if (c === 'up') await page.keyboard.up(v);
    else if (c === 'shot') {
      const f = `.tools/shots/${v}.jpg`;
      await page.screenshot({ path: f, type: 'jpeg', quality: 88 });
      shots.push(f);
    } else if (c === 'until') {
      const [t, ...r] = v.split(' ');
      await page.waitForFunction(r.join(' '), { timeout: +t * 1000 }).catch(() => console.log('TIMEOUT', r.join(' ')));
    } else if (c === 'eval') {
      const r = await page.evaluate(v);
      if (r !== undefined && r !== null) console.log(typeof r === 'string' ? r : JSON.stringify(r));
    } else if (c === 'prof') {
      const cdp = await page.createCDPSession();
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
      await cdp.send('Profiler.start');
      await wait(+v);
      const { profile } = await cdp.send('Profiler.stop');
      const self = new Map(),
        tot = profile.samples.length,
        by = new Map(profile.nodes.map(n => [n.id, n]));
      for (const id of profile.samples) {
        const n = by.get(id),
          k = n.callFrame.functionName + ' ' + n.callFrame.url.split('/').pop() + ':' + (n.callFrame.lineNumber + 1);
        self.set(k, (self.get(k) ?? 0) + 1);
      }
      console.log(
        [...self]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 34)
          .map(([k, n]) => ((n / tot) * 100).toFixed(1).padStart(5) + '% ' + k)
          .join('\n'),
      );
    } else if (c === 'reload') {
      await page.reload();
      await page.waitForFunction('!document.getElementById("load")', { timeout: 60000 });
    } else console.log('?', a);
  }
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  await close();
  console.log(shots.join(' '));
  setTimeout(() => process.exit(0), 400);
}
