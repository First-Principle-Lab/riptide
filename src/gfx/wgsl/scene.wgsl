// Bind group 0 for everything that draws the world: frame constants and shared fields.
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var sLin: sampler;          // trilinear repeat, anisotropic
@group(0) @binding(2) var sClamp: sampler;        // trilinear clamp
@group(0) @binding(3) var sShadow: sampler_comparison;
@group(0) @binding(4) var tShadow: texture_depth_2d_array;
@group(0) @binding(5) var tSkyA: texture_2d<f32>;
@group(0) @binding(6) var tSkyB: texture_2d<f32>;
@group(0) @binding(7) var tHeight: texture_2d<f32>;
@group(0) @binding(8) var tNoise: texture_2d<f32>; // tiling rgba noise, 256
@group(0) @binding(9) var tAlbedo: texture_2d_array<f32>;
@group(0) @binding(10) var tNormal: texture_2d_array<f32>;
@group(0) @binding(11) var tLights: texture_3d<f32>; // lamp irradiance volume of the current region
@group(0) @binding(12) var<uniform> LV: array<vec4f, 4>; // light volume origin and 1/size
@group(0) @binding(13) var tSlopeC: texture_2d<f32>;
@group(0) @binding(14) var tAO: texture_2d<f32>; // occlusion and distance of the last frame's solid scene
var<private> gAO: f32 = 1.0;
/** Look up occlusion where this point stood a frame ago. */
fn seekAO(prev: vec4f) { let uv = prev.xy / max(prev.w, 0.01) * vec2f(0.5, -0.5) + 0.5; if (any(uv < vec2f(0)) || any(uv > vec2f(1))) { gAO = 1.0; return; } let a = textureSampleLevel(tAO, sClamp, uv, 0.0).xy; gAO = mix(1.0, a.x, sat(2.0 - abs(a.y - prev.w) / (prev.w * 0.02 + 0.06))); }
fn aoTint(ao: f32, alb: vec3f) -> vec3f { let a = 2.0404 * alb - 0.3324; let b = -4.7951 * alb + 0.6417; let c = 2.7552 * alb + 0.6903; return max(vec3f(ao), ((ao * a + b) * ao + c) * ao); }

