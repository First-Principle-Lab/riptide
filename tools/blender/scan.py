"""Photoscans to game plants. The leaves of a real tree are grouped into sprays; a few sprays are photographed (colour, normal, occlusion) and the
whole crown is rebuilt from cards that carry those photographs, standing where the real sprays stood. Sources: tools/assets/models.py (CC0, polyhaven.com).
Writes .tools/tex/<layer>.npz for textures.py and .tools/scan/<tree>.npz (spray positions, bark) for flora.py.   run.sh scan.py [layer ...]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from kit import *
TEX = ROOT + '/.tools/tex'; GEO = ROOT + '/.tools/scan'; os.makedirs(GEO, exist_ok=True); os.makedirs(TEX, exist_ok=True)
def load(pid, want=None):
    """One glTF as plain arrays in game axes (y up): vertices, triangles, corner uvs, material of each triangle."""
    clean(); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/.tools/ph/{pid}/{pid}.gltf'); D = {}
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        if want and not re.search(want, o.name): continue
        m = o.data; n = len(m.vertices); t = len(m.polygons); v = np.empty(n * 3, np.float32); m.vertices.foreach_get('co', v); v = v.reshape(-1, 3) @ np.array(o.matrix_world.to_3x3(), np.float32).T; f = np.empty(t * 3, np.int32); m.loops.foreach_get('vertex_index', f); u = np.empty(t * 6, np.float32); m.uv_layers[0].data.foreach_get('uv', u); mi = np.empty(t, np.int32); m.polygons.foreach_get('material_index', mi)
        D[o.name] = dict(v=np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1), f=f.reshape(-1, 3), u=u.reshape(-1, 3, 2), m=mi, mats=[x.name for x in m.materials])
    IM = {}
    for mt in bpy.data.materials:
        if not mt.use_nodes: continue
        b = next((q for q in mt.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'), None); l = b and b.inputs['Base Color'].links
        if l:
            q = l[0].from_node
            while q.type != 'TEX_IMAGE' and any(i.links for i in q.inputs): q = next(i for i in q.inputs if i.links).links[0].from_node
            if q.type == 'TEX_IMAGE': IM[mt.name] = q.image
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    return D, IM
_mt = {}
KEY = True  # cut away what is black in the photograph: some cards come without their mask
def emat(kind, img=None, dist=.1):
    k = (kind, img.name if img else '', round(dist, 3), KEY)
    if k in _mt: return _mt[k]
    m = bpy.data.materials.new('e'); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); em = T.nodes.new('ShaderNodeEmission'); ou = T.nodes.new('ShaderNodeOutputMaterial'); T.links.new(em.outputs[0], ou.inputs[0])
    if kind == 'col': q = T.nodes.new('ShaderNodeTexImage'); q.image = img; T.links.new(q.outputs[0], em.inputs[0])
    elif kind == 'nrm': g = T.nodes.new('ShaderNodeNewGeometry'); x = T.nodes.new('ShaderNodeVectorTransform'); x.vector_type = 'NORMAL'; x.convert_from = 'WORLD'; x.convert_to = 'CAMERA'; a = T.nodes.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (.5, .5, .5); a.inputs[2].default_value = (.5, .5, .5); T.links.new(g.outputs['Normal'], x.inputs[0]); T.links.new(x.outputs[0], a.inputs[0]); T.links.new(a.outputs[0], em.inputs[0])
    else: a = T.nodes.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = dist; a.samples = 8; T.links.new(a.outputs['AO'], em.inputs[0])
    if KEY and img: q = T.nodes.new('ShaderNodeTexImage'); q.image = img; bw = T.nodes.new('ShaderNodeRGBToBW'); gt = T.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .010; tr = T.nodes.new('ShaderNodeBsdfTransparent'); mx = T.nodes.new('ShaderNodeMixShader'); T.links.new(q.outputs[0], bw.inputs[0]); T.links.new(bw.outputs[0], gt.inputs[0]); T.links.new(gt.outputs[0], mx.inputs[0]); T.links.new(tr.outputs[0], mx.inputs[1]); T.links.new(em.outputs[0], mx.inputs[2]); T.links.new(mx.outputs[0], ou.inputs[0])
    _mt[k] = m; return m
def shoot(parts, IM, c, right, up, half, res=512, tag='x', bright=1.0):
    """parts: [(mesh arrays, face indices)]. Orthographic photograph of the square of half-size `half` round c. Returns colour with alpha, normal, occlusion."""
    sc = bpy.context.scene; obs = []
    for D, F in parts:
        f = D['f'][F]; idx, inv = np.unique(f, return_inverse=True); me = bpy.data.meshes.new('s'); nv, nf = len(idx), len(f); me.vertices.add(nv); me.vertices.foreach_set('co', D['v'][idx].ravel()); me.loops.add(nf * 3); me.loops.foreach_set('vertex_index', inv.astype(np.int32).ravel()); me.polygons.add(nf); me.polygons.foreach_set('loop_start', np.arange(0, nf * 3, 3, np.int32)); uv = me.uv_layers.new(name='u'); uv.data.foreach_set('uv', D['u'][F].ravel()); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', [True] * nf); o = bpy.data.objects.new('s', me); sc.collection.objects.link(o); obs.append((o, D, F))
    r, u = V(right).normalized(), V(up).normalized(); b = r.cross(u).normalized(); u = b.cross(r); cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2 * half; cam.clip_end = 500; co = bpy.data.objects.new('c', cam); p = V(c) + b * 100; co.matrix_world = Matrix(((r.x, u.x, b.x, p.x), (r.y, u.y, b.y, p.y), (r.z, u.z, b.z, p.z), (0, 0, 0, 1))); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 64; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = res; sc.render.resolution_percentage = 100; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'; sc.view_settings.view_transform = 'Raw'; out = {}
    for ps in ('col', 'nrm', 'ao'):
        sc.cycles.samples = dict(col=24, nrm=16, ao=16)[ps]
        for o, D, F in obs:
            o.data.materials.clear()
            for mn_ in D['mats']: o.data.materials.append(emat(ps, IM.get(mn_) or next(iter(IM.values())), half * .22))
            o.data.polygons.foreach_set('material_index', D['m'][F]); o.data.update()
        fp = f'{TEX}/_{tag}_{ps}.exr'; sc.render.filepath = fp; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(fp); im.colorspace_settings.name = 'Non-Color'; px = np.empty(res * res * 4, np.float32); im.pixels.foreach_get(px); out[ps] = px.reshape(res, res, 4)[::-1].copy(); bpy.data.images.remove(im); os.remove(fp)
    for o, *_ in obs: d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
    bpy.data.objects.remove(co); un = lambda q: q[..., :3] / np.maximum(q[..., 3:4], 1e-3); n = un(out['nrm']) * 2 - 1; n[n[..., 2] < 0] *= -1; return dict(a=np.clip(out['col'][..., 3], 0, 1), c=un(out['col']) * bright, n=n, ao=un(out['ao'])[..., 0])
def bleed(q):
    """Spread colour outwards under the transparent parts, so that small mip levels keep the leaf colour at the edges."""
    w = (q['a'] > .5).astype(np.float32); c = q['c'] * w[..., None]; n = q['n'] * w[..., None]; a = q['ao'] * w
    for r in (1, 2, 4, 8, 16, 32, 64, 128):
        k = lambda x: sum(np.roll(np.roll(x, i * r, 0), j * r, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)); W = k(w); h = (w == 0) & (W > 0); c[h] = k(c)[h] / W[h][:, None]; n[h] = k(n)[h] / W[h][:, None]; a[h] = k(a)[h] / W[h]; w = np.maximum(w, h)
    n[..., 2] = np.maximum(n[..., 2], .05); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-3); return c, n, a
def sheet(name, cells, rough=.55, sat=1.0, grid=2):
    """grid x grid cells into one 1024 layer."""
    S = 1024 // grid; A = np.zeros((1024, 1024, 4), np.float32); N = np.zeros((1024, 1024, 2), np.float32) + .5; O = np.ones((1024, 1024), np.float32)
    for i, q in enumerate(cells):
        if q is None: continue
        y, x = (i // grid) * S, (i % grid) * S; c, n, a = bleed(q); l = c @ np.array([.2126, .7152, .0722], np.float32); c = l[..., None] * (1 - sat) + c * sat; s = (slice(y, y + S), slice(x, x + S)); al = q['a'].copy(); al[:3] = al[-3:] = 0; al[:, :3] = al[:, -3:] = 0; A[s][..., :3] = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055); A[s][..., 3] = np.clip(al * 1.25, 0, 1); N[s] = n[..., :2] * .5 + .5; O[s] = np.clip(.18 + .82 * a, 0, 1)
    np.savez(f'{TEX}/{name}.npz', a=np.clip(A, 0, 1), n=N, r=(rough + .22 * (1 - O)).astype(np.float32), ao=O); im = bpy.data.images.new('p', 1024, 1024, alpha=True); k = A[..., 3:4]; P = np.dstack([A[..., :3] * k + (1 - k) * np.array([.35, .4, .5]), np.ones((1024, 1024, 1))]); im.pixels.foreach_set(P[::-1].astype(np.float32).ravel()); im.filepath_raw = f'{TEX}/_{name}.png'; im.file_format = 'PNG'; im.save(); print('sheet', name, 'cover', [round(float(q['a'].mean()), 2) for q in cells if q is not None], flush=True)
def kmeans(P, K, seed=1, it=14):
    r = np.random.default_rng(seed); S = P[r.choice(len(P), min(len(P), 16000), False)]; C = S[r.choice(len(S), K, False)].copy()
    for _ in range(it):
        d = ((S[:, None] - C[None]) ** 2).sum(2) if len(S) * K < 4e6 else np.stack([((S - c) ** 2).sum(1) for c in C], 1); a = d.argmin(1)
        for k in range(K):
            if (a == k).any(): C[k] = S[a == k].mean(0)
    return C
def assign(P, C): return np.concatenate([((P[i:i + 40000, None] - C[None]) ** 2).sum(2).argmin(1) for i in range(0, len(P), 40000)])
def islands(D, F):
    """Connected pieces of a set of faces, joined where vertices share a place."""
    q = np.round(D['v'][D['f'][F]].reshape(-1, 3) * 2000).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); f = inv.reshape(-1, 3); lab = np.arange(f.max() + 1)
    while True:
        m = lab[f].min(1); new = lab.copy()
        for j in range(3): np.minimum.at(new, f[:, j], m)
        new = new[new]
        if (new == lab).all(): break
        lab = new
    return lab[f[:, 0]]
def bark(D, sets, budget):
    """Trunk and limbs, thinned by Blender's decimator. sets: [(faces, triangles)]."""
    out = []
    for lod in budget:
        vs, fs, base = [], [], 0
        for F, n in (sets if lod > .2 else sets[:7]):
            n = max(8, int(n * lod)); f = D['f'][F]; q = np.round(D['v'][f].reshape(-1, 3) * 3000).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); v = D['v'][f].reshape(-1, 3)[first]; me = bpy.data.meshes.new('b'); me.from_pydata(v.tolist(), [], [t for t in inv.reshape(-1, 3).tolist() if len(set(t)) == 3]); o = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, n / len(me.polygons)); e = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); e.calc_loop_triangles(); ev = np.array([tuple(x.co) for x in e.vertices], np.float32).reshape(-1, 3); ef = np.array([tuple(t.vertices) for t in e.loop_triangles], np.int32).reshape(-1, 3); cell = .02 * float(np.linalg.norm(ev.max(0) - ev.min(0))) / 10
            while len(ef) > n * 2.5: # tangled scans resist the decimator: merge what falls into one cell of a growing grid
                _, a, b = np.unique(np.round(ev / cell).astype(np.int64), axis=0, return_index=True, return_inverse=True); b = b.ravel(); acc = np.zeros((len(a), 3)); np.add.at(acc, b, ev); g = b[ef]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]; g = g[np.unique(np.sort(g, 1), axis=0, return_index=True)[1]]
                if len(g) <= n * 2.5 or cell > 3: ev = (acc / np.bincount(b)[:, None]).astype(np.float32); ef = g; break
                cell *= 1.35
            vs += [tuple(x) for x in ev.tolist()]; fs += [tuple(int(i) + base for i in t) for t in ef]; base = len(vs); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bpy.data.meshes.remove(e)
        out.append((np.array(vs, np.float32), np.array(fs, np.int32)))
    return out
