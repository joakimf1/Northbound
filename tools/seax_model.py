# Builds the seax and its sheath (public/assets/items/seax.glb) in Blender.
# Original model, made from code; no outside art. Usage (Blender as a module):
#   pip install bpy==5.3.1
#   python3 tools/seax_model.py public/assets/items/seax.glb
#
# A broken-back Viking-age seax: a 30 cm single-edged, pattern-welded blade
# with a fuller along the back, a 12.5 cm wooden grip with brass ferrule and
# cap, and a folded leather sheath riveted along the edge side, tooled with
# border lines and a zigzag band, with a brass mouth binding, chape and two
# carrying bands. It also covers the lower grip, as finds do.
#
# Frames: Blender is Z-up; the glTF exporter turns (x, y, z) into (x, z, -y).
# The game convention (src/character/sockets.ts) is metres, grip at the
# origin, blade along +Y and edge toward -Z. So here the blade runs along +Z
# and the edge faces +Y. Profiles below use the game's z (edge negative) and
# are mirrored with `Y = -z` when building vertices.
#
# Nodes in the file: `seax` (the knife) and `seax_sheath`, which holds the
# empty `seax_seat` where the knife rests when sheathed (at the sheath's
# origin: the sheath is built in the knife's own frame).
import bpy, bmesh, math, sys
import numpy as np

out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(7)

BLADE = dict(length=0.30, base=0.075)
GRIP = dict(half=0.0625, width=0.0105, depth=0.0145)
TIP_Y = BLADE['base'] + BLADE['length']


def clamp(x, a=0.0, b=1.0):
    return np.clip(x, a, b) if isinstance(x, np.ndarray) else max(a, min(b, x))


