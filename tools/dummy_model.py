# Builds the straw training dummy (public/assets/props/training-dummy.glb) in
# Blender. Original model, made from code; no outside art. Usage:
#   pip install bpy==5.3.1
#   python3 tools/dummy_model.py public/assets/props/training-dummy.glb
#
# An oak post on crossed feet carrying a straw-bundle body bound with rope,
# a straw-wrapped crossbar for arms and a sackcloth head tied at the neck.
# Nodes: `dummy` (root, on the ground at the post's centre), `dummy_stand`
# (the feet, fixed) and `dummy_swing`, whose origin is the pivot near the
# foot of the post: the game tilts it when the dummy is struck.
# Blender is Z-up; the glTF exporter turns (x, y, z) into (x, z, -y).
import bpy, bmesh, math, sys
import numpy as np

out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
PIVOT = 0.12


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(h, w, sy, sx, octaves=4, seed=0):
    g = np.random.default_rng(seed)
    out = np.zeros((h, w))
    amp = total = 0.0
    amp = 1.0
    for o in range(octaves):
        gh, gw = max(2, int(sy * 2 ** o)), max(2, int(sx * 2 ** o))
        grid = g.random((gh + 1, gw + 1))
        grid[:, -1] = grid[:, 0]  # wraps around in u
        ys = np.linspace(0, gh, h, endpoint=False)
        xs = np.linspace(0, gw, w, endpoint=False)
        y0, x0 = ys.astype(int), xs.astype(int)
        fy, fx = ys - y0, xs - x0
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a, b = grid[y0][:, x0], grid[y0][:, x0 + 1]
        c, d = grid[y0 + 1][:, x0], grid[y0 + 1][:, x0 + 1]
        top, bot = a + (b - a) * fx, c + (d - c) * fx
        out += amp * (top + (bot - top) * fy[:, None])
        total += amp
        amp *= 0.5
    return out / total


