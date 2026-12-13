"""Ravnhavn personal effects. Run blender -b -t 2 -P tools/village_goods.py."""
import os
import sys
import math
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_kit import export, join, lathe, material, noise, to_image, triangles

bpy.ops.wm.read_factory_settings(use_empty=True)
sin, cos, tau = math.sin, math.cos, math.tau
grain = noise(128, 128, 25, 20, seed=45)
hide = material('Tanned hide', rough=.79, base=to_image('Hide', np.array([.47,.24,.115]) *
                (.47 + grain[...,None])))
strap = material('Dark trim', (.078,.028,.012), rough=.76)
brass = material('Antique brass', (.58,.31,.09), metal=.65, rough=.4)
reed = material('Willow', (.34,.175,.058), rough=.86)
cane = material('Split cane', (.52,.306,.117), rough=.81)
linen = material('Woad blue', (.04,.112,.142), rough=.92)


def cord(points, radius, mat):
    curve = bpy.data.curves.new('Cord', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_resolution = 0
    curve.bevel_depth = radius
    line = curve.splines.new('POLY')
    line.points.add(len(points)-1)
    for p, co in zip(line.points, points):
        p.co = (*co, 1)
    obj = bpy.data.objects.new('Cord', curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(mat)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object


def bead(x, y, z, scale, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, location=(x,y,z))
    obj = bpy.context.object
    obj.scale = scale
    obj.data.materials.append(mat)
    return obj


def ring(radius, z, thickness, mat):
    return cord([(radius*cos(a),radius*sin(a),z) for a in np.linspace(0,tau,33)],thickness,mat)


def finish(name, parts):
    obj = join(name, parts)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for face in obj.data.polygons:
        face.use_smooth = True


# Interlaced willow with a rolled rim, handle and folded dyed cloth.
parts = [lathe('Base', [(.076,-.246),(.082,-.236)], reed, 1)]
for k in range(16):
    a = k*tau/16
    parts.append(cord([(.08*cos(a),.08*sin(a),-.24),(.116*cos(a),.116*sin(a),-.106)],.004,cane))
for row in range(14):
    r = .082 + row*.00248
    path = []
    for a in np.linspace(0,tau,49):
        w = r + .004*cos(8*a+math.pi*row)
        path.append((w*cos(a),w*sin(a),-.235+row*.0095))
    parts.append(cord(path,.0058,reed if row%4 else cane))
parts.extend([ring(.116,-.109,.008,cane),ring(.082,-.24,.006,reed)])
for off in [-.004,.004]:
    parts.append(cord([(.115*cos(a),off,-.108+.108*sin(a)) for a in np.linspace(0,math.pi,21)],.006,reed))
parts.append(bead(.007,0,-.136,(.1,.097,.052),linen))
finish('willow-basket',parts)

# A stitched leather belt purse, clasp and suspension loops.
parts = [lathe('Purse',[(.012,-.147),(.034,-.133),(.038,-.106),(.032,-.046),(.023,-.031)],hide,2.12)]
for x in [-.032,.032]:
    parts.append(cord([(x,0,-.055),(x,.005,.006),(x,-.014,.006),(x,-.022,-.048)],.008,strap))
parts.append(bead(0,-.022,-.06,(.071,.02,.04),strap))
parts.append(bead(0,-.042,-.079,(.013,.006,.013),brass))
parts.append(cord([(.064*cos(a),-.036,-.055+.038*sin(a)) for a in np.linspace(math.pi,tau,21)],.002,brass))
finish('belt-purse',parts)

# A coiled line for the waterfront workers.
parts = []
for i in range(5):
    parts.append(cord([((.063+i*.001)*cos(a),-.006*i,-.083+.077*sin(a)) for a in np.linspace(0,tau,27)],.0047,cane if i%2 else reed))
for i in range(-2,3):
    parts.append(cord([(.006*i,-.03,-.022),(.006*i,-.033,.003),(.006*i,.005,.003),(.006*i,.006,-.022)],.004,strap))
finish('coil',parts)
print('Village goods triangles',triangles())
export(os.path.abspath('public/assets/items/village-goods.glb'))
