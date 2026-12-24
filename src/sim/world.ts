// The simulation. Fixed 120 Hz, no clocks, no DOM, no Math.random: same seed and inputs, same result.
import { clamp, qrot, qyaw, Rng, smooth, sat, yawOf, type V3 } from '../core/math.ts';
import { Water } from './water.ts';
import { settledHs } from './ocean.ts';
import { Craft, noInput, type Env, type Input } from './craft.ts';
import { SKIS } from './hull.ts';
import { TrackSet } from './track.ts';
import { Colliders, type Box } from './colliders.ts';
import type { WorldMap } from './worldmap.ts';
import { AiRider } from './ai.ts';
import { buildPath, type Path } from './course.ts';
import { TrickTracker } from './tricks.ts';
import { Weather } from './weather.ts';
import { Ragdoll } from './ragdoll.ts';
import { makeFloes, stepFloe, type Floe } from './floes.ts';
import { Lanes, boxesOf, placements, type Placed } from './placement.ts';
import { BOATS, HALF, QUAYS, REGIONS, REGION_IDS, SLALOM, TRACKS, TRAP, type BoatDef, type RegionId } from './worlddef.ts';
import { canOpen, goldRegions, medalKey, newProgress, type EventKind, type Medal, type Progress } from './progress.ts';
export const DT = 1 / 120;
export interface Boat {
  def: BoatDef;
  len: number;
  pts: [number, number][];
  acc: number[];
  x: number;
  z: number;
  y: number;
  yaw: number;
  pitch: number;
  roll: number;
  box: Box;
  L: number;
  B: number;
  T: number;
}
export interface Calve {
  t0: number;
  x: number;
  z: number;
  y: number;
  size: number;
  done: boolean;
}
export type GameEvent =
  | { type: 'unlock' | 'testDone' | 'regionReady'; region: RegionId }
  | { type: 'gate'; n: number; of: number; what: string }
  | { type: 'slalomFail'; why: string }
  | { type: 'trap'; kmh: number; ok: boolean }
  | {
      type: 'finish';
      kind: EventKind;
      region: RegionId;
      time: number;
      place: number;
      medal: Medal;
      best: boolean;
      score?: number;
      /** The finishing order of a race: rider (-1 is the player) and time. Riders still out are timed from their pace. */
      order: { who: number; t: number }[];
    }
  | { type: 'place'; place: number; up: boolean; who: number }
  | { type: 'pickup'; region: RegionId; n: number; of: number }
  | { type: 'count'; n: number }
  | { type: 'calve' }
  | { type: 'lap'; n: number; time: number }
  | { type: 'region'; region: RegionId | 'sea' };
export interface Run {
  kind: EventKind;
  region: RegionId;
  t: number;
  count: number;
  gate: number;
  /** The first gate after the start line; gates are counted from here. */
  gate0: number;
  lap: number;
  state: 'count' | 'go' | 'done';
  idx: number;
  place: number;
  order: number[];
  score0: number;
  stunt: number;
  times: number[];
  /** The rider just ahead (or, when leading, just behind): which one, and the gap in metres. */
  near: number;
  gap: number;
  /** How long the current place has been held. */
  held: number;
  /** Races lost here before this one: the rivals ease off a little for each. */
  ease: number;
  was: number;
}
export interface Pickup {
  region: RegionId;
  id: number;
  x: number;
  y: number;
  z: number;
  under: boolean;
}
/** The starting grid: metres to the right of the line, and path steps (2 m) ahead of the player, who starts at the back. */
const GRID = [
  [3.1, 0],
  [3.1, 9],
  [-3.1, 5],
  [-3.1, 13],
];
/** Where each rival would like to be, in metres ahead of the player. They race for it with throttle, line and boost. */
const WANT = [16, 4, -9];
const HULLS: Record<BoatDef['kind'], [number, number, number]> = {
  ferry: [38, 10, 2.1],
  trawler: [15, 5, 1.5],
  dinghy: [5, 2, 0.4],
  freighter: [84, 15, 3.4],
};

