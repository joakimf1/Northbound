# Builds Ravnhavn's longhouse (public/assets/buildings/longhouse.glb) and bakes
# the hearth's light inside it (public/assets/buildings/longhouse-light.png).
# Original model made from code; no outside art. Usage:
#   pip install bpy==5.3.1
#   python3 tools/longhouse_model.py public/assets/buildings
#
# Numbers follow src/world/hall-layout.ts: 20 × 8 m outside, eaves at 2.4 m,
# ridge at 5.4 m, walls 0.25 m, a west gable door and a south side door, two
# rows of roof posts, raised benches along the long walls and a long hearth.
# Origin: the middle of the floor. The footbridge is a separate node placed
# relative to the same origin.
#
# Meshes (the game assigns its own materials by name, see src/world/hall.ts):
#   longhouse_exterior  walls, gables, roof, footing; vertex colours, UV0 in metres
#   longhouse_interior  floor, inner walls, roof underside, benches, posts, beams,
#                       hearth kerb, high seat, shields; UV0 in metres and UV1
#                       (TEXCOORD_1) for the baked hearth light
#   longhouse_embers    the glowing bed of the hearth (emissive in the game)
#   longhouse_bridge    the footbridge over the creek
# The light map stores irradiance from the hearth only (no albedo, no sky):
# value = (irradiance / LIGHT_SCALE) ** (1 / 2.2), so the game reads it as an
# sRGB texture and multiplies by LIGHT_SCALE.
# Blender is Z-up; the glTF exporter turns (x, y, z) into (x, z, -y), so game
# (x, up, z) is Blender (x, -z, up).
import bpy, bmesh, math, os, sys
import numpy as np

OUT = sys.argv[-1]
LIGHT_SCALE = 4.0
SIZE = 1024
SAMPLES = int(os.environ.get('LONGHOUSE_SAMPLES', '96'))

L, D = 20.0, 8.0
WALL = 0.25
EAVES, RIDGE = 2.4, 5.4
OVER_EAVES, OVER_GABLE = 0.6, 0.45
WEST_DOOR = dict(z=0.0, width=1.6, height=2.1)
SOUTH_DOOR = dict(x=3.0, width=1.4, height=2.0)
POST_X = [-7.5, -2.5, 2.5, 7.5]
POST_Z = D / 2 - WALL - 1.25
BENCH = dict(x=0.6, w=16.4, d=1.2, h=0.45)
BRIDGE = dict(x=8 - 24, z=14.6 - 15, y=1.74 - 2.45, w=5.2, d=1.8)

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(7)


def G(x, y, z):
    """Game (x, up, z) to Blender."""
    return (x, -z, y)


