"""Spectators from the MPFB human generator: six adults, posed on their rig and dressed by body region. Writes .tools/scan/crowd-N.npz for common.py."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import addon_utils
os.makedirs(ROOT + '/.tools/scan', exist_ok=True)
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True); from bl_ext.user_default.mpfb.services.humanservice import HumanService
SKIN, HAIR, SHIRT, LEGS, SHOE = range(5)
def macro(g, age, mus, wt, h, a, c, f): return dict(gender=g, age=age, muscle=mus, weight=wt, proportions=.6, height=h, cupsize=.4, firmness=.6, race=dict(asian=a, caucasian=c, african=f))
# pose: arm directions (upper, lower) for the left side and the right, in Blender axes: +x the figure's left, -y forward, +z up
UP = ((.55, -.18, .82), (.10, -.22, 1)); HI = ((.75, -.2, .55), (.22, -.12, 1)); DOWN = ((.20, .02, -1), (.10, -.30, -1)); CLAP = ((.34, -.42, -.84), (-.52, -.80, .34)); LAP = ((.22, -.34, -.92), (-.16, -.92, -.30)); HIP = ((.62, .22, -.76), (-.62, -.42, -.52))
WHO = [
 dict(m=macro(0, .55, .5, .5, .5, .3, .5, .2), arms=(UP, HI), long=1, sleeve=.45, leg=.62, turn=.1), dict(m=macro(1, .6, .55, .55, .5, .2, .7, .1), arms=(CLAP, CLAP), long=0, sleeve=.5, leg=1, turn=-.1),
 dict(m=macro(0, .5, .5, .5, .5, .1, .3, .6), arms=(LAP, LAP), sit=1, long=1, sleeve=.45, leg=.6), dict(m=macro(1, .5, .7, .45, .6, .0, .1, .9), arms=(DOWN, UP), long=0, sleeve=.5, leg=.55, turn=.15),
 dict(m=macro(1, .82, .45, .66, .45, .1, .8, .1), arms=(HIP, DOWN), long=0, sleeve=.95, leg=1, turn=.2), dict(m=macro(1, .55, .5, .5, .5, .6, .3, .1), arms=(LAP, CLAP), sit=1, long=0, sleeve=.5, leg=1)]
def aim(rig, bone, d):
    p = rig.pose.bones[bone]; h = p.head.copy(); q = (p.tail - p.head).rotation_difference(Vector(d)); p.matrix = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h) @ p.matrix; bpy.context.view_layer.update()
def spin(rig, bone, a, ax='Z'):
    p = rig.pose.bones[bone]; h = p.head.copy(); p.matrix = Matrix.Translation(h) @ Matrix.Rotation(a, 4, ax) @ Matrix.Translation(-h) @ p.matrix; bpy.context.view_layer.update()
conv = lambda a: np.stack([-a[:, 0], a[:, 2], a[:, 1]], 1).astype(np.float64)
def coords(o): e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); c = np.array([tuple(o.matrix_world @ v.co) for v in me.vertices]); e.to_mesh_clear(); return conv(c)
for i, W in enumerate(WHO):
    clean(); b = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=.1, macro_detail_dict=W['m']); rig = HumanService.add_builtin_rig(b, 'game_engine', import_weights=True); [setattr(m, 'show_viewport', m.type == 'ARMATURE') for m in b.modifiers]; bpy.context.view_layer.update()
    rest = coords(b); names = {g.index: g.name for g in b.vertex_groups}; bones = {x.name for x in rig.data.bones}; N = len(rest); w = {}
    for v in b.data.vertices:
        for g in v.groups:
            n = names[g.group]
            if n in bones: w.setdefault(n, np.zeros(N))[v.index] = g.weight
    s = lambda *k: sum((v for n, v in w.items() if any(n.startswith(q) for q in k)), np.zeros(N)); body = np.zeros(N, bool); gi = b.vertex_groups['body'].index
    for v in b.data.vertices: body[v.index] = any(g.group == gi and g.weight > .5 for g in v.groups)
    J = lambda n, t=0: conv(np.array([tuple((rig.matrix_world @ (rig.data.bones[n].tail_local if t else rig.data.bones[n].head_local)))]))[0]
    for sd, A in zip(('l', 'r'), W['arms']): sx = 1 if sd == 'l' else -1; aim(rig, 'upperarm_' + sd, (A[0][0] * sx, *A[0][1:])); aim(rig, 'lowerarm_' + sd, (A[1][0] * sx, *A[1][1:])); aim(rig, 'hand_' + sd, (A[1][0] * sx * .5, *A[1][1:]))
    if W.get('sit'):
        for sd, sx in (('l', 1), ('r', -1)): aim(rig, 'thigh_' + sd, (sx * .16, -1, -.04)); aim(rig, 'calf_' + sd, (sx * .02, .06, -1)); aim(rig, 'foot_' + sd, (sx * .15, -1, -.32))
        spin(rig, 'spine_01', .10, 'X')
    else: aim(rig, 'thigh_l', (.10, -.03, -1)); aim(rig, 'calf_l', (.04, .05, -1)); aim(rig, 'thigh_r', (-.07, -.10, -1)); aim(rig, 'calf_r', (-.03, .10, -1))
    spin(rig, 'spine_02', W.get('turn', 0)); spin(rig, 'head', W.get('turn', 0) * 1.6); v = coords(b)
    # what each point wears
    r = np.full(N, SKIN); head = s('head') > .5; hc = v[head & body].mean(0); hr = rest[head & body]; c0 = np.array([0, (hr[:, 1].min() + hr[:, 1].max()) / 2, (hr[:, 2].min() + hr[:, 2].max()) / 2]); q = rest - c0
    crown = (q[:, 1] - .052 + .62 * np.minimum(q[:, 2] + .035, .06) > 0) | ((q[:, 2] > .012) & (q[:, 1] > (-.13 if W['long'] else -.045))); r[(s('head', 'neck') > .5) & crown] = HAIR
    arm = np.zeros(N)
    for sd in 'lr':
        a, e, h = J('upperarm_' + sd), J('lowerarm_' + sd), J('hand_' + sd); on = s('upperarm_' + sd, 'lowerarm_' + sd, 'hand_' + sd, 'thumb', 'index', 'middle', 'ring', 'pinky') > .5; d = h - a; t = ((rest - a) @ d) / (d @ d); same = np.sign(rest[:, 0]) == np.sign(a[0]); arm = np.where(on & same, t, arm)
    torso = (s('spine', 'clavicle', 'breast', 'upperarm', 'lowerarm') > .5) & (arm < W['sleeve']); r[torso] = SHIRT; hip = (J('thigh_l')[1] + .06); knee, foot = J('calf_l')[1], J('foot_l')[1]; yl = hip - (hip - foot) * W['leg']; low = s('pelvis', 'thigh', 'calf') > .4; r[low & (rest[:, 1] <= hip) & (rest[:, 1] > yl)] = LEGS; r[low & (rest[:, 1] > hip)] = SHIRT; r[(s('foot', 'ball') > .5)] = SHOE
    neck = J('neck_01'); r[(r == SHIRT) & (rest[:, 1] > neck[1] + .012) & (np.abs(rest[:, 0]) < .075)] = SKIN
    F = [tuple(p.vertices) for p in b.data.polygons if all(body[x] for x in p.vertices)]; E = np.array(list({tuple(sorted((f[k], f[(k + 1) % len(f)]))) for f in F for k in range(len(f))})); deg = np.zeros(N); np.add.at(deg, E[:, 0], 1); np.add.at(deg, E[:, 1], 1)
    soft = np.isin(r, (HAIR, SHIRT, LEGS, SHOE)) & ~((r == SHIRT) & (arm > .9)); same = r[E[:, 0]] == r[E[:, 1]]
    for _ in range(26): z = np.zeros_like(v); np.add.at(z, E[:, 0], v[E[:, 1]]); np.add.at(z, E[:, 1], v[E[:, 0]]); m = z / np.maximum(deg, 1)[:, None]; v = np.where(soft[:, None], v + (m - v) * .5, v)
    freg = np.array([np.bincount(r[list(f)], minlength=5).argmax() for f in F]); ek = {}  # hems: the line between two regions is relaxed along itself, so that it no longer follows the mesh
    for fi, f in enumerate(F):
        for k in range(len(f)): ek.setdefault(tuple(sorted((f[k], f[(k + 1) % len(f)]))), []).append(freg[fi])
    H = np.array([e for e, q in ek.items() if len(q) == 2 and q[0] != q[1]]); hd = np.zeros(N); np.add.at(hd, H[:, 0], 1); np.add.at(hd, H[:, 1], 1); on = hd > 1
    for _ in range(24): z = np.zeros_like(v); np.add.at(z, H[:, 0], v[H[:, 1]]); np.add.at(z, H[:, 1], v[H[:, 0]]); m = z / np.maximum(hd, 1)[:, None]; v = np.where(on[:, None], v + (m - v) * .5, v)
    near = np.zeros(N); np.maximum.at(near, E[:, 0], on[E[:, 1]] * 1.); np.maximum.at(near, E[:, 1], on[E[:, 0]] * 1.); near = (near > 0) & ~on & (hd == 0)
    for _ in range(8): z = np.zeros_like(v); np.add.at(z, E[:, 0], v[E[:, 1]]); np.add.at(z, E[:, 1], v[E[:, 0]]); m = z / np.maximum(deg, 1)[:, None]; v = np.where(near[:, None], v + (m - v) * .5, v)
    n = np.zeros_like(v)
    for f in F: a = v[list(f)]; k = np.cross(a[2] - a[0], a[-1] - a[1]); n[list(f)] += k
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); v = v + n * np.array([0, .020, .016, .015, .010])[r][:, None]
    if W.get('sit'): v[:, 1] -= v[body][:, 1].min()
    v[:, 1] -= v[body][:, 1].min(); mid = v[body & (s('pelvis') > .5)].mean(0); v -= np.array([mid[0], 0, mid[2]]); reg = freg; used = sorted({x for f in F for x in f}); mp = np.full(N, -1); mp[used] = range(len(used)); eye = v[head & body]; hands = [v[(s('hand_' + sd) > .5) & body].mean(0) for sd in 'lr']; top = eye[:, 1].max()
    np.savez_compressed(f'{ROOT}/.tools/scan/crowd-{i}.npz', v=v[used].astype(np.float32), f=np.array([[*mp[list(f)], *([-1] * (4 - len(f)))] for f in F], np.int32), r=reg.astype(np.int8), head=np.array([*eye.min(0), *eye.max(0)], np.float32), hands=np.array(hands, np.float32)); print('crowd', i, len(used), 'verts, top', round(float(top), 2), 'regions', np.bincount(reg, minlength=5), 'width', np.ptp(v[used], 0).round(2))