export class World {
  placed: Placed[] = [];
  lanes!: Lanes;
  seed = 1;
  tick = 0;
  map: WorldMap;
  tracks: TrackSet;
  col = new Colliders();
  water: Water;
  weather = new Weather();
  rng = new Rng(1);
  crafts: Craft[] = [];
  ais: AiRider[] = [];
  tricks = new TrickTracker();
  rag = new Ragdoll();
  paths = {} as Record<RegionId, Path>;
  env: Env;
  floes: Floe[];
  boats: Boat[] = [];
  calves: Calve[] = [];
  nextCalve = 12;
  progress: Progress = newProgress();
  events: GameEvent[] = [];
  run: Run | null = null;
  region: RegionId | 'sea' = 'cove';
  gates = {} as Record<RegionId, Box | null>;
  opening = {} as Record<string, number>;
  slalom = { idx: 0, t: 0 };
  buoyBob = new Float32Array(24);
  trapIn = false;
  pickups: Pickup[] = [];
  replaying = false;
  safe: { p: V3; yaw: number } = { p: [-40, 0.2, 1600], yaw: 0 };
  roam = true;
  autopilot = false;
  parLap = {} as Record<RegionId, number>;
  nearestTraffic = 99;
  get t() {
    return this.tick / 120;
  }
  get player() {
    return this.crafts[0];
  }
  constructor(map: WorldMap, seed = 1) {
    this.map = map;
    this.tracks = new TrackSet(TRACKS);
    this.water = new Water(map, seed, (x, z) => this.col.solidAt(x, z));
    this.env = { water: this.water, map, tracks: this.tracks, col: this.col, wind: [0, 0, 0], current: (x, z, o) => this.current(x, z, o) };
    for (const r of REGION_IDS) this.paths[r] = buildPath(r, this.tracks);
    for (const [x, z, hx, hz, top] of QUAYS)
      this.col.add({ x, y: top / 2 - 8, z, hx: hx - 0.4, hy: top / 2 + 8, hz: hz - 0.4, yaw: 0, tag: 'quay' });
    for (const p of pylons(this.tracks, map, Object.values(this.paths)))
      this.col.add({ x: p.x, y: (p.top + p.bottom) / 2, z: p.z, hx: 0.75, hy: (p.top - p.bottom) / 2, hz: 0.75, yaw: 0, tag: 'pylon' });
    const G = (id: RegionId, b: Box) => {
      this.gates[id] = this.col.add({ ...b, tag: 'gate:' + id });
    };
    G('mangrove', { x: -1056, y: 1, z: 1250, hx: 1.6, hy: 6, hz: 19, yaw: 0 });
    G('neon', { x: 1010, y: 1, z: 1150, hx: 2.4, hy: 7, hz: 26, yaw: 0 });
    G('cinder', { x: 1368, y: 2, z: -500, hx: 9, hy: 9, hz: 32, yaw: 0 });
    G('frost', { x: 100, y: 3, z: -1326, hx: 32, hy: 12, hz: 7, yaw: 0 });
    this.gates.cove = this.gates.storm = this.gates.sky = null;
    BOATS.forEach(def => {
      const pts: [number, number][] = [],
        n = def.path.length;
      for (let i = 0; i < n; i++) {
        const [a, b, c, d] = [-1, 0, 1, 2].map(k => def.path[(i + k + n) % n]);
        for (let s = 0; s < 16; s++) {
          const u = s / 16,
            u2 = u * u,
            u3 = u2 * u;
          pts.push(
            [0, 1].map(
              q =>
                0.5 *
                (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u3),
            ) as [number, number],
          );
        }
      }
      const acc = [0];
      for (let i = 1; i <= pts.length; i++) {
        const a = pts[i - 1],
          b = pts[i % pts.length];
        acc.push(acc[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
      const [L, B, T] = HULLS[def.kind];
      this.boats.push({
        def,
        pts,
        acc,
        len: acc[pts.length],
        x: 0,
        z: 0,
        y: 0,
        yaw: 0,
        pitch: 0,
        roll: 0,
        L,
        B,
        T,
        box: { x: 0, y: 0.6, z: 0, hx: B / 2, hy: 2.6, hz: L / 2, yaw: 0, on: true, tag: 'boat' },
      });
    });
    this.lanes = new Lanes(Object.values(this.paths), this.tracks);
    this.placed = placements(map, this.lanes);
    for (const p of this.placed) for (const b of boxesOf(p)) this.col.add(b);
    this.floes = makeFloes(7, map);
    this.crafts = [0, 1, 2, 3].map(i => new Craft(i, SKIS[i % 3]));
    this.player.isPlayer = true;
    this.ais = [
      [0.97, 2.6],
      [0.92, -2.8],
      [0.87, 0.2],
    ].map(([s, l], i) => new AiRider(this.crafts[i + 1], s, l, 100 + i));
    this.pickups = makePickups(map, this.tracks, this.paths, (x, z) => this.col.solidAt(x, z));
    this.reset(seed);
  }
  /** Back to t = 0 with a fresh ocean. Progress is left alone. */
  reset(seed = this.seed) {
    this.seed = seed;
    this.tick = 0;
    this.wipedAt = -99;
    this.stuck.t = 0;
    this.rng = new Rng(seed);
    const w = this.weather,
      ov = w.override,
      fo = w.force,
      ho = w.hourOverride;
    this.weather = new Weather();
    this.weather.override = ov;
    this.weather.force = fo;
    this.weather.hourOverride = ho;
    const U = ov ? ov.speed : 4.5;
    this.weather.wind = U;
    this.weather.dir = ov ? ov.dir : 1.35;
    this.water.ocean.reseed(seed);
    this.water.ocean.settle(U, this.weather.dir);
    this.water.hs = settledHs(U);
    this.water.fine.clear();
    this.water.coarse.clear();
    this.floes = makeFloes(7, this.map);
    this.calves = [];
    this.nextCalve = 12;
    this.tricks = new TrickTracker();
    this.rag.on = false;
    this.run = null;
    this.slalom = { idx: 0, t: 0 };
    this.surfHs = 1.6;
    for (const c of this.crafts) c.restore(new Craft(c.id, c.spec).snapshot());
    this.ais.forEach((a, i) => {
      a.rng = new Rng(seed * 31 + i);
    });
    this.spawn('cove');
    this.parkAis(true);
  }
  spawn(id: RegionId) {
    const [x, z, yaw] = REGIONS[REGION_IDS.indexOf(id)].spawn;
    this.teleport(x, 0.25, z, yaw, 0);
  }
  teleport(x: number, y: number, z: number, yaw: number, speed: number) {
    const c = this.player;
    this.rag.on = false;
    c.riderOn = true;
    const h = this.water.ocean.t >= 0 ? Math.max(y, y < 4 ? this.surfaceAt(x, z) + 0.15 : y) : y;
    c.place([x, h, z], qyaw(yaw), [Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed]);
    this.safe = { p: [x, 0.25, z], yaw };
    this.tricks = new TrickTracker();
    this.water.fine.center(x, z);
    this.water.coarse.center(x, z);
    this.region = this.regionAt(x, z);
  }
  private surfaceAt(x: number, z: number) {
    this.water.t = this.t;
    this.water.ocean.setTime(this.t, this.weather.wind, this.weather.dir);
    return this.water.height(x, z);
  }
  regionAt(x: number, z: number): RegionId | 'sea' {
    const cy = this.player?.pos[1] ?? 0,
      tid = this.player?.trackId ?? -1;
    if (tid >= 0 && this.tracks.tracks[tid].id === 'skycircuit') return 'sky';
    let b: RegionId | 'sea' = 'sea',
      bd = 1;
    for (const r of REGIONS) {
      const d = Math.hypot(x - r.x, z - r.z) / (r.r + (r.id === 'cove' ? 60 : 70));
      if (d < bd) {
        bd = d;
        b = r.id;
      }
    }
    void cy;
    return b;
  }
  locked(id: RegionId) {
    return !this.demo && !this.progress.unlocked.includes(id); // the title film shows every region open
  }
  /** Rip currents: the map's edge, and a ring of outflow round every region that is still shut. */
  current(x: number, z: number, o: V3) {
    o[0] = o[1] = o[2] = 0;
    const e = 2430,
      m = Math.max(Math.abs(x), Math.abs(z));
    if (m > e) {
      const s = 46 * smooth(e, HALF - 40, m),
        l = Math.hypot(x, z);
      o[0] -= (x / l) * s;
      o[2] -= (z / l) * s;
    }
    for (const r of REGIONS) {
      if (r.id === 'cove' || r.id === 'sky' || !this.locked(r.id)) continue;
      const cx = r.id === 'cinder' ? r.x + 42 : r.x,
        dx = x - cx,
        dz = z - r.z,
        d = Math.hypot(dx, dz),
        R = r.id === 'cinder' ? 490 : r.id === 'storm' ? 560 : r.r + 32;
      if (d > R + 50 || d < R - 170) continue;
      const s = 44 * smooth(R + 50, R - 25, d) * smooth(R - 170, R - 120, d);
      o[0] += (dx / d) * s;
      o[2] += (dz / d) * s;
    }
  }
  parkAis(snap = false) {
    const r = this.region === 'sea' ? null : this.region;
    this.ais.forEach((a, i) => {
      if (!r || this.locked(r)) {
        a.craft.ghostly = true;
        return;
      }
      const P = this.paths[r];
      a.craft.ghostly = false;
      a.hold = false;
      let k = Math.floor(P.n * (0.3 + 0.2 * i));
      let g = 0;
      while (P.track[k] >= 0 && g++ < P.n) k = (k + 5) % P.n;
      a.start(P, k);
      AiRider.placeAt(a.craft, P, k, this.tracks, 12, a.lane);
    });
    void snap;
    this.aiRegion = this.region;
  }
  aiRegion: RegionId | 'sea' = 'cove';
  surfHs = 1.6;

  /** `wait` holds the riders on the grid that many seconds longer, for the camera to have a look at them. */
  startRun(kind: EventKind, region: RegionId, wait = 0) {
    const P = this.paths[region];
    this.tricks = new TrickTracker();
    const s = P.course.closed ? this.startIndex(P) : 2,
      first = Math.max(
        0,
        P.gates.findIndex(g => g > s + (kind === 'race' ? 16 : 6)),
      );
    this.run = {
      kind,
      region,
      t: 0,
      count: 3.2 + wait,
      gate: first,
      gate0: first,
      lap: 0,
      state: 'count',
      idx: s,
      place: kind === 'race' ? 4 : 1,
      order: [],
      score0: 0,
      stunt: 0,
      times: [],
      near: 0,
      gap: 0,
      held: 0,
      ease: this.progress.lost?.[region] ?? 0,
      was: 4,
    };
    this.region = region;
    this.aiRegion = region;
    const line = (c: Craft, lane: number, back: number) => AiRider.placeAt(c, P, (s - back + P.n) % P.n, this.tracks, 0, lane);
    this.rag.on = false;
    this.player.riderOn = true;
    this.player.boost = Math.max(this.player.boost, 0.35);
    line(this.player, kind === 'race' ? GRID[0][0] : 0, 0);
    this.safe = { p: [this.player.pos[0], 0.2, this.player.pos[2]], yaw: yawOf(this.player.q) };
    this.ais.forEach((a, i) => {
      a.craft.ghostly = kind !== 'race';
      if (kind === 'race') {
        a.start(P, s + GRID[i + 1][1]);
        line(a.craft, GRID[i + 1][0], -GRID[i + 1][1]);
        a.hold = true;
        a.craft.riderOn = true;
        a.craft.boost = 0.5;
      }
    });
    this.water.fine.center(this.player.pos[0], this.player.pos[2]);
    this.water.coarse.center(this.player.pos[0], this.player.pos[2]);
  }
  /** A straight piece of open water well before the first track. A course with two ends starts at its beginning. */
  startIndex(P: Path) {
    if (!P.course.closed) return 2;
    let i = P.n - 1;
    while (i > 0 && P.track[i] < 0) i--;
    let best = i + 8,
      bs = -1;
    for (let k = i + 8; k < P.n - 50; k++) {
      let s = 0;
      for (let j = -8; j < 14; j++) s += Math.abs(P.curv[k + j]);
      const v = (1 / (0.02 + s)) * (1 + k / P.n);
      if (v > bs) {
        bs = v;
        best = k;
      }
    }
    return best;
  }
  quitRun() {
    this.run = null;
    this.parkAis();
  }

  /** Significant wave height of the current spectrum. */
  private seaHs() {
    let m0 = 0;
    const st = this.water.ocean.state;
    for (let i = 0; i < 27; i++) m0 += st[i] * Math.exp(Math.log(0.3) + 0.09798 * i) * 0.09798;
    return 4 * Math.sqrt(m0);
  }
  /** Bring the sea to the current time. Done at the end of every step, so that whoever asks for a height between steps gets the surface that is drawn. */
  private sea() {
    const water = this.water;
    water.t = this.t;
    water.ocean.setTime(this.t, this.weather.wind, this.weather.dir);
    water.hs = this.hsRaw;
    water.swell = 0.11 * this.hsRaw;
    water.surf = this.surfHs;
  }

  step(input: Input) {
    const t = this.t,
      w = this.weather,
      P = this.player,
      water = this.water,
      ev = this.events;
    ev.length = 0;
    const rg = this.regionAt(P.pos[0], P.pos[2]);
    if (rg !== this.region) {
      this.region = rg;
      ev.push({ type: 'region', region: rg });
    }
    if (!this.run && this.aiRegion !== this.region && this.tick % 60 === 0) this.parkAis();
    w.step(t, DT, this.seed, this.region);
    const we = this.env.wind;
    we[0] = Math.sin(w.dir) * w.speed;
    we[1] = 0;
    we[2] = -Math.cos(w.dir) * w.speed; // --- water
    if (water.t !== t || water.ocean.stale) this.sea();
    if (this.locked('storm')) {
      const s = REGIONS[4],
        d = Math.hypot(P.pos[0] - s.x, P.pos[2] - s.z),
        k = 34 * smooth(680, 520, d) * smooth(300, 420, d);
      we[0] += ((P.pos[0] - s.x) / d) * k;
      we[2] += ((P.pos[2] - s.z) / d) * k;
    }
    const lead = 0.6;
    if (this.tick % 2 === 0) {
      water.fine.center(P.pos[0] + P.vel[0] * lead, P.pos[2] + P.vel[2] * lead);
      water.fine.step();
    }
    if (this.tick % 4 === 0) {
      water.coarse.center(P.pos[0], P.pos[2]);
      water.coarse.step();
    }
    this.stepBoats(t);
    this.stepIce(t);
    this.stepLava(t);
    // --- riders
    let pin = this.autopilot && this.ais.length ? this.auto() : input;
    if (this.run?.state === 'count') pin = { ...noInput(), throttle: 0 };
    P.step(DT, pin, this.env);
    for (const a of this.ais)
      if (!a.craft.ghostly) {
        const i = a.step(DT, this.tracks, water);
        if (this.tick % 1 === 0) a.craft.step(DT, i, this.env);
        for (const e of a.craft.events) if (e.type === 'wipeout') a.wipeT = 0;
      }
    this.contacts();
    if (this.tick % 6 === 0) this.traffic(6 * DT);
    for (const h of this.col.hits) if (h.craft === 0 && h.tag.startsWith('gate') && h.v > 5) this.gateHit = 1;
    this.col.hits.length = 0;
    this.gateHit *= 0.98;
    for (const e of P.events)
      if (e.type === 'wipeout') {
        this.rag.launch(P, P.vel, this.rng);
        P.wipe = 0;
        this.wipedAt = t;
      }
    if (!P.riderOn) {
      P.wipe += DT;
      const o = P.hullOrigin(),
        s = qrot(P.q, [0, 0.7, 0.2]);
      if (this.rag.on) this.rag.step(water, (x, z) => this.map.ground(x, z), [o[0] + s[0], o[1] + s[1], o[2] + s[2]]);
      if (P.wipe > 2.5) {
        P.remount();
        this.rag.on = false;
        const u = 1 - 2 * (P.q[0] ** 2 + P.q[2] ** 2);
        if (u < 0.75 || P.depth < 0.4) this.recover(false);
      }
    }
    {
      const k = this.stuck,
        d = Math.hypot(P.pos[0] - k.x, P.pos[2] - k.z);
      if (d > 6 || !P.riderOn) {
        k.x = P.pos[0];
        k.z = P.pos[2];
        k.t = 0;
      } else if (P.onTrack ? pin.throttle > 0.5 : P.wet < 0.02 && !P.airborne) {
        if ((k.t += DT) > 3) {
          k.t = 0;
          this.recover(false);
        }
      }
    } // high and dry on a roof or a beach, or pinned against a deck with the throttle open: back to the water
    this.tricks.step(P, DT, this.run?.state === 'count' ? 0 : pin.grab);
    if (P.wet > 0.05 && P.speed > 1 && this.tick % 60 === 0 && P.depth > 2) this.safe = { p: [P.pos[0], 0.25, P.pos[2]], yaw: yawOf(P.q) };
    if (!this.replaying) this.rules(DT);
    this.tick++;
    this.surfHs += ((clamp(1.42 + 0.032 * w.wind, 1.5, 2) - this.surfHs) * DT) / 20;
    if (this.tick % 12 === 0) this.hsRaw = this.seaHs();
    this.sea();
  }
  gateHit = 0;
  private stuck = { x: 0, z: 0, t: 0 };
  private wipedAt = -99;
  hsRaw = 0.4;
  private autoAi: AiRider | null = null;
  /** The AI brain on the player's craft, used by attract mode and by the tests. */
  private auto() {
    if (!this.autoAi) {
      this.autoAi = new AiRider(this.player, 0.98, 0, 5);
      this.autoAi.start(this.paths[this.region === 'sea' ? 'cove' : this.region], this.run?.idx ?? 0);
    }
    this.autoAi.nextMistake = 99;
    this.autoAi.keen = true;
    const r = this.run;
    if (r && r.state === 'go' && !this.player.airborne) {
      // missed a gate, or the mouth of a track: do what a player would
      const n = this.paths[r.region].n,
        ahead = (this.autoAi.i - r.idx + n) % n;
      if (this.astray > 60 || (this.autoAi.path === this.paths[r.region] && ahead > 60 && ahead < n / 2)) {
        this.recover();
        this.autoAi.i = r.idx;
      }
    }
    return this.autoAi.step(DT, this.tracks, this.water);
  }
  startAuto(region: RegionId, i?: number) {
    this.autopilot = true;
    this.autoAi = new AiRider(this.player, 1, 0, 5);
    this.autoAi.start(this.paths[region], i ?? this.run?.idx ?? 0);
    return this.autoAi;
  }
  stopAuto() {
    this.autopilot = false;
    this.demo = false;
    this.autoAi = null;
  }
  /** The heading with the most open water in front of it. The one asked for is kept if it has 70 m, so nobody is put back facing the beach they just hit. */
  private openYaw(x: number, z: number, yaw: number) {
    const run = (a: number) => {
      let d = 0;
      while (d < 120) {
        const X = x + Math.sin(a) * (d + 5),
          Z = z - Math.cos(a) * (d + 5);
        if (this.map.ground(X, Z) > -1.2 || this.col.solidAt(X, Z)) break;
        d += 5;
      }
      return d;
    };
    if (run(yaw) >= 70) return yaw;
    let best = yaw,
      top = -1;
    for (let i = 0; i < 24; i++) {
      const o = (((i + 1) >> 1) * (i & 1 ? 1 : -1) * Math.PI) / 12,
        v = Math.min(run(yaw + o), run(yaw + o + 0.12), run(yaw + o - 0.12)) - Math.abs(o) * 4;
      if (v > top) {
        top = v;
        best = yaw + o;
      }
    }
    return best;
  }
  /** Metres the rider is away from the last point of the course that counted. Past about 45 on the water a gate, or the mouth of a track, has been missed. */
  get astray() {
    const r = this.run,
      P = this.player;
    if (!r || r.state !== 'go' || (r.kind !== 'race' && r.kind !== 'trial') || P.onTrack || !P.riderOn) return 0;
    const path = this.paths[r.region],
      i = r.idx * 3;
    return path.track[r.idx] >= 0 && P.pos[1] > path.p[i + 1] - 2.5 ? 0 : Math.hypot(path.p[i] - P.pos[0], path.p[i + 2] - P.pos[2]);
  }
  /** Came off a stunt track in a race or a time trial. */
  get fell() {
    const r = this.run,
      P = this.player;
    if (!r || r.state !== 'go' || (r.kind !== 'race' && r.kind !== 'trial') || P.onTrack || !P.riderOn) return false;
    const path = this.paths[r.region],
      i = r.idx;
    return path.track[i] >= 0 && path.ti[i] > 40 && P.pos[1] < path.p[i * 3 + 1] - (P.airborne ? 6 : 2.5);
  }
  /** Put the player back on the water at the last safe place, or at the last gate during an event. */
  recover(manual = true) {
    const P = this.player,
      r = this.run;
    if (r && (r.kind === 'race' || r.kind === 'trial')) {
      const path = this.paths[r.region],
        c = AiRider.checkpoint(path, r.idx, this.tracks),
        st = path.course.closed ? this.startIndex(path) : -1;
      if (st >= 0 && (r.idx - st + path.n) % path.n < (c.i - st + path.n) % path.n) {
        // put back over the line: that lap has still to be finished
        if (r.lap > 0) {
          r.lap--;
          r.times.pop();
        } else c.i = st;
      }
      AiRider.placeAt(P, path, c.i, this.tracks, c.v);
      r.idx = c.i;
    } else
      P.place(
        [this.safe.p[0], this.surfaceAt(this.safe.p[0], this.safe.p[2]) + 0.2, this.safe.p[2]],
        qyaw(this.openYaw(this.safe.p[0], this.safe.p[2], this.safe.yaw)),
      );
    this.rag.on = false;
    P.riderOn = true;
    if (manual) this.tricks.combo.lose();
  }

  /** Slipstreams, and rivals pulling out of the line to pass. */
  private traffic(dt: number) {
    const act = this.crafts;
    for (let i = 0; i < act.length; i++) {
      const a = act[i],
        v = Math.hypot(a.vel[0], a.vel[2]);
      let draft = 0,
        aside = 0;
      if (!a.ghostly && v > 12 && !a.onTrack)
        for (const b of act) {
          if (b === a || b.ghostly) continue;
          const dx = b.pos[0] - a.pos[0],
            dz = b.pos[2] - a.pos[2],
            fx = a.vel[0] / v,
            fz = a.vel[2] / v,
            d = dx * fx + dz * fz,
            lat = -dx * fz + dz * fx,
            vb = b.vel[0] * fx + b.vel[2] * fz;
          if (d < 2 || d > 26 || Math.abs(lat) > 3 || Math.abs(b.pos[1] - a.pos[1]) > 2.5) continue;
          if (vb > 11 && Math.abs(lat) < 2.4)
            draft = Math.max(draft, clamp((26 - d) / 14, 0, 1) * clamp((2.4 - Math.abs(lat)) / 1.2, 0, 1));
          if (d < 9 + (v - vb) * 1.5 && v > vb + 0.4) aside = lat > 0 ? -3.4 : 3.4;
        }
      a.draft += (draft - a.draft) * Math.min(1, dt * 4);
      const ai = i ? this.ais[i - 1] : this.autoAi;
      if (ai) ai.aside += (aside - ai.aside) * Math.min(1, dt * (aside ? 2.2 : 0.8));
    }
  }
  /** Rivals race the player: they push and spend boost to get back, and cruise when they are clear. Same craft, same controls. */
  private racing(r: Run, dt: number) {
    const path = this.paths[r.region],
      st = path.course.closed ? this.startIndex(path) : 0,
      tier = REGION_IDS.indexOf(r.region) / 6,
      prog = (i: number, lap: number) => lap * path.n + ((i - st + path.n) % path.n),
      me = prog(r.idx, r.lap),
      late = smooth(0.6, 0.9, me / (path.n * path.course.laps)) * (22 - 14 * tier + 7 * Math.min(5, r.ease)) + (tier ? 0 : 10); // the last stretch can be won, more easily in the first regions and after every loss; the first race of all leans the player's way
    let place = 1,
      up = 1e9,
      down = 1e9,
      iu = 0,
      id = 0;
    this.ais.forEach((a, k) => {
      const near = a.lapsFrom(st);
      if (a.finished < 0 && near.done(path, st)) a.finished = r.t;
      const d = prog(a.i, near.laps) - me;
      if (a.finished >= 0 || d > 0) {
        place++;
        if (d < up) {
          up = d;
          iu = k;
        }
      } else if (-d < down) {
        down = -d;
        id = k;
      }
      const g = d * path.ds - WANT[k] + late,
        want = g < 0 ? Math.min(1, -g / 26) * (0.6 + 0.4 * tier) : -Math.min(1, g / 34) * Math.min(1, 1 - 0.55 * tier + 0.1 * r.ease);
      a.effort += (want - a.effort) * Math.min(1, dt * 1.5);
      a.craft.boost = Math.min(1, a.craft.boost + dt * (0.025 + 0.12 * clamp((-g - 25) / 70, 0, 1)));
    });
    if (place > 1) {
      r.near = iu;
      r.gap = up * path.ds;
    } else {
      r.near = id;
      r.gap = down * path.ds;
    }
    r.held = place === r.place ? r.held + dt : 0;
    r.place = place;
    if (r.held > 0.7 && r.was !== place) {
      const better = place < r.was;
      this.events.push({ type: 'place', place, up: better, who: better ? id : iu });
      if (better && r.t > 4) this.tricks.overtake(this.player);
      r.was = place;
    }
  }
  /** Everybody's time at the line. Riders still on the course are timed from the pace they kept. */
  private standings(r: Run) {
    const path = this.paths[r.region],
      st = path.course.closed ? this.startIndex(path) : 0,
      full = (path.course.closed ? path.course.laps : 1) * path.n;
    return [
      { who: -1, t: r.t },
      ...this.ais.map((a, who) => {
        const at = a.lapsFrom(st).laps * path.n + ((a.i - st + path.n) % path.n);
        return {
          who,
          t:
            a.finished >= 0
              ? Math.min(a.finished, r.t)
              : r.t + Math.max(0.1, ((full - at) * path.ds) / Math.max(14, (at * path.ds) / Math.max(1, r.t))),
        };
      }),
    ].sort((a, b) => a.t - b.t);
  }
  private contacts() {
    const act = this.crafts.filter(c => !c.ghostly);
    for (let i = 0; i < act.length; i++)
      for (let j = i + 1; j < act.length; j++) {
        const a = act[i],
          b = act[j],
          dx = b.pos[0] - a.pos[0],
          dy = b.pos[1] - a.pos[1],
          dz = b.pos[2] - a.pos[2],
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 9) {
          if (i === 0 && d2 < 20 && Math.hypot(a.vel[0] - b.vel[0], a.vel[2] - b.vel[2]) > 9) this.tricks.nearMiss(a);
          continue;
        }
        for (const za of [-0.8, 0.7])
          for (const zb of [-0.8, 0.7]) {
            const p = qrot(a.q, [0, 0, za]),
              q = qrot(b.q, [0, 0, zb]),
              ex = dx + q[0] - p[0],
              ey = dy + q[1] - p[1],
              ez = dz + q[2] - p[2],
              d = Math.hypot(ex, ey, ez);
            if (d < 1.2 && d > 1e-3) {
              const n: V3 = [-ex / d, -ey / d, -ez / d],
                m: V3 = [ex / d, ey / d, ez / d],
                vb = b.vel;
              const rv = (a.vel[0] - vb[0]) * n[0] + (a.vel[1] - vb[1]) * n[1] + (a.vel[2] - vb[2]) * n[2];
              const pen = (1.2 - d) * 0.5;
              for (let k = 0; k < 3; k++) {
                a.pos[k] += n[k] * pen * 0.5;
                b.pos[k] += m[k] * pen * 0.5;
              }
              if (rv < 0) {
                const J = (-1.2 * rv) / (1 / a.mass + 1 / b.mass);
                for (let k = 0; k < 3; k++) {
                  a.vel[k] += (n[k] * J) / a.mass;
                  b.vel[k] += (m[k] * J) / b.mass;
                }
                if (rv < -2) a.events.push({ type: 'hit', v: -rv, pos: [...a.pos] });
                if (rv < -15) {
                  a.crash(-rv);
                  b.crash(-rv);
                }
              }
            }
          }
      }
  }
  private stepBoats(t: number) {
    const P = this.player;
    this.nearestTraffic = 999;
    for (const b of this.boats) {
      let s = (b.def.phase * b.len + b.def.v * t) % b.len;
      let lo = 0,
        hi = b.pts.length;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (b.acc[m] <= s) lo = m;
        else hi = m;
      }
      s = (s - b.acc[lo]) / (b.acc[lo + 1] - b.acc[lo]);
      const p = b.pts[lo],
        q = b.pts[(lo + 1) % b.pts.length],
        r = b.pts[(lo + 2) % b.pts.length];
      b.x = p[0] + (q[0] - p[0]) * s;
      b.z = p[1] + (q[1] - p[1]) * s;
      const y0 = Math.atan2(q[0] - p[0], -(q[1] - p[1]));
      let dy = Math.atan2(r[0] - q[0], -(r[1] - q[1])) - y0;
      if (dy > Math.PI) dy -= 6.28318;
      if (dy < -Math.PI) dy += 6.28318;
      b.yaw = y0 + dy * s;
      const d = Math.hypot(b.x - P.pos[0], b.z - P.pos[2]);
      this.nearestTraffic = Math.min(this.nearestTraffic, d);
      b.box.x = b.x;
      b.box.z = b.z;
      b.box.yaw = b.yaw;
      b.box.y = 0.4 + b.y;
      if (d > 420) continue;
      const fx = Math.sin(b.yaw),
        fz = -Math.cos(b.yaw),
        h = b.L * 0.42;
      if (this.tick % 4 === 0) {
        const a = this.water.height(b.x + fx * h, b.z + fz * h, 3),
          c = this.water.height(b.x - fx * h, b.z - fz * h, 3),
          k = 0.06;
        b.y += ((a + c) * 0.5 * 0.8 - b.y) * k;
        b.pitch += (Math.atan2(a - c, 2 * h) * 0.7 - b.pitch) * k;
        b.roll = 0.03 * Math.sin(t * 0.9 + b.def.phase * 20);
        const big = b.B > 4 && d < 300,
          vol = b.B * b.T * b.def.v;
        if (big) {
          const q = (vol / 30) * 0.8;
          this.water.coarse.add(b.x + fx * h, b.z + fz * h, q, b.B * 0.75);
          this.water.coarse.add(b.x - fx * h, b.z - fz * h, -q, b.B * 0.75);
        } else if (d < 60) {
          const q = (vol / 30) * 0.9;
          this.water.fine.add(b.x + fx * h, b.z + fz * h, q, b.B * 0.7);
          this.water.fine.add(b.x - fx * h, b.z - fz * h, -q, b.B * 0.7);
        }
      }
      if (d < b.L * 0.6 + 3) {
        const o = P.hullOrigin(),
          dx = o[0] - b.x,
          dz = o[2] - b.z,
          ly = dx * fx + dz * fz,
          lx = -dx * fz + dz * fx;
        const px = b.B / 2 + 0.6 - Math.abs(lx),
          pz = b.L / 2 + 0.9 - Math.abs(ly),
          top = b.y + (b.def.kind === 'dinghy' ? 0.9 : b.def.kind === 'trawler' ? 2 : 4) + 0.4;
        if (px > 0 && pz > 0 && o[1] < top) {
          let n: V3, pen: number;
          if (o[1] > top - 0.7 && P.vel[1] < 0) {
            n = [0, 1, 0];
            pen = top - o[1];
          } else if (px < pz) {
            const s = Math.sign(lx);
            n = [-fz * s, 0, fx * s];
            pen = px;
          } else {
            const s = Math.sign(ly);
            n = [fx * s, 0, fz * s];
            pen = pz;
          }
          this.col.respond(P, [o[0], o[1], o[2]], n, pen, 'boat', 0.2);
        } else if (px > -2.6 && pz > 0 && P.speed > 14 && o[1] < 5) this.tricks.nearMiss(P);
      }
    }
  }
  private stepIce(t: number) {
    const P = this.player,
      R = REGIONS[5],
      near = Math.hypot(P.pos[0] - R.x, P.pos[2] - R.z) < 760;
    if (!near) return;
    const act = this.crafts.filter(c => !c.ghostly);
    for (const f of this.floes) if (Math.hypot(f.p[0] - P.pos[0], f.p[2] - P.pos[2]) < 150) stepFloe(f, DT, this.water, this.env.wind, act);
    if (!this.replaying || true) {
      this.nextCalve -= DT;
      if (this.nextCalve <= 0) {
        this.nextCalve = this.rng.range(13, 24);
        const x = clamp(P.pos[0] + this.rng.range(-130, 130), -260, 420);
        let z = -1870;
        while (this.map.ground(x, z) < 2 && z > -1960) z -= 2.5;
        this.calves.push({ t0: t, x, z: z + 7, y: this.map.ground(x, z - 6), size: this.rng.range(0.75, 1.25), done: false });
        if (this.calves.length > 5) this.calves.shift();
        this.events.push({ type: 'calve' });
      }
    }
    for (const c of this.calves)
      if (!c.done && t - c.t0 > 2.1) {
        c.done = true;
        const V = 300 * c.size;
        for (let k = -1; k <= 1; k++) this.water.coarse.add(c.x + k * 9, c.z + 6, V / 3, 11);
        this.water.coarse.add(c.x, c.z - 4, -V * 0.5, 9);
      }
  }
  private stepLava(_t: number) {
    if (this.region !== 'cinder' || this.tick % 8) return;
    for (const [x, z] of LAVA_SEA)
      if (this.rng.next() < 0.22) {
        const a = this.rng.range(-9, 9),
          b = this.rng.range(-9, 9),
          v = this.rng.range(0.35, 1.7);
        if (Math.hypot(x - this.player.pos[0], z - this.player.pos[2]) < 60) this.water.fine.add(x + a, z + b, v, 1.6);
        this.water.coarse.add(x + a, z + b, v * 9, 6);
      }
  }

  award(n: number) {
    if (this.replaying || n <= 0) return;
    this.progress.score += Math.round(n);
  }
  private passTest(r: RegionId) {
    const p = this.progress;
    if (p.tests[r]) return;
    p.tests[r] = true;
    this.events.push({ type: 'testDone', region: r });
  }
  open(r: RegionId) {
    const p = this.progress;
    if (p.unlocked.includes(r)) return;
    p.unlocked.push(r);
    this.opening[r] = this.t;
    this.events.push({ type: 'unlock', region: r });
  }
  /** True while the title screen rides by itself: nothing it does may count for the player. */
  demo = false;
  private rules(dt: number) {
    if (this.demo) return;
    const P = this.player,
      p = this.progress,
      T = this.tricks,
      ev = this.events,
      t = this.t;
    p.time += dt;
    for (const e of T.out)
      if (e.kind === 'bank' && e.total) {
        if (this.run?.kind === 'stunt' && this.run.state === 'go') this.run.stunt += e.total;
        this.award(e.total);
        p.bestCombo = Math.max(p.bestCombo, e.total);
        const real = T.lastTricks.filter(k => k !== 'air' && k !== 'clean' && k !== 'near' && k !== 'drift');
        if (real.length >= 3) this.passTest('storm');
      }
    if (T.cleanFlip && T.cleanAir >= 2) this.passTest('cinder');
    if (T.surfT >= 8) this.passTest('frost');
    if (goldRegions(p).length >= 6) this.passTest('sky');
    // slalom: cross each gate line between its buoys, in order, without touching one
    const S = this.slalom,
      o = P.hullOrigin();
    for (let i = 0; i < 12; i++)
      for (const s of [-1, 1]) {
        const d = Math.hypot(o[0] - (SLALOM[i].x + s * SLALOM[i].w), o[2] - SLALOM[i].z);
        const k = i * 2 + (s > 0 ? 1 : 0);
        this.buoyBob[k] *= 0.985;
        if (d < 1.02 && Math.abs(o[1]) < 1.6) {
          if (this.buoyBob[k] < 0.5) {
            this.buoyBob[k] = 1;
            if (S.idx > 0) {
              S.idx = 0;
              ev.push({ type: 'slalomFail', why: 'touched a buoy' });
            }
          }
        }
      }
    {
      const n = S.idx < 12 ? SLALOM[S.idx] : null,
        pz = o[2] - P.vel[2] * dt;
      if (n && P.riderOn && (pz - n.z) * (o[2] - n.z) <= 0 && pz !== o[2] && Math.abs(o[0] - n.x) < 40) {
        if (Math.abs(o[0] - n.x) < n.w && o[1] < 2.5) {
          S.idx++;
          S.t = t;
          ev.push({ type: 'gate', n: S.idx, of: 12, what: 'slalom' });
          if (S.idx === 12) {
            this.passTest('mangrove');
            this.award(400);
            S.idx = 0;
          }
        } else if (S.idx > 0) {
          S.idx = 0;
          ev.push({ type: 'slalomFail', why: 'missed a gate' });
        }
      }
      if (S.idx > 0 && (t - S.t > 14 || !P.riderOn)) {
        S.idx = 0;
        ev.push({ type: 'slalomFail', why: 'run abandoned' });
      }
    }
    {
      const dx = o[0] - TRAP.x,
        dz = o[2] - TRAP.z,
        along = Math.abs(dx * Math.sin(TRAP.yaw) - dz * Math.cos(TRAP.yaw)),
        side = Math.abs(dx * Math.cos(TRAP.yaw) + dz * Math.sin(TRAP.yaw)),
        ins = along < TRAP.len / 2 && side < TRAP.w;
      if (ins) this.trapV = Math.max(this.trapIn ? this.trapV : 0, Math.hypot(P.vel[0], P.vel[2]));
      else if (this.trapIn && this.trapV > 8) {
        const k = this.trapV * 3.6;
        ev.push({ type: 'trap', kmh: k, ok: k >= 130 });
        if (k >= 130) {
          this.passTest('neon');
          this.award(300);
        }
      }
      this.trapIn = ins;
    }
    for (const q of this.pickups)
      if (q.region === this.region && this.tick % 2 === 0) {
        const f = p.found[q.region];
        if (f?.includes(q.id)) continue;
        if (Math.hypot(q.x - o[0], (q.y - o[1]) * 0.8, q.z - o[2]) < 2.6) {
          (p.found[q.region] ??= []).push(q.id);
          const n = p.found[q.region].length,
            k = medalKey(q.region, 'hunt');
          p.medals[k] = Math.max(p.medals[k] ?? 0, n >= 10 ? 3 : n >= 7 ? 2 : n >= 4 ? 1 : 0) as Medal;
          this.award(250);
          ev.push({ type: 'pickup', region: q.region, n, of: 10 });
        }
      }
    for (const r of REGIONS) if (canOpen(p, r.id) && !this.locked('cove')) this.open(r.id);
    for (const id in this.opening) {
      const g = this.gates[id as RegionId];
      if (g?.on && t - this.opening[id] > 3.2) {
        g.on = false;
        this.water.fine.refresh(g.x, g.z, 40);
        this.water.coarse.refresh(g.x, g.z, 60);
        this.water.coarse.add(g.x, g.z, 60, 9);
      }
    }
    this.syncGates();
    if (this.run) this.stepRun(this.run, dt);
  }
  trapV = 0;
  private syncGates() {
    if (this.tick % 30) return;
    for (const id of REGION_IDS) {
      const g = this.gates[id];
      if (g) {
        const want = this.locked(id) || (this.opening[id] !== undefined && this.t - this.opening[id] <= 3.2 && this.t >= this.opening[id]);
        if (g.on !== want) {
          g.on = want;
          this.water.fine.refresh(g.x, g.z, 40);
          this.water.coarse.refresh(g.x, g.z, 60);
        }
      }
    }
    const sky = this.tracks.byId('skycircuit');
    const o = this.locked('sky') ? 0 : 1;
    for (let i = 0; i < 120; i++) sky.solid[i] = o;
  }
  private stepRun(r: Run, dt: number) {
    const P = this.player,
      path = this.paths[r.region],
      p = this.progress,
      ev = this.events;
    if (r.state === 'count') {
      const a = Math.ceil(r.count);
      r.count -= dt;
      const b = Math.ceil(r.count);
      if (b !== a && b >= 0 && b < 4) ev.push({ type: 'count', n: b });
      const k = r.idx * 3;
      P.vel[0] *= 0.94;
      P.vel[2] *= 0.94;
      void k;
      if (r.count <= 0) {
        r.state = 'go';
        for (const a2 of this.ais) a2.hold = false;
      }
      return;
    }
    if (r.state === 'done') return;
    r.t += dt;
    if (r.kind === 'stunt') {
      const L = 75;
      if (r.t >= L && !this.tricks.combo.active && !P.airborne) {
        const s = r.stunt,
          th = path.course.stunt;
        this.finish(r, s >= th[2] ? 3 : s >= th[1] ? 2 : s >= th[0] ? 1 : 0, s);
      } else if (r.t > L + 15) {
        this.finish(
          r,
          r.stunt >= path.course.stunt[2] ? 3 : r.stunt >= path.course.stunt[1] ? 2 : r.stunt >= path.course.stunt[0] ? 1 : 0,
          r.stunt,
        );
      }
      return;
    }
    const i0 = r.idx,
      i1 = AiRider.advance(path, i0, P.pos, P.trackId, P.trackI);
    if (P.riderOn && i1 !== i0) {
      let g = path.gates[r.gate % path.gates.length];
      const st = path.course.closed ? this.startIndex(path) : 2;
      const ahead = (x: number) => (x - i0 + path.n) % path.n;
      const limit = path.gates.length;
      let adv = i1;
      const step = ahead(i1);
      if (step < path.n / 2) {
        let guard = 0;
        while (guard++ < 3 && ahead(g) <= step && ahead(g) > 0) {
          const q = g * 3,
            tol = path.track[g] >= 0 ? 12 : 17;
          if (Math.hypot(path.p[q] - P.pos[0], path.p[q + 2] - P.pos[2]) > tol + (this.t - this.wipedAt < 9 ? 26 : 8)) {
            adv = i0;
            break;
          }
          r.gate++;
          ev.push({ type: 'gate', n: ((r.gate - 1 - r.gate0) % limit) + 1, of: limit, what: 'race' });
          g = path.gates[r.gate % limit];
        }
        r.idx = adv;
        if (adv !== i0 && path.course.closed && ahead(st) <= step && ahead(st) > 0 && r.t > 5) {
          r.lap++;
          r.times.push(r.t);
          ev.push({ type: 'lap', n: r.lap, time: r.t });
        }
        if (!path.course.closed && adv >= path.n - 6) r.lap++;
      }
    }
    if (r.kind === 'race') this.racing(r, dt);
    if (r.lap >= path.course.laps) {
      if (r.kind === 'race') this.finish(r, r.place === 1 ? 3 : r.place === 2 ? 2 : r.place === 3 ? 1 : 0, 0);
      else {
        const [b, s, g] = path.course.par;
        this.finish(r, r.t <= g ? 3 : r.t <= s ? 2 : r.t <= b ? 1 : 0, 0);
      }
    }
  }
  private finish(r: Run, medal: Medal, score: number) {
    const p = this.progress,
      k = medalKey(r.region, r.kind);
    r.state = 'done';
    const old = p.medals[k] ?? 0,
      val = r.kind === 'stunt' ? score : r.t,
      bk = p.best[k],
      best = bk === undefined || (r.kind === 'stunt' ? val > bk : val < bk);
    if (best) p.best[k] = val;
    const tier = REGION_IDS.indexOf(r.region) + 1;
    if (r.kind === 'race') (p.lost ??= {})[r.region] = medal === 3 ? 0 : (p.lost[r.region] ?? 0) + 1;
    if (medal > old) {
      p.medals[k] = medal;
      this.award((medal - old) * 900 * tier);
    }
    this.award(300 * tier);
    this.events.push({
      type: 'finish',
      kind: r.kind,
      region: r.region,
      time: r.t,
      place: r.place,
      medal,
      best,
      score,
      order: r.kind === 'race' ? this.standings(r) : [],
    });
  }

  snapshot() {
    return {
      tick: this.tick,
      seed: this.seed,
      rng: this.rng.s.slice(),
      ocean: this.water.ocean.snapshot(),
      fine: this.water.fine.snapshot(),
      coarse: this.water.coarse.snapshot(),
      hs: [this.hsRaw, this.surfHs],
      weather: this.weather.snapshot(),
      crafts: this.crafts.map(c => ({ s: c.snapshot(), g: c.ghostly, spec: c.spec })),
      ais: this.ais.map(a => a.snapshot()),
      aiPath: this.aiRegion,
      floes: structuredClone(this.floes.map(f => ({ p: f.p, q: f.q, v: f.v, w: f.w }))),
      boats: this.boats.map(b => [b.y, b.pitch]),
      calves: structuredClone(this.calves),
      nextCalve: this.nextCalve,
      rag: { on: this.rag.on, t: this.rag.t, p: this.rag.p.slice(), o: this.rag.o.slice() },
      run: structuredClone(this.run),
      region: this.region,
      stuck: { ...this.stuck },
      wipedAt: this.wipedAt,
      safe: structuredClone(this.safe),
      tricks: this.tricks.snapshot(),
      autopilot: this.autopilot,
      auto: this.autoAi?.snapshot(),
    };
  }
  restore(s: ReturnType<World['snapshot']>) {
    this.tick = s.tick;
    this.seed = s.seed;
    this.rng.s.set(s.rng);
    this.water.ocean.restore(s.ocean);
    this.water.fine.restore(s.fine);
    this.water.coarse.restore(s.coarse);
    this.hsRaw = s.hs[0];
    this.surfHs = s.hs[1];
    this.weather.restore(s.weather);
    s.crafts.forEach((c, i) => {
      this.crafts[i].spec = c.spec;
      this.crafts[i].restore(c.s);
      this.crafts[i].ghostly = c.g;
    });
    this.aiRegion = s.aiPath;
    s.ais.forEach((a, i) => {
      if (this.aiRegion !== 'sea') this.ais[i].path = this.paths[this.aiRegion];
      this.ais[i].restore(a);
    });
    s.floes.forEach((f, i) => Object.assign(this.floes[i], structuredClone(f)));
    s.boats.forEach((b, i) => {
      this.boats[i].y = b[0];
      this.boats[i].pitch = b[1];
    });
    this.calves = structuredClone(s.calves);
    this.nextCalve = s.nextCalve;
    this.rag.on = s.rag.on;
    this.rag.t = s.rag.t;
    this.rag.p.set(s.rag.p);
    this.rag.o.set(s.rag.o);
    this.run = structuredClone(s.run);
    this.region = s.region;
    this.stuck = { ...s.stuck };
    this.wipedAt = s.wipedAt;
    this.safe = structuredClone(s.safe);
    this.tricks = new TrickTracker();
    this.tricks.restore(s.tricks);
    this.events.length = 0;
    this.sea();
  }
}
export const LAVA_SEA: [number, number][] = [
  [1901, -227],
  [1999, -703],
  [1627, -267],
];
/** Supports: one every 22 m or so wherever the deck is upright and nothing lies beneath. Blender builds the same list. */
export function pylons(set: TrackSet, map: WorldMap, paths: Path[] = []) {
  const lanes: [number, number][] = [];
  for (const t of set.tracks) for (let d = 0; d < 90; d += 5) lanes.push([t.p[0] - t.t[0] * d, t.p[2] - t.t[2] * d]);
  for (const p of paths) for (let i = 0; i < p.n; i += 3) if (p.track[i] < 0) lanes.push([p.p[i * 3], p.p[i * 3 + 2]]);
  const out: { x: number; z: number; top: number; bottom: number; track: string }[] = [],
    tmp: number[] = [];
  for (const t of set.tracks)
    for (let i = 20; i < t.n - 4; i += 44) {
      const k = i * 3,
        x = t.p[k],
        y = t.p[k + 1],
        z = t.p[k + 2];
      const uy = t.u[k + 1],
        sl = (Math.abs(t.t[k + 1]) + Math.abs(t.r[k + 1])) / Math.max(uy, 0.1);
      if (y < 1.6 || uy < 0.6 || !t.solid[i]) continue;
      let clear = true;
      for (const o of set.tracks)
        for (let j = 0; j < o.n && clear; j += 3) {
          if (o === t && Math.abs(j - i) < 24) continue;
          const q = j * 3;
          if (o.p[q + 1] < y - 1.5 && o.p[q + 1] > -3 && Math.hypot(o.p[q] - x, o.p[q + 2] - z) < o.w[j] + 2.2) clear = false;
        }
      if (!clear || lanes.some(l => Math.hypot(l[0] - x, l[1] - z) < 9)) continue;
      out.push({ x, z, top: y - 0.62 / uy - 0.75 * sl - 0.1, bottom: Math.min(map.ground(x, z), y - 2) - 1, track: t.id });
    }
  void tmp;
  return out;
}
function makePickups(map: WorldMap, tracks: TrackSet, paths: Record<RegionId, Path>, solid: (x: number, z: number) => boolean): Pickup[] {
  /** Bearings, of 16, along which there is room to ride up to the spot, or to hop, dive onto it and come back up. */
  const runs = (x: number, z: number, deep: number) => {
    let n = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8,
        s = Math.sin(a),
        c = Math.cos(a);
      let ok = true;
      for (let d = -34; d <= 16 && ok; d += 2)
        ok =
          map.ground(x + s * d, z - c * d) < -deep &&
          !solid(x + s * d, z - c * d) &&
          !solid(x + s * d - c * 1.5, z - c * d - s * 1.5) &&
          !solid(x + s * d + c * 1.5, z - c * d + s * 1.5);
      if (ok) n++;
    }
    return n;
  };
  const out: Pickup[] = [];
  for (const r of REGIONS) {
    const R = new Rng(r.r * 131 + r.x);
    let id = 0;
    const far = (x: number, z: number, d: number) => out.every(o => Math.hypot(o.x - x, o.z - z) > d),
      t = tracks.tracks.find(q => q.def.region === r.id)!; // two above the stunt track's exit and crest, three on the seabed, five tucked away near land
    const e = t.lap >= 0 ? t.marks.gap : t.n - 1;
    for (const [k, up] of [
      [e, 1],
      [Math.floor(t.n * 0.55), 0],
    ] as const) {
      const s = up ? 13 : 0;
      /* on the arc a craft flies from the lip at 30 m/s */ out.push({
        region: r.id,
        id: id++,
        x: t.p[k * 3] + t.t[k * 3] * s + t.u[k * 3] * 1.3,
        y:
          t.p[k * 3 + 1] + (up ? (s * t.t[k * 3 + 1]) / Math.max(0.3, Math.hypot(t.t[k * 3], t.t[k * 3 + 2])) - 0.3 : t.u[k * 3 + 1] * 1.2),
        z: t.p[k * 3 + 2] + t.t[k * 3 + 2] * s + t.u[k * 3 + 2] * 1.3,
        under: false,
      });
    }
    let g = 0;
    while (id < 10 && g++ < 9000) {
      const a = R.range(0, 6.283),
        d = Math.sqrt(R.next()) * (r.id === 'sky' ? 330 : r.r * 0.84),
        x = r.x + Math.sin(a) * d,
        z = r.z + Math.cos(a) * d,
        dep = -map.ground(x, z),
        under = id < 5;
      if (under ? dep < 3.4 || dep > (g > 3000 ? 16 : 7) : dep < 1.2 || dep > 14) continue;
      if (!far(x, z, 45) || solid(x, z) || runs(x, z, under ? 3.1 : 1) < 3) continue;
      const P = paths[r.id];
      let m = 1e9;
      for (let i = 0; i < P.n; i += 6) if (P.p[i * 3 + 1] < 3) m = Math.min(m, Math.hypot(P.p[i * 3] - x, P.p[i * 3 + 2] - z));
      if (m < (g > 5000 ? 8 : 18)) continue;
      out.push({ region: r.id, id: id++, x, y: under ? Math.max(1.1 - dep, -4.8) : 0.8, z, under });
    }
    while (id < 10) {
      const P = paths[r.id],
        i = Math.floor(R.range(0.1, 0.9) * P.n);
      out.push({
        region: r.id,
        id: id++,
        x: P.p[i * 3] + R.range(-9, 9),
        y: P.p[i * 3 + 1] + 1,
        z: P.p[i * 3 + 2] + R.range(-9, 9),
        under: false,
      });
    }
  }
  return out;
}
void sat;
