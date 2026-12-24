// Ocean spectrum to displacement. Two complex signals ride in one vec4. Same modes, phases and energy as src/sim/ocean.ts.
struct P { n: u32, stage: u32, kind: u32, pad: u32, L: f32, kMin: f32, kMax: f32, t: f32 };
@group(0) @binding(0) var<uniform> U: P;
@group(0) @binding(1) var<storage, read> phase: array<f32>;
@group(0) @binding(2) var<storage, read> state: array<f32>;   // 48 bands: energy, dir x, dir z
@group(0) @binding(3) var<storage, read_write> data: array<vec4f>;
@group(0) @binding(4) var outDisp: texture_storage_2d<rgba32float, write>;
@group(0) @binding(5) var outSlope: texture_storage_2d<rgba16float, write>;
const TAU = 6.2831853; const G = 9.81; const CHOP = 0.9;
fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
fn mode(ix: i32, iz: i32) -> vec2f { // ½ a e^{i(φ−ωt)}
  let dk = TAU / U.L; let k2 = vec2f(f32(ix), f32(iz)) * dk; let k = length(k2); if (k < U.kMin || k >= U.kMax || k == 0.0) { return vec2f(0); }
  let w = sqrt(G * k); let f = clamp((log(w) - log(0.3)) / (log(30.0 / 0.3) / 47.0), 0.0, 46.999); let b = u32(f); let u = f - f32(b);
  let S = mix(state[b], state[b + 1u], u); let d = normalize(vec2f(mix(state[48u + b], state[49u + b], u), mix(state[96u + b], state[97u + b], u)) + vec2f(1e-9, 0)); let c = 0.5 + 0.5 * dot(k2 / k, d);
  let a = 0.5 * sqrt(2.0 * (G / (2.0 * w)) / k * dk * dk * 0.70548) * sqrt(max(S, 0.0)) * c * c * c; let N = i32(U.n); let ph = phase[u32(((iz + N) % N) * N + (ix + N) % N)] - (w * U.t) % TAU; return a * vec2f(cos(ph), sin(ph));
}
@compute @workgroup_size(8, 8) fn evolve(@builtin(global_invocation_id) id: vec3u) {
  let N = i32(U.n); let ix = select(i32(id.x), i32(id.x) - N, i32(id.x) >= N / 2); let iz = select(i32(id.y), i32(id.y) - N, i32(id.y) >= N / 2); var o = vec4f(0);
  if (ix != -N / 2 && iz != -N / 2 && (ix != 0 || iz != 0)) { let a = mode(ix, iz); let b = mode(-ix, -iz); let H = a + vec2f(b.x, -b.y); let k = vec2f(f32(ix), f32(iz)); let u = k / length(k);
    if (U.kind == 0u) { o = vec4f(H * (1.0 - u.x * CHOP), vec2f(-H.y, H.x) * u.y * CHOP); } // h + i·Dx, Dz
    else { let q = k * TAU / U.L; let i1 = vec2f(-H.y, H.x); o = vec4f(i1 * q.x + vec2f(-i1.y, i1.x) * q.y, H); } } // hx + i·hz, h
  data[id.y * U.n + id.x] = o;
}
var<workgroup> wa: array<vec4f, 256>; var<workgroup> wb: array<vec4f, 256>;
@compute @workgroup_size(64) fn fft(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_id) l: vec3u) {
  let n = U.n; let per = n / 64u; let row = g.x; let base = select(row * n, row, U.stage == 1u); let st = select(1u, n, U.stage == 1u);
  for (var i = 0u; i < per; i++) { let q = l.x * per + i; wa[q] = data[base + q * st]; } workgroupBarrier();
  let half = n / 2u; let hp = half / 64u; let cnt = max(hp, 1u); var m = 1u; var flip = false;
  for (var len = half; len >= 1u; len = len / 2u) {
    for (var i = 0u; i < cnt; i++) { let q = l.x * cnt + i; if (q < half) { let k = q & (m - 1u); let ang = TAU * f32(q - k) / f32(n); let w = vec2f(cos(ang), sin(ang)); var a: vec4f; var b: vec4f; if (flip) { a = wb[q]; b = wb[q + half]; } else { a = wa[q]; b = wa[q + half]; } let d = a - b; let e = vec4f(cmul(d.xy, w), cmul(d.zw, w)); let o = 2u * q - k; if (flip) { wa[o] = a + b; wa[o + m] = e; } else { wb[o] = a + b; wb[o + m] = e; } } }
    workgroupBarrier(); flip = !flip; m = m * 2u; }
  for (var i = 0u; i < per; i++) { let q = l.x * per + i; if (flip) { data[base + q * st] = wb[q]; } else { data[base + q * st] = wa[q]; } }
}
fn at(x: i32, y: i32) -> vec4f { let m = i32(U.n) - 1; return data[u32((y & m) * i32(U.n) + (x & m))]; }
@compute @workgroup_size(8, 8) fn merge(@builtin(global_invocation_id) id: vec3u) {
  let x = i32(id.x); let y = i32(id.y); let c = at(x, y);
  if (U.kind == 0u) { textureStore(outDisp, id.xy, vec4f(c.y, c.x, c.z, 0)); let e = f32(U.n) / U.L * 0.5; let r = at(x + 1, y); let l = at(x - 1, y); let d = at(x, y + 1); let u = at(x, y - 1); textureStore(outSlope, id.xy, vec4f((r.x - l.x) * e, (d.x - u.x) * e, (r.y - l.y) * e, (d.z - u.z) * e)); }
  else { textureStore(outSlope, id.xy, vec4f(c.x, c.y, c.z, 0)); }
}