def to_image(name, rgb, data=False):
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    px = np.ones((h, w, 4), dtype=np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def normal_from_height(height, strength):
    gy, gx = np.gradient(height)
    n = np.dstack([-gx * strength, -gy * strength, np.ones_like(height)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def straw_textures():
    h, w = 256, 256
    # Straws run along v: fine streaks across u, long along v.
    streak = noise(h, w, 3, 90, 3, seed=1)
    fine = noise(h, w, 6, 200, 2, seed=2)
    tone = 0.55 + 0.35 * streak + 0.15 * fine
    base = np.dstack([0.78 * tone, 0.62 * tone, 0.3 * tone])
    return to_image('dummy_straw', base), to_image('dummy_straw_normal', normal_from_height(streak + fine * 0.5, 4.0), data=True)


def wood_textures():
    h, w = 256, 64
    grain = noise(h, w, 3, 16, 4, seed=3)
    rings = 0.5 + 0.5 * np.sin((grain * 8 + np.linspace(0, 1, w)[None, :] * 2) * math.pi * 2)
    tone = 0.62 + 0.3 * rings
    base = np.dstack([0.33 * tone, 0.24 * tone, 0.16 * tone])
    return to_image('dummy_wood', base), to_image('dummy_wood_normal', normal_from_height(rings, 1.5), data=True)


def sack_textures():
    h, w = 128, 128
    u = np.linspace(0, 1, w)[None, :] * np.ones((h, 1))
    v = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    weave = 0.5 + 0.25 * np.sin(u * 2 * math.pi * 48) * np.sign(np.sin(v * 2 * math.pi * 24)) + 0.25 * np.sin(v * 2 * math.pi * 48) * np.sign(np.sin(u * 2 * math.pi * 24))
    stain = noise(h, w, 4, 4, 3, seed=4)
    tone = (0.62 + 0.2 * weave) * (0.85 + 0.25 * stain)
    base = np.dstack([0.58 * tone, 0.49 * tone, 0.36 * tone])
    return to_image('dummy_sack', base), to_image('dummy_sack_normal', normal_from_height(weave, 2.0), data=True)


def material(name, color=None, rough=0.8, base=None, normal=None, strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = rough
    if color:
        bsdf.inputs['Base Color'].default_value = (*color, 1)
    if base:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = base
        nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = normal
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = strength
        nt.links.new(t.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m


STRAW = material('dummy_straw', rough=0.9, base=straw_textures()[0], normal=bpy.data.images['dummy_straw_normal'], strength=0.9)
wb, wn = wood_textures()
WOOD = material('dummy_wood', rough=0.75, base=wb, normal=wn, strength=0.6)
sb, sn = sack_textures()
SACK = material('dummy_sack', rough=0.95, base=sb, normal=sn, strength=0.7)
ROPE = material('dummy_rope', color=(0.3, 0.22, 0.13), rough=0.9)


def P(x, y, z):
    """Game frame (x, up, z) → Blender (x, -z, up)."""
    return (x, -z, y)


def tube(name, rings, mat, caps=(None, None), us=None, vs=None, sharp=50):
    """Closed tube through rings of game-frame points; optional cap points."""
    n = len(rings[0])
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    verts = [[bm.verts.new(P(*p)) for p in r] for r in rings]
    us = us or [k / n for k in range(n + 1)]
    vs = vs or [j / (len(rings) - 1) for j in range(len(rings))]
    for j in range(len(rings) - 1):
        for k in range(n):
            k2 = (k + 1) % n
            f = bm.faces.new([verts[j][k], verts[j][k2], verts[j + 1][k2], verts[j + 1][k]])
            for loop, t in zip(f.loops, [(us[k], vs[j]), (us[k + 1], vs[j]), (us[k + 1], vs[j + 1]), (us[k], vs[j + 1])]):
                loop[uv].uv = t
    for cap, j in ((caps[0], 0), (caps[1], -1)):
        if cap is None:
            continue
        c = bm.verts.new(P(*cap))
        for k in range(n):
            f = bm.faces.new([verts[j][k], verts[j][(k + 1) % n], c])
            for loop, t in zip(f.loops, [(us[k], vs[j]), (us[k + 1], vs[j]), ((us[k] + us[k + 1]) / 2, vs[j])]):
                loop[uv].uv = t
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


def lathe(name, prof, mat, seg=20, axis='y', centre=(0, 0, 0), wobble=None, caps=True, sharp=50, v_scale=1.0):
    """prof: [(radius, along)]. axis 'y' upright, 'x' horizontal.
    wobble(k, j) → radius factor, for lumpy straw."""
    rings = []
    for j, (r, a) in enumerate(prof):
        ring = []
        for k in range(seg):
            ang = 2 * math.pi * k / seg
            rr = r * (wobble(k, j) if wobble else 1)
            c, s = math.cos(ang) * rr, math.sin(ang) * rr
            if axis == 'y':
                ring.append((centre[0] + c, centre[1] + a, centre[2] + s))
            else:
                ring.append((centre[0] + a, centre[1] + c, centre[2] + s))
        rings.append(ring)
    ends = None, None
    if caps:
        first, last = prof[0][1], prof[-1][1]
        ends = ((centre[0], centre[1] + first, centre[2]) if axis == 'y' else (centre[0] + first, centre[1], centre[2]),
                (centre[0], centre[1] + last, centre[2]) if axis == 'y' else (centre[0] + last, centre[1], centre[2]))
    total = sum(abs(prof[j + 1][1] - prof[j][1]) for j in range(len(prof) - 1)) or 1
    vs, acc = [0.0], 0.0
    for j in range(len(prof) - 1):
        acc += abs(prof[j + 1][1] - prof[j][1])
        vs.append(acc / total * v_scale)
    return tube(name, rings, mat, ends, vs=vs, sharp=sharp)


def box(name, size, at, mat, bevel=0.008):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0], size[2], size[1])
    o.location = P(*at)
    bpy.ops.object.transform_apply(location=True, scale=True)
    mod = o.modifiers.new('bevel', 'BEVEL')
    mod.width = bevel
    mod.segments = 2
    bpy.ops.object.modifier_apply(modifier='bevel')
    # Box-projected UVs, scaled to metres along the long side.
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        n = f.normal
        for loop in f.loops:
            x, y, z = loop.vert.co
            if abs(n.z) > 0.7:
                loop[uv].uv = (x * 2, y * 2)
            elif abs(n.x) > 0.7:
                loop[uv].uv = (y * 2, z * 0.8)
            else:
                loop[uv].uv = (x * 2, z * 0.8)
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.append(mat)
    return o


def beam(name, a, b, w):
    """A square beam of width w from game point a to b (UVs along it)."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    side = np.cross(d, [0, 1, 0]) if abs(d[1]) < 0.99 else np.array([1.0, 0, 0])
    side /= np.linalg.norm(side)
    up = np.cross(side, d)
    ring = lambda c: [tuple(c + (side * x + up * y) * w / 2) for x, y in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
    return tube(name, [ring(a), ring(b)], WOOD, (tuple(a), tuple(b)), sharp=30)


def join(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name
    return objs[0]


rng = np.random.default_rng(11)
lump = rng.random((64, 64))

# Stand: crossed feet with braces, fixed to the ground.
feet = [box('foot_a', (0.86, 0.09, 0.11), (0, 0.045, 0), WOOD),
        box('foot_b', (0.11, 0.09, 0.86), (0, 0.045, 0), WOOD)]
for sx, sz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
    # A slanted brace from the foot up to the post.
    feet.append(beam('brace', (0.26 * sx, 0.085, 0.26 * sz), (0.05 * sx, 0.34, 0.05 * sz), 0.045))
stand = join('dummy_stand_mesh', feet)

# Swinging part: post, straw body, arms and head, built in place and then
# parented to a pivot so its origin is at the foot of the post.
post = box('post', (0.1, 1.62, 0.1), (0, 0.09 + 0.81, 0), WOOD, bevel=0.012)
body_prof = [(0.06, 0.8), (0.15, 0.84), (0.175, 0.95), (0.18, 1.1), (0.185, 1.25), (0.17, 1.38), (0.12, 1.45), (0.05, 1.47)]
body = lathe('body', body_prof, STRAW, seg=28,
             wobble=lambda k, j: 1 + 0.05 * (lump[k % 28, j] - 0.5) * (0 < j < len(body_prof) - 1), v_scale=2)
# Straw ends fraying out below the bottom binding.
fray = lathe('fray', [(0.1, 0.73), (0.17, 0.79), (0.16, 0.84), (0.08, 0.86)], STRAW, seg=28,
             wobble=lambda k, j: 1 + 0.25 * (lump[k % 28, 10 + j] - 0.5) * (j < 2), sharp=80)
bands = []
for y in (0.86, 1.03, 1.22, 1.4):
    r = np.interp(y, [p[1] for p in body_prof], [p[0] for p in body_prof]) + 0.006
    bands.append(lathe('band', [(r - 0.004, y - 0.013), (r + 0.006, y - 0.008), (r + 0.006, y + 0.008), (r - 0.004, y + 0.013)],
                       ROPE, seg=28, caps=False, sharp=80))
arms = [lathe('crossbar', [(0.03, -0.5), (0.032, -0.48), (0.032, 0.48), (0.03, 0.5)], WOOD, seg=12, axis='x', centre=(0, 1.3, 0))]
for side in (-1, 1):
    a0, a1 = sorted((side * 0.2, side * 0.44))
    arms.append(lathe('arm_straw', [(0.03, a0 - 0.01), (0.055, a0 + 0.02), (0.06, (a0 + a1) / 2), (0.055, a1 - 0.02), (0.035, a1 + 0.01)],
                      STRAW, seg=16, axis='x', centre=(0, 1.3, 0),
                      wobble=lambda k, j: 1 + 0.12 * (lump[k % 16, 20 + j] - 0.5), v_scale=0.6))
    for x in (side * 0.24, side * 0.4):
        arms.append(lathe('arm_band', [(0.055, x - 0.008), (0.065, x - 0.004), (0.065, x + 0.004), (0.055, x + 0.008)],
                          ROPE, seg=16, axis='x', centre=(0, 1.3, 0), caps=False, sharp=80))
head = lathe('head', [(0.03, 1.47), (0.06, 1.49), (0.105, 1.53), (0.12, 1.6), (0.115, 1.67), (0.085, 1.72), (0.03, 1.745)],
             SACK, seg=24, wobble=lambda k, j: 1 + 0.04 * (lump[k % 24, 30 + j] - 0.5))
tie = lathe('tie', [(0.05, 1.475), (0.062, 1.482), (0.062, 1.5), (0.05, 1.507)], ROPE, seg=20, caps=False, sharp=80)
by = {m: [a for a in arms if a.data.materials[0] == m] for m in (STRAW, WOOD, ROPE)}
straw = join('dummy_straw_mesh', [body, fray] + by[STRAW])
wood = join('dummy_wood_mesh', [post] + by[WOOD])
rope = join('dummy_rope_mesh', bands + by[ROPE] + [tie])
head.name = head.data.name = 'dummy_head_mesh'

root = bpy.data.objects.new('dummy', None)
bpy.context.scene.collection.objects.link(root)
stand_node = bpy.data.objects.new('dummy_stand', None)
bpy.context.scene.collection.objects.link(stand_node)
stand_node.parent = root
stand.parent = stand_node
swing = bpy.data.objects.new('dummy_swing', None)
bpy.context.scene.collection.objects.link(swing)
swing.parent = root
swing.location = P(0, PIVOT, 0)
for o in (straw, wood, rope, head):
    # Keep world placement: shift the mesh down by the pivot height.
    o.data.transform(__import__('mathutils').Matrix.Translation(P(0, -PIVOT, 0)))
    o.parent = swing

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('triangles', tris)
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', export_yup=True, export_apply=True,
    export_image_format='JPEG', export_jpeg_quality=86, export_materials='EXPORT',
    export_animations=False, export_extras=False,
)
