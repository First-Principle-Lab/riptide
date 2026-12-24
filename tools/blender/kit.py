"""Modelling kit used by every asset script. Runs inside headless Blender; writes public/packs/<name>.bin.

Shapes are built in game axes (x right, y up, z back, metres). Each face carries a style: material layer, tint, texture scale,
glow, flags, roughness, metalness. Blender does the bevels, smoothing, decimation and ray casting. A pack is one gzip'd file:
header JSON, then byte-shuffled quantised streams, decoded in src/gfx/pack.worker.ts."""
import bpy, bmesh, math, json, struct, gzip, os, re, sys, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = ROOT + '/public/packs'; os.makedirs(OUT, exist_ok=True)
NAMES = re.findall(r"'(\w+)'", open(ROOT + '/src/gfx/materials.ts').read().split('MAT_NAMES = [')[1].split(']')[0]); MAT = {n: i for i, n in enumerate(NAMES)}
SCALE = dict(planks=1.6, plaster=3, rooftile=3, rust=3, paint=2, metal=1.5, corrugated=2.4, bark=1.2, palm=1, rope=.25, fabric=.6, brick=2.4, concrete=4, asphalt=5, rock=4, cliff=6, basalt=5, ice=7, snow=6, coral=2, window=24, carbon=.4, gravel=3, mud=4, moss=4, lava=6, thatch=2.5, sand=4, glass=2, white=2, grass=4)
NOTINT = 1
MASKED = ('leaf', 'foliage', 'jacaranda', 'islandtree', 'smalltree', 'shrubs', 'undergrowth', 'pachira')
FOLIAGE, FLAG, NIGHT, FILM, SWIM, FLAP, FALL = 2, 8, 4, 16, 32, 64, 128
def hx(s): s = s.lstrip('#'); return tuple(int(s[i:i + 2], 16) / 255 for i in (0, 2, 4))
def V(*a): return Vector(a if len(a) > 1 else a[0])
def rotY(a): return Matrix.Rotation(-a, 4, 'Y')  # game yaw: 0 faces -z, positive turns right
def rotX(a): return Matrix.Rotation(a, 4, 'X')
def rotZ(a): return Matrix.Rotation(a, 4, 'Z')
def at(x, y, z, yaw=0, s=1): return Matrix.Translation((x, y, z)) @ rotY(yaw) @ Matrix.Scale(s, 4)
class Kit:
    def __init__(k): k.v = []; k.f = []; k.fs = []; k.fuv = []; k.aux = []; k.styles = []; k.key = {}; k.m = Matrix(); k.stack = []; k.cur = None; k.ax = (0, 0, 0); k.bev = []; k.smooth = 42; k.fn = []; k.nc = None; k.mat('white')
    # --- state
    def mat(k, name, tint='#ffffff', scale=None, rough=1.0, metal=None, em=0.0, flags=0):
        t = hx(tint) if isinstance(tint, str) else tuple(tint); metal = (.9 if name == 'metal' else 0) if metal is None else metal; s = (MAT[name], tuple(round(c, 3) for c in t), scale or SCALE.get(name, 2), round(em, 3), flags, round(rough, 3), metal)
        if s not in k.key: k.key[s] = len(k.styles); k.styles.append(s)
        k.cur = k.key[s]; return k
    def aux_(k, bend=0, flutter=0, phase=0): k.ax = (bend, flutter, phase); return k
    def push(k, m): k.stack.append(k.m.copy()); k.m = k.m @ m
    def pop(k): k.m = k.stack.pop(); return k
    # --- raw geometry
    def add(k, verts, faces, uvs=None, aux=None):
        b = len(k.v); flip = k.m.to_3x3().determinant() < 0
        for i, p in enumerate(verts):
            q = k.m @ Vector(p); k.v.append(tuple(q)); k.aux.append(aux[i] if aux else k.ax); k.fn.append(tuple((q - k.nc).normalized()) if k.nc is not None else (0, 0, 0))
        for i, f in enumerate(faces):
            f = [b + j for j in f]; u = uvs[i] if uvs else None
            if flip: f = f[::-1]; u = u[::-1] if u else None
            k.f.append(f); k.fs.append(k.cur); k.fuv.append(u)
        return b
    def box(k, c, s, bevel=0.0, taper=1.0, seg=1):
        x, y, z = s[0] / 2, s[1] / 2, s[2] / 2; b = min(bevel, x * .98, y * .98, z * .98)
        if b <= 0:
            P = [(sx * x * (taper if sy > 0 else 1) + c[0], sy * y + c[1], sz * z * (taper if sy > 0 else 1) + c[2]) for sy in (-1, 1) for sz in (-1, 1) for sx in (-1, 1)]; return k.add(P, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        P = []; idx = {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    t = taper if sy > 0 else 1
                    for a in range(3): d = [b, b, b]; d[a] = 0; idx[sx, sy, sz, a] = len(P); P.append((c[0] + sx * (x * t - d[0]), c[1] + sy * (y - d[1]), c[2] + sz * (z * t - d[2])))
        F = []
        for a, (u, w) in ((0, (1, 2)), (1, (2, 0)), (2, (0, 1))):
            for s0 in (-1, 1):
                q = []
                for p, r in ((-1, -1), (1, -1), (1, 1), (-1, 1)): S = [0, 0, 0]; S[a] = s0; S[u] = p; S[w] = r; q.append(idx[(*S, a)])
                F.append(q if s0 > 0 else q[::-1])
            for p in (-1, 1):
                for r in (-1, 1):
                    S0 = [0, 0, 0]; S0[u] = p; S0[w] = r; A = list(S0); B = list(S0); A[a] = -1; B[a] = 1; q = [idx[(*A, u)], idx[(*B, u)], idx[(*B, w)], idx[(*A, w)]]; F.append(q if p * r < 0 else q[::-1])
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1): q = [idx[sx, sy, sz, 0], idx[sx, sy, sz, 1], idx[sx, sy, sz, 2]]; F.append(q if sx * sy * sz > 0 else q[::-1])
        return k.add(P, F)
    def loft(k, rings, caps=(True, True), closed=True, uvs=None, aux=None, v0=0.0, uv=None):
        """rings: equal-length loops, counter-clockwise seen from the end they grow towards. uv=(around metres, along metres) for wrapped texture coordinates."""
        n = len(rings[0]); P = [p for r in rings for p in r]; F = []; U = [] if (uv or uvs) else None; m = n if closed else n - 1; run = [v0]
        for i in range(1, len(rings)): run.append(run[-1] + sum((Vector(rings[i][j]) - Vector(rings[i - 1][j])).length for j in range(n)) / n)
        for i in range(len(rings) - 1):
            for j in range(m):
                q = (j + 1) % n; F.append((i * n + j, i * n + q, (i + 1) * n + q, (i + 1) * n + j))
                if U is not None: U.append([(j / m * uv[0], run[i] / uv[1]), ((j + 1) / m * uv[0], run[i] / uv[1]), ((j + 1) / m * uv[0], run[i + 1] / uv[1]), (j / m * uv[0], run[i + 1] / uv[1])])
        if closed and caps[0]: F.append(tuple(range(n))[::-1]); U is not None and U.append(None)
        if closed and caps[1]: F.append(tuple((len(rings) - 1) * n + j for j in range(n))); U is not None and U.append(None)
        ax = [aux[i] for i in range(len(rings)) for _ in range(n)] if aux else None; return k.add(P, F, U, ax)
    def cyl(k, a, b, r0, r1=None, n=12, caps=(True, True), uv=None, aux=None): return k.tube([a, b], [r0, r0 if r1 is None else r1], n, caps, uv, aux)
    def tube(k, pts, r, n=8, caps=(True, True), uv=None, aux=None, squash=1.0):
        pts = [Vector(p) for p in pts]; R = r if isinstance(r, (list, tuple)) else [r] * len(pts); T = [(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(len(pts))]; u = T[0].orthogonal().normalized() if abs(T[0].y) > .9 else T[0].cross(Vector((0, 1, 0))).normalized(); rings = []
        for i, p in enumerate(pts): u = (u - T[i] * u.dot(T[i])).normalized(); w = T[i].cross(u); rings.append([tuple(p + (u * math.cos(t) + w * math.sin(t) * squash) * R[i]) for t in (2 * math.pi * j / n for j in range(n))])
        return k.loft(rings, caps, True, None, aux, 0, uv)
    def lathe(k, prof, n=16, c=(0, 0, 0), caps=(False, False), uv=None): return k.loft([[(c[0] + r * math.cos(t), c[1] + y, c[2] - r * math.sin(t)) for t in (2 * math.pi * j / n for j in range(n))] for r, y in prof], caps, True, uv=uv)
    def sphere(k, c, r, n=10, m=7, sq=(1, 1, 1)): return k.lathe_(c, r, n, m, sq)
    def lathe_(k, c, r, n, m, sq):
        R = [[(c[0] + sq[0] * r * math.sin(a) * math.cos(t), c[1] - sq[1] * r * math.cos(a), c[2] - sq[2] * r * math.sin(a) * math.sin(t)) for t in (2 * math.pi * j / n for j in range(n))] for a in (max(.02, math.pi * i / m) if i < m else math.pi - .02 for i in range(m + 1))]; return k.loft(R)
    def grid(k, rows, uvs=None, aux=None, two=False, uv=None):
        n = len(rows[0]); P = [p for r in rows for p in r]; F = []; U = [] if uvs or uv else None; A = [a for r in aux for a in r] if aux else None
        for i in range(len(rows) - 1):
            for j in range(n - 1):
                F.append((i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j))
                if uvs: U.append([uvs[i][j], uvs[i][j + 1], uvs[i + 1][j + 1], uvs[i + 1][j]])
                elif uv: U.append([(j / (n - 1) * uv[0], i / (len(rows) - 1) * uv[1]), ((j + 1) / (n - 1) * uv[0], i / (len(rows) - 1) * uv[1]), ((j + 1) / (n - 1) * uv[0], (i + 1) / (len(rows) - 1) * uv[1]), (j / (n - 1) * uv[0], (i + 1) / (len(rows) - 1) * uv[1])])
        k.add(P, F, U, A)
        if two: k.add(P, [f[::-1] for f in F], [u[::-1] for u in U] if U else None, A)
    def quad(k, a, b, c, d, uv=((0, 1), (1, 1), (1, 0), (0, 0)), two=False, aux=None): k.add([a, b, c, d], [(0, 1, 2, 3)] + ([(3, 2, 1, 0)] if two else []), [list(uv)] + ([list(uv)[::-1]] if two else []), aux)
    def prism(k, poly, y0, y1, bevel=0): """poly: x,z loop, clockwise from above"""; k.loft([[(x, y0, z) for x, z in poly], [(x, y1, z) for x, z in poly]])
    def text(k, s, size, depth, m=Matrix(), align='CENTER', bold=.0):
        c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = depth / 2; c.offset = bold; c.align_x = align; c.align_y = 'CENTER'; c.resolution_u = 3; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); k.push(m); k.mesh(me); k.pop(); bpy.data.objects.remove(o); bpy.data.curves.remove(c); bpy.data.meshes.remove(me)
    def mesh(k, me): k.add([tuple(v.co) for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    def kit(k, o, m=Matrix(), restyle=None):
        b = len(k.v); mm = k.m @ m; flip = mm.to_3x3().determinant() < 0; k.v += [tuple(mm @ Vector(p)) for p in o.v]; k.aux += o.aux; k.fn += [tuple((mm.to_3x3() @ Vector(n)).normalized()) if any(n) else n for n in o.fn]; mp = []
        for s in o.styles:
            if s not in k.key: k.key[s] = len(k.styles); k.styles.append(s)
            mp.append(k.key[s])
        for f, s, u in zip(o.f, o.fs, o.fuv): f = [b + i for i in f]; k.f.append(f[::-1] if flip else f); k.fs.append(mp[s]); k.fuv.append(u[::-1] if (flip and u) else u)
        return k
    # --- to Blender
    def build(k, name='m', sub=0, bevel=0.0, disp=None):
        me = bpy.data.meshes.new(name); me.from_pydata(k.v, [], k.f); st = me.attributes.new('style', 'INT', 'FACE'); st.data.foreach_set('value', k.fs); ax = me.attributes.new('aux', 'FLOAT_VECTOR', 'POINT'); ax.data.foreach_set('vector', np.array(k.aux, np.float32).ravel()); fn = me.attributes.new('fn', 'FLOAT_VECTOR', 'POINT'); fn.data.foreach_set('vector', np.array(k.fn, np.float32).ravel()); uv = me.uv_layers.new(name='uv'); N = np.array([p.normal for p in me.polygons], np.float32); U = np.zeros((len(me.loops), 2), np.float32); co = np.array(k.v, np.float32); i = 0
        for fi, f in enumerate(k.f):
            u = k.fuv[fi]
            if u is not None:
                for q in u: U[i] = q; i += 1
            else:
                n = N[fi]; s = k.styles[k.fs[fi]][2]; a = np.abs(n); P = co[f]
                if a[1] > a[0] and a[1] > a[2]: q = P[:, (0, 2)]
                elif a[0] > a[2]: q = np.stack([P[:, 2] * np.sign(-n[0]), -P[:, 1]], 1)
                else: q = np.stack([P[:, 0] * np.sign(n[2]), -P[:, 1]], 1)
                U[i:i + len(f)] = q / s; i += len(f)
        uv.data.foreach_set('uv', U.ravel()); me.validate(clean_customdata=False); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        if bevel: m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'ANGLE'; m.angle_limit = .7; m.harden_normals = False
        if sub: m = o.modifiers.new('s', 'SUBSURF'); m.levels = sub; m.render_levels = sub
        if disp: disp(o)
        return o
def evaluated(o, ratio=1.0, smooth=42.0):
    m = None
    if ratio < 1: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True; m.delimit = {'UV'} if False else set()
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    if m: o.modifiers.remove(m)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(smooth)); return me
def arrays(me, styles):
    me.calc_loop_triangles(); nt = len(me.loop_triangles); nl = len(me.loops); lt = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', lt); tp = np.empty(nt, np.int32); me.loop_triangles.foreach_get('polygon_index', tp); lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nr = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
    uv = np.empty(nl * 2, np.float32); me.uv_layers['uv'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); st = np.empty(len(me.polygons), np.int32); me.attributes['style'].data.foreach_get('value', st); ax = np.empty(len(me.vertices) * 3, np.float32); me.attributes['aux'].data.foreach_get('vector', ax); ax = ax.reshape(-1, 3); fn = np.zeros((len(me.vertices), 3), np.float32)
    if 'fn' in me.attributes: q = np.empty(len(me.vertices) * 3, np.float32); me.attributes['fn'].data.foreach_get('vector', q); fn = q.reshape(-1, 3)
    fv = fn[lv]; has = (np.abs(fv).sum(1) > .3); nr[has] = fv[has] / np.linalg.norm(fv[has], axis=1, keepdims=True); st = np.clip(st, 0, len(styles) - 1)
    v = lv[lt]; pos = co[v]; a = pos[0::3]; ar = np.linalg.norm(np.cross(pos[1::3] - a, pos[2::3] - a), axis=1); ok = np.repeat(ar > 1e-9, 3); s = np.repeat(st[tp], 3); return dict(pos=pos[ok], nrm=nr[lt][ok], uv=uv[lt][ok], style=s[ok], aux=ax[v][ok])
def bvh_of(parts): v = np.concatenate([p['pos'] for p in parts]); return BVHTree.FromPolygons(v.tolist(), np.arange(len(v)).reshape(-1, 3).tolist(), epsilon=0.0)
_dirs = []
for i in range(48): a = i * 2.399963; z = 1 - (i + .5) / 48; r = math.sqrt(max(0, 1 - z * z)); _dirs.append((r * math.cos(a), r * math.sin(a), z))
def ao(pos, nrm, tree, dist, rays=20, ground=None, eps=None):
    out = np.ones(len(pos), np.float32); D = _dirs[::max(1, 48 // rays)]; rc = tree.ray_cast; eps = eps or dist * .004 + .002
    for i in range(len(pos)):
        n = Vector(nrm[i])
        if n.length_squared < .5: continue
        t = n.orthogonal().normalized(); b = n.cross(t); p = Vector(pos[i]) + n * eps; h = 0.; w = 0.
        for x, y, z in D:
            d = t * x + b * y + n * z; w += z; hit = rc(p, d, dist)
            if hit[0] is not None: h += z * (1 - (hit[3] / dist) ** .7)
            elif ground is not None and d.y < -.05 and (p.y - ground) / -d.y < dist: h += z * .7 * (1 - max(0, (p.y - ground) / -d.y / dist) ** .7)
        out[i] = max(.12, 1 - 1.05 * h / w)
    return out
def f16(a): return np.asarray(a, np.float32).astype(np.float16)
def octa(n): n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); e = n[:, :2].copy(); m = n[:, 2] < 0; e[m] = (1 - np.abs(n[m][:, 1::-1])) * np.where(n[m][:, :2] >= 0, 1, -1); return e
class Pack:
    def __init__(p, name): p.name = name; p.meshes = []; p.styles = []; p.sk = {}; p.S = {k: [] for k in ('pos', 'nrm', 'uv', 'sty', 'ao', 'aux')}; p.I = []; p.t0 = time.time(); p.nv = 0; p.ni = 0
    def style(p, s):
        if s not in p.sk: p.sk[s] = len(p.styles); p.styles.append(s)
        return p.sk[s]
    def add(p, name, lods, dist=None, flags=0, ao_dist=None, ao_eps=None, rays=16, ground=None, bvh=None, smooth=42, bounds=None, shade=None):
        """lods: list of (Kit or object, styles, ratio) or callables; the first is the reference. Distances are in units of the mesh's radius."""
        parts = []
        for L in lods:
            o, st, ratio = L; own = isinstance(o, Kit); ob = o.build(name) if own else o; me = evaluated(ob, ratio, smooth); parts.append((arrays(me, st), st)); bpy.data.meshes.remove(me)
            if own: d = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(d)
        P0 = parts[0][0]['pos']; lo, hi = P0.min(0), P0.max(0)
        if bounds is not None: lo, hi = np.minimum(lo, bounds[0]), np.maximum(hi, bounds[1])
        for q, _ in parts[1:]: lo = np.minimum(lo, q['pos'].min(0)); hi = np.maximum(hi, q['pos'].max(0))
        c = (lo + hi) / 2; r = float(np.linalg.norm(P0 - c, axis=1).max()); ext = np.maximum(hi - lo, 1e-3); tree = bvh or bvh_of([parts[0][0]]); D = ao_dist or min(4, max(.25, r * .7)); L = []
        for li, (q, st) in enumerate(parts):
            smap = np.array([p.style(s) for s in st], np.int32); sty = smap[q['style']]; masked = np.array([p.styles[i][0] in [MAT[q] for q in MASKED] or bool(p.styles[i][4] & 128) for i in range(len(p.styles))])[sty]; out = []
            qp = np.round((q['pos'] - lo) / ext * 65535).astype(np.uint16); qn = np.round(np.clip(octa(q['nrm']), -1, 1) * 511).astype(np.int16) * 64; qu = f16(q['uv']); qa = np.clip(np.round(q['aux'] * 255), 0, 255).astype(np.uint8)
            for part in (False, True):
                m = masked == part
                if not m.any(): out.append(None); continue
                rec = np.zeros(m.sum(), np.dtype([('p', '<u2', 3), ('n', '<i2', 2), ('u', '<f2', 2), ('s', '<u2'), ('a', 'u1', 3)])); rec['p'] = qp[m]; rec['n'] = qn[m]; rec['u'] = qu[m]; rec['s'] = sty[m]; rec['a'] = qa[m]; raw = rec.view(np.dtype((np.void, rec.dtype.itemsize))).ravel(); _, first, inv = np.unique(raw, return_index=True, return_inverse=True); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first = first[order]; inv = rank[inv]
                qpos = q['pos'][m][first]; A = ao(qpos, q['nrm'][m][first], tree, D, rays if li < 2 else max(8, rays // 2), ground, ao_eps) if rays else (shade(qpos) if shade else np.ones(len(first), np.float32)); R = rec[first]; p.S['pos'].append(R['p']); p.S['nrm'].append(R['n']); p.S['uv'].append(R['u']); p.S['sty'].append(R['s']); p.S['ao'].append(np.round(A * 255).astype(np.uint8)); p.S['aux'].append(R['a']); p.I.append(inv.astype(np.uint32)); out.append([p.ni, len(inv), p.nv, len(first)]); p.nv += len(first); p.ni += len(inv)
            L.append(out)
        d = dist or [9, 26, 70]; p.meshes.append(dict(n=name, c=[round(float(x), 4) for x in c], r=round(r, 4), lo=[float(x) for x in lo], ext=[float(x) for x in ext], lods=L, d=d[:len(L)], fl=flags)); tri = [sum(x[1] // 3 for x in l if x) for l in L]; print(f'  {name:24s} r {r:6.2f}  tris {tri}', flush=True)
    def simple(p, name, k, ratios=(1, .4, .12), **kw): o = k.build(name); p.add(name, [(o, k.styles, r) for r in ratios], **kw); d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)
    def save(p):
        cat = {k: np.concatenate(v) for k, v in p.S.items()}; idx = np.concatenate(p.I).astype(np.int64)
        d = np.zeros(len(idx), np.int64)
        for m in p.meshes:
            for L in m['lods']:
                for q in L:
                    if q: s = idx[q[0]:q[0] + q[1]]; e = np.diff(s, prepend=0); d[q[0]:q[0] + q[1]] = e
        zz = ((d << 1) ^ (d >> 63)).astype(np.uint32)
        def shuf(a): b = np.ascontiguousarray(a).view(np.uint8).reshape(len(a), -1); return b.T.tobytes()
        # positions as deltas between consecutive vertices: neighbours are close, so the bytes compress
        dp = np.diff(cat['pos'].astype(np.int32), axis=0, prepend=np.zeros((1, 3), np.int32)).astype(np.int16); dp = ((dp.astype(np.int32) << 1) ^ (dp.astype(np.int32) >> 15)).astype(np.uint16)
        blobs = [shuf(dp), shuf(cat['nrm']), shuf(cat['uv']), shuf(cat['sty']), shuf(cat['ao']), shuf(cat['aux']), shuf(zz)]; head = json.dumps(dict(nv=p.nv, ni=p.ni, styles=[[s[0], *[round(c * 255) for c in s[1]], round(min(15.9, s[3]) * 16), s[4], round(min(1.99, s[5]) * 128), round(s[6] * 255)] for s in p.styles], meshes=p.meshes, blobs=[len(b) for b in blobs]), separators=(',', ':')).encode(); raw = struct.pack('<I', len(head)) + head + b''.join(blobs); z = gzip.compress(raw, 9, mtime=0); open(f'{OUT}/{p.name}.bin', 'wb').write(z); print(f'PACK {p.name}: {len(p.meshes)} meshes, {p.nv} verts, {p.ni // 3} tris, {len(z) / 1e6:.2f} MB, {time.time() - p.t0:.0f} s', flush=True)
def clean():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def rand(seed): import random; return random.Random(seed)