def tree(name, pid, layer=None, K=(120, 46, 15), leaf='leaves', trunk=None, limbs='branch', nlimb=26, ntrunk=8, cells=((0, 'tip'), (1, 'tip'), (0, 'side'), (2, 'side')), bright=1.0, want=None, seed=1):
    D, IM = load(pid, want); D = max(D.values(), key=lambda d: len(d['f'])); mat = np.array([('l' if leaf in m else 'b' if limbs in m or 'twig' in m else 't') for m in D['mats']])[D['m']]; Lf = np.nonzero(mat == 'l')[0]; Bf = np.nonzero(mat == 'b')[0]; Tf = np.nonzero(mat == 't')[0]; cen = D['v'][D['f'][Lf]].mean(1); out = {}; top = D['v'][D['f'][Lf]].max((0, 1)); lo = cen.min(0); mid = (cen.min(0) + cen.max(0)) / 2; print(name, 'leaf faces', len(Lf), 'crown', lo.round(2), top.round(2), flush=True)
    def grow(c): b = np.array([c[0] * .25 + mid[0] * .1, lo[1] - (top[1] - lo[1]) * .25, c[2] * .25 + mid[2] * .1]); g = c - b; return g / np.linalg.norm(g)
    for l, k in enumerate(K):
        C = kmeans(cen, k, seed + l); a = assign(cen, C); R = np.array([np.percentile(np.linalg.norm(cen[a == i] - C[i], axis=1), 88) if (a == i).any() else 0 for i in range(k)]); n = np.bincount(a, minlength=k); ok = n > n.mean() * .12; out[f'c{l}'] = C[ok]; out[f'r{l}'] = R[ok]; out[f'g{l}'] = np.array([grow(c) for c in C[ok]])
        if l == 0 and layer:
            dens = n / np.maximum(R, .05) ** 1.6; best = [i for i in np.argsort(-dens) if ok[i] and R[i] > np.median(R[ok]) * .75][:8]; pics = []; bc = D['v'][D['f'][Bf]].mean(1) if len(Bf) else np.zeros((0, 3))
            for j, view in cells:
                i = best[j * 2 % len(best)]; c, r = C[i], R[i] * 1.32; g = V(grow(c)); s = g.orthogonal().normalized(); F = Lf[np.linalg.norm(cen - c, axis=1) < r * 1.02]; B = Bf[np.linalg.norm(bc - c, axis=1) < r * .98]; F = np.concatenate([F, B]); right, up = (s, g) if view == 'side' else (s, g.cross(s)); right, up = (V(right), V(up)); q = shoot([(D, F)], IM, c, right, up, r, 512, layer, bright); pics.append(q)
            sheet(layer, pics)
    sets = []
    for Q, keep, tri in ((Tf, ntrunk, 900), (Bf, nlimb, nlimb * 34)):
        if not len(Q): continue
        isl = islands(D, Q); ids, n = np.unique(isl, return_counts=True); ext = []
        for i in ids[np.argsort(-n)][:240]: p = D['v'][D['f'][Q[isl == i]]].reshape(-1, 3); ext.append((float(np.linalg.norm(p.max(0) - p.min(0))), int(i)))
        ext = sorted(ext, reverse=True)[:keep]; tot = sum(e for e, _ in ext)
        for e, i in ext: sets.append((Q[isl == i], max(10, tri * e / tot)))
    for l, (v, f) in enumerate(bark(D, sets, (1, .4, .12))): out[f'v{l}'] = v; out[f'f{l}'] = f
    np.savez(f'{GEO}/{name}.npz', mid=mid, lo=lo, hi=top, **out); print('tree', name, 'sprays', [len(out[f'c{l}']) for l in range(3)], 'bark tris', [len(out[f'f{l}']) for l in range(3)], flush=True)