class Builder:
    def __init__(self, name, orient=None):
        # orient: ('away' | 'toward', game point) for free faces, so outer
        # skins face out of the hall and inner skins face into it.
        self.orient = orient
        self.name = name
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Col')
        self.uv = self.bm.loops.layers.uv.new('UVMap')

    def face(self, pts, color, jitter=0.06, fix=True):
        verts = [self.bm.verts.new(G(*p)) for p in pts]
        f = self.bm.faces.new(verts)
        f.normal_update()
        if fix and self.orient:
            kind, target = self.orient
            to = np.array(G(*target)) - np.array(f.calc_center_median())
            facing = float(np.dot(np.array(f.normal), to))
            if (facing < 0) == (kind == 'toward'):
                f.normal_flip()
        n = f.normal
        k = 1 + jitter * (rng.random() - 0.5) * 2
        c = (color[0] * k, color[1] * k, color[2] * k, 1.0)
        for loop in f.loops:
            loop[self.col] = c
            v = loop.vert.co
            ax = max(range(3), key=lambda i: abs(n[i]))
            u, w = [(v.y, v.z), (v.x, v.z), (v.x, v.y)][ax]
            loop[self.uv].uv = (u, w)
        return f

    def box(self, x0, x1, y0, y1, z0, z1, color, skip=()):
        """Axis-aligned box in game coordinates; `skip` drops named faces."""
        c = {
            'bottom': [(x0, y0, z0), (x0, y0, z1), (x1, y0, z1), (x1, y0, z0)],
            'top': [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)],
            'south': [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)],
            'north': [(x1, y0, z1), (x0, y0, z1), (x0, y1, z1), (x1, y1, z1)],
            'west': [(x0, y0, z1), (x0, y0, z0), (x0, y1, z0), (x0, y1, z1)],
            'east': [(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)],
        }
        for side, pts in c.items():
            if side not in skip:
                # Game z grows north here, so 'south' faces −z: wind so the
                # normal points out after the axis swap.
                self.face(pts[::-1], color, fix=False)

    def cylinder(self, x, z, y0, y1, r, color, sides=8):
        ring = [(math.cos(a), math.sin(a)) for a in np.linspace(0, 2 * math.pi, sides, endpoint=False)]
        for i in range(sides):
            (a, b), (c, d) = ring[i], ring[(i + 1) % sides]
            self.face([(x + a * r, y0, z + b * r), (x + c * r, y0, z + d * r),
                       (x + c * r, y1, z + d * r), (x + a * r, y1, z + b * r)][::-1], color, fix=False)
        self.face([(x + a * r, y1, z + b * r) for a, b in ring][::-1], color, fix=False)

    def finish(self, material):
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(material)
        mesh.color_attributes.active_color = mesh.color_attributes['Col']
        return obj


def mat(name, emission=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Col'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.85
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1)
        bsdf.inputs['Emission Strength'].default_value = 14.0
    return m


WOOD = (0.36, 0.22, 0.13)
DARK = (0.22, 0.14, 0.09)
PALE = (0.47, 0.33, 0.2)
TURF = (0.24, 0.29, 0.14)
STONE = (0.38, 0.37, 0.35)
EARTH = (0.27, 0.2, 0.14)

# ---------------------------------------------------------------- exterior
ext = Builder('longhouse_exterior', ('away', (0, 1.5, 0)))
x0, x1, z0, z1 = -L / 2, L / 2, -D / 2, D / 2
sd, wd = SOUTH_DOOR, WEST_DOOR
# Long walls (north full, south with the side door), plank by plank.
def plank_wall(b, xa, xb, za, zb, y0, y1, color, axis='x', step=0.32):
    n = max(1, round((xb - xa if axis == 'x' else zb - za) / step))
    for i in range(n):
        if axis == 'x':
            a, c = xa + (xb - xa) * i / n, xa + (xb - xa) * (i + 1) / n
            b.box(a, c, y0, y1 - 0.04 * (i % 3), za, zb, color, skip=('bottom',))
        else:
            a, c = za + (zb - za) * i / n, za + (zb - za) * (i + 1) / n
            b.box(xa, xb, y0, y1 - 0.04 * (i % 3), a, c, color, skip=('bottom',))

plank_wall(ext, x0, x1, z1 - WALL, z1, -0.6, EAVES, WOOD)
plank_wall(ext, x0, sd['x'] - sd['width'] / 2, z0, z0 + WALL, -0.6, EAVES, WOOD)
plank_wall(ext, sd['x'] + sd['width'] / 2, x1, z0, z0 + WALL, -0.6, EAVES, WOOD)
ext.box(sd['x'] - sd['width'] / 2, sd['x'] + sd['width'] / 2, sd['height'], EAVES, z0, z0 + WALL, DARK)
plank_wall(ext, x1 - WALL, x1, z0, z1, -0.6, EAVES, WOOD, axis='z')
plank_wall(ext, x0, x0 + WALL, z0, wd['z'] - wd['width'] / 2, -0.6, EAVES, WOOD, axis='z')
plank_wall(ext, x0, x0 + WALL, wd['z'] + wd['width'] / 2, z1, -0.6, EAVES, WOOD, axis='z')
ext.box(x0, x0 + WALL, wd['height'], EAVES, wd['z'] - wd['width'] / 2, wd['z'] + wd['width'] / 2, DARK)
# Door frames.
for z in (wd['z'] - wd['width'] / 2 - 0.08, wd['z'] + wd['width'] / 2):
    ext.box(x0 - 0.06, x0 + WALL + 0.02, -0.05, wd['height'] + 0.1, z, z + 0.08, DARK)
