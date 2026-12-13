# Builds the farm animals and birds (public/assets/animals/animals.glb) in
# Blender from code; original models, no outside art. Usage (Blender as a
# module, see tools/seax_model.py):
#   python3 tools/animals_model.py public/assets
#
# Each animal is split into rigid parts that the game moves itself
# (src/world/animals.ts): one node per part, named `<animal>-<part>`. Frame:
# metres, +Y up, the animal facing +Z. Vertex colours only (attribute 'Col');
# near-white wool and feathers are tinted per animal in the game, darker
# colours (faces, legs, beaks, combs) keep their colour.
#
# sheep-body   torso, origin at the torso's centre (0.6 m above the ground
#              when standing). Hips at (±0.13, -0.16, ±0.29).
# sheep-head   origin at the neck joint (0, 0.14, 0.4 from the torso centre);
#              the head points along +Z and dips about the X axis to graze.
# sheep-leg    origin at the hip; 0.44 m long, down -Y. Used for all four.
# chicken-body origin at the body's centre (0.2 m up); hips at (±0.045,
#              -0.06, -0.01); neck at (0, 0.07, 0.09).
# chicken-head origin at the neck joint.
# chicken-leg  origin at the hip; 0.14 m long, toes at the bottom.
# raven-body   origin at the body's centre; feet 0.1 m below; beak along +Z.
# raven-wing-left / raven-wing-right  origin at the shoulder (±0.05, 0.03,
#              0.04); spread along ±X, folded by the game.
import math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

out_dir = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = np.random.default_rng(31)

