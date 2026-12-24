"""Stunt tracks: ribbon, rails, ribs, booster gates, pylons and falling water, straight from the frames the physics uses."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
D = json.load(open(ROOT + '/.tools/bake/frames.json')); LIP_W, LIP_H, DISH, THICK = 1.45, 1.4, .022, .55
LOOK = dict(flume=('#ff6a1f', '#fff1d6', '#18a7bd', '#ffd23f', 0), canopy=('#ffab17', '#2f9e4f', '#fbf3df', '#ffef9a', 0), skyway=('#6a2be0', '#12e6ff', '#20204a', '#ff3fa4', 1.7), caldera=('#ff4318', '#ffc531', '#3a2f33', '#ffb020', 1.3), wreckpipe=('#f5bd14', '#2b3138', '#54666f', '#fff2a0', 0), luge=('#45bdf2', '#ffffff', '#dff2fb', '#b7f3ff', .6), skycircuit=('#ff6a1f', '#ffffff', '#1c7fc4', '#ffd23f', .7))
def prof(x, hw, half):
    a = abs(x); e = a - (hw - LIP_W); y = DISH * x * x
    if e > 0: y += LIP_H * min(e / LIP_W, 1) ** 2
    if half > 0: R = hw * 1.02; q = min(a / R, .985); y = y * (1 - half) + R * (1 - math.sqrt(1 - q * q)) * half
    return y
class Tr:
    def __init__(s, t): s.__dict__.update(t); s.P, s.T, s.R, s.U = (np.array(t[k], float).reshape(-1, 3) for k in 'ptru'); s.look = LOOK.get(t['id'], ('#ff6a1f', '#fff1d6', '#18a7bd', '#ffd23f', 0))
    def pt(s, i, x, y): return tuple(s.P[i] + s.R[i] * x + s.U[i] * y)
XT = {0: [-1, -.985, -.95, -.9, -.84, -.78, -.7, -.55, -.35, -.12, .12, .35, .55, .7, .78, .84, .9, .95, .985, 1], 1: [-1, -.96, -.88, -.78, -.68, -.4, 0, .4, .68, .78, .88, .96, 1], 2: [-1, -.85, -.68, 0, .68, .85, 1]}
def ribbon(k, t, i0, i1, lod):
    deck, lip, under, glow, em = t.look; step = (2, 4, 8)[lod]; idx = list(range(i0, i1, step)) + [i1]; xs = XT[lod]; rows, uvs = [], []; ice = t.id == 'luge'
    for i in idx: hw = t.w[i]; rows.append([t.pt(i, x * hw, prof(x * hw, hw, t.half[i])) for x in xs]); uvs.append([(x * hw / 2, -i * t.ds / 2) for x in xs])
    n = len(xs); m = len([x for x in xs if x <= -.77]) - 1  # columns that belong to the coloured lip
    def cols(a, b, mat): k.grid([r[a:b + 1] for r in rows], [u[a:b + 1] for u in uvs])
    k.mat('ice' if ice else 'paint', deck, 2, rough=1, flags=FILM); cols(m, n - 1 - m, None); rail = ('', 'skyway', 'caldera', 'luge', 'skycircuit').index(t.id) if em else 0  # lit rails: the shader lets their light fall down the wall, so u counts from the rail
    if rail: uvs = [[((hw - abs(x) * hw) / 2, -i * t.ds / 2) for x in xs] for i in idx for hw in (t.w[i],)]
    k.mat('paint', lip, 2, em=rail / 16, flags=FILM | (NIGHT if rail else 0)); cols(0, m, None); cols(n - 1 - m, n - 1, None)
    # shell: rounded edge, flank, belly
    secs = {0: 6, 1: 4, 2: 3}[lod]; k.mat('ice' if ice else 'paint', under, 3, rough=.8 if ice else 1)
    for s in (-1, 1):
        g = []
        for i in idx:
            hw = t.w[i]; h = prof(hw, hw, t.half[i]); hf = t.half[i]; q = [(hw, h), (hw + .09, h + .05), (hw + .2, h - .02), (hw + .22, h - .2), (hw * (.86 - .1 * hf) + .1, -THICK * .55 + hf * .5), (hw * .62, -THICK)]; q = [q[j] for j in ((0, 1, 2, 3, 4, 5) if lod == 0 else (0, 2, 4, 5) if lod == 1 else (0, 3, 5))]; g.append([t.pt(i, s * x, y) for x, y in q])
        k.grid(g if s < 0 else [r[::-1] for r in g]) if False else k.grid([r[::-1] for r in g] if s < 0 else g)
    k.grid([[t.pt(i, t.w[i] * .62, -THICK), t.pt(i, -t.w[i] * .62, -THICK)] for i in idx])
    if lod < 2:
        k.mat('paint', glow if em else lip, 2, em=max(em * 1.3, 0), flags=NIGHT if em else 0)  # hand rail along the crest of the lip
        for s in (-1, 1): k.tube([t.pt(i, s * (t.w[i] + .1), prof(t.w[i], t.w[i], t.half[i]) + .07) for i in idx], .075, 6 if lod == 0 else 4, (False, False))
        k.mat('metal' if not ice else 'ice', '#dfe6ea', 2, rough=1)
        for i in range(i0 + 4, i1, 8 if lod == 0 else 16):  # cross ribs under the belly
            hw = t.w[i]; a, b = (max(0, i - 0), i); r = [[t.pt(i, x * hw, y) for x, y in ((-.66, -THICK - .22), (.66, -THICK - .22), (.8, -THICK * .8), (.66, -THICK + .02), (-.66, -THICK + .02), (-.8, -THICK * .8))]]; d = t.T[i] * .11; k.loft([[tuple(np.array(q) - d) for q in r[0]], [tuple(np.array(q) + d) for q in r[0]]])
def ends(k, t, i, s):
    deck, lip, under, glow, em = t.look; hw = t.w[i]; xs = XT[1]; top = [t.pt(i, x * hw, prof(x * hw, hw, t.half[i])) for x in xs]; bot = [t.pt(i, x * hw * .8, -THICK) for x in xs]; k.mat('paint', lip, 2); k.grid([top, bot] if s < 0 else [bot, top])
def gate(k, t, i, lod):
    """Booster: an arch over the deck with chevrons that glow, and rollers at its feet."""
    deck, lip, under, glow, em = t.look; hw = t.w[i] + .55; h = 5.2; y0 = -.4; arc = [(-hw, y0), (-hw, h * .55), (-hw * .82, h * .86), (-hw * .45, h), (hw * .45, h), (hw * .82, h * .86), (hw, h * .55), (hw, y0)]; T = t.T[i]; k.mat('paint', '#20262c', 2, rough=.8); k.tube([t.pt(i, x, y) for x, y in arc], .3, 8 if lod == 0 else 5); c = '#ffb52e' if t.id != 'skyway' else '#ff3fa4'
    for s in (-1, 1): k.mat('white', c, 1, em=5.5); k.tube([tuple(np.array(t.pt(i, x * .955, y * .97)) + T * s * .2) for x, y in arc[1:-1]], .07, 5, (False, False))
    k.mat('paint', '#ff6a1f', 2); B = np.stack([t.R[i], t.U[i], -T], 1); M = Matrix(((*B[0], t.P[i][0]), (*B[1], t.P[i][1]), (*B[2], t.P[i][2]), (0, 0, 0, 1))); k.push(M)
    for s in (-1, 1): k.box((s * hw, 1.4, 0), (.75, 2.2, 1.5), .12); k.mat('white', c, 1, em=4.5); k.box((s * (hw - .39), 1.5, 0), (.05, 1.3, 1.0), .02); k.mat('paint', '#ff6a1f', 2)
    k.box((0, h + .15, 0), (hw * .95, .75, .55), .1); k.mat('white', c, 1, em=5)
    for q in range(-2, 3):
        for z in (-.29, .29): k.add([(q * .85 - .28, h - .1, z), (q * .85, h + .42, z), (q * .85 + .28, h - .1, z), (q * .85 + .12, h - .1, z), (q * .85, h + .14, z), (q * .85 - .12, h - .1, z)], [(0, 5, 4, 1), (1, 4, 3, 2)] if z > 0 else [(1, 4, 5, 0), (2, 3, 4, 1)])
    k.pop(); k.mat('white', c, 1, em=2.6)  # painted chevrons along the powered strip
    for j in range(5):
        a = i + 3 + j * 4
        if a + 3 >= t.n or not t.solid[a + 3]: break
        for s in (-1, 1):
            P = [(0, a + 3), (s * t.w[a] * .5, a), (s * t.w[a] * .5, a + 1), (0, a + 4 if a + 4 < t.n else a + 3)]; q = [t.pt(ii, x, prof(x, t.w[ii], t.half[ii]) + .025) for x, ii in P]; k.add(q, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)])
def falls(k, t, i0, i1):
    """Curtains of water running off the low edge."""
    r = rand(hash_(t.id) + i0); k.mat('foliage', '#ffffff', 2, flags=128)
    for i in range(i0 + 6, i1 - 8, 26):
        y = t.P[i][1]; s = 1 if t.R[i][1] < 0 else -1
        if y < 2.5 or t.U[i][1] < .55 or r.random() < .3: continue
        L = r.randint(5, 9); hw = [t.w[j] + .24 for j in (i, i + L)]; fall = min(y + .5, r.uniform(7, 15)); rows = []; out = t.R[i] * s; n = 6
        for q in range(n + 1): f = q / n; rows.append([tuple(np.array(t.pt(j, s * hw[jj], prof(t.w[j], t.w[j], t.half[j]) - .1)) + out * (.9 * f ** .5 + .3 * f) * np.array([1, 0, 1]) + np.array([0, -1, 0]) * fall * f ** 1.6) for jj, j in enumerate((i, i + L))])
        k.grid(rows, [[(0, f / n), (L * t.ds / 3, f / n)] for f in range(n + 1)], two=True)
def hash_(s): return sum(ord(c) * (i + 7) for i, c in enumerate(s)) * 131
def pylon(k, p, look, lod):
    deck, lip, under, glow, em = look; x, z, top, g = p['x'], p['z'], p['top'], max(p['ground'], p['bottom']); h = top - g; n = 12 if lod == 0 else 6; k.mat('concrete', '#e8e6df', 4)
    k.cyl((x, g - 1, z), (x, max(1.1, g + .8), z), 1.5, 1.35, n); y = max(1.1, g + .8); k.mat('rust', '#c9c4bc', 3) ; k.cyl((x, y, z), (x, min(y + .5, top), z), 1.0, .85, n); k.mat('paint', '#fbf6ea', 3); k.cyl((x, y, z), (x, top - .3, z), .62, .55, n, (False, False)); k.mat('paint', deck, 2)
    for a in range(1, int((top - y) // 9) + 1): k.cyl((x, y + a * 9 - .4, z), (x, y + a * 9 + .4, z), .7, .7, n)
    k.mat('paint', lip if not em else '#ffffff', 2); k.cyl((x, top - 1.4, z), (x, top + .35, z), .6, 1.5, n)
def main(ids):
    for t in map(Tr, D['tracks']):
        kick = t.id.startswith('kick-')
        if ids and (('kick' if kick else t.id) not in ids): continue
        if not kick or 'P' not in globals(): globals()['P'] = Pack('track-kickers' if kick else 'track-' + t.id)
        pk = globals()['P']; i = 0; C = 64; k0 = 0
        while i < t.n - 1:
            if not t.solid[i] or not t.solid[i + 1]: i += 1; continue
            j = i
            while j < t.n - 1 and t.solid[j + 1] and j - i < C: j += 1
            if t.n - 1 - j < 12 and t.solid[t.n - 1]: j = t.n - 1
            L = []; org = None
            for lod in range(3):
                k = Kit(); ribbon(k, t, i, j, lod)
                if i == 0 or not t.solid[i - 1]: ends(k, t, i, 1)
                if j == t.n - 1 or not t.solid[min(j + 1, t.n - 1)]: ends(k, t, j, -1)
                for b in t.boosters:
                    if i <= b['i'] < j and lod < 2: gate(k, t, b['i'], lod)
                if lod < 2: falls(k, t, i, j)
                L.append((k, k.styles, 1))
            pk.add(f'{t.id}:{k0}', L, dist=[4.2, 13], ao_dist=2.6, rays=14, smooth=50); k0 += 1; i = j
        ps = [p for p in D['pylons'] if p['track'] == t.id]; ps.sort(key=lambda p: (round(p['x'] / 60), p['z']))
        for a in range(0, len(ps), 4):
            L = []
            for lod in (0, 1):
                k = Kit(); [pylon(k, p, t.look, lod) for p in ps[a:a + 4]]; L.append((k, k.styles, 1))
            pk.add(f'{t.id}:p{a // 4}', L, dist=[4], ao_dist=2, rays=10)
        if not kick: pk.save(); del globals()['P']
    if 'P' in globals(): globals()['P'].save()
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; main(a)
if not a: open(ROOT + '/tools/bake/tracks.stamp', 'w').write(D['stamp'] + '\n')
