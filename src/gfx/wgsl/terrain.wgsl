struct TV { @builtin(position) clip: vec4f, @location(0) rel: vec3f, @location(1) prev: vec4f, @location(2) now: vec4f };
@group(2) @binding(0) var<storage, read> patches: array<vec4f>; // corner x z, size
fn patchPos(vi: u32, ii: u32) -> vec3f { let a = patches[ii]; let g = vec2u(vi % 17u, vi / 17u); let cell = a.z / 16.0; var w = a.xy + vec2f(g) * cell; w -= vec2f(g & vec2u(1)) * cell * tileMorph(w, a.z); return vec3f(w.x, groundAt(w), w.y); }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> TV { let p = patchPos(vi, ii) - F.cam.xyz; var o: TV; o.rel = p; o.clip = F.viewProj * vec4f(p, 1); o.now = F.viewProjNJ * vec4f(p, 1); o.prev = F.prevViewProj * vec4f(p, 1); return o; }
struct Mat { alb: vec3f, n: vec2f, r: f32, ao: f32 };
fn layerTex(l: f32, uv: vec2f, gx: vec2f, gy: vec2f) -> Mat { let a = textureSampleGrad(tAlbedo, sLin, uv, i32(l), gx, gy); let n = textureSampleGrad(tNormal, sLin, uv, i32(l), gx, gy); var o: Mat; o.alb = a.rgb; o.n = n.xy * 2.0 - 1.0; o.r = n.z; o.ao = n.w; return o; }
fn mixM(a: Mat, b: Mat, t: f32) -> Mat { var o: Mat; o.alb = mix(a.alb, b.alb, t); o.n = mix(a.n, b.n, t); o.r = mix(a.r, b.r, t); o.ao = mix(a.ao, b.ao, t); return o; }
struct FO { @location(0) col: vec4f, @location(1) vel: vec2f };
fn caustic(w: vec2f, dep: f32) -> f32 { let e = 0.02; let d = clamp(dep, 0.2, 5.0) * 0.32; let uv = w / 13.7; let s = 1.4 / 256.0; let l = clamp(log2(1.0 + dep * 0.35), 0.0, 2.5); let xp = textureSampleLevel(tSlopeC, sLin, uv + vec2f(s, 0), l).xy; let xm = textureSampleLevel(tSlopeC, sLin, uv - vec2f(s, 0), l).xy; let zp = textureSampleLevel(tSlopeC, sLin, uv + vec2f(0, s), l).xy; let zm = textureSampleLevel(tSlopeC, sLin, uv - vec2f(0, s), l).xy; let q = 1.0 / (2.0 * s * 13.7); let xx = (xp.x - xm.x) * q; let zz = (zp.y - zm.y) * q; let xz = (xp.y - xm.y) * q; let J = (1.0 - d * xx) * (1.0 - d * zz) - d * d * xz * xz; return clamp(0.22 / (abs(J) + 0.12) , 0.0, 3.2) + e * 0.0; }
@fragment fn fs(i: TV) -> FO {
  seekAO(i.prev);
  let w = i.rel.xz + F.cam.xz; let y = i.rel.y + F.cam.y; let dist = length(i.rel);
  var best = 6; var bd = 1.35; for (var k = 0; k < 7; k++) { let g = F.regions[k]; let d = distance(w, g.pos.xy) / g.pos.z; if (d < bd) { bd = d; best = k; } } let R = F.regions[best];
  // Seabed whose light the water above absorbs below half a percent cannot be seen, so it is not shaded either.
  let sunk = -y - 1.5; if (sunk > 0.0 && F.cam.y > 0.5) { let a = R.absorb.rgb; if (min(a.r, min(a.g, a.b)) * dist * sunk / (F.cam.y + sunk) > 5.5) { var q: FO; q.col = vec4f(R.tint.rgb * 0.05, 1); q.vel = (i.now.xy / i.now.w - i.prev.xy / i.prev.w) * vec2f(0.5, -0.5); return q; } }
  let e = 2.0; let dx = groundAt(w - vec2f(e, 0)) - groundAt(w + vec2f(e, 0)); let dz = groundAt(w - vec2f(0, e)) - groundAt(w + vec2f(0, e)); let gn = normalize(vec3f(dx, 2.0 * e, dz)); let slope = 1.0 - gn.y;
  let n2 = textureSample(tNoise, sLin, w / 61.0); let n3 = textureSample(tNoise, sLin, w / 13.0); let nn = (n2.r + n3.g) - 1.0;
  // The weights first, then only the layers that have any. Derivatives are taken before branching, so the picture is the same as sampling them all.
  let lod = smoothstep(60.0, 260.0, dist); let gx = dpdx(vec3f(w, y)); let gy = dpdy(vec3f(w, y)); let gLine = R.pos.w; let an = abs(gn); let side = an.x > an.z;
  let wg = smoothstep(gLine - 0.5, gLine + 0.9, y + nn * 1.6) * smoothstep(0.42, 0.2, slope + nn * 0.08); let wc = smoothstep(0.16, 0.34, slope + nn * 0.09); let wb = smoothstep(-0.7, -3.2, y + nn) * (1.0 - smoothstep(0.2, 0.4, slope));
  var m: Mat; if (wb < 0.998) {
    if (wc < 0.998) {
      if (wg < 0.998) { m = mixM(layerTex(R.layers.x, w / 4.2, gx.xy / 4.2, gy.xy / 4.2), layerTex(R.layers.x, w / 23.0, gx.xy / 23.0, gy.xy / 23.0), 0.3 + 0.6 * lod); }
      if (wg > 0.002) { m = mixM(m, mixM(layerTex(R.layers.y, w / 5.25, gx.xy / 5.25, gy.xy / 5.25), layerTex(R.layers.y, w / 23.0, gx.xy / 23.0, gy.xy / 23.0), 0.25 + 0.6 * lod), select(1.0, wg, wg < 0.998)); }
    }
    if (wc > 0.002) { let peak = best == 5 && y > 34.0 + 10.0 * nn; let lz = select(R.layers.z, 9.0, peak); let cv = select(vec2f(w.x, y), vec2f(w.y, y), side); let cx = select(gx.xz, gx.yz, side); let cy = select(gy.xz, gy.yz, side); var cm = mixM(layerTex(lz, cv / 7.0, cx / 7.0, cy / 7.0), layerTex(lz, cv / 38.0, cx / 38.0, cy / 38.0), 0.35 + 0.5 * lod); if (best == 5) { cm.alb *= select(iceTone(w, y, cm.ao), vec3f(1.5, 1.55, 1.7), peak); cm.alb = min(cm.alb, vec3f(0.93)); } m = mixM(m, cm, select(1.0, wc, wc < 0.998)); }
  }
  if (wb > 0.002) { m = mixM(m, layerTex(R.layers.w, w / 6.0, gx.xy / 6.0, gy.xy / 6.0), select(1.0, wb, wb < 0.998)); }
  var alb = m.alb * R.tint.rgb * (0.82 + 0.36 * n2.b); if (wg > 0.01 && (best == 0 || best == 1 || best == 6)) { // sward: bleached on the dry rises, deep in the hollows, tussocks between
    let big = textureSample(tNoise, sLin, w / 190.0 + 0.37); let tuft = textureSample(tNoise, sLin, w / 4.6); let dry = smoothstep(0.42, 0.66, big.r * 0.7 + n2.a * 0.3 + slope * 0.5) * select(1.0, 0.45, best == 1); let c1 = alb * mix(vec3f(0.80, 0.90, 0.70), vec3f(1.55, 1.24, 0.82), dry) * (0.62 + 0.76 * smoothstep(0.28, 0.72, tuft.g * 0.55 + n3.b * 0.45)); alb = mix(alb, c1, wg); }
  if (y < -2.0) { let reef = smoothstep(0.56, 0.74, n2.g + n3.r * 0.35 - 0.12) * R.tint.w * smoothstep(-2.0, -3.5, y) * smoothstep(-22.0, -12.0, y); alb = mix(alb, alb * mix(vec3f(0.42, 0.36, 0.3), vec3f(0.62, 0.3, 0.34), n3.b), reef); }
  // wet band left by the waves
  let reach = 0.25 + F.water.y * 0.35; let wet = max(smoothstep(reach + 0.35, reach - 0.1, y + nn * 0.25), F.misc.y * 0.8); alb *= mix(1.0, 0.5, wet); var rough = mix(max(m.r, select(0.82, 0.3, best == 5)), 0.18, wet * (1.0 - smoothstep(0.25, 0.5, slope)));
  let snow = F.misc2.w; if (best != 6) { let s = snow * smoothstep(0.5, 0.75, gn.y) * smoothstep(0.3, 1.2, y) * select(0.0, 1.0, best == 5); alb = mix(alb, vec3f(0.86, 0.9, 0.95), s * 0.7); }
  let ns = m.n * mix(1.0, 0.35, lod) * (1.0 - wet * 0.5); let n = normalize(gn + vec3f(ns.x, 0, -ns.y) * select(0.75, 0.9, slope > 0.3)); var c: vec3f;
  if (y < 0.0) { let dep = -y; let abso = F.regions[best].absorb.rgb; let sunT = exp(-abso * dep * 1.25); let ca = mix(1.0, caustic(w - F.sun.xz / max(F.sun.y, 0.2) * dep * 0.6, dep), smoothstep(0.05, 0.6, dep) * exp(-dep * 0.13)); let sh = sunShadow(i.rel, gn, i.clip.xy) * cloudShadow(w); c = alb / PI * F.sunCol.rgb * sh * max(dot(n, normalize(F.sun.xyz + vec3f(0, 0.7, 0))), 0.0) * sunT * ca * 0.9 + alb * skyAt(vec3f(0, 1, 0), 7.0) * exp(-abso * dep * 1.5) * 0.85 + alb * lampLight(i.rel, vec3f(0, 1, 0)) * exp(-dep * 0.4); }
  else { c = shade(i.rel, n, alb, rough, 0.0, m.ao, 0.0, i.clip.xy); c = applyFog(c, i.rel); }
  if (best == 3) { let r2 = length(w - F.regions[3].pos.xy); let lava = smoothstep(52.0, 34.0, r2 + n3.r * 14.0) * smoothstep(0.52, 0.66, n2.r + n3.b * 0.3) * smoothstep(-9.0, -5.0, y); c += vec3f(9.0, 1.6, 0.18) * lava * 0.0; }
  var o: FO; o.col = vec4f(c, 1); o.vel = (i.now.xy / i.now.w - i.prev.xy / i.prev.w) * vec2f(0.5, -0.5); return o;
}
@vertex fn vsShadow(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> @builtin(position) vec4f { let q = SV.m * vec4f(patchPos(vi, ii) - F.cam.xyz, 1.0); return q; }
struct SVu { m: mat4x4f }; @group(3) @binding(0) var<uniform> SV: SVu;
// mirror image for water reflections
@vertex fn vsRefl(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> TV { let p = patchPos(vi, ii) - F.cam.xyz; var o: TV; o.rel = p; o.clip = SV.m * vec4f(p, 1); o.now = o.clip; o.prev = o.clip; return o; }
@fragment fn fsRefl(i: TV) -> @location(0) vec4f { let w = i.rel.xz + F.cam.xz; let y = i.rel.y + F.cam.y; if (y < -0.4) { discard; } let e = 2.5; let gn = normalize(vec3f(groundAt(w - vec2f(e, 0)) - groundAt(w + vec2f(e, 0)), 2.0 * e, groundAt(w - vec2f(0, e)) - groundAt(w + vec2f(0, e)))); var best = 6; var bd = 1.35; for (var k = 0; k < 7; k++) { let g = F.regions[k]; let d = distance(w, g.pos.xy) / g.pos.z; if (d < bd) { bd = d; best = k; } } let R = F.regions[best]; let slope = 1.0 - gn.y; var l = select(R.layers.x, R.layers.y, y > R.pos.w); l = select(l, R.layers.z, slope > 0.25); let a = textureSampleLevel(tAlbedo, sLin, w / 23.0, i32(l), 4.0).rgb * R.tint.rgb; return vec4f(applyFog(shade(i.rel, gn, a, 0.9, 0.0, 1.0, 0.0, i.clip.xy), i.rel), 1); }
