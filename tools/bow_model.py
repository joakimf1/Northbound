# Builds the hunting bow, its arrow and quiver (public/assets/items/bow.glb)
# and a straw archery target (public/assets/props/archery-target.glb) in
# Blender. Original models made from code; no outside art. Usage (Blender as
# a module, see tools/seax_model.py):
#   python3 tools/bow_model.py public/assets
#
# Item frame (src/character/sockets.ts): metres, grip at the origin, long
# axis along +Y. The bow is a 1.5 m self bow of yew, its limbs curving away
# from the archer (−Z) and the string on the archer's side (+Z). The arrow's
# nock is at the origin and its point along +Y (0.78 m). The quiver is a
# leather tube with fletchings showing, its mouth up (+Y).
# The target: a straw boss of 1.2 m on a timber stand, painted face toward +Z,
# the centre of the face 1.25 m above the origin on the ground.
# Each file holds nodes named after the item ids without their namespace.
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from blender_kit import (P, empty, export, lathe, loft, material, noise,
                         normal_from_height, smooth, to_image)

out_dir = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)


def ring(cx, y, cz, rx, rz, n=8):
    return [(cx + rx * math.cos(a), y, cz + rz * math.sin(a))
            for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]


# ------------------------------------------------------------------ bow
def yew():
    h, w = 512, 32
    grain = noise(h, w, 3, 10, 4, seed=21)
    v = np.linspace(0, 1, h)[:, None]
    # Pale sapwood on the back, darker heartwood; a leather grip mid-bow.
    tone = 0.75 + 0.2 * grain
    base = np.dstack([0.62 * tone, 0.4 * tone, 0.2 * tone])
    grip = (smooth(0.44, 0.45, v) * (1 - smooth(0.55, 0.56, v))) * np.ones((1, w))
    leather = np.ones((h, w, 3)) * np.array([0.22, 0.14, 0.09])
    base = base * (1 - grip[..., None]) + leather * grip[..., None]
    height = grain * 0.8
    return to_image('yew', base), to_image('yew_n', normal_from_height(height, 1.2), data=True)


base, nrm = yew()
wood = material('bow_wood', rough=0.55, base=base, normal=nrm)
string_mat = material('bow_string', color=(0.78, 0.72, 0.6), rough=0.8)
half, bend = 0.75, 0.11
rings = []
for i in range(33):
    t = i / 32
    y = -half + 2 * half * t
    s = abs(2 * t - 1)
    # Thick at the grip, tapering to the nocks; curved back (−Z).
    thick = 0.03 - 0.018 * s
    width = 0.034 - 0.02 * s
    z = -bend * (1 - s * s) + 0.01
    rings.append(ring(0, y, z, width / 2, thick / 2))
bow_obj = loft('hunting-bow_limbs', rings, wood)
string = loft('hunting-bow_string',
              [ring(0, -half + 0.02, 0.012, 0.0018, 0.0018, 5),
               ring(0, half - 0.02, 0.012, 0.0018, 0.0018, 5)], string_mat)
bow = empty('hunting-bow')
for o in (bow_obj, string):
    o.parent = bow

# ------------------------------------------------------------------ arrow
shaft_mat = material('arrow_shaft', color=(0.66, 0.5, 0.32), rough=0.7)
iron = material('arrow_head', color=(0.22, 0.22, 0.23), metal=0.8, rough=0.45)
feather = material('arrow_fletch', color=(0.72, 0.68, 0.6), rough=0.9)
shaft = loft('arrow_shaft', [ring(0, 0.0, 0, 0.004, 0.004, 6), ring(0, 0.7, 0, 0.0045, 0.0045, 6)], shaft_mat)
head = loft('arrow_head', [ring(0, 0.69, 0, 0.007, 0.002, 4), ring(0, 0.78, 0, 0.0005, 0.0005, 4)], iron,
            cap_start=(0, 0.69, 0))
fletches = []
for k in range(3):
    a = k * 2 * math.pi / 3
    bm = bmesh.new()
    pts = [(0, 0.03), (0, 0.15), (0.016, 0.14), (0.014, 0.05)]
    vs = [bm.verts.new(P(math.cos(a) * r, y, math.sin(a) * r)) for r, y in pts]
    bm.faces.new(vs)
    mesh = bpy.data.meshes.new('fletch%d' % k)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(feather)
    obj = bpy.data.objects.new('arrow_fletch%d' % k, mesh)
    bpy.context.scene.collection.objects.link(obj)
    fletches.append(obj)