def whole(pid, want, view=0, pitch=0, pad=1.02, bright=1.0, tag='w', y=None):
    """A complete small plant from the side, standing on the bottom edge of its cell."""
    D, IM = load(pid, want); parts = []; X = []; x = 0
    for d in D.values(): parts.append((d, np.arange(len(d['f'])))); X.append(d['v'])
    P = np.concatenate(X); a = view; r = V(math.cos(a), 0, -math.sin(a)); u = V(0, 1, 0); b = r.cross(u); u = (u * math.cos(pitch) - b * math.sin(pitch)); p = P @ np.array([r[:], u[:]]).T; lo, hi = p.min(0), p.max(0); h = max(hi - lo) / 2 * pad; cx = (lo[0] + hi[0]) / 2; cy = lo[1] + h * .98 if y is None else (lo[1] + hi[1]) / 2; c = r * cx + u * cy; return shoot(parts, IM, c, r, u, h, 512, tag, bright), 2 * h
def patch(pid, picks, n, w, tag, bright=1.0, seed=3):
    """A tuft of turf: many scanned blades groups scattered over w metres."""
    D, IM = load(pid); r = rand(seed); names = [k for k in D if re.search(picks, k)]; parts = []
    for i in range(n):
        d = D[r.choice(names)]; a = r.uniform(0, 6.28); s = r.uniform(.8, 1.25); v = d['v'] * s; v = np.stack([v[:, 0] * math.cos(a) + v[:, 2] * math.sin(a), v[:, 1], v[:, 2] * math.cos(a) - v[:, 0] * math.sin(a)], 1); x = r.gauss(0, w * .19); x = max(-w * .36, min(w * .36, x)); parts.append((dict(d, v=v + np.array([x, 0, r.uniform(-.3, .3)], np.float32)), np.arange(len(d['f']))))
    return shoot(parts, IM, (0, w / 2 * .985, 0), (1, 0, 0), (0, 1, 0), w / 2, 512, tag, bright), w
