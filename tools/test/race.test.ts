import { loadMap } from './env.ts';
import { World } from '../../src/sim/world.ts';
import { noInput } from '../../src/sim/craft.ts';
import type { RegionId } from '../../src/sim/worlddef.ts';
import { REGION_IDS } from '../../src/sim/worlddef.ts';
import { TUNE } from '../../src/sim/craft.ts';
for (const a of (process.env.TN ?? '').split(' ').filter(Boolean)) {
  const [k, v] = a.split('=');
  (TUNE as any)[k] = +v;
} // tuning sweeps
const id = process.argv[2] as RegionId,
  dbg = process.argv[3] === 'v',
  W = new World(loadMap(), 5);
W.progress.unlocked = [...REGION_IDS];
if (process.env.LAPS) W.paths[id].course.laps = +process.env.LAPS;
W.startRun('race', id);
W.startAuto(id, W.run!.idx);
const P = W.paths[id];
const t0 = performance.now();
let wipes = [0, 0, 0, 0],
  maxA = 0,
  tr = 0;
const last = ['', '', '', ''];
const seen = new Set<number>();
let fell: string[] = [],
  lastTrack = -1,
  maxI = 0;
const inp = noInput(),
  why: Record<string, number> = {};
let k = 0;
for (
  ;
  k < 120 * 115 &&
  !(W.run?.state === 'done' && (id === 'sky' || W.run.kind !== 'race' || W.ais.every(a => a.finished >= 0) || k > 120 * (W.run.t + 25)));
  k++
) {
  W.step(inp);
  W.crafts.forEach((c, i) => {
    for (const e of c.events) {
      if (e.type === 'land' || e.type === 'hit')
        last[i] =
          `${e.type} vn${e.v.toFixed(0)} ${(e as any).grade ?? ''} tilt${(((e as any).angle ?? 0) * 57.3).toFixed(0)} air${((e as any).air ?? 0).toFixed(1)}`;
      if (e.type === 'wipeout') {
        wipes[i]++;
        fell.push(
          `${i}@t${W.run!.t.toFixed(0)} trk${c.trackId}:${c.trackI} v${c.speed.toFixed(0)} dep${c.depth.toFixed(1)} flip${c.flipped.toFixed(1)} ${last[i]}`,
        );
      }
    }
  });
  const c = W.player;
  if (c.onTrack) {
    seen.add(c.trackI >> 3);
    lastTrack = c.trackId;
    maxI = Math.max(maxI, c.trackI);
  }
  maxA = Math.max(maxA, c.airTime);
  if (dbg && k % 60 === 0)
    console.log(
      (k / 120).toFixed(1),
      c.pos.map(x => x.toFixed(0)).join(','),
      'v',
      c.speed.toFixed(0),
      'trk',
      c.trackId,
      c.trackI,
      c.onTrack ? 'on' : c.airborne ? 'air' : 'wet',
      'idx',
      W.run!.idx,
      'gate',
      W.run!.gate,
      'lap',
      W.run!.lap,
    );
}
void tr;
void why;
const n = W.tracks.tracks.find(t => t.def.region === id)!.n;
console.log(
  id.padEnd(9),
  'path',
  P.length.toFixed(0),
  'gates',
  P.gates.length,
  W.run?.state === 'done' ? 'DONE' : 'NOT DONE',
  'time',
  W.run?.t.toFixed(1),
  'place',
  W.run?.place,
  'laps',
  W.run?.times.map(x => x.toFixed(1)).join('/'),
  'ai',
  W.ais.map(a => `${a.finished.toFixed(1)}(lap${a.lap} rst${a.resets})`).join(' '),
  'wipes',
  wipes.join('/'),
  'player resets',
  (W as any).autoAi.resets,
  'deck covered',
  (((seen.size * 8) / n) * 100).toFixed(0) + '%',
  'maxI',
  maxI,
  '/',
  n,
  'air',
  maxA.toFixed(1),
  'ms/tick',
  ((performance.now() - t0) / k).toFixed(2),
  '\n  ' + fell.join('\n  '),
);
