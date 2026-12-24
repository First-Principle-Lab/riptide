"""Storm Shelf: a container ship broken in two, a galleon's ribs, masts, sea stacks, the storm light and bell buoys."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from parts import *; from scanned import stack, rockkit, sc
P = Pack('storm'); R = rand(44)
def box20(k, x, y, z, yaw, tint, tilt=0):
    k.push(at(x, y, z, yaw) @ rotZ(tilt)); k.mat('corrugated', tint, 1.6, rough=1.1); k.box((0, 1.25, 0), (2.44, 2.5, 12), .05); k.mat('rust', '#c9a48e', 2); [k.box((sx * 1.2, 1.25, sz * 5.95), (.14, 2.56, .16)) for sx in (-1, 1) for sz in (-1, 1)]; k.pop()
COL = ('#b8452e', '#2f6f86', '#d8a13a', '#5f7f5a', '#c9c2b4')
def cutface(k, b, s, z, T, dz):
    """What a torn hull shows: decks, frames and plates bent outwards. dz: direction the hole faces."""
    k.mat('rust', '#6b5348', 3); [k.box((0, y, z - dz * 2.2), (b * 1.8, .22, 4.6)) for y in (-T * .35, s * .22, s * .62)]; k.box((0, (s - T) / 2 + .2, z - dz * 4.4), (b * 1.84, s + T * .8, .2)); k.mat('rust', '#a87b63', 2.4)
    for i in range(9): x = -b * .92 + b * 1.84 * i / 8; k.cyl((x, -T * .7, z - dz * .4), (x * 1.02, s, z - dz * .2), .16, n=4)
    for i in range(16):
        a = i / 16 * math.pi * 2; x, y = b * math.cos(a), (s - T * .6) / 2 + (s + T * .6) / 2 * math.sin(a); L = R.uniform(1, 3.2); n = V(math.cos(a), math.sin(a) * .8, 0); t = V(-math.sin(a), math.cos(a), 0) * R.uniform(.8, 1.7); p = V(x, y, z); e = p + V(0, 0, dz * L) + n * R.uniform(-1.2, 1.1); k.add([tuple(p - t), tuple(p + t), tuple(e + t * .2), tuple(e - t * .5)], [(0, 1, 2, 3), (3, 2, 1, 0)])
def bowhalf():
    k = Kit(); b, s = hull(k, 62, 17, 6, 8.5, '#7d3f35', '#5a2a22', '#c9c2b4', bow=1.5, rake=.13, tr=1, n=14, sheer=.3, deck='rust', dtint='#a58a78', rust=True, ts=8); cutface(k, 8.3, 8.6, 31, 6, 1)
    for i, (x, z, l) in enumerate(((-5.2, 4, 2), (-2.6, 4, 3), (0, 4, 1), (2.6, 4, 2), (-5.2, 17, 1), (-2.6, 17, 2), (0, 17, 2), (5.2, 17, 1))): [box20(k, x, s(z) + q * 2.55, z, 0, COL[(i + q * 2) % 5]) for q in range(l)]
    box20(k, 6.4, 8.2, 10, .3, COL[0], -.7); k.mat('rust', '#b9907a', 2); [k.box((sx * 5, s(-14) + .5, -14), (.3, 1, 9)) for sx in (-1, 1)]; k.cyl((0, s(-20), -20), (0, s(-20) + 9, -20), .3, .16, 8); k.cyl((0, s(-20) + 6, -20), (3.6, s(-20) + 8.4, -16), .14, n=6); rail(k, [(-b(-22) * .9, s(-22), -22), (0, s(-29), -34), (b(-22) * .9, s(-22), -22)], 1.1, 2, .05, 2, 4, '#b9a595'); k.mat('white', CREAM); [k.push(Matrix.Translation((sx * (b(-16.5) + .1), 6.3, -16.5)) @ rotY(-sx * (math.pi / 2 + .21))) or k.text('MARIGOLD', 2.2, .05) and None or k.pop() for sx in (-1, 1)]; return k
P.simple('wreck-bow', bowhalf(), (1, .5, .2), dist=[5, 14, 200], rays=12)
def sternhalf():
    k = Kit(); b, s = hull(k, 46, 17, 6, 8.5, '#7d3f35', '#5a2a22', '#c9c2b4', bow=3.2, rake=.05, tr=1, n=12, sheer=.12, deck='rust', dtint='#a58a78', rust=True, ts=8); cutface(k, 8.3, 8.6, 23, 6, 1); y = 8.6; k.mat('paint', '#d9d2c4', 3, rough=1.3)
    for i, (w, d) in enumerate(((13, 11), (12.4, 9.6), (11.6, 8.6), (11, 7.4))): k.mat('rust' if i in (0, 2) else 'paint', '#efe6da', 3, rough=1.3); k.box((0, y + 1.4, -10), (w, 2.8, d), .08); windows(k, (0, y + 1.6, -10 + d / 2), (1, 0, 0), .8, .8, 6, 1, 1.8, 1, .0, '#10181d', 0, frame='#a9998a'); [windows(k, (sx * w / 2, y + 1.6, -10), (0, 0, -sx), .8, .8, 4, 1, 1.9, 1, 0, '#10181d', 0, frame='#a9998a') for sx in (-1, 1)]; y += 2.8
    k.mat('paint', '#d9d2c4', 3); k.box((0, y + 1.3, -9), (16.6, 2.6, 4.6), .1); k.mat('glass', '#131f27'); k.box((0, y + 1.6, -6.66), (15.6, 1.1, .1)); k.mat('rust', ORANGE, 3); k.lathe([(2.0, 0), (1.8, 6), (1.95, 6.2), (1.95, 7), (1.5, 7)], 12, (0, y - 4, -17), (False, True)); k.mat('metal', '#7b6a60', rough=1.4); k.cyl((0, y + 2.6, -9), (0, y + 9, -9), .18, .08, 6); k.cyl((-2.2, y + 6, -9), (2.2, y + 6, -9), .08, n=5); [box20(k, x, s(6) + q * 2.55, 10, 0, COL[(q + int(x)) % 5]) for x in (-5.2, 0, 5.2) for q in range(2 if x else 1)]; return k
P.simple('wreck-stern', sternhalf(), (1, .5, .2), dist=[5, 14, 200], rays=12)
def galleon():
    k = Kit(); L = 36; W = '#8a7358'; k.mat('planks', W, 2); hb = lambda z: 5.2 * ((1 - .28 * (z / 17) ** 2) if z > 0 else max(.04, 1 - abs(z / 17.6) ** 2.3) ** .7); hh = lambda z: 5.2 + 3.4 * (max(0, z) / 18) ** 2 + 2.2 * (max(0, -z) / 18) ** 2
    k.mat('bark', '#7d6a52', 1); k.tube([(0, -2.4, 17), (0, -3, 8), (0, -3, -8), (0, -1.6, -15), (0, 3, -19), (0, 7.2, -20.4)], .55, 7, uv=(2, 2))
    for i in range(19):
        z = -16 + i * 1.8; b, h = hb(z), hh(z)
        for sx in (-1, 1): e = R.uniform(.45, 1) if (i * 7 + sx) % 5 else .3; n = 9; k.tube([(sx * b * math.sin(min(1, t * 1.25) * math.pi / 2) ** .8 * (1 - .12 * max(0, t - .6)), -2.9 + (h + 2.9) * t ** 1.5, z) for t in (e * j / n for j in range(n + 1))], [.26 - .1 * j / n for j in range(n + 1)], 5, uv=(1, 2))
    k.mat('planks', W, 2)
    for sx in (-1, 1):
        for q in range(9):
            y0 = -1.8 + q * .82; a = R.randrange(0, 7); b_ = R.randrange(9, 17) if q > 3 else 17; Z = [-16 + i * 1.8 for i in range(a, b_)]; t = lambda z: min(1, max(0, (y0 + 2.9) / (hh(z) + 2.9))) ** (1 / 1.5); X = [sx * (hb(z) * math.sin(min(1, t(z) * 1.25) * math.pi / 2) ** .8 * (1 - .12 * max(0, t(z) - .6)) + .2) for z in Z]; rows = [[(x, y0 + .34 * (z / 18) ** 2 * 3, z), (x * 1.01, y0 + .74 + .34 * (z / 18) ** 2 * 3, z)] for x, z in zip(X, Z)]; k.grid(rows, two=True, uv=(.4, len(Z)))
    k.box((0, 6.4, 14), (7.4, .3, 7), .05); k.box((0, 3.4, 17.1), (6.6, 6.4, .3), .05); [k.box((sx * 3.5, 5.0, 14.4), (.25, 3, 5.6), .04) for sx in (-1, 1)]; [k.cyl((sx * 3.5, -2, z), (sx * 3.5, 6.4, z), .22, n=6) for sx in (-1, 1) for z in (11.4, 14.2, 17)]; k.box((0, 7.6, 17.3), (7, 2.8, .3), .05); k.mat('glass', '#e0b050', em=.7, flags=NIGHT); [k.box((x, 7.7, 17.5), (1, 1.3, .06)) for x in (-2.2, 0, 2.2)]
    k.mat('bark', '#8d775b', 1)
    for z, h, lean in ((-9, 13, .1), (1, 20, -.12), (11, 9, .3)):
        k.push(Matrix.Translation((0, -2.6, z)) @ rotZ(lean) @ rotX(lean * .4)); k.cyl((0, 0, 0), (0, h, 0), .42, .28, 8, uv=(2, 2)); k.mat('bark', '#8d775b', 1); 
        if h > 10: k.cyl((-4.6, h * .74, .3), (4.6, h * .8, .3), .2, .14, 6); k.mat('fabric', '#cfc5ae', 2, flags=FLAG); n = 8; [k.grid([[(-4.2 + w * i / n + ox, h * .75 + .28 * (i / n) - d * j / 3 * (.6 + .4 * R.random()), .35) for j in range(4)] for i in range(n + 1)], [[(i / n, j / 3) for j in range(4)] for i in range(n + 1)], [[(j / 3 * .8, 0, 0) for j in range(4)] for i in range(n + 1)], two=True) for ox, w, d in ((0, 3, 4.4), (4.4, 3.6, 5.6))]; k.mat('bark', '#8d775b', 1)
        k.pop()
    k.tube([(0, 6.6, -20), (0, 9.5, -27)], [.3, .16], 7); return k
P.simple('galleon', galleon(), (1, .45, .18), dist=[6, 16, 200], rays=12)
def mast():
    k = Kit(); k.push(rotZ(.22) @ rotX(.08)); k.mat('bark', '#8d775b', 1); k.cyl((0, -6, 0), (0, 17, 0), .42, .24, 9, uv=(2, 2)); k.cyl((-4.4, 11.5, .3), (3.8, 12.4, .3), .2, .12, 6); k.mat('planks', '#8a7358', 1.5); k.lathe([(.3, 0), (1.2, .1), (1.4, 1.1)], 10, (0, 14, 0)); k.lathe([(1.36, 1.1), (1.16, .16), (.3, .1)], 10, (0, 14, 0)); k.mat('fabric', '#cfc5ae', 2, flags=FLAG); n = 8; [k.grid([[(-4.1 + ox + w * i / n, 11.6 + .11 * (ox + w * i / n) - d * j / 3 * (.65 + .35 * R.random()), .36) for j in range(4)] for i in range(n + 1)], [[(i / n, j / 3) for j in range(4)] for i in range(n + 1)], [[(j / 3, 0, 0) for j in range(4)] for i in range(n + 1)], two=True) for ox, w, d in ((0, 3.4, 5), (4.3, 3.2, 3.6))]; k.mat('rope', '#cfc0a0', .4); [k.tube([(0, 14, 0), (sx * 3.4, 3, 1.2), (sx * 4.8, -4, 2)], .035, 3, (False, False)) for sx in (-1, 1)]; cloth(k, (0, 17, 0), (1, 0, 0), (0, -1, 0), 2.6, 1.3, '#8f2f2f'); k.pop(); return k
P.simple('mast', mast(), (1, .45), dist=[9, 200])
def trawler():
    k = Kit(); b, s = hull(k, 15, 4.6, 1.6, 1.8, '#4f7f8a', '#5a2a22', '#c9c2b4', rust=True, sheer=.5); k.mat('rust', '#e6dcc9', 2); k.box((0, 3.4, 2.4), (2.8, 3, 3.6), .06); windows(k, (0, 4.1, .58), (-1, 0, 0), .7, .7, 2, 1, 1.1, 1, 0, '#10181d', 0, frame='#a9998a'); [windows(k, (sx * 1.4, 4.1, 2.4), (0, 0, -sx), .7, .7, 2, 1, 1.4, 1, 0, '#10181d', 0, frame='#a9998a') for sx in (-1, 1)]; k.mat('rust', '#c9a48e', 2); k.box((0, 5.05, 2.4), (3.4, .16, 4.2)); k.cyl((0, 5, 3), (0, 9.5, 3.4), .1, .05, 6); k.cyl((0, 2, 5), (0, 6.4, 7.2), .1, n=6); [k.tube([(0, 9, 3.3), (0, 5, -2), (0, s(-7), -7)], .025, 3)]; return k
P.simple('wreck-trawler', trawler(), (1, .4), dist=[8, 120])
for i, (w, h, d, s) in enumerate(((4.3, 12.5, 3.7, 3), (6.6, 8.6, 5.3, 8), (3.3, 17.5, 3.4, 5), (8.8, 5.6, 6.1, 9))): P.add(f'seastack-{i}', [(K, K.styles, 1) for K in (stack(w, h, d, s, l, '#8f98a0') for l in range(3))], [3, 9, 200], rays=12, smooth=60)
def light():
    k = stack(9.6, 6.6, 9.2, 21, 1, '#8f98a0'); k.mat('rock', '#c9cbc7', 2.4); k.lathe([(4.6, 5), (4.0, 9), (3.3, 16), (2.8, 24), (2.7, 31)], 18, uv=(16, 4)); k.mat('concrete', '#8f9695', 3); k.lathe([(2.7, 31), (3.9, 31.6), (3.9, 32.2), (2.4, 32.2)], 18); rail(k, [(3.7 * math.cos(a), 32.2, 3.7 * math.sin(a)) for a in (6.2832 * i / 16 for i in range(17))], 1.1, 2, .04, 2, 4, '#c9d0d2'); k.mat('glass', '#ffe9b0', em=5, flags=NIGHT, rough=.4); k.cyl((0, 32.4, 0), (0, 35.6, 0), 1.9, n=12); k.mat('paint', '#a8322a', 2); k.lathe([(2.4, 35.5), (2.3, 36), (1.3, 37.4), (.3, 38), (.1, 39.6)], 14); k.mat('metal', '#3a4348'); [k.cyl((1.95 * math.cos(a), 32.3, 1.95 * math.sin(a)), (1.95 * math.cos(a), 35.7, 1.95 * math.sin(a)), .06, n=4) for a in (6.2832 * i / 8 for i in range(8))]
    k.mat('glass', '#ffd894', em=1.6, flags=NIGHT); [k.push(rotY(a) @ Matrix.Translation((0, y, -r))) or k.box((0, 0, 0), (.8, 1.4, .4), .05) and None or k.pop() for a, y, r in ((.4, 14, 3.5), (2.6, 19, 3.1), (4.4, 25, 2.8))]; k.mat('planks', '#7d2f27'); k.push(rotY(3.4) @ Matrix.Translation((0, 7.4, -4.25))); k.box((0, 0, 0), (1.5, 2.6, .5), .06); k.pop(); return k
P.simple('storm-light', light(), (1, .4, .12), dist=[5, 14, 200], rays=12, smooth=34)
def bell():
    k = Kit(); k.mat('rust', '#e0523a', 2); k.lathe([(.2, -1.4), (1.5, -.9), (1.7, -.2), (1.7, .35), (1.45, .6), (.3, .65)], 16, caps=(True, True)); k.mat('paint', '#e0523a'); [k.cyl((1.05 * math.cos(a), .6, 1.05 * math.sin(a)), (.4 * math.cos(a), 3.8, .4 * math.sin(a)), .07, n=5) for a in (.78 + i * 1.5708 for i in range(4))]; [k.tube([(r * math.cos(a), y, r * math.sin(a)) for a in (.78 + i * 1.5708 for i in range(5))], .04, 4) for y, r in ((1.7, .83), (2.9, .59))]; k.mat('metal', '#c9a24a', rough=.9); k.lathe([(.5, 1.7), (.4, 1.95), (.27, 2.4), (.08, 2.55)], 12); k.mat('paint', CREAM); k.cyl((0, 3.8, 0), (0, 4.0, 0), .5, n=10); k.mat('white', '#ff4a3b', em=8, flags=NIGHT); k.lathe([(.2, 4), (.2, 4.45), (.05, 4.55)], 8, caps=(True, True)); return k
P.simple('bell-buoy', bell(), (1, .4), dist=[14, 160])
def flotsam():
    k = Kit(); k.mat('planks', '#a08a6a', 1.4); [k.push(at(R.uniform(-1.6, 1.6), R.uniform(-.04, .08), R.uniform(-1.6, 1.6), R.uniform(0, 6)) @ rotZ(R.uniform(-.1, .1))) or k.box((0, 0, 0), (R.uniform(1.4, 3), .08, .24), .01) and None or k.pop() for _ in range(9)]; k.push(Matrix.Translation((.6, .12, .4)) @ rotZ(1.5) @ rotX(.3)); k.lathe([(.28, -.45), (.36, 0), (.28, .45)], 10, caps=(True, True)); k.pop(); return k
P.simple('flotsam', flotsam(), (1, .4), dist=[12, 70])
P.save()
