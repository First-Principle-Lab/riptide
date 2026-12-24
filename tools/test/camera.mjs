// node tools/test/camera.mjs — the mouse as the camera, in the real game: which way it turns, how far, and when it lets go
import { launch } from './browser.mjs';
const url = process.env.URL_ ?? 'http://localhost:5199/?debug=1',
  { browser, close } = await launch({ width: 1600, height: 900 }),
  wait = s => new Promise(r => setTimeout(r, s * 1000));
let bad = 0;
const ok = (n, c, v = '') => {
  if (!c) bad++;
  console.log(c ? 'ok  ' : 'FAIL', n, v);
};
try {
  const page = (await browser.pages())[0];
  page.on('pageerror', e => ok('no errors', false, String(e.stack ?? e).slice(0, 400)));
  await page.evaluateOnNewDocument(() => {
    if (!localStorage.getItem('riptide.progress.v1'))
      localStorage.setItem('riptide.progress.v1', JSON.stringify({ chosen: true, tips: ['go', 'air', 'flip'], unlocked: ['cove'], tests: { cove: true } }));
  });
  await page.goto(url);
  await page.waitForFunction('!document.getElementById("load") && window.game?.scenery.done === 1', { timeout: 60000 });
  await page.keyboard.press('Enter', { delay: 60 });
  await page.waitForFunction('game.mode === "ride"');
  // open water, straight ahead, a long way to the next shore
  const home = () =>
    page.evaluate(() => {
      const G = game;
      G.W.weather.override = { speed: 2, dir: 0 };
      G.W.weather.hourOverride = 11;
      G.W.ais.forEach(a => (a.craft.ghostly = true));
      G.W.teleport(0, 0.3, 1300, 0, 12);
      G.act.sync();
      G.cam.snap(G.subject(1));
      G.cam.pitch = 0.155;
    });
  const look = () =>
    page.evaluate(() => {
      const [x, y, z, w] = game.cam.q,
        f = [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))],
        q = game.W.player.q,
        h = Math.atan2(-2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])),
        t = Math.atan2(f[0], -f[2]) - h;
      return { yaw: Math.atan2(Math.sin(t), Math.cos(t)), pitch: Math.asin(f[1]), lock: !!document.pointerLockElement, mode: game.mode };
    });
  let mx = 800,
    my = 450;
  const move = async (dx, dy, n = 12) => {
    for (let i = 1; i <= n; i++) {
      await page.mouse.move(mx + (dx * i) / n, my + (dy * i) / n);
      await wait(0.016);
    }
    mx += dx;
    my += dy;
  };
  const set = o => page.evaluate(o => (Object.assign(game.set, o), game.applySettings()), o),
    shot = n => page.screenshot({ path: `.tools/shots/${n}.jpg`, type: 'jpeg', quality: 88 });
  await page.mouse.move(mx, my);
  await home();
  await page.keyboard.down('KeyW');
  await wait(1.2);
  let a = await look();
  ok('a key takes the pointer', a.lock);
  ok('looks ahead by itself', Math.abs(a.yaw) < 0.12, a.yaw.toFixed(2));
  await shot('mc-ahead');
  await move(300, 0);
  await wait(0.15);
  let b = await look();
  ok('300 px to the right turns 0.72 rad to the right', Math.abs(b.yaw - a.yaw - 0.72) < 0.12, (b.yaw - a.yaw).toFixed(2));
  await shot('mc-right');
  await move(-300, 0);
  await wait(0.15);
  b = await look();
  ok('and back', Math.abs(b.yaw - a.yaw) < 0.12, (b.yaw - a.yaw).toFixed(2));
  await move(0, -330);
  await wait(0.3);
  b = await look();
  ok('up looks up', b.pitch > a.pitch + 0.3, `${a.pitch.toFixed(2)} to ${b.pitch.toFixed(2)}`);
  await shot('mc-up');
  await move(0, 700);
  await wait(0.3);
  b = await look();
  ok('down looks down', b.pitch < -0.55, b.pitch.toFixed(2));
  await shot('mc-down');
  await wait(4.2);
  b = await look();
  ok('goes back behind the ski', Math.abs(b.yaw) < 0.15 && Math.abs(b.pitch - a.pitch) < 0.12, `${b.yaw.toFixed(2)}, ${b.pitch.toFixed(2)}`);
  // all the way round, evenly: no jump anywhere
  await home();
  await wait(0.8);
  mx = 60;
  my = 450;
  await page.mouse.move(mx, my);
  await page.evaluate(() => (game.cam.oy = game.cam.op = 0));
  await wait(0.5);
  await page.evaluate(() => {
    window.rec = [];
    game.onFrame = () => {
      const [x, y, z, w] = game.cam.q;
      rec.push([Math.atan2(-2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), game.ctl.mouse.dx]);
    };
  });
  await move(1480, 0, 90);
  await shot('mc-behind');
  mx = 60;
  await page.evaluate(() => (game.set.mouse = 'off')); // bring the hand back
  await page.mouse.move(mx, my);
  await wait(0.05);
  await page.evaluate(() => (game.set.mouse = 'move'));
  await move(1480, 0, 90);
  const jump = await page.evaluate(() => {
    game.onFrame = null;
    let worst = 0,
      sum = 0;
    for (let i = 1; i < rec.length; i++) {
      const d = rec[i][0] - rec[i - 1][0],
        t = Math.atan2(Math.sin(d), Math.cos(d));
      sum += t;
      if (Math.abs(rec[i - 1][1]) < 100) worst = Math.max(worst, Math.abs(t - rec[i - 1][1] * 0.0024));
    }
    return { worst, sum };
  });
  ok('all the way round without a jump', jump.worst < 0.06 && jump.sum > 6, `${jump.sum.toFixed(1)} rad, worst error in a frame ${jump.worst.toFixed(3)}`);
  mx = 800;
  await page.evaluate(() => (game.set.mouse = 'off'));
  await page.mouse.move(mx, my);
  await home();
  await wait(0.8);
  a = await look();
  await move(300, 0);
  b = await look();
  ok('"never" leaves the camera alone and gives the pointer back', Math.abs(b.yaw - a.yaw) < 0.08 && !b.lock, (b.yaw - a.yaw).toFixed(2));
  await set({ mouse: 'drag' });
  await home();
  await wait(0.6);
  a = await look();
  await move(-300, 0);
  b = await look();
  ok('"button held": nothing without the button', Math.abs(b.yaw - a.yaw) < 0.08, (b.yaw - a.yaw).toFixed(2));
  await page.mouse.down();
  await move(300, 0);
  await page.mouse.up();
  await wait(0.1);
  b = await look();
  ok('"button held": turns with it', Math.abs(b.yaw - a.yaw - 0.72) < 0.15, (b.yaw - a.yaw).toFixed(2));
  await set({ mouse: 'move', mouseSens: 2, recentre: 'never' });
  await home();
  await wait(0.6);
  a = await look();
  await move(-300, 0);
  await wait(3.6);
  b = await look();
  ok('twice the sensitivity turns twice as far, and stays there', Math.abs(b.yaw - a.yaw + 1.44) < 0.2, (b.yaw - a.yaw).toFixed(2));
  await set({ invertY: true });
  await page.evaluate(() => (game.cam.op = 0));
  await wait(0.2);
  a = await look();
  await move(0, 60);
  await wait(0.2);
  b = await look();
  ok('inverted: down looks up', b.pitch > a.pitch + 0.04, (b.pitch - a.pitch).toFixed(2));
  ok('still has the pointer', b.lock);
  await page.evaluate(() => document.exitPointerLock()); // what the browser does on Esc
  await wait(0.25);
  b = await look();
  ok('losing the pointer pauses', b.mode === 'pause', b.mode);
  await page.keyboard.up('KeyW');
  await page.evaluate(() => document.querySelector('[data-a=settings]').click());
  await page.evaluate(() => document.querySelector('[data-a=tab][data-v=camera]').click());
  await wait(0.5);
  await shot('mc-settings');
  await page.evaluate(() => document.querySelector('[data-a=setback]').click());
  await page.evaluate(() => document.querySelector('[data-a=resume]').click());
  await wait(0.3);
  await page.keyboard.press('KeyA', { delay: 40 });
  await wait(0.2);
  b = await look();
  ok('riding on takes it again', b.mode === 'ride' && b.lock, b.mode);
  await page.keyboard.press('KeyM', { delay: 40 });
  await wait(0.6);
  b = await look();
  ok('the map gives it back', b.mode === 'map' && !b.lock);
  await shot('mc-map');
} catch (e) {
  ok('ran to the end', false, e.stack);
} finally {
  await close();
  console.log(bad ? `${bad} FAILED` : 'all passed');
  setTimeout(() => process.exit(bad ? 1 : 0), 400);
}
