"""Frostbreak: floes, bergs, the glacier's teeth, calving blocks, the ice gate, a polar station and its neighbours."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from parts import *; from scanned import z as scan_, sc
P = Pack('frost'); R = rand(33)
def iceform(parts, lod, k=None, snow=.60, tint='#ffffff', scale=6.5):
    """Glacier ice takes its fractures from scanned rock: (scan, matrix, tint?) placed together, with snow lying on whatever faces up."""
    k = k or Kit()
    for q in parts:
        Z = scan_(q[0]); L = lod if f'v{lod}' in Z else 2; P_ = Z[f'v{L}'].tolist(); F = Z[f'f{L}'].tolist(); M = k.m @ q[1]; W = [M @ V(*p) for p in P_]; flip = M.to_3x3().determinant() < 0; ice, top = [], []
        for f in F: a, b, c = (W[i] for i in f); n = (b - a).cross(c - a) * (-1 if flip else 1); (top if n.length > 1e-9 and n.normalized().y > snow else ice).append(tuple(f[::-1]) if flip else tuple(f))
        k.push(q[1])
        for name, col, S, fs in (('ice', q[2] if len(q) > 2 else tint, scale, ice), ('snow', '#ffffff', 5 if scale > 4 else 2.4, top)):
            if not fs: continue
            u = sorted({i for f in fs for i in f}); m = {j: i for i, j in enumerate(u)}; k.mat(name, col, S); k.add([tuple(P_[j]) for j in u], [tuple(m[i] for i in f) for f in fs])
        k.pop()
    return k
D = dict(face=(5.33, 11, 2.76), block=(1.4, 2.11, 1.39), boulder=(1.26, 1.53, 1.6), crag=(4.5, 5.39, 2.39), slab=(2.19, 1.45, 2.04))
def rk(n, w, h, d, x=0, y=0, z=0, yaw=0.0, lean=0.0, roll=0.0, mir=1): a = D[n]; return (n, Matrix.Translation((x, y, z)) @ rotY(yaw) @ rotX(lean) @ rotZ(roll) @ Matrix.Diagonal((mir * w / a[0], h / a[1], d / a[2], 1)))
def scans(name, parts, dist, **kw): P.add(name, [(K, K.styles, 1) for K in (iceform(parts, l, **kw) for l in range(3))], dist, rays=12, smooth=48)
def floe(i):
    Q = rand(60 + i); k = Kit(); n = 15; rr = [4 * Q.uniform(.84, 1.04) for _ in range(n)]; ring = lambda s, y, j=0: [(rr[q] * s * math.cos(6.283 * q / n), y + j * Q.uniform(-1, 1), -rr[q] * s * math.sin(6.283 * q / n)) for q in range(n)]; k.mat('ice', '#a9dcec', 2.6, rough=.8); k.loft([ring(.72, -1.3, .1), ring(.95, -.62, .08), ring(1.0, -.1), ring(1.0, .3, .03)], (True, False)); k.mat('snow', '#ffffff', 2.4); k.loft([ring(1.0, .3), ring(.96, .46, .02), ring(.8, .52, .03), ring(.4, .55, .04)], (False, True))
    for q in range(5): a, d = Q.random() * 6.28, Q.uniform(1.4, 3.2); s = Q.uniform(.25, .6); k.push(Matrix.Translation((d * math.cos(a), .42, d * math.sin(a)))); iceform([rk(('boulder', 'block')[q % 2], s, s * 1.25, s * 1.1, yaw=a)], 2, k, scale=2.4); k.pop()
    k.mat('ice', '#6cc7dc', 1.5, rough=.3); a = Q.random() * 6.28; k.push(Matrix.Translation((1.1 * math.cos(a), .575, 1.1 * math.sin(a)))); k.lathe([(1.2, 0), (.02, .02)], 11); k.pop(); return k
for i in range(3): P.simple(f'floe-{i}', floe(i), (1, .4, .15), dist=[9, 26, 200])
scans('calf-0', [rk('boulder', 2.7, 3.6, 2.5, 0, -1.5, 0, .4)], [9, 30, 200], scale=3); scans('calf-1', [rk('block', 2.6, 4.2, 2.4, 0, -1.8, 0, 1.2, .16)], [9, 30, 200], scale=3)
BERGS = ([rk('boulder', 6.6, 9.6, 5.6, 0, -2.2, 0, .3, .06), rk('block', 4.0, 6.4, 3.8, 3.4, -2, 1.6, 1.1, -.12), rk('crag', 5.6, 4.6, 3.4, -2.4, -1.6, 2.6, .2)],
         [rk('block', 8.4, 15.5, 6.6, -1.2, -3, 0, .25, .05), rk('boulder', 6.4, 10.4, 6.2, 6.0, -2.6, 1.6, 2.1, -.10), rk('crag', 9.2, 7.0, 4.6, -5.4, -2.2, 3.4, .35, .06), rk('face', 6.4, 13.0, 3.4, 1.2, -2, 4.6, .1, -.16)],
         [rk('slab', 14.5, 7.6, 11.5, 0, -2.2, 0, .5), rk('boulder', 6.6, 10.5, 6.6, -5.2, -2, -2.4, 1.6, .08), rk('block', 5.2, 8.6, 4.6, 7.4, -2, 3.2, .8, -.08)],
         [rk('block', 5.4, 24.0, 5.0, -1.0, -3, 0, .9, .05, .05), rk('block', 4.6, 17.0, 4.2, 3.8, -3, 1.4, 2.2, -.07), rk('boulder', 6.4, 9.0, 5.8, -3.4, -2, 1.8, .3), rk('face', 5.0, 19.0, 2.8, .6, -2, 3.4, .16, -.12)])
for i, q in enumerate(BERGS): scans(f'berg-{i}', q, [4, 14, 200])
def serac(i):
    """A stretch of the glacier's front: scanned cliff sheets side by side, split by crevasses, with slabs leaning out of them."""
    Q = rand(110 + i); q = [rk('face', Q.uniform(5.0, 6.4), Q.uniform(25, 33), Q.uniform(4.6, 6.4), (sx - .5) * 8.6 + Q.uniform(-.7, .7), -11, Q.uniform(-2.2, .4), Q.uniform(-.24, .24), Q.uniform(-.14, .0), Q.uniform(-.05, .05), -1 if Q.random() < .5 else 1) for sx in (0, 1)]
    for t in range(2): q.append(rk('face', Q.uniform(2.6, 3.8), Q.uniform(19, 27), Q.uniform(3.4, 4.6), (t - .5) * 9 + Q.uniform(-2.2, 2.2), -11, Q.uniform(2.2, 4.0), Q.uniform(-.5, .5), Q.uniform(-.16, -.02), Q.uniform(-.12, .12), -1 if Q.random() < .5 else 1))
    q.append(rk('block', Q.uniform(3.4, 4.6), Q.uniform(17, 24), 3.6, Q.uniform(-5, 5), -11, Q.uniform(1, 3), Q.uniform(0, 6), Q.uniform(-.08, .08), Q.uniform(-.1, .1))); return q
