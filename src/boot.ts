import { Gpu } from './gfx/gpu.ts';
import { Renderer } from './gfx/renderer.ts';
import { World } from './sim/world.ts';
import { WorldMap } from './sim/worldmap.ts';
import { unpacked } from './core/load.ts';
import { Riders } from './gfx/riders.ts';
import { Packs, loadMaterials } from './gfx/assets.ts';
import { Scenery } from './game/scenery.ts';
import { Game } from './game/game.ts';
import { Ui } from './ui/ui.ts';
import { Audio } from './audio/audio.ts';
import type { BenchHook } from './bench.ts';
export async function boot(canvas: HTMLCanvasElement, Q: URLSearchParams, step: (f: number) => void, bench: BenchHook | null) {
  const w: Record<string, number> = {},
    W8: Record<string, number> = { gpu: 1, data: 2, shaders: 4, mats: 6, riders: 3, packs: 4 },
    tot = Object.values(W8).reduce((a, b) => a + b, 0);
  const mark = (k: string, f: number) => {
    w[k] = f;
    let s = 0;
    for (const q in W8) s += W8[q] * (w[q] ?? 0);
    step(s / tot);
  };
  const data = Promise.all([unpacked('data/height.bin'), unpacked('data/aux.bin'), fetch('data/world.json').then(r => r.json())]).then(
    r => {
      mark('data', 1);
      return r;
    },
  );
  const g = await Gpu.create(canvas);
  mark('gpu', 1);
  g.onfail = say => {
    g.onfail = null;
    document.getElementById('load')?.remove();
    const b = document.createElement('div');
    b.id = 'load';
    b.className = 'err';
    b.innerHTML = `<div class="in"><p>${say}</p></div>`;
    document.body.append(b);
  };
  const [h, a, wj] = await data;
  const world = new World(new WorldMap(h, a, wj.phaseMax), 20261);
  const R = new Renderer(g);
  let n = 0;
  const init = R.init(world, () => mark('shaders', Math.min(1, ++n / 40))).then(() => mark('shaders', 1));
  const mats = loadMaterials(g, f => mark('mats', f));
  const packs = new Packs(g, R.store);
  await init;
  const scenery = new Scenery(packs, R.store, world, R),
    riders = new Riders(g, R);
  const m = mats.then(m => {
    R.setMaterials(m.albedo, m.normal);
    return m.done;
  });
  let pumping = true;
  const pump = () => {
    if (pumping) {
      packs.pump();
      setTimeout(pump, 4);
    }
  };
  pump();
  await Promise.all([
    m,
    riders.init().then(() => mark('riders', 1)),
    scenery.load(scenery.first, f => mark('packs', f)),
    document.fonts.ready,
  ]);
  pumping = false;
  scenery.settle();
  const G = new Game(g, R, world, riders, scenery);
  G.bench = !!bench;
  G.audio = new Audio();
  G.ui = new Ui(G);
  G.begin();
  if (Q.has('debug') || bench) (window as unknown as { game: Game }).game = G;
  void scenery.load(scenery.rest).then(() => {
    scenery.done = 1;
    bench?.loaded();
  });
  bench?.start(G);
}
