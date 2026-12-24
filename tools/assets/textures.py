"""Builds public/tex: one albedo and one packed normal/roughness/occlusion image per material layer.
Run with Blender's own Python, which has numpy:  .tools/blender/4.5/python/bin/python3.11 tools/assets/textures.py [layer ...]
Photographic sources are CC0 from polyhaven.com; everything else is generated here."""
import sys, os, re, subprocess, json, urllib.request, concurrent.futures as cf
import numpy as np
if "SSL_CERT_FILE" not in os.environ and os.path.exists("/etc/ssl/certs/ca-certificates.crt"): os.environ["SSL_CERT_FILE"] = "/etc/ssl/certs/ca-certificates.crt"  # the bundled Python ships without a CA store
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); SRC = ROOT + '/.tools/tex/src'; OUT = ROOT + '/public/tex'; N = 1024
os.makedirs(SRC, exist_ok=True); os.makedirs(OUT, exist_ok=True)
NAMES = re.findall(r"'(\w+)'", open(ROOT + '/src/gfx/materials.ts').read().split('MAT_NAMES = [')[1].split(']')[0])
# layer: (polyhaven id, target mean sRGB or None, contrast, saturation kept, normal strength, roughness multiplier)
PH = {
 'sand': ('aerial_beach_01', (226, 200, 156), 1.0, .6, 1.2, 1), 'seabed': ('sand_03', (216, 202, 168), .8, .5, 1.3, 1), 'grass': ('leafy_grass', (92, 96, 50), 1.15, .9, 1.4, 1), 'cliff': ('rock_face_03', (178, 152, 122), 1.0, .8, 1.3, 1),
 'rock': ('rock_08', (132, 131, 128), 1.1, .5, 1.3, 1), 'mud': ('brown_mud', (92, 78, 58), 1.0, 1, 1.2, .75), 'moss': ('forrest_ground_01', (72, 72, 42), 1.1, .8, 1.4, 1), 'blacksand': ('coast_sand_05', (46, 44, 47), 1.0, .4, 1.1, .9), 'basalt': ('dark_rock_02', (60, 57, 60), 1.2, .5, 1.3, .9),
 'snow': ('snow_02', (232, 238, 247), .7, .5, 1.2, .9), 'gravel': ('gravel_floor', (128, 124, 118), 1.0, .4, 1.2, 1), 'concrete': ('concrete_wall_004', (168, 167, 162), .9, .5, 1.1, 1), 'asphalt': ('asphalt_04', (74, 75, 80), 1.0, .5, 1.2, .95),
 'planks': ('wood_planks_grey', (196, 190, 182), 1.0, .3, 1.2, .95), 'plaster': ('plastered_wall', (228, 225, 218), 1.0, .3, 1.3, 1), 'rooftile': ('clay_roof_tiles', (196, 98, 62), 1.1, .9, 1.2, .9), 'rust': ('rusty_metal_04', (142, 100, 82), 1.0, 1, 1.2, 1),
 'corrugated': ('box_profile_metal_sheet', (206, 206, 206), .8, 0, 1.2, .9), 'bark': ('bark_willow', (112, 92, 74), 1.1, .8, 1.3, 1), 'palm': ('palm_tree_bark', (150, 130, 106), 1.1, .8, 1.3, 1), 'fabric': ('denim_fabric_04', (206, 206, 206), .5, 0, .9, 1), 'brick': ('factory_brick', (150, 88, 66), 1.0, .9, 1.2, 1),
 'coral': ('coral_mud_01', (214, 204, 200), .9, .3, 1.4, 1), 'thatch': ('reed_roof_04', (176, 146, 96), 1.0, .8, 1.2, 1),
}
rng = np.random.default_rng(11)
def fetch(job):
    url, path = job
    if os.path.exists(path): return
    for k in range(4):
        try: d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=25).read(); open(path + '.part', 'wb').write(d); os.replace(path + '.part', path); return
        except Exception as e: err = e
    raise err
def load(path, gray=False, size=N):
    c = 1 if gray else 3; r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'scale={size}:{size}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'gray' if gray else 'rgb24', '-'], capture_output=True, check=True); a = np.frombuffer(r.stdout, np.uint8).reshape(size, size, c).astype(np.float32) / 255; return a[..., 0] if gray else a
