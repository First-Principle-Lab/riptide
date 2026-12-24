// A rider that finds its way by water from anywhere to a given place. Used headless (travel.test.ts) and, as source text, inside the real page (soak.mjs),
// so makeRider must not refer to anything outside itself.
/** W: the world, solid(x, z): is there a wall here, goals: name -> {x, z}. Returns steer(goal, seconds): the input for now. */
export function makeRider(W, solid, goals) {
  const C = 16,
    N = 300,
    o = (-N * C) / 2,
    free = new Uint8Array(N * N),
    cost = new Float32Array(N * N),
    F = {};
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let f = 1;
      for (const a of [3, 8, 13])
        for (const b of [3, 8, 13]) {
          const x = o + i * C + a,
            z = o + j * C + b;
          if (W.map.ground(x, z) > -1.1 || solid(x, z)) f = 0;
        }
      free[j * N + i] = f;
    }
  for (let j = 2; j < N - 2; j++)
    for (let i = 2; i < N - 2; i++) {
      let n = 0;
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) if (!free[(j + b) * N + i + a]) n += Math.max(Math.abs(a), Math.abs(b)) === 2 ? 0.25 : 1;
      cost[j * N + i] = free[j * N + i] ? 1 + n * 0.8 : 0;
    }
  const cell = (x, z) => Math.floor((z - o) / C) * N + Math.floor((x - o) / C),
    D = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1];
  // Cost to go from every cell, by buckets of a tenth of a cell.
  for (const g in goals) {
    const d = (F[g] = new Float32Array(N * N).fill(Infinity)),
      B = [[cell(goals[g].x, goals[g].z)]];
    d[B[0][0]] = 0;
    for (let q = 0; q < B.length; q++)
      for (const k of B[q] ?? []) {
        if (Math.floor(d[k] * 10) < q) continue;
        for (let e = 0; e < 8; e++) {
          const m = k + D[e];
          if (!cost[m]) continue;
          const v = d[k] + (e < 4 ? 1 : 1.42) * cost[m];
          if (v < d[m] - 1e-4) {
            d[m] = v;
            (B[Math.floor(v * 10)] ??= []).push(m);
          }
        }
      }
  }
  const clear = (x, z, X, Z) => {
    const l = Math.hypot(X - x, Z - z),
      n = Math.ceil(l / 6);
    for (let i = 1; i < n; i++) if (!free[cell(x + ((X - x) * i) / n, z + ((Z - z) * i) / n)]) return false;
    return true;
  };
  let slow = 0,
    last = 0;
  const S = {
    helped: 0,
    input: { throttle: 0, brake: 0, steer: 0, leanX: 0, leanY: 0, jump: false, boost: false, grab: 0 },
    reachable: (g, x, z) => F[g][cell(x, z)] < Infinity,
  };
  S.steer = (g, t) => {
    const c = W.player,
      d = F[g],
      dt = Math.min(0.2, Math.max(0, t - last));
    last = t;
    const px = c.pos[0],
      pz = c.pos[2];
    let k = cell(px, pz),
      ax = goals[g].x,
      az = goals[g].z;
    if (!(d[k] < Infinity)) {
      let b = Infinity;
      const k0 = k;
      for (let j = -3; j <= 3; j++)
        for (let i = -3; i <= 3; i++)
          if (d[k0 + j * N + i] < b) {
            b = d[k0 + j * N + i];
            k = k0 + j * N + i;
          }
    }
    if (!clear(px, pz, ax, az))
      for (let s = 0; s < 9; s++) {
        let m = k;
        for (const e of D) if (d[k + e] < d[m]) m = k + e;
        k = m;
        const x = o + ((k % N) + 0.5) * C,
          z = o + (Math.floor(k / N) + 0.5) * C;
        if (s > 1 && !clear(px, pz, x, z)) break;
        ax = x;
        az = z;
      }
    const x = c.q,
      h = Math.atan2(-2 * (x[0] * x[2] + x[3] * x[1]), 1 - 2 * (x[0] * x[0] + x[1] * x[1])),
      b = Math.atan2(ax - px, pz - az) - h,
      e = Math.atan2(Math.sin(b), Math.cos(b));
    slow = c.speed < 2.5 ? slow + dt : 0;
    const back = slow > 2.5;
    if (slow > 7) {
      slow = 0;
      S.helped++;
      S.recover?.();
    }
    const I = S.input;
    I.throttle = back ? 0 : Math.abs(e) > 1.2 && c.speed > 14 ? 0.45 : 1;
    I.brake = back ? 1 : 0;
    I.steer = Math.max(-1, Math.min(1, e * 2 + c.w[1] * 0.35)) * (back ? -1 : 1);
    I.boost = !back && Math.abs(e) < 0.3;
    I.aim = [ax, az];
    return I;
  };
  return S;
}