def t_jacaranda(): tree('jacaranda', 'jacaranda_tree', 'jacaranda', nlimb=40, bright=1.15)
def t_island(): tree('island1', 'island_tree_01', 'islandtree', limbs='branches', bright=1.1); tree('island2', 'island_tree_02', None, limbs='branches')
def t_small(): tree('small', 'tree_small_02', 'smalltree', limbs='branches', bright=1.1)
def t_shrubs(): sheet('shrubs', [whole('searsia_burchellii', 'large', .4, .12, bright=1.1)[0], whole('searsia_lucida', '_a_', .2, .1, bright=1.1)[0], patch('shrub_02', '.', 7, 2.0, 's2')[0], patch('periwinkle_plant', '.', 34, .62, 'pw')[0]])
def t_undergrowth():
    g = [patch('grass_medium_01', 'large|mid|tall', 40, .5, 'g1', 1.1)[0], patch('grass_medium_02', '.', 30, .6, 'g2', 1.0)[0]]; sheet('undergrowth', g + [whole('fern_02', '_b', .2, .75, y=0)[0], whole('anthurium_botany_01', '_a', .3, .35)[0]])
def t_pachira(): sheet('pachira', [whole('pachira_aquatica_01', 'leaves_c', .2, 1.25, y=0)[0], whole('pachira_aquatica_01', 'leaves_a', .9, 1.0, y=0)[0], whole('pachira_aquatica_01', 'leaves_d', .2, .1, y=0)[0], whole('pachira_aquatica_01', 'leaves_c', 1.4, .3, y=0)[0]])
def rock(name, pid, size, tris=(2600, 700, 160), tint=None, sat=1.0, bright=1.0, flip=0, cut=None, res=1024, slab=0):
    """A scanned rock made light: thinned mesh with its own unwrapped photograph, and the lost relief baked into a normal map."""
    clean(); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/.tools/ph/{pid}/{pid}.gltf'); hi = next(o for o in bpy.data.objects if o.type == 'MESH'); bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); bpy.context.view_layer.objects.active = hi; bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); me = hi.data
    n = len(me.vertices); v = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); ext = v.max(0) - v.min(0); s = size / max(ext); c = (v.max(0) + v.min(0)) / 2; c[2] = v[:, 2].min(); v = (v - c) * s; me.vertices.foreach_set('co', v.ravel()); me.update(); mt = me.materials[0]; T = mt.node_tree; bs = next(q for q in T.nodes if q.type == 'BSDF_PRINCIPLED')
    lo = hi.copy(); lo.data = hi.data.copy(); bpy.context.collection.objects.link(lo); L = []; bpy.context.view_layer.objects.active = lo; hi.select_set(False); lo.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0004 * size); bpy.ops.object.mode_set(mode='OBJECT')
    for t in tris: o = lo.copy(); o.data = lo.data.copy(); bpy.context.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, t / len(o.data.polygons)); m.use_collapse_triangulate = True; e = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = e; e.polygons.foreach_set('use_smooth', [True] * len(e.polygons)); L.append(o)
    b = L[0]; bpy.data.objects.remove(lo)  # a fresh unwrap for the light mesh: the scan's own is cut into too many pieces
    bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); bpy.context.view_layer.objects.active = b; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004, area_weight=0, correct_aspect=True); bpy.ops.object.mode_set(mode='OBJECT')
    im = {}; mb = bpy.data.materials.new('b'); mb.use_nodes = True; b.data.materials.clear(); b.data.materials.append(mb); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = size * .03; sc.render.bake.max_ray_distance = size * .09; sc.render.bake.margin = 12
    for k in ('col', 'nrm', 'ao', 'rgh'):
        i = bpy.data.images.new(k, res, res, float_buffer=True, alpha=False); i.colorspace_settings.name = 'Non-Color'; q = mb.node_tree.nodes.new('ShaderNodeTexImage'); q.image = i; mb.node_tree.nodes.active = q; bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); b.select_set(True); bpy.context.view_layer.objects.active = b; sc.cycles.samples = dict(col=4, nrm=4, ao=32, rgh=4)[k]
        if k == 'col': sc.render.bake.use_pass_direct = sc.render.bake.use_pass_indirect = False; sc.render.bake.use_pass_color = True; [T.links.remove(l) for l in list(bs.inputs['Metallic'].links)]; bs.inputs['Metallic'].default_value = 0
        bpy.ops.object.bake(type=dict(col='DIFFUSE', nrm='NORMAL', ao='AO', rgh='ROUGHNESS')[k]); p = np.empty(res * res * 4, np.float32); i.pixels.foreach_get(p); im[k] = p.reshape(res, res, 4)[::-1, :, :3].copy()
    q = dict(a=(im['ao'][..., 0] > .002).astype(np.float32), c=im['col'], n=im['nrm'] * 2 - 1, ao=im['ao'][..., 0]); im['col'], nn, _ = bleed(q); im['nrm'] = nn * .5 + .5; q = dict(q, c=im['rgh']); im['rgh'], _, ao_ = bleed(q); im['ao'] = ao_[..., None]
    c = im['col'] * bright; l = c @ np.array([.2126, .7152, .0722], np.float32); c = l[..., None] * (1 - sat) + c * sat
    if tint is not None: m = c[im['ao'][..., 0] > 0].mean(0); c = c * (np.array(tint) / m)
    c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055); np.savez(f'{TEX}/{name}.npz', a=np.clip(c, 0, 1).astype(np.float32), n=im['nrm'][..., :2], r=np.clip(im['rgh'][..., 0], .2, 1), ao=np.clip(.12 + .88 * im['ao'][..., 0], 0, 1)); G = {}
    from mathutils.kdtree import KDTree
    src = b.data; uvl = src.uv_layers.active.data; src.calc_loop_triangles(); tree_ = BVHTree.FromPolygons([tuple(x.co) for x in src.vertices], [tuple(t.vertices) for t in src.loop_triangles]); LT = [tuple(t.loops) for t in src.loop_triangles]; from mathutils.interpolate import poly_3d_calc
    for li, o in enumerate(L): # lighter copies borrow their texture places from the first
        e = o.data; e.calc_loop_triangles(); V_ = np.array([tuple(x.co) for x in e.vertices], np.float32); F_, U_ = [], []
        for t in e.loop_triangles:
            if li == 0: u = [tuple(uvl[j].uv) for j in t.loops]
            else:
                ctr = sum((e.vertices[j].co for j in t.vertices), Vector()) / 3; _, _, fi, _ = tree_.find_nearest(ctr); q = src.loop_triangles[fi]; P3 = [src.vertices[j].co for j in q.vertices]; UU = [Vector((*uvl[j].uv, 0)) for j in q.loops]; e1, e2 = P3[1] - P3[0], P3[2] - P3[0]; nn = e1.cross(e2); u = []; dd = max(nn.length_squared, 1e-12)
                for j in t.vertices: w = e.vertices[j].co - P3[0]; bb = w.cross(e2).dot(nn) / dd; cc = e1.cross(w).dot(nn) / dd; bb, cc = max(-.6, min(1.6, bb)), max(-.6, min(1.6, cc)); x = UU[0] * (1 - bb - cc) + UU[1] * bb + UU[2] * cc; u.append((max(0, min(1, x.x)), max(0, min(1, x.y))))
            F_.append(tuple(t.vertices)); U_.append(u)
        G[f'v{li}'] = np.stack([V_[:, 0], V_[:, 2], -V_[:, 1]], 1); G[f'f{li}'] = np.array(F_, np.int32); U_ = np.array(U_, np.float32); U_[..., 1] = 1 - U_[..., 1]; G[f'u{li}'] = U_
    np.savez(f'{GEO}/{name}.npz', **G); im_ = bpy.data.images.new('p', res, res); im_.pixels.foreach_set(np.dstack([np.clip(c, 0, 1), np.ones((res, res, 1))])[::-1].astype(np.float32).ravel()); im_.filepath_raw = f'{TEX}/_{name}.png'; im_.file_format = 'PNG'; im_.save(); print('rock', name, 'size', (ext * s).round(1), [len(G[f'f{l}']) for l in range(len(L))], flush=True)
G_ = lambda r, g, b: tuple(((x / 255 + .055) / 1.055) ** 2.4 for x in (r, g, b))
ROCKS = dict(slab=('coast_rocks_05', 4.4, dict(sat=.5)), boulder=('namaqualand_boulder_03', 3.2, dict(tint=G_(134, 124, 112), sat=.55)), block=('namaqualand_boulder_04', 2.8, dict(tint=G_(128, 120, 110), sat=.5)), crag=('namaqualand_cliff_01', 9.0, dict(tint=G_(116, 110, 104), sat=.7)), face=('mountainside', 11.0, dict(tint=G_(110, 106, 100), sat=.7)), reef=('coast_land_rocks_02', 10.0, dict(tint=G_(120, 108, 92), sat=.7)))
if __name__ == '__main__':
    A = sys.argv[sys.argv.index('--') + 1:] or ['jacaranda', 'island', 'small', 'shrubs', 'undergrowth', 'pachira', *ROCKS]
    for a in A: t = time.time(); (rock(a, *ROCKS[a][:2], **ROCKS[a][2]) if a in ROCKS else globals()['t_' + a]()); print(a, '%.0f s' % (time.time() - t), flush=True)