for i in range(3): scans(f'serac-{i}', serac(i), [3.2, 12, 200])
def icearch(W, H, T, pier, lod):
    """A berg the sea has bored through: a melted span, thick at the feet, standing among broken ice."""
    k = Kit(); n, m = ((60, 26), (30, 14), (16, 9))[lod]; rows = []
    for i in range(n + 1):
        a = math.pi * i / n; r = pier - (pier - T) * max(0, math.sin(a)) ** .6; cx, cy = -W * math.cos(a), H * math.sin(a) - 4 + 1.6 * math.sin(a) * mn.noise(V(a * 2.2, 3, 1)); row = []
        for j in range(m): b = 6.283 * j / m; q = V(math.cos(a) * 3.2 + math.cos(b) * .9, math.sin(a) * 3.2, math.sin(b) * 1.1); d = 1 + .46 * mn.noise(q * 1.1) + .26 * mn.noise(q * 2.7) + .15 * mn.cell(q * 2.1) + .10 * mn.noise(q * 6.1); u = r * d * (1.25 if math.cos(b) * math.sin(a) > .3 else 1); row.append((cx - math.cos(a) * u * math.cos(b), cy + math.sin(a) * u * math.cos(b), r * 1.25 * d * math.sin(b)))
        rows.append(row)
    k.mat('ice', '#ffffff', 6.5); k.loft(rows); return iceform([rk('crag', 8, 5.4, 6.4, -18, -4.6, 2.5, .3), rk('boulder', 6.8, 8.0, 5.6, 19.4, -4.6, -1.6, 3.5), rk('block', 4.2, 10, 4.2, -21, -5, -2, .8, .1), rk('crag', 7, 4.6, 5, 17, -4.4, 4.4, .2)], lod, k)
