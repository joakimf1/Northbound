# Derives missing locomotion clips for Meshy humanoids (Mixamo-style 24-joint rig).
# Usage (Blender as a Python module):
#   pip install bpy==5.3.1
#   python3 tools/derive_meshy_clips.py input.glb output.glb
#   npx @gltf-transform/cli resize output.glb tmp.glb --width 2048 --height 2048
#   npx @gltf-transform/cli webp tmp.glb final.glb --quality 88
# Adds Strafe_Right (in place), Strafe_Left (mirrored), Jump_Start, Jump_Air and
# Jump_Land; removes the mislabeled strafe_left__right_walk and the drifting strafe_right.
import bpy, sys, mathutils
src, out = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
scene = bpy.context.scene
pbs = arm.pose.bones
# Parents before children.
order = []
def walk(b):
    order.append(b.name)
    for c in b.children: walk(c)
for b in arm.data.bones:
    if b.parent is None: walk(b)
S = mathutils.Matrix.Diagonal((-1, 1, 1, 1))  # mirror across armature X (left/right)
def other(name):
    return name.replace('Left', '#').replace('Right', 'Left').replace('#', 'Right')
for b in arm.data.bones:
    assert other(b.name) in arm.data.bones, b.name

def sample(action, frames):
    arm.animation_data.action = action
    poses = []
    for f in frames:
        scene.frame_set(f)
        poses.append({n: pbs[n].matrix.copy() for n in order})
    return poses

def write(name, poses):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for i, pose in enumerate(poses):
        for n in order:
            bone = arm.data.bones[n]
            M = pose[n]
            if bone.parent:
                rel = bone.parent.matrix_local.inverted() @ bone.matrix_local
                basis = rel.inverted() @ pose[bone.parent.name].inverted() @ M
            else:
                basis = bone.matrix_local.inverted() @ M
            loc, rot, _ = basis.decompose()
            pb = pbs[n]
            pb.rotation_mode = 'QUATERNION'
            pb.location = loc
            pb.rotation_quaternion = rot
            pb.keyframe_insert('location', frame=i)
            pb.keyframe_insert('rotation_quaternion', frame=i)
    return act

def frames_of(action):
    s, e = [int(round(x)) for x in action.frame_range]
    return list(range(s, e + 1))

# Strafe right, in place: remove the hips' linear horizontal drift, keep the sway.
right_src = bpy.data.actions['strafe_right']
right = sample(right_src, frames_of(right_src))
hips = 'mixamorig:Hips'
p0, p1 = right[0][hips].translation.copy(), right[-1][hips].translation.copy()
for i, pose in enumerate(right):
    t = i / (len(right) - 1)
    drift = (p1 - p0) * t
    # Shift the whole skeleton, not only the hips, so the legs stay attached.
    for n in order:
        pose[n].translation.x -= drift.x
        pose[n].translation.y -= drift.y
write('Strafe_Right', right)
# Strafe left: mirror every pose and swap left/right bones.
write('Strafe_Left', [{n: S @ pose[other(n)] @ S for n in order} for pose in right])

# Jump pieces from the in-place running jump (frame 0 airborne, 2-6 landing crouch, 8-14 recovery).
jump_src = bpy.data.actions['Jump_Run_inplace']
jump = sample(jump_src, list(range(0, 15)))
write('Jump_Start', [jump[i] for i in (5, 4, 3, 2, 1, 0)])   # crouch, then extend: approximate take-off
write('Jump_Air', [jump[0], jump[0]])                          # held airborne pose
write('Jump_Land', [jump[i] for i in range(0, 13)])            # touch down, absorb, recover

# Drop the mislabeled clip and the drifting original strafe.
for name in ('strafe_left__right_walk', 'strafe_right'):
    bpy.data.actions.remove(bpy.data.actions[name])
arm.animation_data.action = None
print('actions', sorted(a.name for a in bpy.data.actions))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animation_mode='ACTIONS', export_force_sampling=True, export_yup=True)
print('exported')