def smooth(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def profile(s):
    """Back (+) and edge (-) of the blade in game z at s = 0 (ferrule) .. 1."""
    tip = -0.009
    back = 0.012 if s < 0.6 else 0.012 + (tip - 0.012) * (s - 0.6) / 0.4
    curve = max(0.0, (s - 0.72) / 0.28)
    edge = -0.023 + (tip + 0.023) * curve * curve
    return back, edge


# --- Textures (numpy → Blender images, packed into the GLB) ---------------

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


# Blade: u runs around the section (table below), v along the blade.
# Bands in u: spine 0–.04, fuller .08–.14, flat .14–.40, bevel .40–.60 …
def steel_textures():
    h, w = 512, 128
    v = np.linspace(0, 1, h)[:, None]
    u = np.linspace(0, 1, w)[None, :]
    side = np.minimum(u, 1 - u)  # 0 at the spine .. .5 at the edge
    scratches = noise(h, w, 6, 40, 3, seed=1)
    # Pattern-welded twist: chevrons in a band across the flat.
    phase = (v * 46 + np.abs(side - 0.27) * 30 + noise(h, w, 8, 8, 2, seed=2) * 1.6)
    weld = 0.5 + 0.5 * np.sin(phase * math.pi * 2)
    in_weld = smooth(0.15, 0.19, side) * (1 - smooth(0.33, 0.38, side))
    bevel = smooth(0.38, 0.41, side)
    fuller = smooth(0.075, 0.085, side) * (1 - smooth(0.135, 0.145, side))
    tone = 0.44 + 0.06 * scratches
    tone = tone - in_weld * 0.12 * weld
    tone = tone + bevel * 0.12 - fuller * 0.1
    base = np.dstack([tone * 0.97, tone * 0.99, tone * 1.02])
    rough = 0.36 + 0.12 * scratches - bevel * 0.12 + fuller * 0.08 + in_weld * 0.06 * weld
    orm = np.dstack([np.ones_like(rough), rough, np.full_like(rough, 0.95)])
    return to_image('seax_steel', base), to_image('seax_steel_orm', orm, data=True)


def wood_textures():
    h, w = 256, 128
    grain = noise(h, w, 3, 22, 4, seed=3)
    rings = 0.5 + 0.5 * np.sin((grain * 9 + np.linspace(0, 1, w)[None, :] * 3) * math.pi * 2)
    tone = 0.7 + 0.25 * rings
    base = np.dstack([0.36 * tone, 0.245 * tone, 0.15 * tone])
    height = rings * 0.6 + noise(h, w, 30, 30, 2, seed=4) * 0.4
    return to_image('seax_wood', base), to_image('seax_wood_normal', normal_from_height(height, 1.2), data=True)


# Sheath: u = 0 at the folded back, .5 at the riveted flange and back to 1
# on the other face; v along the sheath (0 mouth .. 1 point).
def leather_textures():
    h, w = 512, 256
    v = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    u = np.linspace(0, 1, w)[None, :] * np.ones((h, 1))
    a = np.where(u < 0.5, u * 2, (1 - u) * 2)  # 0 back fold .. 1 flange end
    grain = noise(h, w, 40, 24, 3, seed=5)
    cut = np.zeros((h, w))

    def line(at, width):
        return np.exp(-((a - at) / width) ** 2)

    # Border lines along the back and above the seam, and a zigzag band.
    cut = np.maximum(cut, line(0.12, 0.012))
    cut = np.maximum(cut, line(0.66, 0.012))
    cut = np.maximum(cut, line(0.74, 0.01))
    zig = 0.39 + 0.17 * (2 * np.abs(((v * 22) % 1) - 0.5) * 2 - 1)
    band = smooth(0.06, 0.1, v) * (1 - smooth(0.86, 0.9, v))
    cut = np.maximum(cut, line(zig, 0.016) * band)
    zig2 = 0.39 - 0.17 * (2 * np.abs(((v * 22) % 1) - 0.5) * 2 - 1)
    cut = np.maximum(cut, line(zig2, 0.016) * band)
    # Cross lines closing the band at both ends.
    for at in (0.07, 0.89):
        cut = np.maximum(cut, np.exp(-((v - at) / 0.004) ** 2) * smooth(0.1, 0.14, a) * (1 - smooth(0.64, 0.68, a)))
    wear = noise(h, w, 4, 4, 3, seed=6)
    tone = (0.62 + 0.18 * grain + 0.2 * wear) * (1 - 0.45 * cut)
    # Edges of the flange and back fold are worn lighter.
    tone *= 1 + 0.18 * smooth(0.9, 1.0, a) + 0.1 * (1 - smooth(0.0, 0.05, a))
    base = np.dstack([0.33 * tone, 0.21 * tone, 0.125 * tone])
    height = -cut * 1.0 + grain * 0.25
    return to_image('seax_leather', base), to_image('seax_leather_normal', normal_from_height(height, 6.0), data=True)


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


steel_base, steel_orm = steel_textures()
wood_base, wood_normal = wood_textures()
leather_base, leather_normal = leather_textures()
STEEL = material('seax_steel', base=steel_base, orm=steel_orm)
WOOD = material('seax_wood', rough=0.62, base=wood_base, normal=wood_normal, normal_strength=0.4)
BRASS = material('seax_brass', color=(0.5, 0.36, 0.17), metal=1.0, rough=0.46)
LEATHER = material('seax_leather', rough=0.78, base=leather_base, normal=leather_normal, normal_strength=0.8)


# --- Mesh helpers ---------------------------------------------------------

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


# --- Knife ----------------------------------------------------------------

# Section around the blade, index → u (fixed so texture bands line up).
BLADE_U = [0.015, 0.03, 0.08, 0.1, 0.12, 0.14, 0.4, 0.5, 0.6, 0.86, 0.88, 0.9, 0.92, 0.97, 0.985, 1.015]


def blade_ring(s):
    back, edge = profile(s)
    t = 0.0066 * (1 - 0.62 * s)  # spine thickness tapers to the point
    f = 1 - smooth(0.55, 0.68, s)  # the fuller runs out before the point
    height = back - edge
    zb = edge + 0.36 * height  # where the edge bevel starts
    g = [back - 0.0032, back - 0.0045, back - 0.0062, back - 0.0075]
    deep = 0.5 - 0.13 * f
    right = [
        (0.30 * t, back),
        (0.5 * t, back - 0.0011),
        (0.5 * t, g[0]),
        (deep * t, g[1]),
        (deep * t, g[2]),
        (0.5 * t, g[3]),
        (0.47 * t, zb),
    ]
    tip = (0.0, edge)
    left = [(-x, z) for x, z in reversed(right)]
    return [(x, BLADE['base'] + s * BLADE['length'], z) for x, z in right + [tip] + left]


stations = [k / 40 for k in range(40)] + [0.988]
rings = [blade_ring(s) for s in stations]
tip_back, tip_edge = profile(1.0)
blade = loft('seax_blade', rings, STEEL, us=BLADE_U, vs=stations,
             cap_start=(0, BLADE['base'] - 0.0005, -0.005), cap_end=(0, TIP_Y, tip_edge), sharp=28)

h = GRIP['half']
d = GRIP['depth']
grip_prof = [
    (d * 0.92, -h + 0.006), (d * 0.97, -h + 0.012), (d * 1.04, -h * 0.55),
    (d * 0.95, -h * 0.2), (d * 0.9, 0.0), (d * 0.93, h * 0.35), (d * 0.97, h * 0.62),
    (d * 0.9, h - 0.004),
]
grip = lathe('seax_grip', grip_prof, WOOD, GRIP['width'] / GRIP['depth'], segments=24,
             vs=[0.05 + 0.9 * k / (len(grip_prof) - 1) for k in range(len(grip_prof))], sharp=60)
ferrule = lathe('seax_ferrule', [
    (d * 0.9, h - 0.006), (d * 0.99, h - 0.005), (d * 0.99, h - 0.001), (d * 0.94, h),
    (d * 0.93, h + 0.006), (d * 0.97, h + 0.0075), (d * 0.97, BLADE['base'] - 0.003),
    (d * 0.88, BLADE['base']), (0.0075, BLADE['base'] + 0.0008),
], BRASS, 0.64, segments=24, sharp=35)
cap = lathe('seax_cap', [
    (d * 0.9, -h + 0.007), (d * 0.99, -h + 0.006), (d * 1.0, -h + 0.001),
    (d * 0.92, -h - 0.003), (d * 0.66, -h - 0.0075), (d * 0.3, -h - 0.0095),
], BRASS, GRIP['width'] / GRIP['depth'], segments=24, sharp=35)
fittings = join('seax_fittings', [ferrule, cap])
knife = empty('seax')
for o in (blade, grip, fittings):
    o.parent = knife

# --- Sheath ---------------------------------------------------------------

MOUTH = 0.046
END = TIP_Y + 0.024
CLEAR = 0.0022
LEATHER_T = 0.0018


def sheath_section(y):
    """Inner back, inner edge and inner half-width of the sheath at y."""
    s = clamp((y - BLADE['base']) / BLADE['length'])
    back, edge = profile(s)
    half = 0.0033 * (1 - 0.62 * s)
    # Around the grip and ferrule near the mouth.
    over = 1 - smooth(BLADE['base'] - 0.004, BLADE['base'] + 0.028, y)
    back = back + over * (d + 0.0006 - back)
    half = half + over * (GRIP['width'] * 0.92 - half)
    # Past the blade: close to a point.
    close = smooth(TIP_Y - 0.01, END, y)
    tip = -0.009
    back = back + (tip + 0.003 - back) * close
    edge = edge + (tip - 0.003 - edge) * close * 0.5
    half = half * (1 - 0.85 * close)
    return back + CLEAR, edge - CLEAR, half + CLEAR


def sheath_ring(y, grow=0.0):
    back, edge, half = sheath_section(y)
    w = half + LEATHER_T + grow
    top = back + LEATHER_T + grow
    seam = edge - 0.0015
    flange = edge - 0.0085 - grow
    fl = 0.0019 + grow * 0.6  # two pinched layers of leather
    mid = (top + seam) / 2
    # Right face, back fold → flange end; then the left face back.
    arc = [(math.sin(a) * w, top - (1 - math.cos(a)) * min(w, (top - seam) * 0.4))
           for a in np.linspace(0, math.pi / 2, 5)]
    right = arc + [
        (w * 0.98, mid),
        (w * 0.86, seam + 0.004),
        (fl * 1.15, seam),
        (fl, flange + 0.001),
        (fl * 0.6, flange),
    ]
    left = [(-x, z) for x, z in reversed(right[1:])]
    ring = right + left
    return [(x, y, z) for x, z in ring]


def ring_us(ring):
    """u by arc length: 0 back fold … .5 flange end … 1 back fold."""
    pts = np.array([(p[0], p[2]) for p in ring])
    seg = np.linalg.norm(np.diff(np.vstack([pts, pts[:1]]), axis=0), axis=1)
    half = len(ring) // 2  # index of the last right-face point is half
    right = np.concatenate([[0], np.cumsum(seg[:half])])
    right /= right[-1]
    left = np.concatenate([[0], np.cumsum(seg[half:])])
    left /= left[-1]
    return list(right * 0.5) + list(0.5 + left[1:] * 0.5)


ys = list(np.linspace(MOUTH, END - 0.0015, 46))
srings = [sheath_ring(y) for y in ys]
shell = loft('seax_sheath_leather', srings, LEATHER, us=ring_us(srings[len(srings) // 2]),
             vs=[(y - MOUTH) / (END - MOUTH) for y in ys], cap_end=(0, END, -0.009 - 0.0015), sharp=40)
# The open mouth: an inner lip so the shell does not look paper-thin.
lip_rings = [sheath_ring(MOUTH), [(x * 0.8, MOUTH, z * 0.8 + 0.2 * (sheath_section(MOUTH)[0] + sheath_section(MOUTH)[1]) / 2) for x, _, z in sheath_ring(MOUTH)]]
lip = loft('seax_sheath_lip', [list(reversed(r)) for r in lip_rings], LEATHER, sharp=80)

# Carrying bands: leather straps wrapped around, slightly proud of the shell.
bands = []
for y0 in (0.105, 0.265):
    rs = [sheath_ring(y, g) for y, g in ((y0 - 0.008, 0.0004), (y0 - 0.0072, 0.0016), (y0 + 0.0072, 0.0016), (y0 + 0.008, 0.0004))]
    bands.append(loft('band', rs, LEATHER, us=ring_us(rs[1]), vs=[0.02, 0.025, 0.035, 0.04], sharp=50))
leather = join('seax_sheath_leather', [shell, lip] + bands)

# Brass: mouth binding, chape on the point and rivets along the seam.
brass_parts = []
mouth_rs = [sheath_ring(y, g) for y, g in ((MOUTH - 0.0004, 0.0003), (MOUTH + 0.0008, 0.0012), (MOUTH + 0.0085, 0.0012), (MOUTH + 0.0098, 0.0003))]
brass_parts.append(loft('mouth', mouth_rs, BRASS, sharp=50))
chape_ys = list(np.linspace(END - 0.034, END - 0.0015, 8))
chape_rs = [sheath_ring(y, 0.0009) for y in chape_ys]
brass_parts.append(loft('chape', chape_rs, BRASS, cap_end=(0, END + 0.0004, -0.009 - 0.0015), sharp=40))
# A rim at the chape's upper end.
rim = [sheath_ring(y, g) for y, g in ((END - 0.0345, 0.0004), (END - 0.034, 0.0017), (END - 0.031, 0.0017), (END - 0.0305, 0.0009))]
brass_parts.append(loft('rim', rim, BRASS, sharp=50))
for i in range(10):
    y = MOUTH + 0.022 + i * 0.03
    if y > END - 0.04:
        break
    back, edge, half = sheath_section(y)
    z = edge - 0.0052
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=5, radius=0.0021)
        r = bpy.context.active_object
        r.scale = (0.55, 1, 1)
        r.location = P(side * 0.0019, y, z)
        bpy.ops.object.transform_apply(location=True, scale=True)
        r.data.materials.append(BRASS)
        for p in r.data.polygons:
            p.use_smooth = True
        brass_parts.append(r)
# Band buckles' rivets on each band.
for y0 in (0.105, 0.265):
    back, edge, half = sheath_section(y0)
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=5, radius=0.0028)
        r = bpy.context.active_object
        r.scale = (0.5, 1, 1)
        r.location = P(side * (half + LEATHER_T + 0.0016), y0, (back + edge) / 2 + 0.004)
        bpy.ops.object.transform_apply(location=True, scale=True)
        r.data.materials.append(BRASS)
        for p in r.data.polygons:
            p.use_smooth = True
        brass_parts.append(r)
brass = join('seax_sheath_brass', brass_parts)
sheath = empty('seax_sheath')
seat = empty('seax_seat', sheath)
leather.parent = sheath
brass.parent = sheath

for o in bpy.data.objects:
    if o.type == 'MESH':
        o.data.materials[0] = o.data.materials[0]
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('triangles', tris)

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
