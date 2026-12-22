# Builds the hand axe and the round shield (public/assets/items/hand-axe.glb
# and round-shield.glb) in Blender. Original models, made from code; no
# outside art. Usage (Blender as a module, see tools/seax_model.py):
#   python3 tools/axe_shield_model.py public/assets/items
#
# Hand axe: a 66 cm ash haft, oval in section with a swelling at the butt,
# and a bearded iron head with a short poll, the blade thinning to a honed,
# slightly convex edge. Grip at the origin, haft along +Y, edge toward -Z
# (like the seax's edge).
#
# Round shield: 84 cm of seven butted planks, dished a little, painted in
# four whirling segments of red and ochre that have worn through to the
# wood, with a rawhide rim, an iron boss with four rivets and a wooden grip
# bar behind it. On the Meshy rigs the left hand's +X points toward the
# body, so the face looks along -X, 4 cm out from the hand and 12 cm along
# the fingers: the forearm sits behind the board.
# Then run tools/shield-grip.mjs on round-shield.glb: it opens the board behind
# the boss for the knuckles and lays a longer grip across.
#
# Each file holds one node named after the item id without its namespace.
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from blender_kit import (P, clamp, empty, export, join, lathe, loft, material,
                         noise, normal_from_height, smooth, to_image, triangles)

out_dir = sys.argv[-1]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mesh_object(name, bm, mat, sharp=35, recalc=True):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    mesh.set_sharp_from_angle(angle=math.radians(sharp))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# --- Hand axe -------------------------------------------------------------

def ash_textures():
    h, w = 512, 64
    grain = noise(h, w, 2, 18, 4, seed=11)
    lines = 0.5 + 0.5 * np.sin((grain * 7 + np.linspace(0, 1, w)[None, :] * 2) * math.pi * 2)
    v = np.linspace(0, 1, h)[:, None]
    # Darker and smoother where the hand holds it (v .03–.3).
    worn = smooth(0.02, 0.06, v) * (1 - smooth(0.28, 0.34, v))
    tone = (0.78 + 0.18 * lines) * (1 - 0.18 * worn)
    base = np.dstack([0.5 * tone, 0.37 * tone, 0.24 * tone])
    height = lines * 0.7 + noise(h, w, 40, 20, 2, seed=12) * 0.3
    return to_image('axe_ash', base), to_image('axe_ash_normal', normal_from_height(height, 1.0), data=True)


def head_textures():
    """v from the poll (0) to the edge (1); u around the section."""
    h, w = 256, 128
    v = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    scale = noise(h, w, 10, 6, 4, seed=13)
    pits = noise(h, w, 40, 24, 2, seed=14)
    honed = smooth(0.86, 0.9, v)
    tone = 0.2 + 0.07 * scale - 0.04 * smooth(0.6, 0.8, pits)
    tone = tone * (1 - honed) + (0.5 + 0.05 * scale) * honed
    base = np.dstack([tone * 1.0, tone * 0.98, tone * 0.96])
    rough = 0.62 + 0.1 * scale - 0.3 * honed
    orm = np.dstack([np.ones_like(rough), rough, np.full_like(rough, 0.55 + 0.4 * honed)])
    height = scale * 0.6 + pits * 0.4
    return (to_image('axe_iron', base), to_image('axe_iron_orm', orm, data=True),
            to_image('axe_iron_normal', normal_from_height(height, 2.0), data=True))


