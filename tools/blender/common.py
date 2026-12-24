"""Things found in every region: boats, race furniture, people, sea life, collectibles."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from parts import *
P = Pack('common'); R = rand(2)
# --- boats -------------------------------------------------------------------
def dinghy(paint=TEAL):
    k = Kit(); w, s = hull(k, 5, 2, .4, .52, paint, '#f1e6cf', CREAM, bow=1.1, n=10, open_=True, sheer=.5); k.mat('planks', '#d9b98c', 1.2)
    for z in (-1.1, .2, 1.4): k.box((0, .33, z), (w(z) * 1.86, .05, .28), .015)
    k.mat('paint', '#2b3a42', rough=.6); k.box((0, .72, 2.55), (.34, .42, .3), .07); k.mat('metal', '#cfd6da'); k.cyl((0, .55, 2.6), (0, -.55, 2.62), .06, n=7); k.mat('paint', ORANGE); k.box((0, .98, 2.55), (.36, .1, .34), .04); k.mat('metal', '#3a4248'); k.tube([(0, .8, 2.4), (.1, .86, 1.95)], .02, 5)
    k.mat('rope', '#d9c8a0'); k.tube([(0, .7, -2.1), (.2, .3, -1.6), (-.1, .16, -1.2)], .025, 5); k.mat('fabric', ORANGE); k.lathe([(.18, 0), (.21, .12), (.2, .24), (.14, .27)], 10, (.45, .15, -.5), (True, True)); return k
P.simple('boat-dinghy', dinghy(), (1, .5, .16), dist=[8, 24, 90])
def trawler():
    k = Kit(); w, s = hull(k, 15, 5, 1.5, 1.35, '#1f6fa8', '#8a2f26', CREAM, bow=1.15, sheer=.62, n=16); Z = 1.0
    k.mat('paint', '#f6ecd8', 3); k.box((0, 1.35 + 1.15, .6), (3.1, 2.3, 3.4), .06); k.mat('paint', ORANGE); k.box((0, 3.75, .5), (3.5, .16, 4.0), .05); k.mat('paint', '#1f6fa8'); k.box((0, 1.55, .6), (3.16, .35, 3.46), .02)
    windows(k, (0, 2.85, -1.1), (1, 0, 0), .72, .75, 3, 1, .95, 1, .5, '#5b4a28', NIGHT); windows(k, (1.55, 2.8, .4), (0, 0, -1), .7, .7, 2, 1, 1.2, 1, .5, '#5b4a28', NIGHT); windows(k, (-1.55, 2.8, .4), (0, 0, 1), .7, .7, 2, 1, 1.2, 1, .5, '#5b4a28', NIGHT)
    k.mat('metal', '#e8e0cc', rough=1); k.cyl((0, 3.8, 1.2), (0, 8.2, 1.4), .09, .05, 8); k.cyl((0, 5.2, 1.2), (0, 6.2, 6.2), .06, .04, 7); k.cyl((0, 5.4, 1.2), (0, 7.4, -3.4), .05, .03, 6); k.mat('rope', '#4c4a44'); 
    for a, b in (((0, 8.1, 1.4), (0, 2.3, -7.3)), ((0, 8.1, 1.4), (0, 6.2, 6.2)), ((0, 8.1, 1.4), (2.2, 1.7, 3)), ((0, 8.1, 1.4), (-2.2, 1.7, 3))): k.cyl(a, b, .014, n=3, caps=(False, False))
    k.mat('metal', '#59646b', rough=1.2); k.cyl((-.9, 2.0, 4.0), (.9, 2.0, 4.0), .42, n=12); k.mat('rust', '#c8b0a0'); k.box((-1.05, 1.8, 4), (.14, 1, .9), .03); k.box((1.05, 1.8, 4), (.14, 1, .9), .03); k.mat('rope', '#3f8f7a', .5); k.sphere((.2, 1.75, 5.9), .85, 9, 6, (1.4, .55, .8)); k.mat('fabric', ORANGE)
    for i in range(6): k.sphere((-.9 + i * .38, 2.1 + .1 * (i % 2), 5.7 + .3 * (i % 3)), .15, 6, 4)
    for sx in (-1, 1):
        for i in range(4): z = -3.5 + i * 2.4; tyre(k, (sx * (w(z) + .1), .8, z), .3, .2, 'x', n=9)
    rail(k, [(x * (w(z) - .12), s(z), z) for x, z in ((-1, -1.5), (-1, -4), (-1, -6), (0, -7.0), (1, -6), (1, -4), (1, -1.5))], .85, 1.6, .022, 2, 4); k.mat('white', '#fff4c8', em=3.2, flags=NIGHT); k.sphere((0, 8.3, 1.4), .12, 6, 4); k.box((0, 4.1, -1.2), (.3, .2, .12)); cloth(k, (0, 7.8, 1.45), (0, 0, 1), (0, -1, 0), 1.1, .7, YELLOW); return k
P.simple('boat-trawler', trawler(), (1, .36, .1), dist=[6, 18, 80])
def ferry():
    k = Kit(); w, s = hull(k, 38, 10, 2.1, 2.3, '#f7ecd6', '#0f5a66', ORANGE, bow=1.5, tr=.92, sheer=.22, n=18, deck='paint', dtint='#5d8f86'); k.mat('paint', TEAL, 4); k.grid([[(sx * (w(z) + .02), y, z) for y in (1.35, 1.85)][::sx] for z in np.linspace(17, -13, 14)]) if False else None
    k.mat('paint', '#fbf3e2', 4); k.box((0, 3.7, 1.5), (8.6, 2.8, 26), .1); k.box((0, 6.35, .5), (7.8, 2.5, 20), .1); k.mat('paint', TEAL); k.box((0, 5.15, 1.5), (9.3, .16, 27.4), .04); k.box((0, 7.7, .5), (8.8, .16, 22), .04); k.mat('paint', '#fbf3e2', 4); k.box((0, 8.9, -6.2), (6.4, 2.2, 4.4), .1, .92); k.mat('paint', ORANGE); k.box((0, 10.1, -6.1), (6.6, .16, 4.8), .04)
    for sx in (-1, 1):
        windows(k, (sx * 4.3, 3.9, 1.5), (0, 0, -sx), 1.5, 1.1, 11, 1, 2.2, 1, .9, '#6b5528', NIGHT); windows(k, (sx * 3.9, 6.5, .5), (0, 0, -sx), 1.5, 1.1, 8, 1, 2.3, 1, .9, '#6b5528', NIGHT); windows(k, (sx * 3.1, 9.2, -6.2), (0, 0, -sx), 1.0, .9, 3, 1, 1.25, 1, .4, '#33464f', NIGHT)
        rail(k, [(sx * 4.5, 7.78, 11), (sx * 4.5, 7.78, -3.6)], 1.0, 2.4, .03, 2, 4); rail(k, [(sx * 4.6, 2.35, 18.2), (sx * 4.6, 2.35, 14.8)], 1.0, 1.8, .03, 2, 4)
        for i in range(3): z = 7 - i * 4.4; k.mat('paint', ORANGE); k.lathe_((sx * 4.55, 8.75, z), .75, 9, 6, (.72, .75, 1.9)); k.mat('metal', '#e8e8e8'); k.cyl((sx * 4.2, 7.8, z - 1), (sx * 4.7, 9.6, z - 1), .06, n=5); k.cyl((sx * 4.2, 7.8, z + 1), (sx * 4.7, 9.6, z + 1), .06, n=5)
    windows(k, (0, 9.2, -8.42), (1, 0, 0), 1.2, .95, 4, 1, 1.45, 1, .3, '#33464f', NIGHT); windows(k, (0, 3.9, -11.52), (1, 0, 0), 1.3, 1.1, 5, 1, 1.6, 1, .9, '#6b5528', NIGHT)
    k.push(at(0, 7.8, 4.5)); k.mat('paint', ORANGE, 3); k.loft([[(a * 1.3 * math.cos(t), y, -b * 1.9 * math.sin(t) + z) for t in (6.283 * j / 14 for j in range(14))] for a, b, y, z in ((1, 1, 0, 0), (.95, .95, 2.3, .5), (.93, .93, 3.4, .75))]); k.mat('paint', INK); k.loft([[(a * 1.3 * math.cos(t), y, -a * 1.9 * math.sin(t) + z) for t in (6.283 * j / 14 for j in range(14))] for a, y, z in ((.95, 2.6, .57), (.98, 3.0, .65), (.98, 3.9, .85), (.8, 3.9, .85), (.78, 3.0, .7))], (False, False)); k.pop()
    k.mat('metal', '#f0f0f0'); k.cyl((0, 10.1, -5.5), (0, 14, -5.2), .1, .05, 7); k.box((0, 12, -5.4), (2.4, .1, .1)); k.mat('white', '#ff5a40', em=4, flags=NIGHT); k.sphere((0, 14.1, -5.2), .16, 6, 4); cloth(k, (0, 13.6, -5.2), (0, 0, 1), (0, -1, 0), 1.8, 1.1, PINK); rail(k, [(x * (w(z) - .15), s(z), z) for x, z in ((-1, -12), (-1, -15), (-1, -17), (0, -18.6), (1, -17), (1, -15), (1, -12))], 1.0, 2, .03, 2, 4)
    for sx in (-1, 1): k.mat('paint', INK); k.push(at(sx * 4.86, 1.45, 0, -sx * math.pi / 2)); k.mat('paint', TEAL); k.text('SALTLINE', 1.15, .06); k.pop()
    return k
P.simple('boat-ferry', ferry(), (1, .3, .08), dist=[5, 14, 70])
CT = ['#c8452f', '#2f7fb0', '#e0a72c', '#3f8f63', '#d8d2c4', '#7a4f96', '#d9662f']
def cbox(k, c, L=6.1, tint=None, yaw=0, det=0):
    k.push(at(*c, yaw)); k.mat('corrugated', tint or R.choice(CT), 1.5, rough=1); k.box((0, 1.3, 0), (2.4, 2.5, L - .08)); 
    if det == 0:
        k.mat('paint', tint or '#888888', rough=1.1)
        for sx in (-1, 1):
            for sy in (.08, 2.52): k.box((sx * 1.17, sy, 0), (.12, .16, L), .0)
            for sz in (-1, 1): k.box((sx * 1.17, 1.3, sz * (L / 2 - .06)), (.14, 2.58, .14))
    k.pop()
def freighter():
    k = Kit(); w, s = hull(k, 84, 15, 3.4, 5.2, '#25465c', '#8a3a2c', None, bow=1.7, tr=.95, sheer=.3, n=20, deck='paint', dtint='#8a4b3b')
    for r in range(6):
        for c in range(5):
            for h in range(1 + (r * 7 + c * 3) % 4):
                x = (c - 2) * 2.5
                if abs(x) + 1.2 < w(-28 + r * 9.4) - .3: cbox(k, (x, 5.35 + h * 2.62, -27 + r * 9.4 - 0), 8.6, None, 0, 1 if h else 0)
    k.mat('paint', '#f4ead4', 4); k.box((0, 11.2, 33), (12.6, 12, 8), .15); k.box((0, 18.2, 32.4), (15.5, 2.6, 5.6), .12); k.mat('paint', '#25465c'); k.box((0, 19.7, 32.4), (15.8, .3, 6), .05); windows(k, (0, 18.5, 29.55), (1, 0, 0), 1.5, 1.2, 8, 1, 1.85, 1, .4, '#33464f', NIGHT)
    for y in (8, 11, 14): windows(k, (0, y, 28.95), (1, 0, 0), .9, .8, 6, 1, 1.9, 1, .8, '#6b5528', NIGHT)
    k.mat('paint', ORANGE); k.box((0, 19.6, 37.5), (3.4, 6.5, 3), .3); k.mat('metal', '#e8e8e8'); k.cyl((0, 19.8, 32), (0, 27, 32), .16, .08, 7); k.box((0, 24, 32), (4, .14, .14)); k.cyl((0, 6.4, -36), (0, 13, -36), .18, .1, 7); k.mat('white', '#ffd9a0', em=4, flags=NIGHT); k.sphere((0, 27.1, 32), .22, 6, 4); k.sphere((0, 13.1, -36), .2, 6, 4)
    for sx in (-1, 1): k.push(at(sx * 7.3, 3.0, 8, -sx * math.pi / 2)); k.mat('paint', CREAM); k.text('MERIDIAN BOX', 2.6, .3); k.pop()
    return k
P.simple('boat-freighter', freighter(), (1, .35, .1), dist=[4, 10, 50])
# --- race furniture --------------------------------------------------------------
def buoy(tint, arrow):
    k = Kit(); k.mat('paint', tint, 1, rough=.7); k.lathe([(.02, -.62), (.5, -.5), (.72, -.2), (.76, .05), (.62, .32), (.36, .9), (.24, 1.75), (.2, 1.95), (.02, 1.98)], 14); k.mat('paint', CREAM, rough=.7); k.lathe([(.765, -.02), (.79, .06), (.72, .2)], 14); k.lathe([(.35, .95), (.34, 1.12), (.32, 1.2)], 14, caps=(True, True)); k.mat('metal', '#cfd6da'); k.cyl((0, 1.9, 0), (0, 2.6, 0), .03, n=6); k.mat('paint', tint, em=1.6, rough=.6); s = arrow; k.push(at(0, 2.9, 0)); k.prism([(-.42 * s, -.02), (.0, -.02), (0, .02), (-.42 * s, .02)], -.1, .1); k.add([(0, -.32, -.03), (.42 * s, 0, -.03), (0, .32, -.03), (0, -.32, .03), (.42 * s, 0, .03), (0, .32, .03)], [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0), (2, 1, 0), (3, 4, 5)]); k.pop(); k.mat('white', '#fff2c0', em=4, flags=NIGHT); k.sphere((0, 2.62, 0), .07, 6, 4); return k
for n, t, a in (('buoy-slalom-l', '#ff3b2f', 1), ('buoy-slalom-r', '#1f9d55', -1), ('buoy-mark', YELLOW, 1)): P.simple(n, buoy(t, a), (1, .5, .2), dist=[10, 30, 90])
def gate():
    """Inflatable race arch on two floats: 11 m wide, 6.6 m high."""
    k = Kit(); A = []; n = 22
    for i in range(n + 1): t = math.pi * i / n; c = math.cos(t); s = math.sin(t); A.append((-5.4 * (abs(c) ** .55) * (1 if c > 0 else -1), 6.2 * s ** .62, 0))
    for i in range(n): k.mat('fabric', (ORANGE, CREAM, YELLOW, CREAM)[i // 2 % 4], 1, rough=.55); k.tube([A[i], A[i + 1]], .46, 12, (False, False))
    for sx in (-1, 1): k.mat('paint', TEAL, rough=.7); k.lathe_((sx * 5.4, -.05, 0), .95, 12, 7, (1, .55, 1.5)); k.mat('paint', INK); k.lathe([(.55, .28), (.55, .5), (.4, .52)], 12, (sx * 5.4, 0, 0), (True, True))
    k.mat('paint', INK, rough=.7); k.box((0, 7.35, 0), (5.6, 1.2, .26), .08); 
    for sz in (-1, 1): k.push(at(0, 7.35, sz * .15, 0 if sz > 0 else math.pi)); k.mat('white', CREAM, em=.9); k.text('RIPTIDE', .82, .05); k.pop()
    for sx in (-1, 1): k.mat('metal', '#e0e4e6'); k.cyl((sx * 2.4, 6.9, 0), (sx * 2.4, 10, 0), .04, n=6); cloth(k, (sx * 2.4, 9.95, 0), (0, 0, 1), (0, -1, 0), 1.5, .95, (PINK, YELLOW)[sx > 0])
    return k
P.simple('gate-ring', gate(), (1, .4, .14), dist=[8, 24, 80])
def trap():
    """Speed trap gantry: a floating frame with a lit board."""
    k = Kit(); k.mat('paint', YELLOW, 2, rough=.8)
    for sx in (-1, 1):
        for sz in (-1, 1): k.cyl((sx * 11, -.6, sz * .7), (sx * 11, 7.4, sz * .5), .13, n=7)
        for i in range(6): y = .6 + i * 1.15; k.cyl((sx * 11, y, -.7), (sx * 11, y + 1.1, .6), .06, n=5); k.cyl((sx * 11, y, .7), (sx * 11, y + 1.1, -.6), .06, n=5)
        k.mat('paint', TEAL, rough=.7); k.lathe_((sx * 11, -.1, 0), 1.3, 12, 7, (1, .5, 1.7)); k.mat('paint', YELLOW, 2, rough=.8)
    for y in (6.6, 7.6):
        for sz in (-1, 1): k.cyl((-11, y, sz * .5), (11, y, sz * .5), .1, n=6)
    for i in range(16): x = -11 + i * 22 / 16; k.cyl((x, 6.6, -.5), (x + 1.37, 7.6, -.5), .05, n=4); k.cyl((x, 6.6, .5), (x + 1.37, 7.6, .5), .05, n=4)
    k.mat('paint', INK, rough=.7); k.box((0, 8.9, 0), (9.6, 2.2, .5), .1)
    for sz in (-1, 1): k.push(at(0, 8.9, sz * .27, 0 if sz > 0 else math.pi)); k.mat('white', '#ffcf3a', em=2.6); k.text('130', 1.7, .05, at(-1.6, 0, 0)); k.mat('white', CREAM, em=1.2); k.text('KM/H', 1.0, .05, at(2.4, -.05, 0)); k.pop()
    return k
P.simple('trap', trap(), (1, .5, .2), dist=[6, 20, 80])
def stand(l=0):
    """Floating grandstand on a work barge: scaffold tiers, alloy treads and moulded seats, five rows. People are placed on it at run time."""
    k = Kit(); Q = rand(77); k.mat('paint', '#2b4550', 2.5, rough=1.1); k.box((0, .16, 0), (17, 1.18, 9), .12); k.mat('rust', '#b9a08e', 2.6); k.box((0, -.30, 0), (17.06, .42, 9.06), .1); [k.cyl((x, -13, z), (x, 1.7 if z < 0 else .2, z), .22, n=8 if l == 0 else 5) for x in (-8.75, 8.75) for z in (-3.6, 3.6)]
    k.mat('planks', '#b8ab96', 1.6); k.box((0, .82, 0), (16.8, .14, 8.8), .02)
    if l < 2: k.mat('white', '#1a1c1e', rough=1); [tyre(k, (x, .28, -4.62), .34, .2, 'z') for x in (-7, -4.2, -1.4, 1.4, 4.2, 7)]
    if l == 0: k.mat('metal', '#8a949a', 1, rough=1.2); [k.cyl((x, .95, -4.1), (x, 1.15, -4.1), .09, n=7) for x in (-6, 6)]
    k.mat('metal', '#a9b2b7', 1.2, rough=1.25)  # scaffold under the tiers
    for x in ((-7.7, -5.2, -2.6, 0, 2.6, 5.2, 7.7) if l == 0 else (-7.7, 0, 7.7)):
        for r in range(5): z = -2.6 + r * 1.15; k.cyl((x, .88, z + .5), (x, 1.1 + r * .55, z + .5), .035, n=6 if l == 0 else 4)
        if l < 2: k.cyl((x, .95, 2.5), (x, 1.1, -2.2), .028, n=5); k.cyl((x, 1.0, -2.6), (x, 3.25, 2.5), .04, n=5)
    if l == 0: [k.cyl((x, .95, 2.52), (x + 2.6, 3.1, 2.52), .028, n=5) for x in (-7.7, -5.2, -2.6, 0, 2.6, 5.1)]
    for r in range(5):
        y = .9 + r * .55; z = -2.6 + r * 1.15; k.mat('metal', '#cfd4d6', 1.4, rough=1.35); k.box((0, y + .10, z - .02), (15.8, .06, 1.12), .012 if l == 0 else 0); k.mat('metal', '#8d979c', 1.4, rough=1.3); k.box((0, y - .12, z - .56), (15.8, .36, .03))
        if l == 2: k.mat('paint', '#23525e', 2); k.box((0, y + .40, z + .10), (15.2, .1, .42)); k.box((0, y + .60, z + .32), (15.2, .36, .06)); continue
        for i in range(29):
            x = -7.42 + i * .53; k.mat('paint', '#e4e1d8' if (i // 2 + r) % 11 == 3 else ('#c8602f' if 11 <= i <= 17 else Q.choice(('#23525e', '#23525e', '#2a5c68', '#1f4a55'))), 2, rough=.95)
            if l == 0: k.box((x, y + .42, z + .06), (.45, .05, .42), .015); k.push(Matrix.Translation((x, y + .62, z + .30)) @ rotX(.18)); k.box((0, 0, 0), (.44, .36, .035), .012); k.pop()
            else: k.box((x, y + .42, z + .06), (.45, .05, .42)); k.box((x, y + .62, z + .31), (.44, .36, .035))
        if l == 0: k.mat('metal', '#6d777c', 1, rough=1.2); k.box((0, y + .27, z + .16), (15.4, .04, .04)); [k.box((-7.4 + i * 2.12, y + .2, z + .16), (.04, .2, .04)) for i in range(8)]
    k.mat('metal', '#c3cacd', rough=1.1)
    for x in (-7.9, -2.63, 2.63, 7.9):
        k.cyl((x, .9, 3.5), (x, 7.2, 3.5), .085, n=8); k.cyl((x, 7.2, 3.5), (x, 6.35, -3.1), .06, n=6); k.cyl((x, 6.62, 3.5), (x, 5.95, -3.1), .045, n=5)
        if l == 0: [k.cyl((x, 7.2 - .85 * q / 6, 3.5 - 6.6 * q / 6), (x, 6.62 - .67 * (q + .5) / 6, 3.5 - 6.6 * (q + .5) / 6), .022, n=4) for q in range(6)]
    k.cyl((-8.1, 7.2, 3.5), (8.1, 7.2, 3.5), .05, n=6); k.cyl((-8.1, 6.35, -3.1), (8.1, 6.35, -3.1), .05, n=6)
    for i in range(6): x0 = -8.1 + i * 2.7; k.mat('fabric', '#efece4', 1.2); k.grid([[(x0 + 2.7 * a, 7.24 - .16 * math.sin(a * math.pi) - (.90 * b) - .05 * math.sin(b * math.pi), 3.6 - 6.85 * b) for b in ((0, .2, .4, .6, .8, 1) if l == 0 else (0, .5, 1))] for a in ((0, .25, .5, .75, 1) if l == 0 else (0, .5, 1))], two=True)
    k.mat('paint', '#0f2a33', 2, rough=.9); k.box((0, 6.18, -3.26), (16.4, .72, .06), .01 if l == 0 else 0)
    if l < 2: k.mat('white', '#f4f1ea'); [(k.push(Matrix.Translation((x, 6.18, -3.30)) @ rotY(math.pi)), k.text('RIPTIDE', .46, .02), k.pop()) for x in (-5.3, 0, 5.3)]; k.mat('paint', ORANGE); [k.box((x, 6.18, -3.30), (.5, .72, .03)) for x in (-2.65, 2.65)]
    for x in (-7.9, 0, 7.9): k.mat('metal', '#d6dcde'); k.cyl((x, 7.2, 3.5), (x, 10.2, 3.5), .04, n=6); cloth(k, (x, 10.1, 3.5), (0, 0, 1), (0, -1, 0), 1.9, 1.15, (ORANGE, '#f1ede4', ORANGE)[int((x + 8) // 7)])
    rail(k, [(-8.3, .9, -4.2), (8.3, .9, -4.2)], 1.0, 1.7, .028, 2, 6 if l == 0 else 4, '#b9c1c5')
    for sx in (-1, 1): rail(k, [(sx * 8.3, .9, -4.2), (sx * 8.3, .9, 4.2)], 1.0, 1.7, .028, 2, 6 if l == 0 else 4, '#b9c1c5')
    return k
P.add('stand', [(K, K.styles, 1) for K in (stand(l) for l in range(3))], [3, 9, 80])
def person(i, skin, hair, legs, shoe, hat=None, flag=None, shades=False):
    """A spectator from crowd.py. The shirt takes the instance tint; skin, hair and trousers do not."""
    Z = np.load(f'{ROOT}/.tools/scan/crowd-{i}.npz'); v = Z['v']; f = Z['f']; r = Z['r']; k = Kit(); lo, hi = Z['head'][:3], Z['head'][3:]; cx, H, W = (lo[0] + hi[0]) / 2, hi[1] - lo[1], hi[0] - lo[0]
    for q, (m, t, ro, fl) in enumerate((('white', skin, .95, NOTINT), ('white', hair, .85, NOTINT), ('fabric', '#ffffff', 1.7, 0), ('fabric', legs, 1.7, NOTINT), ('white', shoe, .9, NOTINT))):
        F = f[r == q]; u = np.unique(F[F >= 0]); mp = np.full(len(v), -1); mp[u] = range(len(u)); k.mat(m, t, 1.0, rough=ro, flags=fl); k.add([tuple(p) for p in v[u].tolist()], [tuple(int(mp[x]) for x in g if x >= 0) for g in F])
    return k, (cx, lo, hi, H, W, Z['hands'])
def trims(k, D, hair, hat=None, flag=None, shades=False, l=0):
    cx, lo, hi, H, W, hands = D; ey, fz = lo[1] + .50 * H, lo[2] + .012
    if l < 2:
        k.mat('white', '#15171a', .5, rough=.35 if shades else .8, flags=NOTINT)
        for sx in (-1, 1): k.box((cx + sx * .031, ey, fz + (.004 if shades else .016)), (.052, .034, .022) if shades else (.022, .010, .014), .006 if l == 0 else 0)
        if shades: [k.box((cx + sx * (W * .5 - .002), ey + .004, fz + .06), (.006, .010, .12)) for sx in (-1, 1)]
        elif l == 0: k.mat('white', hair, 1, flags=NOTINT); [k.box((cx + sx * .032, ey + .020, fz + .014), (.036, .006, .012)) for sx in (-1, 1)]
        if l == 0: k.mat('white', '#8a4a3e', 1, flags=NOTINT); k.box((cx, lo[1] + .235 * H, fz + .010), (.040, .008, .016), .003)
    if hat: k.mat('fabric', hat, 1, flags=NOTINT); k.push(at(cx, lo[1] + .70 * H, (lo[2] + hi[2]) / 2)); k.lathe([(W * .60, 0), (W * .61, .035), (W * .50, .082), (W * .28, .108), (.01, .115)], (12, 9, 6)[l]); k.box((0, .008, -W * .82), (W * .92, .012, W * .60), 0); k.pop()
    if flag: k.mat('metal', '#d8d8d8', flags=NOTINT); h = hands[1]; p = V(float(h[0]), float(h[1]), float(h[2])); k.cyl(p - V(0, .15, 0), p + V(0, .75, 0), .01, n=4); k.mat('fabric', flag, 1, flags=FLAG | NOTINT); k.grid([[(p.x + .5 * i / 4, p.y + .75 - .34 * j, p.z) for j in (0, 1)] for i in range(5)][::1], [[(i / 4, j) for j in (0, 1)] for i in range(5)], [[(i / 4 * .5, 0, 0)] * 2 for i in range(5)], two=True)
    return k
WHO = (('#c08a68', '#2a1c14', '#3a4c58', '#d9d6cf', None, None, True), ('#dcae90', '#4a3020', '#c9bda6', '#4a3a2e', '#ece4d4', None, False), ('#6e4630', '#141210', '#4b5a68', '#e6e2da', None, None, True), ('#5a3a29', '#0f0e0d', '#b9b3a4', '#23272a', None, ORANGE, False), ('#d9a78a', '#8d8a86', '#5a4c3c', '#3a2c22', '#d8c9a4', None, True), ('#cf9c78', '#1b1613', '#33424e', '#d5d2cb', '#1f5f6b', None, False))
for i, q in enumerate(WHO):
    k, D = person(i, *q); o = k.build(f'person-{i}'); L = []
    for l, rt in enumerate((.105, .032, .0095)): # each level: the thinned body, then the small things on top of it
        me = evaluated(o, rt, 60); K = Kit(); K.styles = list(k.styles); K.key = dict(k.key); K.v = [tuple(v.co) for v in me.vertices]; K.f = [list(g.vertices) for g in me.polygons]; K.fs = [me.attributes['style'].data[g.index].value for g in me.polygons]; K.fuv = [None] * len(K.f); K.aux = [(0, 0, 0)] * len(K.v); K.fn = [(0, 0, 0)] * len(K.v); trims(K, D, q[1], *q[4:], l); K.styles = [(*c[:4], c[4] | 96, *c[5:]) for c in K.styles]; L.append((K, K.styles, 1))
    P.add(f'person-{i}', L, [8, 26, 110], rays=8, smooth=70)
def pole():
    k = Kit(); k.mat('metal', '#f0f0ea', rough=1); k.cyl((0, -.5, 0), (0, 6.6, 0), .06, .035, 7); k.mat('paint', YELLOW); k.sphere((0, 6.65, 0), .1, 7, 5); cloth(k, (0, 6.5, 0), (0, 0, 1), (0, -1, 0), 1.9, 1.15, '#ffffff', 8); return k
P.simple('flag', pole(), (1, .6), dist=[14, 80])
def feather():
    k = Kit(); k.mat('metal', '#f0f0ea', rough=1); pts = [(0, -.3, 0), (0, 3.4, 0), (0, 4.4, .16), (0, 4.75, .55)]; k.tube(pts, .025, 5, aux=[(0, 0, 0), (.3, 0, 0), (.4, 0, 0), (.45, 0, 0)]); k.mat('fabric', '#ffffff', 1, flags=FLAG); k.grid([[(0, y, z0), (0, y, z1)] for y, z0, z1 in ((.9, .02, .5), (1.8, .02, .8), (2.8, .02, .9), (3.6, .03, .86), (4.3, .14, .72), (4.7, .45, .56))], [[(0, i / 5), (.6, i / 5)] for i in range(6)], [[(0, 0, 0), (.4, 0, 0)] for i in range(6)], two=True); return k
P.simple('feather', feather(), (1, .6), dist=[14, 80])
# --- sea life
def gull():
    k = Kit(); k.mat('white', '#f4f4f0', rough=1.1); k.loft([[(w * math.cos(t), h * math.sin(t) + y, z) for t in (6.283 * j / 8 for j in range(8))][::-1] for z, w, h, y in ((-.28, .01, .012, .03), (-.22, .045, .05, .03), (-.13, .055, .06, .01), (.02, .085, .08, 0), (.17, .05, .045, .01), (.3, .012, .01, .02))]); k.mat('paint', '#f2a81d'); k.cyl((0, .028, -.27), (0, .01, -.36), .016, .004, 5); k.mat('white', '#eceeee', rough=1.1); k.add([(0, .02, .2), (-.09, .02, .42), (0, .02, .4), (.09, .02, .42)], [(0, 1, 2), (0, 2, 3), (2, 1, 0), (3, 2, 0)])
    for sx in (-1, 1):
        for t0, t1, tint in ((0, .7, '#b9c3cb'), (.7, 1, '#2a2f33')):
            k.mat('white', tint, rough=1.1, flags=FLAP); rows = []
            for i in range(4): t = t0 + (t1 - t0) * i / 3; x = sx * (.05 + .68 * t); zc = -.08 - .10 * math.sin(t * 2.2) + .24 * max(0, t - .45); c = .15 * (1 - t ** 2.4) + .012; rows.append([(x, .03, zc - c * .4), (x, .045, zc + c * .1), (x, .03, zc + c)])
            k.grid(rows, two=True)
    return k
P.simple('gull', gull(), (1, .5), dist=[40, 240], rays=0)
def dolphin():
    k = Kit(); pr = [(-1.32, .035, .03, -.08), (-1.12, .06, .05, -.07), (-1.02, .14, .15, -.02), (-.8, .2, .22, .01), (-.4, .25, .29, .01), (.05, .235, .27, 0), (.5, .15, .185, 0), (.9, .07, .1, .01), (1.12, .035, .055, .02)]; Rr = [[(w * math.cos(t), y + h * math.sin(t), z) for t in (6.283 * j / 14 for j in range(14))][::-1] for z, w, h, y in pr]
    k.mat('paint', '#6d8796', rough=.45, flags=SWIM); k.loft(Rr); k.mat('paint', '#dfe6e6', rough=.45, flags=SWIM); k.loft([[(w * .9 * math.cos(t), y - .02 + h * 1.01 * math.sin(t), z) for t in (math.pi + math.pi * (j + 1) / 8 for j in range(7))][::-1] for z, w, h, y in pr[1:-2]], closed=False); k.mat('paint', '#566e7c', rough=.45, flags=SWIM)
    def fin(pts, th=.02): k.loft([[(a[0] - n[0] * th, a[1] - n[1] * th, a[2]), (a[0] + n[0] * th, a[1] + n[1] * th, a[2]), (b[0], b[1], b[2])] for a, b, n in pts])
    k.add([(-.02, .24, -.12), (.02, .24, -.12), (0, .56, .22), (0, .22, .26), (0, .42, .02)], [(0, 1, 4), (0, 4, 2, 3), (1, 3, 2, 4)])
    for sx in (-1, 1): k.add([(sx * .2, -.1, -.62), (sx * .5, -.3, -.3), (sx * .2, -.12, -.36), (sx * .22, -.15, -.5)], [(0, 1, 2), (2, 1, 0), (0, 3, 1), (1, 3, 0)]); k.add([(0, .02, 1.02), (sx * .36, .03, 1.34), (sx * .1, .02, 1.24), (0, .05, 1.12)], [(0, 1, 2, 3), (3, 2, 1, 0)])
    return k
P.simple('dolphin', dolphin(), (1, .4, .14), dist=[12, 34, 100])
def token():
    k = Kit(); k.mat('metal', '#ffc531', .5, rough=.7, em=.5); n = 28; k.loft([[(r * math.cos(t), r * math.sin(t), z) for t in (6.283 * j / n for j in range(n))] for r, z in ((.62, -.1), (.86, -.12), (.92, -.06), (.92, .06), (.86, .12), (.62, .1))] , (False, False)); k.loft([[(.62 * math.cos(t), .62 * math.sin(t), z) for t in (6.283 * j / n for j in range(n))][::-1] for z in (-.1, .1)], (False, False)); k.mat('paint', TEAL, rough=.5, em=.7); k.cyl((0, 0, -.05), (0, 0, .05), .63, n=n)
    for sz in (-1, 1): # the wave mark
        k.mat('white', CREAM, em=1.2); Q = [(-.5, -.22), (-.1, -.2), (.2, -.06), (.3, .16), (.18, .32), (0, .26), (.02, .12)]; k.tube([(x, y, sz * .07) for x, y in Q], [.05, .07, .08, .075, .06, .05, .03], 6)
    return k
P.simple('token', token(), (1, .4), dist=[16, 90]); P.save()