ext.box(x0 - 0.06, x0 + WALL + 0.02, wd['height'], wd['height'] + 0.14, wd['z'] - wd['width'] / 2 - 0.1, wd['z'] + wd['width'] / 2 + 0.1, DARK)
for x in (sd['x'] - sd['width'] / 2 - 0.08, sd['x'] + sd['width'] / 2):
    ext.box(x, x + 0.08, -0.05, sd['height'] + 0.1, z0 - 0.06, z0 + WALL + 0.02, DARK)
# Gable triangles above the eaves, in vertical boards.
for gx, inward in ((x0, 1), (x1, -1)):
    n = 14
    for i in range(n):
        za, zb = z0 + D * i / n, z0 + D * (i + 1) / n
        top = lambda z: EAVES + (RIDGE - EAVES) * (1 - abs(z) / (D / 2))
        ya, yb = top(za), top(zb)
        xa, xb = (gx, gx + WALL) if inward > 0 else (gx - WALL, gx)
        pts_out = [(xa if inward > 0 else xb, EAVES, za), (xa if inward > 0 else xb, EAVES, zb),
                   (xa if inward > 0 else xb, yb, zb), (xa if inward > 0 else xb, ya, za)]
        ext.face(pts_out if inward > 0 else pts_out[::-1], WOOD if i % 2 else PALE)
    # Crossed bargeboards at the gable top.
    for s in (-1, 1):
        ext.box(gx - 0.12 * inward - 0.06, gx - 0.12 * inward + 0.06, RIDGE - 0.1, RIDGE + 0.95, -0.06 + s * 0.25, 0.06 + s * 0.25, DARK)
# Roof: two turf-covered slabs over a timber edge, and the ridge.
for s in (-1, 1):
    za, zb = s * (D / 2 + OVER_EAVES), 0.0
    ya, yb = EAVES - 0.32, RIDGE
    xa, xb = x0 - OVER_GABLE, x1 + OVER_GABLE
    top = [(xa, ya + 0.3, za), (xb, ya + 0.3, za), (xb, yb + 0.3, zb), (xa, yb + 0.3, zb)]
    ext.face(top if s < 0 else top[::-1], TURF, jitter=0.1)
    edge = [(xa, ya, za), (xb, ya, za), (xb, ya + 0.3, za), (xa, ya + 0.3, za)]
    ext.face(edge if s < 0 else edge[::-1], DARK)
    for gx, flip in ((xa, 1), (xb, -1)):
        tri = [(gx, ya, za), (gx, ya + 0.3, za), (gx, yb + 0.3, zb), (gx, yb, zb)]
        ext.face(tri if (s * flip) > 0 else tri[::-1], DARK)
ext.box(x0 - OVER_GABLE - 0.05, x1 + OVER_GABLE + 0.05, RIDGE + 0.22, RIDGE + 0.42, -0.14, 0.14, TURF)
# Stone footing.
for i, x in enumerate(np.arange(x0 - 0.1, x1 + 0.1, 0.55)):
    for zf in (z0 - 0.12, z1 - 0.04):
        h = 0.18 + 0.08 * rng.random()
        ext.box(x, x + 0.5, -0.5, h, zf, zf + 0.16, STONE, skip=('bottom',))
exterior = ext.finish(mat('wood_exterior'))

