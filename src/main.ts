// Start-up: check for WebGPU, load what the first minute needs, show the title, then stream the rest while you ride.
import { LOGO } from './ui/logo.ts';
import './ui/ui.css';
const Q = new URLSearchParams(location.search);
if (Q.has('dev')) {
  document.getElementById('load')!.remove();
  await import('./dev.ts');
} else {
  const box = document.getElementById('load')!,
    bar = box.querySelector<HTMLElement>('i')!,
    msg = box.querySelector('p')!;
  box.querySelector('.logo')!.innerHTML = LOGO;
  const fail = (t: string) => {
    box.classList.add('err');
    msg.textContent = t;
  };
  const bench = Q.has('bench') ? (await import('./bench.ts')).install() : null;
  try {
    if (!navigator.gpu)
      throw Object.assign(new Error('no webgpu'), {
        say: 'Riptide needs WebGPU, and this browser does not offer it. Use a current Chrome, Edge or Opera, Safari 26, or Firefox 141 on Windows. On Linux, use a Chrome-based browser: Firefox and Zen do not offer it there by default.',
      });
    const [{ boot }] = await Promise.all([import('./boot.ts')]);
    await boot(
      document.getElementById('view') as HTMLCanvasElement,
      Q,
      f => {
        bar.style.width = `${Math.max(2, f * 100)}%`;
      },
      bench,
    );
    box.style.opacity = '0';
    setTimeout(() => box.remove(), 920);
  } catch (e) {
    console.error(e);
    const s = (e as { say?: string }).say;
    fail(s ?? 'Riptide could not start its renderer. Update your graphics driver, close other heavy tabs, and reload the page.');
    bench?.fail(e as Error);
  }
}
