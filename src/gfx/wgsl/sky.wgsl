// Physical sky (Rayleigh, Mie, ozone) and volumetric clouds, marched into a hemispherical map a few tiles per frame.
struct S { sun: vec4f, moon: vec4f, cam: vec4f, cloud: vec4f, wind: vec4f, tile: vec4u, storm: vec4f }; // sun.w/moon.w intensity, cloud: cover dark thickness time, wind: offset x z, flash
@group(0) @binding(0) var<uniform> K: S;
@group(0) @binding(1) var tTrans: texture_2d<f32>;
@group(0) @binding(2) var sL: sampler;
@group(0) @binding(3) var tN3: texture_3d<f32>;
@group(0) @binding(4) var tN2: texture_2d<f32>;
@group(0) @binding(5) var outSky: texture_storage_2d<rgba16float, write>;
@group(1) @binding(0) var outTrans: texture_storage_2d<rgba16float, write>;
@group(1) @binding(1) var outN3: texture_storage_3d<rgba8unorm, write>;
const RE = 6360000.0; const RA = 6420000.0; const bR = vec3f(5.802e-6, 13.558e-6, 33.1e-6); const bM = 3.6e-6; const bO = vec3f(0.65e-6, 1.881e-6, 0.085e-6);
fn dens(h: f32) -> vec3f { return vec3f(exp(-h / 8000.0), exp(-h / 1200.0), max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
fn ext(d: vec3f) -> vec3f { return bR * d.x + vec3f(bM * 1.11) * d.y + bO * d.z; }
fn exitDist(r: f32, mu: f32, R: f32) -> f32 { return -r * mu + sqrt(max(r * r * (mu * mu - 1.0) + R * R, 0.0)); }
@compute @workgroup_size(8, 8) fn trans(@builtin(global_invocation_id) id: vec3u) {
  let u = (vec2f(id.xy) + 0.5) / vec2f(256, 64); let mu = -0.2 + 1.2 * u.x * u.x; let h = u.y * u.y * 60000.0; let r = RE + h; if (r * r * (mu * mu - 1.0) + RE * RE > 0.0 && mu < 0.0) { textureStore(outTrans, id.xy, vec4f(0)); return; }
  let L = exitDist(r, mu, RA); var s = vec3f(0); for (var i = 0; i < 40; i++) { let t = (f32(i) + 0.5) / 40.0 * L; s += ext(dens(sqrt(r * r + t * t + 2.0 * r * mu * t) - RE)) * L / 40.0; } textureStore(outTrans, id.xy, vec4f(exp(-s), 1));
}
fn T(h: f32, mu: f32) -> vec3f { let m = sqrt(sat((mu + 0.2) / 1.2)); return textureSampleLevel(tTrans, sL, clamp(vec2f(m, sqrt(sat(h / 60000.0))), vec2f(0.5 / 256.0, 0.5 / 64.0), vec2f(1.0 - 0.5 / 256.0, 1.0 - 0.5 / 64.0)), 0.0).rgb; }
fn phR(c: f32) -> f32 { return 0.0596831 * (1.0 + c * c); }
fn phM(c: f32, g: f32) -> f32 { let g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }
/** Neon Harbour lights the night haze above it: magenta and teal, seen from the whole map and strongest inside it. */
fn cityGlow(d: vec3f) -> vec3f { let nt = smoothstep(0.02, -0.16, K.sun.y); if (nt < 0.01) { return vec3f(0); } let q = vec2f(1450.0, 1150.0) - K.cam.xz; let r = length(q); let near = exp(-max(r - 250.0, 0.0) / 420.0); let hd = normalize(d.xz + vec2f(1e-5)); let az = pow(sat(dot(hd, q / max(r, 1.0)) * 0.5 + 0.5), 6.0); let k = mix(az * exp(-max(r - 400.0, 0.0) / 1500.0), 1.0, near); return nt * k * exp(-max(d.y, 0.0) * mix(6.0, 2.2, near)) * mix(vec3f(0.050, 0.020, 0.066), vec3f(0.012, 0.046, 0.066), smoothstep(-0.5, 0.7, hd.x * 0.8 + hd.y * 0.6)) * 1.35; }
fn atmosphere(d: vec3f) -> vec3f {
  let r0 = RE + 40.0; let L = exitDist(r0, d.y, RA); let cs = dot(d, K.sun.xyz); let cm = dot(d, K.moon.xyz); var tr = vec3f(1); var c = vec3f(0); var t0 = 0.0;
  for (var i = 0; i < 18; i++) { let q = (f32(i) + 1.0) / 18.0; let t1 = L * q * q; let t = 0.5 * (t0 + t1); let dt = t1 - t0; t0 = t1; let r = sqrt(r0 * r0 + t * t + 2.0 * r0 * d.y * t); let h = r - RE; let up = (vec3f(0, r0, 0) + d * t) / r; let ds = dens(h); let e = ext(ds) * dt; let st = exp(-e);
    let ls = T(h, dot(up, K.sun.xyz)) * K.sun.w; let lm = T(h, dot(up, K.moon.xyz)) * K.moon.w; let sR = bR * ds.x; let sM = bM * ds.y;
    let src = ls * (sR * phR(cs) + sM * (phM(cs, 0.76) * 0.85 + 0.012)) + lm * (sR * phR(cm) + sM * phM(cm, 0.7)) + (ls + lm) * (sR + sM) * 0.045; c += tr * src * dt * (1.0 - 0.5 * e); tr *= st; }
  // light still in the high air when the sun is just under the horizon: blue above, ember low on its side
  let tw = smoothstep(-0.34, -0.03, K.sun.y) * smoothstep(0.14, -0.02, K.sun.y); if (tw > 0.001) { let hd = normalize(d.xz + vec2f(1e-5)); let az = sat(dot(hd, normalize(K.sun.xz + vec2f(1e-5))) * 0.5 + 0.5); let h = max(d.y, 0.0); let lo = smoothstep(-0.22, 0.02, K.sun.y);
    c += K.sun.w * 0.05 * tw * (vec3f(0.050, 0.082, 0.190) * (0.55 + 0.45 * az) + mix(vec3f(0.20, 0.10, 0.20), vec3f(0.95, 0.34, 0.12), az * az) * exp(-h * mix(9.0, 4.5, az)) * (0.25 + 0.75 * az * az) * (0.25 + 0.75 * lo) * 0.62); }
  let nt = smoothstep(-0.05, -0.32, K.sun.y); c += nt * vec3f(0.0085, 0.0165, 0.042) * (0.75 + 0.8 * exp(-max(d.y, 0.0) * 4.0)); // airglow and scattered starlight
  return c + cityGlow(d);
}
// Cumulus: a slow coverage field decides where clouds stand and how tall they grow, billowed noise shapes them, fine noise eats the edges.
fn remap(x: f32, a: f32, b: f32) -> f32 { return sat((x - a) / max(b - a, 1e-3)); }
struct Cov { c: f32, top: f32, base: f32, deck: f32, thin: f32 };
fn coverage(p: vec2f) -> Cov {
  let w = p + K.wind.xy; let n = textureSampleLevel(tN2, sL, w / 11000.0, 2.0); let m = textureSampleLevel(tN2, sL, w / 4300.0 + 0.37, 3.0); let st = smoothstep(2600.0, 500.0, distance(p, K.storm.xy)) * K.storm.z;
  let cov = K.cloud.x + st; let b = n.r * 0.60 + m.g * 0.40; let k = 0.735 - cov * 0.56; var o: Cov; o.c = sat((b - k) / mix(0.20, 0.34, sat(cov * 2.2 - 1.2))); o.top = mix(0.30, 1.0, smoothstep(0.05, 0.85, o.c)) * mix(0.8, 1.0, m.b); o.base = 0.0; o.thin = 0.0; o.deck = smoothstep(0.38, 0.54, K.cloud.y);
  // Bad weather closes over: one deck without gaps. Its underside sags a little where it is thick, and light comes through where it is thin.
  if (o.deck > 0.0) { let q = textureSampleLevel(tN2, sL, w / 7300.0 + 0.11, 1.0); let z = textureSampleLevel(tN2, sL, w / 2300.0 + 0.53, 1.0); let u = q.r * 0.58 + z.g * 0.42; o.thin = smoothstep(0.34, 0.72, u); o.c = mix(o.c, 1.0, o.deck); o.top = mix(o.top, 0.95 - 0.35 * o.thin, o.deck); o.base = o.deck * 0.09 * o.thin; } return o;
}
fn cloudDensity(p: vec3f, hf: f32, detail: bool) -> f32 {
  if (hf <= 0.0 || hf >= 1.0) { return 0.0; } let cv = coverage(p.xz); if (cv.c < 0.02) { return 0.0; } let h = (hf - cv.base) / (cv.top - cv.base); if (h <= 0.0 || h >= 1.0) { return 0.0; }
  let q = vec3f(p.x + K.wind.x, p.y * 1.1, p.z + K.wind.y); let e = textureSampleLevel(tN3, sL, q / 2300.0, 0.0); let low = 1.0 - smoothstep(0.03, 0.26, h);
  // Moist air condenses at one height: the noise matters less near the underside, so the base is flat and joined up and the billows stand on it.
  let shape = mix(e.r * 0.70 + e.g * 0.30, 0.72 + 0.16 * (e.b - 0.5), low * mix(0.58, 0.80, cv.deck)); let grad = smoothstep(0.0, 0.045, h) * (1.0 - smoothstep(0.35, 1.0, h) * 0.85); var d = remap(shape * grad, 1.0 - cv.c * 0.92 * mix(1.0, 0.66, smoothstep(0.12, 0.95, h)), 1.0) * mix(0.55, 1.0, h); if (d <= 0.0) { return 0.0; }
  if (detail) { let f = textureSampleLevel(tN3, sL, (q + vec3f(0, K.cloud.w * 1.5, 0)) / 520.0 + 0.3, 0.0); let g = textureSampleLevel(tN3, sL, q / 190.0 + 0.6, 0.0); let k = textureSampleLevel(tN3, sL, q / 74.0 + 0.2, 0.0); var w = f.g * 0.46 + f.b * 0.22 + g.g * 0.20 + k.g * 0.12; w = mix(w, 1.0 - w, sat(h * 5.0)); d = remap(d, w * 0.62, 1.0) * 1.5; } return d;
}
fn clouds(d: vec3f, bg: vec3f, px: vec2f) -> vec4f {
  let y0 = 780.0; let y1 = y0 + 1900.0 * K.cloud.z; if (d.y < 0.010) { return vec4f(0, 0, 0, 1); }
  let R = 900000.0; let c0 = K.cam.xyz; let a0 = exitDist(R + c0.y, d.y, R + y0); let a1 = min(exitDist(R + c0.y, d.y, R + y1), a0 + 15000.0); let big = clamp((a1 - a0) / 34.0, 60.0, 420.0); let fine = big * 0.22; var tr = 1.0; var c = vec3f(0); var dist = 0.0; var dw = 0.0;
  let up = K.sun.y > -0.06; let L = select(K.moon.xyz, K.sun.xyz, up); let I = select(T(800.0, K.moon.y) * K.moon.w * vec3f(0.62, 0.80, 1.15), T(800.0, K.sun.y) * K.sun.w, up); let cs = dot(d, L); let zen = atmosphere(vec3f(0, 1, 0)); let amb = (zen * 1.9 + I * 0.030) * mix(1.0, 0.45, K.cloud.y); let bounce = (zen + I * max(L.y, 0.0) * 0.055) * vec3f(0.10, 0.17, 0.20) + cityGlow(vec3f(d.x, 0.12, d.z)) * 1.1;
  let ph0 = mix(phM(cs, -0.22), phM(cs, 0.80), 0.55); let ph1 = mix(phM(cs, -0.10), phM(cs, 0.45), 0.6); let ph2 = 0.0796; let ext = 0.032 * (1.0 + K.cloud.y * 0.6); var t = a0 + big * ign(px, K.wind.w); var miss = 9; var inC = false;
  for (var i = 0; i < 110; i++) { if (t > a1 || tr < 0.012) { break; } let hh = length(vec3f(d.x * t, R + c0.y + d.y * t, d.z * t)) - R; let hf = (hh - y0) / (y1 - y0); let q = vec3f(c0.x + d.x * t, hh, c0.z + d.z * t);
    if (!inC) { if (cloudDensity(q, hf, false) > 0.0) { inC = true; miss = 0; t = max(a0, t - big * (0.9 - 0.2 * ign(px + 17.0, K.wind.w))); } else { t += big; } continue; }
    let de = cloudDensity(q, hf, true); if (de > 0.002) { miss = 0; var od = 0.0; var s0 = 0.0; for (var j = 1; j <= 4; j++) { let s = 46.0 * f32(j * j); let mid = (s + s0) * 0.5; od += cloudDensity(q + L * mid, hf + L.y * mid / (y1 - y0), j < 2) * (s - s0) * select(0.72, 1.0, j < 2); s0 = s; if (od > 260.0) { break; } }
      let o = od * ext; var li = I * (exp(-o) * ph0 + 0.55 * exp(-o * 0.30) * ph1 + 0.20 * exp(-o * 0.11) * ph2) * (0.30 + 0.70 * (1.0 - exp(-de * 9.0))) * 3.5 + amb * (0.10 + 0.80 * hf) * (0.25 + 0.75 * exp(-de * 2.6)) + bounce * (1.0 - hf); if (K.cloud.y > 0.38) { let cv = coverage(q.xz); li = mix(li, li * 0.55 + (amb + I * 0.012) * (0.16 + 0.95 * cv.thin * cv.thin) * (0.55 + 0.45 * exp(-de * 2.0)) + smoothstep(0.02, -0.25, K.sun.y) * vec3f(0.0105, 0.0175, 0.0300) * (0.35 + 1.1 * cv.thin), cv.deck); } let a = 1.0 - exp(-de * fine * (1.0 + 1.6 * (1.0 - tr)) * ext); c += tr * a * li; dist += tr * a * t; dw += tr * a; tr *= 1.0 - a; }
    else { miss++; if (miss > 5) { inC = false; } } t += fine * (1.0 + 1.6 * (1.0 - tr)); }
  if (tr < 0.03) { tr = 0.0; } let md = select(a0, dist / dw, dw > 1e-4); let far = exp(-md / 26000.0); c = mix(bg * (1.0 - tr), c, far); return vec4f(c, mix(1.0, tr, 0.35 + 0.65 * far));
}
/** High ice cloud: thin combed streaks far above the weather, lit through. */
fn cirrus(d: vec3f, bg: vec3f) -> vec4f { if (d.y < 0.03) { return vec4f(0, 0, 0, 1); } let p = d.xz / (d.y + 0.06) * 7000.0 + K.wind.xy * 0.4; let a = 0.55; let r = vec2f(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a)); let w = textureSampleLevel(tN2, sL, r / 52000.0, 1.0); let b = textureSampleLevel(tN2, sL, r / 130000.0 + 0.21, 4.0); let k = textureSampleLevel(tN2, sL, vec2f(r.x / 15000.0, r.y / 31000.0) + (b.xy - 0.5) * vec2f(1.7, 1.1), 0.8); let q = textureSampleLevel(tN2, sL, vec2f(r.x / 5200.0, r.y / 11500.0) + (b.xy - 0.5) * vec2f(4.2, 3.0), 0.5);
  var m = smoothstep(0.56, 0.98, w.r * 0.62 + w.g * 0.38 + 0.08) * smoothstep(0.34, 0.98, k.r * 0.70 + q.g * 0.30); m *= smoothstep(0.03, 0.22, d.y) * 0.34 * (1.0 - K.cloud.y); let up = K.sun.y > -0.10; let L = select(K.moon.xyz, K.sun.xyz, up); let I = select(T(8000.0, K.moon.y) * K.moon.w, T(8000.0, max(K.sun.y, 0.004)) * K.sun.w * smoothstep(-0.10, 0.02, K.sun.y), up); let cs = dot(d, L); return vec4f((I * (phM(cs, 0.72) * 0.8 + 0.055) * 1.15 + bg * 0.35) * m, 1.0 - m * 0.75); }
@group(0) @binding(6) var tPrev: texture_2d<f32>;
const QUICK = 384u; // side of the quick sky, as in renderer.ts
/** Smooth enlargement of the quick sky, which stands in the corner of its map. */
fn blowUp(p: vec2f, n: u32) -> vec4f { let i = floor(p - 0.5); let f = p - 0.5 - i; let m = i32(n) - 1; let w = array<vec2f, 4>((1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, (3.0 * f * f * f - 6.0 * f * f + 4.0) / 6.0, (3.0 * (1.0 - f) * (1.0 - f) * (1.0 - f) - 6.0 * (1.0 - f) * (1.0 - f) + 4.0) / 6.0, f * f * f / 6.0); var c = vec4f(0);
  for (var y = 0; y < 4; y++) { for (var x = 0; x < 4; x++) { c += textureLoad(tPrev, clamp(vec2i(i) + vec2i(x, y) - 1, vec2i(0), vec2i(m)), 0) * w[x].x * w[y].y; } } return c; }
@compute @workgroup_size(8, 8) fn sky(@builtin(global_invocation_id) id: vec3u) {
  let q = id.xy + K.tile.xy; if (K.tile.w == 1u) { textureStore(outSky, q, textureLoad(tPrev, q, 0)); return; } let n0 = textureDimensions(outSky).x; if (K.tile.w == 3u) { textureStore(outSky, q, blowUp((vec2f(q) + 0.5) * f32(QUICK) / f32(n0), QUICK)); return; }
  let N = f32(select(n0, QUICK, K.tile.w == 2u)); let d = hemiDir((vec2f(q) + 0.5) / N); let bg = atmosphere(normalize(vec3f(d.x, max(d.y, 0.004), d.z))); let ci = cirrus(d, bg); let c = clouds(d, bg, vec2f(q)); let grey = mix(vec3f(1), vec3f(lum(bg)) / max(bg, vec3f(1e-4)), K.cloud.y * 0.75); var o = vec4f((bg * grey * mix(1.0, 0.5, K.cloud.y) * ci.a + ci.rgb) * c.a + c.rgb, c.a * ci.a);
  if (K.tile.z > 0u) { o = mix(textureLoad(tPrev, q, 0), o, 0.45); } textureStore(outSky, q, o); // the last sky settles the noise of the march
}
fn wrapHash(p: vec3i, n: i32) -> vec3f { return hash33(vec3f((p % vec3i(n) + vec3i(n)) % vec3i(n)) + f32(n) * 0.17) ; }
fn worley(p: vec3f, n: i32) -> f32 { let i = vec3i(floor(p)); let f = fract(p); var d = 1.0; for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) { let g = vec3i(x, y, z); let r = vec3f(g) + wrapHash(i + g, n) - f; d = min(d, dot(r, r)); } } } return sqrt(d); }
fn grad3(i: vec3i, n: i32) -> vec3f { return normalize(wrapHash(i + 31, n) * 2.0 - 1.0 + 1e-4); }
fn perlin(p: vec3f, n: i32) -> f32 { let i = vec3i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); var r = 0.0; for (var k = 0; k < 8; k++) { let o = vec3i(k & 1, (k >> 1) & 1, k >> 2); let w = mix(1.0 - u, u, vec3f(o)); r += dot(grad3(i + o, n), f - vec3f(o)) * w.x * w.y * w.z; } return r; }
fn bil(p: vec3f, n: i32) -> f32 { return 1.0 - sat(worley(p * f32(n), n)); }
@compute @workgroup_size(4, 4, 4) fn noise3(@builtin(global_invocation_id) id: vec3u) { let p = (vec3f(id) + 0.5) / 128.0; let w1 = bil(p, 4); let w2 = bil(p, 9); let w3 = bil(p, 18); let w4 = bil(p, 32); let pf = sat(0.5 + 0.75 * (perlin(p * 4.0, 4) + 0.5 * perlin(p * 8.0, 8) + 0.25 * perlin(p * 16.0, 16))); let wf = w1 * 0.62 + w2 * 0.26 + w3 * 0.12; textureStore(outN3, id, vec4f(sat(remap(pf, wf * -0.55 + 0.02, 1.0) * 0.55 + wf * 0.55), w1 * 0.55 + w2 * 0.30 + w3 * 0.15, w2 * 0.5 + w3 * 0.3 + w4 * 0.2, 1)); }