P.add('ice-arch', [(K, K.styles, 1) for K in (icearch(17, 20, 3.0, 6.6, l) for l in range(3))], [5, 16, 200], rays=12, smooth=40)
def icegate():
    """The frozen wall across the bay mouth. 64 m along x, 15 m clear of the sea; y 0 is 9 m under it."""
    q = [rk('face', 6.0, R.uniform(18.5, 23.5) - 3 * (i % 2), 3.4, -28 + 8 * i, -.2, sz * 1.5, (0 if sz > 0 else math.pi) + R.uniform(-.12, .12), -.05, 0, -1 if (i + (sz > 0)) % 2 else 1) for i in range(8) for sz in (-1, 1)]
    q += [rk('block', R.uniform(2.3, 3.4), R.uniform(12, 22), 2.6, -30 + 60 * R.random(), -.2, R.choice((-1, 1)) * R.uniform(2.2, 4), R.uniform(0, 6), R.uniform(-.09, .09), R.uniform(-.08, .08)) for _ in range(9)]; return q
def gatekit(l): k = iceform(icegate_, max(1, l)); k.mat('ice', '#4fc3ea', 5, em=.55, flags=NIGHT); k.box((0, 7, 0), (62, 14, 2.6), .6); return k
icegate_ = icegate()
P.add('gate-frost', [(K, K.styles, 1) for K in (gatekit(l) for l in (1, 2))], [5, 200], rays=12, smooth=48)
def station():
    k = Kit(); T = '#e8512f'; 
    for i, x in enumerate((-8.4, 0, 8.4)):
        c = [(3.95, .5), (3.3, 1.9), (2.0, 2.5), (-2.0, 2.5), (-3.3, 1.9), (-3.95, .5), (-3.3, -1.0), (-2, -1.5), (2, -1.5), (3.3, -1.0)]; k.mat('paint', T if i != 1 else '#f3efe6', 3, rough=.9); k.loft([[(X, 5 + c_[1] * s, c_[0] * s) for c_ in c] for X, s in ((x - 3.8, .9), (x - 3.5, 1), (x + 3.5, 1), (x + 3.8, .9))]); k.mat('metal', '#8b969d'); [k.cyl((x + a, -2, z), (x + a, 3.7, z * .7), .2, n=7) for a in (-2.4, 2.4) for z in (-2.4, 2.4)]; k.mat('glass', '#ffd894', em=1.8, flags=NIGHT, rough=.5); [k.push(Matrix.Translation((x, 5.9, sz * 3.66)) @ rotX(sz * -.43)) or k.box((0, 0, 0), (4.4, 1.0, .1), .04) and None or k.pop() for sz in (-1, 1)]; k.mat('paint', CREAM if i != 1 else T, 3); k.box((x, 7.55, 0), (6.6, .1, 1.1))
        if i < 2: k.mat('paint', '#2b3a42'); k.cyl((x + 3.7, 5.4, 0), (x + 4.7, 5.4, 0), 1.7, n=12)
    k.mat('metal', '#9aa5ab'); [k.box((13.2 + i * .45, 3.6 - i * .4, 0), (.45, .08, 1.6)) for i in range(12)]; k.box((12.6, 3.7, 0), (1.2, .1, 2.4)); k.cyl((-10, 7.6, 0), (-10, 17, 0), .16, .05, 6); [k.cyl((-10, 15.4 - i * 1.4, -1 + i * .1), (-10, 15.4 - i * 1.4, 1 - i * .1), .04, n=4) for i in range(3)]; k.mat('white', '#ff3b30', em=8, flags=NIGHT); k.sphere((-10, 17, 0), .24, 6, 4); cloth(k, (-10, 14.4, 0), (1, 0, 0), (0, -1, 0), 2.6, 1.5, TEAL); k.mat('paint', '#f3efe6'); k.sphere((8.4, 9.4, 0), 1.9, 14, 9); return k
