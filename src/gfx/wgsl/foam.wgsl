// Foam: born where waves fold, break, hit things or are cut by a hull; it drifts with the wind and fades. 0.25 m cells, wrapping window.
struct Sp { p: array<vec4f, 256> }; // x z radius strength
@group(2) @binding(0) var tPrev: texture_2d<f32>;
@group(2) @binding(1) var<uniform> SP: Sp;
@group(2) @binding(2) var tSA: texture_2d<f32>;
@group(2) @binding(3) var tSB: texture_2d<f32>;
@group(2) @binding(4) var tNF: texture_2d<f32>;
@group(2) @binding(5) var tNC: texture_2d<f32>;
struct V { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) s: f32 };
@vertex fn vs(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return V(vec4f(p * 2.0 - 1.0, 0, 1), p, 0.0); }
fn wrapCell(px: vec2f, org: vec2i) -> vec2i { let i = vec2i(px); return org + ((i - org) & vec2i(1023)); }
@fragment fn fs(v: V) -> @location(0) vec4f {
  let c = wrapCell(v.p.xy, F.foamWin.xy); let w = (vec2f(c) + 0.5) * 0.25; let dt = min(F.camDelta.w, 0.05); let drift = F.wind.xy * 0.022; let src = w - drift * dt; let rp = c - F.foamWin.zw; var old = vec4f(0); if (rp.x > 1 && rp.y > 1 && rp.x < 1022 && rp.y < 1022) { old = textureSampleLevel(tPrev, sLin, src / 256.0, 0.0); }
  let x = auxAt(w); let g = groundAt(w); let dep = max(-g, 0.0); let att = x.shelter * smoothstep(0.0, 1.25 * F.water.y + 0.5, dep); let a = textureSampleLevel(tSA, sLin, w / 512.0, 0.0); let b = textureSampleLevel(tSB, sLin, w / 61.0, 0.0); let J = (1.0 + (a.z + b.z) * att) * (1.0 + (a.w + b.w) * att);
  let n = textureSampleLevel(tNoise, sLin, w / 9.0, 0.0); let s = swellAt(x, 0.0, dep); var add = smoothstep(0.62, 0.12, J) * smoothstep(0.35, 1.4, F.water.y) * 5.0; add += s.brk * smoothstep(0.55, 0.95, s.crest) * 7.0;
  let nf = textureSampleLevel(tNF, sLin, w / 128.0, 0.0); let nc = textureSampleLevel(tNC, sLin, w / 640.0, 0.0); let cf = (c >> vec2u(1)) - F.swe.xy; if (all(cf > vec2i(3)) && all(cf < vec2i(252))) { add += smoothstep(0.42, 1.15, length(nf.xy)) * 3.0 + smoothstep(1.6, 5.0, nf.z) * 2.5; } add += smoothstep(0.3, 0.8, length(nc.xy)) * 2.0;
  add += smoothstep(0.7, 0.1, dep) * step(0.01, dep) * (0.5 + 2.2 * smoothstep(0.35, 0.75, n.g + 0.3 * sin(F.water.x * 0.8 + x.phase))) * 0.35 * (0.3 + x.shelter); if (g > 0.05) { return vec4f(0); }
  let f = clamp(old.x * exp(-dt * 0.85) + add * dt, 0.0, 1.4); let o = clamp(old.y * exp(-dt * 0.11) + max(f - 0.12, 0.0) * dt * 1.1, 0.0, 1.0); return vec4f(f, o, 0, 1);
}
@vertex fn vsSplat(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> V { let s = SP.p[ii / 4u]; let q = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2.0 - 1.0; let k = vec2f(f32(ii & 1u), f32((ii >> 1u) & 1u)); let cell = s.xy / 0.25; var c = cell - floor(cell / 1024.0) * 1024.0; let r = s.z / 0.25; c -= vec2f(1024.0) * k * step(vec2f(1024.0) - vec2f(r), c); c += vec2f(1024.0) * k * step(c, vec2f(r)) * step(vec2f(0), c); let p = c + q * r; return V(vec4f(p.x / 512.0 - 1.0, 1.0 - p.y / 512.0, 0, 1), q, s.w); }
@fragment fn fsSplat(v: V) -> @location(0) vec4f { let d = 1.0 - dot(v.uv, v.uv); if (d <= 0.0) { discard; } let k = v.s * d; return vec4f(k, k * 0.25, 0, 0); }
