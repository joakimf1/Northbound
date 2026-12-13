import { Quaternion, Vector3, type Object3D } from 'three'
import { solveTwoBone, setWorldRotation } from './foot-ik.ts'
import type { Rig } from './rig.ts'
import { seatHeight, type skiffView } from '../seafaring/skiff-view.ts'

/** Temporary seated pose for both traveller rigs. The oars supply the grips. */
export function rowingPose(body: Object3D, rig: Rig, model?: Object3D) {
  function joint(name: string) {
    const bone = model?.getObjectByName('mixamorig' + name)
    if (!bone) throw new Error('Missing rowing joint: ' + name)
    return bone
  }
  const hips = model ? joint('Hips') : rig.hips
  const chest = model ? joint('Spine1') : rig.chest
  const limbs = (
    [
      ['Left', rig.left],
      ['Right', rig.right],
    ] as const
  ).map(([name, fallback]) =>
    model
      ? {
          arm: joint(name + 'Arm'),
          fore: joint(name + 'ForeArm'),
          hand: joint(name + 'Hand'),
          thigh: joint(name + 'UpLeg'),
          shin: joint(name + 'Leg'),
          foot: joint(name + 'Foot'),
        }
      : fallback,
  )
  const hip = new Vector3()
  const bend = new Vector3()
  const up = new Vector3(0, 1, 0)
  const footOffset = limbs.map(({ foot }) =>
    foot.getWorldQuaternion(new Quaternion()),
  )
  const foot = new Quaternion()
  const forward = new Vector3(),
    tilt = new Quaternion(),
    torso = new Quaternion()
  const thighAt = new Vector3(),
    kneeAt = new Vector3(),
    ankleAt = new Vector3()
  const toFoot = new Vector3(),
    knee = new Vector3(),
    end = new Vector3()
  const current = new Vector3(),
    desired = new Vector3()
  const turn = new Quaternion(),
    world = new Quaternion()
  function aim(joint: Object3D, from: Vector3, to: Vector3) {
    turn.setFromUnitVectors(from.normalize(), to.normalize())
    joint.getWorldQuaternion(world)
    setWorldRotation(joint, world.premultiply(turn))
  }
  function brace(
    thigh: Object3D,
    shin: Object3D,
    shoe: Object3D,
    target: Vector3,
  ) {
    thigh.getWorldPosition(thighAt)
    shin.getWorldPosition(kneeAt)
    shoe.getWorldPosition(ankleAt)
    const upper = thighAt.distanceTo(kneeAt)
    const lower = kneeAt.distanceTo(ankleAt)
    toFoot.subVectors(target, thighAt)
    const distance = Math.min(
      upper + lower - 0.002,
      Math.max(Math.abs(upper - lower) + 0.002, toFoot.length()),
    )
    toFoot.normalize()
    const along =
      (upper * upper - lower * lower + distance * distance) / (2 * distance)
    // Knees rise toward the feet instead of following the idle gait's bend plane.
    knee.copy(forward).addScaledVector(toFoot, -forward.dot(toFoot)).normalize()
    knee
      .multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along)))
      .addScaledVector(toFoot, along)
      .add(thighAt)
    end.copy(thighAt).addScaledVector(toFoot, distance)
    aim(
      thigh,
      current.subVectors(kneeAt, thighAt),
      desired.subVectors(knee, thighAt),
    )
    shoe.getWorldPosition(ankleAt)
    shin.getWorldPosition(kneeAt)
    aim(
      shin,
      current.subVectors(ankleAt, kneeAt),
      desired.subVectors(end, kneeAt),
    )
  }
  return (view: ReturnType<typeof skiffView>) => {
    body.updateMatrixWorld(true)
    hips.getWorldPosition(hip)
    body.position.y += view.rider.y + seatHeight + 0.065 - hip.y
    body.updateMatrixWorld(true)
    forward.set(0, 0, -1).applyQuaternion(view.footRotation)
    chest.getWorldQuaternion(torso)
    tilt.setFromAxisAngle(view.right, 0.105 + 0.15 * view.pull)
    setWorldRotation(chest, torso.premultiply(tilt))
    for (const [
      i,
      { arm, fore, hand, thigh, shin, foot: shoe },
    ] of limbs.entries()) {
      brace(thigh, shin, shoe, view.feet[1 - i]!)
      setWorldRotation(
        shoe,
        foot.copy(view.footRotation).multiply(footOffset[i]!),
      )
      bend.crossVectors(up, view.right).multiplyScalar(i === 0 ? 1 : -1)
      solveTwoBone(arm, fore, hand, view.handTargets[1 - i]!, bend)
    }
  }
}
