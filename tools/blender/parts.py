"""Shapes shared by the region scripts: ship hulls, people, railings, windows, bunting."""
from kit import *
ORANGE, YELLOW, TEAL, CREAM, INK, PINK = '#ff7a2f', '#ffc531', '#12a5b4', '#fdf1dc', '#1b2d36', '#ff5470'
def hull(k, L, B, T, H, paint, under='#7a2b22', stripe=None, bow=1.35, rake=.12, tr=.82, n=14, sheer=.25, deck='planks', dtint='#c9ad86', mat='paint', rust=False, thick=.12, open_=False, deckdrop=.0, ts=3):
    """Ship hull, bow towards -z, waterline at y 0. H: freeboard amidships. Returns functions for half beam and sheer height at z in -L/2..L/2."""
    def bm(t): return B / 2 * (min(1, (1 - t) * bow * 1.35 + .02) ** .62 if t > .45 else (tr + (1 - tr) * min(1, t / .3) ** .7))  # t: 0 stern, 1 bow
    def sh(t): return H * (1 + sheer * max(0, t * 2 - 1) ** 2 * 2.2 + sheer * .35 * max(0, 1 - t * 2) ** 2)
    def zz(t, y): return L / 2 - L * t - (rake * L * (y / max(H, .1)) * max(0, t - .7) / .3 if y > 0 else -rake * L * .5 * (y / T) * -1 * max(0, t - .75) / .25)
    LV = ((-1, .02, None), (-.92, .55, None), (-.45, .86, None), (0, .95, None)); rows = []
    for i in range(n + 1):
        t = i / n; b = bm(t); s = sh(t); half = [(b * f * (1 - .75 * max(0, t - .7) / .3 * (1 - (y + 1))), y * T * (1 - .3 * max(0, .15 - t) / .15), t) for y, f, _ in LV] + [(b * .98, s * .52, t), (b, s, t)]; ring = [(-x, y, zz(t, y)) for x, y, _ in half[::-1]] + [(x, y, zz(t, y)) for x, y, _ in half]; rows.append(ring)
    m = len(rows[0]); st = [0] * (m - 1)
    def strip(a, b, name, tint, **kw): k.mat(name, tint, ts, **kw); k.grid([r[a:b + 1][::-1] for r in rows])
    up = 'rust' if rust else mat; strip(0, 1, up, stripe or paint, rough=.8); strip(1, 2, up, paint, rough=.8); strip(2, 9, 'paint', under, rough=1.2); strip(9, 10, up, paint, rough=.8); strip(10, 11, up, stripe or paint, rough=.8)
    k.mat(up, paint, ts, rough=.8); r = rows[0]; k.add(r, [tuple(range(m))]) # transom
    dk = [[(-bm(i / n) * .965, sh(i / n) - deckdrop, zz(i / n, sh(i / n)) + (.08 if i == n else 0)), (bm(i / n) * .965, sh(i / n) - deckdrop, zz(i / n, sh(i / n)) + (.08 if i == n else 0))] for i in range(n + 1)]
    if open_:
        k.mat('planks', dtint, 1.4); inner = [[(x * .93, max(y, -T * .55) + (.0 if abs(j - 5.5) > 5 else .06), z) for j, (x, y, z) in enumerate(r)] for r in rows[:-1]]; k.grid([r for r in inner]); k.add(inner[0], [tuple(range(m))[::-1]]); k.mat('planks', '#e9dcc2', 1.4)
        for s in (0, 1): k.grid([[(rr[0 if s else -1]), (ri[0 if s else -1])][::-1 if s else 1] for rr, ri in zip(rows, inner + [inner[-1]])])
    else: k.mat(deck, dtint); k.grid(dk);
    return (lambda z: bm(.5 - z / L)), (lambda z: sh(.5 - z / L))
def rail(k, pts, h=1.0, post=1.6, r=.025, bars=2, n=5, tint='#e8eef0'):
    k.mat('metal', tint, rough=1); pts = [V(p) for p in pts]
    for b in range(bars): k.tube([p + V(0, h * (b + 1) / bars, 0) for p in pts], r, n)
    for a, b in zip(pts, pts[1:]):
        m = max(1, round((b - a).length / post))
        for i in range(m + (b == pts[-1])): p = a.lerp(b, i / m); k.cyl(p, p + V(0, h, 0), r, n=n, caps=(False, False))
