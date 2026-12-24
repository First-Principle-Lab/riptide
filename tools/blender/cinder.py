"""Cinder Island: lava that runs from the rim to the sea, basalt columns, vents, the observatory and the lava dam."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from parts import *; from ground import ground
P = Pack('cinder'); R = rand(21); HOT = '#ff8a4a'
def ribbon(pts, w0, w1, em=1.75, lift=.55, m=9, step=2.0):
    """Lava lying on the terrain along a smoothed path; w0, w1: widths at the top and at the sea."""
    P2 = [V(pts[0][0], 0, pts[0][1])]
    for a, b in zip(pts, pts[1:]):
        a, b = V(a[0], 0, a[1]), V(b[0], 0, b[1]); n = max(1, round((b - a).length / step)); P2 += [a.lerp(b, i / n) for i in range(1, n + 1)]
    for _ in range(6): P2 = [P2[0]] + [(P2[i - 1] + P2[i] * 2 + P2[i + 1]) / 4 for i in range(1, len(P2) - 1)] + [P2[-1]]
    k = Kit(); k.mat('lava', HOT, 6, em=em, rough=.9); rows = []; uvs = []; run = 0; N = len(P2)
    for i, p in enumerate(P2):
        t = (P2[min(i + 1, N - 1)] - P2[max(i - 1, 0)]).normalized(); s = V(-t.z, 0, t.x); f = i / (N - 1); w = (w0 + (w1 - w0) * f) * (1 + .28 * math.sin(i * .31) + .15 * math.sin(i * .83 + 1)); q = [p + s * (w / 2 * (2 * j / (m - 1) - 1)) for j in range(m)]; h = [ground(a.x, a.z) for a in q]; row = [(a.x, h[j] + lift * (1.0 - 1.9 * abs(2 * j / (m - 1) - 1) ** 3) , a.z) for j, a in enumerate(q)]; i and (run := run + (V(row[m // 2]) - V(rows[-1][m // 2])).length); rows.append(row); uvs.append([(w * j / (m - 1) / 6, run / 7) for j in range(m)])
    k.grid(rows, uvs); return k
def descend(x, z, tx, tz, wob=0):
    """Walk downhill from the rim, pulled gently towards the mouth."""
    p = [(x, z)]; vx = vz = 0
    for i in range(400):
        e = 5; gx, gz = ground(x - e, z) - ground(x + e, z), ground(x, z - e) - ground(x, z + e); g = math.hypot(gx, gz) + 1e-6; d = math.hypot(tx - x, tz - z); 
        if d < 7: break
        vx = .7 * vx + .3 * (gx / g * .55 + (tx - x) / d * .8); vz = .7 * vz + .3 * (gz / g * .55 + (tz - z) / d * .8); n = math.hypot(vx, vz); x += vx / n * 4; z += vz / n * 4; p.append((x, z))
    dx, dz = tx - 1800, tz + 500; d = math.hypot(dx, dz); return p + [(tx, tz), (tx + dx / d * 16, tz + dz / d * 16)]
SEA = [(1899, -232), (1996, -701), (1629, -271)]
for i, (tx, tz) in enumerate(SEA): a = math.atan2(tz + 500, tx - 1800); r = 90; k = ribbon(descend(1800 + r * math.cos(a), -500 + r * math.sin(a), tx, tz), 5, 15); P.add(f'lava-{i}', [(k, k.styles, 1), (k, k.styles, .3)], [5, 100], rays=0)
for i, a in enumerate((.9, 2.35, -1.9)): k = ribbon([(1800 + r * math.cos(a), -500 + r * math.sin(a)) for r in (92, 84, 78, 74, 70, 66, 62)], 3, 6, 2.0, .8, 7, .7); P.add(f'lavafall-{i}', [(k, k.styles, 1), (k, k.styles, .4)], [6, 100], rays=0)
def columns(seed, n, r, h):
    k = Kit(); Q = rand(seed); used = []; s = 1.05
    for i in range(n * 6):
        if len(used) >= n: break
        a, d = Q.random() * 6.28, math.sqrt(Q.random()) * r; gx = round(d * math.cos(a) / (s * 1.5)); gz = round(d * math.sin(a) / (s * 1.74) - (gx % 2) / 2); 
        if (gx, gz) in used: continue
        used.append((gx, gz)); x = gx * s * 1.5; z = (gz + (gx % 2) / 2) * s * 1.74; H = h * (1 - .75 * (math.hypot(x, z) / r) ** 1.4) * Q.uniform(.72, 1.15); k.mat('basalt', ('#ffffff', '#e4dedb', '#d2ccca')[i % 3], 3); hexa = [(math.cos(j * math.pi / 3) * s * .985, math.sin(j * math.pi / 3) * s * .985) for j in range(6)]; tl = Q.uniform(-.12, .12); k.loft([[(x + X, y + (X * tl if y > 0 else 0), z - Z) for X, Z in hexa] for y in (-3, H)])
    return k
for i, (n, r, h) in enumerate(((46, 8, 15), (30, 6, 7.5), (60, 11, 21))): P.simple(f'columns-{i}', columns(30 + i, n, r, h), (1, .6), dist=[14, 90], rays=12)
def vent():
    k = Kit(); k.mat('basalt', '#d8cfc9', 3); r = [(3.4, -1), (2.6, .5), (1.6, 1.5), (1.05, 2.1), (.8, 2.0), (.62, 1.0)]; k.loft([[(q * (1 + .12 * math.sin(j * 2.1 + i)) * math.cos(t), y + .12 * math.sin(j * 1.7), -q * (1 + .12 * math.cos(j * 1.3 + i)) * math.sin(t)) for j, t in ((j, 6.283 * j / 13) for j in range(13))] for i, (q, y) in enumerate(r)], (False, False)); k.mat('lava', HOT, 1.6, em=2.4); k.lathe([(.7, 0), (.05, .06)], 12, (0, 1.2, 0)); [k.kit(lump(50 + j, .7, .5, .6, 'basalt', '#cfc6c0', 2), at(3.0 * math.cos(j * 1.9), .1, 3.0 * math.sin(j * 1.9))) for j in range(4)]; return k
P.simple('vent', vent(), (1, .4), dist=[14, 90])
def bomb(s): k = lump(s, 1.2, 1.0, 1.1, 'lava', '#e0805a', 3, .4, scale=3.2, em=1.5); k.kit(lump(s + 9, 1.24, .98, 1.06, 'basalt', '#d8d0cc', 3, .62)); return k
P.simple('lava-bomb', bomb(61), (1, .3, .1), dist=[12, 40, 160])
def arch():
    k = Kit(); n = 22; m = 10; rows = []
    for i in range(n + 1): t = i / n; a = math.pi * t; cx, cy = -19 * math.cos(a), 21 * math.sin(a) - 5; r = 5.4 - 2.2 * max(0, math.sin(a)) ** .8; rows.append([(cx + (r * math.cos(b) * (1 + .3 * mn.noise(V(i * .4, j * .9, 3)))) * -math.cos(a), cy + (r * math.cos(b) * (1 + .3 * mn.noise(V(i * .4, j * .9, 3)))) * math.sin(a), r * 1.15 * math.sin(b) * (1 + .3 * mn.noise(V(i * .4, j * .9, 7)))) for j, b in ((j, 6.283 * j / m) for j in range(m))])
    k.mat('basalt', '#e6dedb', 6); k.loft(rows, (True, True)); return k
P.simple('basalt-arch', arch(), (1, .5), dist=[10, 120], smooth=34)
def dam():
    """Cooled lava across the only way in. 68 m along z, 11 m clear of the sea; y 0 is 7 m under it."""
    k = Kit(); nz, m = 44, 13; 
    for name, tint, em, g, sd in (('lava', '#e8845c', 1.7, 0, 3), ('basalt', '#d8d0cc', 0, .55, 9)):
        rows = []
        for i in range(nz + 1):
            z = -34 + 68 * i / nz; e = min(1, (i + .6) / 5, (nz - i + .6) / 5) ** .5; top = (16.5 + 2.6 * mn.noise(V(z * .13, sd, 0)) + (3.0 * mn.noise(V(z * .37, sd, 5)) - .8 if g else 0)) * e; rows.append([((9.6 - 5.6 * max(0, 1 - abs(c)) ** .8) * (1 if c > 0 else -1) * (1 + .22 * mn.noise(V(z * .2, c * 3, sd))) + (.9 * mn.noise(V(z * .5, c * 5, sd + 2)) - g * .4 if g else 0), top * max(0, 1 - abs(c) ** 1.7) * (1 + .1 * mn.noise(V(z * .4, c * 6, sd))) - .3, z + 1.1 * mn.noise(V(z * .3, c * 4, sd + 5))) for c in (2 * j / (m - 1) - 1 + 1e-6 for j in range(m))])
        k.mat(name, tint, 6 if em else 5, em=em); k.grid([r[::-1] for r in rows])
    for i in range(16): k.kit(lump(80 + i, R.uniform(1.6, 3.4), R.uniform(1.6, 3.2), R.uniform(1.6, 3), 'basalt', '#ddd5d0', 2, .55), at(R.choice((-1, 1)) * R.uniform(4, 9), R.uniform(3, 9), R.uniform(-31, 31)))
    return k
P.simple('gate-cinder', dam(), (1, .5, .2), dist=[4, 12, 90], smooth=38)
def observatory():
    k = Kit(); k.mat('metal', '#7d878d', rough=1.2); [k.cyl((8 * math.cos(a), -4, 8 * math.sin(a)), (7 * math.cos(a), 3, 7 * math.sin(a)), .28, n=8) for a in (i * 1.0472 for i in range(6))]; k.mat('concrete', '#c9c3bc', 4); k.cyl((0, 2.8, 0), (0, 3.4, 0), 10, n=24); rail(k, [(9.6 * math.cos(a), 3.4, 9.6 * math.sin(a)) for a in (i * 6.2832 / 20 for i in range(21))], 1.1, 2, .035, 2, 4, ORANGE)
    # geodesic dome: white panels, some glass
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=6.6); [k.mat(*(('glass', '#8fd8ea', None, .5, 0, 1.2, NIGHT) if (f.index * 7) % 5 == 0 else ('paint', '#f3efe6' if f.index % 3 else ORANGE, 2, .9))) and k.add([(v.co.x, v.co.z + 3.6, -v.co.y) for v in f.verts], [(0, 1, 2)]) for f in bm.faces if f.calc_center_median().z > -1.4]; bm.free()
    k.mat('metal', '#dfe5e8', rough=.9); k.lathe([(.3, 0), (.24, 3.4), (.2, 3.5)], 8, (6.6, 3.4, 5.4), (False, True)); k.push(Matrix.Translation((6.6, 7.2, 5.4)) @ rotX(.7) @ rotY(.5)); k.mat('paint', '#f3efe6'); k.lathe([(.05, 0), (.9, .16), (1.5, .55), (1.7, .9)], 14); k.lathe([(1.7, .9), (1.45, .57), (.85, .2), (.05, .04)], 14); k.pop(); k.mat('metal', '#5a646c'); k.cyl((-7, 3.4, -5), (-7, 14, -5), .16, .05, 6); k.mat('white', '#ff3b30', em=8, flags=NIGHT); k.sphere((-7, 14, -5), .26, 6, 4); k.mat('fabric', ORANGE, 1); cloth(k, (-7, 13.2, -5), (1, 0, 0), (0, -1, 0), 2.6, 1.4, ORANGE)
    k.mat('metal', '#8b949a', rough=1.3); [k.box((0, 3.2 - i * .42, 10.4 + i * .5), (2, .08, .5)) for i in range(16)]; [k.cyl((sx, 3.3, 10.2), (sx, -3.4, 18.2), .08, n=5) for sx in (-1, 1)]; return k
P.simple('observatory', observatory(), (1, .4), dist=[9, 120], smooth=20)
def tripod():
    k = Kit(); k.mat('metal', '#c5ccd1'); [k.cyl((.9 * math.cos(a), -.4, .9 * math.sin(a)), (0, 1.6, 0), .04, n=5) for a in (0, 2.09, 4.19)]; k.mat('paint', ORANGE); k.box((0, 1.75, 0), (.6, .4, .4), .05); k.mat('glass', '#29424e'); k.box((0, 1.98, .24), (.7, .03, .5)); k.cyl((0, 1.95, 0), (0, 3.4, 0), .02, n=4); cloth(k, (0, 3.35, 0), (1, 0, 0), (0, -1, 0), .7, .4, YELLOW, 4); return k
P.simple('sensor', tripod(), (1, .4), dist=[16, 90]); P.save()
