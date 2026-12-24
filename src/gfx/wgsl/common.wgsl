diagnostic(off, derivative_uniformity);
// Shared by every render and compute pass. All shading happens in camera-relative world axes: x east, y up, z south.
struct Region { pos: vec4f, absorb: vec4f, scatter: vec4f, layers: vec4f, tint: vec4f, }; // pos: x z radius weight-softness
struct Frame {
  viewProj: mat4x4f, viewProjNJ: mat4x4f, prevViewProj: mat4x4f, invViewProj: mat4x4f,
  shadow: array<mat4x4f, 3>,
  cam: vec4f,        // world position, time
  camDelta: vec4f,   // this frame's camera motion, frame dt
  sun: vec4f,        // direction to the light, 1 = sun 0 = moon
  sunCol: vec4f,     // radiance scale at sea level
  res: vec4f,        // render width, height, 1/w, 1/h
  fog: vec4f,        // density at sea level, height falloff, mist layer density, sun shaft strength
  fogCol: vec4f,     // tint
  wind: vec4f,       // velocity x z, speed, gust phase
  water: vec4f,      // sim time, significant height, open swell amplitude, surf amplitude
  swe: vec4i,        // fine origin, coarse origin (cells)
  foamWin: vec4i,    // foam window origin (cells), previous origin
  misc: vec4f,       // rain, wetness, night 0..1, camera depth below surface
  misc2: vec4f,      // exposure, cloud cover, frame index, snow
  mss: vec4f,        // mean square slope of cascades A B C, cloud shadow strength
  jitter: vec4f,     // pixels x y, prev x y
  cascades: vec4f,   // cascade radii, texel scale
  under: vec4f,      // water colour at the camera (scatter), extinction
  flash: vec4f,      // lightning
  regions: array<Region, 7>,
};
const PI = 3.14159265; const TAU = 6.2831853;
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0), vec3f(1)); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn hash21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hash22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn hash33(p: vec3f) -> vec3f { var q = fract(p * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
fn ign(p: vec2f, frame: f32) -> f32 { let q = p + 5.588238 * (frame % 64.0); return fract(52.9829189 * fract(0.06711056 * q.x + 0.00583715 * q.y)); }
fn vnoise(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(hash21(i), hash21(i + vec2f(1, 0)), u.x), mix(hash21(i + vec2f(0, 1)), hash21(i + vec2f(1, 1)), u.x), u.y); }
fn fbm2(p0: vec2f, oct: i32) -> f32 { var p = p0; var s = 0.0; var a = 0.5; for (var i = 0; i < oct; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
fn octDecode(e: vec2f) -> vec3f { var n = vec3f(e.x, e.y, 1.0 - abs(e.x) - abs(e.y)); let t = max(-n.z, 0.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }
/** Upper hemisphere to a square; rays below the horizon are clamped to it. */
fn hemiUV(d0: vec3f) -> vec2f { let d = vec3f(d0.x, max(d0.y, 0.0), d0.z); let p = d.xz / (abs(d.x) + abs(d.z) + d.y + 1e-5); return vec2f(p.x + p.y, p.x - p.y) * 0.5 + 0.5; }
fn hemiDir(uv: vec2f) -> vec3f { let e = uv * 2.0 - 1.0; let p = vec2f(e.x + e.y, e.x - e.y) * 0.5; return normalize(vec3f(p.x, 1.0 - abs(p.x) - abs(p.y), p.y)); }
fn qrot(q: vec4f, v: vec3f) -> vec3f { let t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
fn ggxD(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d + 1e-7); }
fn smithV(nv: f32, nl: f32, a: f32) -> f32 { let k = a * 0.5; return 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k) + 1e-5); }
fn fresnel(vh: f32, f0: vec3f) -> vec3f { let f = pow(1.0 - vh, 5.0); return f0 + (1.0 - f0) * f; }