# ---------------------------------------------------------------- interior
inn = Builder('longhouse_interior', ('toward', (0, 1.5, 0)))
ix0, ix1, iz0, iz1 = x0 + WALL, x1 - WALL, z0 + WALL, z1 - WALL
# Floor in strips so the light map has enough vertices to follow.
for i in range(10):
    xa, xb = ix0 + (ix1 - ix0) * i / 10, ix0 + (ix1 - ix0) * (i + 1) / 10
    inn.face([(xa, 0.01, iz0), (xb, 0.01, iz0), (xb, 0.01, iz1), (xa, 0.01, iz1)][::-1], EARTH)
# Inner wall faces (inward), split around the doors.
def inner(pts, color=WOOD):
    inn.face(pts, color, jitter=0.03)
for xa, xb in ((ix0, ix1),):
    inner([(xa, 0, iz1), (xb, 0, iz1), (xb, EAVES, iz1), (xa, EAVES, iz1)])
for xa, xb in ((ix0, sd['x'] - sd['width'] / 2), (sd['x'] + sd['width'] / 2, ix1)):
    inner([(xb, 0, iz0), (xa, 0, iz0), (xa, EAVES, iz0), (xb, EAVES, iz0)])
inner([(sd['x'] + sd['width'] / 2, sd['height'], iz0), (sd['x'] - sd['width'] / 2, sd['height'], iz0),
       (sd['x'] - sd['width'] / 2, EAVES, iz0), (sd['x'] + sd['width'] / 2, EAVES, iz0)])
inner([(ix1, 0, iz1), (ix1, 0, iz0), (ix1, EAVES, iz0), (ix1, EAVES, iz1)])
for za, zb in ((iz0, wd['z'] - wd['width'] / 2), (wd['z'] + wd['width'] / 2, iz1)):
    inner([(ix0, 0, za), (ix0, 0, zb), (ix0, EAVES, zb), (ix0, EAVES, za)])
inner([(ix0, wd['height'], wd['z'] - wd['width'] / 2), (ix0, wd['height'], wd['z'] + wd['width'] / 2),
       (ix0, EAVES, wd['z'] + wd['width'] / 2), (ix0, EAVES, wd['z'] - wd['width'] / 2)])
# Inner gable triangles and the roof underside.
for gx, s in ((ix0, 1), (ix1, -1)):
    tri = [(gx, EAVES, iz0), (gx, EAVES, iz1), (gx, RIDGE - 0.1, 0.0)]
    inner(tri if s > 0 else tri[::-1], PALE)
for s in (-1, 1):
    za = s * (D / 2 - WALL)
    under = [(ix0, EAVES, za), (ix0, RIDGE - 0.1, 0), (ix1, RIDGE - 0.1, 0), (ix1, EAVES, za)]
    for i in range(8):
        xa, xb = ix0 + (ix1 - ix0) * i / 8, ix0 + (ix1 - ix0) * (i + 1) / 8
        q = [(xa, EAVES, za), (xa, RIDGE - 0.1, 0), (xb, RIDGE - 0.1, 0), (xb, EAVES, za)]
        inner(q if s > 0 else q[::-1], DARK)
    # Rafters every metre.
    for x in np.arange(ix0 + 0.5, ix1, 1.0):
        inn.box(x - 0.05, x + 0.05, EAVES - 0.1, EAVES, za - 0.06 if s > 0 else za, za if s > 0 else za + 0.06, DARK)
# Benches.
# The south bench stops either side of the side door (BENCH_GAP each way).
BENCH_GAP = 1.1
runs = [(1, BENCH['x'] - BENCH['w'] / 2, BENCH['x'] + BENCH['w'] / 2),
        (-1, BENCH['x'] - BENCH['w'] / 2, SOUTH_DOOR['x'] - BENCH_GAP),
        (-1, SOUTH_DOOR['x'] + BENCH_GAP, BENCH['x'] + BENCH['w'] / 2)]
