// The game proper: one loop, a stack of screens, and the glue between simulation, picture, sound and interface.
import { clamp, damp, qaxis, qmul, qrot, qslerp, qyaw, sat, yawOf, type Q4, type V3, wrapPi } from '../core/math.ts';
import type { Gpu } from '../gfx/gpu.ts';
import { skyLight } from '../gfx/sky.ts';
import type { Renderer } from '../gfx/renderer.ts';
import { Riders, OUTFITS, type Look } from '../gfx/riders.ts';
import { DT, World, type GameEvent } from '../sim/world.ts';
import { noInput, type Input } from '../sim/craft.ts';
import { SKIS } from '../sim/hull.ts';
import { KICKERS, REGIONS, REGION_IDS, SLALOM, TRAP, region, type RegionId } from '../sim/worlddef.ts';
import type { Kind } from '../sim/weather.ts';
import { goldRegions, medalKey, newProgress, type EventKind } from '../sim/progress.ts';
import { Actors, RIVALS } from './actors.ts';
import { Cameras, lookAt, middle, type Subject } from './camera.ts';
import { Controls } from './input.ts';
import { Effects } from './effects.ts';
import { Replay } from './replay.ts';
import {
  loadGhost,
  loadProgress,
  loadSettings,
  saveGhost,
  saveProgress,
  saveSettings,
  wipeProgress,
  type Ghost,
  type Settings,
} from './save.ts';
import { Scenery, STAGE } from './scenery.ts';
import type { Ui } from '../ui/ui.ts';
import type { Audio } from '../audio/audio.ts';
export type Mode = 'title' | 'select' | 'ride' | 'pause' | 'board' | 'map' | 'photo' | 'replay' | 'settings' | 'result';
/** The title film: where, at what hour, in what weather, and from where it is shot (right, up, ahead of the rider). */
interface Take {
  r: RegionId;
  /** Metres past the start line of that region's course. */
  at: number;
  hour: number;
  sky: Kind;
  o: V3;
  drift: V3;
  fov: number;
  s: number;
}
export const TAKES: Take[] = [
  { r: 'cove', at: 0, hour: 17.5, sky: 'clear', o: [4.2, 1.1, 5.4], drift: [-0.05, 0.02, -0.3], fov: 0.72, s: 10 },
  { r: 'mangrove', at: 300, hour: 10.5, sky: 'clear', o: [4.6, 1.1, 5.2], drift: [0, 0.02, -0.35], fov: 0.72, s: 8 },
  { r: 'storm', at: 40, hour: 13, sky: 'storm', o: [-5, 1.5, 6.4], drift: [0.1, 0, -0.4], fov: 0.68, s: 8 },
  { r: 'neon', at: 0, hour: 19.7, sky: 'clear', o: [-4.6, 1.0, 5.2], drift: [0, 0.02, -0.4], fov: 0.78, s: 8 },
  { r: 'frost', at: 50, hour: 8.2, sky: 'clear', o: [4.8, 1.2, 5.4], drift: [0, 0.03, -0.35], fov: 0.72, s: 8 },
  { r: 'cinder', at: 60, hour: 18, sky: 'clear', o: [4.4, 1, 5], drift: [0, 0.03, -0.5], fov: 0.74, s: 8 },
];
const PAUSED: Mode[] = ['pause', 'board', 'map', 'photo', 'settings'];
/** Seconds without any painted text before the next text sets the browser tidying up, and the number of frames after which that is worth a pause:
 *  at a cut, at the top of a big jump, at the top of a jump in a race too, and anywhere. See `shown`. */
const HUSH = 2.05,
  DUE = { cut: 7000, jump: 14000, race: 26000, any: 40000 };
