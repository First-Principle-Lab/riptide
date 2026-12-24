"""Plants and rocks assembled from what scan.py took off the photoscans."""
from kit import *
GEO = ROOT + '/.tools/scan'; _z = {}
def z(n):
    if n not in _z: q = np.load(f'{GEO}/{n}.npz'); _z[n] = {k: q[k] for k in q.files}
    return _z[n]
def cell(i, n=2): s = 1 / n; return (i % n) * s + .002, (i // n) * s + .002, (i % n + 1) * s - .002, (i // n + 1) * s - .002
def sheet_(k, P, uv, nrm, aux):
    """rows of points with their own soft normals"""
    b = len(k.v); k.grid(P, uv, aux)
    for i, n in enumerate(n for r in nrm for n in r): k.fn[b + i] = tuple((k.m.to_3x3() @ V(*n)).normalized())
def crown(k, src, layer, lod, size, at_, seed, tints=('#ffffff',), fat=1.0):
    """The sprays of a scanned crown, scaled to half-extents `size` round a point."""
    Z = z(src); r = rand(seed * 7 + lod); lo, hi, mid = Z['lo'], Z['hi'], Z['mid']; half = np.maximum((hi - lo) / 2, .1); S = np.array(size) / np.array([half[0], half[1] * 2, half[2]]); sr = float(np.cbrt(np.prod(S))); org = np.array([mid[0], lo[1], mid[2]]); H = size[1]; core = V(at_[0], at_[1] + H * .35, at_[2])
    for c, rad, g in zip(Z[f'c{lod}'], Z[f'r{lod}'], Z[f'g{lod}']):
        c = V(*((c - org) * S + np.array(at_))); R = float(rad) * sr * 1.34 * fat; g = V(*(g * S)).normalized(); s = g.orthogonal().normalized(); q = r.uniform(0, 6.283); s, t = (s * math.cos(q) + g.cross(s) * math.sin(q)).normalized(), None; t = g.cross(s).normalized(); out = ((c - core).normalized() * 1.0 + V(0, .35, 0)); ph = r.random(); bend = .12 + .42 * max(0, min(1, (c.y - at_[1]) / H)); tint = r.choice(tints); k.mat(layer, tint, rough=1, flags=FOLIAGE); N = lambda p: out + (p - c) * (.75 / R)
        u0, v0, u1, v1 = cell(r.randrange(2)); n = 2 if lod == 0 else 1; P, U, A, Q = [], [], [], []; ce = c + g * (R * .18)
        for i in range(n + 1):
            a = [], [], [], []
            for j in range(n + 1): x, y = 2 * i / n - 1, 2 * j / n - 1; p = ce + t * (x * R) + s * (y * R) + g * (R * (.22 - .30 * (x * x + y * y))); a[0].append(tuple(p)); a[1].append((u0 + (u1 - u0) * (y * .5 + .5), v1 + (v0 - v1) * (x * .5 + .5))); a[2].append(N(p)); a[3].append((bend, .7, ph))
            P.append(a[0]); U.append(a[1]); Q.append(a[2]); A.append(a[3])
        sheet_(k, P, U, Q, A)
        for w in ((s, t) if lod < 2 else (s, t)):
            u0, v0, u1, v1 = cell(2 + r.randrange(2)); P, U, A, Q = [], [], [], []; flip = r.random() < .5
            for i in range(2):
                y = 2 * i - 1; p0, p1 = c + g * (y * R) - w * R, c + g * (y * R) + w * R; P.append([tuple(p0), tuple(p1)]); vv = v1 if i == 0 else v0; U.append([(u1 if flip else u0, vv), (u0 if flip else u1, vv)]); Q.append([N(p0), N(p1)]); A.append([(bend, .6, ph)] * 2)
            sheet_(k, P, U, Q, A)
def scantree(lod, src, layer, s, tints=('#ffffff',), btint='#cdbfae', squat=1.0, seed=3):
    Z = z(src); k = Kit(); k.mat('bark', btint, 1.1); lo, hi, mid = Z['lo'], Z['hi'], Z['mid']; o = np.array([mid[0], 0, mid[2]]); v = (Z[f'v{lod}'] - o * 0) * np.array([s, s * squat, s]); base = v[v[:, 1] < v[:, 1].min() + .3 * s].mean(0); v = v - np.array([base[0], v[:, 1].min() + .25, base[2]]); k.add([tuple(p) for p in v.tolist()], [tuple(f) for f in Z[f'f{lod}'].tolist()]); half = (hi - lo) / 2; cy = (lo[1] - 0) * s * squat - (Z[f'v{lod}'][:, 1].min() * s * squat + .25); crown(k, src, layer, lod, (half[0] * s, half[1] * 2 * s * squat, half[2] * s), (mid[0] * s - base[0], cy, mid[2] * s - base[2]), seed, tints); return k
def boards(lod, layer, cells, w, h, n, tints=('#ffffff',), spread=0.0, lean=0.0, seed=5, pieces=1):
    """A small plant from a few crossed photographs of it."""
    k = Kit(); r = rand(seed); n = max(2, n - lod)
    for q in range(max(1, pieces - lod)):
        cx, cz = (r.uniform(-spread, spread), r.uniform(-spread, spread)) if pieces > 1 else (0, 0); sc_ = r.uniform(.8, 1.1) if pieces > 1 else 1
        for i in range(n):
            a = i * math.pi / n + r.uniform(-.15, .15) + q; c = cells[(i + q) % len(cells)]; u0, v0, u1, v1 = cell(c); k.mat(layer, r.choice(tints), rough=1, flags=FOLIAGE); d = V(math.cos(a), 0, math.sin(a)); o = V(cx, 0, cz); W, H_ = w * sc_ / 2, h * sc_; l = V(-d.z, 0, d.x) * (lean * H_ * (1 if i & 1 else -1)); P, U, A, Q = [], [], [], []; ph = r.random()
            for y in (0, 1): p0, p1 = o - d * W + V(0, H_ * y - .06, 0) + l * y, o + d * W + V(0, H_ * y - .06, 0) + l * y; P.append([tuple(p0), tuple(p1)]); U.append([(u0, v1 + (v0 - v1) * y), (u1, v1 + (v0 - v1) * y)]); Q.append([(p0 - o) * .5 + V(0, .5 + h * .5, 0), (p1 - o) * .5 + V(0, .5 + h * .5, 0)]); A.append([(.02 + .5 * y, .1 + .5 * y, ph)] * 2)
            sheet_(k, P, U, Q, A)
    return k
def crownshade(k, base=.34):
    """Depth inside the crown stands for the light it keeps out: dark at the heart and below, open at the rim."""
    P = np.array(k.v, np.float32); lo, hi = P.min(0), P.max(0); m = np.array([(lo[0] + hi[0]) / 2, lo[1] + (hi[1] - lo[1]) * .45, (lo[2] + hi[2]) / 2]); h = np.maximum((hi - lo) / 2, .05); H = max(hi[1] - lo[1], .1); return lambda p: np.clip(base + (1 - base) * np.clip((np.linalg.norm((p - m) / h, axis=1) - .25) / .65, 0, 1) * (.72 + .28 * np.clip((p[:, 1] - lo[1]) / H * 1.6, 0, 1)), .2, 1).astype(np.float32)
TREES = {'tree-0': ('jacaranda', 'jacaranda', .52, ('#ffffff', '#f3f6df', '#e6efd6'), '#b9a894', .95), 'tree-1': ('island1', 'islandtree', 1.75, ('#ffffff', '#f6f4e0'), '#d8cdbf'), 'tree-2': ('small', 'smalltree', 1.9, ('#ffffff', '#eef4dc'), '#c9b8a2'), 'tree-3': ('island2', 'islandtree', 2.1, ('#ffffff', '#efeecd'), '#d8cdbf')}
BUSHES = {'shrub': ('shrubs', (0, 1), 2.9, 2.5, 4, ('#ffffff', '#e9f2d8')), 'shrub-m': ('pachira', (0, 3, 2, 1), 2.1, 2.0, 5, ('#ffffff', '#e4efd0'), .0, .22), 'boug': ('shrubs', (3,), 1.9, 1.7, 5, ('#ffffff',), .5, .1, 5, 2), 'fern': ('undergrowth', (2,), 1.5, 1.3, 5, ('#ffffff', '#e6f2d8'), .0, .55), 'grass': ('undergrowth', (0, 1, 0), 1.05, .95, 3, ('#f4f2d6', '#ffffff', '#e8e6b8'), .45, .06, 5, 3), 'broadleaf': ('undergrowth', (3,), 1.3, 1.2, 4, ('#ffffff',), .3, .12, 5, 2)}
def sc(x, y, z_, yaw=0.0, dy=0.0, t=(0, 0, 0)): return Matrix.Translation((t[0], t[1] + dy, t[2])) @ rotY(yaw) @ Matrix.Diagonal((x, y, z_, 1))
def rockkit(parts, lod, tint='#ffffff', k=None, rough=1.0):
    """Scanned rocks placed with matrices; each keeps its own baked photograph."""
    k = k or Kit()
    for q in parts: n, M = q[:2]; Z = z(n); k.mat(n, q[2] if len(q) > 2 else tint, 1, rough=rough); k.push(M); k.add([tuple(p) for p in Z[f'v{lod}'].tolist()], [tuple(f) for f in Z[f'f{lod}'].tolist()], [[tuple(u) for u in t] for t in Z[f'u{lod}'].tolist()]); k.pop()
    return k
def stack(w, h, d, seed, lod, tint='#ffffff', under=2.6, k=None):
    """A sea stack: scanned cliff sheets leant together into a tower, closed with a block, ledges and fallen boulders round its foot."""
    r = rand(seed); q = []; lean = .13 + .10 * r.random(); tw = lambda f: '#%02x%02x%02x' % tuple(int(min(1, c * f) * 255) for c in hx(tint))
    for i, (a, rad, wide) in enumerate(((0, d, w), (math.pi / 2, w, d), (math.pi, d, w), (-math.pi / 2, w, d))):
        a += r.uniform(-.22, .22); H = (h + under) * r.uniform(.82, 1.04); mir = -1 if r.random() < .5 else 1; q.append(('face', rotY(a) @ Matrix.Translation((r.uniform(-.1, .1) * wide, -under, rad * .62)) @ rotX(-lean * r.uniform(.6, 1.3)) @ Matrix.Diagonal((mir * wide * 2.5 / 10.7, H / 11, .62 * min(wide, rad) / 3.2, 1)), tw(r.uniform(.86, 1.05))))
    q.append(('block', Matrix.Translation((0, h * .60, 0)) @ rotY(r.uniform(0, 6)) @ Matrix.Diagonal((w * .50, h * .19, d * .50, 1)), tw(.95)))
    for i in range(3):
        a = r.uniform(0, 6.28); q.append(('crag' if i < 1 else 'boulder', Matrix.Translation((math.sin(a) * w * .72, -under * .55, math.cos(a) * d * .72)) @ rotY(-a if i else math.pi - a) @ Matrix.Diagonal((w * (.14 if i == 0 else .42), h * (.05 if i == 0 else .13) + .5, d * (.2 if i == 0 else .36), 1)), tw(r.uniform(.7, .9))))
    return rockkit(q[:5] if lod > 1 else q, lod, k=k)
