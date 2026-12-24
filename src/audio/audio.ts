// Sound follows the simulation: engine from pump and load, slaps from real impacts, wind from air speed, surf from the distance to the beach.
import engineUrl from './engine.worklet.js?url';
import type { Game } from '../game/game.ts';
import type { World, GameEvent } from '../sim/world.ts';
import type { RegionId } from '../sim/worlddef.ts';
import { TRACKS } from '../sim/worlddef.ts';
import { clamp, qrot, sat, type V3 } from '../core/math.ts';
import { Band, STYLE } from './music.ts';
import { noise, reverb, rnd, type Buf } from './synth.ts';
interface Bed {
  src: AudioBufferSourceNode;
  g: GainNode;
  f: BiquadFilterNode;
  p: StereoPannerNode;
}
export class Audio {
  c: AudioContext | null = null;
  private master!: GainNode;
  private mus!: GainNode;
  private sfx!: GainNode;
  private amb!: GainNode;
  private comp!: DynamicsCompressorNode;
  private under!: BiquadFilterNode;
  private rv!: GainNode;
  band!: Band;
  private n0!: Buf;
  private n1!: Buf;
  private n2!: Buf;
  private eng: { n: AudioWorkletNode; p: StereoPannerNode; f: BiquadFilterNode }[] = [];
  private bed: Record<string, Bed> = {};
  private vol = [0.8, 0.6, 0.9];
  private ducked = false;
  private pace = 1;
  private song = 'title';
  private slapCd = 0;
  private amT = 1;
  private pingT = 0;
  private thunder = 0;
  private flash = 0;
  private surfK = 0;
  private shoreT = 0;
  private shore = 0;
  private shorePan = 0;
  private lastLv = 0;
  private rpm = [1300, 1300, 1300, 1300];
  private lastDist = [0, 0, 0, 0];
  private cam: V3 = [0, 0, 0];
  private right: V3 = [1, 0, 0];
  muted = false;
  private boat = 0;
  /** Browsers allow sound only after a gesture; every key, button and click ends up here. */
  wake() {
    if (this.c) {
      if (this.c.state === 'suspended' && !document.hidden) void this.c.resume();
      return;
    }
    const c = (this.c = new AudioContext({ latencyHint: 'interactive' }));
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.ratio.value = 5;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.16;
    this.master = c.createGain();
    this.master.gain.value = this.vol[0];
    this.under = c.createBiquadFilter();
    this.under.type = 'lowpass';
    this.under.frequency.value = 20000;
    this.under.connect(this.comp).connect(this.master).connect(c.destination);
    this.mus = c.createGain();
    this.sfx = c.createGain();
    this.amb = c.createGain();
    for (const g of [this.mus, this.sfx]) g.connect(this.under);
    this.amb.connect(this.sfx);
    this.mus.gain.value = this.vol[1] * 0.55;
    this.sfx.gain.value = this.vol[2];
    const cv = c.createConvolver();
    cv.buffer = reverb(c, 2.4, 0);
    this.rv = c.createGain();
    this.rv.gain.value = 0.5;
    this.rv.connect(cv).connect(this.sfx);
    this.n0 = noise(c, 3, 0);
    this.n1 = noise(c, 5, 1);
    this.n2 = noise(c, 6, 2);
    const bed = (k: string, b: Buf, type: BiquadFilterType, f: number, q: number, to: AudioNode = this.sfx, rate = 1) => {
      const src = c.createBufferSource(),
        g = c.createGain(),
        fl = c.createBiquadFilter(),
        p = c.createStereoPanner();
      src.buffer = b;
      src.loop = true;
      src.playbackRate.value = rate;
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      g.gain.value = 0;
      src.connect(fl).connect(g).connect(p).connect(to);
      src.start(0, rnd() * 2);
      this.bed[k] = { src, g, f: fl, p };
    };
    bed('wind', this.n1, 'bandpass', 500, 0.5);
    bed('whistle', this.n1, 'bandpass', 1500, 5);
    bed('rush', this.n1, 'lowpass', 1600, 0.4);
    bed('hiss', this.n0, 'highpass', 3600, 0.3);
    bed('surf', this.n1, 'lowpass', 700, 0.3);
    bed('foam', this.n0, 'bandpass', 2600, 0.4);
    bed('swell', this.n2, 'lowpass', 220, 0.4);
    bed('rain', this.n0, 'highpass', 1900, 0.2, this.amb);
    bed('rainlow', this.n1, 'lowpass', 900, 0.2, this.amb);
    bed('breaker', this.n2, 'lowpass', 480, 0.5);
    bed('air', this.n1, 'bandpass', 380, 0.7, this.amb);
    bed('tone', this.n2, 'bandpass', 110, 9, this.amb);
    bed('insects', this.n0, 'bandpass', 5200, 14, this.amb);
    bed('deep', this.n2, 'lowpass', 90, 0.8, this.amb);
    this.band = new Band(c, this.mus);
    void this.band.build();
    void c.audioWorklet
      .addModule(engineUrl)
      .then(() => {
        for (let i = 0; i < 4; i++) {
          const n = new AudioWorkletNode(c, 'engine', { numberOfInputs: 0, outputChannelCount: [1] }),
            p = c.createStereoPanner(),
            f = c.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.value = 16000;
          n.connect(f).connect(p).connect(this.sfx);
          this.eng.push({ n, p, f });
        }
      })
      .catch(e => console.warn('engine sound', e));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void c.suspend();
      else void c.resume();
    });
  }
  volumes(m: number, mu: number, s: number) {
    this.vol = [m, mu, s];
    if (!this.c) return;
    const t = this.c.currentTime;
    this.master.gain.setTargetAtTime(m, t, 0.03);
    this.mus.gain.setTargetAtTime(mu * 0.55, t, 0.03);
    this.sfx.gain.setTargetAtTime(s * (this.ducked ? 0.12 : 1), t, 0.05);
  }
  music(n: string) {
    this.song = n;
  }
  duck(b: boolean) {
    this.ducked = b;
    this.volumes(...(this.vol as [number, number, number]));
  }
  // --- one-shots
  private burst(o: {
    b?: Buf;
    f: number;
    f2?: number;
    q?: number;
    type?: BiquadFilterType;
    v: number;
    a?: number;
    d: number;
    pan?: number;
    at?: number;
    rev?: number;
    to?: AudioNode;
  }) {
    const c = this.c;
    if (!c || o.v < 0.002) return;
    const t = c.currentTime + (o.at ?? 0),
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain(),
      p = c.createStereoPanner();
    s.buffer = o.b ?? this.n1;
    f.type = o.type ?? 'lowpass';
    f.Q.value = o.q ?? 0.5;
    f.frequency.setValueAtTime(o.f, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.v, t + (o.a ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0005, t + (o.a ?? 0.003) + o.d);
    p.pan.value = clamp(o.pan ?? 0, -1, 1);
    s.connect(f)
      .connect(g)
      .connect(p)
      .connect(o.to ?? this.sfx);
    if (o.rev) {
      const r = c.createGain();
      r.gain.value = o.rev;
      p.connect(r).connect(this.rv);
    }
    s.start(t, rnd() * 2);
    s.stop(t + o.d + (o.a ?? 0) + 0.05);
  }
  private tone(o: {
    f: number;
    f2?: number;
    type?: OscillatorType;
    v: number;
    a?: number;
    d: number;
    pan?: number;
    at?: number;
    fm?: number;
    fi?: number;
    rev?: number;
    to?: AudioNode;
  }) {
    const c = this.c;
    if (!c || o.v < 0.001) return;
    const t = c.currentTime + (o.at ?? 0),
      s = c.createOscillator(),
      g = c.createGain(),
      p = c.createStereoPanner(),
      a = o.a ?? 0.004;
    s.type = o.type ?? 'sine';
    s.frequency.setValueAtTime(o.f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + o.d);
    if (o.fm) {
      const m = c.createOscillator(),
        mg = c.createGain();
      m.frequency.value = o.fm;
      mg.gain.value = o.fi ?? 100;
      m.connect(mg).connect(s.frequency);
      m.start(t);
      m.stop(t + a + o.d);
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0004, t + a + o.d);
    p.pan.value = clamp(o.pan ?? 0, -1, 1);
    s.connect(g)
      .connect(p)
      .connect(o.to ?? this.sfx);
    if (o.rev) {
      const r = c.createGain();
      r.gain.value = o.rev;
      p.connect(r).connect(this.rv);
    }
    s.start(t);
    s.stop(t + a + o.d + 0.05);
  }
  private at(p: V3, ref = 9): { v: number; pan: number; d: number } {
    const d: V3 = [p[0] - this.cam[0], p[1] - this.cam[1], p[2] - this.cam[2]],
      l = Math.hypot(...d) || 1;
    return {
      v: ref / (ref + l),
      pan: clamp(((d[0] * this.right[0] + d[1] * this.right[1] + d[2] * this.right[2]) / l) * 0.8, -1, 1),
      d: l,
    };
  }
  ui(k: 'move' | 'ok' | 'shot') {
    if (!this.c) return;
    if (k === 'move') this.tone({ f: 620, f2: 700, v: 0.05, d: 0.05, type: 'triangle' });
    else if (k === 'ok') {
      this.tone({ f: 520, f2: 780, v: 0.1, d: 0.09, type: 'triangle' });
      this.burst({ f: 3000, type: 'highpass', v: 0.04, d: 0.04 });
    } else {
      this.burst({ f: 2600, type: 'highpass', v: 0.3, d: 0.04 });
      this.burst({ f: 1800, type: 'highpass', v: 0.25, d: 0.06, at: 0.09 });
    }
  }
  /** Called once per physics tick: contact sounds come straight from craft events. */
  tick(W: World) {
    if (!this.c) return;
    this.slapCd -= 1 / 120;
    for (const c of W.crafts) {
      if (c.ghostly) continue;
      for (const e of c.events) {
        const a = this.at(e.pos, c.id ? 9 : 14),
          v = a.v;
        switch (e.type) {
          case 'land': {
            const k = sat(e.v / 14);
            this.burst({ f: 900 + 2600 * k, f2: 220, v: v * (0.25 + 0.75 * k), d: 0.32 + 0.4 * k, pan: a.pan });
            this.tone({ f: 95 + 30 * k, f2: 38, v: v * 0.9 * k, d: 0.24, pan: a.pan });
            this.burst({ b: this.n0, f: 2400, type: 'highpass', v: v * 0.35 * k, a: 0.05, d: 0.9 * k + 0.2, pan: a.pan });
            break;
          }
          case 'slam':
            if (this.slapCd < 0 || c.id) {
              const k = sat(e.v / 9);
              if (!c.id) this.slapCd = 0.09;
              this.burst({ f: 500 + 1500 * k, f2: 180, v: v * (0.12 + 0.6 * k), d: 0.14 + 0.1 * k, pan: a.pan });
              this.tone({ f: 120, f2: 55, v: v * 0.45 * k, d: 0.1, pan: a.pan });
            }
            break;
          case 'hit': {
            const k = sat(e.v / 12);
            this.burst({ f: 1600, f2: 300, v: v * (0.3 + 0.7 * k), d: 0.2, pan: a.pan, rev: 0.25 });
            this.tone({ f: 170, f2: 70, type: 'triangle', v: v * 0.8 * k + 0.05, d: 0.16, pan: a.pan });
            break;
          }
          case 'wipeout':
            this.burst({ b: this.n0, f: 5000, f2: 500, v: v * 0.8, a: 0.02, d: 1.3, pan: a.pan, rev: 0.2 });
            this.tone({ f: 80, f2: 32, v: v * 0.9, d: 0.5 });
            if (!c.id) this.band.sting('fail');
            break;
          case 'booster':
            this.burst({ f: 500, f2: 5200, type: 'bandpass', q: 1.6, v: v * 0.55, a: 0.12, d: 0.5, pan: a.pan });
            if (!c.id) this.tone({ f: 180, f2: 720, type: 'sawtooth', v: 0.09, d: 0.4 });
            break;
          case 'jump':
            this.burst({ f: 700, f2: 1900, type: 'bandpass', v: v * 0.3, d: 0.18, pan: a.pan });
            break;
          case 'remount':
            this.burst({ f: 800, f2: 300, v: v * 0.3, d: 0.25 });
            break;
        }
      }
    }
    for (const e of W.tricks.out) {
      if (e.kind === 'trick' && e.trick) {
        const n = W.tricks.combo.items.length;
        const f = 440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, n)] / 12);
        this.tone({ f, v: 0.12, d: 0.22, type: 'triangle', rev: 0.4 });
        this.tone({ f: f * 2, v: 0.05, d: 0.3, at: 0.05, rev: 0.4 });
      } else if (e.kind === 'bank' && (e.total ?? 0) > 200) {
        [0, 4, 7, 12].forEach((s, i) => this.tone({ f: 523 * 2 ** (s / 12), v: 0.1, d: 0.35, at: i * 0.055, type: 'triangle', rev: 0.5 }));
      }
    }
  }
  event(e: GameEvent) {
    if (!this.c) return;
    switch (e.type) {
      case 'count':
        this.tone({ f: e.n ? 440 : 880, v: 0.22, d: e.n ? 0.18 : 0.6, type: 'square', rev: 0.3 });
        break;
      case 'gate':
        this.tone({ f: 660 + 30 * Math.min(12, e.n), f2: 990 + 40 * Math.min(12, e.n), v: 0.13, d: 0.14, type: 'triangle', rev: 0.3 });
        break;
      case 'place':
        if (e.up)
          [0, 7].forEach((q, i) => this.tone({ f: 587 * 2 ** (q / 12), v: 0.13, d: 0.22, at: i * 0.07, type: 'triangle', rev: 0.4 }));
        else this.tone({ f: 330, f2: 247, v: 0.1, d: 0.22, type: 'triangle', rev: 0.3 });
        break;
      case 'pickup':
        [0, 7, 12, 19].forEach((s, i) => this.tone({ f: 880 * 2 ** (s / 12), v: 0.12, d: 0.5, at: i * 0.07, rev: 0.7 }));
        break;
      case 'testDone':
        this.band.sting('open');
        break;
      case 'finish':
        this.crowd(e.medal ? 1 : 0.4);
        this.band.sting(e.medal ? 'medal' : 'fail');
        break;
      case 'lap':
        this.tone({ f: 990, v: 0.14, d: 0.3, type: 'triangle', rev: 0.4 });
        break;
      case 'slalomFail':
        this.tone({ f: 220, f2: 150, v: 0.16, d: 0.3, type: 'square' });
        break;
      case 'trap':
        if (e.ok) this.crowd(0.7);
        this.tone({ f: 1400, f2: 500, v: 0.14, d: 0.4, type: 'sawtooth' });
        break;
      case 'calve':
        this.burst({ b: this.n2, f: 900, f2: 60, v: 0.7, d: 1.6, rev: 0.6 });
        this.burst({ b: this.n0, f: 2400, f2: 600, type: 'bandpass', v: 0.3, d: 0.12, rev: 0.6 });
        this.burst({ b: this.n1, f: 700, v: 0.35, a: 0.7, d: 2.2, at: 0.9 });
        break;
    }
  }
  private crowd(k: number) {
    for (let i = 0; i < 22 * k; i++)
      this.tone({
        f: 330 + rnd() * 420,
        f2: 420 + rnd() * 460,
        type: 'sawtooth',
        v: 0.012 * k,
        a: 0.15,
        d: 0.8 + rnd() * 1.2,
        at: rnd() * 0.5,
        pan: rnd() * 1.6 - 0.8,
        fm: 5 + rnd() * 3,
        fi: 16,
        rev: 0.5,
      });
    this.burst({ b: this.n1, f: 1300, type: 'bandpass', q: 0.8, v: 0.3 * k, a: 0.2, d: 2.4, rev: 0.4 });
  }
  /** Time stretches at the top of a jump: the air goes out of the sound. */
  hang() {
    this.burst({ b: this.n1, f: 2600, f2: 180, v: 0.22, a: 0.02, d: 0.9, rev: 0.5 });
    this.tone({ f: 92, f2: 41, type: 'sine', v: 0.32, a: 0.02, d: 1.0, rev: 0.3 });
  }
  opening(r: RegionId) {
    if (!this.c) return;
    this.band.sting('open');
    if (r === 'storm') {
      this.burst({ b: this.n2, f: 700, f2: 60, v: 0.9, d: 4, rev: 0.7 });
      return;
    }
    this.burst({ b: this.n2, f: 180, v: 0.9, a: 0.4, d: 5 });
    this.tone({ f: 70, f2: 48, type: 'sawtooth', v: 0.12, a: 0.3, d: 4.5, fm: 11, fi: 9, rev: 0.4 });
    this.burst({ b: this.n1, f: 900, v: 0.4, a: 1.2, d: 4 });
    if (r === 'cinder' || r === 'frost')
      for (let i = 0; i < 9; i++)
        this.burst({ b: this.n1, f: 1800, f2: 200, v: 0.35, d: 0.3, at: 0.3 + i * 0.35 + rnd() * 0.2, pan: rnd() - 0.5, rev: 0.6 });
  }

  // --- ambience: small events placed around the listener, different in every region
  private ambient(r: RegionId | 'sea', day: number, W: World) {
    const p = rnd() * 1.8 - 0.9,
      A = this.amb,
      far = 0.3 + rnd() * 0.7;
    switch (r) {
      case 'cove':
      case 'sky':
      case 'sea':
        if (day > 0.2 && rnd() < 0.65) this.gull(p, 0.05 * far * (r === 'sea' ? 0.6 : 1));
        else if (r === 'cove') {
          const f = 1150 + rnd() * 500;
          for (let i = 0; i < 2 + rnd() * 4; i++)
            this.tone({ f, v: 0.018 * far, d: 0.5, at: i * (0.16 + rnd() * 0.12), pan: p, to: A, rev: 0.4 });
        } else if (r === 'sky')
          this.tone({ f: 330 * 2 ** ((Math.floor(rnd() * 3) * 7) / 12), v: 0.02, a: 1.2, d: 2.5, pan: p, to: A, rev: 1 });
        return;
      case 'mangrove': {
        const k = rnd();
        if (k < 0.4) {
          const f = 1700 + rnd() * 1700,
            n = 2 + Math.floor(rnd() * 5);
          for (let i = 0; i < n; i++)
            this.tone({
              f: f * (1 + 0.12 * (i % 2)),
              f2: f * (0.75 + rnd() * 0.5),
              v: 0.03 * far,
              a: 0.01,
              d: 0.1 + rnd() * 0.1,
              at: i * 0.15,
              pan: p,
              to: A,
              rev: 0.8,
            });
        } else if (k < 0.75)
          for (let i = 0; i < 5; i++)
            this.tone({
              f: 210 + rnd() * 30,
              fm: 38,
              fi: 90,
              type: 'triangle',
              v: 0.05 * far,
              d: 0.09,
              at: i * 0.19,
              pan: p,
              to: A,
              rev: 0.4,
            });
        else this.tone({ f: 900, f2: 420, fm: 26, fi: 220, v: 0.03 * far, a: 0.08, d: 0.7, pan: p, to: A, rev: 1 });
        return;
      }
      case 'neon': {
        const k = rnd();
        if (k < 0.3) this.tone({ f: 116, type: 'sawtooth', v: 0.05 * far, a: 0.25, d: 1.8, pan: p, to: A, rev: 0.8 });
        else if (k < 0.6)
          this.tone({ f: 420, f2: 760, type: 'triangle', v: 0.012, a: 0.4, d: 2.6, fm: 0.7, fi: 160, pan: p, to: A, rev: 0.9 });
        else if (k < 0.8)
          for (let i = 0; i < 4; i++) this.tone({ f: 1046, type: 'square', v: 0.006, d: 0.2, at: i * 0.45, pan: p, to: A, rev: 0.4 });
        else this.burst({ b: this.n2, f: 1400, f2: 200, v: 0.12 * far, d: 0.25, pan: p, to: A, rev: 0.8 });
        return;
      }
      case 'cinder': {
        this.burst({ b: this.n2, f: 160 + rnd() * 200, f2: 50, v: 0.35 * far, a: 0.05, d: 1.4 + rnd(), pan: p, to: A, rev: 0.4 });
        if (rnd() < 0.6)
          this.burst({ b: this.n0, f: 3200, f2: 1500, type: 'bandpass', q: 0.8, v: 0.06 * far, a: 0.2, d: 1.6, pan: -p, to: A });
        return;
      }
      case 'storm': {
        const k = rnd();
        if (k < 0.55)
          this.tone({
            f: 95 + rnd() * 70,
            f2: 70 + rnd() * 90,
            type: 'sawtooth',
            v: 0.045 * far,
            a: 0.4,
            d: 1.7,
            fm: 23,
            fi: 26,
            pan: p,
            to: A,
            rev: 1,
          });
        else for (let i = 0; i < 3; i++) this.tone({ f: 520 + rnd() * 30, v: 0.03 * far, d: 1.6, at: i * 1.1, pan: p, to: A, rev: 0.7 });
        return;
      }
      case 'frost': {
        const k = rnd();
        if (k < 0.55) {
          const f = 500 + rnd() * 1600;
          this.tone({ f: f * 2.2, f2: f, v: 0.045 * far, a: 0.001, d: 0.35, pan: p, to: A, rev: 1 });
        } else if (k < 0.85)
          this.burst({ b: this.n1, f: 2400, f2: 700, type: 'bandpass', q: 3, v: 0.12 * far, d: 0.1, pan: p, to: A, rev: 1 });
        else this.tone({ f: 240, f2: 130, type: 'sawtooth', v: 0.03, a: 0.3, d: 1.3, fm: 31, fi: 40, pan: p, to: A, rev: 0.8 });
        return;
      }
    }
    void W;
  }
  private gull(p: number, v: number) {
    const f = 1250 + rnd() * 350,
      n = 2 + Math.floor(rnd() * 4);
    for (let i = 0; i < n; i++)
      this.tone({
        f: f * 1.25,
        f2: f * 0.8,
        fm: 62,
        fi: 130,
        type: 'triangle',
        v,
        a: 0.03,
        d: 0.22 + rnd() * 0.12,
        at: i * 0.34,
        pan: p,
        to: this.amb,
        rev: 0.4,
      });
  }

  frame(dt: number, G: Game) {
    const c = this.c;
    if (!c || c.state !== 'running') return;
    const W = G.W,
      P = W.player,
      t = c.currentTime,
      S = (a: AudioParam, v: number, k = 0.06) => a.setTargetAtTime(v, t, k);
    const pace = G.mode === 'ride' ? G.pace : 1;
    if (!this.uw && Math.abs(pace - this.pace) > 0.004)
      this.under.frequency.setTargetAtTime(Math.max(800, 20000 * sat((pace - 0.3) / 0.65) ** 2), t, 0.05); // slow motion dulls the sound
    this.pace = pace;
    this.cam = G.cam.p;
    this.right = qrot(G.cam.q, [1, 0, 0]);
    const pause = ['pause', 'board', 'map', 'settings', 'photo'].includes(G.mode),
      sel = G.mode === 'select',
      live = !pause && !sel,
      sl = G.mode === 'replay' ? (G.repPlay ? G.slow : 0) : G.pace;
    // engines
    this.eng.forEach((E, i) => {
      const q = W.crafts[i],
        act = q && !q.ghostly && live && (i === 0 || !!W.run);
      let g = 0;
      if (q && act) {
        const a = this.at(q.pos, i ? 7 : 12),
          dry = q.intakeWet ? 0 : 1;
        const tgt =
          Math.min(8300, 1300 + q.thr * (dry ? 6900 : 3300 + 2700 * sat(q.speed / 38)) + (q.boosting ? 800 : 0)) *
          (1 + ((q.id * 0.031) % 0.05));
        this.rpm[i] += (tgt - this.rpm[i]) * (1 - Math.exp(-dt * (dry ? 7 : 4.5)));
        const vr = (a.d - this.lastDist[i]) / Math.max(dt, 0.004);
        this.lastDist[i] = a.d;
        const dop = i === 0 && a.d < 14 ? 1 : clamp(1 - vr / 340, 0.82, 1.2);
        g = a.v * (i ? 0.8 : 0.52) * (0.45 + 0.55 * q.thr) * (q.riderOn ? 1 : 0.6);
        S(E.n.parameters.get('rpm')!, this.rpm[i] * dop * (sl || 1), 0.02);
        S(E.n.parameters.get('load')!, q.intakeWet ? sat(q.thr * 0.5 + q.load * 0.6) : 0.1);
        S(E.n.parameters.get('wet')!, sat(q.wet * 2));
        S(E.n.parameters.get('air')!, q.airborne ? 1 : 0, 0.04);
        S(E.p.pan, i ? a.pan : a.pan * 0.4);
        S(E.f.frequency, 900 + 15000 * Math.exp(-a.d / 60));
      }
      S(E.n.parameters.get('gain')!, sl ? g : 0, 0.05);
    });
    // air and water over the hull
    const wv = W.env.wind,
      rel = Math.hypot(P.vel[0] - wv[0], P.vel[1], P.vel[2] - wv[2]),
      sp = P.speed,
      B = this.bed,
      lv = live && sl ? 1 : 0,
      amb = sel || G.mode === 'title' ? 0.7 : 1;
    const w = sat(rel / 45);
    S(B.wind.g.gain, lv * (0.02 + 0.55 * w * w));
    S(B.wind.f.frequency, 260 + 900 * w);
    S(B.whistle.g.gain, lv * 0.05 * sat((rel - 24) / 20));
    S(B.whistle.f.frequency, 1100 + 26 * rel);
    const wetK = P.onTrack ? 0.35 : sat(P.wet * 4);
    S(B.rush.g.gain, lv * wetK * sat(sp / 30) * 0.42);
    S(B.rush.f.frequency, 500 + 70 * sp);
    S(B.hiss.g.gain, lv * wetK * (0.13 * sat((sp - 6) / 28) + 0.2 * sat(Math.abs(P.slip) * 2) * sat(sp / 16)));
    // surf by the distance to the nearest beach, sampled in rings around the listener
    if ((this.shoreT -= dt) < 0) {
      this.shoreT = 0.3;
      let best = 400,
        px = 0;
      for (let r = 12; r < 400 && best === 400; r *= 1.5)
        for (let a = 0; a < 10; a++) {
          const an = (a / 10) * 6.2832,
            x = this.cam[0] + Math.sin(an) * r,
            z = this.cam[2] - Math.cos(an) * r;
          if (W.map.ground(x, z) > -0.3) {
            best = r;
            px = Math.sin(an) * this.right[0] - Math.cos(an) * this.right[2];
            break;
          }
        }
      this.shore += (best - this.shore) * 0.5;
      this.shorePan += (px * 0.7 - this.shorePan) * 0.5;
    }
    const hs = W.water.hs ?? 0.5;
    this.surfK += dt;
    const br = 0.62 + 0.38 * Math.sin(this.surfK * 0.72) * Math.sin(this.surfK * 0.31 + 1),
      near = 26 / (26 + this.shore);
    S(B.surf.g.gain, amb * near * (0.7 + 0.7 * sat(hs / 1.5)) * br, 0.25);
    S(B.surf.p.pan, this.shorePan, 0.3);
    S(B.foam.g.gain, amb * near * near * (0.3 + 0.3 * sat(hs)) * (1.6 - br), 0.25);
    S(B.foam.p.pan, this.shorePan, 0.3);
    S(B.swell.g.gain, amb * (0.025 + 0.32 * sat(hs / 3)), 0.3);
    S(B.breaker.g.gain, lv * sat(P.brk) * 0.9, 0.15);
    // weather
    const k = W.weather.sky,
      r = W.region;
    S(B.rain.g.gain, amb * k.rain * 0.17, 0.4);
    S(B.rainlow.g.gain, amb * k.rain * 0.2, 0.4);
    const gale = sat((W.weather.speed - 7) / 13);
    S(B.air.g.gain, amb * (0.03 + 0.42 * gale) * (r === 'mangrove' ? 0.5 : 1), 0.4);
    S(B.air.f.frequency, 240 + 26 * W.weather.speed, 0.4);
    if (W.weather.flash > 0.45 && this.flash <= 0.45 && this.thunder <= 0) {
      this.thunder = 5;
      const d = 0.5 + rnd() * 2.2;
      this.burst({ b: this.n2, f: 1500, f2: 70, v: 1.1 / (0.6 + d * 0.6), a: 0.02, d: 4.5, at: d, rev: 0.8 });
      this.burst({ b: this.n1, f: 3000, f2: 300, v: 0.4 / (0.4 + d), d: 0.4, at: d, rev: 0.8 });
    }
    this.flash = W.weather.flash;
    this.thunder -= dt;
    const day = sat((Math.sin(((W.weather.hour - 6) / 12) * Math.PI) + 0.1) * 3);
    S(B.insects.g.gain, amb * (r === 'mangrove' ? 0.45 + 0.3 * (1 - day) : r === 'cove' ? 0.1 + 0.25 * (1 - day) : 0), 0.8);
    S(B.insects.f.frequency, 4700 + 500 * Math.sin(this.surfK * 7), 0.05);
    S(B.tone.g.gain, amb * (r === 'neon' ? 0.55 : 0), 0.8);
    S(B.deep.g.gain, amb * (r === 'cinder' ? 0.3 : r === 'neon' ? 0.2 : r === 'storm' ? 0.24 : 0), 0.8);
    if ((this.amT -= dt) < 0 && !pause) {
      this.amT = (r === 'mangrove' ? 0.8 : r === 'cinder' ? 1.2 : 2.2) * (0.5 + rnd() * 1.3);
      this.ambient(r, day, W);
    }
    // ferries and trawlers rumble when close
    let bg = 0,
      bp = 0;
    for (const b of W.boats) {
      if (b.def.kind === 'dinghy') continue;
      const a = this.at([b.x, 2, b.z], 16);
      if (a.v > bg) {
        bg = a.v;
        bp = a.pan;
      }
    }
    if (bg > 0.16 && (this.boat -= dt) < 0) {
      this.boat = 0.11;
      this.tone({ f: 44, f2: 38, type: 'triangle', v: 0.32 * (bg - 0.14), d: 0.12, pan: bp, to: this.amb });
    }
    // token ping: faster as you close in
    if (G.hunt && live) {
      this.pingT -= dt;
      if (this.pingT <= 0) {
        let bd = 1e9,
          b: V3 | null = null;
        for (const q of W.pickups)
          if (q.region === G.hunt && !G.p.found[q.region]?.includes(q.id)) {
            const d = Math.hypot(q.x - P.pos[0], (q.y - P.pos[1]) * 1.5, q.z - P.pos[2]);
            if (d < bd) {
              bd = d;
              b = [q.x, q.y, q.z];
            }
          }
        if (b) {
          const a = this.at(b, 60);
          this.tone({ f: 1320 + 500 * sat(1 - bd / 80), v: 0.06 + 0.08 * a.v, d: 0.18, pan: a.pan, rev: 0.6 });
          this.pingT = clamp(bd / 130, 0.14, 2.4);
        } else this.pingT = 1;
      }
    }
    // the band
    this.volNow(G.R.underDepth > 0);
    const C = W.tricks.combo;
    let L = pause ? 0.6 : sel ? 1.3 : G.mode === 'title' ? 2.4 : 0.5 + 0.9 * sat(sp / 26) + (W.run?.state === 'go' ? 0.6 : 0);
    if (C.active && G.mode === 'ride') L = Math.max(L, 1.4) + Math.min(2.4, 0.6 * C.distinct + 0.12 * C.items.length);
    if (G.film) L = 2.6;
    this.lastLv = L;
    this.band.set(this.song === 'title' ? STYLE.title : (STYLE[r] ?? STYLE.sea));
    this.band.tick(L);
    void TRACKS;
  }
  private uw = false;
  private volNow(u: boolean) {
    if (u === this.uw) return;
    this.uw = u;
    const t = this.c!.currentTime;
    this.under.frequency.setTargetAtTime(u ? 420 : 20000, t, u ? 0.03 : 0.12);
    if (u) this.burst({ b: this.n1, f: 700, f2: 180, v: 0.4, d: 0.5 });
    else this.burst({ b: this.n0, f: 3500, type: 'highpass', v: 0.2, d: 0.5 });
  }
}
