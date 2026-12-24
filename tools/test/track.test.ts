import { buildTrack, TrackSet, type Hit } from '../../src/sim/track.ts';
import { TRACKS } from '../../src/sim/worlddef.ts';
const defs = TRACKS;
import { writeFileSync } from 'node:fs';
let svg = '';
const f = (a: ArrayLike<number>) =>
  Array.from(a)
    .map(x => x.toFixed(1))
    .join(',');
for (const d of defs) {
  const t = buildTrack(d),
    e = (t.n - 1) * 3;
  let clash = 1e9,
    ci = '';
  for (let i = 0; i < t.n; i += 4)
    for (let j = i + 60; j < t.n; j += 4) {
      const dd = Math.hypot(t.p[i * 3] - t.p[j * 3], t.p[i * 3 + 1] - t.p[j * 3 + 1], t.p[i * 3 + 2] - t.p[j * 3 + 2]);
      if (dd < clash) {
        clash = dd;
        ci = i + '/' + j;
      }
    }
  console.log(
    d.id.padEnd(11),
    'len',
    t.length.toFixed(0),
    'min',
    f(t.min),
    'max',
    f(t.max),
    'end',
    f([t.p[e], t.p[e + 1], t.p[e + 2]]),
    'dir',
    f([t.t[e], t.t[e + 1], t.t[e + 2]]),
    'closest pass',
    clash.toFixed(1),
    ci,
    JSON.stringify(t.marks),
  );
}

for (const d of defs.slice(0, 7)) {
  const t = buildTrack(d);
  const seg: string[] = [];
  let i = 0;
  while (i < t.n) {
    let j = i,
      m = 60,
      lo = 0;
    while (j < t.n && t.vmax[j] < 34) {
      m = Math.min(m, t.vmax[j]);
      lo = Math.max(lo, t.vmin[j]);
      j++;
    }
    if (j > i + 3) seg.push(`${i}-${j}: ${lo}..${m}`);
    i = Math.max(j, i + 1);
  }
  console.log(d.id, 'windows under 34 m/s:', seg.join('  '), '| boosters', t.boosters.map(b => b.i + '@' + b.v).join(' '));
}
const cols = ['#e33', '#2a2', '#26e', '#b60', '#555', '#0aa', '#a0a'];
defs.forEach((d, q) => {
  const t = buildTrack(d);
  let a = '',
    b = '';
  const ox = (q % 4) * 480,
    oy = Math.floor(q / 4) * 480,
    cx = (t.min[0] + t.max[0]) / 2,
    cz = (t.min[2] + t.max[2]) / 2,
    sc = 440 / Math.max(t.max[0] - t.min[0], t.max[2] - t.min[2], 60);
  for (let i = 0; i < t.n; i += 3) {
    a += `${(ox + 240 + (t.p[i * 3] - cx) * sc).toFixed(1)},${(oy + 200 + (t.p[i * 3 + 2] - cz) * sc).toFixed(1)} `;
    b += `${(ox + 20 + (440 * i) / t.n).toFixed(1)},${(oy + 470 - t.p[i * 3 + 1] * 0.8).toFixed(1)} `;
  }
  svg += `<polyline points="${a}" fill="none" stroke="${cols[q]}" stroke-width="3"/><polyline points="${b}" fill="none" stroke="${cols[q]}" stroke-width="1"/><text x="${ox + 10}" y="${oy + 16}">${d.id} ${t.length.toFixed(0)} m</text>`;
  if (t.lap >= 0) {
    console.log('lap length', ((t.n - 1 - t.lap) * 0.5).toFixed(0), 'start', f(t.p.slice(t.lap * 3, t.lap * 3 + 3)));
  }
});
writeFileSync(
  process.argv[2] ?? '/dev/null',
  `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="960"><rect width="1920" height="960" fill="#fff"/>${svg}</svg>`,
);
