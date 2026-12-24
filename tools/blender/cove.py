"""Home Cove: limewashed cottages in warm colours, tiled roofs, a slipway, piers, a striped lighthouse."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from parts import *
P = Pack('cove'); R = rand(4)
def gable(k, w, d, y, h, over=.45, tint='#ffffff', mat='rooftile', wall=None, thick=.16):
    """Gabled roof, ridge along z, with real thickness and ridge tiles."""
    W = w / 2 + over; D = d / 2 + over; sl = h / (w / 2); y0 = y - over * sl; k.mat(mat, tint, 2.4)
    for sx in (-1, 1):
        a, b, c, e = (sx * W, y0, D), (sx * W, y0, -D), (0, y + h, -D), (0, y + h, D); q = [a, b, c, e]; L = math.hypot(W, y + h - y0); uv = [(D * 2 / 2.4, L / 2.4), (0, L / 2.4), (0, 0), (D * 2 / 2.4, 0)]; k.add(q if sx > 0 else q[::-1], [(0, 1, 2, 3)], [uv if sx > 0 else uv[::-1]])
        t = V(0, -thick, 0); k.mat('planks', '#b98f63'); q2 = [tuple(V(p) + t) for p in q]; k.add(q2[::-1] if sx > 0 else q2, [(0, 1, 2, 3)])
        for i, j in ((0, 1), (1, 2), (3, 0)): r = [q[i], q2[i], q2[j], q[j]]; k.add(r if sx > 0 else r[::-1], [(0, 1, 2, 3)])
        k.mat(mat, tint, 2.4)
    k.tube([(0, y + h + .02, D), (0, y + h + .02, -D)], .11, 7, uv=(1, 1))
    if wall:
        k.mat('plaster', wall)
        for sz in (-1, 1): q = [(-w / 2, y, sz * d / 2), (w / 2, y, sz * d / 2), (0, y + h, sz * d / 2)]; k.add(q if sz > 0 else q[::-1], [(0, 1, 2)])
def shutter(k, c, u, w, h, tint):
    c, u = V(c), V(u); n = u.cross(V(0, 1, 0)); k.mat('planks', tint, .9)
    for s in (-1, 1): k.push(Matrix.Translation(c + u * (s * (w / 2 + .24)) + n * .05) @ Matrix((tuple(u) + (0,), (0, 1, 0, 0), tuple(n) + (0,), (0, 0, 0, 1))).transposed()); k.box((0, 0, 0), (.42, h + .1, .05), .012); k.pop()
def door(k, c, u, w, h, tint):
    c, u = V(c), V(u); n = u.cross(V(0, 1, 0)); k.push(Matrix.Translation(c) @ Matrix((tuple(u) + (0,), (0, 1, 0, 0), tuple(n) + (0,), (0, 0, 0, 1))).transposed()); k.mat('white', '#efe6d2'); k.box((0, h / 2 + .03, .03), (w + .24, h + .16, .1), .02); k.mat('planks', tint, 1); k.box((0, h / 2, .07), (w, h, .08), .02); k.mat('metal', '#e2c15a'); k.sphere((w * .36, h * .46, .14), .045, 6, 4); k.mat('concrete', '#e6dcc8'); k.box((0, -.1, .5), (w + .7, .22, 1.0), .03); k.pop()
def local(c, u): c, u = V(c), V(u).normalized(); n = u.cross(V(0, 1, 0)); return Matrix.Translation(c) @ Matrix((tuple(u) + (0,), (0, 1, 0, 0), tuple(n) + (0,), (0, 0, 0, 1))).transposed()
def tiles(k, w, d, y, h, over, tones, seed):
    """Barrel tiles: courses that lap over each other, in clay that never fired quite the same colour twice."""
    r = rand(seed); W = w / 2 + over; D = d / 2 + over; sl = h / (w / 2); y0 = y - over * sl; L = math.hypot(W, y + h - y0); nr = round(L / .36); nw = round(2 * D / .25); prof = [0, .75, 1, .75]
    for sx in (-1, 1):
        up = V(-sx * W, y + h - y0, 0) / L; nn = V(sx * (y + h - y0), W, 0) / L
        for i in range(nr):
            j = 0
            while j < nw:
                m = min(nw - j, r.randint(3, 9)); k.mat('plaster', r.choice(tones), 1.1, rough=.95); lift = .045 + r.uniform(0, .012); g = []
                for q in range(m * 4 + 1): z = D - 2 * D * (j + q / 4) / nw; o = .055 * prof[q % 4]; a = V(sx * W, y0, z) + up * (L * i / nr - .05); g.append([tuple(a + nn * (o + lift)), tuple(a + up * (L / nr + .05) + nn * (o * .85))])
                k.grid(g if sx > 0 else [e[::-1] for e in g]); j += m
        k.mat('planks', '#8c7152', 1.2); q = [V(sx * W, y0, D), V(sx * W, y0, -D), V(0, y + h, -D), V(0, y + h, D)]; q2 = [p - V(0, .07, 0) for p in q]; k.add([tuple(p) for p in (q2[::-1] if sx > 0 else q2)], [(0, 1, 2, 3)])
        for e in ((1, 2), (3, 0), (0, 1)): t = [q[e[0]], q2[e[0]], q2[e[1]], q[e[1]]]; k.add([tuple(p) for p in (t if sx > 0 else t[::-1])], [(0, 1, 2, 3)])
        for j in range(round(2 * D / .62) + 1): z = -D + .1 + j * (2 * D - .2) / round(2 * D / .62); e = V(sx * (W - .06), y0 - .13, z); k.loft([[(e.x + o.x, e.y + o.y, z + dz) for dz, o in ((-.04, V(0, 0, 0)), (.04, V(0, 0, 0)), (.04, V(0, .12, 0)), (-.04, V(0, .12, 0)))][::1], [(e.x - sx * .55 + o.x, e.y + .55 * sl + o.y, z + dz) for dz, o in ((-.04, V(0, 0, 0)), (.04, V(0, 0, 0)), (.04, V(0, .12, 0)), (-.04, V(0, .12, 0)))]][::sx])
    k.mat('plaster', tones[0], 1.1, rough=.95); n = round(2 * D / .42)
    for i in range(n): z = D - 2 * D * i / n; k.tube([(0, y + h + .055, z + .03), (0, y + h + .03, z - 2 * D / n)], [.125, .105], 7, (False, False))
def gutter(k, w, d, y, h, over):
    sl = h / (w / 2); W = w / 2 + over; D = d / 2 + over; y0 = y - over * sl; k.mat('metal', '#6d7472', rough=1.3)
    for sx in (-1, 1): k.grid([[(sx * (W + .07 + .07 * math.cos(t)), y0 + .02 - .07 * math.sin(t), z) for t in (math.pi * j / 5 for j in range(6))][::sx] for z in (D, -D)], two=True); k.tube([(sx * (W + .07), y0 - .04, d / 2 + .1), (sx * (W - .05), y0 - .22, d / 2 + .1), (sx * (w / 2 + .07), y0 - .42, d / 2 - .05), (sx * (w / 2 + .07), .1, d / 2 - .05)], .04, 6)
def casement(k, c, u, w, h, trim=None, frame='#ece5d6', cur='#8f8776'):
    """A window in its reveal: raised surround, stone sill, timber sash with glazing bars, curtains behind the glass and louvred shutters."""
    k.push(local(c, u)); k.mat('plaster', '#efe8da', 1.2); t = .11
    for b, sz in (((0, h / 2 + t / 2, .045), (w + 2 * t, t, .09)), ((-w / 2 - t / 2, 0, .045), (t, h, .09)), ((w / 2 + t / 2, 0, .045), (t, h, .09))): k.box(b, sz, .012)
    k.mat('concrete', '#c9c0ae', 1); k.box((0, -h / 2 - .045, .09), (w + 2 * t + .1, .09, .2), .015); k.mat('glass', '#5a4826', rough=.3, em=.8, flags=NIGHT); k.quad((-w / 2, -h / 2, .012), (w / 2, -h / 2, .012), (w / 2, h / 2, .012), (-w / 2, h / 2, .012))
    k.mat('fabric', cur, .5, em=.35, flags=NIGHT)
    for s in (-1, 1): g = [[(s * (w / 2 - f * w * .30), yy, .016 + .008 * (i % 2)) for yy in (-h / 2, h / 2)] for i, f in enumerate((0, .25, .5, .75, 1))]; k.grid(g[::-1] if s < 0 else g, two=True)
    k.mat('white', frame, rough=.9); e = .045
    for b, sz in (((0, h / 2 - e / 2, .035), (w, e, .05)), ((0, -h / 2 + e / 2, .035), (w, e, .05)), ((-w / 2 + e / 2, 0, .035), (e, h, .05)), ((w / 2 - e / 2, 0, .035), (e, h, .05)), ((0, 0, .04), (.06, h, .055)), ((0, h * .16, .032), (w, .028, .035))): k.box(b, sz)
    if trim:
        k.mat('planks', trim, .7); sw = w / 2 + .02
        for s in (-1, 1):
            x0 = s * (w / 2 + t + sw / 2 + .01)
            for b, sz in (((x0, h / 2 - .035, .04), (sw, .07, .04)), ((x0, -h / 2 + .035, .04), (sw, .07, .04)), ((x0, 0, .04), (sw, .06, .04)), ((x0 - sw / 2 + .03, 0, .04), (.06, h, .042)), ((x0 + sw / 2 - .03, 0, .04), (.06, h, .042))): k.box(b, sz)
            for i in range(14): yy = -h / 2 + .09 + (h - .18) * (i + .5) / 14; k.quad((x0 - sw / 2 + .05, yy - .035, .056), (x0 + sw / 2 - .05, yy - .035, .056), (x0 + sw / 2 - .05, yy + .035, .022), (x0 - sw / 2 + .05, yy + .035, .022))
    k.pop()
def entry(k, c, w, h, tint):
    k.push(local(c, (1, 0, 0))); k.mat('plaster', '#efe8da', 1.2); t = .14
    for b, sz in (((0, h + t / 2, .06), (w + 2 * t, t, .12)), ((-w / 2 - t / 2, h / 2, .06), (t, h, .12)), ((w / 2 + t / 2, h / 2, .06), (t, h, .12))): k.box(b, sz, .015)
    k.mat('planks', tint, .8); k.box((0, h / 2, .02), (w, h, .05)); [k.box((sx * w * .24, yy, .055), (w * .36, hh, .03), .01) for sx in (-1, 1) for yy, hh in ((h * .24, h * .36), (h * .68, h * .40))]; k.mat('metal', '#b59a55'); k.sphere((w * .40, h * .47, .10), .035, 7, 5); k.mat('concrete', '#c9c0ae', 1.2); k.box((0, -.06, .5), (w + .8, .16, 1.0), .025); k.box((0, -.18, .85), (w + 1.2, .14, 1.0), .025)
    k.mat('metal', '#3a3f40', rough=1.2); k.tube([(w / 2 + .42, h * .86, 0), (w / 2 + .42, h * .92, .16), (w / 2 + .42, h * .84, .22)], .014, 5); k.lathe([(.02, .02), (.09, -.04), (.075, -.05)], 8, (w / 2 + .42, h * .84, .22)); k.mat('white', '#ffd9a0', em=4, flags=NIGHT); k.sphere((w / 2 + .42, h * .84 - .1, .22), .05, 7, 5); k.pop()
def cottage(i, wall, tones, trim, w, d, h, floors, ext, lod=0):
    k = Kit(); H = h * floors; y = .15 + H; rh = w * .27; k.mat('cliff', '#d9ccb4', 1.6); k.box((0, -.55, 0), (w + .16, 1.9, d + .16), .05); k.mat('plaster', wall, 2.6); k.box((0, .15 + H / 2, 0), (w, H, d), .03)
    for sz in (-1, 1): q = [(-w / 2, y, sz * d / 2), (w / 2, y, sz * d / 2), (0, y + rh, sz * d / 2)]; k.add(q if sz > 0 else q[::-1], [(0, 1, 2)])
    if lod: gable(k, w, d, y, rh, .38, '#f2d3c0')
    else: tiles(k, w, d, y, rh, .38, tones, 30 + i); gutter(k, w, d, y, rh, .38)
    W = casement if not lod else (lambda k, c, u, w, h, trim=None: (windows(k, c, u, w, h, 1, 1, 1, 1, .8, '#5a4826', NIGHT), trim and shutter(k, c, u, w, h, trim)))
    for f in range(floors):
        yy = .15 + f * h + h * .55
        for sx in (-1, 1): W(k, (sx * w * .29, yy, d / 2), (1, 0, 0), .92, 1.25, trim); W(k, (-sx * w * .24, yy, -d / 2), (-1, 0, 0), .92, 1.25, trim); [W(k, (sx * w / 2, yy, z), (0, 0, -sx), .85, 1.2, trim) for z in (-d * .23, d * .23)]
    if not lod: k.mat('metal', '#3a3f40'); k.push(local((0, y + rh * .42, d / 2 + .01), (1, 0, 0))); k.lathe([(.26, 0), (.26, .05), (.2, .05), (.2, 0)], 14); k.pop()
    entry(k, (0, .15, d / 2), 1.0, 2.15, trim); cx, cz = -w * .22, -d * .22; top = y + rh + .55; k.mat('plaster', wall, 2.6); k.box((cx, (y + top) / 2, cz), (.52, top - y, .52), .02); k.mat('concrete', '#c9c0ae', 1); k.box((cx, top + .04, cz), (.68, .1, .68), .02); k.mat('plaster', tones[0], 1); k.lathe([(.11, 0), (.1, .32), (.13, .34), (.13, .38), (.08, .38)], 9, (cx, top + .08, cz))
    if ext == 'porch':
        k.mat('planks', '#8a765c', 1.4); [k.box((x, 1.3, d / 2 + 2.1), (.12, 2.4, .12), .015) for x in (-w * .46, -w * .16, w * .16, w * .46)]; k.box((0, 2.53, d / 2 + 2.1), (w + .3, .16, .12), .015); [k.loft([[(x + dx, yy + dy, zz) for dx, dy in ((-.035, 0), (.035, 0), (.035, .11), (-.035, .11))][::-1] for yy, zz in ((2.52, d / 2 + 2.35), (2.78, d / 2))]) for x in (-w / 2 + .1 + j * (w - .2) / 9 for j in range(10))]
        k.mat('corrugated', '#cfd4cf', 1.6, rough=1.2); k.add([(-w * .53, 2.64, d / 2 + 2.45), (w * .53, 2.64, d / 2 + 2.45), (w * .53, 2.92, d / 2), (-w * .53, 2.92, d / 2)], [(0, 1, 2, 3), (3, 2, 1, 0)]); k.mat('planks', '#a08b6c', 1.4); k.box((0, .06, d / 2 + 1.15), (w, .16, 2.3), .02)
    if ext == 'balcony':
        k.mat('planks', '#a08b6c', 1.4); k.box((0, h + .12, d / 2 + .6), (w * .84, .1, 1.25), .02); [k.box((x, h - .02, d / 2 + .55), (.09, .16, 1.15), .01) for x in (-w * .38, -w * .13, w * .13, w * .38)]; R3 = [(-w * .41, h + .17, d / 2 + .05), (-w * .41, h + .17, d / 2 + 1.18), (w * .41, h + .17, d / 2 + 1.18), (w * .41, h + .17, d / 2 + .05)]; k.mat('planks', '#ddd5c2', .8)
        for a, b in zip(R3, R3[1:]): a, b = V(a), V(b); [k.cyl(p := a.lerp(b, j / n), p + V(0, .92, 0), .016, n=4, caps=(False, False)) for n in [max(2, round((b - a).length / (.13 if not lod else .6)))] for j in range(n + 1)]; k.tube([a + V(0, .94, 0), b + V(0, .94, 0)], .035, 6)
    if ext == 'side':
        k.mat('plaster', wall, 2.6); k.box((w / 2 + 1.45, 1.2, -.4), (2.9, 2.3, d * .7), .03); z0, z1, x0, x1 = d * .35 - .1, -d * .35 - .7, w / 2, w / 2 + 3.15; k.mat('corrugated', '#c8b6a6', 1.6, rough=1.3); k.add([(x1, 2.32, z0), (x1, 2.32, z1), (x0, 3.05, z1), (x0, 3.05, z0)], [(0, 1, 2, 3), (3, 2, 1, 0)]); W(k, (w / 2 + 2.9, 1.45, -.4), (0, 0, -1), 1.2, .9, None)
    for sx in (-1, 1): k.mat('plaster', '#b9683f', .8); k.lathe([(.13, 0), (.19, .3), (.22, .34), (.17, .34)], 10, (sx * 1.0, .16, d / 2 + .5), (True, True)); k.nc = k.m @ V(sx * 1.0, .4, d / 2 + .5); k.mat('foliage', '#ffffff', flags=FOLIAGE); [k.quad(*[(sx * 1.0 + math.cos(a) * x, yy, d / 2 + .5 + math.sin(a) * x) for x, yy in ((-.34, .36), (.34, .36), (.34, .95), (-.34, .95))], uv=((.5, 1), (1, 1), (1, .5), (.5, .5))) for a in (.3, 1.4, 2.4)]; k.nc = None
    return k
CLAY = (('#b96a45', '#c47a52', '#a85c3c', '#cf8f66', '#96543a'), ('#a9593c', '#b86b49', '#8f4c35', '#c07f5c', '#7f4836'), ('#c08058', '#cf9468', '#ad6c49', '#d9a67c', '#9c6246'), ('#a4583f', '#b4684a', '#8a4a38', '#bd8262', '#784637'))
for i, a in enumerate((('#e8d3a6', CLAY[0], '#4f7f86', 7, 6, 2.75, 1, 'porch'), ('#d99b7a', CLAY[1], '#6f8f7c', 6.4, 6.4, 2.7, 2, 'balcony'), ('#ebe4d6', CLAY[2], '#a5553a', 7.6, 5.8, 2.8, 1, 'side'), ('#a9c3c2', CLAY[3], '#d8d0bd', 6, 7, 2.7, 2, 'balcony'))): lods(P, f'cottage-{i}', cottage, [(i, *a, 0), (i, *a, 1)], [16, 110], ground=0); P.meshes
def boathouse():
    k = Kit(); w, d, h = 9, 13, 4.2; k.mat('concrete', '#cbbfa8'); k.box((0, -.9, 0), (w + .5, 2.2, d + .5), .06); k.mat('planks', '#a2493a', 2)
    for sx in (-1, 1): k.box((sx * w / 2, h / 2 + .2, 0), (.18, h, d), .02)
    k.box((0, h / 2 + .2, -d / 2), (w, h, .18), .02); [k.box((sx * w * .4, h / 2 + .2, d / 2), (w * .2, h, .18), .02) for sx in (-1, 1)]; k.box((0, h - .2, d / 2), (w * .6, .9, .18), .02); gable(k, w, d, h + .2, 2.9, .6, '#e8e0da', 'corrugated'); k.mat('planks', '#a2493a', 2); [k.add([(-w / 2, h + .2, sz * d / 2), (w / 2, h + .2, sz * d / 2), (0, h + 3.1, sz * d / 2)][::sz], [(0, 1, 2)]) for sz in (-1, 1)]; k.mat('planks', CREAM, 1.4)
    for sx in (-1, 1): k.box((sx * w * .3, h / 2 - .05, d / 2 + .06), (.16, h - .5, .1)); k.box((sx * (w / 2 + .02), h / 2 + .2, d / 2 + .03), (.22, h, .2)); k.push(at(sx * w * .47, 0, d / 2 + .3, -sx * .5)); k.mat('planks', '#fdf1dc', 1.2); k.box((sx * 1.2, h / 2 - .1, .0), (2.5, h - .7, .1), .02); k.pop(); k.mat('planks', CREAM, 1.4)
    k.mat('paint', TEAL); k.box((0, h + 1.05, d / 2 + .14), (5, 1.0, .1), .03); k.push(at(0, h + 1.05, d / 2 + .2)); k.mat('white', CREAM, em=.35, flags=NIGHT); k.text('BOATS', .75, .05); k.pop(); windows(k, (w / 2 + .09, 2.4, -1), (0, 0, -1), 1.3, 1.1, 3, 1, 3.2, 1, .8, '#6b5528', NIGHT); windows(k, (-w / 2 - .09, 2.4, -1), (0, 0, 1), 1.3, 1.1, 3, 1, 3.2, 1, .8, '#6b5528', NIGHT); return k
P.simple('boathouse', boathouse(), (1, .5, .15), dist=[6, 18, 70], ground=0)
def pier(L=8, w=3.2):
    k = Kit(); k.mat('planks', '#cdb48c', 1.3); n = 14
    for i in range(n): k.box((R.uniform(-.03, .03), 1.42 + R.uniform(-.01, .01), -L / 2 + (i + .5) * L / n), (w, .09, L / n - .05), .012)
    k.mat('planks', '#9c8462', 1.6); [k.box((sx * w * .4, 1.24, 0), (.2, .26, L), .02) for sx in (-1, 1)]; k.mat('bark', '#9a8468', 1)
    for sx in (-1, 1):
        for z in (-L / 4, L / 4): k.cyl((sx * w * .46, -5, z), (sx * w * .46, 2.05, z), .17, .15, 9, uv=(1, 1.2)); k.mat('rope', '#e6d5ae', .3); k.cyl((sx * w * .46, 1.62, z), (sx * w * .46, 1.82, z), .19, n=9, caps=(False, False)); k.mat('bark', '#9a8468', 1)
    k.cyl((-w * .46, .1, -L / 4), (w * .46, 1.1, -L / 4), .08, n=6); return k
P.simple('pier', pier(), (1, .4, .12), dist=[7, 20, 70])
def slip():
    """The slipway: concrete ramp 9 m wide that runs from the quay down into the water, with timber skids."""
    k = Kit(); k.mat('concrete', '#e2d6bd', 4); y0, y1, z0, z1 = 1.0, -2.6, 11, -13; q = [(-4.5, y0, z0), (4.5, y0, z0), (4.5, y1, z1), (-4.5, y1, z1)]; k.quad(*q, uv=((0, 6), (2.2, 6), (2.2, 0), (0, 0)))
    for sx in (-1, 1): a = [(sx * 4.5, y0 + .28, z0), (sx * 4.9, y0 + .28, z0), (sx * 4.9, y1 + .28, z1), (sx * 4.5, y1 + .28, z1)]; k.add(a if sx > 0 else a[::-1], [(0, 1, 2, 3)]); b = [(sx * 4.5, y0 - .4, z0), (sx * 4.5, y0 + .28, z0), (sx * 4.5, y1 + .28, z1), (sx * 4.5, y1 - .4, z1)]; k.add(b if sx > 0 else b[::-1], [(0, 1, 2, 3)]); c = [(sx * 4.9, y0 + .28, z0), (sx * 4.9, y0 - 4, z0), (sx * 4.9, y1 - 2, z1), (sx * 4.9, y1 + .28, z1)]; k.add(c if sx > 0 else c[::-1], [(0, 1, 2, 3)])
    k.mat('planks', '#a58c66', 1.4)
    for sx in (-1.3, 1.3): k.add([(sx - .12, y0 + .09, z0 - .5), (sx + .12, y0 + .09, z0 - .5), (sx + .12, y1 + .09, z1), (sx - .12, y1 + .09, z1), (sx - .12, y0 - .05, z0 - .5), (sx + .12, y0 - .05, z0 - .5), (sx + .12, y1 - .05, z1), (sx - .12, y1 - .05, z1)], [(0, 1, 2, 3), (0, 3, 7, 4), (1, 5, 6, 2), (0, 4, 5, 1)])
    k.mat('concrete', '#e2d6bd', 4); k.box((0, -.9, 14), (14, 3.8, 6), .08); k.mat('metal', '#3d474d'); [k.lathe([(.16, 1.0), (.14, 1.35), (.22, 1.42), (.2, 1.52), (.02, 1.54)], 10, (sx * 5.6, 0, 12)) for sx in (-1, 1)]; return k
P.simple('slipway', slip(), (1, 1), dist=[14, 90])
def light():
    k = Kit(); k.mat('concrete', '#d8ccb4'); k.lathe([(3.4, -3), (3.2, .4), (3.0, .5), (.1, .5)], 20); n = 7; r0, r1, H = 2.1, 1.35, 14
    for i in range(n): a = i / n; b = (i + 1) / n; k.mat('plaster', (CREAM, '#f0562f')[i % 2]); k.lathe([(r0 + (r1 - r0) * a, .5 + H * a), (r0 + (r1 - r0) * b, .5 + H * b)], 22, uv=(4, 3))
    k.mat('paint', INK); k.lathe([(1.35, 14.4), (2.0, 14.6), (2.0, 14.8), (.1, 14.8)], 22); rail(k, [(1.9 * math.cos(t), 14.8, 1.9 * math.sin(t)) for t in (6.283 * j / 14 for j in range(15))], .95, 9, .03, 2, 4); k.mat('glass', '#fff0c0', rough=.4, em=3.4, flags=NIGHT); k.lathe([(1.05, 14.8), (1.05, 16.5)], 14); k.mat('paint', '#f0562f'); k.lathe([(1.4, 16.5), (1.3, 16.8), (.6, 17.6), (.12, 17.9), (.1, 18.6), (.02, 18.7)], 16); k.mat('paint', INK); [k.cyl((1.07 * math.cos(t), 14.8, 1.07 * math.sin(t)), (1.07 * math.cos(t), 16.5, 1.07 * math.sin(t)), .05, n=4) for t in (6.283 * j / 7 for j in range(7))]
    door(k, (0, .55, 2.05), (1, 0, 0), .95, 2.0, TEAL); [windows(k, (0, 4 + 3.6 * i, 2.02 - (4 + 3.6 * i) * .055), (1, 0, 0), .5, .8, 1, 1, 1, 1, .8, '#6b5528', NIGHT) for i in range(3)]; return k
P.simple('lighthouse', light(), (1, .45, .14), dist=[5, 16, 80], ground=0)
def hut():
    k = Kit(); k.mat('concrete', '#cbbfa8'); k.box((0, -.6, 0), (5, 1.6, 4), .05); k.mat('planks', TEAL, 1.8); k.box((0, 1.55, 0), (4.4, 2.8, 3.4), .03); gable(k, 4.4, 3.4, 2.95, 1.5, .5, '#fff0e6'); k.mat('planks', TEAL, 1.8); [k.add([(-2.2, 2.95, sz * 1.7), (2.2, 2.95, sz * 1.7), (0, 4.45, sz * 1.7)][::sz], [(0, 1, 2)]) for sz in (-1, 1)]
    k.mat('planks', '#efe0c0', 1.4); k.box((0, 1.3, 2.0), (3.2, .1, .8), .02); k.mat('glass', '#5b4a28', em=.9, flags=NIGHT); k.quad((-1.5, 1.36, 1.72), (1.5, 1.36, 1.72), (1.5, 2.5, 1.72), (-1.5, 2.5, 1.72)); 
    for i in range(7): x = -1.8 + i * .6; k.mat('fabric', (ORANGE, CREAM)[i % 2], 1); k.quad((x - .3, 2.4, 2.9), (x + .3, 2.4, 2.9), (x + .3, 2.85, 1.72), (x - .3, 2.85, 1.72), two=True, aux=[(.1, .4, i * .1)] * 2 + [(0, 0, 0)] * 2)
    k.mat('paint', CREAM); k.box((0, 3.45, 1.76), (2.6, .62, .06), .02); k.push(at(0, 3.45, 1.8)); k.mat('white', '#e8642e'); k.text('ICE & BAIT', .4, .04); k.pop(); return k
P.simple('hut', hut(), (1, .45, .15), dist=[8, 22, 80], ground=0)
def dolly():
    """A beach trolley: balloon tyres, galvanised frame, two carpeted bunks and a winch post at the bow (-z)."""
    k = Kit(); k.mat('metal', '#aab0b2', rough=1.1); T = lambda pts, r: k.tube(pts, r, 8); T([(-.52, .2, .42), (.52, .2, .42)], .028); T([(0, .24, -1.62), (0, .24, 1.1)], .034); T([(0, .24, -.95), (.36, .24, .1), (.36, .24, 1.15)], .024); T([(0, .24, -.95), (-.36, .24, .1), (-.36, .24, 1.15)], .024); T([(-.36, .24, 1.1), (.36, .24, 1.1)], .024); T([(0, .24, -1.6), (0, .62, -1.98)], .03); T([(-.2, .63, -1.98), (.2, .63, -1.98)], .02); T([(0, .24, -1.38), (0, .72, -1.5)], .028)
    for sx in (-1, 1): [T([(sx * .30, .22, z), (sx * .30, .40, z)], .02) for z in (-.35, .95)]; k.mat('fabric', '#30363a', .6); k.push(Matrix.Translation((sx * .30, .425, .3)) @ rotZ(sx * .28)); k.box((0, 0, 0), (.13, .06, 1.9), .02); k.pop(); tyre(k, (sx * .62, .2, .42), .125, .2, 'x', '#2a2d2f', 18); k.mat('white', '#d8dad6', rough=.8); k.cyl((sx * .53, .2, .42), (sx * .70, .2, .42), .085, n=14); k.mat('metal', '#aab0b2', rough=1.1)
    k.mat('white', '#1c1f21', rough=1.2); k.tube([(-.1, .76, -1.5), (.1, .76, -1.5)], .05, 10); k.cyl((-.21, .63, -1.98), (-.11, .63, -1.98), .028, n=8); k.cyl((.11, .63, -1.98), (.21, .63, -1.98), .028, n=8); return k
P.simple('dolly', dolly(), (1, .35), dist=[14, 60])
def crate():
    k = Kit(); k.mat('planks', '#d2ae78', 1); 
    for y in range(4): [k.box((0, .1 + y * .2, sz * .36), (1.0, .17, .04), .008) for sz in (-1, 1)]; [k.box((sx * .5, .1 + y * .2, 0), (.04, .17, .72), .008) for sx in (-1, 1)]
    [k.box((sx * .46, .4, sz * .32), (.07, .8, .07)) for sx in (-1, 1) for sz in (-1, 1)]; k.box((0, .04, 0), (.96, .04, .7)); k.mat('paint', '#f0884a'); [k.sphere((R.uniform(-.36, .36), .6 + R.uniform(0, .16), R.uniform(-.24, .24)), .13, 6, 4) for _ in range(12)]; return k
P.simple('crate', crate(), (1, .35), dist=[12, 45])
def barrel(): k = Kit(); k.mat('planks', '#b98a56', .8); k.lathe([(.02, 0), (.27, 0), (.33, .25), (.35, .45), (.33, .65), (.27, .9), (.24, .9), (.23, .84), (.02, .84)], 14, uv=(3, 1)); k.mat('metal', '#6a7074'); [k.lathe([(r, y), (r + .012, y + .01), (r + .012, y + .06), (r, y + .07)], 14) for r, y in ((.30, .1), (.347, .33), (.347, .52), (.30, .74))]; return k
P.simple('barrel', barrel(), (1, .35), dist=[12, 45])
def trapc(): k = Kit(); k.mat('planks', '#c4a272', .8); [k.box((0, .04, z), (.75, .05, .07)) for z in (-.45, -.15, .15, .45)]; k.tube([(-.36, .05, -.5), (-.36, .05, .5)], .02, 4); k.mat('rope', '#4f9b86', .4); [k.tube([(.36 * math.cos(t), .05 + .42 * math.sin(t), z) for t in (math.pi * j / 7 for j in range(8))], .022, 4) for z in (-.48, -.16, .16, .48)]; [k.tube([(.36 * math.cos(t), .05 + .42 * math.sin(t), -.48), (.36 * math.cos(t), .05 + .42 * math.sin(t), .48)], .012, 3, (False, False)) for t in (math.pi * j / 9 for j in range(10))]; return k
P.simple('lobster-pot', trapc(), (1, .4), dist=[14, 45])
def brolly():
    k = Kit(); k.mat('planks', '#efe0c0'); k.cyl((0, -.2, 0), (0, 2.5, 0), .035, n=6)
    for i in range(10): a = 6.283 * i / 10; b = 6.283 * (i + 1) / 10; k.mat('fabric', '#ffffff' if i % 2 else '#fdf1dc', 1, flags=0 if i % 2 else NOTINT); p = lambda t, r, y: (math.cos(t) * r, y, math.sin(t) * r); k.add([(0, 2.55, 0), p(a, .9, 2.32), p(b, .9, 2.32), p(a, 1.6, 1.98), p(b, 1.6, 1.98), p(a, 1.6, 1.8), p(b, 1.6, 1.8)], [(0, 2, 1), (1, 2, 4, 3), (3, 4, 6, 5), (0, 1, 2), (3, 4, 2, 1), (5, 6, 4, 3)], aux=[(0, 0, 0)] * 3 + [(.1, .2, i * .1)] * 2 + [(.1, .5, i * .1)] * 2)
    return k
P.simple('umbrella', brolly(), (1, .5), dist=[12, 60])
def lounger(): k = Kit(); k.mat('planks', '#f3e6ca'); [k.box((sx * .3, .28, .1), (.05, .05, 1.8)) for sx in (-1, 1)]; [k.box((sx * .3, .14, z), (.05, .28, .05)) for sx in (-1, 1) for z in (-.6, .8)]; k.mat('fabric', '#ffffff', .8); k.grid([[(-.29, y, z), (.29, y, z)] for y, z in ((.72, -1.05), (.32, -.5), (.29, .2), (.32, 1.0))][::-1], two=True); return k
P.simple('lounger', lounger(), (1,), dist=[45])
def net():
    k = Kit(); k.mat('bark', '#c9b28e', 1); [k.cyl((x, -.4, 0), (x, 2.2, 0), .06, n=6) for x in (-1.8, 0, 1.8)]; k.cyl((-2, 2.05, 0), (2, 2.05, 0), .045, n=6); k.mat('rope', '#2f8f86', .3)
    for i in range(15): x = -1.8 + i * .257; k.tube([(x, 2.05, 0), (x + .06, 1.2, .3 + .12 * math.sin(i)), (x, .35, .5 + .1 * math.sin(i * 2))], .012, 3, (False, False), aux=[(0, 0, 0), (.2, .3, i * .07), (.3, .5, i * .07)])
    for j in range(7): y = 1.85 - j * .25; k.tube([(-1.8 + i * .6, y, .5 * (2.05 - y) / 1.7 + .08 * math.sin(i * 2 + j)) for i in range(7)], .012, 3, (False, False), aux=[(.12, .3, i * .1) for i in range(7)])
    k.mat('paint', ORANGE); [k.sphere((-1.7 + i * .57, .35, .52), .09, 6, 4) for i in range(7)]; return k
P.simple('net-rack', net(), (1, .5), dist=[10, 45])
def lamp(): k = Kit(); k.mat('metal', '#2d4650', rough=1.1); k.lathe([(.16, -.2), (.15, .3), (.07, .45), (.055, 3.6), (.03, 3.7)], 9); k.tube([(0, 3.6, 0), (0, 3.95, 0), (0, 4.0, .35), (0, 3.9, .6)], .03, 5); k.lathe([(.04, .1), (.2, -.02), (.24, -.12)], 9, (0, 3.85, .6)); k.mat('white', '#ffd9a0', em=5, flags=NIGHT); k.sphere((0, 3.74, .6), .11, 7, 5); return k
P.simple('lamp', lamp(), (1, .4), dist=[14, 80])
def seawall(): k = Kit(); k.mat('cliff', '#f4e6cc', 3); k.box((0, .1, 0), (8, 3.4, 1.4), .12); k.mat('concrete', '#e9dcc2'); k.box((0, 1.88, 0), (8.05, .2, 1.7), .04); return k
P.simple('seawall', seawall(), (1, 1), dist=[14, 80])
def sign():
    k = Kit(); k.mat('bark', '#c9b28e'); [k.cyl((x, -.5, 0), (x, 4.2, 0), .11, n=8) for x in (-2.6, 2.6)]; k.mat('planks', TEAL, 1.6); k.box((0, 3.3, 0), (6, 1.5, .14), .03); k.mat('planks', CREAM, 1.6); k.box((0, 4.1, 0), (6.2, .12, .2)); k.box((0, 2.5, 0), (6.2, .12, .2))
    for sz in (-1, 1): k.push(at(0, 3.3, sz * .09, 0 if sz > 0 else math.pi)); k.mat('white', CREAM, em=.3, flags=NIGHT); k.text('HOME COVE', .9, .05); k.pop()
    return k
P.simple('sign-cove', sign(), (1, .5), dist=[12, 60]); P.save()
