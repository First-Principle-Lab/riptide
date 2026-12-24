// Samples built from arithmetic at start-up: noise beds, drums, plucked strings. Nothing is downloaded.
export type Buf = AudioBuffer;
const S = (c: BaseAudioContext, sec: number, ch = 1) => c.createBuffer(ch, Math.ceil(sec * c.sampleRate), c.sampleRate);
let sd = 99173;
export const rnd = () => {
  sd = (Math.imul(sd, 1664525) + 1013904223) | 0;
  return (sd >>> 0) / 4294967296;
};
const nz = () => rnd() * 2 - 1;
/** Looping noise; tilt 0 = white, 1 = pink, 2 = brown. The ends are cross-faded so the loop is silent. */
export function noise(c: BaseAudioContext, sec: number, tilt: number): Buf {
  const b = S(c, sec, 2),
    n = b.length,
    f = Math.floor(0.25 * c.sampleRate);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k),
      t = new Float32Array(n + f);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      br = 0;
    for (let i = 0; i < t.length; i++) {
      const w = nz();
      if (tilt === 0) t[i] = w * 0.5;
      else if (tilt === 1) {
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        t[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
      } else {
        br = br * 0.995 + w * 0.06;
        t[i] = br;
      }
    }
    for (let i = 0; i < n; i++) d[i] = i < f ? t[i] * Math.sqrt(i / f) + t[n + i] * Math.sqrt(1 - i / f) : t[i];
  }
  return b;
}
export function reverb(c: BaseAudioContext, sec: number, spring: number): Buf {
  const b = S(c, sec, 2);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k),
      n = d.length;
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      lp += (nz() - lp) * (0.75 - 0.6 * t);
      d[i] = lp * Math.pow(1 - t, 3.2) * 0.5;
    } // a spring tank: dispersive chirps repeating every 37 ms
    if (spring)
      for (let e = 0; e < 9; e++) {
        const o = Math.floor((0.031 + e * (0.037 + k * 0.0016)) * c.sampleRate),
          L = Math.floor(0.03 * c.sampleRate);
        for (let i = 0; i < L && o + i < n; i++) {
          const t = i / L;
          d[o + i] +=
            Math.sin(90 * Math.pow(1 - t, 1.8) + e) * Math.sin(Math.PI * t) * 0.35 * spring * Math.pow(0.72, e) * (e & 1 ? -1 : 1);
        }
      }
  }
  return b;
}
/** Karplus-Strong string. bright 0..1, decay seconds. */
export function pluck(c: BaseAudioContext, f: number, sec: number, bright: number, drive: number): Buf {
  const b = S(c, sec),
    d = b.getChannelData(0),
    sr = c.sampleRate,
    P = sr / f - 0.5,
    N = Math.floor(P),
    fr = P - N,
    l = new Float32Array(N + 1);
  let lp = 0;
  for (let i = 0; i <= N; i++) {
    lp += (nz() - lp) * (0.25 + 0.75 * bright);
    l[i] = lp;
  }
  const pick = Math.max(1, Math.floor(N * 0.13)),
    q = l.slice();
  for (let i = 0; i <= N; i++) l[i] = q[i] - q[(i + pick) % (N + 1)];
  let p = 0,
    y1 = 0;
  const g = Math.pow(0.001, 1 / (f * sec * 0.9));
  for (let i = 0; i < d.length; i++) {
    const a = l[p],
      nx = l[(p + 1) % (N + 1)],
      v = a * (1 - fr) + nx * fr;
    const o = (v * (0.5 + 0.5 * bright) + y1 * (0.5 - 0.5 * bright)) * g;
    y1 = v;
    l[p] = o;
    p = (p + 1) % (N + 1);
    d[i] = Math.tanh(v * drive) * Math.min(1, (d.length - i) / 2000);
  }
  return b;
}
export type Drum = 'kick' | 'snare' | 'hat' | 'open' | 'tom' | 'tomL' | 'crash' | 'clap' | 'shaker';
export function drum(c: BaseAudioContext, k: Drum): Buf {
  const L: Record<Drum, number> = {
    kick: 0.4,
    snare: 0.32,
    hat: 0.07,
    open: 0.4,
    tom: 0.45,
    tomL: 0.55,
    crash: 1.9,
    clap: 0.3,
    shaker: 0.09,
  };
  const b = S(c, L[k]),
    d = b.getChannelData(0),
    sr = c.sampleRate;
  let ph = 0,
    lp = 0,
    h1 = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr,
      w = nz();
    lp += (w - lp) * 0.35;
    const hp = w - lp;
    h1 += (hp - h1) * 0.6;
    let v = 0;
    switch (k) {
      case 'kick':
        ph += (46 + 150 * Math.exp(-t * 34)) / sr;
        v = Math.sin(ph * 6.2832) * Math.exp(-t * 8.5) * 1.1 + hp * Math.exp(-t * 260) * 0.5;
        break;
      case 'snare':
        ph += (188 + 60 * Math.exp(-t * 60)) / sr;
        v = Math.sin(ph * 6.2832) * Math.exp(-t * 19) * 0.5 + (w * 0.55 + hp * 0.5) * Math.exp(-t * 14) * 0.62;
        break;
      case 'hat':
        v = hp * Math.exp(-t * 62) * 0.55;
        break;
      case 'open':
        v = hp * Math.exp(-t * 11) * 0.42;
        break;
      case 'shaker':
        v = hp * Math.sin(Math.PI * Math.min(1, t / 0.08)) * 0.32;
        break;
      case 'tom':
      case 'tomL':
        ph += ((k === 'tom' ? 128 : 84) * (1 + 0.55 * Math.exp(-t * 22))) / sr;
        v = Math.sin(ph * 6.2832) * Math.exp(-t * 7.5) * 0.9 + lp * Math.exp(-t * 60) * 0.5;
        break;
      case 'crash':
        v = (hp * 0.6 + Math.sin(t * 6.2832 * 3170) * w * 0.4) * Math.exp(-t * 2.6) * 0.42;
        break;
      case 'clap':
        v = w * (Math.exp(-((t % 0.011) * 190)) * (t < 0.033 ? 1 : 0) + Math.exp(-t * 17) * 0.55) * 0.55;
        break;
    }
    d[i] = Math.tanh(v * 1.25) * Math.min(1, (d.length - i) / 300);
  }
  return b;
}
