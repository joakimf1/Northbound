"""Bake a seat-specific oar grip from the existing traveller in Blender.

blender -b --python tools/row-grip.py -- INPUT.glb OUTPUT.json
The sidecar keeps the original GLB, UVs, skin and animation clips byte-for-byte.
"""
import bpy
import json
import math
import struct
import sys

from mathutils import Vector

source, output = sys.argv[sys.argv.index("--") + 1:]
with open(source, "rb") as file:
    file.seek(12)
    json_length, _ = struct.unpack("<II", file.read(8))
    gltf = json.loads(file.read(json_length))
    binary_length, _ = struct.unpack("<II", file.read(8))
    binary = file.read(binary_length)

accessor = gltf["accessors"][gltf["meshes"][0]["primitives"][0]["attributes"]["POSITION"]]
view = gltf["bufferViews"][accessor["bufferView"]]
assert accessor["componentType"] == 5126 and accessor["type"] == "VEC3"
raw_start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
positions = [struct.unpack_from("<fff", binary, raw_start + i * view.get("byteStride", 12))
             for i in range(accessor["count"])]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source, merge_vertices=False)
armature = next(o for o in bpy.data.objects if o.type == "ARMATURE")
mesh = next(o for o in bpy.data.objects if o.type == "MESH")


def gltf_vector(v):
    return Vector((v.x, v.z, -v.y))


assert len(mesh.data.vertices) == len(positions)
for vertex, position in zip(mesh.data.vertices, positions):
    assert (gltf_vector(mesh.matrix_world @ vertex.co) - Vector(position)).length < 0.00005, vertex.index


def gate(start, end, value):
    t = min(1.0, max(0.0, (value - start) / (end - start)))
    return t * t * (3 - 2 * t)


data = {"count": len(positions), "probes": [], "frames": [], "deltas": []}
for index in [0, len(positions) // 3, len(positions) - 1]:
    data["probes"].append([index, *[round(v, 6) for v in positions[index]]])

mesh.shape_key_add(name="Basis", from_mix=False)
closed = mesh.shape_key_add(name="Oar grip", from_mix=False)
mesh_world = mesh.matrix_world
for side in ["Left", "Right"]:
    hand_name = "mixamorig:" + side + "Hand"
    bone = armature.matrix_world @ armature.data.bones[hand_name].matrix_local
    to_hand = bone.inverted() @ mesh_world
    to_mesh = to_hand.inverted()
    directions = bone.to_3x3().normalized()
    data["frames"].append([
        round(value, 6)
        for i in range(3)
        for value in gltf_vector(directions.col[i])
    ])
    thumb_side = 1 if side == "Left" else -1
    group = mesh.vertex_groups[hand_name].index
    for vertex in mesh.data.vertices:
        weight = next((g.weight for g in vertex.groups if g.group == group), 0)
        if weight < 0.38:
            continue
        x, y, z = to_hand @ vertex.co
        # Curl at the knuckles, keeping the palm and wrist fixed. The thumb
        # folds toward the shaft separately. Dimensions are in centimetres.
        thumb = gate(3.1, 5.7, x * thumb_side)
        finger = max(0.0, y - 10.6)
        radius = 4.1
        angle = finger / radius
        folded_y = 10.6 + (radius + z * 0.67) * math.sin(angle)
        folded_z = (radius + z * 0.67) * math.cos(angle) - radius + z * 0.33
        curl = (1 - thumb) * gate(10.6, 12.6, y)
        pin = thumb * gate(8.1, 16.0, y)
        moved = Vector((x - thumb_side * 2.5 * pin,
                        y + (folded_y - y) * curl - 1.15 * pin,
                        z + (folded_z - z) * curl - 2.65 * pin))
        target = vertex.co.lerp(to_mesh @ moved, gate(0.38, 0.86, weight))
        delta = gltf_vector(mesh_world.to_3x3() @ (target - vertex.co))
        if delta.length > 0.000015:
            closed.data[vertex.index].co = target
            data["deltas"].append([vertex.index, *[round(v, 6) for v in delta]])

data["deltas"].sort(key=lambda item: item[0])
with open(output, "w", encoding="utf-8") as file:
    file.write("{\n")
    for name in ("count", "probes", "frames"):
        file.write(f'  "{name}": {json.dumps(data[name], separators=(",", ":"))},\n')
    file.write('  "deltas": [\n')
    file.write(",\n".join("    " + json.dumps(row, separators=(",", ":")) for row in data["deltas"]))
    file.write("\n  ]\n}\n")
print(f"Baked {len(data['deltas'])} grip vertices")
