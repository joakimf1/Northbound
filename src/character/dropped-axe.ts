import {
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  SkinnedMesh,
  Vector3,
} from 'three'
import { limbReach } from './limb-reach.ts'
import { setWorldRotation } from './foot-ik.ts'
import { smoothStep } from './traversal.ts'

// Match the welded islands in tools/rigid-weapons.mjs. The shipped GLB
// stores quantized positions, so compare in the model's metre frame.
export function splitAxe(mesh: SkinnedMesh, hand: Object3D) {
  const source = mesh.geometry,
    index = source.index
  const bone = mesh.skeleton.bones.findIndex((b) => b === hand)
  if (!index || bone < 0) return
  mesh.updateMatrix()
  const p = source.getAttribute('position')
  const parent = Int32Array.from({ length: p.count }, (_, i) => i)
  function root(i: number): number {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!
    return i
  }
  const seen = new Map<string, number>()
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].join()
    const other = seen.get(key)
    if (other === undefined) seen.set(key, i)
    else parent[i] = other
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i))
    parent[root(index.getX(i + 1))] = a
    parent[root(index.getX(i + 2))] = a
  }
  const body = new Set<number>()
  const v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    if (v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix).x >= -0.4) body.add(root(i))
  }
  const axe: number[] = [],
    kept: number[] = []
  for (let i = 0; i < index.count; i++) {
    const j = index.getX(i)
    if (body.has(root(j))) kept.push(j)
    else axe.push(j)
  }
  if (!axe.length || axe.length > index.count * 0.2) return
  const empty = source.clone().setIndex(kept)
  const loose = source.clone().setIndex(axe)
  const grip = new Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[bone]!, mesh.bindMatrix)
  // Quantized attributes cannot represent negative local metre offsets.
  for (const key of ['position', 'normal']) {
    const a = source.getAttribute(key)
    const f = new Float32BufferAttribute(new Float32Array(a.count * 3), 3)
    for (let i = 0; i < a.count; i++) f.setXYZ(i, a.getX(i), a.getY(i), a.getZ(i))
    loose.setAttribute(key, f)
  }
  loose.applyMatrix4(grip)
  return { empty, loose }
}

// Lower the pelvis, plant both boots and reach for the haft before it rises.
function pickupPose(model: Object3D, root: Object3D, hand: Object3D) {
  const bone = (name: string) => model.getObjectByName('mixamorig' + name)
  const hips = bone('Hips'),
    spine = bone('Spine'),
    arm = bone('RightArm'),
    elbow = bone('RightForeArm')
  const feet = [bone('LeftFoot'), bone('RightFoot')]
  if (!hips || !spine || !arm || !elbow || feet.some((f) => !f?.parent?.parent)) return
  const legs = feet.map((f) => ({
    foot: f!,
    shin: f!.parent!,
    thigh: f!.parent!.parent!,
    at: new Vector3(),
  }))
  const joints = [spine, arm, elbow, hand, ...legs.flatMap((l) => [l.thigh, l.shin, l.foot])]
  const initial = joints.map(() => new Quaternion())
  const position = new Vector3(),
    p = new Vector3(),
    pole = new Vector3()
  const q = new Quaternion(),
    lean = new Quaternion()
  const reach = limbReach()
  let applied = false
  return {
    restore() {
      if (!applied) return
      hips.position.copy(position)
      joints.forEach((j, i) => j.quaternion.copy(initial[i]!))
      applied = false
    },
    bend(weight: number, goal: Vector3) {
      if (!weight) return
      applied = true
      position.copy(hips.position)
      joints.forEach((j, i) => initial[i]!.copy(j.quaternion))
      legs.forEach((l) => l.foot.getWorldPosition(l.at))
      hips.getWorldPosition(p)
      p.y -= 0.39 * weight
      hips.position.copy(hips.parent!.worldToLocal(p))
      pole.set(0.85, 0, 0.53).normalize().applyQuaternion(root.quaternion)
      spine.getWorldQuaternion(q)
      setWorldRotation(spine, q.premultiply(lean.setFromAxisAngle(pole, -1.05 * weight)))
      for (const [i, l] of legs.entries()) {
        pole.set(i ? 0.32 : -0.32, 0, -1).applyQuaternion(root.quaternion)
        reach(l.thigh, l.shin, l.foot, l.at, pole)
      }
      pole.set(0.9, 0, 0.55).applyQuaternion(root.quaternion)
      reach(arm, elbow, hand, goal, pole)
      joints.forEach((j, i) => j.quaternion.slerp(initial[i]!, 1 - weight))
      hips.updateMatrixWorld(true)
    },
  }
}