def axe(path):
    reset()
    ash_base, ash_normal = ash_textures()
    iron_base, iron_orm, iron_normal = head_textures()
    ASH = material('axe_ash', rough=0.6, base=ash_base, normal=ash_normal, normal_strength=0.4)
    IRON = material('axe_iron', base=iron_base, orm=iron_orm, normal=iron_normal, normal_strength=0.5)
    # Haft: radius (front-back) against the along axis; x is 0.78 of it.
    prof = [(0.004, -0.135), (0.017, -0.132), (0.021, -0.122), (0.021, -0.105),
            (0.0165, -0.085), (0.0165, 0.1), (0.0155, 0.3), (0.0142, 0.45),
            (0.0138, 0.52), (0.012, 0.528), (0.004, 0.53)]
    vs = [(y + 0.135) / 0.665 for _, y in prof]
    haft = lathe('hand-axe_haft', prof, ASH, 0.78, segments=16, vs=vs, sharp=50)
    # Head: sections across the haft from the poll (+z) to the edge (-z).
    zs = [0.042, 0.032, 0.025, 0.012, 0.0, -0.012, -0.02, -0.03, -0.045,
          -0.06, -0.08, -0.1, -0.118, -0.134, -0.147, -0.157, -0.163]
    rings, vs = [], []
    for z in zs:
        u = clamp((-z - 0.02) / 0.145)
        if z > 0.026:
            lo, hi, t = 0.445, 0.505, 0.015
        elif z > -0.021:
            lo, hi, t = 0.435, 0.515, 0.02
        else:
            lo = 0.435 - 0.105 * smooth(0.1, 1.0, u) ** 1.2
            hi = 0.515 + 0.02 * u ** 1.5
            t = 0.0125 * (1 - u) ** 0.85 + 0.0011
        ring = []
        for side, fs in ((1, (0, 0.2, 0.5, 0.8, 1)), (-1, (1, 0.8, 0.5, 0.2, 0))):
            for f in fs:
                y = lo + (hi - lo) * f
                # A convex edge: the middle reaches further than the toe and beard.
                zz = z - 0.013 * math.sin(math.pi * f) * u ** 3
                # Rounded corners top and bottom.
                tt = t * (0.75 if f in (0, 1) else 1.0)
                ring.append((side * tt, y, zz))
        rings.append(ring)
        vs.append((0.042 - z) / 0.205)
    last = rings[-1]
    edge = tuple(sum(p[i] for p in last) / len(last) for i in range(3))
    head = loft('hand-axe_head', rings, IRON, vs=vs,
                cap_start=(0, 0.475, 0.044), cap_end=edge, sharp=40)
    node = empty('hand-axe')
    haft.parent = node
    head.parent = node
    print('axe triangles', triangles())
    export(path)


# --- Round shield ---------------------------------------------------------

R = 0.42
OUT = -1  # the face looks along OUT * X
CX, CY, CZ = 0.04, 0.12, 0.0  # board centre, game frame (x scaled by OUT)
BOARD = 0.0045  # half thickness
DISH = 0.008


def face_x(r, front):
    """Board surface x at radius r: dished outward (+X)."""
    d = DISH * (1 - (r / R) ** 2)
    return OUT * (CX + d + (BOARD if front else -BOARD))


def shield_textures():
    s = 512
    yy, zz = np.meshgrid(np.linspace(-1, 1, s), np.linspace(-1, 1, s), indexing='xy')
    r = np.hypot(yy, zz)
    phi = np.arctan2(zz, yy)
    # Seven planks across the face, seams along y.
    plank = (zz + 1) * 3.5
    seam = np.exp(-((plank - np.round(plank)) / 0.02) ** 2)
    grain = noise(s, s, 30, 3, 4, seed=21)  # rows are z: grain runs along y
    wood = np.dstack([0.46, 0.33, 0.2]) * (0.75 + 0.3 * grain[..., None])
    # Four whirling segments of red and ochre.
    whirl = phi + 1.3 * r
    segment = np.floor((whirl % (2 * math.pi)) / (math.pi / 2)).astype(int) % 2
    red = np.array([0.46, 0.12, 0.08])
    ochre = np.array([0.72, 0.56, 0.3])
    paint = np.where(segment[..., None] == 0, red, ochre)
    # A dark band inside the rim and round the boss.
    band = np.exp(-((r - 0.93) / 0.025) ** 2) + np.exp(-((r - 0.27) / 0.02) ** 2)
    paint = paint * (1 - 0.65 * np.clip(band, 0, 1)[..., None])
    wear = noise(s, s, 6, 6, 4, seed=22)
    chips = noise(s, s, 40, 40, 2, seed=23)
    through = smooth(0.62, 0.7, wear * 0.7 + chips * 0.3 + 0.15 * r)
    base = paint * (1 - through[..., None]) + wood * through[..., None]
    base = base * (0.9 + 0.1 * grain[..., None]) * (1 - 0.35 * seam[..., None])
    front = to_image('shield_face', base)
    height = -seam * 1.2 + grain * 0.3 + through * 0.4
    normal = to_image('shield_face_normal', normal_from_height(height, 3.0), data=True)
    back = to_image('shield_back', wood * (1 - 0.35 * seam[..., None]))
    return front, normal, back


def disc_face(bm, uv, front, segments=48, radii=(0.0, 0.06, 0.12, 0.2, 0.28, 0.36, R)):
    rings = []
    for r in radii:
        ring = []
        for k in range(segments if r > 0 else 1):
            a = 2 * math.pi * k / segments
            y, z = CY + r * math.cos(a), CZ + r * math.sin(a)
            ring.append(bm.verts.new(P(face_x(r, front), y, z)))
        rings.append(ring)

    def uv_of(v):
        x, by, bz = v.co  # Blender (x, -z, y)
        return ((bz - CY) / (2 * R) + 0.5, (-by - CZ) / (2 * R) + 0.5)

    def add(vs):
        f = bm.faces.new(vs if front == (OUT > 0) else list(reversed(vs)))
        for loop in f.loops:
            loop[uv].uv = uv_of(loop.vert)
        return f

    faces = []
    for k in range(segments):
        k2 = (k + 1) % segments
        faces.append(add([rings[0][0], rings[1][k], rings[1][k2]]))
    for j in range(1, len(rings) - 1):
        for k in range(segments):
            k2 = (k + 1) % segments
            faces.append(add([rings[j][k], rings[j + 1][k], rings[j + 1][k2], rings[j][k2]]))
    return rings[-1], faces


