"""Neon Harbour: towers, signs, cranes, containers, warehouses, the ferry terminal and the harbour lock gate."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from parts import *
P = Pack('neon'); R = rand(12); CY, MG, AM, LM, VI = '#29e6ff', '#ff3d9a', '#ffb02e', '#b8ff3d', '#8a5cff'
def neon(k, pts, r, tint, em=5.0, n=5): k.mat('white', tint, em=em, flags=NIGHT, rough=.6); k.tube([V(p) for p in pts], r, n)
def strip(k, c, s, tint, em=5.0): k.mat('white', tint, em=em, flags=NIGHT, rough=.6); k.box(c, s)
def facade(k, poly, y0, y1, tint='#8c98a8', em=1.7, base=0.0):
    """Wrap window texture round a floor plan (x,z loop, clockwise from above). One texture cell is one 3 m bay."""
    k.mat('window', tint, 24, em=em, flags=NIGHT, rough=.8); n = len(poly); off = R.randrange(8) / 8
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]; L = math.hypot(b[0] - a[0], b[1] - a[1]); u = max(1, round(L / 3)) / 8; v0, v1 = -(y0 - base) / 24, -(y0 - base) / 24 - max(1, round((y1 - y0) / 3)) / 8; o = off + i * .375; k.quad((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), uv=((o, v0), (o + u, v0), (o + u, v1), (o, v1)))
def rect(w, d, x=0, z=0): return [(x - w / 2, z + d / 2), (x + w / 2, z + d / 2), (x + w / 2, z - d / 2), (x - w / 2, z - d / 2)]
def slab(k, poly, y0, y1, tint='#5d6874', name='concrete'): k.mat(name, tint, 4); k.loft([[(x, y, z) for x, z in poly] for y in (y0, y1)])
def grow(poly, d): cx = sum(p[0] for p in poly) / len(poly); cz = sum(p[1] for p in poly) / len(poly); return [(x + d * (1 if x > cx else -1 if x < cx else 0), z + d * (1 if z > cz else -1 if z < cz else 0)) for x, z in poly]
def roofkit(k, y, w, d, n=5):
    for _ in range(n): x, z = R.uniform(-w * .36, w * .36), R.uniform(-d * .36, d * .36); s = R.uniform(1.4, 3); k.mat('metal', '#87939c', rough=1.3); k.box((x, y + s * .35, z), (s, s * .7, s * 1.2), .08)
    k.mat('planks', '#7b5a42', 1.5); x, z = w * .28, -d * .26; k.cyl((x, y + 1.6, z), (x, y + 4.2, z), 1.3, n=12); k.mat('metal', '#6a747c'); k.lathe([(1.45, 0), (.05, 1.1)], 12, (x, y + 4.2, z)); [k.cyl((x + a, y, z + b), (x + a, y + 1.6, z + b), .09, n=5) for a in (-.9, .9) for b in (-.9, .9)]
def podium(k, w, d, tint, neonc, h=5.2, name=None):
    slab(k, rect(w, d), -1, h, tint); k.mat('glass', '#1d2c38', em=.9, rough=.5, flags=NIGHT)
    for sx, L, c in ((0, w, d / 2), (1, d, w / 2), (2, w, d / 2), (3, d, w / 2)):
        k.push(rotY(sx * math.pi / 2)); m = max(2, int(L / 4)); s = L / m
        for i in range(m): x = -L / 2 + (i + .5) * s; k.mat('glass', ('#ffcf87', '#9be4ff', '#ffe7bd', '#ff9ccb')[(i + sx) % 4], em=2.0, flags=NIGHT, rough=.5); k.quad((x - s * .42, .5, c + .06), (x + s * .42, .5, c + .06), (x + s * .42, 3.7, c + .06), (x - s * .42, 3.7, c + .06)); k.mat('fabric', (ORANGE, TEAL, CREAM, PINK)[(i * 3 + sx) % 4], 1); i % 2 == 0 and k.quad((x - s * .45, 4.3, c + .1), (x + s * .45, 4.3, c + .1), (x + s * .45, 3.7, c + 1.5), (x - s * .45, 3.7, c + 1.5), two=True)
        strip(k, (0, h + .1, c + .1), (L + .3, .16, .16), neonc); k.pop()
def tower(i, det=0):
    k = Kit()
    if i == 0: # stepped slab with light fins
        podium(k, 26, 22, '#454f5b', CY); y = 5.2
        for (w, d, h) in ((22, 18, 33), (18, 15, 24), (12, 11, 15)): facade(k, rect(w, d), y, y + h); y += h; slab(k, rect(w + .8, d + .8), y, y + .9, '#59636f'); [strip(k, (sx * (w / 2 + .1), y - h / 2, sz * (d / 2 + .1)), (.28, h, .28), CY) for sx in (-1, 1) for sz in (-1, 1)]; y += .9
        roofkit(k, y, 12, 11); k.mat('metal', '#aab4bc'); k.cyl((0, y, 0), (0, y + 16, 0), .35, .08, 6); k.mat('white', '#ff3b30', em=8, flags=NIGHT); k.sphere((0, y + 16, 0), .4, 6, 4)
    elif i == 1: # round tower with glowing rings
        podium(k, 24, 24, '#4e4a5c', MG); c = lambda r, n=20: [(r * math.sin(a), r * math.cos(a)) for a in (6.283 * j / n for j in range(n))]; y = 5.2
        for f in range(4): facade(k, c(9.6 - f * .5), y, y + 12); y += 12; slab(k, c(10.3 - f * .5), y, y + .8, '#6b6480'); neon(k, [(x, y + .4, z) for x, z in c(10.45 - f * .5) + c(10.45 - f * .5)[:1]], .15, MG if f % 2 else VI); y += .8
        k.mat('metal', '#8b96a0', rough=.8); k.lathe([(8.2, 0), (8, 1.5), (6, 4), (3, 5.6), (.1, 6)], 20, (0, y, 0)); k.cyl((0, y + 5, 0), (0, y + 13, 0), .3, .06, 6)
    elif i == 2: # twisted tower
        podium(k, 24, 24, '#3d4c56', LM); n = 30; H = 93; rings = []; 
        for j in range(n + 1): t = j / n; a = t * 1.7; w = 9.2 - 2.4 * t; rings.append([(x * math.cos(a) - z * math.sin(a), 5.2 + H * t, x * math.sin(a) + z * math.cos(a)) for x, z in ((-w, w), (0, w), (w, w), (w, 0), (w, -w), (0, -w), (-w, -w), (-w, 0))])
        k.mat('window', '#8fa6b4', 24, em=1.7, flags=NIGHT, rough=.7); k.loft(rings, (False, True), uvs=1) if False else k.add([p for r in rings for p in r], [(j * 8 + q, j * 8 + (q + 1) % 8, (j + 1) * 8 + (q + 1) % 8, (j + 1) * 8 + q) for j in range(n) for q in range(8)] + [tuple(n * 8 + q for q in range(8))], [[(q * 3 / 8, -j / 8), ((q + 1) * 3 / 8, -j / 8), ((q + 1) * 3 / 8, -(j + 1) / 8), (q * 3 / 8, -(j + 1) / 8)] for j in range(n) for q in range(8)] + [None])
        for q in (0, 2, 4, 6): neon(k, [V(r[q]) * 1.0 + V(r[q][0], 0, r[q][2]).normalized() * .15 for r in rings[::1 if det < 1 else 3]], .2, LM if q % 4 else CY)
        k.mat('metal', '#9aa6ae'); k.cyl((0, 98, 0), (0, 112, 0), .4, .06, 6)
    elif i == 3: # twin blocks and a skybridge
        podium(k, 36, 18, '#544a48', AM)
        for sx, h in ((-1, 48), (1, 36)): facade(k, rect(12, 14, sx * 11), 5.2, 5.2 + h, '#a0958a'); slab(k, rect(12.8, 14.8, sx * 11), 5.2 + h, 6.4 + h, '#6d625c'); k.push(at(sx * 11, 6.4 + h, 0)); roofkit(k, 0, 11, 13, 3); k.pop(); strip(k, (sx * 11, 5.2 + h, 7.5), (12.8, .3, .2), AM); strip(k, (sx * 5 - sx * .1, 5.2 + h / 2, 7.1), (.25, h, .25), AM)
        k.mat('glass', '#7fd8ff', em=1.6, flags=NIGHT, rough=.5); k.box((0, 30, 0), (10.4, 3.4, 5)); slab(k, rect(10.4, 5.6), 31.7, 32.3); slab(k, rect(10.4, 5.6), 27.6, 28.3)
    elif i == 4: # wedge with a slanted, lit crown
        podium(k, 24, 20, '#3f4650', VI); w, d, h0, h1 = 20, 16, 62, 82; facade(k, rect(w, d), 5.2, h0, '#8290a6'); k.mat('window', '#8290a6', 24, em=1.7, flags=NIGHT, rough=.8); X, Z = w / 2, d / 2; A = [(-X, h0, Z), (X, h0, Z), (X, h0, -Z), (-X, h0, -Z)]; B = [(-X, h1, Z), (-X, h1, -Z)]; k.add([A[0], A[1], B[0]], [(0, 1, 2)], [[(0, 0), (.83, 0), (0, -.83)]]); k.add([A[2], A[3], B[1]], [(0, 1, 2)], [[(0, 0), (.83, 0), (.83, -.83)]]); k.quad(A[3], A[0], B[0], B[1], uv=((0, 0), (.66, 0), (.66, -.83), (0, -.83))); k.mat('glass', '#33475a', rough=.4); k.quad(A[1], A[2], B[1], B[0])
        for z in (Z, -Z): neon(k, [(-X, h1, z), (X, h0, z)], .25, VI); neon(k, [(-X, 5.2, z), (-X, h1, z)], .2, VI); neon(k, [(X, 5.2, z), (X, h0, z)], .2, VI)
        neon(k, [(-X, h1, Z), (-X, h1, -Z)], .25, VI); k.mat('metal', '#9aa6ae'); k.cyl((-X + 1.5, h1 - 2, 0), (-X + 1.5, h1 + 18, 0), .3, .05, 6)
    else: # old brick block with a water tank and fire escapes
        slab(k, rect(20, 14), -1, 4.4, '#5b4c46'); k.mat('brick', '#c98a70', 2.6); k.box((0, 14.4, 0), (20, 20, 14)); 
        for r in range(4): r is not None and windows(k, (0, 7.4 + r * 4.4, 7), (1, 0, 0), 1.7, 2.2, 6, 1, 3.1, 1, 1.5, ('#ffd08a', '#8fd0ff', '#ffe3b0', '#ff9a6a')[r], NIGHT, frame='#d8c9b4'); det < 1 and windows(k, (0, 7.4 + r * 4.4, -7), (-1, 0, 0), 1.7, 2.2, 6, 1, 3.1, 1, 1.5, '#ffd9a0', NIGHT, frame='#d8c9b4'); det < 1 and [windows(k, (sx * 10, 7.4 + r * 4.4, 0), (0, 0, -sx), 1.7, 2.2, 4, 1, 3.1, 1, 1.5, '#9fd8ff', NIGHT, frame='#d8c9b4') for sx in (-1, 1)]
        slab(k, rect(21, 15), 24.4, 25.4, '#8a7466'); roofkit(k, 25.4, 20, 14); 
        if det < 1: k.mat('metal', '#39434a', rough=1.3); [k.box((7.2, 5.6 + r * 4.4, 7.7), (4, .08, 1.2)) for r in range(4)]; [rail(k, [(5.2, 5.6 + r * 4.4, 8.2), (9.2, 5.6 + r * 4.4, 8.2)], 1, 1, .02, 2, 3, '#39434a') for r in range(4)]; [k.cyl((5.6, 5.6 + r * 4.4, 7.8), (8.8, 10 + r * 4.4, 7.8), .06, n=4) for r in range(3)]
        for j in range(5): x = -8 + j * 4; k.mat('glass', ('#ffcf87', '#9be4ff', '#ff9ccb')[j % 3], em=1.3, flags=NIGHT, rough=.5); k.quad((x - 1.6, .4, 7.06), (x + 1.6, .4, 7.06), (x + 1.6, 3.4, 7.06), (x - 1.6, 3.4, 7.06)); k.mat('fabric', (ORANGE, TEAL, CREAM)[j % 3], 1); k.quad((x - 1.7, 4.2, 7.1), (x + 1.7, 4.2, 7.1), (x + 1.7, 3.6, 8.6), (x - 1.7, 3.6, 8.6), two=True)
    return k
for i in range(6): a, b = tower(i), tower(i, 1); P.add(f'tower-{i}', [(a, a.styles, 1), (b, b.styles, .5), (b, b.styles, .16)], [5, 14, 200], rays=12)
# --- signs: letter faces on a dark frame, tubes around it
def sign(txt, tint, tint2, size=3, vertical=False, shape=None):
    k = Kit(); n = len(txt); W, H = (size * 1.5, n * size * 1.12 + size * .5) if vertical else (n * size * .78 + size, size * 1.7); k.mat('paint', '#1d1b2c', rough=1); k.box((0, 0, -.14), (W, H, .24), .06); k.mat('metal', '#59636c', rough=1.2)
    [k.cyl((sx * W * .3, sy * H * .3, -.2), (sx * W * .3, sy * H * .3, -1.2), .08, n=5) for sx in (-1, 1) for sy in (-1, 1)]; e = .16; neon(k, [(-W / 2 + e, -H / 2 + e, .06), (W / 2 - e, -H / 2 + e, .06), (W / 2 - e, H / 2 - e, .06), (-W / 2 + e, H / 2 - e, .06), (-W / 2 + e, -H / 2 + e, .06)], .07, tint2); k.mat('white', tint, em=5, flags=NIGHT, rough=.6)
    if vertical: [k.text(c, size, .14, Matrix.Translation((0, (n - 1) / 2 * size * 1.12 - i * size * 1.12, .08))) for i, c in enumerate(txt)]
    else: k.text(txt, size, .14, Matrix.Translation((0, 0, .08)))
    return k
for i, (t, a, b, s, v) in enumerate((('MIDNIGHT TIDE', MG, CY, 3.2, 0), ('KOI', AM, MG, 3.4, 1), ('SALT CLUB', CY, VI, 2.6, 0), ('HOTEL', MG, AM, 2.6, 1), ('NOODLES', LM, MG, 2.2, 0), ('ARCADE', VI, CY, 2.6, 1))): P.simple(f'neon-sign-{i}', sign(t, a, b, s, v), (1, .5), dist=[16, 200], rays=0)
def fish():
    k = Kit(); pts = [(4.2 * math.cos(t) + 1.0, 2.1 * math.sin(t) * (1 if math.cos(t) > -.8 else .8), 0) for t in (math.pi * .93 - i * math.pi * 1.86 / 26 for i in range(27))]; neon(k, pts, .14, MG); neon(k, [pts[0], (-5.6, 2.3, 0), (-4.8, 0, 0), (-5.6, -2.3, 0), pts[-1]], .14, MG); neon(k, [(2.6, .5, 0), (3.0, .8, 0), (3.3, .4, 0), (2.9, .2, 0), (2.6, .5, 0)], .1, CY)
    for i in range(3): x = -1.6 + i * 1.5; neon(k, [(x + .5, 1.3, 0), (x - .2, .6, 0), (x - .3, -.4, 0), (x + .5, -1.2, 0)], .1, AM)
    for i in range(2): neon(k, [(-6 + j * .6, -3.4 - i * .8 + .35 * math.sin(j * 1.2), 0) for j in range(21)], .12, CY)
    k.mat('metal', '#59636c', rough=1.3); [k.cyl((x, -6.5, -.3), (x, 2.4, -.3), .12, n=6) for x in (-3, 3)]; [k.cyl((-5.8, y, -.3), (5.6, y, -.3), .06, n=5) for y in (-3.6, 0, 1.8)]; return k
P.simple('neon-fish', fish(), (1, .4), dist=[16, 200], rays=0)
def billboard():
    k = Kit(); k.mat('metal', '#4b555d', rough=1.3); [k.cyl((x, 0, 0), (x, 5, 0), .22, n=6) for x in (-4.5, 4.5)]; [k.cyl((x, 0, -2.4), (x, 5, 0), .12, n=5) for x in (-4.5, 4.5)]; k.mat('paint', '#22252e'); k.box((0, 7.6, 0), (14, 6, .5), .08); k.mat('white', '#0f3b4c', em=1.6, flags=NIGHT); k.box((0, 7.6, .28), (13.4, 5.4, .06)); k.mat('white', ORANGE, em=2.2, flags=NIGHT)
    for i in range(3): k.mat('white', (ORANGE, YELLOW, CREAM)[i], em=2.4, flags=NIGHT); k.grid([[(-6.6 + 13.2 * j / 20, 5.3 + i * .5 + d + .9 * math.sin(j * .5 + i * .3) * (.5 + j / 26), .34 + i * .01) for j in range(21)] for d in (0, .34)])
    k.mat('white', CREAM, em=3, flags=NIGHT); k.text('RIPTIDE', 2.5, .1, Matrix.Translation((0, 8.9, .36))); return k
P.simple('billboard', billboard(), (1, .4), dist=[14, 200])
# --- working port
def container():
    k = Kit(); L, H, W = 12.19, 2.59, 2.44; k.mat('corrugated', '#ffffff', 1.6, rough=.9); k.box((0, H / 2, W / 2 - .05), (L - .3, H - .3, .06)); k.box((0, H / 2, -W / 2 + .05), (L - .3, H - .3, .06)); k.box((0, H - .06, 0), (L - .1, .08, W - .1)); k.mat('paint', '#e6e6e6', rough=1.1)
    [k.box((sx * (L / 2 - .08), H / 2, sz * (W / 2 - .08)), (.16, H, .16)) for sx in (-1, 1) for sz in (-1, 1)]; [k.box((0, y, sz * (W / 2 - .06)), (L - .3, .16, .12)) for y in (.08, H - .08) for sz in (-1, 1)]; k.box((-L / 2 + .06, H / 2, 0), (.08, H - .1, W - .3)); k.box((L / 2 - .08, H / 2, 0), (.06, H - .2, W - .3)); k.mat('metal', '#c4ccd2', rough=1.2, flags=NOTINT); [k.cyl((L / 2 - .02, .15, z), (L / 2 - .02, H - .15, z), .03, n=4) for z in (-.8, -.3, .3, .8)]; k.mat('white', CREAM, flags=NOTINT); [k.box((-3.4 + (0 if sz > 0 else 6.8), 1.75, sz * (W / 2 + .005)), (3.2, .3, .01)) for sz in (-1, 1)]; return k
kb = Kit(); kb.mat('corrugated', '#ffffff', 1.6); kb.box((0, 1.295, 0), (12.19, 2.59, 2.44)); ka = container(); P.add('container', [(ka, ka.styles, 1), (kb, kb.styles, 1)], [9, 200])
def crane():
    k = Kit(); T = '#f2f5f0'; O = ORANGE; bx = lambda c, s, t: (k.mat('paint', t, rough=1), k.box(c, s, .1))
    for z in (-8, 8):
        for x in (-7, 9): bx((x, 15, z), (1.3, 30, 1.3), T); k.mat('paint', '#30383e', rough=1.4); k.box((x, .6, z), (3.6, 1.2, 1.4), .15)
        bx((1, 8, z), (15, 1, .9), O); bx((1, 29.4, z), (17.4, 1.4, 1.1), T); k.mat('paint', O); k.cyl((-7, 8, z), (9, 28, z), .34, n=6)
    for x in (-7, 9): bx((x, 29.4, 0), (1.2, 1.4, 17), T)
    for z in (-3, 3): bx((-9, 31.4, z), (74, 1.6, .9), T); [bx((x, 31.4, 0), (.4, .6, 6), O) for x in range(-44, 28, 6)] if z > 0 else None
    for z in (-3, 3): bx((-7, 38, z), (.9, 13, .9), O); k.mat('metal', '#5a646c'); k.cyl((-7, 44, z), (-43, 32, z), .14, n=5); k.cyl((-7, 44, z), (-25, 32, z), .14, n=5); k.cyl((-7, 44, z), (25, 32, z), .14, n=5)
    bx((-7, 44, 0), (1.2, 1.2, 7.4), O); bx((18, 34.2, 0), (11, 4, 6), T); bx((-20, 29.6, 0), (3, 2.2, 2.8), O); k.mat('glass', '#7fc8e8', em=.8, flags=NIGHT); k.box((-20, 28, 0), (2.4, 1.6, 2.4), .1); k.mat('metal', '#5a646c'); [k.cyl((-27 + sx * 1.4, 30.6, sz * .9), (-27 + sx * 1.4, 15, sz * .9), .05, n=4) for sx in (-1, 1) for sz in (-1, 1)]; bx((-27, 14.8, 0), (6, .5, 2.3), YELLOW)
    k.mat('white', '#ff3b30', em=8, flags=NIGHT); [k.sphere(p, .45, 6, 4) for p in ((-45.6, 32.7, 0), (-7, 45.2, 0), (27.6, 32.7, 0))]; k.mat('white', '#fff1cf', em=6, flags=NIGHT); [k.box((x, 28.5, sz * 8.6), (1.4, .3, .6)) for x in (-5, 1, 7) for sz in (-1, 1)]; return k
P.simple('crane', crane(), (1, .5, .2), dist=[5, 14, 200], rays=12)
def warehouse():
    k = Kit(); W, D, H = 30, 18, 7.5; k.mat('corrugated', '#5f8f9c', 3); k.box((0, H / 2 - .5, 0), (W, H + 1, D)); k.mat('corrugated', '#c8cfd2', 3)
    for s in (-1, 1): k.push(Matrix.Translation((0, H + 1.4, s * D / 4)) @ rotX(s * .3)); k.box((0, 0, 0), (W + 1, .16, D / 2 + 1.1)); k.pop()
    k.mat('corrugated', '#5f8f9c', 3); [k.add([(sx * W / 2, H, D / 2), (sx * W / 2, H, -D / 2), (sx * W / 2, H + 2.7, 0)], [(0, 1, 2) if sx > 0 else (2, 1, 0)]) for sx in (-1, 1)]
    for i in range(4): x = -10.5 + i * 7; k.mat('corrugated', (ORANGE, YELLOW, ORANGE, CREAM)[i], 2.4); k.box((x, 2.4, D / 2 + .05), (5, 4.8, .12)); k.mat('white', '#fff1cf', em=5, flags=NIGHT); k.box((x, 5.6, D / 2 + .5), (.9, .16, .4)); k.mat('white', CREAM); k.text(str(i + 4), 1.7, .03, Matrix.Translation((x, 3.2, D / 2 + .13)))
    k.mat('metal', '#8b969d', rough=1.3); [k.cyl((x, H + 2.4, 0), (x, H + 4, 0), .5, n=8) for x in (-9, 0, 9)]; return k
P.simple('warehouse', warehouse(), (1, .5), dist=[6, 200])
def terminal():
    k = Kit(); n = 14; f = lambda t: 5.4 + 4.6 * math.sin(math.pi * (.18 + .74 * t)); L = 34; k.mat('paint', '#f4f1e6', 4, rough=.9)
    for dy, fl in ((0, 0), (-.35, 1)): k.grid([[(-L / 2 + L * j / 8, f(i / n) + dy, 11 - 22 * i / n) for j in range(9)][::-1 if fl else 1] for i in range(n + 1)])
    [k.grid([[(sx * L / 2, f(i / n) + dy, 11 - 22 * i / n) for dy in ((-.35, 0) if sx < 0 else (0, -.35))] for i in range(n + 1)]) for sx in (-1, 1)]; k.grid([[(x, f(e) + dy, 11 - 22 * e) for x in ((-L / 2, L / 2) if e else (L / 2, -L / 2))] for e in (0,) for dy in (0, -.35)]); k.mat('glass', '#9be4ff', em=1.0, flags=NIGHT, rough=.5); k.box((0, 3.2, -1), (L - 5, 6.4, 13)); k.mat('metal', '#dfe5e8'); [k.cyl((x, 0, z), (x, 7.6, z * .96), .18, n=8) for x in (-15, -7.5, 0, 7.5, 15) for z in (9, -9)]; [k.box((x, 3.2, 5.55), (.12, 6.4, .12)) for x in range(-14, 15, 2)]; [k.box((0, y, 5.55), (29, .12, .12)) for y in (2.2, 4.4)]
    k.mat('white', CY, em=5, flags=NIGHT); k.text('FERRY', 2.6, .3, Matrix.Translation((0, 9.2, 10.4))); neon(k, [(-L / 2, f(0) + .1, 11.1), (L / 2, f(0) + .1, 11.1)], .1, MG); return k
P.simple('ferry-terminal', terminal(), (1, .5), dist=[6, 200])
def streetlamp():
    k = Kit(); k.mat('metal', '#3a4650', rough=1.2); k.lathe([(.26, 0), (.24, .3), (.1, .5), (.075, 6)], 8, caps=(True, True)); k.tube([(0, 6, 0), (0, 6.6, -.25), (0, 6.9, -.9), (0, 6.9, -1.8)], .06, 6); k.box((0, 6.86, -2), (.34, .14, .9), .04); k.mat('white', '#ffe9c2', em=9, flags=NIGHT); k.box((0, 6.77, -2.05), (.26, .04, .7)); return k
P.simple('streetlamp', streetlamp(), (1, .4), dist=[16, 70])
def bollards():
    k = Kit(); k.mat('concrete', '#c7ccc9', 3); k.box((0, .12, 0), (12, .5, .7), .06); k.mat('paint', '#ffc531', rough=1.3); [k.lathe([(.22, 0), (.17, .3), (.26, .5), (.26, .6)], 8, (x, .36, 0), (False, True)) for x in (-4, 0, 4)]
    for i in range(3): tyre(k, (-4 + i * 4, -.9, .55), .42, .26); 
    return k
P.simple('quay-edge', bollards(), (1, .3), dist=[14, 60])
def lockgate():
    """Half of the harbour lock: a steel caisson 26 m wide that slides into the breakwater. y 0 is 6 m under the sea."""
    k = Kit(); W, H = 26, 14; k.mat('paint', '#2f6f86', 4, rough=.9); k.box((0, H / 2 - .5, 0), (2.6, H + 1, W), .12); k.mat('rust', '#c09a84', 3); k.box((0, 6.2, 0), (2.66, 1.4, W - .1))
    for sx in (-1, 1):
        k.mat('paint', '#3f86a0', 4, rough=.9); [k.box((sx * 1.45, 8.5, -W / 2 + 1 + i * 3), (.4, 10, .42), .05) for i in range(9)]; [k.box((sx * 1.5, y, 0), (.5, .5, W - .4), .06) for y in (7.6, 10.6)]
        for i in range(13):
            z = -W / 2 + 1 + i * 2; k.mat('paint', '#ffc531' if i % 2 else INK, rough=1); k.add([(sx * 1.36, 13.0, z + 1), (sx * 1.36, 13.0, z - 1), (sx * 1.36, 11.8, z - 2), (sx * 1.36, 11.8, z)], [(0, 1, 2, 3) if sx > 0 else (3, 2, 1, 0)]) if i else None
        k.mat('white', '#ff3b30', em=6, flags=NIGHT); [k.sphere((sx * 1.6, 13.4, z), .22, 6, 4) for z in (-10, -3, 4, 11)]; k.mat('white', CREAM); k.push(Matrix.Translation((sx * 1.74, 9.2, 0)) @ rotY(-sx * math.pi / 2)); k.text('NEON HARBOUR', 1.7, .06); k.pop()
    k.mat('metal', '#a8b2b8', rough=1.1); k.box((0, H + .08, 0), (3.2, .16, W)); [rail(k, [(sx * 1.5, H + .16, -W / 2), (sx * 1.5, H + .16, W / 2)], 1.05, 2, .035, 2, 5, '#ffc531') for sx in (-1, 1)]; k.mat('white', AM, em=7, flags=NIGHT); k.lathe([(.3, 0), (.3, .5), (.05, .6)], 8, (0, H + 1.2, -W / 2 + .6), (True, True)); k.mat('metal', '#5a646c'); k.cyl((0, H, -W / 2 + .6), (0, H + 1.2, -W / 2 + .6), .1, n=6); return k
P.simple('gate-neon', lockgate(), (1, .4, .15), dist=[5, 16, 90])
def gatehouse():
    k = Kit(); k.mat('concrete', '#9aa4a8', 4); k.box((0, 2, 0), (9, 18, 9), .3); k.mat('concrete', '#7d878c', 4); k.box((0, 11.4, 0), (10.4, .9, 10.4), .15); k.mat('glass', '#9be4ff', em=1.6, flags=NIGHT, rough=.5); k.box((0, 13.4, 0), (7.4, 3.2, 7.4), .1); k.mat('paint', ORANGE); k.box((0, 15.4, 0), (9, .8, 9), .2); k.mat('metal', '#aab4bc'); k.cyl((0, 15.6, 0), (0, 23, 0), .16, .05, 6); k.mat('white', '#ff3b30', em=8, flags=NIGHT); k.sphere((0, 23, 0), .3, 6, 4)
    for a in range(4): k.push(rotY(a * math.pi / 2)); strip(k, (0, 10.8, 4.6), (8.6, .22, .16), CY); k.mat('metal', '#5a646c', rough=1.4); [k.box((2.8, 1 + i * .5, 4.62), (.7, .06, .1)) for i in range(18)]; k.pop()
    return k
P.simple('gatehouse', gatehouse(), (1, .4), dist=[8, 200])
def wavewall(tint):
    """12 m of the wall on top of the breakwater: flared on both sides to throw waves back, a light line under the lip."""
    k = Kit(); X = 6.1; sec = [(-1.8, -.62), (1.15, -.5), (1.7, -.85), (1.95, -.85), (1.95, .85), (1.7, .85), (1.15, .5), (-1.8, .62)]; k.mat('concrete', '#8b959a', 4); k.loft([[(x, y, z) for y, z in sec] for x in (-X, X)]); k.mat('concrete', '#6d777d', 3)
    for sz in (-1, 1): [k.box((x, .1, sz * .66), (.42, 2.5, .34), .05, .8) for x in (-4, 0, 4)]; strip(k, (0, 1.22, sz * .66), (2 * X, .2, .16), tint, 6.5)
    k.mat('metal', '#a8b2b8', rough=1.1); rail(k, [(-X, 1.95, 0), (X, 1.95, 0)], 1.0, 2, .035, 2, 5, '#ffc531'); return k
for i, c in enumerate((CY, MG)): P.simple('wave-wall-%d' % i, wavewall(c), (1, .35, .12), dist=[14, 60, 260])
def mast():
    """Harbour light: 12 m, a lamp to each side, bright enough to count from the other end of the port."""
    k = Kit(); k.mat('concrete', '#97a1a5', 3); k.box((0, .2, 0), (1.5, 1.6, 1.5), .1); k.mat('metal', '#4a565e', rough=1.1); k.lathe([(.3, 1), (.22, 1.4), (.11, 12)], 8, caps=(True, True)); k.tube([(0, 11.7, -2.1), (0, 12.1, -1.1), (0, 12.2, 0), (0, 12.1, 1.1), (0, 11.7, 2.1)], .07, 6); [k.box((0, y, 0), (.5, .05, .5)) for y in (4, 8)]
    for sz in (-1, 1): k.mat('metal', '#39444b'); k.box((0, 11.78, sz * 2.4), (1.7, .16, .8), .05); k.mat('white', '#ffb866', em=10, flags=NIGHT); k.box((0, 11.6, sz * 2.4), (1.6, .24, .7))
    k.mat('white', '#ff3b30', em=8, flags=NIGHT); k.sphere((0, 12.6, 0), .2, 6, 4); return k
P.simple('harbour-mast', mast(), (1, .4), dist=[12, 90]); P.save()
