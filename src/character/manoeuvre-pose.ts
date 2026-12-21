import { Object3D, Vector3, Quaternion } from 'three'
import { blendMotion, type Motion } from '../combat/manoeuvres.ts'
import { setWorldRotation } from './foot-ik.ts'
import { fallRig } from './fall.ts'
import { palmReach, limbReach } from './limb-reach.ts'
import { smoothStep } from './traversal.ts'

const up = new Vector3(0, 1, 0)
export function manoeuvrePose(
  root: Object3D,
  model: Object3D,
  height: (x: number, z: number) => number,
) {
  const joint = (name: string) => model.getObjectByName('mixamorig' + name)!
  const hips = joint('Hips'),
    spine = joint('Spine'),
    chest = joint('Spine2'),
    neck = joint('Neck')
  const limbs = ['Left', 'Right'].map((side) => ({
    upper: joint(side + 'Arm'),
    lower: joint(side + 'ForeArm'),
    hand: joint(side + 'Hand'),
    thigh: joint(side + 'UpLeg'),
    shin: joint(side + 'Leg'),
    foot: joint(side + 'Foot'),
  }))
  const joints = [
    hips,
    spine,
    chest,
    neck,
    joint('Head'),
    ...limbs.flatMap((l) => Object.values(l)),
  ]
  const prior = joints.map(() => new Quaternion()),
    origin = new Vector3()
  const fall = fallRig(model, height)
  const hold = palmReach(),
    reach = limbReach()
  const q = new Quaternion(),
    turn = new Quaternion()
  const front = new Vector3(),
    right = new Vector3(),
    line = new Vector3(),
    axis = new Vector3()
  const pivot = new Vector3(),
    target = new Vector3(),
    pole = new Vector3(),
    tmp = new Vector3()
  let applied = false
  function rotate(node: Object3D, direction: Vector3, angle: number) {
    node.getWorldQuaternion(q)
    setWorldRotation(node, q.premultiply(turn.setFromAxisAngle(direction, angle)))
  }
  function restore() {
    fall?.restore()
    if (!applied) return
    hips.position.copy(origin)
    joints.forEach((j, i) => j.quaternion.copy(prior[i]!))
    applied = false
  }
  function update(a: Motion | undefined, dt: number) {
    fall?.update(a?.kind === 'fall' ? 2.35 - a.time : 0, dt, root.rotation.y)
    if (!a || a.kind === 'fall') return
    const { kind, u } = a
    const w = blendMotion(a)
    const yaw = root.rotation.y
    front.set(-Math.sin(yaw), 0, -Math.cos(yaw))
    right.set(Math.cos(yaw), 0, -Math.sin(yaw))
    line.set(a.x, 0, a.z)
    hips.getWorldPosition(pivot)
    origin.copy(hips.position)
    joints.forEach((j, i) => prior[i]!.copy(j.quaternion))
    applied = true
    const drive = Math.sin(Math.PI * u)
    const roll = kind === 'roll',
      dodge = kind === 'step'
    const pull = smoothStep((a.time - 0.32) / 0.44)
    const tuck = roll ? smoothStep(u / 0.31) * smoothStep((1 - u) / 0.32) : 0
    const lean = roll
      ? 1.26 * tuck
      : dodge
        ? 0.35 * drive
        : kind === 'throw'
          ? 0.32 + 0.68 * pull
          : 0.36 * drive
    pivot.y -= roll
      ? 0.42 * tuck
      : dodge
        ? 0.19 * drive
        : kind === 'throw'
          ? 0.24 * drive
          : 0.11 * drive
    if (dodge) pivot.addScaledVector(line, 0.12 * drive)
    hips.position.copy(hips.parent!.worldToLocal(tmp.copy(pivot)))
    hips.updateMatrixWorld(true)
    rotate(spine, right, -lean)
    if (roll) {
      rotate(chest, right, -0.65 * tuck)
      rotate(neck, right, -0.71 * tuck)
    }
    if (kind === 'throw' || kind === 'strip') rotate(chest, up, 0.65 * pull)
    for (const [i, l] of limbs.entries()) {
      const side = i ? 1 : -1
      if (roll) {
        target
          .copy(pivot)
          .addScaledVector(front, 0.28)
          .addScaledVector(up, -0.29)
          .addScaledVector(right, side * 0.15)
        pole.copy(front).addScaledVector(up, 0.88)
        reach(l.thigh, l.shin, l.foot, target, pole)
        target
          .copy(pivot)
          .addScaledVector(front, 0.61)
          .addScaledVector(up, 0.05)
          .addScaledVector(right, side * 0.16)
      } else if (dodge) {
        target
          .copy(pivot)
          .addScaledVector(right, side * 0.32)
          .addScaledVector(front, 0.29)
          .addScaledVector(up, 0.4)
        target.addScaledVector(line, -0.22 * drive)
      } else {
        const push = kind === 'push' ? smoothStep((u - 0.27) / 0.32) : 0
        target
          .copy(pivot)
          .addScaledVector(front, 0.39 + 0.36 * drive + 0.19 * push)
          .addScaledVector(right, side * 0.18)
          .addScaledVector(up, 0.42 + 0.12 * push)
        if (a.foe) {
          const q = a.foe.bout
          tmp
            .set(q.x, a.foe.target.y0 + 0.79, q.z)
            .addScaledVector(front, -0.21)
            .addScaledVector(right, side * 0.17)
          if (kind === 'strip') {
            const wrist = a.foe.root.getObjectByName('mixamorigRightHand')
            wrist?.getWorldPosition(tmp)
            tmp.addScaledVector(right, side * 0.06)
          }
          target.lerp(tmp, smoothStep(a.time / 0.33) * (1 - pull))
        }
        if (kind !== 'push')
          target.addScaledVector(right, -0.4 * pull).addScaledVector(up, -0.35 * pull)
      }
      pole.copy(right).multiplyScalar(side).addScaledVector(up, -0.8).addScaledVector(front, -0.28)
      hold(l, target, pole)
    }
    if (roll) {
      // Tuck first. Keep the rotation continuous through the half turn,
      // rather than interpolating a full revolution as a quaternion.
      const angle = Math.PI * 2 * smoothStep((u - 0.19) / 0.65)
      axis.crossVectors(up, line).normalize()
      rotate(hips, axis, angle)
      let low = Infinity
      for (const j of joints) low = Math.min(low, j.getWorldPosition(tmp).y)
      const lift = (root.position.y + 0.115 - low) * tuck
      pivot.y += lift
      hips.position.copy(hips.parent!.worldToLocal(tmp.copy(pivot)))
    }
    hips.position.lerp(origin, 1 - w)
    joints.forEach((j, i) => j.quaternion.slerp(prior[i]!, 1 - w))
    hips.updateMatrixWorld(true)
  }
  return { update, restore }
}