for s, xa, xb in runs:
    zc = s * (D / 2 - WALL - BENCH['d'] / 2)
    inn.box(xa, xb, 0, BENCH['h'], zc - BENCH['d'] / 2, zc + BENCH['d'] / 2, PALE, skip=('bottom',))
    # Front edge board and fur throws.
    edge = zc - s * BENCH['d'] / 2
    inn.box(xa, xb, BENCH['h'] - 0.08, BENCH['h'] + 0.02, edge - 0.04, edge + 0.04, DARK)
    for x in np.arange(xa + 0.6, xb - 1.3, 2.6):
        fur = (0.42, 0.34, 0.26) if rng.random() > 0.5 else (0.3, 0.27, 0.24)
        inn.box(x, x + 1.3, BENCH['h'], BENCH['h'] + 0.05, zc - 0.5, zc + 0.5, fur, skip=('bottom',))
# Posts, tie beams and wall plates.
for x in POST_X:
    for s in (-1, 1):
        top = EAVES + (RIDGE - EAVES) * (1 - POST_Z / (D / 2))
        inn.cylinder(x, s * POST_Z, 0, top, 0.16, DARK)
    inn.box(x - 0.1, x + 0.1, 3.0, 3.22, -POST_Z, POST_Z, DARK)
for s in (-1, 1):
    inn.box(ix0, ix1, 3.0, 3.18, s * POST_Z - 0.1, s * POST_Z + 0.1, DARK)
# Hearth kerb of stones around a long bed.
HL, HW = 4.2, 1.2
for x in np.arange(-HL / 2, HL / 2, 0.42):
    for zf in (-HW / 2, HW / 2 - 0.2):
        inn.box(x, x + 0.38, 0, 0.18 + 0.08 * rng.random(), zf, zf + 0.2, STONE, skip=('bottom',))
for xf in (-HL / 2, HL / 2 - 0.2):
    inn.box(xf, xf + 0.2, 0, 0.22, -HW / 2 + 0.2, HW / 2 - 0.2, STONE, skip=('bottom',))
# Logs on the fire.
for i in range(4):
    x = -1.2 + i * 0.75
    inn.box(x - 0.3, x + 0.3, 0.06, 0.2, -0.08, 0.08, DARK)
# High seat on the north bench: pillars and a carved back.
hz = D / 2 - WALL - BENCH['d'] / 2
for x in (-0.7, 0.7):
    inn.cylinder(x, hz - 0.45, BENCH['h'], BENCH['h'] + 1.7, 0.09, PALE)
inn.box(-0.75, 0.75, BENCH['h'], BENCH['h'] + 1.1, hz + 0.3, hz + 0.42, PALE)
inn.box(-0.7, 0.7, BENCH['h'] + 0.35, BENCH['h'] + 0.45, hz - 0.45, hz + 0.3, WOOD)
# Shields on the long walls above the benches.
COLOURS = [(0.55, 0.12, 0.08), (0.7, 0.55, 0.15), (0.12, 0.2, 0.38), (0.72, 0.68, 0.58)]
for i, x in enumerate(np.arange(-8.0, 8.5, 2.0)):
    for s in (-1, 1):
        z = s * (D / 2 - WALL - 0.02)
        r, y = 0.42, 1.55
        ring = [(math.cos(a) * r, math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)]
        col = COLOURS[(i + (s > 0)) % 4]
        pts = [(x + u, y + v, z) for u, v in ring]
        inn.face(pts if s > 0 else pts[::-1], col)
        boss = [(x + u * 0.25, y + v * 0.25, z - s * 0.03) for u, v in ring]
        inn.face(boss if s > 0 else boss[::-1], (0.35, 0.33, 0.3))
interior = inn.finish(mat('wood_interior'))

# ---------------------------------------------------------------- embers
emb = Builder('longhouse_embers', ('toward', (0, 1.5, 0)))
for i in range(12):
    xa = -HL / 2 + 0.2 + (HL - 0.4) * i / 12
    xb = xa + (HL - 0.4) / 12
    emb.face([(xa, 0.07, -HW / 2 + 0.2), (xb, 0.07, -HW / 2 + 0.2), (xb, 0.07, HW / 2 - 0.2), (xa, 0.07, HW / 2 - 0.2)][::-1],
             (1.0, 0.45 + 0.2 * rng.random(), 0.12))
