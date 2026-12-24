// Launches a real, GPU-backed Chromium on Hyprland workspace 5 (falls back to a plain launch elsewhere).
import puppeteer from 'puppeteer-core';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
export async function launch({ width = 1920, height = 1080, args = [], timing = false } = {}) {
  const dir = mkdtempSync(path.join(process.env.RT_TMP || tmpdir(), 'rt-chromium-'));
  const port = 9300 + Math.floor(Math.random() * 600);
  const flags = [
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${dir}`,
    `--remote-debugging-port=${port}`,
    // PLAIN=1 leaves the graphics settings as a player's browser has them. BROWSER=/path/to/it picks another Chromium-based browser.
    ...(process.env.PLAIN ? [] : ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist']),
    // XWayland gives a hidden window a 1 s flip timer, which shows up as one long frame every second. Native Wayland does not, but cannot take pictures of one.
    `--ozone-platform=${process.env.OZONE ?? (timing ? 'wayland' : 'x11')}`,
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-features=CalculateNativeWinOcclusion',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    '--password-store=basic',
    '--disable-extensions',
    '--force-device-scale-factor=1',
    `--window-size=${width},${height}`,
    '--hide-crash-restore-bubble',
    ...args,
    'about:blank',
  ];
  let child;
  if (process.env.HYPRLAND_INSTANCE_SIGNATURE) {
    // Test windows always open on workspace 5, silently, never on the workspace in use.
    const cmd = `${process.env.BROWSER ?? '/usr/lib/chromium/chromium'} ${flags.join(' ')}`;
    execFileSync('hyprctl', [
      'dispatch',
      `hl.dsp.exec_cmd(${JSON.stringify(cmd)}, { workspace = "5 silent", float = true, no_initial_focus = true, no_focus = true })`,
    ]);
  } else child = spawn(process.env.BROWSER ?? '/usr/bin/chromium', flags, { stdio: 'ignore' });
  let browser;
  for (let i = 0; i < 80 && !browser; i++) {
    try {
      browser = await puppeteer.connect({
        browserURL: `http://127.0.0.1:${port}`,
        defaultViewport: { width, height },
        protocolTimeout: 40 * 60e3, // the campaign is one call that runs for many minutes
      });
    } catch {
      await new Promise(r => setTimeout(r, 150));
    }
  }
  if (!browser) throw new Error('chromium did not start');
  // The game takes the mouse while you ride. A test must never take the real one from whoever is at the computer, so the page gets a pretend one.
  const pretend = page =>
    page
      ?.evaluateOnNewDocument(() => {
        let el = null;
        const tell = () => document.dispatchEvent(new Event('pointerlockchange'));
        Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => el });
        Element.prototype.requestPointerLock = function () {
          el = this;
          setTimeout(tell);
          return Promise.resolve();
        };
        Document.prototype.exitPointerLock = () => {
          if (el) setTimeout(tell);
          el = null;
        };
      })
      .catch(() => {});
  await pretend((await browser.pages())[0]);
  browser.on('targetcreated', async t => t.type() === 'page' && pretend(await t.page()));
  const close = async () => {
    // Ended, not asked to quit: Helium crashes on the way out and leaves a core dump. The profile is thrown away in any case.
    try {
      await browser.disconnect();
      execFileSync('pkill', ['-9', '-f', '--', `--user-data-dir=${dir}`]);
    } catch {}
    child?.kill('SIGKILL');
    setTimeout(() => {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {}
    }, 300);
  };
  // A test that is interrupted must not leave its browser behind, using the GPU.
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.once(s, () => {
      close().finally(() => setTimeout(() => process.exit(130), 400));
    });
  return { browser, close };
}