arrow = empty('arrow')
for o in (shaft, head, *fletches):
    o.parent = arrow
arrow.location = (0.3, 0, 0)  # beside the bow in the file; the game re-places it

# ------------------------------------------------------------------ quiver
leather = material('quiver_leather', color=(0.33, 0.21, 0.13), rough=0.85)
q_rings = [ring(0, y, 0, r, r * 0.8, 12) for y, r in ((0.0, 0.045), (0.05, 0.055), (0.5, 0.06), (0.56, 0.062))]
quiver_body = loft('quiver_body', q_rings, leather, cap_start=(0, 0.0, 0))
tops = []
for k in range(7):
    a = k * 0.9
    x, z = 0.025 * math.cos(a), 0.022 * math.sin(a)
    t = loft('quiver_fletch%d' % k, [ring(x, 0.5, z, 0.008, 0.003, 4), ring(x, 0.66, z, 0.008, 0.003, 4)], feather)
    tops.append(t)
quiver = empty('quiver')
for o in (quiver_body, *tops):
    o.parent = quiver
quiver.location = (-0.3, 0, 0)
export(os.path.join(out_dir, 'items', 'bow.glb'))

# ------------------------------------------------------------------ target
bpy.ops.wm.read_factory_settings(use_empty=True)


def face_texture():
    n = 256
    yy, xx = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r = np.sqrt(xx * xx + yy * yy)
    straw = 0.75 + 0.25 * noise(n, n, 30, 30, 3, seed=31)
    base = np.dstack([0.78 * straw, 0.66 * straw, 0.4 * straw])
    # Painted rings, chalk and ochre and soot, worn by arrows.
    paint = [(0.12, (0.62, 0.15, 0.08)), (0.3, (0.86, 0.82, 0.7)), (0.5, (0.15, 0.13, 0.12)),
             (0.7, (0.86, 0.82, 0.7)), (0.9, (0.55, 0.3, 0.12))]
    worn = noise(n, n, 18, 18, 3, seed=32)
    for k in range(len(paint) - 1, -1, -1):
        edge, colour = paint[k]
        inside = (r < edge)[..., None] * (worn > 0.32)[..., None]
        base = np.where(inside, np.array(colour) * (0.85 + 0.15 * straw[..., None]), base)
    return to_image('target_face', base)


straw_mat = material('target_straw', color=(0.7, 0.58, 0.32), rough=0.95)
face_mat = material('target_face', rough=0.95, base=face_texture())
timber = material('target_timber', color=(0.33, 0.23, 0.15), rough=0.85)
R, T, CY = 0.6, 0.3, 1.25
segs = 24
bm = bmesh.new()
uv = bm.loops.layers.uv.new('UVMap')
front = []
back = []
for k in range(segs):
    a = 2 * math.pi * k / segs
    x, y = R * math.cos(a), CY + R * math.sin(a)
    front.append(bm.verts.new(P(x, y, T / 2)))
    back.append(bm.verts.new(P(x, y, -T / 2)))
cf = bm.verts.new(P(0, CY, T / 2))
for k in range(segs):
    k2 = (k + 1) % segs
    f = bm.faces.new([front[k], front[k2], cf])
    for loop in f.loops:
        co = loop.vert.co
        loop[uv].uv = (co.x / (2 * R) + 0.5, (co.z - CY) / (2 * R) + 0.5)
face_mesh = bpy.data.meshes.new('target_face')
bm.to_mesh(face_mesh)
bm.free()
face_mesh.materials.append(face_mat)
face = bpy.data.objects.new('target_face', face_mesh)
bpy.context.scene.collection.objects.link(face)
side_rings = [[(R * math.cos(a), CY + R * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, segs, endpoint=False)]
              for z in (T / 2 - 0.002, -T / 2)]
side = loft('target_side', [[(x, y - CY, z) for x, y, z in rg] for rg in side_rings], straw_mat, cap_end=(0, 0, -T / 2))
side.location = P(0, CY, 0)
legs = []
for sx in (-1, 1):
    legs.append(loft('target_leg%d' % sx, [ring(sx * 0.45, 0, -0.35, 0.04, 0.04, 6), ring(sx * 0.3, 1.9, -0.05, 0.035, 0.035, 6)], timber))
legs.append(loft('target_brace', [ring(0, 0, -0.75, 0.035, 0.035, 6), ring(0, 1.6, -0.12, 0.03, 0.03, 6)], timber))
target = empty('archery-target')
for o in (face, side, *legs):
    o.parent = target
export(os.path.join(out_dir, 'props', 'archery-target.glb'))
print('done')
