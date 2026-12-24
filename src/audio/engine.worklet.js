// A three-cylinder four-stroke and its jet pump, sample by sample. Parameters come from the craft's real pump speed and load.
class Engine extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return ['rpm', 'load', 'wet', 'air', 'gain'].map((name, i) => ({
      name,
      defaultValue: i ? 0 : 1300,
      minValue: 0,
      maxValue: 12000,
      automationRate: 'k-rate',
    }));
  }
  constructor() {
    super();
    this.p = 0;
    this.w = 0;
    this.env = 0;
    this.n = 0;
    this.r = [0, 0, 0, 0, 0, 0];
    this.lp = 0;
    this.lp2 = 0;
    this.hp = 0;
    this.seed = 1234567;
    this.cut = 0;
    this.rpm = 1300;
    this.load = 0;
    this.wet = 1;
    this.air = 0;
    this.g = 0;
    this.amp = [1, 0.86, 0.94];
    this.cyl = 0;
    this.bub = 0;
  }
  noise() {
    this.seed = (this.seed * 1664525 + 1013904223) | 0;
    return this.seed / 2147483648;
  }
  process(_, out, par) {
    const o = out[0][0],
      N = o.length,
      k = 1 / N,
      sr = sampleRate;
    const t = { rpm: par.rpm[0], load: par.load[0], wet: par.wet[0], air: par.air[0], g: par.gain[0] };
    const d = {
      rpm: (t.rpm - this.rpm) * k,
      load: (t.load - this.load) * k,
      wet: (t.wet - this.wet) * k,
      air: (t.air - this.air) * k,
      g: (t.g - this.g) * k,
    };
    const r = this.r;
    if (t.g < 1e-4 && this.g < 1e-4) {
      o.fill(0);
      this.rpm = t.rpm;
      return true;
    }
    for (let i = 0; i < N; i++) {
      this.rpm += d.rpm;
      this.load += d.load;
      this.wet += d.wet;
      this.air += d.air;
      this.g += d.g;
      const rev = this.rpm / 60,
        fire = rev * 1.5;
      this.p += fire / sr;
      if (this.p >= 1) {
        this.p -= 1;
        this.cyl = (this.cyl + 1) % 3;
        const miss = this.rpm > 8150 && this.noise() > -0.1 ? 0.1 : 1;
        this.env = this.amp[this.cyl] * miss * (0.55 + 0.45 * this.load) * (0.93 + 0.07 * this.noise());
      }
      const n = this.noise(),
        w = this.p; // exhaust pulse: a sharp push and a longer pull, plus turbulence riding on it
      const pulse =
        this.env * (Math.exp(-w * 7) * Math.sin(Math.PI * Math.min(1, w * 3.2)) * 1.6 - 0.42 * Math.exp(-w * 2.2)) +
        n * this.env * Math.exp(-w * 5) * (0.12 + 0.3 * this.load);
      const f1 = 105 + this.rpm * 0.012,
        f2 = 390 + this.load * 160,
        f3 = 1450;
      let s = 0;
      const res = (j, f, q, g) => {
        const c = 2 * Math.sin((Math.PI * f) / sr);
        r[j] += c * r[j + 1];
        const hi = pulse - r[j] - q * r[j + 1];
        r[j + 1] += c * hi;
        s += r[j + 1] * g;
      };
      res(0, f1, 0.34, 1.15);
      res(2, f2, 0.42, 0.62);
      res(4, f3, 0.7, 0.2 + 0.3 * this.air);
      // the exhaust leaves under water while the hull is down: dull and bubbling; in the air it opens up
      const open = 0.05 + 0.35 * this.air + 0.16 * this.load + this.rpm * 0.000012;
      this.bub += (this.noise() - this.bub) * 0.006;
      const gur = 1 + this.wet * this.bub * 5 * (1 - this.rpm / 11000);
      this.lp += (s * gur - this.lp) * open;
      this.lp2 += (this.lp - this.lp2) * Math.min(1, open * 1.7);
      // impeller whine and the rush of water through the stator
      this.w += (rev * 4) / sr;
      if (this.w >= 1) this.w -= 1;
      const wh =
        (Math.sin(this.w * 6.2832) + 0.4 * Math.sin(this.w * 12.566)) * 0.05 * Math.min(1, this.rpm / 6000) * (0.4 + 0.6 * this.load);
      this.n += (n - this.n) * 0.22;
      const rush = (n - this.n) * 0.05 * this.load * (1 - this.air);
      const y = this.lp2 * 1.5 + wh + rush;
      this.hp += (y - this.hp) * 0.004;
      o[i] = Math.tanh((y - this.hp) * 1.5) * this.g;
    }
    return true;
  }
}
registerProcessor('engine', Engine);
