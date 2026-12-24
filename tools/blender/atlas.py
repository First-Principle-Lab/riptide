"""Leaf atlases: real leaf geometry, photographed from straight above. Writes .tools/tex/{leaf,foliage}.npz for tools/assets/textures.py.
foliage (2x2): mangrove spray | broadleaf spray / fern | bougainvillea.   leaf: palm frond (left half) | reeds / kelp."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from kit import *
R = rand(5)
class Leaves:
    def __init__(s): s.v = []; s.f = []; s.c = []
    def blade(s, base, d, L, W, col, up=(0, 0, 1), prof=None, curl=.25, fold=.22, n=7, twist=0, vein=.8):
        """A leaf from base along d (in the picture plane, z towards the camera): pointed oval, folded along its midrib, drooping."""
        d = V(d).normalized(); z = V(up); w = d.cross(z).normalized(); z = w.cross(d).normalized(); prof = prof or (lambda t: math.sin(math.pi * min(1, t * .98 + .02) ** .8) ** .8); b = len(s.v)
        if twist: q = Quaternion(d, twist); w = q @ w; z = q @ z
        for i in range(n + 1):
            t = i / n; p = V(base) + d * (L * t) + z * (-curl * L * t * t); r = W / 2 * prof(t)
            for j, sx in enumerate((-1, -.5, 0, .5, 1)): s.v.append(tuple(p + w * (sx * r) + z * (abs(sx) * r * fold * 2))); k = (vein if j == 2 else 1.0 - .07 * (i % 2)) * (1 - .18 * (1 - t)); s.c.append(tuple(min(1, c * k) for c in col))
        for i in range(n):
            for j in range(4): a = b + i * 5 + j; s.f.append((a, a + 1, a + 6, a + 5))
    def stem(s, pts, r, col, cell=None):
        for a, b in zip(pts, pts[1:]):
            a, b = V(a), V(b)
            if cell and max(abs(b.x - cell[0]), abs(b.y - cell[1]), abs(a.x - cell[0]), abs(a.y - cell[1])) > .485: continue
            d = (b - a).normalized(); w = d.cross(V(0, 0, 1)).normalized() * r; n = len(s.v); s.v += [tuple(a - w), tuple(a + V(0, 0, r)), tuple(a + w), tuple(b - w), tuple(b + V(0, 0, r)), tuple(b + w)]; s.c += [col] * 6; s.f += [(n, n + 1, n + 4, n + 3), (n + 1, n + 2, n + 5, n + 4)]
def jit(c, v=.12): k = 1 + R.uniform(-v, v); return tuple(max(0, min(1, x * k * (1 + R.uniform(-v, v) * .4))) for x in c)
def spray(o, cx, cy, S, leafs, L, W, cols, wild=.5, prof=None, tip=None):
    """A branch tip filling a cell: twigs radiate from the bottom centre, leaves sit in layers."""
    root = V(cx, cy - S * .92, -.4)
    for q in range(13):
        a = math.radians(-74 + 148 * (q + .5) / 13 + R.uniform(-6, 6)); ln = S * R.uniform(1.15, 1.72) * (1 - .28 * abs(a) / 1.3); e = root + V(math.sin(a) * ln * .82, math.cos(a) * ln, R.uniform(.0, .3)); m = (root + e) / 2 + V(R.uniform(-.05, .05), .04, .08); o.stem([root, root.lerp(m, .5), m, m.lerp(e, .5), e], .008 * S, (.24, .19, .1), (cx, cy)); 
        for i in range(leafs):
            t = .28 + .72 * (i + R.random()) / leafs; p = root.lerp(m, t * 2) if t < .5 else m.lerp(e, t * 2 - 1); sd = 1 if i % 2 else -1; an = a + sd * R.uniform(.35, 1.15) * (1.15 - t * .7); l = L * R.uniform(.7, 1.15) * S; d = V(math.sin(an), math.cos(an), R.uniform(-.35, .5)); q2 = p + d * l
            if abs(q2.x - cx) > S * .97 or abs(q2.y - cy) > S * .97: l *= .55
            q2 = p + d * l
            if abs(q2.x - cx) > S * .98 or abs(q2.y - cy) > S * .98: continue
            o.blade(p + V(0, 0, R.uniform(-.1, .22)), d, l, l * W, jit(R.choice(cols)), curl=R.uniform(.05, .4), twist=R.uniform(-wild, wild), prof=prof)
        if tip: tip(o, e, a)
def foliage():
    o = Leaves(); G1 = [(.20, .36, .08), (.27, .45, .10), (.34, .52, .14), (.42, .55, .16)]; spray(o, -.5, .5, .5, 13, .30, .46, G1, .5, lambda t: math.sin(math.pi * min(1, t + .03) ** .72) ** .62)
    G2 = [(.13, .32, .07), (.18, .40, .08), (.26, .48, .11), (.10, .27, .08)]; spray(o, .5, .5, .5, 9, .46, .40, G2, .6)
    # fern
    for f in range(9):
        a = math.radians(-80 + 20 * f + R.uniform(-5, 5)); root = V(-.5, -.94, 0); P = [root + V(math.sin(a) * .9 * t, math.cos(a * (1 - .12 * t)) * .92 * t, .1 + .25 * t - .35 * t * t + f % 3 * .05) for t in (i / 26 for i in range(27))]; c = jit((.24, .46, .10)); o.stem(P, .004, (.3, .28, .1), (-.5, -.5))
        for i in range(3, 27):
            t = i / 26; d = (P[i] - P[i - 1]).normalized(); l = .19 * math.sin(math.pi * (t * .86 + .1)) + .012
            for sd in (-1, 1):
                w = d.cross(V(0, 0, 1)) * sd; dd = w + d * .55; e = P[i] + dd * l
                if -.985 < e.x < -.015 and -.985 < e.y < -.015: o.blade(P[i], dd, l, l * .27, jit(c, .06), curl=.2, n=4)
    # bougainvillea
    PK = [(.86, .10, .42), (.93, .20, .50), (.78, .06, .36)]
    def flower(o, e, a):
        for i in range(6):
            p = e + V(R.uniform(-.1, .1), R.uniform(-.12, .06), .2 + R.random() * .1)
            if abs(p.x - .5) < .41 and abs(p.y + .5) < .41:
                for k in range(3): t = k * 2.09 + R.random(); o.blade(p, V(math.cos(t), math.sin(t), .5), .082, .07, jit(R.choice(PK)), n=4, curl=-.1)
                o.blade(p + V(0, 0, .05), V(0, 1, 1), .016, .016, (.98, .95, .8), n=2)
    spray(o, .5, -.5, .5, 9, .22, .52, [(.20, .38, .09), (.28, .47, .12), (.16, .32, .08)], .5, tip=flower); return o
def leaf():
    o = Leaves(); C = [(.30, .46, .11), (.36, .52, .14), (.25, .40, .10)]
    # palm frond, root at the bottom of the left half
    P = [V(-.5 + .03 * math.sin(t * 2.2), -.985 + 1.93 * t, .12) for t in (i / 64 for i in range(65))]; o.stem(P[:30], .013, (.52, .50, .22)); o.stem(P[29:52], .009, (.46, .48, .2)); o.stem(P[51:], .005, (.42, .47, .18))
    for i in range(5, 65):
        t = i / 64; l = .47 * (math.sin(math.pi * min(1, .16 + t * .80)) ** .62) * (1 - .35 * t ** 4) * R.uniform(.92, 1.0)
        for sd in (-1, 1):
            an = 1.16 - .72 * t + R.uniform(-.05, .05); d = V(sd * math.sin(an), math.cos(an), R.uniform(-.12, .18)); e = P[i] + d * l; k = 1
            if abs(e.x + .5) > .492: k = (.492) / abs(e.x + .5)
            if e.y > .985: k = min(k, max(.05, (.985 - P[i].y) / (e.y - P[i].y)))
            o.blade(P[i], d, l * k, .036, jit(R.choice(C), .1), prof=lambda q: (1 - q ** 3) * min(1, .45 + q * 4), curl=.12, fold=.6, n=7, vein=.72)
    # reeds
    for i in range(46):
        x = .5 + R.gauss(0, .10); a = (x - .5) * 2.1 + R.uniform(-.3, .3); L = R.uniform(.55, .96); x = max(.08, min(.92, x)); e = x + math.sin(a) * L
        if e < .02: a = math.asin((.02 - x) / L)
        if e > .98: a = math.asin((.98 - x) / L)
        o.blade(V(x, .012, R.uniform(-.2, .3)), V(math.sin(a), math.cos(a), 0), L, .026, jit(R.choice([(.42, .50, .17), (.34, .46, .14), (.58, .56, .26)])), prof=lambda q: (1 - q ** 2.2) * min(1, .6 + 3 * q), curl=.05, fold=.5, n=9)
        if i % 9 == 0: p = V(x, .012, .3) + V(math.sin(a), math.cos(a), 0) * L * .8; o.blade(p, V(math.sin(a), math.cos(a), 0), .16, .034, (.36, .22, .11), prof=lambda q: 1 if .05 < q < .95 else .4, fold=.8, n=5)
    # kelp
    for i in range(7):
        x = .5 + (i - 3) * .115; pts = [V(x + .035 * math.sin(t * 7 + i), -.985 + .95 * t, .02 * i) for t in (j / 20 for j in range(21))]; o.stem(pts, .007, (.30, .26, .08))
        for j in range(1, 20):
            sd = 1 if j % 2 else -1; d = V(sd * .75, .8, .1); l = min(.13, (.495 - abs(pts[j].x - .5)) * 1.2)
            if pts[j].y + l * .8 < -.012: o.blade(pts[j], d, l, .036, jit(R.choice([(.42, .38, .10), (.34, .34, .10), (.50, .43, .14)])), curl=.2, n=6)
    return o
def shoot(o, name):
    clean(); sc = bpy.context.scene; me = bpy.data.meshes.new('l'); me.from_pydata(o.v, [], o.f); at_ = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); at_.data.foreach_set('color', np.array([(*c, 1) for c in o.c], np.float32).ravel()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); ob = bpy.data.objects.new('l', me); sc.collection.objects.link(ob)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2; co = bpy.data.objects.new('c', cam); co.location = (0, 0, 5); sc.collection.objects.link(co); sc.camera = co; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 1; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 1024; sc.render.resolution_percentage = 100; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '32'; sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0; out = {}
    for ps in ('col', 'nrm', 'ao'):
        m = bpy.data.materials.new(ps); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); em = T.nodes.new('ShaderNodeEmission'); ou = T.nodes.new('ShaderNodeOutputMaterial'); T.links.new(em.outputs[0], ou.inputs[0])
        if ps == 'col': a = T.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'; T.links.new(a.outputs['Color'], em.inputs[0])
        elif ps == 'nrm': g = T.nodes.new('ShaderNodeNewGeometry'); v = T.nodes.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'; v.inputs[1].default_value = (.5, .5, .5); v.inputs[2].default_value = (.5, .5, .5); T.links.new(g.outputs['Normal'], v.inputs[0]); T.links.new(v.outputs[0], em.inputs[0])
        else: a = T.nodes.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = .16; a.samples = 6; T.links.new(a.outputs['AO'], em.inputs[0])
        me.materials.clear(); me.materials.append(m); f = f'{ROOT}/.tools/tex/_{name}_{ps}.exr'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'; px = np.empty(1024 * 1024 * 4, np.float32); im.pixels.foreach_get(px); out[ps] = px.reshape(1024, 1024, 4)[::-1]; os.remove(f)
    al = np.clip(out['col'][..., 3], 0, 1); un = lambda q: q[..., :3] / np.maximum(q[..., 3:4], 1e-3); c = un(out['col']); n = un(out['nrm']) * 2 - 1; n[n[..., 2] < 0] *= -1; ao = un(out['ao'])[..., 0]
    # bleed colour outwards so that mip levels do not darken the edges
    w = (al > .4).astype(np.float32); cc = c * w[..., None]; nn = n * w[..., None]; aa = ao * w
    for r in (1, 2, 4, 8, 16, 32, 64):
        k = lambda q: sum(np.roll(np.roll(q, i * r, 0), j * r, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)); W = k(w); h = (w == 0) & (W > 0); cc[h] = k(cc)[h] / W[h][:, None]; nn[h] = k(nn)[h] / W[h][:, None]; aa[h] = k(aa)[h] / W[h]; w = np.maximum(w, h)
    nn /= np.maximum(np.linalg.norm(nn, axis=2, keepdims=True), 1e-3); srgb = np.where(cc <= .0031308, cc * 12.92, 1.055 * np.maximum(cc, 1e-6) ** (1 / 2.4) - .055) if False else cc
    N = np.dstack([nn[..., 0], nn[..., 1]]) * .5 + .5; np.savez(f'{ROOT}/.tools/tex/{name}.npz', a=np.dstack([np.clip(srgb * 1.34, 0, 1), al]).astype(np.float32), n=N.astype(np.float32), r=(.42 + .2 * (1 - aa)).astype(np.float32), ao=np.clip(.25 + .75 * aa, 0, 1).astype(np.float32)); print(name, 'coverage', al.mean())
a = sys.argv[sys.argv.index('--') + 1:] or ['leaf', 'foliage']
for q in a: shoot(globals()[q](), q)
