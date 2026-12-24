import { Ocean, CASCADES, settledHs } from '../../src/sim/ocean.ts';
const o = new Ocean(7, 18, 0.6);
// brute-force check of the FFT against a direct sum of modes
const c = (o as any).casc;
o.setTime(12.3, 18, 0.6);
for (let q = 0; q < 2; q++) {
  const k = c[q].keys.find((k: any) => k.index >= 0),
    N = c[q].c.N,
    L = c[q].c.L;
  let worst = 0,
    mx = 0;
  c[q].compute(k, k.index, o.state);
  for (const [ix, iz] of [
    [3, 5],
    [100, 17],
    [63, 90 % N],
  ]) {
    let h = 0,
      dx = 0,
      dz = 0;
    const x = (ix * L) / N,
      z = (iz * L) / N;
    c[q].modes.forEach((m: any, i: number) => {
      const e = m.kx * x + m.kz * z,
        a = 2 * c[q].a[i],
        b = 2 * c[q].b[i];
      const co = a * Math.cos(e) - b * Math.sin(e),
        si = a * Math.sin(e) + b * Math.cos(e);
      h += co;
      dx -= m.ux * si * 0.9;
      dz -= m.uz * si * 0.9;
    });
    const i = iz * N + ix;
    worst = Math.max(worst, Math.abs(h - k.h[i]), Math.abs(dx - k.dx[i]), Math.abs(dz - k.dz[i]));
    mx = Math.max(mx, Math.abs(h));
  }
  console.log('cascade', q, 'modes', c[q].modes.length, 'fft-vs-direct max err', worst.toExponential(2), 'scale', mx.toFixed(2));
}
for (const U of [0, 2, 8, 18]) {
  o.settle(U, 1);
  const hs: string[] = [];
  for (const t of [3, 50.37]) {
    o.setTime(t, U, 1);
    let s = 0,
      n = 0;
    for (let i = 0; i < 128; i++)
      for (let j = 0; j < 128; j++) {
        o.raw(i * 4.01, j * 4.01);
        s += o.oh ** 2;
        n++;
      }
    hs.push((4 * Math.sqrt(s / n)).toFixed(3));
  }
  console.log('U', U, 'Hs', hs.join(' '), 'want', settledHs(U).toFixed(3));
}
let t0 = performance.now();
for (let i = 0; i < 40; i++) c[0].compute(c[0].keys[0], i, o.state);
console.log('A key ms', ((performance.now() - t0) / 40).toFixed(2));
t0 = performance.now();
for (let i = 0; i < 100; i++) c[1].compute(c[1].keys[0], i, o.state);
console.log('B key ms', ((performance.now() - t0) / 100).toFixed(2));
o.setTime(5, 18, 1);
t0 = performance.now();
let q = 0;
for (let i = 0; i < 1e6; i++) {
  o.raw(i * 0.37, i * 0.11);
  q += o.oh;
}
console.log('raw ns', (performance.now() - t0).toFixed(0), q.toFixed(1));

{
  const p = new Ocean(7, 5, 0),
    r = new Ocean(7, 5, 0);
  let mx = 0,
    worst = 0,
    tot = 0;
  for (let i = 0; i < 2400; i++) {
    const a = performance.now();
    p.setTime(i / 120, 12, 1);
    const e = performance.now() - a;
    tot += e;
    if (i > 200) mx = Math.max(mx, e);
  }
  // determinism: a second run stepping identically must agree bit for bit
  for (let i = 0; i < 2400; i++) r.setTime(i / 120, 12, 1);
  for (let i = 0; i < 500; i++) {
    p.raw(i * 3.1, i * 1.7);
    r.raw(i * 3.1, i * 1.7);
    worst = Math.max(worst, Math.abs(p.oh - r.oh));
  }
  console.log('per tick avg ms', (tot / 2400).toFixed(3), 'max', mx.toFixed(2), 'repeat diff', worst);
}
