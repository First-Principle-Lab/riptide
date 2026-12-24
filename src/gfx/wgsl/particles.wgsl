// 262,144 particles in two rings, a small one for slow kinds and a large one for spray and rain: spray, mist, rain, snow, ash, embers, steam, confetti.
struct Pt { p: vec3f, life: f32, v: vec3f, k: u32 }; // k: kind 4 bits, size 12 bits (mm), max life 8 bits (1/16 s), seed 8 bits
struct Em { p: vec4f, v: vec4f, s: vec4f, e: vec4u }; // p xyz radius; v xyz, spread; s size, life, floor y, kind; e first index, count, first slot in its ring, 1 = slow ring
struct PU { n: vec4u, em: array<Em, 640> }; // -, emitted, emitters
@group(1) @binding(0) var<storage, read_write> pts: array<Pt>;
@group(1) @binding(1) var<uniform> E: PU;
@group(1) @binding(2) var<storage, read_write> alive: array<u32>;
@group(1) @binding(3) var<storage, read_write> args: array<atomic<u32>, 5>;
const SLOW = 32768u; const FAST = 229376u;
@compute @workgroup_size(64) fn emit(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= E.n.y) { return; } var a = 0u; var b = E.n.z; while (b - a > 1u) { let m = (a + b) / 2u; if (E.em[m].e.x <= i) { a = m; } else { b = m; } } let e = E.em[a]; let h = hash33(vec3f(f32(i), F.misc2.z, f32(a)) * 1.37 + 0.5); let h2 = hash33(vec3f(f32(i) * 0.7, F.misc2.z + 11.0, f32(a) + 3.0)); var o: Pt; let dir = normalize(h * 2.0 - 1.0 + 1e-4) * pow(h2.x, 0.45);
  o.p = e.p.xyz + dir * e.p.w * select(vec3f(1, 0.25, 1), vec3f(1), e.s.w > 1.5); o.v = e.v.xyz * (0.72 + 0.56 * h2.y) + (h2.zxy * 2.0 - 1.0) * e.v.w; let L = e.s.y * (0.6 + 0.8 * h.y); o.life = L; o.k = u32(e.s.w) | (u32(clamp(e.s.x * select(0.55 + 0.9 * h.z, 0.45 + 0.4 * h.z + 0.75 * pow(h.z, 9.0), e.s.w < 0.5) * 1000.0, 2.0, 4095.0)) << 4u) | (u32(clamp(L * 16.0, 1.0, 255.0)) << 16u) | (u32(h2.z * 255.0) << 24u); o.p += o.v * F.camDelta.w * h.x; let n = e.e.z + i - e.e.x; pts[select(SLOW + n % FAST, n % SLOW, e.e.w == 1u)] = o;
}
@compute @workgroup_size(64) fn update(@builtin(global_invocation_id) g: vec3u) {
  var q = pts[g.x]; if (q.life <= 0.0) { return; } let dt = F.camDelta.w; q.life -= dt; let kind = q.k & 15u; let W = vec3f(F.wind.x, 0, F.wind.y); let wind = select(W, vec3f(0), kind == 8u); var grav = 9.81; var drag = 0.3 + 0.0022 / (f32((q.k >> 4u) & 4095u) * 0.001);
  switch (kind) { case 1u: { grav = 0.9; drag = 2.2; } case 2u: { grav = 0.0; drag = 0.0; } case 3u: { grav = 0.25; drag = 1.6; } case 4u: { grav = 0.12; drag = 1.4; } case 5u: { grav = -0.8; drag = 1.1; } case 6u: { grav = 3.0; drag = 0.6; } case 7u: { grav = 2.2; drag = 2.4; } case 8u: { grav = -5.5; drag = 3.2; } default: {} }
  q.v += (vec3f(0, -grav, 0) + (wind - q.v) * drag) * dt; if (kind == 3u || kind == 4u || kind == 7u) { let s = f32(q.k >> 24u); q.v += vec3f(sin(F.cam.w * 1.7 + s), 0, cos(F.cam.w * 1.3 + s * 1.7)) * dt * 1.6; } q.p += q.v * dt;
  if ((kind == 0u || kind == 2u) && q.p.y < -0.25) { q.life = 0.0; } if (kind == 8u) { let s = f32(q.k >> 24u); q.p += vec3f(sin(F.cam.w * 9.0 + s), 0, cos(F.cam.w * 7.4 + s * 1.7)) * dt * 0.22; if (q.p.y > -0.12) { q.life = 0.0; } } pts[g.x] = q; if (q.life > 0.0) { let n = atomicAdd(&args[1], 1u); alive[n] = g.x; }
}
