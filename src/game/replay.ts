// The last 30 seconds, kept as a rolling set of full snapshots plus every input since. Playing it back re-runs the physics.
import type { Input } from '../sim/craft.ts';
import type { World } from '../sim/world.ts';
import { newProgress, type Progress } from '../sim/progress.ts';
type Snap = ReturnType<World['snapshot']>;
const EVERY = 720,
  KEEP = 6;
interface Key {
  tick: number;
  s: Snap;
  open: string[];
  opening: Record<string, number>;
  bob: Float32Array;
}
export class Replay {
  private keys: Key[] = [];
  private log: { t: number; i: Input }[] = [];
  private live: (Key & { progress: Progress }) | null = null;
  playing = false;
  from = 0;
  to = 0;
  private key(W: World): Key {
    return { tick: W.tick, s: W.snapshot(), open: [...W.progress.unlocked], opening: { ...W.opening }, bob: W.buoyBob.slice() };
  }
  /** Call before each live tick. */
  record(W: World, i: Input) {
    const last = this.keys[this.keys.length - 1];
    if (last && W.tick < last.tick) this.clear();
    if (!last || W.tick - last.tick >= EVERY) {
      this.keys.push(this.key(W));
      if (this.keys.length > KEEP) {
        this.keys.shift();
        const t = this.keys[0].tick;
        let n = 0;
        while (n < this.log.length && this.log[n].t < t) n++;
        this.log.splice(0, n);
      }
    }
    this.log.push({ t: W.tick, i: { ...i } });
  }
  /** Teleports and event starts break continuity, so recording restarts there. */
  clear() {
    this.keys = [];
    this.log = [];
  }
  get seconds() {
    return this.keys.length ? (this.log.length ? this.log[this.log.length - 1].t - this.keys[0].tick : 0) / 120 : 0;
  }
  start(W: World): boolean {
    if (this.seconds < 2) return false;
    this.live = { ...this.key(W), progress: W.progress };
    this.playing = true;
    this.to = W.tick;
    const want = Math.max(this.keys[0].tick, this.to - 3600);
    this.from = want;
    W.replaying = true;
    this.seek(W, want);
    return true;
  }
  seek(W: World, tick: number) {
    let k = this.keys[0];
    for (const q of this.keys) if (q.tick <= tick) k = q;
    W.progress = { ...newProgress(), ...structuredClone(this.live!.progress), unlocked: [...k.open] as Progress['unlocked'] };
    W.opening = { ...k.opening };
    W.restore(k.s);
    W.buoyBob.set(k.bob);
    while (W.tick < tick) this.tick(W);
  }
  tick(W: World) {
    const e = this.log[W.tick - this.log[0].t];
    W.step(e?.i ?? { throttle: 0, brake: 0, steer: 0, leanX: 0, leanY: 0, jump: false, boost: false, grab: 0 });
  }
  get(W: World) {
    return (W.tick - this.from) / Math.max(1, this.to - this.from);
  }
  stop(W: World) {
    if (!this.live) return;
    W.progress = this.live.progress;
    W.opening = { ...this.live.opening };
    W.restore(this.live.s);
    W.buoyBob.set(this.live.bob);
    W.replaying = false;
    this.playing = false;
    this.live = null;
  }
}
