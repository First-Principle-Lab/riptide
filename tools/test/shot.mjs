// node tools/test/shot.mjs out.png "cam" [eval js] — quick looks during development
import { launch } from './browser.mjs';
const jobs = JSON.parse(process.argv[2]);
const url = process.env.URL_ ?? 'http://localhost:5199/?dev=1';
const W = +(process.env.W ?? 1920),
  H = +(process.env.H ?? 1080);
const { browser, close } = await launch({ width: W, height: H, args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
try {
  const page = (await browser.pages())[0];
  let errs = 0,
    bad = null;
  const died = new Promise((_, no) => {
    bad = no;
  });
  died.catch(() => {});
  page.on('console', m => {
    const seen = (globalThis.S ??= new Set()),
      key = m.text().slice(0, 120);
    if (seen.has(key)) return;
    seen.add(key);
    if (!m.text().includes('[vite]') && m.type() !== 'warn' && errs++ < 12)
      console.log(m.type() === 'log' ? '' : m.type().toUpperCase(), m.text().slice(0, 900));
  });
  page.on('pageerror', e => {
    console.log('PAGEERROR', String(e.stack ?? e).slice(0, 800));
    setTimeout(() => bad(new Error('page error')), 300);
  });
  await page.goto(url + (process.env.Q ?? ''));
  await Promise.race([died, page.waitForFunction(process.env.READY ?? 'window.dev && dev.frames > 5', { timeout: 25000 })]);
  for (const j of jobs) {
    if (j.js) {
      const r = await page.evaluate(j.js);
      if (r !== undefined && r !== null) console.log(j.name ?? '', typeof r === 'string' ? r : JSON.stringify(r));
    }
    await new Promise(r => setTimeout(r, j.wait ?? 700));
    if (j.out) {
      await page.screenshot({
        path: j.out,
        type: j.out.endsWith('jpg') ? 'jpeg' : 'png',
        ...(j.out.endsWith('jpg') ? { quality: 88 } : {}),
      });
      console.log('shot', j.out);
    }
  }
} catch (e) {
  console.log('FAIL', e.message);
} finally {
  await close();
  setTimeout(() => process.exit(0), 500);
}