def windows(k, c, u, w, h, nx, ny, sx, sy, em=0.0, tint='#24343c', flags=0, depth=.05, frame='#e9e2d2'):
    """A row of glazed windows on a wall: c centre, u right direction, wall normal = u x up."""
    c, u = V(c), V(u).normalized(); nm = u.cross(V(0, 1, 0))
    for i in range(nx):
        for j in range(ny):
            p = c + u * ((i - (nx - 1) / 2) * sx) + V(0, (j - (ny - 1) / 2) * sy, 0); q = lambda a, b, d: tuple(p + u * a + V(0, b, 0) + nm * d); k.mat('white', frame, rough=.8); f = .07
            for a0, a1, b0, b1 in ((-w / 2 - f, -w / 2, -h / 2 - f, h / 2 + f), (w / 2, w / 2 + f, -h / 2 - f, h / 2 + f), (-w / 2, w / 2, h / 2, h / 2 + f), (-w / 2, w / 2, -h / 2 - f, -h / 2)): k.add([q(a0, b0, depth), q(a1, b0, depth), q(a1, b1, depth), q(a0, b1, depth), q(a0, b0, 0), q(a1, b0, 0), q(a1, b1, 0), q(a0, b1, 0)], [(0, 1, 2, 3), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])
            k.mat('glass', tint, rough=.5, em=em, flags=flags); k.quad(q(-w / 2, -h / 2, .02), q(w / 2, -h / 2, .02), q(w / 2, h / 2, .02), q(-w / 2, h / 2, .02))
def person(k, pose='stand', skin='#c98f6a', hair='#2a1c14', legs='#2f4858', det=0, hat=None, flag=None):
    """A spectator, about 1.7 m. The shirt takes the instance tint; skin, hair and trousers do not."""
    n = (7, 5, 4)[det]; sit = pose == 'sit'; hy = .5 if sit else .92; s = lambda name, t, **kw: k.mat(name, t, rough=1, **kw); s('fabric', legs, flags=NOTINT)
    for sx in (-1, 1):
        if sit: k.tube([(sx * .1, hy, .02), (sx * .13, hy + .02, -.42), (sx * .13, .06, -.44)], [.085, .07, .05], n, (False, False)); s('fabric', '#22292d', flags=NOTINT); k.box((sx * .13, .04, -.5), (.09, .08, .24), .02) if det < 2 else None; s('fabric', legs, flags=NOTINT)
        else: k.tube([(sx * .09, hy, 0), (sx * .11, .48, -.02), (sx * .12, .06, .02)], [.088, .062, .045], n, (False, False)); s('fabric', '#22292d', flags=NOTINT); k.box((sx * .12, .04, -.05), (.09, .08, .25), .02) if det < 2 else None; s('fabric', legs, flags=NOTINT)
    s('fabric', '#ffffff'); k.loft([[(w * math.cos(t), hy + y, z0 - d * math.sin(t)) for t in (6.283 * j / (n + 1) for j in range(n + 1))] for y, w, d, z0 in ((-.06, .15, .11, 0), (.12, .145, .10, 0), (.36, .185, .115, 0), (.5, .17, .10, .01), (.56, .07, .06, .01))])
    y = hy + .5; arms = dict(stand=((.2, -.26, -.02), (.21, -.5, -.08)), cheer=((.27, .2, -.06), (.2, .52, -.1)), clap=((.21, -.2, -.14), (.03, -.08, -.32)), sit=((.2, -.24, -.06), (.12, -.4, -.26)))[pose]
    for sx in (-1, 1):
        a = arms if not (pose == 'cheer' and flag and sx < 0) else ((.22, -.24, -.04), (.2, -.46, -.12)); e = V(sx * a[0][0], y + a[0][1], a[0][2]); h = V(sx * a[1][0], y + a[1][1], a[1][2]); s('fabric', '#ffffff'); k.tube([(sx * .165, y, .01), tuple(V(sx * .165, y, .01).lerp(e, .62))], [.055, .05], n, (True, True)); s('white', skin, flags=NOTINT); k.tube([tuple(V(sx * .165, y, .01).lerp(e, .5)), tuple(e), tuple(h)], [.042, .038, .03], n); det < 2 and k.sphere(tuple(h), .042, 5, 4)
    s('white', skin, flags=NOTINT); k.cyl((0, y + .02, .01), (0, y + .14, -.005), .05, n=n, caps=(False, False)); k.sphere((0, y + .23, -.01), .105, n + 1, 6 - det, (.86, 1.12, .98)); s('fabric', hat or hair, flags=NOTINT); H = [(.112, .01), (.115, .06), (.085, .115), (.02, .135)]; k.push(at(0, y + .23, .015)); k.lathe(H, n + 1); hat and k.box((0, .03, -.13), (.17, .015, .13)); k.pop()
    if flag: s('metal', '#d8d8d8', flags=NOTINT); p = V(.2, y + .52, -.1); k.cyl(p - V(0, .15, 0), p + V(0, .75, 0), .01, n=4); k.mat('fabric', flag, 1, flags=FLAG | NOTINT); k.grid([[(p.x + .5 * i / 4, p.y + .75 - .34 * j, p.z) for j in (0, 1)] for i in range(5)][::1], [[(i / 4, j) for j in (0, 1)] for i in range(5)], [[(i / 4 * .5, 0, 0)] * 2 for i in range(5)], two=True)