/** The world waits and the same picture is drawn over and over, until the browser has tidied up and frames come evenly again. */
interface Held {
  from: number;
  last: number;
  /** Text has been painted. */ knocked: boolean;
  /** The long frame has come. */ hit: boolean;
  even: number;
  least: number;
  done: () => void;
}
export interface Objective {
  title: string;
  detail: string;
  pos: V3 | null;
  k: string;
}
export class Game {
  /** Debug camera for screenshots: x, y, z, yaw, pitch, fov. */
  peek: number[] | null = null;
  g: Gpu;
  R: Renderer;
  W: World;
  riders: Riders;
  scenery: Scenery;
  act!: Actors;
  cam = new Cameras();
  ctl: Controls;
  fx = new Effects();
  replay = new Replay();
  set: Settings;
  ui!: Ui;
  audio!: Audio;
  mode: Mode = 'title';
  back: Mode = 'ride';
  private acc = 0;
  private last = 0;
  frames = 0;
  private camPrev: V3 = [0, 0, 0];
  private camV: V3 = [0, 0, 0];
  dirty = false;
  private saveT = 0;
  bench = false;
  hold = false;
  hours: number | null = null;
  selStep = 0;
  private selSk = 0;
  private pendingOpen: RegionId[] = [];
  film: RegionId | null = null;
  ghost: Ghost | null = null;
  private rec: number[] = [];
  ftimes = new Float64Array(8192);
  fn = 0;
  cpu = 0;
  gpuAvg = 0;
  private slowN = 0;
  private fastN = 0;
  slow = 1;
  repCam = 0;
  repPlay = true;
  private tipT = 0;
  private idleT = 0;
  onFrame: (() => void) | null = null;
  steps = 0;
  private lastEvents: GameEvent[] = [];
  objective: Objective = { title: '', detail: '', pos: null, k: '' };
  photoHour = 12;
  photoFocus = 0;
  /** The lens and the frame, eased from screen to screen: focus distance and blur, letterbox, black. */
  private lens = { d: 6, s: 0, bars: 0, dark: 1 };
  noDyn = false;
  private capture: ((b: Blob | null) => void) | null = null;
  testFeed: Input | null = null;
  constructor(g: Gpu, R: Renderer, W: World, riders: Riders, scenery: Scenery) {
    this.g = g;
    this.R = R;
    this.W = W;
    this.riders = riders;
    this.scenery = scenery;
    this.set = loadSettings();
    this.ctl = new Controls(this.set.keys, this.set.pads);
    W.progress = loadProgress();
  }
  begin() {
    this.act = new Actors(this.W, this.R.store, this.riders);
    this.applyLook();
    this.applySettings();
    this.last = performance.now();
    addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.save();
        if (this.mode === 'ride' && !this.bench) this.go('pause');
      }
      this.last = performance.now();
    });
    addEventListener('pagehide', () => this.save());
    for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'resize', 'focus'])
      addEventListener(e, () => (this.touched = performance.now()), { passive: true });
    this.leaky = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) && /nvidia/i.test(this.g.adapterName);
    if (this.bench) {
      this.W.weather.hourOverride = null;
      this.mode = 'ride';
      this.cam.snap(this.subject(1));
    } else this.title();
    this.ui.show(this.mode);
    requestAnimationFrame(this.frame);
  }
  // --- progress and settings
  get p() {
    return this.W.progress;
  }
  save() {
    saveProgress(this.replay.playing ? this.p : this.W.progress);
    this.dirty = false;
  }
  applySettings() {
    const s = this.set;
    this.R.quality.shadows = s.quality !== 'low';
    this.R.quality.reflections = s.quality !== 'low';
    this.R.quality.particles = s.quality === 'high' ? 1 : s.quality === 'medium' ? 0.6 : 0.3;
    this.R.scaleIdx = s.quality === 'low' ? 2 : 0;
    this.audio?.volumes(s.master, s.music, s.sfx);
    saveSettings(s);
  }
  look(): Look {
    const p = this.p;
    return { rider: p.rider, outfit: p.outfit % OUTFITS.length, pal: [], helmet: true, num: 27 };
  }
  applyLook() {
    this.act.setPlayer(this.look());
    this.W.player.spec = SKIS[this.p.ski] ?? SKIS[0];
  }
  reset() {
    wipeProgress();
    this.W.progress = newProgress();
    this.W.opening = {};
    this.save();
  }

  // --- screens
  title() {
    this.mode = 'title';
    this.W.quitRun();
    this.roll(0);
    this.audio?.music('title');
    this.ui?.show('title');
  }
  takes = TAKES;
  take = 0;
  takeT = 0;
  /** Cuts the title film to a take. Regions that have not arrived yet are left out. */
  roll(n: number) {
    const W = this.W;
    let i = n % TAKES.length;
    if (this.scenery.done < 1) i = 0;
    const T = TAKES[i],
      P = W.paths[T.r],
      st = W.startIndex(P);
    let a = st,
      d = 0;
    while (d < T.at) {
      const b = (a + 1) % P.n;
      d += Math.hypot(P.p[b * 3] - P.p[a * 3], P.p[b * 3 + 2] - P.p[a * 3 + 2]);
      a = b;
    }
    const b = (a + 2) % P.n;
    this.take = i;
    this.takeT = 0;
    W.weather.hourOverride = T.hour;
    W.weather.force = T.sky;
    W.region = T.r;
    W.weather.step(W.t, 60, W.seed, T.r);
    W.teleport(P.p[a * 3], 0.3, P.p[a * 3 + 2], Math.atan2(P.p[b * 3] - P.p[a * 3], P.p[a * 3 + 2] - P.p[b * 3 + 2]), 20);
    W.startAuto(T.r, a);
    W.demo = true;
    this.act.sync();
    this.cam.t = 0;
    this.cam.cut = true;
    this.lens.dark = 1;
    this.R.resetHistory();
    this.knock(); // a longer black between two takes
  }
  /** Leaves the film: the sky and the clock are the player's again. */
  private strike() {
    const W = this.W;
    W.stopAuto();
    W.weather.force = null;
    W.region = 'cove';
    W.weather.step(W.t, 60, W.seed, 'cove');
  }
  toSelect() {
    this.mode = 'select';
    this.strike();
    this.W.weather.hourOverride = 8.2;
    this.selStep = this.p.chosen ? this.selStep : 0;
    this.W.spawn('cove');
    this.cam.cut = true;
    this.lens.dark = 1;
    this.selT = 0;
    this.ui.show('select');
    this.audio?.music('title');
  }
  startRide() {
    const W = this.W;
    this.p.chosen = true;
    this.applyLook();
    this.strike();
    W.weather.hourOverride = this.hours;
    W.weather.startHour = ((9.6 + this.p.time / 60) % 24) - W.t / 60;
    W.spawn('cove');
    this.act.sync();
    this.cam.snap(this.subject(1));
    this.lens.dark = 1;
    this.mode = 'ride';
    this.ui.show('ride');
    this.replay.clear();
    this.audio?.music('ride');
    this.save();
  }
  go(m: Mode) {
    if (m === this.mode) return;
    if (this.mode === 'photo' && m !== 'photo') this.leavePhoto();
    if (m === 'photo') this.enterPhoto();
    if (m === 'replay' && !this.enterReplay()) {
      this.ui.toast('Ride a little first', 'Nothing to replay yet');
      return;
    }
    this.hush = false;
    if (this.mode === 'result') {
      this.cam.cut = true;
      this.lens.dark = 0.6;
    }
    if (['ride', 'title', 'select'].includes(this.mode)) this.back = this.mode;
    this.mode = m;
    this.last = this.touched = performance.now();
    this.ui.show(m);
    this.audio?.duck(PAUSED.includes(m));
    if (m === 'ride') this.ctl.clear();
  }
  resume() {
    this.go(this.back === 'title' ? 'title' : this.back === 'select' ? 'select' : 'ride');
  }
  private photoSave = { hour: 0, hud: true };
  private enterPhoto() {
    const F = this.cam.free;
    F.p = [...this.cam.p];
    const f = qrot(this.cam.q, [0, 0, -1]);
    F.yaw = Math.atan2(f[0], -f[2]);
    F.pitch = Math.asin(clamp(f[1], -1, 1));
    F.roll = 0;
    F.fov = this.cam.fov;
    this.photoSave.hour = this.W.weather.hour;
    this.photoHour = this.W.weather.hour;
  }
  private leavePhoto() {
    this.W.weather.hour = this.photoSave.hour;
  }
  private enterReplay() {
    if (this.W.run?.state === 'count') return false;
    const ok = this.replay.start(this.W);
    if (ok) {
      this.act.sync();
      this.cam.cut = true;
      this.repCam = 0;
      this.repPlay = true;
    }
    return ok;
  }
  leaveReplay() {
    this.replay.stop(this.W);
    this.act.sync();
    this.mode = 'ride';
    this.cam.snap(this.subject(1));
    this.ui.show('ride');
    this.last = performance.now();
  }
  travel(r: RegionId) {
    if (this.W.locked(r)) return;
    this.W.quitRun();
    this.W.region = r;
    this.W.spawn(r);
    this.W.parkAis();
    this.replay.clear();
    this.act.sync();
    this.cam.snap(this.subject(1));
    this.lens.dark = 1;
    this.R.resetHistory();
    this.go('ride');
    this.dirty = true;
    this.save();
    if (this.due(DUE.cut)) this.card(r);
  }
  event(kind: EventKind, r: RegionId, again = false) {
    const W = this.W,
      look = kind === 'race' && !again && !this.bench && !this.testFeed;
    if (kind === 'hunt') {
      this.go('ride');
      const n = W.pickups.filter(q => q.region === r && !this.p.found[r]?.includes(q.id)).length;
      this.ui.toast(n ? `${n} still hidden` : 'All found', 'Follow the ping: it quickens as you get close');
      this.hunt = r;
      return;
    }
    this.hunt = null;
    W.startRun(kind, r, look ? 2.9 : 0);
    this.rec = [];
    this.ghost = kind === 'trial' ? loadGhost(`${r}`) : null;
    this.replay.clear();
    this.act.sync();
    this.cam.snap(this.subject(1));
    this.lens.dark = 1;
    this.go('ride');
    if (look) this.lineup(r);
    else {
      this.ui.runStart(kind, r);
      if (this.due(again ? DUE.jump : DUE.cut)) this.card(r);
    }
  }
  private grid = false;
  /** Before a race the camera runs low along the grid, from the rider at the front back to yours. Any of the skip keys goes straight to the count. */
  private lineup(r: RegionId) {
    const W = this.W,
      P = W.player,
      y = yawOf(P.q),
      at = (right: number, up: number, ahead: number): V3 => [
        P.pos[0] + Math.cos(y) * right + Math.sin(y) * ahead,
        up,
        P.pos[2] + Math.sin(y) * right - Math.cos(y) * ahead,
      ];
    this.film = r;
    this.grid = true;
    this.cam.cine = {
      from: at(2.6, 1.15, 31),
      to: at(4.4, 1.0, 8.5),
      look: at(-1.2, 1.1, 17),
      look2: at(4.6, 0.95, 0),
      t: 0,
      dur: 2.9,
      fov: 0.62,
    };
    const L = W.paths[r].course.laps,
      N = RIVALS.map(q => q.name);
    this.ui.opening(
      r,
      undefined,
      `Race, ${['', 'one lap', 'two laps', 'three laps'][L]}. On the grid ahead of you: ${N[1]}, ${N[0]} and ${N[2]}.`,
    );
    if (this.due(DUE.cut)) this.card();
  }
  hunt: RegionId | null = null;
  retry() {
    const r = this.W.run;
    if (r) this.event(r.kind, r.region, true);
  }
  quitRun() {
    this.W.quitRun();
    this.ghost = null;
    this.act.ghost.pose = null;
    this.go('ride');
  }
  recover() {
    this.W.recover();
    this.replay.clear();
    this.act.sync();
    this.cam.snap(this.subject(1));
  }

  subject(k: number): Subject {
    const c = this.W.player,
      P = this.act.pose[0];
    if (k === 1) {
      P.p = c.hullOrigin();
      P.q = [...c.q];
    }
    return {
      p: P.p,
      q: P.q,
      v: c.vel,
      steer: c.steer,
      airborne: c.airborne,
      air: c.airTime,
      track: c.onTrack,
      up: qrot(P.q, [0, 1, 0]),
      boost: c.boosting,
      on: c.riderOn,
      rag: this.act.rag,
    };
  }

  // --- one physics tick
  tick(inp: Input) {
    const W = this.W;
    if (!this.replay.playing && !W.autopilot && this.mode === 'ride' && !this.bench) this.replay.record(W, inp);
    if (this.replay.playing) this.replay.tick(W);
    else W.step(inp);
    this.act.capture();
    this.steps++;
    const cam = this.cam.p;
    W.crafts.forEach(c => {
      if (!c.ghostly) this.fx.tick(c, W, Math.hypot(c.pos[0] - cam[0], c.pos[2] - cam[2]));
    });
    this.audio?.tick(W);
    if (!this.replay.playing) {
      for (const e of W.events) this.on(e);
      this.ui.tricks(W.tricks.out, W);
      if (W.run?.kind === 'trial' && W.run.state === 'go') this.recordGhost();
    }
    const P = W.player;
    for (const e of P.events) {
      this.felt.push(e);
      if (e.type === 'land') {
        this.cam.shake(clamp(e.v / 22, 0, 0.8));
        this.cam.thud(e.v);
      } else if (e.type === 'hit') this.cam.shake(clamp(e.v / 14, 0.1, 0.9));
      else if (e.type === 'wipeout') this.cam.shake(1);
      else if (e.type === 'slam') this.cam.shake(0.2);
    }
  }
  /** How fast time runs on screen. Only the pace changes: the simulation takes the same fixed steps, fewer of them per second. */
  pace = 1;
  private beat = { k: 1, t: 0, cool: 6 };
  private vyWas = 0;
  /** Hang time at the top of a big jump, a held breath on a clean landing, and a crash you can see. */
  private feel(dt: number) {
    const P = this.W.player,
      B = this.beat,
      on = this.set.slowmo && this.mode === 'ride' && !this.film && !this.bench && !this.testFeed && !this.W.autopilot;
    B.t -= dt;
    B.cool -= dt;
    const vy = P.vel[1];
    if (on && !this.W.run && B.cool <= 0 && P.airborne && P.riderOn && !P.onTrack && P.airTime > 0.55 && this.vyWas > 1.4 && vy <= 1.4) {
      B.k = 0.34;
      B.t = 0.85;
      B.cool = 9;
      this.cam.punch(-0.1);
      this.audio?.hang();
    }
    this.vyWas = vy;
    if (on)
      for (const e of this.felt) {
        if (e.type === 'land' && e.grade === 'clean' && (e.air ?? 0) > 1.1) {
          B.k = 0.22;
          B.t = 0.075;
          this.cam.punch(0.06);
        } else if (e.type === 'wipeout') {
          B.k = 0.36;
          B.t = this.W.run ? 0.25 : 0.7;
        }
      }
    this.felt.length = 0;
    const want = on && B.t > 0 ? B.k : 1;
    this.pace += (want - this.pace) * damp(want < this.pace ? 18 : 5.5, dt);
    if (!on) this.pace = 1;
    if (this.moment) this.pace = Math.max(0.035, 1 - this.moment.t / 0.22);
  }
  private felt: World['player']['events'] = [];
  private recordGhost() {
    const r = this.W.run!;
    if (Math.floor(r.t * 20) * 7 >= this.rec.length) {
      const c = this.W.player,
        h = c.hullOrigin();
      this.rec.push(Math.round(h[0] * 100), Math.round(h[1] * 100), Math.round(h[2] * 100), ...c.q.map(q => Math.round(q * 9999)));
    }
  }
  private ghostPose(): { p: V3; q: Q4 } | null {
    const r = this.W.run,
      G = this.ghost;
    if (!r || !G || r.kind !== 'trial' || r.state === 'done') return null;
    const f = Math.max(0, r.t * 20),
      i = Math.floor(f),
      k = f - i,
      n = G.d.length / 7;
    if (i + 1 >= n) return null;
    const D = G.d,
      a = i * 7,
      b = a + 7;
    return {
      p: [0, 1, 2].map(j => (D[a + j] + (D[b + j] - D[a + j]) * k) / 100) as V3,
      q: qslerp(
        [D[a + 3], D[a + 4], D[a + 5], D[a + 6]].map(v => v / 9999),
        [D[b + 3], D[b + 4], D[b + 5], D[b + 6]].map(v => v / 9999),
        k,
      ),
    };
  }
  private on(e: GameEvent) {
    this.dirty = true;
    this.audio?.event(e);
    const W = this.W;
    if (this.mode === 'title' || this.mode === 'select') return;
    this.ui.event(e);
    switch (e.type) {
      case 'unlock':
        this.pendingOpen.push(e.region);
        this.save();
        break;
      case 'finish': {
        if (e.kind === 'trial' && e.best && this.rec.length > 70) saveGhost(e.region, { time: e.time, ski: this.p.ski, d: this.rec });
        if (e.medal) {
          this.fx.confetti(this.act.pose[0].p);
          this.act.cheer = 1;
        }
        this.ghost = null;
        this.act.ghost.pose = null;
        this.save();
        // half a second for the news, then the screen is left alone until the photo finish
        this.ui.finish(true);
        setTimeout(() => (this.hush = this.mode === 'ride' && W.run?.state === 'done'), 500);
        setTimeout(() => {
          this.act.cheer = 0;
          this.hush = false;
          this.ui.finish(false);
          if (W.run?.state !== 'done' || this.mode !== 'ride' || this.moment || this.held) return;
          this.finale = W.player.riderOn ? this.cam.portrait(this.subject(0), W, skyLight(W.weather.hour, 0, 0).dir) : null;
          this.go('result');
          this.cam.cut = true;
          this.audio?.ui('shot');
          this.shown = 0;
        }, 2600);
        break;
      }
      case 'pickup':
      case 'testDone':
        this.save();
        break;
    }
  }
  private openNext() {
    if (
      !this.pendingOpen.length ||
      this.film ||
      this.mode !== 'ride' ||
      this.W.run ||
      this.W.player.airborne ||
      !this.W.player.riderOn ||
      this.hold
    )
      return;
    const r = this.pendingOpen.shift()!,
      g = this.W.gates[r],
      R = region(r);
    this.film = r;
    this.W.opening[r] = this.W.t;
    let look: V3, from: V3, to: V3;
    if (g) {
      const out = Math.atan2(0 - R.x, 0 - R.z),
        side: V3 = r === 'frost' ? [0, 0, 1] : [Math.sign(-R.x), 0, 0];
      void out;
      look = [g.x, 4, g.z];
      from = [g.x + side[0] * 78 + side[2] * 30, 13, g.z + side[2] * 78 + side[0] * 34];
      to = [g.x + side[0] * 52 - side[2] * 12, 7, g.z + side[2] * 52 - side[0] * 14];
    } else if (r === 'storm') {
      look = [-1500, 30, -450];
      from = [-960, 34, -300];
      to = [-1080, 16, -420];
    } else {
      look = [-250, 78, 180]; // up past the helix until the whole lap lies below
      from = [-476, 12, 372];
      to = [-438, 132, 332];
    }
    this.cam.cine = { from, to, look, t: 0, dur: 6.4, fov: 0.85 };
    this.lens.dark = 1;
    this.ui.opening(r);
    this.audio?.opening(r);
    this.replay.clear();
    if (this.due(DUE.cut)) this.card();
  }

  // --- moments in which the picture stands still
  /** Frames shown since the browser last tidied up.
   *  Chromium on Linux with an NVIDIA card keeps one driver handle for every WebGPU frame a page shows. It lets go of them only when text is painted after one to two seconds in which none was (a timer that is checked once a second), and needs about 0.12 ms for each.
   *  A HUD paints text all the time, so without a pause the frame rate sinks minute by minute, and after a quarter of an hour the graphics device is lost.
   *  The pauses are therefore put where a film would have them: in the black between two scenes, at the finish, and in a photograph at the top of a big jump. */
  shown = 0;
  private leaky = false;
  private touched = 0;
  private asleep = 0;
  private asleepIn: Mode = 'title';
  private held: Held | null = null;
  /** How often the picture was held, and for how many seconds in all. */
  pauses = { n: 0, s: 0 };
  /** No HUD text is painted while this is on. */
  private hush = false;
  /** Where the photo finish is taken from, seen from the rider. */
  private finale: V3 | null = null;
  private due(frames: number) {
    return this.leaky && this.shown > frames && !this.hold;
  }
  private knock() {
    this.ui?.knock();
    this.shown = 0;
  }
  /** Holds on the title card of a region or a race, in black, the way a film does between two scenes. */
  private card(r?: RegionId) {
    if (r) this.ui.opening(r);
    this.ui.cardNow();
    this.audio?.duck(true);
    this.held = {
      from: 0,
      last: 0,
      knocked: false,
      hit: false,
      even: 0,
      least: HUSH,
      done: () => {
        if (r) this.ui.opening(null);
        this.audio?.duck(PAUSED.includes(this.mode));
      },
    };
  }
  private holding() {
    const H = this.held!,
      now = performance.now(),
      t = (now - (H.from ||= now)) / 1000,
      ms = now - (H.last || now);
    H.last = now;
    H.even = ms < 17 ? H.even + 1 : 0;
    if (!H.knocked && t > HUSH) {
      H.knocked = true;
      this.knock();
    } else if (H.knocked && ms > 60) H.hit = true;
    if (H.knocked && H.even > 8 && t > H.least && (H.hit || !this.leaky || t > H.least + 0.5)) {
      this.held = null;
      this.pauses.n++;
      this.pauses.s += t;
      H.done();
    }
  }
  /** On a screen where nothing moves until the player does something, nothing is drawn either. True while that lasts. */
  private sleeping() {
    if (!this.asleep) return false;
    this.ctl.poll();
    const now = performance.now();
    if (this.ctl.busy()) this.touched = now;
    if (this.touched > this.asleep || this.mode !== this.asleepIn) {
      if (now - this.asleep > 1500) this.shown = 0; // by then the browser has tidied up by itself
      this.asleep = 0;
      this.last = now;
      return false;
    }
    this.audio?.frame(0.03, this);
    setTimeout(this.frame, 30, 0);
    return true;
  }
  /** Nobody has touched the game for a minute and the craft is not going anywhere: the film plays on at 30 pictures a second and leaves the graphics card to others. */
  private unattended() {
    if (this.bench || this.testFeed || this.capture || performance.now() - this.touched < 60000) return false;
    return (
      this.mode === 'title' ||
      this.mode === 'select' ||
      (this.mode === 'ride' && !this.W.run && !this.W.autopilot && Math.hypot(...this.W.player.vel) < 4)
    );
  }
  /** At the end of every frame. */
  private settle(waiting: boolean) {
    this.shown++;
    if (this.held || this.moment || this.capture || this.hold || this.testFeed || this.scenery.done < 1) return;
    if (this.ctl.busy()) this.touched = performance.now();
    const quiet = performance.now() - this.touched;
    if (waiting && quiet > 1200) {
      this.asleep = performance.now();
      this.asleepIn = this.mode;
    } else if (this.mode === 'select' && quiet > 3000 && this.due(300)) this.knock();
  }
  private shotAt = 0;
  private moment: { t: number; from: V3; to: V3; at: V3; d: number; shot: boolean } | null = null;
  /** Every few minutes the top of a big jump becomes a photograph: time all but stops, the camera swings round to where a photographer would be, and the shutter goes. */
  private freeze() {
    const W = this.W,
      P = W.player,
      top = P.airborne && P.riderOn && !P.onTrack && P.airTime > 0.55 && this.vyWas > 1.4 && P.vel[1] <= 1.4;
    if (this.mode !== 'ride' || this.film || this.moment || this.held || this.replay.playing) return;
    const treat = !W.run && this.set.slowmo && !this.bench && !this.testFeed && performance.now() - this.shotAt > 240e3;
    if (!((top && (treat || this.due(W.run ? DUE.race : DUE.jump))) || this.due(DUE.any))) return;
    this.shotAt = performance.now();
    const S = this.subject(0),
      c = middle(S),
      to = this.cam.portrait(S, W, skyLight(W.weather.hour, 0, 0).dir),
      o = this.cam.p;
    this.moment = { t: 0, from: [o[0] - c[0], o[1] - c[1], o[2] - c[2]], to, at: c, d: 6, shot: false };
    this.audio?.hang();
    this.audio?.duck(true);
    this.ui.photograph('swing');
  }
  /** Moves the camera of the photograph. In the end it is held until the browser is ready. */
  private swing(dt: number) {
    const M = this.moment!,
      C = this.cam;
    M.t += dt;
    M.at = middle(this.subject(0));
    const v = C.swing(M.from, M.to, sat(M.t / HUSH));
    C.p = [M.at[0] + v[0], M.at[1] + v[1], M.at[2] + v[2]];
    M.d = Math.hypot(...v);
    C.compose(M.at, sat(M.t / HUSH));
    if (M.t < HUSH || M.shot) return;
    M.shot = true;
    this.audio?.ui('shot');
    this.ui.photograph('shot');
    this.shown = 0;
    this.held = {
      from: performance.now(),
      last: performance.now(),
      knocked: true,
      hit: false,
      even: 0,
      least: 1.2,
      done: () => {
        this.moment = null;
        this.cam.cut = true;
        this.ui.photograph('off');
        this.audio?.duck(false);
      },
    };
  }

  // --- what to do next, for the marker, the compass and the hint line
  private findObjective(): Objective {
    const W = this.W,
      p = this.p,
      P = W.player,
      L = (a: Parameters<Controls['label']>[0]) => this.ctl.label(a);
    const r = W.run;
    if (r && r.state !== 'done') {
      if (r.kind === 'stunt') return { title: 'Stunt challenge', detail: 'Bank combos before the clock runs out', pos: null, k: 'stunt' };
      const path = W.paths[r.region],
        gi = path.gates[r.gate % path.gates.length],
        at = (i: number, up: number): V3 => {
          const k = ((i + path.n) % path.n) * 3;
          return [path.p[k], path.p[k + 1] + up, path.p[k + 2]];
        };
      if (W.astray > 45)
        return {
          title: 'Missed the gate',
          detail: `Turn back for it, or press ${L('recover')} to be put back`,
          pos: path.track[gi] < 0 ? at(gi, 2.4) : at(r.idx + 8, 1.8),
          k: 'gate',
        };
      if (path.track[gi] < 0 || P.trackId === path.track[gi]) return { title: '', detail: '', pos: at(gi, 2.4), k: 'gate' };
      if (W.fell) return { title: '', detail: '', pos: null, k: 'gate' };
      // The gate hangs over a stunt track and the rider is on the water: show the way in, not the gate.
      let e = gi;
      while (e > 0 && path.track[e - 1] === path.track[gi]) e--;
      const left = (e - r.idx + path.n) % path.n,
        here = at(r.idx, 0);
      // still on the way there: lead along the course itself, a little ahead of the rider, into the mouth
      if (left < 90 && path.track[r.idx] < 0 && Math.hypot(here[0] - P.pos[0], here[2] - P.pos[2]) < 30)
        return { title: '', detail: '', pos: left < 17 ? at(e + 3, 2.4) : at(r.idx + 16, 1.8), k: 'gate' };
      const m = at(e, 0),
        n = at(e + 4, 0),
        l = Math.hypot(n[0] - m[0], n[2] - m[2]) || 1,
        dx = (n[0] - m[0]) / l,
        dz = (n[2] - m[2]) / l,
        s = (P.pos[0] - m[0]) * dx + (P.pos[2] - m[2]) * dz,
        off = Math.abs((P.pos[0] - m[0]) * dz - (P.pos[2] - m[2]) * dx),
        near = s < 0 && off < 5 - s * 0.45;
      const past = s > 12 || (s > -8 && !near),
        t: V3 = near ? [m[0] + dx * 5, m[1] + 2.4, m[2] + dz * 5] : [m[0] - dx * 34, 1.6, m[2] - dz * 34];
      return {
        title: past && !P.airborne ? 'Back to the mouth of the track' : '',
        detail: past && !P.airborne ? `Or press ${L('recover')} to be put there` : '',
        pos: t,
        k: 'gate',
      };
    }
    if (this.hunt && W.region === this.hunt) {
      const q = W.pickups.filter(q => q.region === this.hunt && !p.found[q.region]?.includes(q.id));
      return {
        title: `Hidden tokens: ${10 - q.length} of 10`,
        detail: q.some(t => t.under && Math.hypot(t.x - P.pos[0], t.z - P.pos[2]) < 90)
          ? `One lies on the seabed close by. Slow down, ${L('jump')} to hop, then hold ${L('leanF')} to dive.`
          : 'Listen for the ping',
        pos: null,
        k: 'hunt',
      };
    }
    const tip = (k: string) => !p.tips.includes(k);
    if (p.unlocked.length === 1) {
      const at = this.ramp();
      if (tip('go')) {
        if (P.speed > 9) p.tips.push('go');
        return {
          title: 'Open her up',
          detail: `${L('throttle')} throttle   ${L('left')} ${L('right')} steer. No throttle, no steering.`,
          pos: at,
          k: 'go',
        };
      }
      if (tip('air')) {
        if (W.tricks.lastAir > 0.7 && !P.airborne && P.riderOn) p.tips.push('air');
        return { title: 'Hit the kicker', detail: `Straight at it, flat out. ${L('boost')} boosts.`, pos: at, k: 'air' };
      }
      if (tip('flip')) {
        if (!P.airborne && P.riderOn && W.tricks.landed.some(t => t !== 'air')) p.tips.push('flip');
        return {
          title: 'Now flip it',
          detail: `In the air hold ${L('leanB')}. Let go when you hang upside down.`,
          pos: at,
          k: 'flip',
        };
      }
    }
    const n = REGION_IDS.find(q => W.locked(q));
    if (!n) return { title: '', detail: '', pos: null, k: '' };
    const D = region(n),
      left = D.score - p.score,
      done = !!p.tests[n];
    if (!done) {
      const t: Record<string, Objective> = {
        mangrove: {
          title: 'Slalom, 12 gates, no touches',
          detail: `Opens ${D.name}`,
          pos: [SLALOM[W.slalom.idx].x, 2, SLALOM[W.slalom.idx].z],
          k: 'test',
        },
        neon: {
          title: '130 km/h through the speed trap',
          detail: 'Off the harbour front, east to west or back. Boost all the way.',
          pos: [TRAP.x, 4, TRAP.z],
          k: 'test',
        },
        cinder: {
          title: 'Clean backflip with 2 s of air',
          detail: `The ${W.locked('neon') ? 'open-sea' : 'harbour'} kicker is big enough at full boost`,
          pos: W.locked('neon') ? [420, 3, 960] : [1105, 3, 1245],
          k: 'test',
        },
        storm: { title: 'Three different tricks, one combo', detail: `Opens ${D.name}`, pos: null, k: 'test' },
        frost: {
          title: 'Surf one breaking wave for 8 s',
          detail: 'Storm Shelf has the waves. Stay on the face.',
          pos: [-1700, 3, -380],
          k: 'test',
        },
        sky: { title: `Gold in every region: ${goldRegions(p).length} of 6`, detail: 'Any event counts', pos: null, k: 'test' },
      };
      return t[n];
    }
    if (left > 0)
      return {
        title: `${left.toLocaleString('en')} points to ${D.name}`,
        detail: 'Skill test passed. Now ride for score.',
        pos: null,
        k: 'score',
      };
    return { title: '', detail: '', pos: null, k: '' };
  }

  private kick = KICKERS[0];
  /** The kicker that is easiest to reach from here, or the place to line up for it when the rider is not in front of it. */
  private ramp(): V3 {
    const P = this.W.player,
      h = this.heading(),
      cost = (k: (typeof KICKERS)[0]) => {
        const ex = k.x - Math.sin(k.yaw) * 45,
          ez = k.z + Math.cos(k.yaw) * 45,
          b = Math.atan2(ex - P.pos[0], -(ez - P.pos[2]));
        return Math.hypot(ex - P.pos[0], ez - P.pos[2]) + 38 * (Math.abs(wrapPi(b - h)) + Math.abs(wrapPi(k.yaw - b)));
      };
    const along = (k: (typeof KICKERS)[0]) => (P.pos[0] - k.x) * Math.sin(k.yaw) - (P.pos[2] - k.z) * Math.cos(k.yaw);
    if (!P.airborne && !P.onTrack) {
      const best = KICKERS.filter(k => k.region === 'cove').sort((a, b) => cost(a) - cost(b))[0],
        q = this.kick,
        a0 = along(q),
        on =
          a0 > -80 &&
          a0 < 4 &&
          Math.abs((P.pos[0] - q.x) * Math.cos(q.yaw) + (P.pos[2] - q.z) * Math.sin(q.yaw)) < 6 - a0 * 0.4 &&
          Math.abs(wrapPi(h - q.yaw)) < 0.9; // on the run-up already
      if (!on && cost(best) < cost(q) - 40) this.kick = best;
    }
    const k = this.kick,
      al = along(k),
      off = (P.pos[0] - k.x) * Math.cos(k.yaw) + (P.pos[2] - k.z) * Math.sin(k.yaw);
    if (P.airborne || P.onTrack || (al < -8 && Math.abs(off) < Math.max(6, -al * 0.55))) return [k.x, 2.5, k.z];
    return [k.x - Math.sin(k.yaw) * 62, 1.5, k.z + Math.cos(k.yaw) * 62];
  }
  /** One big instruction at the moment it is needed, while the first jump and the first flip are still to come. */
  coach(): { keys: string[]; say: string } | null {
    const P = this.W.player,
      T = this.p.tips,
      L = (a: Parameters<Controls['label']>[0]) => this.ctl.label(a);
    if (this.mode === 'ride' && this.W.fell) return { keys: [L('recover')], say: 'Back on the track' };
    if (this.mode === 'ride' && this.W.astray > 45) return { keys: [L('recover')], say: 'Back to the gate' };
    if (this.p.unlocked.length > 1 || !P.riderOn || this.W.run || this.mode !== 'ride') return null;
    if (!T.includes('go')) return { keys: [L('throttle')], say: 'Throttle' };
    const k = this.kick,
      al = (P.pos[0] - k.x) * Math.sin(k.yaw) - (P.pos[2] - k.z) * Math.cos(k.yaw);
    if (!T.includes('flip') && T.includes('air') && P.airborne && P.airTime > 0.12) {
      const v = P.vel[1];
      if (P.airTime + (v + Math.sqrt(v * v + 19.6 * Math.max(0, P.pos[1] - 0.5))) / 9.81 < 1.7) return null; // a hop is not long enough
      const rx = this.W.tricks.rx;
      if (rx < 3 && P.vel[1] > -6) return { keys: [L('leanB')], say: 'Hold' };
      return rx < 5.4 && rx > 3 ? { keys: [L('leanB')], say: 'Let go' } : null;
    }
    if (P.airborne || P.onTrack || T.includes('flip')) return null;
    if (this.steered < 1.2) return { keys: [L('left'), L('right')], say: 'Steer' };
    if (al < 0 && al > -130 && P.boost > 0.12 && !P.boosting && Math.abs(wrapPi(this.heading() - k.yaw)) < 0.5)
      return { keys: [L('boost')], say: 'Boost' };
    return null;
  }
  /** Seconds this rider has spent steering. */ private steered = 0;
  private selT = 0;
  private selCam = { p: [0, 2, 0] as V3, l: [0, 1, 0] as V3 };
  private selectView(dt: number) {
    // the slipway: rider beside the machine
    this.selT += dt;
    const S = STAGE,
      w = this.p,
      M = this.riders.models[w.rider];
    const at = (x: number, y: number, z: number): V3 => {
      const r = qrot(qyaw(S.yaw), [x, y, z]);
      return [S.x + r[0], S.y + r[1], S.z + r[2]];
    };
    const st = this.selStep,
      h = M ? M.meta.height : 1.7,
      D = S.ski;
    // The sea is behind the rider and out of focus. For the machine the camera cuts to its bow and the rider waits by its stern.
    const shots: [V3, V3, number][] = [
      [at(-0.3, h - 0.1, -1.62), at(0.27, h - 0.2, 0), 0.52],
      [at(-0.5, h * 0.6, -3.5), at(0.62, h * 0.53, 0), 0.6],
      [at(D[0] + 1.5, 1.25, D[2] - 4.5), at(D[0] + 0.95, 0.62, D[2]), 0.62],
    ];
    const s = shots[Math.min(st, 2)],
      C = this.selCam,
      cut = (st === 2) !== (this.selSk === 2);
    if (cut) {
      this.cam.cut = true;
      this.lens.dark = 1;
      this.selT = 0;
    }
    this.selSk = st;
    const k = this.cam.cut ? 1 : damp(4.2, dt),
      sw = at(Math.sin(this.selT * 0.3) * 0.05, 0, 0);
    for (let i = 0; i < 3; i++) {
      C.p[i] += (s[0][i] + (i === 0 ? sw[0] - S.x : 0) - C.p[i]) * k;
      C.l[i] += (s[1][i] - C.l[i]) * k;
    }
    this.cam.p = [...C.p];
    this.cam.q = lookAt(C.p, C.l);
    this.cam.fov += (s[2] - this.cam.fov) * k;
    const pos = st === 2 ? at(D[0] - 1.95, 0, D[2] + 0.75) : at(0, 0, 0),
      sk = this.standing();
    const q = qyaw(S.yaw + (st === 2 ? -0.35 : 0.12)),
      eye = this.cam.p;
    sk.stand(dt, q, [eye[0] - pos[0], eye[1] - pos[1] - h + 0.12, eye[2] - pos[2]], this.W.env.wind, w.rider === 'boy');
    this.riders.draw(sk, { ...this.look(), helmet: false }, pos, eye, 0.05, 0, st === 2 ? 0.35 : 1);
    const sp = SKIS[w.ski];
    this.act.drawSki(0, sp.id, { p: at(D[0], 0.72, D[2]), q: qyaw(S.yaw + S.turn) }, 0.15 * Math.sin(this.selT * 0.6));
  }
  private stand: Record<string, import('./skeleton.ts').Skeleton> = {};
  private standing() {
    const r = this.p.rider;
    return (this.stand[r] ??= new (this.act.skeleton())(this.riders.models[r].skel, this.riders.models[r].meta));
  }

  /** Where the lens is focused and how the frame is cut on this screen. */
  private optics(dt: number) {
    const L = this.lens,
      m = this.mode,
      c = this.cam.p,
      still = m === 'pause' || m === 'board' || m === 'settings' || m === 'map',
      P = this.act.pose[0].p,
      away = Math.max(0.6, Math.hypot(P[0] - c[0], P[1] + 0.6 - c[1], P[2] - c[2]));
    let d = away,
      s = 0,
      bars = 0;
    if (this.film) bars = 1;
    else if (this.moment) {
      d = this.moment.d;
      s = 0.55;
      bars = 1;
    } else if (m === 'title') {
      s = 0.42;
      bars = 1;
    } else if (m === 'select') {
      d = Math.hypot(...([0, 1, 2].map(i => this.selCam.l[i] - this.selCam.p[i]) as V3));
      s = [0.85, 0.7, 0.36][this.selStep] ?? 0.5;
    } else if (still) {
      d = 0.7;
      s = 1;
      bars = 1;
    } else if (m === 'result') {
      s = 0.8;
      bars = 1;
    } else if (m === 'photo') s = this.photoFocus;
    else if (m === 'replay' && this.repCam < 2) s = 0.45;
    const k = this.cam.cut ? 1 : damp(9, dt);
    L.d += (d - L.d) * k;
    L.s += (s - L.s) * (m === 'photo' ? 1 : k);
    if (L.s < 0.012) L.s = 0;
    L.bars += (bars - L.bars) * damp(7, dt);
    if (Math.abs(bars - L.bars) < 0.002) L.bars = bars;
    const out = m === 'title' && this.takeT > TAKES[this.take].s;
    L.dark = clamp(L.dark + (out ? dt / 0.5 : -dt / 0.7), 0, 1);
  }

  /** Frames the GPU may have waiting. At this limit the next frame starts when one finishes, so frames keep an even pace and never pile up into a stall. */
  queue = 2;
  frame = (now: number) => {
    if (this.sleeping()) return;
    const calm = this.unattended();
    if (calm && performance.now() - this.last < 31) {
      requestAnimationFrame(this.frame);
      return;
    }
    if (this.R.inFlight >= this.queue) {
      this.R.onDone = () => {
        this.R.onDone = null;
        this.frame(performance.now());
      };
      return;
    }
    requestAnimationFrame(this.frame);
    now = Math.max(now, this.last);
    const raw = now - this.last;
    this.last = now;
    if (raw > 0 && raw < 2000 && !this.held) {
      this.ftimes[this.fn++ & 8191] = raw;
    }
    const t0 = performance.now();
    this.onFrame?.();
    const W = this.W,
      c = this.ctl,
      dt = this.held ? 0.0001 : Math.min(0.1, Math.max(0.0005, raw / 1000));
    c.poll();
    this.scenery.packs.pump();
    this.fx.begin();
    if (this.held) this.holding();
    c.aiming(this.mode === 'ride' && this.set.mouse === 'move' && !this.bench);
    if (!this.held) this.menuKeys(); // a key pressed during a still counts when it is over
    let k = 1,
      adv = false;
    this.freeze();
    this.feel(dt);
    const gdt = dt * (this.mode === 'replay' ? this.slow : this.pace); // the step of the world, against dt, the step of the screen
    const paused = PAUSED.includes(this.mode);
    const waiting = paused || this.mode === 'result' || (this.mode === 'replay' && !this.repPlay);
    if (!waiting && !this.hold && !this.held) {
      adv = true;
      this.acc = Math.min(this.acc + gdt, 0.1);
      let inp = this.testFeed ?? noInput();
      if (this.mode === 'ride' && !this.film && !this.testFeed) inp = c.ride(dt, W.player.airborne, this.set.steer);
      let n = 0;
      while (this.acc >= DT && n++ < 14) {
        this.acc -= DT;
        if (this.replay.playing && W.tick >= this.replay.to) {
          this.repPlay = false;
          break;
        }
        this.tick(inp);
      }
      k = this.acc / DT;
    } else if (this.hold) this.acc = 0;
    const simT = W.t - (1 - k) * DT;
    this.riders.begin();
    const under = this.R.underDepth > 0;
    if (this.mode === 'select') {
      this.selectView(dt);
      this.act.update2(k, this.cam.p, simT, dt);
    } else {
      this.act.ghost.pose = this.ghostPose();
      if (this.ghost) this.act.ghost.kind = this.ghost.ski;
      this.act.hideRiders = this.cam.mode === 2 && this.mode === 'ride' && W.player.riderOn && !this.film && !this.moment;
      const rdt = paused || !adv ? 0.0001 : gdt;
      this.act.update(rdt, k, this.cam.p, simT);
      this.moveCamera(paused || !adv ? 0 : gdt, dt);
    }
    this.riders.end();
    if (this.moment) this.swing(dt);
    if (this.peek) {
      const [x, y, z, a, b] = this.peek;
      this.cam.p = [x, y, z];
      this.cam.q = qmul(qyaw(a), [Math.sin(b / 2), 0, 0, Math.cos(b / 2)]);
      this.cam.fov = this.peek[5] ?? 1.05;
    }
    const cv: V3 =
      dt > 0 && !this.cam.cut
        ? [(this.cam.p[0] - this.camPrev[0]) / dt, (this.cam.p[1] - this.camPrev[1]) / dt, (this.cam.p[2] - this.camPrev[2]) / dt]
        : [0, 0, 0];
    const kv = damp(8, dt);
    for (let i = 0; i < 3; i++) this.camV[i] += (cv[i] - this.camV[i]) * kv;
    this.camPrev = [...this.cam.p];
    if (adv) this.fx.frame(gdt, W, this.cam.p, this.camV, this.act, under);
    this.R.lampLevel = this.scenery.lamps(this.cam.p);
    this.scenery.frame(adv ? gdt : 0, simT, this.cam.p, under);
    this.R.resize(Math.round(innerWidth * this.dpr()), Math.round(innerHeight * this.dpr()));
    const sp = W.player.speed;
    {
      const J = this.act.pose[0],
        f = qrot(J.q, [0, 0, -1]);
      this.R.rig = { p: [J.p[0] + f[0] * 1.3, J.p[1] + 0.75, J.p[2] + f[2] * 1.3], f, on: this.mode !== 'select' };
      this.R.flash = this.moment?.shot || (this.mode === 'result' && this.finale) ? 1 : 0;
    }
    this.optics(dt);
    this.R.render({
      cam: this.cam.p,
      q: this.cam.q,
      fov: this.mode === 'ride' && !this.cam.cine && !this.moment && this.cam.view ? this.cam.view : this.cam.fov,
      world: W,
      dt: paused || !adv ? 0.0001 : gdt,
      lens: under ? 0 : this.fx.lens,
      blur:
        this.set.blur && this.mode === 'ride' && !this.moment
          ? sat((sp - 24) / 26) * (W.player.boosting ? 0.8 : 0.45) * (W.player.airborne ? 0.6 : 1)
          : 0,
      vignette: 0.22,
      focus: [this.lens.d, this.lens.s * 11],
      bars: this.lens.bars,
      fade: this.bench ? 0 : this.lens.dark ** 2 * (3 - 2 * this.lens.dark),
      sat: 1,
      emitters: adv ? this.fx.em : [],
      splats: this.fx.splats.length > 1024 ? this.fx.splats.slice(0, 1024) : this.fx.splats,
      cut: this.cam.cut,
      simTime: simT,
    });
    this.cam.cut = false;
    if (this.capture) {
      const f = this.capture;
      this.capture = null;
      this.g.canvas.toBlob(f, 'image/png');
    }
    if (this.mode === 'ride') {
      this.openNext();
      if (this.film && !this.cam.cine) {
        this.film = null;
        this.shown = 0;
        this.lens.dark = this.grid ? 0.45 : 1;
        this.ui.opening(null);
        this.cam.snap(this.subject(k));
        if (this.grid) {
          if (W.run?.state === 'count') W.run.count = Math.min(W.run.count, 3.2);
          this.replay.clear();
          this.grid = false;
        }
      }
      if (Math.abs(this.W.player.steer) > 0.3 && this.W.player.speed > 5) this.steered += dt;
      this.objective = this.findObjective();
      this.idleT += dt;
      if ((this.saveT += dt) > 6) {
        this.saveT = 0;
        this.save();
      }
    }
    if (!this.held && !this.moment && !this.hush) this.ui.frame(dt);
    this.settle(waiting);
    this.audio?.frame(dt, this);
    if (!this.held) c.clear();
    this.frames++;
    void this.tipT;
    void this.lastEvents;
    const cpu = performance.now() - t0;
    this.cpu += (cpu - this.cpu) * 0.05;
    if (!calm) this.adapt(raw);
  };
  private dpr() {
    return Math.min(devicePixelRatio || 1, 1920 / Math.max(1, innerWidth) > 1 ? 1.5 : 1);
  }
  /** Dynamic resolution: 100, 90 or 80 percent, driven by measured GPU time. */
  private adapt(raw: number) {
    const G = this.R.gpuMs;
    if (!this.set.dynamic || this.noDyn || this.set.quality === 'low' || !G) return;
    this.gpuAvg += (G - this.gpuAvg) * 0.08;
    if (this.gpuAvg > 13.2 && raw < 100) {
      if (++this.slowN > 24 && this.R.scaleIdx < 2) {
        this.R.scaleIdx++;
        this.slowN = 0;
        this.fastN = 0;
        this.gpuAvg *= 0.85;
      }
    } else this.slowN = 0;
    if (this.gpuAvg < 9.6) {
      if (++this.fastN > 420 && this.R.scaleIdx > 0) {
        this.R.scaleIdx--;
        this.fastN = 0;
      }
    } else this.fastN = 0;
  }
  private moveCamera(dt: number, real: number): void {
    const C = this.cam,
      c = this.ctl,
      S = this.subject(0),
      W = this.W;
    if (C.cine) {
      C.film(real);
      return;
    }
    if (this.mode === 'result') {
      if (!this.finale) return;
      const c = middle(S);
      C.p = [c[0] + this.finale[0], c[1] + this.finale[1], c[2] + this.finale[2]];
      C.fov = 0.74;
      C.compose(c, 1);
      return;
    }
    if (this.mode === 'title') {
      this.takeT += real;
      const over = this.takeT > TAKES[this.take].s + 0.6;
      if (over) this.roll(this.take + 1);
      const T = TAKES[this.take];
      C.escort(dt || 0.0001, over ? this.subject(1) : S, W, T.o, T.drift, T.fov, 0.42);
      return;
    }
    if (this.mode === 'photo' || (this.mode === 'replay' && this.repCam === 2)) {
      const m = c.mouse,
        F = C.free,
        s = c.down.has('ShiftLeft') ? 26 : 9;
      F.fov = clamp(F.fov * (1 + m.wheel * 0.06), 0.14, 1.7);
      const mv: V3 = [
        (c.val('right') - c.val('left')) * s,
        ((c.down.has('KeyE') ? 1 : 0) - (c.down.has('KeyQ') ? 1 : 0)) * s,
        (c.val('brake') - c.val('throttle')) * s,
      ];
      const kf = 0.0022 * F.fov;
      C.fly(
        real,
        mv,
        m.dx * kf * this.set.mouseSens + c.look.x * real * 1.8 * this.set.stickSens,
        m.dy * kf * this.set.mouseSens + c.look.y * real * 1.4 * this.set.stickSens,
        (c.down.has('KeyX') ? 1 : 0) - (c.down.has('KeyZ') ? 1 : 0),
        W,
      );
      if (this.mode === 'photo') {
        W.weather.hour = this.photoHour;
      }
      return;
    }
    if (this.mode === 'replay') {
      if (this.repCam === 0) {
        C.side(dt || 0.0001, S, W, 0);
        return;
      }
      if (this.repCam === 1) {
        C.side(dt || 0.0001, S, W, 1);
        return;
      }
    }
    if (!dt) return;
    const inv = this.set.invertY ? -1 : 1;
    C.mode = this.mode === 'replay' ? 0 : this.set.camera;
    const m = c.mouse,
      ms = this.set.mouse === 'off' ? 0 : 0.0024 * this.set.mouseSens,
      ss = this.set.stickSens * real;
    C.update(dt, S, W, {
      fov: this.set.fov,
      shake: this.set.shake,
      back: c.val('back') > 0.5 && this.mode === 'ride',
      ox: m.dx * ms + c.look.x * ss * 2.6,
      oy: (m.dy * ms * 0.8 + c.look.y * ss * 1.8) * inv,
      rest: { soon: 1.1, late: 2.5, never: 1e9 }[this.set.recentre] ?? 2.5,
      hang: this.beat.k > 0.3 && this.beat.t > 0 && W.player.airborne && W.player.riderOn && this.pace < 0.95,
    });
  }
  private menuKeys() {
    const c = this.ctl;
    if (this.ui.keys()) return;
    this.doors();
    if (this.mode === 'ride' && !this.film) {
      if (c.pressed('pause')) this.go('pause');
      else if (c.pressed('map')) this.go('map');
      else if (c.pressed('board')) this.go('board');
      else if (c.pressed('photo')) this.go('photo');
      else if (c.pressed('replay')) this.go('replay');
      else if (c.pressed('view')) {
        this.set.camera = (this.set.camera + 1) % 3;
        saveSettings(this.set);
        this.ui.toast(['Chase camera', 'Wide camera', 'Helmet camera'][this.set.camera], '');
      } else if (c.pressed('recover')) this.recover();
    } else if (this.film && (c.pressed('pause') || c.pressed('jump') || (this.grid && (c.pressed('throttle') || c.pressed('boost'))))) {
      this.cam.cine = null;
    } else if (this.mode === 'replay' && c.pressed('pause')) this.leaveReplay();
    else if (['pause', 'board', 'map', 'photo'].includes(this.mode) && c.pressed('pause')) this.go('ride');
    else if (this.mode === 'map' && c.pressed('map')) this.go('ride');
    else if (this.mode === 'board' && c.pressed('board')) this.go('ride');
    else if (this.mode === 'photo' && c.pressed('photo')) this.go('ride');
  }
  private told: Record<string, number> = {};
  /** Says why a region is shut to a rider who has come up to its gate, or to the Sky Circuit, whose ramp is still under the sea. */
  private doors() {
    const W = this.W,
      P = W.player.pos,
      now = W.t;
    if (this.mode !== 'ride' || this.film || W.run || this.bench || W.tick % 20) return;
    for (const R of REGIONS) {
      if (!W.locked(R.id)) continue;
      const sky = R.id === 'sky',
        g = sky ? W.tracks.byId('skycircuit').def.start : null,
        b = W.gates[R.id],
        d = g ? Math.hypot(P[0] - g[0], P[2] - g[2]) : b ? Math.hypot(P[0] - b.x, P[2] - b.z) : 1e9;
      const key = sky && d < 120 ? 'ramp' : R.id;
      if (d > 130 && !((sky || !b) && W.region === R.id)) continue; // the Sky Circuit and Storm Shelf have no gate to come up to
      if (now - (this.told[key] ?? -1e9) < 150) continue;
      this.told[key] = this.told[R.id] = now;
      const left = R.score - this.p.score,
        pts = left > 0 ? `${left.toLocaleString('en')} more points` : '';
      this.ui.toast(
        `${R.name} is locked`,
        sky
          ? `Win gold in the other six regions and its ramp rises from the sea. You have ${goldRegions(this.p).length} of 6`
          : this.p.tests[R.id]
            ? `${pts} open it`
            : `It takes ${pts && `${pts} and `}a skill test. ${R.test}`,
        5,
      );
    }
  }
  snapPhoto() {
    return new Promise<Blob | null>(r => {
      this.capture = r;
    });
  }
  heading() {
    return yawOf(this.W.player.q);
  }
  medal(r: RegionId, k: EventKind) {
    return this.p.medals[medalKey(r, k)] ?? 0;
  }
  regions = REGIONS;
}