embers = emb.finish(mat('ember', emission=(1.0, 0.42, 0.12)))

# ---------------------------------------------------------------- bridge
br = Builder('longhouse_bridge')
bx, bz, by, bw, bd = BRIDGE['x'], BRIDGE['z'], BRIDGE['y'], BRIDGE['w'], BRIDGE['d']
for x in np.arange(bx - bw / 2, bx + bw / 2, 0.3):
    br.box(x, x + 0.27, by - 0.08, by, bz - bd / 2, bz + bd / 2, PALE if rng.random() > 0.5 else WOOD, skip=('bottom',))
for s in (-1, 1):
    z = bz + s * (bd / 2 - 0.06)
    br.box(bx - bw / 2, bx + bw / 2, by - 0.32, by - 0.08, z - 0.08, z + 0.08, DARK)
    br.box(bx - bw / 2 + 0.2, bx + bw / 2 - 0.2, by + 0.86, by + 0.94, z - 0.05, z + 0.05, DARK)
    for x in np.linspace(bx - bw / 2 + 0.2, bx + bw / 2 - 0.25, 4):
        br.box(x, x + 0.1, by - 0.9, by + 0.95, z - 0.05, z + 0.05, DARK)
bridge = br.finish(mat('wood_bridge'))

# ---------------------------------------------------------------- light map
bpy.context.view_layer.objects.active = interior
interior.select_set(True)
lm = interior.data.uv_layers.new(name='Lightmap')
interior.data.uv_layers.active = lm
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.006, area_weight=0.0)
bpy.ops.object.mode_set(mode='OBJECT')

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = False
scene.world = bpy.data.worlds.new('dark')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
fire = bpy.data.lights.new('hearth', 'POINT')
fire.energy = 900
fire.color = (1.0, 0.56, 0.26)
fire.shadow_soft_size = 0.6
lamp = bpy.data.objects.new('hearth', fire)
lamp.location = G(0, 0.55, 0)
bpy.context.collection.objects.link(lamp)

image = bpy.data.images.new('longhouse_light', SIZE, SIZE, float_buffer=True)
nt = interior.data.materials[0].node_tree
node = nt.nodes.new('ShaderNodeTexImage')
node.image = image
nt.nodes.active = node
for o in (exterior, embers, bridge):
    o.select_set(False)
interior.select_set(True)
bpy.context.view_layer.objects.active = interior
scene.render.bake.use_pass_direct = True
scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = False
scene.render.bake.margin = 6
bpy.ops.object.bake(type='DIFFUSE', uv_layer='Lightmap')

px = np.array(image.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
rgb = np.clip(px[..., :3] / LIGHT_SCALE, 0, 1) ** (1 / 2.2)
print('light map: mean irradiance', float(px[..., :3].mean()), 'max', float(px[..., :3].max()))
out_img = bpy.data.images.new('longhouse_light_png', SIZE, SIZE, alpha=False)
o = np.ones((SIZE, SIZE, 4), dtype=np.float32)
o[..., :3] = rgb
out_img.pixels.foreach_set(o.ravel())
out_img.filepath_raw = os.path.join(OUT, 'longhouse-light.png')
out_img.file_format = 'PNG'
out_img.save()
nt.nodes.remove(node)
interior.data.uv_layers.active = interior.data.uv_layers['UVMap']
interior.data.uv_layers['UVMap'].active_render = True

# The light map UVs must be TEXCOORD_1: UVMap first, Lightmap second.
bpy.data.objects.remove(lamp)
root = bpy.data.objects.new('longhouse', None)
bpy.context.collection.objects.link(root)
for o in (exterior, interior, embers, bridge):
    o.parent = root
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, 'longhouse.glb'),
    export_format='GLB',
    export_vertex_color='NAME',
    export_vertex_color_name='Col',
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_lights=False,
    export_yup=True,
)
print('done')
