"""Sky Circuit: balloons, the airship, the start arch, wind socks and the lattice spire the circuit turns around."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from parts import *
P = Pack('skyrig'); R = rand(55)
def balloon(cols, pat):
    k = Kit(); n, m = 24, 14; Rr = 8.6; prof = [(.9, -10.6), (2.2, -8.6), (4.4, -5.4), (6.6, -2.2), (8.1, .8), (8.6, 3.2), (8.2, 5.8), (6.8, 8.0), (4.4, 9.6), (1.8, 10.3), (.05, 10.45)]
    for j in range(n):
        a0, a1 = 6.2832 * j / n, 6.2832 * (j + 1) / n
        for i in range(len(prof) - 1):
            c = cols[j // 2 % len(cols)] if pat == 0 else cols[(j // 3 + i // 2) % len(cols)] if pat == 1 else cols[min(len(cols) - 1, (i + (j % 4 > 1)) * len(cols) // 10)]; k.mat('fabric', c, 1.4, rough=.75, em=.7 if i < 4 else .45, flags=NIGHT); (r0, y0), (r1, y1) = prof[i], prof[i + 1]; b = 1.012 if j % 2 else 1; k.add([(r0 * math.cos(a0), y0, -r0 * math.sin(a0)), (r0 * math.cos(a1), y0, -r0 * math.sin(a1)), (r1 * math.cos(a1), y1, -r1 * math.sin(a1)), (r1 * math.cos(a0), y1, -r1 * math.sin(a0))], [(0, 1, 2, 3)])
    k.mat('rope', '#c9b48c', .4); [k.cyl((.9 * math.cos(a), -10.6, .9 * math.sin(a)), (.75 * math.cos(a), -13.2, .75 * math.sin(a)), .03, n=4) for a in (.78 + i * 1.5708 for i in range(4))]; k.mat('thatch', '#c98f5a', .7); k.box((0, -13.8, 0), (1.7, 1.2, 1.7), .12); k.mat('fabric', '#5a3a26'); k.box((0, -13.18, 0), (1.84, .16, 1.84), .06); k.mat('metal', '#c9d0d4'); k.cyl((0, -12.2, 0), (0, -11.7, 0), .22, n=8); k.mat('white', '#ffb04a', em=7, flags=NIGHT); k.lathe([(.16, 0), (.24, .4), (.02, 1.3)], 8, (0, -11.7, 0)); [k.push(at(x, -13.3, 0)) or person(k, 'stand', det=2, legs='#2f4858') or k.pop() for x in (-.4, .4)]; return k
for i, (c, p) in enumerate((((ORANGE, CREAM), 0), ((TEAL, YELLOW, CREAM), 1), (('#7a2f8f', PINK, ORANGE, YELLOW), 2))): P.simple(f'balloon-{i}', balloon(c, p), (1, .4, .15), dist=[8, 24, 200], rays=8)
def airship():
    k = Kit(); n = 24; L = 46; f = lambda t: 6.4 * max(0, math.sin(math.pi * t ** .8)) ** .62; Z = [(.004, .02), *((i / 22, f(i / 22)) for i in range(1, 22)), (.998, .02)]
    for j in range(n):
        c = (ORANGE, ORANGE, YELLOW, CREAM, CREAM, TEAL)[(abs(j - n // 2 + (0 if j < n // 2 else 1))) // 2 % 6]; k.mat('fabric', c, 2, rough=.6, em=.35, flags=NIGHT); a0, a1 = 6.2832 * j / n - 1.5708, 6.2832 * (j + 1) / n - 1.5708; k.grid([[(r * math.cos(a), r * math.sin(a), -L / 2 + L * t) for a in (a0, a1)] for t, r in Z])
    k.mat('fabric', TEAL, 2, rough=.8); [k.push(rotZ(a)) or k.add([(.12 * s, y, z) for s in (-1, 1) for y, z in ((2.6, 15), (7.2, 18.5), (7.2, 23.4), (1.2, 21.6))], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3)]) and None or k.pop() for a in (0, 1.5708, 3.1416, -1.5708)]; k.mat('paint', '#f3efe6'); k.box((0, -7.1, -3), (2.6, 2.2, 9), .5); k.mat('glass', '#ffe2a0', em=1.4, flags=NIGHT); [k.box((sx * 1.3, -6.9, -3), (.08, .8, 7.6)) for sx in (-1, 1)]; k.box((0, -6.9, -7.48), (1.8, .8, .08)); k.mat('metal', '#8b969d'); [k.lathe([(.5, -1), (.6, 0), (.3, 1.4)], 9, (sx * 3.4, -5.4, 2)) or k.cyl((sx * 1.2, -6.4, 2), (sx * 3.4, -5.2, 2), .1, n=5) for sx in (-1, 1)]
    k.mat('white', CREAM, em=2.4, flags=NIGHT)
    for sx in (-1, 1): k.push(Matrix.Translation((sx * 6.52, .4, -1)) @ rotY(-sx * math.pi / 2)); k.text('RIPTIDE', 4.6, .1); k.pop()
    return k
P.simple('airship', airship(), (1, .4, .15), dist=[6, 18, 200], rays=8)
def startarch():
    """Spans a 10 m deck. Stands on the deck edges, opening along z."""
    k = Kit(); X = 7.4; pts = [(-X, -1, 0), (-X, 4.6, 0), (-X + .6, 6.2, 0), (-X + 2.4, 7.2, 0), (X - 2.4, 7.2, 0), (X - .6, 6.2, 0), (X, 4.6, 0), (X, -1, 0)]; k.mat('paint', ORANGE, 2); k.tube(pts, .62, 12); k.mat('paint', CREAM); [k.tube([V(pts[a]).lerp(V(pts[a + 1]), t0), V(pts[a]).lerp(V(pts[a + 1]), t1)], .65, 12) for a in (0, 6) for t0, t1 in ((.2, .36), (.62, .78))]; k.mat('paint', INK); k.box((0, 8.6, 0), (10.6, 2.2, .5), .12)
    for z, a in ((.3, 0), (-.3, math.pi)): k.push(rotY(a) @ Matrix.Translation((0, 8.6, .3))); k.mat('white', YELLOW, em=3, flags=NIGHT); k.text('SKY CIRCUIT', 1.45, .06); k.pop()
    for i in range(24): k.mat('paint', INK if i % 2 else CREAM); k.box((-5.52 + i * .48, 7.0 + .24 * (i % 4 > 1), 0), (.48, .24, .72))
    k.mat('white', '#fff1cf', em=7, flags=NIGHT); [k.sphere((x, 9.9, 0), .16, 6, 4) for x in (-5, -2.5, 0, 2.5, 5)]; [cloth(k, (sx * X, 7.2, 0), (0, 0, 1), (0, -1, 0), 2.2, 1.1, TEAL) for sx in (-1, 1)]; return k
P.simple('sky-arch', startarch(), (1, .4), dist=[9, 200])
def spire():
    """A 150 m lattice mast with a beacon; the hub of the circuit."""
    k = Kit(); H = 150; k.mat('concrete', '#cfd3d0', 4); k.lathe([(13, -14), (12, 1), (10.5, 2.2), (6, 2.6)], 20, caps=(False, True)); w = lambda y: .9 + 5.2 * (1 - y / H) ** 1.7; N = 18; Y = [2 + (H - 2) * (1 - (1 - i / N) ** 1.25) for i in range(N + 1)]
    for i in range(N):
        a, b = Y[i], Y[i + 1]; C = [(sx, sz) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; k.mat('paint', ORANGE if i % 4 < 2 else CREAM, 2)
        for q, (sx, sz) in enumerate(C): nx, nz = C[(q + 1) % 4]; k.cyl((sx * w(a), a, sz * w(a)), (sx * w(b), b, sz * w(b)), .3, n=5, caps=(False, False)); k.cyl((sx * w(a), a, sz * w(a)), (nx * w(b), b, nz * w(b)), .13, n=4, caps=(False, False)); k.cyl((nx * w(a), a, nz * w(a)), (sx * w(b), b, sz * w(b)), .13, n=4, caps=(False, False)); k.cyl((sx * w(b), b, sz * w(b)), (nx * w(b), b, nz * w(b)), .15, n=4, caps=(False, False))
    for y, r in ((62, 7.4), (104, 5.6)): k.mat('paint', '#f3efe6', 2); k.lathe([(r * .5, y - 2), (r, y), (r, y + .5), (r * .9, y + .6)], 18); k.mat('glass', '#9be4ff', em=1.8, flags=NIGHT); k.lathe([(r * .86, y + .5), (r * .9, y + 3)], 18); k.mat('paint', ORANGE); k.lathe([(r, y + 3), (r * .96, y + 3.7), (r * .4, y + 4.6), (.4, y + 4.8)], 18); k.mat('white', CY := '#29e6ff', em=5, flags=NIGHT); k.tube([(r * 1.02 * math.cos(t), y + .1, r * 1.02 * math.sin(t)) for t in (6.2832 * j / 24 for j in range(25))], .12, 4)
    k.mat('metal', '#d8dde0'); k.cyl((0, H, 0), (0, H + 14, 0), .5, .1, 7); k.mat('white', '#ff3b30', em=10, flags=NIGHT); [k.sphere((0, y, 0), .8, 8, 5) for y in (H + 1, H + 14)]; k.mat('metal', '#aab4bc'); [k.cyl((w(104) * math.cos(a), 100, w(104) * math.sin(a)), (74 * math.cos(a), -16, 74 * math.sin(a)), .1, n=3, caps=(False, False)) for a in (.78 + i * 1.5708 for i in range(4))]; return k
P.simple('spire', spire(), (1, .5, .2), dist=[4, 10, 200], rays=0)
def sock():
    k = Kit(); k.mat('metal', '#e8eef0'); k.cyl((0, -1, 0), (0, 6, 0), .07, .05, 6); k.mat('fabric', ORANGE, 1, flags=FLAG); n = 8; 
    for i in range(5): k.mat('fabric', ORANGE if i % 2 == 0 else CREAM, 1, flags=FLAG); r0, r1 = .42 - i * .05, .42 - (i + 1) * .05; [k.add([(i * .6, 5.8 + r0 * math.cos(a0), r0 * math.sin(a0)), (i * .6 + .6, 5.8 + r1 * math.cos(a0), r1 * math.sin(a0)), (i * .6 + .6, 5.8 + r1 * math.cos(a1), r1 * math.sin(a1)), (i * .6, 5.8 + r0 * math.cos(a1), r0 * math.sin(a1))], [(0, 1, 2, 3), (3, 2, 1, 0)], [[(i / 5, 0), ((i + 1) / 5, 0), ((i + 1) / 5, 1), (i / 5, 1)]] * 2, [(i / 5, 0, 0), ((i + 1) / 5, 0, 0), ((i + 1) / 5, 0, 0), (i / 5, 0, 0)]) for a0, a1 in ((6.2832 * j / n, 6.2832 * (j + 1) / n) for j in range(n))]
    return k
P.simple('windsock', sock(), (1, .4), dist=[14, 120]); P.save()