def save(a, path, q):
    a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); h, w = a.shape[:2]; fmt = 'gray' if a.ndim == 2 else ('rgba' if a.shape[2] == 4 else 'rgb24'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', f'{w}x{h}', '-i', '-', '-c:v', 'libwebp', '-quality', str(q), '-compression_level', '6', '-pix_fmt', 'yuva420p' if fmt == 'rgba' else 'yuv420p', path], input=a.tobytes(), check=True)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
def noise(n, cells, seed=0, size=N):
    """tiling fbm"""
    r = np.random.default_rng(seed); o = np.zeros((size, size), np.float32); amp = 1; tot = 0
    for k in range(n):
        c = cells * 2 ** k
        if c > size // 2: break
        g = r.random((c, c), np.float32); x = np.arange(size) * c / size; i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); j = (i + 1) % c; a = g[i][:, i] * (1 - f) + g[i][:, j] * f; b = g[j][:, i] * (1 - f) + g[j][:, j] * f; o += amp * (a * (1 - f[:, None]) + b * f[:, None]); tot += amp; amp *= .55
    return o / tot
def worley(cells, seed=0, size=N, warp=None):
    r = np.random.default_rng(seed); p = r.random((cells, cells, 2)); y, x = np.mgrid[0:size, 0:size].astype(np.float32) * cells / size
    if warp is not None: x = x + warp[0]; y = y + warp[1]
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int); d1 = np.full((size, size), 9., np.float32); d2 = d1.copy(); cid = np.zeros((size, size), int)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            q = p[(iy + b) % cells, (ix + a) % cells]; d = np.hypot(ix + a + q[..., 0] - x, iy + b + q[..., 1] - y); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); cid = np.where(near, ((iy + b) % cells) * cells + (ix + a) % cells, cid); d1 = np.minimum(d1, d)
    return d1, d2, cid
def nrm(h, k):
    """height (in texel-ish units) to a GL-style normal map (+y up the image)"""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = np.sqrt(dx * dx + dy * dy + 1); return np.stack([-dx / l, dy / l], -1) * .5 + .5
def pack(n, r, ao):
    o = np.zeros((2 * N, 2 * N), np.float32); o[:N, :N] = n[..., 0]; o[:N, N:] = n[..., 1]; o[N:, :N] = r; o[N:, N:] = ao; return o
one = np.ones((N, N), np.float32); rgb = lambda r, g, b: np.stack([one * r / 255, one * g / 255, one * b / 255], -1)
def flat(col, rough, var=.0, h=None, k=0):
    a = rgb(*col); v = noise(5, 4, 3)
    return a * (1 + (v[..., None] - .5) * var), nrm(h if h is not None else one * 0, k), one * rough + (v - .5) * var * .5, one
