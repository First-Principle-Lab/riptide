"""Plants, rocks and reef life. Leaves are cards cut from the two rendered atlases; trunks, roots, rocks and corals are modelled."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from kit import *
P = Pack('flora'); R = rand(3)
CELL = dict(mangrove=('foliage', 0, 0, .5, .5), broad=('foliage', .5, 0, 1, .5), fern=('foliage', 0, .5, .5, 1), boug=('foliage', .5, .5, 1, 1), frond=('leaf', 0, 0, .5, 1), reed=('leaf', .5, 0, 1, .5), kelp=('leaf', .5, .5, 1, 1))
def leafmat(k, c, tint='#ffffff'): k.mat(CELL[c][0], tint, rough=1, flags=FOLIAGE); return CELL[c][1:]
def card(k, c, base, up, right, w, h, seg=2, droop=0, tint='#ffffff', bend=(0, .5), fl=.6, ph=0, cup=.0, vr=(0, 1)):
    """A leaf card growing from base along `up`, w wide and h long, drooping by gravity and cupped across."""
    u0, v0, u1, v1 = leafmat(k, c, tint); up = V(up).normalized(); rt = V(right); rt = (rt - up * rt.dot(up)).normalized(); nm = rt.cross(up); rows = []; uvs = []; ax = []; b = V(base)
    for i in range(seg + 1):
        t = i / seg; p = b + up * (h * t) + V(0, -1, 0) * (droop * h * t * t); row = []; uv = []
        for j in (0, 1, 2) if cup else (0, 2): s = j - 1; row.append(tuple(p + rt * (s * w / 2) - nm * (cup * w * abs(s)))); uv.append((u0 + (u1 - u0) * (.5 + s * .5), v1 + (v0 - v1) * (vr[0] + (vr[1] - vr[0]) * t)))
        rows.append(row); uvs.append(uv); ax.append([(bend[0] + (bend[1] - bend[0]) * t, fl * t, ph)] * len(row))
    k.grid(rows, uvs, ax)
def curve(p0, p1, bow, n): p0, p1, bow = V(p0), V(p1), V(bow); return [p0.lerp(p1, t) + bow * (4 * t * (1 - t)) for t in (i / n for i in range(n + 1))]
def palm(h, lean, nf, seg, sides, seed, trunk=8):
    r = rand(seed); k = Kit(); k.mat('palm', '#d8cbb4', 1); top = V(lean, h, lean * .25); pts = curve((0, -.6, 0), top, (-lean * .32, 0, 0), trunk); ax = [((i / trunk) ** 1.4 * .85, 0, 0) for i in range(trunk + 1)]; k.tube(pts, [.27 * (1 - .52 * (i / trunk) ** .6) + (.16 if i == 0 else 0) for i in range(trunk + 1)], sides, uv=(1, 1.1), aux=ax)
    for i in range(nf):
        a = i * 2.39996 + r.uniform(-.2, .2); e = 1.15 - 1.75 * (i / nf) ** .85 + r.uniform(-.1, .1); L = h * .16 + r.uniform(2.5, 3.1); d = V(math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); side = V(-math.sin(a), 0, math.cos(a)); card(k, 'frond', top + d * .08, d, side, 1.7, L, seg, .34 + .22 * (i / nf), '#ffffff' if i < nf * .8 else '#cdb67a', (.85, 1.0), 1, r.random(), .16)
    if seg > 3:
        k.mat('paint', '#6b5a2c', rough=1.2); k.aux_(.85)
        for i in range(5): a = i * 1.26; k.sphere(top + V(math.cos(a) * .24, -.22, math.sin(a) * .24), .13, 7, 5)
        k.aux_()
    return k
def lods(name, f, args, dist, **kw): ks = [f(*a) for a in args]; P.add(name, [(k, k.styles, 1) for k in ks], dist, rays=10, **kw)
for i, (h, l) in enumerate(((7.2, 1.9), (9.4, 1.0), (5.4, 2.6))): lods(f'palm-{i}', palm, [(h, l, 19, 5, 9, i), (h, l, 14, 3, 6, i, 5), (h, l, 9, 1, 4, i, 3)], [6, 16, 60])
# --- plants rebuilt from photoscans by scan.py: sprays of leaves stand where they stood on the real tree
from scanned import *
def clump(k, c, r, n, size, seed, bend, tint=('#ffffff',), cy=0, sq=.75, seg=1):
    """A ball of leaves: cards stand on a sphere, facing outwards and a little up."""
    q = rand(seed); k.nc = k.m @ V(0, cy - r * .35, 0)
    for i in range(n):
        y = 1 - 1.7 * (i + .5) / n; a = i * 2.39996 + q.random(); s = math.sqrt(max(0, 1 - y * y)); d = V(s * math.cos(a), y * sq, s * math.sin(a)); p = V(0, cy, 0) + d * (r * .42); t = q.uniform(-.9, .9); side = V(-math.sin(a), 0, math.cos(a)) * math.cos(t) + V(0, 1, 0) * math.sin(t); z = size * q.uniform(.85, 1.2); card(k, c, p, d * .8 + V(q.uniform(-.35, .35), .5, q.uniform(-.35, .35)), side, z, z, seg, .16, q.choice(tint), (bend, bend + .1), .8, q.random(), .1 if seg > 1 else 0)
    k.nc = None
def mangrove(h, spread, detail, seed):
    r = rand(seed); k = Kit(); k.mat('bark', '#b9a78f', 1); n = (11, 7, 4)[detail]; sd = (6, 4, 3)[detail]; tr = (0, h * .36, 0)
    for i in range(n):
        a = i / n * 6.283 + r.uniform(-.25, .25); R1 = r.uniform(1.0, 2.0) * spread / 3; y0 = h * r.uniform(.16, .36); foot = V(math.cos(a) * R1, -1.7, math.sin(a) * R1); k.tube(curve(foot, (math.cos(a) * .12, y0, math.sin(a) * .12), (math.cos(a) * R1 * .30, .5, math.sin(a) * R1 * .30), (6, 4, 2)[detail]), [.055 + .035 * (j / (6, 4, 2)[detail]) for j in range((6, 4, 2)[detail] + 1)], sd, (False, False), uv=(.5, 1))
    k.tube([(0, h * .12, 0), tr, (r.uniform(-.2, .2), h * .62, r.uniform(-.2, .2))], [.15, .2, .13], sd + 1, uv=(1, 1)); T = [V(0, h * .66, 0)]
    for i in range((6, 5, 4)[detail]): a = i * 2.4 + r.random() * .4; e = V(math.cos(a) * spread * r.uniform(.45, .72), h * r.uniform(.6, .92), math.sin(a) * spread * r.uniform(.45, .72)); T.append(e); detail < 2 and k.tube(curve((0, h * .5, 0), e, (0, -.25, 0), 3), [.1, .07, .05, .03], sd, (False, False), uv=(.6, 1))
    crown(k, ('small', 'island2', 'small')[seed % 3], ('smalltree', 'islandtree', 'smalltree')[seed % 3], detail, (spread * 1.12, h * .62, spread * 1.12), (0, h * .42, 0), seed, ('#ffffff', '#e8efcf', '#dfe8c8'))
    return k
for i, (h, s) in enumerate(((5.6, 3.1), (7.8, 3.9), (4.2, 2.6))): L = [mangrove(h, s, d, i + 2) for d in range(3)]; P.add(f'mangrove-{i}', [(k, k.styles, 1) for k in L], [6, 20, 70], rays=0, shade=crownshade(L[0]))
for n, a in TREES.items(): L = [scantree(d, *a) for d in range(3)]; P.add(n, [(k, k.styles, 1) for k in L], [6, 20, 70], rays=0, shade=crownshade(L[0]))
for n, a in BUSHES.items(): L = [boards(d, *a) for d in range(3)]; P.add(n, [(k, k.styles, 1) for k in L], [8, 22, 70], rays=0, shade=crownshade(L[0], .55))
def tuft(cell, w, h, n, detail, spread=.3, seg=1, tint='#ffffff'):
    r = rand(9); k = Kit(); n = max(2, n >> detail)
    for i in range(n): a = i * math.pi / n + r.uniform(-.2, .2); card(k, cell, (r.uniform(-spread, spread), -.05, r.uniform(-spread, spread)), (r.uniform(-.12, .12), 1, r.uniform(-.12, .12)), (math.cos(a), 0, math.sin(a)), w, h, max(1, seg >> detail), 0, tint, (0, .75), .5, r.random())
    return k
lods('reeds', tuft, [('reed', 1.7, 2.1, 5, 0, .35, 3), ('reed', 1.8, 2.1, 5, 1, .35, 3), ('reed', 2, 2.1, 5, 2, .3, 1)], [8, 20, 60]); lods('kelp', tuft, [('kelp', 1.5, 3.4, 4, 0, .4, 4), ('kelp', 1.6, 3.4, 4, 1, .4, 2)], [9, 40])
def lily(detail):
    r = rand(6); k = Kit(); n = (14, 9)[detail]
    for i in range(12):
        a = i * 2.4; q = .28 * math.sqrt(i) * 1.55; c = V(math.cos(a) * q, .03, math.sin(a) * q); s = r.uniform(.3, .52); st = r.random() * 6; k.mat('moss', r.choice(['#d8ff9a', '#c0ee8a', '#eaffb0']), .8, rough=.45); rim = [tuple(c + V(math.cos(st + .16 + (6.283 - .32) * j / n) * s, .035, math.sin(st + .16 + (6.283 - .32) * j / n) * s)) for j in range(n + 1)]; k.add([tuple(c), *rim], [(0, j + 2, j + 1) for j in range(n)])
        if detail == 0 and i % 4 == 1:
            for ring, (m, rr, y) in enumerate(((8, .15, .10), (6, .09, .15))): k.mat('white', ['#ffd9ec', '#ff9fcb'][ring], rough=.7); [k.add([tuple(c + V(math.cos(b) * .02, .04, math.sin(b) * .02)), tuple(c + V(math.cos(b - .3) * rr * .7, y * .7, math.sin(b - .3) * rr * .7)), tuple(c + V(math.cos(b) * rr * 1.2, y * 1.5, math.sin(b) * rr * 1.2)), tuple(c + V(math.cos(b + .3) * rr * .7, y * .7, math.sin(b + .3) * rr * .7))], [(0, 1, 2, 3), (3, 2, 1, 0)]) for b in (6.283 * j / m for j in range(m))]
    return k
lods('lily', lily, [(0,), (1,)], [12, 60])
# --- rocks: a subdivided cube pushed about by noise, faceted, moss and wet lines come from the shader
from mathutils import noise as mn
def rock(seed, sx, sy, sz, mat, tint, sub, rough=.55):
    k = Kit(); k.mat(mat, tint, 3); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); 
    for v in bm.verts:
        p = v.co.copy(); q = p * 1.3 + V(seed * 7.1, 0, 0); d = 1 + rough * (mn.noise(q) * .9 + .45 * mn.noise(q * 2.3) + .2 * mn.noise(q * 5.1)); c = mn.cell(q * 1.6) * .22 * rough; p *= d + c; v.co = (p.x * sx, max(-.55, p.y) * sy, p.z * sz)
    bm.verts.ensure_lookup_table(); k.add([tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]); bm.free(); return k
for i, (src, M, tint) in enumerate((('block', sc(.78, .72, .80), '#ffffff'), ('boulder', sc(1.18, 1.15, .95, 1.4), '#fff4e6'), ('block', sc(.62, 1.25, .66, .8), '#f2f0ee'), ('boulder', sc(1.65, 1.1, 1.1, 1.571), '#efe9e2'))): L = [rockkit([(src, M)], d, tint) for d in range(3)]; P.add(f'rock-{i}', [(k, k.styles, 1) for k in L], [7, 22, 90], rays=8, smooth=70)
for i, (s, *d) in enumerate(((5, 1.5, 1.2, 1.3), (6, 1.1, 2.6, 1.0), (7, 2.8, 1.3, 2.0))): P.add(f'basalt-{i}', [(K, K.styles, r) for K, r in ((rock(s, *d, 'basalt', '#ffffff', 4), .8), (rock(s, *d, 'basalt', '#ffffff', 3), 1), (rock(s, *d, 'basalt', '#ffffff', 2), 1))], [6, 18, 90], rays=12, smooth=34)
# --- reef
def brain(d): return rock(11, .7, .55, .7, 'coral', '#ffd28a', 3 - d, .25)
def table(d):
    k = Kit(); k.mat('coral', '#ff9d7a', .8); k.lathe([(.12, -.3), (.1, .25), (.5, .48), (.95, .55), (.98, .6), (.4, .56), (.01, .5)], (14, 8)[d]); k.push(at(.5, .15, .3)); k.mat('coral', '#f7c66a', .8); k.lathe([(.08, -.4), (.07, .1), (.4, .26), (.62, .3), (.63, .34), (.01, .28)], (12, 7)[d]); k.pop(); return k
def staghorn(d):
    r = rand(4); k = Kit(); k.mat('coral', '#b99cff', .6)
    def br(p, dr, L, w, g):
        e = p + dr * L; k.tube([p, e], [w, w * .72], (5, 3)[d], (False, True)); 
        if g:
            for i in range(3): a = i * 2.1 + r.random(); br(e, (dr + V(math.cos(a), .35, math.sin(a)) * .62).normalized(), L * .74, w * .72, g - 1)
    for i in range(5): a = i * 1.26; br(V(math.cos(a) * .1, -.2, math.sin(a) * .1), V(math.cos(a) * .6, 1, math.sin(a) * .6).normalized(), .36, .06, (2, 1)[d])
    return k
def fan(d):
    r = rand(8); k = Kit(); k.mat('coral', '#ff5d8a', .5)
    def br(p, a, L, w, g):
        e = p + V(math.sin(a), math.cos(a), 0) * L; k.tube([p, e], [w, w * .7], 3, (False, False), aux=[(p.y * .5, 0, 0), (e.y * .5, 0, 0)])
        if g: [br(e, a + s * r.uniform(.25, .5), L * .82, w * .7, g - 1) for s in (-1, 1)]
    br(V(0, -.2, 0), 0, .36, .035, (5, 3)[d]); return k
def sponge(d):
    k = Kit(); k.mat('coral', '#ffd23f', .7)
    for i in range(5): a = i * 1.3; h = .5 + .25 * (i % 3); k.push(Matrix.Translation((math.cos(a) * .28, -.2, math.sin(a) * .28)) @ rotX(math.sin(a) * .2) @ rotZ(-math.cos(a) * .2)); k.lathe([(.13, 0), (.17, h * .6), (.19, h), (.14, h + .02), (.11, h * .5)], (9, 6)[d]); k.pop()
    return k
for n, f in (('coral-brain', brain), ('coral-table', table), ('coral-stag', staghorn), ('coral-fan', fan), ('coral-sponge', sponge)): lods(n, f, [(0,), (1,)], [9, 45])
def fish(tint, belly):
    k = Kit(); pr = [(-.5, .01, .01), (-.42, .09, .04), (-.25, .17, .07), (0, .18, .075), (.2, .12, .05), (.36, .05, .02)]; k.mat('paint', tint, rough=.5, flags=SWIM); k.loft([[(w * math.cos(t), h * math.sin(t), z) for t in (6.283 * j / 8 for j in range(8))][::-1] for z, h, w in pr])
    k.mat('paint', belly, rough=.5, flags=SWIM); k.add([(0, .03, .33), (0, .2, .6), (0, .02, .5), (0, -.18, .6)], [(0, 1, 2), (0, 2, 3), (2, 1, 0), (3, 2, 0)]); k.add([(0, .15, -.15), (0, .3, .08), (0, .12, .2)], [(0, 1, 2), (2, 1, 0)]); return k
for i, (a, b) in enumerate((('#ffb01f', '#fff3d0'), ('#2f7dff', '#ffe14a'), ('#ff5a4a', '#ffffff'))): lods(f'fish-{i}', fish, [(a, b)], [60])
def dead(d):
    r = rand(12); k = Kit(); k.mat('bark', '#4a413c', 1, rough=1.1)
    def br(p, dr, L, w, g):
        e = p + dr * L; m = (p + e) / 2 + V(r.uniform(-.1, .1), 0, r.uniform(-.1, .1)) * L; k.tube([p, m, e], [w, w * .82, w * .62], (6, 4)[d], (False, True), uv=(1, 1.2))
        if g:
            for i in range(2 + (g > 1)): a = i * 2.3 + r.random(); br(e, (dr + V(math.cos(a), .1, math.sin(a)) * .75).normalized(), L * .62, w * .55, g - 1)
    br(V(0, -.4, 0), V(.08, 1, .04).normalized(), 2.6, .22, (3, 2)[d]); return k
lods('dead', dead, [(0,), (1,)], [9, 55]); P.save()