/**
 * `held` is a weapon of its own in the hand (brigands.ts). Without one the axe
 * is part of the body's mesh, like Brand's, and is cut loose from it.
 */
export function droppedAxe(
  model: Object3D,
  hand: Object3D,
  root: Object3D,
  ground: (x: number, z: number) => number,
  held?: Object3D,
) {
  let skin: SkinnedMesh | undefined
  model.traverse((n) => {
    if (n instanceof SkinnedMesh && n.skeleton.bones.some((b: Object3D) => b === hand)) skin = n
  })
  if (!skin) return
  const mesh = skin,
    full = mesh.geometry
  let split: ReturnType<typeof splitAxe>
  let axe: Object3D | undefined
  const start = new Vector3(),
    landing = new Vector3(),
    spin = new Quaternion(),
    rest = new Quaternion()
  const y = new Vector3(0, 1, 0),
    dir = held
      ? new Vector3(0, 1, 0).applyQuaternion(held.quaternion)
      : new Vector3(0.483, 0.334, -0.18).normalize()
  const pickup = pickupPose(model, root, hand)
  const grip = new Quaternion(),
    inverse = new Quaternion(),
    local = new Vector3()
  let elapsed = 0,
    unavailable = false
  /** The weapon in the hand is gone while its twin lies on the ground. */
  function empty(yes: boolean) {
    if (held) held.visible = !yes
    else mesh.geometry = yes ? split!.empty : full
  }
  function loosen() {
    if (held) {
      // The hand's frame in metres, with the weapon as it sits in it.
      const frame = new Group()
      const twin = held.clone()
      const size = hand.getWorldScale(local).x || 1
      twin.position.multiplyScalar(size)
      twin.scale.multiplyScalar(size)
      twin.visible = true
      frame.add(twin)
      return frame
    }
    split = splitAxe(mesh, hand)
    return split && new Mesh(split.loose, mesh.material)
  }
  function update(remaining: number, dt: number, down = false) {
    if (unavailable) return
    if (!remaining) {
      if (axe?.visible) {
        axe.visible = false
        empty(false)
      }
      return
    }
    if (!axe) {
      axe = loosen()
      if (!axe) {
        unavailable = true
        return
      }
      axe.traverse((node) => {
        node.castShadow = true
        node.frustumCulled = false
      })
      axe.name = 'fallen-axe'
      axe.visible = false
      root.add(axe)
    }
    if (!axe.visible) {
      elapsed = 0
      empty(true)
      axe.visible = true
      root.worldToLocal(hand.getWorldPosition(start))
      root.getWorldQuaternion(spin).invert().multiply(hand.getWorldQuaternion(rest))
      landing.set(0.66, 0.095, -0.42)
      rest.setFromUnitVectors(dir, new Vector3(0.72, 0, 0.69).normalize())
    }
    elapsed += dt
    const t = Math.min(1, elapsed / 0.62)
    axe.position.lerpVectors(start, landing, t)
    root.localToWorld(local.copy(axe.position))
    const floor = ground(local.x, local.z) - root.position.y + 0.095
    axe.position.y = Math.max(floor, start.y + (floor - start.y) * t + 1.88 * t * (1 - t))
    axe.quaternion.slerpQuaternions(spin, rest, t)
    axe.rotateOnWorldAxis(y, Math.PI * 2 * t)
    if (remaining < 1 && !down) {
      local.y = ground(local.x, local.z) + 0.12
      const bend = smoothStep((1 - remaining) / 0.48) * smoothStep(remaining / 0.4)
      pickup?.bend(bend, local)
      const take = smoothStep((0.56 - remaining) / 0.16)
      axe.position.lerp(root.worldToLocal(hand.getWorldPosition(local)), take)
      axe.quaternion.slerp(
        root.getWorldQuaternion(inverse).invert().multiply(hand.getWorldQuaternion(grip)),
        take,
      )
    }
  }
  return { update, restore: () => pickup?.restore() }
}