fn skyAt(d: vec3f, lod0: f32) -> vec3f { let uv = hemiUV(d); let lod = lod0 + sat(lod0); return mix(textureSampleLevel(tSkyA, sClamp, uv, lod).rgb, textureSampleLevel(tSkyB, sClamp, uv, lod).rgb, F.fogCol.w); }
fn cloudShadow(p: vec2f) -> f32 { let q = (p + F.wind.xy * F.cam.w * 2.2) / 2600.0; let n = textureSampleLevel(tNoise, sLin, q, 0.0).r * 0.65 + textureSampleLevel(tNoise, sLin, q * 2.7 + 0.31, 0.0).g * 0.35; return 1.0 - F.mss.w * smoothstep(0.62 - F.misc2.y * 0.3, 0.8 - F.misc2.y * 0.25, n); }
fn shadowTap(uv: vec2f, c: i32, z: f32) -> f32 { return textureSampleCompareLevel(tShadow, sShadow, uv, c, z); }
/** Sunlight visibility at camera-relative position p. */
fn sunShadow(p: vec3f, n: vec3f, px: vec2f) -> f32 {
  let d = length(p); if (d > F.cascades.z) { return 1.0; }
  let c = select(select(2, 1, d < F.cascades.y * 0.94), 0, d < F.cascades.x * 0.94); let r = select(select(F.cascades.z, F.cascades.y, c == 1), F.cascades.x, c == 0);
  let texel = 2.0 * r / 2048.0; let q = F.shadow[c] * vec4f(p + n * texel * 1.6, 1.0); let uv = q.xy; if (any(uv < vec2f(0.002)) || any(uv > vec2f(0.998))) { return 1.0; }
  let a = ign(px, F.misc2.z) * TAU; let rot = vec2f(cos(a), sin(a)); let k = select(1.4, 2.1, c == 0) / 2048.0; var s = 0.0;
  let o0 = vec2f(rot.x, rot.y) * k; let o1 = vec2f(-rot.y, rot.x) * k; s += shadowTap(uv + o0, c, q.z); s += shadowTap(uv - o0, c, q.z); s += shadowTap(uv + o1 * 0.6, c, q.z); s += shadowTap(uv - o1 * 0.6, c, q.z); s += shadowTap(uv, c, q.z);
  return mix(s * 0.2, 1.0, smoothstep(F.cascades.z * 0.86, F.cascades.z, d));
}
/** Headlamp and dash glow of the player's craft, lit after dusk. LV[2] = bow, camera-relative, and level; LV[3] = heading. */
/** A photographer's flash at the camera, held a little up and to the left. LV[3].w = its strength. */
fn flashLight(p: vec3f, n: vec3f) -> vec3f { if (LV[3].w <= 0.0) { return vec3f(0); } let up = vec3f(0, 0.9, 0); let d = p - up; let r2 = dot(d, d); let nl = sat(-dot(n, d) / sqrt(r2 + 1e-3)); return vec3f(1.0, 0.97, 0.92) * (0.12 + 0.88 * nl) * 34.0 / (4.0 + r2) * exp(-r2 * 0.004) * LV[3].w; }
fn rigLight(p: vec3f, n: vec3f) -> vec3f { if (LV[2].w <= 0.0) { return vec3f(0); } let d = p - LV[2].xyz; let r2 = dot(d, d); if (r2 > 4900.0) { return vec3f(0); } let r = sqrt(r2) + 1e-3; let v = d / r; let c = dot(v, LV[3].xyz); let hot = smoothstep(0.90, 1.0, c); let beam = (0.70 * hot * hot + 0.22 * smoothstep(0.70, 0.99, c) + 0.05 * smoothstep(0.2, 0.9, c)) * (0.25 + 0.75 * sat(-dot(n, v) * 1.6 + 0.15)) * 26.0 / (14.0 + r2 * 0.10) * smoothstep(70.0, 35.0, r); let g = d - vec3f(-LV[3].x, 0.9, -LV[3].z) * 2.2; let glow = 0.50 / (1.0 + dot(g, g) * 0.28) * (0.55 + 0.45 * sat(-dot(n, normalize(g)))); return (vec3f(1.0, 0.93, 0.80) * beam + vec3f(0.80, 0.90, 1.0) * glow) * LV[2].w; }
fn lampLight(p: vec3f, n: vec3f) -> vec3f { let rig = rigLight(p, n) + flashLight(p, n); let q = (p + F.cam.xyz + n * 1.5 - LV[0].xyz) * LV[1].xyz; if (any(q < vec3f(0)) || any(q > vec3f(1)) || LV[1].w <= 0.0) { return rig; } let c = textureSampleLevel(tLights, sClamp, q, 0.0); return rig + c.rgb * c.rgb * LV[1].w; }
/** Aerial perspective. */
fn applyFog(col: vec3f, p: vec3f) -> vec3f {
  let d = length(p); let v = p / max(d, 1e-3); let y0 = max(F.cam.y, 0.0); let h = F.fog.y; let dy = v.y * d;
  let e0 = exp(-y0 / h); let integ = select(e0 * d, e0 * (1.0 - exp(-dy / h)) * h / v.y, abs(v.y) > 1e-3); let far = max(d - 30.0, 0.0) * 0.000035;
  let t = exp(-F.fog.x * integ - far); let s = max(dot(v, F.sun.xyz), 0.0);
  let hv = normalize(vec3f(v.x, max(v.y, 0.02) + 0.05, v.z)); let fc = skyAt(hv, 5.5) * F.fogCol.rgb + F.sunCol.rgb * (pow(s, 24.0) * 0.045 + pow(s, 4.0) * 0.012) * F.fog.w; return col * t + fc * (1.0 - t);
}
fn ambient(n: vec3f) -> vec3f { let up = n.y * 0.5 + 0.5; let s = skyAt(normalize(vec3f(n.x, abs(n.y) + 0.35, n.z)), 7.0); let g = F.under.rgb * 1.4 + skyAt(vec3f(0, 1, 0), 8.0) * 0.09 + F.sunCol.rgb * max(F.sun.y, 0.0) * 0.012; return mix(g, s, up); }
/** Sum of direct sun, sky, lamps for a standard surface. */
fn shade(p: vec3f, n: vec3f, alb: vec3f, rough0: f32, metal: f32, ao: f32, trans: f32, px: vec2f) -> vec3f {
  let v = -normalize(p); let rough = clamp(rough0, 0.06, 1.0); let a = rough * rough; let l = F.sun.xyz; let nlr = dot(n, l); let nl = max(nlr, 0.0); let nv = max(dot(n, v), 1e-3);
  let sh = sunShadow(p, n, px) * cloudShadow(p.xz + F.cam.xz); let h = normalize(l + v); let f0 = mix(vec3f(0.04), alb, metal); let fr = fresnel(max(dot(v, h), 0.0), f0);
  let spec = fr * ggxD(max(dot(n, h), 0.0), a) * smithV(nv, nl, a); let dif = alb * (1.0 - metal) / PI;
  let mic = sat(nl + 2.0 * gAO * gAO * ao - 0.35); let oc = ao * gAO; let oc3 = aoTint(oc, alb); var c = (dif * nl + spec * nl) * F.sunCol.rgb * sh * mic; c += alb * trans * F.sunCol.rgb * sh * (max(-nlr, 0.0) * 0.6 + 0.25 * pow(max(dot(-v, l), 0.0), 4.0)) / PI;
  let r = reflect(-v, n); let env = skyAt(r, rough * 7.0) * smoothstep(-0.35, 0.15, r.y) + F.under.rgb * smoothstep(0.1, -0.4, r.y); let fe = f0 + (max(vec3f(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
  c += ambient(n) * alb * (1.0 - metal) * oc3 + env * fe * (1.0 - 0.5 * rough) * sat(pow(nv + oc, exp2(-16.0 * rough - 1.0)) - 1.0 + oc); let lamp = lampLight(p, n); c += lamp * (alb * (1.0 - metal) + fe * 0.4) * (0.4 + 0.6 * oc); c += F.flash.rgb * alb * (n.y * 0.4 + 0.6);
  return c;
}
fn groundTex(i: vec2i) -> f32 { return textureLoad(tHeight, clamp(i, vec2i(0), vec2i(2047)), 0).r; }
fn groundAt(w: vec2f) -> f32 { let f = clamp((w + 2560.0) / 2.5 - 0.5, vec2f(0), vec2f(2045.9)); let i = vec2i(f); let u = f - vec2f(i); return mix(mix(groundTex(i), groundTex(i + vec2i(1, 0)), u.x), mix(groundTex(i + vec2i(0, 1)), groundTex(i + vec2i(1, 1)), u.x), u.y); }
struct RW { absorb: vec3f, scatter: vec3f, foam: f32, id: i32, w: f32 };
/** Blend of regional water colours at world xz. The last entry is open sea and always present. */
fn regionWater(w: vec2f) -> RW { var o: RW; o.absorb = F.regions[6].absorb.rgb * 0.22; o.scatter = F.regions[6].scatter.rgb * 0.22; var s = 0.22; var b = 0.0; o.id = 6; for (var i = 0; i < 6; i++) { let g = F.regions[i]; let k = smoothstep(g.pos.z * 1.35, g.pos.z * 0.75, distance(w, g.pos.xy)) * 3.0; o.absorb += g.absorb.rgb * k; o.scatter += g.scatter.rgb * k; s += k; if (k > b) { b = k; o.id = i; } } o.absorb /= s; o.scatter /= s; o.w = sat(b / 3.0); return o; }

/** Continuous level of detail for square tiles: how far a vertex has slid onto its parent's grid. Matches quadtree() in lod.ts. */
fn tileMorph(w: vec2f, size: f32) -> f32 { let d = length(vec3f(w - F.cam.xz, F.cam.y * 0.8)); return sat((d - size * 3.42) / (size * 0.58)); }
/** Glacier ice: yearly layers that dip and wander, old blue ice in the cracks and at the foot. */
fn iceTone(w: vec2f, y: f32, ao: f32) -> vec3f { let g = textureSampleLevel(tNoise, sLin, w / 170.0, 0.0); let s = textureSampleLevel(tNoise, sLin, vec2f((w.x + w.y) * 0.003, (y + (w.x - w.y) * 0.06 + g.r * 16.0) * 0.045), 0.0); let b = sat(0.75 * smoothstep(0.50, 0.72, s.g) + 0.5 * (1.0 - ao) + 0.55 * smoothstep(3.0, 0.0, y) + 0.4 * smoothstep(0.55, 0.75, g.b)); return mix(vec3f(1.42, 1.30, 1.26), vec3f(0.62, 0.92, 1.10), b) * (1.0 - 0.10 * smoothstep(0.62, 0.70, s.r)); }
