import { Gpu } from './gfx/gpu.ts';
import { Renderer, type Emitter } from './gfx/renderer.ts';
import { World } from './sim/world.ts';
import { WorldMap } from './sim/worldmap.ts';
import { unpacked } from './core/load.ts';
import { noInput } from './sim/craft.ts';
import { qmul, qyaw, type Q4, type V3 } from './core/math.ts';
import { Riders, type Look } from './gfx/riders.ts';
import { Skeleton, FITS } from './game/skeleton.ts';
const canvas = document.getElementById('view') as HTMLCanvasElement;
const Q = new URLSearchParams(location.search);
const t0 = performance.now();
const log = (...a: unknown[]) => console.log(((performance.now() - t0) / 1000).toFixed(2) + 's', ...a);
const g = await Gpu.create(canvas);
log('gpu', g.adapterName);
const [h, a, wj] = await Promise.all([unpacked('data/height.bin'), unpacked('data/aux.bin'), fetch('data/world.json').then(r => r.json())]);
const world = new World(new WorldMap(h, a, wj.phaseMax), 7);
log('world');
const R = new Renderer(g);
await R.init(world, () => {});
log('renderer');
const { Packs, loadMaterials } = await import('./gfx/assets.ts');
const packs = new Packs(g, R.store);
void loadMaterials(g, () => {}).then(m => {
  R.setMaterials(m.albedo, m.normal);
  void m.done.then(() => log('materials'));
});
const riders = new Riders(g, R);
if (Q.has('riders')) await riders.init();
interface Fig {
  sk: Skeleton;
  look: Look;
  p: V3;
  yaw: number;
  kind: 'stand' | 'ride';
  ride: Record<string, unknown>;
}
const figs: Fig[] = [];
for (const n of (Q.get('packs') ?? 'track-flume').split(','))
  void packs.load(n).then(() => {
    log(n);
    for (const m of R.store.meshes) if (m.count === 0 && m.name.includes(':')) R.store.addStatic(m, [0, 0, 0], [0, 0, 0, 1]);
  });
const dev = {
  packs,
  world,
  R,
  g,
  cam: (Q.get('cam')?.split(',').map(Number) ?? [-40, 3, 1620, 0, 0]) as number[],
  step: 0,
  emitters: [] as Emitter[],
  splats: [] as number[],
  frames: 0,
  run: true,
  fov: 1.05,
  figs,
  wet: 0,
};
(window as unknown as { dev: typeof dev }).dev = dev;
let last = performance.now();
const show = (name: string, x: number, y: number, z: number, yaw = 0, s = 1, tint = 0xffffffff) =>
  R.store.addStatic(R.store.byName.get(name)!, [x, y, z], qyaw(yaw), s, tint);
const fig = (
  rider: 'girl' | 'boy',
  outfit: number,
  kind: 'stand' | 'ride',
  x: number,
  y: number,
  z: number,
  yaw: number,
  helmet: boolean,
  ride = {},
) => {
  const M = riders.models[rider];
  figs.push({ sk: new Skeleton(M.skel, M.meta), look: { rider, outfit, pal: [], helmet, num: 27 }, p: [x, y, z], yaw, kind, ride });
};
Object.assign(dev, { show, fig });
const frame = () => {
  requestAnimationFrame(frame);
  packs.pump();
  if (!dev.run) return;
  const now = performance.now(),
    dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (let i = 0; i < Math.round(dt * 120); i++) world.step(noInput());
  R.resize(canvas.clientWidth, canvas.clientHeight);
  const [x, y, z, yaw, pitch] = dev.cam;
  const q = qmul(qyaw(yaw), [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)] as Q4);
  if (riders.ready) {
    riders.begin();
    for (const f of figs) {
      const fq = qyaw(f.yaw),
        look: V3 = [x - f.p[0], y - f.p[1] - 1.5, z - f.p[2]],
        wind = world.env.wind;
      if (f.kind === 'stand') f.sk.stand(dt, fq, look, wind, f.look.rider === 'boy');
      else
        f.sk.ride(dt, {
          com: [0, 0.82, 0.18],
          steer: 0,
          crouch: 0,
          speed: 5,
          airborne: false,
          airTime: 0,
          grab: 0,
          accUp: 0,
          q: fq,
          w: [0, 0, 0],
          boost: false,
          vel: [0, 0, 0],
          wind,
          cheer: 0,
          load: 0,
          fit: FITS.marlin,
          brake: 0,
          ...f.ride,
        });
      riders.draw(f.sk, f.look, f.p, [x, y, z], dev.wet, 0);
    }
    riders.end();
  }
  R.render({
    cam: [x, y, z] as V3,
    q,
    fov: dev.fov,
    world,
    dt,
    lens: 0,
    blur: 0,
    vignette: 0.25,
    sat: 1,
    emitters: dev.emitters,
    splats: dev.splats,
    cut: dev.frames === 0,
    simTime: world.t,
  });
  dev.frames++;
};
frame();
