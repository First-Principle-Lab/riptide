// window.__bench: a remote control for the real game. It presses the same inputs, steps the same world and reads the same renderer.
import type { Game } from './game/game.ts';
import { noInput, type Input } from './sim/craft.ts';
import { DT } from './sim/world.ts';
import { KICKERS, REGIONS, REGION_IDS, SLALOM, TRAP, TRACKS } from './sim/worlddef.ts';
import { sat } from './core/math.ts';
export interface BenchHook {
  start(g: unknown): void;
  fail(e: Error): void;
  loaded(): void;
}
const HOLD = 500,
  tick = () =>
    new Promise<void>(r => {
      const c = new MessageChannel();
      c.port1.onmessage = () => {
        c.port1.close();
        r();
      };
      c.port2.postMessage(0);
    });
export function install(): BenchHook {
  let G!: Game,
    ok!: () => void,
    no!: (e: Error) => void,
    until = 0,
    busy = 0,
    mark = 0;
  const ready = new Promise<void>((a, b) => {
    ok = a;
    no = b;
  });
  ready.catch(() => {});
  const inp: Input = noInput();
  // Real time pauses while a script is stepping or reading back, and for half a second after its last call, so nothing moves between two readings.
  const hold = (force = false) => {
      if (force || G.hold) {
        until = performance.now() + HOLD;
        G.hold = true;
      }
    },
    jumped = () => {
      mark = G.fn;
    };
  const place = (x: number, y: number, z: number, yaw: number) => ({ x, y, z, yaw });
  let q: { p: [number, number]; r: (v: number) => void; e: (e: unknown) => void }[] = [],
    flying = false;
  const flush = async () => {
    if (flying) return;
    flying = true;
    try {
      while (q.length) {
        const l = q;
        q = [];
        try {
          const h = await G.R.probe(
            G.W,
            l.map(o => o.p),
            G.W.t,
          );
          l.forEach((o, i) => o.r(h[i]));
        } catch (e) {
          l.forEach(o => o.e(e));
        }
      }
    } finally {
      flying = false;
    }
  };
  const api = {
    ready,
    setSeed(n: number) {
      G.W.quitRun();
      G.W.reset(n >>> 0);
      G.W.spawn('cove');
      Object.assign(inp, noInput());
      G.act.sync();
      G.replay.clear();
      G.cam.snap(G.subject(1));
      G.R.resetHistory();
      hold(true);
      jumped();
    },
    setInput(i: Partial<Input>) {
      inp.throttle = sat(i.throttle ?? 0);
      inp.brake = sat(i.brake ?? 0);
      inp.steer = Math.max(-1, Math.min(1, i.steer ?? 0));
      inp.leanX = Math.max(-1, Math.min(1, i.leanX ?? 0));
      inp.leanY = Math.max(-1, Math.min(1, i.leanY ?? 0));
      inp.jump = !!i.jump;
      inp.boost = !!i.boost;
      hold();
    },
    teleport(p: { x: number; y?: number; z: number; yaw?: number; speed?: number }) {
      const W = G.W;
      if (W.run) W.quitRun();
      W.teleport(p.x, p.y ?? W.water.height(p.x, p.z) + 0.2, p.z, p.yaw ?? 0, p.speed ?? 0);
      G.act.sync();
      G.replay.clear();
      G.cam.snap(G.subject(1));
      G.R.resetHistory();
      hold();
      jumped();
    },
    places() {
      const o: Record<string, { x: number; y: number; z: number; yaw: number }> = {};
      for (const r of REGIONS) o[r.id] = place(r.spawn[0], 0.3, r.spawn[1], r.spawn[2]);
      for (const t of TRACKS) {
        const T = G.W.tracks.byId(t.id);
        let i = 0;
        const y = Math.max(0.3, T.p[1] + 0.3),
          up = T.p[1] > 1.5;
        const back = up ? 0 : 30;
        if (up) while (i < 3 && !T.solid[i]) i++;
        const c = Math.sin(t.yaw),
          s = -Math.cos(t.yaw);
        o[`track:${t.id}`] = place(T.p[0] - c * back, y, T.p[2] - s * back, t.yaw);
      }
      for (const t of ['skyway', 'skycircuit']) {
        const T = G.W.tracks.byId(t);
        for (const m in T.marks)
          if (m.startsWith('loop')) {
            const i = T.marks[m];
            o[`loop:${t}:${m.slice(4)}`] = place(
              T.p[i * 3],
              T.p[i * 3 + 1] + 0.35,
              T.p[i * 3 + 2],
              Math.atan2(T.t[i * 3], -T.t[i * 3 + 2]),
            );
          }
      }
      for (const k of KICKERS) o[`kicker:${k.id}`] = place(k.x - Math.sin(k.yaw) * 120, 0.3, k.z + Math.cos(k.yaw) * 120, k.yaw);
      o['test:mangrove'] = place(SLALOM[0].x, 0.3, SLALOM[0].z + 45, 0);
      o['test:neon'] = place(TRAP.x - Math.sin(TRAP.yaw) * 260, 0.3, TRAP.z + Math.cos(TRAP.yaw) * 260, TRAP.yaw);
      o['test:cinder'] = { ...(o['kicker:sea2'] ?? o[`kicker:${KICKERS[KICKERS.length - 1].id}`]) };
      o['test:storm'] = { ...o[`kicker:${KICKERS[0].id}`] };
      o['test:frost'] = place(-1560, 0.3, -380, -Math.PI / 2);
      for (const id of REGION_IDS) {
        const P = G.W.paths[id];
        if (P) o[`event:${id}`] = place(P.p[0], P.p[1] + 0.3, P.p[2], Math.atan2(P.p[3] - P.p[0], -(P.p[5] - P.p[2])));
      }
      return o;
    },
    setWind(w: { speed: number; dir: number }) {
      G.W.weather.override = { speed: w.speed, dir: w.dir };
      hold();
    },
    waterHeight(x: number, z: number) {
      hold();
      return G.W.water.height(x, z);
    },
    renderedWaterHeight(x: number, z: number) {
      hold(true);
      busy++;
      return new Promise<number>((r, e) => {
        q.push({ p: [x, z], r, e });
        queueMicrotask(() => void flush());
      }).finally(() => {
        busy--;
        hold(true);
      });
    },
    async step(seconds: number) {
      hold(true);
      busy++;
      jumped();
      try {
        let n = Math.round(seconds / DT),
          t = performance.now();
        while (n-- > 0) {
          G.fx.begin();
          G.tick(inp);
          if (performance.now() - t > 12) {
            hold(true);
            await tick();
            t = performance.now();
          }
        }
        G.fx.begin();
      } finally {
        busy--;
        hold(true);
        jumped();
      }
    },
    state() {
      hold();
      const W = G.W,
        c = W.player;
      return {
        t: W.t,
        pos: [...c.pos],
        vel: [...c.vel],
        quat: [...c.q],
        angVel: [...c.w],
        wetFraction: c.wet,
        intakeWet: c.intakeWet,
        airborne: c.airborne,
        region: W.region as string,
        score: G.p.score,
        combo: Math.round(W.tricks.combo.sum * Math.max(1, W.tricks.combo.distinct)) * (W.tricks.combo.active ? 1 : 0),
        unlocked: [...G.p.unlocked] as string[],
        wind: { speed: W.weather.speed, dir: W.weather.dir },
      };
    },
    stats() {
      const n = Math.min(8192, Math.max(0, G.fn - mark - 2)),
        a: number[] = [];
      let sum = 0;
      for (let i = G.fn - n; i < G.fn && sum < 30000; i++) {
        const v = G.ftimes[i & 8191];
        a.push(v);
      }
      a.forEach(v => {
        sum += v;
      });
      a.sort((x, y) => x - y);
      return {
        avgFps: a.length ? (1000 * a.length) / sum : 0,
        p99FrameMs: a[Math.min(a.length - 1, Math.floor(a.length * 0.99))] ?? 0,
        maxFrameMs: a[a.length - 1] ?? 0,
        drawCalls: G.R.drawn.calls,
        triangles: Math.round(G.R.drawn.tris),
        renderScale: G.R.scales[G.R.scaleIdx],
      };
    },
    unlockAll() {
      const W = G.W;
      for (const r of REGIONS) {
        if (!G.p.unlocked.includes(r.id)) G.p.unlocked.push(r.id);
        W.opening[r.id] = W.t - 60;
      }
      G.dirty = true;
      G.save();
      jumped();
    },
    resetProgress() {
      G.reset();
      jumped();
    },
    // extras beyond the brief, used by the test scripts
    setWeather(kind: string | null, hour?: number | null) {
      G.W.weather.force = kind as never;
      if (hour !== undefined) {
        G.W.weather.hourOverride = hour;
        G.hours = hour;
      }
      if (kind) G.W.weather.step(G.W.t, 60, G.W.seed, G.W.region);
      G.R.resetHistory();
    },
    clearStats() {
      jumped();
    },
    /** Leaves a second craft floating at rest, engine off; returns a reader for its hull height. */ park(p: {
      x: number;
      z: number;
      yaw?: number;
    }) {
      const W = G.W,
        a = W.ais[0];
      W.ais.forEach(o => {
        o.hold = true;
      });
      a.craft.ghostly = false;
      W.water.focus(p.x, p.z);
      a.craft.place([p.x, W.water.height(p.x, p.z) + 0.1, p.z], [0, Math.sin(-(p.yaw ?? 0) / 2), 0, Math.cos((p.yaw ?? 0) / 2)]);
      G.act.sync();
      hold();
    },
    parked() {
      const o = G.W.ais[0].craft.hullOrigin();
      return { x: o[0], y: o[1], z: o[2] };
    },
  };
  (window as unknown as { __bench: typeof api }).__bench = api;
  let loaded = false,
    started = false;
  const go = () => {
    if (loaded && started) ok();
  };
  return {
    start(g) {
      G = g as Game;
      G.testFeed = inp;
      G.onFrame = () => {
        if (G.hold && !busy && performance.now() > until) {
          G.hold = false;
        }
      };
      started = true;
      go();
    },
    loaded() {
      loaded = true;
      go();
    },
    fail(e) {
      no(e);
    },
  };
}
