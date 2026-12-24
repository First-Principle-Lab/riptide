// The new player's hands: looks at where the craft is, returns the keys to hold. Shared by the browser run and the headless tuner.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const rot = (q, v) => {
  const [x, y, z, w] = q,
    t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
  return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]];
};
const turn = (s, x, z, k = 2.2) => {
  const f = rot(s.q, [0, 0, -1]);
  return wrap(Math.atan2(x - s.p[0], -(z - s.p[2])) - Math.atan2(f[0], -f[2])) * k + s.w[1] * 0.35;
};
const K = { x: -120, z: 1470, yaw: -0.5 },
  sx = Math.sin(K.yaw),
  cz = -Math.cos(K.yaw),
  off = (a, l) => [K.x + sx * a - cz * l, K.z + cz * a + sx * l]; // metres along, metres right of the kicker
const SL = Array.from({ length: 12 }, (_, i) => [i ? (i % 2 ? 1 : -1) * 6 : 0, 1180 - i * 50]);
export const newBot = () => ({ stage: 'jump', leg: 0, jumps: 0, was: false, runs: 0, slow: 0, back: 0, say: () => {}, shot: () => {} });
/** s: p q w v air airT trk on rx score test idx t */
export function decide(s, m) {
  const k = new Set(),
    sp = Math.hypot(s.v[0], s.v[2]),
    near = (q, r) => Math.hypot(s.p[0] - q[0], s.p[2] - q[1]) < r,
    go = (q, gain = 2.6) => {
      const e = turn(s, q[0], q[1], gain);
      if (e > 0.25) k.add('KeyD');
      else if (e < -0.25) k.add('KeyA');
      return e;
    };
  if (m.stage === 'jump' && s.score >= 5000 && !s.air && !s.trk) {
    m.stage = 'slalom';
    m.leg = 0;
    m.say(`score ${s.score}, off to the slalom`);
  }
  // stuck against something: back off for a moment
  if (s.t < m.back) {
    k.add('KeyS');
    k.add('KeyD');
    return k;
  }
  if (sp < 2.5 && !s.air) {
    m.slow ||= s.t;
    if (s.t - m.slow > 3.5) {
      m.slow = 0;
      m.back = s.t + 2.5;
    }
  } else m.slow = 0;
  if (m.stage === 'jump') {
    const al = (s.p[0] - K.x) * sx + (s.p[2] - K.z) * cz,
      lat = -(s.p[0] - K.x) * cz + (s.p[2] - K.z) * sx;
    if (s.trk) m.was = true;
    if (m.was && !s.trk && s.wet < 0.02) {
      const left = 6.283 - 0.12 - s.rx,
        y = Math.max(0, s.p[1] - 0.5),
        tl = (s.v[1] + Math.sqrt(s.v[1] ** 2 + 19.62 * y)) / 9.81,
        r = rot([-s.q[0], -s.q[1], -s.q[2], s.q[3]], s.w)[0],
        pitch = Math.asin(clamp(rot(s.q, [0, 0, -1])[1], -1, 1));
      const u = left > 1.3 ? (left / Math.max(0.3, tl - 0.7) - r) * 1.6 : (Math.atan2(s.v[1] * 0.45, 24) - pitch) * 1.6 - r * 0.75;
      if (u > 0.3) k.add('ArrowDown');
      else if (u < -0.3) k.add('ArrowUp');
      k.add('KeyW');
      if (s.airT > 0.3 && s.airT < 1.3) k.add(['KeyQ', 'KeyE', 'KeyZ'][m.jumps % 3]);
      if (s.airT > 0.9) m.shot('jump');
      return k;
    }
    if (m.was && !s.trk) {
      m.was = false;
      m.jumps++;
      m.leg = 1;
      m.say(`jump ${m.jumps} landed, score ${s.score}`);
    }
    k.add('KeyW');
    if (m.leg === 0 && (al > 3 || (al > -30 && Math.abs(lat) > 7))) m.leg = 1; // missed it: go round
    if (m.leg === 1) {
      const q = off(-10, 55);
      go(q);
      if (near(q, 24)) m.leg = 2;
    } else if (m.leg === 2) {
      const q = off(-95, 30);
      go(q);
      if (near(q, 26)) m.leg = 3;
    } else if (m.leg === 3) {
      const q = off(-95, 0);
      go(q);
      if (sp > 14) k.delete('KeyW');
      if (near(q, 20)) m.leg = 0;
    } else {
      const e = go(al < -40 ? off(al + 32, 0) : off(al + 24, 0));
      if (al > -80 && Math.abs(e) < 0.7) k.add('ShiftLeft');
      if (Math.abs(e) > 1.7 && sp > 14) k.delete('KeyW');
    }
    return k;
  }
  if (m.leg === 0) {
    const d = Math.hypot(s.p[0], s.p[2] - 1245);
    go([0, 1245]);
    if (sp < (d < 60 ? 10 : 24)) k.add('KeyW');
    if (d < 14) {
      m.leg = 1;
      m.runs++;
      m.say(`slalom run ${m.runs}`);
    }
  } else {
    const [gx, gz] = SL[Math.min(s.idx, 11)],
      e = turn(s, gx - Math.sign(gx) * 2.2, gz - 1, 6);
    if (e > 0.3) k.add('KeyD');
    else if (e < -0.3) k.add('KeyA');
    if (sp < 11) k.add('KeyW');
    if (s.p[2] < gz - 8 && !s.test) {
      m.say(`missed gate ${s.idx + 1}, going round again`);
      m.leg = 0;
    }
    if (s.idx === 6) m.shot('slalom');
  }
  return k;
}