# Mean colour of real foliage in sunlight-neutral light. The scans come out two to three times too bright, which is what makes plants look painted.
LEAF = {'jacaranda': (82, 100, 44), 'islandtree': (72, 86, 34), 'smalltree': (58, 84, 40), 'shrubs': (92, 98, 52), 'undergrowth': (84, 94, 46), 'pachira': (50, 74, 30), 'leaf': (70, 96, 36), 'foliage': (66, 88, 36)}
def blur(a, r):
    for ax in (0, 1):
        c = np.cumsum(np.concatenate([np.repeat(np.take(a, [0], ax), r + 1, ax), a, np.repeat(np.take(a, [-1], ax), r, ax)], ax), ax); a = (np.take(c, range(2 * r + 1, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)
    return a
def leaves(name, a):
    al = a[..., 3]; c = lin(np.clip(a[..., :3], 0, 1)).astype(np.float32); m = (al > .5).astype(np.float32); l = c @ np.array([.2126, .7152, .0722], np.float32); H = N // 2; t = lin(np.array(LEAF[name], np.float32) / 255); out = np.zeros_like(c); al = al.copy()
    for j in range(2):
        for i in range(2):  # every cell is one plant or spray: bring each to the same mean, keep its hue spread
            q = slice(j * H, j * H + H), slice(i * H, i * H + H); mm = m[q]; w = mm.sum() + 1; mean = (c[q] * mm[..., None]).sum((0, 1)) / w; lm = (l[q] * mm).sum() / w; tl = t @ np.array([.2126, .7152, .0722]); hue = c[q] * (tl / lm); out[q] = hue * .45 + c[q] * (t / np.maximum(mean, 1e-4)) * .55
    # Leaves shade their neighbours: deepen what lies below its surroundings, and the heart of each clump.
    b = blur(l * m, 6) / np.maximum(blur(m, 6), .05); k = np.clip(l / np.maximum(b, 1e-3), .3, 2.2) ** .7; heart = blur(blur(m, 26), 26); out *= (k * (1.12 - .42 * np.clip(heart * 1.25 - .25, 0, 1)))[..., None]
    if name in ('jacaranda', 'islandtree', 'smalltree', 'pachira'):  # no straight cuts where a spray reaches the edge of its cell
        y, x = np.mgrid[0:N, 0:N].astype(np.float32); u, v = (x % H) / H, (y % H) / H; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); al *= (e > .012 + .085 * np.clip(noise(4, 24, 77) * 2.2 - .6, 0, 1))
    return np.concatenate([srgb(np.clip(out, 0, 1)), al[..., None]], -1)
def gen(name):
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
    if name == 'white': return flat((255, 255, 255), .62, .03)
    if name == 'paint': f = noise(3, 64, 5); s = noise(6, 6, 9); return rgb(250, 250, 250) * (.97 + .03 * s[..., None]), nrm(f, .09), .30 + (s - .5) * .16, one
    if name == 'metal': b = np.repeat(rng.random((N, 1), np.float32), N, 1); b = (b + np.roll(b, 1, 0)) / 2 * .5 + noise(6, 8, 4) * .5; return rgb(206, 208, 212) * (.86 + .24 * b[..., None]), nrm(b, .5), .30 + b * .22, one
    if name == 'glass': return flat((30, 42, 50), .06)
    if name == 'carbon':
        c = 64; i = (x * c).astype(int); j = (y * c).astype(int); t = ((i + j) // 2) % 2; fx = (x * c) % 1; fy = (y * c) % 1; h = np.where(t == 0, np.sin(fx * np.pi), np.sin(fy * np.pi)); return rgb(34, 35, 38) * (.7 + .5 * h[..., None] * (.75 + .5 * t[..., None])), nrm(h, 1.6), .28 + .1 * (1 - h), one
    if name == 'foam':  # the net that bubbles draw on the sea: red = coarse to fine strands, evenly distributed so that a threshold equals a cover; green = froth; blue = lumps
        w = (noise(5, 5, 61) - .5) * 2.2, (noise(5, 5, 62) - .5) * 2.2; P = np.zeros((N, N), np.float32)
        for c, k, amp in ((6, 5.5, .5), (13, 5, .42), (29, 4.5, .30), (61, 4, .20)): d1, d2, _ = worley(c, 60 + c, warp=(w[0] * c / 9, w[1] * c / 9)); P += amp * np.exp(-(d2 - d1) * k) * (.45 + .9 * noise(4, 6, 63 + c))
        P += noise(6, 9, 64) * .34; eq = lambda q: (np.argsort(np.argsort(q.ravel())).reshape(N, N) / (N * N - 1)).astype(np.float32); d1, d2, _ = worley(90, 65, warp=(w[0] * 3, w[1] * 3)); e1, e2, _ = worley(200, 66); f = eq(np.clip(1 - d1, 0, 1) * .55 + np.clip(1 - e1, 0, 1) * .45); lump = eq(noise(6, 10, 67)); R = eq(P); return srgb(np.stack([R, f, lump], -1)), nrm(f * 1.2 + lump * 6, 1.0), .5 * one, one
    if name == 'rope':
        t = (x * 8 + y * 8) % 1; h = np.sin(t * np.pi) ** .7; f = np.sin((x * 8 - y * 40) * 2 * np.pi) * .5 + .5; hh = h * .85 + f * .15; return rgb(205, 180, 134) * (.5 + .6 * hh[..., None]), nrm(hh, 6), .9 * one, .5 + .5 * h
    if name == 'ice':  # glacier ice: the breaks and relief of a scanned rock face, blue where it is deep and white where air and frost have got in
        d = lin(load(SRC + '/rock_face_03_diff.jpg')) @ np.array([.2126, .7152, .0722]); ao = load(SRC + '/rock_face_03_ao.jpg', True); L = d / np.maximum(blur(np.pad(d, 200, 'wrap'), 90)[200:-200, 200:-200], 1e-3); lo, hi = np.percentile(L, (4, 96)); L = np.clip((L - lo) / (hi - lo), 0, 1); f = noise(4, 5, 21); g = noise(5, 40, 24); t = np.clip(L * .62 + ao * .55 + (f - .5) * .8 - .22, 0, 1); t = t * t * (3 - 2 * t)
        a = np.array([.42, .70, .83]) * (1 - t[..., None]) + np.array([.86, .93, .955]) * t[..., None]; a = a * (.90 + .16 * g[..., None]) * (.62 + .38 * ao[..., None] ** .8); n = load(SRC + '/rock_face_03_nor_gl.jpg'); return np.clip(a, 0, 1), np.clip((n[..., :2] - .5) * 1.05 + .5, 0, 1), np.clip(.30 + .42 * t + (g - .5) * .2, .12, 1), ao
    if name == 'lava':
        w = noise(4, 6, 31) * 1.3; d1, d2, _ = worley(6, 32, warp=(w, w[::-1])); d3, d4, _ = worley(15, 33, warp=(w * 2.2, w[::-1] * 2.2)); e = np.minimum(d2 - d1, (d4 - d3) * .8 + .05); g = np.exp(-e * 15); f = noise(6, 8, 34); g = np.clip(g * (0.6 + .9 * f), 0, 1); crust = rgb(38, 32, 32) * (.6 + .8 * f[..., None])
        hot = np.stack([np.clip(g * 1.9, 0, 1), np.clip(g * 1.35 - .32, 0, 1) * .85, np.clip(g * 1.3 - .8, 0, 1) * .6], -1); return np.maximum(crust * (1 - g[..., None]), hot), nrm(np.clip(e * 3, 0, 1) * 6 + f * 3, 1.3), .9 - g * .4, one - g * .2
    if name == 'window':  # 8 x 8 bays of a tower facade: glass, blinds, some rooms lit
        r = np.random.default_rng(5); a = np.zeros((N, N, 3), np.float32); R = np.full((N, N), .75, np.float32); H = np.zeros((N, N), np.float32); B = N // 8
        for j in range(8):
            for i in range(8):
                y0, x0 = j * B, i * B; a[y0:y0 + B, x0:x0 + B] = np.array([150, 152, 156]) / 255 * (.95 + .1 * r.random()); s = (slice(y0 + 22, y0 + B - 14), slice(x0 + 10, x0 + B - 10)); lit = r.random() < .46; c = np.array([[255, 214, 150], [255, 236, 205], [190, 224, 255], [255, 190, 120]][r.integers(4)]) / 255 if lit else np.array([26, 38, 50]) / 255; hh, ww = B - 36, B - 20; g = np.linspace(1, .62, hh)[:, None, None]; pane = np.ones((hh, ww, 3)) * c * g
                if lit:
                    for _ in range(r.integers(1, 4)): p, q, w = r.integers(0, ww - 14), r.integers(hh // 3, hh), r.integers(8, 30); pane[q:, p:p + w] *= .35
                if r.random() < .4: k = int(hh * r.uniform(.2, .7)); st = (np.arange(k) % 5 < 4)[:, None, None]; pane[:k] = pane[:k] * .3 + np.array([.8, .77, .7]) * (.55 if lit else .22) * st
                a[s] = pane; R[s] = .08; H[s] = -1; a[y0 + 22:y0 + B - 14, x0 + B // 2 - 2:x0 + B // 2 + 2] = .22; R[y0 + 22:y0 + B - 14, x0 + B // 2 - 2:x0 + B // 2 + 2] = .5
        return a, nrm(H, 2.2), R, one
    if name == 'decal':  # atlas, 4 x 4 cells: stripes, checker, hazard, chevrons, numbers, wave emblem
        a = np.ones((N, N, 3), np.float32); C = N // 4
        def cell(i, j, f): yy, xx = np.mgrid[0:C, 0:C].astype(np.float32) / C; a[j * C:(j + 1) * C, i * C:(i + 1) * C] = f(xx, yy)
        mix = lambda m, p, q: np.where(m[..., None] > .5, np.array(p) / 255, np.array(q) / 255)
        cell(0, 0, lambda u, v: mix(((u * 8).astype(int) + (v * 8).astype(int)) % 2, (18, 20, 24), (246, 246, 240))); cell(1, 0, lambda u, v: mix(((u + v) * 6 % 1 > .5), (255, 196, 0), (24, 24, 26))); cell(2, 0, lambda u, v: mix(((np.abs(u - .5) + v) * 4 % 1 > .5), (255, 92, 32), (250, 246, 238))); cell(3, 0, lambda u, v: mix((v * 4 % 1 > .5), (226, 40, 44), (250, 248, 244)))
        cell(0, 1, lambda u, v: mix((v * 4 % 1 > .5), (0, 150, 190), (250, 248, 244))); cell(1, 1, lambda u, v: mix((v * 4 % 1 > .5), (30, 160, 80), (250, 248, 244))); cell(2, 1, lambda u, v: mix(((np.abs(u - .5) + v) * 3 % 1 > .5), (0, 196, 214), (10, 40, 58)))
        def wave(u, v): yy = .5 + .16 * np.sin(u * 2 * np.pi) ; m = (np.abs(v - yy) < .07) | (np.abs(v - yy - .2) < .05) | (np.abs(v - yy + .2) < .05); return mix(m, (255, 255, 255), (255, 92, 40))
        cell(3, 1, wave); cell(0, 2, lambda u, v: mix((u * 4 % 1 > .5), (255, 60, 150), (30, 20, 60))); cell(1, 2, lambda u, v: mix((u * 6 % 1 > .5), (255, 205, 60), (250, 246, 236))); cell(2, 2, lambda u, v: mix((u * 6 % 1 > .5), (230, 60, 60), (250, 246, 236))); cell(3, 2, lambda u, v: mix((u * 6 % 1 > .5), (40, 120, 200), (250, 246, 236)))
        cell(0, 3, lambda u, v: np.ones((C, C, 3)) * np.array([255, 92, 40]) / 255); cell(1, 3, lambda u, v: np.ones((C, C, 3)) * np.array([0, 180, 200]) / 255); cell(2, 3, lambda u, v: np.ones((C, C, 3)) * np.array([255, 205, 60]) / 255); cell(3, 3, lambda u, v: np.ones((C, C, 3)) * .96)
        return a, nrm(noise(3, 64, 5), 1.0), .42 * one, one
    p = f'{ROOT}/.tools/tex/{name}.npz'  # photographed in Blender: atlas.py and scan.py
    if os.path.exists(p): z = np.load(p); a = z['a']; return (leaves(name, a) if name in LEAF else a), z['n'], z['r'], z['ao']
    raise KeyError(name)
def build(i):
    name = NAMES[i]
    if name in PH:
        pid, tgt, con, satk, ns, rm = PH[name]; f = {k: f'{SRC}/{pid}_{k}.jpg' for k in ('diff', 'nor_gl', 'rough', 'ao')}
        if not os.path.exists(f['rough']):
            d = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{pid}', headers={'User-Agent': 'asset-fetch/1.0'}), timeout=60)); low = {k.lower(): v for k, v in d.items()}
            for k, alts in dict(ao=['ao'], nor_gl=['nor_gl'], diff=['diffuse', 'diff', 'col', 'color', 'col_1', 'coll1', 'col1', 'albedo'], rough=['rough', 'roughness']).items():
                q = next((low[x] for x in alts if x in low), None)
                if q: fetch((q['2k']['jpg']['url'], f[k]))
                elif k != 'ao': raise SystemExit(f'{pid}: no {k} in {list(d)}')
        a = lin(load(f['diff'])); m = a.mean((0, 1)); l = a @ np.array([.2126, .7152, .0722]); L = l.mean(); a = l[..., None] * (1 - satk) + a * satk; a = a / np.maximum(a.mean((0, 1)), 1e-4); a = np.maximum(a, 0) ** con; a = a / a.mean((0, 1)); t = lin(np.array(tgt, np.float32) / 255); a = srgb(np.clip(a * t, 0, 1))
        n = load(f['nor_gl']); n = np.clip((n[..., :2] - .5) * ns + .5, 0, 1); r = np.clip(load(f['rough'], True) * rm, .05, 1); ao = load(f['ao'], True) if os.path.exists(f['ao']) else one
    else: a, n, r, ao = gen(name)
    save(a, f'{OUT}/a{i:02d}.webp', 84 if a.shape[2] == 4 else 82); save(pack(n, r, ao), f'{OUT}/n{i:02d}.webp', 72 if name not in ('snow', 'plaster', 'paint', 'white', 'glass') else 60)
    return f"{i:2d} {name:10s} {os.path.getsize(f'{OUT}/a{i:02d}.webp') // 1024:5d} KB {os.path.getsize(f'{OUT}/n{i:02d}.webp') // 1024:5d} KB"
if __name__ == '__main__':
    pick = [NAMES.index(a) for a in sys.argv[1:]] or range(len(NAMES))
    with cf.ThreadPoolExecutor(6) as ex:
        for s in ex.map(build, pick): print(s, flush=True)
    print('total', sum(os.path.getsize(OUT + '/' + f) for f in os.listdir(OUT)) // 1024, 'KB')
