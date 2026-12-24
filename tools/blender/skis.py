"""Three jet skis. The wetted hull is lofted from the same lines the physics integrates pressure over; the deck above it is one
continuous moulding from the bow to the boarding platform, with trim, seat, pump and fittings laid on it."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
H = np.array(json.load(open(ROOT + '/.tools/bake/frames.json'))['hull'])  # z, keel, half beam, chine, gunwale (origin = hull centre of mass)
def line(z): return [float(np.interp(z, H[:, 0], H[:, c])) for c in range(1, 5)]
Z0, Z1 = H[0, 0], H[-1, 0]; ZP = Z1 + .115; NT = NOTINT
FONT = {}
def font(n):
    if n not in FONT: FONT[n] = bpy.data.fonts.load(f'{ROOT}/.tools/fonts/{n}.ttf')
    return FONT[n]
def smooth(a, b, x): t = max(0, min(1, (x - a) / (b - a))) if b > a else 1 - max(0, min(1, (x - b) / (a - b))); return t * t * (3 - 2 * t)
def mixf(a, b, t): return a + (b - a) * t
def cr(pts, x):
    """smooth curve through (x, y) points"""
    xs = [p[0] for p in pts]; i = max(0, min(len(xs) - 2, int(np.searchsorted(xs, x)) - 1)); g = lambda j: pts[max(0, min(len(pts) - 1, j))][1]; h = xs[i + 1] - xs[i]; t = max(0, min(1, (x - xs[i]) / h)); m0 = (g(i + 1) - g(i - 1)) / max(1e-6, xs[min(i + 1, len(xs) - 1)] - xs[max(i - 1, 0)]) * h; m1 = (g(i + 2) - g(i)) / max(1e-6, xs[min(i + 2, len(xs) - 1)] - xs[i]) * h; t2, t3 = t * t, t * t * t; return (2 * t3 - 3 * t2 + 1) * g(i) + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * g(i + 1) + (t3 - t2) * m1
def crv(P, n):
    """Catmull-Rom through section points, n pieces between neighbours (or a list of counts)"""
    out = []; N = n if isinstance(n, (list, tuple)) else [n] * (len(P) - 1)
    for i in range(len(P) - 1):
        a, b, c, d = (np.array(P[max(0, min(len(P) - 1, j))], float) for j in (i - 1, i, i + 1, i + 2))
        for q in range(N[i]): t = q / N[i]; out.append(tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out + [tuple(P[-1])]
SPEC = {
 'marlin': dict(name='MARLIN', no='1100', body='#f2560f', side='#eef0ee', dark='#17191b', trim='#0d9fb8', hull='#eef0ee', seat='#1b1d20', seat2='#d9500f', w=1.0, gw=1.0,
    hood=[(-1.82, .335), (-1.66, .415), (-1.42, .505), (-1.12, .60), (-.84, .690), (-.62, .752), (-.46, .775), (-.36, .74)], cw=[(-1.82, .045), (-1.62, .16), (-1.36, .265), (-1.05, .315), (-.75, .31), (-.5, .27), (-.36, .235)], seath=[(-.32, .60), (-.12, .578), (.10, .568), (.32, .572), (.50, .60), (.64, .642), (.84, .655), (1.02, .648), (1.12, .615)], bars=.90),
 'wasp': dict(name='WASP', no='800R', body='#f6bf0c', side='#16181a', dark='#101214', trim='#e2371d', hull='#16181a', seat='#141618', seat2='#f6bf0c', w=.88, gw=.82,
    hood=[(-1.82, .33), (-1.62, .39), (-1.35, .475), (-1.05, .585), (-.80, .69), (-.60, .77), (-.46, .80), (-.36, .75)], cw=[(-1.82, .04), (-1.62, .13), (-1.36, .215), (-1.05, .265), (-.75, .275), (-.5, .24), (-.36, .205)], seath=[(-.32, .59), (-.10, .572), (.14, .575), (.40, .60), (.62, .655), (.80, .672), (.95, .668), (1.06, .62)], bars=.93),
 'orca': dict(name='ORCA', no='1800', body='#0e2f55', side='#e9ecec', dark='#15181b', trim='#16b9ab', hull='#0e2f55', seat='#241f1d', seat2='#b07a43', w=1.1, gw=1.12,
    hood=[(-1.82, .355), (-1.66, .45), (-1.42, .56), (-1.12, .665), (-.84, .745), (-.62, .80), (-.46, .815), (-.36, .78)], cw=[(-1.82, .06), (-1.62, .20), (-1.36, .315), (-1.05, .37), (-.75, .36), (-.5, .31), (-.36, .255)], seath=[(-.32, .60), (-.12, .575), (.10, .566), (.30, .572), (.46, .612), (.60, .655), (.86, .668), (1.06, .662), (1.16, .62)], bars=.91)}
FL = .252
def beam(z):  # deck edge: follows the hull, then turns in round the platform corners
    b = line(min(z, Z1))[1]; return b if z < Z1 - .10 else b - .10 * (1 - math.sqrt(max(0, 1 - min(1, (z - Z1 + .10) / (ZP - Z1 + .10)) ** 2)))
def section(S, z):
    """Half cross-section of the deck, from the edge up over the gunwale, down into the footwell and up the cowl or seat base."""
    b = beam(z); g = line(min(z, Z1))[3]; s = min(1, b / .56); f = smooth(-.86, -.46, z); r = smooth(.62, 1.02, z)
    gh = cr([(-1.82, .012), (-1.5, .045), (-1.1, .095), (-.7, .135), (-.3, .140), (.2, .122), (.6, .092), (.95, .035), (1.12, .014), (1.45, .012)], z); gw = .165 * S['gw'] * s * mixf(1, .30, r)
    ct = cr(S['hood'], z) if z < -.36 else mixf(cr(S['seath'], z) - .070, g + .02, smooth(.93, 1.17, z)); pw = cr(S['cw'], z) * 1.0 if z < -.36 else mixf(mixf(.205, .235, smooth(-.3, .5, z)), .16, smooth(.95, 1.2, z)) * mixf(S['w'], 1, .5)
    pw = min(pw, b * .80); fl = mixf(g + gh * .52, FL, f); xi = max(b - gw, pw + .012); fo = max(xi - .018 * s, pw + .010); d = ct - fl; k = 1 - f
    return [(b, g - .05), (b + .004 * s, g - .012), (b - .012 * s, g + gh * .42), (b - .046 * s, g + gh * .86), (b - gw * .55, g + gh), (b - gw * .80, g + gh * .84), (xi + .008 * s, mixf(g + gh * .70, FL + (g + gh - FL) * .42, f)), (xi, fl + .010), (fo, fl), (pw + .008, fl), (pw, fl + min(.03, d * .2)), (pw * mixf(.985, .94, k), fl + d * .34), (pw * mixf(.95, .86, k), fl + d * .66), (pw * mixf(.86, .70, k), fl + d * mixf(.95, .885, k)), (pw * .42, ct - .004 * (1 + k)), (0, ct + .004)]
def deck(k, S, lod):
    zs = {0: sorted({*np.linspace(-1.82, -.40, 30).tolist(), *np.linspace(-.40, -.30, 6).tolist(), *np.linspace(-.30, .92, 22).tolist(), *np.linspace(.92, 1.2, 9).tolist(), *(Z1 - .10 + (ZP - Z1 + .10) * math.sin(t) for t in np.linspace(0, math.pi / 2, 8))}), 1: sorted({*np.linspace(-1.82, -.40, 13).tolist(), -.33, *np.linspace(-.28, 1.05, 9).tolist(), 1.17, Z1 - .03, Z1 + .05, ZP}), 2: [-1.82, -1.5, -1.1, -.7, -.42, -.32, 0, .5, .93, 1.15, ZP]}[lod]; zs = [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > 1e-3]
    N = {0: [1, 2, 2, 2, 2, 2, 2, 1, 1, 2, 2, 2, 3, 3, 2], 1: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]}.get(lod, [1] * 15); seg = [i for i, n in enumerate(N) for _ in range(n)]; R = []
    for z in zs: h = crv(section(S, z), N); R.append([(x, y, z) for x, y in h] + [(-x, y, z) for x, y in h[-2::-1]])
    m = len(seg); n = 2 * m + 1; b = k.add([p for r in R for p in r], []); st = {}
    for name, a in dict(body=('paint', S['body'], 0), side=('paint', S['side'], NT), dark=('white', S['dark'], NT), mat=('fabric', '#24272a', NT)).items(): k.mat(a[0], a[1], 2 if a[0] == 'paint' else .4, rough=dict(body=.42, side=.42, dark=1.0, mat=1.35)[name], flags=a[2]); st[name] = k.cur
    for i in range(len(zs) - 1):
        z = (zs[i] + zs[i + 1]) / 2
        for j in range(2 * m):
            q = seg[j] if j < m else seg[2 * m - 1 - j]; bow = z < -.36
            c = ('body' if q < 7 else 'dark' if q < 10 and bow else 'mat' if q < 9 else 'dark' if q == 9 else ('side' if q < 12 else 'body') if bow else 'side')
            if not bow and z > .985 and q >= 7: c = 'mat' if z > 1.0 else 'side'
            if q < 1: c = 'dark'
            k.f.append([b + i * n + j, b + i * n + j + 1, b + (i + 1) * n + j + 1, b + (i + 1) * n + j]); k.fs.append(st[c]); k.fuv.append(None)
    k.mat('white', S['dark'], 1, rough=1, flags=NT); k.add(R[-1], [tuple(range(n))[::-1]])
    return zs
def strip(k, S, seg0, t0, seg1, t1, z0, z1, n, off=.004, taper=(0, 0)):
    """A band of trim lying on the deck between two lines of the cross-section; both sides."""
    for s in (-1, 1):
        g = []
        for q in range(n + 1):
            z = mixf(z0, z1, q / n); C = section(S, z); u = q / n; mid = ((seg0 + t0) + (seg1 + t1)) / 2; w0 = mixf(mid, seg0 + t0, min(1, u / taper[0]) if taper[0] else 1); w1 = mixf(mid, seg1 + t1, min(1, u / taper[0]) if taper[0] else 1)
            if taper[1]: v = min(1, (1 - u) / taper[1]); w0, w1 = mixf(mid, w0, v), mixf(mid, w1, v)
            row = []
            for w in np.linspace(w0, w1, 4): i = min(len(C) - 2, int(w)); t = w - i; p = crv(C[max(0, i - 1):i + 3], 6); j = (i - max(0, i - 1)) * 6 + t * 6; a = int(j); fr = j - a; P = np.array(p[min(a, len(p) - 1)]) * (1 - fr) + np.array(p[min(a + 1, len(p) - 1)]) * fr; T = np.array(p[min(a + 1, len(p) - 1)]) - np.array(p[max(0, a - 1)]); T /= max(1e-6, np.hypot(*T)); nrm = np.array([T[1], -T[0]]); row.append((s * (P[0] + nrm[0] * off), P[1] + nrm[1] * off, z))
            g.append(row)
        k.grid(g if s > 0 else [r[::-1] for r in g])
def seam(k, S, seg, t, z0, z1, n, r=.0022):
    for s in (-1, 1):
        P = []
        for z in np.linspace(z0, z1, n): C = section(S, z); p = crv(C[max(0, seg - 1):seg + 3], 6); j = (seg - max(0, seg - 1)) * 6 + t * 6; a = int(j); P.append((s * p[a][0], p[a][1], z))
        k.tube(P, r, 4)
def word(k, s, size, m, col, f='BarlowCondensed-ExtraBoldItalic', depth=.002, mat='paint', em=0):
    k.mat(mat, col, 2, flags=NT, em=em, rough=.5); c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.extrude = depth / 2; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = 3; c.font = font(f); o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); k.push(m); k.mesh(me); k.pop(); bpy.data.objects.remove(o); bpy.data.curves.remove(c); bpy.data.meshes.remove(me)
def hullside(z, u): _, b, c, g = line(z); return b * (.955 + .035 * u), c + .06 + (g - .085 - c - .06) * u
def hull(k, S, lod):
    zs = np.linspace(Z0, Z1, (44, 18, 9)[lod]); R = []
    for z in zs:
        kl, b, c, g = line(z); sp = min(1, b / .5); st = lambda a, o: (b * a, kl + (c - kl) * a * 1.0 + o * sp)
        R.append([(x, y, z) for x, y in (lambda h: h + [(-x, y) for x, y in h[::-1] if abs(x) > 1e-6])([(0, kl), (b * .06, kl + .004), (b * .30, kl + (c - kl) * .27), (b * .335, kl + (c - kl) * .28 - .017 * sp), (b * .36, kl + (c - kl) * .33), (b * .62, kl + (c - kl) * .60), (b * .655, kl + (c - kl) * .61 - .019 * sp), (b * .68, kl + (c - kl) * .66), (b * .92, c - .022), (b * .985, c - .006), (b * .985, c + .022), (b * .955, c + .056), (b * .963, c + .056 + (g - c) * .28), (b * .985, g - .085), (b * .99, g - .05), (0, g - .05)] if lod < 2 else [(0, kl), (b * .94, c), (b * .985, g - .05), (0, g - .05)])])
    k.mat('paint', S['hull'], 2, flags=NT, rough=.45); k.loft(R)
    if lod == 2: return
    hi = lod == 0; hue = S['side'] if S['hull'] == S['body'] else S['body']
    def band(col, lo, up, z0, z1, n, off, rough=.45):  # graphics on the topsides: lo and up give the edges for 0..1 along
        k.mat('paint', col, 2, rough=rough, flags=NT)
        for s in (-1, 1):
            g1 = []
            for t in np.linspace(0, 1, n): z = mixf(z0, z1, t); (xa, ya), (xb, yb) = hullside(z, lo(t)), hullside(z, up(t)); g1.append([(s * (xa + off), ya, z), (s * ((xa + xb) / 2 + off), (ya + yb) / 2, z), (s * (xb + off), yb, z)])
            k.grid(g1 if s > 0 else [r[::-1] for r in g1])
    n = 26 if hi else 8
    band(hue, lambda t: .05 + .62 * (1 - t) ** 2.2, lambda t: .10 + .86 * min(1, t * 1.25) ** 1.4 if t < .8 else .96, -.62, 1.31, n, .0035); band(S['dark'], lambda t: .72 - .66 * t, lambda t: .80 - .58 * t, -1.10, .98, n, .005); band(S['trim'], lambda t: .84 - .60 * t, lambda t: .87 - .56 * t, -1.18, .86, n, .005)
    if hi:
        for s in (-1, 1):
            z = -.16; x, y = hullside(z, .77); ya = s * math.pi / 2; word(k, S['name'], .155, Matrix.Translation((s * (x + .007), y, z)) @ Matrix.Rotation(ya, 4, 'Y') @ Matrix.Rotation(-.03, 4, 'X'), S['dark'] if S['hull'][1] == 'e' else S['body'] if S['hull'] == S['side'] else S['side']); z = .98; x, y = hullside(z, .44); word(k, S['no'], .15, Matrix.Translation((s * (x + .008), y, z)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Y'), S['side'] if hue != S['side'] else S['dark']); z = -1.23; x, y = hullside(z, .62)
    # sponsons and intake grate
    k.mat('white', '#101214', 1, rough=.9, flags=NT)
    for s in (-1, 1): P = [(z, line(z)[1], line(z)[2]) for z in np.linspace(.52, 1.27, 8 if hi else 3)]; k.loft([[(s * (b * .97), c + .075, z), (s * (b * .975 + .040 * max(.45, math.sin(math.pi * min(1, .25 + i / (len(P) - 1))))), c + .05, z), (s * (b * .985 + .046 * max(.45, math.sin(math.pi * min(1, .25 + i / (len(P) - 1))))), c - .012, z), (s * (b * .92), c - .03, z)][::-s] for i, (z, b, c) in enumerate(P)])
def seat(k, S, lod):
    zs = np.linspace(-.36, S['seath'][-1][0], (40, 16, 7)[lod]); hi = lod == 0; R = []; e1 = S['seath'][-1][0]
    def prof(z):
        h = cr(S['seath'], z); e = smooth(-.37, -.24, z) * smooth(e1 + .002, e1 - .09, z); w = cr([(-.36, .085), (-.15, .112), (.12, .150), (.40, .188), (.62, .196), (.86, .192), (1.05, .176), (1.16, .15)], z) * mixf(1, S['w'], .5) * (.45 + .55 * e); d = .135 * (.30 + .70 * e); dip = .010 * smooth(.02, .2, z) * smooth(.52, .36, z)
        return [(0, h - d), (w + .030, h - d), (w + .040, h - d * .80), (w + .022, h - d * .42), (w + .006, h - d * .17), (w * .86, h - .010 + dip * .8), (w * .55, h + .002 - dip * .2), (0, h + .004 - dip)]
    N = [1, 1, 2, 2, 2, 2, 2] if hi else [1] * 7; seg = [i for i, n in enumerate(N) for _ in range(n)]; m = len(seg)
    for z in zs: h = crv(prof(z), N); R.append([(x, y, z) for x, y in h] + [(-x, y, z) for x, y in h[-2:0:-1]])
    n = 2 * m; b = k.add([p for r in R for p in r], []); k.mat('fabric', S['seat'], .35, rough=.72, flags=NT); a = k.cur; k.mat('fabric', S['seat2'], .35, rough=.72, flags=NT); c = k.cur
    for i in range(len(zs) - 1):
        z = (zs[i] + zs[i + 1]) / 2
        for j in range(n): q = seg[j] if j < m else seg[n - 1 - j]; k.f.append([b + i * n + j, b + i * n + (j + 1) % n, b + (i + 1) * n + (j + 1) % n, b + (i + 1) * n + j]); k.fs.append(c if q in (2, 3) and -.20 < z < e1 - .06 else a); k.fuv.append(None)
    k.mat('fabric', S['seat'], .35, rough=.72, flags=NT); k.add(R[0], [tuple(range(n))[::-1]]); k.add(R[-1], [tuple(range(n))])
    if not hi: return
    k.mat('white', '#0b0c0d', 1, rough=1, flags=NT); sample = lambda z, q, t: crv(prof(z), 6)[int(round((q + t) * 6))]
    for s in (-1, 1): k.tube([(s * (sample(z, 4, 0)[0] + .001), sample(z, 4, 0)[1] + .001, z) for z in np.linspace(-.28, e1 - .05, 34)], .0035, 5); k.tube([(s * sample(z, 5, .5)[0], sample(z, 5, .5)[1] + .0005, z) for z in np.linspace(-.20, e1 - .08, 30)], .0022, 4)
    for z in (-.06, .06, .18, .30, .42, .56, .70, .84): P = [sample(z, 5, .5 + .5 * a) if a < 1 else sample(z, 6, a - 1) for a in (0, .4, .8, 1.2, 1.6, 2)]; k.tube([(p[0], p[1] + .0005, z) for p in P] + [(-p[0], p[1] + .0005, z) for p in P[-2::-1]], .0022, 4)
    word(k, S['name'], .075, Matrix.Translation((0, cr(S['seath'], e1 - .07) - .062, e1 + .003)) @ Matrix.Rotation(-.12, 4, 'X'), S['seat2'] if S['seat2'] != S['seat'] else S['side'], mat='white')
def ski(name, lod):
    S = SPEC[name]; k = Kit(); hi = lod == 0; hull(k, S, lod); deck(k, S, lod); seat(k, S, lod)
    # rubber rail round the whole edge
    k.mat('white', '#121416', 1, rough=1.05, flags=NT); zz = [Z0 + .015, *np.linspace(Z0 + .10, Z1 - .12, 26 if hi else 9), *([Z1 - .10 + (ZP - Z1 + .10) * math.sin(t) for t in np.linspace(.2, math.pi / 2, 6)] if hi else [ZP - .01])]; P = [(beam(z) + .004, line(min(z, Z1))[3] - .040, z) for z in zz]; loop = [(-x, y, z) for x, y, z in P[::-1]] + [(0, line(Z0)[3] - .036, Z0 - .035)] + P; k.tube(loop + [loop[0]], .030, 10 if hi else 5, (False, False), squash=1.25)
    if lod < 2:
        k.mat('paint', S['trim'], 1, rough=.5, flags=NT); k.tube([(x * 1.0 + (.026 if x > 0 else -.026 if x < 0 else 0), y, z - (.026 if x == 0 else 0)) for x, y, z in loop[6 if hi else 2:-6 if hi else -2]], .006, 5)
    if lod < 2:
        # cowl graphics, headlights, louvres
        q = 26 if hi else 9; k.mat('paint', S['side'], 2, rough=.42, flags=NT); strip(k, S, 13, .15, 13, .62, -1.60, -.52, q, taper=(.5, .15)); k.mat('paint', S['trim'], 2, rough=.42, flags=NT); strip(k, S, 13, .72, 13, .82, -1.50, -.48, q, taper=(.5, 0)); k.mat('paint', S['dark'], 2, rough=.6, flags=NT); strip(k, S, 11, .10, 11, .75, -1.40, -.42, q, taper=(.6, 0)); strip(k, S, 3, .55, 4, .30, -.95, .62, q, taper=(.45, .5)); k.mat('paint', S['trim'], 2, rough=.45, flags=NT); strip(k, S, 4, .38, 4, .52, -.80, .52, q, taper=(.4, .5))
        k.mat('white', '#eefaff', 1, em=2.6, flags=NT); strip(k, S, 8, .10, 8, .75, -1.70, -1.40, 10 if hi else 4, .006, (.4, .5)); k.mat('white', '#bfefff', 1, em=1.2, flags=NT); strip(k, S, 8, .30, 8, .50, -1.36, -1.16, 8 if hi else 3, .006, (.2, .5))
        k.mat('white', '#08090a', 1, rough=.9, flags=NT); strip(k, S, 12, .22, 12, .92, -.98, -.60, 8 if hi else 3, .003, (.35, .2))
        if hi:
            k.mat('white', '#26292c', 1, rough=.8, flags=NT); [strip(k, S, 12, .26, 12, .88, z, z + .022, 2, .009) for z in (-.90, -.845, -.79, -.735, -.68)]
            k.mat('white', '#0a0b0c', 1, flags=NT); seam(k, S, 12, 0, -1.76, -.42, 40); seam(k, S, 7, 0, -1.6, .9, 40, .0018)
            for z in (-1.18, -.52): C = crv(section(S, z)[11:], 5); k.tube([(x, y + .001, z + .05 * (x / .3) ** 2) for x, y in C] + [(-x, y + .001, z + .05 * (x / .3) ** 2) for x, y in C[-2::-1]], .0022, 4)
        k.mat('white', '#0b0d0f', 1, rough=.9, flags=NT); k.box((0, .305, -1.835), (.10, .035, .05), .012); k.mat('metal', '#b8c0c4', 1, flags=NT); k.tube([(0, .13, -1.80), (0, .10, -1.86), (0, .16, -1.88), (0, .19, -1.81)], .010, 7)
        # platform and footwell grip: ribbed mats
        k.mat('white', '#0d0f10', 1, rough=1.2, flags=NT)
        if hi:
            for i in range(9): x = -.40 + .1 * i; k.box((x, line(1.2)[3] + .021, 1.30), (.055, .008, .17), .003)
            for s in (-1, 1):
                for i in range(13): z = -.30 + i * .095; C = section(S, z); a, b_ = C[8][0] - .008, C[9][0] + .012; k.box((s * (a + b_) / 2, FL + .004, z), (a - b_, .008, .045), .003)
            k.mat('paint', S['body'], 2, rough=.6, flags=NT); word(k, S['name'], .085, Matrix.Translation((0, line(1.2)[3] + .0262, 1.30)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'), S['trim'] if name != 'wasp' else S['body'], depth=.003, mat='white')
        # grab handle behind the seat, tow eye, fuel cap, cleats
        e1 = S['seath'][-1][0]; k.mat('white', '#141618', 1, rough=.8, flags=NT); k.tube([(-.17, .50, e1 - .06), (-.185, .515, e1 + .05), (-.12, .53, e1 + .105), (0, .535, e1 + .115), (.12, .53, e1 + .105), (.185, .515, e1 + .05), (.17, .50, e1 - .06)], .0145, 9 if hi else 5)
        if hi:
            k.mat('metal', '#c3cace', 1, flags=NT); k.tube([(-.03, .275, 1.385), (-.03, .30, 1.41), (.03, .30, 1.41), (.03, .275, 1.385)], .007, 6); C = section(S, -1.30); k.mat('white', '#17191b', 1, rough=.7, flags=NT); k.cyl((.0, C[15][1] - .004, -1.36), (.0, C[15][1] + .012, -1.352), .048, .044, 20)
            for s in (-1, 1): x = s * (beam(.80) - .075); k.mat('metal', '#c3cace', 1, flags=NT); y = section(S, .80)[4][1]; k.tube([(x, y - .004, .74), (x, y + .018, .765), (x, y + .018, .835), (x, y - .004, .86)], .006, 6)
    # console and column shroud
    by = S['bars']; k.mat('white', '#15181a', 1, rough=.85, flags=NT); W = lambda pts, z, dz=0: [(x, y, z + dz * (y - .6)) for x, y in pts] + [(-x, y, z + dz * (y - .6)) for x, y in pts[-2:0:-1]]
    if lod < 2: h = cr(S['hood'], -.46); k.loft([W([(0, h - .10), (.150, h - .09), (.150, h - .03), (.105, h + .018), (0, h + .030)], -.60), W([(0, h - .14), (.165, h - .13), (.158, h + .005), (.115, by - .055), (0, by - .035)], -.46), W([(0, h - .20), (.135, h - .18), (.125, h + .02), (.095, by - .025), (0, by - .010)], -.355), W([(0, h - .20), (.100, h - .18), (.092, h + .02), (.070, by - .030), (0, by - .015)], -.275)])
    if lod < 2:
        k.push(Matrix.Translation((0, by + .004, -.415)) @ rotX(.42)); k.mat('white', '#0c0e10', 1, rough=.5, flags=NT); k.box((0, .010, 0), (.182, .030, .108), .012); k.mat('glass', '#0a1418', 1, flags=NT, rough=.5); k.box((0, .0262, 0), (.158, .002, .084)); k.pop()
        if hi:
            m = Matrix.Translation((0, by + .004, -.415)) @ rotX(.42) @ Matrix.Translation((0, .0285, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'); word(k, '108', .052, m @ Matrix.Translation((-.018, .006, 0)), '#dff8ff', 'BarlowCondensed-SemiBold', .0006, 'white', 2.0); word(k, 'KM/H', .014, m @ Matrix.Translation((.052, -.006, 0)), '#7fd6e6', 'BarlowCondensed-SemiBold', .0006, 'white', 1.6)
            k.mat('white', '#ff7a2a', 1, em=2.0, flags=NT); k.push(Matrix.Translation((0, by + .004, -.415)) @ rotX(.42)); [k.box((-.068 + i * .0125, .0285, .034), (.0095, .0008, .008 + .0011 * i)) for i in range(8)]; k.pop()
        for s in (-1, 1):  # mirrors: swept pods on short wings
            x = s * (.245 * S['w']); y = cr(S['hood'], -.70); k.mat('white', '#15181a', 1, rough=.8, flags=NT); k.loft([[(x, y - .06, -.72), (x, y - .03, -.72), (x, y - .035, -.62), (x, y - .065, -.62)][::-s], [(x + s * .085, y + .040, -.665), (x + s * .085, y + .058, -.665), (x + s * .085, y + .054, -.605), (x + s * .085, y + .036, -.605)][::-s]]); k.mat('paint', S['body'], 2, rough=.42)
            k.lathe_((x + s * .150, y + .078, -.640), 1, 16 if hi else 8, 9 if hi else 5, (.092, .046, .058)); k.mat('metal', '#e6eef2', 1, rough=.10, flags=NT); k.push(Matrix.Translation((x + s * .150, y + .078, -.596)) @ Matrix.Diagonal((.076, .034, .02, 1))); k.lathe_((0, 0, 0), 1, 14 if hi else 8, 5, (1, 1, 1)); k.pop()
    # stern below the platform: moulded transom, ride plate, pump, steering nozzle and reverse bucket
    kl = line(1.25)[0]; b = line(Z1)[1]; g = line(Z1)[3]; c = line(Z1)[2]; y0 = kl + .165
    mir = lambda h: h + [(-x, y) for x, y in h[::-1]]; accent = S['body'] if S['hull'] != S['body'] else S['side']
    k.mat('white', S['dark'], 1, rough=.9, flags=NT); k.loft([[(x, y, z) for x, y in mir([(-b * .925, g - .06), (-b * .915, c + .065), (-b * .86, c + .020), (-b * .60, kl + .158), (-.25, kl + .070)])] for z in (Z1 - .01, Z1 + .012)])  # moulded panel, a rim of hull colour left round it
    if lod < 2:
        k.loft([[(x, y, z) for x, y in mir([(-b * .90, g - .06), (-b * .90, g - .15), (-.27, g - .24)])] for z in (Z1 + .005, Z1 + .026)])
        for s in (-1, 1): k.mat('paint', accent, 2, rough=.5, flags=NT); k.loft([[(s * x, y, z) for x, y in [(.300, g - .262), (b * .868, g - .182), (b * .868, g - .270), (.300, g - .350)][::-s]] for z in (Z1 + .008, Z1 + .019)]); k.mat('metal', '#7d868b', 1, rough=1, flags=NT); k.push(Matrix.Translation((s * .405, kl + .172, Z1 + .052)) @ Matrix.Rotation(s * .372, 4, 'Z') @ rotX(.05)); k.box((0, 0, 0), (.20, .007, .090), .003); k.pop()
        k.mat('white', '#060708', 1, rough=1.2, flags=NT); k.loft([[(x, y, z) for x, y in [(-.235, g - .235), (-.235, kl + .13), (-.12, kl + .045), (.12, kl + .045), (.235, kl + .13), (.235, g - .235)]] for z in (Z1 - .01, Z1 + .010)]); k.mat('white', '#1a1d1f', 1, rough=.8, flags=NT); k.tube([(-.24, g - .23, Z1 + .008), (-.24, kl + .13, Z1 + .008), (-.125, kl + .04, Z1 + .008), (.125, kl + .04, Z1 + .008), (.24, kl + .13, Z1 + .008), (.24, g - .23, Z1 + .008)], .011, 6)
    k.mat('metal', '#838c91', 1, flags=NT); n = 20 if hi else 8; k.push(Matrix.Translation((0, y0, Z1)) @ rotX(math.pi / 2)); k.lathe([(.122, -.02), (.122, .045), (.134, .048), (.134, .066), (.112, .070), (.104, .12), (.098, .13)], n, caps=(True, False)); k.mat('metal', '#5d666b', 1, rough=1.2, flags=NT); k.lathe([(.098, .115), (.105, .12), (.103, .15), (.085, .245), (.078, .25), (.070, .245), (.068, .17)], n); k.pop()
    if hi:
        k.mat('white', '#040505', 1, flags=NT); k.cyl((0, y0, Z1 + .165), (0, y0, Z1 + .17), .070, .070, n); k.mat('metal', '#9aa3a8', 1, flags=NT); [k.cyl((.128 * math.cos(a), y0 + .128 * math.sin(a), Z1 + .064), (.128 * math.cos(a), y0 + .128 * math.sin(a), Z1 + .074), .007, n=6) for a in (math.pi / 4 + i * math.pi / 4 for i in range(8))]; k.mat('metal', '#6a7378', 1, rough=1.1, flags=NT); [k.box((s * .115, y0 + .01, Z1 + .16), (.014, .05, .13), .004) for s in (-1, 1)]
        k.mat('white', '#15181a', 1, rough=.8, flags=NT); A = np.linspace(-1.15, 1.15, 13); k.loft([[(r * math.sin(a), y0 + .060 + r * math.cos(a), z) for a in A] + [((r - .012) * math.sin(a), y0 + .060 + (r - .012) * math.cos(a), z) for a in A[::-1]] for r, z in ((.128, Z1 + .10), (.134, Z1 + .16), (.120, Z1 + .235))][::1])
        k.mat('metal', '#6f7a80', 1, rough=1.1, flags=NT); k.box((0, kl + .030, Z1 + .02), (.36, .016, .30), .006); k.mat('white', '#15181a', 1, flags=NT); [k.cyl((s * .345, c + .010, Z1 - .004), (s * .345, c + .010, Z1 + .024), .019, .017, 14) for s in (-1, 1)]; k.mat('white', '#e0241a', 1, em=1.3, rough=.4, flags=NT); [k.box((s * b * .775, g - .098, Z1 + .028), (.125, .020, .008), .003) for s in (-1, 1)]
        word(k, S['name'] + ' ' + S['no'], .072, Matrix.Translation((0, g - .150, Z1 + .0275)), S['side'] if name != 'wasp' else S['body'], mat='white'); k.mat('white', '#101214', 1, rough=.9, flags=NT); k.tube([(-.15, g - .20, Z1 + .02), (-.15, kl + .30, Z1 + .075), (-.13, kl + .285, Z1 + .085), (.13, kl + .285, Z1 + .085), (.15, kl + .30, Z1 + .075), (.15, g - .20, Z1 + .02)], .011, 7)
    if name == 'wasp' and lod < 2:  # tail blades
        k.mat('paint', S['body'], 2, rough=.42)
        for s in (-1, 1): k.loft([[(s * x, y, z) for x, y, z in L][::s] for L in ([(.20, .44, .70), (.235, .44, .72), (.235, .46, 1.04), (.20, .46, 1.06)], [(.245, .57, .86), (.265, .57, .88), (.268, .59, 1.12), (.248, .59, 1.13)], [(.262, .705, 1.03), (.272, .705, 1.05), (.274, .712, 1.21), (.264, .712, 1.22)])])
    if name == 'orca' and lod < 2:  # bonnet scoop and a targa bar
        k.mat('white', '#0b0d0f', 1, flags=NT); y = cr(S['hood'], -1.02); k.loft([W([(0, y - .02), (.135, y - .025), (.120, y + .040), (0, y + .052)], -1.04), W([(0, y + .03), (.125, y + .02), (.108, y + .092), (0, y + .106)], -.86), W([(0, y + .08), (.08, y + .08), (.07, y + .118), (0, y + .126)], -.66)][::1]); k.mat('metal', '#d5dde2', 1, flags=NT); k.tube([(-.25, .30, 1.02), (-.265, .60, 1.13), (-.20, .72, 1.17), (.20, .72, 1.17), (.265, .60, 1.13), (.25, .30, 1.02)], .017, 10 if hi else 5)
    return k
def bars(name, lod):  # the part that turns: modelled about its own pivot
    S = SPEC[name]; k = Kit(); hi = lod == 0; by = S['bars']; k.push(Matrix.Translation((0, -by + .01, .32))); k.mat('white', '#16191b', 1, rough=.8, flags=NT)
    k.tube(crv([(-.375, by - .005, -.243), (-.24, by, -.30), (-.12, by - .002, -.332), (0, by - .01, -.342), (.12, by - .002, -.332), (.24, by, -.30), (.375, by - .005, -.243)], 3) if hi else [(-.37, by - .005, -.245), (0, by - .01, -.34), (.37, by - .005, -.245)], .0125 if hi else .016, 10 if hi else 5)
    if lod < 2: k.mat('fabric', S['dark'], .2, rough=1, flags=NT); k.box((0, by + .004, -.336), (.205, .052, .056), .018); k.mat('paint', S['body'], 1, rough=.5, flags=NT); k.box((0, by + .0325, -.336), (.12, .004, .030), .0015)
    k.mat('white', '#1d2023', .1, rough=1.15, flags=NT)
    for s in (-1, 1):
        a, b = Vector((s * .245, by, -.298)), Vector((s * .385, by - .006, -.238)); k.tube([a, b], .0180, 12 if hi else 5)
        if hi: [k.tube([a.lerp(b, t), a.lerp(b, t + .035)], .0194, 12) for t in np.linspace(.02, .93, 13)]; k.tube([a.lerp(b, -.03), a.lerp(b, .01)], .027, 14); k.tube([a.lerp(b, .98), a.lerp(b, 1.03)], .025, 14); k.box(tuple(a.lerp(b, -.20)), (.045, .040, .040), .008)
    if hi:
        k.mat('white', '#c81f17', 1, rough=.6, flags=NT); p = Vector((-.215, by + .02, -.305)); k.cyl(p, p + Vector((0, .012, 0)), .009, n=10); k.tube([(-.205, by + .012, -.29), (-.17, by - .05, -.24), (-.12, by - .12, -.22), (-.10, by - .20, -.235)], .0045, 5)
    k.mat('metal', '#aab3b8', 1, flags=NT)
    for s in (-1, 1): k.tube(crv([(s * .222, by - .004, -.318), (s * .26, by - .010, -.342), (s * .32, by - .016, -.338), (s * .372, by - .020, -.310)], 3 if hi else 1), .0058, 7 if hi else 4)
    k.pop(); return k
if __name__ == '__main__':
    P = Pack('skis')
    for n in SPEC:
        P.add('ski-' + n, [(k, k.styles, 1) for k in (ski(n, d) for d in range(3))], dist=[7, 22], ao_dist=.6, ao_eps=.013, rays=32, smooth=38); P.add('bar-' + n, [(k, k.styles, 1) for k in (bars(n, d) for d in range(3))], dist=[7, 22], ao_dist=.2, rays=24, smooth=44)
    P.save()
