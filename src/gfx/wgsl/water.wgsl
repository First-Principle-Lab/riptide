@group(1) @binding(5) var tSlopeA: texture_2d<f32>;
@group(1) @binding(6) var tSlopeB: texture_2d<f32>;
@group(1) @binding(7) var tFoam: texture_2d<f32>;
@group(1) @binding(8) var tSweNF: texture_2d<f32>;
@group(1) @binding(9) var tSweNC: texture_2d<f32>;
@group(1) @binding(10) var tRefl: texture_2d<f32>;
@group(1) @binding(11) var tScene: texture_2d<f32>;
@group(1) @binding(12) var tDepth: texture_depth_2d;
@group(2) @binding(0) var<storage, read> tiles: array<vec4f>;
// corner x z, size
struct VO { @builtin(position) clip: vec4f, @location(0) rel: vec3f, @location(1) w: vec2f, @location(2) a: vec4f, @location(3) gn: vec3f, @location(4) prev: vec4f, @location(5) now: vec4f, @location(6) h: f32 };
const TQ = 33u;
fn gridPos(vi: u32, ii: u32) -> vec3f { let t = tiles[ii]; let g = vec2u(vi % TQ, vi / TQ); let cell = t.z / 32.0; var w = t.xy + vec2f(g) * cell; w -= vec2f(g & vec2u(1)) * cell * tileMorph(w, t.z); let d = length(vec3f(w - F.cam.xz, F.cam.y)); return vec3f(w, 1.0 - smoothstep(900.0, 2400.0, d) * 0.85); }
fn swellNormal(w: vec2f) -> vec3f { let x = auxAt(w); let dep = max(0.0, -groundAt(w)); let k = length(x.g); if (k < 1e-4) { return vec3f(0, 1, 0); } let e = min(0.12, 0.35 * k); let a = swellAt(x, e, dep); let b = swellAt(x, -e, dep); let u = x.g / k; let ds = 2.0 * e / k; let dh = (a.h - b.h) / ds; let dl = 1.0 + dot(a.lean - b.lean, u) / ds; return vec3f(-u.x * dh, max(dl, 0.03), -u.y * dh); }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let g = gridPos(vi, ii); let w = g.xy; let s = surface(w); let p = vec3f(mix(w.x, s.pos.x, g.z), s.pos.y * g.z, mix(w.y, s.pos.z, g.z)) - F.cam.xyz;
  var o: VO; o.rel = p; o.w = w; o.a = vec4f(s.brk, s.crest, s.dep, s.att); o.gn = swellNormal(w); o.h = s.h; o.clip = F.viewProj * vec4f(p, 1); o.now = F.viewProjNJ * vec4f(p, 1); o.prev = F.prevViewProj * vec4f(p, 1); return o;
}
// top-down height probe for the test interface: same vertices, height written to a float target
struct PV { @builtin(position) clip: vec4f, @location(0) y: f32 };
struct Probe { c: vec4f }; @group(3) @binding(0) var<uniform> PR: Probe;
@vertex fn vsProbe(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> PV { let g = gridPos(vi, ii); let s = surface(g.xy); var o: PV; o.clip = vec4f((s.pos.x - PR.c.x) / PR.c.z, -(s.pos.z - PR.c.y) / PR.c.z, 0.5 + s.pos.y * 0.005, 1); o.y = s.pos.y; return o; }
@fragment fn fsProbe(i: PV) -> @location(0) vec4f { return vec4f(i.y, 0, 0, 1); }

fn linDepth(z: f32) -> f32 { return 0.1 / max(z, 1e-7); }
struct FO { @location(0) col: vec4f, @location(1) vel: vec2f };
fn foamTex(uv: vec2f) -> vec3f { let a = textureSample(tNoise, sLin, uv); let b = textureSample(tNoise, sLin, uv * 2.9 + 0.4); return vec3f(a.a, b.a, a.r); }
@fragment fn fs(i: VO, @builtin(front_facing) front: bool) -> FO {
  let dist = length(i.rel); let v = -i.rel / dist; let W = i.rel.xz + F.cam.xz; let foot = dist * F.res.w * 1.1 / max(abs(v.y), 0.06);
  // slopes of every cascade, filtered; what filtering removes comes back as roughness
  let sa = textureSample(tSlopeA, sLin, i.w / 512.0); let sb = textureSample(tSlopeB, sLin, i.w / 61.0); let uvC = i.w / 13.7; let sc = textureSample(tSlopeC, sLin, uvC); let sc2 = textureSample(tSlopeC, sLin, uvC * 0.377 + 0.21);
  let calm = mix(0.35, 1.0, i.a.w); let J = (1.0 + sa.z + sb.z) * (1.0 + sa.w + sb.w); let fade = 1.0 / (1.0 + foot * 0.02); let gust = 0.72 + 0.56 * textureSample(tNoise, sLin, (W + F.wind.xy * F.cam.w * 0.6) / 310.0).r;
  var sl = vec2f((sa.x + sb.x) / max(0.45, 1.0 + (sa.z + sb.z) * i.a.w), (sa.y + sb.y) / max(0.45, 1.0 + (sa.w + sb.w) * i.a.w)) * i.a.w + (sc.xy + sc2.xy * 0.55) * calm * gust;
  let geo = i.gn / max(i.gn.y, 0.04); sl -= geo.xz; let nf = textureSampleLevel(tSweNF, sLin, W / 128.0, 0.0); let nc = textureSampleLevel(tSweNC, sLin, W / 640.0, 0.0); let cf = W / 0.5 - vec2f(F.swe.xy); let cc = W / 2.5 - vec2f(F.swe.zw); let inF = all(cf > vec2f(3)) && all(cf < vec2f(252)); let inC = all(cc > vec2f(3)) && all(cc < vec2f(252)); if (inF) { sl += nf.xy; } if (inC) { sl += nc.xy; }
  if (F.misc.x > 0.02) { let t = F.cam.w * 1.6; for (var k = 0; k < 2; k++) { let q = W * (1.8 + f32(k) * 0.9) + f32(k) * 7.3; let ci = floor(q); let h = hash22(ci); let f = fract(q) - 0.2 - 0.6 * h; let ph = fract(t + h.x * 7.0); let r = length(f); let ring = sin((r - ph * 0.45) * 46.0) * smoothstep(0.09, 0.0, abs(r - ph * 0.45)) * (1.0 - ph); sl += f / max(r, 0.02) * ring * 0.3 * F.misc.x * smoothstep(40.0, 8.0, dist); } }
  let lostC = smoothstep(0.02, 0.7, foot); let lostB = smoothstep(0.6, 7.0, foot); let lostA = smoothstep(4.0, 90.0, foot); let mssL = F.mss.z * 1.3 * calm * calm * gust * lostC + (F.mss.y * lostB + F.mss.x * lostA) * i.a.w * i.a.w;
  var n = normalize(vec3f(-sl.x, 1.0, -sl.y)); let grazing = dot(n, v); if (front) { if (grazing < 0.03) { n = normalize(n + v * (0.03 - grazing)); } }
  let alpha = clamp(sqrt(0.0004 + mssL * 2.0), 0.02, 0.6); let rw = regionWater(W); let L = F.sun.xyz; let uv = i.clip.xy * F.res.zw; let zs = textureLoad(tDepth, vec2i(i.clip.xy), 0); let own = linDepth(i.clip.z); var o: FO; o.vel = (i.now.xy / i.now.w - i.prev.xy / i.prev.w) * vec2f(0.5, -0.5);
  if (!front) { // seen from below: Snell's window, total reflection outside it
    let nd = -n; let r = refract(-v, nd, 1.333); let tir = dot(r, r) < 0.01; let fr = select(0.02 + 0.98 * pow(1.0 - sat(dot(nd, v)), 5.0), 1.0, tir); let up = textureSampleLevel(tScene, sClamp, clamp(uv + n.xz * 0.05, vec2f(0.002), vec2f(0.998)), 0.0).rgb; let sky = select(vec3f(0), mix(skyAt(r, 1.0), up, 0.6) + F.sunCol.rgb * pow(max(dot(r, L), 0.0), 900.0) * 6.0, !tir); let inside = rw.scatter * (skyAt(vec3f(0, 1, 0), 7.0) + F.sunCol.rgb * max(L.y, 0.0) * 0.06) * 0.7;
    o.col = vec4f(mix(sky * 0.92, inside, fr), 1); return o; }
  // refraction and depth
  let thick0 = max(linDepth(zs) - own, 0.0); let refr = clamp(n.xz, vec2f(-0.3), vec2f(0.3)) * clamp(thick0 * 0.10, 0.0, 0.5) / max(dist * 0.12, 1.0) * 0.30; var ruv = clamp(uv + vec2f(refr.x, refr.y), vec2f(0.001), vec2f(0.999)); let dimD = F.res.xy; var zr = textureLoad(tDepth, vec2i(ruv * dimD), 0); if (linDepth(zr) < own) { ruv = uv; zr = zs; }
  let ray = max(linDepth(zr) - own, 0.0) * dist / max(own, 0.01); let bed = textureSampleLevel(tScene, sClamp, ruv, 0.0).rgb; let ext = rw.absorb; let tr = exp(-ext * min(ray, 400.0)); let vert = ray * max(v.y, 0.05);
  let sunS = sunShadow(i.rel, vec3f(0, 1, 0), i.clip.xy) * cloudShadow(W); let skyUp = skyAt(vec3f(0, 1, 0), 7.0); let lamps = lampLight(i.rel + vec3f(0, 1, 0), vec3f(0, 1, 0));
  let ins = rw.scatter * (skyUp * 1.0 + F.sunCol.rgb * sunS * max(L.y, 0.0) * 0.2 + lamps * 0.35);
  // light through thin crests
  let bh = max(i.h, 0.0) * 0.55 + i.a.y * i.a.x * 1.2; let ss = pow(sat(dot(-v, normalize(L + n * 0.35)) * 0.5 + 0.5), 5.0) * sat(bh) * sat(1.0 - abs(n.y) * 0.72) * 3.2; let sss = (rw.scatter * 3.4 + vec3f(0.0, 0.012, 0.01)) * F.sunCol.rgb * sunS * ss * 0.55 + rw.scatter * skyUp * sat(bh * 0.5) * 0.8;
  var body = bed * tr + ins * (1.0 - exp(-(ext * 0.8 + 0.05) * ray)) + sss;
  // reflection of the real scene, then sky
  let nv = max(dot(n, v), 0.02); let fr = (0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.0 * alpha)) / (1.0 + 18.0 * alpha * alpha)); let r = reflect(-v, normalize(mix(n, vec3f(0, 1, 0), 0.15 * alpha))); let rr = normalize(vec3f(r.x, abs(r.y) + 0.01, r.z)); let ripple = sqrt(0.0009 * F.wind.z * gust * calm); let dr = max(length(dpdx(rr)), length(dpdy(rr))) * 700.0; var env = skyAt(rr, clamp(max((alpha + ripple) * 9.0 + 1.0, log2(max(dr, 1.0)) - 0.5), 0.0, 6.0));
  // Mirror image: a facet tilted by s sends the eye 2s higher, whatever the distance. Off the edge of the image only sky is left.
  let side = vec2f(F.viewProjNJ[0].x, F.viewProjNJ[2].x); let slv = dot(sl, normalize(v.xz)); let puv = uv + vec2f(dot(n.xz, side) * 0.42, -slv * 0.62); // How far the mirror image jumps from one pixel to the next says how much of it this pixel covers: four taps along that stretch, each blurred to its share. Ripples too fine for the map (wind raised) blur it too.
  let hdim = F.res.xy * 0.5; let gx = dpdx(puv) * hdim; let gy = dpdy(puv) * hdim; let lx = length(gx); let ly = length(gy); let maj = select(gy, gx, lx > ly) / hdim; let big = min(max(lx, ly), 48.0); let small = min(min(lx, ly), 48.0);
  let lod = clamp(max(alpha + ripple, 0.0) * 7.0 + log2(max(max(small, big * 0.25), 1.0)), 0.0, 4.5); let span = maj * min(1.0, 48.0 / max(max(lx, ly), 1e-3)); var pl = vec4f(0); for (var k = 0; k < 4; k++) { pl += 0.25 * textureSampleLevel(tRefl, sClamp, clamp(puv + span * (f32(k) - 1.5) * 0.25, vec2f(0.003), vec2f(0.997)), lod); } pl = vec4f(pl.rgb / max(pl.a, 1e-3), pl.a); env = mix(env, pl.rgb, pl.a * smoothstep(1.0, 0.6, length(n.xz)) * smoothstep(1.12, 0.98, puv.y));
  let h = normalize(v + L); let nh = max(dot(n, h), 0.0); let nl = max(dot(n, L), 0.0); let spec = min(ggxD(nh, max(alpha, 0.018)) * smithV(nv, nl, alpha) * (0.02 + 0.98 * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * nl, 40.0) * F.sunCol.rgb * sunS;
  // foam: persistent map near the rider, instantaneous whitecaps beyond it
  let fw = W / 0.25 - vec2f(F.foamWin.xy); let e = min(min(fw.x, fw.y), 1024.0 - max(fw.x, fw.y)); let near = smoothstep(12.0, 90.0, e); let fm = textureSampleLevel(tFoam, sLin, W / 256.0, 0.0); let cap = smoothstep(0.42, 0.05, J) * i.a.w * smoothstep(0.5, 1.6, F.water.y) + i.a.x * i.a.y * 0.9; let lap = textureSampleLevel(tNoise, sLin, W / 23.0 + vec2f(F.cam.w * 0.011, F.cam.w * -0.007), 0.0).r; let shoreF = smoothstep(0.10 + 0.95 * smoothstep(0.35, 0.75, lap), 0.02, vert) * (0.30 + 0.5 * smoothstep(0.4, 0.7, lap)) * smoothstep(260.0, 50.0, dist);
  let fuv = W / 6.4 + n.xz * 0.02; let f1 = textureSample(tAlbedo, sLin, fuv, 47).rgb; let f2 = textureSample(tAlbedo, sLin, vec2f(W.x * 0.8 - W.y * 0.6, W.x * 0.6 + W.y * 0.8) / 2.3, 47).rgb; let f3 = textureSample(tAlbedo, sLin, W / 1.1, 47).rgb; let far = smoothstep(0.05, 0.5, foot / 6.4);
  let fresh = mix(cap, fm.x, near) + shoreF * (0.6 + 0.4 * f1.z); let sk = textureSampleLevel(tNoise, sLin, vec2f(W.x * 0.92 + W.y * 0.39, (W.y * 0.92 - W.x * 0.39) * 4.5) / 70.0, 0.0); let old = mix(cap * 0.5, fm.y, near) * mix(0.12, 1.0, smoothstep(0.36, 0.66, sk.r * 0.6 + sk.g * 0.4));
  let lace = f1.r * 0.62 + f2.r * 0.38; let dA = 0.88 * (1.0 - exp(-fresh * 1.9)); let dB = sat(old * 0.62); let ed = min(fwidth(lace) * 0.8 + fwidth(dA + dB) * 0.6, 0.45); let near1 = smoothstep(1.02 - dA - ed, 1.24 - dA + ed, lace + dA * 0.22); let near2 = smoothstep(0.98 - dB - ed, 1.22 - dB + ed, lace) * 0.72; let cov = sat(mix(max(near1, near2), max(dA * 0.8, dB * 0.4), far));
  let froth = mix(f3.g * 0.55 + f2.g * 0.45, 0.5, far); let body1 = sat((lace - (0.98 - max(dA, dB))) * 2.0); let fn1 = normalize(n + vec3f(f3.g - f1.g, 0, f2.g - f3.r) * 1.7 * (1.0 - far)); let pit = mix(smoothstep(0.24 - ed, 0.62 + ed, f3.g * 0.45 + f2.r * 0.30 + f1.g * 0.25 + max(dA, dB) * 0.16), 1.0, far); let thick = 0.42 + 0.30 * froth + 0.36 * body1; let fcol = mix(vec3f(0.46, 0.66, 0.70), vec3f(0.84, 0.87, 0.88), smoothstep(0.05, 0.75, body1 * (0.45 + 0.75 * froth))) * min(thick, 1.0) * mix(0.55, 1.0, pit) * (mix(F.sunCol.rgb, vec3f(lum(F.sunCol.rgb)), 0.35) * sunS * (0.42 + 0.78 * max(dot(fn1, L), 0.0)) / PI + ambient(n) + lamps); body = mix(body, body + rw.scatter * 4.0 * skyUp, sat(old * 0.5));
  var c = mix(body, env, fr) + spec * (1.0 - cov) + lamps * alpha * 0.1; c = mix(c, fcol, cov * mix(1.0, 0.8, smoothstep(200.0, 900.0, dist)) * (0.62 + 0.38 * smoothstep(0.1, 0.6, body1)) * mix(0.66, 1.0, pit)); c = mix(bed, c, smoothstep(0.0, 0.05, ray));
  o.col = vec4f(applyFog(c, i.rel), 1); return o;
}
