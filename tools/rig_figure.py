"""Step 2 of 3 for an unrigged Meshy figure (docs/ASSET_INTAKE.md, "Rigging a
figure"): skin weights, and the traveller's rest pose.

    python3 tools/rig_figure.py figure reduced.glb rest.json out

`rest.json` comes from `node tools/assemble-figure.mjs rest rest.json`. Writes
out.json, out.pos, out.nrm, out.idx and out.wgt for assemble-figure.mjs.
Needs Blender as a module (pip install bpy==5.3.1), like tools/seax_model.py.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

figure, source, rest_file, out = sys.argv[1:5]
spec = json.loads((Path(__file__).parent / 'figures.json').read_text())[figure]
P = {k: np.array(v, float) for k, v in spec['joints'].items()}
for k, v in list(P.items()):
    if k.startswith('Left'):
        P['Right' + k[4:]] = v * [-1, 1, 1]
SIDES = ('Left', 'Right')
PARENT = {'Spine': 'Hips', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck', 'HeadTop_End': 'Head'}
for s in SIDES:
    PARENT |= {s + 'Shoulder': 'Spine2', s + 'Arm': s + 'Shoulder', s + 'ForeArm': s + 'Arm', s + 'Hand': s + 'ForeArm',
               s + 'HandEnd': s + 'Hand', s + 'UpLeg': 'Hips', s + 'Leg': s + 'UpLeg', s + 'Foot': s + 'Leg',
               s + 'ToeBase': s + 'Foot', s + 'ToeEnd': s + 'ToeBase'}
TAIL = {p: c for c, p in PARENT.items() if not c.endswith(('Shoulder', 'UpLeg'))}
NAMES = list(TAIL)

# The figure in metres, Y up, feet on the ground.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
obj = next(o for o in bpy.data.objects if o.type == 'MESH')
V = np.array([obj.matrix_world @ v.co for v in obj.data.vertices])
V = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)
lo, hi = V.min(0), V.max(0)
V = (V - [(lo[0] + hi[0]) / 2, lo[1], 0]) * spec['height'] / (hi[1] - lo[1])

# Points all over the surface: a light mesh has few corners along an arm.
corners = V[[list(f.vertices) for f in obj.data.polygons if len(f.vertices) == 3]]
spots = np.array([(i, j, 5 - i - j) for i in range(6) for j in range(6 - i)]) / 5
SKIN = np.einsum('sk,tkc->tsc', spots, corners).reshape(-1, 3)
# A skirt can stand as close to the hand as its own thumb. `beside` is a line
# between the two, seen from the front: [y, x] from the floor to the waist.
beside = np.array(spec.get('beside', [[0, 0], [0, 0]]), float).T
within = lambda p: (p[:, 1] < beside[0, -1]) & (np.abs(p[:, 0]) < np.interp(p[:, 1], *beside))
SKIN = SKIN[~within(SKIN)]


def find_hand(side):
    """Moves the wrist and fingertip from the guess in figures.json to the model's own."""
    elbow, tip = P[side + 'ForeArm'], P[side + 'HandEnd']
    furthest = np.linalg.norm(tip - elbow) + 0.08
    for radius in (0.12, 0.1, 0.09, 0.09):
        d = (tip - elbow) / np.linalg.norm(tip - elbow)
        along = (SKIN - elbow) @ d
        near = np.linalg.norm(SKIN - elbow - np.outer(along, d), axis=1) < radius
        near &= along < furthest
        end = np.quantile(along[near & (along > 0.15)], 0.998)
        length = 0.108 * spec['height']  # wrist to fingertip
        middle = lambda a, b: SKIN[near & (along > end - a) & (along < end - b)].mean(0)
        wrist, knuckles = middle(length + 0.02, length - 0.02), middle(length * 0.6, length * 0.35)
        d = (knuckles - wrist) / np.linalg.norm(knuckles - wrist)
        tip = wrist + d * length
    moved = np.linalg.norm(wrist - P[side + 'Hand'])
    P[side + 'Hand'], P[side + 'HandEnd'] = wrist, tip
    print(f'{figure}: {side} wrist moved {moved * 100:.1f} cm to {np.round(wrist, 3)}, weighted')


for s in SIDES:
    find_hand(s)

# Weld the texture seams before anything is weighted.
welded, back = np.unique(np.round(V, 5), axis=0, return_inverse=True)
back = back.ravel()
faces = [tuple(int(i) for i in back[list(f.vertices)]) for f in obj.data.polygons]
faces = [f for f in faces if len(set(f)) == 3]
blender = lambda p: Vector((p[0], -p[2], p[1]))
mesh = bpy.data.meshes.new('body')
mesh.from_pydata([blender(p) for p in welded], [], faces)
body = bpy.data.objects.new('body', mesh)
bpy.context.collection.objects.link(body)
rig = bpy.data.objects.new('rig', bpy.data.armatures.new('rig'))
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, tail in TAIL.items():
    bone = rig.data.edit_bones.new(name)
    bone.head, bone.tail = blender(P[name]), blender(P[tail])
