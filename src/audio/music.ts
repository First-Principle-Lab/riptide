// The band: spring-reverb surf guitar, bass, drums, organ. It writes itself bar by bar and adds players as the combo grows.
import type { RegionId } from '../sim/worlddef.ts';
import { drum, pluck, reverb, rnd, type Buf, type Drum } from './synth.ts';
interface Style {
  bpm: number;
  root: number;
  scale: number[];
  prog: number[];
  beat: 'surf' | 'half' | 'four' | 'toms' | 'soft';
  lead: 'guitar' | 'bell' | 'synth';
  swing: number;
  color: number;
}
const HM = [0, 2, 3, 5, 7, 8, 11],
  PD = [0, 1, 4, 5, 7, 8, 10],
  MA = [0, 2, 4, 5, 7, 9, 11],
  MI = [0, 2, 3, 5, 7, 8, 10],
  MX = [0, 2, 4, 5, 7, 9, 10],
  DO = [0, 2, 3, 5, 7, 9, 10];
export const STYLE: Record<RegionId | 'sea' | 'title', Style> = {
  title: { bpm: 132, root: 40, scale: MX, prog: [0, 0, 3, 0, 4, 3, 0, 4], beat: 'surf', lead: 'guitar', swing: 0, color: 0.7 },
  cove: { bpm: 144, root: 40, scale: MX, prog: [0, 0, 3, 0, 4, 3, 0, 4], beat: 'surf', lead: 'guitar', swing: 0, color: 0.75 },
  sea: { bpm: 144, root: 40, scale: MX, prog: [0, 5, 3, 4], beat: 'surf', lead: 'guitar', swing: 0, color: 0.7 },
  mangrove: { bpm: 116, root: 43, scale: DO, prog: [0, 0, 3, 3, 0, 0, 6, 3], beat: 'half', lead: 'guitar', swing: 0.18, color: 0.45 },
  neon: { bpm: 124, root: 41, scale: MI, prog: [0, 0, 5, 6, 0, 0, 3, 4], beat: 'four', lead: 'synth', swing: 0, color: 0.6 },
  cinder: { bpm: 152, root: 38, scale: PD, prog: [0, 0, 1, 0, 0, 0, 6, 1], beat: 'toms', lead: 'guitar', swing: 0, color: 0.85 },
  storm: { bpm: 160, root: 36, scale: HM, prog: [0, 0, 5, 4, 0, 3, 5, 4], beat: 'toms', lead: 'guitar', swing: 0, color: 0.95 },
  frost: { bpm: 126, root: 45, scale: MI, prog: [0, 5, 2, 6, 0, 5, 3, 4], beat: 'half', lead: 'bell', swing: 0, color: 0.35 },
  sky: { bpm: 150, root: 42, scale: MA, prog: [0, 4, 5, 3, 0, 4, 3, 4], beat: 'surf', lead: 'synth', swing: 0, color: 0.8 },
};
export class Band {
  c: AudioContext;
  out: GainNode;
  private bus: Record<'drums' | 'perc' | 'bass' | 'rhythm' | 'lead' | 'pad', GainNode>;
  private dr = {} as Record<Drum, Buf>;
  private gt: { n: number; b: Buf }[] = [];
  private bs: { n: number; b: Buf }[] = [];
  private step = 0;
  private next = 0;
  style: Style = STYLE.title;
  private want: Style = STYLE.title;
  level = 0;
  private riff: number[] = [];
  private riffB: number[] = [];
  filt: BiquadFilterNode;
  private trem: GainNode;
  ready = false;
  constructor(c: AudioContext, out: AudioNode) {
    this.c = c;
    this.out = c.createGain();
    this.filt = c.createBiquadFilter();
    this.filt.type = 'lowpass';
    this.filt.frequency.value = 9000;
    this.out.connect(this.filt).connect(out);
    const sp = c.createConvolver();
    sp.buffer = reverb(c, 1.7, 1);
    const wet = c.createGain();
    wet.gain.value = 0.55;
    wet.connect(sp).connect(this.out);
    const g = (v: number, send = 0) => {
      const n = c.createGain();
      n.gain.value = v;
      n.connect(this.out);
      if (send) {
        const s = c.createGain();
        s.gain.value = send;
        n.connect(s).connect(wet);
      }
      return n;
    };
    this.bus = { drums: g(0, 0.12), perc: g(0, 0.1), bass: g(0), rhythm: g(0, 0.5), lead: g(0, 0.85), pad: g(0.3, 0.4) };
    this.trem = c.createGain();
    this.trem.connect(this.bus.rhythm);
    const lfo = c.createOscillator(),
      ld = c.createGain();
    lfo.frequency.value = 6.4;
    ld.gain.value = 0.28;
    lfo.connect(ld).connect(this.trem.gain);
    this.trem.gain.value = 0.72;
    lfo.start();
  }
  /** Rendering the strings takes a moment, so it is spread over several turns of the event loop. */
  async build() {
    const c = this.c,
      y = () => new Promise(r => setTimeout(r, 12));
    for (const k of ['kick', 'snare', 'hat', 'open', 'tom', 'tomL', 'crash', 'clap', 'shaker'] as Drum[]) {
      this.dr[k] = drum(c, k);
      await y();
    }
    for (let n = 40; n <= 88; n += 4) {
      this.gt.push({ n, b: pluck(c, 440 * 2 ** ((n - 69) / 12), 1.5, 0.9, 1.5) });
      await y();
    }
    for (let n = 28; n <= 52; n += 6) {
      this.bs.push({ n, b: pluck(c, 440 * 2 ** ((n - 69) / 12), 1.3, 0.35, 2.4) });
      await y();
    }
    this.ready = true;
  }
  set(s: Style) {
    this.want = s;
  }
  private hit(k: Drum, t: number, v: number, bus: 'drums' | 'perc' = 'drums', rate = 1) {
    const s = this.c.createBufferSource(),
      g = this.c.createGain();
    s.buffer = this.dr[k];
    s.playbackRate.value = rate * (0.985 + rnd() * 0.03);
    g.gain.value = v;
    s.connect(g).connect(this.bus[bus]);
    s.start(t);
  }
  private str(set: { n: number; b: Buf }[], n: number, t: number, len: number, v: number, to: AudioNode, slide = 0) {
    let q = set[0];
    for (const p of set) if (Math.abs(p.n - n) < Math.abs(q.n - n)) q = p;
    const s = this.c.createBufferSource(),
      g = this.c.createGain(),
      r = 2 ** ((n - q.n) / 12);
    s.buffer = q.b;
    if (slide) {
      s.playbackRate.setValueAtTime(r * 2 ** (slide / 12), t);
      s.playbackRate.exponentialRampToValueAtTime(r, t + 0.07);
    } else s.playbackRate.value = r;
    g.gain.setValueAtTime(v, t);
    g.gain.setTargetAtTime(0, t + len, 0.03);
    s.connect(g).connect(to);
    s.start(t);
    s.stop(t + len + 0.25);
  }
  private osc(type: OscillatorType, n: number, t: number, len: number, v: number, to: AudioNode, cut: number, det = 0) {
    const c = this.c,
      o = c.createOscillator(),
      g = c.createGain(),
      f = c.createBiquadFilter();
    o.type = type;
    o.frequency.value = 440 * 2 ** ((n - 69) / 12);
    o.detune.value = det;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cut, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(200, cut * 0.35), t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.008);
    g.gain.setTargetAtTime(0, t + len * 0.6, len * 0.22);
    o.connect(f).connect(g).connect(to);
    o.start(t);
    o.stop(t + len + 0.3);
  }
  private deg(d: number, oct = 0) {
    const s = this.style,
      n = s.scale.length,
      o = Math.floor(d / n);
    return s.root + s.scale[((d % n) + n) % n] + 12 * (o + oct);
  }
  private compose() {
    const r: number[] = [];
    let d = 7;
    for (let i = 0; i < 16; i++) {
      const strong = i % 4 === 0;
      if (strong) d = [7, 9, 11, 4][Math.floor(rnd() * 4)];
      else d += [-1, 1, -2, 2, 0, 1, -1][Math.floor(rnd() * 7)];
      d = Math.max(3, Math.min(14, d));
      r.push(rnd() < (strong ? 0.03 : 0.2) ? -99 : d);
    }
    return r;
  }
  /** level 0..4: how much of the band is playing. */
  tick(level: number) {
    if (!this.ready) return;
    const c = this.c,
      now = c.currentTime;
    this.level += (level - this.level) * 0.06;
    const L = this.level,
      set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, now, 0.25),
      on = (a: number) => Math.max(0, Math.min(1, L - a));
    set(this.bus.pad, 0.2 + 0.1 * (1 - on(2)));
    set(this.bus.perc, 0.4 * on(0.1));
    set(this.bus.bass, 0.52 * on(0.35));
    set(this.bus.drums, 0.62 * on(0.9));
    set(this.bus.rhythm, 0.34 * on(1.2));
    set(this.bus.lead, 0.4 * on(1.9));
    if (this.next < now - 0.4) {
      this.next = now + 0.08;
      this.step = 0;
    }
    while (this.next < now + 0.18) {
      this.play(this.step, this.next);
      this.next += 60 / this.style.bpm / 4;
      this.step++;
    }
  }
  private play(i: number, t0: number) {
    const s16 = i & 15,
      bar = Math.floor(i / 16);
    if (s16 === 0 && this.want !== this.style) {
      this.style = this.want;
      this.riff = [];
    }
    const S = this.style,
      six = 60 / S.bpm / 4,
      t = t0 + (s16 & 1 ? S.swing * six : 0);
    if (s16 === 0 && (bar % 8 === 0 || !this.riff.length)) {
      this.riff = this.compose();
      this.riffB = this.compose();
    }
    const ch = S.prog[bar % S.prog.length],
      L = this.level,
      fill = bar % 4 === 3 && s16 >= 12;
    // drums
    const K: Record<Style['beat'], [number[], number[], number[]]> = {
      surf: [
        [0, 6, 8],
        [4, 10, 12],
        [0, 2, 4, 6, 8, 10, 12, 14],
      ],
      half: [[0, 7, 10], [8], [0, 3, 4, 6, 8, 11, 12, 14]],
      four: [
        [0, 4, 8, 12],
        [4, 12],
        [2, 6, 10, 14],
      ],
      toms: [
        [0, 3, 6, 8, 11],
        [4, 12],
        [0, 4, 8, 12],
      ],
      soft: [[0, 8], [], [0, 4, 8, 12]],
    };
    const [kk, sn, hh] = K[S.beat];
    if (L > 0.9) {
      if (fill && L > 2) this.hit(s16 % 2 ? 'tom' : s16 === 12 ? 'snare' : 'tomL', t, 0.75);
      else {
        if (kk.includes(s16)) this.hit('kick', t, 0.95);
        if (sn.includes(s16)) this.hit(S.beat === 'four' ? 'clap' : 'snare', t, s16 === 10 ? 0.5 : 0.85);
        if (S.beat === 'toms' && s16 % 4 === 2) this.hit(s16 > 8 ? 'tomL' : 'tom', t, 0.5);
      }
      if (s16 === 0 && bar % 8 === 0 && L > 1.6) this.hit('crash', t, 0.7);
    }
    if (hh.includes(s16)) this.hit(s16 === 14 && bar % 2 ? 'open' : 'hat', t, s16 % 4 ? 0.34 : 0.55, 'perc');
    if (s16 % 2) this.hit('shaker', t, 0.3, 'perc');
    // bass walks the chord in eighths
    if (s16 % 2 === 0 && L > 0.3) {
      const w = S.beat === 'half' ? [0, -9, -9, 4, 0, -9, 2, -9] : S.beat === 'four' ? [0, 0, 7, 0, 0, 0, 7, 4] : [0, 0, 2, 4, 0, 0, 4, 2],
        d = w[s16 / 2];
      if (d > -5) this.str(this.bs, this.deg(ch + d, S.root > 41 ? -1 : 0), t, six * 1.8, 0.95, this.bus.bass);
    }
    // rhythm: chopped chords; the synth regions add an arpeggio
    if (L > 1.1) {
      const pat = S.beat === 'half' ? [3, 6, 11, 14] : [2, 6, 7, 10, 14];
      if (pat.includes(s16)) for (const k of [0, 2, 4]) this.str(this.gt, this.deg(ch + k, 1), t + k * 0.004, six * 0.8, 0.34, this.trem);
      if (S.lead === 'synth' && L > 1.5)
        this.osc(
          'sawtooth',
          this.deg(ch + [0, 2, 4, 7, 4, 2, 7, 9][s16 % 8], 2),
          t,
          six * 0.9,
          0.09,
          this.bus.rhythm,
          900 + 2600 * Math.min(1, L / 4),
        );
    }
    // lead: tremolo-picked when the combo is hot
    const r = (bar % 4 < 2 ? this.riff : this.riffB)[s16];
    if (L > 1.8 && r > -50) {
      const hot = L > 3.1;
      if (hot || s16 % 2 === 0) {
        const n = this.deg(r + (r % 7 === ch % 7 ? 0 : 0) + (ch > 3 ? ch - 7 : ch), 2 - (S.root > 44 ? 1 : 0));
        if (S.lead === 'bell') {
          this.osc('sine', n + 12, t, 0.9, 0.2, this.bus.lead, 9000);
          this.osc('sine', n + 31, t, 0.3, 0.05, this.bus.lead, 9000);
        } else if (S.lead === 'synth') {
          this.osc('square', n, t, six * 1.7, 0.1, this.bus.lead, 3800, 5);
          this.osc('sawtooth', n, t, six * 1.7, 0.1, this.bus.lead, 4200, -6);
        } else this.str(this.gt, n, t, six * (hot ? 0.95 : 1.9), hot ? 0.62 : 0.8, this.bus.lead, s16 === 0 && bar % 2 === 0 ? -2 : 0);
      }
    }
    // organ bed
    if (s16 === 0) {
      const len = six * 16;
      for (const k of [0, 2, 4]) {
        this.osc('triangle', this.deg(ch + k, 1), t, len, 0.13, this.bus.pad, 700 + 1600 * S.color);
        this.osc('sine', this.deg(ch + k, 2), t, len, 0.05, this.bus.pad, 3000);
      }
    }
  }
  sting(kind: 'medal' | 'open' | 'fail') {
    if (!this.ready) return;
    const t = this.c.currentTime + 0.03,
      S = this.style;
    if (kind === 'fail') {
      [4, 2, 0].forEach((d, i) => this.str(this.gt, this.deg(d, 1), t + i * 0.13, 0.35, 0.9, this.out));
      return;
    }
    const l = kind === 'medal' ? [0, 2, 4, 7, 9, 11, 14] : [0, 4, 7, 9, 11, 14, 16, 18];
    l.forEach((d, i) => this.str(this.gt, this.deg(d, 1), t + i * 0.085, 0.6, 0.6, this.out, i === 0 ? -3 : 0));
    this.hit('crash', t + l.length * 0.085, 0.9);
    for (const k of [0, 2, 4, 7]) this.str(this.gt, this.deg(k, 2), t + l.length * 0.085, 1.3, 0.5, this.out);
  }
}