def shield(path):
    reset()
    face_base, face_normal, back_base = shield_textures()
    FACE = material('shield_face', rough=0.78, base=face_base, normal=face_normal, normal_strength=0.6)
    BACK = material('shield_back', rough=0.85, base=back_base)
    IRON = material('shield_iron', color=(0.22, 0.21, 0.2), metal=0.55, rough=0.55)
    HIDE = material('shield_rim', color=(0.36, 0.26, 0.17), rough=0.82)
    segments = 48
    # Front board.
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    edge_front, _ = disc_face(bm, uv, True, segments)
    front = mesh_object('round-shield_front', bm, FACE, recalc=False)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    disc_face(bm, uv, False, segments)
    back = mesh_object('round-shield_back', bm, BACK, recalc=False)
    # Rawhide rim: a tube round the edge, over both faces.
    rim_r = 0.0085
    rings = []
    for k in range(segments + 1):
        a = 2 * math.pi * k / segments
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for m in range(10):
            b = 2 * math.pi * m / 10
            radial = R - 0.002 + rim_r * math.cos(b) * 0.8
            x = OUT * (CX + rim_r * math.sin(b))
            ring.append((x, CY + radial * ca, CZ + radial * sa))
        rings.append(ring)
    # loft() takes rings as (x, along, z) and maps them itself.
    rim = loft('round-shield_rim', rings, HIDE, sharp=80)
    # Boss: revolved round the shield's axis.
    prof = [(0.0, 0.054), (0.1, 0.05), (0.1, 0.055), (0.073, 0.058), (0.071, 0.07),
            (0.064, 0.092), (0.05, 0.108), (0.03, 0.118), (0.0, 0.122)]
    bm = bmesh.new()
    seg = 32
    grid = []
    for r, x in prof:
        grid.append([bm.verts.new(P(OUT * x, CY + r * math.cos(2 * math.pi * k / seg), CZ + r * math.sin(2 * math.pi * k / seg)))
                     for k in range(seg if r > 0 else 1)])
    for j in range(len(grid) - 1):
        a, b = grid[j], grid[j + 1]
        for k in range(seg):
            k2 = (k + 1) % seg
            if len(a) == 1:
                bm.faces.new([a[0], b[k2], b[k]])
            elif len(b) == 1:
                bm.faces.new([a[k], a[k2], b[0]])
            else:
                bm.faces.new([a[k], a[k2], b[k2], b[k]])
    boss = mesh_object('round-shield_boss', bm, IRON, sharp=30)
    # Rivets through the flange.
    parts = [boss]
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=5, radius=0.008)
        rv = bpy.context.active_object
        rv.scale = (1, 1, 0.5)
        bpy.ops.object.transform_apply(scale=True)
        rv.rotation_euler = (0, math.pi / 2, 0)
        rv.location = P(OUT * 0.056, CY + 0.088 * math.cos(a), CZ + 0.088 * math.sin(a))
        bpy.ops.object.transform_apply(location=True, rotation=True)
        rv.data.materials.append(IRON)
        for p in rv.data.polygons:
            p.use_smooth = True
        parts.append(rv)
    boss = join('round-shield_boss', parts)
    # Grip bar behind the boss, across the hand.
    bpy.ops.mesh.primitive_cube_add(size=1)
    bar = bpy.context.active_object
    bar.scale = (0.022, 0.26, 0.03)  # Blender: x, y (= -game z), z (= game y)
    bar.location = P(OUT * (CX - BOARD - 0.012), CY, CZ)
    bpy.ops.object.transform_apply(location=True, scale=True)
    bpy.ops.object.modifier_add(type='BEVEL')
    bar.modifiers['Bevel'].width = 0.006
    bar.modifiers['Bevel'].segments = 2
    bar.data.materials.append(BACK)
    bar.name = 'round-shield_grip'
    node = empty('round-shield')
    for o in (front, back, rim, boss, bar):
        o.parent = node
    print('shield triangles', triangles())
    export(path)


axe(os.path.join(out_dir, 'hand-axe.glb'))
shield(os.path.join(out_dir, 'round-shield.glb'))