bpy.ops.object.mode_set(mode='OBJECT')


def heat(target):
    bpy.ops.object.select_all(action='DESELECT')
    target.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    w = np.zeros((len(target.data.vertices), len(NAMES)))
    for v in target.data.vertices:
        for g in v.groups:
            w[v.index, NAMES.index(target.vertex_groups[g.group].name)] = g.weight
    return w


W = heat(body)
if (W.sum(1) < 1e-4).any():
    # Heat needs a sound surface. Weigh a watertight shell and copy from it.
    body.vertex_groups.clear()
    body.modifiers.clear()
    body.parent = None
    for size in (0.012, 0.018, 0.026, 0.036):
        bpy.context.view_layer.objects.active = body
        remesh = body.modifiers.new('shell', 'REMESH')
        remesh.mode, remesh.voxel_size = 'VOXEL', size
        solid = bpy.data.meshes.new_from_object(body.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        body.modifiers.clear()
        shell = bpy.data.objects.new('shell', solid)
        bpy.context.collection.objects.link(shell)
        # Loose scraps of cloth stop the solver.
        bpy.ops.object.select_all(action='DESELECT')
        shell.select_set(True)
        bpy.context.view_layer.objects.active = shell
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.separate(type='LOOSE')
        bpy.ops.object.mode_set(mode='OBJECT')
        shell = max(bpy.context.selected_objects, key=lambda o: len(o.data.vertices))
        S = heat(shell)
        good = np.where(S.sum(1) > 1e-4)[0]
        print(f'{figure}: shell of {size * 1000:.0f} mm, {len(good)} of {len(S)} points weighted')
        if len(good) > len(S) * 0.98:
            break
    else:
        raise SystemExit(f'{figure}: no shell could be weighted')
    tree = KDTree(len(good))
    for i in good:
        tree.insert(shell.data.vertices[i].co, int(i))
    tree.balance()
    W = np.zeros((len(welded), len(NAMES)))
    for i, v in enumerate(body.data.vertices):
        for _, k, d in tree.find_n(v.co, 4):
            W[i] += S[k] / (d + 1e-3)
W /= W.sum(1, keepdims=True)

# Soften the borders between bones, then keep four per vertex.
edges = np.array([(f[a], f[b]) for f in faces for a, b in ((0, 1), (1, 2), (2, 0))])
for _ in range(3):
    around, n = np.zeros_like(W), np.zeros(len(W))
    for a, b in ((0, 1), (1, 0)):
        np.add.at(around, edges[:, a], W[edges[:, b]])
        np.add.at(n, edges[:, a], 1)
    W = 0.5 * W + 0.5 * around / np.maximum(n, 1)[:, None]
for row in W:
    row[np.argsort(row)[:-4]] = 0
if 'skirt' in spec:
    # Heat divides a skirt like a pair of trousers. Hang it from the hips and
    # let both thighs move it: each side more by its own, the middle by both,
    # and below the knee by the shins, so it falls from a bent knee.
    waist, hem = spec['skirt']
    x, y, z = welded.T
    down = np.clip((waist - y) / (waist - hem), 0, 1)
    ramp = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
    arms = W[:, [i for i, n in enumerate(NAMES) if 'Arm' in n or 'Hand' in n]].sum(1)
    arms[within(welded) | (y < P['LeftHandEnd'][1] - 0.03)] = 0
    axis = np.interp(y, [P['LeftFoot'][1], P['LeftLeg'][1], P['LeftUpLeg'][1]], [P['LeftFoot'][0], P['LeftLeg'][0], P['LeftUpLeg'][0]])
    depth = np.interp(y, [P['LeftFoot'][1], P['LeftLeg'][1], P['LeftUpLeg'][1]], [P['LeftFoot'][2], P['LeftLeg'][2], P['LeftUpLeg'][2]])
    leg = np.hypot(np.abs(x) - axis, z - depth) < np.interp(y, [hem, 0.6, 0.75, 0.85], [0.075, 0.08, 0.095, 0.1])
    # The shoe under the hem is no cloth either.
    heel, toe = P['LeftFoot'][[0, 2]], P['LeftToeEnd'][[0, 2]]
    spot = np.stack([np.abs(x), z], 1) - heel
    along = np.clip(spot @ (toe - heel) / ((toe - heel) @ (toe - heel)), -0.35, 1.1)
    leg |= (y < min(hem, P['LeftFoot'][1]) + 0.01) & (np.linalg.norm(spot - along[:, None] * (toe - heel), axis=1) < 0.068)
    cloth = (y < waist) & (y > hem - 0.03) & (arms < 0.5) & ~leg
    # A corner takes the side most of its neighbours are on.
    for _ in range(3):
        votes, n = cloth * 1.0, np.ones(len(cloth))
        for a, b in ((0, 1), (1, 0)):
            np.add.at(votes, edges[:, a], cloth[edges[:, b]])
            np.add.at(n, edges[:, a], 1)
        cloth = np.where(np.abs(votes / n - 0.5) < 0.02, cloth, votes / n > 0.5)
    left = ramp(-0.15, 0.15, x)
    back_ = ramp(0.08, -0.12, z)
    thigh = 0.9 * ramp(0.05, 0.42, down)
    shin = ramp(P['LeftLeg'][1] + 0.05, hem, y) * (0.65 + 0.15 * back_)
    S = np.zeros_like(W)
    S[:, NAMES.index('Hips')] = 1 - thigh
    for side, part in (('Left', left), ('Right', 1 - left)):
        S[:, NAMES.index(side + 'UpLeg')] = thigh * part * (1 - shin)
        S[:, NAMES.index(side + 'Leg')] = thigh * part * shin
    keep = ramp(waist, waist - 0.08, y)[:, None] * cloth[:, None]
    W = W * (1 - keep) + S * keep
    for row in W:
        row[np.argsort(row)[:-4]] = 0
    print(f'{figure}: {cloth.sum()} points of skirt weighted')
W /= W.sum(1, keepdims=True)
W = W[back]

# Turn the limbs to the traveller's rest directions, so its clips fit.
rest = {k: np.array(v) for k, v in json.loads(Path(rest_file).read_text()).items()}


def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v = np.cross(a, b)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + a @ b)


