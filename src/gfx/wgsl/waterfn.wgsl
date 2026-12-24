// The water surface. Mirrors src/sim/water.ts line by line: same spectrum, same fields, same interpolation.
@group(1) @binding(0) var tDispA: texture_2d<f32>;
@group(1) @binding(1) var tDispB: texture_2d<f32>;
@group(1) @binding(2) var tAux: texture_2d<f32>;
@group(1) @binding(3) var tSweF: texture_2d<f32>;
@group(1) @binding(4) var tSweC: texture_2d<f32>;
const SWELL_W = 0.69813170; const BREAK_K = 0.42;
fn dispAt(t: texture_2d<f32>, n: i32, L: f32, w: vec2f) -> vec3f { let f = w * (f32(n) / L); let i = vec2i(floor(f)); let u = f - floor(f); let m = n - 1; let a = textureLoad(t, i & vec2i(m), 0).xyz; let b = textureLoad(t, (i + vec2i(1, 0)) & vec2i(m), 0).xyz; let c = textureLoad(t, (i + vec2i(0, 1)) & vec2i(m), 0).xyz; let d = textureLoad(t, (i + vec2i(1, 1)) & vec2i(m), 0).xyz; return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }
struct Aux { phase: f32, shelter: f32, a: f32, b: f32, g: vec2f };
fn auxAt(w: vec2f) -> Aux { let f = clamp((w + 2560.0) / 8.0 - 0.5, vec2f(1), vec2f(637)); let i = vec2i(f); let u = f - vec2f(i); let a = textureLoad(tAux, i, 0); let b = textureLoad(tAux, i + vec2i(1, 0), 0); let c = textureLoad(tAux, i + vec2i(0, 1), 0); let d = textureLoad(tAux, i + vec2i(1, 1), 0); let m = mix(mix(a, b, u.x), mix(c, d, u.x), u.y); var o: Aux; o.phase = m.x; o.shelter = m.y; o.a = m.z; o.b = m.w; o.g = vec2f(mix(b.x - a.x, d.x - c.x, u.y), mix(c.x - a.x, d.x - b.x, u.x)) / 8.0; return o; }
fn sweAt(t: texture_2d<f32>, org: vec2i, dx: f32, w: vec2f) -> f32 { let f = w / dx - 0.5; let i = vec2i(floor(f)); let r = i - org; if (r.x < 1 || r.y < 1 || r.x > 253 || r.y > 253) { return 0.0; } let u = f - floor(f); let m = vec2i(255); return mix(mix(textureLoad(t, i & m, 0).r, textureLoad(t, (i + vec2i(1, 0)) & m, 0).r, u.x), mix(textureLoad(t, (i + vec2i(0, 1)) & m, 0).r, textureLoad(t, (i + vec2i(1, 1)) & m, 0).r, u.x), u.y); }
struct Swell { h: f32, lean: vec2f, brk: f32, crest: f32 };
fn swellAt(x: Aux, dphase: f32, dep: f32) -> Swell {
  var o: Swell; let group = 0.72 + 0.28 * sin(x.phase * 0.17 - SWELL_W * 0.17 * F.water.x); var a = (x.a * F.water.z + x.b * F.water.w) * group; if (a < 0.004 || dep < 0.02) { return o; }
  let cap = BREAK_K * dep; let r = a / cap; a = cap * (1.0 - exp(-r * (1.0 + 0.35 * r))); let k = max(length(x.g), 1e-4); let sharp = sat((a / dep) / BREAK_K); let pw = 1.0 + 7.0 * sharp * sharp; let b = smoothstep(0.7, 1.5, r); o.brk = b;
  let th = SWELL_W * F.water.x - (x.phase + dphase); let c = 0.5 + 0.5 * cos(th); let f = pow(max(c, 1e-6), pw); let mean = 1.0 / sqrt(1.0 + PI * pw * 0.955); let H = 2.0 * a;
  let lean = min(b * H * 1.25, 0.86 / (k * sqrt(pw * 0.5) * 0.62)) * f - a * 0.55 * (1.0 - sharp) * sin(th); o.h = H * (f - mean); o.lean = x.g / k * lean; o.crest = f; return o;
}
struct Surf { pos: vec3f, n: vec3f, brk: f32, crest: f32, dep: f32, att: f32, h: f32 };
/** Displaced point and geometric normal of the swell + interactive part for the undisplaced position w. */
fn surface(w: vec2f) -> Surf {
  var o: Surf; let x = auxAt(w); let dep = max(0.0, -groundAt(w)); let att = x.shelter * smoothstep(0.0, 1.25 * F.water.y + 0.5, dep); let d = (dispAt(tDispA, 256, 512.0, w) + dispAt(tDispB, 128, 61.0, w)) * att; let s = swellAt(x, 0.0, dep); let p = w + d.xz + s.lean;
  o.pos = vec3f(p.x, d.y + s.h + sweAt(tSweF, F.swe.xy, 0.5, p) + sweAt(tSweC, F.swe.zw, 2.5, p), p.y); o.brk = s.brk; o.crest = s.crest; o.dep = dep; o.att = att; o.h = d.y + s.h; return o;
}
