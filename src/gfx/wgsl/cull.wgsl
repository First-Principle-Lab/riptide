// Per view: frustum, size and occlusion tests, level of detail with dithered cross-fade, compaction into indirect draws.
struct Inst { pos: vec3f, scale: f32, q: vec4f, mesh: u32, tint: u32, p: vec2f };
struct Mesh { c: vec3f, r: f32, lod: vec4f, draw: u32, lods: u32, flags: u32, pad: u32 }; // lod: switch distances in units of radius
struct Draw { base: u32, cap: u32, valid: u32, pad: u32 };
struct View { planes: array<vec4f, 6>, cam: vec4f /* w: aspect */, k: vec4f, vp: mat4x4f, hz: vec4f, n: vec4u }; // k: lod scale, max distance, min pixel size, occlusion on; hz: size of pyramid base, uv per metre at 1 m, mip count; n: instance count, draw offset
@group(0) @binding(0) var<uniform> V: View;
@group(0) @binding(1) var<storage, read> inst: array<Inst>;
@group(0) @binding(2) var<storage, read> meshes: array<Mesh>;
@group(0) @binding(3) var<storage, read> draws: array<Draw>;
@group(0) @binding(4) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> vis: array<u32>;
@group(0) @binding(6) var tHz: texture_2d<f32>;
fn qrot(q: vec4f, v: vec3f) -> vec3f { let t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
fn push(mesh: Mesh, lod: u32, id: u32, fade: u32) { for (var p = 0u; p < 2u; p++) { let d = mesh.draw + lod * 2u + p; let D = draws[d]; if (D.valid == 0u) { continue; } let a = V.n.y + d; let k = atomicAdd(&args[a * 5u + 1u], 1u); if (k < D.cap) { vis[V.n.z + D.base + k] = id | fade; } } }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let id = g.x; if (id >= V.n.x) { return; } let I = inst[id]; if (I.scale <= 0.0) { return; } let M = meshes[I.mesh]; let c = qrot(I.q, M.c * I.scale) + (I.pos - V.cam.xyz); let r = M.r * I.scale; if ((M.flags & 1u) != 0u && V.k.w > 1.5) { return; }
  for (var i = 0; i < 6; i++) { if (dot(V.planes[i].xyz, c) + V.planes[i].w < -r) { return; } } let d = length(c); let dn = max(d - r, 0.0); if (dn > V.k.y || r / max(dn, 0.1) < V.k.z) { return; }
  if (V.k.w > 0.5 && V.k.w < 1.5 && dn > 6.0) { let q = V.vp * vec4f(c, 1); if (q.w > r) { let uv = vec2f(q.x, -q.y) / q.w * 0.5 + 0.5; let ph = r * V.hz.z / (q.w - r * 0.9); let e = ph * vec2f(1.0, V.cam.w); if (all(uv - e > vec2f(0)) && all(uv + e < vec2f(1))) { let px = max(e.x * V.hz.x, e.y * V.hz.y) * 2.0; let mip = clamp(ceil(log2(max(px, 1.0))), 0.0, V.hz.w - 1.0); let sz = vec2f(textureDimensions(tHz, i32(mip))); let a = vec2i(clamp((uv - e) * sz, vec2f(0), sz - 1.0)); let b = vec2i(clamp((uv + e) * sz, vec2f(0), sz - 1.0)); var z = 1.0; for (var y = a.y; y <= b.y; y++) { for (var x = a.x; x <= b.x; x++) { z = min(z, textureLoad(tHz, vec2i(x, y), i32(mip)).r); } } let near = 0.1 / max(q.w - r * 1.15 - 0.4, 0.1); if (near < z) { return; } } } }
  let x = dn * V.k.x / max(r, 0.4); var l = 0u; while (l + 1u < M.lods && x > M.lod[l]) { l++; } let edge = M.lod[l]; if (V.k.w > 1.5 || l + 1u >= M.lods) { push(M, l, id, 0u); }
  else { let t = (x - edge * 0.88) / (edge * 0.12); if (t <= 0.0) { push(M, l, id, 0u); } else { let f = u32(clamp((1.0 - t) * 63.0, 0.0, 63.0)) << 22u; push(M, l, id, f | (1u << 29u)); push(M, l + 1u, id, f | (2u << 29u)); } }
}
