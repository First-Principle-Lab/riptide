// First load through a slow line: node tools/test/load.mjs [Mbit/s] [round trip ms]. Serves dist itself, compressed as Vercel would, with one bandwidth limit shared by
// every connection (page and workers), a cold browser cache, and real key presses. Then loads once more without WebGPU to see the message.
import { launch } from './browser.mjs';
import http from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
const mbit = +(process.argv[2] ?? 50),
  rtt = +(process.argv[3] ?? 30),
  rate = (mbit * 1e6) / 8,
  wait = s => new Promise(r => setTimeout(r, s * 1000));
let code = 1,
  sent = 0,
  free = 0;
const cache = new Map();
const type = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};
const file = p => {
  if (!cache.has(p)) {
    const f = path.join('dist', p),
      raw = readFileSync(f),
      x = path.extname(f),
      br = ['.html', '.js', '.css', '.json', '.txt'].includes(x);
    cache.set(p, {
      body: br ? brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }) : raw,
      h: { 'content-type': type[x] ?? 'application/octet-stream', ...(br ? { 'content-encoding': 'br' } : {}) },
    });
  }
  return cache.get(p);
};
const srv = http
  .createServer(async (q, s) => {
    let f;
    try {
      const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      statSync(path.join('dist', p === '/' ? 'index.html' : p));
      f = file(p === '/' ? 'index.html' : p);
    } catch {
      s.writeHead(404);
      return s.end();
    }
    await wait(rtt / 1000);
    s.writeHead(200, { ...f.h, 'content-length': f.body.length });
    for (let i = 0; i < f.body.length; i += 16384) {
      const b = f.body.subarray(i, i + 16384),
        now = performance.now();
      free = Math.max(free, now) + (b.length / rate) * 1000;
      sent += b.length;
      if (free - now > 2) await new Promise(r => setTimeout(r, free - now));
      if (!s.write(b)) await new Promise(r => s.once('drain', r));
    }
    s.end();
  })
  .listen(5197);
const { browser, close } = await launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
try {
  const page = (await browser.pages())[0],
    errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => m.type() === 'error' && !m.text().includes('favicon') && errs.push(m.text()));
  const T = performance.now(),
    at = () => (performance.now() - T) / 1000;
  await page.goto('http://localhost:5197/?debug=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('!document.getElementById("load") && window.game', { timeout: 60000, polling: 50 });
  const title = at(),
    mbTitle = sent / 1e6;
  for (let i = 0; i < 6 && (await page.evaluate('game.mode')) !== 'ride'; i++) {
    await page.keyboard.press('Enter', { delay: 40 });
    await wait(0.45);
  }
  await page.waitForFunction('game.mode === "ride" && game.W.player.speed < 1e9', { polling: 50 });
  const ride = at(),
    mbRide = sent / 1e6;
  await page.screenshot({ path: '.tools/shots/load-ride.jpg', type: 'jpeg', quality: 85 });
  await page.keyboard.down('KeyW');
  await wait(3);
  const v = await page.evaluate('game.W.player.speed * 3.6');
  await page.waitForFunction('game.scenery.done === 1 && game.scenery.packs.busy === 0', { timeout: 60000 });
  const all = at();
  await wait(2);
  console.log(
    `${mbit} Mbit/s, ${rtt} ms: title screen after ${title.toFixed(1)} s and ${mbTitle.toFixed(1)} MB; riding after ${ride.toFixed(1)} s and ${mbRide.toFixed(1)} MB (${v.toFixed(0)} km/h three seconds later); whole world after ${all.toFixed(1)} s and ${(sent / 1e6).toFixed(1)} MB; errors ${errs.length} ${errs.join('\n')}`,
  );
  const p2 = await browser.newPage();
  await p2.evaluateOnNewDocument(() => {
    Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined });
  });
  await p2.goto('http://localhost:5197/');
  await wait(1.5);
  const msg = await p2.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim());
  await p2.screenshot({ path: '.tools/shots/load-nogpu.jpg', type: 'jpeg', quality: 85 });
  console.log('without WebGPU:', msg);
  code = title <= 15 && ride <= 15 && mbRide <= 60 && sent <= 300e6 && msg.includes('WebGPU') && !errs.length ? 0 : 1;
  console.log(code ? 'FAIL' : 'PASS');
} catch (e) {
  console.log(
    'FAIL',
    e.message,
    e.stack?.split('\n').slice(1, 3).join(' '),
    'sent',
    (sent / 1e6).toFixed(1),
    await (
      await browser.pages()
    )[0].evaluate(
      'JSON.stringify({ mode: window.game?.mode, done: window.game?.scenery?.done, busy: window.game?.scenery?.packs?.busy, load: document.getElementById("load")?.className })',
    ),
  );
} finally {
  await close();
  srv.close();
  setTimeout(() => process.exit(code), 400);
}
