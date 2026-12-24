"""Both riders, from the MPFB human generator (CC0 base mesh, targets, skins and hair).
riders.py preview  : quick Cycles stills while shaping faces
riders.py          : full build -> public/packs/riders.bin and public/tex/rider_*.webp"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import subprocess, addon_utils
MH = ROOT + '/.tools/mhassets/mhsys'; TG = ROOT + '/.tools/mpfb/data/targets'
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True); from bl_ext.user_default.mpfb.services.humanservice import HumanService; from bl_ext.user_default.mpfb.services.targetservice import TargetService
WHO = {
 'girl': dict(macro=dict(gender=.0, age=.5, muscle=.62, weight=.44, proportions=.78, height=.56, cupsize=.42, firmness=.65, race=dict(asian=.34, caucasian=.40, african=.26)), skin='young_asian_female', hair='ponytail01', brow='eyebrow001', lash='eyelashes01', eye='brown', lashlen=.40, tint=(.92, .84, .78), haircol=(.26, .15, .09),
   t={'head/head-oval': .55, 'head/head-scale-horiz-decr': .28, 'head/head-fat-decr': .35, 'forehead/forehead-scale-vert-decr': .3, 'eyes/{}-eye-scale-decr': 0, 'breast/nipple-point-decr': 1, 'breast/nipple-size-decr': 1, 'eyes/{}-eye-scale-incr': .32, 'eyes/{}-eye-corner2-up': .25, 'nose/nose-scale-horiz-decr': .35, 'nose/nose-volume-decr': .3, 'nose/nose-point-up': .25, 'mouth/mouth-scale-horiz-incr': .15, 'expression/units/caucasian/eyebrows-left-inner-up': .30, 'expression/units/caucasian/eyebrows-right-inner-up': .30, 'expression/units/caucasian/eyebrows-left-extern-up': .25, 'expression/units/caucasian/eyebrows-right-extern-up': .25, 'expression/units/caucasian/mouth-corner-puller': .38, 'mouth/mouth-upperlip-volume-incr': .1, 'mouth/mouth-lowerlip-volume-incr': .12, 'mouth/mouth-angles-up': .6, 'chin/chin-height-decr': .15, 'chin/chin-width-decr': .2, 'cheek/{}-cheek-bones-incr': .3, 'cheek/{}-cheek-volume-decr': .1}),
 'boy': dict(macro=dict(gender=1.0, age=.5, muscle=.70, weight=.46, proportions=.82, height=.56, cupsize=.5, firmness=.5, race=dict(asian=.18, caucasian=.52, african=.30)), skin='young_caucasian_male2', hair='short04', brow='eyebrow012', lash='eyelashes01', eye='brownlight', lashlen=.28, tint=(.88, .78, .70), haircol=(.12, .085, .06),
   t={'head/head-rectangular': .25, 'breast/nipple-point-decr': 1, 'breast/nipple-size-decr': 1, 'eyes/{}-eye-scale-incr': .12, 'nose/nose-scale-horiz-decr': .2, 'nose/nose-volume-decr': .15, 'expression/units/caucasian/eyebrows-left-inner-up': .25, 'expression/units/caucasian/eyebrows-right-inner-up': .25, 'expression/units/caucasian/eyebrows-left-extern-up': .15, 'expression/units/caucasian/eyebrows-right-extern-up': .15, 'expression/units/caucasian/mouth-corner-puller': .25, 'mouth/mouth-angles-up': .4, 'chin/chin-prominent-incr': .25, 'chin/chin-width-incr': .1, 'cheek/{}-cheek-bones-incr': .25, 'mouth/mouth-lowerlip-volume-incr': .15}),
}
def human(name):
    W = WHO[name]; b = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=.1, macro_detail_dict=W['macro'])
    for k, v in W['t'].items():
        for s in (('l', 'r') if '{}' in k else ('',)):
            p = f'{TG}/{k.format(s)}.target.gz'
            if os.path.exists(p): TargetService.load_target(b, p, weight=v)
            else: print('no target', p)
    rig = HumanService.add_builtin_rig(b, 'game_engine', import_weights=True); parts = {}
    for key, f in (('hair', f"hair/{W['hair']}/{W['hair']}"), ('brow', f"eyebrows/{W['brow']}/{W['brow']}"), ('lash', f"eyelashes/{W['lash']}/{W['lash']}"), ('eye', 'eyes/high-poly/high-poly'), ('teeth', 'teeth/teeth_base/teeth_base')): parts[key] = HumanService.add_mhclo_asset(f'{MH}/{f}.mhclo', b, asset_type=key.capitalize(), subdiv_levels=0, material_type='NONE' if False else 'MAKESKIN', set_up_rigging=True)
    return b, rig, parts
def img(path): return bpy.data.images.load(path, check_existing=True)
def simple(ob, tex=None, alpha=False, rough=.5, sss=0, col=(1, 1, 1)):
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = rough; p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Scale'].default_value = .01
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(tex); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; nt.links.new(t.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (*col, 1); nt.links.new(mx.outputs[2], p.inputs['Base Color'])
        if alpha: nt.links.new(t.outputs[1], p.inputs['Alpha'])
    else: p.inputs['Base Color'].default_value = (*col, 1)
    ob.data.materials.clear(); ob.data.materials.append(m)
    for q in ob.data.polygons: q.material_index = 0
def tex_of(kind, n): d = f'{MH}/{kind}/{n}'; return [f'{d}/{f}' for f in sorted(os.listdir(d)) if f.endswith('.png') and 'normal' not in f][0]
def camera(loc, look, lens, w, h, path):
    s = bpy.context.scene; c = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(c) if c.name not in s.collection.objects else None; c.location = loc; c.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens; s.camera = c; s.render.resolution_x, s.render.resolution_y = w, h; s.render.filepath = path; s.render.image_settings.file_format = 'JPEG'; bpy.ops.render.render(write_still=True)
def lights():
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .65, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7; s.view_settings.view_transform = 'AgX'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in p.devices]; s.cycles.device = 'GPU'
    except Exception as e: print('cpu', e)
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = 3.2; l.data.angle = .1; l.rotation_euler = (.9, .15, .7); s.collection.objects.link(l)
def preview():
    clean(); lights(); x = 0
    for n in WHO:
        W = WHO[n]; b, rig, P = human(n); simple(b, tex_of('skins', W['skin']), rough=.45, sss=.12, col=W['tint']); m = b.modifiers.new('mask', 'MASK'); m.vertex_group = 'body'
        simple(P['hair'], tex_of('hair', W['hair']), True, .4, col=tuple(min(1, c * 3) for c in W['haircol'])); simple(P['brow'], tex_of('eyebrows', W['brow']), True); simple(P['lash'], tex_of('eyelashes', W['lash']), True); simple(P['eye'], f"{MH}/eyes/materials/{W['eye']}_eye.png", False, .05); simple(P['teeth'], tex_of('teeth', 'teeth_base'), False, .3)
        H = max((b.matrix_world @ v.co).z for v in b.data.vertices if v.index < 13380); print(n, 'height', H, 'verts', len(b.data.vertices), 'bones', len(rig.data.bones), {k: len(o.data.polygons) for k, o in P.items()}); e = P['eye']; c = sum((e.matrix_world @ v.co for v in e.data.vertices), Vector()) / len(e.data.vertices); rig.location.x = 0
        camera((.22, -.95, c.z + .03), (0, 0, c.z - .02), 62, 640, 720, f'{ROOT}/.tools/shots/r_{n}_a.jpg'); camera((1.0, -.25, c.z), (0, 0, c.z - .02), 62, 640, 720, f'{ROOT}/.tools/shots/r_{n}_b.jpg')
        for o in [b, rig, *P.values()]: o.hide_render = True

# ---------------------------------------------------------------- game build
SKIN, EYE, HAIR, CLOTH, HARD, TEETH, LASH = range(7)
def conv(a): return np.stack([-a[:, 0], a[:, 2], a[:, 1]], 1).astype(np.float64)
def mesh_of(o):
    dg = bpy.context.evaluated_depsgraph_get(); hidden = [m for m in o.modifiers if m.show_viewport]; [setattr(m, 'show_viewport', False) for m in hidden]; dg.update(); me = o.evaluated_get(dg).to_mesh(); co = np.array([tuple(o.matrix_world @ v.co) for v in me.vertices]); F = [tuple(p.vertices) for p in me.polygons]; uv = me.uv_layers.active.data; U = [[tuple(uv[i].uv) for i in p.loop_indices] for p in me.polygons]; [setattr(m, 'show_viewport', True) for m in hidden]; return conv(co), F, U
class Piece:
    def __init__(p, v, f, u=None, w=None, mat=SKIN, pal=0, col=None, extra=None): p.v = np.asarray(v, float); p.f = [tuple(x) for x in f]; p.u = u or [[(0, 0)] * len(x) for x in f]; p.w = w; p.mat = mat; p.pal = pal; p.col = col if col is not None else np.zeros((len(v), 3)); p.x = extra if extra is not None else np.zeros((len(v), 2))
    def normals(p):
        n = np.zeros_like(p.v)
        for f in p.f:
            a = p.v[list(f)]; q = np.cross(a[1] - a[0], a[2] - a[0]) if len(f) == 3 else np.cross(a[2] - a[0], a[3] - a[1])
            for i in f: n[i] += q
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    def sub(p, keep):
        f, u = [], []
        for a, b in zip(p.f, p.u):
            if all(keep[i] for i in a): f.append(a); u.append(b)
        used = sorted({i for a in f for i in a}); m = {o: n for n, o in enumerate(used)}; return Piece(p.v[used], [tuple(m[i] for i in a) for a in f], u, p.w[used], p.mat, p.pal, p.col[used], p.x[used])
    def cut(p, d):
        """Clip along the line where the field d crosses zero, so that hems are clean curves and not mesh edges."""
        d = np.where(np.abs(d) < 1e-6, 1e-6, d); V, W, C, X, m, key = [], [], [], [], {}, {}
        def old(i):
            if i not in m: m[i] = len(V); V.append(p.v[i]); W.append(p.w[i]); C.append(p.col[i]); X.append(p.x[i])
            return m[i]
        def mid(a, b, t):
            k = (min(a, b), max(a, b))
            if k not in key: key[k] = len(V); V.append(p.v[a] + (p.v[b] - p.v[a]) * t); W.append(p.w[a] + (p.w[b] - p.w[a]) * t); c = p.col[a] + (p.col[b] - p.col[a]) * t; far = abs(p.col[a][2] - p.col[b][2]) > .5; c[2] = p.col[a][2] if far else c[2]; C.append(c); X.append(p.x[a] + (p.x[b] - p.x[a]) * t)
            return key[k]
        F, U = [], []
        for f, u in zip(p.f, p.u):
            if all(d[i] < 0 for i in f): continue
            a, b = [], []
            for i in range(len(f)):
                j = (i + 1) % len(f); p0, p1 = f[i], f[j]
                if d[p0] >= 0: a.append(old(p0)); b.append(u[i])
                if (d[p0] >= 0) != (d[p1] >= 0): t = d[p0] / (d[p0] - d[p1]); a.append(mid(p0, p1, t)); b.append(tuple(u[i][k] + (u[j][k] - u[i][k]) * t for k in (0, 1)))
            if len(a) >= 3: F.append(tuple(a)); U.append(b)
        return Piece(np.array(V), F, U, np.array(W), p.mat, p.pal, np.array(C), np.array(X))
    def cap(p):
        """Close every open rim with a fan, for the remesher."""
        nx = {a: b for a, b in p.border()}; F = list(p.f); V = [p.v]; W = [p.w]; n = len(p.v); seen = set()
        for s in list(nx):
            if s in seen: continue
            L = [s]; seen.add(s); q = nx.get(s)
            while q is not None and q != s and q not in seen: L.append(q); seen.add(q); q = nx.get(q)
            c = n; n += 1; V.append(p.v[L].mean(0)[None]); W.append(p.w[L].mean(0)[None]); F += [(L[(i + 1) % len(L)], L[i], c) for i in range(len(L))]
        return Piece(np.concatenate(V), F, None, np.concatenate(W), p.mat, p.pal)
    def edges(p): return {tuple(sorted((a[i], a[(i + 1) % len(a)]))) for a in p.f for i in range(len(a))}
    def border(p):
        c = {}
        for a in p.f:
            for i in range(len(a)): e = (a[i], a[(i + 1) % len(a)]); k = tuple(sorted(e)); c.setdefault(k, []).append(e)
        return [v[0] for v in c.values() if len(v) == 1]
    def smooth(p, v, it, k=.5):
        e = np.array(list(p.edges())); deg = np.zeros(len(v)); np.add.at(deg, e[:, 0], 1); np.add.at(deg, e[:, 1], 1)
        for _ in range(it): s = np.zeros_like(v); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); v = v + (s / np.maximum(deg, 1)[:, None] - v) * k
        return v
    def even(p, v, it):
        """Smoothing that weighs neighbours by distance, so densely meshed spots flatten like the rest."""
        e = np.array(list(p.edges())); w = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); d = np.zeros(len(v)); np.add.at(d, e[:, 0], w); np.add.at(d, e[:, 1], w)
        for _ in range(it): s = np.zeros_like(v); np.add.at(s, e[:, 0], v[e[:, 1]] * w[:, None]); np.add.at(s, e[:, 1], v[e[:, 0]] * w[:, None]); v = v + (s / np.maximum(d, 1e-9)[:, None] - v) * .6
        return v
    def shell(p, off, it, mat=CLOTH, pal=0, lip=.0025):
        """A garment: relaxed copy of the skin, pushed out to at least `off`, with a folded edge."""
        n = p.normals(); off = np.broadcast_to(np.asarray(off, float), len(p.v)).copy(); v = p.smooth(p.v, it) if it else p.v.copy()
        for _ in range(3): d = ((v - p.v) * n).sum(1); v = v + n * np.maximum(0, off - d)[:, None]; v = p.smooth(v, 1, .3) if it else v
        d = ((v - p.v) * n).sum(1); v = v + n * np.maximum(0, off * .8 - d)[:, None]; bd = p.border(); q = Piece(v, p.f, p.u, p.w.copy(), mat, pal, p.col.copy(), p.x.copy()); idx = {}; V, F, Uu, W, C, X = [v], list(q.f), list(q.u), [q.w], [q.col], [q.x]; m = len(v)
        for a, b in bd:
            for i in (a, b):
                if i not in idx: idx[i] = m; m += 1; V.append((p.v[i] + n[i] * (-lip))[None]); W.append(q.w[i][None]); C.append(q.col[i][None]); X.append(q.x[i][None])
            F.append((b, a, idx[a], idx[b])); Uu.append([(0, 0)] * 4)
        return Piece(np.concatenate(V), F, Uu, np.concatenate(W), mat, pal, np.concatenate(C), np.concatenate(X))
def locks(name, hr, body, hd, hc, tail):
    """Hair as strand cards: thin ribbons that lie on the scalp and thin out at the hairline, over the solid cap. Returns the head of hair and, for long hair, the ponytail."""
    R_ = np.random.default_rng(11); girl = name == 'girl'; cap = hr.sub(hr.x[:, 0] < .02) if girl else hr; tri = [(f[0], f[i], f[i + 1]) for f in cap.f for i in range(1, len(f) - 1)]; T = np.array(tri); tree = BVHTree.FromPolygons(cap.v.tolist(), tri); skin = BVHTree.FromPolygons(body.v[hd].tolist(), [tuple(x) for x in body.sub(hd).f]) if False else None
    a, b, c = (cap.v[T[:, i]] for i in range(3)); area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; C = np.array([0, hc[1] + .035, hc[2] + .085]); nrm = lambda q: q / max(np.linalg.norm(q), 1e-9)
    V, F, U, W, K, X = [], [], [], [], [], []; n = 0
    def ribbon(P, N, wd, seed, wt, t):
        nonlocal n
        m = len(P); D = np.gradient(P, axis=0)
        for i in range(m):
            d = nrm(D[i]); s = nrm(np.cross(d, N[i])); h = wd[i] / 2
            for k_ in (-1, 1): V.append(P[i] + s * h * k_ - N[i] * h * .18); U.append((.5 + .5 * k_, i / (m - 1))); W.append(wt[i]); K.append(d * .5 + .5); X.append((seed, 1.))
            if i: F.append((n + 2 * i - 2, n + 2 * i - 1, n + 2 * i + 1, n + 2 * i))
        n += 2 * m
    def on(q, lift):
        d = nrm(q - C); h = tree.ray_cast(tuple(C + d * .3), tuple(-d)); return (np.array(h[0]) if h[0] is not None else q) + d * lift, d
    def sample(k): i = R_.choice(len(T), k, p=area / area.sum()); u, v = R_.random(k), R_.random(k); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]; return a[i] + (b - a)[i] * u[:, None] + (c - a)[i] * v[:, None]
    wh = np.zeros(len(BONES)); wh[BI['head']] = 1; bd = cap.border(); rim = np.array([(cap.v[x] + cap.v[y]) / 2 for x, y in bd])
    def pack(): nonlocal V, F, U, W, K, X, n; q = Piece(np.array(V), F, [[U[i] for i in f] for f in F], np.array(W), HAIR, 0, np.clip(np.array(K), 0, 1), np.array(X)); q.strips = True; V, F, U, W, K, X = [], [], [], [], [], []; n = 0; return q
    if girl:
        tie = tail[0]; rt = [(q, 0) for q in sample(620)] + [(rim[i], 1) for i in R_.integers(0, len(rim), 420)]
        for q, edge in rt:
            d0 = nrm(q - C); d1 = nrm(tie - C + R_.normal(0, .006, 3)); an = math.acos(np.clip(d0 @ d1, -1, 1))
            if an < .16: continue
            m = max(4, min(10, int(an / .22) + 3)); hi = .0008 + .0032 * R_.random() ** 2; bow = R_.normal(0, .03); sd = nrm(np.cross(d0, d1)); P, N = [], []
            for i in range(m): s_ = i / (m - 1); d = (d0 * math.sin((1 - s_) * an) + d1 * math.sin(s_ * an)) / math.sin(an); p_, d = on(C + nrm(d + sd * bow * math.sin(math.pi * s_)) * .1, hi * (.25 + .75 * math.sin(math.pi * min(1, s_ * 1.2 + .1)))); P.append(p_); N.append(d)
            P, N = np.array(P), np.array(N)
            if edge: P[0] = P[0] + nrm(P[0] - P[1]) * R_.uniform(.002, .010) - N[0] * .0016
            w0 = R_.uniform(.006, .013) * (.7 if edge else 1); ribbon(P, N, w0 * np.linspace(1, .55, m), R_.random(), [wh] * m, None)
        head = pack(); end = hr.v[hr.x[:, 0] > .9].mean(0); J = np.array([tail[0], tail[1], tail[2], end + (end - tail[2]) * .12]); tt = np.array([0, .36, .68, 1.0]); cur = lambda t: np.array([np.interp(t, np.linspace(0, 1, 41), np.convolve(np.pad(np.interp(np.linspace(0, 1, 41), tt, J[:, i]), 4, 'edge'), np.ones(9) / 9, 'valid')) for i in range(3)])
        for i in range(330):
            t0, t1 = R_.uniform(0, .10) if i % 4 else R_.uniform(.1, .5), R_.uniform(.66, 1.0); m = 9; th = R_.uniform(0, 2 * math.pi); q = math.sqrt(R_.uniform(.12, 1)); fq, ph, am = R_.uniform(5, 11), R_.uniform(0, 6.28), R_.uniform(.0006, .0030); P, N, wt = [], [], []
            for t in np.linspace(t0, t1, m):
                c0 = cur(t); dd = nrm(cur(min(1, t + .03)) - cur(max(0, t - .03))); e1 = nrm(np.cross(dd, [1, 0, 0])); e2 = np.cross(dd, e1); rr = q * (.010 + .019 * math.sin(math.pi * min(1, .06 + t * .78)) ** .8); a_ = th + .5 * t * (q - .5) + am * 60 * math.sin(fq * t + ph) * .4; o = e1 * math.cos(a_) * .85 + e2 * math.sin(a_) * 1.15; P.append(c0 + o * rr + e1 * am * math.sin(fq * t * 1.7 + ph)); N.append(nrm(o)); w_ = np.zeros(len(BONES)); k0 = max(0, 1 - t / .12); k2 = sst(.22, .46, t); k3 = sst(.55, .80, t); w_[BI['head']] = k0; w_[BI['tail_1']] = (1 - k0) * (1 - k2); w_[BI['tail_2']] = (1 - k0) * k2 * (1 - k3); w_[BI['tail_3']] = (1 - k0) * k2 * k3; wt.append(w_)
            ribbon(np.array(P), np.array(N), R_.uniform(.007, .013) * np.linspace(1, .5, m), R_.random(), wt, None)
        return [head, pack()]
    im = img(tex_of('hair', WHO[name]['hair'])); px = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4)[..., 3]; UV_ = np.array([(g[0], g[i], g[i + 1]) for g in cap.u for i in range(1, len(g) - 1)])
    def dense(q):  # share of hair in the picture around a point of the cap
        i = int(np.argmin(((a + b + c) / 3 - q) @ np.ones(3) * 0 + np.linalg.norm((a + b + c) / 3 - q, axis=1))); M = np.array([a[i], b[i], c[i]]).T; w = np.linalg.lstsq(np.vstack([M, np.ones(3) * .1]), np.r_[q, .1], rcond=None)[0]; g = np.clip(w, 0, 1) @ UV_[i]; x_, y_ = int(np.clip(g[0], 0, .999) * im.size[0]), int(np.clip(1 - g[1], 0, .999) * im.size[1]); k_ = max(2, im.size[0] // 90); return float(px[max(0, y_ - k_):y_ + k_ + 1, max(0, x_ - k_):x_ + k_ + 1].mean())
    for q, edge in [(q, dense(q) < .72) for q in sample(2300) if dense(q) > .42]:  # a short textured crop: forward on top, down and back at the sides
        p_, d = on(q, .0004); top = sst(.35, .75, d[1]); g = np.array([R_.normal(0, .28), -.55 * (1 - top) + .10 * top, .55 * (1 - top) - .75 * top]) + R_.normal(0, .16, 3); g = nrm(g - d * (g @ d)); L = (.012 + .020 * top) * R_.uniform(.7, 1.25) * (.6 if edge else 1); rise = (.07 + .22 * top) * R_.uniform(.5, 1.3); P = [p_ - d * .0012, p_ + g * L * .40 + d * L * rise * .55, p_ + g * L * .75 + d * L * rise * .8, p_ + g * L + d * L * rise * .75]; ribbon(np.array(P), np.array([d] * 4), R_.uniform(.006, .011) * np.array([1, 1, .85, .5]), R_.random(), [wh] * 4, None)
    return [pack()]
def nearest_weights(v, body, k=4):
    from mathutils.kdtree import KDTree
    t = KDTree(len(body.v)); [t.insert(p, i) for i, p in enumerate(body.v)]; t.balance(); w = np.zeros((len(v), body.w.shape[1])); c = np.zeros((len(v), 3))
    for i, p in enumerate(v):
        for _, j, d in t.find_n(p, k): q = 1 / (d + .002); w[i] += body.w[j] * q; c[i] += np.append(body.col[j], [])[:3] * q
        s = w[i].sum(); q = sum(1 / (d + .002) for _, _, d in t.find_n(p, k)); w[i] /= max(s, 1e-9); c[i] /= q
    return w, c
def foam(p, th, body, voxel=.0066, it=20, ratio=.26):
    """Buoyancy foam: the cut torso thickened to a closed solid, voxel-remeshed and relaxed, so every edge comes out rounded."""
    n = p.smooth(p.normals(), 12); n /= np.linalg.norm(n, axis=1, keepdims=True); m = len(p.v); a = p.v + n * (th[:, None] + .004); b = p.v - n * .004; F = list(p.f) + [tuple(i + m for i in f[::-1]) for f in p.f] + [(y, x, x + m, y + m) for x, y in p.border()]; v, f = remesh(Piece(np.concatenate([a, b]), F), voxel, it, ratio); w, c = nearest_weights(v, body); c[:, :2] = 0; return Piece(v, f, None, w, CLOTH, 3, c)
def shorten(v, body, k):
    from mathutils.kdtree import KDTree
    t = KDTree(len(body.v)); [t.insert(p, i) for i, p in enumerate(body.v)]; t.balance(); return np.array([(lambda q: q + (p - q) * k)(np.array(t.find(p)[0])) for p in v])
def remesh(piece, voxel, it, ratio=1):
    me = bpy.data.meshes.new('r'); me.from_pydata(piece.v.tolist(), [], piece.f); o = bpy.data.objects.new('r', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; s = o.modifiers.new('s', 'SMOOTH'); s.iterations = it; s.factor = .5
    if ratio < 1: q = o.modifiers.new('d', 'DECIMATE'); q.ratio = ratio
    r = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); v = np.array([tuple(x.co) for x in r.vertices]); f = [tuple(x.vertices) for x in r.polygons]; bpy.data.objects.remove(o); return v, f
def kitpiece(k, w, mat, sub=0):
    """Hard parts drawn with the ordinary modelling kit; the style tint becomes a palette slot."""
    o = k.build('k', sub=sub); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); v = np.array([tuple(x.co) for x in me.vertices]); f = [tuple(x.vertices) for x in me.polygons]; st = [a.value for a in me.attributes['style'].data]; bpy.data.objects.remove(o); out = []
    for s in sorted(set(st)):
        fs = [x for x, y in zip(f, st) if y == s]; used = sorted({i for a in fs for i in a}); m = {a: b for b, a in enumerate(used)}; pal = int(round(k.styles[s][1][0] * 255)); out.append(Piece(v[used], [tuple(m[i] for i in a) for a in fs], None, np.tile(w, (len(used), 1)) if w.ndim == 1 else w, mat, pal))
    return out
BONES = ['Root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] + [f'{n}_{s}' for s in 'lr' for n in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thumb_01', 'thumb_02', 'thumb_03', 'index_01', 'index_02', 'index_03', 'middle_01', 'middle_02', 'middle_03', 'ring_01', 'ring_02', 'ring_03', 'pinky_01', 'pinky_02', 'pinky_03', 'thigh', 'calf', 'foot', 'ball')] + ['jaw', 'eye_l', 'eye_r', 'lidu_l', 'lidu_r', 'lidd_l', 'lidd_r', 'mouth_l', 'mouth_r', 'tail_1', 'tail_2', 'tail_3']
BI = {n: i for i, n in enumerate(BONES)}; sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def build(name):
    clean(); W = WHO[name]; b, rig, P = human(name); co, F, U = mesh_of(b); nb = 13380; par = {x.name: x.parent.name if x.parent else '' for x in rig.data.bones}; head = {x.name: conv(np.array([tuple(rig.matrix_world @ x.head_local)]))[0] for x in rig.data.bones}; tail = {x.name: conv(np.array([tuple(rig.matrix_world @ x.tail_local)]))[0] for x in rig.data.bones}
    w = np.zeros((len(co), len(BONES))); gi = {g.index: BI[g.name] for g in b.vertex_groups if g.name in BI}
    for v in b.data.vertices:
        for g in v.groups:
            if g.group in gi: w[v.index, gi[g.group]] = g.weight
    D = json.load(open(ROOT + '/.tools/mpfb/data/rigs/standard/weights.default.json'))['weights']; tot = np.zeros(len(co)); face = {}
    for k, l in D.items():
        a = np.array(l) if l else np.zeros((0, 2)); ii = a[:, 0].astype(int); tot[ii] += a[:, 1]; t = {'jaw': 'jaw', 'orbicularis03.L': 'lidu_l', 'orbicularis03.R': 'lidu_r', 'orbicularis04.L': 'lidd_l', 'orbicularis04.R': 'lidd_r', 'oris03.L': 'mouth_l', 'oris03.R': 'mouth_r', 'risorius03.L': 'mouth_l', 'risorius03.R': 'mouth_r', 'oris01': 'jaw', 'oris02': 'jaw', 'oris06.L': 'jaw', 'oris06.R': 'jaw', 'oris07.L': 'jaw', 'oris07.R': 'jaw', 'special04': 'jaw'}.get(k)
        if t: face.setdefault(t, np.zeros(len(co)))[ii] += a[:, 1] * (.45 if 'risorius' in k else 1)
    h = w[:, BI['head']].copy(); s = np.zeros(len(co))
    for k, a in face.items(): q = h * a / np.maximum(tot, 1e-6); w[:, BI[k]] = q; s += q
    w[:, BI['head']] = np.maximum(0, h - s); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    # limb coordinates
    dom = w.argmax(1); col = np.zeros((len(co), 3)); arm = np.zeros(len(co)); leg = np.zeros(len(co))
    for s in 'lr':
        A = [head[f'upperarm_{s}'], head[f'lowerarm_{s}'], head[f'hand_{s}'], tail[f'middle_03_{s}'] if f'middle_03_{s}' in tail else head[f'hand_{s}']]; L = [head[f'thigh_{s}'], head[f'calf_{s}'], head[f'foot_{s}']]
        def along(q, p, r, base): d = r - p; return base + ((q - p) @ d) / (d @ d)
        g = lambda ns: np.isin(dom, [BI[n] for n in BONES if any(n.startswith(m) for m in ns) and n.endswith('_' + s)]); i = g(['upperarm', 'clavicle']); arm[i] = np.clip(along(co[i], A[0], A[1], 0), 0, 1); i = g(['lowerarm']); arm[i] = np.clip(along(co[i], A[1], A[2], 1), .9, 2); i = g(['hand', 'thumb', 'index', 'middle', 'ring', 'pinky']); arm[i] = 2 + np.clip(along(co[i], A[2], A[3], 0), 0, 1) * .5
        i = g(['thigh']); leg[i] = np.clip(along(co[i], L[0], L[1], 0), .001, 1); i = g(['calf']); leg[i] = np.clip(along(co[i], L[1], L[2], 1), .9, 2); i = g(['foot', 'ball']); leg[i] = 2.05
        for lim, J in ((arm, A), (leg, L)):
            i = np.where((lim > 0) & (np.sign(co[:, 0]) == np.sign(J[0][0])))[0]; d = J[2] - J[0]; d /= np.linalg.norm(d); u = np.cross(d, [0, 0, 1.]); u /= np.linalg.norm(u); v = np.cross(d, u); c = J[0] + np.outer((co[i] - J[0]) @ d, d); r = co[i] - c; col[i, 2] = np.arctan2(r @ v, r @ u) / (2 * np.pi) + .5
    col[:, 0] = arm / 2.6; col[:, 1] = leg / 2.6; B = Piece(co, F, [[(q[0], 1 - q[1]) for q in x] for x in U], w, SKIN, 0, col); body = B.sub(np.arange(len(co)) < nb); arm, leg = body.col[:, 0] * 2.6, body.col[:, 1] * 2.6; y = body.v[:, 1]; n = body.normals(); hd = np.isin(body.w.argmax(1), [BI[k] for k in ('head', 'jaw', 'lidu_l', 'lidu_r', 'lidd_l', 'lidd_r', 'mouth_l', 'mouth_r')]); nk = body.w[:, BI['neck_01']] > .35; yn = head['neck_01'][1]; ys = head['upperarm_l'][1]; yp = head['pelvis'][1]; yk = head['calf_l'][1]; H = body.v[:, 1].max(); torso = (arm == 0) & (leg == 0) & ~hd
    limb = (arm > 0) | (leg > 0); fin = np.isin(body.w.argmax(1), [i for n_, i in BI.items() if '_03_' in n_ or ('_02_' in n_ and 'thumb' not in n_)]); R = {}
    collar = yn + .015 + .02 * sst(-.02, .05, body.v[:, 2]) ; low = yn - .05
    R['head'] = body.sub((arm < .25) & (leg == 0) & (y > low - .03)); R['arms'] = body.sub((arm > .42) & (arm < 2.1)); R['hands'] = body.sub(arm > 1.88); R['legs'] = body.sub((leg > .45) & (leg < 2.03))
    # wetsuits and shirts: every hem is a clipped iso-line of a field measured in metres
    big = np.full(len(y), 9.); neck = np.where(arm > .3, big, collar - y); sleeve = lambda q: (q - arm) * .24; hem = lambda q: (q - leg) * .40; waist = lambda q: np.where((arm > 0), big, y - q)
    # compression fabric bridges the chest instead of following it: garments are cut from a smoothed torso
    wear = Piece(body.v.copy(), body.f, body.u, body.w.copy(), SKIN, 0, body.col.copy()); km = (sst(yp + .06, yp + .14, y) * sst(ys + .02, ys - .05, y) * sst(.11, -.05, body.v[:, 2]) * np.where(arm > 0, sst(.35, .1, arm), 1.) * (~hd))[:, None]; wear.v = body.v * (1 - km) + body.even(body.v, 110) * km
    def suit(d, off, it, pal=0): return wear.cut(d).shell(off, it, CLOTH, pal)
    R['race'] = suit(np.minimum.reduce([neck, sleeve(1.95), hem(1.96)]), .0042, 5); R['shorty'] = suit(np.minimum.reduce([neck, sleeve(.56), hem(.50)]), .0045, 5); R['rash'] = suit(np.minimum.reduce([neck, sleeve(1.88), np.where(leg > 0, -1, waist(yp - .05))]), .0060, 7)
    sh = body.cut(np.minimum(hem(.83), np.where(arm > 0, -1, np.where(leg > 0, big, yp + .075 - y)))); sl = sh.col[:, 1] * 2.6; R['shorts'] = sh.shell(.012 + .030 * sst(.1, .85, sl), 14, CLOTH, 1, lip=-.004); R['shorts'].x[:, 0] = np.concatenate([sst(.35, .85, sl), np.ones(len(R['shorts'].v) - len(sl))])
    R['gloves'] = body.sub((arm > 1.7) & ~fin).cut((body.col[(arm > 1.7) & ~fin][:, 0] * 2.6 - 1.88) * .24) if False else body.sub((arm > 1.86) & ~fin).shell(.0024, 1, CLOTH, 2)
    # buoyancy vest: thick relaxed shell, straps, buckles, zip
    x, z = body.v[:, 0], body.v[:, 2]; sx = abs(head['upperarm_l'][0]); nz0 = (head['neck_01'][2] + head['spine_03'][2]) / 2 + .012; hole = (np.sqrt((x / .080) ** 2 + ((z - nz0) / np.where(z < nz0, .098, .074)) ** 2) - 1) * .08; hole = np.where(y > ys - .075, hole, 9.); scoop = np.where(z < nz0, ys + .012 + .9 * np.maximum(0, np.abs(x) - .035) - y, 9.); vb = wear.cut(np.where(hd, -1, np.minimum.reduce([y - (yp + .095), sx + .004 - .030 * sst(ys - .02, ys - .13, y) * 0 - np.abs(x), hole, scoop, np.where(leg > 0, -1, 9.), np.where(arm > .35, -1, 9.)])))
    vn = vb.normals(); th = .025 * (.36 + .64 * np.clip(np.abs(vn[:, 2]) * 1.25, 0, 1)) * (1 - .66 * sst(ys - .06, ys + .03, vb.v[:, 1])); th = vb.smooth(np.repeat(th[:, None], 3, 1), 24)[:, 0]; R['vest'] = foam(vb, th, body); V = R['vest']; V.w = V.w.copy()
    sp = [BI[q] for q in ('pelvis', 'spine_01', 'spine_02', 'spine_03')]; ww = V.w[:, sp]; keep = ww.sum(1, keepdims=True); V.w[:] = 0; V.w[:, sp] = np.where(keep > .02, ww / np.maximum(keep, 1e-6), np.array([[0, 0, 0, 1.]]))
    def rad(yy, a):  # vest radius at height and angle
        q = V.v[np.abs(V.v[:, 1] - yy) < .02]; ang = np.arctan2(q[:, 0], -q[:, 2]); r = np.hypot(q[:, 0], q[:, 2]); d = np.abs((ang - a + np.pi) % (2 * np.pi) - np.pi); k = np.argsort(d)[:8]; return r[k].max()
    hard = []; y0, y1 = V.v[:, 1].min(), ys + .02
    for q, bone in ((y0 + .055, 'spine_01'), (y0 + .155, 'spine_02')):
        k = Kit(); k.mat('white', (3 / 255, 0, 0)); An = np.linspace(-np.pi, np.pi, 41); r = np.array([rad(q, a) for a in An]); r = np.convolve(np.r_[r[-4:-1], r, r[1:4]], np.ones(7) / 7, 'valid'); ring = [[(math.sin(a) * (rr + e), q + dy, -math.cos(a) * (rr + e)) for e, dy in ((-.002, -.019), (.0045, -.017), (.0045, .017), (-.002, .019))] for a, rr in zip(An, r)]; k.loft(ring[::-1], (False, False)); k.mat('white', (4 / 255, 0, 0)); rf = r[20]; k.box((0, q, -rf - .008), (.062, .042, .014), .005); k.mat('white', (5 / 255, 0, 0)); k.box((0, q, -rf - .0155), (.030, .018, .004), .002); wv = np.zeros(len(BONES)); wv[BI[bone]] = .6; wv[BI['spine_02']] += .4; hard += kitpiece(k, wv, HARD)
    k = Kit(); k.mat('white', (4 / 255, 0, 0)); yy = np.linspace(y0 + .012, ys - .045, 9); k.grid([[(s_ * .0065, a, -rad(a, 0) - .0045) for s_ in (-1, 1)] for a in yy]); wv = np.zeros(len(BONES)); wv[BI['spine_02']] = .7; wv[BI['spine_01']] = .3; hard += kitpiece(k, wv, HARD); R['strap'] = hard
    # neoprene boots: the inflated foot, voxel-remeshed so that the toes merge, on a moulded sole
    boots = []
    for s in 'lr':
        f = body.cut(np.where(np.sign(body.v[:, 0]) == np.sign(head[f'foot_{s}'][0]), (leg - 1.80) * .4, -1)).cap(); fn = f.normals(); q = Piece(f.v + fn * .0085, f.f, None, f.w); v, fc = remesh(q, .0060, 8, .34); g0 = f.v[:, 1].min(); v[:, 1] = np.where(v[:, 1] < g0 + .004, g0 - .004, v[:, 1]); wt, c = nearest_weights(v, f); c[:, 0] = 0; c[:, 1] = np.clip((v[:, 1] - g0) / .16, 0, 1); boots.append(Piece(v, fc, None, wt, CLOTH, 4, c))
    R['boots'] = boots
    # eyes, teeth, lashes, brows, hair
    v, f, u = mesh_of(P['eye']); im = img(f"{MH}/eyes/materials/{W['eye']}_eye.png"); px = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4); keep = [px[min(im.size[1] - 1, int(np.mean([q[1] for q in a]) * im.size[1])), min(im.size[0] - 1, int(np.mean([q[0] for q in a]) * im.size[0])), 3] > .5 for a in u]; f = [a for a, q in zip(f, keep) if q]; u = [[(q[0], 1 - q[1]) for q in a] for a, k_ in zip(u, keep) if k_]; ew = np.zeros((len(v), len(BONES))); side = v[:, 0] * head['upperarm_l'][0] > 0; ew[side, BI['eye_l']] = 1; ew[~side, BI['eye_r']] = 1; R['eyes'] = Piece(v, f, u, ew, EYE); cl, cr = v[side].mean(0), v[~side].mean(0)
    v, f, u = mesh_of(P['teeth']); tw = np.zeros((len(v), len(BONES))); lo = v[:, 1] < (v[:, 1].min() + v[:, 1].max()) / 2 - .002; tw[lo, BI['jaw']] = 1; tw[~lo, BI['head']] = 1; v[:, 2] += .0035; R['teeth'] = Piece(v, f, [[(q[0], 1 - q[1]) for q in a] for a in u], tw, TEETH)
    for key, slot in (('lash', 1), ('brow', 0)): v, f, u = mesh_of(P[key]); wt, _ = nearest_weights(v, body, 3); v = v if key == 'brow' else shorten(v, body, W['lashlen']); hn = np.zeros_like(v); hn[:, 2] = -1; v = v + hn * (.0012 if key == 'brow' else .0004); R[key] = Piece(v, f, [[(q[0] * .5 + .5 * slot, (1 - q[1]) * .5 + .5) for q in a] for a in u], wt, LASH, slot)
    hv, hf, hu = mesh_of(P['hair']); hc = (cl + cr) / 2; hw = np.zeros((len(hv), len(BONES))); hw[:, BI['head']] = 1; hx_ = np.zeros((len(hv), 2)); tl = None
    if name == 'girl':
        back = body.v[hd][:, 2].max(); d = hv[:, 2] - (back + .012); i = (d > 0) & (hv[:, 1] < hc[1] + .13); ty = hv[i][:, 1]; top, bot = ty.max(), ty.min(); t = np.clip((top - hv[:, 1]) / (top - bot), 0, 1) * i; hx_[:, 0] = t; J = [0, .34, .67]; cen = [hv[i & (np.abs(t - q) < .08)].mean(0) if (i & (np.abs(t - q) < .08)).any() else hv[i].mean(0) for q in (.05, .36, .68)]; hw[i] = 0; k0 = np.clip(1 - t / .12, 0, 1); k2 = sst(.22, .46, t); k3 = sst(.55, .80, t); hw[i, BI['head']] = k0[i]; hw[i, BI['tail_1']] = ((1 - k0) * (1 - k2))[i]; hw[i, BI['tail_2']] = ((1 - k0) * k2 * (1 - k3))[i]; hw[i, BI['tail_3']] = ((1 - k0) * k2 * k3)[i]; tl = cen
    else: hx_[:, 0] = sst(0, .09, np.linalg.norm(hv - hc - [0, .05, .06], axis=1) - .10) * .5
    tn = np.zeros((len(hv), 3))
    for a, uu in zip(hf, hu):
        P0, P1, P2 = hv[a[0]], hv[a[1]], hv[a[2]]; (u0, v0), (u1, v1), (u2, v2) = uu[:3]; dt_ = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)
        if abs(dt_) > 1e-12: q = ((P2 - P0) * (u1 - u0) - (P1 - P0) * (u2 - u0)) / dt_; q /= max(np.linalg.norm(q), 1e-9); [tn.__setitem__(i, tn[i] + q) for i in a]
    tn /= np.maximum(np.linalg.norm(tn, axis=1, keepdims=True), 1e-9)
    hr = Piece(hv, hf, [[(q[0], 1 - q[1]) for q in a] for a in hu], hw, HAIR, 0, tn * .5 + .5, hx_); R['hair'] = hr
    # how close each point of the scalp is to hair, for the roots that the shader draws along the hairline
    im = img(tex_of('hair', W['hair'])); px = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4)[..., 3]; al = np.zeros(len(hv)); ct = np.zeros(len(hv))
    for a, uu in zip(hf, hu):
        for i, q in zip(a, uu): al[i] += px[min(im.size[1] - 1, max(0, int(q[1] * im.size[1]))), min(im.size[0] - 1, max(0, int(q[0] * im.size[0])))]; ct[i] += 1
    src = hv[(al / np.maximum(ct, 1) > .45) & (hv[:, 1] > hc[1] - .05) & (hx_[:, 0] < .02 if name == 'girl' else True)]; hp_ = R['head']; hp_.col = hp_.col.copy(); hp_.col[:, 0] = np.clip(1 - np.sqrt(np.array([((src - q) ** 2).sum(1).min() for q in hp_.v])) / .018, 0, 1)
    strands = locks(name, hr, body, hd, hc, tl); R['hair'] = [hr.sub(hr.x[:, 0] < .02) if name == 'girl' else hr] + strands[:1] + strands[1:]
    if name == 'girl': k = Kit(); k.mat('white', (3 / 255, 0, 0)); kt = lambda q: Vector(tuple(q)); d = kt(tl[1] - tl[0]).normalized(); q = d.to_track_quat('Y', 'Z').to_matrix(); k.tube([tuple(kt(tl[0]) + q @ Vector((.0165 * math.cos(a), .004, .0165 * math.sin(a)))) for a in np.linspace(0, 2 * math.pi, 15)], .0055, 7, (False, False)); wt_ = np.zeros(len(BONES)); wt_[BI['head']] = 1; R['tie'] = kitpiece(k, wt_, HARD)
    # open-face helmet fitted to this skull
    sk = body.v[hd]; hb = hr.v[(hr.x[:, 0] < .02)] if name == 'girl' else sk; sk2 = np.concatenate([sk, hb]); ey = hc[1]; topy, bz, fz, wx = sk2[:, 1].max(), sk2[:, 2].max(), sk[(sk[:, 1] > ey + .035)][:, 2].min(), np.abs(sk[sk[:, 1] > ey - .01][:, 0]).max(); C = np.array([0, ey + .012, (bz + fz) / 2 + .002]); rx, ry, rz = wx + .030, topy - C[1] + .024, (bz - fz) / 2 + .028; he = Kit(); NP, NT = 48, 14
    def tmax(p): f_ = math.cos(p); return math.radians(66 + (1 - f_) * .5 * 0 + 52 * smooth_(.62, 1.22, abs(p)) - 6 * smooth_(2.3, 3.0, abs(p)))
    def smooth_(a, b_, q): t = min(1, max(0, (q - a) / (b_ - a))); return t * t * (3 - 2 * t)
    def pt(p, t, e=0): return (C[0] + math.sin(p) * math.sin(t) * (rx + e), C[1] + math.cos(t) * (ry + e) - .012 * smooth_(1.6, 2.2, t), C[2] - math.cos(p) * math.sin(t) * (rz + e))
    ph = [2 * math.pi * i / NP - math.pi for i in range(NP)]; he.mat('white', (6 / 255, 0, 0)); rows = [[pt(p, tmax(p) * (.02 + .98 * i / NT)) for p in ph] for i in range(NT + 1)]; he.loft(rows, (True, False)); inner = [[pt(p, tmax(p) * (.02 + .98 * i / 7), -.017) for p in ph] for i in range(8)]; he.mat('white', (7 / 255, 0, 0)); he.loft([r[::-1] for r in inner], (True, False)); he.loft([rows[-1], [pt(p, tmax(p) + .035, -.004) for p in ph], [pt(p, tmax(p) + .035, -.014) for p in ph], inner[-1]], (False, False))
    he.mat('white', (8 / 255, 0, 0)); pk = []  # peak
    for a in np.linspace(-1, 1, 13): p = a * .86; e0 = pt(p, tmax(p) - .16, .003); e1 = pt(p, tmax(p) - .02, .004); q = .062 * (1 - a * a * .55); pk.append([e0, (e1[0] * 1.03, e1[1] + .004, e1[2] - q), (e1[0] * 1.02, e1[1] - .004, e1[2] - q + .002), pt(p, tmax(p) - .02, .001)])
    he.loft(pk, (True, True))
    for s in (-1, 1): he.mat('white', (9 / 255, 0, 0)); he.push(Matrix.Translation(pt(s * 1.62, 1.62, .002)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'Y')); he.cyl((0, 0, .004), (0, 0, -.010), .030, .025, 16); he.pop()
    he.mat('white', (10 / 255, 0, 0)); wh = np.zeros(len(BONES)); wh[BI['head']] = 1; hs = kitpiece(he, wh, HARD)
    jawp = body.v[hd & (np.abs(body.v[:, 0]) < .02) & (y < ey - .07)]; chin = jawp[jawp[:, 1].argmin()]; k = Kit(); k.mat('white', (7 / 255, 0, 0)); a0 = pt(1.45, tmax(1.45) - .1, -.012); path = [a0, (a0[0] * .92, (a0[1] + chin[1]) / 2 - .005, (a0[2] + chin[2]) / 2 + .02), (a0[0] * .55, chin[1] - .002, chin[2] + .022), (0, chin[1] - .006, chin[2] + .016)]; path = path + [(-a, b_, c) for a, b_, c in path[-2::-1]]; k.tube(path, .0055, 6, squash=1.5); hs += kitpiece(k, wh, HARD, sub=1); R['helmet'] = hs
    def outside(p): d = (p - C) / np.array([rx, ry, rz]); l = np.linalg.norm(d); az = math.atan2(d[0], -d[2]); th_ = math.acos(max(-1, min(1, d[1] / max(l, 1e-6)))); return th_ > tmax(az) - .06 or l > 1.05
    out_ = lambda q: q.sub(np.array([outside(p) for p in q.v]) & (q.v[:, 2] > hc[2] + .05)); R['hairhelmet'] = [out_(strands[1])] if name == 'girl' else [hr.sub(np.array([outside(p) for p in hr.v]) & (hr.v[:, 2] > hc[2] + .05))]
    # ---- write
    joints = {n_: head.get(n_, None) for n_ in BONES}; ear = np.array([0, hc[1] - .028, hc[2] + .075]); joints.update(jaw=ear, eye_l=cl, eye_r=cr, lidu_l=cl, lidu_r=cr, lidd_l=cl, lidd_r=cr); mc = lambda s: B.v[np.where(w[:, BI[f'mouth_{s}']] > .25)[0]].mean(0); joints.update(mouth_l=mc('l'), mouth_r=mc('r')); t0 = tl or [joints['head']] * 3; joints.update(tail_1=t0[0], tail_2=t0[1], tail_3=t0[2]); parent = {**par, 'jaw': 'head', **{f'{a}_{s}': 'head' for a in ('eye', 'lidu', 'lidd', 'mouth') for s in 'lr'}, 'tail_1': 'head', 'tail_2': 'tail_1', 'tail_3': 'tail_2'}
    out = dict(name=name, height=float(H), bones=[dict(n=n_, p=BI.get(parent.get(n_, ''), -1), h=[round(float(q), 5) for q in joints[n_]]) for n_ in BONES], eye=[round(float(q), 5) for q in hc], tip={s: [round(float(q), 5) for q in tail[f'middle_03_{s}']] for s in 'lr'}, ball={s: [round(float(q), 5) for q in tail[f'ball_{s}']] for s in 'lr'}, ground=float(body.v[:, 1].min()), pieces=[]); S = dict(pos=[], nrm=[], uv=[], bi=[], bw=[], col=[], mt=[]); I = []; nv = ni = 0
    allp = [q for q in [R['head'], R['arms'], R['hands'], R['legs'], R['race']]]; vv = np.concatenate([p.v for p in allp]); tris = []; o_ = 0
    for p in allp: tris += [tuple(i + o_ for i in f) for f in p.f]; o_ += len(p.v)
    tree = BVHTree.FromPolygons(vv.tolist(), tris); bare = BVHTree.FromPolygons(vv.tolist(), [t for t in tris if max(t) < len(vv) - len(allp[-1].v)]); hats = [q for q in R['helmet']]; tris2 = list(tris); vv2 = [vv]
    for key, val in R.items():
        ps = val if isinstance(val, list) else [val]; masked = key in ('hair', 'hairhelmet', 'lash', 'brow'); L = []
        for lod, ratio in enumerate((1, .32, .10)):
            first = ni; cnt = 0
            for p in ps:
                if key in ('eyes', 'teeth') and lod == 2 and key == 'teeth': continue
                if getattr(p, 'strips', 0) and lod: keepn = (np.round(p.x[:, 0] * 997).astype(int) % (3 if lod == 1 else 9)) == 0; p = p.sub(keepn); p.strips = True
                if not len(p.v): continue
                me = bpy.data.meshes.new('p'); me.from_pydata(p.v.tolist(), [], p.f); ul = me.uv_layers.new(name='uv'); ul.data.foreach_set('uv', np.array([q for a in p.u for q in a], np.float32).ravel()); ca = me.attributes.new('c', 'FLOAT_VECTOR', 'POINT'); ca.data.foreach_set('vector', p.col.astype(np.float32).ravel()); xa = me.attributes.new('x', 'FLOAT2', 'POINT'); xa.data.foreach_set('vector', p.x.astype(np.float32).ravel()); o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o)
                for bi in np.where(p.w.max(0) > .004)[0]:
                    g = o.vertex_groups.new(name=str(bi))
                    for vi in np.where(p.w[:, bi] > .004)[0]: g.add([int(vi)], float(p.w[vi, bi]), 'REPLACE')
                if key == 'hair' and lod == 0 and not getattr(p, 'strips', 0): o.modifiers.new('s', 'SUBSURF').levels = 1
                if ratio < 1 and len(p.f) > 60 and not getattr(p, 'strips', 0): m = o.modifiers.new('d', 'DECIMATE'); m.ratio = max(ratio, .25) if masked else ratio; m.use_symmetry = False
                dg = bpy.context.evaluated_depsgraph_get(); e = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); e.polygons.foreach_set('use_smooth', [True] * len(e.polygons)); e.set_sharp_from_angle(angle=math.radians(48 if p.mat == HARD else 180)); e.calc_loop_triangles(); nt = len(e.loop_triangles); lt = np.empty(nt * 3, np.int32); e.loop_triangles.foreach_get('loops', lt); lv = np.empty(len(e.loops), np.int32); e.loops.foreach_get('vertex_index', lv); c3 = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', c3); c3 = c3.reshape(-1, 3); nr = np.empty(len(e.loops) * 3, np.float32); e.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3); uv = np.empty(len(e.loops) * 2, np.float32); e.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); cc = np.empty(len(e.vertices) * 3, np.float32); e.attributes['c'].data.foreach_get('vector', cc); cc = cc.reshape(-1, 3); xx = np.empty(len(e.vertices) * 2, np.float32); e.attributes['x'].data.foreach_get('vector', xx); xx = xx.reshape(-1, 2)
                ids = [int(g.name) for g in o.vertex_groups]; bi4 = np.zeros((len(e.vertices), 4), np.uint8); bw4 = np.zeros((len(e.vertices), 4), np.float32)
                for v_ in e.vertices:
                    gs = sorted(((g.weight, ids[g.group]) for g in v_.groups), reverse=True)[:4]; t_ = sum(g[0] for g in gs) or 1
                    for j, (a, b_) in enumerate(gs): bi4[v_.index, j] = b_; bw4[v_.index, j] = a / t_
                vi = lv[lt]; bwq = np.round(bw4 * 255).astype(np.int32); bwq[:, 0] += 255 - bwq.sum(1); rec = np.zeros(len(vi), np.dtype([('p', '<f4', 3), ('n', '<i2', 2), ('u', '<f2', 2), ('b', 'u1', 4), ('w', 'u1', 4), ('c', 'u1', 4), ('m', 'u1', 4)])); rec['p'] = np.round(c3[vi], 5); rec['n'] = np.round(octa(nr[lt]) * 32767); rec['u'] = uv[lt]; rec['b'] = bi4[vi]; rec['w'] = np.clip(bwq, 0, 255)[vi]; rec['c'][:, :3] = np.round(np.clip(cc[vi], 0, 1) * 255); rec['m'][:, 0] = p.mat; rec['m'][:, 1] = p.pal; rec['m'][:, 2:] = np.round(np.clip(xx[vi], 0, 1) * 255); rec['m'][:, 3] = np.where(rec['m'][:, 0] == HAIR, 255 * bool(getattr(p, 'strips', 0)), rec['m'][:, 3]); raw = rec.view(np.dtype((np.void, rec.dtype.itemsize))).ravel(); _, fi, inv = np.unique(raw, return_index=True, return_inverse=True); od = np.argsort(fi); rk = np.empty_like(od); rk[od] = np.arange(len(od)); fi = fi[od]; inv = rk[inv]; r = rec[fi]; r['c'][:, 3] = np.round(ao(r['p'], nr[lt][fi], bare if key in ('arms', 'hands', 'legs') else tree, .12 if p.mat != CLOTH else .2, 14 if lod < 2 else 8) * 255) if p.mat in (SKIN, CLOTH, HAIR) else 255
                S['pos'].append(r); I.append(inv.astype(np.uint32) + nv); nv += len(r); cnt += len(inv); ni += len(inv); bpy.data.objects.remove(o); bpy.data.meshes.remove(e)
            L.append([first, cnt])
        out['pieces'].append(dict(n=key, masked=masked, lods=L)); print(f"  {name} {key:10s}", [q[1] // 3 for q in L], flush=True)
    rec = np.concatenate(S['pos']); idx = np.concatenate(I); out.update(nv=nv, ni=ni); hj = json.dumps(out, separators=(',', ':')).encode(); vb = np.ascontiguousarray(rec).view(np.uint8).reshape(nv, -1).T.tobytes(); d = np.diff(idx.astype(np.int64), prepend=0); zz = ((d << 1) ^ (d >> 63)).astype(np.uint32); raw = struct.pack('<I', len(hj)) + hj + vb + zz.view(np.uint8).reshape(ni, 4).T.tobytes(); z_ = gzip.compress(raw, 9, mtime=0); open(f'{OUT}/rider-{name}.bin', 'wb').write(z_); print(f'RIDER {name}: {nv} verts {ni // 3} tris {len(z_) / 1e6:.2f} MB stride {rec.dtype.itemsize}'); textures(name)
def blur(a, r):
    k = np.exp(-np.linspace(-2, 2, 2 * r + 1) ** 2); k /= k.sum(); f = lambda q: np.apply_along_axis(lambda m: np.convolve(np.pad(m, r, 'edge'), k, 'valid'), 0, q); return f(f(a).T).T
def ff(path, w, h, a): a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); fmt = 'gray' if a.ndim == 2 else ('rgba' if a.shape[2] == 4 else 'rgb24'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', f'{w}x{h}', '-i', '-', '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', '-pix_fmt', 'yuva420p' if fmt == 'rgba' else 'yuv420p', path], input=a.tobytes(), check=True)
def rd(path, w, h): r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], capture_output=True, check=True); return np.frombuffer(r.stdout, np.uint8).reshape(h, w, 4).astype(np.float32) / 255
def even(c):
    """One skin tone from head to toe: the source paints the face lighter than the limbs. The torso is always under clothes, so it becomes plain skin."""
    s = c.reshape(256, 8, 256, 8, 3).mean((1, 3)); y, x = np.mgrid[0:256, 0:256] / 256.; face = np.stack([s[118:134, 196:206, i].mean() for i in range(3)]); low = np.stack([blur(s[..., i], 14) for i in range(3)], -1); up = lambda q: np.stack([np.asarray(np.kron(q[..., i], np.ones((8, 8), np.float32))) for i in range(q.shape[-1])], -1)
    aim = face * .97; k = np.where(x > .635, .45, .92)[..., None]; k = blur(k[..., 0], 4)[..., None]; gain = np.clip(aim / np.maximum(low, .05), .7, 1.5) ** k; g = up(gain); g = np.stack([blur(g[..., i], 8) for i in range(3)], -1); o = c * g
    t = ((x > .13) & (x < .65) & (y > .24) & (y < .64)).astype(np.float32); m = blur(up(blur(t, 4)[..., None])[..., 0], 8)[..., None]; flat = np.stack([blur(up(blur(s[..., i] * gain[..., i], 16)[..., None])[..., 0], 8) for i in range(3)], -1); return (o * (1 - m) + (flat + (o - np.stack([blur(o[..., i], 5) for i in range(3)], -1)) * .5) * m).astype(np.float32)
def textures(name):
    W = WHO[name]; T = ROOT + '/public/tex'; os.makedirs(T, exist_ok=True); a = rd(tex_of('skins', W['skin']), 2048, 2048); rgb = even(a[..., :3]); t = np.array(W['tint']); ff(f'{T}/rider-{name}-skin.webp', 2048, 2048, rgb * t); l = rgb @ np.array([.3, .5, .2], np.float32); l = l.reshape(1024, 2, 1024, 2).mean((1, 3)); hp = l - blur(l, 6); r = np.random.default_rng(3).random((1024, 1024)).astype(np.float32); pore = blur(r, 1) - blur(r, 3); H_ = hp * 5 + pore * .55; dx = (np.roll(H_, -1, 1) - np.roll(H_, 1, 1)) * 1.6; dy = (np.roll(H_, -1, 0) - np.roll(H_, 1, 0)) * 1.6; q = np.sqrt(dx * dx + dy * dy + 1); rough = np.clip(.46 + (blur(l, 10) - l.mean()) * -.5 + pore * .5, .25, .75); o = np.zeros((2048, 2048), np.float32); o[:1024, :1024] = -dx / q * .5 + .5; o[:1024, 1024:] = dy / q * .5 + .5; o[1024:, :1024] = rough; o[1024:, 1024:] = 1; ff(f'{T}/rider-{name}-detail.webp', 2048, 2048, o)
    # face atlas: eye, teeth / brow, lash
    A = np.zeros((1024, 1024, 4), np.float32); A[:512, :512] = rd(f"{MH}/eyes/materials/{W['eye']}_eye.png", 512, 512); A[:512, :512, 3] = 1; A[:512, 512:] = rd(tex_of('teeth', 'teeth_base'), 512, 512); A[:512, 512:, 3] = 1; A[512:, :512] = rd(tex_of('eyebrows', W['brow']), 512, 512); A[512:, 512:] = rd(tex_of('eyelashes', W['lash']), 512, 512); ff(f'{T}/rider-{name}-face.webp', 1024, 1024, A); h = rd(tex_of('hair', W['hair']), 1024, 1024); g = h[..., :3] @ np.array([.3, .5, .2], np.float32); g = g / max(1e-3, (g * h[..., 3]).sum() / h[..., 3].sum()); H2 = np.stack([np.clip(g * .5, 0, 1)] * 3 + [h[..., 3]], -1); ff(f'{T}/rider-{name}-hair.webp', 1024, 1024, H2)
if __name__ == '__main__':
    if 'preview' in sys.argv: preview()
    elif 'tex' in sys.argv: [textures(n) for n in WHO]
    else: [build(n) for n in WHO if n in sys.argv or not any(q in sys.argv for q in WHO)]