def cloth(k, a, u, dn, w, h, tint, n=6, amp=1.0, flags=FLAG):
    """A flag: hoist edge at a, flying along u, hanging along dn."""
    a, u, dn = V(a), V(u).normalized(), V(dn).normalized(); k.mat('fabric', tint, 1, flags=flags); k.grid([[tuple(a + u * (w * i / n) + dn * (h * j / 2)) for j in range(3)] for i in range(n + 1)], [[(i / n, j / 2) for j in range(3)] for i in range(n + 1)], [[(i / n * amp, 0, 0)] * 3 for i in range(n + 1)], two=True)
def bunting(k, a, b, sag, n, cols, size=.32):
    a, b = V(a), V(b); P = [a.lerp(b, i / n) - V(0, sag * 4 * (i / n) * (1 - i / n), 0) for i in range(n + 1)]; k.mat('rope', '#e8dcc0'); k.tube(P, .012, 3, (False, False))
    for i in range(n): m = P[i].lerp(P[i + 1], .5); d = (P[i + 1] - P[i]) * .42; k.mat('fabric', cols[i % len(cols)], 1); k.add([tuple(m - d), tuple(m + d), tuple(m - V(0, size, 0))], [(0, 2, 1), (0, 1, 2)], [[(0, 0), (.5, 1), (1, 0)], [(0, 0), (1, 0), (.5, 1)]], [(.05, 0, i * .1), (.05, 0, i * .1), (.5, .8, i * .1)])
def tyre(k, c, r, w, ax='z', tint='#23272a', n=12):
    k.mat('paint', tint, rough=2.2); R = [[(c[0] + (w * .5 * math.cos(b) if ax == 'x' else (r + w * .45 * math.cos(b)) * math.cos(a)), c[1] + ((r + w * .45 * math.sin(b)) * math.cos(a) if ax == 'x' else (r + w * .45 * math.cos(b)) * math.sin(a)), c[2] + ((r + w * .45 * math.sin(b)) * math.sin(a) if ax == 'x' else w * .5 * math.sin(b))) for b in (6.283 * j / 6 for j in range(6))] for a in (6.283 * i / n for i in range(n + 1))]; k.loft(R if ax == 'x' else [q[::-1] for q in R], (False, False))
def lods(P, name, f, args, dist, **kw): ks = [f(*(a if isinstance(a, tuple) else (a,))) for a in args]; P.add(name, [(k, k.styles, 1) for k in ks], dist, **kw)

from mathutils import noise as mn
def lump(seed, sx, sy, sz, mat, tint, sub=3, rough=.5, floor=-.55, step=.22, scale=None, em=0, flags=0, freq=1.0):
    """A faceted boulder, berg or crag: an icosphere pushed about by noise. floor cuts it flat underneath."""
    k = Kit(); k.mat(mat, tint, scale, em=em, flags=flags); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); bm.verts.ensure_lookup_table(); P = []
    for v in bm.verts: p = v.co.copy(); q = p * 1.3 * freq + V(seed * 7.1, 0, 0); d = 1 + rough * (mn.noise(q) * .9 + .45 * mn.noise(q * 2.3) + .2 * mn.noise(q * 5.1)) + mn.cell(q * 1.6) * step * rough; p *= d; P.append((p.x * sx, max(floor, p.y) * sy, p.z * sz))
    k.add(P, [tuple(v.index for v in f.verts) for f in bm.faces]); bm.free(); return k
