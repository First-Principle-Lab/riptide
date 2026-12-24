// Ambient occlusion: horizons traced through this frame's solid depth at half size, read back by next frame's lighting through its motion vectors.
@group(1) @binding(0) var tDep: texture_depth_2d;
@group(1) @binding(1) var tRaw: texture_2d<f32>;
@group(1) @binding(2) var outAO: texture_storage_2d<rgba16float, write>;
fn lz(p: vec2f) -> f32 { return 0.1 / max(textureLoad(tDep, vec2i(clamp(p, vec2f(0), F.res.xy - 1.0)), 0), 1e-7); }
fn vpos(px: vec2f, z: f32) -> vec3f { let n = (px * F.res.zw * 2.0 - 1.0) * vec2f(F.res.x * F.res.w, -1.0) * F.sunCol.w; return vec3f(n * z, -z); }
fn at(px: vec2f) -> vec3f { return vpos(px, lz(px)); }
fn fastAcos(x: f32) -> f32 { let a = abs(x); let r = (-0.156583 * a + 1.570796) * sqrt(max(1.0 - a, 0.0)); return select(3.14159265 - r, r, x >= 0.0); }
@compute @workgroup_size(8, 8) fn trace(@builtin(global_invocation_id) id: vec3u) {
  let sz = vec2f(textureDimensions(outAO)); let k = F.res.xy / sz; let px = floor((vec2f(id.xy) + 0.5) * k) + 0.5; let z = lz(px); if (z > 1500.0) { textureStore(outAO, id.xy, vec4f(1, z, 0, 0)); return; }
  let P = vpos(px, z); let l = at(px - vec2f(1, 0)); let r = at(px + vec2f(1, 0)); let u = at(px - vec2f(0, 1)); let d = at(px + vec2f(0, 1));
  let dx = select(r - P, P - l, abs(l.z - P.z) < abs(r.z - P.z)); let dy = select(u - P, P - d, abs(d.z - P.z) < abs(u.z - P.z)); var N = normalize(cross(dx, dy)); let V = normalize(-P); if (dot(N, V) < 0.0) { N = -N; }
  let R = clamp(z * 0.055, 0.55, 14.0); let rp = min(R / (z * F.sunCol.w) * 0.5 * F.res.y, 150.0); if (rp < 2.0) { textureStore(outAO, id.xy, vec4f(1, z, 0, 0)); return; }
  let n0 = ign(vec2f(id.xy), F.misc2.z); let n1 = fract(n0 * 7.13 + 0.37); var occ = 0.0; let ir = 1.0 / (R * R);
  for (var s = 0; s < 2; s++) { let ph = (f32(s) + n0) * 1.5707963; let o = vec2f(cos(ph), sin(ph)); let D = vec3f(o.x, -o.y, 0.0); let ax = normalize(cross(D, V)); let O = normalize(D - V * dot(D, V)); let pn = N - ax * dot(N, ax); let pl = length(pn) + 1e-5; let cn = clamp(dot(pn, V) / pl, -1.0, 1.0); let n = sign(dot(pn, O)) * fastAcos(cn); var h = vec2f(-1.0);
    for (var j = 0; j < 5; j++) { let q = (f32(j) + n1) / 5.0; let t = max(q * q * rp, 1.0 + f32(j)); let a = at(px + o * t) - P; let b = at(px - o * t) - P; let la = dot(a, a); let lb = dot(b, b); h.x = max(h.x, mix(-1.0, dot(a, V) * inverseSqrt(la + 1e-9), sat(1.35 - la * ir * 1.35))); h.y = max(h.y, mix(-1.0, dot(b, V) * inverseSqrt(lb + 1e-9), sat(1.35 - lb * ir * 1.35))); }
    let h1 = n + min(fastAcos(h.x) - n, 1.5707963); let h2 = n + max(-fastAcos(h.y) - n, -1.5707963); occ += pl * 0.25 * ((-cos(2.0 * h1 - n) + cn + 2.0 * h1 * sin(n)) + (-cos(2.0 * h2 - n) + cn + 2.0 * h2 * sin(n))); }
  textureStore(outAO, id.xy, vec4f(sat(occ * 0.5), z, 0, 0));
}
@compute @workgroup_size(8, 8) fn blur(@builtin(global_invocation_id) id: vec3u) {
  let c = textureLoad(tRaw, id.xy, 0).xy; let m = vec2i(textureDimensions(tRaw)) - 1; var s = c.x; var w = 1.0; for (var y = -2; y <= 1; y++) { for (var x = -2; x <= 1; x++) { let q = textureLoad(tRaw, clamp(vec2i(id.xy) + vec2i(x, y), vec2i(0), m), 0).xy; let k = sat(1.0 - abs(q.y - c.y) / (c.y * 0.04 + 0.03)); s += q.x * k; w += k; } } textureStore(outAO, id.xy, vec4f(s / w, c.y, 0, 0));
}
