// Every simulation test, several at a time: npm test. Needs only Node, takes about six minutes on a six-core machine. Output of a failing test is printed in full.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
const R = ['cove', 'mangrove', 'neon', 'cinder', 'storm', 'frost', 'sky'],
  jobs = [
    ['campaign.test.ts', '7'],
    ['travel.test.ts', '7'],
    ['travel.test.ts', '8'],
    ...[1, 2, 3, 4, 5].map(s => ['newplayer.sim.ts', `${s}`]),
    ...R.flatMap(r =>
      r === 'cinder' || r === 'sky'
        ? [0, 1, 2].map(k => ['rideall.test.ts', r, `${k}`, r === 'sky' ? '1,6' : '1,6,11'])
        : [['rideall.test.ts', r]],
    ),
    ...['slalom', 'trap', 'flip', 'trio', 'surf'].flatMap(s => [0, 1, 2].map(k => ['skills.test.ts', s, `${k}`])),
    ...R.map(r => ['dive.test.ts', r]),
    ...[1, 2, 3].map(s => ['tour.test.ts', `${s}`]),
    ...R.filter(r => r !== 'sky').map(r => ['laps.test.ts', r]),
    ...['0 6 4', '6 6 1', '12 6 8', '18 6 12'].map(a => ['upright.test.ts', ...a.split(' ')]),
    ...['1 14 7', '15 14 10'].map(a => ['cruise.test.ts', ...a.split(' ')]),
    ['determinism.test.ts'],
    ['place.test.ts'],
    ['../bake/frames.ts', '--check'],
    ['land.test.ts'],
  ];
const n = Math.max(2, availableParallelism() - 3),
  t0 = Date.now();
let next = 0,
  bad = 0;
const run = args =>
  new Promise(done => {
    const t = Date.now(),
      c = spawn('node', ['--no-warnings', `tools/test/${args[0]}`, ...args.slice(1)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let o = '';
    c.stdout.on('data', d => {
      o += d;
    });
    c.stderr.on('data', d => {
      o += d;
    });
    c.on('close', code => {
      const ok = code === 0 && !/^.*\bFAIL\b/m.test(o);
      if (!ok) bad++;
      console.log(
        `${ok ? 'ok  ' : 'FAIL'} ${args.join(' ').replace('.test.ts', '').padEnd(24)} ${((Date.now() - t) / 1000).toFixed(0).padStart(4)} s  ${ok ? o.trim().split('\n').at(-1).slice(0, 110) : '\n' + o}`,
      );
      done();
    });
  });
await Promise.all(
  Array.from({ length: n }, async () => {
    while (next < jobs.length) await run(jobs[next++]);
  }),
);
console.log(`${jobs.length - bad} of ${jobs.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(bad ? 1 : 0);