# Game frame (x, up, forward z) to Blender (x, -z, up).
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def T(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def S(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


def R(axis, degrees):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


class Part:
    """One node: primitives in game coordinates, coloured per face."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Col')

    def _paint(self, faces, color, shade=None):
        for f in faces:
            for loop in f.loops:
                c = color(loop.vert.co) if callable(color) else color
                k = 1.0 if shade is None else shade(loop.vert.co)
                loop[self.col] = (c[0] * k, c[1] * k, c[2] * k, 1.0)

    def _add(self, make, m, color, shade=None, bump=None):
        before = set(self.bm.faces)
        make(C @ m)
        new = [f for f in self.bm.faces if f not in before]
        if bump:
            verts = {v for f in new for v in f.verts}
            for v in verts:
                g = C.inverted() @ v.co
                d = bump(g)
                n = (C.inverted().to_3x3() @ v.normal).normalized()
                v.co = C @ (g + n * d)
        self._paint(new, color, shade)
        return new

    def sphere(self, m, color, u=14, v=9, shade=None, bump=None):
        return self._add(
            lambda M: bmesh.ops.create_uvsphere(
                self.bm, u_segments=u, v_segments=v, radius=1.0, matrix=M,
                calc_uvs=False),
            m, color, shade, bump)

    def cone(self, m, color, r1, r2, depth, segments=8, shade=None):
        # Along game +Y from 0 (radius r1) to depth (r2). create_cone builds
        # along its local Z, centred; C⁻¹ turns that Z into game +Y.
        return self._add(
            lambda M: bmesh.ops.create_cone(
                self.bm, cap_ends=True, cap_tris=False, segments=segments,
                radius1=r1, radius2=r2, depth=depth,
                matrix=M @ C.inverted() @ T(0, 0, depth / 2)),
            m, color, shade)

    def poly(self, pts, color):
        """A flat face (both sides) from game-frame points."""
        before = set(self.bm.faces)
        vs = [self.bm.verts.new(C @ Vector(p)) for p in pts]
        f1 = self.bm.faces.new(vs)
        vs2 = [self.bm.verts.new(C @ Vector(p)) for p in reversed(pts)]
        f2 = self.bm.faces.new(vs2)
        self._paint([f1, f2], color)
        return [f1, f2]

    def finish(self, material, root):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for p in mesh.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(material)
        mesh.color_attributes.active_color = mesh.color_attributes['Col']
        obj.parent = root
        return obj


def mat(name, rough=0.9):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Col'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    return m


def lumps(scale, amount, seed):
    """Cheap curly-wool displacement: a sum of a few random waves."""
    r = np.random.default_rng(seed)
    waves = [(Vector(r.normal(size=3)).normalized() * scale * r.uniform(0.7, 1.4),
              r.uniform(0, 6.3)) for _ in range(9)]

    def bump(p):
        s = sum(math.sin(k.dot(p) + ph) for k, ph in waves) / 3
        return amount * (0.5 + 0.5 * s)
    return bump


root = bpy.data.objects.new('animals', None)
bpy.context.collection.objects.link(root)
fur = mat('animal_coat', 0.95)
feathers = mat('bird_feathers', 0.75)
glossy = mat('raven_feathers', 0.38)

WOOL = (0.82, 0.79, 0.72)
FACE = (0.13, 0.11, 0.1)
HOOF = (0.07, 0.06, 0.05)
EYE = (0.02, 0.02, 0.02)


def wool_shade(p):
    # Darker underneath and in the creases.
    return 0.82 + 0.18 * max(0.0, min(1.0, p.y * 3 + 0.6))


# -------------------------------------------------------------- sheep
body = Part('sheep-body')
body.sphere(T(0, 0, 0) @ S(0.25, 0.25, 0.42), WOOL, 18, 12, wool_shade,
            lumps(26, 0.035, 1))
for (x, y, z, r) in [(0, 0.12, 0.18, 0.17), (0, 0.13, -0.12, 0.18),
                     (0.1, 0.07, 0.0, 0.16), (-0.1, 0.07, 0.02, 0.16),
                     (0, 0.02, -0.33, 0.15), (0.09, -0.05, 0.27, 0.13),
                     (-0.09, -0.05, 0.27, 0.13)]:
    body.sphere(T(x, y, z) @ S(r, r * 0.92, r), WOOL, 12, 8, wool_shade,
                lumps(34, 0.025, int(abs(x * 100 + z * 37)) + 3))
body.sphere(T(0, 0.02, -0.44) @ S(0.05, 0.06, 0.05), WOOL, 8, 6)  # tail
body.finish(fur, root)

head = Part('sheep-head')
# The face: long and narrow, tilted down at the nose.
head.sphere(T(0, 0.02, 0.14) @ R('X', 28) @ S(0.075, 0.085, 0.15), FACE, 14, 9)
head.sphere(T(0, -0.04, 0.26) @ S(0.05, 0.05, 0.05), FACE, 10, 7)  # muzzle
head.sphere(T(0, 0.08, 0.06) @ S(0.11, 0.08, 0.1), WOOL, 12, 8, wool_shade,
            lumps(40, 0.02, 7))  # woolly poll
for s in (-1, 1):
    head.sphere(T(s * 0.15, 0.03, 0.09) @ R('Z', s * -20) @ R('Y', s * 20)
                @ S(0.065, 0.016, 0.032), FACE, 8, 6)  # ears
    head.sphere(T(s * 0.058, 0.05, 0.16) @ S(0.014, 0.014, 0.014), EYE, 6, 4)
head.finish(fur, root)

leg = Part('sheep-leg')
leg.sphere(T(0, -0.06, 0) @ S(0.065, 0.1, 0.07), WOOL, 10, 7, wool_shade)
leg.cone(T(0, -0.42, 0), FACE, 0.026, 0.034, 0.38, 8)
leg.cone(T(0, -0.44, 0.005), HOOF, 0.03, 0.026, 0.045, 8)
leg.finish(fur, root)

# ------------------------------------------------------------ chicken
PLUME = (0.86, 0.82, 0.74)
COMB = (0.62, 0.07, 0.05)
BEAK = (0.72, 0.52, 0.18)
SHANK = (0.66, 0.5, 0.16)

cb = Part('chicken-body')
cb.sphere(T(0, 0, 0) @ R('X', -12) @ S(0.085, 0.09, 0.13), PLUME, 14, 9,
          lambda p: 0.85 + 0.15 * max(0.0, min(1.0, p.y * 8 + 0.5)))
cb.sphere(T(0, 0.05, 0.07) @ S(0.06, 0.07, 0.06), PLUME, 10, 7)  # breast/neck
for s in (-1, 1):
    cb.sphere(T(s * 0.075, 0.01, -0.01) @ R('X', -10) @ S(0.025, 0.06, 0.1),
              PLUME, 10, 6, lambda p: 0.8)  # folded wings
# A fan of tail feathers, up and back.
for i, a in enumerate((-22, 0, 22)):
    cb.sphere(T(math.sin(math.radians(a)) * 0.03, 0.08, -0.13) @ R('Y', a)
              @ R('X', -55) @ S(0.014, 0.09, 0.035), PLUME, 8, 6,
              lambda p: 0.75)
cb.finish(feathers, root)

ch = Part('chicken-head')
ch.sphere(T(0, 0.04, 0.02) @ S(0.034, 0.038, 0.04), PLUME, 10, 7)
for i, (z, r) in enumerate(((-0.005, 0.012), (0.012, 0.016), (0.03, 0.013))):
    ch.sphere(T(0, 0.08 + 0.006 * (i == 1), z) @ S(0.006, r, r * 0.9), COMB, 8, 6)
ch.sphere(T(0, 0.012, 0.05) @ S(0.009, 0.018, 0.012), COMB, 8, 6)  # wattle
ch.cone(T(0, 0.035, 0.05) @ R('X', 90), BEAK, 0.011, 0.002, 0.03, 6)
for s in (-1, 1):
    ch.sphere(T(s * 0.03, 0.05, 0.035) @ S(0.006, 0.006, 0.006), EYE, 6, 4)
ch.finish(feathers, root)

cl = Part('chicken-leg')
cl.sphere(T(0, -0.025, 0) @ S(0.026, 0.04, 0.03), PLUME, 8, 6, lambda p: 0.8)
cl.cone(T(0, -0.14, 0), SHANK, 0.007, 0.009, 0.11, 6)
for a in (-30, 0, 30):
    cl.cone(T(0, -0.138, 0) @ R('Y', a) @ R('X', 84), SHANK, 0.005, 0.003, 0.045, 5)
cl.cone(T(0, -0.138, 0) @ R('X', -84), SHANK, 0.004, 0.002, 0.02, 5)
cl.finish(feathers, root)

# --------------------------------------------------------------- raven
INK = (0.085, 0.085, 0.105)
BILL = (0.12, 0.12, 0.125)

rb = Part('raven-body')
rb.sphere(T(0, 0, 0) @ R('X', 8) @ S(0.075, 0.08, 0.17), INK, 14, 9)
rb.sphere(T(0, 0.055, 0.15) @ S(0.055, 0.055, 0.06), INK, 12, 8)  # head
rb.sphere(T(0, 0.015, 0.12) @ S(0.045, 0.05, 0.05), INK, 10, 7)  # shaggy throat
rb.cone(T(0, 0.05, 0.19) @ R('X', 90), BILL, 0.022, 0.003, 0.085, 7)
for s in (-1, 1):
    rb.sphere(T(s * 0.04, 0.07, 0.18) @ S(0.007, 0.007, 0.007), (0.01, 0.01, 0.012), 6, 4)
# Wedge tail.
rb.poly([(0, 0.0, -0.13), (0.06, -0.01, -0.33), (0, -0.015, -0.36),
         (-0.06, -0.01, -0.33)], INK)
rb.sphere(T(0, -0.002, -0.2) @ S(0.03, 0.012, 0.09), INK, 8, 5)
for s in (-1, 1):
    rb.cone(T(s * 0.03, -0.11, 0.0), BILL, 0.007, 0.008, 0.06, 5)
    for a in (-28, 0, 28):
        rb.cone(T(s * 0.03, -0.108, 0.0) @ R('Y', a) @ R('X', 84), BILL, 0.004, 0.002, 0.04, 4)
rb.finish(glossy, root)


def wing(name, side):
    w = Part(name)
    # Arm and hand: a tapering slab from the shoulder out along side·X, the
    # trailing edge cut into primaries at the tip.
    pts = [(0, 0, 0.05), (side * 0.16, 0.005, 0.07), (side * 0.3, 0.0, 0.05),
           (side * 0.4, -0.005, 0.01)]
    for i, (x, z) in enumerate([(0.42, -0.03), (0.4, -0.07), (0.36, -0.1),
                                (0.31, -0.12)]):
        pts.append((side * x, -0.006, z))
        pts.append((side * (x - 0.035), -0.004, z + 0.012))
    pts += [(side * 0.2, 0.0, -0.12), (side * 0.08, 0.0, -0.1), (0, 0, -0.05)]
    w.poly(pts, INK)
    w.sphere(T(side * 0.09, 0.008, 0.02) @ S(0.1, 0.014, 0.05), INK, 10, 5)
    return w.finish(glossy, root)


wing('raven-wing-left', 1)
wing('raven-wing-right', -1)

os.makedirs(os.path.join(out_dir, 'animals'), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(out_dir, 'animals', 'animals.glb'),
    export_format='GLB',
    export_vertex_color='NAME',
    export_vertex_color_name='Col',
    export_texcoords=False,
    export_normals=True,
    export_materials='EXPORT',
    export_yup=True,
    export_animations=False,
)
print('animals.glb written')
