# Shared helpers for the Blender item scripts (tools/axe_shield_model.py):
# numpy textures packed into the file, simple PBR materials and lofted
# meshes in the game's item frame. Copied from tools/seax_model.py, which
# keeps its own copy so its output stays byte-for-byte reproducible.
#
# Frames: Blender is Z-up; the glTF exporter turns (x, y, z) into (x, z, -y).
# Game item frame (src/character/sockets.ts): metres, grip at the origin,
# long axis along +Y. `P` maps game (x, along, z) to Blender (x, -z, along).
import bpy, bmesh, math
import numpy as np


def clamp(x, a=0.0, b=1.0):
    return np.clip(x, a, b) if isinstance(x, np.ndarray) else max(a, min(b, x))


def smooth(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def noise(h, w, scale_y, scale_x, octaves=4, seed=0):
    """Tileable-enough value noise, stretched by scale."""
    g = np.random.default_rng(seed)
    out = np.zeros((h, w))
    amp, total = 1.0, 0.0
    for o in range(octaves):
        gh, gw = max(2, int(scale_y * 2 ** o)), max(2, int(scale_x * 2 ** o))
        grid = g.random((gh + 1, gw + 1))
        ys = np.linspace(0, gh, h, endpoint=False)
        xs = np.linspace(0, gw, w, endpoint=False)
        y0, x0 = ys.astype(int), xs.astype(int)
        fy, fx = ys - y0, xs - x0
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a = grid[y0][:, x0]
        b = grid[y0][:, x0 + 1]
        c = grid[y0 + 1][:, x0]
        d = grid[y0 + 1][:, x0 + 1]
        top = a + (b - a) * fx
        bot = c + (d - c) * fx
        out += amp * (top + (bot - top) * fy[:, None])
        total += amp
        amp *= 0.5
    return out / total


def to_image(name, rgb, data=False):
    """rgb: (h, w, 3) floats 0..1, row 0 = v 0 (bottom)."""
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


def material(name, color=None, metal=0.0, rough=0.5, base=None, orm=None, normal=None, normal_strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    if color:
        bsdf.inputs['Base Color'].default_value = (*color, 1)
    if base:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = base
        nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    if orm:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = orm
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(t.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = normal
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = normal_strength
        nt.links.new(t.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m


def P(x, y_along, z_game):
    """Game frame (x, along, z) → Blender (x, -z, along)."""
    return (x, -z_game, y_along)


def loft(name, rings, mat, us=None, vs=None, cap_start=None, cap_end=None, sharp=30):
    """Joins rings (lists of game-frame points, open: last == first is not
    needed) into a closed tube. `us[i]` per ring point, `vs[j]` per ring;
    caps add a fan to a point."""
    n = len(rings[0])
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    verts = [[bm.verts.new(P(*p)) for p in ring] for ring in rings]
    us = us or [k / n for k in range(n + 1)]
    vs = vs or [j / (len(rings) - 1) for j in range(len(rings))]

    def face(vlist, uvs):
        f = bm.faces.new(vlist)
        f.material_index = 0
        for loop, t in zip(f.loops, uvs):
            loop[uv].uv = t
        return f

    for j in range(len(rings) - 1):
        for k in range(n):
            k2 = (k + 1) % n
            u0, u1 = us[k], us[k + 1]
            face([verts[j][k], verts[j][k2], verts[j + 1][k2], verts[j + 1][k]],
                 [(u0, vs[j]), (u1, vs[j]), (u1, vs[j + 1]), (u0, vs[j + 1])])
    for cap, ring, v, flip in ((cap_start, 0, vs[0], True), (cap_end, -1, vs[-1], False)):
        if cap is None:
            continue
        c = bm.verts.new(P(*cap))
        for k in range(n):
            k2 = (k + 1) % n
            a, b = verts[ring][k], verts[ring][k2]
            uvs = [(us[k], v), (us[k + 1], v), ((us[k] + us[k + 1]) / 2, v)]
            if flip:
                face([b, a, c], [uvs[1], uvs[0], uvs[2]])
            else:
                face([a, b, c], uvs)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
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


def lathe(name, prof, mat, ratio, segments=20, z_shift=0.0, vs=None, sharp=40):
    """Oval lathe around the along axis: prof = [(radius_z, along)]; x radius
    is radius * ratio. Returns a loft (closed at the ends by fans)."""
    rings = []
    for r, y in prof:
        rings.append([(math.sin(a) * r * ratio, y, math.cos(a) * r + z_shift)
                      for a in (2 * math.pi * k / segments for k in range(segments))])
    return loft(name, rings, mat, vs=vs,
                cap_start=(0, prof[0][1], z_shift), cap_end=(0, prof[-1][1], z_shift), sharp=sharp)


def join(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name
    return objs[0]


def empty(name, parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.parent = parent
    return e


def export(out):
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_image_format='JPEG',
        export_jpeg_quality=86,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials='EXPORT',
        export_animations=False,
        export_extras=False,
    )


def triangles():
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