def axes(y, z):
    y = y / np.linalg.norm(y)
    z = z - y * (y @ z)
    z /= np.linalg.norm(z)
    return np.stack([np.cross(y, z), y, z], 1)


def spin(axis, angle):
    K = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(angle) * K + (1 - np.cos(angle)) * K @ K


def hand(side):
    """Which way the fingers and the palm point as modelled."""
    wrist = P[side + 'Hand']
    fingers = P[side + 'HandEnd'] - wrist
    length = np.linalg.norm(fingers)
    fingers /= length
    out = SKIN - wrist
    along = out @ fingers
    out -= np.outer(along, fingers)
    points = out[(along > 0.3 * length) & (along < 1.1 * length) & (np.linalg.norm(out, axis=1) < 0.09)]
    # Flattest across the palm; the fingers' own direction is already taken out.
    values, vectors = np.linalg.eigh(np.cov(points.T) + np.outer(fingers, fingers))
    return fingers, vectors[:, 0]


turned = {s + a: s + b for s in SIDES for a, b in (('Arm', 'ForeArm'), ('ForeArm', 'Hand'), ('UpLeg', 'Leg'), ('Leg', 'Foot'))}
R, N = {'Hips': np.eye(3)}, {'Hips': P['Hips']}
for name, parent in PARENT.items():
    N[name] = N[parent] + R[parent] @ (P[name] - P[parent])
    if name in turned:
        R[name] = between(P[turned[name]] - P[name], rest[turned[name]] - rest[name])
    else:
        R[name] = R[parent] if 'Hand' in name else np.eye(3)
    if name in ('LeftHand', 'RightHand'):
        # The traveller's palm, so every grip fits. The forearm takes half the roll.
        fingers, palm = hand(name[:-4])
        want, goal = rest[name + ':palm'], axes(rest[name + ':fingers'], rest[name + ':palm'])
        if (R[parent] @ palm) @ want < 0:
            palm = -palm
        R[name] = goal @ axes(fingers, palm).T
        line = rest[name] - rest[parent]
        line /= np.linalg.norm(line)
        D = R[name] @ R[parent].T
        roll = np.arctan2(line @ [D[2, 1] - D[1, 2], D[0, 2] - D[2, 0], D[1, 0] - D[0, 1]], np.trace(D) - 1)
        R[parent] = spin(line, roll / 2) @ R[parent]
        print(f'{figure}: {name} rolled {np.degrees(roll):.0f} degrees of {np.degrees(np.arccos((np.trace(D) - 1) / 2)):.0f}, weighted')
posed, turn = np.zeros_like(V), np.zeros((len(V), 3, 3))
for i, name in enumerate(NAMES):
    posed += W[:, i:i + 1] * ((V - P[name]) @ R[name].T + N[name])
    turn += W[:, i, None, None] * R[name]
floor = posed[:, 1].min()
posed[:, 1] -= floor
index = np.argsort(-W, 1)[:, :4]
weight = np.take_along_axis(W, index, 1)
weight /= weight.sum(1, keepdims=True)
posed.astype('<f4').tofile(out + '.pos')
turn.astype('<f4').tofile(out + '.nrm')
index.astype('<u2').tofile(out + '.idx')
weight.astype('<f4').tofile(out + '.wgt')
Path(out + '.json').write_text(json.dumps({'names': NAMES, 'joints': {k: (v - [0, floor, 0]).tolist() for k, v in N.items()}}))
print(f'{figure}: {len(V)} vertices weighted')