P.simple('station', station(), (1, .4), dist=[8, 200])
def seal():
    k = Kit(); k.mat('white', '#6d7278', rough=.8); Z = [(-1.05, .30, .16), (-.86, .34, .2), (-.6, .3, .26), (-.1, .32, .36), (.4, .26, .3), (.8, .17, .16), (1.05, .13, .08)]; k.loft([[(r * math.cos(t), max(.02, y + r * .82 * math.sin(t)), z) for t in (6.283 * j / 10 for j in range(10))] for z, y, r in Z]); k.sphere((0, .44, -1.14), .17, 9, 7, (1, .92, 1.15)); k.mat('white', '#b9b4aa'); k.sphere((0, .38, -1.31), .085, 7, 5, (1.2, .8, 1)); k.mat('paint', '#15181a', rough=.4); [k.sphere((sx * .09, .5, -1.27), .026, 5, 4) for sx in (-1, 1)]; k.sphere((0, .42, -1.395), .022, 5, 4); k.mat('white', '#5a5f65'); [k.add([(sx * .3, .16, -.42), (sx * .62, .02, -.1), (sx * .5, .02, .1), (sx * .28, .1, -.16)], [(0, 1, 2, 3), (3, 2, 1, 0)]) for sx in (-1, 1)]; [k.add([(0, .12, 1.0), (sx * .28, .08, 1.36), (sx * .06, .06, 1.38)], [(0, 1, 2), (2, 1, 0)]) for sx in (-1, 1)]; return k
P.simple('seal', seal(), (1, .4), dist=[16, 90])
def penguin():
    k = Kit(); k.mat('white', '#20262c', rough=.7); k.lathe([(.05, 0), (.17, .06), (.2, .26), (.17, .5), (.1, .64), (.02, .7)], 10); k.mat('white', '#f4f1ea', rough=.8); k.push(Matrix.Translation((0, .3, -.055))); k.lathe_((0, 0, 0), .165, 9, 7, (.88, 1.55, 1)); k.pop(); k.mat('white', '#20262c'); k.sphere((0, .72, -.01), .105, 9, 7, (1, .95, 1.1)); k.mat('white', '#ffb02e'); k.cyl((0, .71, -.1), (0, .69, -.2), .026, .004, 5); [k.sphere((sx * .085, .66, -.03), .035, 5, 4) for sx in (-1, 1)]; [k.box((sx * .08, .015, -.06), (.08, .03, .14), .01) for sx in (-1, 1)]; k.mat('white', '#20262c'); [k.add([(sx * .17, .52, 0), (sx * .29, .24, .03), (sx * .2, .2, .05)], [(0, 1, 2), (2, 1, 0)]) for sx in (-1, 1)]; return k
P.simple('penguin', penguin(), (1, .4), dist=[18, 90])
def marker():
    k = Kit(); k.mat('paint', ORANGE); k.cyl((0, -.6, 0), (0, 3, 0), .05, n=6); k.mat('paint', CREAM); [k.cyl((0, .5 + i, 0), (0, .9 + i, 0), .056, n=6) for i in range(2)]; cloth(k, (0, 2.95, 0), (1, 0, 0), (0, -1, 0), 1.0, .55, ORANGE, 5); return k
P.simple('ice-marker', marker(), (1, .5), dist=[18, 80]); P.save()
