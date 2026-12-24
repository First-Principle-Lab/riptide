"""Mangrove Maze: stilt houses, rope bridges, a drowned temple and the timber sea gate."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from parts import *
P = Pack('mangrove'); R = rand(8)
def thatch(k, w, d, y, h, over=.9):
    W, D = w / 2 + over, d / 2 + over; k.mat('thatch', '#e6d0a0', 2); e = y - over * h / (w / 2) * .7; rx = D * .55
    for t, dy in ((0, 0), (.24, -.28)):
        S = 1 + t * .12; a = [(-W * S, e + dy, D * S), (W * S, e + dy, D * S), (W * S, e + dy, -D * S), (-W * S, e + dy, -D * S)]; r = [(0, y + h + dy, rx), (0, y + h + dy, -rx)]
        for q in ((a[0], a[1], r[0]), (a[1], a[2], r[1], r[0]), (a[2], a[3], r[1]), (a[3], a[0], r[0], r[1])): k.add(q, [tuple(range(len(q)))]); k.add(q, [tuple(range(len(q)))[::-1]])
    for i in range(40): s = i % 4; t = R.random(); p = V(a[s]).lerp(V(a[(s + 1) % 4]), t); k.add([tuple(p + V(-.2, .15, 0)), tuple(p + V(.2, .15, .02)), tuple(p + V(.05, -.32, 0))], [(0, 1, 2), (2, 1, 0)], aux=[(0, 0, 0), (0, 0, 0), (.2, .6, t)])
    k.mat('bark', '#c9a878'); k.tube([(0, y + h + .1, rx + .5), (0, y + h + .02, 0), (0, y + h + .1, -rx - .5)], .1, 6)
def stilt(w, d, two):
    k = Kit(); k.mat('bark', '#a99478', 1); Y = 2.3
    for x in (-w / 2, 0, w / 2):
        for z in (-d / 2, 0, d / 2): k.cyl((x * 1.04, -3.2, z * 1.04), (x, Y, z), .13, .11, 7, uv=(1, 1.2))
    k.cyl((-w / 2, .2, d / 2), (w / 2, 1.9, d / 2), .07, n=5); k.cyl((w / 2, .2, -d / 2), (-w / 2, 1.9, -d / 2), .07, n=5); k.mat('planks', '#a98a60', 1.5); k.box((0, Y + .06, 1.0), (w + 1.8, .16, d + 3.6), .02); k.mat('planks', '#8fae7c' if two else '#c98f5a', 1.7); hw = 2.5; T = .1
    k.box((-w / 2 + T, Y + hw / 2 + .1, 0), (T, hw, d)); k.box((w / 2 - T, Y + hw / 2 + .1, 0), (T, hw, d)); k.box((0, Y + hw / 2 + .1, -d / 2), (w, hw, T)); [k.box((sx * w * .33, Y + hw / 2 + .1, d / 2), (w * .34, hw, T)) for sx in (-1, 1)]; k.box((0, Y + hw - .15, d / 2), (w * .4, .5, T)); k.mat('planks', '#3c2d20'); k.box((0, Y + 1.1, d / 2 - .35), (w * .34, 2.1, .05))
    windows(k, (w * .33, Y + 1.45, d / 2 + .05), (1, 0, 0), .8, .8, 1, 1, 1, 1, 1.3, '#8a6326', NIGHT, frame='#d8c39a'); windows(k, (-w * .33, Y + 1.45, d / 2 + .05), (1, 0, 0), .8, .8, 1, 1, 1, 1, 1.3, '#8a6326', NIGHT, frame='#d8c39a'); [windows(k, (sx * (w / 2 - .04), Y + 1.45, 0), (0, 0, -sx), .9, .8, 2, 1, d * .45, 1, 1.3, '#8a6326', NIGHT, frame='#d8c39a') for sx in (-1, 1)]; thatch(k, w, d, Y + hw + .1, w * .38); rail(k, [(-w / 2 - .8, Y + .14, d / 2 + .1), (-w / 2 - .8, Y + .14, d / 2 + 2.6), (w / 2 + .8, Y + .14, d / 2 + 2.6), (w / 2 + .8, Y + .14, d / 2 + .1)], .9, 1.2, .04, 2, 5, '#b99b6c')
    k.mat('bark', '#b99b6c'); [k.cyl((sx * .4 + w * .2, -1.8, d / 2 + 3.6), (sx * .4 + w * .2, Y + .2, d / 2 + 2.7), .05, n=5) for sx in (-1, 1)]; [k.cyl((-.4 + w * .2, -1.2 + i * .45, d / 2 + 3.47 - i * .1), (.4 + w * .2, -1.2 + i * .45, d / 2 + 3.47 - i * .1), .035, n=5) for i in range(8)]
    for i, x in enumerate((-w / 2 - .8, w / 2 + .8)): k.mat('metal', '#5a4a30'); k.cyl((x, Y + 1.0, d / 2 + 2.6), (x, Y + 2.3, d / 2 + 2.6), .03, n=5); k.mat('fabric', '#ffb84d', em=3, flags=NIGHT); k.lathe([(.05, .34), (.17, .28), (.2, .14), (.17, 0), (.05, -.05)], 8, (x, Y + 2.0, d / 2 + 2.6), (True, True))
    return k
P.simple('stilt-0', stilt(5, 4.4, 0), (1, .45, .14), dist=[7, 20, 70]); P.simple('stilt-1', stilt(6.4, 5, 1), (1, .45, .14), dist=[7, 20, 70])
def bridge(L=24):
    k = Kit(); n = 34; f = lambda t: 5.6 - 1.3 * (1 - (2 * t - 1) ** 2); k.mat('planks', '#b99b70', 1)
    for i in range(n): t = (i + .5) / n; k.push(Matrix.Translation(((t - .5) * L, f(t), 0)) @ rotZ(math.atan(2.6 * 2 * (2 * t - 1) / L)) @ rotX(R.uniform(-.04, .04))); k.aux_(.25, .1, t); k.box((0, 0, 0), (L / n * .78, .05, 1.3), .01); k.pop()
    k.aux_(.25, .1, .5); k.mat('rope', '#dcc79a', .3)
    for sz in (-1, 1):
        for dy in (-.05, 1.0): k.tube([((t - .5) * L, f(t) + dy, sz * .62) for t in (j / 16 for j in range(17))], .028, 5)
        for i in range(0, n, 2): t = i / n; k.tube([((t - .5) * L, f(t), sz * .62), ((t + 1 / n - .5) * L, f(t + 1 / n) + 1.0, sz * .62), ((t + 2 / n - .5) * L, f(min(1, t + 2 / n)), sz * .62)], .014, 3, (False, False))
    k.aux_(); k.mat('bark', '#a98f6c', 1); [k.cyl((sx * L / 2, -3, sz * .7), (sx * L / 2, 7.2, sz * .7), .2, .15, 8, uv=(1, 1.2)) for sx in (-1, 1) for sz in (-1, 1)]; [k.cyl((sx * L / 2, 6.8, -1), (sx * L / 2, 6.8, 1), .1, n=6) for sx in (-1, 1)]; k.mat('fabric', '#ffb84d', em=2.6, flags=NIGHT); [k.lathe([(.05, .34), (.17, .28), (.2, .14), (.17, 0), (.05, -.05)], 8, (sx * L / 2, 6.2, 1.0), (True, True)) for sx in (-1, 1)]; return k
P.simple('rope-bridge', bridge(), (1, .5, .16), dist=[6, 18, 60])
def ruin(kind):
    k = Kit(); T = '#c2c7a6'; 
    def col(x, z, h, r=.62): 
        k.mat('rock', T, 2.4); k.box((x, -1.2, z), (1.7, 3.2, 1.7), .1); y = .4
        while y < h: a = R.uniform(-.04, .04); k.push(Matrix.Translation((x + a, y, z + a))); k.lathe([(r * .96, 0), (r, .06), (r, .84), (r * .96, .9)], 12, caps=(True, True), uv=(3, 1)); k.pop(); y += .9
        return y
    if kind == 'arch':
        ys = [col(x, 0, 5.6) for x in (-3.6, 3.6)]; k.mat('rock', T, 2.4); k.box((0, 6.7, 0), (9.6, 1.0, 1.8), .12); k.box((0, 7.5, 0), (8.6, .7, 1.5), .1); k.box((-2.4, 8.1, 0), (2.4, .7, 1.3), .1); k.mat('rock', '#a9b38c', 2); k.push(at(0, 6.75, .92)); k.lathe_((0, 0, 0), .5, 12, 6, (1, 1, .3)); k.pop(); k.mat('white', '#8dffb0', em=2.6, flags=NIGHT); [k.sphere((sx * .2, 6.82, 1.06), .07, 6, 4) for sx in (-1, 1)]
    elif kind == 'col': col(0, 0, 3.4); k.push(Matrix.Translation((2.2, .1, .8)) @ rotZ(1.45) @ rotY(.4)); k.mat('rock', T, 2.4); k.lathe([(.58, 0), (.62, .06), (.62, 2.5), (.58, 2.6)], 12, caps=(True, True), uv=(3, 3)); k.pop()
    else: # a stone head, half sunk
        k.mat('rock', T, 2.4); k.push(rotX(.16) @ rotZ(.12)); k.lathe([(1.5, -2.2), (1.7, -.6), (1.8, .8), (1.66, 2.1), (1.2, 2.8), (.1, 3.0)], 16); k.box((0, .75, 1.72), (.5, 1.2, .6), .16); k.box((0, 1.6, 1.58), (2.5, .42, .5), .14); k.box((0, -.25, 1.62), (1.3, .5, .42), .15); [k.box((sx * 1.85, .7, 0), (.3, 1.9, .7), .12) for sx in (-1, 1)]; k.mat('rock', '#a9b38c', 2); k.box((0, 3.0, 0), (2.9, .7, 2.9), .16); k.mat('white', '#8dffb0', em=2.2, flags=NIGHT); [k.box((sx * .62, 1.12, 1.68), (.44, .16, .16), .05) for sx in (-1, 1)]; k.pop()
    for i in range(7): a = R.random() * 6.28; x = math.cos(a) * 1.2 + (0 if kind != 'arch' else R.choice((-3.6, 3.6))); y = R.uniform(1.2, 6.6 if kind == 'arch' else 2.6); k.nc = V(x, y + 1, 0); k.mat('foliage', '#ffffff', flags=FOLIAGE); k.quad(*[(x + d * math.cos(a), y + e, math.sin(a) * 1.0 + d * math.sin(a + 1.4)) for d, e in ((-.6, -.6), (.6, -.6), (.6, .6), (-.6, .6))], uv=((0, 1), (.5, 1), (.5, .5), (0, .5)), aux=[(0, .4, .2)] * 4); k.nc = None
    return k
for q in ('arch', 'col', 'head'): P.simple(f'ruin-{q}', ruin(q), (1, .5, .2), dist=[7, 22, 80])
def seagate():
    """One leaf of the timber sea gate: 19 m wide, closed it stands 7 m clear of the water."""
    k = Kit(); w = 19; top = 9.0; k.mat('planks', '#9a7b52', 2)
    for i in range(19): x = -w / 2 + (i + .5) * w / 19; k.mat('planks', ('#9a7b52', '#8a6d48', '#a98a5e')[i % 3], 2); h = top + R.uniform(-.3, .3); k.box((0, h / 2 - 1, x), (.42, h + 2, w / 19 - .06), .04)
    k.mat('rust', '#b9a090', 2); [k.box((sx * .3, y, 0), (.16, .5, w - .3), .04) for sx in (-1, 1) for y in (1.4, 4.6, 7.8)]; k.mat('metal', '#6c6256', rough=1.4); [k.sphere((sx * .4, y, -w / 2 + .6 + i * 1.98), .09, 6, 4) for sx in (-1, 1) for y in (1.4, 4.6, 7.8) for i in range(10)]
    for sz in (-1, 1): k.mat('bark', '#8f7a5e', 1); k.cyl((0, -3, sz * (w / 2 - .1)), (0, top + 1.4, sz * (w / 2 - .1)), .5, .42, 10, uv=(3, 1.2)); k.mat('paint', '#7ddc5a', em=.5, flags=NIGHT); k.lathe([(.44, 0), (.5, .2), (.02, .9)], 10, (0, top + 1.4, sz * (w / 2 - .1)))
    k.mat('paint', '#e8d9a8', rough=1.2); 
    for sx in (-1, 1): k.push(Matrix.Translation((sx * .42, 5.9, 0)) @ rotY(sx * math.pi / 2 * -1)); k.lathe_((0, 0, 0), 1.5, 14, 6, (1, 1, .12)); k.mat('paint', '#3f8f4a'); k.push(Matrix.Translation((0, 0, .18))); k.tube([(-.9, -.4, 0), (-.2, -.36, 0), (.36, -.1, 0), (.54, .3, 0), (.3, .6, 0), (0, .48, 0)], [.1, .14, .16, .14, .11, .06], 6); k.pop(); k.pop(); k.mat('paint', '#e8d9a8', rough=1.2)
    return k
P.simple('gate-mangrove', seagate(), (1, .5, .2), dist=[6, 20, 90])
def canoe():
    k = Kit(); w, s = hull(k, 5.2, 1.1, .3, .34, '#b98a56', '#7a5a38', CREAM, bow=.9, tr=.35, n=12, open_=True, sheer=.9, mat='planks'); k.mat('planks', '#e2c89a'); [k.box((0, .22, z), (.86, .04, .2)) for z in (-1, .8)]; k.push(Matrix.Translation((.3, .36, 0)) @ rotX(1.5)); k.cyl((0, -1, 0), (0, 1, 0), .025, n=5); k.box((0, 1.2, 0), (.2, .55, .03), .02); k.pop(); return k
P.simple('canoe', canoe(), (1, .4), dist=[14, 60])
def totem():
    k = Kit(); k.mat('planks', '#a87f4e', 1.2); k.cyl((0, -2.5, 0), (0, 4.6, 0), .34, .3, 10, uv=(2, 1.2))
    for i, t in enumerate((ORANGE, '#7ddc5a', YELLOW)): y = 1.6 + i * 1.15; k.mat('paint', t, 1, rough=1.2); k.lathe([(.34, 0), (.46, .1), (.5, .5), (.44, .9), (.33, 1.0)], 10, (0, y, 0)); k.mat('paint', CREAM, rough=1.1); [k.sphere((sx * .2, y + .62, .42), .13, 7, 5) for sx in (-1, 1)]; k.mat('paint', INK); [k.sphere((sx * .2, y + .62, .53), .055, 5, 4) for sx in (-1, 1)]; k.box((0, y + .28, .46), (.42, .12, .1), .03)
    k.mat('paint', '#7ddc5a'); [k.push(at(0, 4.9, 0, a)) or k.add([(-.12, 0, 0), (.12, 0, 0), (0, 1.0, .5)], [(0, 1, 2), (2, 1, 0)]) and None or k.pop() for a in (i * 1.05 for i in range(6))]; return k
P.simple('totem', totem(), (1, .4), dist=[14, 70])
def jetty():
    k = Kit(); k.mat('planks', '#a58c66', 1.3); L = 6; [k.box((0, 1.0 + R.uniform(-.02, .02), -L / 2 + (i + .5) * L / 11), (1.9, .07, L / 11 - .06), .01) for i in range(11)]; k.mat('bark', '#9a8468', 1); [k.cyl((sx * .85, -3.4, z), (sx * .85, 1.5, z), .11, .09, 7, uv=(1, 1)) for sx in (-1, 1) for z in (-1.6, 1.6)]; k.box((-.7, .9, 0), (.12, .14, L)); k.box((.7, .9, 0), (.12, .14, L)); return k
P.simple('jetty', jetty(), (1, .4), dist=[10, 50]); P.save()
